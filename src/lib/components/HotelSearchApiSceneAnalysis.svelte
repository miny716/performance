<script lang="ts">
	import Chart from './Chart.svelte';
	import type { EChartsOption } from 'echarts';
	import raw from '../../data/hotel/perf/hotel-search-api-scene-20261119-20261122.json';

	interface SceneRow {
		scene: string;
		label: string;
		apps: string[];
		events: number;
		delaySamples: number;
		noDelaySamples: number;
		eventShare: number;
		delayMean: number | null;
		delayP95: number | null;
		minuteTp90: number | null;
		minuteTp95: number | null;
		minuteTp99: number | null;
		minuteBuckets: number;
		delayMin: number | null;
		delayMax: number | null;
		histogram: { binMs: number; maxMs: number; counts: number[]; shares: number[]; cumulativeShares: number[] };
	}
	interface Data {
		meta: {
			apps: string[];
			appLabels: Record<string, string>;
			window: string;
			observedWindow: string;
			snapshotEnd: string;
			source: string;
			sceneRule: string;
			delayRule: string;
			percentileRule: string;
			minuteTpRule: string;
			histogramRule: string;
			delayFieldCounts: Record<string, number>;
			verifiedWindows: number;
			rawRecords: number;
			uniqueRecords: number;
			matchedEvents: number;
			skipped: number;
			duplicates: number;
			missingScene: number;
			note: string;
		};
		summary: {
			scenes: number;
			events: number;
			delaySamples: number;
			noDelaySamples: number;
			delayMean: number | null;
			delayP95: number | null;
		};
		scenes: SceneRow[];
	}

	const data = raw as Data;
	const C = {
		fg: '#e6e8eb',
		muted: '#8b939d',
		border: '#2a323d',
		mean: '#60a5fa',
		p95: '#ef4444',
		minuteTp90: '#34d399',
		minuteTp95: '#f59e0b',
		minuteTp99: '#c084fc',
		card: 'rgba(15, 20, 25, 0.56)'
	};

	const num = (v: number | null | undefined) => (v == null ? '—' : Math.round(v).toLocaleString('en-US'));
	const ms = (v: number | null | undefined) => (v == null ? '—' : `${num(v)} ms`);
	const prefetch = data.scenes.find((row) => row.scene === 'prefetch');
	const lcp = data.scenes.find((row) => row.scene === 'lcp');
	const interaction = data.scenes.find((row) => row.scene === 'interaction');
	const meanGap =
		lcp?.delayMean != null && interaction?.delayMean != null ? interaction.delayMean - lcp.delayMean : null;
	const p95Gap =
		lcp?.delayP95 != null && interaction?.delayP95 != null ? interaction.delayP95 - lcp.delayP95 : null;
	const prefetchMeanGap =
		prefetch?.delayMean != null && lcp?.delayMean != null ? prefetch.delayMean - lcp.delayMean : null;
	const prefetchP95Gap =
		prefetch?.delayP95 != null && lcp?.delayP95 != null ? prefetch.delayP95 - lcp.delayP95 : null;

	const option = {
		title: {
			text: 'hotel_search_api · delay 按 searchScene 分组（酒店 + 首页）',
			subtext: `${data.meta.observedWindow} · 逐条事件聚合 · n=${num(data.summary.delaySamples)}`,
			left: 'center',
			textStyle: { color: C.fg, fontSize: 15, fontWeight: 600 },
			subtextStyle: { color: C.muted, fontSize: 12 }
		},
		tooltip: {
			trigger: 'axis',
			axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(139, 147, 157, 0.12)' } },
			backgroundColor: '#0f1419',
			borderColor: C.border,
			borderWidth: 1,
			textStyle: { color: C.fg, fontSize: 12 },
			formatter: (params: any) => {
				const rows = Array.isArray(params) ? params : [params];
				const row: SceneRow | undefined = data.scenes[rows[0]?.dataIndex ?? -1];
				if (!row) return '';
				return [
					`<div style="font-weight:600;margin-bottom:5px">${row.label} <span style="color:${C.muted}">(${row.scene})</span></div>`,
					`<div style="color:${C.muted}">来源 ${row.apps.map((app) => data.meta.appLabels[app] || app).join(' / ')}</div>`,
					`<div>delay 均值 <b>${ms(row.delayMean)}</b></div>`,
					`<div>delay P95 <b>${ms(row.delayP95)}</b></div>`,
					`<div>分钟桶 TP90 <b>${ms(row.minuteTp90)}</b> · TP95 <b>${ms(row.minuteTp95)}</b> · TP99 <b>${ms(row.minuteTp99)}</b> <span style="color:${C.muted}">(${num(row.minuteBuckets)} 分钟)</span></div>`,
					`<div>事件数 <b>${num(row.events)}</b>，占比 <b>${row.eventShare.toFixed(1)}%</b></div>`,
					`<div style="color:${C.muted}">delay 样本 ${num(row.delaySamples)}，缺失 ${num(row.noDelaySamples)}</div>`,
					`<div style="color:${C.muted}">最小 ${ms(row.delayMin)} · 最大 ${ms(row.delayMax)}</div>`
				].join('');
			}
		},
		legend: {
			top: 58,
			textStyle: { color: C.muted, fontSize: 11 },
			data: ['delay 均值', 'delay P95', '分钟桶 TP90', '分钟桶 TP95', '分钟桶 TP99']
		},
		grid: { left: 58, right: 28, top: 100, bottom: 48 },
		xAxis: {
			type: 'category',
			data: data.scenes.map((row) => `${row.label}\n${row.scene}`),
			axisLine: { lineStyle: { color: C.border } },
			axisTick: { show: false },
			axisLabel: { color: C.muted, fontSize: 12, lineHeight: 20 }
		},
		yAxis: {
			type: 'value',
			name: 'delay (ms)',
			nameTextStyle: { color: C.muted },
			axisLabel: { color: C.muted, fontSize: 11 },
			splitLine: { lineStyle: { color: C.border } }
		},
		series: [
			{
				type: 'bar',
				name: 'delay 均值',
				barMaxWidth: 46,
				itemStyle: { color: C.mean, borderRadius: [4, 4, 0, 0] },
				label: {
					show: true,
					position: 'top',
					color: C.fg,
					fontSize: 11,
					formatter: (p: any) => ms(p.value)
				},
				data: data.scenes.map((row) => row.delayMean)
			},
			{
				type: 'bar',
				name: 'delay P95',
				barMaxWidth: 46,
				itemStyle: { color: C.p95, borderRadius: [4, 4, 0, 0] },
				label: {
					show: true,
					position: 'top',
					color: C.fg,
					fontSize: 11,
					formatter: (p: any) => {
						const row = data.scenes[p.dataIndex];
						return row ? `${ms(p.value)}\nn=${num(row.delaySamples)}` : '';
					}
				},
				data: data.scenes.map((row) => row.delayP95)
			},
			{
				type: 'bar',
				name: '分钟桶 TP90',
				barMaxWidth: 46,
				itemStyle: { color: C.minuteTp90, borderRadius: [4, 4, 0, 0] },
				data: data.scenes.map((row) => row.minuteTp90)
			},
			{
				type: 'bar',
				name: '分钟桶 TP95',
				barMaxWidth: 46,
				itemStyle: { color: C.minuteTp95, borderRadius: [4, 4, 0, 0] },
				label: {
					show: true,
					position: 'top',
					color: C.fg,
					fontSize: 11,
					formatter: (p: any) => {
						const row = data.scenes[p.dataIndex];
						return row ? `${ms(p.value)}\n${num(row.minuteBuckets)}分` : '';
					}
				},
				data: data.scenes.map((row) => row.minuteTp95)
			},
			{
				type: 'bar',
				name: '分钟桶 TP99',
				barMaxWidth: 46,
				itemStyle: { color: C.minuteTp99, borderRadius: [4, 4, 0, 0] },
				data: data.scenes.map((row) => row.minuteTp99)
			}
		]
	} satisfies EChartsOption;

	const SHOW_BAR_CHART = false;
	const HIST_DISPLAY_MAX_MS = 6500;
	type HistMode = 'share' | 'count';
	let histMode: HistMode = 'share';
	const SCENE_COLORS: Record<string, string> = {
		prefetch: '#60a5fa',
		lcp: '#34d399',
		interaction: '#c084fc'
	};

	function histOptionOf(m: HistMode): EChartsOption {
		const first = data.scenes[0]?.histogram;
		const binCount = first?.counts.length ?? 0;
		const binMs = first?.binMs ?? 100;
		const maxMs = first?.maxMs ?? 10000;
		const displayBinCount = Math.min(binCount, Math.ceil(HIST_DISPLAY_MAX_MS / binMs));
		const labels = Array.from({ length: displayBinCount }, (_, i) =>
			i === binCount - 1 ? `≥${maxMs}` : `${i * binMs}-${(i + 1) * binMs}`
		);
		return {
			title: {
				text: 'hotel_search_api · delay 耗时分布（按 searchScene · 100ms 分桶）',
				subtext: `${data.meta.observedWindow} · ${m === 'share' ? '各场景内占比' : '样本数'} · 展示至 ${HIST_DISPLAY_MAX_MS}ms`,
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
					const label = labels[idx];
					if (label == null) return '';
					const lines = [`<div style="font-weight:600;margin-bottom:4px">${label} ms</div>`];
					for (const s of data.scenes) {
						const color = SCENE_COLORS[s.scene] ?? C.muted;
						lines.push(
							`<div><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px"></span>${s.label}: <b>${num(s.histogram.counts[idx])}</b> 条 · ${(s.histogram.shares[idx] ?? 0).toFixed(1)}% · 累积 <b>${(s.histogram.cumulativeShares[idx] ?? 0).toFixed(1)}%</b></div>`
						);
					}
					return lines.join('');
				}
			},
			legend: {
				top: 56,
				textStyle: { color: C.muted, fontSize: 11 },
				data: data.scenes.flatMap((row) => [row.label, `${row.label} 累积`])
			},
			grid: { left: 58, right: 58, top: 98, bottom: 46 },
			xAxis: {
				type: 'category',
				data: labels,
				axisLine: { lineStyle: { color: C.border } },
				axisTick: { show: false },
				axisLabel: { color: C.muted, fontSize: 11, interval: 4 }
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
				...data.scenes.map((row) => ({
					name: row.label,
					type: 'line' as const,
					smooth: false,
					symbol: 'none',
					yAxisIndex: 0,
					lineStyle: { width: 1.6, color: SCENE_COLORS[row.scene] },
					itemStyle: { color: SCENE_COLORS[row.scene] },
					areaStyle: { color: SCENE_COLORS[row.scene], opacity: 0.08 },
					data: (m === 'share' ? row.histogram.shares : row.histogram.counts).slice(0, displayBinCount)
				})),
				...data.scenes.map((row) => ({
					name: `${row.label} 累积`,
					type: 'line' as const,
					smooth: false,
					symbol: 'none',
					yAxisIndex: 1,
					lineStyle: { width: 1.2, type: 'dashed' as const, color: SCENE_COLORS[row.scene] },
					itemStyle: { color: SCENE_COLORS[row.scene] },
					data: row.histogram.cumulativeShares.slice(0, displayBinCount)
				}))
			]
		} satisfies EChartsOption;
	}

	$: histOption = histOptionOf(histMode);
</script>

<div class="summary">
	<div class="kpi"><span>有效事件</span><strong>{num(data.summary.events)}</strong><em>{data.meta.window.replace('（UTC+8）', '')}</em></div>
	<div class="kpi"><span>searchScene</span><strong>{num(data.summary.scenes)}</strong><em>{data.meta.missingScene ? `缺失 ${num(data.meta.missingScene)} 条` : '无缺失场景'}</em></div>
	<div class="kpi"><span>总 delay 均值</span><strong>{ms(data.summary.delayMean)}</strong><em>逐条事件平均</em></div>
	<div class="kpi"><span>总 delay P95</span><strong>{ms(data.summary.delayP95)}</strong><em>线性插值</em></div>
</div>

{#if SHOW_BAR_CHART}
	<div class="chart-card">
		<Chart {option} height="390px" />
	</div>
{/if}

<div class="dist-switch" role="tablist" aria-label="分布展示方式">
	<button
		role="tab"
		aria-selected={histMode === 'share'}
		class:active={histMode === 'share'}
		on:click={() => (histMode = 'share')}>占比</button
	>
	<button
		role="tab"
		aria-selected={histMode === 'count'}
		class:active={histMode === 'count'}
		on:click={() => (histMode = 'count')}>数量</button
	>
</div>

<div class="chart-card">
	<Chart option={histOption} height="360px" />
</div>
<p class="hist-truncate-note">
	图中仅展示 0–{HIST_DISPLAY_MAX_MS}ms 的分桶；{HIST_DISPLAY_MAX_MS}ms 之后未从统计数据中剔除，
	表格均值、P95、分钟桶分位与累计占比仍按全量样本计算。
</p>

<div class="table-wrap">
	<table>
		<thead>
			<tr>
				<th>searchScene / 来源</th>
				<th class="num">事件数</th>
				<th class="num">占比</th>
				<th class="num">delay 均值</th>
				<th class="num">delay P95</th>
				<th class="num">分钟桶 TP90</th>
				<th class="num">分钟桶 TP95</th>
				<th class="num">分钟桶 TP99</th>
				<th class="num">范围</th>
			</tr>
		</thead>
		<tbody>
			{#each data.scenes as row (row.scene)}
				<tr>
					<th scope="row"><code>{row.scene}</code><span>{row.label}</span><em class="source">{row.apps.map((app) => data.meta.appLabels[app] || app).join(' / ')}</em></th>
					<td class="num">{num(row.events)}</td>
					<td class="num">{row.eventShare.toFixed(1)}%</td>
					<td class="num">{ms(row.delayMean)}</td>
					<td class="num p95">{ms(row.delayP95)}</td>
					<td class="num minute-tp90">{ms(row.minuteTp90)}</td>
					<td class="num minute-tp95">{ms(row.minuteTp95)}<em>{num(row.minuteBuckets)} 分钟</em></td>
					<td class="num minute-tp99">{ms(row.minuteTp99)}</td>
					<td class="num range">{ms(row.delayMin)} ~ {ms(row.delayMax)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<p class="insight">
	<strong>场景差异：</strong>
	{`首页预取 ${ms(prefetch?.delayMean)} / P95 ${ms(prefetch?.delayP95)}，LCP 首搜 ${ms(lcp?.delayMean)} / P95 ${ms(lcp?.delayP95)}，互动请求 ${ms(interaction?.delayMean)} / P95 ${ms(interaction?.delayP95)}。`}
	{#if prefetchMeanGap != null && prefetchP95Gap != null && prefetchMeanGap > 0 && prefetchP95Gap > 0}
		首页预取比 LCP 首搜均值高 <strong>{ms(prefetchMeanGap)}</strong>、P95 高 <strong>{ms(prefetchP95Gap)}</strong>，预取虽然不在 LCP 链路，但会提前占用首页网络与后端资源，需要单独看预取收益和资源竞争。
	{/if}
	{#if meanGap != null && p95Gap != null && meanGap > 0 && p95Gap > 0}
		互动请求均值高 <strong>{ms(meanGap)}</strong>、P95 高 <strong>{ms(p95Gap)}</strong>；互动请求包含筛选、分页和地图等非首搜链路，不能直接与 LCP 首搜混为一个优化目标。
	{/if}
</p>

<p class="note">
	<strong>口径：</strong>按 <code>messageObj.searchScene</code> 分组；SGM 原始记录将 <code>messageObj</code> 序列化在 <code>msg</code> 字段中。
	耗时取 <code>messageObj.durationMs</code>；SGM 明细 <code>startTime</code> 是事件距 <code>originTime</code> 的时长，不是接口 delay；
	<code>prefetch</code> 由 <code>BTripPortal</code> 首页上报，<code>lcp</code> / <code>interaction</code> 由 <code>BTripHotel</code> 上报；
	delay P95 为逐条 delay 升序后的线性插值，不是分钟桶分位的再平均。有效事件 {num(data.meta.matchedEvents)} 条，
	分钟桶 TP90/TP95/TP99 口径：{data.meta.minuteTpRule}。{data.meta.histogramRule}。
	原始 {num(data.meta.rawRecords)} 条，去重 {num(data.meta.duplicates)} 条，窗口外过滤 {num(data.meta.skipped)} 条；
	{data.meta.verifiedWindows} 个查询窗口独立重查验证。实际覆盖 {data.meta.observedWindow}。
	输出只保留聚合值，不包含用户、设备、IP、session 或 token。
</p>

<style>
	.summary {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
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
		font-size: 20px;
		font-weight: 650;
		color: var(--fg);
	}
	.dist-switch {
		display: flex;
		gap: 8px;
		justify-content: flex-end;
		margin: 12px 0 0;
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
	.chart-card,
	.table-wrap {
		border: 1px solid var(--border);
		border-radius: 12px;
		background: rgba(15, 20, 25, 0.4);
	}
	.table-wrap {
		margin-top: 12px;
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
	}
	th,
	td {
		padding: 10px 12px;
		border-bottom: 1px solid var(--border);
		text-align: left;
		white-space: nowrap;
	}
	thead th {
		color: var(--muted);
		font-weight: 500;
		background: rgba(255, 255, 255, 0.025);
	}
	tbody tr:last-child th,
	tbody tr:last-child td {
		border-bottom: 0;
	}
	tbody th span,
	tbody th .source {
		margin-left: 8px;
		color: var(--muted);
		font-style: normal;
		font-weight: 400;
	}
	tbody th .source {
		font-size: 11px;
	}
	tbody code {
		color: var(--accent);
	}
	.num {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.p95 {
		color: #f87171;
		font-weight: 600;
	}
	.minute-tp90 {
		color: #34d399;
		font-weight: 600;
	}
	.minute-tp95 {
		color: #fbbf24;
		font-weight: 600;
	}
	.minute-tp99 {
		color: #c084fc;
		font-weight: 600;
	}
	.minute-tp95 em {
		display: block;
		color: var(--muted);
		font-size: 10px;
		font-style: normal;
		font-weight: 400;
	}
	.range {
		color: var(--muted);
	}
	.insight,
	.note {
		margin: 12px 0 0;
		font-size: 12px;
		line-height: 1.75;
		color: var(--muted);
	}
	.insight {
		padding: 10px 12px;
		border-left: 3px solid rgba(96, 165, 250, 0.65);
		background: rgba(96, 165, 250, 0.06);
	}
	.insight strong,
	.note strong {
		color: var(--fg);
	}
	.note code {
		color: var(--accent);
	}
	@media (max-width: 760px) {
		.summary {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
