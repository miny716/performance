#!/usr/bin/env node
/**
 * 酒店四页「以周为维度」的 LCP 分位：每周一个 vitals_metric/summary 窗口，落盘原始响应。
 * 周窗口是整个区间内全部样本重算分位（不是各日 P95 再平均），所以 lcpTP.TP95 是真正的周级 P95，
 * 同时能拿到 lcpTotal（样本数）与 lcpGoodRate / lcpPoorRate。
 * 只是 .claude/skills/sgm-fetch 的批处理外壳：参数、签名、落盘、verify 全部走权威脚本，不做聚合。
 *
 * 用法：node scripts/fetch-hotel-lcp-weekly.cjs [--no-verify] [--force]
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FETCH = path.join(ROOT, '.claude/skills/sgm-fetch/scripts/sgm-fetch.cjs');
const OUT_DIR = 'src/data/hotel/perf/weekly';
const APP = 'BTripHotel';

const PAGES = [
	{ key: 'home', url: 'https://trip.jd.com/whotel' },
	{ key: 'jump', url: 'https://trip.jd.com/whotel/jump' },
	{ key: 'list', url: 'https://trip.jd.com/whotel/list' },
	{ key: 'order', url: 'https://trip.jd.com/whotel/order' }
];

// 六个自然周，与日柱窗口 10-12 ~ 11-22 对齐（UTC+8，周一到周日）。
const WEEKS = [
	{ start: '20261012', end: '20261018' },
	{ start: '20261019', end: '20261025' },
	{ start: '20261026', end: '20261101' },
	{ start: '20261102', end: '20261108' },
	{ start: '20261109', end: '20261115' },
	{ start: '20261116', end: '20261122' }
];

const args = process.argv.slice(2);
const verify = !args.includes('--no-verify');
const force = args.includes('--force');

function run(argv) {
	const r = spawnSync(process.execPath, [FETCH, ...argv], { cwd: ROOT, stdio: 'inherit' });
	return r.status === 0;
}

fs.mkdirSync(path.join(ROOT, OUT_DIR), { recursive: true });

const jobs = [];
for (const p of PAGES) {
	for (const w of WEEKS) {
		const out = `${OUT_DIR}/${p.key}-${w.start}-${w.end}.json`;
		const exists = fs.existsSync(path.join(ROOT, out));
		if (exists && !force) {
			jobs.push({ out, ok: true, skipped: true });
			continue;
		}
		const ok = run([
			'fetch',
			'--api',
			'vitals_metric/summary',
			'--app',
			APP,
			'--url',
			p.url,
			'--start',
			w.start,
			'--end',
			w.end,
			'--out',
			out
		]);
		console.log(`${ok ? '✓' : '✗'} fetch ${out}`);
		jobs.push({ out, ok });
	}
}

if (!verify) process.exit(0);

let failed = 0;
for (const j of jobs) {
	if (!j.ok) {
		failed++;
		continue;
	}
	const r = spawnSync(process.execPath, [FETCH, 'verify', '--file', j.out], { cwd: ROOT, stdio: 'inherit' });
	if (r.status !== 0) failed++;
}
console.log(failed ? `\n${failed} 个文件未通过，数据不可用` : '\n全部取数 + 验证通过');
process.exit(failed ? 1 : 0);
