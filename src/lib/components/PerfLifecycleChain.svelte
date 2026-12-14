<script lang="ts">
	import Chart from './Chart.svelte';
	import type { EChartsOption } from 'echarts';
	import {
		PERF_DATE,
		PERF_APP,
		vitalsSummary,
		pageAggregate,
		type PageAggregate,
		type PageRouteMeta,
		type VitalSummary
	} from '$lib/data/hotel-perf';

	// 页面生命周期链路：导航开始 → ... → onLoad → 持续采集。
	// 能对上的节点给值并标口径；SGM 没有的节点（HTML 下载、TLS 拆分、CSS 解析、DCL/onLoad 独立字段）
	// 如实标成“未采集/近似”，不补值。page_metric 是各段独立均值，累计位置只表达先后，不代表单次加载。

	export let routes: PageRouteMeta[] = [];

	const VITALS_KEY: Record<string, string> = {
		app: 'app',
		home: 'home',
		jump: 'jump',
		list: 'list',
		order: 'order',
		hotelOrderAll: 'hotelOrder'
	};

	const C = {
		fg: '#e6e8eb',
		muted: '#8b939d',
		border: '#2a323d'
	};

	const SEGMENTS = [
		{ key: 'dns', label: 'DNS', color: '#a78bfa' },
		{ key: 'connect', label: 'TCP/TLS', color: '#818cf8' },
		{ key: 'firstByte', label: 'TTFB', color: '#60a5fa' },
		{ key: 'res', label: '资源加载', color: '#fb923c' },
		{ key: 'dom', label: 'DOM 解析', color: '#4dd0e1' }
	] as const;

	const POINT_NOTES: Record<string, string> = {
		FP: 'fptTimeAvg，SGM 称“白屏”，近似首次绘制',
		DCL: 'readyTimeAvg，SGM 无独立 DCL 字段，近似 DOMContentLoaded',
		onLoad: 'costAvg，近似页面加载完成'
	};

	type NodeStatus = 'start' | 'pm' | 'approx' | 'vitals' | 'missing' | 'ongoing';

	interface ChainNode {
		key: string;
		index: number;
		name: string;
		value: string;
		sub: string;
		status: NodeStatus;
		note: string;
	}

	let routeKey = 'app';

	const round = (v: number) => Math.round(v);

	$: route = routes.find((r) => r.key === routeKey) ?? routes[0];
	$: agg = pageAggregate(route);
	$: vitalsKey = VITALS_KEY[route.key] ?? null;
	$: vitals = vitalsKey ? (vitalsSummary[vitalsKey] ?? null) : null;
	$: nodes = buildNodes(agg, vitals);
	$: segSum = SEGMENTS.reduce((sum, seg) => sum + agg[seg.key], 0);
	$: timelineOption = buildTimeline(agg, route.label, segSum);
	$: vitalsOption = vitals ? buildVitals(vitals, route.label) : null;

	function buildNodes(a: PageAggregate, v: VitalSummary | null): ChainNode[] {
		const vValue = (key: 'fcp' | 'lcp' | 'tti'): number | null => {
			const value = v?.[key];
			return typeof value === 'number' && value > 0 ? value : null;
		};
		const vText = (value: number | null, unit = ' ms') =>
			value == null ? '未采集' : `${Math.round(value)}${unit}`;

		return [
			{
				key: 'start',
				index: 1,
				name: '导航开始',
				value: '0 ms',
				sub: 'navigationStart',
				status: 'start',
				note: '链路时间零点，所有节点都以它为起点计时。'
			},
			{
				key: 'dns',
				index: 2,
				name: 'DNS',
				value: `${round(a.dns)} ms`,
				sub: 'dnsTimeAvg',
				status: 'pm',
				note: 'page_metric 全天加权平均的 DNS 解析耗时。'
			},
			{
				key: 'connect',
				index: 3,
				name: 'TCP / TLS',
				value: `${round(a.connect)} ms`,
				sub: 'connectTimeAvg · 近似',
				status: 'approx',
				note: 'connectTimeAvg 是连接耗时合并口径，SGM 未拆分 TCP 握手与 TLS 协商，无法单独给出 TLS 时间。'
			},
			{
				key: 'ttfb',
				index: 4,
				name: 'TTFB',
				value: `${round(a.firstByte)} ms`,
				sub: 'firstByteTimeAvg',
				status: 'pm',
				note: `取 firstByteTimeAvg（首字节）。同接口另有 ttfbTimeAvg ${round(a.ttfb)} ms，是更窄的服务端响应口径，两者并存时以首字节为准。`
			},
			{
				key: 'html',
				index: 5,
				name: 'HTML 下载',
				value: '未采集',
				sub: 'SGM 无独立字段',
				status: 'missing',
				note: 'page_metric 没有 HTML 文档下载耗时字段，不拿相邻分段凑数。'
			},
			{
				key: 'dom',
				index: 6,
				name: '解析 DOM / CSS',
				value: `${round(a.dom)} ms`,
				sub: 'domTimeAvg · 近似',
				status: 'approx',
				note: 'SGM 文档口径为“解析渲染”，CSS 解析没有单独字段；与资源加载段可能存在统计重叠。'
			},
			{
				key: 'fp',
				index: 7,
				name: 'FP',
				value: `${round(a.fpt)} ms`,
				sub: 'fptTimeAvg · 近似',
				status: 'approx',
				note: 'page_metric 的 fptTimeAvg（白屏）近似首次绘制。vitals 也采 FP，但口径不同；整条链路统一用 page_metric，避免同图混口径。'
			},
			{
				key: 'fcp',
				index: 8,
				name: 'FCP',
				value: vText(vValue('fcp')),
				sub: 'vitals 均值',
				status: vValue('fcp') == null ? 'missing' : 'vitals',
				note: 'vitals_metric 全天均值，只在硬加载采集；与 page_metric 不是同一批样本。'
			},
			{
				key: 'lcp',
				index: 9,
				name: 'LCP',
				value: vText(vValue('lcp')),
				sub: 'vitals 均值',
				status: vValue('lcp') == null ? 'missing' : 'vitals',
				note: 'SGM 不提供 LCP 元素选择器，只知道时刻，不知道是图片还是文本。'
			},
			{
				key: 'dcl',
				index: 10,
				name: 'DCL',
				value: `${round(a.ready)} ms`,
				sub: 'readyTimeAvg · 近似',
				status: 'approx',
				note: 'SGM 没有独立 DOMContentLoaded 字段，用 readyTimeAvg 近似。'
			},
			{
				key: 'tti',
				index: 11,
				name: 'TTI',
				value: vText(vValue('tti')),
				sub: 'vitals 均值',
				status: vValue('tti') == null ? 'missing' : 'vitals',
				note: 'TTI 可能晚于 onLoad；链路顺序是概念顺序，不以节点数值单调递增为准。'
			},
			{
				key: 'load',
				index: 12,
				name: 'onLoad',
				value: `${round(a.cost)} ms`,
				sub: 'costAvg · 近似',
				status: 'approx',
				note: '用 page_metric 的总耗时 costAvg 近似加载完成时刻。'
			},
			{
				key: 'lifecycle',
				index: 13,
				name: '页面生命周期',
				value:
					v == null
						? '未采集'
						: `INP ${v.inp == null ? '—' : round(v.inp)} ms / CLS ${
								v.cls == null ? '—' : v.cls.toFixed(2)
							}`,
				sub: 'INP / CLS 持续采集',
				status: v == null ? 'missing' : 'ongoing',
				note: 'INP 与 CLS 在加载完成后持续采集，不落在加载时间轴上；这里给的是 vitals 全天均值。'
			}
		];
	}

	function buildTimeline(a: PageAggregate, label: string, sum: number): EChartsOption {
		const points = [
			{ name: 'FP', value: a.fpt, color: '#fbbf24', pos: 'bottom' },
			{ name: 'DCL', value: a.ready, color: '#34d399', pos: 'top' },
			{ name: 'onLoad', value: a.cost, color: '#f87171', pos: 'top' }
		];
		const maxX = Math.round(Math.max(sum, a.cost, 1) * 1.06);

		// 第二行（y=1）放分段条：x 为段时长、y 为行号；stack 让各段依次累加，
		// 只是为了表达先后位置，不代表真实单次加载的累计时刻。
		const bars: any[] = SEGMENTS.map((seg) => ({
			name: seg.label,
			type: 'bar',
			stack: 'load',
			barMaxWidth: 34,
			itemStyle: { color: seg.color },
			emphasis: { focus: 'series' },
			data: [[Math.round(a[seg.key]), 1]]
		}));

		bars[0].markLine = {
			silent: true,
			symbol: 'none',
			lineStyle: { color: C.muted, type: 'dashed', width: 1 },
			label: { show: false },
			data: [{ xAxis: Math.round(a.cost) }]
		};

		const dots: any[] = points.map((p) => ({
			name: p.name,
			type: 'scatter',
			symbol: 'diamond',
			symbolSize: 11,
			itemStyle: { color: p.color },
			data: [[Math.round(p.value), 0]],
			label: {
				show: true,
				position: p.pos,
				distance: 8,
				color: p.color,
				fontSize: 11,
				formatter: `${p.name} ${Math.round(p.value)}ms`
			}
		}));

		return {
			title: {
				text: '加载阶段时序（累计位置仅示意先后）',
				subtext: `${label} · 分段合计 ${round(sum)} ms · 总耗时 ${round(a.cost)} ms${
					sum > a.cost ? ' · 分段区间重叠，不能当严格瀑布' : ''
				}`,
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
					const x = Array.isArray(p.value) ? p.value[0] : p.value;
					if (typeof x !== 'number') return '';
					if (p.seriesType === 'scatter') {
						const node = POINT_NOTES[p.seriesName] ?? '';
						return `<b>${p.seriesName}</b> ${Math.round(x)} ms<br/><span style="color:${C.muted}">${node} · 累计时刻</span>`;
					}
					const pct = sum ? (x / sum) * 100 : 0;
					return `<b>${p.seriesName}</b> ${Math.round(x)} ms<br/><span style="color:${C.muted}">占分段合计 ${pct.toFixed(0)}% · 各段独立均值</span>`;
				}
			},
			legend: {
				top: 52,
				left: 'center',
				data: SEGMENTS.map((s) => s.label),
				formatter: (name: string) => {
					const seg = SEGMENTS.find((s) => s.label === name);
					return seg ? `${name} ${round(a[seg.key])}ms` : name;
				},
				textStyle: { color: C.muted, fontSize: 12 },
				inactiveColor: '#4a5260',
				itemWidth: 12,
				itemHeight: 8
			},
			grid: { left: 132, right: 42, top: 96, bottom: 60 },
			xAxis: {
				type: 'value',
				name: '距 navigationStart（ms）',
				nameLocation: 'middle',
				nameGap: 30,
				nameTextStyle: { color: C.muted, fontSize: 11 },
				max: maxX,
				axisLine: { show: false },
				axisTick: { show: false },
				axisLabel: { color: C.muted },
				splitLine: { lineStyle: { color: C.border, type: 'dashed' } }
			},
			yAxis: {
				type: 'category',
				inverse: true,
				data: ['关键节点（累计时刻）', '加载阶段（各段均值）'],
				axisLine: { lineStyle: { color: C.border } },
				axisTick: { show: false },
				axisLabel: { color: C.fg, fontSize: 12, lineHeight: 16 }
			},
			series: [...bars, ...dots]
		};
	}

	function buildVitals(v: VitalSummary, label: string): EChartsOption {
		const rows = [
			{ name: 'FCP', value: v.fcp, color: '#34d399' },
			{ name: 'LCP', value: v.lcp, color: '#60a5fa' },
			{ name: 'TTI', value: v.tti, color: '#fb923c' }
		].filter((r): r is { name: string; value: number; color: string } => typeof r.value === 'number' && r.value > 0);
		const max = Math.round(Math.max(...rows.map((r) => r.value), 1) * 1.12);

		return {
			title: {
				text: '绘制与可交互时刻（vitals 均值）',
				subtext: `${label} · 硬加载独立样本，与上方 page_metric 不是同一批加载`,
				left: 'center',
				textStyle: { color: C.fg, fontSize: 14, fontWeight: 600 },
				subtextStyle: { color: C.muted, fontSize: 12 }
			},
			tooltip: {
				trigger: 'item',
				backgroundColor: '#0f1419',
				borderColor: C.border,
				borderWidth: 1,
				textStyle: { color: C.fg, fontSize: 12 },
				formatter: (p: any) => `<b>${p.name}</b> ${p.value} ms<br/><span style="color:${C.muted}">vitals 全天均值（ms，距 navigationStart）</span>`
			},
			grid: { left: 58, right: 86, top: 78, bottom: 50 },
			xAxis: {
				type: 'value',
				name: '距 navigationStart（ms）',
				nameLocation: 'middle',
				nameGap: 28,
				max,
				nameTextStyle: { color: C.muted, fontSize: 11 },
				axisLine: { show: false },
				axisTick: { show: false },
				axisLabel: { color: C.muted },
				splitLine: { lineStyle: { color: C.border, type: 'dashed' } }
			},
			yAxis: {
				type: 'category',
				inverse: true,
				data: rows.map((r) => r.name),
				axisLine: { lineStyle: { color: C.border } },
				axisTick: { show: false },
				axisLabel: { color: C.fg, fontSize: 12 }
			},
			series: [
				{
					type: 'bar',
					barMaxWidth: 20,
					data: rows.map((r) => ({ value: Math.round(r.value), itemStyle: { color: r.color } })),
					label: {
						show: true,
						position: 'right',
						color: C.fg,
						fontSize: 11,
						formatter: (p: any) => `${p.value} ms`
					}
				}
			]
		};
	}
</script>

<div class="perf-card">
	<div class="controls">
		<div class="tabs" role="tablist" aria-label="切换页面节点">
			{#each routes as r (r.key)}
				<button
					class="tab"
					class:active={routeKey === r.key}
					role="tab"
					aria-selected={routeKey === r.key}
					on:click={() => (routeKey = r.key)}
				>
					{r.label}
				</button>
			{/each}
		</div>
		<span class="hint">{PERF_DATE} · {PERF_APP}</span>
	</div>

	<ol class="chain">
		{#each nodes as n (n.key)}
			<li class="node {n.status}" title={n.note}>
				<span class="idx">{String(n.index).padStart(2, '0')}</span>
				<span class="name">{n.name}</span>
				<span class="value">{n.value}</span>
				<span class="sub">{n.sub}</span>
			</li>
		{/each}
	</ol>

	<div class="legend">
		<span class="lg pm">page_metric 实测</span>
		<span class="lg approx">page_metric 近似</span>
		<span class="lg vitals">vitals 均值</span>
		<span class="lg missing">SGM 未采集</span>
		<span class="lg ongoing">持续采集</span>
	</div>

	<div class="chart-block">
		<Chart option={timelineOption} height="280px" />
	</div>

	{#if vitalsOption}
		<div class="chart-block">
			<Chart option={vitalsOption} height="210px" />
		</div>
	{:else}
		<p class="empty-vitals">
			该路由没有路由级 vitals 样本（详情页 URL 带 <code>/:id</code>，vitals 只能按精确 URL 取），
			FCP / LCP / TTI / INP / CLS 均标为未采集。
		</p>
	{/if}

	<ul class="chain-notes">
		<li>
			FP、DCL、onLoad 在 page_metric 里没有同名字段，分别用 <code>fptTimeAvg</code>、
			<code>readyTimeAvg</code>、<code>costAvg</code> 近似，节点上标了「近似」。
		</li>
		<li>
			HTML 下载、TLS 握手、CSS 解析、独立 DCL 在 SGM 里都没有字段：<code>connectTimeAvg</code>
			是连接合并口径，<code>domTimeAvg</code> 是“解析渲染”合并口径，这些缺口不补值。
		</li>
		<li>
			FCP / LCP / TTI / INP / CLS 来自 vitals，只在硬加载采集，与 page_metric 不是同一批加载；
			同一张链路里只表达先后，不跨口径比大小（例如 DCL 可能小于 FCP）。
		</li>
		<li>
			page_metric 各段独立统计、段间重叠：当前路由分段合计 {round(segSum)} ms，平均总耗时
			{round(agg.cost)} ms{segSum > agg.cost
				? `，分段多出 ${round(segSum - agg.cost)} ms，图上累计位置只示意先后，不能当严格瀑布拆解`
				: '，累计位置也只是示意'}。
		</li>
	</ul>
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
		margin-bottom: 12px;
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
	.chain {
		list-style: none;
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin: 0 0 10px;
		padding: 0;
		overflow: hidden;
	}
	.node {
		position: relative;
		flex: 1 1 132px;
		min-width: 132px;
		background: #0f1419;
		border: 1px solid var(--border);
		border-left-width: 3px;
		border-radius: 8px;
		padding: 8px 10px 7px;
		display: flex;
		flex-direction: column;
		gap: 1px;
	}
	.node:not(:last-child)::after {
		content: '→';
		position: absolute;
		right: -10px;
		top: 50%;
		transform: translateY(-50%);
		color: #4a5260;
		font-size: 11px;
		z-index: 1;
	}
	.idx {
		font-size: 10px;
		color: var(--muted);
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
	}
	.name {
		font-size: 12px;
		font-weight: 600;
		color: var(--fg);
	}
	.value {
		font-size: 13px;
		font-weight: 600;
		color: var(--accent);
		font-variant-numeric: tabular-nums;
	}
	.sub {
		font-size: 10px;
		color: var(--muted);
	}
	.node.start {
		border-left-color: #94a3b8;
	}
	.node.pm {
		border-left-color: #60a5fa;
	}
	.node.pm .value {
		color: #60a5fa;
	}
	.node.approx {
		border-left-color: #fbbf24;
		border-style: dashed;
	}
	.node.approx .value {
		color: #fbbf24;
	}
	.node.vitals {
		border-left-color: #c084fc;
	}
	.node.vitals .value {
		color: #c084fc;
	}
	.node.missing {
		border-left-color: #4a5260;
		background: repeating-linear-gradient(
			-45deg,
			#0f1419,
			#0f1419 6px,
			#141a21 6px,
			#141a21 12px
		);
	}
	.node.missing .value {
		color: var(--muted);
	}
	.node.ongoing {
		border-left-color: #34d399;
	}
	.node.ongoing .value {
		color: #34d399;
		font-size: 12px;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 14px;
		margin-bottom: 8px;
	}
	.lg {
		font-size: 11px;
		color: var(--muted);
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}
	.lg::before {
		content: '';
		width: 10px;
		height: 10px;
		border-radius: 2px;
		border-left: 3px solid;
		background: rgba(255, 255, 255, 0.04);
	}
	.lg.pm::before {
		border-left-color: #60a5fa;
	}
	.lg.approx::before {
		border-left-color: #fbbf24;
	}
	.lg.vitals::before {
		border-left-color: #c084fc;
	}
	.lg.missing::before {
		border-left-color: #4a5260;
	}
	.lg.ongoing::before {
		border-left-color: #34d399;
	}
	.chart-block {
		margin-top: 6px;
	}
	.empty-vitals {
		margin: 6px 0 0;
		padding: 14px 16px;
		border: 1px dashed var(--border);
		border-radius: 10px;
		font-size: 12px;
		color: var(--muted);
		line-height: 1.6;
	}
	.chain-notes {
		margin: 10px 0 0;
		padding-left: 18px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.chain-notes li {
		font-size: 11px;
		color: var(--muted);
		line-height: 1.65;
	}
	code {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 11px;
		color: var(--accent);
		background: rgba(77, 208, 225, 0.08);
		padding: 1px 4px;
		border-radius: 4px;
	}
	@media (max-width: 700px) {
		.node {
			flex: 1 1 46%;
			min-width: 46%;
		}
		.node:nth-child(2n)::after {
			display: none;
		}
	}
</style>
