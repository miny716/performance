#!/usr/bin/env node
/**
 * 从已验证的 hotel/search 真分钟桶生成「分钟 TP90 / TP99 100ms 分布」。
 *
 * 输入：
 *   src/data/hotel/sgm/first-screen/minute/api-search-minute-20261116-20261122.json
 *   该文件由 scripts/fetch-hotel-first-screen-minute.cjs 产出：
 *   2.5h 分块 duration=60，每块独立 verify，合并去重，未聚合。
 *
 * 输出窗口：
 *   - 2026-11-16 ~ 2026-11-22
 *   - 2026-11-21
 *   - 2026-11-22
 *
 * 只做逐分钟分位值的汇总和 100ms 直方图，不补点、不插值。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const INPUT = path.join(
	ROOT,
	'src/data/hotel/sgm/first-screen/minute/api-search-minute-20261116-20261122.json'
);
const OUT = path.join(
	ROOT,
	'src/data/hotel/perf/hotel-search-sgm-tp90-tp99-20261116-20261122.json'
);

const TZ = 8 * 3600e3;
const BIN_MS = 100;
const MAX_MS = 10000;

const WINDOWS = [
	{ key: '20261116-20261122', label: '11-16 ~ 11-22', start: '20261116', days: 7 },
	{ key: '20261121-20261121', label: '11-21', start: '20261121', days: 1 },
	{ key: '20261122-20261122', label: '11-22', start: '20261122', days: 1 }
];

function parseDate(compact) {
	return {
		y: Number(compact.slice(0, 4)),
		m: Number(compact.slice(4, 6)) - 1,
		d: Number(compact.slice(6, 8))
	};
}
function dayStartMs(compact) {
	const { y, m, d } = parseDate(compact);
	return Date.UTC(y, m, d) - TZ;
}
function localDate(ms) {
	return new Date(ms + TZ).toISOString().slice(0, 10);
}
function round1(v) {
	return v == null ? null : Math.round(v * 10) / 10;
}
function round2(v) {
	return v == null ? null : Math.round(v * 100) / 100;
}
function mean(values) {
	return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
}
function nearestRank(values, p) {
	if (!values.length) return null;
	const sorted = [...values].sort((a, b) => a - b);
	const rank = Math.max(1, Math.ceil(p * sorted.length));
	return sorted[rank - 1];
}
function percentileLinear(values, p) {
	if (!values.length) return null;
	const sorted = [...values].sort((a, b) => a - b);
	const idx = (sorted.length - 1) * p;
	const lo = Math.floor(idx);
	const hi = Math.ceil(idx);
	if (lo === hi) return sorted[lo];
	return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}
function binLabel(index) {
	const from = (index * BIN_MS) / 1000;
	const to = ((index + 1) * BIN_MS) / 1000;
	const fmt = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
	return `${fmt(from)}–${fmt(to)}s`;
}
function histogram(values) {
	const binCount = Math.floor(MAX_MS / BIN_MS);
	const counts = new Array(binCount).fill(0);
	let tail = 0;
	for (const value of values) {
		const idx = Math.floor(value / BIN_MS);
		if (idx >= binCount) tail++;
		else counts[idx]++;
	}
	const total = values.length;
	let cumulative = 0;
	const bins = counts.map((count, index) => {
		cumulative += count;
		return {
			from: index * BIN_MS,
			to: (index + 1) * BIN_MS,
			label: binLabel(index),
			count,
			share: total ? round2((count / total) * 100) : 0,
			cumulativeShare: total ? round2((cumulative / total) * 100) : 0
		};
	});
	return {
		binMs: BIN_MS,
		maxMs: MAX_MS,
		bins,
		tail,
		tailShare: total ? round2((tail / total) * 100) : 0
	};
}
function metric(values, totalCalls) {
	const valid = values.filter((v) => Number.isFinite(v) && v > 0);
	return {
		validMinutes: valid.length,
		totalCalls,
		mean: round1(mean(valid)),
		p50: nearestRank(valid, 0.5),
		p90: percentileLinear(valid, 0.9),
		p95: nearestRank(valid, 0.95),
		p99: percentileLinear(valid, 0.99),
		min: valid.length ? Math.min(...valid) : null,
		max: valid.length ? Math.max(...valid) : null,
		histogram100ms: histogram(valid)
	};
}

const raw = JSON.parse(fs.readFileSync(INPUT, 'utf8'));
if (!Array.isArray(raw.data)) throw new Error('输入分钟数据不是数组');
const byTime = new Map();
for (const p of raw.data) {
	if (!Number.isFinite(p.time)) continue;
	byTime.set(p.time, p);
}
const data = [...byTime.values()].sort((a, b) => a.time - b.time);

const windows = WINDOWS.map((w) => {
	const startMs = dayStartMs(w.start);
	const endMs = startMs + w.days * 86400e3;
	const expectedMinutes = w.days * 1440;
	const points = data.filter((p) => p.time >= startMs && p.time < endMs);
	const actualTimes = new Set(points.map((p) => p.time));
	const missing = [];
	for (let t = startMs; t < endMs; t += 60000) {
		if (!actualTimes.has(t)) missing.push(t);
	}
	const valid = points.filter((p) => p.total > 0 && p.tp90 > 0 && p.tp99 > 0);
	const totalCalls = valid.reduce((sum, p) => sum + p.total, 0);
	const avgWeighted = totalCalls
		? valid.reduce((sum, p) => sum + p.avg * p.total, 0) / totalCalls
		: null;
	const avgSimple = mean(valid.map((p) => p.avg));
	const coveragePct = round2((points.length / expectedMinutes) * 100);

	return {
		key: w.key,
		label: w.label,
		window: `${localDate(startMs)} 00:00–${localDate(endMs - 1)} 24:00 (UTC+8)`,
		expectedMinutes,
		pointsInWindow: points.length,
		missingMinutes: missing.length,
		coveragePct,
		dataIntegrity: {
			expectedMinutes,
			gotMinutes: points.length,
			boundaryPoints: 0,
			missingMinutes: missing.length,
			coveragePct,
			missingNote: 'SGM 采集缺口，如实断点，不补值不插值。',
			missingSample: missing.slice(0, 5).map((t) => new Date(t).toISOString())
		},
		avg: {
			validMinutes: valid.length,
			totalCalls,
			weightedMean: round1(avgWeighted),
			simpleMean: round1(avgSimple)
		},
		tp90: metric(valid.map((p) => p.tp90), totalCalls),
		tp99: metric(valid.map((p) => p.tp99), totalCalls)
	};
});

const out = {
	meta: {
		label: '酒店 hotel/search · SGM 分钟 TP90/TP99 分布',
		app: 'BTripHotel',
		path: 'hotel/search',
		source:
			'SGM api_metric duration=60；TP90/TP99 每个点是一分钟分位值，平均值为按分钟调用量加权的分钟 avg；按 100ms 落入横轴桶；不是请求级原始耗时。',
		note:
			'日期窗口独立统计；TP90/TP99 的均值均为有效分钟值算术平均，和酒店接口统计口径一致；平均值按调用量加权。数据由已通过逐窗口 verify 的 11-16~22 真分钟桶派生。',
		generatedBy: 'scripts/build-hotel-search-sgm-tp90-tp99.cjs',
		builtAt: new Date().toISOString(),
		rawSource: path.relative(ROOT, INPUT)
	},
	windows
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
console.log(`✓ ${path.relative(ROOT, OUT)}`);
for (const w of windows) {
	console.log(
		`  ${w.label}: ${w.pointsInWindow}/${w.expectedMinutes} 分钟 · 有效 ${w.tp90.validMinutes} · calls ${w.tp90.totalCalls} · TP90 ${w.tp90.mean}ms · TP99 ${w.tp99.mean}ms`
	);
}
