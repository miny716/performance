<script lang="ts">
	import Chart from './Chart.svelte';
	import type { EChartsOption } from 'echarts';
	import { LCP_SERIES } from '$lib/data/hotel-perf-window';
	import distRaw from '../../data/hotel/perf/jump-lcp-tp95-distribution-500ms.json';

	interface DistributionBin {
		from: number;
		to: number | null;
		label: string;
		preCount: number;
		preShare: number;
		postCount: number;
		postShare: number;
	}
	interface Comparison {
		id: string;
		label: string;
		gray: string;
		full: string;
		pre: string;
		post: string;
		preCount: number;
		postCount: number;
		bins: DistributionBin[];
	}
	interface DistributionData {
		meta: {
			binMs: number;
			overflowMs: number;
			rule: string;
			source: string;
		};
		comparisons: Comparison[];
	}

	type Stage = '灰度' | '全量';
	type Action = { stage: Stage; text: string };

	// 分布图参考意义有限，默认隐藏；数据与实现保留，需要时改回 true。
	const SHOW_DISTRIBUTION = false;

	const ACTIONS: Record<string, Action> = {
		'2026-10-26': {
			stage: '灰度',
			text: '移除 1 个串行接口：华住等平台会员绑定态/标签串行改并行；企业信息接口、列表每页条数配置接口存缓存'
		},
		'2026-10-27': {
			stage: '全量',
			text: '移除 1 个串行接口：华住等平台会员绑定态/标签串行改并行；企业信息接口、列表每页条数配置接口存缓存'
		},
		'2026-10-29': {
			stage: '灰度',
			text: '10.27 接口合并：2 个串行接口 + 5 个并行接口'
		},
		'2026-10-30': {
			stage: '全量',
			text: '10.27 接口合并：2 个串行接口 + 5 个并行接口'
		},
		'2026-11-12': {
			stage: '灰度',
			text: '① 登录态复用：节省一次 jwt 调用；② 地图懒初始化：首次进列表页不加载地图模块资源，纠正 LCP 元素；③ 定位并行'
		},
		'2026-11-13': {
			stage: '全量',
			text: '① 登录态复用：节省一次 jwt 调用；② 地图懒初始化：首次进列表页不加载地图模块资源，纠正 LCP 元素；③ 定位并行'
		},
		'2026-11-14': { stage: '灰度', text: 'search 接口预取' },
		'2026-11-15': { stage: '全量', text: 'search 接口预取' },
		'2026-11-18': { stage: '灰度', text: '接口耗时分场景埋点' },
		'2026-11-19': { stage: '全量', text: '接口耗时分场景埋点' }
	};

	const jump = LCP_SERIES.find((page) => page.key === 'jump');
	if (!jump) throw new Error('缺少中间页 LCP 序列');
	const days = jump.days;
	const dist = distRaw as DistributionData;
	const C = {
		fg: '#e6e8eb',
		muted: '#8b939d',
		border: '#2a323d',
		pre: '#f59e0b',
		post: '#60a5fa'
	};

	const ms = (value: number | null | undefined) =>
		value == null ? '—' : `${Math.round(value).toLocaleString('en-US')} ms`;
	const num = (value: number) => value.toLocaleString('en-US');
	const shortDate = (date: string) => date.slice(5);
	const WEEK = '日一二三四五六';
	const weekdayOf = (date: string) => {
		const [y, m, d] = date.split('-').map(Number);
		return `周${WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}`;
	};

	type MetricKey = 'tp95' | 'lcp';
	interface Model {
		intercept: number;
		slope: number;
		r2: number;
		medianX: number;
	}

	function fitLogSampleModel(rows: typeof days, key: MetricKey): Model {
		const valid = rows.filter(
			(day) => day.samples != null && day.samples > 0 && day[key] != null
		);
		const xs = valid.map((day) => Math.log(day.samples as number));
		const ys = valid.map((day) => day[key] as number);
		const n = xs.length;
		const mx = xs.reduce((sum, x) => sum + x, 0) / n;
		const my = ys.reduce((sum, y) => sum + y, 0) / n;
		let sxx = 0;
		let sxy = 0;
		let syy = 0;
		for (let i = 0; i < n; i++) {
			const dx = xs[i] - mx;
			const dy = ys[i] - my;
			sxx += dx * dx;
			sxy += dx * dy;
			syy += dy * dy;
		}
		const slope = sxy / sxx;
		const intercept = my - slope * mx;
		const sse = ys.reduce((sum, y, i) => sum + (y - (intercept + slope * xs[i])) ** 2, 0);
		return {
			intercept,
			slope,
			r2: syy ? 1 - sse / syy : 0,
			medianX: [...xs].sort((a, b) => a - b)[Math.floor(n / 2)]
		};
	}

	function adjusted(value: number, samples: number, model: Model): number {
		return value - model.slope * Math.log(samples) + model.slope * model.medianX;
	}

	const MODEL_DAYS = days.filter((day) => !ACTIONS[day.date]);
	const TP95_MODEL = fitLogSampleModel(MODEL_DAYS, 'tp95');
	const MEAN_MODEL = fitLogSampleModel(MODEL_DAYS, 'lcp');
	const COMPARISONS = [
		{ id: 'opt-1026', label: '10.26-10.27 串行接口优化', pre: '2026-10-21', post: '2026-10-28' },
		{ id: 'opt-1027-merge', label: '10.29-10.30 接口合并', pre: '2026-10-24', post: '2026-10-31' },
		{ id: 'opt-1112', label: '11.12-11.13 登录态复用 / 地图懒初始化 / 定位并行', pre: '2026-11-07', post: '2026-11-14' },
		{ id: 'opt-1114', label: '11.14-11.15 search 接口预取', pre: '2026-11-09', post: '2026-11-16' }
	];
	const dayByDate = new Map(days.map((day) => [day.date, day]));
	$: benefits = COMPARISONS.map((item) => {
		const before = dayByDate.get(item.pre);
		const after = dayByDate.get(item.post);
		if (!before || !after || before.samples == null || after.samples == null) return null;
		const tp95Raw = before.tp95 != null && after.tp95 != null ? before.tp95 - after.tp95 : null;
		const meanRaw = before.lcp != null && after.lcp != null ? before.lcp - after.lcp : null;
		const tp95Adjusted =
			before.tp95 != null && after.tp95 != null
				? adjusted(before.tp95, before.samples, TP95_MODEL) -
					adjusted(after.tp95, after.samples, TP95_MODEL)
				: null;
		const meanAdjusted =
			before.lcp != null && after.lcp != null
				? adjusted(before.lcp, before.samples, MEAN_MODEL) -
					adjusted(after.lcp, after.samples, MEAN_MODEL)
				: null;
		return { ...item, before, after, tp95Raw, meanRaw, tp95Adjusted, meanAdjusted };
	}).filter((row): row is NonNullable<typeof row> => row != null);
	const signedMs = (value: number | null) =>
		value == null ? '—' : `${value > 0 ? '+' : ''}${Math.round(value).toLocaleString('en-US')} ms`;

	let selectedId = dist.comparisons[0]?.id ?? '';
	$: current = dist.comparisons.find((item) => item.id === selectedId) ?? dist.comparisons[0];
	$: option = current ? buildOption(current) : {};

	function cumulativeShares(bins: DistributionBin[], key: 'preShare' | 'postShare'): number[] {
		let total = 0;
		return bins.map((bin) => {
			total += bin[key];
			return +total.toFixed(3);
		});
	}

	function buildOption(item: Comparison): EChartsOption {
		const preCumulative = cumulativeShares(item.bins, 'preShare');
		const postCumulative = cumulativeShares(item.bins, 'postShare');
		return {
			title: {
				text: item.label,
				subtext: `灰度前 ${shortDate(item.pre)} n=${num(item.preCount)}  ·  全量后 ${shortDate(item.post)} n=${num(item.postCount)}  ·  分钟 TP95 / 500ms`,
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
					const bin: DistributionBin | undefined = item.bins[rows[0]?.dataIndex ?? -1];
					if (!bin) return '';
					return [
						`<div style="font-weight:600;margin-bottom:5px">TP95 ${bin.label}</div>`,
						`<div style="color:${C.pre}">灰度前 ${shortDate(item.pre)}：${bin.preShare.toFixed(2)}%（${num(bin.preCount)} 分钟）</div>`,
						`<div style="color:${C.post}">全量后 ${shortDate(item.post)}：${bin.postShare.toFixed(2)}%（${num(bin.postCount)} 分钟）</div>`,
						`<div style="color:${C.pre};margin-top:4px">累计：灰度前 ${preCumulative[rows[0]?.dataIndex ?? 0].toFixed(2)}% · 全量后 ${postCumulative[rows[0]?.dataIndex ?? 0].toFixed(2)}%</div>`
					].join('');
				}
			},
			legend: {
				top: 56,
				textStyle: { color: C.muted, fontSize: 11 },
				data: [
					`灰度前 ${shortDate(item.pre)}`,
					`全量后 ${shortDate(item.post)}`,
					`灰度前累计`,
					`全量后累计`
				]
			},
			grid: { left: 58, right: 60, top: 104, bottom: 72 },
			xAxis: {
				type: 'category',
				data: item.bins.map((bin) => bin.label),
				axisLine: { lineStyle: { color: C.border } },
				axisTick: { show: false },
				axisLabel: { color: C.muted, fontSize: 9, interval: 3, rotate: 42 }
			},
			yAxis: [
				{
					type: 'value',
					name: '分钟占比 (%)',
					nameTextStyle: { color: C.muted },
					axisLabel: { color: C.muted, fontSize: 11, formatter: '{value}%' },
					splitLine: { lineStyle: { color: C.border } }
				},
				{
					type: 'value',
					name: '累计占比 (%)',
					min: 0,
					max: 100,
					nameTextStyle: { color: C.muted },
					axisLabel: { color: C.muted, fontSize: 11, formatter: '{value}%' },
					splitLine: { show: false }
				}
			],
			series: [
				{
					type: 'line',
					name: `灰度前 ${shortDate(item.pre)}`,
					symbolSize: 4,
					lineStyle: { color: C.pre, width: 2 },
					itemStyle: { color: C.pre },
					areaStyle: { color: 'rgba(245, 158, 11, 0.10)' },
					data: item.bins.map((bin) => bin.preShare)
				},
				{
					type: 'line',
					name: `全量后 ${shortDate(item.post)}`,
					symbolSize: 4,
					lineStyle: { color: C.post, width: 2 },
					itemStyle: { color: C.post },
					areaStyle: { color: 'rgba(96, 165, 250, 0.10)' },
					data: item.bins.map((bin) => bin.postShare)
				},
				{
					type: 'line',
					name: '灰度前累计',
					yAxisIndex: 1,
					symbol: 'none',
					lineStyle: { color: C.pre, width: 1.5, type: 'dashed' },
					itemStyle: { color: C.pre },
					data: preCumulative
				},
				{
					type: 'line',
					name: '全量后累计',
					yAxisIndex: 1,
					symbol: 'none',
					lineStyle: { color: C.post, width: 1.5, type: 'dashed' },
					itemStyle: { color: C.post },
					data: postCumulative
				}
			]
		};
	}
</script>

<div class="table-card">
	<div class="scroll">
		<table>
			<thead>
				<tr>
					<th>日期</th>
					<th class="num">LCP 样本量</th>
					<th class="num">LCP TP95</th>
					<th class="num">LCP 平均值</th>
					<th>阶段</th>
					<th>优化动作</th>
				</tr>
			</thead>
			<tbody>
				{#each days as day, i (`${day.date}-${i}`)}
					{@const action = ACTIONS[day.date]}
					<tr class:action={!!action}>
						<th scope="row">{shortDate(day.date)} <span class="weekday">{weekdayOf(day.date)}</span></th>
						<td class="num">{day.samples == null ? '—' : num(day.samples)}</td>
						<td class="num">{ms(day.tp95)}</td>
						<td class="num">{ms(day.lcp)}</td>
						<td>
							{#if action}
								<span class:gray={action.stage === '灰度'} class:full={action.stage === '全量'}>
									{action.stage}
								</span>
							{/if}
						</td>
						<td class="action-text">{action?.text ?? ''}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>
<p class="table-note">
	LCP TP95 与平均值直接复用上方「各页面 LCP 每日 TP95」的 SGM vitals 日桶，不重新拉取；没有优化动作的日期，阶段与动作留空。
</p>

{#if benefits.length}
	<div class="benefit-block">
		<h3>样本量校正收益</h3>
		<p class="benefit-desc">
			用 {MODEL_DAYS.length} 个无优化动作日期拟合 <code>指标 = a + b·ln(LCP 样本量)</code>，将每天指标校正到中位样本量后，
			按“全量后一天 vs 上周同周几”配对计算收益。正数表示优化后更优，负数表示校正后仍变差。
		</p>
		<div class="benefit-scroll">
			<table class="benefit-table">
				<thead>
					<tr>
						<th>优化动作</th>
						<th>对比日期（全量后一天 / 上周同周几）</th>
						<th class="num">样本量（前 → 后）</th>
						<th class="num">TP95 原始收益</th>
						<th class="num">TP95 校正收益</th>
						<th class="num">均值原始收益</th>
						<th class="num">均值校正收益</th>
					</tr>
				</thead>
				<tbody>
					{#each benefits as row (row.id)}
						<tr>
							<th scope="row">{row.label}</th>
							<td>{shortDate(row.pre)} {weekdayOf(row.pre)} → {shortDate(row.post)} {weekdayOf(row.post)}</td>
							<td class="num">{num(row.before.samples ?? 0)} → {num(row.after.samples ?? 0)}</td>
							<td class="num" class:gain={(row.tp95Raw ?? 0) > 0} class:loss={(row.tp95Raw ?? 0) < 0}>{signedMs(row.tp95Raw)}</td>
							<td class="num strong" class:gain={(row.tp95Adjusted ?? 0) > 0} class:loss={(row.tp95Adjusted ?? 0) < 0}>{signedMs(row.tp95Adjusted)}</td>
							<td class="num" class:gain={(row.meanRaw ?? 0) > 0} class:loss={(row.meanRaw ?? 0) < 0}>{signedMs(row.meanRaw)}</td>
							<td class="num strong" class:gain={(row.meanAdjusted ?? 0) > 0} class:loss={(row.meanAdjusted ?? 0) < 0}>{signedMs(row.meanAdjusted)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<p class="benefit-note">
			模型系数：TP95 每增加 1 个 <code>ln(样本量)</code> 变化 {Math.round(TP95_MODEL.slope)} ms（R² {TP95_MODEL.r2.toFixed(2)}）；
			均值变化 {Math.round(MEAN_MODEL.slope)} ms（R² {MEAN_MODEL.r2.toFixed(2)}）。
			TP95 与样本量关系明显；均值受样本量影响较弱，但仍按同一方法校正。回归样本已排除灰度/全量动作日期，避免把优化效果误算成样本量效应。全量后一天与上周同周几配对，已消除星期效应；但仍会受发布次日流量结构影响，收益值用于看方向和量级。
		</p>
	</div>
{/if}

{#if SHOW_DISTRIBUTION}
<div class="dist-block">
	<h3>优化前后 LCP TP95 分布对比 · 500ms</h3>
	<p class="dist-desc">
		每个点是一个分钟的 <code>lcpTP.TP95</code>；按 500ms 分桶统计分钟占比，对比“灰度前一天”和“全量后一天”。
		实线为各区间占比，虚线为累计占比（右轴）；末尾 <code>≥20s</code> 为溢出桶。
	</p>
	<div class="switches" role="tablist" aria-label="选择优化动作">
		{#each dist.comparisons as item (item.id)}
			<button
				role="tab"
				aria-selected={selectedId === item.id}
				class:active={selectedId === item.id}
				on:click={() => (selectedId = item.id)}
			>
				{item.label}
			</button>
		{/each}
	</div>
	{#if current}
		<div class="chart-card">
			<Chart {option} height="430px" />
		</div>
		<div class="pair-kpis">
			<span>灰度前 <strong>{current.pre.slice(5)}</strong> · n={num(current.preCount)}</span>
			<span>全量后 <strong>{current.post.slice(5)}</strong> · n={num(current.postCount)}</span>
		</div>
	{/if}
	<p class="dist-note">
		数据来自 SGM <code>vitals_metric duration=60</code> 的 2.5 小时分块真分钟桶；每个窗口独立重查验证。
		SGM 缺失分钟不补点、不插值，因此每天的 n 为当天实际有效分钟数。
	</p>
</div>

{/if}

<style>
	.table-card,
	.chart-card {
		border: 1px solid var(--border);
		border-radius: 12px;
		background: var(--card);
		overflow: hidden;
	}
	.scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
	}
	th,
	td {
		padding: 9px 12px;
		border-bottom: 1px solid var(--border);
		text-align: left;
		vertical-align: top;
	}
	thead th {
		position: sticky;
		top: 0;
		z-index: 1;
		color: var(--muted);
		font-size: 11px;
		font-weight: 500;
		background: #111820;
		white-space: nowrap;
	}
	tbody tr:last-child th,
	tbody tr:last-child td {
		border-bottom: 0;
	}
	tbody th {
		color: var(--fg);
		font-weight: 600;
		white-space: nowrap;
	}
	.weekday {
		margin-left: 4px;
		font-size: 10px;
		font-weight: 400;
		color: var(--muted);
	}
	tbody tr.action {
		background: rgba(77, 208, 225, 0.045);
	}
	.num {
		text-align: right;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	td span {
		display: inline-block;
		padding: 2px 8px;
		border-radius: 999px;
		font-size: 10px;
		white-space: nowrap;
	}
	td .gray {
		color: #fbbf24;
		background: rgba(251, 191, 36, 0.12);
	}
	td .full {
		color: #34d399;
		background: rgba(52, 211, 153, 0.12);
	}
	.action-text {
		min-width: 360px;
		max-width: 720px;
		color: var(--muted);
		line-height: 1.6;
	}
	.table-note,
	.dist-note {
		margin: 10px 0 0;
		font-size: 11px;
		line-height: 1.7;
		color: var(--muted);
	}
	.benefit-block {
		margin-top: 24px;
	}
	.benefit-block h3 {
		margin: 0 0 5px;
		font-size: 15px;
		font-weight: 600;
		color: var(--fg);
	}
	.benefit-desc,
	.benefit-note {
		margin: 0 0 10px;
		font-size: 12px;
		line-height: 1.7;
		color: var(--muted);
	}
	.benefit-desc code,
	.benefit-note code {
		color: var(--accent);
	}
	.benefit-scroll {
		overflow-x: auto;
	}
	.benefit-table {
		font-size: 11px;
	}
	.benefit-table th,
	.benefit-table td {
		padding: 9px 10px;
	}
	.benefit-table tbody th {
		min-width: 260px;
		white-space: normal;
		line-height: 1.5;
	}
	.benefit-table .strong {
		font-weight: 700;
	}
	.benefit-table .gain {
		color: #34d399;
	}
	.benefit-table .loss {
		color: #f87171;
	}
	.benefit-note {
		margin-top: 9px;
		margin-bottom: 0;
	}
	.dist-block {
		margin-top: 24px;
	}
	.dist-block h3 {
		margin: 0 0 5px;
		font-size: 15px;
		font-weight: 600;
		color: var(--fg);
	}
	.dist-desc {
		margin: 0 0 10px;
		font-size: 12px;
		line-height: 1.65;
		color: var(--muted);
	}
	.dist-desc code,
	.dist-note code {
		color: var(--accent);
	}
	.switches {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-bottom: 10px;
	}
	.switches button {
		padding: 5px 10px;
		border: 1px solid var(--border);
		border-radius: 7px;
		background: transparent;
		color: var(--muted);
		font: inherit;
		font-size: 11px;
		cursor: pointer;
	}
	.switches button:hover,
	.switches button.active {
		color: var(--accent);
		border-color: rgba(77, 208, 225, 0.45);
		background: rgba(77, 208, 225, 0.10);
	}
	.pair-kpis {
		display: flex;
		flex-wrap: wrap;
		gap: 18px;
		margin-top: 6px;
		font-size: 11px;
		color: var(--muted);
	}
	.pair-kpis strong {
		color: var(--fg);
	}
</style>
