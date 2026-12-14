// 「jump → list」现场链路样本的公共数据结构：一份样本 = 一条 ProdTraceData。
// 组件 ProdTraceView.svelte 只负责画，所有文案与数值都由样本对象提供。

export interface ProdPhase {
	key: string;
	label: string;
	from: number;
	to: number;
	color: string;
	detail: string;
}

export interface ProdRow {
	label: string;
	from: number;
	to: number;
	kind: 'doc' | 'res' | 'api' | 'map' | 'gate' | 'critical' | 'mark';
	value: string;
	hollow?: boolean;
}

export interface ProdChainStep {
	stage: 'LCP 前' | '跨 LCP' | 'LCP 后' | 'FCP 前' | '跨 FCP' | 'FCP 后' | '关键路径' | '收尾';
	step: string;
	window: string;
	ms: string;
	blocks: string;
}

export interface ProdAction {
	priority: 'P0' | 'P1' | 'P2';
	title: string;
	detail: string;
	gain: string;
	apis: string[];
}

export interface ProdDeltaRow {
	label: string;
	pre: string;
	prod: string;
	diff: string;
}

export interface ProdMark {
	ms: number;
	label: string;
	cls: 'fcp' | 'lcp' | 'end';
}

export interface ProdVital {
	label: string;
	value: string;
	unit: string;
	hot: boolean;
}

export interface ProdTraceData {
	key: string;
	meta: { label: string; env: string; device: string; throttle: string; sampling: string; source: string };
	vitals: ProdVital[];
	vitalsNote?: string;
	lcp: {
		/** 没采到 LCP 信标时为 null：不填任何推算值 */
		ms: number | null;
		/** 绘制里程碑名称。缺省按 LCP 展示。 */
		tag?: string;
		dpaFound: boolean;
		kind: string;
		position: string;
		evidence: string;
		noSelector: string;
	};
	scale: number;
	ticks: number[];
	marks: ProdMark[];
	lcpSection: {
		title: string;
		lead: string;
		budgetTitle: string;
		budgetBadge: string;
		budgetNote: string;
		tailTitle: string;
		/** 留空则按 tailPhases 里 key === 'search' 的段现算占比 */
		tailBadge: string;
		tailNote: string;
	};
	lcpPhases: ProdPhase[];
	tailPhases: ProdPhase[];
	rows: ProdRow[];
	compare: { title: string; columns: [string, string, string, string]; note: string; rows: ProdDeltaRow[] };
	chain: { title: string; rows: ProdChainStep[] };
	actions: { title: string; rows: ProdAction[] };
	caliber: string;
}
