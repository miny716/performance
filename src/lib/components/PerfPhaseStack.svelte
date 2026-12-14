<script lang="ts">
	import type { PhaseApi, PhaseCard } from '$lib/data/hotel-phase-p95';

	export let cards: PhaseCard[];
	export let foot: string;

	// 与「中间页 + 列表首屏耗时拆解」共用同一套四色（PhaseBreakdownBar 的数据配色），两节视觉一致。
	const PHASES: { key: 'req' | 'code' | 'api' | 'render'; label: string; color: string }[] = [
		{ key: 'req', label: '请求资源', color: '#6597d3' },
		{ key: 'code', label: '代码执行', color: '#b48e2c' },
		{ key: 'api', label: '首屏接口', color: '#ad563d' },
		{ key: 'render', label: '逻辑渲染', color: '#3f6eac' }
	];

	/** 条内直标的最小占比，与 PhaseBreakdownBar 一致：太窄只留图例。 */
	const INLINE_LABEL_PCT = 12;

	let hovered: string | null = null;

	function segs(card: PhaseCard) {
		return PHASES.map((p) => ({ ...p, ms: card[p.key] }));
	}

	function totalOf(card: PhaseCard): number {
		return segs(card).reduce((sum, s) => sum + (s.ms ?? 0), 0);
	}

	function pct(ms: number | null, total: number): number {
		if (ms == null || total <= 0) return 0;
		return (ms / total) * 100;
	}

	function msText(ms: number | null): string {
		return ms == null ? '未采集' : `${ms.toLocaleString('zh-CN')}ms`;
	}

	function segId(card: PhaseCard, key: string): string {
		return `${card.key}:${key}`;
	}

	/** 并行组的最后一个节点后标「取最大」。· 已经表示并行。 */
	function parallelTail(apis: PhaseApi[], index: number): string | null {
		const api = apis[index];
		const mates = apis.filter((item) => item.group === api.group);
		if (mates.length < 2) return null;
		let last = index;
		for (let i = 0; i < apis.length; i++) if (apis[i].group === api.group) last = i;
		if (index !== last) return null;
		const known = mates.filter((item) => item.ms != null).map((item) => item.ms as number);
		if (!known.length) return null;
		return `取${Math.max(...known)}ms`;
	}
</script>

<div class="stack">
	{#each cards as card (card.key)}
		{@const total = totalOf(card)}
		{@const parts = segs(card)}
		<figure class="phase-card" class:aggregate={card.key === 'jump-list'}>
			<figcaption class="head">
				<span class="title"><span class="icon" aria-hidden="true">{card.icon}</span>{card.title}</span>
				<span class="meta">
					(<code>{card.path}</code> · {card.loadsLabel} · 四段相加 {total.toLocaleString('zh-CN')}ms{#if card.incomplete}<em>*</em>{/if})
				</span>
			</figcaption>

			<div
				class="bar"
				role="img"
				aria-label="{card.title}：{parts.map((seg) => seg.label + ' ' + msText(seg.ms)).join('，')}"
			>
				{#each parts as seg (seg.key)}
					{#if seg.ms != null && seg.ms > 0}
						<div
							class="seg"
							class:dim={hovered !== null && hovered !== segId(card, seg.key)}
							style="flex-grow: {seg.ms}; background: {seg.color}"
							on:mouseenter={() => (hovered = segId(card, seg.key))}
							on:mouseleave={() => (hovered = null)}
							role="presentation"
						>
							{#if pct(seg.ms, total) >= INLINE_LABEL_PCT}
								<span class="seg-label">{seg.label}</span>
							{/if}
							{#if hovered === segId(card, seg.key)}
								<div class="tip">
									<strong>{seg.label}</strong>
									<span class="tip-val">{msText(seg.ms)} · {pct(seg.ms, total).toFixed(1)}%</span>
								</div>
							{/if}
						</div>
					{/if}
				{/each}
			</div>

			<p class="legend">
				{#each parts as seg (seg.key)}
					<span
						class="legend-item"
						class:dim={hovered !== null && hovered !== segId(card, seg.key)}
					>
						<i class="chip" style:background={seg.color}></i>{seg.label}
						{msText(seg.ms)}{#if seg.ms != null} ({pct(seg.ms, total).toFixed(1)}%){/if}{#if seg.key === 'api' && card.incomplete}<em title="有节点未采集，接口段偏小">*</em>{/if}
					</span>
				{/each}
			</p>

			<div class="api-line">
				{#if card.extraTitle}<span class="tag">中间页</span>{/if}
				{#each card.apis as api, i (api.letter)}
					{#if i > 0}
						<span class="op">{api.group === card.apis[i - 1].group ? '·' : '→'}</span>
					{/if}
					<span class="item" class:missing={api.ms == null}>{api.label} {msText(api.ms)}</span>
					{#if parallelTail(card.apis, i)}
						<span class="par">{parallelTail(card.apis, i)}</span>
					{/if}
				{/each}
				{#if card.sideApis.length}
					<span class="side-label">旁路</span>
					{#each card.sideApis as api, i (api.letter)}
						{#if i > 0}<span class="op">·</span>{/if}
						<span class="item side">{api.label} {msText(api.ms)}</span>
					{/each}
				{/if}
			</div>

			{#if card.extraApis}
				<div class="api-line">
					<span class="tag">{card.extraTitle}</span>
					{#each card.extraApis as api, i (api.letter)}
						{#if i > 0}
							<span class="op">{api.group === card.extraApis[i - 1].group ? '·' : '→'}</span>
						{/if}
						<span class="item" class:missing={api.ms == null}>{api.label} {msText(api.ms)}</span>
						{#if parallelTail(card.extraApis, i)}
							<span class="par">{parallelTail(card.extraApis, i)}</span>
						{/if}
					{/each}
					{#if card.extraSide?.length}
						<span class="side-label">旁路</span>
						{#each card.extraSide as api, i (api.letter)}
							{#if i > 0}<span class="op">·</span>{/if}
							<span class="item side">{api.label} {msText(api.ms)}</span>
						{/each}
					{/if}
				</div>
			{/if}

			{#if card.note}<p class="note">{card.note}</p>{/if}
		</figure>
	{/each}
</div>

<p class="foot">{foot}</p>
<p class="foot">链路里 → 表示串行、· 表示并行，并行组取组内最大值（标「取 Nms」）；旁路接口不进入四段。</p>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.phase-card {
		margin: 0;
		padding: 16px 18px 14px;
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 10px;
	}
	/* 跨页汇总不做成另一套卡片，只加一条左侧强调线。 */
	.phase-card.aggregate {
		box-shadow: inset 3px 0 0 #6597d3;
	}
	.head {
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
		display: flex;
		align-items: center;
		gap: 6px;
	}
	.icon {
		font-size: 16px;
		line-height: 1;
	}
	.meta {
		font-size: 13px;
		color: var(--muted);
	}
	.meta code {
		font-size: 13px;
		color: #c5d0dc;
	}
	.meta em {
		color: #d4a024;
		font-style: normal;
	}

	/* 堆叠条：与 PhaseBreakdownBar 同为 38px、2px 间隙、两端 4px 圆角 */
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
		min-width: 140px;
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
	.legend em {
		color: #d4a024;
		font-style: normal;
	}
	.chip {
		display: inline-block;
		width: 9px;
		height: 9px;
		border-radius: 2px;
		margin-right: 6px;
		vertical-align: baseline;
	}

	.api-line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 2px 5px;
		margin-top: 8px;
		font-size: 12px;
		line-height: 1.6;
		color: #c5ced8;
	}
	.tag,
	.side-label {
		color: var(--muted);
	}
	.side-label {
		margin-left: 6px;
	}
	.op {
		color: var(--muted);
	}
	.item.missing {
		color: var(--muted);
	}
	.item.side {
		color: #b7c0cb;
	}
	.par {
		color: #b48e2c;
		font-size: 11px;
	}
	.note,
	.foot {
		margin: 8px 0 0;
		color: var(--muted);
		font-size: 12px;
		line-height: 1.6;
	}
	.foot + .foot {
		margin-top: 2px;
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
