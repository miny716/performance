// 接口聚合优化（POST /mall-web/csc/common/getInitInfo）灰度前后对比。
// 10-29 21:38 灰度、10-30 下午才全量，所以下方的「10-30 00:00~12:59」是灰度已生效、全量未到。
// 上线时间：2026-10-29 21:38（wmhotel MR #458，commit d7df9323 / 220c8262 / b8d48e97）。
// 设计文档：wmhotel/docs/specs/TRD-hotel-color-init-aggregation.md（v0.2.0, implemented）。
//
// 口径：
//  - 全部数值由 src/data/hotel/perf 下 SGM api_metric 原始桶现算，不写死。
//  - 10-30 的小时桶只采集到 12:59，直接和整天比会低估，因此统一用
//    「10-29 00:00~12:59（灰度前）」对「10-30 00:00~12:59（灰度后）」逐时对齐。
//  - 节点耗时取该时段的 total 加权平均（avg × total / Σtotal）。
//  - 本模块与 hotel-api-chain.ts 完全独立：原有首屏串行接口链结构与数据不改动。

import dailyCurrentUser from '../../data/hotel/perf/api-daily-getCurrentUser-20261026-20261030.json';
import dailyCompany from '../../data/hotel/perf/api-daily-findCompanyById-20261026-20261030.json';
import dailyApplyConfig from '../../data/hotel/perf/api-daily-getApplyConfig-20261026-20261030.json';
import dailyWhiteList from '../../data/hotel/perf/api-daily-getWhiteUserIdList-20261026-20261030.json';
import dailySecretary from '../../data/hotel/perf/api-daily-findUserInfoByNew-20261026-20261030.json';
import dailyOutside from '../../data/hotel/perf/api-daily-getOutsideTravellerRule-20261026-20261030.json';
import dailyServiceFee from '../../data/hotel/perf/api-daily-getCriteriaServiceFeeConfig-20261026-20261030.json';
import dailyInit from '../../data/hotel/perf/api-daily-getInitInfo-20261026-20261030.json';

import hourlyCurrentUser from '../../data/hotel/perf/api-hourly-getCurrentUser-20261029-20261030.json';
import hourlyCompany from '../../data/hotel/perf/api-hourly-findCompanyById-20261029-20261030.json';
import hourlyApplyConfig from '../../data/hotel/perf/api-hourly-getApplyConfig-20261029-20261030.json';
import hourlyWhiteList from '../../data/hotel/perf/api-hourly-getWhiteUserIdList-20261029-20261030.json';
import hourlySecretary from '../../data/hotel/perf/api-hourly-findUserInfoByNew-20261029-20261030.json';
import hourlyOutside from '../../data/hotel/perf/api-hourly-getOutsideTravellerRule-20261029-20261030.json';
import hourlyServiceFee from '../../data/hotel/perf/api-hourly-getCriteriaServiceFeeConfig-20261029-20261030.json';
import hourlyInit from '../../data/hotel/perf/api-hourly-getInitInfo-20261029-20261030.json';

import pageHourlyHome from '../../data/hotel/perf/page-hourly-whotel-20261026-20261030.json';
import pageHourlyJump from '../../data/hotel/perf/page-hourly-whotel-jump-20261026-20261030.json';
import pageHourlyList from '../../data/hotel/perf/page-hourly-whotel-list-20261026-20261030.json';

export const INIT_RELEASE_LABEL = '2026-10-29 21:38';
export const INIT_AGG_PATH = 'POST /mall-web/csc/common/getInitInfo';
export const INIT_AGG_SOURCE = 'wmhotel MR #458 · docs/specs/TRD-hotel-color-init-aggregation.md';

/** 对齐时段：两天都取 00:00~12:59，共 13 个小时桶。 */
const COMPARE_HOURS = 13;
/** 2026-10-29 00:00 CST */
const BEFORE_BASE = 1793203200000;
/** 2026-10-30 00:00 CST */
const AFTER_BASE = 1793289600000;

export const INIT_COMPARE_LABEL = '10-29 00:00~12:59（灰度前） vs 10-30 00:00~12:59（灰度后）';
export const INIT_DAILY_LABEL = '2026-10-26 ~ 10-30';

interface ApiBucket {
	time: number;
	total: number;
	avg: number;
	fail: number;
	failRate: number;
	tp90: number;
	tp99: number;
}
interface ApiFile {
	meta: { params: { server_path_like: string; duration: string } };
	data: ApiBucket[];
}

export type AggKey =
	| 'getCurrentUser'
	| 'findCompanyById'
	| 'getApplyConfig'
	| 'getWhiteUserIdList'
	| 'findUserInfoByNew'
	| 'getOutsideTravellerRule'
	| 'getCriteriaServiceFeeConfig';

/** 被聚合的 7 项：apiNames 字段 → 原单接口（User.js INIT_FIELD_MAP）。 */
export const AGG_FIELDS: { key: AggKey; field: string; apiName: string; retry: string }[] = [
	{ key: 'getCurrentUser', field: 'currentUser', apiName: 'getCurrentUser', retry: 'getCurrentUser' },
	{ key: 'findCompanyById', field: 'company', apiName: 'findCompanyById', retry: 'getCompany' },
	{ key: 'getApplyConfig', field: 'applyConfig', apiName: 'getApplyConfig', retry: 'getCompanyApplyConfigNew' },
	{ key: 'getWhiteUserIdList', field: 'whiteUserIdList', apiName: 'getWhiteUserIdList', retry: 'getAllWhiteList' },
	{ key: 'findUserInfoByNew', field: 'secretaryUserInfo', apiName: 'findUserInfoByNew', retry: 'getTravelSecretaryInfo' },
	{
		key: 'getOutsideTravellerRule',
		field: 'outsideTravellerRule',
		apiName: 'getOutsideTravellerRule',
		retry: 'getOutsideTravellerRule'
	},
	{
		key: 'getCriteriaServiceFeeConfig',
		field: 'criteriaServiceFeeConfig',
		apiName: 'getCriteriaServiceFeeConfig',
		retry: 'getHotelServiceStandard'
	}
];

const DAILY: Record<AggKey | 'getInitInfo', ApiFile> = {
	getCurrentUser: dailyCurrentUser as ApiFile,
	findCompanyById: dailyCompany as ApiFile,
	getApplyConfig: dailyApplyConfig as ApiFile,
	getWhiteUserIdList: dailyWhiteList as ApiFile,
	findUserInfoByNew: dailySecretary as ApiFile,
	getOutsideTravellerRule: dailyOutside as ApiFile,
	getCriteriaServiceFeeConfig: dailyServiceFee as ApiFile,
	getInitInfo: dailyInit as ApiFile
};

const HOURLY: Record<AggKey | 'getInitInfo', ApiFile> = {
	getCurrentUser: hourlyCurrentUser as ApiFile,
	findCompanyById: hourlyCompany as ApiFile,
	getApplyConfig: hourlyApplyConfig as ApiFile,
	getWhiteUserIdList: hourlyWhiteList as ApiFile,
	findUserInfoByNew: hourlySecretary as ApiFile,
	getOutsideTravellerRule: hourlyOutside as ApiFile,
	getCriteriaServiceFeeConfig: hourlyServiceFee as ApiFile,
	getInitInfo: hourlyInit as ApiFile
};

function slice(file: ApiFile, base: number): ApiBucket[] {
	return file.data.filter((b) => b.time >= base && b.time < base + COMPARE_HOURS * 3600_000);
}
function sumTotal(list: ApiBucket[]): number {
	return list.reduce((s, b) => s + b.total, 0);
}
/** 按 total 加权的均值，无调用返回 null。 */
function weightedAvg(list: ApiBucket[]): number | null {
	const n = sumTotal(list);
	if (!n) return null;
	return list.reduce((s, b) => s + b.avg * b.total, 0) / n;
}
function failOf(list: ApiBucket[]): { fail: number; rate: number | null } {
	const n = sumTotal(list);
	const fail = list.reduce((s, b) => s + b.fail, 0);
	return { fail, rate: n ? (fail / n) * 100 : null };
}

export interface ApiCompareRow {
	key: AggKey | 'getInitInfo';
	label: string;
	serverPath: string;
	beforeCalls: number;
	beforeAvg: number | null;
	afterCalls: number;
	afterAvg: number | null;
	/** 调用量变化百分比，上线前为 0 时为 null（新接口）。 */
	callDeltaPct: number | null;
	afterFail: number;
	afterFailRate: number | null;
}

function compareRow(key: AggKey | 'getInitInfo', label: string): ApiCompareRow {
	const file = HOURLY[key];
	const before = slice(file, BEFORE_BASE);
	const after = slice(file, AFTER_BASE);
	const beforeCalls = sumTotal(before);
	const afterCalls = sumTotal(after);
	const f = failOf(after);
	return {
		key,
		label,
		serverPath: file.meta.params.server_path_like,
		beforeCalls,
		beforeAvg: weightedAvg(before),
		afterCalls,
		afterAvg: weightedAvg(after),
		callDeltaPct: beforeCalls ? ((afterCalls - beforeCalls) / beforeCalls) * 100 : null,
		afterFail: f.fail,
		afterFailRate: f.rate
	};
}

/** 7 个被聚合单接口的上线前后对比（同时段对齐）。 */
export const AGG_SINGLE_COMPARE: ApiCompareRow[] = AGG_FIELDS.map((f) => compareRow(f.key, f.apiName));
/** 聚合接口自身。 */
export const AGG_INIT_COMPARE: ApiCompareRow = compareRow('getInitInfo', 'getInitInfo');

/** 上线前基线耗时：用于算「优化前」链路合计。 */
const BEFORE_AVG: Record<AggKey, number | null> = Object.fromEntries(
	AGG_FIELDS.map((f) => [f.key, weightedAvg(slice(HOURLY[f.key], BEFORE_BASE))])
) as Record<AggKey, number | null>;

/** 上线后聚合接口单次耗时。 */
export const INIT_AFTER_AVG: number | null = AGG_INIT_COMPARE.afterAvg;

export interface ScenarioNode {
	key: AggKey;
	group: number;
	avg: number | null;
}
export interface ScenarioStep {
	group: number;
	nodes: ScenarioNode[];
	/** 并行组取组内最大值。 */
	cost: number;
}
export interface InitScenario {
	id: string;
	page: string;
	scene: string;
	source: string;
	/** 优化后这段发出的 getInitInfo 次数（当前所有场景都是 1 次）。 */
	initCalls: number;
	steps: ScenarioStep[];
	/** 优化前串行合计（组间相加、组内取最大）。 */
	beforeCost: number;
	/** 优化后合计 = getInitInfo 单次耗时 × 次数。 */
	afterCost: number | null;
	saved: number | null;
	savedPct: number | null;
	/** 请求数：优化前 = 节点数，优化后 = initCalls。 */
	beforeReq: number;
	note?: string;
}

const SCENARIO_DEF: {
	id: string;
	page: string;
	scene: string;
	source: string;
	nodes: { key: AggKey; group: number }[];
	initCalls: number;
	note?: string;
}[] = [
	{
		id: 'home-cold',
		page: '首页',
		scene: '首次进入（未 init，tmcFeature 全量）',
		source: 'Home.js getInitInfo(null)',
		initCalls: 1,
		nodes: [
			{ key: 'getCurrentUser', group: 0 },
			{ key: 'findCompanyById', group: 1 },
			{ key: 'getApplyConfig', group: 2 },
			{ key: 'getWhiteUserIdList', group: 2 },
			{ key: 'findUserInfoByNew', group: 2 },
			{ key: 'getOutsideTravellerRule', group: 2 },
			{ key: 'getCriteriaServiceFeeConfig', group: 2 }
		],
		note: 'findCompanyById 依赖 currentUser 的 companyId，原链前两步必须串行；聚合后一次返回 7 项'
	},
	{
		id: 'home-warm',
		page: '首页',
		scene: '已 init（仅补差标相关 2 项）',
		source: "Home.js getInitInfo(['getOutsideTravellerRule','getCriteriaServiceFeeConfig'])",
		initCalls: 1,
		nodes: [
			{ key: 'getOutsideTravellerRule', group: 0 },
			{ key: 'getCriteriaServiceFeeConfig', group: 0 }
		],
		note: '原来两项已并行，聚合主要收益是请求数 2 → 1，耗时差异取决于聚合接口本身'
	},
	{
		id: 'jump-cold',
		page: '中间页',
		scene: '首次进入（未 init）',
		source: 'Jump.js getInitInfo(null)',
		initCalls: 1,
		nodes: [
			{ key: 'getCurrentUser', group: 0 },
			{ key: 'findCompanyById', group: 1 },
			{ key: 'getApplyConfig', group: 1 }
		],
		note: 'findByTravelTypeAndUserId 未纳入聚合，仍与本段并行，不计入对比'
	},
	{
		id: 'jump-warm',
		page: '中间页',
		scene: '已 init（补差标相关 2 项）',
		source: "Jump.js getInitInfo(['getOutsideTravellerRule','getCriteriaServiceFeeConfig'])",
		initCalls: 1,
		nodes: [
			{ key: 'getOutsideTravellerRule', group: 0 },
			{ key: 'getCriteriaServiceFeeConfig', group: 0 }
		]
	},
	{
		id: 'list-normal',
		page: '列表',
		scene: '常规进入（已有 companyId）',
		source: "HotelList.js getInitInfo(['findCompanyById','getOutsideTravellerRule'])",
		initCalls: 1,
		nodes: [
			{ key: 'findCompanyById', group: 0 },
			{ key: 'getOutsideTravellerRule', group: 0 }
		],
		note: 'componentWillMount 内，结果作为 companyPromise 供差标/搜索等待'
	},
	{
		id: 'list-ai',
		page: '列表',
		scene: 'AI 入口（4 项）',
		source: "HotelList.js getInitInfo(['getCurrentUser','getApplyConfig','getWhiteUserIdList','findUserInfoByNew'])",
		initCalls: 1,
		nodes: [
			{ key: 'getCurrentUser', group: 0 },
			{ key: 'getApplyConfig', group: 0 },
			{ key: 'getWhiteUserIdList', group: 0 },
			{ key: 'findUserInfoByNew', group: 0 }
		]
	}
];

function buildScenario(def: (typeof SCENARIO_DEF)[number]): InitScenario {
	const groups = [...new Set(def.nodes.map((n) => n.group))].sort((a, b) => a - b);
	const steps: ScenarioStep[] = groups.map((group) => {
		const nodes: ScenarioNode[] = def.nodes
			.filter((n) => n.group === group)
			.map((n) => ({ ...n, avg: BEFORE_AVG[n.key] }));
		const withData = nodes.filter((n) => n.avg != null).map((n) => n.avg as number);
		return { group, nodes, cost: withData.length ? Math.max(...withData) : 0 };
	});
	const beforeCost = steps.reduce((s, st) => s + st.cost, 0);
	const afterCost = INIT_AFTER_AVG == null ? null : INIT_AFTER_AVG * def.initCalls;
	const saved = afterCost == null ? null : beforeCost - afterCost;
	return {
		id: def.id,
		page: def.page,
		scene: def.scene,
		source: def.source,
		initCalls: def.initCalls,
		steps,
		beforeCost,
		afterCost,
		saved,
		savedPct: saved == null || !beforeCost ? null : (saved / beforeCost) * 100,
		beforeReq: def.nodes.length,
		note: def.note
	};
}

/** 聚合覆盖到的 6 个首屏场景：优化前串行链 vs 优化后单次聚合。 */
export const INIT_SCENARIOS: InitScenario[] = SCENARIO_DEF.map(buildScenario);

/** 聚合接口上线后的小时明细（只保留有调用的桶）。 */
export const INIT_HOURLY: { time: number; label: string; total: number; avg: number; fail: number }[] =
	HOURLY.getInitInfo.data
		.filter((b) => b.total > 0)
		.sort((a, b) => a.time - b.time)
		.map((b) => ({
			time: b.time,
			label: new Date(b.time + 8 * 3600_000).toISOString().slice(5, 16).replace('T', ' '),
			total: b.total,
			avg: b.avg,
			fail: b.fail
		}));

/** 日桶原值（10-26 ~ 10-30），10-30 为不完整天，仅作趋势参考。 */
export const INIT_DAILY: { key: AggKey | 'getInitInfo'; label: string; days: { date: string; total: number; avg: number }[] }[] =
	[...AGG_FIELDS.map((f) => ({ key: f.key, label: f.apiName })), { key: 'getInitInfo' as const, label: 'getInitInfo' }].map(
		({ key, label }) => ({
			key,
			label,
			days: DAILY[key].data
				.slice()
				.sort((a, b) => a.time - b.time)
				.map((b) => ({
					date: new Date(b.time + 8 * 3600_000).toISOString().slice(5, 10),
					total: b.total,
					avg: b.avg
				}))
		})
	);

/** 聚合接口分位数在 SGM 侧未返回（tp90/tp99 恒为 0），对比只能用均值。 */
export const INIT_TP_MISSING = HOURLY.getInitInfo.data.every((b) => b.tp90 === 0 && b.tp99 === 0);

/** 未改造页面：仍走原单接口，因此单接口调用量不会归零。 */
export const INIT_UNMIGRATED = ['详情 HotelDetail.js', '下单 OrderPage.js', 'Ctrip.js', 'OrderDetail.js'];

interface PageFile {
	data: { time: number; total: number }[];
}
function pagePv(file: PageFile, base: number): number {
	return file.data
		.filter((b) => b.time >= base && b.time < base + COMPARE_HOURS * 3600_000)
		.reduce((s, b) => s + b.total, 0);
}

/**
 * 对照组：同时段页面 PV。用于判断单接口调用量下降有多少来自聚合、多少来自大盘流量回落。
 */
export const INIT_PV_COMPARE: { page: string; before: number; after: number; deltaPct: number | null }[] = [
	{ page: '首页 /whotel', file: pageHourlyHome as PageFile },
	{ page: '中间页 /whotel/jump', file: pageHourlyJump as PageFile },
	{ page: '列表 /whotel/list', file: pageHourlyList as PageFile }
].map(({ page, file }) => {
	const before = pagePv(file, BEFORE_BASE);
	const after = pagePv(file, AFTER_BASE);
	return { page, before, after, deltaPct: before ? ((after - before) / before) * 100 : null };
});

/** 被聚合单接口调用量降幅区间（百分比，负数表示下降）。 */
export const INIT_CALL_DELTA_RANGE = (() => {
	const list = AGG_SINGLE_COMPARE.map((r) => r.callDeltaPct).filter((v): v is number => v != null);
	return list.length ? { min: Math.min(...list), max: Math.max(...list) } : null;
})();