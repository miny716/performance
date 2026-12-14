<script lang="ts">
	import '../app.css';
	import { browser } from '$app/environment';
	import { page } from '$app/stores';
	import IndexRail from '$lib/components/IndexRail.svelte';

	const nav = [
		{ href: '/hotel', label: '酒店', icon: '🏨' },
		{ href: '/hotel-perf', label: '酒店链路', icon: '⏱️' }
	];

	// 侧边栏折叠状态，持久化到 localStorage（per-viewer 便利，非关键状态）。
	// 用 browser 守卫同步初始化（非 onMount）：首帧即正确宽度，消除"先展开再动画收起"的闪烁。
	// 本项目 ssr=false（纯 CSR），该守卫在客户端恒 true、服务端恒 false，将来重开 SSR 也安全。
	let collapsed = false;
	if (browser) {
		try {
			collapsed = localStorage.getItem('perf:sidebar-collapsed') === '1';
		} catch {
			// 隐私模式/禁用存储时忽略，保持默认展开
		}
	}

	// 状态变化时写回。collapsed 已同步恢复，首访写 '0'、已存写回同值，均幂等无害。
	$: if (browser) {
		try {
			localStorage.setItem('perf:sidebar-collapsed', collapsed ? '1' : '0');
		} catch {
			// 忽略写入失败
		}
	}

	function toggleSidebar() {
		collapsed = !collapsed;
	}

	// 注意：pathname 必须作为参数传入并在模板表达式里语法可见，Svelte 4 才能追踪 $page
	// 依赖（函数体内读 store 编译期不可见，会导致路由切换后高亮不更新）。
	// 匹配到路径段边界，避免 /hotel 误匹配 /hotel-perf。
	function active(href: string, pathname: string): boolean {
		if (href === '/') return pathname === '/';
		return pathname === href || pathname.startsWith(href + '/');
	}
</script>

<div class="app">
	<aside class="sidebar" id="sidebar" class:collapsed>
		<div class="sidebar-head">
			<div class="brand">
				<span class="logo" aria-hidden="true">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<path d="M3 3v18h18" />
						<path d="M7 13l3-3 3 2 4-5" />
					</svg>
				</span>
				{#if !collapsed}
					<span class="title">酒店性能</span>
				{/if}
			</div>
			<button
				class="collapse-toggle"
				on:click={toggleSidebar}
				aria-label={collapsed ? '展开侧边栏' : '折叠侧边栏'}
				aria-expanded={!collapsed}
				aria-controls="sidebar"
				title={collapsed ? '展开' : '折叠'}
			>
				{collapsed ? '»' : '«'}
			</button>
		</div>
		<nav aria-label="主导航">
			{#each nav as item}
				<a
					href={item.href}
					class:active={active(item.href, $page.url.pathname)}
					aria-current={active(item.href, $page.url.pathname) ? 'page' : undefined}
					aria-label={item.label}
					title={collapsed ? item.label : ''}
				>
					<span class="icon" aria-hidden="true">{item.icon}</span>
					{#if !collapsed}
						<span class="label">{item.label}</span>
					{/if}
				</a>
			{/each}
		</nav>
	</aside>
	<main>
		<div class="content-col">
			<slot />
		</div>
		<IndexRail />
	</main>
</div>

<style>
	:global(:root) {
		--bg: #0f1419;
		--card: #1a2029;
		--fg: #e6e8eb;
		--muted: #8b939d;
		--accent: #4dd0e1;
		--border: #2a323d;
		--sidebar-w: 220px;
	}
	:global(*) {
		box-sizing: border-box;
	}
	:global(body) {
		margin: 0;
		background: var(--bg);
		color: var(--fg);
		font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'PingFang SC',
			'Microsoft YaHei', sans-serif;
	}
	:global(a) {
		color: inherit;
		text-decoration: none;
	}
	.app {
		display: flex;
		min-height: 100vh;
	}
	.sidebar {
		width: var(--sidebar-w);
		flex-shrink: 0;
		background: var(--card);
		border-right: 1px solid var(--border);
		padding: 20px 0;
		position: sticky;
		top: 0;
		height: 100vh;
		overflow-y: auto;
		overflow-x: hidden; /* overflow-y:auto 会让另一轴变 auto，显式 hidden 防展开瞬间 nowrap 标题溢出闪横向滚动条 */
		display: flex;
		flex-direction: column;
		transition: width 0.2s ease;
	}
	.sidebar.collapsed {
		width: 64px;
	}
	.sidebar-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 0 20px 20px;
		border-bottom: 1px solid var(--border);
		margin-bottom: 12px;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
		flex: 1 1 auto;
	}
	.logo {
		flex-shrink: 0;
		width: 26px;
		height: 26px;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--accent);
	}
	.logo svg {
		width: 100%;
		height: 100%;
	}
	.title {
		font-size: 14px;
		font-weight: 600;
		line-height: 1.4;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		min-width: 0;
	}
	.collapse-toggle {
		flex-shrink: 0;
		width: 28px;
		height: 28px;
		display: flex;
		align-items: center;
		justify-content: center;
		border: 1px solid var(--border);
		border-radius: 6px;
		background: transparent;
		color: var(--muted);
		font-size: 14px;
		line-height: 1;
		cursor: pointer;
		transition: color 0.15s, background 0.15s;
	}
	.collapse-toggle:hover {
		color: var(--fg);
		background: rgba(255, 255, 255, 0.05);
	}
	.collapse-toggle:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.sidebar.collapsed .sidebar-head {
		flex-direction: column;
		gap: 16px;
		padding: 0 0 20px;
	}
	.sidebar.collapsed .brand {
		justify-content: center;
	}
	nav {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 0 12px;
	}
	nav a {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		border-radius: 8px;
		font-size: 14px;
		color: var(--muted);
		transition: color 0.15s, background-color 0.15s;
	}
	nav a:hover {
		color: var(--fg);
		background: rgba(255, 255, 255, 0.05);
	}
	nav a.active {
		color: var(--accent);
		background: rgba(77, 208, 225, 0.12);
		font-weight: 500;
	}
	nav a .icon {
		font-size: 16px;
		width: 20px;
		text-align: center;
		flex-shrink: 0;
	}
	nav a .label {
		white-space: nowrap;
	}
	.sidebar.collapsed nav a {
		justify-content: center;
		padding: 10px 0;
	}
	main {
		flex: 1;
		min-width: 0;
		display: flex;
		justify-content: center;
		gap: 28px;
		padding: 28px 32px;
		/* 居中对象是「内容列 + 间隙 + 索引轴」整组，而非内容列单独：索引轴要 sticky
		   跟随滚动就必须留在 flex 流内占位，无法既 sticky 又不参与居中。整组居中时
		   内容列中心会比 main 真中心偏左约 (轴宽+gap)/2≈102px，这是有意取舍——换来
		   索引轴在所有宽度都不与内容重叠的稳健性。窄于 max-width 时内容列 flex-grow
		   撑满，justify-content 退化为 no-op，居中无偏移。 */
	}
	.content-col {
		flex: 1 1 0;
		min-width: 0;
		max-width: 1200px;
	}
	/* 索引轴点击定位时，目标区块顶部留出呼吸距离，不顶到视口最上沿 */
	:global(section[id]) {
		scroll-margin-top: 24px;
	}
	@media (max-width: 768px) {
		.sidebar {
			width: 64px;
		}
		.collapse-toggle {
			display: none;
		}
		.sidebar-head {
			flex-direction: column;
			gap: 0;
			padding: 0 0 20px;
		}
		.brand {
			justify-content: center;
		}
		.brand .title,
		nav a .label {
			display: none;
		}
		nav a {
			justify-content: center;
		}
		main {
			gap: 0;
			padding: 20px 16px;
		}
		:global(.index-rail) {
			display: none;
		}
	}
</style>
