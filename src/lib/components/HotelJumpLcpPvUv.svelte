<script lang="ts">
	import Chart from './Chart.svelte';
	import type { EChartsOption } from 'echarts';
	import raw1415 from '../../data/hotel/perf/jump-lcp-pv-uv-20261114-20261115.json';
	import raw1622 from '../../data/hotel/perf/jump-lcp-pv-uv-20261116-20261122.json';
	import raw2025 from '../../data/hotel/perf/jump-lcp-pv-uv-20261120-20261125.json';

	interface Bucket {
		from: number;
		to: number;
		label: string;
		pv: number;
		pvShare: number;
		uv: number;
		uvShare: number;
		deviceUv: number;
	}
	interface IntervalRow {
		key: string;
		label: string;
		from: number;
		to: number | null;
		pv: number;
		pvShare: number;
		uv: number;
		uvShare: number;
		deviceUv: number;
	}
	interface TailRow extends IntervalRow {
		key: '8s+';
	}
	interface Day {
		date: string;
		pv: number;
		uv: number;
		deviceUv: number;
		mean: number | null;
		p50: number | null;
		p95: number | null;
		min: number | null;
		max: number | null;
		buckets: Bucket[];
		intervals: IntervalRow[];
		tail: TailRow;
	}
	interface Data {
		meta: {
			window: string;
			actualOriginRange: string;
			source: string;
			samples: number;
			pv: number;
			uv: number;
			deviceUv: number;
			mean: number;
			p50: number | null;
			p95: number | null;
			min: number;
			max: number;
			binMs: number;
			uvDefinition: string;
			privacy: string;
			aggregationNote?: string;
		};
		buckets: Bucket[];
		intervals: IntervalRow[];
		tail: TailRow;
		days: Day[];
	}

	const D1415 = raw1415 as Data;
	const D1622 = raw1622 as Data;
	const D2025 = raw2025 as Data;
	const C = {
		fg: '#e6e8eb',
		muted: '#8b939d',
		border: '#2a323d',
		pv: '#ef4444',
		uv: '#60a5fa',
		cum: '#34d399'
	};

	type View = {
		key: string;
		label: string;
		meta: Data['meta'];
		data: Omit<Day, 'date' | 'buckets'> & { buckets: Bucket[] };
	};
	function viewsOf(D: Data, prefix: string, label: string): View[] {
		return [
			{
				key: `${prefix}-all`,
				label,
				meta: D.meta,
				data: {
					pv: D.meta.pv,
					uv: D.meta.uv,
					deviceUv: D.meta.deviceUv,
					mean: D.meta.mean,
					p50: D.meta.p50,
					p95: D.meta.p95,
					min: D.meta.min,
					max: D.meta.max,
					buckets: D.buckets,
					intervals: D.intervals,
					tail: D.tail
				}
			},
			...D.days.map((d) => ({ key: `${prefix}-${d.date}`, label: d.date.slice(5), meta: D.meta, data: d }))
		];
	}
	const views: View[] = [
		...viewsOf(D1415, '1114-1115', '11-14 ~ 11-15'),
		...viewsOf(D1622, '1116-1122', '11-16 ~ 11-22'),
		...viewsOf(D2025, '1120-1125', '11-20 ~ 11-25')
	];
	let viewKey = '1120-1125-all';
	const DISPLAY_MAX_MS = 12000;
	$: current = views.find((v) => v.key === viewKey)!;
	$: displayBuckets = current.data.buckets.filter((b) => b.from < DISPLAY_MAX_MS);
	$: displayPv = displayBuckets.reduce((sum, b) => sum + b.pv, 0);
	$: displayPvShare = displayBuckets.reduce((sum, b) => sum + b.pvShare, 0);
	$: peak = displayBuckets.reduce((a, b) => (b.pv > a.pv ? b : a), displayBuckets[0]);
	$: tailBuckets = displayBuckets.filter((b) => b.from >= 8000);
	$: cumulativeRows = (() => {
		let acc = 0;
		const total = current.data.pv || 0;
		return displayBuckets.map((b) => {
			acc += b.pv;
			return { bucket: b, cumPv: acc, cumPvShare: total ? (acc / total) * 100 : 0 };
		});
	})();
	$: tailCumulative = cumulativeRows.filter((r) => r.bucket.from >= 8000);

	const num = (v: number) => Math.round(v).toLocaleString('en-US');
	const ms = (v: number | null | undefined) => (v == null ? '—' : `${num(v)} ms`);
	const tickLabel = (b: Bucket) => (b.to % 1000 === 0 ? `${b.to / 1000}s` : (b.to / 1000).toFixed(1));

	$: option = {
		title: {
			text: `中间页 /whotel/jump · LCP PV / UV 分布（${current.label}）`,
			subtext: `500ms 一档 · 展示 <${DISPLAY_MAX_MS / 1000}s · 全量 LCP PV ${num(current.data.pv)} · UV ${num(current.data.uv)}`,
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
				const p = Array.isArray(params) ? params[0] : params;
				const b: Bucket | undefined = displayBuckets[p?.dataIndex ?? -1];
				if (!b) return '';
				const pvShare = current.data.pv ? ((b.pv / current.data.pv) * 100).toFixed(1) : '0.0';
				const cum = cumulativeRows[p?.dataIndex ?? -1];
				return [
					`<div style="font-weight:600;margin-bottom:4px">LCP ${b.label}</div>`,
					`<div>PV <b>${num(b.pv)}</b>（占 ${pvShare}%）</div>`,
					`<div style="color:${C.cum}">累积 PV <b>${(cum?.cumPvShare ?? 0).toFixed(1)}%</b>（${num(cum?.cumPv ?? 0)} 条）</div>`,
					`<div>桶内 UV <b>${num(b.uv)}</b></div>`,
					`<div style="color:${C.muted}">device UV ${num(b.deviceUv)}</div>`
				].join('');
			}
		},
		legend: {
			top: 58,
			textStyle: { color: C.muted, fontSize: 11 },
			data: ['LCP PV', '桶内 UV', '累积 PV 占比']
		},
		grid: { left: 54, right: 56, top: 94, bottom: 82 },
		xAxis: {
			type: 'category',
			data: displayBuckets.map((b) => b.label),
			axisLine: { lineStyle: { color: C.border } },
			axisTick: { interval: 0, lineStyle: { color: C.border } },
			axisLabel: {
				interval: 0,
				rotate: 55,
				fontSize: 8,
				color: C.muted,
				formatter: (_: string, i: number) => tickLabel(displayBuckets[i])
			},
			splitLine: { show: false }
		},
		yAxis: [
			{
				type: 'value',
				name: '数量',
				nameTextStyle: { color: C.muted },
				axisLabel: { color: C.muted, fontSize: 11 },
				splitLine: { lineStyle: { color: C.border } }
			},
			{
				type: 'value',
				name: '累积 PV %',
				min: 0,
				max: 100,
				nameTextStyle: { color: C.muted },
				axisLabel: { color: C.muted, fontSize: 11, formatter: '{value}%' },
				splitLine: { show: false }
			}
		],
		dataZoom: [{ type: 'inside' }, { type: 'slider', height: 16, bottom: 18, borderColor: C.border }],
		series: [
			{
				type: 'bar',
				name: 'LCP PV',
				barMaxWidth: 20,
				itemStyle: { color: C.pv, borderRadius: [3, 3, 0, 0] },
				data: displayBuckets.map((b) => b.pv)
			},
			{
				type: 'line',
				name: '桶内 UV',
				smooth: false,
				symbolSize: 4,
				lineStyle: { color: C.uv, width: 2 },
				itemStyle: { color: C.uv },
				data: displayBuckets.map((b) => b.uv)
			},
			{
				type: 'line',
				name: '累积 PV 占比',
				smooth: false,
				symbolSize: 3,
				yAxisIndex: 1,
				lineStyle: { color: C.cum, width: 1.6, type: 'dashed' as const },
				itemStyle: { color: C.cum },
				data: cumulativeRows.map((r) => r.cumPvShare)
			}
		]
	} satisfies EChartsOption;
</script>

<div class="wrap">
	<div class="switch-row">
		<div class="range-switch" role="tablist" aria-label="日期范围">
			{#each views as v (v.key)}
				<button
					role="tab"
					aria-selected={viewKey === v.key}
					class:active={viewKey === v.key}
					on:click={() => (viewKey = v.key)}
				>{v.label}</button>
			{/each}
		</div>
	</div>

	<div class="kpis">
		<div class="kpi"><span>LCP PV</span><strong>{num(current.data.pv)}</strong></div>
		<div class="kpi"><span>UV</span><strong>{num(current.data.uv)}</strong><em>device {num(current.data.deviceUv)}</em></div>
		<div class="kpi"><span>均值</span><strong>{ms(current.data.mean)}</strong></div>
		<div class="kpi"><span>P50 / P95</span><strong>{ms(current.data.p50)}</strong><em>{ms(current.data.p95)}</em></div>
		<div class="kpi"><span>峰值桶</span><strong>{peak.label}</strong><em>PV {num(peak.pv)} · UV {num(peak.uv)}</em></div>
	</div>

	<div class="chart-card">
		<Chart {option} height="390px" />
	</div>

	<div class="table-wrap">
		<table>
			<thead>
				<tr>
					<th>LCP 区间</th>
					<th class="num">PV</th>
					<th class="num">PV 占比</th>
					<th class="num">累积 PV 占比</th>
					<th class="num">桶内 UV</th>
					<th class="num">桶内 UV 占比*</th>
				</tr>
			</thead>
			<tbody>
				{#each cumulativeRows as r (r.bucket.from)}
					<tr class:peak={r.bucket.from === peak.from}>
						<th scope="row">{r.bucket.label}</th>
						<td class="num">{num(r.bucket.pv)}</td>
						<td class="num">{r.bucket.pvShare.toFixed(1)}%</td>
						<td class="num cum">{r.cumPvShare.toFixed(1)}%</td>
						<td class="num">{num(r.bucket.uv)}</td>
						<td class="num">{r.bucket.uvShare.toFixed(1)}%</td>
					</tr>
				{/each}
			</tbody>
			<tfoot>
				<tr>
					<th scope="row">0–12s 小计</th>
					<td class="num">{num(displayPv)}</td>
					<td class="num">{displayPvShare.toFixed(1)}%</td>
					<td class="num cum">{displayPvShare.toFixed(1)}%</td>
					<td class="num">—</td>
					<td class="num">—*</td>
				</tr>
			</tfoot>
		</table>
		<p class="table-note">* UV 占比是该 500ms 桶去重访客数 / 整个窗口去重 UV。同一用户可能在多个桶出现，因此各行 UV 占比不可相加；PV 占比严格合计为 100%。</p>
	</div>

	<div class="tail-card">
		<h3>8–12s 明细（严格 500ms）</h3>
		<table>
			<thead>
				<tr>
					<th>LCP 区间</th>
					<th class="num">PV</th>
					<th class="num">PV 占比</th>
					<th class="num">累积 PV 占比</th>
					<th class="num">桶内 UV</th>
					<th class="num">桶内 UV 占比*</th>
				</tr>
			</thead>
			<tbody>
				{#each tailCumulative as r (r.bucket.from)}
					<tr>
						<th scope="row">{r.bucket.label}</th>
						<td class="num">{num(r.bucket.pv)}</td>
						<td class="num">{r.bucket.pvShare.toFixed(1)}%</td>
						<td class="num cum">{r.cumPvShare.toFixed(1)}%</td>
						<td class="num">{num(r.bucket.uv)}</td>
						<td class="num">{r.bucket.uvShare.toFixed(1)}%</td>
					</tr>
				{/each}
			</tbody>
			<tfoot>
				<tr class="tail-total">
					<th scope="row">8–12s 小计</th>
					<td class="num">{num(tailBuckets.reduce((sum, row) => sum + row.pv, 0))}</td>
					<td class="num">{tailBuckets.reduce((sum, row) => sum + row.pvShare, 0).toFixed(1)}%</td>
					<td class="num cum">{displayPvShare.toFixed(1)}%</td>
					<td class="num">—</td>
					<td class="num">—*</td>
				</tr>
			</tfoot>
		</table>
		<p class="table-note">仅展示 8–12s 的逐桶数据；12s 以上已从分布图与表格中剔除。跨桶 UV 无法由逐桶 UV 简单相加得到，因此小计 UV 不展示。</p>
	</div>

	<p class="note">
		<strong>口径：</strong>{current.meta.window}，实际样本覆盖 {current.meta.actualOriginRange}。
		数据源：{current.meta.source}。
		{#if current.meta.aggregationNote}<strong>汇总口径：</strong>{current.meta.aggregationNote}{/if}
		PV 为按 <code>uniqueId</code> 去重后的 LCP 事件数；UV 为桶内 <code>userId</code> 去重，缺失时回退 <code>deviceId</code>。
		同一用户的多条 LCP 落在不同 500ms 桶时会在多个桶中出现，因此各桶 UV 相加不等于总 UV。
		横轴每 500ms 一档，右侧为桶上界；分布图与表格仅展示 <code>&lt;12s</code>，12s 以上不进入分布展示。
		顶部 KPI 的 PV、UV、均值与分位仍按全量样本计算。「累积 PV 占比」= 截至该桶的 PV 累计 / 全量 PV（分母含 12s 以上样本，因此展示截到 &lt;12s 时末桶约 99.x%，不是 100%）。原始明细中的用户、设备、IP、session 和 token 不落仓。
	</p>
</div>

<style>
	.wrap {
		margin-top: 4px;
	}
	.switch-row {
		display: flex;
		justify-content: flex-end;
		margin-bottom: 10px;
	}
	.range-switch {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.range-switch button {
		padding: 5px 14px;
		background: transparent;
		border: 1px solid var(--border);
		border-radius: 6px;
		color: var(--muted);
		font-size: 13px;
		cursor: pointer;
	}
	.range-switch button:hover {
		color: var(--fg);
	}
	.range-switch button.active {
		color: var(--accent);
		border-color: var(--accent);
	}
	.kpis {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 10px;
		margin-bottom: 12px;
	}
	.kpi {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 9px;
		padding: 9px 12px;
	}
	.kpi span {
		display: block;
		color: var(--muted);
		font-size: 11px;
		margin-bottom: 4px;
	}
	.kpi strong {
		display: block;
		color: var(--fg);
		font-size: 17px;
		font-variant-numeric: tabular-nums;
	}
	.kpi em {
		display: block;
		color: var(--muted);
		font-style: normal;
		font-size: 10px;
		margin-top: 3px;
	}
	.chart-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 12px 12px 4px;
	}
	.table-wrap {
		margin-top: 12px;
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 10px 14px 8px;
		max-height: 520px;
		overflow: auto;
	}
	.table-wrap table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	.table-wrap th,
	.table-wrap td {
		padding: 7px 8px;
		border-bottom: 1px solid var(--border);
		text-align: left;
		white-space: nowrap;
	}
	.table-wrap thead th {
		position: sticky;
		top: 0;
		z-index: 1;
		background: var(--card);
		color: var(--muted);
		font-size: 11px;
		font-weight: 500;
	}
	.table-wrap tbody th {
		color: var(--fg);
		font-weight: 600;
	}
	.table-wrap tr.peak {
		background: rgba(239, 68, 68, 0.08);
	}
	.table-wrap tfoot th,
	.table-wrap tfoot td {
		border-bottom: none;
		font-weight: 600;
		color: var(--fg);
	}
	.table-wrap .num {
		text-align: right;
	}
	.table-wrap .num.cum,
	.tail-card .num.cum {
		color: #34d399;
		font-weight: 600;
	}
	.table-note {
		margin: 7px 0 0;
		font-size: 11px;
		color: var(--muted);
		line-height: 1.6;
	}
	.note {
		font-size: 12px;
		color: var(--muted);
		line-height: 1.7;
		margin: 10px 0 0;
	}
	.note strong {
		color: var(--fg);
	}
	.note code {
		color: var(--fg);
	}
	.tail-card {
		margin-top: 12px;
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 10px 14px 8px;
	}

	.tail-card h3 {
		margin: 0 0 8px;
		color: var(--fg);
		font-size: 13px;
		font-weight: 600;
	}

	.tail-card table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}

	.tail-card th,
	.tail-card td {
		padding: 6px 8px;
		border-bottom: 1px solid var(--border);
		text-align: left;
		white-space: nowrap;
	}

	.tail-card thead th {
		color: var(--muted);
		font-size: 11px;
		font-weight: 500;
	}

	.tail-card tbody th {
		color: var(--fg);
		font-weight: 600;
	}

	.tail-card tfoot th,
	.tail-card tfoot td {
		border-bottom: none;
		font-weight: 600;
		color: var(--fg);
	}

	.tail-card .num {
		text-align: right;
	}

	@media (max-width: 900px) {
		.kpis {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.switch-row {
			justify-content: flex-start;
		}
	}
</style>
