<script lang="ts">
	import Chart from './Chart.svelte';
	import type { EChartsOption } from 'echarts';
	import {
		VITAL_METRICS,
		PERF_DATE,
		p95Of,
		samplesOf,
		type VitalMetric,
		type VitalMetricKey,
		type RouteMeta
	} from '$lib/data/hotel-perf';

	// 各节点核心体验指标 TP95 对比：指标可切换，柱色按 Web Vitals 阈值分级。
	// 数据来自 vitals summary（全天 TP95），不含详情页（SGM 无 /detail/:id 的 vitals）。

	export let routes: RouteMeta[] = [];
	export let title = '各节点核心体验指标 TP95 对比';

	let metricKey: VitalMetricKey = 'lcp';

	const C = {
		fg: '#e6e8eb',
		muted: '#8b939d',
		border: '#2a323d',
		good: '#34d399',
		warn: '#fbbf24',
		poor: '#f87171'
	};

	function colorOf(v: number | null, metric: VitalMetric): string {
		if (v == null) return C.muted;
		if (v <= metric.good) return C.good;
		if (v <= metric.poor) return C.warn;
		return C.poor;
	}

	function statusOf(v: number | null, metric: VitalMetric): string {
		if (v == null) return '无数据';
		if (v <= metric.good) return '良好';
		if (v <= metric.poor) return '需改进';
		return '较差';
	}

	let option: EChartsOption = {};
	let metric: VitalMetric = VITAL_METRICS[0];

	$: metric = VITAL_METRICS.find((m) => m.key === metricKey) ?? VITAL_METRICS[0];
	$: option = buildOption(metric);

	function buildOption(m: VitalMetric): EChartsOption {
		const values = routes.map((r) => p95Of(r.key, m.key));

		return {
			title: {
				text: title,
				subtext: `${PERF_DATE} · TP95 口径 · 越低越好`,
				left: 'center',
				textStyle: { color: C.fg, fontSize: 15, fontWeight: 600 },
				subtextStyle: { color: C.muted, fontSize: 12 }
			},
			tooltip: {
				trigger: 'axis',
				axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(255,255,255,0.04)' } },
				backgroundColor: '#0f1419',
				borderColor: C.border,
				borderWidth: 1,
				textStyle: { color: C.fg, fontSize: 12 },
				formatter: (params: any) => {
					const p = Array.isArray(params) ? params[0] : params;
					if (!p) return '';
					const route = routes[p.dataIndex];
					const v = typeof p.value === 'number' ? p.value : null;
					const samples = samplesOf(route.key, m.key);
					const lines = [
						`<div style="font-weight:600;margin-bottom:4px">${route.label} <span style="color:${C.muted};font-weight:400">${route.path}</span></div>`,
						`<div>${m.label} TP95：<b style="color:${colorOf(v, m)}">${v == null ? '—' : Math.round(v) + ' ms'}</b>（${statusOf(v, m)}）</div>`,
						`<div style="color:${C.muted};font-size:11px">阈值：良好 ≤ ${m.good}ms，较差 > ${m.poor}ms</div>`
					];
					if (samples != null) {
						lines.push(`<div style="color:${C.muted};font-size:11px">样本：${samples}</div>`);
					}
					return lines.join('');
				}
			},
			grid: { left: 64, right: 28, top: 78, bottom: 36 },
			xAxis: {
				type: 'category',
				data: routes.map((r) => r.label),
				axisLine: { lineStyle: { color: C.border } },
				axisTick: { show: false },
				axisLabel: { color: C.muted, fontSize: 12 }
			},
			yAxis: {
				type: 'value',
				name: `${m.label} TP95 (ms)`,
				nameTextStyle: { color: C.muted, fontSize: 11 },
				axisLine: { show: false },
				axisTick: { show: false },
				axisLabel: { color: C.muted },
				splitLine: { lineStyle: { color: C.border, type: 'dashed' } }
			},
			series: [
				{
					name: `${m.label} TP95`,
					type: 'bar',
					barMaxWidth: 56,
					data: values.map((v) => ({
						value: v,
						itemStyle: {
							color: colorOf(v, m),
							borderRadius: [4, 4, 0, 0]
						}
					})),
					label: {
						show: true,
						position: 'top',
						color: C.fg,
						fontSize: 11,
						formatter: (p: any) => (typeof p.value === 'number' ? `${Math.round(p.value)}` : '—')
					},
					markLine: {
						silent: true,
						symbol: 'none',
						label: { fontSize: 10, position: 'insideEndTop' },
						data: [
							{
								yAxis: m.good,
								lineStyle: { color: C.good, type: 'dashed', width: 1 },
								label: { color: C.good, formatter: `良好 ${m.good}ms` }
							},
							{
								yAxis: m.poor,
								lineStyle: { color: C.poor, type: 'dashed', width: 1 },
								label: { color: C.poor, formatter: `较差 ${m.poor}ms` }
							}
						]
					}
				}
			]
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
		<span class="hint">{metric.desc} · 阈值 {metric.good} / {metric.poor} ms</span>
	</div>
	<Chart {option} height="380px" />
	<div class="legend">
		<span class="chip good">良好 ≤ {metric.good}ms</span>
		<span class="chip warn">需改进 ≤ {metric.poor}ms</span>
		<span class="chip poor">较差 &gt; {metric.poor}ms</span>
		<span class="note">详情页无 vitals 样本，未列入本图。</span>
	</div>
</div>

<style>
	.perf-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 18px 20px 16px;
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
	.legend {
		display: flex;
		gap: 10px;
		align-items: center;
		flex-wrap: wrap;
		margin-top: 6px;
	}
	.chip {
		font-size: 11px;
		padding: 2px 9px;
		border-radius: 999px;
		font-weight: 500;
	}
	.chip.good {
		background: rgba(52, 211, 153, 0.14);
		color: #34d399;
	}
	.chip.warn {
		background: rgba(251, 191, 36, 0.14);
		color: #fbbf24;
	}
	.chip.poor {
		background: rgba(248, 113, 113, 0.14);
		color: #f87171;
	}
	.note {
		font-size: 11px;
		color: var(--muted);
		margin-left: auto;
	}
</style>
