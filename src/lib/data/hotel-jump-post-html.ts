// 中间页 /whotel/jump「HTML 后阶段」派生分析。
// 由 scripts/build-hotel-jump-post-html.cjs 生成；组件不再计算或补点。

import raw from '../../data/hotel/perf/jump-post-html-20261116-20261122.json';

export interface JumpPostHtmlDaily {
	day: string;
	loads: number;
	pageMinutes: number;
	htmlRequest: number | null;
	htmlRequestP95: number | null;
	ready: number | null;
	readyP95: number | null;
	res: number | null;
	resP95: number | null;
	dom: number | null;
	domP95: number | null;
	fpt: number | null;
	fptP95: number | null;
	cost: number | null;
	costP95: number | null;
	lcp: number | null;
	tti: number | null;
	tbt: number | null;
	fcp: number | null;
	ttfb: number | null;
	vitalsMinutes: number;
}

export interface JumpPostHtmlSummary {
	lcpTP95: number | null;
	ttiTP95: number | null;
	tbtTP95: number | null;
	fcpTP95: number | null;
	ttfbTP95: number | null;
	lcpMean: number | null;
	ttiMean: number | null;
	tbtMean: number | null;
	fcpMean: number | null;
	ttfbMean: number | null;
	lcpTotal: number | null;
	ttiTotal: number | null;
	tbtTotal: number | null;
}

export interface JumpPostHtmlOverall {
	loads: number;
	pageMinutes: number;
	vitalsMinutes: number;
	htmlRequest: number | null;
	htmlRequestP95: number | null;
	ready: number | null;
	readyP95: number | null;
	res: number | null;
	resP95: number | null;
	dom: number | null;
	domP95: number | null;
	fpt: number | null;
	fptP95: number | null;
	cost: number | null;
	costP95: number | null;
	ttfb: number | null;
	lcp: number | null;
	tti: number | null;
	tbt: number | null;
	fcp: number | null;
	vitalsTtfb: number | null;
	summary: JumpPostHtmlSummary;
}

export interface JumpPostHtmlResource {
	kind: 'api' | 'static' | string;
	type: string;
	name: string;
	sampleCount: number;
	requests: number;
	avgCost: number | null;
	maxCost: number | null;
	avgStart: number | null;
	totalBytes: number | null;
}

export interface JumpPostHtmlResourceType {
	kind: string;
	type: string;
	requests: number;
	avgCost: number | null;
	maxCost: number | null;
	bytes: number | null;
}

export interface JumpPostHtmlNavigation {
	key: string;
	label: string;
	start: number;
	end: number;
	ms: number;
}

export interface JumpPostHtmlSampleResource {
	kind: string;
	type: string;
	name: string;
	start: number | null;
	end: number | null;
	cost: number | null;
	size: number;
	status: number | null;
}

export interface JumpPostHtmlWaterfallSample {
	id: string;
	date: string | null;
	time: string | null;
	lcp: number | null;
	fcp: number | null;
	ttfb: number | null;
	loadEnd: number | null;
	navType: string | null;
	navigation: JumpPostHtmlNavigation[];
	phases4: { key: string; label: string; ms: number | null; share: number | null }[];
	phases4Detail: { label: string; ms: number | null }[];
	topResources: JumpPostHtmlSampleResource[];
}

export interface JumpPostHtmlData {
	meta: {
		label: string;
		url: string;
		app: string;
		range: string;
		timezone: string;
		builtBy: string;
		builtAt: string;
		caliber: {
			page: string;
			htmlRequest: string;
			vitals: string;
			waterfall: string;
		};
		limits: string[];
		sources: {
			page: { file: string; caliber: string | null; dataIntegrity: Record<string, unknown> | null };
			vitals: { file: string; caliber: string | null; dataIntegrity: Record<string, unknown> | null };
			summary: { file: string; fetchedAt: string | null; fetchVersion: string | null };
			waterfalls: string[];
		};
	};
	overall: JumpPostHtmlOverall;
	daily: JumpPostHtmlDaily[];
	resourceTop: JumpPostHtmlResource[];
	resourceTypes: JumpPostHtmlResourceType[];
	waterfallSamples: JumpPostHtmlWaterfallSample[];
}

export const JUMP_POST_HTML = raw as unknown as JumpPostHtmlData;
export const JUMP_POST_HTML_LABEL = JUMP_POST_HTML.meta.range;
