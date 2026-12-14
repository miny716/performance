<script lang="ts">
	import Chart from './Chart.svelte';
	import type { EChartsOption } from 'echarts';
	import raw from '../../data/hotel/perf/jump-lcp-category-distribution-20261120-20261125.json';

	interface Bin {
		index: number;
		from: number;
		to: number | null;
		label: string;
	}
	interface Series {
		key: string;
		label: string;
		samples: number;
		counts: number[];
		shares: number[];
		cumulativeShares: number[];
		mean: number | null;
		max: number | null;
		overflow: number;
	}
	interface Data {
		meta: {
			window: string;
			binMs: number;
			maxMs: number;
			unavailableDays: string[];
			verifiedWindows: number;
		};
		bins: Bin[];
		series: Series[];
	}

	const data = raw as Data;
	const C = {
		fg: '#e6e8eb',
		muted: '#8b939d',
		border: '#2a323d',
		business: '#60a5fa',
		personal: '#f59e0b'
	};
	const colorOf: Record<string, string> = { business: C.business, personal: C.personal };

	type Mode = 'share' | 'count';
	let mode: Mode = 'share';

	const num = (v: number | null | undefined) =>
		v == null ? '—' : Math.round(v).toLocaleString('en-US');
	const ms = (v: number | null | undefined) => (v == null ? '—' : `${num(v)} ms`);
	const shareOf = (s: Series) => (s.samples ? (s.overflow / s.samples) * 100 : 0);

	const maxSamples = Math.max(...data.series.map((s) => s.samples));

	function optionOf(m: Mode): EChartsOption {
		const labels = data.bins.map((b) => b.label);
		return {
			title: {
				text: '中间页 /whotel/jump LCP 耗时分布 · 因公 / 因私（100ms 分桶）',
				subtext: `${data.meta.window} · ${m === 'share' ? '各场景内占比' : '样本数'} · 因公 n=${num(data.series[0]?.samples)} / 因私 n=${num(data.series[1]?.samples)}`,
				left: 'center',
				textStyle: { color: C.fg, fontSize: 15, fontWeight: 600 },
				subtextStyle: { color: C.muted, fontSize: 12 }
			},
			tooltip: {
				trigger: 'axis',
				axisPointer: { type: 'line', lineStyle: { color: C.muted } },
				backgroundColor: '#0f1419',
				borderColor: C.border,
				borderWidth: 1,
				textStyle: { color: C.fg, fontSize: 12 },
				formatter: (params: any) => {
					const rows = Array.isArray(params) ? params : [params];
					const idx = rows[0]?.dataIndex ?? -1;
					const bin = data.bins[idx];
					if (!bin) return '';
					const lines = [`<div style="font-weight:600;margin-bottom:4px">${bin.label} ms</div>`];
					for (const s of data.series) {
						const color = colorOf[s.key] ?? C.muted;
						lines.push(
							`<div><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px"></span>${s.label}: <b>${num(s.counts[idx])}</b> 条 · ${(s.shares[idx] ?? 0).toFixed(1)}% · 累积 <b>${(s.cumulativeShares[idx] ?? 0).toFixed(1)}%</b></div>`
						);
					}
					return lines.join('');
				}
			},
			legend: {
				top: 58,
				textStyle: { color: C.muted, fontSize: 11 },
				data: data.series.flatMap((s) => [s.label, `${s.label} 累积`])
			},
			grid: { left: 58, right: 58, top: 100, bottom: 48 },
			xAxis: {
				type: 'category',
				data: labels,
				axisLine: { lineStyle: { color: C.border } },
				axisTick: { show: false },
				axisLabel: { color: C.muted, fontSize: 11, interval: 9 }
			},
			yAxis: [
				{
					type: 'value',
					name: m === 'share' ? '占比 %' : '样本数',
					nameTextStyle: { color: C.muted },
					axisLabel: { color: C.muted, fontSize: 11 },
					splitLine: { lineStyle: { color: C.border } }
				},
				{
					type: 'value',
					name: '累积 %',
					min: 0,
					max: 100,
					nameTextStyle: { color: C.muted },
					axisLabel: { color: C.muted, fontSize: 11, formatter: '{value}%' },
					splitLine: { show: false }
				}
			],
			series: [
				...data.series.map((s) => ({
					name: s.label,
					type: 'line' as const,
					smooth: false,
					symbol: 'none',
					yAxisIndex: 0,
					lineStyle: { width: 1.6, color: colorOf[s.key] },
					itemStyle: { color: colorOf[s.key] },
					areaStyle: { color: colorOf[s.key], opacity: 0.1 },
					data: m === 'share' ? s.shares : s.counts
				})),
				...data.series.map((s) => ({
					name: `${s.label} 累积`,
					type: 'line' as const,
					smooth: false,
					symbol: 'none',
					yAxisIndex: 1,
					lineStyle: { width: 1.2, type: 'dashed' as const, color: colorOf[s.key] },
					itemStyle: { color: colorOf[s.key] },
					data: s.cumulativeShares
				}))
			]
		} satisfies EChartsOption;
	}

	$: option = optionOf(mode);
</script>

<div class="dist-switch" role="tablist" aria-label="展示方式">
	<button
		role="tab"
		aria-selected={mode === 'share'}
		class:active={mode === 'share'}
		on:click={() => (mode = 'share')}>占比</button
	>
	<button
		role="tab"
		aria-selected={mode === 'count'}
		class:active={mode === 'count'}
		on:click={() => (mode = 'count')}>数量</button
	>
</div>

<div class="summary">
	{#each data.series as s (s.key)}
		<div class="kpi">
			<span style={`color:${colorOf[s.key]}`}>{s.label}</span>
			<strong>{num(s.samples)} 条</strong>
			<em>均值 {ms(s.mean)} · ≥10s {s.overflow} 条（{shareOf(s).toFixed(1)}%）</em>
		</div>
	{/each}
</div>

<div class="chart-card">
	<Chart option={option} height="380px" />
</div>

<p class="note">
	<strong>口径：</strong>按 <code>log type=6</code> 逐条 LCP 原始值，按 100ms 分桶统计 0~10000ms，最后一桶为 ≥10000ms 的溢出桶；
	实线为各桶占比、虚线为累积占比（右轴 0~100%）。占比为各场景内百分比（样本量差 ~{Math.round(maxSamples / Math.max(1, Math.min(...data.series.map((s) => s.samples))))} 倍，占比更适合横向比形状）。
	因公 = URL <code>category=0</code>，因私 = 其他值或缺失。
	<strong>{data.meta.unavailableDays.join('、')} 已超出 SGM log 保留窗口、逐条样本无法取回，对应日期保持空值</strong>；{data.meta.verifiedWindows} 个查询窗口独立重查验证。
</p>

<style>
	.dist-switch {
		display: flex;
		gap: 8px;
		justify-content: flex-end;
		margin-bottom: 10px;
	}
	.dist-switch button {
		padding: 5px 14px;
		background: transparent;
		border: 1px solid var(--border);
		border-radius: 6px;
		color: var(--muted);
		font-size: 13px;
		cursor: pointer;
	}
	.dist-switch button:hover {
		color: var(--fg);
	}
	.dist-switch button.active {
		color: var(--accent);
		border-color: var(--accent);
	}
	.summary {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
		margin-bottom: 12px;
	}
	.kpi {
		padding: 12px 14px;
		border: 1px solid var(--border);
		border-radius: 10px;
		background: rgba(15, 20, 25, 0.56);
	}
	.kpi span,
	.kpi em {
		display: block;
		font-size: 11px;
		font-style: normal;
		color: var(--muted);
	}
	.kpi strong {
		display: block;
		margin: 5px 0 3px;
		font-size: 19px;
		font-weight: 650;
		color: var(--fg);
	}
	.chart-card {
		border: 1px solid var(--border);
		border-radius: 12px;
		background: rgba(15, 20, 25, 0.4);
	}
	.note {
		margin: 12px 0 0;
		font-size: 12px;
		line-height: 1.75;
		color: var(--muted);
	}
	.note strong {
		color: var(--fg);
	}
	.note code {
		color: var(--accent);
	}
	@media (max-width: 760px) {
		.summary {
			grid-template-columns: 1fr;
		}
	}
</style>
