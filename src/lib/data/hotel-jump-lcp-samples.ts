// 中间页 /jump 的单日逐样本 LCP 统计（2026-10-29）。
// 原始数据是运营后台导出的逐条样本 CSV，含设备标识 / IP / token，不能入仓；
// 仓内只保留 scripts/build-hotel-jump-lcp-samples.cjs 产出的聚合值。
import raw from '../../data/hotel/perf/jump-lcp-samples-20261029.json';

export interface JumpLcpGroup {
	label: string;
	count: number;
	share: number;
	mean: number;
	p50: number;
	p95: number;
	poorShare: number;
}

export interface JumpLcpBucket {
	label: string;
	from: number;
	to: number | null;
	count: number;
	share: number;
}

export interface JumpLcpHour {
	hour: number;
	count: number;
	p50: number | null;
	p95: number | null;
	poorShare: number | null;
}

export interface JumpLcpData {
	meta: {
		label: string;
		url: string;
		date: string;
		window: string;
		rows: number;
		samples: number;
		duplicates: number;
		skipped: number;
		source: string;
		generatedBy: string;
		dedupe: string;
		percentile: string;
		privacy: string;
		sgmCrossCheck: {
			source: string;
			lcpTotal: number | null;
			mean: number;
			excellentRate: string;
			goodRate: string;
			poorRate: string;
			tp50: number;
			tp90: number;
			tp95: number;
		} | null;
	};
	overall: {
		count: number;
		mean: number;
		min: number;
		p10: number;
		p25: number;
		p50: number;
		p75: number;
		p90: number;
		p95: number;
		p99: number;
		max: number;
		goodRate: number;
		needsImprovementRate: number;
		poorRate: number;
		over2500: { count: number; share: number };
		over4000: { count: number; share: number };
		over6000: { count: number; share: number };
		over10000: { count: number; share: number };
	};
	histogram: JumpLcpBucket[];
	hourly: JumpLcpHour[];
	elements: JumpLcpGroup[];
	dimensions: {
		os: JumpLcpGroup[];
		network: JumpLcpGroup[];
		isp: JumpLcpGroup[];
		referer: JumpLcpGroup[];
		city: JumpLcpGroup[];
	};
}

export const JUMP_LCP = raw as JumpLcpData;
export const JUMP_LCP_LABEL = JUMP_LCP.meta.date;
