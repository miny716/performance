// 酒店各页首屏耗时拆解（尾部均值口径）——由 scripts/build-hotel-first-screen.cjs 生成。
// 组件 PhaseBreakdownBar 只吃数据，不在这里做任何计算；数值全部是派生脚本的原始输出。
// 首屏统计窗口：10-12~10-18（默认）、10-10~10-16（JoySpace 对外统计窗口）、11-15 单日与 11-16~11-22 周窗口。

import raw1012 from '../../data/hotel/sgm/first-screen/hotel-first-screen-breakdown-20261012-20261018.json';
import raw1010 from '../../data/hotel/sgm/first-screen/hotel-first-screen-breakdown-20261010-20261016.json';
import raw1115 from '../../data/hotel/sgm/first-screen/hotel-first-screen-breakdown-20261115-20261115.json';
import raw1116 from '../../data/hotel/sgm/first-screen/hotel-first-screen-breakdown-20261116-20261122.json';

export interface BreakdownSegment {
	label: string;
	ms: number;
	pct: number;
	color: string;
	detail: string;
}

export interface HotelBreakdown {
	key: string;
	label: string;
	url: string;
	apiStep: string;
	/** 残差为负、减法口径不成立的页面。条照常出，但组件必须标注轴不是 LCP。 */
	invalid?: boolean;
	/** invalid 时的原因说明；正常页面为 undefined。 */
	skipped?: string;
	meta: {
		scope: string;
		range: string;
		caliberName: string;
		caliber: string;
		caliberDoc: string;
		builtBy: string;
		builtAt: string;
		warnings: string[];
	};
	headline: {
		caliberLabel: string;
		tp95ThresholdMs: number;
		tailMeanMs: number;
		totalMs: number;
		tailMinutes: number;
		lcpMinutes: number;
		expectedMinutes: number;
		tailPageSamples: number;
	};
	segments: BreakdownSegment[];
	apis: { label: string; path: string; role: string; avgMs: number; calls: number }[];
	missingNodes: { label: string; reason: string }[];
	representativeMinute: {
		minuteLocal: string;
		lcpMs: number;
		pageSamples: number;
		resourceMs: number;
		scriptMs: number;
		apiMs: number;
		apiDetail: string;
		renderMs: number;
	} | null;
	coverage: {
		note: string;
		tailMinutes: number;
		withPageMetric: number;
		withFullApi: number;
		completeApiMinutes: number;
		noApiMinutes: number;
		lcpMinuteCoveragePct: number;
		boundaryPointsExcluded: number;
		boundaryNote: string;
	};
	consistency: {
		note: string;
		sumResourceAndScript: number;
		costAvg: number | null;
		driftPct: number | null;
		weightedTailMeanMs: number | null;
		weightedNote: string;
	};
}

interface BreakdownFileMeta {
	app: string;
	range: string;
	caliberName: string;
	builtBy: string;
	builtAt: string;
	minuteSource: string;
	summarySource: string;
	chartPage: string;
	chartNote: string;
	notCaptured: { key: string; label: string; reason: string }[];
	invalidCaliber: { key: string; label: string; reason: string }[];
	skipRule: string;
}

interface BreakdownFile {
	meta: BreakdownFileMeta;
	/** 页面唯一渲染的主链路：jump URL 的 LCP 样本 + replace 后列表运行期接口。 */
	primary: HotelBreakdown;
	pages: HotelBreakdown[];
	invalidPages: HotelBreakdown[];
}

export interface HotelFirstScreenRange {
	key: string;
	/** tab 上的短标签，如 10-12 ~ 10-18 */
	label: string;
	/** 图内标题用的窗口，如 2026-10-12 ~ 10-18 */
	title: string;
	fullRange: string;
	/** 页面唯一出图的主链路（中间页进入列表）。 */
	primary: HotelBreakdown;
	/** 含残差为负的页面，按 首页/中间页/列表/下单 排序；页面不再渲染，保留备查。 */
	pages: HotelBreakdown[];
	validPages: HotelBreakdown[];
	invalidPages: HotelBreakdown[];
	notCaptured: BreakdownFileMeta['notCaptured'];
	meta: BreakdownFileMeta;
}

const PAGE_ORDER = ['home', 'jump', 'list', 'order'];

function toRange(
	raw: BreakdownFile,
	key: string,
	label: string,
	title: string,
	fullRange: string
): HotelFirstScreenRange {
	const validPages = raw.pages.filter((p) => p.skipped == null);
	const invalidPages = raw.invalidPages;
	const pages = [...validPages, ...invalidPages].sort(
		(a, b) => PAGE_ORDER.indexOf(a.key) - PAGE_ORDER.indexOf(b.key)
	);
	return {
		key,
		label,
		title,
		fullRange,
		primary: raw.primary,
		pages,
		validPages,
		invalidPages,
		notCaptured: raw.meta.notCaptured,
		meta: raw.meta
	};
}

export const HOTEL_FIRST_SCREEN_RANGES: HotelFirstScreenRange[] = [
	toRange(
		raw1012 as unknown as BreakdownFile,
		'20261012-20261018',
		'10-12 ~ 10-18',
		'2026-10-12 ~ 10-18',
		'2026-10-12 ~ 2026-10-18'
	),
	toRange(
		raw1010 as unknown as BreakdownFile,
		'20261010-20261016',
		'10-10 ~ 10-16',
		'2026-10-10 ~ 10-16',
		'2026-10-10 ~ 2026-10-16'
	),
	toRange(
		raw1115 as unknown as BreakdownFile,
		'20261115-20261115',
		'11-15',
		'2026-11-15',
		'2026-11-15'
	),
	toRange(
		raw1116 as unknown as BreakdownFile,
		'20261116-20261122',
		'11-16 ~ 11-22',
		'2026-11-16 ~ 11-22',
		'2026-11-16 ~ 2026-11-22'
	)
];

export const HOTEL_FIRST_SCREEN_DEFAULT_KEY = '20261012-20261018';

export const HOTEL_FIRST_SCREEN_LABEL = '10-12~10-18、10-10~10-16、11-15、11-16~11-22';
