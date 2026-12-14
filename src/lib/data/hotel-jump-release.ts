// 中间页 /whotel/jump 上线前后 LCP 对比：前 2026-10-19 ~ 10-25，后 2026-10-31 ~ 11-06。
// 表一：同星期单日（日桶 P95 + 当日 PV + LCP 样本数），只作对照——日 P95 与当日 PV 强相关。
// 表二：同钟点（小时桶按 PV 加权后逐钟点比较均值 / P95 / >4s 占比），钟点效应已在配对里消掉。
// 「上线」指第二版 2026-10-30 下午全量的初始化接口聚合；所有数值由原始桶现算，不写死。

import vitalsDaily from '../../data/hotel/perf/vitals-daily-jump-20261012-20261108.json';
import pvDaily from '../../data/hotel/perf/pv-daily-jump-20261012-20261108.json';
import samplesDaily from '../../data/hotel/perf/lcp-samples-daily-jump-20261019-20261108.json';

import vitalsHourly1019 from '../../data/hotel/perf/vitals-hourly-whotel-jump-20261019-20261025.json';
import vitalsHourly1026 from '../../data/hotel/perf/vitals-hourly-whotel-jump-20261026-20261030.json';
import vitalsHourly1030 from '../../data/hotel/perf/vitals-hourly-whotel-jump-20261030-20261031.json';
import vitalsHourly1101 from '../../data/hotel/perf/vitals-hourly-whotel-jump-20261101-20261103.json';
import vitalsHourly1104 from '../../data/hotel/perf/vitals-hourly-whotel-jump-20261104.json';
import vitalsHourly1105 from '../../data/hotel/perf/vitals-hourly-whotel-jump-20261105.json';
import vitalsHourly1106 from '../../data/hotel/perf/vitals-hourly-whotel-jump-20261106.json';

import pageHourly1019 from '../../data/hotel/perf/page-hourly-whotel-jump-20261019-20261025.json';
import pageHourly1026 from '../../data/hotel/perf/page-hourly-whotel-jump-20261026-20261030.json';
import pageHourly1030 from '../../data/hotel/perf/page-hourly-whotel-jump-20261030-20261031.json';
import pageHourly1101 from '../../data/hotel/perf/page-hourly-whotel-jump-20261101-20261103.json';
import pageHourly1104 from '../../data/hotel/perf/page-hourly-whotel-jump-20261104.json';
import pageHourly1105 from '../../data/hotel/perf/page-hourly-whotel-jump-20261105.json';
import pageHourly1106 from '../../data/hotel/perf/page-hourly-whotel-jump-20261106.json';

export const JUMP_PRE_START = '2026-10-19';
export const JUMP_PRE_END = '2026-10-25';
export const JUMP_POST_START = '2026-10-31';
export const JUMP_POST_END = '2026-11-06';
export const JUMP_PRE_LABEL = `${JUMP_PRE_START} ~ ${JUMP_PRE_END}`;
export const JUMP_POST_LABEL = `${JUMP_POST_START} ~ ${JUMP_POST_END}`;

/** PV ≥ 100 的小时桶才进入同钟点配对，避免个位数样本的分位退化主导结果。 */
export const JUMP_PV_FLOOR = 100;

const HOUR = 3600_000;
const dayOf = (ms: number) => new Date(ms + 8 * HOUR).toISOString().slice(0, 10);
const hourOf = (ms: number) => new Date(ms + 8 * HOUR).getUTCHours();

const pct = (s: string | undefined): number | null => {
	if (!s) return null;
	const v = Number.parseFloat(String(s).replace('%', ''));
	return Number.isFinite(v) ? v : null;
};
const pos = (v: number | undefined | null): number | null => (v != null && v > 0 ? v : null);

// ---------- 日桶：P95 / PV / 样本数 ----------
interface VitalsDaily {
	data: { logTime: number; lcp?: number; lcpTP?: { TP95?: number; TP90?: number } }[];
}
interface PvDaily {
	data: { time: number; total: number }[];
}
interface SamplesDaily {
	days: { date: string; lcpTotal: number }[];
}

const pvByDate = new Map<string, number>(
	(pvDaily as unknown as PvDaily).data.map((b) => [dayOf(b.time), b.total])
);
const samplesByDate = new Map<string, number>(
	(samplesDaily as unknown as SamplesDaily).days.map((d) => [d.date, d.lcpTotal])
);

const dailyBuckets = (vitalsDaily as unknown as VitalsDaily).data.map((b) => {
	const date = dayOf(b.logTime);
	return { date, p95: b.lcpTP?.TP95 ?? null };
});
const dailyP95 = new Map<string, number>(
	dailyBuckets.filter((d) => d.p95 != null).map((d) => [d.date, d.p95 as number])
);

const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const weekdayOf = (date: string) => WD[new Date(`${date}T00:00:00Z`).getUTCDay()];
const datesBetween = (start: string, end: string): string[] => {
	const out: string[] = [];
	let t = Date.parse(`${start}T00:00:00Z`);
	const last = Date.parse(`${end}T00:00:00Z`);
	while (t <= last) {
		out.push(new Date(t).toISOString().slice(0, 10));
		t += 86400000;
	}
	return out;
};

const PRE_DATES = datesBetween(JUMP_PRE_START, JUMP_PRE_END);
const POST_DATES = datesBetween(JUMP_POST_START, JUMP_POST_END);

// ---------- 表一：同星期单日 ----------
export interface WeekdayRow {
	weekday: string;
	preDate: string;
	prePv: number | null;
	preSamples: number | null;
	preP95: number | null;
	postDate: string;
	postPv: number | null;
	postSamples: number | null;
	postP95: number | null;
	/** 后 − 前（ms），负值表示变好。 */
	delta: number | null;
}

const postByWeekday = new Map(POST_DATES.map((d) => [weekdayOf(d), d]));

export const JUMP_WEEKDAY_ROWS: WeekdayRow[] = PRE_DATES.map((preDate) => {
	const weekday = weekdayOf(preDate);
	const postDate = postByWeekday.get(weekday) ?? '';
	const preP95 = dailyP95.get(preDate) ?? null;
	const postP95 = postDate ? (dailyP95.get(postDate) ?? null) : null;
	return {
		weekday,
		preDate,
		prePv: pvByDate.get(preDate) ?? null,
		preSamples: samplesByDate.get(preDate) ?? null,
		preP95,
		postDate,
		postPv: postDate ? (pvByDate.get(postDate) ?? null) : null,
		postSamples: postDate ? (samplesByDate.get(postDate) ?? null) : null,
		postP95,
		delta: preP95 != null && postP95 != null ? postP95 - preP95 : null
	};
});

const mean = (values: number[]) =>
	values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;

const pairedRows = JUMP_WEEKDAY_ROWS.filter((r) => r.delta != null);

/** 7 天简单平均（不是 PV 加权）：两侧各有一天周一…周日。 */
export const JUMP_WEEKDAY_SUMMARY = {
	days: pairedRows.length,
	preAvgP95: mean(pairedRows.map((r) => r.preP95 as number)) as number,
	postAvgP95: mean(pairedRows.map((r) => r.postP95 as number)) as number,
	delta: mean(pairedRows.map((r) => r.delta as number)) as number,
	prePvTotal: pairedRows.reduce((s, r) => s + (r.prePv ?? 0), 0),
	postPvTotal: pairedRows.reduce((s, r) => s + (r.postPv ?? 0), 0)
};

// ---------- 表二：同钟点 ----------
interface VitalsHourly {
	data: {
		logTime: number;
		lcp?: number;
		lcpTP?: { TP95?: number; TP90?: number };
		lcpPoorRate?: string;
	}[];
}
interface PageHourly {
	data: { time: number; total: number }[];
}

// 分块文件覆盖有重叠（10-30 00~12 时、11-01 00 时、各日 00:00 边界桶），后取覆盖先取。
const pvByTs = new Map<number, number>();
for (const f of [
	pageHourly1019,
	pageHourly1026,
	pageHourly1030,
	pageHourly1101,
	pageHourly1104,
	pageHourly1105,
	pageHourly1106
] as unknown as PageHourly[]) {
	for (const b of f.data) pvByTs.set(b.time, b.total);
}

interface HourBucket {
	date: string;
	hour: number;
	pv: number;
	mean: number | null;
	p95: number | null;
	tp90: number | null;
	poor: number | null;
}

const hourByTs = new Map<number, HourBucket>();
for (const f of [
	vitalsHourly1019,
	vitalsHourly1026,
	vitalsHourly1030,
	vitalsHourly1101,
	vitalsHourly1104,
	vitalsHourly1105,
	vitalsHourly1106
] as unknown as VitalsHourly[]) {
	for (const b of f.data) {
		const pv = pvByTs.get(b.logTime);
		if (pv == null) continue;
		hourByTs.set(b.logTime, {
			date: dayOf(b.logTime),
			hour: hourOf(b.logTime),
			pv,
			mean: pos(b.lcp),
			p95: b.lcpTP?.TP95 ?? null,
			tp90: b.lcpTP?.TP90 ?? null,
			poor: pct(b.lcpPoorRate)
		});
	}
}
const HOURLY = [...hourByTs.values()];

const inPre = (r: HourBucket) => r.date >= JUMP_PRE_START && r.date <= JUMP_PRE_END;
const inPost = (r: HourBucket) => r.date >= JUMP_POST_START && r.date <= JUMP_POST_END;

/** 同一钟点跨多天的桶按 PV 加权合成一个值，等价于该钟点的逐次页加载平均。 */
function weighted(rows: HourBucket[], key: 'mean' | 'p95' | 'poor'): number | null {
	const valid = rows.filter((r) => r[key] != null);
	const w = valid.reduce((s, r) => s + r.pv, 0);
	return w ? valid.reduce((s, r) => s + (r[key] as number) * r.pv, 0) / w : null;
}
const avgPv = (rows: HourBucket[]) =>
	rows.length ? Math.round(rows.reduce((s, r) => s + r.pv, 0) / rows.length) : 0;

export interface HourRow {
	hour: number;
	preBuckets: number;
	postBuckets: number;
	prePv: number;
	postPv: number;
	preMean: number | null;
	postMean: number | null;
	dMean: number | null;
	preP95: number | null;
	postP95: number | null;
	dP95: number | null;
	prePoor: number | null;
	postPoor: number | null;
	dPoor: number | null;
}

const diff = (a: number | null, b: number | null) => (a != null && b != null ? b - a : null);

export const JUMP_HOURLY_ROWS: HourRow[] = Array.from({ length: 24 }, (_, hour) => {
	const pre = HOURLY.filter((r) => inPre(r) && r.hour === hour && r.pv >= JUMP_PV_FLOOR);
	const post = HOURLY.filter((r) => inPost(r) && r.hour === hour && r.pv >= JUMP_PV_FLOOR);
	const preMean = weighted(pre, 'mean');
	const postMean = weighted(post, 'mean');
	const preP95 = weighted(pre, 'p95');
	const postP95 = weighted(post, 'p95');
	const prePoor = weighted(pre, 'poor');
	const postPoor = weighted(post, 'poor');
	return {
		hour,
		preBuckets: pre.length,
		postBuckets: post.length,
		prePv: avgPv(pre),
		postPv: avgPv(post),
		preMean,
		postMean,
		dMean: diff(preMean, postMean),
		preP95,
		postP95,
		dP95: diff(preP95, postP95),
		prePoor,
		postPoor,
		dPoor: diff(prePoor, postPoor)
	};
}).filter((r) => r.dMean != null && r.dP95 != null);

/** 钟点等权：每个钟点各算一票。 */
export const JUMP_HOURLY_SUMMARY = {
	hours: JUMP_HOURLY_ROWS.length,
	preMean: mean(JUMP_HOURLY_ROWS.map((r) => r.preMean as number)) as number,
	postMean: mean(JUMP_HOURLY_ROWS.map((r) => r.postMean as number)) as number,
	preP95: mean(JUMP_HOURLY_ROWS.map((r) => r.preP95 as number)) as number,
	postP95: mean(JUMP_HOURLY_ROWS.map((r) => r.postP95 as number)) as number,
	prePoor: mean(JUMP_HOURLY_ROWS.map((r) => r.prePoor as number)) as number,
	postPoor: mean(JUMP_HOURLY_ROWS.map((r) => r.postPoor as number)) as number,
	get dMean() {
		return this.postMean - this.preMean;
	},
	get dP95() {
		return this.postP95 - this.preP95;
	},
	get dPoor() {
		return this.postPoor - this.prePoor;
	},
	betterMean: JUMP_HOURLY_ROWS.filter((r) => (r.dMean as number) < 0).length,
	betterP95: JUMP_HOURLY_ROWS.filter((r) => (r.dP95 as number) < 0).length,
	betterPoor: JUMP_HOURLY_ROWS.filter((r) => r.dPoor != null && r.dPoor < 0).length
};

/** 小时桶 TP95 与 TP90 相等的比例：分位退化，P95 只能当尾部代理。 */
export const JUMP_HOURLY_DEGENERATE = (() => {
	const scoped = HOURLY.filter((r) => (inPre(r) || inPost(r)) && r.pv >= JUMP_PV_FLOOR);
	const valid = scoped.filter((r) => r.p95 != null && r.tp90 != null);
	return valid.length ? valid.filter((r) => r.p95 === r.tp90).length / valid.length : null;
})();

/** 同窗口 LCP 样本数 / PV：PV 只是权重代理，不是样本数。 */
export const JUMP_SAMPLE_PV_RATIO = (() => {
	const dates = [...PRE_DATES, ...POST_DATES];
	const pv = dates.reduce((s, d) => s + (pvByDate.get(d) ?? 0), 0);
	const n = dates.reduce((s, d) => s + (samplesByDate.get(d) ?? 0), 0);
	return pv ? n / pv : null;
})();

/** 当前窗口的每日 PV（表一的 PV 列来自这里）。 */
export const JUMP_PV_BY_DATE: Record<string, number> = Object.fromEntries(
	[...PRE_DATES, ...POST_DATES]
		.filter((d) => pvByDate.has(d))
		.map((d) => [d, pvByDate.get(d) as number])
);

// ---------- 日柱图的辅助线（PV 调整 + 两版发布线） ----------
export const JUMP_RELEASE_MARKS = [
	{ date: '2026-10-27', label: '第一版\n10-27 全量' },
	{ date: '2026-10-30', label: '第二版\n10-30 下午全量' }
];

function ols(points: { x: number; y: number }[]): { a: number; b: number; r2: number } {
	const n = points.length;
	const sx = points.reduce((s, p) => s + p.x, 0);
	const sy = points.reduce((s, p) => s + p.y, 0);
	const sxx = points.reduce((s, p) => s + p.x * p.x, 0);
	const sxy = points.reduce((s, p) => s + p.x * p.y, 0);
	const b = (n * sxy - sx * sy) / (n * sxx - sx * sx);
	const a = (sy - b * sx) / n;
	const ybar = sy / n;
	const ssr = points.reduce((s, p) => s + (p.y - (a + b * p.x)) ** 2, 0);
	const sst = points.reduce((s, p) => s + (p.y - ybar) ** 2, 0);
	return { a, b, r2: sst ? 1 - ssr / sst : 0 };
}

const fitPoints = PRE_DATES.filter((d) => dailyP95.has(d) && pvByDate.has(d)).map((d) => ({
	x: Math.log(pvByDate.get(d) as number),
	y: dailyP95.get(d) as number
}));
const FIT = ols(fitPoints);
const PV_REF = Math.exp(fitPoints.reduce((s, p) => s + p.x, 0) / fitPoints.length);

/** 抹掉 PV 影响后的日 P95：p95 − b·(lnPV − lnPVref)。 */
export const JUMP_ADJ_BY_DATE: Record<string, number> = Object.fromEntries(
	dailyBuckets
		.filter((d) => d.p95 != null && pvByDate.has(d.date))
		.map((d) => [
			d.date,
			(d.p95 as number) - FIT.b * (Math.log(pvByDate.get(d.date) as number) - Math.log(PV_REF))
		])
);

const isWeekday = (date: string) => {
	const w = new Date(`${date}T00:00:00Z`).getUTCDay();
	return w >= 1 && w <= 5;
};
const adjLevel = (dates: string[]) =>
	mean(
		dates.filter((d) => isWeekday(d) && JUMP_ADJ_BY_DATE[d] != null).map((d) => JUMP_ADJ_BY_DATE[d])
	) as number;

const PRE_WEEKDAYS = PRE_DATES.filter(isWeekday);
const POST_WEEKDAYS = POST_DATES.filter(isWeekday);

export const JUMP_ADJ_FIT = {
	/** p95 = a + b·ln(PV)，只用 10-19~10-25 的日桶拟合。 */
	b: FIT.b,
	r2: FIT.r2,
	pvRef: PV_REF,
	points: fitPoints.length,
	/** 工作日口径：前 10-19~10-25 的 5 个工作日 vs 后 11-02~11-06 的 5 个工作日。 */
	preLevel: adjLevel(PRE_WEEKDAYS),
	postLevel: adjLevel(POST_WEEKDAYS),
	delta: adjLevel(POST_WEEKDAYS) - adjLevel(PRE_WEEKDAYS),
	preDays: PRE_WEEKDAYS.length,
	postDays: POST_WEEKDAYS.length
};
