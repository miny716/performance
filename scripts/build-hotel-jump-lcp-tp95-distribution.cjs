#!/usr/bin/env node
/**
 * 中间页 /whotel/jump 每日 LCP TP95 分布对比（500ms）。
 *
 * 数据源：scripts/fetch-hotel-first-screen-minute.cjs 产出的真分钟 vitals 文件，
 * 每个点取该分钟的 lcpTP.TP95，再按 500ms 分桶统计分钟数/占比。
 *
 * 对比日期：优化灰度前一天 vs 优化全量后一天。
 * 输出只保留聚合分布，不包含逐分钟明细。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MIN_DIR = path.join(ROOT, 'src/data/hotel/sgm/first-screen/minute');
const OUT = path.join(ROOT, 'src/data/hotel/perf/jump-lcp-tp95-distribution-500ms.json');
const BIN_MS = 500;
const OVERFLOW_MS = 20000;

const comparisons = [
	{
		id: 'opt-1026',
		label: '10.26-10.27 串行接口优化',
		gray: '2026-10-26',
		full: '2026-10-27',
		pre: '2026-10-25',
		post: '2026-10-28'
	},
	{
		id: 'opt-1027-merge',
		label: '10.29-10.30 接口合并',
		gray: '2026-10-29',
		full: '2026-10-30',
		pre: '2026-10-28',
		post: '2026-10-31'
	},
	{
		id: 'opt-1112',
		label: '11.12-11.13 登录态复用 / 地图懒初始化 / 定位并行',
		gray: '2026-11-12',
		full: '2026-11-13',
		pre: '2026-11-11',
		post: '2026-11-14'
	},
	{
		id: 'opt-1114',
		label: '11.14-11.15 search 接口预取',
		gray: '2026-11-14',
		full: '2026-11-15',
		pre: '2026-11-13',
		post: '2026-11-16'
	}
];

function compact(date) {
	return date.replace(/-/g, '');
}
function dayStart(date) {
	return Date.parse(`${date}T00:00:00+08:00`);
}
function loadDay(date) {
	const d = compact(date);
	const file = path.join(MIN_DIR, `vitals-jump-minute-${d}-${d}.json`);
	const json = JSON.parse(fs.readFileSync(file, 'utf8'));
	const start = dayStart(date);
	const end = start + 24 * 3600e3;
	const values = json.data
		.filter((p) => p.logTime >= start && p.logTime < end)
		.map((p) => p.lcpTP?.TP95)
		.filter((v) => Number.isFinite(v) && v > 0);
	if (!values.length) throw new Error(`无有效分钟 TP95：${date}`);
	return { date, file: path.relative(ROOT, file), values };
}

function distribution(values) {
	const n = values.length;
	const bins = [];
	for (let from = 0; from < OVERFLOW_MS; from += BIN_MS) {
		const to = from + BIN_MS;
		const count = values.filter((v) => v >= from && v < to).length;
		bins.push({
			from,
			to,
			label: `${(from / 1000).toFixed(1)}–${(to / 1000).toFixed(1)}s`,
			count,
			share: n ? +((count / n) * 100).toFixed(3) : 0
		});
	}
	const overflowCount = values.filter((v) => v >= OVERFLOW_MS).length;
	bins.push({
		from: OVERFLOW_MS,
		to: null,
		label: '≥20s',
		count: overflowCount,
		share: n ? +((overflowCount / n) * 100).toFixed(3) : 0
	});
	return { n, bins };
}

const allDates = [...new Set(comparisons.flatMap((c) => [c.pre, c.post]))].sort();
const days = Object.fromEntries(allDates.map((date) => [date, loadDay(date)]));
const outComparisons = comparisons.map((c) => {
	const pre = distribution(days[c.pre].values);
	const post = distribution(days[c.post].values);
	return {
		...c,
		preCount: pre.n,
		postCount: post.n,
		bins: pre.bins.map((bin, i) => ({
			from: bin.from,
			to: bin.to,
			label: bin.label,
			preCount: bin.count,
			preShare: bin.share,
			postCount: post.bins[i].count,
			postShare: post.bins[i].share
		}))
	};
});

const out = {
	meta: {
		label: '中间页 /whotel/jump 每日 LCP TP95 分布对比 · 500ms',
		app: 'BTripHotel',
		url: 'https://trip.jd.com/whotel/jump',
		source: 'SGM vitals_metric duration=60，2.5h 分块取真分钟桶；每个点取 lcpTP.TP95',
		binMs: BIN_MS,
		overflowMs: OVERFLOW_MS,
		rule: '按每天的分钟 TP95 值统计 0–20s 的 500ms 分桶；≥20s 合并为溢出桶；占比为该日有效分钟内的百分比。',
		generatedBy: 'scripts/build-hotel-jump-lcp-tp95-distribution.cjs',
		generatedAt: new Date().toISOString(),
		days: Object.fromEntries(
			allDates.map((date) => [
				date,
				{ n: days[date].values.length, file: days[date].file }
			])
		)
	},
	comparisons: outComparisons
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
console.log(`✓ ${path.relative(ROOT, OUT)}`);
for (const c of outComparisons) {
	console.log(`  ${c.label}: ${c.pre} n=${c.preCount} → ${c.post} n=${c.postCount}`);
}
