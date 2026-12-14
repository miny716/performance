<script lang="ts">
	import Chart from './Chart.svelte';
	import type { EChartsOption } from 'echarts';
	import { PERF_DATE, scoreOf, type RouteMeta } from '$lib/data/hotel-perf';

	// Web Vitals 分项评分雷达：SGM 对每项指标的 0–100 分级评分，直接看短板。
	// 详情页无 vitals 样本，不列入；应用整体作为虚线基线。

	export let routes: RouteMeta[] = [];
	export let title = 'Web Vitals 分项评分雷达';

	const C = {
		fg: '#e6e8eb',
		muted: '#8b939d',
		border: '#2a323d'
	};

	const PALETTE: Record<string, string> = {
		app: '#94a3b8',
		home: '#60a5fa',
		jump: '#f87171',
		list: '#34d399',
		order: '#fbbf24',
		hotelOrder: '#4dd0e1'
	};

	const SCORE_METRICS = [
		{ key: 'lcp', label: 'LCP' },
		{ key: 'fcp', label: 'FCP' },
		{ key: 'ttfb', label: 'TTFB' },
		{ key: 'inp', label: 'INP' },
		{ key: 'tbt', label: 'TBT' },
		{ key: 'tti', label: 'TTI' },
		{ key: 'cls', label: 'CLS' }
	] as const;

	const option: EChartsOption = {
		title: {
			text: title,
			subtext: `${PERF_DATE} · 0–100 分 · 越高越好`,
			left: 'center',
			textStyle: { color: C.fg, fontSize: 15, fontWeight: 600 },
			subtextStyle: { color: C.muted, fontSize: 12 }
		},
		tooltip: {
			trigger: 'item',
			backgroundColor: '#0f1419',
			borderColor: C.border,
			borderWidth: 1,
			textStyle: { color: C.fg, fontSize: 12 },
			formatter: (p: any) => {
				const scores: number[] = p.value ?? [];
				const rows = SCORE_METRICS.map(
					(m, i) =>
						`<div style="display:flex;gap:12px;justify-content:space-between"><span>${m.label}</span><b style="color:${scoreColor(scores[i])}">${Math.round(scores[i] ?? 0)}</b></div>`
				);
				return `<div style="font-weight:600;margin-bottom:4px">${p.name}</div>${rows.join('')}`;
			}
		},
		legend: {
			bottom: 0,
			left: 'center',
			textStyle: { color: C.muted, fontSize: 12 },
			inactiveColor: '#4a5260',
			itemWidth: 14,
			itemHeight: 8
		},
		radar: {
			center: ['50%', '52%'],
			radius: '62%',
			indicator: SCORE_METRICS.map((m) => ({ name: m.label, max: 100 })),
			axisName: { color: C.fg, fontSize: 12 },
			splitLine: { lineStyle: { color: C.border } },
			splitArea: { areaStyle: { color: ['rgba(255,255,255,0.015)', 'transparent'] } },
			axisLine: { lineStyle: { color: C.border } }
		},
		series: [
			{
				type: 'radar',
				symbol: 'circle',
				symbolSize: 3,
				data: routes.map((r) => {
					const color = PALETTE[r.key] ?? C.muted;
					return {
						name: r.label,
						value: SCORE_METRICS.map((m) => scoreOf(r.key, m.key) ?? 0),
						lineStyle: {
							width: r.key === 'app' ? 1.2 : 1.8,
							color,
							type: r.key === 'app' ? 'dashed' : 'solid'
						},
						itemStyle: { color },
						areaStyle: { color, opacity: r.key === 'app' ? 0.02 : 0.06 }
					};
				})
			}
		]
	};

	function scoreColor(v: number | undefined): string {
		if (v == null) return C.muted;
		if (v >= 90) return '#34d399';
		if (v >= 75) return '#fbbf24';
		return '#f87171';
	}
</script>

<div class="perf-card">
	<Chart {option} height="440px" />
	<p class="note">
		评分由 SGM 对各指标分级换算，0–100 分，越高越好。中间页 TTI 评分最低（41），是其体验短板；
		下单页 TBT 评分 6（全天 P95 被 13:00 单小时长任务拉高）。
	</p>
</div>

<style>
	.perf-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 18px 20px 14px;
	}
	.note {
		font-size: 12px;
		color: var(--muted);
		margin: 4px 0 0;
		line-height: 1.6;
	}
</style>
