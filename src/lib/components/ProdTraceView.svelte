<script lang="ts">
	import type { ProdTraceData } from '$lib/data/hotel-jump-list-trace-types';

	// 纯展示组件：数值与文案全部由 data 提供，一次现场采样渲染一份。
	export let data: ProdTraceData;

	const pct = (ms: number) => (ms / data.scale) * 100;
	const span = (p: { from: number; to: number }) => p.to - p.from;
	const segWidth = (p: { from: number; to: number }, total: number) => (span(p) / total) * 100;
	const barW = (from: number, to: number) => Math.max(pct(to) - pct(from), 0.15);
	const barInside = (from: number, to: number) => pct(to) - pct(from) >= 16;
	// 值标签按 10px 字号的宽度估算：中文 10px、其余 6px
	const textPx = (s: string) =>
		[...s].reduce((w, ch) => w + (/[\u2e80-\u9fff\uff00-\uffef]/.test(ch) ? 10 : 6), 0);
	let trackW = 0;
	// 条内放得下就放条内；否则放条尾右侧，右侧出界就改放条左侧，左侧也放不下就贴住右边界
	const valPos = (from: number, to: number, value: string, w: number) => {
		const tail = Math.min(pct(to) + 0.6, 87);
		if (barInside(from, to)) return { before: false, left: `${pct(from) + 1}%` };
		if (w === 0) return { before: pct(from) > 72, left: `${pct(from) > 72 ? pct(from) : tail}%` };
		const tw = textPx(value);
		if ((tail / 100) * w + tw <= w - 2) return { before: false, left: `${tail}%` };
		if ((pct(from) / 100) * w - 6 >= tw) return { before: true, left: `${pct(from)}%` };
		return { before: false, left: `${Math.max(w - tw - 2, 0).toFixed(1)}px` };
	};
	// 轴上方标记的标签：按估计宽度判断居中 / 贴右 / 贴左，避免右侧出界
	const tagShift = (ms: number, label: string, w: number) => {
		if (w === 0) return pct(ms) > 90 ? 'translateX(-100%)' : 'translateX(-50%)';
		const x = (pct(ms) / 100) * w;
		const half = (textPx(label) + 8) / 2;
		if (x + half > w - 1) return 'translateX(-100%)';
		if (x - half < 1) return 'translateX(0)';
		return 'translateX(-50%)';
	};
	// 标记点的值标签：优先放左侧，左侧放不下就放右侧并贴住右边界
	const markLeft = (ms: number, value: string, tw: number) => {
		if (tw === 0) return `${pct(ms)}%`;
		const x = (pct(ms) / 100) * tw;
		const w = textPx(value);
		if (x - 6 >= w) return `${(x - 6 - w).toFixed(1)}px`;
		return `${Math.max(Math.min(x + 6, tw - w - 2), 0).toFixed(1)}px`;
	};

	const kindClass: Record<string, string> = {
		doc: 'k-doc',
		res: 'k-res',
		api: 'k-api',
		map: 'k-map',
		gate: 'k-gate',
		critical: 'k-critical',
		mark: 'k-mark'
	};

	const priorityClass = { P0: 'p0', P1: 'p1', P2: 'p2' } as const;
	const stageClass: Record<ProdTraceData['chain']['rows'][number]['stage'], string> = {
		'LCP 前': 'pre',
		'跨 LCP': 'mid',
		'LCP 后': 'post',
		'FCP 前': 'pre',
		'跨 FCP': 'mid',
		'FCP 后': 'post',
		关键路径: 'mid',
		收尾: 'post'
	};

	$: paintTag = data.lcp.tag ?? 'LCP';

	// 没采到 LCP 时用最后一段预算的终点作总长（数据里本身就是 TTI / 列表可用）
	$: lcpTotal =
		data.lcp.ms ?? (data.lcpPhases.length ? data.lcpPhases[data.lcpPhases.length - 1].to : 0);
	$: tailTotal = data.tailPhases.length ? data.tailPhases[data.tailPhases.length - 1].to - lcpTotal : 0;
	$: lcpBudget = data.lcpPhases.map((p) => ({ ...p, ms: span(p), width: segWidth(p, lcpTotal) }));
	$: tailBudget = data.tailPhases.map((p) => ({ ...p, ms: span(p), width: segWidth(p, tailTotal) }));

	const diffClass = (d: string) => (d.startsWith('+') ? 'bad' : d.startsWith('−') ? 'good' : 'flat');
</script>

<div class="pt">
	<p class="meta">
		<span>{data.meta.label}</span>
		<span>{data.meta.env}</span>
		<span>{data.meta.device}</span>
		<span>{data.meta.throttle}</span>
		<span>{data.meta.sampling}</span>
		<span>{data.meta.source}</span>
	</p>

	<div class="kpis">
		{#each data.vitals as v (v.label)}
			<div class="kpi" class:hot={v.hot}>
				<span class="kpi-label">{v.label}</span>
				<span class="kpi-value">{v.value}<em>{v.unit}</em></span>
			</div>
		{/each}
	</div>

	{#if data.vitalsNote}
		<p class="vitals-note">{data.vitalsNote}</p>
	{/if}

	<div class="lcp-card" class:missing={data.lcp.ms === null}>
		<div class="lcp-head">
			<span class="tag">{paintTag}</span>
			<strong>{data.lcp.ms === null ? '未采到' : `${data.lcp.ms}ms`}</strong>
			<span class="lcp-kind">{data.lcp.kind}</span>
			{#if data.lcp.ms === null}
				<span class="no-dpa">无 LCP 信标</span>
			{:else if !data.lcp.dpaFound}
				<span class="no-dpa">无 dpa</span>
			{/if}
		</div>
		<p class="lcp-line"><b>位置</b>{data.lcp.position}</p>
		<p class="lcp-line"><b>时间对齐</b>{data.lcp.evidence}</p>
		<p class="lcp-line"><b>限制</b>{data.lcp.noSelector}</p>
	</div>

	<h3 class="section-title">{data.lcpSection.title}</h3>
	<p class="lead">{data.lcpSection.lead}</p>

	<div class="budget-head">
		<h3>{data.lcpSection.budgetTitle}</h3>
		<span>{data.lcpSection.budgetBadge}</span>
	</div>
	<div class="budget">
		{#each lcpBudget as p (p.key)}
			<div
				class="budget-seg"
				style="width:{p.width}%;background:{p.color}"
				title="{p.label} {Math.round(p.ms)}ms：{p.detail}"
			>
				{#if p.width >= 7}<span>{p.label} {Math.round(p.ms)}</span>{/if}
			</div>
		{/each}
	</div>
	<p class="budget-note">{data.lcpSection.budgetNote}</p>

	<div class="budget-head">
		<h3>{data.lcpSection.tailTitle}</h3>
		<span>{data.lcpSection.tailBadge}</span>
	</div>
	<div class="budget dark">
		{#each tailBudget as p (p.key)}
			<div
				class="budget-seg"
				style="width:{p.width}%;background:{p.color}"
				title="{p.label} {Math.round(p.ms)}ms：{p.detail}"
			>
				{#if p.width >= 7}<span>{p.label} {Math.round(p.ms)}</span>{/if}
			</div>
		{/each}
	</div>
	<p class="budget-note">{data.lcpSection.tailNote}</p>

	<div class="chart">
		<div class="scale">
			{#each data.ticks as t (t)}
				<span class="tick" style="left:{pct(t)}%">{t === 0 ? '0' : `${t / 1000}s`}</span>
			{/each}
		</div>
		<div class="rows" bind:clientWidth={trackW}>
			{#each data.rows as r (r.label + r.from)}
				{@const vp = valPos(r.from, r.to, r.value, trackW)}
				<div class="row">
					<span class="row-label" title={r.label}>{r.label}</span>
					<div class="track">
						{#if r.kind === 'mark'}
							<span
								class="dot {kindClass[r.kind]}"
								style="left:{pct(r.from)}%"
								title="{r.label}：{r.value}"
							></span>
						{:else}
							<span
								class="bar {kindClass[r.kind]}"
								class:hollow={!!r.hollow}
								style="left:{pct(r.from)}%;width:{barW(r.from, r.to)}%"
								title="{r.label}：{r.from}–{r.to}ms"
							></span>
						{/if}
						{#if r.kind === 'mark'}
							<span class="val" style="left:{markLeft(r.from, r.value, trackW)}">{r.value}</span>
						{:else}
							<span
								class="val"
								class:inside={barInside(r.from, r.to)}
								class:before={vp.before}
								style="left:{vp.left}">{r.value}</span
							>
						{/if}
					</div>
				</div>
			{/each}
			<div class="overlay">
				{#each data.marks as m (m.label)}
					<span class="vline {m.cls}" style="left:{pct(m.ms)}%"></span>
					<span class="vtag {m.cls}" style="left:{pct(m.ms)}%;transform:{tagShift(m.ms, m.label, trackW)}">{m.label}</span>
				{/each}
			</div>
		</div>
	</div>

	<div class="legend">
		<span><i style="background:#94a3b8"></i>导航</span>
		<span><i style="background:#38bdf8"></i>静态资源</span>
		<span><i style="background:#a78bfa"></i>业务接口</span>
		<span><i style="background:#fbbf24"></i>地图 SDK / 定位</span>
		<span><i style="background:#fb7185"></i>鉴权闸门</span>
		<span><i style="background:#ef4444"></i>关键路径</span>
		<span><i style="background:#22c55e"></i>{paintTag} / 绘制</span>
		<span><i class="hollow-i"></i>并行 / 缓存命中</span>
	</div>

	<h3 class="section-title">{data.compare.title}</h3>
	<div class="delta-wrap">
		<table class="delta">
			<thead>
				<tr>
					<th>{data.compare.columns[0]}</th>
					<th>{data.compare.columns[1]}</th>
					<th>{data.compare.columns[2]}</th>
					<th>{data.compare.columns[3]}</th>
				</tr>
			</thead>
			<tbody>
				{#each data.compare.rows as d (d.label)}
					<tr>
						<td class="strong">{d.label}</td>
						<td class="num">{d.pre}</td>
						<td class="num">{d.prod}</td>
						<td class="num diff {diffClass(d.diff)}">{d.diff}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<p class="note">{data.compare.note}</p>

	<h3 class="section-title">{data.chain.title}</h3>
	<div class="table-wrap">
		<table>
			<thead>
				<tr>
					<th>段落</th>
					<th>步骤</th>
					<th>时间</th>
					<th>耗时</th>
					<th>阻塞了什么</th>
				</tr>
			</thead>
			<tbody>
				{#each data.chain.rows as c (c.step)}
					<tr>
						<td><span class="stage {stageClass[c.stage]}">{c.stage}</span></td>
						<td class="strong">{c.step}</td>
						<td class="num">{c.window}</td>
						<td class="num">{c.ms}</td>
						<td>{c.blocks}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	<h3 class="section-title">{data.actions.title}</h3>
	<div class="table-wrap">
		<table>
			<thead>
				<tr>
					<th>优先级</th>
					<th>动作</th>
					<th>期望收益</th>
					<th>涉及接口（域名 + path）</th>
				</tr>
			</thead>
			<tbody>
				{#each data.actions.rows as a (a.title)}
					<tr>
						<td><span class="badge {priorityClass[a.priority]}">{a.priority}</span></td>
						<td>
							<strong>{a.title}</strong>
							<span class="action-detail">{a.detail}</span>
						</td>
						<td class="gain">{a.gain}</td>
						<td>
							{#each a.apis as api (api)}
								<code class="api-path">{api}</code>
							{/each}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	<p class="caliber">{data.caliber}</p>
</div>

<style>
	.pt {
		font-size: 13px;
		color: var(--fg);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 14px;
		margin: 0 0 14px;
		font-size: 12px;
		color: var(--muted);
	}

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
		gap: 4px;
	}
	.kpi.hot {
		border-color: rgba(239, 68, 68, 0.55);
		background: rgba(239, 68, 68, 0.08);
	}
	.kpi-label {
		font-size: 11px;
		color: var(--muted);
	}
	.kpi-value {
		font-size: 20px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		line-height: 1.1;
	}
	.kpi-value em {
		font-style: normal;
		font-size: 11px;
		font-weight: 400;
		color: var(--muted);
		margin-left: 3px;
	}
	.kpi.hot .kpi-value {
		color: #f87171;
	}

	.vitals-note {
		margin: -4px 0 16px;
		font-size: 11.5px;
		line-height: 1.7;
		color: #fb923c;
		background: rgba(251, 146, 60, 0.08);
		border: 1px solid rgba(251, 146, 60, 0.25);
		border-radius: 8px;
		padding: 8px 10px;
	}

	.lcp-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-left: 3px solid #22c55e;
		border-radius: 10px;
		padding: 12px 14px;
		margin-bottom: 18px;
	}
	.lcp-card.missing {
		border-left-color: #fb923c;
	}
	.lcp-card.missing .lcp-head strong {
		color: #fb923c;
		font-size: 15px;
	}
	.lcp-head {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 8px 12px;
		margin-bottom: 8px;
	}
	.lcp-head strong {
		font-size: 18px;
		font-variant-numeric: tabular-nums;
		color: #4ade80;
	}
	.tag {
		font-size: 11px;
		padding: 2px 7px;
		border-radius: 999px;
		background: rgba(34, 197, 94, 0.14);
		color: #4ade80;
	}
	.lcp-kind {
		font-size: 12px;
		color: var(--muted);
	}
	.no-dpa {
		font-size: 10.5px;
		padding: 1px 6px;
		border-radius: 4px;
		background: rgba(251, 146, 60, 0.16);
		color: #fb923c;
	}
	.lcp-line {
		margin: 8px 0 0;
		font-size: 12.5px;
		line-height: 1.65;
		color: #c7ccd4;
	}
	.lcp-line b {
		display: inline-block;
		min-width: 62px;
		color: var(--muted);
		font-weight: 500;
	}

	.lead {
		margin: 0 0 14px;
		font-size: 12.5px;
		line-height: 1.7;
		color: #c7ccd4;
	}

	.budget-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 8px;
	}
	.budget-head h3,
	.section-title {
		font-size: 13.5px;
		font-weight: 600;
		margin: 0;
	}
	.budget-head span {
		font-size: 11.5px;
		color: var(--muted);
	}
	.budget {
		display: flex;
		height: 28px;
		border-radius: 7px;
		overflow: hidden;
		margin-bottom: 6px;
	}
	.budget.dark .budget-seg {
		color: #0f1419;
	}
	.budget-seg {
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 10.5px;
		color: #0f1419;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
	}
	.budget-note {
		margin: 0 0 20px;
		font-size: 11.5px;
		color: var(--muted);
	}

	.chart {
		position: relative;
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 10px 12px 12px;
		overflow-x: clip;
	}
	.scale {
		position: relative;
		height: 18px;
		margin-left: 250px;
		border-bottom: 1px solid var(--border);
	}
	.tick {
		position: absolute;
		top: 0;
		transform: translateX(-50%);
		font-size: 10px;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.rows {
		position: relative;
		margin-left: 250px;
		padding-top: 34px;
	}
	.row {
		position: relative;
		height: 22px;
	}
	.row-label {
		position: absolute;
		top: 0;
		left: -250px;
		width: 240px;
		height: 22px;
		line-height: 22px;
		font-size: 11px;
		color: #b9c0c9;
		text-align: right;
		padding-right: 8px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.track {
		position: relative;
		height: 22px;
	}
	.bar {
		position: absolute;
		top: 6px;
		height: 9px;
		border-radius: 3px;
	}
	.bar.hollow {
		background: transparent !important;
		border: 1.5px solid currentColor;
	}
	.k-doc {
		background: #94a3b8;
		color: #94a3b8;
	}
	.k-res {
		background: #38bdf8;
		color: #38bdf8;
	}
	.k-api {
		background: #a78bfa;
		color: #a78bfa;
	}
	.k-map {
		background: #fbbf24;
		color: #fbbf24;
	}
	.k-gate {
		background: #fb7185;
		color: #fb7185;
	}
	.k-critical {
		background: #ef4444;
		color: #ef4444;
	}
	.dot {
		position: absolute;
		top: 5px;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		transform: translateX(-50%);
		border: 2px solid var(--card);
	}
	.dot.k-mark {
		background: #22c55e;
	}
	.val {
		position: absolute;
		top: 4px;
		font-size: 10px;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.val.inside {
		color: #fff;
		font-weight: 600;
		text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
	}
	.val.before {
		transform: translateX(calc(-100% - 6px));
	}
	.overlay {
		position: absolute;
		left: 0;
		right: 0;
		top: 0;
		bottom: 0;
		pointer-events: none;
	}
	.vline {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 1px;
		background: rgba(34, 197, 94, 0.5);
	}
	.vline.fcp {
		background: rgba(148, 163, 184, 0.45);
	}
	.vline.end {
		background: rgba(251, 146, 60, 0.5);
	}
	.vtag {
		position: absolute;
		top: 2px;
		font-size: 10px;
		padding: 1px 5px;
		border-radius: 4px;
		background: #16a34a;
		color: #fff;
		white-space: nowrap;
	}
	.vtag.fcp {
		background: #475569;
	}
	.vtag.end {
		top: 18px;
		background: #c2410c;
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		margin: 10px 0 22px;
		font-size: 11px;
		color: var(--muted);
	}
	.legend span {
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}
	.legend i {
		display: inline-block;
		width: 9px;
		height: 9px;
		border-radius: 2px;
	}
	.legend i.hollow-i {
		background: transparent;
		border: 1.5px solid var(--muted);
	}

	.section-title {
		margin: 0 0 8px;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
	}
	.delta-wrap,
	.table-wrap {
		border: 1px solid var(--border);
		border-radius: 10px;
		overflow-x: auto;
	}
	.delta-wrap {
		margin-bottom: 10px;
	}
	.table-wrap {
		margin-bottom: 22px;
	}
	th {
		text-align: left;
		font-weight: 500;
		color: var(--muted);
		background: rgba(255, 255, 255, 0.02);
		padding: 8px 10px;
		border-bottom: 1px solid var(--border);
		white-space: nowrap;
	}
	td {
		padding: 8px 10px;
		border-bottom: 1px solid var(--border);
		vertical-align: top;
		line-height: 1.6;
	}
	tbody tr:last-child td {
		border-bottom: none;
	}
	td.strong {
		font-weight: 500;
		color: var(--fg);
		white-space: nowrap;
	}
	td.num {
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
		color: #c7ccd4;
	}
	td.diff.good {
		color: #86efac;
	}
	td.diff.bad {
		color: #f87171;
	}
	td.diff.flat {
		color: var(--muted);
	}
	td.gain {
		white-space: nowrap;
		color: #86efac;
	}
	.stage {
		display: inline-block;
		font-size: 10px;
		padding: 1px 6px;
		border-radius: 4px;
		white-space: nowrap;
	}
	.stage.pre {
		background: rgba(34, 197, 94, 0.14);
		color: #4ade80;
	}
	.stage.mid {
		background: rgba(239, 68, 68, 0.16);
		color: #f87171;
	}
	.stage.post {
		background: rgba(251, 146, 60, 0.16);
		color: #fb923c;
	}
	.badge {
		display: inline-block;
		font-size: 10px;
		font-weight: 700;
		padding: 2px 6px;
		border-radius: 4px;
	}
	.badge.p0 {
		background: rgba(239, 68, 68, 0.16);
		color: #f87171;
	}
	.badge.p1 {
		background: rgba(251, 146, 60, 0.16);
		color: #fb923c;
	}
	.badge.p2 {
		background: rgba(148, 163, 184, 0.16);
		color: #cbd5e1;
	}
	.action-detail {
		display: block;
		color: var(--muted);
		font-size: 11.5px;
		margin-top: 3px;
	}
	code.api-path {
		display: block;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 10.5px;
		color: var(--accent);
		word-break: break-all;
		line-height: 1.7;
	}
	.note {
		margin: 0 0 22px;
		font-size: 11.5px;
		line-height: 1.75;
		color: var(--muted);
	}
	.caliber {
		margin: 0;
		font-size: 11.5px;
		line-height: 1.75;
		color: var(--muted);
		background: rgba(255, 255, 255, 0.02);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 10px 12px;
	}

	@media (max-width: 900px) {
		.kpis {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.kpi {
			padding: 8px;
		}
		.kpi-value {
			font-size: 15px;
		}
		.kpi-value em {
			font-size: 9px;
			margin-left: 1px;
		}
		.scale,
		.rows {
			margin-left: 160px;
		}
		.row-label {
			left: -160px;
			width: 150px;
		}
		.val {
			font-size: 9px;
		}
		.vtag {
			font-size: 9px;
			padding: 1px 4px;
		}
		.vtag.fcp {
			display: none;
		}
		.budget-seg span {
			display: none;
		}
	}
</style>
