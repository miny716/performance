<script lang="ts">
	import {
		TRACE_META,
		TRACE_VITALS,
		TRACE_LCP,
		TRACE_PHASES,
		TRACE_ROWS,
		TRACE_CHAIN,
		TRACE_ACTIONS
	} from '$lib/data/hotel-jump-list-trace';

	// 单次现场抓取的瀑布与优化动作。数值全部来自 HAR / SGM 信标原值，
	// 不做平滑；与上方 SGM 日桶聚合不是同一口径。

	const SCALE = 6300;
	const FCP = 848;
	const pct = (ms: number) => (ms / SCALE) * 100;
	const phaseMs = (p: { from: number; to: number }) => p.to - p.from;
	const phasePct = (p: { from: number; to: number }) => (phaseMs(p) / SCALE) * 100;
	const barW = (from: number, to: number) => Math.max(pct(to) - pct(from), 0.15);
	const barInside = (from: number, to: number) => pct(to) - pct(from) >= 16;
	const valLeft = (from: number, to: number) =>
		barInside(from, to) ? pct(from) + 1 : Math.min(pct(to) + 0.6, 87);

	const kindClass: Record<string, string> = {
		doc: 'k-doc',
		res: 'k-res',
		api: 'k-api',
		map: 'k-map',
		gate: 'k-gate',
		critical: 'k-critical',
		mark: 'k-mark'
	};

	const TICKS = [0, 1000, 2000, 3000, 4000, 5000, 6000];
	const priorityClass = { P0: 'p0', P1: 'p1', P2: 'p2' } as const;

	const budget = TRACE_PHASES.map((p) => ({
		...p,
		ms: phaseMs(p),
		width: phasePct(p)
	}));
	const searchPhase = TRACE_PHASES.find((p) => p.key === 'search')!;
</script>

<div class="trace">
	<p class="meta">
		<span>{TRACE_META.label}</span>
		<span>{TRACE_META.env}</span>
		<span>{TRACE_META.device}</span>
		<span>{TRACE_META.throttle}</span>
		<span>{TRACE_META.sampling}</span>
	</p>

	<div class="kpis">
		{#each TRACE_VITALS as v (v.label)}
			<div class="kpi" class:hot={v.hot}>
				<span class="kpi-label">{v.label}</span>
				<span class="kpi-value">{v.value}<em>{v.unit}</em></span>
			</div>
		{/each}
	</div>

	<div class="lcp-card">
		<div class="lcp-head">
			<span class="tag">LCP 元素</span>
			<strong>{TRACE_LCP.ms}ms</strong>
			<span class="lcp-kind">{TRACE_LCP.kind}</span>
		</div>
		<code class="selector">{TRACE_LCP.selector}</code>
		<p class="lcp-line"><b>位置</b>{TRACE_LCP.position}</p>
		<p class="lcp-line"><b>时间对齐</b>{TRACE_LCP.evidence}</p>
	</div>

	<div class="budget-head">
		<h3>LCP 6112ms 预算</h3>
		<span>搜索单独占 {((searchPhase.to - searchPhase.from) / SCALE * 100).toFixed(1)}%</span>
	</div>
	<div class="budget">
		{#each budget as p (p.key)}
			<div
				class="budget-seg"
				style="width:{p.width}%;background:{p.color}"
				title="{p.label} {p.ms}ms：{p.detail}"
			>
				{p.width < 5 ? p.label : `${p.label} ${p.ms}`}
			</div>
		{/each}
	</div>
	<p class="budget-note">
		壳 13.9% · jump 中转 11.1% · jwt 16.2% · 定位 10.2% · hotel/search 45.4% · 绘制 3.3%；真正用于绘制只占 3.3%。
	</p>

	<div class="chart">
		<div class="scale">
			{#each TICKS as t (t)}
				<span class="tick" style="left:{pct(t)}%">{t === 0 ? '0' : `${t / 1000}s`}</span>
			{/each}
		</div>
		<div class="rows">
			{#each TRACE_ROWS as r (r.label + r.from)}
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
						<span
							class="val"
							class:inside={r.kind !== 'mark' && barInside(r.from, r.to)}
							class:before={r.kind === 'mark'}
							style="left:{r.kind === 'mark' ? pct(r.from) : valLeft(r.from, r.to)}%">{r.value}</span
						>
					</div>
				</div>
			{/each}
			<div class="overlay">
				<span class="vline fcp" style="left:{pct(FCP)}%"></span>
				<span class="vtag fcp" style="left:{pct(FCP)}%">FCP {FCP}</span>
				<span class="vline" style="left:{pct(TRACE_LCP.ms)}%"></span>
				<span class="vtag" style="left:{pct(TRACE_LCP.ms)}%">LCP {TRACE_LCP.ms}</span>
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
		<span><i style="background:#22c55e"></i>LCP</span>
		<span><i class="hollow-i"></i>并行 / 缓存命中</span>
	</div>

	<h3 class="section-title">LCP 前的串行阻塞链</h3>
	<div class="table-wrap">
		<table>
			<thead>
				<tr>
					<th>步骤</th>
					<th>时间</th>
					<th>耗时</th>
					<th>阻塞了什么</th>
				</tr>
			</thead>
			<tbody>
				{#each TRACE_CHAIN as c (c.step)}
					<tr>
						<td class="strong">{c.step}</td>
						<td class="num">{c.window}</td>
						<td class="num">{c.ms}</td>
						<td>{c.blocks}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	<h3 class="section-title">优化方案</h3>
	<div class="table-wrap">
		<table>
			<thead>
				<tr>
					<th>优先级</th>
					<th>动作</th>
					<th>期望收益</th>
					<th>涉及接口（域名 + path，预发抓取）</th>
				</tr>
			</thead>
			<tbody>
				{#each TRACE_ACTIONS as a (a.title)}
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

	<p class="caliber">
		<strong>口径与限制：</strong>单次采样（{TRACE_META.label}），{TRACE_META.throttle}，<strong>热缓存</strong>——2.2MB
		编码静态资源里只有约 45KB 真正走网络，冷启动会明显更差，需另采冷缓存样本。HAR 只勾了 Fetch/XHR，HTML/JS/CSS
		条目不在 HAR 内，静态资源时间取自页面自上报的 SGM Resource Timing；LCP 元素选择器来自同一次上报的 dpa
		字段，可确认元素在地图面板内，但不能区分瓦片与地图标记图。收益为按时间差的估算，不是 A/B 实测。
	</p>
</div>

<style>
	.trace {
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

	.lcp-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-left: 3px solid #22c55e;
		border-radius: 10px;
		padding: 12px 14px;
		margin-bottom: 18px;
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
	.selector {
		display: block;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 11px;
		line-height: 1.6;
		color: var(--accent);
		background: rgba(77, 208, 225, 0.07);
		border-radius: 6px;
		padding: 8px 10px;
		word-break: break-all;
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
		margin: 6px 0 20px;
		font-size: 11.5px;
		color: var(--muted);
	}

	.chart {
		position: relative;
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 10px 12px 12px;
	}
	.scale {
		position: relative;
		height: 18px;
		margin-left: 240px;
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
		margin-left: 240px;
		padding-top: 22px;
	}
	.row {
		position: relative;
		height: 22px;
		display: grid;
		grid-template-columns: 100%;
	}
	.row-label {
		position: absolute;
		top: 0;
		left: -240px;
		width: 230px;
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
	.vtag {
		position: absolute;
		top: 2px;
		transform: translateX(-50%);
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

	.table-wrap {
		overflow-x: auto;
		border: 1px solid var(--border);
		border-radius: 10px;
		margin-bottom: 22px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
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
	td.gain {
		white-space: nowrap;
		color: #86efac;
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
	.caliber strong {
		color: #c7ccd4;
	}

	@media (max-width: 900px) {
		.kpis {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.scale,
		.rows {
			margin-left: 150px;
		}
		.row-label {
			left: -150px;
			width: 140px;
		}
	}
</style>
