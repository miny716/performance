<script lang="ts">
	// 阶段耗时拆解条：把一次端到端耗时按阶段拆成一根横向堆叠条。
	// 标题 +（阈值 / 样本量）+ 堆叠条 + 分段直标。
	//
	// 配色是参考图四色在本看板深色卡面（--card #1a2029）上的重新取步，
	// 已过 dataviz 校验器全部检查（亮度带 / 色度下限 / CVD 相邻分离 / 常视觉下限 / 对比度）。
	// 颜色写在数据里（segments[].color），组件只负责渲染。

	interface Segment {
		label: string;
		ms: number;
		pct: number;
		color: string;
		detail?: string;
	}
	interface Breakdown {
		meta: {
			scope?: string;
			range?: string;
			caliber?: string;
			caliberName?: string;
			caliberDoc?: string;
			warnings?: string[];
			notes?: string[];
		};
		headline: {
			caliberLabel?: string;
			tp95ThresholdMs: number;
			tailMeanMs: number;
			totalMs: number;
			tailMinutes: number;
			lcpMinutes: number;
			expectedMinutes: number;
			tailPageSamples: number;
		};
		segments: Segment[];
		apis?: { label: string; path: string; avgMs: number; calls: number; role: string }[];
		representativeMinute?: {
			minuteLocal: string;
			/** 合并口径下该分钟所属页面；单页拆解没有。 */
			sourceLabel?: string;
			lcpMs: number;
			pageSamples: number;
			resourceMs: number;
			scriptMs: number;
			apiMs: number;
			apiDetail: string;
			renderMs: number;
		} | null;
		coverage?: {
			note: string;
			tailMinutes: number;
			withPageMetric: number;
			withFullApi: number;
			completeApiMinutes?: number;
			lcpMinuteCoveragePct: number;
		};
		consistency?: {
			note: string;
			sumResourceAndScript: number;
			costAvg: number | null;
			driftPct: number | null;
			weightedTailMeanMs?: number | null;
			weightedNote?: string;
		};
	}

	export let breakdown: Breakdown;
	export let title: string;
	/** 条内直标的最小占比：太窄的段放不下文字，只靠下方图例标注。 */
	export let inlineLabelMinPct = 12;
	/** 阈值口径补充说明（阈值从哪来、举例窗口），拼在「TP95 阈值」那句后面。 */
	export let thresholdNote = '';
	/** ③ 接口段的算法说明（各页链路不同，由调用方给）。不传则按 breakdown.apis 自动推导。 */
	export let apiStep = '';
	/** 完整口径文档路径，帮助面板末尾展示。不传则取 breakdown.meta.caliberDoc。 */
	export let caliberDoc = '';
	/** 链路里未采集的接口（不补值，单独列出让读者知道接口段是下限）。 */
	export let missingNodes: { label: string; reason: string }[] = [];
	/** 残差为负时由调用方传入原因：条照常出，但明确标注减法口径不成立、残差不是渲染耗时。 */
	export let invalidReason = '';

	let showTable = false;
	let hovered: number | null = null;

	// 标题旁「?」：悬停 / 点按展开计算规则
	let helpOpen = false; // 鼠标悬停时显示
	let helpPinned = false; // 点击（触屏点按）固定显示，点其它地方收起
	let helpWrap: HTMLElement;
	$: showHelp = helpOpen || helpPinned;

	function onHelpOutside(e: MouseEvent) {
		if (helpPinned && helpWrap && !helpWrap.contains(e.target as Node)) helpPinned = false;
	}

	const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

	$: segments = breakdown.segments;
	$: head = breakdown.headline;
	$: invalid = invalidReason !== '';
	// 残差为负的警告由条下专块完整说明，避免同一件事在页面上出现两遍。
	$: warnings = (breakdown.meta.warnings ?? []).filter(
		(w) => !(invalid && w.startsWith('残差段 ④ 为负'))
	);
	// 残差为负时 flex-grow 无法成段：条上只画实测为正的前三段，并在条下说明轴不是 LCP。
	$: barSegments = segments.map((s, i) => ({ ...s, i })).filter((s) => s.ms > 0);
	$: positiveSum = barSegments.reduce((sum, s) => sum + s.ms, 0);
	$: positivePct = head.totalMs ? Math.round((positiveSum / head.totalMs) * 1000) / 10 : null;
	// 帮助面板的 ③ 文案：调用方传了 apiStep 就用它（各页链路差异大），
	// 否则从 breakdown.apis 推导，避免写死某个业务的接口名/数量。
	// 接口段按调用方传入的真实链路推导，不写死页面和接口数量。
	$: apiList = breakdown.apis ?? [];
	$: serialLabels = apiList.filter((a) => a.role.includes('串行闸门')).map((a) => a.label);
	$: concurrentCount = apiList.filter((a) => !a.role.includes('串行闸门')).length;
	$: apiFormula = concurrentCount
		? `${serialLabels.join('＋')}${serialLabels.length ? '＋' : ''}并发 ${concurrentCount} 个接口里最慢的那个`
		: serialLabels.join('＋');
	$: apiStepText =
		apiStep ||
		(apiFormula ? `每分钟「${apiFormula}」（api_metric），再平均` : '每分钟「串行闸门＋并发最慢」再平均');
	// 口径文档：显式 prop 优先，其次数据里的 meta.caliberDoc，最后兜底酒店口径文档。
	$: caliberDocPath = caliberDoc || breakdown.meta.caliberDoc || 'docs/hotel-first-screen-caliber.md';
	// 无障碍：条形本身是图形，给一句话把四段读出来，再配下方表格视图。
	$: ariaLabel = invalid
		? `${title}：减法口径不成立（${invalidReason}）。①+②+③ 实测合计 ${Math.round(positiveSum)}毫秒，` +
			`已超过尾部均值 LCP ${Math.round(head.totalMs)}毫秒，残差为负；条上只显示前三段的实测比例。`
		: `${title}：` + segments.map((s) => `${s.label} ${Math.round(s.ms)}毫秒 占比 ${s.pct}%`).join('，');
</script>

<svelte:window on:click={onHelpOutside} />

<figure class="phase-bar">
	<figcaption class="head">
		<span class="title">{title}</span>
		<span class="help-wrap" bind:this={helpWrap}>
			<span
				class="help-icon"
				role="button"
				tabindex="0"
				aria-label="计算规则"
				on:mouseenter={() => (helpOpen = true)}
				on:mouseleave={() => (helpOpen = false)}
				on:focus={() => (helpOpen = true)}
				on:blur={() => (helpOpen = false)}
				on:click|stopPropagation={() => (helpPinned = !helpPinned)}
				on:keydown|preventDefault|stopPropagation={(e) => {
					if (e.key === 'Enter' || e.key === ' ') helpPinned = !helpPinned;
				}}>?</span
			>
			{#if showHelp}
				<div class="help-panel" role="tooltip">
					<strong>这根轴怎么算的</strong>
					<p>样本是「分钟」，不是单次访问——所选窗口 {fmt(head.lcpMinutes)} 个「页面×分钟」桶各记一个 LCP（该分钟所有首屏加载的平均值）。</p>
					<ol>
						<li>TP95 阈值取 SGM 样本级 LCP P95 = <b>{fmt(head.tp95ThresholdMs)}ms</b>{thresholdNote}</li>
						<li>LCP ≥ 阈值的分钟共 <b>{fmt(head.tailMinutes)}</b> 个 ＝尾部</li>
						<li>轴总长 = 尾部分钟 LCP 的均值 <b>{fmt(head.tailMeanMs)}ms</b></li>
						<li>四段对<b>同一批</b>尾部分钟，每段分别求均值：</li>
					</ol>
					<ul class="help-segs">
						<li><i class="chip" style="background: {segments[0].color}"></i>① = 每分钟「DNS＋TCP＋首字节＋内容传输＋资源加载」相加（page_metric 5 字段），再平均</li>
						<li><i class="chip" style="background: {segments[1].color}"></i>② = 每分钟的 domTime（解析 HTML＋跑入口 JS＋组装参数），再平均</li>
						<li><i class="chip" style="background: {segments[2].color}"></i>③ = {apiStepText}</li>
						<li><i class="chip" style="background: {segments[3].color}"></i>④ = 总长 − ①−②−③，残差＝拿到数据后渲染页面（无直接指标，减出来）</li>
					</ul>
					<p class="help-note">
						占比是平均完再算的（段均值 ÷ 总长），不是每分钟先算占比再平均。阈值是样本级 P95（按每次访问算）、
						尾部按分钟筛，所以轴是「最慢时段的平均水位」——SGM 没有「最慢样本的均值」这个聚合，尾部均值只能按分钟近似。
						完整口径见 {caliberDocPath}。
					</p>
					{#if invalid}
						<p class="help-note">
							本页 ①+②+③ 已超过尾部均值 LCP，残差为负：说明尾部分钟里 page_metric 分段重叠严重、接口链晚于 LCP，
							减法口径不成立。条上只画前三段实测，残差不当作渲染耗时，也不按 0 处理。
						</p>
					{/if}
				</div>
			{/if}
		</span>
		<span class="meta">
			(TP95阈值 {fmt(head.tp95ThresholdMs)}ms，尾部均值 {fmt(head.tailMeanMs)}ms，尾部分钟 n={fmt(head.tailMinutes)}/{fmt(head.lcpMinutes)}，页面样本 {fmt(head.tailPageSamples)})
		</span>
	</figcaption>

	{#if warnings.length}
		<ul class="warnings">
			{#each warnings as w}
				<li>⚠ {w}</li>
			{/each}
		</ul>
	{/if}

	<div class="bar" class:invalid role="img" aria-label={ariaLabel}>
		{#each barSegments as s (s.label)}
			<div
				class="seg"
				class:dim={hovered !== null && hovered !== s.i}
				style="flex-grow: {s.ms}; background: {s.color}"
				on:mouseenter={() => (hovered = s.i)}
				on:mouseleave={() => (hovered = null)}
				role="presentation"
			>
				{#if s.pct >= inlineLabelMinPct}
					<span class="seg-label">{s.label}</span>
				{/if}
				{#if hovered === s.i}
					<div class="tip">
						<strong>{s.label}</strong>
						<span class="tip-val">{fmt(s.ms)}ms · {s.pct}%</span>
						{#if s.detail}<span class="tip-detail">{s.detail}</span>{/if}
					</div>
				{/if}
			</div>
		{/each}
	</div>

	{#if invalid}
		<p class="caliber-warning">
			<strong>减法口径不成立：</strong>①+②+③ 实测合计 {fmt(positiveSum)}ms，已超过尾部均值 LCP
			{fmt(head.totalMs)}ms{positivePct != null ? `（${positivePct}%）` : ''}，残差为负。
			条上只按前三段的实测比例出图，<strong>轴不是 LCP、合计不是 100%</strong>；
			残差只是减法结果，不能当作「渲染耗时」，也不按 0 处理。原因：{invalidReason}。
			占比列仍以 LCP 轴长为分母，前三段相加会大于 100%。
		</p>
	{/if}

	<p class="legend">
		{#each segments as s, i}
			<span
				class="legend-item"
				class:dim={hovered !== null && hovered !== i}
				class:negative={s.ms < 0}
			>
				<i class="chip" style="background: {s.color}"></i>{s.label}
				{fmt(s.ms)}ms ({s.pct}%)
			</span>
		{/each}
	</p>

	<button class="table-toggle" on:click={() => (showTable = !showTable)}>
		{showTable ? '收起数据表' : '查看数据表'}
	</button>

	{#if showTable}
		<div class="table-scroll">
			<table class="data-table">
				<thead>
					<tr><th>阶段</th><th>耗时</th><th>占比</th><th>构成</th></tr>
				</thead>
				<tbody>
					{#each segments as s}
						<tr>
							<th scope="row"><i class="chip" style="background: {s.color}"></i>{s.label}</th>
							<td class="num">{fmt(s.ms)}ms</td>
							<td class="num">{s.pct}%</td>
							<td class="detail">{s.detail ?? ''}</td>
						</tr>
					{/each}
				</tbody>
				<tfoot>
					{#if invalid}
						<tr>
							<th scope="row">①+②+③ 实测</th>
							<td class="num">{fmt(positiveSum)}ms</td>
							<td class="num">{positivePct ?? '—'}%</td>
							<td class="detail">&gt; 轴总长 {fmt(head.totalMs)}ms（残差为负，减法口径不成立）</td>
						</tr>
					{:else}
						<tr><th scope="row">合计</th><td class="num">{fmt(head.totalMs)}ms</td><td class="num">100%</td><td class="detail">= 尾部均值 LCP</td></tr>
					{/if}
				</tfoot>
			</table>
		</div>

		{#if breakdown.representativeMinute}
			{@const r = breakdown.representativeMinute}
			<p class="consistency">
				<strong>代表分钟</strong>（尾部里 LCP 最接近尾部均值的那一分钟，单独拆一遍做交叉校验）：
				{r.minuteLocal}{r.sourceLabel ? `（${r.sourceLabel}）` : ''} · LCP {fmt(r.lcpMs)}ms · 该分钟 {fmt(r.pageSamples)} 个页面样本 →
				请求资源 {fmt(r.resourceMs)}ms / 代码执行 {fmt(r.scriptMs)}ms / 接口 {fmt(r.apiMs)}ms（{r.apiDetail}）/ 残差 {fmt(r.renderMs)}ms。
				单分钟样本少、噪声大，只作参照，轴用的是整批尾部分钟的均值。
			</p>
		{/if}

		{#if breakdown.apis?.length}
			<div class="table-scroll">
				<table class="data-table">
					<thead>
						<tr><th>首屏接口</th><th>路径</th><th>尾部分钟均值</th><th>尾部分钟调用量</th><th>在关键路径上的角色</th></tr>
					</thead>
					<tbody>
						{#each breakdown.apis as a}
							<tr>
								<th scope="row">{a.label}</th>
								<td class="detail path">{a.path}</td>
								<td class="num">{fmt(a.avgMs)}ms</td>
								<td class="num">{fmt(a.calls)}</td>
								<td class="detail">{a.role}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}

		{#if missingNodes.length}
			<p class="consistency">
				<strong>链路未采集：</strong>{missingNodes.map((n) => `${n.label}（${n.reason}）`).join('；')}。
				该组不计入接口段，接口段是下限。
			</p>
		{/if}

		{#if breakdown.consistency}
			<p class="consistency">
				{#if breakdown.consistency.costAvg != null}
					一致性校验：①+② {fmt(breakdown.consistency.sumResourceAndScript)}ms vs 同批尾部分钟的 costAvg
					{fmt(breakdown.consistency.costAvg)}ms，偏差 {breakdown.consistency.driftPct}%。
				{:else}
					一致性校验：同批尾部分钟没有 costAvg 样本，无法核对 ①+②。
				{/if}
				{breakdown.consistency.note}
				{#if breakdown.consistency.weightedTailMeanMs}
					对照：按样本量加权的尾部均值 {fmt(breakdown.consistency.weightedTailMeanMs)}ms（轴用每分钟等权值 {fmt(head.tailMeanMs)}ms）。
				{/if}
			</p>
		{/if}
		{#if breakdown.coverage}
			<p class="consistency">
				覆盖率：尾部 {fmt(breakdown.coverage.tailMinutes)} 分钟中，{fmt(breakdown.coverage.withPageMetric)} 个有 page_metric、{fmt(breakdown.coverage.withFullApi)} 个有接口链数据
				{#if breakdown.coverage.completeApiMinutes != null}（其中 {fmt(breakdown.coverage.completeApiMinutes)} 个链路各组齐全）{/if}；
				所选窗口 LCP 分钟覆盖 {breakdown.coverage.lcpMinuteCoveragePct}%。{breakdown.coverage.note}
			</p>
		{/if}
	{/if}
</figure>

<style>
	.phase-bar {
		margin: 0;
		padding: 16px 18px 14px;
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 10px;
	}
	.head {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 8px;
		margin-bottom: 12px;
	}
	.title {
		font-size: 15px;
		font-weight: 600;
		color: var(--fg);
	}
	.meta {
		font-size: 13px;
		color: var(--muted);
	}

	/* 标题旁「?」：悬停/点按展开计算规则。面板锚在 .head 上（不是图标上），
	   避免窄屏时长标题把图标顶到右侧、面板伸出屏幕。 */
	.help-wrap {
		display: inline-flex;
	}
	.help-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 16px;
		height: 16px;
		border: 1px solid var(--border);
		border-radius: 50%;
		font-size: 11px;
		font-weight: 600;
		line-height: 1;
		color: var(--muted);
		cursor: help;
		user-select: none;
	}
	.help-icon:hover,
	.help-icon:focus {
		color: var(--accent);
		border-color: var(--accent);
		outline: none;
	}
	.help-panel {
		position: absolute;
		top: calc(100% + 8px);
		left: 0;
		z-index: 6;
		width: max-content;
		max-width: min(430px, calc(100vw - 48px));
		padding: 12px 14px;
		background: #0b0f14;
		border: 1px solid var(--border);
		border-radius: 8px;
		box-shadow: 0 6px 18px rgb(0 0 0 / 45%);
		font-size: 12px;
		font-weight: 400;
		line-height: 1.65;
		color: var(--fg);
		text-align: left;
	}
	.help-panel strong {
		display: block;
		margin-bottom: 6px;
		font-size: 12.5px;
	}
	.help-panel p {
		margin: 0 0 6px;
		color: var(--muted);
	}
	.help-panel ol {
		margin: 0 0 6px;
		padding-left: 18px;
	}
	.help-panel ol li {
		margin: 2px 0;
	}
	.help-panel b {
		font-weight: 600;
		color: var(--accent);
	}
	.help-panel .help-segs {
		list-style: none;
		margin: 0 0 6px;
		padding: 0;
		color: var(--muted);
	}
	.help-panel .help-segs li {
		margin: 2px 0;
	}
	.help-panel .help-note {
		margin: 0;
	}
	.warnings {
		margin: 0 0 12px;
		padding: 8px 12px;
		list-style: none;
		background: #2a1f1a;
		border: 1px solid #5a3a2a;
		border-radius: 6px;
		font-size: 12px;
		line-height: 1.6;
		color: #e0b89a;
		overflow-wrap: anywhere;
	}

	/* 堆叠条：段与段之间留 2px 卡面间隙，两端 4px 圆角 */
	.bar {
		display: flex;
		gap: 2px;
		height: 38px;
		margin-bottom: 12px;
	}
	.seg {
		position: relative;
		flex-basis: 0;
		min-width: 3px;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: opacity 0.12s ease;
		cursor: default;
	}
	.seg:first-child {
		border-radius: 4px 0 0 4px;
	}
	.seg:last-child {
		border-radius: 0 4px 4px 0;
	}
	.seg.dim {
		opacity: 0.45;
	}
	.seg-label {
		font-size: 13px;
		font-weight: 600;
		color: #fff;
		white-space: nowrap;
		overflow: hidden;
		padding: 0 6px;
		pointer-events: none;
	}
	/* 减法口径不成立：条外框改用警示色，提示这不是完整的 LCP 轴 */
	.bar.invalid {
		outline: 1px dashed #8a5a3a;
		outline-offset: 3px;
		border-radius: 4px;
	}
	.caliber-warning {
		margin: 0 0 12px;
		padding: 8px 12px;
		background: #2a1f1a;
		border: 1px solid #5a3a2a;
		border-radius: 6px;
		font-size: 12px;
		line-height: 1.65;
		color: #e0b89a;
	}

	.tip {
		position: absolute;
		bottom: calc(100% + 8px);
		left: 50%;
		transform: translateX(-50%);
		z-index: 5;
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 8px 10px;
		min-width: 160px;
		max-width: 320px;
		background: #0b0f14;
		border: 1px solid var(--border);
		border-radius: 6px;
		font-size: 12px;
		line-height: 1.5;
		color: var(--fg);
		white-space: normal;
		text-align: left;
		pointer-events: none;
		box-shadow: 0 6px 18px rgb(0 0 0 / 45%);
	}
	.tip-val {
		color: var(--accent);
		font-variant-numeric: tabular-nums;
	}
	.tip-detail {
		color: var(--muted);
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 18px;
		margin: 0;
		font-size: 13px;
		line-height: 1.7;
		color: var(--muted);
	}
	.legend-item {
		transition: opacity 0.12s ease;
	}
	.legend-item.dim {
		opacity: 0.45;
	}
	.legend-item.negative {
		color: #e0b89a;
	}
	.chip {
		display: inline-block;
		width: 9px;
		height: 9px;
		border-radius: 2px;
		margin-right: 6px;
		vertical-align: baseline;
	}

	.table-toggle {
		margin-top: 12px;
		padding: 4px 10px;
		background: transparent;
		border: 1px solid var(--border);
		border-radius: 6px;
		color: var(--muted);
		font-size: 12px;
		cursor: pointer;
	}
	.table-toggle:hover {
		color: var(--fg);
		border-color: var(--accent);
	}

	/* 宽表（接口清单含长路径）在窄屏独立横向滚动，不把整页撑宽 */
	.table-scroll {
		max-width: 100%;
		overflow-x: auto;
	}
	.data-table {
		width: 100%;
		min-width: 420px;
		margin-top: 12px;
		border-collapse: collapse;
		font-size: 12px;
	}
	.data-table th,
	.data-table td {
		padding: 6px 8px;
		text-align: left;
		border-bottom: 1px solid var(--border);
		font-weight: 400;
		color: var(--fg);
	}
	.data-table thead th {
		color: var(--muted);
		font-weight: 600;
	}
	.data-table tfoot th,
	.data-table tfoot td {
		border-bottom: none;
		font-weight: 600;
	}
	.data-table .num {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.data-table .detail {
		color: var(--muted);
	}
	.data-table .path {
		white-space: nowrap;
	}
	.consistency {
		margin: 10px 0 0;
		font-size: 12px;
		line-height: 1.6;
		color: var(--muted);
	}

	/* 窄屏：条内直标放不下就撤掉（只留图例）；hover 提示在触屏上也用不到 */
	@media (max-width: 640px) {
		.seg-label {
			display: none;
		}
		.tip {
			display: none;
		}
	}
</style>
