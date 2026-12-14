#!/usr/bin/env node
/**
 * 一次性核查脚本：打印聚合接口上线（2026-10-29 21:38）前后，7 个被聚合单接口与
 * csc/common/getInitInfo 的日调用量 / 日均耗时，以及 10-29、10-30 的小时桶明细。
 * 只做读取与打印，不改任何数据文件。
 */
const fs = require('fs');
const path = require('path');

const DIR = path.resolve(__dirname, '../src/data/hotel/perf');
const read = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const day = (ms) => new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
const hour = (ms) => new Date(ms + 8 * 3600 * 1000).toISOString().slice(5, 16).replace('T', ' ');

const SINGLE = [
	'getCurrentUser',
	'findCompanyById',
	'getApplyConfig',
	'getWhiteUserIdList',
	'findUserInfoByNew',
	'getOutsideTravellerRule',
	'getCriteriaServiceFeeConfig'
];

console.log('=== 日桶：total / avg(ms) ===');
for (const name of [...SINGLE, 'getInitInfo']) {
	const raw = read(`api-daily-${name}-20261026-20261030.json`);
	const rows = raw.data
		.slice()
		.sort((a, b) => a.time - b.time)
		.map((b) => `${day(b.time)} n=${b.total} avg=${b.avg}`);
	console.log(`${name.padEnd(28)} ${rows.join(' | ')}`);
}

console.log('\n=== 小时桶 10-29/10-30：total / avg(ms) ===');
for (const name of [...SINGLE, 'getInitInfo']) {
	const raw = read(`api-hourly-${name}-20261029-20261030.json`);
	const buckets = raw.data.filter((b) => b.total > 0).sort((a, b) => a.time - b.time);
	const before = buckets.filter((b) => b.time < 1793281080000); // < 10-29 21:38
	const after = buckets.filter((b) => b.time >= 1793289600000); // >= 10-30 00:00
	const w = (list) => {
		const n = list.reduce((s, b) => s + b.total, 0);
		if (!n) return 'n=0';
		const avg = list.reduce((s, b) => s + b.avg * b.total, 0) / n;
		return `n=${n} avg=${avg.toFixed(1)}`;
	};
	console.log(`${name.padEnd(28)} 10-29(<21:38) ${w(before).padEnd(22)} 10-30 ${w(after)}`);
}

// 10-30 的小时桶只到当天采集时刻，直接拿「整天 total」和历史整天比会低估；
// 用同一时段（00:00~12:59）在 10-29（上线前）与 10-30（上线后）做逐时对齐比较。
const D29 = 1793203200000;
const D30 = 1793289600000;
const HOURS = 13; // 00:00 ~ 12:59
console.log('\n=== 同时段对齐（00:00~12:59）：10-29 上线前 vs 10-30 上线后 ===');
for (const name of [...SINGLE, 'getInitInfo']) {
	const raw = read(`api-hourly-${name}-20261029-20261030.json`);
	const pick = (base) =>
		raw.data.filter((b) => b.time >= base && b.time < base + HOURS * 3600000);
	const sum = (list) => list.reduce((s, b) => s + b.total, 0);
	const wavg = (list) => {
		const n = sum(list);
		return n ? list.reduce((s, b) => s + b.avg * b.total, 0) / n : 0;
	};
	const a = pick(D29);
	const b = pick(D30);
	const na = sum(a);
	const nb = sum(b);
	const delta = na ? (((nb - na) / na) * 100).toFixed(1) + '%' : '—';
	console.log(
		`${name.padEnd(28)} 10-29 n=${String(na).padEnd(6)} avg=${wavg(a).toFixed(0).padEnd(4)} → 10-30 n=${String(nb).padEnd(6)} avg=${wavg(b).toFixed(0).padEnd(4)} 调用量 ${delta}`
	);
}

// 流量对照组：同时段页面 PV。若页面 PV 同比例下降，则单接口调用量的下降只是流量波动，
// 不能当成聚合生效的证据。
console.log('\n=== 对照组：页面同时段（00:00~12:59）PV 与 onLoad 均值 ===');
const PAGES = [
	['首页', 'page-hourly-whotel-20261026-20261030.json'],
	['中间页', 'page-hourly-whotel-jump-20261026-20261030.json'],
	['列表', 'page-hourly-whotel-list-20261026-20261030.json']
];
for (const [label, file] of PAGES) {
	const raw = read(file);
	const rows = [];
	for (let d = 0; d < 5; d++) {
		const base = 1792944000000 + d * 86400000;
		const list = raw.data.filter((b) => b.time >= base && b.time < base + HOURS * 3600000);
		const n = list.reduce((s, b) => s + b.total, 0);
		const cost = n ? list.reduce((s, b) => s + b.costAvg * b.total, 0) / n : 0;
		rows.push(`${day(base)} pv=${n} onLoad=${cost.toFixed(0)}`);
	}
	console.log(`${label.padEnd(6)} ${rows.join(' | ')}`);
}

console.log('\n=== getInitInfo 小时明细 ===');
for (const b of read('api-hourly-getInitInfo-20261029-20261030.json')
	.data.filter((b) => b.total > 0)
	.sort((a, b) => a.time - b.time)) {
	console.log(`${hour(b.time)} n=${b.total} avg=${b.avg} fail=${b.fail}`);
}