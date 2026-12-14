<script lang="ts">
	import BusinessPage from '$lib/components/BusinessPage.svelte';
	import PageIndex from '$lib/components/PageIndex.svelte';
	import PerfVitalsBar from '$lib/components/PerfVitalsBar.svelte';
	import PerfScoreRadar from '$lib/components/PerfScoreRadar.svelte';
	import PerfPhaseStack from '$lib/components/PerfPhaseStack.svelte';
	import PerfInitAggregate from '$lib/components/PerfInitAggregate.svelte';
	import PerfLcpDaily from '$lib/components/PerfLcpDaily.svelte';
	import PerfLcpWeekly from '$lib/components/PerfLcpWeekly.svelte';
	import HotelJumpLcpPvUv from '$lib/components/HotelJumpLcpPvUv.svelte';
	import PerfLcpSaturday from '$lib/components/PerfLcpSaturday.svelte';
	import PerfJumpRelease from '$lib/components/PerfJumpRelease.svelte';
	import PerfJumpLcpSamples from '$lib/components/PerfJumpLcpSamples.svelte';
	import PerfLcpElements from '$lib/components/PerfLcpElements.svelte';
	import HotelJumpListTrace from '$lib/components/HotelJumpListTrace.svelte';
	import HotelJumpListTraceProd from '$lib/components/HotelJumpListTraceProd.svelte';
	import HotelJumpListTraceProd2 from '$lib/components/HotelJumpListTraceProd2.svelte';
	import HotelJumpListTraceProd3 from '$lib/components/HotelJumpListTraceProd3.svelte';
	import HotelJumpListTraceProd4 from '$lib/components/HotelJumpListTraceProd4.svelte';
	import HotelJumpListTraceProd5 from '$lib/components/HotelJumpListTraceProd5.svelte';
	import HotelJumpListTraceProd6 from '$lib/components/HotelJumpListTraceProd6.svelte';
	import HotelJumpListTraceProd7 from '$lib/components/HotelJumpListTraceProd7.svelte';
	import HotelJumpListTraceProd8 from '$lib/components/HotelJumpListTraceProd8.svelte';
	import PerfOptimizePlan from '$lib/components/PerfOptimizePlan.svelte';
	import HotelOptimizationPlan1117 from '$lib/components/HotelOptimizationPlan1117.svelte';
	import HotelFirstScreenSection from '$lib/components/HotelFirstScreenSection.svelte';
	import HotelJumpPostHtml from '$lib/components/HotelJumpPostHtml.svelte';
	import PerfHourlyChart from '$lib/components/PerfHourlyChart.svelte';
	import PerfHourlyLoads from '$lib/components/PerfHourlyLoads.svelte';
	import PerfLifecycleChain from '$lib/components/PerfLifecycleChain.svelte';
	import type { IndexItem } from '$lib/stores/page-index';
	import { getBusiness } from '$lib/data/perf';
	import {
		PERF_DATE,
		VITALS_ROUTES,
		PAGE_ROUTES,
		VITAL_METRICS,
		vitalsSummary,
		p95Of,
		samplesOf,
		pageAggregate,
		pageHour,
		vitalHour,
		hourlyAvg,
		hourlyLoads,
		hourLabel,
		type RouteMeta,
		type VitalMetricKey
	} from '$lib/data/hotel-perf';
	import {
		LCP_SERIES,
		LCP_WINDOW_END_LABEL,
		LCP_WINDOW_LABEL
	} from '$lib/data/hotel-perf-window';
	import { JUMP_POST_LABEL, JUMP_PRE_LABEL } from '$lib/data/hotel-jump-release';
	import { JUMP_LCP, JUMP_LCP_LABEL } from '$lib/data/hotel-jump-lcp-samples';
	import { HOTEL_FIRST_SCREEN_LABEL } from '$lib/data/hotel-first-screen';
	import { PHASE_BEFORE_CARDS, PHASE_BEFORE_FOOT, PHASE_BEFORE_LABEL } from '$lib/data/hotel-phase-before';
	import { PHASE_CARDS, PHASE_P95_FOOT, PHASE_P95_LABEL } from '$lib/data/hotel-phase-p95';
	import { INIT_RELEASE_LABEL, INIT_COMPARE_LABEL } from '$lib/data/hotel-init-aggregate';

	// 单日链路性能看板：vitals（体验指标）+ page_metric（加载分段）。
	// 数据全部来自 SGM 原值，24:00 边界桶已在 data 模块剔除，不补点、不改写。

	const business = {
		...getBusiness('hotel')!,
		name: '酒店 H5 链路性能',
		summary: `新增 11-16~11-22 的中间页 HTML 后阶段分析：拆开 HTML 请求、ready、资源、DOM、onLoad 与 LCP/TTI/TBT，并用 3 个单用户 waterfall 提供资源样本。首屏拆解保留 ${HOTEL_FIRST_SCREEN_LABEL} 等可切换窗口的「中间页进入列表」jump LCP 尾部均值口径（LCP 元素实际落在列表页，但样本来自 jump URL；列表硬导航不参与主图）；四段链路先看 ${PHASE_BEFORE_LABEL} 的页面 P95、接口 P99，再看 ${PHASE_P95_LABEL} 的分钟 P95；LCP 每日 TP95 取 ${LCP_WINDOW_LABEL}；中间页另有 2026-10-29 的逐条 LCP 样本分析，用来核对真实分布；优化方案仍用 ${PHASE_BEFORE_LABEL} 的日均。vitals 只在硬加载采集，SPA 软导航不产生样本；详情页无可用的路由级 vitals。`
	};

	const index: IndexItem[] = [
		// 概览 / 链路 / 指标 / 评分 / 时序 / 加载量 / 异常 七节已按需求隐藏，章节代码保留在模板中（注释态）便于恢复
		// 接口聚合前后对比（perf-init-agg）也已隐藏，章节同样以注释态保留
		{ id: 'perf-first-screen', label: '首屏拆解', icon: '🧩' },
		{ id: 'perf-jump-post-html', label: 'HTML 后阶段', icon: '🧱' },
		{ id: 'perf-segments-before', label: '四段·上线前', icon: '🧱' },
		{ id: 'perf-segments', label: '四段·现状', icon: '🧱' },
		{ id: 'perf-lcp', label: 'LCP 每日 TP95', icon: '📉' },
		{ id: 'perf-jump-lcp-mean', label: '中间页 LCP 均值', icon: '📊' },
		{ id: 'perf-jump-lcp-pv-uv', label: 'LCP PV/UV 分布', icon: '📈' },
		{ id: 'perf-lcp-weekly', label: 'LCP 周 TP95/均值', icon: '🗓️' },
		{ id: 'perf-lcp-saturday', label: '周六 LCP 对比', icon: '📅' },
		{ id: 'perf-jump-release', label: '中间页发布效果', icon: '⚖️' },
		{ id: 'perf-jump-samples', label: '中间页 LCP 逐样本', icon: '🧾' },
		{ id: 'perf-lcp-element', label: 'LCP 元素', icon: '🔍' },
		{ id: 'perf-trace', label: '现场链路', icon: '🧭' },
		{ id: 'perf-trace-prod', label: '生产复测', icon: '🔬' },
		{ id: 'perf-trace-prod2', label: '生产复测 · 第二次', icon: '🧪' },
		{ id: 'perf-trace-prod3', label: '生产复测 · 第五次', icon: '🧫' },
		{ id: 'perf-trace-prod4', label: '生产复测 · 第六次', icon: '🔬' },
		{ id: 'perf-trace-prod5', label: '生产复测 · 第七次', icon: '🧬' },
		{ id: 'perf-trace-prod6', label: '生产复测 · 第八次', icon: '🧪' },
		{ id: 'perf-trace-prod7', label: '生产复测 · 第九次·因私', icon: '🧳' },
		{ id: 'perf-trace-prod8', label: '生产复测 · 第十次', icon: '🔬' },
		{ id: 'perf-plan-1117', label: '酒店首屏优化方案', icon: '🛠️' },
		{ id: 'perf-plan', label: '优化', icon: '🛠️' },
		{ id: 'perf-notes', label: '口径', icon: '📝' }
	];

	const JUMP_LCP_SERIES = LCP_SERIES.filter((page) => page.key === 'jump');
	const aggregates = PAGE_ROUTES.map(pageAggregate);
	const orderAgg = aggregates.find((a) => a.key === 'order')!;

	// 概览卡数值全部由数据现算，避免与图表不一致。
	const jumpLcp = p95Of('jump', 'lcp');
	const jumpTti = p95Of('jump', 'tti');
	const jumpScore = vitalsSummary['jump']?.score ?? null;
	const orderTbt = p95Of('order', 'tbt');
	const orderTbt13 = hourlyAvg(vitalHour('order', 13), 'tbt');
	const orderResPct = orderAgg.cost ? (orderAgg.res / orderAgg.cost) * 100 : 0;

	let peakHour = 0;
	let peakLoads = 0;
	hourlyLoads('app').forEach((v, i) => {
		if (v != null && v > peakLoads) {
			peakLoads = v;
			peakHour = i;
		}
	});

	const ms = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v)} ms`);
	const num = (v: number) => Math.round(v).toLocaleString('en-US');

	// 汇总表：把详情页插到链路顺序中，并标注无 vitals。
	type TableRoute = RouteMeta & { noData?: boolean };
	const tableRoutes: TableRoute[] = [
		...VITALS_ROUTES.slice(0, 4),
		{ key: '__detail__', label: '详情', path: '/whotel/detail/:id', url: '', noData: true },
		...VITALS_ROUTES.slice(4)
	];

	function summaryRow(r: TableRoute) {
		if (r.noData) {
			return {
				route: r,
				lcp: null,
				tti: null,
				tbt: null,
				inp: null,
				fcp: null,
				ttfb: null,
				cls: null,
				samples: null,
				score: null
			};
		}
		return {
			route: r,
			lcp: p95Of(r.key, 'lcp'),
			tti: p95Of(r.key, 'tti'),
			tbt: p95Of(r.key, 'tbt'),
			inp: p95Of(r.key, 'inp'),
			fcp: p95Of(r.key, 'fcp'),
			ttfb: p95Of(r.key, 'ttfb'),
			cls: vitalsSummary[r.key]?.clsTP?.TP95 ?? null,
			samples: samplesOf(r.key, 'lcp'),
			score: vitalsSummary[r.key]?.score ?? null
		};
	}
	const summaryRows = tableRoutes.map(summaryRow);

	function metricStatus(key: VitalMetricKey, v: number | null): 'good' | 'warn' | 'poor' | '' {
		if (v == null) return '';
		const m = VITAL_METRICS.find((x) => x.key === key);
		if (!m) return '';
		return v <= m.good ? 'good' : v <= m.poor ? 'warn' : 'poor';
	}

	const pms = (route: string, hour: number, field: 'dnsTimeAvg' | 'connectTimeAvg' | 'firstByteTimeAvg' | 'resTimeAvg' | 'domTimeAvg' | 'fptTimeAvg' | 'costAvg') =>
		pageHour(route, hour)?.[field] ?? null;
	const vms = (route: string, hour: number, metric: VitalMetricKey) =>
		hourlyAvg(vitalHour(route, hour), metric);

	const anomalies: {
		hour: number;
		node: string;
		items: { label: string; value: string }[];
		note: string;
	}[] = [
		{
			hour: 0,
			node: '详情',
			items: [
				{ label: 'DNS', value: ms(pms('detailAll', 0, 'dnsTimeAvg')) },
				{ label: '首字节', value: ms(pms('detailAll', 0, 'firstByteTimeAvg')) },
				{ label: '白屏', value: ms(pms('detailAll', 0, 'fptTimeAvg')) },
				{ label: '总耗时', value: ms(pms('detailAll', 0, 'costAvg')) }
			],
			note: '155 次加载；DNS/首字节/白屏同时异常，该小时不参与全天均值计算（剔除后详情 DNS 62ms、首字节 351ms）'
		},
		{
			hour: 1,
			node: '详情',
			items: [{ label: '所有分段', value: '全为 0' }],
			note: '65 次加载但 DNS/TCP/首字节/资源/DOM 均为 0，判定为采集异常，不参与均值解释'
		},
		{
			hour: 13,
			node: '下单',
			items: [
				{ label: 'TBT 均值', value: ms(vms('order', 13, 'tbt')) },
				{ label: '资源加载', value: ms(pms('order', 13, 'resTimeAvg')) }
			],
			note: '203 次加载；全天 TBT 仅 4 条样本，13:00 的长任务把全天 TP95 拉满'
		},
		{
			hour: 17,
			node: '下单',
			items: [
				{ label: 'TBT 均值', value: ms(vms('order', 17, 'tbt')) },
				{ label: '资源加载', value: ms(pms('order', 17, 'resTimeAvg')) }
			],
			note: '256 次加载；资源加载接近 1s 且伴随长任务'
		},
		{
			hour: 17,
			node: '列表',
			items: [
				{ label: '白屏', value: ms(pms('list', 17, 'fptTimeAvg')) },
				{ label: 'DNS', value: ms(pms('list', 17, 'dnsTimeAvg')) },
				{ label: 'TCP', value: ms(pms('list', 17, 'connectTimeAvg')) },
				{ label: 'DOM', value: ms(pms('list', 17, 'domTimeAvg')) }
			],
			note: '345 次加载；与全应用 17:00 峰值 1918 次重合，DNS/TCP/DOM 同时抬升'
		},
		{
			hour: 18,
			node: '列表',
			items: [
				{ label: '白屏', value: ms(pms('list', 18, 'fptTimeAvg')) },
				{ label: 'DOM', value: ms(pms('list', 18, 'domTimeAvg')) },
				{ label: '总耗时', value: ms(pms('list', 18, 'costAvg')) }
			],
			note: '331 次加载；DOM 解析为全天最慢小时'
		},
		{
			hour: 18,
			node: '中间页',
			items: [
				{ label: 'LCP 均值', value: ms(vms('jump', 18, 'lcp')) },
				{ label: 'TTI 均值', value: ms(vms('jump', 18, 'tti')) },
				{ label: 'LCP TP95', value: ms(p95Of('jump', 'lcp')) }
			],
			note: '全天 LCP 最差小时；page_metric 自身分段仅 ~0.8s，差距来自跳转/重定向链'
		},
		{
			hour: 13,
			node: '中间页',
			items: [
				{ label: 'LCP 均值', value: ms(vms('jump', 13, 'lcp')) },
				{ label: 'TTI 均值', value: ms(vms('jump', 13, 'tti')) }
			],
			note: 'TTI 次差；同样表现为交互时间远高于加载阶段'
		},
		{
			hour: 15,
			node: '首页',
			items: [
				{ label: 'LCP 均值', value: ms(vms('home', 15, 'lcp')) },
				{ label: 'FCP 均值', value: ms(vms('home', 15, 'fcp')) }
			],
			note: '该小时仅 5 次加载，小样本，仅供参考'
		}
	];

	const RANGE_TEXT = `${PERF_DATE} 00:00–24:00 (UTC+8)`;
</script>

<PageIndex {index} />

<BusinessPage {business}>
	<!-- 概览 / 链路 / 指标 三节已隐藏（按需求不展示）
	<section class="metric-block" id="perf-overview">
		<h2>链路总览</h2>
		<p class="block-desc">
			{RANGE_TEXT} · 首页 → 中间页 → 列表 → 详情 → 下单 → 酒店订单。卡片数值为全天 TP95 或全天加权均值。
		</p>
		<div class="kpi-grid">
			<div class="kpi">
				<span class="kpi-label">最差体验节点 · 中间页</span>
				<span class="kpi-value bad">{ms(jumpLcp)}</span>
				<span class="kpi-sub">LCP TP95 · TTI TP95 {ms(jumpTti)} · 评分 {jumpScore ?? '—'}</span>
			</div>
			<div class="kpi">
				<span class="kpi-label">主线程阻塞 · 下单</span>
				<span class="kpi-value bad">{ms(orderTbt)}</span>
				<span class="kpi-sub">TBT TP95 · 13:00 均值 {ms(orderTbt13)}</span>
			</div>
			<div class="kpi">
				<span class="kpi-label">资源加载占比 · 下单</span>
				<span class="kpi-value warn">{orderResPct.toFixed(1)}%</span>
				<span class="kpi-sub">资源分段 {ms(orderAgg.res)}，全链路最高</span>
			</div>
			<div class="kpi">
				<span class="kpi-label">加载峰值 · 全应用</span>
				<span class="kpi-value ok">{hourLabel(peakHour)}</span>
				<span class="kpi-sub">{peakLoads.toLocaleString()} 次加载 · 当日最高小时</span>
			</div>
		</div>
		<div class="callout">
			<strong>先看结论：</strong>中间页的 vitals 远差于自身加载分段（LCP 5.35s vs 分段总计 0.86s），问题在跳转/鉴权链，
			不在资源下载；下单页资源加载占 60.6% 且 TBT 高，是资源与主线程双重瓶颈；详情页没有 vitals 样本，
			首字节 351ms 占实测总耗时 30.5%，是唯一服务端占主导的节点（已剔除 00:00 采集异常小时）。
		</div>
	</section>

	<section class="metric-block" id="perf-chain">
		<h2>页面加载链路：导航 → 生命周期</h2>
		<p class="block-desc">
			按「导航开始 → DNS → TCP/TLS → TTFB → HTML下载 → 解析DOM/CSS → FP → FCP → LCP → DCL → TTI → onLoad → 生命周期」排列。
			能测的节点给值并标口径；SGM 没有字段的节点标为未采集，只能近似的节点标为近似，不补值。
		</p>
		<PerfLifecycleChain routes={PAGE_ROUTES} />
	</section>

	<section class="metric-block" id="perf-vitals">
		<h2>各节点核心体验指标 TP95 对比</h2>
		<p class="block-desc">
			切换 LCP / TTI / TBT / INP / FCP / TTFB，柱色按 Web Vitals 阈值分级。数据来自 vitals summary 的全天 TP95。
		</p>
		<PerfVitalsBar routes={VITALS_ROUTES} />
		<div class="table-wrap">
			<table class="data-table">
				<thead>
					<tr>
						<th>节点</th>
						<th>路径</th>
						<th>LCP</th>
						<th>TTI</th>
						<th>TBT</th>
						<th>INP</th>
						<th>FCP</th>
						<th>TTFB</th>
						<th>CLS</th>
						<th>LCP 样本</th>
						<th>评分</th>
					</tr>
				</thead>
				<tbody>
					{#each summaryRows as row (row.route.key)}
						<tr class:no-data={row.route.noData}>
							<td>{row.route.label}</td>
							<td class="path">{row.route.path}</td>
							{#if row.route.noData}
								<td colspan="9" class="empty">无路由级 vitals 样本（/detail/:id 无法按 URL 聚合）</td>
							{:else}
								<td class={metricStatus('lcp', row.lcp)}>{ms(row.lcp)}</td>
								<td class={metricStatus('tti', row.tti)}>{ms(row.tti)}</td>
								<td class={metricStatus('tbt', row.tbt)}>{ms(row.tbt)}</td>
								<td class={metricStatus('inp', row.inp)}>{ms(row.inp)}</td>
								<td class={metricStatus('fcp', row.fcp)}>{ms(row.fcp)}</td>
								<td class={metricStatus('ttfb', row.ttfb)}>{ms(row.ttfb)}</td>
								<td>{row.cls == null ? '—' : row.cls.toFixed(3)}</td>
								<td>{row.samples ?? '—'}</td>
								<td>{row.score ?? '—'}</td>
							{/if}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<p class="table-note">TP95 为全天 summary 口径；样本列为 LCP 样本数。vitals 只在硬加载时采集，各路由样本量差异大。</p>
	</section>
	-->

	<!-- 评分雷达已隐藏（按需求不展示）
	<section class="metric-block" id="perf-scores">
		<h2>Web Vitals 分项评分雷达</h2>
		<p class="block-desc">
			SGM 对每项指标分级换算为 0–100 分，直接看各节点的短板；应用整体为虚线基线。
		</p>
		<PerfScoreRadar routes={VITALS_ROUTES} />
	</section>
	-->

	<HotelFirstScreenSection sectionId="perf-first-screen" fourStageHint />

	<HotelJumpPostHtml sectionId="perf-jump-post-html" />

	<section class="metric-block" id="perf-segments-before">
		<h2>页面四段链路（{PHASE_BEFORE_LABEL}）</h2>
		<p class="block-desc">
			这 7 天的页面 P95。接口没有 P95，标的是 P99。首页进列表是从首页搜到看见列表的整段等待。
		</p>
		<PerfPhaseStack cards={PHASE_BEFORE_CARDS} foot={PHASE_BEFORE_FOOT} />
	</section>

	<section class="metric-block" id="perf-segments">
		<h2>页面四段链路（{PHASE_P95_LABEL}）</h2>
		<p class="block-desc">
			各页一个分钟 P95。首页进列表是中间页与列表相加，用户感觉不到中间页。
		</p>
		<PerfPhaseStack cards={PHASE_CARDS} foot={PHASE_P95_FOOT} />
	</section>

	<!-- 接口聚合优化前后对比已隐藏（按需求不展示）
	<section class="metric-block" id="perf-init-agg">
		<h2>接口聚合优化前后对比（上线 {INIT_RELEASE_LABEL}）</h2>
		<p class="block-desc">
			聚合上线后的现状四段见上文。本节仍是上线前后的增量对比：首屏初始化的 7 个单接口被合并为一次
			getInitInfo 聚合请求后，首屏聚合段的串行链路耗时、请求数与单接口调用量各自怎么变。
			对比窗口 {INIT_COMPARE_LABEL}，所有数值由 api_metric / page_metric 原始桶现算。
		</p>
		<PerfInitAggregate />
	</section>
	-->

	<section class="metric-block" id="perf-lcp">
		<h2>各页面 LCP 每日 TP95（{LCP_WINDOW_LABEL}）</h2>
		<p class="block-desc">
			与酒店首页的 LCP 每日 TP95 同源：一页一图，一天一根柱，柱高为当天 vitals 日桶的 <code>lcpTP.TP95</code>，
			用来盯 LCP 的日间波动与是否长期劣化；只标最高 / 最低值，均值、TP75、良好率与样本数在悬停里看。
			日 TP95 会被当日 PV 拉动（周末量少，柱高普遍偏低），横比先看同星期。
			日桶的 TP95 与后面「逐条样本」算出的 P95 不是一套聚合，<strong>两套分位不能横比</strong>；详情页无路由级 vitals 样本，单独说明。
			需要抹平日波动看趋势时用下一节的周维度表。
		</p>
		<PerfLcpDaily />
	</section>

	<section class="metric-block" id="perf-jump-lcp-mean">
		<h2>中间页 /jump LCP 每日均值（{LCP_WINDOW_LABEL}）</h2>
		<p class="block-desc">
			只看中间页硬加载样本，一天一根柱，柱高取 SGM vitals 日桶的 <code>lcp</code> 日均值；
			同日 TP95、TP75、良好率与样本数保留在悬停中做对照。日桶缺失时留空，不补点。
			11-25 已按完整自然日统计。
		</p>
		<PerfLcpDaily pages={JUMP_LCP_SERIES} metric="mean" />
	</section>

	<section class="metric-block" id="perf-jump-lcp-pv-uv">
		<h2>中间页 /whotel/jump LCP PV / UV 分布（2026-11-14 ~ 11-15 · 500ms）</h2>
		<p class="block-desc">
			基于 2026-11-14～11-15 的 SGM vitals 逐条 LCP 明细，按 500ms 分桶统计 PV 与该桶去重 UV。PV 按 <code>uniqueId</code> 去重；UV 按 <code>userId</code> 去重、缺失时回退 <code>deviceId</code>。可切换两天合计或单日查看；横轴每个刻度为 500ms。
		</p>
		<HotelJumpLcpPvUv />
	</section>

	<section class="metric-block" id="perf-lcp-weekly">
		<h2>各页面 LCP 周 TP95 与均值（2026-10-12 ~ 2026-11-22）</h2>
		<p class="block-desc">
			以自然周为一个窗口（周一 00:00 ~ 下周一 00:00，UTC+8），每页每周调一次 <code>vitals_metric/summary</code>，
			TP95 直接取该周 <code>vitals_metric/summary</code> 返回的 <code>lcpTP.TP95</code>，不是把日柱的 TP95 再平均；不同窗口的 SGM 聚合数也不相等，不要跨表相减。表中 LCP 均值取同一周 summary 的 <code>lcp</code> 字段。
			周 TP95 用来判断「这一周是否整体变差」，日柱用来定位是哪一天；两者配合看。
		</p>
		<PerfLcpWeekly />
	</section>

	<section class="metric-block" id="perf-lcp-saturday">
		<h2>各页面 LCP 周六同时段对比（2026-10-17 ~ 2026-11-14）</h2>
		<p class="block-desc">
			从 10-17 起每个周六固定取 <strong>00:00–17:30（UTC+8）</strong>，每页每个窗口调一次
			<code>vitals_metric/summary</code>。表内列出 LCP 样本数、均值、TP50 / TP75 / TP90 / TP95、TP95 环比和 LCP 得分；
			这些字段直接取窗口返回的 <code>lcpTP</code>，不是对逐条样本重新排序，也不能与上方自然周表跨表相减。
			首页、列表的硬加载样本很少，带星号窗口只能看方向。
		</p>
		<PerfLcpSaturday />
	</section>

	<section class="metric-block" id="perf-jump-release">
		<h2>中间页 /jump：上线前后 LCP 对比（{JUMP_PRE_LABEL} vs {JUMP_POST_LABEL}）</h2>
		<p class="block-desc">
			上线指 10-30 下午全量的初始化接口聚合。两张表：表一按<strong>同星期单日</strong>对齐（周一配周一……周日配周日），
			列出当日 PV、LCP 样本数与日桶 TP95；表二做<strong>同钟点</strong>配对——两侧各取同样 7 天（5 个工作日 + 2 个周末），
			逐小时取桶、钟点内按 PV 加权，再对 08:00 ~ 23:00 共 16 个钟点等权平均，给出均值 / TP95 / &gt;4s 占比的前后对比与变好钟点数。
			日 TP95 与当日 PV 强相关，所以表一只看方向，幅度以表二为准；所有数值由日桶与小时桶原始数据现算，不补点。
		</p>
		<PerfJumpRelease />
	</section>

	<section class="metric-block" id="perf-jump-samples">
		<h2>中间页 /jump LCP 逐样本分析（{JUMP_LCP_LABEL}）</h2>
		<p class="block-desc">
			运营后台导出的 2026-10-29 单日 {JUMP_LCP.meta.samples.toLocaleString('en-US')} 条 LCP 样本（按 uniqueId 去重）。
			这里的分位直接对逐条样本排序计算，回答「这一天的真实分布与长尾来自哪里」，与上方 SGM 日桶不是一套分位。
		</p>
		<PerfJumpLcpSamples />
	</section>

	<section class="metric-block" id="perf-lcp-element">
		<h2>LCP 元素（2026-10-30 预发现场抓取）</h2>
		<p class="block-desc">
			SGM 不提供 LCP 元素，这一节是 Playwright 在预发环境带登录态实测的单次采样：回答「LCP 是哪个元素」，
			不回答「LCP 有多慢」。每张截图红框标出最终 LCP 元素的实际位置；首页、列表、详情可作为元素级归因，中间页与下单页抓取时页面不可用，已标注。
		</p>
		<PerfLcpElements />
	</section>

	<section class="metric-block" id="perf-trace">
		<h2>jump → list 首屏链路实测（2026-11-02 · 4× CPU · 单样本）</h2>
		<p class="block-desc">
			一次「进入中间页 → 落到列表」的完整瀑布：HAR 只勾了 Fetch/XHR（47 条），静态资源时间与 LCP 元素来自页面自上报的
			SGM 信标。回答「这 6.1 秒花在哪、LCP 前的串行链是谁挡了谁」，是单次采样的现场归因，
			与上方 SGM 日桶聚合不是同一套数字，不要直接对比。jwt 的 798ms 不是 jump 调的：jump 的 getToken
			命中了 URL 的 accessToken 捷径，列表 replace 后又用空 jwtToken 换了一次票。
		</p>
		<HotelJumpListTrace />
	</section>

	<section class="metric-block" id="perf-trace-prod">
		<h2>jump → list 生产复测（2026-11-09 · 4× CPU · 单样本）</h2>
		<p class="block-desc">
			同一条链路换到生产环境再抓一次：完整 HAR 158 条（含静态资源）+ SGM 信标 6 条。结论与 11-02 不同——
			<strong>LCP 只有 2332ms</strong>（地图面板在 jwt / 定位 / 搜索回来之前就用 URL 里的 cityId 画出了首帧），
			但 <strong>TTI 是 6488.8ms</strong>：LCP 之后的 4.16 秒里 hotel/search 一个人占 3392ms（wait 3358ms）。
			本次信标没有 dpa，LCP 元素是时间对齐推断；SGM 的 l[] 是长任务记录（各条 dur−50 相加 = TBT 652），不是 LCP，别把 6488.8 当成 LCP。
		</p>
		<HotelJumpListTraceProd />
	</section>

	<section class="metric-block" id="perf-trace-prod2">
		<h2>jump → list 生产复测 · 第二次（2026-11-09 16:37 · 4× CPU · 单样本）</h2>
		<p class="block-desc">
			同一份构建、同一城市，距上一次 18 分钟后再抓一次：完整 HAR 163 条 + SGM 信标 7 条。这次
			<strong>LCP 是 3776ms</strong>（地图首帧被排到了定位链和百度坐标转换之后，第一次是 2027ms 就画瓦片），
			<strong>TTI 反而只有 3641.7ms</strong>——它比 LCP 还早，因为主线程在等 hotel/search 时闲着。
			真正的「列表可用」是业务事件 <strong>hotel_search_success 9226.8ms</strong>：hotel/search 一个人等了 5589ms（响应只有 21KB）。
			两次相隔 18 分钟，LCP 差 1.44 秒、搜索差 2.24 秒，说明单样本只能看链路结构，不能当页面水位。
		</p>
		<HotelJumpListTraceProd2 />
	</section>

	<section class="metric-block" id="perf-trace-prod3">
		<h2>jump → list 生产复测 · 第五次（2026-11-13 01:04 · 4× CPU · 单样本）</h2>
		<p class="block-desc">
			同一构建（1.20261112.205937）的第五次采样，这次<strong>终于采到了 LCP：5812ms</strong>，dpa 指向列表第一张酒店卡片的照片，
			和 22:03 / 23:26 两次是同一个元素。录制跑到了 17.56s（LCP 信标在 17.47s 才发），所以前两次的「未采到」是采集时长问题，不是页面没有 LCP。
			完整 HAR 128 条（含 15 条 OPTIONS）+ SGM 信标 5 条。已上线的三条仍成立：全程<strong>无 csc/jwt</strong>、<strong>无地图瓦片</strong>、
			定位链 2186ms 起与 search 并行（locate_success 2744.5 远早于 search_success 5698.5）。
			关键路径 5812ms 里 <strong>hotel/search 一个人占 3448.2ms（59.3%），其中纯 wait 3405ms</strong>，是唯一决定水位的环节；
			LCP 5812 反而晚于 TTI 5752.5 和列表可用 5698.5——主线程先空出来，卡片图 5791 才批量起请求、5812 定格。
			两处老问题还在：<strong>listByCityCodeWithSceneCascading</strong> 同一 URL 仍发两次（1814→2028.5、1966→2172.6，各 200ms 级），
			search 在第二次回包 60ms 后才发出；jump 初始化 + 列表路由（含两次 listByCity）仍占 1.24s。与 11-09 是不同构建，差异不做版本归因。
		</p>
		<HotelJumpListTraceProd3 />
	</section>

	<section class="metric-block" id="perf-trace-prod4">
		<h2>jump → list 生产复测 · 第六次（2026-11-14 14:42 · 4× CPU · 单样本）</h2>
		<p class="block-desc">
			同构建（1.20261112.205937）再次采样：<strong>LCP 5516ms</strong>，dpa 仍是列表第一张酒店卡片的照片，
			比第五次的 5812ms 提前 296ms；<strong>TTI 5433.1ms</strong>、<strong>hotel_search_success 5380.1ms</strong>，也分别提前 319.4 / 318.4ms。
			完整 HAR 131 条（含 16 条 OPTIONS）+ SGM 信标 5 条。hotel/search 仍是唯一决定项：
			2377.9ms 发出、5368ms 回包，<strong>wait 2950ms，占 LCP 的 53.5%</strong>；响应只有 3.9KB gzip / 24.1KB 解码。
			回包后 63ms 长任务建卡，卡片图 5480ms 批量起请求，LCP 5516ms 定格在 TTI 之后 82.9ms。
			结构性问题没有消失：<strong>listByCityCodeWithSceneCascading 同 URL 仍发两次</strong>（1975–2196.3、2146.5–2363.3），
			<strong>getInitInfo 第二次仍在 list 契约里</strong>（2139.2–2291.9），jump 初始化两批之间空 222ms、最后接口结束到 replace 又空 147ms。
			TTFB / FCP / TBT / onLoad 比第五次回升，说明单样本的文档与网络波动不能忽略；同构建的 LCP 改善主要跟随 search wait 下降。
		</p>
		<HotelJumpListTraceProd4 />
	</section>

	<section class="metric-block" id="perf-trace-prod5">
		<h2>jump → list 生产复测 · 第七次（2026-11-16 12:39 · 4× CPU · 单样本）</h2>
		<p class="block-desc">
			构建已升级到 <strong>1.20261114.230524</strong>。<strong>LCP 2868ms</strong>，dpa 仍是列表第一张酒店卡片的照片，
			比第六次的 5516ms 提前 2648ms；<strong>TTI 2829.5ms</strong>、<strong>hotel_search_success 2775.6ms</strong>，
			分别提前 2603.6 / 2604.5ms。完整 HAR 126 条（含 16 条 OPTIONS）+ SGM 信标 5 条。
			这次最大的变化是 <strong>hotel/search 从 2990.1ms 降到 545.7ms（wait 2950 → 491ms）</strong>，
			搜索不再是数秒瓶颈；但 LCP 里 0–1722.6ms（60.1%）仍在 jump 段，jump 初始化 629.8ms、FCP 812ms。
			结构性问题仍在：<strong>listByCityCodeWithSceneCascading 同 URL 又发两次</strong>（1741–1950.8、2004–2199.1），
			<strong>getInitInfo 第二次 145.4ms</strong>，仍有 16 次 OPTIONS。本次定位失败（hotel_locate_failed 2457.6ms），
			不阻塞 search；TBT 440ms 反而比第六次高 61ms。构建和网络均变化，单样本差异不能全部归因于版本。
		</p>
		<HotelJumpListTraceProd5 />
	</section>

	<section class="metric-block" id="perf-trace-prod6">
		<h2>jump → list 生产复测 · 第八次（2026-11-16 13:32 · 4× CPU · 关键词“汉庭” · 单样本）</h2>
		<p class="block-desc">
			同一构建 <strong>1.20261114.230524</strong> 的关键词样本：URL 搜索词为“汉庭”、<code>tripPoiQueryType=3</code>。
			<strong>LCP 2704ms</strong>，dpa 仍是列表第一张酒店卡片的照片，比第七次的 2868ms 再提前 164ms；
			<strong>FCP 680ms</strong>、<strong>TTI 2655.8ms</strong>、<strong>TBT 289ms</strong>、<strong>onLoad 1301.6ms</strong>，
			分别比第七次提前 132 / 173.7 / 151 / 187.1ms。完整 HAR 126 条（含 16 条 OPTIONS）+ SGM 信标 5 条。
			<strong>hotel/search 515.8ms（wait 475.1ms）</strong>，与第七次 545.7ms 基本同量级；
			这次 LCP 改善主要跟随 FCP 与整体网络/主线程波动，不是搜索接口再大幅下降。
			结构性问题仍在：<strong>listByCityCodeWithSceneCascading 同 URL 又发两次</strong>（1697–1905.7、1839–2052.9）、
			<strong>getInitInfo 第二次 139.3ms</strong>、16 次 OPTIONS；本次定位仍失败（hotel_locate_failed 2263.3ms）。
			LCP 之后最慢一张卡片图到 3052.4ms，尾部补图 348.4ms。单样本且搜索场景不同，差异不全部归因于关键词。
		</p>
		<HotelJumpListTraceProd6 />
	</section>

	<section class="metric-block" id="perf-trace-prod7">
		<h2>jump → list 生产复测 · 第九次·因私场景（2026-11-16 13:44 · 4× CPU · 关键词“汉庭” · 单样本）</h2>
		<p class="block-desc">
			URL <code>category=1</code>，埋点为 <code>personal_travel</code>，与第八次是同一构建
			<strong>1.20261114.230524</strong>、同样搜索“汉庭”，但切到因私场景。
			<strong>LCP 2844ms</strong>，dpa 仍是列表第一张酒店卡片图，比第八次慢 140ms；
			<strong>TTI 2796.4ms</strong>、<strong>TBT 528ms</strong>、<strong>onLoad 1522.9ms</strong>，
			分别慢 140.6 / 239 / 221.3ms。FCP 676ms、TTFB 50.4ms，与第八次基本一致。
			完整 HAR 125 条（含 16 条 OPTIONS）+ SGM 信标 6 条。
			主要回退来自两次 listByCity 从约 0.21s 拉长到 0.37–0.38s、hotel/search 从 515.8ms 增至 560.6ms，
			以及 TBT 增加 239ms。因私场景仍加载 getInitInfo、canPay、rank、applicationForm、banner 等企业配置链，
			需要确认哪些是因私无依赖请求；本次定位仍失败（hotel_locate_failed 2142.6ms）。
			结构性问题仍在：listByCity ×2、getInitInfo ×2、16 次 OPTIONS。
		</p>
		<HotelJumpListTraceProd7 />
	</section>

	<section class="metric-block" id="perf-trace-prod8">
		<h2>jump → list 生产复测 · 第十次（2026-11-23 16:29 · 4× CPU · 因私 · 单样本）</h2>
		<p class="block-desc">
			构建升级到 <strong>1.20261118.205830</strong>，URL <code>category=1</code>、空关键词。
			<strong>LCP 3428ms</strong>，dpa 指向列表第 2 个酒店卡片图；比第九次因私样本慢 584ms。
			前端准备实际更快：FCP 636ms（−40ms）、jump 初始化 636.7ms（−45.8ms）、两次 listByCity 各快约 0.12s，search 发出提前 336ms。
			但 <strong>hotel/search 涨到 1453.4ms，其中 wait 1411.5ms，占 LCP 42.4%</strong>，直接抵消并超过前端收益。
			自定义埋点已记录 <code>searchScene=lcp</code>、<code>durationMs=1457</code>、<code>inLcpChain=true</code>。
			结构问题仍在：listByCity ×2、getInitInfo ×2、16 次 OPTIONS；13 个 tmc-flow-director 预检响应均没有
			<code>Access-Control-Max-Age</code>。定位仍失败，但与 search 并行，不在串行关键路径。
		</p>
		<HotelJumpListTraceProd8 />
	</section>

	<section class="metric-block" id="perf-plan-1117">
		<h2>酒店首屏优化方案</h2>
		<p class="block-desc">
			基于 11-13 / 11-14 生产 trace、11-14 LCP 元素分布和 11-15 日桶，按「后端等待 → 首屏图片 → 重复请求 → 包体与主线程」给出后续动作。
			收益为链路估算，不能简单相加；地图懒初始化后的 LCP 元素已经切换到酒店卡片图，需要单独建立基线。
		</p>
		<HotelOptimizationPlan1117 />
	</section>

	<section class="metric-block" id="perf-plan">
		<h2>每页优化方案</h2>
		<p class="block-desc">
			按「四段归因 → 接口链 → LCP 日柱」给出每个页面的优先动作：先解决影响 LCP 的，再解决影响「可提交」的。
			P0 是体验最差且动作明确的一页，P2 是当前达标、以不回退为目标的页面。
		</p>
		<PerfOptimizePlan />
	</section>

	<!-- 时序 / 加载量 已隐藏（按需求不展示）
	<section class="metric-block" id="perf-hourly">
		<h2>逐小时体验指标时序</h2>
		<p class="block-desc">
			小时均值（非 P95）：单路由单小时样本常只有几条，小时 P95 会被单条样本主导。缺失小时断线，不补点。
		</p>
		<PerfHourlyChart routes={VITALS_ROUTES} />
	</section>

	<section class="metric-block" id="perf-loads">
		<h2>逐小时加载量</h2>
		<p class="block-desc">各页面路由堆叠 + 应用整体虚线，用于判断分段耗时抬升是否与流量高峰重合。</p>
		<PerfHourlyLoads routes={PAGE_ROUTES} />
	</section>
	-->

	<!-- 异常小时定位已隐藏（按需求不展示）
	<section class="metric-block" id="perf-anomaly">
		<h2>异常小时定位</h2>
		<p class="block-desc">按小时桶定位的尖峰与采集异常，数值均为原值，未做平滑或修正。</p>
		<div class="table-wrap">
			<table class="data-table anomaly">
				<thead>
					<tr>
						<th>时间</th>
						<th>节点</th>
						<th>关键数值</th>
					</tr>
				</thead>
				<tbody>
					{#each anomalies as a (a.hour + a.node + a.items[0].label)}
						<tr>
							<td>{hourLabel(a.hour)}</td>
							<td>{a.node}</td>
							<td>
								<div class="items">
									{#each a.items as item (item.label)}
										<span class="item"><span class="item-label">{item.label}</span> {item.value}</span>
									{/each}
								</div>
								<p class="anomaly-note">{a.note}</p>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
	-->

	<section class="metric-block" id="perf-notes">
		<h2>口径、限制与建议</h2>
		<div class="notes-grid">
			<div class="note-card">
				<h3>数据口径</h3>
				<ul>
					<li>vitals 为 Web Vitals TP95（summary）口径。</li>
					<li>page_metric 为各阶段平均耗时；全天值按小时 total 加权，字段为 0 的小时视为该字段无样本、不计入均值（DNS/TCP/跳转 的 0 可能是真实值，保留）。</li>
					<li>详情页 00:00 判定为采集异常，不参与全天均值计算，原值仍保留在数据文件中。</li>
					<li>24:00 边界桶属于 10-16 00:00，已在数据模块排除；缺口不补点、不改写。</li>
					<li>详情页用 url_like 子串 <code>whotel/detail</code> 覆盖参数化路由；vitals 无对应聚合。</li>
					<li>上线前四段取 {PHASE_BEFORE_LABEL} 真分钟桶：页面分段是有样本的分钟耗时按加载次数加权后的 P95，分段为 0 的分钟不算样本。接口没有 P95，用各分钟 tp99 按调用次数加权后的 P99。首页进列表是从首页搜到看见列表的整段等待。可用场景这 7 天没有调用。</li>
					<li>现状四段取 {PHASE_P95_LABEL} 真分钟桶：每个数字是分钟均值按次数加权后的 P95，一个数，不是逐分钟曲线，也不是请求级 TP95。接口段按现状代码串行相加、并行取最大；并行旁路不计入。未采集节点不补 0。</li>
					<li>首屏拆解只出「中间页进入列表」主链路，取 {HOTEL_FIRST_SCREEN_LABEL} 多个窗口（可切换）jump URL 的真分钟桶：阈值取 jump 的 <code>vitals_metric/summary</code> LCP TP95，再对 LCP≥阈值的尾部分钟求均值。jump URL 的 LCP 元素实际是列表页酒店卡片，但列表页硬导航 LCP 样本少、不是用户真实 replace 链路，因此不池化、不合并、不参与阈值。①/② 只用 jump 页自身 page_metric；SPA replace 后的 route chunk、高德/百度、卡片图片和绘制留在残差。③ 接口段补到列表运行期：hotel/search 为主，并与 hotel/filter/list、locationCategory、findLandmarkByCategory 同组取最大，避免并行重复相加。接口用分钟 avg，不是 P99。可用场景未采集，接口段是下限。完整口径见 <code>docs/hotel-first-screen-caliber.md</code>。</li>
					<li>四段合计是四段 P95 相加，用来看占比。页面分段在浏览器里会重叠，这个合计不是一次访问的墙上时间。接口 P95 含该接口的全部调用，不只是首屏那一次。</li>
					<li>LCP 日柱取日桶的 LCP TP95（不是均值）；日桶不带样本数，区间值是各日 TP95 再平均。图上只有柱，不叠折线、不画 2500 / 4000ms 阈值线与发布参考线。样本很少时 SGM 分位会退化到接近均值（列表/下单的 TP75≈TP95 即旁证）。边界桶按 UTC+8 自然日剔除；原始日桶取到 {LCP_WINDOW_END_LABEL}；11-25 已按完整自然日统计。</li>
					<li>LCP 周 TP95 以自然周（周一 00:00 ~ 下周一 00:00，UTC+8）为一个 <code>vitals_metric/summary</code> 窗口，直接取该窗口返回的 <code>lcpTP.TP95</code>，不是各日 TP95 再平均；与日柱是不同窗口的 SGM 聚合，不能跨表相减。24 个周窗口里 21 个的 TP90 与 TP95 完全相等（其余最大差 4.2 ms），尾部分位反复落到同一档，TP95 只能比趋势与量级。</li>
					<li>PV 日桶取同窗口 <code>page_metric</code> 日桶的 <code>total</code>（页面加载次数），不是业务 PV：SGM 无独立 PV 接口，SPA 软导航不一定计入，仅用于看量级。已不再画在日柱图上，数据与 <code>LcpDay.pv</code> 字段保留。</li>
					<li>LCP 样本数取 <code>vitals_metric/summary</code> 单日窗口的 <code>lcpTotal</code>：vitals 日桶没有样本数字段，summary 才有；逐日单日查询与日桶同一天，7 天分块汇总的 <code>lcpTotal</code> 实测等于逐日之和。它远小于 PV（软导航不产生 LCP 样本），现在只在日柱 tooltip 里显示，不再画折线。</li>
				</ul>
			</div>
			<div class="note-card">
				<h3>能力边界</h3>
				<ul>
					<li>SGM 不提供 LCP 元素选择器。10-30 已用 <code>scripts/capture_lcp.sh</code> 在预发带登录态抓了一轮：首页/列表/详情拿到了元素（内容容器 / 百度地图瓦片 / 背景图容器），但这是单次采样，只说明元素类型，不代表 SGM 的 LCP 时长分布。</li>
					<li>中间页与下单页的元素抓取无效：裸 <code>/whotel/jump</code> 无城市/日期参数时几乎空白（只剩 18×18 客服图标），裸 <code>/whotel/order</code> 缺订单上下文会弹「此酒店无法预订」。这两页仍需带参重抓，当前只按分段与接口归因。</li>
					<li>SGM 不提供单条长任务明细，TBT 是长任务总阻塞时间的近似。</li>
					<li>SPA 软导航不触发硬加载，故首页/列表/详情的 vitals 样本远少于 page_metric 的 total。</li>
					<li>page_metric 段间在浏览器里并行：资源加载会跨过白屏，接口与 onLoad 也常重叠，所以四段合计不是瀑布墙上时间。</li>
					<li>中间页、列表页的串行和并行按聚合上线后的 Jump.js / HotelList.js 阅读：带日期时中间页不等差标就跳列表；列表页的 getInitInfo 不挡搜索。下单页同组里清单没写明的相邻调用仍按并行取最大。</li>
				</ul>
			</div>
			<div class="note-card">
				<h3>建议下一步</h3>
				<ul>
					<li>补齐两页元素抓取：中间页带城市/日期参数、下单页带真实 <code>orderId</code>/房型（或从详情点击下单走完流程）再跑 <code>scripts/capture_lcp.sh</code>；首页/列表/详情建议再抓 2–3 次，确认元素在多数据态下稳定。</li>
					<li>对中间页抓一次 Performance trace，确认 5.3s LCP 与 0.86s 分段之间的跳转/鉴权链。</li>
					<li>对下单页 13:00 / 17:00 抓 trace，定位 5.99s TBT 背后的长任务与资源。</li>
					<li>前端补 <code>PerformanceObserver</code> 上报 LCP element 与长任务明细，才能从阶段级归因到元素/函数级。</li>
					<li>列表页 17–19 时高峰的 DNS/TCP 抬升，优先排查域名解析与连接复用。</li>
				</ul>
			</div>
		</div>
	</section>
</BusinessPage>

<style>
	.metric-block {
		margin-top: 28px;
	}
	.metric-block h2 {
		font-size: 17px;
		font-weight: 600;
		margin: 0 0 6px;
	}
	.block-desc {
		font-size: 13px;
		color: var(--muted);
		margin: 0 0 16px;
		line-height: 1.6;
		overflow-wrap: break-word;
	}
	.block-desc code {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 12px;
		color: var(--accent);
		background: rgba(77, 208, 225, 0.08);
		padding: 1px 4px;
		border-radius: 4px;
	}
	/* 概览 / 指标 / 异常 等章节隐藏后以下样式暂不生效，随章节一起保留便于恢复
	.kpi-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 12px;
	}
	.kpi {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 14px 16px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.kpi-label {
		font-size: 12px;
		color: var(--muted);
	}
	.kpi-value {
		font-size: 24px;
		font-weight: 600;
		line-height: 1.15;
	}
	.kpi-value.bad {
		color: #f87171;
	}
	.kpi-value.warn {
		color: #fbbf24;
	}
	.kpi-value.ok {
		color: var(--accent);
	}
	.kpi-sub {
		font-size: 11px;
		color: var(--muted);
		line-height: 1.5;
	}
	.callout {
		margin-top: 14px;
		background: rgba(77, 208, 225, 0.07);
		border: 1px solid rgba(77, 208, 225, 0.24);
		border-radius: 10px;
		padding: 12px 14px;
		font-size: 13px;
		line-height: 1.7;
		color: var(--fg);
	}
	.table-wrap {
		margin-top: 16px;
		overflow-x: auto;
		border: 1px solid var(--border);
		border-radius: 12px;
	}
	.data-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
		min-width: 780px;
	}
	.data-table th,
	.data-table td {
		padding: 9px 10px;
		text-align: right;
		border-bottom: 1px solid var(--border);
		white-space: nowrap;
	}
	.data-table th {
		color: var(--muted);
		font-weight: 500;
		background: rgba(255, 255, 255, 0.02);
		text-align: right;
	}
	.data-table th:first-child,
	.data-table th:nth-child(2),
	.data-table td:first-child,
	.data-table td.path {
		text-align: left;
	}
	.data-table tbody tr:last-child td {
		border-bottom: none;
	}
	.data-table tbody tr:hover {
		background: rgba(255, 255, 255, 0.025);
	}
	.data-table td.good {
		color: #34d399;
	}
	.data-table td.warn {
		color: #fbbf24;
	}
	.data-table td.poor {
		color: #f87171;
		font-weight: 500;
	}
	.data-table td.path {
		color: var(--muted);
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 11px;
	}
	.data-table tr.no-data td {
		color: var(--muted);
	}
	.data-table td.empty {
		text-align: left;
		color: var(--muted);
		font-style: italic;
	}
	.table-note {
		font-size: 11px;
		color: var(--muted);
		margin: 8px 0 0;
	}
	.data-table.anomaly {
		min-width: 640px;
	}
	.data-table.anomaly th:nth-child(3),
	.data-table.anomaly td:nth-child(3) {
		text-align: left;
		white-space: normal;
	}
	.items {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 12px;
	}
	.item {
		font-size: 12px;
		color: var(--fg);
	}
	.item-label {
		color: var(--muted);
	}
	.anomaly-note {
		margin: 6px 0 0;
		font-size: 11px;
		color: var(--muted);
		line-height: 1.6;
	}
	*/
	.notes-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 12px;
	}
	.note-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 16px 18px;
	}
	.note-card h3 {
		font-size: 14px;
		font-weight: 600;
		margin: 0 0 10px;
	}
	.note-card ul {
		margin: 0;
		padding-left: 18px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.note-card li {
		font-size: 12px;
		color: var(--muted);
		line-height: 1.65;
	}
	.note-card code {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 11px;
		color: var(--accent);
		background: rgba(77, 208, 225, 0.08);
		padding: 1px 4px;
		border-radius: 4px;
	}
	@media (max-width: 1100px) {
		/* .kpi-grid 随概览章节一起隐藏
		.kpi-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		*/
		.notes-grid {
			grid-template-columns: 1fr;
		}
	}
	/* @media (max-width: 600px) {
		.kpi-grid {
			grid-template-columns: 1fr;
		}
	} */
</style>
