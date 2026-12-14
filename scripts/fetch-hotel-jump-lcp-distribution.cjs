#!/usr/bin/env node
/**
 * 中间页 /whotel/jump LCP 耗时分布（因公 / 因私，100ms 分桶）。
 *
 * 数据源：SGM log(type=6) 逐条用户性能指标日志，按 URL query category 拆分：
 *   category=0 => 因公；其他/缺失 => 因私。
 * 每个 12h 窗口用 sgm-fetch 取原数并独立 verify，达到 10000 条上限时递归拆窗。
 * 只落盘 100ms 直方图（桶计数 / 占比），不落盘逐条样本、设备标识、IP、session 或 token。
 *
 * 用法：node scripts/fetch-hotel-jump-lcp-distribution.cjs [--start YYYYMMDD] [--end YYYYMMDD] [--out path]
 * 默认：2026-11-15 ~ 2026-11-19（11-14 已超出 SGM log 保留窗口，无法取回逐条样本）。
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FETCH = path.join(ROOT, '.claude/skills/sgm-fetch/scripts/sgm-fetch.cjs');
const APP = 'BTripHotel';
const URL = 'https://trip.jd.com/whotel/jump';
const MAX_RECORDS = 10000;
const MIN_SPLIT_MS = 5 * 60 * 1000;
const HIST_BIN_MS = 100;
const HIST_MAX_MS = 10000;

const argv = process.argv.slice(2);
const argOf = (name, fallback) => {
	const i = argv.indexOf(`--${name}`);
	return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const START = argOf('start', '20261115');
const END = argOf('end', '20261119');
const OUT = path.join(ROOT, argOf('out', `src/data/hotel/perf/jump-lcp-category-distribution-${START}-${END}.json`));
const TMP = path.join(os.tmpdir(), `hotel-jump-lcp-dist-${process.pid}`);

function parseDate(compact) {
	return { y: Number(compact.slice(0, 4)), m: Number(compact.slice(4, 6)) - 1, d: Number(compact.slice(6, 8)) };
}
function dayStartMs(compact) {
	const { y, m, d } = parseDate(compact);
	return Date.UTC(y, m, d) - 8 * 3600e3;
}
function dateList(start, end) {
	const out = [];
	let cur = dayStartMs(start);
	const endMs = dayStartMs(end) + 24 * 3600e3;
	while (cur < endMs) {
		out.push(new Date(cur + 8 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ''));
		cur += 24 * 3600e3;
	}
	return out;
}
function msToLocalDate(ms) {
	return new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
}
function round1(v) {
	return v == null ? null : Math.round(v * 10) / 10;
}
function histogram(values) {
	const binCount = Math.floor(HIST_MAX_MS / HIST_BIN_MS);
	const counts = new Array(binCount + 1).fill(0);
	for (const value of values) {
		const idx = Math.floor(value / HIST_BIN_MS);
		if (idx >= binCount) counts[binCount]++;
		else counts[idx]++;
	}
	return counts;
}
function categoryOf(url) {
	const match = String(url || '').match(/[?&]category=([^&]*)/);
	return match?.[1] === '0' ? 'business' : 'personal';
}

function run(args) {
	const r = spawnSync(process.execPath, [FETCH, ...args], {
		cwd: ROOT,
		stdio: 'ignore',
		env: { ...process.env, SGM_API_SERVER: process.env.SGM_API_SERVER || 'http://172.23.193.38' }
	});
	return r.status === 0;
}
function readWindow(file) {
	if (!fs.existsSync(file)) return null;
	try {
		const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
		return Array.isArray(parsed.data) ? parsed.data : null;
	} catch {
		return null;
	}
}

let verifiedWindows = 0;
let rawRecords = 0;

function collectWindow(startMs, endMs, label) {
	const file = path.join(TMP, `${label}-${startMs}-${endMs}.json`);
	const fetchArgs = [
		'--api', 'log', '--app', APP,
		'--set', 'type=6',
		'--set', `startTime=${startMs}`,
		'--set', `endTime=${endMs}`,
		'--set', 'size=10000',
		'--out', file
	];
	for (let attempt = 1; attempt <= 3; attempt++) {
		try { fs.unlinkSync(file); } catch { /* ignore */ }
		if (!run(['fetch', ...fetchArgs])) throw new Error(`fetch failed ${label}`);
		const data = readWindow(file);
		if (!data) throw new Error(`unreadable ${label}`);
		if (data.length >= MAX_RECORDS) {
			if (endMs - startMs <= MIN_SPLIT_MS) throw new Error(`窗口仍触顶：${label}`);
			const mid = Math.floor((startMs + endMs) / 2 / 60000) * 60000;
			try { fs.unlinkSync(file); } catch { /* ignore */ }
			return [
				...collectWindow(startMs, mid, `${label}-a`),
				...collectWindow(mid, endMs, `${label}-b`)
			];
		}
		if (!run(['verify', '--file', file])) throw new Error(`verify failed ${label}`);
		verifiedWindows++;
		rawRecords += data.length;
		try { fs.unlinkSync(file); } catch { /* ignore */ }
		return data;
	}
	throw new Error(`取数失败 ${label}`);
}

function main() {
	fs.mkdirSync(TMP, { recursive: true });
	const dates = dateList(START, END);
	const all = [];
	try {
		for (const date of dates) {
			const start = dayStartMs(date);
			const mid = start + 12 * 3600e3;
			const end = start + 24 * 3600e3;
			console.log(`→ ${date} 00:00–12:00 / 12:00–24:00`);
			all.push(...collectWindow(start, mid, date));
			all.push(...collectWindow(mid, end, date));
		}
	} finally {
		fs.rmSync(TMP, { recursive: true, force: true });
	}

	const seen = new Set();
	const valuesByKey = { business: [], personal: [] };
	const daySamples = {};
	let skipped = 0;
	let duplicates = 0;
	for (const r of all) {
		if (r.name !== 'LCP' || r.simpleUrl !== URL) { skipped++; continue; }
		const value = Number(r.value);
		if (!Number.isFinite(value) || value <= 0) { skipped++; continue; }
		const date = msToLocalDate(Number(r.originTime));
		if (!dates.includes(date.replace(/-/g, ''))) { skipped++; continue; }
		const id = String(r.uniqueId || `${r.originTime}|${r.url}|${r.value}`);
		if (seen.has(id)) { duplicates++; continue; }
		seen.add(id);
		const key = categoryOf(r.url);
		valuesByKey[key].push(value);
		daySamples[date] = daySamples[date] || { business: 0, personal: 0 };
		daySamples[date][key]++;
	}

	const labels = { business: '因公场景', personal: '因私场景' };
	const binCount = Math.floor(HIST_MAX_MS / HIST_BIN_MS);
	const bins = Array.from({ length: binCount + 1 }, (_, i) => (
		i === binCount
			? { index: i, from: HIST_MAX_MS, to: null, label: `≥${HIST_MAX_MS}` }
			: { index: i, from: i * HIST_BIN_MS, to: (i + 1) * HIST_BIN_MS, label: `${i * HIST_BIN_MS}-${(i + 1) * HIST_BIN_MS}` }
	));

	const series = ['business', 'personal'].map((key) => {
		const values = valuesByKey[key];
		const counts = histogram(values);
		const shares = values.length ? counts.map((c) => round1((c / values.length) * 100)) : counts.map(() => 0);
		let acc = 0;
		const cumulativeShares = counts.map((c) => {
			acc += c;
			return values.length ? round1((acc / values.length) * 100) : 0;
		});
		return {
			key,
			label: labels[key],
			samples: values.length,
			counts,
			shares,
			cumulativeShares,
			mean: values.length ? round1(values.reduce((s, v) => s + v, 0) / values.length) : null,
			max: values.length ? round1(Math.max(...values)) : null,
			overflow: counts[binCount]
		};
	});

	const unavailableDays = dates
		.map((d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`)
		.filter((date) => !daySamples[date] || (!daySamples[date].business && !daySamples[date].personal));

	const out = {
		meta: {
			label: '中间页 /whotel/jump LCP 耗时分布 · 因公 / 因私（100ms 分桶）',
			app: APP,
			url: URL,
			window: `${START.slice(0, 4)}-${START.slice(4, 6)}-${START.slice(6, 8)} ~ ${END.slice(0, 4)}-${END.slice(4, 6)}-${END.slice(6, 8)}（UTC+8 自然日）`,
			binMs: HIST_BIN_MS,
			maxMs: HIST_MAX_MS,
			categoryRule: 'URL query category=0 => 因公场景；category 其他值或缺失 => 因私场景',
			source: 'SGM log type=6 用户性能指标日志（逐条 LCP 原数）',
			histogramRule: '按 100ms 分桶统计 0~10000ms 的逐条 LCP 样本数；最后一桶为 >=10000ms 溢出桶；占比为各场景内的百分比，cumulativeShares 为截至该桶的累计占比（%）',
			generatedBy: 'scripts/fetch-hotel-jump-lcp-distribution.cjs',
			fetchedAt: new Date().toISOString(),
			rawRecords,
			lcpRecords: seen.size,
			duplicates,
			skipped,
			verifiedWindows,
			daySamples,
			unavailableDays,
			note: '11-14 已超出 SGM log 当前保留窗口，逐条样本不可取，分布从 11-15 起；每个窗口独立重查验证。输出仅含直方图，不落盘逐条样本、设备标识、IP、session 或 token。'
		},
		bins,
		series
	};
	fs.mkdirSync(path.dirname(OUT), { recursive: true });
	fs.writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
	console.log(`✓ ${path.relative(ROOT, OUT)}`);
	for (const s of series) console.log(`  ${s.label}: n=${s.samples} mean=${s.mean}ms max=${s.max}ms overflow=${s.overflow}`);
	console.log(`  验证窗口 ${verifiedWindows}，原始 ${rawRecords}，LCP ${seen.size}，重复 ${duplicates}，不可用日 ${JSON.stringify(unavailableDays)}`);
}

main();
