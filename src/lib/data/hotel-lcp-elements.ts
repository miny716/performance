// 预发环境现场抓取的 LCP 元素（scripts/capture_lcp.sh → PerformanceObserver buffered）。
// 一次采样、移动模拟 390×844 @3x，带登录态（Cookie）与企业选择；不是 SGM 的全量统计。
import home from '../../data/hotel/perf/lcp-element-home-20261030.json';
import jump from '../../data/hotel/perf/lcp-element-jump-20261030.json';
import list from '../../data/hotel/perf/lcp-element-list-20261030.json';
import detail from '../../data/hotel/perf/lcp-element-detail-20261030.json';
import order from '../../data/hotel/perf/lcp-element-order-20261030.json';
import homeShot from '../../data/hotel/perf/lcp-element-home-20261030.png';
import jumpShot from '../../data/hotel/perf/lcp-element-jump-20261030.png';
import listShot from '../../data/hotel/perf/lcp-element-list-20261030.png';
import detailShot from '../../data/hotel/perf/lcp-element-detail-20261030.png';
import orderShot from '../../data/hotel/perf/lcp-element-order-20261030.png';

export const LCP_ELEMENT_CAPTURE_LABEL = '2026-10-30 · trip-pre.jd.com';

export interface LcpElementRect {
	x: number;
	y: number;
	w: number;
	h: number;
}

export interface LcpElementCapture {
	key: string;
	label: string;
	url: string;
	finalUrl: string;
	title: string;
	fetchedAt: string;
	lcpMs: number;
	size: number;
	candidateCount: number;
	tag: string;
	selector: string;
	class: string | null;
	rect: LcpElementRect;
	text: string | null;
	src: string | null;
	/** 抓取时的页面截图（视口 390×844 @3x），元素位置按 rect 叠框 */
	shot: string;
	viewport: { width: number; height: number };
	/** 元素形态：背景图容器 / <img> / 文本块 / 图标 */
	kind: string;
	/** 抓取时的页面内容状态，用于判断该元素能否代表线上首屏 */
	contentState: 'loaded' | 'skeleton' | 'blank' | 'error';
	/** 该元素能否用于首屏 LCP 归因 */
	attributable: boolean;
	note: string;
}

interface RawCandidate {
	startTime: number;
	size: number;
	element: {
		tag: string;
		class: string | null;
		src: string | null;
		text: string | null;
		rect: LcpElementRect;
		selector: string | null;
	} | null;
}

interface RawCapture {
	meta: {
		url: string;
		finalUrl: string;
		title: string;
		fetchedAt: string;
		viewport: { width: number; height: number };
	};
	lcpCandidates: RawCandidate[];
}

const JUDGE: Record<string, Pick<LcpElementCapture, 'kind' | 'contentState' | 'attributable' | 'note'>> = {
	home: {
		kind: '文本块（内容容器）',
		contentState: 'loaded',
		attributable: true,
		note: '首屏内容完整加载，顶部 banner 是背景图、不参与 LCP 候选，最大绘制是 390×780 的内容容器文本块。'
	},
	jump: {
		kind: '图标 <img>（客服 18×18）',
		contentState: 'blank',
		attributable: false,
		note: '只有 1 个候选且是 18×18 客服图标：无城市/日期参数时中间页不渲染内容，不能代表带参跳转时的首屏。'
	},
	list: {
		kind: '<img>（百度地图瓦片）',
		contentState: 'loaded',
		attributable: true,
		note: '列表已加载真实酒店卡片，但 LCP 是 256×256 的地图瓦片，位于列表层之下不可见；可见的最大元素其实是酒店卡片图（约 95×170）。'
	},
	detail: {
		kind: '背景图容器',
		contentState: 'loaded',
		attributable: true,
		note: '详情完整加载，LCP 是 390×214 的顶部大图容器（CSS 背景图，元素类名 noUrlImage），不是 <img>，因此图片预加载与背景图解码都会影响 LCP。'
	},
	order: {
		kind: '文本块（弹层文案）',
		contentState: 'error',
		attributable: false,
		note: '裸 /whotel/order 缺订单上下文，页面弹「此酒店无法预订，请选择其他酒店」，LCP 是这个弹层文案，不能代表正常下单页。'
	}
};

const RAW: { key: string; label: string; raw: RawCapture; shot: string }[] = [
	{ key: 'home', label: '首页', raw: home as unknown as RawCapture, shot: homeShot },
	{ key: 'jump', label: '中间页', raw: jump as unknown as RawCapture, shot: jumpShot },
	{ key: 'list', label: '列表', raw: list as unknown as RawCapture, shot: listShot },
	{ key: 'detail', label: '详情', raw: detail as unknown as RawCapture, shot: detailShot },
	{ key: 'order', label: '下单', raw: order as unknown as RawCapture, shot: orderShot }
];

export const LCP_ELEMENT_CAPTURES: LcpElementCapture[] = RAW.map(({ key, label, raw, shot }) => {
	const candidates = raw.lcpCandidates ?? [];
	const last = candidates[candidates.length - 1];
	const el = last?.element;
	const judge = JUDGE[key];
	return {
		key,
		label,
		url: raw.meta.url,
		finalUrl: raw.meta.finalUrl,
		title: raw.meta.title,
		fetchedAt: raw.meta.fetchedAt,
		lcpMs: last?.startTime ?? 0,
		size: last?.size ?? 0,
		candidateCount: candidates.length,
		tag: el?.tag ?? '-',
		selector: el?.selector ?? '-',
		class: el?.class ?? null,
		rect: el?.rect ?? { x: 0, y: 0, w: 0, h: 0 },
		text: el?.text ?? null,
		src: el?.src ?? null,
		shot,
		viewport: raw.meta.viewport ?? { width: 390, height: 844 },
		...judge
	};
});

/** 能用于归因的页面；其余（中间页空白、下单页报错）在页面上标注不可用。 */
export const LCP_ELEMENT_USABLE = LCP_ELEMENT_CAPTURES.filter((c) => c.attributable);
