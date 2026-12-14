#!/usr/bin/env node
/**
 * 酒店核心页 daily 数据批量取数：page_metric 10.12–10.18（四段链路）+ vitals 10.19–11.15 全天（LCP）+ page_metric 10.19–11.15 全天（LCP 日柱的每日 PV）。
 * 只是 .claude/skills/sgm-fetch 的批处理外壳：参数、签名、落盘、verify 全部走权威脚本，不复制口径。
 *
 * 用法：node scripts/fetch-hotel-perf-daily.cjs [--only page|vitals|pv|api] [--no-verify]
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

// 五页首屏串行链涉及的全部接口（api_metric daily：avg/total 按天返回，供链路接口段用）
const CHAIN_APIS = [
	'csc/basics/user/getCurrentUser',
	'csc/basics/company/findCompanyById',
	'csc/companyConfig/getApplyConfig',
	'csc/basics/applicationForm/findByTravelTypeAndUserId',
	'csc/companyConfig/getWhiteUserIdList',
	'csc/standard/secretaryRule/findUserInfoByNew',
	'csc/basics/rank/findRankApprove',
	'csc/basics/company/new/canPay',
	'csc/criteria/hotel/availableSceneByCityAndUser',
	'csc/criteria/hotel/listByCityCodeWithSceneCascading',
	'hotel/search',
	'hotel/detail',
	'hotel/hotelRatePlans',
	'csc/basics/channelConfig/getByChannelId',
	'mallHotelOrderWeb/calculateAmount',
	'mallHotelOrderWeb/checkOrderInfo',
	'mallHotelOrderWeb/getPayTypeList',
	'mallHotelOrderWeb/validateOrder',
	'hotel/basics/platformAccountApply/status',
	'csc/companyConfig/getHotelSexControlConfig',
	'csc/criteria/hotel/listByCityCodeWithScene',
	'csc/basics/user/findByIdsIsRank'
];

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const verify = !args.includes('--no-verify');

// LCP 日柱窗口：四页 vitals 日桶，覆盖到 11-18 23:59:59（UTC+8 完整自然日）。
const VITALS_START = '20261019';
const VITALS_END = '20261118';

function run(argv) {
	const r = spawnSync(process.execPath, [FETCH, ...argv], { cwd: ROOT, stdio: 'inherit' });
	return r.status === 0;
}

function fetchJob(api, extra, outName, start, end, opts = {}) {
	const out = `${OUT_DIR}/${outName}`;
	const ok = run([
		'fetch',
		'--api',
		api,
		'--app',
		APP,
		'--start',
		start,
		'--end',
		end,
		'--duration',
		'86400',
		...extra,
		...((opts.set || []).flatMap((kv) => ['--set', kv])),
		'--out',
		out
	]);
	console.log(`${ok ? '✓' : '✗'} fetch ${outName}`);
	return { out, ok };
}

const jobs = [];
if (!only || only === 'page') {
	for (const p of PAGES) {
		jobs.push(fetchJob('page_metric', ['--url', p.url], `page-daily-${p.key}-20261012-20261018.json`, '20261012', '20261018'));
	}
	// 详情页是参数化路由，vitals 无路由级样本，page_metric 用 url_like 子串覆盖
	jobs.push(
		fetchJob('page_metric', ['--set', 'url_like=whotel/detail'], 'page-daily-detail-20261012-20261018.json', '20261012', '20261018')
	);
}
if (!only || only === 'vitals') {
	for (const p of PAGES) {
		jobs.push(
			fetchJob(
				'vitals_metric',
				['--url', p.url],
				`vitals-daily-${p.key}-${VITALS_START}-${VITALS_END}.json`,
				VITALS_START,
				VITALS_END
			)
		);
	}
}
if (!only || only === 'api') {
	for (const p of CHAIN_APIS) {
		const name = p.split('/').pop();
		jobs.push(fetchJob('api_metric', ['--path', p], `api-daily-${name}-20261012-20261018.json`, '20261012', '20261018'));
	}
}
// LCP 日柱的每日 PV：vitals 日桶不带样本数，取同页 page_metric 的 total（页面加载次数），窗口与 vitals 对齐。
if (!only || only === 'pv') {
	for (const p of PAGES) {
		jobs.push(
			fetchJob(
				'page_metric',
				['--url', p.url],
				`pv-daily-${p.key}-${VITALS_START}-${VITALS_END}.json`,
				VITALS_START,
				VITALS_END
			)
		);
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
