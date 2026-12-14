<script lang="ts">
	import { onDestroy } from 'svelte';
	import { pageIndex, type IndexItem } from '$lib/stores/page-index';

	// 路由页用它声明本页的索引项：传入 index，挂载/变化时写入 store，销毁时清空。
	// 清空很重要——切路由时旧页的索引不能残留到新页。
	// prop 名是 index（与路由页本地变量同名，故调用处用 <PageIndex {index} /> 简写）。
	export let index: IndexItem[] = [];

	// 挂载和 index 变化时同步到 store（Svelte 的 $: 在 DOM 构建后执行，section 已在文档里）
	$: pageIndex.set(index);
	onDestroy(() => pageIndex.set([]));
</script>
