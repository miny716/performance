#!/usr/bin/env node
/**
 * 把逐日 vitals_metric/summary 原始响应里的 lcpTotal 抽成四页序列，供 /hotel-perf 的 LCP 日柱 tooltip 样本数。
 * 只做「取值 + 对齐日期」，不聚合、不补点：原始文件必须存在；lcpTotal 缺失时保留 null。
 *
 * 输入：src/data/hotel/perf/lcp-samples/<page>-<YYYYMMDD>.json（scripts/fetch-hotel-lcp-samples.cjs 产出并 verify）
 * 输出：src/data/hotel/perf/lcp-samples-daily-<page>-<START>-<END>.json
 *
 * 用法：node scripts/build-hotel-lcp-samples.cjs --start 20261019 --end 20261125
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const RAW_DIR = path.join(ROOT, 'src/data/hotel/perf/lcp-samples');
const OUT_DIR = path.join(ROOT, 'src/data/hotel/perf');

const PAGES = [
	{ key: 'home', label: '首页', url: 'https://trip.jd.com/whotel' },
	{ key: 'jump', label: '中间页', url: 'https://trip.jd.com/whotel/jump' },
	{ key: 'list', label: '列表', url: 'https://trip.jd.com/whotel/list' },
	{ key: 'order', label: '下单', url: 'https://trip.jd.com/whotel/order' }
];

const argv = process.argv.slice(2);
const argOf = (name, fallback) => {
	const i = argv.indexOf(`--${name}`);
	return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const START = argOf('start', '20261019');
const END = argOf('end', '20261122');

function dates(start, end) {
	const out = [];
	let t = Date.UTC(+start.slice(0, 4), +start.slice(4, 6) - 1, +start.slice(6, 8));
	const endMs = Date.UTC(+end.slice(0, 4), +end.slice(4, 6) - 1, +end.slice(6, 8));
	while (t <= endMs) {
		out.push(new Date(t).toISOString().slice(0, 10).replace(/-/g, ''));
		t += 86400000;
	}
	return out;
}

const ALL_DAYS = dates(START, END);
let failed = 0;

for (const p of PAGES) {
	const days = [];
	for (const d of ALL_DAYS) {
		const file = path.join(RAW_DIR, `${p.key}-${d}.json`);
		if (!fs.existsSync(file)) {
			console.error(`✗ ${p.key} ${d} 原始文件缺失：${path.relative(ROOT, file)}`);
			failed++;
			continue;
		}
		const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
		const total = raw?.data?.lcpTotal;
		if (total != null && (!Number.isInteger(total) || total < 0)) {
			console.error(`✗ ${p.key} ${d} lcpTotal 非法：${JSON.stringify(total)}`);
			failed++;
			continue;
		}
		days.push({
			date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`,
			lcpTotal: Number.isInteger(total) ? total : null
		});
	}
	if (days.length !== ALL_DAYS.length) {
		failed++;
		continue;
	}
	const out = {
		meta: {
			label: p.label,
			url: p.url,
			window: `${START} ~ ${END}`,
			windowEnd: null,
			source: 'vitals_metric/summary 单日窗口的 data.lcpTotal',
			rawFiles: `src/data/hotel/perf/lcp-samples/${p.key}-<YYYYMMDD>.json`,
			generatedBy: 'scripts/build-hotel-lcp-samples.cjs',
			note: '逐日原始 lcpTotal 原样搬运，按 UTC+8 完整自然日对齐；不聚合、不补点，缺失字段保留 null。'
		},
		days
	};
	const file = path.join(OUT_DIR, `lcp-samples-daily-${p.key}-${START}-${END}.json`);
	fs.writeFileSync(file, `${JSON.stringify(out)}\n`);
	const present = days.map((x) => x.lcpTotal).filter((x) => x != null);
	const sum = present.reduce((s, x) => s + x, 0);
	const min = Math.min(...present);
	const max = Math.max(...present);
	console.log(`✓ ${p.key} ${days.length} 天 · 合计 ${sum} · 最少 ${min} · 最多 ${max} → ${path.relative(ROOT, file)}`);
}

process.exit(failed ? 1 : 0);
