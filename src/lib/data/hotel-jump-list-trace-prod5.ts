// 2026-11-16 生产「jump → list」第七次采样（12:39:00，构建 1.20261114.230524，CPU 4× 降速）。
// 数据源：完整 HAR 126 条（page_10，含 16 条 OPTIONS preflight）+ SGM 信标 5 条（sgm-web 4.2.1）。
// 口径提醒：
// 1) LCP 2868ms，dpa 指向列表第一张酒店卡片的照片。
// 2) LCP 2868 晚于 TTI 2829.5（晚 38.5ms）、晚于 hotel_search_success 2775.6（晚 92.4ms）：
//    搜索回包后建卡，卡片图 2852 批量起请求，2868 定格。
// 3) l[] 8 段长任务：FCP 812 之后 7 段，(dur−50) 相加 = TBT 440，最后一段 2765.5–2829.5 结束 = TTI。
// 4) 全程无 csc/jwt、无地图瓦片 / POI 检索；这次定位失败（hotel_locate_failed 2457.6），但不阻塞 search。
// 5) listByCityCodeWithSceneCascading 仍发两次：1741–1950.8、2004–2199.1，search 在第二次回包 13.9ms 后发出。
// 6) HAR 与信标起点约 16–17ms 偏差（search 回包 HAR 2758.7 / 信标 2775.6）：接口窗口用 HAR，FCP / LCP / TTI / 业务事件用信标。

import type {
	ProdAction,
	ProdChainStep,
	ProdDeltaRow,
	ProdPhase,
	ProdRow,
	ProdTraceData
} from './hotel-jump-list-trace-types';

export const PROD5_TRACE_META = {
	label: '2026-11-16 12:39:00',
	env: '生产 trip.jd.com',
	device: 'iPhone · iOS 18.5 · 375×667 · DPR 2 · 4G',
	throttle: 'CPU 4× 降速',
	sampling: '单次采样 · 热缓存',
	source: '完整 HAR 126 条（page_10，含 16 条 OPTIONS）+ SGM 信标 5 条'
};

export const PROD5_TRACE_VITALS = [
	{ label: 'TTFB', value: '41.4', unit: 'ms', hot: false },
	{ label: 'FCP', value: '812', unit: 'ms', hot: false },
	{ label: 'LCP', value: '2868', unit: 'ms', hot: true },
	{ label: 'TTI', value: '2829.5', unit: 'ms', hot: false },
	{ label: 'TBT', value: '440', unit: 'ms', hot: false },
	{ label: 'onLoad', value: '1488.7', unit: 'ms', hot: false }
];

export const PROD5_TRACE_LCP = {
	ms: 2868,
	dpaFound: true,
	kind: '列表第一张酒店卡片的酒店照片（img）',
	position:
		'列表页 .hotelSearchList > .list-panel > #scrollDom > .hotelPanel 的第一个 .hotel-item-wrapper，图片在 .hotel-image-container 的 .hotel-detail-img > img.img；dpa 路径 body>#root:nth-child(1)>div.hotelList:nth-child(2)>div.content.hotelContent:nth-child(2)>div.hotelSearchList.listMargin:nth-child(4)>div.list-panel:nth-child(2)>#scrollDom>div.hotelPanel:nth-child(1)>div>div.hotel-item-list>div.hotel-item-wrapper:nth-child(1)>div.eui-card.eui-card-radius-middle.eui-card-backgroud-white.eui-card-border-none.eui-card-shadow-none.card-container>div>li.item.hotel-item>div.hotel-image-container:nth-child(1)>div.hotel-detail-img>img.img。',
	evidence:
		'hotel/search 2213–2758.7ms（wait 491ms）→ hotel_search_success 2775.6ms → 2765.5–2829.5ms 一段 64ms 长任务建卡（TTI 2829.5ms）→ 8 张卡片图 2852ms 批量起请求 → LCP 2868ms；最后一张慢图 2997.7ms 才到，LCP 早于图片全部到齐 129.7ms。LCP 比 TTI 晚 38.5ms、比列表可用晚 92.4ms。',
	noSelector:
		'dpa 只给元素路径，不给尺寸和文本；HAR 里无法把 8 张卡片图逐张对应到第几张卡片、哪家酒店。本样本也没有逐条 LCP 候选（只有最终值），无法判断中途是否有更大的候选被替换。'
};

// LCP 2868ms 的预算：0 → 2868。
export const PROD5_LCP_PHASES: ProdPhase[] = [
	{
		key: 'shell',
		label: '壳 → FCP',
		from: 0,
		to: 812,
		color: '#94a3b8',
		detail:
			'文档 TTFB 37.5ms（HAR wait；信标 41.4）+ app.css 539KB / app.js 2892KB 全 304（81–254）→ FCP 812；FCP 前 271.3–768.3 一段 497ms 长任务'
	},
	{
		key: 'gap1',
		label: '脚本空窗',
		from: 812,
		to: 1067,
		color: '#cbd5e1',
		detail: 'FCP 后 255ms 才发第一个业务接口（server/time 1067 发出；OPTIONS 1077–1126 先行）'
	},
	{
		key: 'jump-a',
		label: 'jump 初始化 ×3',
		from: 1067,
		to: 1350.9,
		color: '#a78bfa',
		detail:
			'server/time 1067–1226（159ms）、getInitInfo 1069–1350.9（281.9ms）、findCurrentUser 1071–1237.1（166.1ms）；三条分别被 OPTIONS 挡 49–61ms'
	},
	{
		key: 'gap2',
		label: '第一批 → 第二批',
		from: 1350.9,
		to: 1426,
		color: '#cbd5e1',
		detail: '第一批接口结束后空 75.1ms，geo/data.json 到 1426ms 才发出'
	},
	{
		key: 'jump-b',
		label: 'jump 初始化 ×4',
		from: 1426,
		to: 1696.8,
		color: '#a78bfa',
		detail:
			'geo/data.json 1426–1537.9（111.9ms）、canPay 1427–1566.4、rank 1428–1581、applicationForm 1429–1696.8（wait 220.1ms）、banner 1436–1595.1；applicationForm 是这段最长项'
	},
	{
		key: 'gap3',
		label: '列表前空窗',
		from: 1696.8,
		to: 1722.6,
		color: '#cbd5e1',
		detail: '最后一条 jump 接口结束后等 25.8ms，1722.6 才 replace 到 /whotel/list'
	},
	{
		key: 'route',
		label: '列表路由 + listByCity ×2',
		from: 1722.6,
		to: 2213,
		color: '#f472b6',
		detail:
			'replace 1722.6；list chunk ×14 1725–1838.3；listByCity 第一次 1741–1950.8（wait 136.8）、第二次 2004–2199.1（wait 192.6）；期间 getInitInfo 第二次 1995–2140.4、HOTEL_SEARCH_COUNT 1997–2140.3、AMap SDK 2000–2198.6 并行；search 在第二次回包 13.9ms 后（2213）发出'
	},
	{
		key: 'search',
		label: 'hotel/search',
		from: 2213,
		to: 2758.7,
		color: '#ef4444',
		detail: '545.7ms：blocked 54.2 + wait 491；gzip 响应 20,445B，时间主要仍在服务端，但已不再是数秒级'
	},
	{
		key: 'render',
		label: '解析 + 首图上屏',
		from: 2758.7,
		to: 2868,
		color: '#22c55e',
		detail:
			'回包后 hotel_search_success 2775.6；2765.5–2829.5 一段 64ms 长任务建卡（TTI 2829.5），8 张卡片图 2852 起请求，LCP 2868 定格'
	}
];

// LCP 2868 → 卡片图齐 2997.7，共 129.7ms。
export const PROD5_TAIL_PHASES: ProdPhase[] = [
	{
		key: 'imgs',
		label: '卡片图补全',
		from: 2868,
		to: 2997.7,
		color: '#22c55e',
		detail:
			'8 张卡片图 2852 起请求；3 张 hdata 主图分别 53.7 / 145.3 / 145.7ms，5 张移动端缩略图 1.9–2.1ms，2997.7ms 全部到齐；LCP 已定格，只影响列表完整度'
	}
];

export const PROD5_TRACE_ROWS: ProdRow[] = [
	{ label: 'jump 文档 / TTFB', from: 0, to: 41.4, kind: 'doc', value: '41.4ms' },
	{ label: 'app.css 539KB + app.js 2892KB（304）', from: 81, to: 253.9, kind: 'res', value: '173ms' },
	{ label: 'jump 首屏 chunk 14 / 2014 / 7408（304）', from: 684, to: 826.5, kind: 'res', value: '142ms' },
	{
		label: 'jump 初始化 ×3（server/time · getInitInfo · findCurrentUser）',
		from: 1067,
		to: 1350.9,
		kind: 'api',
		value: '284ms'
	},
	{ label: 'geo/data.json 260KB（200）', from: 1426, to: 1537.9, kind: 'res', value: '112ms' },
	{
		label: 'jump 初始化 ×4（canPay · rank · applicationForm · banner）',
		from: 1426,
		to: 1696.8,
		kind: 'api',
		value: '271ms'
	},
	{ label: '软导航 replace → /whotel/list', from: 1722.6, to: 1722.6, kind: 'gate', value: '1722.6' },
	{ label: 'list 路由 chunk ×14（304）', from: 1725, to: 1838.3, kind: 'res', value: '113ms' },
	{
		label: 'criteria/listByCityCodeWithSceneCascading ×2（同 URL）',
		from: 1741,
		to: 2199.1,
		kind: 'critical',
		value: '210+195'
	},
	{ label: 'getInitInfo（第二次 · 145ms）', from: 1995, to: 2140.4, kind: 'api', value: '145ms' },
	{ label: 'HOTEL_SEARCH_COUNT（api.m.jd.com）', from: 1997, to: 2140.3, kind: 'api', value: '143ms' },
	{ label: '高德 AMap SDK（只用于定位）', from: 2000, to: 2198.6, kind: 'map', value: '199ms' },
	{ label: 'hotel/bim/findLandmarkByCategory', from: 2206, to: 2370.2, kind: 'api', value: '164ms' },
	{ label: 'hotel/search POST（wait 491）', from: 2213, to: 2758.7, kind: 'critical', value: '546ms' },
	{ label: 'hotel/filter/list', from: 2215, to: 2429.7, kind: 'api', value: '215ms' },
	{ label: '高德 log/init + ipLocation', from: 2266, to: 2449.8, kind: 'map', value: '并行' },
	{ label: 'hotel/bim/locationCategory', from: 2383, to: 2532.8, kind: 'api', value: '150ms' },
	{ label: '定位失败（hotel_locate_failed）', from: 2457.6, to: 2457.6, kind: 'mark', value: '2457.6ms' },
	{ label: '列表可用（hotel_search_success）', from: 2775.6, to: 2775.6, kind: 'mark', value: '2775.6ms' },
	{ label: 'TTI（最后一段长任务结束）', from: 2829.5, to: 2829.5, kind: 'mark', value: '2829.5ms' },
	{ label: 'pay/activity/can/useActivity', from: 2818, to: 2985.2, kind: 'api', value: '167ms' },
	{ label: '字体 jd-font / JDZhengHT（304）', from: 2834, to: 2906, kind: 'res', value: '72ms' },
	{ label: '卡片图 ×8（3 张主图 + 5 张缩略图）', from: 2852, to: 2997.7, kind: 'res', value: '146ms' },
	{ label: 'LCP（首张卡片图）', from: 2868, to: 2868, kind: 'mark', value: '2868ms' }
];

export const PROD5_TRACE_CHAIN: ProdChainStep[] = [
	{
		stage: 'LCP 前',
		step: '文档 + 壳',
		window: '0–812',
		ms: '812ms',
		blocks: 'FCP 812ms；文档 TTFB 37.5 HAR / 41.4 信标；HTML 只有 1.8KB，代价在 app.js 2892KB 的解析执行（FCP 前 497ms 长任务）'
	},
	{
		stage: 'LCP 前',
		step: 'jump 初始化 7 接口',
		window: '1067–1696.8',
		ms: '629.8ms',
		blocks:
			'两批接口，最长 applicationForm 267.8ms（wait 220.1）；第一批三条各被 OPTIONS 挡 49–61ms，两批之间空 75.1ms；FCP 到第一个接口还空 255ms'
	},
	{
		stage: 'LCP 前',
		step: '列表前空窗 + 路由',
		window: '1696.8–1722.6',
		ms: '25.8ms',
		blocks: '最后一条 jump 接口结束后等 25.8ms 才 replace；list chunk ×14 与路由切换并行，1838.3ms 加载完'
	},
	{
		stage: 'LCP 前',
		step: 'listByCity ×2',
		window: '1741–2199.1',
		ms: '458.1ms',
		blocks:
			'两次同 URL 请求：第一次 209.8ms（wait 136.8）、第二次 195.1ms（wait 192.6）；第二次在第一次未回包时发出，search 在第二次回包 13.9ms 后发出'
	},
	{
		stage: '跨 LCP',
		step: 'hotel/search',
		window: '2213–2758.7',
		ms: '545.7ms',
		blocks: 'blocked 54.2 + wait 491ms 占请求 90.0%、占 LCP 17.1%；响应 20.4KB，服务端等待已从第六次的 2950ms 回落到 491ms'
	},
	{
		stage: '跨 LCP',
		step: '解析 + 首图上屏',
		window: '2758.7–2868',
		ms: '109.3ms',
		blocks: '64ms 长任务 2765.5–2829.5 建卡；search_success 2775.6、TTI 2829.5；卡片图 2852 起请求，LCP 2868'
	},
	{
		stage: 'LCP 前',
		step: '定位链（与 search 并行）',
		window: '2266–2457.6',
		ms: '191.6ms',
		blocks:
			'AMap log/init、ipLocation 与 locationCategory 并行；2457.6 收到 hotel_locate_failed（定位失败，未返回数据），没有百度坐标转换，也没有阻塞 search'
	},
	{
		stage: 'LCP 后',
		step: '卡片图补全',
		window: '2868–2997.7',
		ms: '129.7ms',
		blocks: '3 张 hdata 主图 53.7 / 145.3 / 145.7ms，5 张缩略图 1.9–2.1ms；LCP 已经定格，只影响列表完整度'
	}
];

export const PROD5_TRACE_ACTIONS: ProdAction[] = [
	{
		priority: 'P0',
		title: '让搜索结果直接进列表，缩短 jump 空壳链路',
		detail:
			'LCP 2868ms 中，0–1722.6ms（60.1%）都在 jump：FCP 812ms、jump 初始化 629.8ms，以及首个接口前 255ms 和第二批前 75.1ms 两个空窗。中间页只做转发，建议酒店首页搜索直接进入列表或让 jump 首屏直接渲染列表，复用同一次初始化结果。',
		gain: 'LCP 前移约 0.7–1.0s（估算）',
		apis: [
			'tmc-flow-director.jd.com/mall-web/csc/common/getInitInfo',
			'tmc-flow-director.jd.com/mall-web/csc/basics/applicationForm/findByTravelTypeAndUserId'
		]
	},
	{
		priority: 'P0',
		title: '去掉 listByCity 第二次调用',
		detail:
			'criteria/listByCityCodeWithSceneCascading 同一 URL 仍发了两次：1741–1950.8（209.8ms）、2004–2199.1（195.1ms）。第一次结束后到 search 发出仍隔 262.2ms；若第一次回包直接触发 search，可省去第二次 RTT 与等待。',
		gain: '约 0.2–0.26s + 一次 RTT',
		apis: ['tmc-flow-director.jd.com/mall-web/csc/criteria/hotel/listByCityCodeWithSceneCascading']
	},
	{
		priority: 'P1',
		title: 'getInitInfo 只请求一次',
		detail:
			'getInitInfo 在 jump 1069–1350.9（281.9ms）和 list 1995–2140.4（145.4ms）各调一次，第二次正好叠加在 listByCity 等待窗口和 4× CPU 主线程上；复用 jump 结果或让 jump 一次性返回列表所需字段。',
		gain: '省约 145ms 主线程与一次请求',
		apis: [
			'tmc-flow-director.jd.com/mall-web/csc/common/getInitInfo',
			'tmc-flow-director.jd.com/mall-web/csc/basics/user/findCurrentUser'
		]
	},
	{
		priority: 'P1',
		title: '定位失败后不要继续加载定位链',
		detail:
			'本次 2457.6ms 收到 hotel_locate_failed（未返回数据），AMap maps 仍在 2000–2198.6 加载，log/init + ipLocation 跑到 2449.8ms。先做定位可用性判断，失败时直接使用 URL cityId；AMap SDK 推到地图 tab 或 search 回包后 idle。',
		gain: '减少约 0.2–0.4s 主线程争用（与 search 并行）',
		apis: ['webapi.amap.com/maps', 'restapi.amap.com/v3/log/init', 'restapi.amap.com/maps/ipLocation']
	},
	{
		priority: 'P1',
		title: '给 preflight 加 Access-Control-Max-Age',
		detail:
			'本页仍有 16 次 OPTIONS 预检：jump 首批三条各被挡 49–61ms，listByCity 预检 71.8ms、findLandmark 59.9ms、search 52.9ms、filter 51.4ms。给 tmc-flow-director 的预检加 max-age=600，可直接省掉一批 RTT。',
		gain: '首屏约 40–80ms，全程 16 次预检',
		apis: ['tmc-flow-director.jd.com/mall-hotel-web/hotel/search']
	},
	{
		priority: 'P1',
		title: '继续压 hotel/search，但已不再是数秒瓶颈',
		detail:
			'hotel/search 这次 545.7ms（wait 491ms），比第六次 2990.1ms 下降 2444.4ms；仍占 LCP 17.1%。继续做首屏字段裁剪和服务端预热，但当前更大的地板已经转到 jump 初始化与列表前准备。',
		gain: '继续降低 0.1–0.2s 级',
		apis: ['tmc-flow-director.jd.com/mall-hotel-web/hotel/search']
	},
	{
		priority: 'P2',
		title: '字体与卡片图收尾',
		detail:
			'字体 2×约 27KB 在 2834–2906 收尾，卡片图 2852–2997.7 才全部到齐；LCP 2868 已早于最后一张图 129.7ms。字体 preload + font-display: swap，卡片图按首屏优先级预连接。',
		gain: '减少 LCP 后 0.13s 补全',
		apis: ['trip.jd.com/whotel/font/jd-font.ttf', 'hdata_hcube.jd.com']
	}
];

// 第六次 11-14 14:42（构建 1.20261112.205937）→ 第七次 11-16 12:39（构建 1.20261114.230524）。
export const PROD5_TRACE_DELTA: ProdDeltaRow[] = [
	{ label: '构建版本', pre: '1.20261112.205937', prod: '1.20261114.230524', diff: '已升级' },
	{ label: 'HAR 条目', pre: '131', prod: '126', diff: '−5' },
	{ label: 'TTFB', pre: '148.6ms', prod: '41.4ms', diff: '−107.2ms' },
	{ label: 'FCP', pre: '1008ms', prod: '812ms', diff: '−196ms' },
	{ label: 'LCP', pre: '5516ms（首张卡片图）', prod: '2868ms（首张卡片图）', diff: '−2648ms' },
	{ label: 'TTI', pre: '5433.1ms', prod: '2829.5ms', diff: '−2603.6ms' },
	{ label: 'TBT', pre: '379ms', prod: '440ms', diff: '+61ms' },
	{ label: 'onLoad', pre: '1562.4ms', prod: '1488.7ms', diff: '−73.7ms' },
	{ label: 'jump 初始化', pre: '1106–1810（704ms）', prod: '1067–1696.8（629.8ms）', diff: '−74.2ms' },
	{ label: 'csc/jwt', pre: '无请求', prod: '无请求', diff: '登录态复用' },
	{ label: '地图首帧瓦片', pre: '无瓦片请求', prod: '无瓦片请求', diff: '地图懒初始化' },
	{ label: '定位事件', pre: 'locate_success 2631.1ms', prod: 'locate_failed 2457.6ms', diff: '定位失败，不可横比' },
	{ label: 'hotel/search', pre: '2990.1ms（wait 2950）', prod: '545.7ms（wait 491）', diff: '−2444.4ms' },
	{ label: 'hotel_search_success', pre: '5380.1ms', prod: '2775.6ms', diff: '−2604.5ms' },
	{ label: '卡片首图', pre: '5480ms', prod: '2852ms', diff: '−2628ms' }
];

export const PROD5_TRACE_DATA: ProdTraceData = {
	key: 'r5',
	meta: PROD5_TRACE_META,
	vitals: PROD5_TRACE_VITALS,
	vitalsNote:
		'LCP 2868ms 是列表首张卡片图（dpa 明确），比 TTI 2829.5ms 晚 38.5ms、比 hotel_search_success 2775.6ms 晚 92.4ms。TBT 440ms（FCP 之后 7 段长任务的 (dur−50) 相加），最后一段 2765.5–2829.5 的结束时刻就是 TTI。相比第六次的 5516ms，LCP 提前 2648ms，主要跟随 hotel/search wait 从 2950ms 降到 491ms；但构建已从 1.20261112.205937 升级到 1.20261114.230524，且为单样本，不能把全部差异归因于某一项改动。',
	lcp: PROD5_TRACE_LCP,
	scale: 3100,
	ticks: [0, 500, 1000, 1500, 2000, 2500, 3000],
	marks: [
		{ ms: 812, label: 'FCP 812', cls: 'fcp' },
		{ ms: PROD5_TRACE_LCP.ms, label: 'LCP 2868', cls: 'lcp' },
		{ ms: 2997.7, label: '图片齐 2998', cls: 'end' }
	],
	lcpSection: {
		title: '一、LCP 2.87s：hotel/search 已降到 0.55s，jump 初始化与列表前准备成为更大占比',
		lead:
			'本次仍采到了 LCP 和 dpa：LCP 2868ms 是列表第一张酒店卡片的照片。链路结构没有变：replace 1722.6ms，search 2213ms 发出、2758.7ms 回包，wait 491ms；回包后 64ms 长任务建卡（search_success 2775.6、TTI 2829.5），8 张卡片图 2852 批量起请求，LCP 2868 定格。LCP 之后还有 129.7ms 补慢图。',
		budgetTitle: 'LCP 2868ms 预算（0 → 2868）',
		budgetBadge: '0–1722.6 的 jump 段占 60.1%',
		budgetNote:
			'壳 812 · 脚本空窗 255 · jump 初始化（含两批之间的空窗）629.8 · 列表前空窗 25.8 · 列表路由 + listByCity ×2 490.4 · hotel/search 545.7 · 解析首图 109.3（ms）。search wait 491ms 只占 LCP 17.1%，当前更大的地板在 jump 和 list 准备段。',
		tailTitle: 'LCP 之后的补全 129.7ms（2868 → 2997.7）',
		tailBadge: '卡片图 2852–2997.7',
		tailNote:
			'列表在 LCP 前 92.4ms 就可用（hotel_search_success 2775.6）、主线程 2829.5 就空了；LCP 之后只剩 3 张 hdata 主图慢图（53.7 / 145.3 / 145.7ms）和字体/活动接口收尾。'
	},
	lcpPhases: PROD5_LCP_PHASES,
	tailPhases: PROD5_TAIL_PHASES,
	rows: PROD5_TRACE_ROWS,
	compare: {
		title: '二、与第六次对比（版本已变化 · 单样本）',
		columns: ['指标', '11-14 14:42', '11-16 12:39', '差'],
		note:
			'第六次是构建 1.20261112.205937，本次是 1.20261114.230524；两次都是生产 trip.jd.com、CPU 4× 降速、热缓存的单样本，LCP 元素同为列表首张卡片图。本次 LCP / TTI / search_success 均提前约 2.6s，主要跟随 hotel/search wait 从 2950ms 降到 491ms；TBT 反而增加 61ms，说明主线程与资源波动仍在。两次都仍有 listByCity ×2、getInitInfo ×2 和 16 次 OPTIONS。本次定位失败，locate 事件时间不能当作优化收益。',
		rows: PROD5_TRACE_DELTA
	},
	chain: { title: '三、串行阻塞链', rows: PROD5_TRACE_CHAIN },
	actions: { title: '四、优化方案', rows: PROD5_TRACE_ACTIONS },
	caliber:
		'口径与限制：单次采样（2026-11-16 12:39:00，UTC+8；生产 trip.jd.com），构建 1.20261114.230524，CPU 4× 降速，热缓存。完整 HAR 126 条 page_10（其中 16 条 OPTIONS 预检）+ SGM 信标 5 条（sgm-web 4.2.1）；pageTimings onContentLoad 853.8、onLoad 1488.7。HAR 的 serverIPAddress 全部是 127.0.0.1（本地代理），绝对网络耗时含代理影响；HAR 本身不含 CPU 降速设置，按录制条件（4×）理解。LCP / FCP / TTI / TTFB / TBT 取信标：FCP 812、TTFB 41.4、TTI 2829.5、TBT 440、LCP 2868（最后一条信标 16.09s 发出，带 dpa）。l[] 8 段长任务中 FCP 之后 7 段的 (dur−50) 相加等于 TBT 440，最后一段 2765.5–2829.5 结束等于 TTI。接口窗口取 HAR / SGM 同源数据；HAR search 回包 2758.7 与信标 2775.6 有约 16.9ms 起点差。收益为按时间差的估算，不是 A/B 实测。'
};
