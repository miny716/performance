// 酒店 H5 性能数据骨架。
// 数据来源暂时硬编码在项目里缓存，后续再填充真实指标。

export interface InterfaceMetric {
	/** 接口路径 */
	path: string;
	/** 作用 */
	purpose: string;
	/** 平均耗时 ms */
	avg: number;
	/** tp90（分钟桶 tp90 的 P90）ms */
	tp90: number;
	/** tp99（分钟桶 tp99 的 P99）ms */
	tp99: number;
}

export interface RouteMetric {
	/** 路由 */
	route: string;
	/** 页面名 */
	page: string;
	/** LCP P95 ms（无数据为 null） */
	lcp: number | null;
	/** INP P95 ms */
	inp: number | null;
	/** CLS P95 */
	cls: number | null;
}

export interface BusinessPerf {
	/** 路由 id */
	id: string;
	/** 业务名 */
	name: string;
	/** SGM 应用名 */
	app: string;
	/** 代码仓 */
	repo: string;
	/** 一句话现状 */
	summary: string;
	/** 路由级指标（待填充） */
	routes: RouteMetric[];
	/** 接口级指标（待填充） */
	apis: InterfaceMetric[];
}

// 业务骨架清单，仅保留酒店。
export const businesses: BusinessPerf[] = [
	{
		id: 'hotel',
		name: '酒店',
		app: 'BTripHotel',
		repo: 'wmhotel',
		summary: '酒店核心接口分钟级 TP99（搜索、详情、报价、下单链路）与页面链路性能',
		routes: [],
		apis: []
	}
];

export function getBusiness(id: string): BusinessPerf | undefined {
	return businesses.find((b) => b.id === id);
}
