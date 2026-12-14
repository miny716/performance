#!/usr/bin/env node
/**
 * 把 weekly/ 下每页每周的 vitals_metric/summary 原始响应，整理成前端直接 import 的表数据。
 * 只搬字段、不重算：lcpTP / lcp / lcpTotal / lcpScore / tti 原样保留，四舍五入交给 UI。
 *
 * 用法：node scripts/build-hotel-lcp-weekly.cjs
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const RAW_DIR = path.join(ROOT, 'src/data/hotel/perf/weekly');
const OUT = path.join(ROOT, 'src/data/hotel/perf/lcp-weekly-20261012-20261122.json');
const APP = 'BTripHotel';

const PAGES = [
	{ key: 'jump', label: '中间页', url: 'https://trip.jd.com/whotel/jump' },
	{ key: 'home', label: '首页', url: 'https://trip.jd.com/whotel' },
	{ key: 'list', label: '列表', url: 'https://trip.jd.com/whotel/list' },
	{ key: 'order', label: '下单', url: 'https://trip.jd.com/whotel/order' }
];

// 自然周（周一 ~ 周日），与日柱窗口 10-12 ~ 11-22 对齐。
const WEEKS = [
	{ key: 'w1', label: '第 1 周', start: '2026-10-12', end: '2026-10-18' },
	{ key: 'w2', label: '第 2 周', start: '2026-10-19', end: '2026-10-25' },
	{ key: 'w3', label: '第 3 周', start: '2026-10-26', end: '2026-11-01' },
	{ key: 'w4', label: '第 4 周', start: '2026-11-02', end: '2026-11-08' },
	{ key: 'w5', label: '第 5 周', start: '2026-11-09', end: '2026-11-15' },
	{ key: 'w6', label: '第 6 周', start: '2026-11-16', end: '2026-11-22' }
];

const compact = (date) => date.replace(/-/g, '');

function readWeek(page, week) {
	const file = path.join(RAW_DIR, `${page.key}-${compact(week.start)}-${compact(week.end)}.json`);
	if (!fs.existsSync(file)) throw new Error(`缺少原始文件：${path.relative(ROOT, file)}`);
	const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
	const d = raw.data;
	return {
		key: week.key,
		start: week.start,
		end: week.end,
		samples: d.lcpTotal ?? null,
		tp50: d.lcpTP?.TP50 ?? null,
		tp75: d.lcpTP?.TP75 ?? null,
		tp90: d.lcpTP?.TP90 ?? null,
		tp95: d.lcpTP?.TP95 ?? null,
		lcp: d.lcp ?? null,
		score: d.lcpScore ?? null,
		tti: d.tti ?? null,
		meta: raw.meta
	};
}

const pages = PAGES.map((p) => {
	const weeks = WEEKS.map((w) => readWeek(p, w));
	return { key: p.key, label: p.label, url: p.url, weeks };
});

const fetchedAt = pages
	.flatMap((p) => p.weeks)
	.map((w) => w.meta.fetchedAt)
	.sort()
	.at(-1);

const out = {
	meta: {
		label: '2026-10-12 ~ 2026-11-22 六个自然周',
		app: APP,
		source: 'vitals_metric/summary：每页每周一个窗口，周内全部样本重算分位（lcpTP / lcp / lcpTotal 原样搬运）',
		rawFiles: 'src/data/hotel/perf/weekly/<page>-<start>-<end>.json',
		generatedBy: 'scripts/build-hotel-lcp-weekly.cjs',
		fetchedAt,
		note: '周窗口为周一 00:00 ~ 下周一 00:00（UTC+8，7 个自然日）。P95 是周内全部 LCP 样本的 95 分位，不是各日 P95 再平均；未做任何二次聚合、不补点。'
	},
	weeks: WEEKS,
	pages
};

fs.writeFileSync(OUT, JSON.stringify(out, null, '\t') + '\n');
console.log(`✓ ${path.relative(ROOT, OUT)}`);
for (const p of pages) {
	console.log(
		`  ${p.label.padEnd(4)} ` +
			p.weeks.map((w) => `${w.key}:${Math.round(w.tp95)}ms/${w.samples}`).join('  ')
	);
}
