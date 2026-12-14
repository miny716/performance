<script lang="ts">
	import BusinessPage from '$lib/components/BusinessPage.svelte';
	import ApiTp99Chart from '$lib/components/ApiTp99Chart.svelte';
	import HotelFirstScreenSection from '$lib/components/HotelFirstScreenSection.svelte';
	import PerfLcpDaily from '$lib/components/PerfLcpDaily.svelte';
	import HotelJumpLcpCategoryTable from '$lib/components/HotelJumpLcpCategoryTable.svelte';
	import HotelJumpOptimizationLcp from '$lib/components/HotelJumpOptimizationLcp.svelte';
	import HotelJumpLcpCategoryDistribution from '$lib/components/HotelJumpLcpCategoryDistribution.svelte';
	import HotelJumpLcpWaterfall from '$lib/components/HotelJumpLcpWaterfall.svelte';
	import PerfLcpWeekly from '$lib/components/PerfLcpWeekly.svelte';
	import HotelJumpLcpPvUv from '$lib/components/HotelJumpLcpPvUv.svelte';
	import HotelSearchSgmCompare from '$lib/components/HotelSearchSgmCompare.svelte';
	import HotelSearchApiSceneAnalysis from '$lib/components/HotelSearchApiSceneAnalysis.svelte';
	import PageIndex from '$lib/components/PageIndex.svelte';
	import type { IndexItem } from '$lib/stores/page-index';
	import { getBusiness } from '$lib/data/perf';
	import { LCP_SERIES, LCP_WINDOW_LABEL } from '$lib/data/hotel-perf-window';
	// 数据 import 进 bundle（不 fetch 静态 /data/，避免部署不 serve data 目录时 404）。
	// 服务端数据统一来自 tmc-flow-director接口性能耗时_20261012-20261018_每分钟.xlsx，每个 sheet 一个接口。
	import hotelSearchServerData from '../../data/hotel/server/hotelSearch-tp99-minute-20261012-20261018.json';
	import hotelFilterListServerData from '../../data/hotel/server/hotelFilterList-tp99-minute-20261012-20261018.json';
	import hotelLocationCategoryServerData from '../../data/hotel/server/hotelLocationCategory-tp99-minute-20261012-20261018.json';
	import hotelDetailServerData from '../../data/hotel/server/hotelDetail-tp99-minute-20261012-20261018.json';
	import hotelImagesServerData from '../../data/hotel/server/hotelImages-tp99-minute-20261012-20261018.json';
	import hotelRatePlansServerData from '../../data/hotel/server/hotelRatePlans-tp99-minute-20261012-20261018.json';
	import validateOrderServerData from '../../data/hotel/server/validateOrder-tp99-minute-20261012-20261018.json';
	import calculateAmountServerData from '../../data/hotel/server/calculateAmount-tp99-minute-20261012-20261018.json';
	import checkOrderInfoServerData from '../../data/hotel/server/checkOrderInfo-tp99-minute-20261012-20261018.json';
	import getVpUserIdsServerData from '../../data/hotel/server/getVpUserIds-tp99-minute-20261012-20261018.json';
	import getPayTypeListServerData from '../../data/hotel/server/getPayTypeList-tp99-minute-20261012-20261018.json';
	import hotelSearchSgmData from '../../data/hotel/sgm/hotelSearch-tp99-minute-20261012-20261018.json';
	import hotelFilterListSgmData from '../../data/hotel/sgm/hotelFilterList-tp99-minute-20261012-20261018.json';
	import hotelLocationCategorySgmData from '../../data/hotel/sgm/hotelLocationCategory-tp99-minute-20261012-20261018.json';
	import hotelDetailSgmData from '../../data/hotel/sgm/hotelDetail-tp99-minute-20261012-20261018.json';
	import hotelImagesSgmData from '../../data/hotel/sgm/hotelImages-tp99-minute-20261012-20261018.json';
	import hotelRatePlansSgmData from '../../data/hotel/sgm/hotelRatePlans-tp99-minute-20261012-20261018.json';
	import validateOrderSgmData from '../../data/hotel/sgm/validateOrder-tp99-minute-20261012-20261018.json';
	import calculateAmountSgmData from '../../data/hotel/sgm/calculateAmount-tp99-minute-20261012-20261018.json';
	import checkOrderInfoSgmData from '../../data/hotel/sgm/checkOrderInfo-tp99-minute-20261012-20261018.json';
	import getVpUserIdsSgmData from '../../data/hotel/sgm/getVpUserIds-tp99-minute-20261012-20261018.json';
	import getPayTypeListSgmData from '../../data/hotel/sgm/getPayTypeList-tp99-minute-20261012-20261018.json';

	const business = getBusiness('hotel')!;

	type ServerJson =
		| typeof hotelSearchServerData
		| typeof hotelFilterListServerData
		| typeof hotelLocationCategoryServerData
		| typeof hotelDetailServerData
		| typeof hotelImagesServerData
		| typeof hotelRatePlansServerData
		| typeof validateOrderServerData
		| typeof calculateAmountServerData
		| typeof checkOrderInfoServerData
		| typeof getVpUserIdsServerData
		| typeof getPayTypeListServerData;
	type SgmJson =
		| typeof hotelSearchSgmData
		| typeof hotelFilterListSgmData
		| typeof hotelLocationCategorySgmData
		| typeof hotelDetailSgmData
		| typeof hotelImagesSgmData
		| typeof hotelRatePlansSgmData
		| typeof validateOrderSgmData
		| typeof calculateAmountSgmData
		| typeof checkOrderInfoSgmData
		| typeof getVpUserIdsSgmData
		| typeof getPayTypeListSgmData;

	interface ChartConfig {
		id: string;
		label: string;
		icon: string;
		title: string;
		desc: string;
		serverData: ServerJson;
		sgmData: SgmJson | null;
		caliberNote: string;
	}

	const RANGE_TEXT = '2026-10-12 ~ 2026-10-18 (UTC+8)';
	const dualNote = (sgmPath: string) =>
		`服务端口径来自后端重新生成的 tmc-flow-director 每分钟耗时（Excel）；SGM 口径来自 BTripHotel ${sgmPath} 按小时分块查询合并的真分钟桶。10-12 11:00-19:00 为整应用真实采集缺口；SGM 线其他断开处为该时段无 SGM 分钟桶（采集缺口或无流量），非绘图错误。`;

	const charts: ChartConfig[] = [
		{
			id: 'hotelSearch-tp99',
			label: '搜索',
			icon: '🔍',
			title: 'hotel/search 搜索接口分钟级 TP99 双口径对比',
			desc: 'hotel/search 酒店列表搜索接口，按关键词/条件返回酒店列表，分钟级 TP99 服务端统计与 SGM 监控两个口径同图对比。',
			serverData: hotelSearchServerData,
			sgmData: hotelSearchSgmData,
			caliberNote: dualNote('hotel/search')
		},
		{
			id: 'hotelFilterList-tp99',
			label: '筛选',
			icon: '🧭',
			title: 'hotel/filter/list 筛选接口分钟级 TP99 双口径对比',
			desc: 'hotel/filter/list 列表筛选项接口，返回酒店列表页可用的筛选条件与选项，分钟级 TP99 服务端统计与 SGM 监控两个口径同图对比。',
			serverData: hotelFilterListServerData,
			sgmData: hotelFilterListSgmData,
			caliberNote: dualNote('hotel/filter/list')
		},
		{
			id: 'hotelLocationCategory-tp99',
			label: '位置',
			icon: '📍',
			title: 'hotel/bim/locationCategory 位置接口分钟级 TP99 双口径对比',
			desc: 'hotel/bim/locationCategory 位置类目接口，返回行政区/商圈等位置分类数据，分钟级 TP99 服务端统计与 SGM 监控两个口径同图对比。',
			serverData: hotelLocationCategoryServerData,
			sgmData: hotelLocationCategorySgmData,
			caliberNote: dualNote('hotel/bim/locationCategory')
		},
		{
			id: 'hotelDetail-tp99',
			label: '详情',
			icon: '🏨',
			title: 'hotel/detail 详情接口分钟级 TP99 双口径对比',
			desc: 'hotel/detail 酒店详情接口，返回酒店基础信息与详情页数据，分钟级 TP99 服务端统计与 SGM 监控两个口径同图对比。',
			serverData: hotelDetailServerData,
			sgmData: hotelDetailSgmData,
			caliberNote: dualNote('hotel/detail')
		},
		{
			id: 'hotelImages-tp99',
			label: '图片',
			icon: '🖼️',
			title: 'hotel/images 图片接口分钟级 TP99 双口径对比',
			desc: 'hotel/images 酒店图片接口，返回酒店图片资源列表，分钟级 TP99 服务端统计与 SGM 监控两个口径同图对比。',
			serverData: hotelImagesServerData,
			sgmData: hotelImagesSgmData,
			caliberNote: dualNote('hotel/images')
		},
		{
			id: 'hotelRatePlans-tp99',
			label: '查报价',
			icon: '💲',
			title: 'hotelRatePlans 查报价接口分钟级 TP99 双口径对比',
			desc: 'hotel/hotelRatePlans 查报价接口，返回酒店详情页房型与报价计划，分钟级 TP99 服务端统计与 SGM 监控两个口径同图对比。',
			serverData: hotelRatePlansServerData,
			sgmData: hotelRatePlansSgmData,
			caliberNote: dualNote('hotel/hotelRatePlans')
		},
		{
			id: 'validateOrder-tp99',
			label: '验价',
			icon: '✅',
			title: 'validateOrder 验价接口分钟级 TP99 双口径对比',
			desc: 'mallHotelOrderWeb/validateOrder 验价接口，校验所选房型报价（价格、库存）是否仍然有效，分钟级 TP99 服务端统计与 SGM 监控两个口径同图对比。',
			serverData: validateOrderServerData,
			sgmData: validateOrderSgmData,
			caliberNote: dualNote('mallHotelOrderWeb/validateOrder')
		},
		{
			id: 'calculateAmount-tp99',
			label: '算价',
			icon: '🧮',
			title: 'calculateAmount 算价接口分钟级 TP99 双口径对比',
			desc: 'mallHotelOrderWeb/calculateAmount 订单金额计算接口，下单前试算订单金额与优惠，分钟级 TP99 服务端统计与 SGM 监控两个口径同图对比。',
			serverData: calculateAmountServerData,
			sgmData: calculateAmountSgmData,
			caliberNote: dualNote('mallHotelOrderWeb/calculateAmount')
		},
		{
			id: 'checkOrderInfo-tp99',
			label: '订单',
			icon: '📋',
			title: 'checkOrderInfo 订单信息接口分钟级 TP99 双口径对比',
			desc: 'mallHotelOrderWeb/checkOrderInfo 订单信息校验接口，提交订单前校验入住人、行程等信息，分钟级 TP99 服务端统计与 SGM 监控两个口径同图对比。',
			serverData: checkOrderInfoServerData,
			sgmData: checkOrderInfoSgmData,
			caliberNote: dualNote('mallHotelOrderWeb/checkOrderInfo')
		},
		{
			id: 'getVpUserIds-tp99',
			label: '用户 ID',
			icon: '🆔',
			title: 'getVpUserIds 用户 ID 接口分钟级 TP99 双口径对比',
			desc: 'mallHotelOrderWeb/getVpUserIds 接口，返回当前场景关联的 VP 用户 ID 列表，分钟级 TP99 服务端统计与 SGM 监控两个口径同图对比。',
			serverData: getVpUserIdsServerData,
			sgmData: getVpUserIdsSgmData,
			caliberNote: dualNote('mallHotelOrderWeb/getVpUserIds')
		},
		{
			id: 'getPayTypeList-tp99',
			label: '支付',
			icon: '💳',
			title: 'getPayTypeList 支付方式接口分钟级 TP99 双口径对比',
			desc: 'mallHotelOrderWeb/getPayTypeList 支付方式列表接口，返回当前订单可用的支付方式，分钟级 TP99 服务端统计与 SGM 监控两个口径同图对比。',
			serverData: getPayTypeListServerData,
			sgmData: getPayTypeListSgmData,
			caliberNote: dualNote('mallHotelOrderWeb/getPayTypeList')
		}
	];

	const JUMP_LCP_SERIES = LCP_SERIES.filter((page) => page.key === 'jump');

	const index: IndexItem[] = [
		{ id: 'hotel-first-screen', label: '首屏拆解', icon: '⏱️' },
		{ id: 'hotel-lcp-daily', label: 'LCP 每日 TP95', icon: '📊' },
		{ id: 'hotel-jump-lcp-mean', label: '中间页 LCP 均值', icon: '📈' },
		{ id: 'hotel-jump-lcp-category-table', label: '因公/因私 · 中间页 LCP P95/TP95/均值', icon: '🧾' },
		{ id: 'hotel-jump-lcp-waterfall', label: '单次访问瀑布 · 四段拆解', icon: '🌊' },
		{ id: 'hotel-jump-optimization', label: '中间页优化动作', icon: '🛠️' },
		{ id: 'hotel-jump-lcp-pv-uv', label: 'LCP PV/UV 分布', icon: '📊' },
		{ id: 'hotel-jump-lcp-weekly', label: 'LCP 周 TP95/均值', icon: '🗓️' },
		{ id: 'hotel-search-sgm-compare', label: 'hotel/search TP90/99', icon: '🔍' },
		{ id: 'hotel-search-api-scene', label: '搜索埋点场景', icon: '🧩' },
		...charts.map((c) => ({ id: c.id, label: c.label, icon: c.icon }))
	];
</script>

<PageIndex {index} />

<BusinessPage {business}>
	<HotelFirstScreenSection sectionId="hotel-first-screen" />

	<section class="metric-block" id="hotel-lcp-daily">
		<h2>各页面 LCP 每日 TP95（{LCP_WINDOW_LABEL}）</h2>
		<p class="block-desc">
			与酒店首页的 LCP 每日 TP95 同源：一页一图，一天一根柱，柱高为当天 vitals 日桶的 <code>lcpTP.TP95</code>
			（SGM 聚合口径，与上方拆解的阈值同源），用于看日间波动与是否长期劣化；只标最高 / 最低值，均值、TP75、良好率与样本数在悬停里看。
			中间页 2026-10-29 的逐条样本核对见 <a href="/hotel-perf#perf-jump-samples">酒店链路性能</a>：均值与三档占比一致，但 SGM 日桶 TP95 低于逐样本 P95，两套分位不可横比。
			日 TP95 会被当日 PV 拉动（周末量少，柱高普遍偏低），横比先看同星期；以周为维度的合并值见下一节。
			详情页无路由级 vitals 样本，单独说明。
		</p>
		<PerfLcpDaily />
	</section>

	<section class="metric-block" id="hotel-jump-lcp-mean">
		<h2>中间页 /whotel/jump LCP 每日均值（{LCP_WINDOW_LABEL}）</h2>
		<p class="block-desc">
			只看中间页硬加载样本，一天一根柱，柱高取 SGM vitals 日桶的 <code>lcp</code> 日均值；
			同日 TP95、TP75、良好率与样本数保留在悬停中做对照。日桶缺失时留空，不补点。
			11-25 已按完整自然日统计。
		</p>
		<PerfLcpDaily pages={JUMP_LCP_SERIES} metric="mean" />
	</section>

	<section class="metric-block" id="hotel-jump-lcp-category-table">
		<h2>因公 / 因私 · 中间页 /whotel/jump LCP 每日真实 P95 · TP95 · 均值（2026-11-12 ~ 2026-11-25）</h2>
		<p class="block-desc">
			按 URL 场景拆分：<code>category=0</code> 为因公场景，其他值或缺失为因私场景。
			同一个表格展示 LCP 样本数、真实 P95、TP95（分钟桶）和逐条样本均值。
			真实 P95 由当天全部有效样本线性插值；TP95 为当天有效分钟 TP95 的等权日均，括号内同时展示有效分钟数。两套分位算法不同源，不能横比。
			11-12、11-13、11-20 已超出当前 SGM log 原始样本保留窗口，表中不展示且不回填旧结果。
		</p>
		<HotelJumpLcpCategoryTable />
		<div class="sub-block">
			<h3>耗时分布 · 因公 / 因私（100ms 分桶，2026-11-20 ~ 11-25）</h3>
			<HotelJumpLcpCategoryDistribution />
		</div>
	</section>

	<section class="metric-block" id="hotel-jump-optimization">
		<h2>中间页 /whotel/jump 优化动作与每日 LCP</h2>
		<p class="block-desc">
			按日期列出中间页每日 <code>LCP TP95</code> 与 <code>LCP 平均值</code>，并在灰度、全量上线日期标注对应优化动作。
			没有优化动作的日期保持空白。两个指标直接复用现有 LCP 日桶，不重新取数。
		</p>
		<HotelJumpOptimizationLcp />
	</section>

	<section class="metric-block" id="hotel-jump-lcp-waterfall">
		<h2>中间页 /whotel/jump 单次访问性能瀑布 + 四段式拆解（3 条日志可切换）</h2>
		<p class="block-desc">
			取 SGM <code>log</code> 同一次页面加载的 <code>type=2</code> 导航时间线、<code>type=1</code> API 网络、<code>type=5</code> 静态资源、<code>type=6</code> Web Vitals，按 <code>originTime+webviewId</code> 对齐成瀑布；并沿用本页「中间页进入列表首屏耗时拆解」的 ①②③④ 口径做加性拆解。<strong>顶部 tab 可切换 3 条日志：11-22 23:10:53（LCP 4470ms）、11-22 15:11:39（LCP 4576ms）、11-21 23:20:02（LCP 4584ms）。</strong>数据已脱敏（不含 userId/ip/deviceId/session/token）。
		</p>
		<HotelJumpLcpWaterfall />
	</section>

	<section class="metric-block" id="hotel-jump-lcp-pv-uv">
		<h2>中间页 /whotel/jump LCP PV / UV 分布（2026-11-20 ~ 11-25 · 500ms）</h2>
		<p class="block-desc">
			新增 2026-11-20～11-25 的 SGM log 逐条 LCP 明细，同时保留 11-14～11-22 历史窗口。按 500ms 分桶统计 PV 与该桶去重 UV；切换日期 tab 后，分布图、KPI 和表格同步更新。PV 按 <code>uniqueId</code> 去重；UV 按 <code>userId</code> 去重、缺失时回退 <code>deviceId</code>。
		</p>
		<HotelJumpLcpPvUv />
	</section>

	<section class="metric-block" id="hotel-jump-lcp-weekly">
		<h2>中间页 /whotel/jump LCP 周 TP95 与均值（2026-10-12 ~ 2026-11-22）</h2>
		<p class="block-desc">
			与上一节同源，但按自然周（周一 00:00 ~ 下周一 00:00，UTC+8）各查一次 <code>vitals_metric/summary</code>，
			TP95 直接取该周 <code>vitals_metric/summary</code> 返回的 <code>lcpTP.TP95</code>，不是把日柱的 TP95 再平均；不同窗口的 SGM 聚合数也不相等，不要跨表相减。
			日柱看「哪一天变差」，周 TP95 看「这一周是否整体变差」，两者配合读。表中新增 LCP 均值列，直接取同周 summary 的 <code>lcp</code> 字段。
			首页 / 列表 / 下单的周表见 <a href="/hotel-perf#perf-lcp-weekly">酒店链路性能 · LCP 周 TP95</a>。
		</p>
		<PerfLcpWeekly pages={['jump']} />
	</section>

	<section class="metric-block" id="hotel-search-sgm-compare">
		<h2>hotel/search SGM 分钟 TP90/TP99 分布</h2>
		<p class="block-desc">
			查看酒店列表搜索接口 <code>hotel/search</code> 的分钟 TP90/TP99 分布：新增 11-16 ~ 11-22、11-21 单天、11-22 单天，同时保留原有的 10-12 ~ 10-18、11-02 ~ 11-08、11-02、11-16 历史窗口。
			数据统一使用 SGM <code>api_metric duration=60</code> 的真分钟桶：每个点是一分钟接口的 <code>tp90</code> 或 <code>tp99</code>，再按 100ms 落入横轴桶；
			均值采用有效分钟值的算术平均，与酒店接口统计口径对齐，不是请求级原始耗时分布。
			每个日期下可切换 TP90/TP99，默认 TP99；不做横向对比。
		</p>
		<HotelSearchSgmCompare />
	</section>

	<section class="metric-block" id="hotel-search-api-scene">
		<h2>hotel_search_api 自定义埋点分析 · 按 searchScene（2026-11-19 ~ 2026-11-22）</h2>
		<p class="block-desc">
			分析自定义业务埋点 <code>hotel_search_api</code>：合并 <code>BTripHotel</code> 与 <code>BTripPortal</code>，
			从 <code>messageObj</code> 解构 <code>searchScene</code>，覆盖首页 <code>prefetch</code>、LCP 首搜和互动请求；
			按场景聚合 <code>delay</code> 的均值、P95、事件数和耗时范围。时间范围为 2026-11-19 ~ 2026-11-22，
			页面展示截至最近一次取数快照的有效样本；P95 由逐条事件计算，不补点、不把分钟分位再平均。
		</p>
		<HotelSearchApiSceneAnalysis />
	</section>

	<p class="perf-link">
		<a href="/hotel-perf">
			⏱️ 查看 2026-10-15 页面链路性能（Web Vitals / 加载分段 / 小时时序）→
		</a>
	</p>
	{#each charts as chart (chart.id)}
		<section class="metric-block" id={chart.id}>
			<h2>{chart.title}</h2>
			<p class="block-desc">{chart.desc}</p>
			<ApiTp99Chart
				serverData={chart.serverData}
				sgmData={chart.sgmData}
				serverOnly={!chart.sgmData}
				dualCaliber={!!chart.sgmData}
				title={chart.title}
				rangeText={RANGE_TEXT}
				caliberNote={chart.caliberNote}
			/>
		</section>
	{/each}
</BusinessPage>

<style>
	.perf-link {
		margin: 0 0 8px;
		font-size: 13px;
	}
	.perf-link a {
		display: inline-block;
		padding: 8px 14px;
		border: 1px solid rgba(77, 208, 225, 0.35);
		border-radius: 8px;
		background: rgba(77, 208, 225, 0.08);
		color: var(--accent);
		transition: background 0.15s, border-color 0.15s;
	}
	.perf-link a:hover {
		background: rgba(77, 208, 225, 0.14);
		border-color: rgba(77, 208, 225, 0.55);
	}
	.perf-link a:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.metric-block {
		margin-top: 24px;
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
	}
	.sub-block {
		margin-top: 22px;
	}
	.sub-block h3 {
		font-size: 15px;
		font-weight: 600;
		margin: 0 0 8px;
	}
</style>
