<script lang="ts">
	import Chart from './Chart.svelte';
	import type { EChartsOption } from 'echarts';
	import { JUMP_LCP, JUMP_LCP_LABEL, type JumpLcpGroup } from '$lib/data/hotel-jump-lcp-samples';

	// 2026-10-29 单日逐条 LCP 样本（运营后台 CSV 导出，按 uniqueId 去重）。
	// 这是真正的样本级分布：分位直接对 2,778 条样本排序计算，不经过 SGM 的日桶聚合。
	const D = JUMP_LCP;
	const O = D.overall;

	const C = {
		fg: '#e6e8eb',
		muted: '#8b939d',
		border: '#2a323d',
		good: '#22c55e',
		warn: '#f59e0b',
		poor: '#ef4444',
		count: '#7aa2f7'
	};

	const ms = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v).toLocaleString('en-US')} ms`);
	const num = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('en-US'));
	const pct = (v: number | null | undefined) => (v == null ? '—' : `${v.toFixed(1)}%`);

	function bucketColor(from: number): string {
		if (from < 2500) return C.good;
		if (from < 4000) return C.warn;
		return C.poor;
	}

	const histogramOption: EChartsOption = {
		title: {
			text: `LCP 分布直方图（n = ${num(D.overall.count)}）`,
			subtext: `P50 ${ms(O.p50)} · P95 ${ms(O.p95)} · >4s ${num(O.over4000.count)} 条（${pct(O.over4000.share)}）`,
			left: 8,
			top: 0,
			textStyle: { color: C.fg, fontSize: 14, fontWeight: 600 },
			subtextStyle: { color: C.muted, fontSize: 11 }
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
				const b = D.histogram[p?.dataIndex ?? -1];
				if (!b) return '';
				return [
					`<div style="font-weight:600;margin-bottom:4px">${b.label}</div>`,
					`<div>样本 <b>${num(b.count)}</b> 条 · 占比 <b>${pct(b.share)}</b></div>`
				].join('');
			}
		},
		grid: { left: 48, right: 20, top: 62, bottom: 34 },
		xAxis: {
			type: 'category',
			data: D.histogram.map((b) => b.label),
			axisLine: { lineStyle: { color: C.border } },
			axisTick: { show: false },
			axisLabel: { color: C.muted, fontSize: 10 }
		},
		yAxis: {
			type: 'value',
			name: '样本数',
			nameTextStyle: { color: C.muted, fontSize: 10 },
			axisLine: { show: false },
			axisTick: { show: false },
			axisLabel: { color: C.muted, fontSize: 10 },
			splitLine: { lineStyle: { color: C.border, type: 'dashed' } }
		},
		series: [
			{
				type: 'bar',
				barMaxWidth: 46,
				data: D.histogram.map((b) => ({
					value: b.count,
					itemStyle: { color: bucketColor(b.from), borderRadius: [3, 3, 0, 0] }
				})),
				label: {
					show: true,
					position: 'top',
					color: C.muted,
					fontSize: 10,
					formatter: (p: any) => `${Number(p.value).toLocaleString('en-US')}`
				}
			}
		]
	};

	const hourlyOption: EChartsOption = {
		title: {
			text: '分时 LCP P50 / P95 与样本量',
			subtext: '21:00 的 >4s 占比最高（32.4%，样本 145 条、P95 9,040ms）；夜间样本少，分位波动大',
			left: 8,
			top: 0,
			textStyle: { color: C.fg, fontSize: 14, fontWeight: 600 },
			subtextStyle: { color: C.muted, fontSize: 11 }
		},
		tooltip: {
			trigger: 'axis',
			axisPointer: { type: 'line', lineStyle: { color: 'rgba(255,255,255,0.2)' } },
			backgroundColor: '#0f1419',
			borderColor: C.border,
			borderWidth: 1,
			textStyle: { color: C.fg, fontSize: 12 },
			formatter: (params: any) => {
				const list = Array.isArray(params) ? params : [params];
				const h = D.hourly[list[0]?.dataIndex ?? -1];
				if (!h) return '';
				return [
					`<div style="font-weight:600;margin-bottom:4px">${String(h.hour).padStart(2, '0')}:00–${String(h.hour).padStart(2, '0')}:59</div>`,
					`<div><span style="color:${C.count}">●</span> 样本 <b>${num(h.count)}</b> 条</div>`,
					`<div><span style="color:${C.good}">●</span> P50 <b>${ms(h.p50)}</b></div>`,
					`<div><span style="color:${C.poor}">●</span> P95 <b>${ms(h.p95)}</b></div>`,
					`<div style="color:${C.muted}">>4s 占比 ${pct(h.poorShare)}</div>`
				].join('');
			}
		},
		grid: { left: 54, right: 56, top: 66, bottom: 34 },
		xAxis: {
			type: 'category',
			data: D.hourly.map((h) => String(h.hour).padStart(2, '0')),
			axisLine: { lineStyle: { color: C.border } },
			axisTick: { show: false },
			axisLabel: { color: C.muted, fontSize: 10, interval: 1 }
		},
		yAxis: [
			{
				type: 'value',
				name: 'LCP(ms)',
				nameTextStyle: { color: C.muted, fontSize: 10 },
				axisLine: { show: false },
				axisTick: { show: false },
				axisLabel: { color: C.muted, fontSize: 10 },
				splitLine: { lineStyle: { color: C.border, type: 'dashed' } }
			},
			{
				type: 'value',
				name: '样本',
				nameTextStyle: { color: C.count, fontSize: 10 },
				position: 'right',
				axisLine: { show: false },
				axisTick: { show: false },
				axisLabel: { color: C.count, fontSize: 10 },
				splitLine: { show: false },
				minInterval: 1
			}
		],
		series: [
			{
				name: '样本数',
				type: 'bar',
				yAxisIndex: 1,
				barMaxWidth: 16,
				itemStyle: { color: C.count, opacity: 0.28, borderRadius: [3, 3, 0, 0] },
				data: D.hourly.map((h) => h.count)
			},
			{
				name: 'P50',
				type: 'line',
				symbol: 'circle',
				symbolSize: 4,
				lineStyle: { color: C.good, width: 1.6 },
				itemStyle: { color: C.good },
				connectNulls: false,
				data: D.hourly.map((h) => h.p50)
			},
			{
				name: 'P95',
				type: 'line',
				symbol: 'circle',
				symbolSize: 4,
				lineStyle: { color: C.poor, width: 1.6 },
				itemStyle: { color: C.poor },
				connectNulls: false,
				data: D.hourly.map((h) => h.p95),
				markLine: {
					silent: true,
					symbol: 'none',
					label: { show: false },
					lineStyle: { color: C.warn, type: 'dashed', width: 1 },
					data: [{ yAxis: 4000 }]
				}
			}
		]
	};

	const elementRows = D.elements;
	const dimensionTables: { title: string; hint: string; rows: JumpLcpGroup[] }[] = [
		{ title: '系统', hint: 'Android 占比 57.2%，>4s 比例是 iOS 的 1.6 倍', rows: D.dimensions.os },
		{ title: '网络', hint: '4G 与 Wi-Fi 的 >4s 比例接近，网络字段未知的样本明显更好', rows: D.dimensions.network },
		{ title: '运营商', hint: '三家的 P50 都在 1.9–2.2s，电信尾部略差', rows: D.dimensions.isp },
		{ title: '来源页', hint: '从 yuchai 企业 App 进入的样本更慢，P95 超过 9.5s', rows: D.dimensions.referer },
		{ title: '城市 · 样本量前 10', hint: '按样本量排序，不是全国城市全量排名', rows: D.dimensions.city }
	];

	const sgm = D.meta.sgmCrossCheck;
</script>

<div class="kpis">
	<div class="kpi">
		<span class="kpi-label">有效样本</span>
		<span class="kpi-value">{num(O.count)}</span>
		<span class="kpi-sub">CSV {num(D.meta.rows)} 行，去重 {num(D.meta.duplicates)} 条</span>
	</div>
	<div class="kpi">
		<span class="kpi-label">均值</span>
		<span class="kpi-value">{ms(O.mean)}</span>
		<span class="kpi-sub">中位数 {ms(O.p50)}</span>
	</div>
	<div class="kpi good">
		<span class="kpi-label">良好率 ≤2.5s</span>
		<span class="kpi-value">{pct(O.goodRate)}</span>
		<span class="kpi-sub">{num(O.count - O.over2500.count)} 条</span>
	</div>
	<div class="kpi warn">
		<span class="kpi-label">2.5–4s</span>
		<span class="kpi-value">{pct(O.needsImprovementRate)}</span>
		<span class="kpi-sub">{num(O.over2500.count - O.over4000.count)} 条</span>
	</div>
	<div class="kpi poor">
		<span class="kpi-label">较差 >4s</span>
		<span class="kpi-value">{pct(O.poorRate)}</span>
		<span class="kpi-sub">{num(O.over4000.count)} 条 · >10s {num(O.over10000.count)} 条</span>
	</div>
	<div class="kpi poor">
		<span class="kpi-label">P95 / P99</span>
		<span class="kpi-value">{ms(O.p95)}</span>
		<span class="kpi-sub">P99 {ms(O.p99)} · Max {ms(O.max)}</span>
	</div>
</div>

<div class="chart-card">
	<Chart option={histogramOption} height="300px" />
</div>

<div class="chart-card">
	<Chart option={hourlyOption} height="320px" />
</div>

<div class="table-card">
	<h3>LCP 元素（按 domPath 归类）</h3>
	<p class="table-hint">
		未采集占 {pct(elementRows.find((e) => e.label === '未采集')?.share ?? 0)}，不猜测其元素；
		能采集到的样本里，<strong>hotelMapPanel 内的图片</strong>占
		{pct(elementRows.find((e) => e.label === '地图面板图片')?.share ?? 0)}，>4s 比例
		{pct(elementRows.find((e) => e.label === '地图面板图片')?.poorShare ?? 0)}，与长尾高度相关；
		样本少于 10 条的分组，分位波动大，仅供参考。
	</p>
	<div class="table-scroll">
		<table>
			<thead>
				<tr>
					<th>元素</th>
					<th class="num">样本</th>
					<th class="num">占比</th>
					<th class="num">P50</th>
					<th class="num">P95</th>
					<th class="num">&gt;4s</th>
				</tr>
			</thead>
			<tbody>
				{#each elementRows as row (row.label)}
					<tr class:poor-row={row.poorShare >= 40}>
						<td>{row.label}</td>
						<td class="num">{num(row.count)}</td>
						<td class="num">{pct(row.share)}</td>
						<td class="num">{ms(row.p50)}</td>
						<td class="num">{ms(row.p95)}</td>
						<td class="num">{pct(row.poorShare)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<div class="dims">
	{#each dimensionTables as t (t.title)}
		<div class="table-card">
			<h3>{t.title}</h3>
			<p class="table-hint">{t.hint}</p>
			<div class="table-scroll">
				<table>
					<thead>
						<tr>
							<th>分组</th>
							<th class="num">样本</th>
							<th class="num">P50</th>
							<th class="num">P95</th>
							<th class="num">&gt;4s</th>
						</tr>
					</thead>
					<tbody>
						{#each t.rows as row (row.label)}
							<tr class:poor-row={row.poorShare >= 40}>
								<td>
									{row.label}
									<span class="share">{pct(row.share)}</span>
								</td>
								<td class="num">{num(row.count)}</td>
								<td class="num">{ms(row.p50)}</td>
								<td class="num">{ms(row.p95)}</td>
								<td class="num">{pct(row.poorShare)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</div>
	{/each}
</div>

<p class="note">
	<strong>数据来源与口径：</strong>运营后台「LCP 指标」导出的 2026-10-29 逐条样本（{D.meta.window}），
	原始 {num(D.meta.rows)} 行，按 <code>uniqueId</code> 去重后 {num(D.meta.samples)} 条（重复 {num(D.meta.duplicates)} 条）。
	本节的 P50 / P95 / P99 直接对逐条样本排序计算（线性插值），样本单位是「条」，不是 SGM 的分钟桶或日桶。
	CSV 中的设备标识、用户标识、IP、session 与 URL token 均未入仓，仓内只保留聚合值。
	<strong>与 SGM 交叉核对：</strong>{#if sgm}
		SGM 同日 <code>lcpTotal</code> {num(sgm.lcpTotal)}、均值 {ms(sgm.mean)}、≤2.5s {sgm.excellentRate}、2.5–4s {sgm.goodRate}、&gt;4s {sgm.poorRate}，
		与逐样本重算的 {ms(O.mean)} / {pct(O.goodRate)} / {pct(O.needsImprovementRate)} / {pct(O.poorRate)} 一致，可确认是同一批样本。
		但 SGM 日桶 <code>lcpTP.TP95</code> 为 {ms(sgm.tp95)}（TP50 {ms(sgm.tp50)}、TP90 {ms(sgm.tp90)}），逐样本 P95 为 {ms(O.p95)}，
		两者分位算法不同源，<strong>禁止与上方「各页面 LCP 每日 TP95」的柱高横比</strong>：日柱回答「SGM 口径的日间波动」，本节回答「这一天的逐样本真实分布」。
	{/if}
	<strong>元素归因：</strong>按 <code>domPath</code> 文本归类，空值记为未采集；「地图面板图片」指 domPath 落在
	<code>hotelMapPanel</code> 容器内的 <code>&lt;img&gt;</code>。未采集样本不能假设与已采集样本同分布。
	<strong>标签：</strong>{JUMP_LCP_LABEL} 是导出文件对应的自然日，窗口跨到前一日 23:59:50；小时按 UTC+8 对齐，夜间样本少，分位波动大。
</p>

<style>
	.kpis {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		gap: 10px;
		margin-bottom: 14px;
	}
	.kpi {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 10px 12px;
		display: flex;
		flex-direction: column;
		gap: 3px;
	}
	.kpi-label {
		font-size: 11px;
		color: var(--muted);
	}
	.kpi-value {
		font-size: 17px;
		font-weight: 600;
		color: var(--fg);
		font-variant-numeric: tabular-nums;
	}
	.kpi-sub {
		font-size: 10px;
		color: var(--muted);
	}
	.kpi.good .kpi-value {
		color: #22c55e;
	}
	.kpi.warn .kpi-value {
		color: #f59e0b;
	}
	.kpi.poor .kpi-value {
		color: #ef4444;
	}
	.chart-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 12px 12px 6px;
		margin-bottom: 14px;
	}
	.dims {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 14px;
		margin-bottom: 14px;
	}
	.table-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 12px 14px;
	}
	.table-card h3 {
		margin: 0 0 4px;
		font-size: 13px;
		font-weight: 600;
		color: var(--fg);
	}
	.table-hint {
		margin: 0 0 8px;
		font-size: 11px;
		color: var(--muted);
		line-height: 1.6;
	}
	.table-scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 11px;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		text-align: left;
		padding: 5px 6px;
		border-bottom: 1px solid var(--border);
		white-space: nowrap;
	}
	th {
		color: var(--muted);
		font-weight: 500;
	}
	td {
		color: var(--fg);
	}
	.num {
		text-align: right;
	}
	.share {
		margin-left: 6px;
		color: var(--muted);
		font-size: 10px;
	}
	.poor-row td:last-child {
		color: #ef4444;
		font-weight: 600;
	}
	.note {
		font-size: 12px;
		color: var(--muted);
		margin: 12px 0 0;
		line-height: 1.7;
	}
	.note strong {
		color: var(--fg);
		font-weight: 600;
	}
	@media (max-width: 1100px) {
		.kpis {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (max-width: 900px) {
		.dims {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (max-width: 600px) {
		.kpis {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
