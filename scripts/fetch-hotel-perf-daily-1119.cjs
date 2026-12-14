#!/usr/bin/env node
/**
 * 一次性取数：11-19 完整自然日（00:00～24:00，UTC+8）单日日桶，作为 base（10-19~11-18）之后的增量。
 * 原因：10-19 到 11-19 共 32 天，超过 SGM 单次查询 31 天上限，整窗会返回「资源访问发生降级」。
 * 因此 base 文件（已验证）保持不变，11-19 单日原始文件由数据模块拼接。
 *
 * vitals 日桶 / page_metric 日桶（PV）/ vitals summary（LCP 样本数）各 4 页，全部走 sgm-fetch 权威脚本 + verify。
 * 最后重建 lcp-samples-daily-*-20261019-20261119.json（只搬运逐日 lcpTotal，不聚合）。
 *
 * 用法：node scripts/fetch-hotel-perf-daily-1119.cjs
 */
const { spawnSync } = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FETCH = path.join(ROOT, '.claude/skills/sgm-fetch/scripts/sgm-fetch.cjs');
const OUT_DIR = 'src/data/hotel/perf';
const SAMPLES_DIR = 'src/data/hotel/perf/lcp-samples';
const APP = 'BTripHotel';

const PAGES = [
	{ key: 'home', url: 'https://trip.jd.com/whotel' },
	{ key: 'jump', url: 'https://trip.jd.com/whotel/jump' },
	{ key: 'list', url: 'https://trip.jd.com/whotel/list' },
	{ key: 'order', url: 'https://trip.jd.com/whotel/order' }
];

const DAY = '20261119';

function run(argv) {
	const r = spawnSync(process.execPath, [FETCH, ...argv], { cwd: ROOT, stdio: 'inherit' });
	return r.status === 0;
}

function fetchDay(api, extra, outName, withDuration) {
	const out = `${OUT_DIR}/${outName}`;
	const args = ['fetch', '--api', api, '--app', APP, '--date', DAY];
	if (withDuration) args.push('--duration', '86400');
	args.push(...extra, '--out', out);
	const ok = run(args);
	console.log(`${ok ? '✓' : '✗'} fetch ${outName}`);
	return { out, ok };
}

const jobs = [];
// 完整自然日 11-19：vitals 日桶（LCP TP95）
for (const p of PAGES) {
	jobs.push(fetchDay('vitals_metric', ['--url', p.url], `vitals-daily-${p.key}-${DAY}.json`, true));
}
// 完整自然日 11-19：page_metric 日桶（PV = total）
for (const p of PAGES) {
	jobs.push(fetchDay('page_metric', ['--url', p.url], `pv-daily-${p.key}-${DAY}.json`, true));
}
// 完整自然日 11-19：vitals summary 单日窗口（LCP 样本数，覆盖原 16:30 文件）
for (const p of PAGES) {
	const out = `${SAMPLES_DIR}/${p.key}-${DAY}.json`;
	const ok = run(['fetch', '--api', 'vitals_metric/summary', '--app', APP, '--url', p.url, '--date', DAY, '--out', out]);
	console.log(`${ok ? '✓' : '✗'} fetch samples/${p.key}-${DAY}.json`);
	jobs.push({ out, ok });
}

let failed = 0;
for (const j of jobs) {
	if (!j.ok) { failed++; continue; }
	const r = spawnSync(process.execPath, [FETCH, 'verify', '--file', j.out], { cwd: ROOT, stdio: 'inherit' });
	if (r.status !== 0) failed++;
}

if (!failed) {
	const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/build-hotel-lcp-samples.cjs'), '--start', '20261019', '--end', DAY], { cwd: ROOT, stdio: 'inherit' });
	if (r.status !== 0) failed++;
}

console.log(failed ? `\n${failed} 个文件未通过，数据不可用` : '\n全部取数 + 验证 + 样本序列重建通过');
process.exit(failed ? 1 : 0);
