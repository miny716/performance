// 页面首屏接口链：结构依据 test-results/2026-10-30 酒店链路五页首屏接口清单.md，
// 耗时默认取 SGM 接口总览 sgm/api-timing-20261020.json（2026-10-20 全天接口平均耗时）。
// 串行合计 = 按代码执行顺序把串行组相加，同组并行取最大值；
// 条件接口（jwt、第二页 search、直接进入详情等）不计入，避免与常规路径重复计算。
// 结构（NODES）只有一份，不同时间窗的耗时通过 buildChains(apis) 注入。

import apiTimingJson from '../../data/hotel/sgm/api-timing-20261020.json';

export const API_CHAIN_DATE = apiTimingJson.date;
export const API_CHAIN_DATE_LABEL = String(API_CHAIN_DATE).replace(
	/^(\d{4})(\d{2})(\d{2})$/,
	'$1-$2-$3'
);
export const API_CHAIN_SOURCE = 'test-results/2026-10-30 酒店链路五页首屏接口清单.md';

export interface ApiTiming {
	path: string;
	avg: number;
	total: number;
}

/** 按接口路径后缀查耗时，与清单里的 suffix 写法对齐（如 hotel/search）。 */
export type ApiLookup = (suffix: string) => ApiTiming | null;

export function makeApiLookup(apis: ApiTiming[]): ApiLookup {
	// api_metric 的 server_path_like 不带前导斜杠（hotel/search），接口总览的 path 带（/api/hotel/search），两种都要能命中。
	return (suffix) => apis.find((a) => a.path === suffix || a.path.endsWith('/' + suffix)) ?? null;
}

const APIS = apiTimingJson.interfaces as ApiTiming[];

export interface ApiChainNode {
	label: string;
	/** 接口路径后缀，null 表示清单里有但 SGM 总览无对应接口。 */
	suffix: string | null;
	group: number;
	note?: string;
	missing?: string;
}

export interface ResolvedNode extends ApiChainNode {
	avg: number | null;
	total: number | null;
}

export interface ApiChainStep {
	group: number;
	nodes: ResolvedNode[];
	/** 该组耗时：并行组取组内最大值，无数据为 0。 */
	cost: number;
	missing: boolean;
}

export interface PageApiChain {
	label: string;
	steps: ApiChainStep[];
	critical: number;
	/** 有节点取不到数据，合计偏小。 */
	incomplete: boolean;
}

export type ChainNodes = Record<string, { label: string; nodes: ApiChainNode[] }>;

export const CHAIN_NODES: ChainNodes = {
	home: {
		label: '首页',
		nodes: [
			{ group: 0, label: 'getCurrentUser', suffix: 'csc/basics/user/getCurrentUser', note: 'Home.js:225' },
			{ group: 1, label: 'findCompanyById', suffix: 'csc/basics/company/findCompanyById', note: 'Home.js:227' },
			{ group: 2, label: 'getApplyConfig', suffix: 'csc/companyConfig/getApplyConfig', note: 'Home.js:260-266，五配置并发' },
			{
				group: 2,
				label: 'findByTravelTypeAndUserId',
				suffix: 'csc/basics/applicationForm/findByTravelTypeAndUserId'
			},
			{ group: 2, label: 'getWhiteUserIdList', suffix: 'csc/companyConfig/getWhiteUserIdList' },
			{ group: 2, label: 'findUserInfoByNew', suffix: 'csc/standard/secretaryRule/findUserInfoByNew' },
			{ group: 2, label: 'findRankApprove', suffix: 'csc/basics/rank/findRankApprove' },
			{ group: 3, label: 'canPay', suffix: 'csc/basics/company/new/canPay', note: 'Home.js:325，串行' },
			{
				group: 4,
				label: '可用场景',
				suffix: null,
				note: 'Home.js:1723 availableSceneByCityAndUser，差标请求的入参',
				missing: 'SGM 接口总览（90 个接口）里没有 availableSceneByCityAndUser'
			},
			{
				group: 5,
				label: '差标',
				suffix: 'csc/criteria/hotel/listByCityCodeWithSceneCascading',
				note: 'Home.js:1732'
			}
		]
	},
	jump: {
		label: '中间页',
		nodes: [
			{ group: 0, label: 'getCurrentUser', suffix: 'csc/basics/user/getCurrentUser', note: 'Jump.js:175' },
			{ group: 1, label: 'findCompanyById', suffix: 'csc/basics/company/findCompanyById', note: 'Jump.js:190-194，并发批' },
			{ group: 1, label: 'getApplyConfig', suffix: 'csc/companyConfig/getApplyConfig' },
			{
				group: 1,
				label: 'findByTravelTypeAndUserId',
				suffix: 'csc/basics/applicationForm/findByTravelTypeAndUserId'
			},
			{
				group: 2,
				label: '可用场景',
				suffix: null,
				note: 'Jump.js:938 availableSceneByCityAndUser',
				missing: 'SGM 接口总览（90 个接口）里没有 availableSceneByCityAndUser'
			},
			{
				group: 3,
				label: '差标',
				suffix: 'csc/criteria/hotel/listByCityCodeWithSceneCascading',
				note: 'Jump.js:947，导航后才返回'
			}
		]
	},
	list: {
		label: '列表',
		nodes: [
			{
				group: 0,
				label: '差标',
				suffix: 'csc/criteria/hotel/listByCityCodeWithSceneCascading',
				note: 'HotelList.js:124-126，无缓存时'
			},
			{ group: 1, label: 'hotel/search', suffix: 'hotel/search', note: 'HotelList.js:612，首屏召回' }
		]
	},
	detailAll: {
		label: '详情',
		nodes: [
			{ group: 0, label: 'hotel/detail', suffix: 'hotel/detail', note: 'HotelDetail.js:281' },
			{ group: 0, label: 'hotelRatePlans', suffix: 'hotel/hotelRatePlans', note: 'HotelDetail.js:292，带 restrictPrice' }
		]
	},
	order: {
		label: '下单',
		nodes: [
			{ group: 0, label: 'getByChannelId', suffix: 'csc/basics/channelConfig/getByChannelId', note: 'app.js:110' },
			{
				group: 1,
				label: '成本中心初始化',
				suffix: null,
				note: 'initCostCenterConfig 为多接口组合（候选 getCompareData / getCostCenter / getFeeType）',
				missing: '组合接口无单一耗时，未计入'
			},
			{
				group: 2,
				label: 'calculateAmount',
				suffix: 'mallHotelOrderWeb/calculateAmount',
				note: 'HotelOrder.js:409-413，E/M/P ×3 并行'
			},
			{
				group: 3,
				label: 'checkOrderInfo',
				suffix: 'mallHotelOrderWeb/checkOrderInfo',
				note: 'HotelOrder.js:423-430，企业付/混合付二选一'
			},
			{ group: 4, label: 'getPayTypeList', suffix: 'mallHotelOrderWeb/getPayTypeList', note: 'OrderPage.js:930' },
			{ group: 5, label: 'validateOrder', suffix: 'mallHotelOrderWeb/validateOrder', note: 'OrderPage.js:933' },
			{ group: 6, label: 'getCurrentUser', suffix: 'csc/basics/user/getCurrentUser', note: 'OrderPage.js:958-975 同批' },
			{ group: 6, label: '会员状态', suffix: 'hotel/basics/platformAccountApply/status' },
			{ group: 6, label: '性别管控', suffix: 'csc/companyConfig/getHotelSexControlConfig' },
			{ group: 6, label: '差标 V1', suffix: 'csc/criteria/hotel/listByCityCodeWithScene' },
			{ group: 6, label: 'getApplyConfig', suffix: 'csc/companyConfig/getApplyConfig' },
			{ group: 6, label: 'findRankApprove', suffix: 'csc/basics/rank/findRankApprove' },
			{ group: 6, label: 'getWhiteUserIdList', suffix: 'csc/companyConfig/getWhiteUserIdList' },
			{ group: 6, label: 'findUserInfoByNew', suffix: 'csc/standard/secretaryRule/findUserInfoByNew' },
			{
				group: 7,
				label: 'findByIdsIsRank',
				suffix: 'csc/basics/user/findByIdsIsRank',
				note: 'OrderPage.js:979，位于前面 Promise.all 之后'
			},
			{
				group: 7,
				label: 'canPay',
				suffix: 'csc/basics/company/new/canPay',
				note: 'OrderPage.js:981，与 findByIdsIsRank 相邻；串/并行未在清单中写明，按并行取最大'
			}
		]
	}
};

function build(raw: { label: string; nodes: ApiChainNode[] }, lookup: ApiLookup): PageApiChain {
	const groups = [...new Set(raw.nodes.map((n) => n.group))].sort((a, b) => a - b);
	const steps: ApiChainStep[] = groups.map((group) => {
		const nodes: ResolvedNode[] = raw.nodes
			.filter((n) => n.group === group)
			.map((n) => {
				const api = n.suffix ? lookup(n.suffix) : null;
				return { ...n, avg: api?.avg ?? null, total: api?.total ?? null };
			});
		const withData = nodes.filter((n) => n.avg != null);
		const cost = withData.length ? Math.max(...withData.map((n) => n.avg as number)) : 0;
		return { group, nodes, cost, missing: withData.length === 0 };
	});
	return {
		label: raw.label,
		steps,
		critical: steps.reduce((sum, s) => sum + s.cost, 0),
		incomplete: steps.some((s) => s.missing)
	};
}

/** 用同一套链结构、按给定接口耗时构建五页链。 */
export function buildChains(apis: ApiTiming[]): Record<string, PageApiChain> {
	const lookup = makeApiLookup(apis);
	return Object.fromEntries(Object.entries(CHAIN_NODES).map(([key, raw]) => [key, build(raw, lookup)]));
}

export const PAGE_API_CHAIN: Record<string, PageApiChain> = buildChains(APIS);

/** 有首屏接口链的页面（清单只覆盖这五页）。 */
export const API_CHAIN_KEYS = Object.keys(PAGE_API_CHAIN);
