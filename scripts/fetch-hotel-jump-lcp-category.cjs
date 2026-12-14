#!/usr/bin/env node
/**
 * 中间页 /whotel/jump LCP 每日 TP95，按 URL 场景拆分：
 *   category=0 -> 因公场景
 *   其他值/缺失 -> 因私场景
 *
 * SGM 的 vitals_metric 只支持精确 URL，无法按 category 分组；这里使用 SGM log(type=6)
 * 的逐条用户性能指标日志，按 12h 窗口分块取原数，每块用 sgm-fetch 独立重查验证。
 * 12h 返回达到接口 10000 条上限时递归拆成 6h/3h/...，不拿被截断的样本。
 *
 * 同时输出：
 * - 真实 P95：当天 LCP > 0 && <= 60000 的全部样本升序后线性插值取 P95。
 * - TP95（分钟桶）：每分钟按 LCP 升序取最近秩 TP95，再对当日有效分钟 TP95 做等权平均。
 * - TP95（小时桶）：每小时先按筛选后样本升序取 P95，再按该小时样本数加权平均。
 * 时间范围：默认 2026-11-12 ~ 2026-11-18，可用 --start / --end / --out 覆盖；无保留原始样本的日期不补值。
 * 输出只保留聚合值，不落盘设备标识、IP、session、URL token 或逐条样本。
 *
 * 用法：node scripts/fetch-hotel-jump-lcp-category.cjs
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FETCH = path.join(ROOT, '.claude/skills/sgm-fetch/scripts/sgm-fetch.cjs');
const APP = 'BTripHotel';
const URL = 'https://trip.jd.com/whotel/jump';

// 默认沿用已入库窗口；可用 --start / --end / --out 覆盖，便于只补增量日（log 仅保留约 5~6 天，整窗重跑会丢更早的已取数据）。
const argv = process.argv.slice(2);
const argOf = (name, fallback) => {
	const i = argv.indexOf(`--${name}`);
	return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const START = argOf('start', '20261112');
const END = argOf('end', '20261118');
const MAX_RECORDS = 10000;
const MIN_SPLIT_MS = 5 * 60 * 1000;
const OUT = path.join(ROOT, argOf('out', `src/data/hotel/perf/jump-lcp-category-daily-${START}-${END}.json`));
const TMP = path.join(os.tmpdir(), `hotel-jump-lcp-category-${process.pid}`);

function parseDate(compact) {
	return {
		y: Number(compact.slice(0, 4)),
		m: Number(compact.slice(4, 6)) - 1,
		d: Number(compact.slice(6, 8))
	};
}

/** UTC+8 自然日 00:00 的毫秒时间戳。 */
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

/** 最近秩 TP95：升序后取 ceil(95% × n) 位；不插值、不补点。 */
function tp95(values) {
	if (!values.length) return null;
	const sorted = [...values].sort((a, b) => a - b);
	const rank = Math.max(1, Math.ceil(0.95 * sorted.length));
	return sorted[rank - 1];
}

function mean(values) {
	return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

/** 真实 P95：全部有效样本升序后按线性插值取第 95 百分位。 */
function percentile(values, p) {
	if (!values.length) return null;
	const sorted = [...values].sort((a, b) => a - b);
	const idx = (sorted.length - 1) * p;
	const lo = Math.floor(idx);
	const hi = Math.ceil(idx);
	return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function round1(v) {
	return v == null ? null : Math.round(v * 10) / 10;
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

/**
 * 取一个时间窗。若接口返回达到 10000 条上限，递归拆分；否则验证后返回。
 * 返回的逐条记录只用于本次聚合成 JSON，不落盘。
 */
function collectWindow(startMs, endMs, label) {
	const file = path.join(TMP, `${label}-${startMs}-${endMs}.json`);
	const fetchArgs = [
		'--api',
		'log',
		'--app',
		APP,
		'--set',
		'type=6',
		'--set',
		`startTime=${startMs}`,
		'--set',
		`endTime=${endMs}`,
		'--set',
		'size=10000',
		'--out',
		file
	];

	for (let attempt = 1; attempt <= 3; attempt++) {
		try { fs.unlinkSync(file); } catch { /* ignore */ }
		if (!run(['fetch', ...fetchArgs])) throw new Error('fetch failed');
		const data = readWindow(file);
		if (!data) throw new Error('fetch output unreadable');

		// 达到接口返回上限时不能假设完整，拆成两个更小窗口。
		if (data.length >= MAX_RECORDS) {
			if (endMs - startMs <= MIN_SPLIT_MS) {
				throw new Error(`窗口仍触及 10000 条上限：${label} ${startMs}-${endMs}`);
			}
			const mid = Math.floor((startMs + endMs) / 2 / 60000) * 60000;
			try { fs.unlinkSync(file); } catch { /* ignore */ }
			return [
				...collectWindow(startMs, mid, `${label}-a`),
				...collectWindow(mid, endMs, `${label}-b`)
			];
		}

		if (!run(['verify', '--file', file])) throw new Error('verify failed');
		verifiedWindows++;
		rawRecords += data.length;
		try { fs.unlinkSync(file); } catch { /* ignore */ }
		return data;
	}
	throw new Error(`窗口取数失败：${label} ${startMs}-${endMs}`);
}


function categoryOf(url) {
	// 日志里的 URL 可能包含未编码字符，不能只依赖 URL 解析；直接读取 query 中的 category。
	const match = String(url || '').match(/[?&]category=([^&]*)/);
	return match?.[1] === '0' ? 'business' : 'personal';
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
	const byDate = new Map();
	let skipped = 0;
	let duplicates = 0;
	for (const r of all) {
		if (r.name !== 'LCP' || r.simpleUrl !== URL) {
			skipped++;
			continue;
		}
		const value = Number(r.value);
		if (!Number.isFinite(value) || value <= 0) {
			skipped++;
			continue;
		}
		const date = msToLocalDate(Number(r.originTime));
		if (!dates.includes(date.replace(/-/g, ''))) {
			skipped++;
			continue;
		}
		const id = String(r.uniqueId || `${r.originTime}|${r.url}|${r.value}`);
		if (seen.has(id)) {
			duplicates++;
			continue;
		}
		seen.add(id);
		const key = categoryOf(r.url);
		const minute = Math.floor(Number(r.originTime) / 60000) * 60000;
		if (!byDate.has(date)) byDate.set(date, { business: new Map(), personal: new Map() });
		const minuteBuckets = byDate.get(date)[key];
		if (!minuteBuckets.has(minute)) minuteBuckets.set(minute, []);
		minuteBuckets.get(minute).push(value);
	}

	const days = dates.map((d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`);
	const series = [
		{ key: 'business', label: '因公场景', days: [] },
		{ key: 'personal', label: '因私场景', days: [] }
	];
	for (const date of days) {
		const values = byDate.get(date) || { business: new Map(), personal: new Map() };
		for (const s of series) {
			const minuteBuckets = values[s.key];
			const valuesForCategory = [...minuteBuckets.values()].flat();
			const minuteTp95s = [...minuteBuckets.values()].map((bucket) => tp95(bucket));
			const realP95Values = valuesForCategory.filter((value) => value > 0 && value <= 60000);

			const dayStart = dayStartMs(date.replace(/-/g, ''));
			const hourlyBuckets = new Map();
			for (const [minute, bucket] of minuteBuckets.entries()) {
				const hour = Math.floor((minute - dayStart) / 3600e3);
				const filtered = bucket.filter((value) => value > 0 && value <= 60000);
				if (!filtered.length) continue;
				if (!hourlyBuckets.has(hour)) hourlyBuckets.set(hour, []);
				hourlyBuckets.get(hour).push(...filtered);
			}
			const hourStats = [...hourlyBuckets.values()].map((bucket) => ({
				p95: percentile(bucket, 0.95),
				weight: bucket.length
			}));
			const hourWeight = hourStats.reduce((sum, row) => sum + row.weight, 0);
			const hourlyTp95 = hourWeight
				? hourStats.reduce((sum, row) => sum + row.p95 * row.weight, 0) / hourWeight
				: null;

			s.days.push({
				date,
				realP95: realP95Values.length ? round1(percentile(realP95Values, 0.95)) : null,
				tp95: minuteTp95s.length ? round1(mean(minuteTp95s)) : null,
				hourlyTp95: round1(hourlyTp95),
				mean: valuesForCategory.length ? round1(mean(valuesForCategory)) : null,
				samples: valuesForCategory.length,
				realP95Samples: realP95Values.length,
				excludedOver60000: valuesForCategory.length - realP95Values.length,
				activeMinutes: minuteTp95s.length,
				hourlyTp95Hours: hourStats.length,
				hourlyTp95Samples: hourWeight
			});
		}
	}

	const out = {
		meta: {
			label: '中间页 /whotel/jump LCP 每日真实 P95 / TP95 / 均值 · 场景拆分',
			app: APP,
			url: URL,
			window: `${days[0]} ~ ${days.at(-1)}（UTC+8 自然日）`,
			categoryRule: 'URL query category=0 => 因公场景；category 其他值或缺失 => 因私场景',
			source: 'SGM log type=6 用户性能指标日志（逐条 LCP 原数）',
			generatedBy: 'scripts/fetch-hotel-jump-lcp-category.cjs',
			fetchedAt: new Date().toISOString(),
			rawRecords,
			lcpRecords: seen.size,
			duplicates,
			skipped,
			verifiedWindows,
			bucketMs: 60000,
			realP95Rule: '真实 P95：当天 LCP > 0 且 LCP <= 60000 的全部样本合并后升序排列，按线性插值取第 95 百分位。',
			minuteTp95Rule: '每分钟内将 LCP 值升序排列，按最近秩取第 95 百分位；不插值。',
			dailyTp95Rule: '每日分钟桶 TP95 为当日所有有样本分钟 TP95 的等权算术平均；不是全天所有样本重新排序。',
			hourlyTp95Rule: '每小时先对 LCP > 0 且 <= 60000 的样本升序后线性插值取 P95，再按各小时样本数加权平均。',
			unavailableDays: days.filter((date) => series.every((s) => !s.days.find((d) => d.date === date && d.tp95 != null))),
			note: '每个时间窗均独立重查验证；接口返回达到 10000 条时递归拆窗。输出仅含按日聚合值，不落盘设备标识、IP、session、token 或逐条样本。真实 P95 排除 LCP > 60000ms 的样本；TP95 保持原有分钟桶口径。11-12 / 11-13 若超出 SGM log 当前保留窗口且原始样本已不可取，两套值均留空，不回填旧结果。'
		},
		days,
		series
	};
	fs.mkdirSync(path.dirname(OUT), { recursive: true });
	fs.writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
	console.log(`✓ ${path.relative(ROOT, OUT)}`);
	console.log(`  因公 / 因私 LCP 样本：${series[0].days.reduce((n, d) => n + d.samples, 0)} / ${series[1].days.reduce((n, d) => n + d.samples, 0)}`);
	console.log(`  验证窗口：${verifiedWindows}，原始记录：${rawRecords}，LCP：${seen.size}，重复：${duplicates}`);
}

main();
