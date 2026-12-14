<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import * as echarts from 'echarts';
	import type { EChartsOption } from 'echarts';

	// ECharts 包装组件：传 option 进来即可，自动 init / setOption / resize / dispose。
	export let option: EChartsOption;
	export let height = '320px';
	// 图表 init 完成后回调，把实例交给父组件（用于 dispatchAction / 事件监听）。
	export let onReady: ((chart: echarts.ECharts) => void) | null = null;

	let el: HTMLDivElement;
	let chart: echarts.ECharts | null = null;
	let resizeObserver: ResizeObserver | null = null;
	// 防抖定时器：侧栏收起有 0.2s 宽度过渡，ResizeObserver 会在过渡期间每帧触发，
	// 不防抖会连续 resize 造成卡顿（resize 风暴）。trailing 防抖：尺寸稳定后再 resize 一次。
	let resizeTimer: ReturnType<typeof setTimeout> | undefined;

	onMount(() => {
		chart = echarts.init(el);
		chart.setOption(option);
		onReady?.(chart);
		// 父容器尺寸变化时自适应（如侧栏收起），防抖避免过渡期间风暴
		if (typeof ResizeObserver !== 'undefined') {
			resizeObserver = new ResizeObserver(scheduleResize);
			resizeObserver.observe(el);
		}
		window.addEventListener('resize', scheduleResize);
	});

	function scheduleResize() {
		clearTimeout(resizeTimer);
		resizeTimer = setTimeout(() => chart?.resize(), 100);
	}

	$: if (chart && option) {
		chart.setOption(option, true);
	}

	onDestroy(() => {
		clearTimeout(resizeTimer);
		window.removeEventListener('resize', scheduleResize);
		resizeObserver?.disconnect();
		chart?.dispose();
	});
</script>

<div bind:this={el} style="width:100%;height:{height}"></div>
