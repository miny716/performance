<script lang="ts">
	import Chart from './Chart.svelte';
	import type { EChartsOption } from 'echarts';
	import raw231053 from '../../data/hotel/perf/jump-lcp-waterfall-20261122-231053.json';
	import raw151139 from '../../data/hotel/perf/jump-lcp-waterfall-20261122-151139.json';
	import raw232002 from '../../data/hotel/perf/jump-lcp-waterfall-20261121-232002.json';

	interface NavPhase { key: string; label: string; start: number; end: number; }
	interface Resource {
		kind: 'api' | 'static';
		name: string;
		page: 'jump' | 'list';
		start: number;
		end: number;
		cost: number;
		status: number;
		type: string;
		size: number;
	}
	interface Metric { name: string; value: number; at: number; }
	interface Phase4 { key: string; label: string; ms: number; share: number; }
	interface Data {
		meta: {
			label: string; date: string; time: string; userLabel: string; source: string;
			lcp: number; fcp: number; ttfb: number; loadEnd: number; navType: string; note: string;
		};
		navigation: NavPhase[];
		resources: Resource[];
		metrics: Metric[];
		phases4: Phase4[];
		phases4Detail: { label: string; ms: number }[];
		navRaw: Record<string, number>;
	}
	const LOGS: { key: string; label: string; data: Data }[] = [
		{ key: '231053', label: '11-22 23:10:53', data: raw231053 as Data },
		{ key: '151139', label: '11-22 15:11:39', data: raw151139 as Data },
		{ key: '232002', label: '11-21 23:20:02', data: raw232002 as Data }
	];
	let selectedKey = '231053';
	$: data = LOGS.find((l) => l.key === selectedKey)!.data;

	const C = {
		fg: '#e6e8eb', muted: '#8b939d', border: '#2a323d',
		nav: '#8b939d', api: '#60a5fa', script: '#f59e0b', css: '#34d399', img: '#c084fc', other: '#ef4444'
	};
	const PHASE_COLORS = ['#60a5fa', '#34d399', '#f59e0b', '#c084fc'];

	const num = (v: number | null | undefined) => (v == null ? '—' : Math.round(v).toLocaleString('en-US'));
	const ms = (v: number | null | undefined) => (v == null ? '—' : `${num(v)} ms`);

	function colorOf(r: Resource) {
		if (r.kind === 'api') return C.api;
		if (r.type === 'script') return C.script;
		if (r.type === 'css' || r.type === 'link') return C.css;
		if (r.type === 'img') return C.img;
		return C.other;
	}
	function shortName(name: string) {
		const parts = name.split('/').filter(Boolean);
		return parts.slice(-2).join('/');
	}

	type Row = { label: string; start: number; cost: number; kind: 'nav' | 'api' | 'static'; color: string; sub: string };
	$: navRows = data.navigation.map((n): Row => ({
		label: `▸ ${n.label}`,
		start: n.start,
		cost: Math.max(0, n.end - n.start),
		kind: 'nav',
		color: C.nav,
		sub: `${n.start}–${n.end}ms`
	}));
	$: resRows = data.resources.map((r): Row => ({
		label: `${r.page === 'list' ? 'L' : 'J'} ${shortName(r.name)}`,
		start: r.start,
		cost: Math.max(1, r.cost),
		kind: r.kind,
		color: colorOf(r),
		sub: `${r.start}–${r.end}ms · ${num(r.size)}B · ${r.status}`
	}));
	$: rows = [...navRows, ...resRows];
	$: chartHeight = `${Math.max(360, rows.length * 18 + 80)}px`;
	$: lcp = data.metrics.find((m) => m.name === 'LCP');
	$: fcp = data.metrics.find((m) => m.name === 'FCP');
	$: maxEnd = Math.max(...rows.map((r) => r.start + r.cost), 100);

	$: waterfallOption = {
		animation: false,
		title: {
			text: '中间页 /whotel/jump 单次访问瀑布（已脱敏）',
			subtext: `${data.meta.date} ${data.meta.time} · LCP ${ms(data.meta.lcp)} · FCP ${ms(data.meta.fcp)} · TTFB ${ms(data.meta.ttfb)} · 共 ${data.resources.length} 个资源`,
			left: 'center',
			textStyle: { color: C.fg, fontSize: 15, fontWeight: 600 },
			subtextStyle: { color: C.muted, fontSize: 12 }
		},
		tooltip: {
			trigger: 'axis',
			axisPointer: { type: 'shadow' },
			backgroundColor: '#0f1419',
			borderColor: C.border,
			borderWidth: 1,
			textStyle: { color: C.fg, fontSize: 12 },
			formatter: (params: any) => {
				const list = Array.isArray(params) ? params : [params];
				const p = list.find((x) => x.seriesName === '耗时') ?? list[0];
				const r = rows[p?.dataIndex ?? -1];
				if (!r) return '';
				return `<div style="font-weight:600;margin-bottom:4px">${r.label}</div><div>${r.sub}</div><div style="color:${C.muted}">耗时 ${num(r.cost)} ms · 类型 ${r.kind}</div>`;
			}
		},
		grid: { left: 168, right: 36, top: 84, bottom: 36 },
		xAxis: {
			type: 'value',
			name: 'ms（相对 originTime）',
			max: Math.ceil(maxEnd / 500) * 500,
			nameTextStyle: { color: C.muted },
			axisLabel: { color: C.muted, fontSize: 11 },
			splitLine: { lineStyle: { color: C.border } }
		},
		yAxis: {
			type: 'category',
			inverse: true,
			data: rows.map((r) => r.label),
			axisLabel: { color: C.muted, fontSize: 10, width: 156, overflow: 'truncate' },
			axisLine: { lineStyle: { color: C.border } },
			axisTick: { show: false }
		},
		series: [
			{
				name: '偏移',
				type: 'bar',
				stack: 'w',
				barMaxWidth: 12,
				itemStyle: { color: 'transparent' },
				emphasis: { disabled: true },
				silent: true,
				data: rows.map((r) => r.start),
				markLine: {
					symbol: 'none',
					label: { color: C.muted, fontSize: 10 },
					lineStyle: { type: 'dashed', width: 1 },
					data: [
						{ xAxis: data.meta.ttfb, label: { formatter: `TTFB ${num(data.meta.ttfb)}` }, lineStyle: { color: C.muted } },
						{ xAxis: fcp?.value ?? 0, label: { formatter: `FCP ${num(fcp?.value)}` }, lineStyle: { color: C.css } },
						{ xAxis: lcp?.value ?? 0, label: { formatter: `LCP ${num(lcp?.value)}` }, lineStyle: { color: C.other } }
					]
				}
			},
			{
				name: '耗时',
				type: 'bar',
				stack: 'w',
				barMaxWidth: 12,
				data: rows.map((r) => ({ value: r.cost, itemStyle: { color: r.color, borderRadius: [0, 3, 3, 0] } })),
				label: {
					show: true,
					position: 'right',
					color: C.muted,
					fontSize: 9,
					formatter: (p: any) => (p.value >= 80 ? `${num(p.value)}` : '')
				}
			}
		]
	} satisfies EChartsOption;

	$: phaseBar = data.phases4;
</script>

<div class="wrap">
	<div class="tab-row">
		<div class="range-switch" role="tablist" aria-label="日志切换">
			{#each LOGS as l (l.key)}
				<button
					role="tab"
					aria-selected={selectedKey === l.key}
					class:active={selectedKey === l.key}
					on:click={() => (selectedKey = l.key)}
				>{l.label} · LCP {num(l.data.meta.lcp)}ms</button>
			{/each}
		</div>
	</div>

	<div class="kpis">
		<div class="kpi"><span>LCP</span><strong>{ms(data.meta.lcp)}</strong><em>{data.meta.date} {data.meta.time}</em></div>
		<div class="kpi"><span>FCP</span><strong>{ms(data.meta.fcp)}</strong><em>首屏</em></div>
		<div class="kpi"><span>TTFB</span><strong>{ms(data.meta.ttfb)}</strong><em>HTML 首字节</em></div>
		<div class="kpi"><span>loadEventEnd</span><strong>{ms(data.meta.loadEnd)}</strong><em>jump 硬加载</em></div>
		<div class="kpi"><span>资源数</span><strong>{data.resources.length}</strong><em>API + 静态</em></div>
	</div>

	<div class="phase-card">
		<h3>四段式首屏耗时拆解（沿用「中间页进入列表首屏」口径）</h3>
		<div class="phase-bar">
			{#each phaseBar as p, i (p.key)}
				<div
					class="phase-seg"
					style={`width:${Math.max(0, p.share)}%;background:${PHASE_COLORS[i]}`}
					title={`${p.label} ${p.ms}ms (${p.share}%)`}
				>{#if p.share >= 9}<span>{p.share}%</span>{/if}</div>
			{/each}
		</div>
		<div class="phase-grid">
			{#each phaseBar as p, i (p.key)}
				<div class="phase-item">
					<span class="dot" style={`background:${PHASE_COLORS[i]}`}></span>
					<strong>{p.label}</strong>
					<em>{ms(p.ms)} · {p.share}%</em>
				</div>
			{/each}
		</div>
		<div class="api-detail">
			<span>③ 接口链明细：</span>
			{#each data.phases4Detail as d, i (d.label)}
				<code>{d.label} {num(d.ms)}ms</code>{#if i < data.phases4Detail.length - 1}<span>+</span>{/if}
			{/each}
		</div>
		<p class="phase-note">
			① 请求资源 = dns+connect+ssl+ttfb+trans+res；② = domTime；③ 接口链串行相加、并行组取最大；④ = LCP − ①②③（含 replace 后 route chunk、地图/定位、search 返回后建卡与图片渲染、未采集接口）。
			与页面原有「中间页进入列表首屏」同口径，是加性归因，不是严格逐帧时间线。
		</p>
	</div>

	<div class="chart-card">
		<Chart option={waterfallOption} height={chartHeight} />
	</div>

	<p class="note">
		<strong>口径：</strong>{data.meta.note} 数据源：{data.meta.source}。
		时间均为相对 <code>originTime</code> 的毫秒。J = jump 页资源，L = 列表页资源；颜色区分 API（蓝）/ JS（橙）/ CSS（绿）/ 图片（紫）。
		竖线为 TTFB、FCP、LCP 位置。
	</p>
</div>

<style>
	.wrap { margin-top: 4px; }
	.tab-row {
		display: flex;
		justify-content: flex-end;
		margin-bottom: 12px;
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
		border-radius: 10px;
		padding: 10px 12px;
	}
	.kpi span, .kpi em { display: block; font-size: 11px; font-style: normal; color: var(--muted); }
	.kpi strong { display: block; margin: 5px 0 3px; font-size: 18px; color: var(--fg); font-variant-numeric: tabular-nums; }
	.phase-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 12px 14px;
		margin-bottom: 12px;
	}
	.phase-card h3 { margin: 0 0 10px; font-size: 14px; color: var(--fg); font-weight: 600; }
	.phase-bar { display: flex; width: 100%; height: 26px; border-radius: 6px; overflow: hidden; background: rgba(255,255,255,0.03); }
	.phase-seg { display: flex; align-items: center; justify-content: center; color: #0b0f14; font-size: 11px; font-weight: 700; white-space: nowrap; }
	.phase-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 10px; }
	.phase-item { border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; }
	.phase-item .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 6px; }
	.phase-item strong { color: var(--fg); font-size: 12px; font-weight: 600; }
	.phase-item em { display: block; margin-top: 4px; font-size: 11px; font-style: normal; color: var(--muted); }
	.api-detail { margin-top: 10px; font-size: 11px; color: var(--muted); line-height: 1.9; }
	.api-detail code { color: var(--fg); background: rgba(96,165,250,0.08); padding: 1px 5px; border-radius: 4px; margin: 0 2px; }
	.phase-note { margin: 10px 0 0; font-size: 11px; line-height: 1.7; color: var(--muted); }
	.chart-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 12px;
		max-height: 640px;
		overflow-y: auto;
	}
	.note { font-size: 12px; color: var(--muted); line-height: 1.7; margin: 10px 0 0; }
	.note code { color: var(--fg); }
	@media (max-width: 900px) {
		.kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
		.phase-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	}
</style>
