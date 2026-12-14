<script lang="ts">
	import Chart from './Chart.svelte';
	import type { EChartsOption } from 'echarts';
	import rawLatest from '../../data/hotel/perf/hotel-search-sgm-tp90-tp99-20261116-20261122.json';
	import rawHistory from '../../data/hotel/perf/hotel-search-sgm-tp90-tp99-20261012-20261116.json';

	interface Bin {
		from: number;
		to: number;
		label: string;
		count: number;
		share: number;
		cumulativeShare: number;
	}
	interface Histogram {
		binMs: number;
		maxMs: number;
		bins: Bin[];
		tail: number;
		tailShare: number;
	}
	interface AvgData {
		validMinutes: number;
		totalCalls: number;
		weightedMean: number;
		simpleMean: number;
	}
	interface MetricData {
		validMinutes: number;
		totalCalls: number;
		mean: number;
		p50: number;
		p90: number;
		p95: number;
		p99: number;
		min: number;
		max: number;
		histogram100ms: Histogram;
	}
	interface DataIntegrity {
		expectedMinutes?: number;
		gotMinutes?: number;
		missingMinutes?: number;
		boundaryPoints?: number;
		coveragePct?: number;
		missingNote?: string;
	}
	interface WindowData {
		key: string;
		label: string;
		window: string;
		expectedMinutes: number;
		pointsInWindow: number;
		missingMinutes: number;
		coveragePct: number;
		dataIntegrity: DataIntegrity | null;
		avg: AvgData;
		tp90: MetricData;
		tp99: MetricData;
	}
	interface Data {
		meta: {
			label: string;
			app: string;
			path: string;
			source: string;
			note: string;
		};
		windows: WindowData[];
	}

	const latest = rawLatest as Data;
	const history = rawHistory as Data;
	const D: Data = {
		meta: latest.meta,
		// 合并历史与最新窗口，按日期范围升序展示。
		windows: [...history.windows, ...latest.windows].sort((a, b) => a.key.localeCompare(b.key))
	};
	const C = {
		fg: '#e6e8eb',
		muted: '#8b939d',
		border: '#2a323d',
		bar: '#60a5fa'
	};
	const num = (v: number | null | undefined) => (v == null ? '—' : Math.round(v).toLocaleString('en-US'));
	const ms = (v: number | null | undefined) => (v == null ? '—' : `${num(v)} ms`);
	const pct = (v: number | null | undefined) => (v == null ? '—' : `${v.toFixed(2)}%`);

	let activeKey = latest.windows[0].key;
	let quantile: 'tp90' | 'tp99' = 'tp99';
	$: current = D.windows.find((w) => w.key === activeKey) ?? D.windows[0];
	$: metric = current[quantile];
	$: bins = metric.histogram100ms.bins;
	$: labels = bins.map((b) => b.label);
	$: quantileLabel = quantile === 'tp99' ? 'TP99' : 'TP90';
	$: option = {
		title: {
			text: `hotel/search · 分钟 ${quantileLabel} 分布`,
			subtext: `${current.label} · 100ms 一档 · 算术平均 ${ms(metric.mean)}`,
			left: 'center',
			textStyle: { color: C.fg, fontSize: 15, fontWeight: 600 },
			subtextStyle: { color: C.muted, fontSize: 11 }
		},
		tooltip: {
			trigger: 'axis',
			axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(139, 147, 157, 0.12)' } },
			backgroundColor: '#0f1419',
			borderColor: C.border,
			borderWidth: 1,
			textStyle: { color: C.fg, fontSize: 12 },
			formatter: (params: any) => {
				const p = Array.isArray(params) ? params[0] : params;
				const b = bins[p?.dataIndex ?? -1];
				if (!b) return '';
				return [
					`<div style="font-weight:600;margin-bottom:4px">${current.label} · ${quantileLabel} ${b.label}</div>`,
					`分钟数 <b>${num(b.count)}</b>`,
					`占比 <b>${pct(b.share)}</b>`,
					`累计占比 <b>${pct(b.cumulativeShare)}</b>`
				].join('<br/>');
			}
		},
		grid: { left: 54, right: 22, top: 92, bottom: 88 },
		xAxis: {
			type: 'category',
			data: labels,
			axisLine: { lineStyle: { color: C.border } },
			axisTick: { interval: 0, lineStyle: { color: C.border } },
			axisLabel: {
				interval: 0,
				rotate: 45,
				fontSize: 9,
				color: C.muted,
				formatter: (label: string, i: number) => (i % 10 === 0 ? label.replace('s', '') : '')
			},
			splitLine: { show: false }
		},
		yAxis: {
			type: 'value',
			name: '分钟占比 (%)',
			nameTextStyle: { color: C.muted },
			axisLabel: { color: C.muted, fontSize: 11, formatter: '{value}%' },
			splitLine: { lineStyle: { color: C.border } }
		},
		dataZoom: [
			{ type: 'inside', start: 0, end: 80 },
			{ type: 'slider', height: 16, bottom: 18, borderColor: C.border, start: 0, end: 80 }
		],
		series: [
			{
				type: 'bar',
				name: `分钟 ${quantileLabel}`,
				barMaxWidth: 12,
				itemStyle: { color: C.bar, borderRadius: [2, 2, 0, 0] },
				data: bins.map((b) => b.share)
			}
		]
	} satisfies EChartsOption;
</script>

<div class="wrap">
	<div class="date-tabs" role="tablist" aria-label="hotel/search 日期窗口">
		{#each D.windows as w (w.key)}
			<button
				role="tab"
				aria-selected={activeKey === w.key}
				class:active={activeKey === w.key}
				on:click={() => (activeKey = w.key)}
			>
				{w.label}
			</button>
		{/each}
	</div>

	<div class="quantile-tabs" role="tablist" aria-label="接口分位口径">
		<button role="tab" aria-selected={quantile === 'tp90'} class:active={quantile === 'tp90'} on:click={() => (quantile = 'tp90')}>TP90</button>
		<button role="tab" aria-selected={quantile === 'tp99'} class:active={quantile === 'tp99'} on:click={() => (quantile = 'tp99')}>TP99</button>
	</div>

	<div class="kpis">
		<div class="kpi"><span>窗口</span><strong>{current.label}</strong><em>{current.window}</em></div>
		<div class="kpi"><span>平均值</span><strong>{ms(current.avg.weightedMean)}</strong><em>请求量加权</em></div>
		<div class="kpi"><span>平均 {quantileLabel}</span><strong>{ms(metric.mean)}</strong><em>有效分钟算术平均</em></div>
		<div class="kpi"><span>有效分钟</span><strong>{num(metric.validMinutes)}</strong><em>共 {num(current.expectedMinutes)} 分钟</em></div>
		<div class="kpi"><span>调用量</span><strong>{num(metric.totalCalls)}</strong><em>有效分钟合计</em></div>
		<div class="kpi"><span>覆盖率</span><strong>{pct(current.coveragePct)}</strong><em>缺失 {num(current.missingMinutes)} 分钟</em></div>
		<div class="kpi"><span>{quantileLabel} 最大值</span><strong>{ms(metric.max)}</strong><em>最小值 {ms(metric.min)}</em></div>
	</div>

	<div class="chart-card">
		<Chart {option} height="420px" />
	</div>

	<div class="table-card">
		<h3>{current.label} · {quantileLabel} · 严格 100ms 明细</h3>
		<div class="scroll-table">
			<table>
				<thead>
					<tr>
						<th>分钟 {quantileLabel} 区间</th>
						<th class="num">分钟数</th>
						<th class="num">占比</th>
						<th class="num">累计占比</th>
					</tr>
				</thead>
				<tbody>
					{#each bins as b (b.from)}
						<tr class:empty={b.count === 0}>
							<th scope="row">{b.label}</th>
							<td class="num">{num(b.count)}</td>
							<td class="num">{pct(b.share)}</td>
							<td class="num">{pct(b.cumulativeShare)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<p class="table-note">
			10s 以上另有 {num(metric.histogram100ms.tail)} 分钟，占 {pct(metric.histogram100ms.tailShare)}；上表只列 0–10s 的严格 100ms 桶。
		</p>
	</div>

	<p class="note">
		<strong>口径：</strong>{D.meta.source}
		当前展示的是各有效分钟的 <code>{quantileLabel}</code>，再按 100ms 落入横轴桶；主指标为这些分钟值的<strong>算术平均</strong>，与酒店接口统计口径的接口统计一致。
		这不是请求级原始耗时分布，也不是对分钟值再做 P95；空桶保留为 0，缺失分钟不补点、不插值。
		{#if current.dataIntegrity?.missingNote}
			当前窗口 SGM 采集缺口：缺 {num(current.missingMinutes)} 分钟；{current.dataIntegrity.missingNote}
		{/if}
	</p>
</div>

<style>
	.wrap {
		margin-top: 4px;
	}
	.date-tabs,
	.quantile-tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-bottom: 10px;
	}
	.quantile-tabs {
		margin-top: -2px;
	}
	.date-tabs button,
	.quantile-tabs button {
		padding: 6px 13px;
		background: transparent;
		border: 1px solid var(--border);
		border-radius: 6px;
		color: var(--muted);
		font-size: 12px;
		cursor: pointer;
	}
	.date-tabs button:hover,
	.quantile-tabs button:hover {
		color: var(--fg);
	}
	.date-tabs button.active,
	.quantile-tabs button.active {
		border-color: var(--accent);
		color: var(--accent);
	}
	.kpis {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 8px;
		margin-bottom: 12px;
	}
	.kpi,
	.chart-card,
	.table-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 9px;
	}
	.kpi {
		padding: 9px 11px;
		min-width: 0;
	}
	.kpi span,
	.kpi em {
		display: block;
		color: var(--muted);
		font-size: 10px;
		font-style: normal;
	}
	.kpi strong {
		display: block;
		margin-top: 4px;
		color: var(--fg);
		font-size: 15px;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.kpi em {
		margin-top: 4px;
		font-size: 9px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.chart-card {
		padding: 12px 12px 4px;
	}
	.table-card {
		margin-top: 10px;
		padding: 10px 12px 8px;
	}
	.table-card h3 {
		margin: 0 0 7px;
		color: var(--fg);
		font-size: 13px;
		font-weight: 600;
	}
	.table-card table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	.table-card th,
	.table-card td {
		padding: 6px 8px;
		border-bottom: 1px solid var(--border);
		text-align: left;
		white-space: nowrap;
	}
	.table-card thead th {
		color: var(--muted);
		font-size: 11px;
		font-weight: 500;
	}
	.table-card tbody th {
		color: var(--fg);
		font-weight: 600;
	}
	.table-card .num {
		text-align: right;
	}
	.scroll-table {
		max-height: 430px;
		overflow: auto;
	}
	.scroll-table thead th {
		position: sticky;
		top: 0;
		z-index: 1;
		background: var(--card);
	}
	.empty {
		opacity: 0.42;
	}
	.table-note,
	.note {
		color: var(--muted);
		font-size: 11px;
		line-height: 1.7;
	}
	.table-note {
		margin: 7px 0 0;
	}
	.note {
		margin: 10px 0 0;
		font-size: 12px;
	}
	.note strong,
	.note code {
		color: var(--fg);
	}
	@media (max-width: 1100px) {
		.kpis {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (max-width: 700px) {
		.kpis {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
