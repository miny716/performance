<script lang="ts">
	import Chart from './Chart.svelte';
	import type { EChartsOption } from 'echarts';
	import {
		VITAL_METRICS,
		PERF_DATE,
		hourlyAvg,
		vitalHour,
		hourLabel,
		type RouteMeta,
		type VitalMetric,
		type VitalMetricKey
	} from '$lib/data/hotel-perf';

	// 逐小时体验指标时序。用小时均值而非小时 P95：单路由单小时样本常常只有几条，
	// 小时 P95 会被单条样本主导，容易误读；全天 P95 见上方对比图与汇总表。

	export let routes: RouteMeta[] = [];
	export let title = '逐小时体验指标时序';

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

	const HOURS = Array.from({ length: 24 }, (_, i) => i);
	const HOUR_LABELS = HOURS.map(hourLabel);

	let metricKey: VitalMetricKey = 'lcp';
	let metric: VitalMetric = VITAL_METRICS[0];
	let option: EChartsOption = {};

	$: metric = VITAL_METRICS.find((m) => m.key === metricKey) ?? VITAL_METRICS[0];
	$: option = buildOption(metric);

	function buildOption(m: VitalMetric): EChartsOption {
		const series: any[] = routes.map((r, idx) => {
			const color = PALETTE[r.key] ?? C.muted;
			return {
				name: r.label,
				type: 'line',
				data: HOURS.map((h) => {
					const v = hourlyAvg(vitalHour(r.key, h), m.key);
					return v == null ? null : Math.round(v * 10) / 10;
				}),
				showSymbol: true,
				symbol: 'circle',
				symbolSize: 4,
				connectNulls: false,
				smooth: false,
				lineStyle: {
					width: r.key === 'app' ? 1.2 : 1.8,
					color,
					type: r.key === 'app' ? 'dashed' : 'solid'
				},
				itemStyle: { color },
				emphasis: { focus: 'series' },
				...(idx === 0
					? {
							markLine: {
								silent: true,
								symbol: 'none',
								label: { fontSize: 10 },
								data: [
									{
										yAxis: m.good,
										lineStyle: { color: '#34d399', type: 'dashed', width: 1 },
										label: { color: '#34d399', formatter: `良好 ${m.good}ms` }
									},
									{
										yAxis: m.poor,
										lineStyle: { color: '#f87171', type: 'dashed', width: 1 },
										label: { color: '#f87171', formatter: `较差 ${m.poor}ms` }
									}
								]
							}
						}
					: {})
			};
		});

		return {
			title: {
				text: title,
				subtext: `${PERF_DATE} · ${m.label} 逐小时均值 · 缺失小时断线`,
				left: 'center',
				textStyle: { color: C.fg, fontSize: 15, fontWeight: 600 },
				subtextStyle: { color: C.muted, fontSize: 12 }
			},
			tooltip: {
				trigger: 'axis',
				axisPointer: { type: 'line', lineStyle: { color: C.muted, type: 'dashed' } },
				backgroundColor: '#0f1419',
				borderColor: C.border,
				borderWidth: 1,
				textStyle: { color: C.fg, fontSize: 12 },
				valueFormatter: (v) => (v == null ? '—' : `${v} ms`)
			},
			legend: {
				top: 52,
				left: 'center',
				textStyle: { color: C.muted, fontSize: 12 },
				inactiveColor: '#4a5260',
				itemWidth: 14,
				itemHeight: 8
			},
			grid: { left: 60, right: 28, top: 94, bottom: 46 },
			xAxis: {
				type: 'category',
				data: HOUR_LABELS,
				boundaryGap: false,
				axisLine: { lineStyle: { color: C.border } },
				axisTick: { lineStyle: { color: C.border } },
				axisLabel: { color: C.muted, fontSize: 11, interval: 1 },
				splitLine: { show: false }
			},
			yAxis: {
				type: 'value',
				name: `${m.label} 均值 (ms)`,
				nameTextStyle: { color: C.muted, fontSize: 11 },
				scale: true,
				axisLine: { show: false },
				axisTick: { show: false },
				axisLabel: { color: C.muted },
				splitLine: { lineStyle: { color: C.border, type: 'dashed' } }
			},
			series
		};
	}
</script>

<div class="perf-card">
	<div class="controls">
		<div class="tabs" role="tablist" aria-label="切换指标">
			{#each VITAL_METRICS as m (m.key)}
				<button
					class="tab"
					class:active={metricKey === m.key}
					role="tab"
					aria-selected={metricKey === m.key}
					on:click={() => (metricKey = m.key)}
				>
					{m.label}
				</button>
			{/each}
		</div>
		<span class="hint">缺失小时断线，不补点；SGM 小时桶不带样本数，0 按无样本处理</span>
	</div>
	<Chart {option} height="420px" />
</div>

<style>
	.perf-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 18px 20px 14px;
	}
	.controls {
		display: flex;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
		margin-bottom: 6px;
	}
	.tabs {
		display: flex;
		gap: 4px;
		flex-wrap: wrap;
	}
	.tab {
		font-size: 12px;
		padding: 4px 12px;
		border: 1px solid var(--border);
		background: transparent;
		color: var(--muted);
		border-radius: 6px;
		cursor: pointer;
		font-family: inherit;
		transition: color 0.15s, border-color 0.15s, background 0.15s;
	}
	.tab:hover {
		color: var(--fg);
		border-color: #4a5260;
	}
	.tab.active {
		background: rgba(77, 208, 225, 0.14);
		color: var(--accent);
		border-color: rgba(77, 208, 225, 0.4);
		font-weight: 500;
	}
	.tab:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.hint {
		font-size: 12px;
		color: var(--muted);
	}
</style>
