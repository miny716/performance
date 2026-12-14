#!/usr/bin/env node
/**
 * 单用户单次 /whotel/jump 访问的脱敏性能瀑布 + 4 段首屏拆解。
 *
 * 数据源（SGM log，按 userId 过滤，单日窗口）：
 *   type=2 导航时间线（ttfb/dom/load 等）
 *   type=1 API 网络时间线（fetch/xhr）
 *   type=5 静态资源时间线（js/css/img/link）
 *   type=6 Web Vitals 指标（LCP/FCP/FP/TTFB...）
 *
 * 所有记录按 originTime + webviewId 归到同一次页面加载。输出脱敏：
 * 不落 userId / ip / deviceId / userAgent / sessionId / webviewId / 带 token 的完整 URL，
 * 资源只保留 domain+path（或 simpleResource 的掩码 URL）。
 *
 * 用法：
 *   node scripts/build-hotel-jump-lcp-waterfall.cjs --user jd_xxx --date 20261122 --time 23:10:53 [--out path]
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FETCH = path.join(ROOT, '.claude/skills/sgm-fetch/scripts/sgm-fetch.cjs');
const APP = 'BTripHotel';
const TZ = 8 * 3600e3;

const argv = process.argv.slice(2);
const argOf = (name, fallback) => {
	const i = argv.indexOf(`--${name}`);
	return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const USER = argOf('user', '');
const DATE = argOf('date', '20261122');
const TIME = argOf('time', '23:10:53');
const OUT = path.join(ROOT, argOf('out', `src/data/hotel/perf/jump-lcp-waterfall-${DATE}-${TIME.replace(/:/g, '')}.json`));

if (!USER) {
	console.error('需要 --user <userId>');
	process.exit(1);
}

function dayStartMs(compact) {
	const y = +compact.slice(0, 4), m = +compact.slice(4, 6) - 1, d = +compact.slice(6, 8);
	return Date.UTC(y, m, d) - TZ;
}
const START_MS = dayStartMs(DATE);
const END_MS = START_MS + 24 * 3600e3;

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jump-waterfall-'));

function run(args) {
	const r = spawnSync(process.execPath, [FETCH, ...args], {
		cwd: ROOT,
		stdio: 'ignore',
		env: { ...process.env, SGM_API_SERVER: process.env.SGM_API_SERVER || 'http://172.23.193.38' }
	});
	return r.status === 0;
}

function fetchType(type) {
	const file = path.join(TMP, `type${type}.json`);
	const ok = run([
		'fetch', '--api', 'log', '--app', APP,
		'--set', `type=${type}`,
		'--set', `userId=${USER}`,
		'--set', `startTime=${START_MS}`,
		'--set', `endTime=${END_MS}`,
		'--set', 'size=10000',
		'--out', file
	]);
	if (!ok || !fs.existsSync(file)) throw new Error(`fetch type=${type} failed`);
	return JSON.parse(fs.readFileSync(file, 'utf8')).data || [];
}

const t2 = fetchType(2);
const t1 = fetchType(1);
const t5 = fetchType(5);
const t6 = fetchType(6);

// 目标页面加载：jump 硬导航，时间匹配 --time。
const nav = t2.find(
	(r) =>
		r.type === 'navigate' &&
		r.simpleUrl === 'https://trip.jd.com/whotel/jump' &&
		new Date(r.originTime + TZ).toISOString().slice(11, 19) === TIME
);
if (!nav) throw new Error(`未找到 ${TIME} 的 jump navigate 记录`);
const O = nav.originTime;
const W = nav.webviewId;

const sameLoad = (r) => r.originTime === O && r.webviewId === W;
const isJumpList = (r) => r.simpleUrl === 'https://trip.jd.com/whotel/jump' || r.simpleUrl === 'https://trip.jd.com/whotel/list';

function cleanPath(p) {
	return String(p || '')
		.replace(/\?.*$/, '')
		.replace(/(accessToken|token|seckey|sign|ak)=[^&/]*/gi, '$1=***');
}

const resources = [];
for (const r of t1.filter(sameLoad).filter(isJumpList)) {
	if ((r.startTime || 0) > 6000) continue;
	resources.push({
		kind: 'api',
		name: cleanPath(r.fullPath || r.simpleServerPath),
		page: r.simpleUrl.includes('/list') ? 'list' : 'jump',
		start: Math.round(r.startTime || 0),
		end: Math.round(r.responseEnd || 0),
		cost: Math.round(r.cost || 0),
		status: r.status,
		type: r.requestType || 'fetch',
		size: r.encodedBodySize || 0
	});
}
for (const r of t5.filter(sameLoad).filter(isJumpList)) {
	if ((r.startTime || 0) > 6000) continue;
	resources.push({
		kind: 'static',
		name: cleanPath(r.simpleResource || r.resource),
		page: r.simpleUrl.includes('/list') ? 'list' : 'jump',
		start: Math.round(r.startTime || 0),
		end: Math.round(r.responseEnd || 0),
		cost: Math.round(r.cost || 0),
		status: r.status,
		type: r.initiatorType || 'other',
		size: r.encodedBodySize || 0
	});
}
resources.sort((a, b) => a.start - b.start || a.end - b.end);

const metrics = t6.filter(sameLoad).map((r) => ({
	name: r.name,
	value: Math.round((r.value || 0) * 10) / 10,
	at: Math.round((r.name === 'LCP' ? r.value : r.startTime) || 0)
}));
const metricOf = (n) => metrics.find((m) => m.name === n)?.value ?? null;

// 4 段拆解（沿用「中间页进入列表首屏」口径）
// responseStart 缺失时（常见于部分 SDK 版本），ttfbTime 与 transTime 都会回退成 responseEnd，
// 直接相加会重复计算 HTML 请求耗时；此时用 responseEnd 计一次。
const htmlFetch = nav.responseStart > 0
	? (nav.ttfbTime || 0) + (nav.transTime || 0)
	: (nav.responseEnd || 0);
const reqRes = (nav.dnsTime || 0) + (nav.connectTime || 0) + (nav.sslTime || 0) + htmlFetch + (nav.resTime || 0);
const exec = nav.domTime || 0;
const apiCost = (suffix, preferFirst = true) => {
	const list = resources.filter((r) => r.kind === 'api' && r.name.endsWith(suffix)).sort((a, b) => a.start - b.start);
	if (!list.length) return 0;
	return preferFirst ? list[0].cost : Math.max(...list.map((r) => r.cost));
};
const getCurrentUser = apiCost('/findCurrentUser');
const authGroup = Math.max(
	apiCost('/findCompanyById'),
	apiCost('/getApplyConfig'),
	apiCost('/findByTravelTypeAndUserId')
);
const criteria = apiCost('/listByCityCodeWithSceneCascading');
const searchGroup = Math.max(
	apiCost('/hotel/search'),
	apiCost('/hotel/filter/list'),
	apiCost('/hotel/bim/locationCategory'),
	apiCost('/hotel/bim/findLandmarkByCategory')
);
const api = getCurrentUser + authGroup + criteria + searchGroup;
const lcp = metricOf('LCP') || 0;
const render = lcp - reqRes - exec - api;
const pct = (v) => (lcp ? Math.round((v / lcp) * 1000) / 10 : 0);

const out = {
	meta: {
		label: '中间页 /whotel/jump 单次访问瀑布（已脱敏）',
		date: DATE,
		time: TIME,
		userLabel: '指定用户（userId 已脱敏）',
		source: 'SGM log type=2(导航)/1(API)/5(静态资源)/6(Web Vitals)',
		lcp,
		fcp: metricOf('FCP'),
		ttfb: metricOf('TTFB'),
		loadEnd: Math.round(nav.loadEventEnd || 0),
		navType: nav.type,
		note: '按 originTime+webviewId 归到同一次页面加载；输出已脱敏，不含 userId/ip/deviceId/userAgent/sessionId/webviewId 或带 token 的 URL。'
	},
	navigation: [
		{ key: 'ttfb', label: 'TTFB / HTML 首字节', start: 0, end: Math.round(nav.responseEnd || 0) },
		{ key: 'dom', label: 'DOM 解析执行', start: Math.round(nav.responseEnd || 0), end: Math.round(nav.domInteractive || 0) },
		{ key: 'subres', label: '子资源加载', start: Math.round(nav.domInteractive || 0), end: Math.round(nav.domComplete || 0) },
		{ key: 'load', label: 'load 事件', start: Math.round(nav.loadEventStart || 0), end: Math.round(nav.loadEventEnd || 0) }
	],
	resources,
	metrics,
	phases4: [
		{ key: 'req', label: '① 请求资源', ms: Math.round(reqRes * 10) / 10, share: pct(reqRes) },
		{ key: 'exec', label: '② 代码执行&准备参数', ms: Math.round(exec * 10) / 10, share: pct(exec) },
		{ key: 'api', label: '③ 接口耗时', ms: Math.round(api * 10) / 10, share: pct(api) },
		{ key: 'render', label: '④ 逻辑处理&渲染', ms: Math.round(render * 10) / 10, share: pct(render) }
	],
	phases4Detail: [
		{ label: 'getCurrentUser', ms: getCurrentUser },
		{ label: 'max(findCompanyById, getApplyConfig, findByTravelTypeAndUserId)', ms: authGroup },
		{ label: '差标 listByCityCodeWithSceneCascading', ms: criteria },
		{ label: 'max(hotel/search, filter/list, locationCategory, findLandmarkByCategory)', ms: searchGroup }
	],
	navRaw: {
		dns: nav.dnsTime, connect: nav.connectTime, ssl: nav.sslTime, ttfb: nav.ttfbTime,
		trans: nav.transTime, res: nav.resTime, dom: nav.domTime, fpt: nav.fptTime,
		dcl: nav.domContentLoadedEventStart, domComplete: nav.domComplete, loadEnd: nav.loadEventEnd
	}
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
fs.rmSync(TMP, { recursive: true, force: true });
console.log('✓', path.relative(ROOT, OUT), '| resources', resources.length, '| LCP', lcp, 'ms');
console.log('  4段:', out.phases4.map((p) => `${p.label}=${p.ms}ms(${p.share}%)`).join(' '));
