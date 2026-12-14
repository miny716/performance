<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { pageIndex, type IndexItem } from '$lib/stores/page-index';

	// 纵向快速索引轴：列出本页接口/区块，点击平滑滚动定位，滚动时高亮当前区块。
	// 数据来自 pageIndex store（由路由页的 PageIndex 组件写入）。空则不渲染。

	let activeId = '';
	// 当前页的区块引用。$pageIndex 变化时（路由切换）重建。
	let sections: { id: string; el: HTMLElement }[] = [];
	let scrollRaf = 0;
	let listenerAttached = false;

	// 点击跳转滚动锁：平滑滚动期间途经区块会触发 scroll，基于位置的 recompute 会把
	// 高亮改写成途经项导致闪烁。锁期间不 recompute，解锁后按真实位置校正。
	// token 保证只有最后一次 jump 能解锁（连点不同项时旧定时器不清新锁）。
	let scrollingTo = '';
	let scrollToken = 0;

	function prefersReduced(): boolean {
		return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	}

	// 当前区块 = 最后一个 top 已越过判定线（视口顶部 20% 处）的区块，即正在阅读的那个。
	// 用「阈值穿越」而非「top-20% 感应带相交」：后者在图表卡较高（~700px）、视口较宽时，
	// 最后一个区块的 top 永远进不了顶部 20% 带，滚到底也点不亮；阈值穿越两个方向都对。
	// 默认首个：页面顶部、首个区块 top 仍在判定线下方时（如首屏小屏）也算当前，解决首屏暗点。
	// 到底兜底：末节高度不足一屏时，滚到最大位置它的 top 仍可能高于判定线（后面没有内容
	// 继续顶），仅靠阈值穿越永远点不亮末节。页面可滚动且已到底时直接激活末节。
	function recomputeActive() {
		if (!sections.length) return;
		const threshold = window.innerHeight * 0.2;
		let active = sections[0].id;
		for (const s of sections) {
			if (s.el.getBoundingClientRect().top <= threshold) active = s.id;
		}
		const doc = document.documentElement;
		const scrollable = doc.scrollHeight > window.innerHeight + 2;
		if (scrollable && window.scrollY + window.innerHeight >= doc.scrollHeight - 2) {
			active = sections[sections.length - 1].id;
		}
		if (!scrollingTo) activeId = active;
	}

	function onScroll() {
		if (scrollingTo) return;
		cancelAnimationFrame(scrollRaf);
		scrollRaf = requestAnimationFrame(recomputeActive);
	}

	function jump(item: IndexItem) {
		// 立即高亮，不等滚动完成，反馈更跟手
		activeId = item.id;
		scrollingTo = item.id;
		const token = ++scrollToken;
		const el = document.getElementById(item.id);
		// 尊重系统的"减弱动态效果"设置：前庭障碍用户用瞬时定位，不平滑滚动整页
		el?.scrollIntoView({ behavior: prefersReduced() ? 'auto' : 'smooth', block: 'start' });
		// 平滑滚动通常 <1s；1s 后解锁并按真实位置校正（防薄目标最终错位）
		setTimeout(() => {
			if (token === scrollToken) {
				scrollingTo = '';
				recomputeActive();
			}
		}, 1000);
	}

	// 索引项变化时（路由切换）重建区块引用。tick() 确保 DOM 中的目标 section 已渲染。
	async function setupSections(items: IndexItem[]) {
		if (!listenerAttached) {
			window.addEventListener('scroll', onScroll, { passive: true });
			listenerAttached = true;
		}
		if (!items.length) {
			sections = [];
			activeId = '';
			return;
		}
		await tick();
		sections = items
			.map((item) => ({ id: item.id, el: document.getElementById(item.id) }))
			.filter((s): s is { id: string; el: HTMLElement } => !!s.el);
		recomputeActive();
	}

	$: setupSections($pageIndex);

	onDestroy(() => {
		window.removeEventListener('scroll', onScroll);
		cancelAnimationFrame(scrollRaf);
	});
</script>

{#if $pageIndex.length}
	<nav class="index-rail" aria-label="页面接口快速索引">
		<span class="rail-cap">接口</span>
		<div class="rail-track">
			{#each $pageIndex as item (item.id)}
				<button
					class="rail-item"
					class:active={activeId === item.id}
					title={item.label}
					aria-current={activeId === item.id ? 'true' : undefined}
					on:click={() => jump(item)}
				>
					<span class="dot" aria-hidden="true"></span>
					<span class="ri-icon" aria-hidden="true">{item.icon ?? ''}</span>
					<span class="ri-label">{item.label}</span>
				</button>
			{/each}
		</div>
	</nav>
{/if}

<style>
	.index-rail {
		position: sticky;
		top: 28px;
		align-self: flex-start;
		display: flex;
		flex-direction: column;
		gap: 10px;
		width: 176px;
		flex-shrink: 0;
		padding: 4px 0;
		/* sticky 顶锚 28px、底部留 28px 呼吸距离。接口条目多时轴自身内部滚动，
		   尾部条目不会垂出视口下沿而不可见不可点（sticky TOC 标准处理）。 */
		max-height: calc(100vh - 56px);
	}
	/* 与 +layout 的窄屏规则一致：布局里的 :global(.index-rail) 优先级低于组件
	   自身样式，必须在组件内再声明一次，否则索引轴在手机宽度仍占 96px。 */
	@media (max-width: 768px) {
		.index-rail {
			display: none;
		}
	}
	.rail-cap {
		font-size: 11px;
		color: var(--muted);
		letter-spacing: 0.04em;
		padding-left: 4px;
		flex-shrink: 0;
	}
	.rail-track {
		display: flex;
		flex-direction: column;
		gap: 2px;
		border-left: 1px solid var(--border);
		padding-left: 0;
		/* 超长索引轴内部滚动 */
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
	}
	.rail-item {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		background: transparent;
		border: none;
		color: var(--muted);
		font-size: 12px;
		line-height: 1.3;
		cursor: pointer;
		padding: 7px 8px 7px 4px;
		border-radius: 0 6px 6px 0;
		transition: color 0.15s, background 0.15s;
		text-align: left;
		position: relative;
	}
	.rail-item:hover {
		color: var(--fg);
		background: rgba(255, 255, 255, 0.05);
	}
	.rail-item:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.rail-item.active {
		color: var(--accent);
	}
	.dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--border);
		flex-shrink: 0;
		margin-left: -3.5px; /* 圆点压在 track 左边线上 */
		transition: background 0.15s, box-shadow 0.15s, transform 0.15s;
	}
	.rail-item.active .dot {
		background: var(--accent);
		box-shadow: 0 0 0 3px rgba(77, 208, 225, 0.18);
		transform: scale(1.15);
	}
	.rail-item:hover .dot {
		background: var(--muted);
	}
	.ri-icon {
		font-size: 13px;
		flex-shrink: 0;
	}
	.ri-label {
		white-space: normal;
		overflow-wrap: anywhere;
		line-height: 1.35;
		min-width: 0;
	}
</style>
