// 10.12–10.18 七天窗口：page_metric 日桶按 total 加权 → 四段耗时；同一窗口的 api_metric
// 日桶按 total 加权 → 接口链节点耗时（结构与 hotel-api-chain.ts 共用，只有一份）。
// 10.19–11.25 全天：vitals 日桶的 LCP TP95（日柱取值）/ 均值 / TP75 / 良好率；
// 同窗口 page_metric 日桶的 total 作为每日 PV（页面加载次数）；
// 每日 LCP 样本数取 vitals_metric/summary 单日窗口的 lcpTotal（日桶没有样本数字段）。
// 日桶是 SGM 原始返回，窗口内只做 total 加权（等价于窗口内逐次加载的平均），不补点、不重算分位。

import pageHome from '../../data/hotel/perf/page-daily-home-20261012-20261018.json';
import pageJump from '../../data/hotel/perf/page-daily-jump-20261012-20261018.json';
import pageList from '../../data/hotel/perf/page-daily-list-20261012-20261018.json';
import pageDetail from '../../data/hotel/perf/page-daily-detail-20261012-20261018.json';
import pageOrder from '../../data/hotel/perf/page-daily-order-20261012-20261018.json';

import vitalsHome from '../../data/hotel/perf/vitals-daily-home-20261019-20261118.json';
import vitalsJump from '../../data/hotel/perf/vitals-daily-jump-20261019-20261118.json';
import vitalsList from '../../data/hotel/perf/vitals-daily-list-20261019-20261118.json';
import vitalsOrder from '../../data/hotel/perf/vitals-daily-order-20261019-20261118.json';
// 11-19 为完整自然日：单日取数。10-19~11-19 共 32 天，超过 SGM 单次查询 31 天上限，
// 整窗一次查会返回「资源访问发生降级」，所以 base（31 天）保持不变，11-19 单独落盘后在数据模块拼接。
import vitalsHome1119 from '../../data/hotel/perf/vitals-daily-home-20261119.json';
import vitalsJump1119 from '../../data/hotel/perf/vitals-daily-jump-20261119.json';
import vitalsList1119 from '../../data/hotel/perf/vitals-daily-list-20261119.json';
import vitalsOrder1119 from '../../data/hotel/perf/vitals-daily-order-20261119.json';

import vitalsHomeRecent from '../../data/hotel/perf/vitals-daily-home-20261120-20261122.json';
import vitalsJumpRecent from '../../data/hotel/perf/vitals-daily-jump-20261120-20261122.json';
import vitalsListRecent from '../../data/hotel/perf/vitals-daily-list-20261120-20261122.json';
import vitalsOrderRecent from '../../data/hotel/perf/vitals-daily-order-20261120-20261122.json';
import vitalsHomeLatest from '../../data/hotel/perf/vitals-daily-home-20261123-20261125.json';
import vitalsJumpLatest from '../../data/hotel/perf/vitals-daily-jump-20261123-20261125.json';
import vitalsListLatest from '../../data/hotel/perf/vitals-daily-list-20261123-20261125.json';
import vitalsOrderLatest from '../../data/hotel/perf/vitals-daily-order-20261123-20261125.json';

import pvHome from '../../data/hotel/perf/pv-daily-home-20261019-20261118.json';
import pvJump from '../../data/hotel/perf/pv-daily-jump-20261019-20261118.json';
import pvList from '../../data/hotel/perf/pv-daily-list-20261019-20261118.json';
import pvOrder from '../../data/hotel/perf/pv-daily-order-20261019-20261118.json';
import pvHome1119 from '../../data/hotel/perf/pv-daily-home-20261119.json';
import pvJump1119 from '../../data/hotel/perf/pv-daily-jump-20261119.json';
import pvList1119 from '../../data/hotel/perf/pv-daily-list-20261119.json';
import pvOrder1119 from '../../data/hotel/perf/pv-daily-order-20261119.json';
import pvHomeRecent from '../../data/hotel/perf/pv-daily-home-20261120-20261122.json';
import pvJumpRecent from '../../data/hotel/perf/pv-daily-jump-20261120-20261122.json';
import pvListRecent from '../../data/hotel/perf/pv-daily-list-20261120-20261122.json';
import pvOrderRecent from '../../data/hotel/perf/pv-daily-order-20261120-20261122.json';
import pvHomeLatest from '../../data/hotel/perf/pv-daily-home-20261123-20261125.json';
import pvJumpLatest from '../../data/hotel/perf/pv-daily-jump-20261123-20261125.json';
import pvListLatest from '../../data/hotel/perf/pv-daily-list-20261123-20261125.json';
import pvOrderLatest from '../../data/hotel/perf/pv-daily-order-20261123-20261125.json';

import samplesHome from '../../data/hotel/perf/lcp-samples-daily-home-20261019-20261125.json';
import samplesJump from '../../data/hotel/perf/lcp-samples-daily-jump-20261019-20261125.json';
import samplesList from '../../data/hotel/perf/lcp-samples-daily-list-20261019-20261125.json';
import samplesOrder from '../../data/hotel/perf/lcp-samples-daily-order-20261019-20261125.json';

import apiAvailableScene from '../../data/hotel/perf/api-daily-availableSceneByCityAndUser-20261012-20261018.json';
import apiCalculateAmount from '../../data/hotel/perf/api-daily-calculateAmount-20261012-20261018.json';
import apiCanPay from '../../data/hotel/perf/api-daily-canPay-20261012-20261018.json';
import apiCheckOrderInfo from '../../data/hotel/perf/api-daily-checkOrderInfo-20261012-20261018.json';
import apiDetail from '../../data/hotel/perf/api-daily-detail-20261012-20261018.json';
import apiFindByIdsIsRank from '../../data/hotel/perf/api-daily-findByIdsIsRank-20261012-20261018.json';
import apiFindByTravelType from '../../data/hotel/perf/api-daily-findByTravelTypeAndUserId-20261012-20261018.json';
import apiFindCompanyById from '../../data/hotel/perf/api-daily-findCompanyById-20261012-20261018.json';
import apiFindRankApprove from '../../data/hotel/perf/api-daily-findRankApprove-20261012-20261018.json';
import apiFindUserInfoByNew from '../../data/hotel/perf/api-daily-findUserInfoByNew-20261012-20261018.json';
import apiGetApplyConfig from '../../data/hotel/perf/api-daily-getApplyConfig-20261012-20261018.json';
import apiGetByChannelId from '../../data/hotel/perf/api-daily-getByChannelId-20261012-20261018.json';
import apiGetCurrentUser from '../../data/hotel/perf/api-daily-getCurrentUser-20261012-20261018.json';
import apiGetHotelSexControlConfig from '../../data/hotel/perf/api-daily-getHotelSexControlConfig-20261012-20261018.json';
import apiGetPayTypeList from '../../data/hotel/perf/api-daily-getPayTypeList-20261012-20261018.json';
import apiGetWhiteUserIdList from '../../data/hotel/perf/api-daily-getWhiteUserIdList-20261012-20261018.json';
import apiHotelRatePlans from '../../data/hotel/perf/api-daily-hotelRatePlans-20261012-20261018.json';
import apiListByCityCodeWithScene from '../../data/hotel/perf/api-daily-listByCityCodeWithScene-20261012-20261018.json';
import apiListByCityCodeWithSceneCascading from '../../data/hotel/perf/api-daily-listByCityCodeWithSceneCascading-20261012-20261018.json';
import apiSearch from '../../data/hotel/perf/api-daily-search-20261012-20261018.json';
import apiStatus from '../../data/hotel/perf/api-daily-status-20261012-20261018.json';
import apiValidateOrder from '../../data/hotel/perf/api-daily-validateOrder-20261012-20261018.json';

import { aggregateBuckets, type PageAggregate, type PageBucket, type Percentiles } from './hotel-perf';
import { buildChains, type ApiTiming, type PageApiChain } from './hotel-api-chain';

export const PERF_WINDOW_START = '2026-10-12';
export const PERF_WINDOW_END = '2026-10-18';
export const PERF_WINDOW_LABEL = `${PERF_WINDOW_START} ~ ${PERF_WINDOW_END}`;
export const LCP_WINDOW_START = '2026-10-19';
export const LCP_WINDOW_END = '2026-11-25';
export const LCP_WINDOW_END_TIME = '全天';
export const LCP_WINDOW_END_LABEL = `2026-11-25 ${LCP_WINDOW_END_TIME}`;
/** 11-25 已是完整自然日，日柱不再标记部分日；保留开关供后续窗口复用。 */
export const LCP_WINDOW_END_IS_PARTIAL = false;
export const LCP_WINDOW_LABEL = `${LCP_WINDOW_START} ~ ${LCP_WINDOW_END_LABEL}`;

// vitals / PV 日桶 = 10-19~11-18 base + 11-19 单日 + 11-20~11-22 + 11-23~11-25。
// 按 UTC+8 自然日裁剪，不能依赖单个文件的 end_second（边界桶仍要按日期筛）。
function inLcpWindow(date: string): boolean {
	return date >= LCP_WINDOW_START && date <= LCP_WINDOW_END;
}

// SGM 日桶按 [start, end) 返回，end 当天 00:00 的边界桶会被带出来（10-19 00:00），必须剔除。
const WINDOW_START_MS = Number(pageHome.meta.params.start_second) * 1000;
const WINDOW_END_MS = Number(pageHome.meta.params.end_second) * 1000;

function inWindow<T extends { time: number }>(bucket: T): boolean {
	return bucket.time >= WINDOW_START_MS && bucket.time < WINDOW_END_MS;
}

function dayOf(ms: number): string {
	return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

const PAGE_DAILY: { key: string; label: string; data: PageBucket[] }[] = [
	{ key: 'home', label: '首页', data: pageHome.data as unknown as PageBucket[] },
	{ key: 'jump', label: '中间页', data: pageJump.data as unknown as PageBucket[] },
	{ key: 'list', label: '列表', data: pageList.data as unknown as PageBucket[] },
	{ key: 'detailAll', label: '详情', data: pageDetail.data as unknown as PageBucket[] },
	{ key: 'order', label: '下单', data: pageOrder.data as unknown as PageBucket[] }
];

/** 五页四段耗时（七天窗口加权均值）。 */
export const WINDOW_PAGE_AGGREGATES: PageAggregate[] = PAGE_DAILY.map((p) =>
	aggregateBuckets(p.key, p.label, p.data.filter(inWindow))
);

/** 每页逐日实测总耗时（onLoad 均值），用于核对窗口均值的日间波动。 */
export const WINDOW_PAGE_DAILY_COST: Record<string, { date: string; cost: number; loads: number }[]> =
	Object.fromEntries(
		PAGE_DAILY.map((p) => [
			p.key,
			p.data
				.filter(inWindow)
				.sort((a, b) => a.time - b.time)
				.map((b) => ({ date: dayOf(b.time), cost: b.costAvg, loads: b.total }))
		])
	);

interface ApiDailyJson {
	meta: { params: { server_path_like: string } };
	data: { time: number; total: number; avg: number }[];
}

const API_DAILY: ApiDailyJson[] = [
	apiAvailableScene,
	apiCalculateAmount,
	apiCanPay,
	apiCheckOrderInfo,
	apiDetail,
	apiFindByIdsIsRank,
	apiFindByTravelType,
	apiFindCompanyById,
	apiFindRankApprove,
	apiFindUserInfoByNew,
	apiGetApplyConfig,
	apiGetByChannelId,
	apiGetCurrentUser,
	apiGetHotelSexControlConfig,
	apiGetPayTypeList,
	apiGetWhiteUserIdList,
	apiHotelRatePlans,
	apiListByCityCodeWithScene,
	apiListByCityCodeWithSceneCascading,
	apiSearch,
	apiStatus,
	apiValidateOrder
] as unknown as ApiDailyJson[];

/** 接口窗口均值：日桶 avg 再按当日 total 加权，等价于窗口内全量调用平均。无调用的接口不进入列表。 */
export function windowApiTiming(raw: ApiDailyJson): ApiTiming | null {
	const buckets = raw.data.filter(inWindow);
	const total = buckets.reduce((sum, b) => sum + b.total, 0);
	if (!total) return null;
	const avg = buckets.reduce((sum, b) => sum + b.avg * b.total, 0) / total;
	return { path: raw.meta.params.server_path_like, avg, total };
}

export const WINDOW_API_TIMINGS: ApiTiming[] = API_DAILY.map(windowApiTiming).filter(
	(v): v is ApiTiming => v != null
);

/** 未取到任何调用的接口：保持「未采集」，不补值。 */
export const WINDOW_API_EMPTY: string[] = API_DAILY.filter((raw) => windowApiTiming(raw) == null).map(
	(raw) => raw.meta.params.server_path_like
);

/** 五页首屏接口链（10.12–10.18 接口均值），结构与 10-20 版本完全一致。 */
export const WINDOW_PAGE_API_CHAIN: Record<string, PageApiChain> = buildChains(WINDOW_API_TIMINGS);

export interface LcpDay {
	date: string;
	lcp: number | null;
	tp75: number | null;
	tp95: number | null;
	goodRate: number | null;
	/** 当日 PV（page_metric total，页面加载次数）；缺失日留 null，折线断线。 */
	pv: number | null;
	/** 当日 LCP 样本数（vitals summary lcpTotal）；缺失日留 null，折线断线。 */
	samples: number | null;
}

export interface LcpPageSeries {
	key: string;
	label: string;
	/** vitals 查询用的精确 URL，取自原始文件的 meta.params.url。 */
	url: string;
	days: LcpDay[];
	/** 窗口内有 LCP TP95 的天数（与柱高同口径）。 */
	sampleDays: number;
	/** 有样本天的 LCP TP95（各日 TP95 再平均；日桶不带样本数，无法按样本加权）。 */
	p95Mean: number | null;
	/** 有样本天的 LCP 均值，仅作对照。 */
	mean: number | null;
}

interface VitalsDailyJson {
	meta?: { params?: { url?: string } };
	data: { logTime: number; lcp?: number; lcpTP?: Percentiles; lcpGoodRate?: string }[];
}

interface PvDailyJson {
	data: { time: number; total: number }[];
}

interface SamplesDailyJson {
	days: { date: string; lcpTotal: number | null }[];
}

function pvByDay(raw: PvDailyJson): Map<string, number> {
	const map = new Map<string, number>();
	for (const b of raw.data) map.set(dayOf(b.time), b.total);
	return map;
}

function samplesByDay(raw: SamplesDailyJson): Map<string, number | null> {
	return new Map(raw.days.map((d) => [d.date, d.lcpTotal]));
}

function pct(s: string | undefined): number | null {
	if (!s) return null;
	const v = Number.parseFloat(s);
	return Number.isFinite(v) ? v : null;
}

/**
 * 拼接原始日桶。SGM 查询窗口会把下一天 00:00 的边界桶带出来，
 * 因此必须按 UTC+8 自然日去重；右侧新窗口覆盖左侧旧窗口的同日桶。
 * 只做去重，不聚合、不改写。
 */
function joinVitals(base: unknown, extra: unknown): VitalsDailyJson {
	const b = base as VitalsDailyJson;
	const e = extra as VitalsDailyJson;
	const byDay = new Map<string, VitalsDailyJson['data'][number]>();
	for (const row of [...b.data, ...e.data]) byDay.set(dayOf(row.logTime), row);
	return { meta: b.meta, data: [...byDay.values()].sort((x, y) => x.logTime - y.logTime) };
}

function joinPv(base: unknown, extra: unknown): PvDailyJson {
	const b = base as PvDailyJson;
	const e = extra as PvDailyJson;
	const byDay = new Map<string, PvDailyJson['data'][number]>();
	for (const row of [...b.data, ...e.data]) byDay.set(dayOf(row.time), row);
	return { data: [...byDay.values()].sort((x, y) => x.time - y.time) };
}

function lcpSeries(
	key: string,
	label: string,
	raw: VitalsDailyJson,
	pvRaw: PvDailyJson,
	samplesRaw: SamplesDailyJson
): LcpPageSeries {
	const pvMap = pvByDay(pvRaw);
	const samplesMap = samplesByDay(samplesRaw);
	const days: LcpDay[] = raw.data
		.slice()
		.sort((a, b) => a.logTime - b.logTime)
		.map((b) => {
			const date = dayOf(b.logTime);
			return {
				date,
				lcp: b.lcp && b.lcp > 0 ? b.lcp : null,
				tp75: b.lcpTP?.TP75 ?? null,
				tp95: b.lcpTP?.TP95 ?? null,
				goodRate: pct(b.lcpGoodRate),
				pv: pvMap.get(date) ?? null,
				samples: samplesMap.get(date) ?? null
			};
		})
		.filter((d) => inLcpWindow(d.date));
	const valid = days.filter((d) => d.lcp != null);
	const validP95 = days.filter((d) => d.tp95 != null);
	return {
		key,
		label,
		url: raw.meta?.params?.url ?? '',
		days,
		sampleDays: validP95.length,
		p95Mean: validP95.length
			? validP95.reduce((s, d) => s + (d.tp95 as number), 0) / validP95.length
			: null,
		mean: valid.length ? valid.reduce((s, d) => s + (d.lcp as number), 0) / valid.length : null
	};
}

/** 有路由级 vitals 的四页；详情页 /detail/:id 无法按 URL 聚合，始终没有 LCP 序列。 */
export const LCP_SERIES: LcpPageSeries[] = [
	// 中间页、列表页优先展示，每页各占一整行。
	lcpSeries(
		'jump',
		'中间页',
		joinVitals(joinVitals(joinVitals(vitalsJump, vitalsJump1119), vitalsJumpRecent), vitalsJumpLatest),
		joinPv(joinPv(joinPv(pvJump, pvJump1119), pvJumpRecent), pvJumpLatest),
		samplesJump as unknown as SamplesDailyJson
	),
	lcpSeries(
		'list',
		'列表',
		joinVitals(joinVitals(joinVitals(vitalsList, vitalsList1119), vitalsListRecent), vitalsListLatest),
		joinPv(joinPv(joinPv(pvList, pvList1119), pvListRecent), pvListLatest),
		samplesList as unknown as SamplesDailyJson
	),
	lcpSeries(
		'home',
		'首页',
		joinVitals(joinVitals(joinVitals(vitalsHome, vitalsHome1119), vitalsHomeRecent), vitalsHomeLatest),
		joinPv(joinPv(joinPv(pvHome, pvHome1119), pvHomeRecent), pvHomeLatest),
		samplesHome as unknown as SamplesDailyJson
	),
	lcpSeries(
		'order',
		'下单',
		joinVitals(joinVitals(joinVitals(vitalsOrder, vitalsOrder1119), vitalsOrderRecent), vitalsOrderLatest),
		joinPv(joinPv(joinPv(pvOrder, pvOrder1119), pvOrderRecent), pvOrderLatest),
		samplesOrder as unknown as SamplesDailyJson
	)
];

export const LCP_PAGE_MISSING = {
	label: '详情',
	reason: 'vitals 只在硬加载时采集，/whotel/detail/:id 带路径参数且多数为 SPA 软导航，SGM 无路由级样本'
};
