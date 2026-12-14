#!/usr/bin/env node
/**
 * 酒店四页 LCP 日桶增量取数：vitals_metric 日桶 + page_metric 日桶（PV）。
 * 每个页面按给定日期窗口查询一次，fetch 后逐个 verify。只取原数，不聚合。
 */
const { spawnSync } = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FETCH = path.join(ROOT, '.claude/skills/sgm-fetch/scripts/sgm-fetch.cjs');
const OUT_DIR = 'src/data/hotel/perf';
const APP = 'BTripHotel';
const PAGES = [
	{ key: 'home', url: 'https://trip.jd.com/whotel' },
	{ key: 'jump', url: 'https://trip.jd.com/whotel/jump' },
	{ key: 'list', url: 'https://trip.jd.com/whotel/list' },
	{ key: 'order', url: 'https://trip.jd.com/whotel/order' }
];
const args = process.argv.slice(2);
const val = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const START = val('start', '20261120');
const END = val('end', '20261122');

function run(argv) {
	return spawnSync(process.execPath, [FETCH, ...argv], { cwd: ROOT, stdio: 'inherit' }).status === 0;
}
const jobs = [];
for (const p of PAGES) {
	for (const [api, prefix, extra] of [
		['vitals_metric', 'vitals-daily', []],
		['page_metric', 'pv-daily', []]
	]) {
		const out = `${OUT_DIR}/${prefix}-${p.key}-${START}-${END}.json`;
		const ok = run(['fetch', '--api', api, '--app', APP, '--start', START, '--end', END, '--duration', '86400', '--url', p.url, ...extra, '--out', out]);
		console.log(`${ok ? '✓' : '✗'} ${out}`);
		jobs.push({ out, ok });
	}
}
let failed = 0;
for (const j of jobs) {
	if (!j.ok || !run(['verify', '--file', j.out])) failed++;
}
console.log(failed ? `\n${failed} 个文件未通过，数据不可用` : '\n全部取数 + 验证通过');
process.exit(failed ? 1 : 0);
