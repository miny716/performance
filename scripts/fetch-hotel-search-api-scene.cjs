#!/usr/bin/env node
/**
 * hotel_search_api 自定义业务埋点：按 messageObj.searchScene 分组，统计 delay 均值/P95。
 *
 * 数据源：SGM log(type=4, code=hotel_search_api)。SGM 原始记录把 messageObj 序列化为 msg
 * 字符串；SGM 明细 startTime 是事件相对 originTime 的时间，不是接口 delay。
 * 本事件将真实请求耗时同步写入 messageObj.durationMs，因此优先使用 durationMs。
 *
 * 时间范围：默认 2026-11-19 ~ 2026-11-22（UTC+8 自然日）。查询按 sendTime 多留边界，最终按 logTime 归入窗口。
 * log 接口单次查询跨度接近 1 天上限，长窗口按 MAX_SPAN_MS 递归拆窗后合并。
 * 单窗达到 10000 条时递归拆窗；每个窗口立即 verify，PASS 后才参与聚合。
 * 输出只保留按 searchScene 的聚合值，不落盘用户、设备、IP、session、token 或逐条样本。
 *
 * 用法：node scripts/fetch-hotel-search-api-scene.cjs [--start 20261119 --end 20261122]
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FETCH = path.join(ROOT, '.claude/skills/sgm-fetch/scripts/sgm-fetch.cjs');
const APPS = [
	{ app: 'BTripHotel', label: '酒店' },
	{ app: 'BTripPortal', label: '首页' }
];
const CODE = 'hotel_search_api';
const args = process.argv.slice(2);
const argVal = (name) => {
	const index = args.indexOf(name);
	return index >= 0 ? args[index + 1] : null;
};
const START = argVal('--start') || '20261119';
const END = argVal('--end') || '20261122';
const MAX_RECORDS = 10000;
const MIN_SPLIT_MS = 60 * 1000;
// log 接口单次查询跨度上限约 1 天：全天 + 前后各 1h 边界会到 26h，按 20h 递归拆窗。
const MAX_SPAN_MS = 20 * 60 * 60 * 1000;
const BOUNDARY_LEAD_MS = 60 * 60 * 1000;
const INGEST_SAFETY_MS = 2 * 60 * 1000;
const OUT = path.join(ROOT, `src/data/hotel/perf/hotel-search-api-scene-${START}-${END}.json`);
const TMP = path.join(os.tmpdir(), `hotel-search-api-scene-${process.pid}`);

function parseDate(compact) {
	return {
		y: Number(compact.slice(0, 4)),
		m: Number(compact.slice(4, 6)) - 1,
		d: Number(compact.slice(6, 8))
	};
}

function dayStartMs(compact) {
	const { y, m, d } = parseDate(compact);
	return Date.UTC(y, m, d) - 8 * 3600e3;
}

function localIso(ms) {
	return new Date(ms + 8 * 3600e3).toISOString().replace('Z', '+08:00');
}

function localClock(ms) {
	return new Date(ms + 8 * 3600e3).toISOString().slice(11, 16);
}

function fmtDate(compact) {
	return `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`;
}

function percentile(values, p) {
	if (!values.length) return null;
	const sorted = [...values].sort((a, b) => a - b);
	const idx = (sorted.length - 1) * p;
	const lo = Math.floor(idx);
	const hi = Math.ceil(idx);
	return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

const HIST_BIN_MS = 100;
const HIST_MAX_MS = 10000;
/** 100ms 直方图：0~maxMs 按 binMs 分桶，最后一桶为 >= maxMs 的溢出桶。 */
function histogram(values, binMs, maxMs) {
	const binCount = Math.floor(maxMs / binMs);
	const counts = new Array(binCount + 1).fill(0);
	for (const value of values) {
		const idx = Math.floor(value / binMs);
		if (idx >= binCount) counts[binCount]++;
		else counts[idx]++;
	}
	return counts;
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

function collectWindow(app, startMs, endMs, label) {
	if (endMs - startMs > MAX_SPAN_MS) {
		const mid = Math.floor((startMs + endMs) / 2 / 1000) * 1000;
		return [
			...collectWindow(app, startMs, mid, `${label}-a`),
			...collectWindow(app, mid, endMs, `${label}-b`)
		];
	}
	const file = path.join(TMP, `${app}-${label}-${startMs}-${endMs}.json`);
	const args = [
		'fetch',
		'--api',
		'log',
		'--app',
		app,
		'--set',
		'type=4',
		'--set',
		`code=${CODE}`,
		'--set',
		`startTime=${startMs}`,
		'--set',
		`endTime=${endMs}`,
		'--set',
		`size=${MAX_RECORDS}`,
		'--out',
		file
	];

	for (let attempt = 1; attempt <= 3; attempt++) {
		try { fs.unlinkSync(file); } catch { /* ignore */ }
		if (!run(args)) throw new Error(`fetch failed: ${label} ${startMs}-${endMs}`);
		const data = readWindow(file);
		if (!data) throw new Error(`fetch output unreadable: ${label}`);

		if (data.length >= MAX_RECORDS) {
			if (endMs - startMs <= MIN_SPLIT_MS) {
				throw new Error(`窗口仍触及 ${MAX_RECORDS} 条上限：${label} ${startMs}-${endMs}`);
			}
			const mid = Math.floor((startMs + endMs) / 2 / 1000) * 1000;
			try { fs.unlinkSync(file); } catch { /* ignore */ }
			return [
				...collectWindow(app, startMs, mid, `${label}-a`),
				...collectWindow(app, mid, endMs, `${label}-b`)
			];
		}

		if (!run(['verify', '--file', file])) {
			throw new Error(`verify failed: ${label} ${startMs}-${endMs}`);
		}
		verifiedWindows++;
		rawRecords += data.length;
		try { fs.unlinkSync(file); } catch { /* ignore */ }
		return data;
	}
	throw new Error(`窗口取数失败：${label} ${startMs}-${endMs}`);
}

function messageObjOf(row) {
	if (row?.messageObj && typeof row.messageObj === 'object') return row.messageObj;
	const raw = row?.msg;
	if (raw && typeof raw === 'object') return raw;
	const text = String(raw || '');
	const start = text.indexOf('{');
	if (start < 0) return {};
	try {
		const parsed = JSON.parse(text.slice(start));
		return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
	} catch {
		return {};
	}
}

function delayOf(row, messageObj) {
	for (const [field, candidate] of [
		['messageObj.durationMs', messageObj?.durationMs],
		['messageObj.delay', messageObj?.delay],
		['delay', row?.delay],
	]) {
		const value = Number(candidate);
		if (Number.isFinite(value) && value >= 0) return { value, field };
	}
	return null;
}

function dedupe(records) {
	const byEvent = new Map();
	let duplicates = 0;
	for (const row of records) {
		// SGM 的 uniqueId 在极少数网络切换场景会重复上报同一事件，第二次可能只改 sendTime/IP。
		// 用“事件 ID + 事件时间 + code + messageObj 原文”作为业务事件身份；业务内容不同则不丢。
		const id = [row.uniqueId || '', row.logTime ?? '', row.code || '', row.msg || ''].join('|');
		if (byEvent.has(id)) {
			duplicates++;
			continue;
		}
		byEvent.set(id, row);
	}
	return { rows: [...byEvent.values()], duplicates };
}

function main() {
	const startMs = dayStartMs(START);
	const rangeEndMs = dayStartMs(END) + 24 * 60 * 60 * 1000;
	if (rangeEndMs <= startMs) throw new Error(`结束日期必须不早于开始日期：${START} ~ ${END}`);
	const nowSafeMs = Math.floor((Date.now() - INGEST_SAFETY_MS) / 60000) * 60000;
	const queryEndMs = Math.min(rangeEndMs + BOUNDARY_LEAD_MS, Math.max(startMs, nowSafeMs));
	const queryStartMs = startMs - BOUNDARY_LEAD_MS;
	const rangeLabel = START === END ? `${fmtDate(START)} 全天` : `${fmtDate(START)} ~ ${fmtDate(END)}`;

	fs.mkdirSync(TMP, { recursive: true });
	const all = [];
	try {
		console.log(`→ 查询 ${rangeLabel} 自定义埋点：${localIso(queryStartMs)} ~ ${localIso(queryEndMs)}`);
		for (const target of APPS) {
			console.log(`  · ${target.app}（${target.label}）`);
			all.push(...collectWindow(target.app, queryStartMs, queryEndMs, 'hotel-search-api'));
		}
	} finally {
		fs.rmSync(TMP, { recursive: true, force: true });
	}

	const { rows, duplicates } = dedupe(all);
	const byScene = new Map();
	const delayFieldCounts = { 'messageObj.durationMs': 0, 'messageObj.delay': 0, delay: 0 };
	let skipped = 0;
	let matched = 0;
	let missingScene = 0;
	let minEventMs = Infinity;
	let maxEventMs = -Infinity;

	for (const row of rows) {
		if (row.code !== CODE) {
			skipped++;
			continue;
		}
		const eventMs = Number(row.logTime ?? row.originTime);
		if (!Number.isFinite(eventMs) || eventMs < startMs || eventMs >= rangeEndMs) {
			skipped++;
			continue;
		}
		matched++;
		minEventMs = Math.min(minEventMs, eventMs);
		maxEventMs = Math.max(maxEventMs, eventMs);
		const messageObj = messageObjOf(row);
		const scene = String(messageObj.searchScene || 'unknown').trim() || 'unknown';
		if (scene === 'unknown') missingScene++;
		if (!byScene.has(scene)) byScene.set(scene, { events: 0, noDelay: 0, values: [], minuteValues: new Map(), apps: new Set() });
		const bucket = byScene.get(scene);
		bucket.events++;
		bucket.apps.add(row.app || 'unknown');
		const delay = delayOf(row, messageObj);
		if (!delay) {
			bucket.noDelay++;
			continue;
		}
		delayFieldCounts[delay.field]++;
		bucket.values.push(delay.value);
		const minute = Math.floor(eventMs / 60000);
		if (!bucket.minuteValues.has(minute)) bucket.minuteValues.set(minute, []);
		bucket.minuteValues.get(minute).push(delay.value);
	}

	const labels = { prefetch: '首页预取', lcp: 'LCP 首搜', interaction: '互动请求', unknown: '未提供场景' };
	const order = { prefetch: 0, lcp: 1, interaction: 2, unknown: 99 };
	const scenes = [...byScene.entries()]
		.sort(([a], [b]) => (order[a] ?? 50) - (order[b] ?? 50) || a.localeCompare(b))
		.map(([scene, bucket]) => {
			const values = bucket.values;
			const mean = values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
			// 分钟桶分位：每个自然分钟先算该场景内逐条 delay 的分位，再对有效分钟分位做等权算术平均。
			const minuteTpMean = (p) => {
				const vals = [...bucket.minuteValues.values()]
					.map((minuteValues) => percentile(minuteValues, p))
					.filter((value) => value != null);
				return vals.length ? vals.reduce((sum, value) => sum + value, 0) / vals.length : null;
			};
			const minuteTp90Mean = minuteTpMean(0.9);
			const minuteTp95Mean = minuteTpMean(0.95);
			const minuteTp99Mean = minuteTpMean(0.99);
			const histCounts = histogram(values, HIST_BIN_MS, HIST_MAX_MS);
			const histShares = values.length
				? histCounts.map((c) => round1((c / values.length) * 100))
				: histCounts.map(() => 0);
			let histAcc = 0;
			const histCumulative = histCounts.map((c) => {
				histAcc += c;
				return values.length ? round1((histAcc / values.length) * 100) : 0;
			});
			return {
				scene,
				label: labels[scene] || scene,
				apps: [...bucket.apps].sort(),
				events: bucket.events,
				delaySamples: values.length,
				noDelaySamples: bucket.noDelay,
				eventShare: matched ? round1((bucket.events / matched) * 100) : 0,
				delayMean: round1(mean),
				delayP95: values.length ? round1(percentile(values, 0.95)) : null,
				minuteTp90: round1(minuteTp90Mean),
				minuteTp95: round1(minuteTp95Mean),
				minuteTp99: round1(minuteTp99Mean),
				minuteBuckets: bucket.minuteValues.size,
				delayMin: values.length ? round1(Math.min(...values)) : null,
				delayMax: values.length ? round1(Math.max(...values)) : null,
				histogram: {
					binMs: HIST_BIN_MS,
					maxMs: HIST_MAX_MS,
					counts: histCounts,
					shares: histShares,
					cumulativeShares: histCumulative
				}
			};
		});

	const allDelays = scenes.reduce((sum, row) => sum + row.delaySamples, 0);
	const allMean = scenes.reduce((sum, row) => sum + (row.delayMean || 0) * row.delaySamples, 0) / (allDelays || 1);
	const allP95Values = [...byScene.values()].flatMap((bucket) => bucket.values);

	const observedEnd = Math.min(nowSafeMs, rangeEndMs);
	const out = {
		meta: {
			label: 'hotel_search_api 自定义埋点 · searchScene 分组',
			apps: APPS.map((target) => target.app),
			appLabels: Object.fromEntries(APPS.map((target) => [target.app, target.label])),
			code: CODE,
			window: `${rangeLabel}（UTC+8）`,
			observedWindow: matched
				? `${localIso(minEventMs)} ~ ${localIso(maxEventMs)}`
				: '无匹配事件',
			snapshotEnd: localIso(observedEnd),
			queryWindow: `${localIso(queryStartMs)} ~ ${localIso(queryEndMs)}`,
			source: 'SGM log(type=4, code=hotel_search_api) 自定义业务埋点原始日志；合并 BTripHotel 与 BTripPortal',
			sceneRule: 'messageObj.searchScene；SGM 原始记录中 messageObj 序列化在 msg 字段内',
			delayRule: '耗时取 messageObj.durationMs（与 SDK 请求计时同值）；SGM 明细 startTime 是事件距 originTime 的时长，不用于接口 delay',
			delayFieldCounts,
			percentileRule: 'P95 为逐条 delay 升序后的线性插值分位，不是分钟桶分位的再平均',
			minuteTpRule: '分钟桶 TP90/TP95/TP99：先按自然分钟计算该场景内逐条 delay 的对应分位（线性插值），再对有效分钟分位取等权算术平均',
			histogramRule: '耗时分布按 100ms 分桶统计 0~10000ms 的逐条 delay 样本数；最后一桶为 >=10000ms 的溢出桶；cumulativeShares 为截至该桶的累计占比（%）',
			generatedBy: 'scripts/fetch-hotel-search-api-scene.cjs',
			fetchedAt: new Date().toISOString(),
			verifiedWindows,
			rawRecords,
			uniqueRecords: rows.length,
			matchedEvents: matched,
			skipped,
			duplicates,
			missingScene,
			note: '每个查询窗口独立重查验证；达到 10000 条上限时递归拆窗。输出只含聚合值，不落盘用户、设备、IP、session、token 或逐条样本。SGM 明细 startTime 是事件距 originTime 的时长，接口耗时取 messageObj.durationMs。首页 prefetch 由 BTripPortal 上报，LCP 首搜与互动请求由 BTripHotel 上报。'
		},
		summary: {
			scenes: scenes.length,
			events: matched,
			delaySamples: allDelays,
			noDelaySamples: matched - allDelays,
			delayMean: round1(allMean),
			delayP95: allP95Values.length ? round1(percentile(allP95Values, 0.95)) : null
		},
		scenes
	};

	fs.mkdirSync(path.dirname(OUT), { recursive: true });
	fs.writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
	console.log(`✓ ${path.relative(ROOT, OUT)}`);
	console.log(`  事件 ${matched} 条，场景 ${scenes.length} 个，delay 样本 ${allDelays} 条，验证窗口 ${verifiedWindows} 个`);
	for (const row of scenes) {
		console.log(`  ${row.scene}: n=${row.delaySamples} mean=${row.delayMean}ms p95=${row.delayP95}ms`);
	}
}

main();
