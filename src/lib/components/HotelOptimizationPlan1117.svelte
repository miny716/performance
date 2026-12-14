<script lang="ts">
	type Priority = 'P0' | 'P1' | 'P2';
	interface Action {
		priority: Priority;
		title: string;
		metric: string;
		gain: string;
		detail: string;
	}

	const actions: Action[] = [
		{
			priority: 'P0',
			title: '压 hotel/search 后端等待',
			metric: 'wait 2950ms → ≤1800ms（第一阶段）→ ≤1000ms（第二阶段）',
			gain: '1.0–2.0s',
			detail:
				'当前 wait 占 LCP 的 53.5%，响应只有约 3.9KB gzip / 24.1KB 解码。首屏只返回列表必需字段，报价、营销、POI 等非首屏字段异步补齐；热点城市 + 日期 + 筛选条件增加缓存/预热；下游并行化并设置超时降级。'
		},
		{
			priority: 'P0',
			title: '优化首屏前 3 张酒店卡片图',
			metric: '卡片图 LCP P50 5369ms，>4s 占 66.6%',
			gain: '0.3–0.8s',
			detail:
				'前 3 张卡片图改为 eager，首张加 fetchpriority="high"；图片域名 preconnect；固定容器尺寸并提供占位；检查华住/艺龙等第三方图片的尺寸、压缩、CDN 与 TTFB。不要等搜索回包后才开始准备图片域名。'
		},
		{
			priority: 'P0',
			title: '去掉 listByCity 重复调用',
			metric: '两次请求约 221ms + 217ms，第二次回包后才发 search',
			gain: '0.17–0.22s',
			detail:
				'criteria/listByCityCodeWithSceneCascading 合并为一次；首次回包立即触发 search，不再等待重复请求；统一场景和筛选缓存键，避免为了兜底重复请求。'
		},
		{
			priority: 'P0',
			title: '去掉 list 的第二次 getInitInfo',
			metric: '第二次请求约 153ms',
			gain: '约 0.15s',
			detail:
				'复用 jump 已经拿到的初始化结果；或将 list 需要的字段并入一次初始化响应。第二次 getInitInfo 与 listByCity 等待窗口重叠，当前仍占用 4× CPU 主线程。'
		},
		{
			priority: 'P1',
			title: '增加 Access-Control-Max-Age',
			metric: '当前首屏约 16 次 OPTIONS',
			gain: '40–80ms',
			detail:
				'给 tmc-flow-director 等跨域接口的预检响应增加 max-age=600 或更长，减少 jump 初始化、listByCity、findLandmark、search、filter 的重复 OPTIONS。'
		},
		{
			priority: 'P1',
			title: 'jump 瘦身 / 直达 list',
			metric: 'jump 初始化约 704ms，两批之间空 222ms，接口结束到 replace 空 147ms',
			gain: '0.7–1.0s',
			detail:
				'list 直达时复用 jump 参数，不再加载完整 jump 壳；jump 只保留路由切换和必要初始化；非首屏初始化放 idle。此项收益大但涉及路由、返回、登录态和微前端生命周期，必须单独灰度。'
		},
		{
			priority: 'P1',
			title: '裁剪 app.js 入口依赖',
			metric: 'app.js 约 2.96MB，FCP 前 516ms 长任务',
			gain: 'FCP/TBT 0.2–0.4s',
			detail:
				'按顺序做：createAuthSession 改 @jd/btrip-component/es/auth-session；入口去掉 @/components barrel；@/services 改具体模块导入；lodash 改单方法；清理不必要的 core-js；最后再做 splitChunks。先拆包而不裁依赖，不会减少主线程总解析量。'
		},
		{
			priority: 'P1',
			title: '增加静态首屏骨架 + defer',
			metric: 'FCP 约 1008ms，当前 #root 初始为空，app.js blocking',
			gain: 'FCP 0.2–0.4s',
			detail:
				'HTML 先输出列表壳/卡片骨架，app.js 使用 defer；首屏绘制不再等待完整 bundle。要验证骨架到真实页面的视觉切换、CLS、微前端宿主和独立运行，避免白屏后二次闪烁。'
		},
		{
			priority: 'P2',
			title: '地图懒初始化的 LCP 回归控制',
			metric: '地图面板图片 45.8% → 0.5%，酒店卡片图 0% → 80.8%',
			gain: '改善主线程；LCP 元素需重新建立基线',
			detail:
				'地图懒初始化本身合理，但它把 LCP 从地图图切换到卡片图，不能再用旧地图 LCP 直接比较。统计中增加 element_type，地图首次打开单独记录 SDK 加载和首帧；禁止通过隐藏地图或遮挡内容“优化”LCP。'
		},
		{
			priority: 'P2',
			title: '合并定位链重复逆地理',
			metric: '定位链仍包含 regeo ×2、district ×2、百度坐标转换',
			gain: '0.2–0.3s',
			detail:
				'定位已与 search 并行，下一步合并重复 regeo/district；坐标直接传给 search，由服务端做逆地理，避免前端二次坐标转换。需要验证城市、geoCode、筛选结果的一致性。'
		},
		{
			priority: 'P2',
			title: '补齐 LCP/链路可观测性',
			metric: '当前缺少图片 URL、图片大小、卡片首图请求起止等字段',
			gain: '提升归因可信度',
			detail:
				'增加 LCP element_type、图片 URL/域名/尺寸、hotel_search_success、卡片首图请求开始/结束、登录态命中与 jwt 回退、listByCity/getInitInfo/OPTIONS 次数。客服浮层、Toast、地图控件与核心内容分开统计。'
		}
	];


	const packageRows = [
		{
			title: 'createAuthSession 子路径导入',
			benefit: '0.2–0.4MB',
			risk: '中',
			tone: 'medium',
			detail: '避开 @jd/btrip-component 根入口，减少组件库和 sa-sdk；必须回归登录、换票、选企和 qiankun。'
		},
		{
			title: '入口去掉 components barrel',
			benefit: '0.2–0.4MB',
			risk: '中',
			tone: 'medium',
			detail: 'loadingFunction、GuardRoute、FloatingCustomerService 改直接路径；重点检查命名导出和 CSS 顺序。'
		},
		{
			title: 'lodash 单方法导入',
			benefit: '约 0.05–0.1MB',
			risk: '低',
			tone: 'low',
			detail: '把 from \'lodash\' 改为 lodash/get、lodash/merge 等；行为差异小，适合优先做。'
		},
		{
			title: 'moment 迁移 dayjs',
			benefit: '约 0.05MB',
			risk: '中低',
			tone: 'medium',
			detail: '先迁移纯格式化；入住日期、退款日期、utcOffset、duration 等逻辑单独回归。'
		},
		{
			title: '清理 core-js / 提升构建目标',
			benefit: '0.1–0.25MB',
			risk: '高',
			tone: 'high',
			detail: '必须确认 iOS 12/13 与低端安卓 UA；不能直接移除 polyfill，否则可能白屏。'
		},
		{
			title: '@/services 改按需导入',
			benefit: '0.05–0.2MB',
			risk: '中高',
			tone: 'high',
			detail: '全量 side-effect import 可能承载 SPM、缓存、trace、埋点初始化；先逐个显式导入，再删除总入口。'
		},
		{
			title: 'splitChunks / 路由拆包',
			benefit: '不直接减少总解析',
			risk: '中高',
			tone: 'high',
			detail: '提升缓存和并行，但 qiankun/UMD/publicPath 风险高；应放在依赖裁剪之后。'
		},
		{
			title: '静态骨架 + defer',
			benefit: 'FCP 0.2–0.4s',
			risk: '中高',
			tone: 'high',
			detail: '需验证骨架切换、CLS、window.onload、独立运行和微前端 mount；建议单独灰度。'
		},
		{
			title: 'hash 资源 immutable 缓存',
			benefit: 'warm load 少一次 304',
			risk: '低',
			tone: 'low',
			detail: '带 hash 的 JS/CSS 设置 long max-age immutable；HTML 保持 no-cache。'
		}
	];

	const packageStages = [
		['app.js', '约 2.96MB', '2.2–2.6MB', '1.6–2.0MB'],
		['FCP 前长任务', '516ms', '350–450ms', '200–350ms'],
		['FCP', '1008ms', '850–950ms', '700–850ms'],
		['LCP 间接收益', '—', '0–0.1s', '0–0.2s']
	];

	const roadmap = [
		{ phase: '阶段 0', title: '基线与采集', detail: '补齐元素类型和图片字段；同构建、同城市、同网络至少 5 个 trace；建立前后对比表。' },
		{ phase: '阶段 1', title: '低风险高收益', detail: 'listByCity/getInitInfo 去重；preflight max-age；前 3 张图片策略；入口直接 import；构建体积对比。' },
		{ phase: '阶段 2', title: '主链路改造', detail: 'search 字段裁剪、缓存、下游并行；jump 直达或瘦身；静态骨架 + defer；图片 CDN/压缩。' },
		{ phase: '阶段 3', title: '防回退', detail: 'bundle size CI gate；LCP 元素占比；search wait SLO；OPTIONS 数量；按页面/元素分看 LCP、TBT、FCP。' }
	];

	const gates = [
		['LCP P75', '当前约 6.9s', '≤5.0s', '≤3.5s'],
		['卡片图 >4s', '66.6%', '≤45%', '≤25%'],
		['hotel/search wait', '2950ms', '≤1800ms', '≤1000ms'],
		['app.js', '约 2.96MB', '<1.8MB', '<1.2MB'],
		['FCP 前长任务', '516ms', '<250ms', '<150ms'],
		['FCP', '1008ms', '700–800ms', '≤600ms']
	];

	const priorityClass: Record<Priority, string> = { P0: 'p0', P1: 'p1', P2: 'p2' };
</script>

<div class="plan1117">
	<div class="summary">
		<div class="summary-card hot">
			<span>当前 LCP</span>
			<strong>5516ms</strong>
			<em>11-14 生产 trace · 首张酒店卡片图</em>
		</div>
		<div class="summary-card">
			<span>最大瓶颈</span>
			<strong>2950ms</strong>
			<em>hotel/search wait · 占 LCP 53.5%</em>
		</div>
		<div class="summary-card">
			<span>LCP 元素</span>
			<strong>80.8%</strong>
			<em>酒店卡片照片 · P50 5369ms</em>
		</div>
		<div class="summary-card">
			<span>首屏包体</span>
			<strong>2.96MB</strong>
			<em>app.js · FCP 前 516ms 长任务</em>
		</div>
	</div>

	<div class="section-head">
		<div>
			<h3>一、优先级动作</h3>
			<p>先解决 LCP 上限，再做包体和主线程；收益为估算，不能简单相加。</p>
		</div>
		<span class="version">2026-11-17</span>
	</div>

	<div class="action-grid">
		{#each actions as action (action.title)}
			<article class="action-card" class:p0={action.priority === 'P0'}>
				<div class="action-head">
					<span class="priority {priorityClass[action.priority]}">{action.priority}</span>
					<h4>{action.title}</h4>
					<strong>{action.gain}</strong>
				</div>
				<p class="metric">{action.metric}</p>
				<p>{action.detail}</p>
			</article>
		{/each}
	</div>

	<div class="section-head">
		<div>
			<h3>二、包优化风险收益</h3>
			<p>包优化主要改善 FCP/TBT，不应被当成 5.5s LCP 的主解；先做入口裁剪，再考虑拆包。</p>
		</div>
	</div>
	<div class="table-wrap">
		<table class="pkg-table">
			<thead>
				<tr><th>优化项</th><th>预期收益</th><th>风险</th><th>判断</th></tr>
			</thead>
			<tbody>
				{#each packageRows as row}
					<tr>
						<td>{row.title}</td>
						<td>{row.benefit}</td>
						<td><span class="risk {row.tone}">{row.risk}</span></td>
						<td class="pkg-detail">{row.detail}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<div class="table-wrap pkg-stage">
		<table>
			<thead><tr><th>指标</th><th>当前</th><th>第一阶段</th><th>第二阶段</th></tr></thead>
			<tbody>
				{#each packageStages as stage}
					<tr><td>{stage[0]}</td><td>{stage[1]}</td><td>{stage[2]}</td><td>{stage[3]}</td></tr>
				{/each}
			</tbody>
		</table>
	</div>

	<div class="section-head">
		<div>
			<h3>三、成功指标与验收门禁</h3>
			<p>LCP 元素已经切换，不能只用一个总 LCP 判断；同时看元素、链路和主线程。</p>
		</div>
	</div>
	<div class="table-wrap">
		<table>
			<thead>
				<tr><th>指标</th><th>当前</th><th>第一阶段</th><th>第二阶段</th></tr>
			</thead>
			<tbody>
				{#each gates as gate}
					<tr>
						<td>{gate[0]}</td>
						<td>{gate[1]}</td>
						<td>{gate[2]}</td>
						<td>{gate[3]}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	<div class="section-head">
		<div>
			<h3>四、实施节奏</h3>
			<p>每次只改变一个主要变量，先灰度再放量。</p>
		</div>
	</div>
	<div class="roadmap">
		{#each roadmap as step}
			<div class="roadmap-step">
				<span>{step.phase}</span>
				<strong>{step.title}</strong>
				<p>{step.detail}</p>
			</div>
		{/each}
	</div>

	<div class="insight">
		<strong>结论：</strong>
		当前 LCP 不是单一前端问题，而是「search wait + 重复编排 + 首屏图片」的叠加。
		登录态复用和定位并行已经兑现，后续不要再重复计算收益；地图懒初始化不能只用 LCP 数字评价，必须接受 LCP 元素切换到酒店卡片图并单独建立卡片图目标。
		app.js 优化主要改善 FCP/TBT，真正决定 LCP 水位的仍是 hotel/search wait 和卡片图加载。
	</div>
</div>

<style>
	.plan1117 { --plan-blue: #60a5fa; --plan-red: #f87171; --plan-green: #34d399; }
	.summary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 22px; }
	.summary-card { display: flex; flex-direction: column; gap: 4px; padding: 12px 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); }
	.summary-card.hot { border-color: rgba(248, 113, 113, .45); }
	.summary-card span { font-size: 11px; color: var(--muted); }
	.summary-card strong { font-size: 21px; color: var(--fg); font-variant-numeric: tabular-nums; }
	.summary-card em { font-size: 11px; color: var(--muted); font-style: normal; }
	.section-head { display: flex; justify-content: space-between; align-items: end; gap: 16px; margin: 22px 0 10px; }
	.section-head h3 { margin: 0 0 4px; font-size: 14px; }
	.section-head p { margin: 0; color: var(--muted); font-size: 12px; }
	.version { color: var(--muted); font-size: 11px; white-space: nowrap; }
	.action-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
	.action-card { padding: 13px 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); }
	.action-card.p0 { border-color: rgba(248, 113, 113, .32); }
	.action-head { display: flex; align-items: center; gap: 8px; }
	.action-head h4 { margin: 0; font-size: 13px; flex: 1; }
	.action-head strong { color: var(--plan-green); font-size: 12px; white-space: nowrap; }
	.priority { display: inline-flex; align-items: center; justify-content: center; min-width: 26px; height: 19px; border-radius: 4px; font-size: 10px; font-weight: 700; }
	.priority.p0 { color: #fecaca; background: rgba(248, 113, 113, .18); }
	.priority.p1 { color: #fde68a; background: rgba(251, 191, 36, .14); }
	.priority.p2 { color: #bfdbfe; background: rgba(96, 165, 250, .14); }
	.action-card p { margin: 8px 0 0; color: #c7ccd4; font-size: 12px; line-height: 1.65; }
	.action-card .metric { color: var(--muted); font-size: 11px; }
	.table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 10px; background: var(--card); }
	table { width: 100%; border-collapse: collapse; font-size: 12px; }
	th, td { padding: 9px 12px; border-bottom: 1px solid var(--border); text-align: left; white-space: nowrap; }
	th { color: var(--muted); font-weight: 600; }
	td { color: #c7ccd4; font-variant-numeric: tabular-nums; }
	tbody tr:last-child td { border-bottom: 0; }
	.roadmap { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
	.roadmap-step { padding: 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); }
	.roadmap-step span { display: block; color: var(--plan-blue); font-size: 11px; margin-bottom: 4px; }
	.roadmap-step strong { display: block; font-size: 12px; }
	.roadmap-step p { margin: 7px 0 0; color: var(--muted); font-size: 11px; line-height: 1.6; }
	.insight { margin-top: 18px; padding: 12px 14px; border-left: 3px solid var(--plan-blue); background: rgba(96, 165, 250, .07); color: #c7ccd4; font-size: 12px; line-height: 1.7; }
	.insight strong { color: var(--fg); }
	@media (max-width: 900px) {
		.summary, .action-grid, .roadmap { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	}
	@media (max-width: 600px) {
		.summary, .action-grid, .roadmap { grid-template-columns: minmax(0, 1fr); }
	}
</style>
