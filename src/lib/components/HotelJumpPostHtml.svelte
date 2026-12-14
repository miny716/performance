<script lang="ts">
	import Chart from './Chart.svelte';
	import type { EChartsOption } from 'echarts';
	import {
		JUMP_POST_HTML,
		JUMP_POST_HTML_LABEL,
		type JumpPostHtmlDaily,
		type JumpPostHtmlWaterfallSample
	} from '$lib/data/hotel-jump-post-html';

	export let sectionId = 'perf-jump-post-html';

	const C = {
		fg: '#e6e8eb',
		muted: '#8b939d',
		border: '#2a323d',
		blue: '#38bdf8',
		purple: '#a78bfa',
		orange: '#fb923c',
		cyan: '#4dd0e1',
		red: '#f87171',
		green: '#34d399',
		warn: '#fbbf24'
	};

	type VitalKey = 'lcp' | 'tti' | 'tbt';
	const VITALS: { key: VitalKey; label: string; color: string; good: number; poor: number }[] = [
		{ key: 'lcp', label: 'LCP', color: C.red, good: 2500, poor: 4000 },
		{ key: 'tti', label: 'TTI', color: C.warn, good: 3800, poor: 7300 },
		{ key: 'tbt', label: 'TBT', color: C.cyan, good: 200, poor: 600 }
	];

	let vitalKey: VitalKey = 'lcp';
	let phaseOption: EChartsOption = {};
	let vitalOption: EChartsOption = {};

	$: vital = VITALS.find((v) => v.key === vitalKey) ?? VITALS[0];
	$: phaseOption = buildPhaseOption();
	$: vitalOption = buildVitalOption(vital);

	const ms = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v).toLocaleString('en-US')} ms`);
	const rawMs = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v)}`);
	const num = (v: number | null | undefined) => (v == null ? '—' : Math.round(v).toLocaleString('en-US'));
	const dayShort = (day: string) => day.slice(5);
	const dayLong = (day: string) => `${day.slice(0, 4)}-${day.slice(5)}`;
	const bytes = (v: number | null) => {
		if (v == null || v <= 0) return '—';
		if (v >= 1024 * 1024) return `${(v / 1024 / 1024).toFixed(1)} MB`;
		if (v >= 1024) return `${(v / 1024).toFixed(1)} KB`;
		return `${v} B`;
	};
	const coverage = (source: 'page' | 'vitals') => {
		const raw = JUMP_POST_HTML.meta.sources[source].dataIntegrity as { coveragePct?: number } | null;
		return raw?.coveragePct == null ? '—' : `${raw.coveragePct}%`;
	};
	const nav = (sample: JumpPostHtmlWaterfallSample, key: string) =>
		sample.navigation.find((item) => item.key === key)?.ms ?? null;
	const topResource = (sample: JumpPostHtmlWaterfallSample) => sample.topResources[0] ?? null;

	function buildPhaseOption(): EChartsOption {
		const days = JUMP_POST_HTML.daily.map((d) => d.day);
		const series = [
			{ name: 'HTML 请求', key: 'htmlRequest', color: C.blue, dashed: true },
			{ name: 'HTML ready', key: 'ready', color: C.purple, dashed: false },
			{ name: '资源加载', key: 'res', color: C.orange, dashed: false },
			{ name: 'DOM 解析', key: 'dom', color: C.cyan, dashed: false },
			{ name: 'onLoad', key: 'cost', color: C.red, dashed: false }
		] as const;

		return {
			title: {
				text: '逐日页面阶段均值',
				subtext: 'page_metric · 按分钟 total 加权 · 各段独立统计，不是串行瀑布',
				left: 'center',
				textStyle: { color: C.fg, fontSize: 14, fontWeight: 600 },
				subtextStyle: { color: C.muted, fontSize: 11 }
			},
			tooltip: {
				trigger: 'axis',
				axisPointer: { type: 'line', lineStyle: { color: C.muted, type: 'dashed' } },
				backgroundColor: '#0f1419',
				borderColor: C.border,
				borderWidth: 1,
				textStyle: { color: C.fg, fontSize: 12 },
				formatter: (params: any) => {
					const list = Array.isArray(params) ? params : [params];
					const day = JUMP_POST_HTML.daily[list[0]?.dataIndex ?? 0];
					if (!day) return '';
					return [
						`<div style="font-weight:600;margin-bottom:4px">${dayLong(day.day)} <span style="color:${C.muted};font-weight:400">${num(day.loads)} 次加载</span></div>`,
						...list.map(
							(p: any) =>
								`<div style="display:flex;gap:14px;justify-content:space-between"><span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${p.color};margin-right:6px"></i>${p.seriesName}</span><b>${ms(p.value)}</b></div>`
						),
						`<div style="margin-top:4px;color:${C.muted};font-size:11px">阶段重叠，不能相加成总耗时</div>`
					].join('');
				}
			},
			legend: {
				top: 52,
				left: 'center',
				textStyle: { color: C.muted, fontSize: 11 },
				inactiveColor: '#4a5260',
				itemWidth: 14,
				itemHeight: 8
			},
			grid: { left: 58, right: 24, top: 94, bottom: 42 },
			xAxis: {
				type: 'category',
				data: days.map(dayShort),
				boundaryGap: false,
				axisLine: { lineStyle: { color: C.border } },
				axisTick: { show: false },
				axisLabel: { color: C.muted, fontSize: 11 }
			},
			yAxis: {
				type: 'value',
				name: 'ms',
				nameTextStyle: { color: C.muted, fontSize: 11 },
				axisLine: { show: false },
				axisTick: { show: false },
				axisLabel: { color: C.muted },
				splitLine: { lineStyle: { color: C.border, type: 'dashed' } }
			},
			series: series.map((s) => ({
				name: s.name,
				type: 'line',
				data: JUMP_POST_HTML.daily.map((d) => d[s.key as keyof JumpPostHtmlDaily] as number | null),
				showSymbol: true,
				symbol: 'circle',
				symbolSize: 4,
				connectNulls: false,
				smooth: false,
				lineStyle: { width: 1.8, color: s.color, type: s.dashed ? 'dashed' : 'solid' },
				itemStyle: { color: s.color },
				emphasis: { focus: 'series' }
			}))
		};
	}

	function buildVitalOption(v: (typeof VITALS)[number]): EChartsOption {
		return {
			title: {
				text: `逐日 ${v.label} 均值`,
				subtext: 'vitals_metric · 有数据分钟等权 · 缺失断线',
				left: 'center',
				textStyle: { color: C.fg, fontSize: 14, fontWeight: 600 },
				subtextStyle: { color: C.muted, fontSize: 11 }
			},
			tooltip: {
				trigger: 'axis',
				axisPointer: { type: 'line', lineStyle: { color: C.muted, type: 'dashed' } },
				backgroundColor: '#0f1419',
				borderColor: C.border,
				borderWidth: 1,
				textStyle: { color: C.fg, fontSize: 12 },
				valueFormatter: (value) => ms(typeof value === 'number' ? value : null)
			},
			grid: { left: 58, right: 24, top: 72, bottom: 42 },
			xAxis: {
				type: 'category',
				data: JUMP_POST_HTML.daily.map((d) => dayShort(d.day)),
				boundaryGap: false,
				axisLine: { lineStyle: { color: C.border } },
				axisTick: { show: false },
				axisLabel: { color: C.muted, fontSize: 11 }
			},
			yAxis: {
				type: 'value',
				name: `${v.label} (ms)`,
				nameTextStyle: { color: C.muted, fontSize: 11 },
				scale: true,
				axisLine: { show: false },
				axisTick: { show: false },
				axisLabel: { color: C.muted },
				splitLine: { lineStyle: { color: C.border, type: 'dashed' } }
			},
			series: [
				{
					name: `${v.label} 均值`,
					type: 'line',
					data: JUMP_POST_HTML.daily.map((d) => d[v.key]),
					showSymbol: true,
					symbol: 'circle',
					symbolSize: 5,
					connectNulls: false,
					smooth: false,
					lineStyle: { width: 2, color: v.color },
					itemStyle: { color: v.color },
					label: {
						show: true,
						position: 'top',
						color: C.muted,
						fontSize: 10,
						formatter: (p: any) => rawMs(p.value)
					},
					markLine: {
						silent: true,
						symbol: 'none',
						label: { fontSize: 10 },
						data: [
							{
								yAxis: v.good,
								lineStyle: { color: C.green, type: 'dashed', width: 1 },
								label: { color: C.green, formatter: `良好 ${v.good}ms` }
							},
							{
								yAxis: v.poor,
								lineStyle: { color: C.red, type: 'dashed', width: 1 },
								label: { color: C.red, formatter: `较差 ${v.poor}ms` }
							}
						]
					}
				}
			]
		};
	}
</script>

<section class="metric-block" id={sectionId}>
	<h2>中间页 HTML 后阶段分析（{JUMP_POST_HTML_LABEL}）</h2>
	<p class="block-desc">
		这里把 <code>/whotel/jump</code> 拆成「HTML 文档请求 → HTML ready → 资源加载 / DOM 解析 → onLoad → LCP / TTI」。
		page_metric 的字段是各自独立的分钟加权均值，资源与 DOM 在浏览器里可能重叠，<strong>不能把 ready + 资源 + DOM 相加当成串行耗时</strong>。
		LCP / TTI / TBT 来自 vitals，与 page_metric 不是同一批样本；summary TP95 只用于尾部水位，不与均值直接相减。
	</p>

	<div class="callout">
		<strong>先看结论：</strong>
		HTML 文档请求 {ms(JUMP_POST_HTML.overall.htmlRequest)}，不是主瓶颈；
		7 天 onLoad 加权均值 {ms(JUMP_POST_HTML.overall.cost)}，而 LCP TP95 {ms(JUMP_POST_HTML.overall.summary.lcpTP95)}、
		TTI TP95 {ms(JUMP_POST_HTML.overall.summary.ttiTP95)}。
		资源 {ms(JUMP_POST_HTML.overall.res)} 与 DOM {ms(JUMP_POST_HTML.overall.dom)} 是并行阶段；
		后续重点在 onLoad 之后的异步接口、建卡、图片和主线程。
	</div>

	<div class="kpi-grid">
		<div class="kpi blue">
			<span class="kpi-label">HTML 文档请求 · 7日均值</span>
			<span class="kpi-value">{ms(JUMP_POST_HTML.overall.htmlRequest)}</span>
			<span class="kpi-sub">分钟 P95 {ms(JUMP_POST_HTML.overall.htmlRequestP95)} · firstByte + trans</span>
		</div>
		<div class="kpi purple">
			<span class="kpi-label">HTML ready · 7日均值</span>
			<span class="kpi-value">{ms(JUMP_POST_HTML.overall.ready)}</span>
			<span class="kpi-sub">分钟 P95 {ms(JUMP_POST_HTML.overall.readyP95)}</span>
		</div>
		<div class="kpi orange">
			<span class="kpi-label">资源加载 · 7日均值</span>
			<span class="kpi-value">{ms(JUMP_POST_HTML.overall.res)}</span>
			<span class="kpi-sub">分钟 P95 {ms(JUMP_POST_HTML.overall.resP95)}</span>
		</div>
		<div class="kpi cyan">
			<span class="kpi-label">DOM 解析 · 7日均值</span>
			<span class="kpi-value">{ms(JUMP_POST_HTML.overall.dom)}</span>
			<span class="kpi-sub">分钟 P95 {ms(JUMP_POST_HTML.overall.domP95)}</span>
		</div>
		<div class="kpi red">
			<span class="kpi-label">onLoad · 7日均值</span>
			<span class="kpi-value">{ms(JUMP_POST_HTML.overall.cost)}</span>
			<span class="kpi-sub">分钟 P95 {ms(JUMP_POST_HTML.overall.costP95)} · costAvg 近似</span>
		</div>
		<div class="kpi red">
			<span class="kpi-label">LCP TP95</span>
			<span class="kpi-value">{ms(JUMP_POST_HTML.overall.summary.lcpTP95)}</span>
			<span class="kpi-sub">vitals summary · 均值 {ms(JUMP_POST_HTML.overall.summary.lcpMean)}</span>
		</div>
		<div class="kpi warn">
			<span class="kpi-label">TTI TP95</span>
			<span class="kpi-value">{ms(JUMP_POST_HTML.overall.summary.ttiTP95)}</span>
			<span class="kpi-sub">vitals summary · 均值 {ms(JUMP_POST_HTML.overall.summary.ttiMean)}</span>
		</div>
		<div class="kpi green">
			<span class="kpi-label">TBT TP95</span>
			<span class="kpi-value">{ms(JUMP_POST_HTML.overall.summary.tbtTP95)}</span>
			<span class="kpi-sub">长任务近似 · 样本 {num(JUMP_POST_HTML.overall.summary.tbtTotal)}</span>
		</div>
	</div>

	<div class="chart-grid">
		<div class="chart-card">
			<Chart option={phaseOption} height="360px" />
		</div>
		<div class="chart-card">
			<div class="tabs" role="tablist" aria-label="切换后续体验指标">
				{#each VITALS as v (v.key)}
					<button
						role="tab"
						aria-selected={vitalKey === v.key}
						class:active={vitalKey === v.key}
						on:click={() => (vitalKey = v.key)}
					>
						{v.label}
					</button>
				{/each}
			</div>
			<Chart option={vitalOption} height="360px" />
		</div>
	</div>

	<h3 class="section-title">逐日阶段数据</h3>
	<div class="table-wrap">
		<table class="daily-table">
			<thead>
				<tr>
					<th>日期</th>
					<th>加载</th>
					<th>HTML 请求</th>
					<th>HTML ready</th>
					<th>资源</th>
					<th>DOM</th>
					<th>onLoad</th>
					<th>LCP 均值</th>
					<th>TTI 均值</th>
					<th>TBT 均值</th>
				</tr>
			</thead>
			<tbody>
				{#each JUMP_POST_HTML.daily as d (d.day)}
					<tr>
						<td class="left strong">{d.day}</td>
						<td>{num(d.loads)}</td>
						<td title="分钟 P95 {ms(d.htmlRequestP95)}">{ms(d.htmlRequest)}</td>
						<td title="分钟 P95 {ms(d.readyP95)}">{ms(d.ready)}</td>
						<td title="分钟 P95 {ms(d.resP95)}">{ms(d.res)}</td>
						<td title="分钟 P95 {ms(d.domP95)}">{ms(d.dom)}</td>
						<td title="分钟 P95 {ms(d.costP95)}">{ms(d.cost)}</td>
						<td>{ms(d.lcp)}</td>
						<td>{ms(d.tti)}</td>
						<td>{ms(d.tbt)}</td>
					</tr>
				{/each}
				<tr class="total-row">
					<td class="left strong">7 天</td>
					<td>{num(JUMP_POST_HTML.overall.loads)}</td>
					<td>{ms(JUMP_POST_HTML.overall.htmlRequest)}</td>
					<td>{ms(JUMP_POST_HTML.overall.ready)}</td>
					<td>{ms(JUMP_POST_HTML.overall.res)}</td>
					<td>{ms(JUMP_POST_HTML.overall.dom)}</td>
					<td>{ms(JUMP_POST_HTML.overall.cost)}</td>
					<td>{ms(JUMP_POST_HTML.overall.lcp)}</td>
					<td>{ms(JUMP_POST_HTML.overall.tti)}</td>
					<td>{ms(JUMP_POST_HTML.overall.tbt)}</td>
				</tr>
			</tbody>
		</table>
	</div>
	<p class="table-note">
		page_metric 覆盖率 {coverage('page')}，vitals 覆盖率 {coverage('vitals')}；缺口不补点。
		HTML 请求 = <code>firstByteTimeAvg + transTimeAvg</code>；onLoad 用 <code>costAvg</code> 近似。
		LCP / TTI / TBT 列是 vitals 分钟均值（有数据分钟等权）；上方 KPI 的 TP95 与均值来自 7 天 summary，两者不是同一聚合。
	</p>

	<h3 class="section-title">单用户资源样本</h3>
	<p class="block-desc compact">
		下面是 {JUMP_POST_HTML.waterfallSamples.length} 个现场 waterfall 的单用户样本：每个样本取最慢 8 个资源后聚合。
		它用于判断资源类型和关键路径，<strong>不是全量资源排行</strong>。
	</p>
	<div class="type-chips">
		{#each JUMP_POST_HTML.resourceTypes.slice(0, 8) as t (t.kind + t.type)}
			<span class="type-chip">
				<b>{t.kind}/{t.type}</b>
				{t.requests} 次 · 最大 {ms(t.maxCost)}
			</span>
		{/each}
	</div>
	<div class="table-wrap">
		<table class="resource-table">
			<thead>
				<tr>
					<th>类型</th>
					<th>资源</th>
					<th>样本 / 请求</th>
					<th>平均耗时</th>
					<th>最大耗时</th>
					<th>平均开始</th>
					<th>已上报流量</th>
				</tr>
			</thead>
			<tbody>
				{#each JUMP_POST_HTML.resourceTop as r (r.kind + r.type + r.name)}
					<tr>
						<td class="left"><span class="kind {r.kind}">{r.kind}</span><span class="type">{r.type}</span></td>
						<td class="left resource-name" title={r.name}>{r.name}</td>
						<td>{r.sampleCount} / {r.requests}</td>
						<td>{ms(r.avgCost)}</td>
						<td>{ms(r.maxCost)}</td>
						<td>{ms(r.avgStart)}</td>
						<td>{bytes(r.totalBytes)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	<h3 class="section-title">单用户 waterfall</h3>
	<div class="table-wrap">
		<table class="waterfall-table">
			<thead>
				<tr>
					<th>样本</th>
					<th>HTML 首字节</th>
					<th>DOM 解析</th>
					<th>子资源</th>
					<th>load</th>
					<th>FCP</th>
					<th>LCP</th>
					<th>最慢资源</th>
				</tr>
			</thead>
			<tbody>
				{#each JUMP_POST_HTML.waterfallSamples as s (s.id)}
					{@const top = topResource(s)}
					<tr>
						<td class="left strong">{s.date} {s.time}</td>
						<td>{ms(nav(s, 'ttfb'))}</td>
						<td>{ms(nav(s, 'dom'))}</td>
						<td>{ms(nav(s, 'subres'))}</td>
						<td>{ms(nav(s, 'load'))}</td>
						<td>{ms(s.fcp)}</td>
						<td>{ms(s.lcp)}</td>
						<td class="left resource-name" title={top?.name ?? ''}>
							{#if top}
								<span class="kind {top.kind}">{top.kind}</span>
								{top.name} · {ms(top.cost)}
							{:else}
								—
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<p class="table-note">
		单用户样本的 TTFB 取导航段；11-22 15:11 的 vitals TTFB 信标为 0，表中按导航 responseEnd 显示。
		load 段是导航 load 事件窗口，不等同于整页 onLoad 均值。
	</p>

	<div class="limits">
		<strong>口径与限制</strong>
		<ul>
			{#each JUMP_POST_HTML.meta.limits as item (item)}
				<li>{item}</li>
			{/each}
		</ul>
	</div>
</section>

<style>
	.metric-block {
		margin-top: 28px;
	}
	h2 {
		font-size: 17px;
		font-weight: 600;
		margin: 0 0 6px;
	}
	h3.section-title {
		font-size: 14px;
		font-weight: 600;
		margin: 26px 0 10px;
	}
	.block-desc {
		font-size: 13px;
		color: var(--muted);
		margin: 0 0 16px;
		line-height: 1.7;
		overflow-wrap: break-word;
	}
	.block-desc.compact {
		margin-bottom: 10px;
	}
	code {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 11px;
		color: var(--accent);
		background: rgba(77, 208, 225, 0.08);
		padding: 1px 4px;
		border-radius: 4px;
	}
	.callout {
		background: rgba(56, 189, 248, 0.08);
		border: 1px solid rgba(56, 189, 248, 0.28);
		border-left: 3px solid #38bdf8;
		border-radius: 10px;
		padding: 12px 15px;
		font-size: 13px;
		line-height: 1.75;
		color: var(--muted);
		margin-bottom: 14px;
	}
	.callout strong {
		color: var(--fg);
	}
	.kpi-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 10px;
	}
	.kpi {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 12px 14px;
		display: flex;
		flex-direction: column;
		gap: 5px;
		border-top-width: 2px;
	}
	.kpi.blue { border-top-color: #38bdf8; }
	.kpi.purple { border-top-color: #a78bfa; }
	.kpi.orange { border-top-color: #fb923c; }
	.kpi.cyan { border-top-color: #4dd0e1; }
	.kpi.red { border-top-color: #f87171; }
	.kpi.warn { border-top-color: #fbbf24; }
	.kpi.green { border-top-color: #34d399; }
	.kpi-label {
		font-size: 11px;
		color: var(--muted);
	}
	.kpi-value {
		font-size: 21px;
		font-weight: 600;
		line-height: 1.15;
		font-variant-numeric: tabular-nums;
	}
	.kpi-sub {
		font-size: 10.5px;
		color: var(--muted);
		line-height: 1.5;
	}
	.chart-grid {
		display: grid;
		grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
		gap: 12px;
		margin-top: 14px;
	}
	.chart-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 12px 14px 8px;
		min-width: 0;
	}
	.tabs {
		display: flex;
		gap: 4px;
		flex-wrap: wrap;
		margin: 2px 0 0 8px;
	}
	.tabs button {
		font-size: 11px;
		padding: 3px 10px;
		border: 1px solid var(--border);
		background: transparent;
		color: var(--muted);
		border-radius: 6px;
		cursor: pointer;
		font-family: inherit;
	}
	.tabs button:hover {
		color: var(--fg);
		border-color: #4a5260;
	}
	.tabs button.active {
		background: rgba(77, 208, 225, 0.14);
		color: var(--accent);
		border-color: rgba(77, 208, 225, 0.4);
		font-weight: 500;
	}
	.table-wrap {
		overflow-x: auto;
		border: 1px solid var(--border);
		border-radius: 10px;
		background: var(--card);
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	.daily-table {
		min-width: 760px;
	}
	.resource-table {
		min-width: 900px;
	}
	.waterfall-table {
		min-width: 950px;
	}
	th,
	td {
		padding: 8px 10px;
		border-bottom: 1px solid var(--border);
		text-align: right;
		white-space: nowrap;
	}
	th {
		color: var(--muted);
		font-weight: 500;
		background: rgba(255, 255, 255, 0.015);
	}
	td {
		color: var(--fg);
	}
	td.left,
	th:first-child {
		text-align: left;
	}
	td.strong {
		font-weight: 500;
	}
	tbody tr:last-child td {
		border-bottom: none;
	}
	tbody tr:hover {
		background: rgba(255, 255, 255, 0.025);
	}
	.total-row td {
		color: var(--accent);
		background: rgba(77, 208, 225, 0.04);
	}
	.table-note {
		font-size: 11px;
		color: var(--muted);
		line-height: 1.65;
		margin: 8px 0 0;
	}
	.type-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-bottom: 10px;
	}
	.type-chip {
		font-size: 11px;
		color: var(--muted);
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 999px;
		padding: 3px 9px;
	}
	.type-chip b {
		color: var(--fg);
		font-weight: 500;
	}
	.kind {
		display: inline-block;
		font-size: 10px;
		padding: 1px 5px;
		border-radius: 4px;
		margin-right: 5px;
		font-weight: 500;
	}
	.kind.api {
		color: #a78bfa;
		background: rgba(167, 139, 250, 0.14);
	}
	.kind.static {
		color: #38bdf8;
		background: rgba(56, 189, 248, 0.14);
	}
	.type {
		color: var(--muted);
		font-size: 11px;
	}
	.resource-name {
		max-width: 460px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.limits {
		margin-top: 18px;
		padding: 12px 15px;
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 10px;
	}
	.limits strong {
		font-size: 12px;
	}
	.limits ul {
		margin: 7px 0 0;
		padding-left: 18px;
	}
	.limits li {
		font-size: 11.5px;
		color: var(--muted);
		line-height: 1.65;
	}
	@media (max-width: 1100px) {
		.kpi-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.chart-grid {
			grid-template-columns: 1fr;
		}
	}
	@media (max-width: 600px) {
		.kpi-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
