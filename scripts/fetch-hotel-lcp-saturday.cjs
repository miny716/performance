#!/usr/bin/env node
/**
 * 酒店四页「每个周六 00:00–17:30」的 LCP summary 原数。
 *
 * 每页每个周六调用一次 vitals_metric/summary，保留 lcpTotal、lcp、lcpTP、lcpScore 等原字段，
 * 不做二次聚合。取数、签名、落盘与 verify 全部由 .claude/skills/sgm-fetch 的权威脚本完成。
 *
 * 用法：node scripts/fetch-hotel-lcp-saturday.cjs [--no-verify] [--force]
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FETCH = path.join(ROOT, '.claude/skills/sgm-fetch/scripts/sgm-fetch.cjs');
const OUT_DIR = 'src/data/hotel/perf/saturday-window';
const APP = 'BTripHotel';

const PAGES = [
	{ key: 'home', label: '首页', url: 'https://trip.jd.com/whotel' },
	{ key: 'jump', label: '中间页', url: 'https://trip.jd.com/whotel/jump' },
	{ key: 'list', label: '列表', url: 'https://trip.jd.com/whotel/list' },
	{ key: 'order', label: '下单', url: 'https://trip.jd.com/whotel/order' }
];

// 2026-10-17 起每个周六，窗口固定为 00:00–17:30（UTC+8）。
const SATURDAYS = ['20261017', '20261024', '20261031', '20261107', '20261114'];

const args = process.argv.slice(2);
const verify = !args.includes('--no-verify');
const force = args.includes('--force');

function startSecond(date) {
	return Date.UTC(
		+date.slice(0, 4),
		+date.slice(4, 6) - 1,
		+date.slice(6, 8),
		-8,
		0,
		0
	) / 1000;
}

const END_SECOND_OFFSET = 17.5 * 60 * 60;

function run(argv) {
	const r = spawnSync(process.execPath, [FETCH, ...argv], { cwd: ROOT, stdio: 'inherit' });
	return r.status === 0;
}

fs.mkdirSync(path.join(ROOT, OUT_DIR), { recursive: true });

let failed = 0;
for (const page of PAGES) {
	for (const date of SATURDAYS) {
		const out = `${OUT_DIR}/${page.key}-${date}.json`;
		const abs = path.join(ROOT, out);
		const exists = fs.existsSync(abs);
		if (exists && !force) {
			console.log(`↷ 跳过已存在 ${out}`);
		} else {
			if (exists) fs.unlinkSync(abs);
			const start = startSecond(date);
			const ok = run([
				'fetch',
				'--api',
				'vitals_metric/summary',
				'--app',
				APP,
				'--start',
				date,
				'--set',
				`end_second=${start + END_SECOND_OFFSET}`,
				'--url',
				page.url,
				'--out',
				out
			]);
			console.log(`${ok ? '✓' : '✗'} fetch ${out}`);
			if (!ok) {
				failed++;
				continue;
			}
		}

		if (verify) {
			const ok = run(['verify', '--file', out]);
			console.log(`${ok ? '✓' : '✗'} verify ${out}`);
			if (!ok) failed++;
		}
	}
}

console.log(failed ? `\n${failed} 个文件未通过，数据不可用` : '\n全部取数 + 验证通过');
process.exit(failed ? 1 : 0);
