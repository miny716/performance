// 2026-11-14 生产「jump → list」第六次采样（14:42:50，构建 1.20261112.205937，CPU 4× 降速）。
// 数据源：完整 HAR 131 条（page_5，含 16 条 OPTIONS preflight）+ SGM 信标 5 条（sgm-web 4.2.1）。
// 口径提醒：
// 1) 这次采到了 LCP：5516ms，dpa 指向列表第一张酒店卡片的照片。
// 2) LCP 5516 晚于 TTI 5433.1（晚 82.9ms）、晚于 hotel_search_success 5380.1（晚 135.9ms）：
//    search 回包后先完成建卡，卡片图 5480 批量起请求，5516 才定格。
// 3) l[] 8 段长任务：FCP 1008 之后 7 段，(dur−50) 相加 = TBT 379，最后一段 5370.1–5433.1 结束 = TTI。
// 4) 全程仍是 0 条地图瓦片 / 0 次 POI 检索（地图懒初始化生效）；无 csc/jwt（登录态复用生效）。
// 5) listByCityCodeWithSceneCascading 仍发两次：1975→2196.3、2146.5→2363.3，search 在第二次回包 14.6ms 后发出。
// 6) HAR 与信标起点有约 16ms 偏差（search 回包 HAR 5351.5 / 信标 5368.0）：接口窗口用 HAR，FCP / LCP / TTI / 业务事件用信标。

import type {
	ProdAction,
	ProdChainStep,
	ProdDeltaRow,
	ProdPhase,
	ProdRow,
	ProdTraceData
} from './hotel-jump-list-trace-types';

export const PROD4_TRACE_META = {
	label: '2026-11-14 14:42:50',
	env: '生产 trip.jd.com',
	device: 'iPhone · iOS 18.5 · 375×667 · DPR 2 · 4G',
	throttle: 'CPU 4× 降速',
	sampling: '单次采样 · 热缓存',
	source: '完整 HAR 131 条（page_5，含 16 条 OPTIONS）+ SGM 信标 5 条'
};

export const PROD4_TRACE_VITALS = [
	{ label: 'TTFB', value: '148.6', unit: 'ms', hot: false },
	{ label: 'FCP', value: '1008', unit: 'ms', hot: false },
	{ label: 'LCP', value: '5516', unit: 'ms', hot: true },
	{ label: 'TTI', value: '5433.1', unit: 'ms', hot: false },
	{ label: 'TBT', value: '379', unit: 'ms', hot: false },
	{ label: 'onLoad', value: '1562.4', unit: 'ms', hot: false }
];

export const PROD4_TRACE_LCP = {
	ms: 5516,
	dpaFound: true,
	kind: '列表第一张酒店卡片的酒店照片（img）',
	position:
		'列表页 .hotelSearchList > .list-panel > #scrollDom > .hotelPanel 的第一个 .hotel-item-wrapper，图片在 .hotel-image-container 的 .hotel-detail-img > img.img；dpa 路径 body>#root:nth-child(1)>div.hotelList:nth-child(2)>div.content.hotelContent:nth-child(2)>div.hotelSearchList.listMargin:nth-child(4)>div.list-panel:nth-child(2)>#scrollDom>div.hotelPanel:nth-child(1)>div>div.hotel-item-list>div.hotel-item-wrapper:nth-child(1)>div.eui-card.eui-card-radius-middle.eui-card-backgroud-white.eui-card-border-none.eui-card-shadow-none.card-container>div>li.item.hotel-item>div.hotel-image-container:nth-child(1)>div.hotel-detail-img>img.img。',
	evidence:
		'hotel/search 2377.9–5368.0ms（wait 2950ms）→ hotel_search_success 5380.1ms → 5370.1–5433.1ms 一段 63ms 长任务建卡（TTI 5433.1ms）→ 8 张卡片图 5480ms 批量起请求 → LCP 5516ms；最后一张慢图 5617.8ms 才到，LCP 早于图片全部到齐 101.8ms。LCP 比 TTI 晚 82.9ms、比列表可用晚 135.9ms。',
	noSelector:
		'dpa 只给元素路径，不给尺寸和文本；HAR 里无法把 8 张卡片图逐张对应到第几张卡片、哪家酒店。本样本也没有逐条 LCP 候选（只有最终值），无法判断中途是否有更大的候选被替换。'
};

// LCP 5516ms 的预算：0 → 5516。
export const PROD4_LCP_PHASES: ProdPhase[] = [
	{
		key: 'shell',
		label: '壳 → FCP',
		from: 0,
		to: 1008,
		color: '#94a3b8',
		detail:
			'文档 TTFB 125.5ms（HAR wait；信标 148.6）+ app.css 539KB / app.js 2884KB 全 304（237–377）→ FCP 1008；FCP 前 460.5–976.5 一段 516ms 长任务'
	},
	{
		key: 'gap1',
		label: '脚本空窗',
		from: 1008,
		to: 1106,
		color: '#cbd5e1',
		detail: 'FCP 后 98ms 才发第一个业务接口（server/time 1106 发出；OPTIONS 1107–1147 先行）'
	},
	{
		key: 'jump-a',
		label: 'jump 初始化 ×3',
		from: 1106,
		to: 1291.9,
		color: '#a78bfa',
		detail:
			'server/time 1106–1258（152ms）、getInitInfo 1109–1276（167ms）、findCurrentUser 1113–1258（145ms）；三条分别被 OPTIONS 挡 37–43ms'
	},
	{
		key: 'gap2',
		label: '第一批 → 第二批',
		from: 1291.9,
		to: 1514,
		color: '#cbd5e1',
		detail: '第一批 3 接口结束后空 222ms；百度 getscript 1131–1269 结束，geo/data.json 直到 1514 才发出'
	},
	{
		key: 'jump-b',
		label: 'jump 初始化 ×4',
		from: 1514,
		to: 1810,
		color: '#a78bfa',
		detail:
			'geo/data.json 1514–1618（104ms）、canPay 1515–1655、rank 1517–1675、applicationForm 1517–1793（wait 231ms）、banner 1528–1684；applicationForm 是这段最长项'
	},
	{
		key: 'gap3',
		label: '列表前空窗',
		from: 1810,
		to: 1957.1,
		color: '#cbd5e1',
		detail: '最后一条 jump 接口结束后又等 147ms，1957.1 才 replace 到 /whotel/list'
	},
	{
		key: 'route',
		label: '列表路由 + listByCity ×2',
		from: 1957.1,
		to: 2377.9,
		color: '#f472b6',
		detail:
			'replace 1957.1；list chunk ×14 1944–2042.6；listByCity 第一次 1975–2196.3（wait 175）、第二次 2146.5–2363.3（wait 167）；期间 getInitInfo 第二次 2139.2–2291.9、HOTEL_SEARCH_COUNT 2140.7–2201.3、AMap SDK 2143–2270.5 并行；search 在第二次回包 14.6ms 后（2377.9）发出'
	},
	{
		key: 'search',
		label: 'hotel/search',
		from: 2377.9,
		to: 5368,
		color: '#ef4444',
		detail: '2990.1ms：blocked 40.1 + wait 2950；gzip 响应 3,905B，解码 24,134B'
	},
	{
		key: 'render',
		label: '解析 + 首图上屏',
		from: 5368,
		to: 5516,
		color: '#22c55e',
		detail:
			'回包后 hotel_search_success 5380.1；5370.1–5433.1 一段 63ms 长任务建卡（TTI 5433.1），8 张卡片图 5480 起请求，LCP 5516 定格'
	}
];

// LCP 5516 → 卡片图齐 5617.8，共 101.8ms。
export const PROD4_TAIL_PHASES: ProdPhase[] = [
	{
		key: 'imgs',
		label: '卡片图补全',
		from: 5516,
		to: 5617.8,
		color: '#22c55e',
		detail:
			'8 张卡片图（华住 2 + 艺龙 6）5480 起请求；两张华住图分别 104.7 / 137.8ms，5617.8 才全部到齐；LCP 已定格，只影响列表完整度'
	}
];

export const PROD4_TRACE_ROWS: ProdRow[] = [
	{ label: 'jump 文档 / TTFB', from: 0, to: 148.6, kind: 'doc', value: '148.6ms' },
	{ label: 'app.css 539KB + app.js 2884KB（304）', from: 237, to: 377, kind: 'res', value: '304' },
	{
		label: 'jump 首屏 chunk 14 / 2014 / 7408（304）',
		from: 924,
		to: 1015,
		kind: 'res',
		value: '91ms'
	},
	{
		label: '百度地图 JS API v2.0（只做坐标转换）',
		from: 921,
		to: 1269,
		kind: 'map',
		value: '921 → 1269',
		hollow: true
	},
	{
		label: 'jump 初始化 ×3（server/time · getInitInfo · findCurrentUser）',
		from: 1106,
		to: 1291.9,
		kind: 'api',
		value: '186ms'
	},
	{ label: 'geo/data.json 260KB（200）', from: 1514, to: 1618, kind: 'res', value: '104ms' },
	{
		label: 'jump 初始化 ×4（canPay · rank · applicationForm · banner）',
		from: 1514,
		to: 1810,
		kind: 'api',
		value: '296ms'
	},
	{ label: '软导航 replace → /whotel/list', from: 1957.1, to: 1972.1, kind: 'gate', value: '1972.1' },
	{ label: 'list 路由 chunk ×14（304）', from: 1944, to: 2042.6, kind: 'res', value: '99ms' },
	{
		label: 'criteria/listByCityCodeWithSceneCascading ×2（同 URL）',
		from: 1975,
		to: 2363.3,
		kind: 'critical',
		value: '221+217'
	},
	{ label: 'getInitInfo（第二次 · 153ms）', from: 2139.2, to: 2291.9, kind: 'api', value: '153ms' },
	{ label: 'HOTEL_SEARCH_COUNT（api.m.jd.com）', from: 2140.7, to: 2201.3, kind: 'api', value: '61ms' },
	{
		label: '高德 AMap SDK（只用于定位）',
		from: 2143,
		to: 2270.5,
		kind: 'map',
		value: '128ms'
	},
	{ label: 'wmstaff CSS / umi.js（304）', from: 1913, to: 2177.1, kind: 'res', value: '并行', hollow: true },
	{ label: '高德 log/init + regeo #1', from: 2314, to: 2407.3, kind: 'map', value: '93ms' },
	{ label: 'hotel/bim/findLandmarkByCategory', from: 2370.2, to: 2504.3, kind: 'api', value: '134ms' },
	{ label: 'hotel/search POST（wait 2950）', from: 2377.9, to: 5368, kind: 'critical', value: '2990ms' },
	{ label: 'hotel/filter/list', from: 2379.4, to: 2575.8, kind: 'api', value: '196ms' },
	{ label: 'uranus 日志 ×多批', from: 2479.5, to: 2620.6, kind: 'api', value: '并行', hollow: true },
	{ label: 'hotel/bim/locationCategory', from: 2526, to: 2654.5, kind: 'api', value: '129ms' },
	{ label: '高德 regeo #2 + district ×2', from: 2412.9, to: 2495.3, kind: 'map', value: '并行' },
	{ label: '百度坐标转换（qt=coords）', from: 2527.9, to: 2618.9, kind: 'map', value: '91ms' },
	{ label: '定位成功（hotel_locate_success）', from: 2631.1, to: 2631.1, kind: 'mark', value: '2631.1ms' },
	{ label: '列表可用（hotel_search_success）', from: 5380.1, to: 5380.1, kind: 'mark', value: '5380.1ms' },
	{ label: 'TTI（最后一段长任务结束）', from: 5433.1, to: 5433.1, kind: 'mark', value: '5433.1ms' },
	{ label: 'pay/activity/can/useActivity', from: 5408, to: 5537.3, kind: 'api', value: '129ms' },
	{ label: '字体 jd-font / JDZhengHT（304）', from: 5424, to: 5536.4, kind: 'res', value: '112ms' },
	{ label: '卡片图 ×8（华住 2 / 艺龙 6）', from: 5480, to: 5617.8, kind: 'res', value: '138ms' },
	{ label: 'LCP（首张卡片图）', from: 5516, to: 5516, kind: 'mark', value: '5516ms' }
];

export const PROD4_TRACE_CHAIN: ProdChainStep[] = [
	{
		stage: 'LCP 前',
		step: '文档 + 壳',
		window: '0–1008',
		ms: '1008ms',
		blocks: 'FCP 1008ms；文档 TTFB 125.5 HAR / 148.6 信标；HTML 只有 2KB，代价在 app.js 2884KB 的解析执行（FCP 前 516ms 长任务）'
	},
	{
		stage: 'LCP 前',
		step: 'jump 初始化 7 接口',
		window: '1106–1810',
		ms: '704ms',
		blocks:
			'两批接口，最长 applicationForm 276ms（wait 231）；第一批三条各被 OPTIONS 挡 37–43ms，两批之间还空 222ms'
	},
	{
		stage: 'LCP 前',
		step: '列表前空窗 + 路由',
		window: '1810–1957.1',
		ms: '147.1ms',
		blocks: '最后一条 jump 接口结束后等 147ms 才 replace；list chunk ×14 与路由切换并行，2042.6ms 加载完'
	},
	{
		stage: 'LCP 前',
		step: 'listByCity ×2',
		window: '1975–2363.3',
		ms: '388.3ms',
		blocks:
			'两次同 URL 请求：第一次 221.4ms（wait 175）、第二次 216.8ms（wait 167）；第二次回包 14.6ms 后 search 才发出'
	},
	{
		stage: '跨 LCP',
		step: 'hotel/search',
		window: '2377.9–5368',
		ms: '2990.1ms',
		blocks: 'wait 2950ms 占请求 98.7%、占 LCP 53.5%；gzip 3.9KB / 解码 24.1KB，时间基本都在服务端'
	},
	{
		stage: '跨 LCP',
		step: '解析 + 首图上屏',
		window: '5368–5516',
		ms: '148ms',
		blocks: '63ms 长任务 5370.1–5433.1 建卡；search_success 5380.1、TTI 5433.1；卡片图 5480 起请求，LCP 5516'
	},
	{
		stage: 'LCP 后',
		step: '定位链（与 search 并行）',
		window: '2314–2631.1',
		ms: '317.1ms',
		blocks:
			'AMap log/init + regeo #1、regeo #2、district ×2、百度 qt=coords；search 2377.9 已发出，locate_success 2631.1 不挡搜索，但重复逆地理仍在'
	},
	{
		stage: 'LCP 后',
		step: '卡片图补全',
		window: '5516–5617.8',
		ms: '101.8ms',
		blocks: '华住 2 张慢图 104.7 / 137.8ms，艺龙 6 张 2–3ms；LCP 已经定格，只影响列表完整度'
	}
];

export const PROD4_TRACE_ACTIONS: ProdAction[] = [
	{
		priority: 'P0',
		title: '继续压 hotel/search 后端等待',
		detail:
			'wait 2950ms 占这次请求 98.7%、占 LCP 53.5%，仍是唯一决定项。与 11-13 01:04 同构建样本的 3405ms 相比下降 455ms，但仍是 5.5s LCP 的地板；首屏只回列表必需字段、加服务端缓存/预热、下游并行化。',
		gain: '决定 5.5s 的地板',
		apis: ['tmc-flow-director.jd.com/mall-hotel-web/hotel/search']
	},
	{
		priority: 'P0',
		title: '去掉 listByCity 重复调用',
		detail:
			'criteria/listByCityCodeWithSceneCascading 同一 URL 又发了两次：1975–2196.3（221.4ms，wait 175）、2146.5–2363.3（216.8ms，wait 167），第二次在第一次未回包时发出；hotel/search 在第二次回包 14.6ms 后才发出。若第一次回包即触发 search，可少等约 167–180ms。',
		gain: '约 0.18s + 省一次 RTT',
		apis: ['tmc-flow-director.jd.com/mall-web/csc/criteria/hotel/listByCityCodeWithSceneCascading']
	},
	{
		priority: 'P0',
		title: 'getInitInfo 不要再调第二次',
		detail:
			'getInitInfo 在 jump（1109–1276，167ms）和 list（2139.2–2291.9，152.7ms）各调一次，第二次正好落在 listByCity 的等待窗口里，白占 4× CPU 的主线程；复用 jump 初始化结果或把 list 需要的字段一次返回。',
		gain: '省约 153ms 主线程',
		apis: [
			'tmc-flow-director.jd.com/mall-web/csc/common/getInitInfo',
			'tmc-flow-director.jd.com/mall-web/csc/basics/user/findCurrentUser'
		]
	},
	{
		priority: 'P1',
		title: '给 preflight 加 Access-Control-Max-Age',
		detail:
			'本页仍有 16 次 OPTIONS 预检：jump 首批三条各被挡 37–43ms，listByCity 预检 44.9ms、findLandmark 37.4ms、search 38.3ms、filter 36.7ms。给 tmc-flow-director 的预检加 max-age=600，首屏可直接省掉一批 RTT。',
		gain: '首屏约 40–80ms，全程 16 次预检',
		apis: ['tmc-flow-director.jd.com/mall-web/hotel/search']
	},
	{
		priority: 'P1',
		title: '减少 jump 初始化的空窗',
		detail:
			'jump 初始化两批共 704ms，占 LCP 12.8%；两批之间空 222ms，最后一条接口结束到 replace 又空 147ms。jump 只做转发，直接渲染列表并复用初始化结果，先把这 704ms 从首屏链路挪走。',
		gain: 'LCP 前移约 0.7–0.9s（估算）',
		apis: [
			'tmc-flow-director.jd.com/mall-web/csc/common/server/time',
			'tmc-flow-director.jd.com/mall-web/csc/basics/company/new/canPay'
		]
	},
	{
		priority: 'P1',
		title: '地图 SDK 继续懒加载',
		detail:
			'地图瓦片和 POI 检索仍为 0，但 AMap maps 2143–2270.5 仍在 search 发出前加载，只用于定位；把 SDK 推到用户打开地图 tab 或搜索回包后 idle。',
		gain: '省约 128ms + SDK 解析',
		apis: ['webapi.amap.com/maps', 'restapi.amap.com/v3/geocode/regeo']
	},
	{
		priority: 'P2',
		title: '合并定位链重复逆地理',
		detail:
			'定位链 2314–2631.1 共 317ms：regeo #1、regeo #2、district ×2 与百度 qt=coords 仍重复；坐标直接从定位回调传给 search，由服务端做逆地理，省掉百度这一跳。',
		gain: '约 0.2–0.3s（与 search 并行）',
		apis: [
			'restapi.amap.com/v3/geocode/regeo',
			'restapi.amap.com/v3/config/district',
			'api.map.baidu.com/?qt=coords'
		]
	},
	{
		priority: 'P2',
		title: 'uranus 日志与字体收尾',
		detail:
			'uranus /log/m 在 2479.5–2620.6 集中爆发，正好压在 search 等待窗口；字体 2×27KB 在 5424–5536.4 收尾。日志合并/改 sendBeacon，字体 preload + font-display: swap。',
		gain: '减少主线程争用',
		apis: ['uranus.jd.com/log/m', 'trip.jd.com/whotel/font/jd-font.ttf']
	}
];

// 11-13 01:04（同构建）→ 11-14 14:42（同构建，单样本）。
export const PROD4_TRACE_DELTA: ProdDeltaRow[] = [
	{ label: '构建版本', pre: '1.20261112.205937', prod: '1.20261112.205937', diff: '不变' },
	{ label: 'HAR 条目', pre: '128', prod: '131', diff: '+3' },
	{ label: 'TTFB', pre: '49.7ms', prod: '148.6ms', diff: '+98.9ms' },
	{ label: 'FCP', pre: '888ms', prod: '1008ms', diff: '+120ms' },
	{ label: 'LCP', pre: '5812ms（首张卡片图）', prod: '5516ms（首张卡片图）', diff: '−296ms' },
	{ label: 'TTI', pre: '5752.5ms', prod: '5433.1ms', diff: '−319.4ms' },
	{ label: 'TBT', pre: '315ms', prod: '379ms', diff: '+64ms' },
	{ label: 'onLoad', pre: '1383.5ms', prod: '1562.4ms', diff: '+178.9ms' },
	{ label: 'jump 初始化', pre: '988–1769.3（781.3ms）', prod: '1106–1810（704ms）', diff: '−77.3ms' },
	{ label: 'csc/jwt', pre: '无请求', prod: '无请求', diff: '登录态复用' },
	{ label: '地图首帧瓦片', pre: '无瓦片请求', prod: '无瓦片请求', diff: '地图懒初始化' },
	{ label: '定位成功事件', pre: '2744.5ms', prod: '2631.1ms', diff: '−113.4ms' },
	{ label: 'hotel/search', pre: '3448.2ms（wait 3405）', prod: '2990.1ms（wait 2950）', diff: '−458.1ms' },
	{ label: 'hotel_search_success', pre: '5698.5ms', prod: '5380.1ms', diff: '−318.4ms' },
	{ label: '卡片首图', pre: '5791ms', prod: '5480ms', diff: '−311ms' }
];

export const PROD4_TRACE_DATA: ProdTraceData = {
	key: 'r4',
	meta: PROD4_TRACE_META,
	vitals: PROD4_TRACE_VITALS,
	vitalsNote:
		'LCP 5516ms 是列表首张卡片图（dpa 明确），比 TTI 5433.1ms 晚 82.9ms、比 hotel_search_success 5380.1ms 晚 135.9ms：主线程先在 5433.1 空下来，卡片图 5480 批量起请求，5516 才定格。TBT 379ms（FCP 之后 7 段长任务的 (dur−50) 相加），最后一段 5370.1–5433.1 的结束时刻就是 TTI。LCP 仍是「差」，但同构建下比 11-13 01:04 的 5812ms 提前 296ms，主要来自 hotel/search wait 从 3405ms 降到 2950ms；TTFB / FCP / TBT 反而有所回升，不能把所有差异归因于版本。',
	lcp: PROD4_TRACE_LCP,
	scale: 5700,
	ticks: [0, 1000, 2000, 3000, 4000, 5000],
	marks: [
		{ ms: 1008, label: 'FCP 1008', cls: 'fcp' },
		{ ms: PROD4_TRACE_LCP.ms, label: 'LCP 5516', cls: 'lcp' },
		{ ms: 5617.8, label: '图片齐 5618', cls: 'end' }
	],
	lcpSection: {
		title: '一、LCP 5.52s 仍是首张卡片图，其中 2.95s（53.5%）在等 hotel/search',
		lead:
			'这次与 11-13 01:04 是同一构建，且同样采到了 LCP 和 dpa：LCP 5516ms 是列表第一张酒店卡片的照片。链路结构没有变：search 2377.9ms 发出、5368ms 回包，wait 2950ms；回包后 63ms 长任务建卡（search_success 5380.1、TTI 5433.1），8 张卡片图 5480 批量起请求，LCP 5516 定格。LCP 之后还有 101.8ms 补慢图。',
		budgetTitle: 'LCP 5516ms 预算（0 → 5516）',
		budgetBadge: 'hotel/search wait 占 53.5%',
		budgetNote:
			'壳 1008 · 脚本空窗 98 · jump 初始化（含两批之间的空窗）704 · 列表前空窗 147.1 · 列表路由 + listByCity ×2 420.8 · hotel/search 2990.1 · 解析首图 148（ms）；jump 初始化占 LCP 12.8%。',
		tailTitle: 'LCP 之后的补全 101.8ms（5516 → 5617.8）',
		tailBadge: '卡片图 5480–5617.8',
		tailNote:
			'列表在 LCP 前 135.9ms 就可用（hotel_search_success 5380.1）、主线程 5433.1 就空了；LCP 之后只剩华住两张慢图（104.7 / 137.8ms）和字体/活动接口收尾。'
	},
	lcpPhases: PROD4_LCP_PHASES,
	tailPhases: PROD4_TAIL_PHASES,
	rows: PROD4_TRACE_ROWS,
	compare: {
		title: '二、与 11-13 01:04 对比（同构建 · 单样本）',
		columns: ['指标', '11-13 01:04', '11-14 14:42', '差'],
		note:
			'两次都是构建 1.20261112.205937、生产 trip.jd.com、CPU 4× 降速、热缓存的单样本；LCP 元素同为列表首张卡片图。11-14 的 LCP / TTI / search_success 均提前约 0.3s，主要跟随 hotel/search wait 从 3405ms 降到 2950ms；TTFB、FCP、TBT、onLoad 反而回升，说明文档/网络与首屏解析存在波动，不能把单次差异直接归因于版本。两次都仍有 listByCity ×2、getInitInfo ×2 和 16 次 OPTIONS。',
		rows: PROD4_TRACE_DELTA
	},
	chain: { title: '三、串行阻塞链', rows: PROD4_TRACE_CHAIN },
	actions: { title: '四、优化方案', rows: PROD4_TRACE_ACTIONS },
	caliber:
		'口径与限制：单次采样（2026-11-14 14:42:50，UTC+8；生产 trip.jd.com），构建 1.20261112.205937，CPU 4× 降速，热缓存。完整 HAR 131 条 page_5（其中 16 条 OPTIONS 预检）+ SGM 信标 5 条（sgm-web 4.2.1）；pageTimings onContentLoad 1008.7、onLoad 1562.4。HAR 的 serverIPAddress 全部是 127.0.0.1（本地代理），绝对网络耗时含代理影响；HAR 本身不含 CPU 降速设置，按录制条件（4×）理解。LCP / FCP / TTI / TTFB / TBT 取信标：FCP 1008、TTFB 148.6、TTI 5433.1、TBT 379、LCP 5516（最后一条信标 16.19s 发出，带 dpa）。l[] 8 段长任务中 FCP 之后 7 段的 (dur−50) 相加等于 TBT 379，最后一段 5370.1–5433.1 结束等于 TTI。接口窗口取 HAR / SGM 同源数据；HAR search 回包 5351.5 与信标 5368.0 有约 16ms 起点差。收益为按时间差的估算，不是 A/B 实测。'
};
