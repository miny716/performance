<script lang="ts">
	import PhaseBreakdownBar from './PhaseBreakdownBar.svelte';
	import {
		HOTEL_FIRST_SCREEN_DEFAULT_KEY,
		HOTEL_FIRST_SCREEN_RANGES
	} from '$lib/data/hotel-first-screen';

	/** 所在页面的 section id（/hotel-perf 与 /hotel 的索引各自定位）。 */
	export let sectionId = 'hotel-first-screen';
	/** 同页下方是否有「四段·上线前/现状」区块，用于提示另一套口径的位置。 */
	export let fourStageHint = false;

	let rangeKey = HOTEL_FIRST_SCREEN_DEFAULT_KEY;

	$: current = HOTEL_FIRST_SCREEN_RANGES.find((r) => r.key === rangeKey)!;
	$: primary = current.primary;

	const num = (v: number) => Math.round(v).toLocaleString('en-US');
</script>

<section class="metric-block" id={sectionId}>
	<h2>中间页进入列表首屏耗时拆解（尾部均值口径 · {current.title}）</h2>
	<p class="block-desc">
		用户从中间页 <code>/whotel/jump</code> 进入后，通过 SPA <code>history.replace</code> 切到列表页；
		jump URL 的 LCP 元素实际是列表页的酒店卡片。因此本图只用 <strong>jump URL 的 LCP 分钟样本</strong>，
		不再把列表页硬导航的 LCP 样本池化进来，也不再用两页 LCP 的 TP95 合并阈值。
		TP95 阈值取 jump 的 <code>vitals_metric/summary</code>，再对 LCP ≥ 阈值的尾部分钟求均值。
		① / ② 只使用 jump 页自身的 page_metric；列表页软导航的 route chunk、AMap、第三方图片与绘制没有分钟级 page_metric，
		暂留在 ④ 残差中。③ 接口段补到 replace 后的列表运行期请求：<code>hotel/search</code> 为主，
		并与 <code>hotel/filter/list</code>、<code>hotel/bim/locationCategory</code>、<code>hotel/bim/findLandmarkByCategory</code> 同组取最大，避免并行请求重复相加。
		列表页硬导航的 LCP 样本只保留作参考，不参与本图。
		{#if fourStageHint}
			同页下方「四段·上线前/现状」是另一套分钟 P95 口径，两套数不能横比。
		{:else}
			「四段·上线前/现状」是另一套分钟 P95 口径，见 <a href="/hotel-perf">酒店链路性能</a>，两套数不能横比。
		{/if}
	</p>
	<div class="range-switch" role="tablist" aria-label="时间窗口">
		{#each HOTEL_FIRST_SCREEN_RANGES as r}
			<button
				role="tab"
				aria-selected={rangeKey === r.key}
				class:active={rangeKey === r.key}
				on:click={() => (rangeKey = r.key)}
			>
				{r.label}
			</button>
		{/each}
	</div>

	<PhaseBreakdownBar
		breakdown={primary}
		title={`中间页进入列表 · 首屏 · 尾部均值口径 · ${current.title}`}
		thresholdNote={`（jump URL 样本级 TP95，${current.fullRange} 窗口）`}
		apiStep={primary.apiStep}
		missingNodes={primary.missingNodes}
		invalidReason={primary.invalid ? primary.skipped ?? '' : ''}
	/>

	<p class="note">
		<strong>读法：</strong>这是 jump-origin 的真实首屏样本，不是列表页硬导航样本。
		本地列表硬导航只有少数分钟有 LCP，不能代表用户从中间页 replace 进列表的链路；
		因此不参与阈值、尾部分钟和接口段计算。接口值仍是分钟 <code>avg</code>，不是 P99，也不能把多个接口 P99 相加。
	</p>
</section>

<style>
	.range-switch {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-bottom: 12px;
	}
	.range-switch button {
		padding: 5px 14px;
		background: transparent;
		border: 1px solid var(--border);
		border-radius: 6px;
		color: var(--muted);
		font-size: 13px;
		cursor: pointer;
		transition: color 0.12s ease, border-color 0.12s ease;
	}
	.range-switch button:hover {
		color: var(--fg);
	}
	.range-switch button.active {
		color: var(--accent);
		border-color: var(--accent);
	}
	.note {
		margin: 12px 0 0;
		padding: 10px 14px;
		background: var(--card);
		border: 1px solid var(--border);
		border-left: 3px solid var(--accent);
		border-radius: 8px;
		font-size: 12.5px;
		line-height: 1.75;
		color: var(--muted);
	}
	.note strong {
		color: var(--fg);
	}
</style>
