// 酒店 H5 页面链路性能数据（SGM page_metric + vitals_metric，单日）。
// 三个 JSON 由 scripts 取数落盘，均已通过抽样重查验证。这里只做类型收敛、边界裁剪与
// 派生计算，不改动原始数值：数据禁止伪造/补点。

import vitalsSummaryJson from '../../data/hotel/perf/vitals-summary-20261015.json';
import vitalsHourlyJson from '../../data/hotel/perf/vitals-hourly-20261015.json';
import pageHourlyJson from '../../data/hotel/perf/page-hourly-20261015.json';

export interface Percentiles {
	TP50: number;
	TP75: number;
	TP90: number;
	TP95: number;
}

/** page_metric 小时桶：字段均为该小时平均值，total 为加载次数。 */
export interface PageBucket {
	time: number; // ms
	total: number;
	costAvg: number;
	fptTimeAvg: number;
	dnsTimeAvg: number;
	connectTimeAvg: number;
	firstByteTimeAvg: number;
	resTimeAvg: number;
	domTimeAvg: number;
	transTimeAvg: number;
	readyTimeAvg: number;
	ttfbTimeAvg: number;
}

/** vitals 小时桶：* 为平均值，*TP 为分位数，*Score 为 0–100 分级评分。 */
export interface VitalBucket {
	logTime: number; // ms
	score?: number;
	lcp?: number;
	fcp?: number;
	ttfb?: number;
	fp?: number;
	tbt?: number;
	tti?: number;
	inp?: number;
	cls?: number;
	lcpTP?: Percentiles;
	fcpTP?: Percentiles;
	ttfbTP?: Percentiles;
	fpTP?: Percentiles;
	tbtTP?: Percentiles;
	ttiTP?: Percentiles;
	inpTP?: Percentiles;
	clsTP?: Percentiles;
	fidTP?: Percentiles;
	lcpScore?: number;
	fcpScore?: number;
	ttfbScore?: number;
	tbtScore?: number;
	ttiScore?: number;
	inpScore?: number;
	clsScore?: number;
	fidScore?: number;
	lcpTotal?: number;
	fcpTotal?: number;
	ttfbTotal?: number;
	tbtTotal?: number;
	ttiTotal?: number;
	inpTotal?: number;
	clsTotal?: number;
	fidTotal?: number;
}

export interface VitalSummary {
	score: number;
	lcp?: number;
	fcp?: number;
	ttfb?: number;
	tbt?: number;
	tti?: number;
	inp?: number;
	cls?: number;
	lcpTP?: Percentiles;
	fcpTP?: Percentiles;
	ttfbTP?: Percentiles;
	tbtTP?: Percentiles;
	ttiTP?: Percentiles;
	inpTP?: Percentiles;
	clsTP?: Percentiles;
	lcpScore?: number;
	fcpScore?: number;
	ttfbScore?: number;
	tbtScore?: number;
	ttiScore?: number;
	inpScore?: number;
	clsScore?: number;
	lcpTotal?: number;
	fcpTotal?: number;
	ttfbTotal?: number;
	tbtTotal?: number;
	ttiTotal?: number;
	inpTotal?: number;
	clsTotal?: number;
}

export interface RouteMeta {
	key: string;
	label: string;
	path: string;
	url: string;
}

export interface PageRouteMeta {
	key: string;
	label: string;
}

const START_MS = vitalsHourlyJson.meta.startSecond * 1000;
// 24:00 桶属于次日 00:00，单日分析必须剔除，否则会把 10-16 首个小时算进来。
const END_MS = vitalsHourlyJson.meta.endSecond * 1000;

export const PERF_DATE = vitalsHourlyJson.meta.date;
export const PERF_APP = vitalsHourlyJson.meta.app;

function normalize<T>(raw: Record<string, unknown>, timeField: string): Record<string, T[]> {
	const out: Record<string, T[]> = {};
	for (const [key, buckets] of Object.entries(raw)) {
		out[key] = (buckets as T[])
			.filter((b) => {
				const t = (b as unknown as Record<string, number>)[timeField];
				return t >= START_MS && t < END_MS;
			})
			.sort(
				(a, b) =>
					(a as unknown as Record<string, number>)[timeField] -
					(b as unknown as Record<string, number>)[timeField]
			);
	}
	return out;
}

export const vitalsSummary = vitalsSummaryJson.data as unknown as Record<string, VitalSummary>;
export const vitalsHourly = normalize<VitalBucket>(
	vitalsHourlyJson.data as unknown as Record<string, unknown>,
	'logTime'
);
export const pageHourly = normalize<PageBucket>(
	pageHourlyJson.data as unknown as Record<string, unknown>,
	'time'
);

/** vitals 路由：SGM 只按精确 URL 返回，带路径参数的详情页无 vitals 样本。 */
export const VITALS_ROUTES: RouteMeta[] = [
	{ key: 'app', label: '应用整体', path: 'BTripHotel 全应用', url: '—' },
	{ key: 'home', label: '首页', path: '/whotel', url: 'https://trip.jd.com/whotel' },
	{ key: 'jump', label: '中间页', path: '/whotel/jump', url: 'https://trip.jd.com/whotel/jump' },
	{ key: 'list', label: '列表', path: '/whotel/list', url: 'https://trip.jd.com/whotel/list' },
	{ key: 'order', label: '下单', path: '/whotel/order', url: 'https://trip.jd.com/whotel/order' },
	{
		key: 'hotelOrder',
		label: '酒店订单',
		path: '/whotel/hotelOrder/:id',
		url: 'https://trip.jd.com/whotel/hotelOrder'
	}
];

/** page_metric 路由：url_like 为子串匹配，参数化页面用 All 口径覆盖。 */
export const PAGE_ROUTES: PageRouteMeta[] = [
	{ key: 'app', label: '应用整体' },
	{ key: 'home', label: '首页' },
	{ key: 'jump', label: '中间页' },
	{ key: 'list', label: '列表' },
	{ key: 'detailAll', label: '详情' },
	{ key: 'order', label: '下单' },
	{ key: 'hotelOrderAll', label: '酒店订单' }
];

/** 判定为采集异常、不参与均值计算的小时；原值仍保留在数据文件与异常表中。 */
export const ANOMALY_HOURS: Record<string, number[]> = { detailAll: [0] };

export type VitalMetricKey = 'lcp' | 'tti' | 'tbt' | 'inp' | 'fcp' | 'ttfb';

export interface VitalMetric {
	key: VitalMetricKey;
	label: string;
	/** 良好阈值（good）与较差阈值（poor），单位 ms */
	good: number;
	poor: number;
	desc: string;
}

export const VITAL_METRICS: VitalMetric[] = [
	{ key: 'lcp', label: 'LCP', good: 2500, poor: 4000, desc: '最大内容绘制' },
	{ key: 'tti', label: 'TTI', good: 3800, poor: 7300, desc: '可交互时间' },
	{ key: 'tbt', label: 'TBT', good: 200, poor: 600, desc: '总阻塞时间（长任务近似）' },
	{ key: 'inp', label: 'INP', good: 200, poor: 500, desc: '交互响应延迟' },
	{ key: 'fcp', label: 'FCP', good: 1800, poor: 3000, desc: '首次内容绘制' },
	{ key: 'ttfb', label: 'TTFB', good: 800, poor: 1800, desc: '首字节时间' }
];

/** 全天 P95（summary 口径）。 */
export function p95Of(routeKey: string, metric: VitalMetricKey): number | null {
	const s = vitalsSummary[routeKey];
	const tp = (s as unknown as Record<string, Percentiles | undefined>)?.[`${metric}TP`];
	return tp?.TP95 ?? null;
}

/** 全天分项评分（summary 口径）。 */
export function scoreOf(routeKey: string, metric: VitalMetricKey | 'cls'): number | null {
	const s = vitalsSummary[routeKey];
	const v = (s as unknown as Record<string, number | undefined>)?.[`${metric}Score`];
	return typeof v === 'number' ? v : null;
}

export function samplesOf(routeKey: string, metric: VitalMetricKey): number | null {
	const s = vitalsSummary[routeKey];
	const v = (s as unknown as Record<string, number | undefined>)?.[`${metric}Total`];
	return typeof v === 'number' ? v : null;
}

export function hourOf(ms: number): number {
	return new Date(ms + 8 * 3600 * 1000).getUTCHours();
}

export function hourLabel(hour: number): string {
	return `${String(hour).padStart(2, '0')}:00`;
}

export function pageHour(routeKey: string, hour: number): PageBucket | undefined {
	return (pageHourly[routeKey] ?? []).find((b) => hourOf(b.time) === hour);
}

export function vitalHour(routeKey: string, hour: number): VitalBucket | undefined {
	return (vitalsHourly[routeKey] ?? []).find((b) => hourOf(b.logTime) === hour);
}

/** 小时均值；0 与缺失都返回 null。
 *  SGM 的 vitals 小时桶不带样本数，无样本时各项指标返回 0，与真实的 0 无法区分；
 *  按缺口处理（断线）比把 0 画成真实值更接近事实。 */
export function hourlyAvg(bucket: VitalBucket | undefined, metric: VitalMetricKey): number | null {
	if (!bucket) return null;
	const v = (bucket as unknown as Record<string, number | undefined>)[metric];
	return typeof v === 'number' && v > 0 ? v : null;
}

export interface PageAggregate {
	key: string;
	label: string;
	loads: number;
	cost: number;
	fpt: number;
	dns: number;
	connect: number;
	firstByte: number;
	res: number;
	dom: number;
	trans: number;
	ready: number;
	ttfb: number;
}

/** 全天分段耗时：按小时 total 加权，等价于全天逐次加载的平均值。 */
export function pageAggregate(route: PageRouteMeta): PageAggregate {
	// 详情页 00:00 是采集异常（DNS 5316ms / 首字节 6312ms 集中在 155 次加载），
	// 原值保留在异常表里，但不参与均值计算，否则会把全天 DNS 从 63ms 抬到 247ms。
	const skip = new Set(ANOMALY_HOURS[route.key] ?? []);
	const buckets = (pageHourly[route.key] ?? []).filter((b) => !skip.has(hourOf(b.time)));
	return aggregateBuckets(route.key, route.label, buckets);
}

/** 按 total 加权的分段均值（小时桶、日桶通用）。 */
export function aggregateBuckets(key: string, label: string, buckets: PageBucket[]): PageAggregate {
	const loads = buckets.reduce((sum, b) => sum + b.total, 0);
	// 桶里某字段为 0 表示该桶该字段无样本，不是 0ms；直接按 0 计入分母会系统性低估均值。
	// DNS / TCP / 跳转 的 0 可能是真实的（缓存命中、无重定向），保留。
	const ZERO_MEANINGFUL = new Set<keyof PageBucket>(['dnsTimeAvg', 'connectTimeAvg', 'transTimeAvg']);
	const weighted = (field: keyof PageBucket): number => {
		const use = buckets.filter((b) => ZERO_MEANINGFUL.has(field) || (b[field] as number) > 0);
		const total = use.reduce((sum, b) => sum + b.total, 0);
		if (!total) return 0;
		return use.reduce((sum, b) => sum + (b[field] as number) * b.total, 0) / total;
	};
	return {
		key,
		label,
		loads,
		cost: weighted('costAvg'),
		fpt: weighted('fptTimeAvg'),
		dns: weighted('dnsTimeAvg'),
		connect: weighted('connectTimeAvg'),
		firstByte: weighted('firstByteTimeAvg'),
		res: weighted('resTimeAvg'),
		dom: weighted('domTimeAvg'),
		trans: weighted('transTimeAvg'),
		ready: weighted('readyTimeAvg'),
		ttfb: weighted('ttfbTimeAvg')
	};
}

/** 逐小时加载次数（含未匹配路由的 app 总量）。 */
export function hourlyLoads(routeKey: string): (number | null)[] {
	const buckets = pageHourly[routeKey] ?? [];
	const out: (number | null)[] = Array.from({ length: 24 }, () => null);
	for (const b of buckets) {
		const h = hourOf(b.time);
		if (h >= 0 && h < 24) out[h] = (out[h] ?? 0) + b.total;
	}
	return out;
}
