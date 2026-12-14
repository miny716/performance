#!/usr/bin/env node
/**
 * 把每个周六 00:00–17:30 的 vitals_metric/summary 原数整理成前端表格数据。
 * 只搬字段，不重算分位：lcpTotal / lcp / lcpTP / lcpScore / score 原样保留。
 *
 * 用法：node scripts/build-hotel-lcp-saturday.cjs
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const RAW_DIR = path.join(ROOT, 'src/data/hotel/perf/saturday-window');
const OUT = path.join(ROOT, 'src/data/hotel/perf/lcp-saturday-window-20261017-20261114.json');
const APP = 'BTripHotel';

const PAGES = [
	{ key: 'jump', label: '中间页', url: 'https://trip.jd.com/whotel/jump' },
	{ key: 'home', label: '首页', url: 'https://trip.jd.com/whotel' },
	{ key: 'list', label: '列表', url: 'https://trip.jd.com/whotel/list' },
	{ key: 'order', label: '下单', url: 'https://trip.jd.com/whotel/order' }
];

const SATURDAYS = ['20261017', '20261024', '20261031', '20261107', '20261114'];

function dateLabel(date) {
	return `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
}

function readSaturday(page, date) {
	const file = path.join(RAW_DIR, `${page.key}-${date}.json`);
	if (!fs.existsSync(file)) throw new Error(`缺少原始文件：${path.relative(ROOT, file)}`);
	const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
	const d = raw.data;
	return {
		date: dateLabel(date),
		samples: d.lcpTotal ?? null,
		lcp: d.lcp ?? null,
		tp50: d.lcpTP?.TP50 ?? null,
		tp75: d.lcpTP?.TP75 ?? null,
		tp90: d.lcpTP?.TP90 ?? null,
		tp95: d.lcpTP?.TP95 ?? null,
		lcpScore: d.lcpScore ?? null,
		score: d.score ?? null,
		meta: raw.meta
	};
}

const pages = PAGES.map((page) => ({
	key: page.key,
	label: page.label,
	url: page.url,
	saturdays: SATURDAYS.map((date) => readSaturday(page, date))
}));

const out = {
	meta: {
		label: '2026-10-17 起每个周六 00:00–17:30',
		app: APP,
		window: '00:00–17:30（UTC+8）',
		source: 'vitals_metric/summary：每页每个周六一个窗口，lcpTotal / lcp / lcpTP / lcpScore 原样搬运',
		rawFiles: 'src/data/hotel/perf/saturday-window/<page>-<YYYYMMDD>.json',
		generatedBy: 'scripts/build-hotel-lcp-saturday.cjs',
		fetchedAt: pages[0].saturdays[0].meta.fetchedAt,
		note: '每个周六固定取 00:00–17:30（UTC+8）的页面级硬加载样本；P95 由该窗口内全部 LCP 样本重算，不是各日再平均。原始响应逐文件 verify，未做二次聚合、不补点。'
	},
	saturdays: SATURDAYS.map(dateLabel),
	pages
};

fs.writeFileSync(OUT, JSON.stringify(out, null, '\t') + '\n');
console.log(`✓ ${path.relative(ROOT, OUT)}`);
for (const p of pages) {
	console.log(
		`  ${p.label.padEnd(4)} ` +
			p.saturdays.map((s) => `${s.date.slice(5)}:${Math.round(s.tp95)}ms/${s.samples}`).join('  ')
	);
}
