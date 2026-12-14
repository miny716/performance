#!/usr/bin/env node
/**
 * 酒店四页每日 LCP 样本数：逐日调 vitals_metric/summary，落盘原始响应的 lcpTotal；11-18 已更新为完整自然日。
 * 日桶（vitals_metric duration=86400）没有样本数字段，只有 summary 有 lcpTotal；
 * 单日窗口与日桶是同一天，且 7 天分块汇总的 lcpTotal 与逐日相加一致（2026-10-12 ~ 11-03 实测）。
 *
 * 只是 .claude/skills/sgm-fetch 的批处理外壳：参数、签名、落盘、verify 全部走权威脚本，不做聚合。
 *
 * 用法：node scripts/fetch-hotel-lcp-samples.cjs [--start YYYYMMDD --end YYYYMMDD] [--no-verify] [--force]
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FETCH = path.join(ROOT, '.claude/skills/sgm-fetch/scripts/sgm-fetch.cjs');
const OUT_DIR = 'src/data/hotel/perf/lcp-samples';
const APP = 'BTripHotel';

const PAGES = [
	{ key: 'home', url: 'https://trip.jd.com/whotel' },
	{ key: 'jump', url: 'https://trip.jd.com/whotel/jump' },
	{ key: 'list', url: 'https://trip.jd.com/whotel/list' },
	{ key: 'order', url: 'https://trip.jd.com/whotel/order' }
];

const args = process.argv.slice(2);
const argOf = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const START = argOf('start', '20261019');
const END = argOf('end', '20261122');
const verify = !args.includes('--no-verify');
const force = args.includes('--force');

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

function run(argv) {
	const r = spawnSync(process.execPath, [FETCH, ...argv], { cwd: ROOT, stdio: 'inherit' });
	return r.status === 0;
}

fs.mkdirSync(path.join(ROOT, OUT_DIR), { recursive: true });

const jobs = [];
for (const p of PAGES) {
	for (const d of dates(START, END)) {
		const out = `${OUT_DIR}/${p.key}-${d}.json`;
		const exists = fs.existsSync(path.join(ROOT, out));
		if (exists && !force) {
			jobs.push({ out, ok: true, skipped: true });
			continue;
		}
		const fetchArgs = [
			'fetch',
			'--api',
			'vitals_metric/summary',
			'--app',
			APP,
			'--url',
			p.url,
			'--date',
			d,
			'--out',
			out
		];
		const ok = run(fetchArgs);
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
