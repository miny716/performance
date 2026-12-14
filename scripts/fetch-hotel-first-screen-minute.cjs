/**
 * 酒店首屏 —— 分钟级原始数据批量取数
 *
 * 为什么要分钟级：尾部均值口径先把每个分钟桶当成一个样本，取 LCP ≥ 样本级 TP95 的尾部分钟，
 * 再对同一批分钟逐段求均值。全天查 duration=60 会被 SGM 聚合成更粗的桶，所以必须 2.5h 分块查。
 *
 *   node scripts/fetch-hotel-first-screen-minute.cjs [--start 20261012 --end 20261018]
 *        [--only vitals-home,page-home,api-getCurrentUser] [--pages home,jump] [--force]
 *
 * 默认窗口 20261012~20261018；产物文件名带窗口，多窗口共存。
 * 每个窗口独立重查做对抗验证；分片缓存在 .cache/hotel-first-screen/（可断点续跑）。
 */
const fs = require('fs');
const path = require('path');
const SgmOpenApi = require('@jd/sgm-web/open-api');

const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'src/data/hotel/sgm/first-screen/minute');
const CACHE_DIR = path.join(ROOT, '.cache/hotel-first-screen');

const APP_ID = process.env.SGM_OPENAPI_APP_ID || '1c0899785a86ec50377a9480c7354187';
const SECRET = process.env.SGM_OPENAPI_SECRET || '4cebdf75294ad8525b9aa21c0e502494';
const BASE_SERVER = process.env.SGM_API_SERVER || 'http://phevos.jdfin.local';
const BASE = '/api/sgm.console.web';

const APP = 'BTripHotel';
const WINDOW_SEC = 2.5 * 3600;
const CONCURRENCY = Number(process.env.HOTEL_FETCH_CONCURRENCY || 2);
const MIN_GAP_MS = 200;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 有路由级 vitals 的四页；详情页无路由级样本，不做拆解。 */
const PAGES = {
	home: 'https://trip.jd.com/whotel',
	jump: 'https://trip.jd.com/whotel/jump',
	list: 'https://trip.jd.com/whotel/list',
	order: 'https://trip.jd.com/whotel/order'
};

/** 中间页/列表首屏接口链用到的全部接口（基础节点 21 个 + 列表运行期节点 3 个）。 */
const APIS = [
	'csc/jwt',
	'csc/saveBizDataInfo',
	'csc/basics/user/getCurrentUser',
	'csc/basics/company/findCompanyById',
	'csc/companyConfig/getApplyConfig',
	'csc/basics/applicationForm/findByTravelTypeAndUserId',
	'csc/companyConfig/getWhiteUserIdList',
	'csc/standard/secretaryRule/findUserInfoByNew',
	'csc/basics/rank/findRankApprove',
	'csc/basics/company/new/canPay',
	'csc/criteria/hotel/listByCityCodeWithSceneCascading',
	'hotel/search',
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

/** replace 进入列表后，与 hotel/search 并行、参与首屏卡片的运行期接口。 */
const LIST_RUNTIME_APIS = [
	{ id: 'api-filterList', path: 'hotel/filter/list' },
	{ id: 'api-locationCategory', path: 'hotel/bim/locationCategory' },
	{ id: 'api-findLandmarkByCategory', path: 'hotel/bim/findLandmarkByCategory' }
];


const apiId = (p) => 'api-' + p.split('/').filter(Boolean).pop();

function metricsOf(pages) {
	const out = [];
	for (const key of pages) {
		out.push({ id: `vitals-${key}`, api: 'vitals_metric', timeField: 'logTime', params: { url: PAGES[key] }, kind: 'vitals' });
		out.push({ id: `page-${key}`, api: 'page_metric', timeField: 'time', params: { url: PAGES[key] }, kind: 'page' });
	}
	for (const p of APIS) out.push({ id: apiId(p), api: 'api_metric', timeField: 'time', params: { server_path_like: p }, kind: 'api' });
	for (const a of LIST_RUNTIME_APIS)
		out.push({ id: a.id, api: 'api_metric', timeField: 'time', params: { server_path_like: a.path }, kind: 'api' });
	return out;
}

const args = process.argv.slice(2);
const argVal = (n) => {
	const i = args.indexOf(n);
	return i >= 0 ? args[i + 1] : null;
};
const FORCE = args.includes('--force');
const ONLY = argVal('--only') ? new Set(argVal('--only').split(',').map((s) => s.trim())) : null;
const PAGES_SEL = argVal('--pages') ? argVal('--pages').split(',').map((s) => s.trim()) : Object.keys(PAGES);
const RANGE = { start: argVal('--start') || '20261012', end: argVal('--end') || '20261018' };

for (const key of PAGES_SEL) if (!PAGES[key]) throw new Error(`未知页面 ${key}，可选：${Object.keys(PAGES).join(',')}`);

function dateToUtcStartSec(d) {
	return Math.floor(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8) - 1, 16, 0, 0) / 1000);
}
const RANGE_START = dateToUtcStartSec(RANGE.start);
const RANGE_END = dateToUtcStartSec(RANGE.end) + 86400;

const WINDOWS = [];
for (let s = RANGE_START; s < RANGE_END; s += WINDOW_SEC) {
	WINDOWS.push({ start: s, end: Math.min(s + WINDOW_SEC, RANGE_END) });
}

/** 浮点容差深比较：分位数是并行聚合，重查会在末位抖动（相对 1e-12），精确比较会误判。 */
function deepClose(a, b, tol = 1e-6) {
	if (typeof a === 'number' && typeof b === 'number') {
		if (Number.isNaN(a) && Number.isNaN(b)) return true;
		return Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
	}
	if (Array.isArray(a) || Array.isArray(b)) {
		if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
		return a.every((x, i) => deepClose(x, b[i], tol));
	}
	if (a && b && typeof a === 'object' && typeof b === 'object') {
		const ka = Object.keys(a).sort();
		const kb = Object.keys(b).sort();
		if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false;
		return ka.every((k) => deepClose(a[k], b[k], tol));
	}
	return a === b;
}

async function call(m, w, retries = 6) {
	let lastErr;
	for (let attempt = 1; attempt <= retries; attempt++) {
		try {
			// 每次新建实例：官方客户端复用会复用签名时间戳，网关判重放。
			const c = new SgmOpenApi(APP_ID, SECRET);
			const data = await c.get(BASE_SERVER + `${BASE}/${m.api}`, {
				app: APP,
				duration: '60',
				start_second: String(w.start),
				end_second: String(w.end),
				...m.params
			});
			if (data === null || data === undefined) throw new Error('SGM 返回空（疑似限流/验签失败）');
			if (!Array.isArray(data) && typeof data === 'object' && !Object.keys(data).length) {
				throw new Error('SGM 返回空对象（疑似限流/验签失败）');
			}
			return Array.isArray(data) ? data : [];
		} catch (e) {
			lastErr = e;
			await sleep(500 * attempt + Math.floor(Math.random() * 300));
		}
	}
	throw lastErr;
}

/** 结构健全性：时间戳合法、数值非负、接口分位数单调 */
function structureCheck(points, m) {
	const bad = [];
	for (const p of points) {
		if (!p || typeof p[m.timeField] !== 'number') {
			bad.push({ type: 'bad-time', p });
			continue;
		}
		if (m.kind === 'api') {
			if (p.total < 0 || p.avg < 0 || p.tp90 < 0 || p.tp99 < 0) bad.push({ type: 'negative', p });
			// SGM 在部分低样本分钟会把未产出的 tp99 写成 0；这里只校验真正产出的分位。
			// 0 分位原样保留，并在 dataIntegrity.tp99ZeroWithTp90 里计数，不能用它做分位分析。
			if (
				typeof p.tp99 === 'number' &&
				typeof p.tp90 === 'number' &&
				p.tp99 > 0 &&
				p.tp99 + 0.001 < p.tp90
			)
				bad.push({ type: 'tp99<tp90', p });
		} else if (m.kind === 'page') {
			if (p.total < 0 || p.costAvg < 0) bad.push({ type: 'negative', p });
		} else if (m.kind === 'vitals') {
			if (typeof p.lcp === 'number' && p.lcp < 0) bad.push({ type: 'negative-lcp', p });
		}
	}
	return bad;
}

async function fetchVerified(m, w) {
	const points = await call(m, w);
	const bad = structureCheck(points, m);
	if (bad.length) throw new Error(`结构异常 ${bad.length} 处: ${JSON.stringify(bad.slice(0, 2))}`);

	// 对抗验证：独立重查同参数，排序后逐项深比较
	let err = null;
	for (let attempt = 1; attempt <= 3; attempt++) {
		try {
			const again = await call(m, w);
			const a = [...points].sort((x, y) => x[m.timeField] - y[m.timeField]);
			const b = [...again].sort((x, y) => x[m.timeField] - y[m.timeField]);
			if (!deepClose(a, b)) {
				let where = `${a.length} vs ${b.length}`;
				for (let i = 0; i < Math.min(a.length, b.length); i++) {
					if (deepClose(a[i], b[i])) continue;
					const keys = new Set([...Object.keys(a[i] || {}), ...Object.keys(b[i] || {})]);
					const badKeys = [...keys].filter((k) => !deepClose(a[i][k], b[i][k]));
					where = `t=${new Date(a[i][m.timeField]).toISOString()} 字段 ${badKeys.join(',')}`;
					break;
				}
				throw new Error(`重查不一致: ${where}`);
			}
			return points;
		} catch (e) {
			err = e;
			await sleep(800 * attempt);
		}
	}
	throw new Error('对抗验证失败: ' + (err && err.message));
}

async function processWindow(m, w) {
	const file = path.join(CACHE_DIR, 'shards', m.id, `${w.start}-${w.end}.json`);
	if (!FORCE && fs.existsSync(file)) {
		try {
			const c = JSON.parse(fs.readFileSync(file, 'utf8'));
			if (c.meta && c.meta.verified) return { cached: true, points: c.data };
		} catch {
			/* 缓存坏了，重取 */
		}
	}
	await sleep(MIN_GAP_MS);
	const points = await fetchVerified(m, w);
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(
		file,
		JSON.stringify({
			meta: { ...m.params, api: m.api, start_second: w.start, end_second: w.end, duration: '60', verified: true, fetchedAt: new Date().toISOString() },
			data: points
		})
	);
	return { cached: false, points };
}

async function runPool(tasks, n) {
	let i = 0;
	const out = new Array(tasks.length);
	await Promise.all(
		Array.from({ length: n }, async () => {
			while (i < tasks.length) {
				const k = i++;
				out[k] = await tasks[k]();
			}
		})
	);
	return out;
}

async function main() {
	const metrics = metricsOf(PAGES_SEL).filter((m) => !ONLY || ONLY.has(m.id));
	fs.mkdirSync(OUT_DIR, { recursive: true });
	console.log(`[hotel-min] ${metrics.length} 条序列 × ${WINDOWS.length} 窗口（2.5h），并发 ${CONCURRENCY}`);

	for (const m of metrics) {
		let cachedCount = 0;
		const tasks = WINDOWS.map((w) => async () => {
			for (let attempt = 1; attempt <= 3; attempt++) {
				try {
					const r = await processWindow(m, w);
					if (r.cached) cachedCount++;
					return r.points;
				} catch (e) {
					if (attempt === 3) throw new Error(`[${m.id}] 窗口 ${w.start} 失败: ${e.message}`);
					await sleep(1500 * attempt);
				}
			}
		});
		const results = await runPool(tasks, CONCURRENCY);

		// 合并去重（窗口边界可能重复返回同一分钟）
		const byTime = new Map();
		for (const pts of results) for (const p of pts) byTime.set(p[m.timeField], p);
		const merged = [...byTime.values()].sort((a, b) => a[m.timeField] - b[m.timeField]);

		// 采集缺口：按分钟枚举应有点位，如实记录缺失，绝不补点
		const expected = (RANGE_END - RANGE_START) / 60;
		const missing = [];
		for (let t = RANGE_START; t < RANGE_END; t += 60) {
			if (!byTime.has(t * 1000)) missing.push(new Date(t * 1000).toISOString());
		}
		// SGM end_second 含端点：会多返回结束边界那 1 个分钟（属窗口外）。原数保留，统计按网格内点数计。
		const grid = merged.filter((p) => p[m.timeField] >= RANGE_START * 1000 && p[m.timeField] < RANGE_END * 1000);
		const boundary = merged.length - grid.length;

		const out = {
			meta: {
				app: APP,
				api: m.api,
				...m.params,
				range: `${RANGE.start} ~ ${RANGE.end} (UTC+8)`,
				caliber:
					'真分钟桶（2.5h 窗口 duration=60，合并去重，未聚合）。每个窗口均已独立重查对抗验证。SGM end_second 含端点，原数多带结束边界 1 个窗口外分钟，分析时按 [start, end) 过滤。',
				timeField: m.timeField,
				fetchedAt: new Date().toISOString().slice(0, 10),
				dataIntegrity: {
					expectedMinutes: expected,
					gotMinutes: grid.length,
					boundaryPoints: boundary,
					missingMinutes: missing.length,
					coveragePct: +((grid.length / expected) * 100).toFixed(2),
					tp99ZeroWithTp90: grid.filter((p) => p.tp99 === 0 && p.tp90 > 0).length,
					missingNote: 'SGM 采集缺口，如实断点，不补值不插值。boundaryPoints 为 SGM 端点含入多返回的窗口外分钟数。',
					missingSample: missing.slice(0, 5)
				}
			},
			data: merged
		};
		const outFile = path.join(OUT_DIR, `${m.id}-minute-${RANGE.start}-${RANGE.end}.json`);
		fs.writeFileSync(outFile, JSON.stringify(out));
		console.log(
			`  ✓ ${m.id.padEnd(30)} ${String(grid.length).padStart(5)}/${expected} 分钟 (${out.meta.dataIntegrity.coveragePct}%)，边界点 ${boundary}  缓存命中 ${cachedCount}/${WINDOWS.length}`
		);
	}
	console.log(`\n输出目录 ${path.relative(ROOT, OUT_DIR)}`);
}

main().catch((e) => {
	console.error('✗ ' + e.message);
	process.exit(1);
});
