<script lang="ts">
	import type { BusinessPerf } from '$lib/data/perf';

	// 业务详情页通用骨架：展示基本信息，slot 放指标内容。
	export let business: BusinessPerf;
</script>

<div class="head">
	<h1>{business.name}</h1>
	<div class="meta">
		<span>应用：{business.app}</span>
		<span>仓库：{business.repo}</span>
	</div>
	<p class="summary">{business.summary}</p>
</div>

<slot>
	<div class="placeholder">
		<div class="icon">📈</div>
		<p>性能指标待填充</p>
		<span>路由级 LCP/INP/CLS、接口级 tp90/tp99 将在此展示</span>
	</div>
</slot>

<style>
	.head {
		margin-bottom: 24px;
	}
	h1 {
		font-size: 22px;
		font-weight: 600;
		margin: 0 0 8px;
	}
	.meta {
		display: flex;
		gap: 20px;
		font-size: 13px;
		color: var(--muted);
		margin-bottom: 12px;
	}
	.summary {
		color: var(--muted);
		font-size: 14px;
		margin: 0;
	}
	.placeholder {
		background: var(--card);
		border: 1px dashed var(--border);
		border-radius: 12px;
		padding: 64px 24px;
		text-align: center;
	}
	.icon {
		font-size: 40px;
		margin-bottom: 12px;
	}
	.placeholder p {
		margin: 0 0 6px;
		font-size: 16px;
		font-weight: 500;
	}
	.placeholder span {
		font-size: 13px;
		color: var(--muted);
	}
</style>
