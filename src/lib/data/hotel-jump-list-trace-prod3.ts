// 2026-11-13 生产「jump → list」第五次采样（01:04:19，构建 1.20261112.205937，已上线登录态复用 + 地图懒初始化 + 定位并行）。
// 数据源：完整 HAR 128 条（含 15 条 OPTIONS preflight）+ 页面自上报的 SGM 信标 5 条（sgm-web 4.2.1）。
// 口径提醒：
// 1) 这次采到了 LCP：5812ms，dpa 指向列表第一张酒店卡片的照片（与 22:03 / 23:26 两次同一个元素）。
//    LCP 信标来自最后一条（17.47s），因此录制必须跑到 ~17.6s 才拿得到。
// 2) LCP 5812 晚于 TTI 5752.5（晚 59.5ms）、晚于 hotel_search_success 5698.5（晚 113.5ms）：
//    主线程先空、卡片图 5791 批量起请求，5812 才定格。
// 3) l[] 8 段长任务：FCP 888 之后 7 段，(dur−50) 相加 = TBT 315，最后一段 5685.5–5752.5 结束 = TTI。
// 4) 全程 0 条地图瓦片 / 0 次 POI 检索（地图懒初始化生效）；全程无 csc/jwt（登录态复用生效）。
// 5) listByCity 仍发两次（1814→2028.5、1966→2172.6），这次都只有 200ms 级；search 在第二次回包 60ms 后才发出。
// 6) HAR 与信标起点差约 5ms（search 回包 HAR 5681.2 / 信标 5682.9）：接口窗口用 HAR，FCP / LCP / TTI / 业务事件用信标。

import type {
	ProdAction,
	ProdChainStep,
	ProdDeltaRow,
	ProdPhase,
	ProdRow,
	ProdTraceData
} from './hotel-jump-list-trace-types';

export const PROD3_TRACE_META = {
	label: '2026-11-13 01:04:19',
	env: '生产 trip.jd.com',
	device: 'iPhone · iOS 18.5 · 375×667 · DPR 2 · 4G',
	throttle: 'CPU 4× 降速',
	sampling: '单次采样 · 热缓存',
	source: '完整 HAR 128 条（含 15 条 OPTIONS）+ SGM 信标 5 条'
};

export const PROD3_TRACE_VITALS = [
	{ label: 'TTFB', value: '49.7', unit: 'ms', hot: false },
	{ label: 'FCP', value: '888', unit: 'ms', hot: false },
	{ label: 'LCP', value: '5812', unit: 'ms', hot: true },
	{ label: 'TTI', value: '5752.5', unit: 'ms', hot: false },
	{ label: 'TBT', value: '315', unit: 'ms', hot: false },
	{ label: 'onLoad', value: '1383.5', unit: 'ms', hot: false }
];

export const PROD3_TRACE_LCP = {
	ms: 5812,
	dpaFound: true,
	kind: '列表第一张酒店卡片的酒店照片（img）',
	position:
		'列表页 .hotelSearchList > .list-panel > #scrollDom > .hotelPanel 的第一个 .hotel-item-wrapper，图片在 .hotel-image-container 的 .hotel-detail-img > img.img；dpa 路径 body>#root:nth-child(1)>div.hotelList:nth-child(2)>…>div.hotel-item-wrapper:nth-child(1)>…>img.img，与 22:03 / 23:26 两次完全相同。',
	evidence:
		'hotel/search 5681.2ms 回包 → 5685.5–5752.5 一段 67ms 长任务建卡（TTI 5752.5、hotel_search_success 5698.5）→ 8 张卡片图 5791 批量起请求 → LCP 5812；其余慢图 6049–6239.4 才补齐，LCP 早于图片全部到齐 427ms。LCP 比 TTI 还晚 59.5ms：主线程在 5752.5 就空了，LCP 等的是卡片图起请求后首图绘制的时机。',
	noSelector:
		'dpa 只给元素路径，不给尺寸和文本；HAR 里无法把 8 张卡片图逐张对应到第几张卡片、哪家酒店。本样本也没有逐条 LCP 候选（只有最终值），无法判断中途是否有更大的候选被替换。'
};

// LCP 5812ms 的预算：0 → 5812。
export const PROD3_LCP_PHASES: ProdPhase[] = [
	{
		key: 'shell',
		label: '壳 → FCP',
		from: 0,
		to: 888,
		color: '#94a3b8',
		detail:
			'文档 TTFB 42ms（HAR wait；信标 49.7）+ app.css 539KB / app.js 2884KB 全 304（121–200.3）→ FCP 888；FCP 前有一段 277.7–851.7 的 574ms 长任务'
	},
	{
		key: 'gap1',
		label: '脚本空窗',
		from: 888,
		to: 988,
		color: '#cbd5e1',
		detail: 'FCP 之后 100ms 才发第一个业务接口（server/time 988 发出，三条 OPTIONS 989–1044 先行）'
	},
	{
		key: 'jump',
		label: 'jump 初始化',
		from: 988,
		to: 1769.3,
		color: '#a78bfa',
		detail:
			'7 个接口分两批：988–1217.7 三条（server/time 149、getInitInfo 226.7、findCurrentUser 170.8，各被 OPTIONS 挡 45–57ms），1468–1532.9 geo/data.json，1471–1769.3 四条（canPay 169.8、rank 193.4、applicationForm 296.3（wait 213）、banner 175.3）'
	},
	{
		key: 'route',
		label: '列表路由',
		from: 1769.3,
		to: 1814,
		color: '#38bdf8',
		detail: '最后一个 jump 接口 1769.3 结束 → 1798.5 replace 到 /whotel/list → 1813.5 page_view；chunk ×14 1799–1866.3；listByCity 第一次 1814 发出'
	},
	{
		key: 'criteria',
		label: 'listByCity ×2',
		from: 1814,
		to: 2233,
		color: '#f472b6',
		detail:
			'419ms：第一次 1814→2028.5（wait 162），第二次 1966→2172.6（blocked 62 + wait 144）；期间 getInitInfo 第二次 132.7、HOTEL_SEARCH_COUNT 116.4、AMap SDK 160.5、wmstaff 301ms 并行；search 在第二次回包 60ms 后（2233）才发出'
	},
	{
		key: 'search',
		label: 'hotel/search',
		from: 2233,
		to: 5681.2,
		color: '#ef4444',
		detail: '3448.2ms：blocked 43 + wait 3405；gzip 响应 3,782B，解码 20,814B'
	},
	{
		key: 'render',
		label: '解析 + 首图上屏',
		from: 5681.2,
		to: 5812,
		color: '#22c55e',
		detail:
			'回包后 5685.5–5752.5 一段 67ms 长任务建卡（search_success 5698.5、TTI 5752.5），8 张卡片图 5791 批量起请求，LCP 5812 定格'
	}
];

// LCP 5812 → 卡片图齐 6239.4，共 427.4ms。
export const PROD3_TAIL_PHASES: ProdPhase[] = [
	{
		key: 'imgs',
		label: '卡片图补全 + 活动接口',
		from: 5812,
		to: 6239.4,
		color: '#22c55e',
		detail:
			'8 张卡片图（华住 3 + 艺龙 5）最慢 447.4ms（wait 308），6239.4 才到齐；pay/activity/can/useActivity 5742–5889.7（147.7）、字体 5757–5888.5（131.5）同时收尾'
	}
];

export const PROD3_TRACE_ROWS: ProdRow[] = [
	{ label: 'jump 文档 / TTFB', from: 0, to: 42, kind: 'doc', value: '42ms' },
	{ label: 'app.css 539KB + app.js 2884KB（304）', from: 121, to: 200.3, kind: 'res', value: '304' },
	{ label: 'jump 首屏 chunk 14 / 2014 / 7408（304）', from: 811, to: 889.1, kind: 'res', value: '78ms' },
	{
		label: '百度地图 JS API v2.0（只做坐标转换）',
		from: 808,
		to: 1022.4,
		kind: 'map',
		value: '808 → 1022',
		hollow: true
	},
	{
		label: 'jump 初始化 ×3（server/time · getInitInfo · findCurrentUser）',
		from: 988,
		to: 1217.7,
		kind: 'api',
		value: '230ms'
	},
	{ label: 'geo/data.json 260KB（200）', from: 1468, to: 1532.9, kind: 'res', value: '65ms' },
	{
		label: 'jump 初始化 ×4（canPay · rank · applicationForm · banner）',
		from: 1471,
		to: 1769.3,
		kind: 'api',
		value: '298ms'
	},
	{ label: '软导航 replace → /whotel/list', from: 1798.5, to: 1813.5, kind: 'gate', value: '1813.5' },
	{ label: 'list 路由 chunk ×14（304）', from: 1799, to: 1866.3, kind: 'res', value: '67ms' },
	{
		label: 'criteria/listByCityCodeWithSceneCascading ×2（同 URL）',
		from: 1814,
		to: 2172.6,
		kind: 'critical',
		value: '162+144'
	},
	{ label: 'getInitInfo（第二次 · 133ms）', from: 1952, to: 2084.7, kind: 'api', value: '133ms' },
	{ label: 'HOTEL_SEARCH_COUNT（api.m.jd.com）', from: 1960, to: 2076.4, kind: 'api', value: '116ms' },
	{
		label: '高德 AMap SDK 342KB（304 · 只用定位模块）',
		from: 1963,
		to: 2123.5,
		kind: 'map',
		value: '161ms'
	},
	{ label: 'wmstaff HTML 2KB + CSS 381KB（304）', from: 2011, to: 2098.8, kind: 'res', value: '2011–2099', hollow: true },
	{ label: 'wmstaff umi.js 2486KB（304）', from: 2109, to: 2210.4, kind: 'res', value: '101ms' },
	{ label: '高德定位 log/init + regeo #1', from: 2186, to: 2365.1, kind: 'map', value: '142ms' },
	{ label: 'hotel/bim/findLandmarkByCategory', from: 2223, to: 2359.5, kind: 'api', value: '137ms' },
	{ label: 'hotel/search POST（wait 3405）', from: 2233, to: 5681.2, kind: 'critical', value: '3448ms' },
	{ label: 'hotel/filter/list', from: 2236, to: 2422.3, kind: 'api', value: '186ms' },
	{ label: 'uranus 日志 ×13（首批）', from: 2293, to: 2383, kind: 'api', value: '并行', hollow: true },
	{ label: 'hotel/bim/locationCategory', from: 2381, to: 2524.8, kind: 'api', value: '144ms' },
	{ label: '高德 regeo #2 + district ×2', from: 2401, to: 2572.4, kind: 'map', value: '146ms' },
	{ label: '百度坐标转换（qt=coords）', from: 2561, to: 2737, kind: 'map', value: '176ms' },
	{ label: '定位成功（hotel_locate_success）', from: 2744.5, to: 2744.5, kind: 'mark', value: '2744.5ms' },
	{ label: '列表可用（hotel_search_success）', from: 5698.5, to: 5698.5, kind: 'mark', value: '5698.5ms' },
	{ label: 'TTI（最后一段长任务结束）', from: 5752.5, to: 5752.5, kind: 'mark', value: '5752.5ms' },
	{ label: 'pay/activity/can/useActivity', from: 5742, to: 5889.7, kind: 'api', value: '148ms' },
	{ label: '字体 jd-font / JDZhengHT（304）', from: 5757, to: 5888.5, kind: 'res', value: '132ms' },
	{ label: '卡片图 ×8（华住 3 / 艺龙 5）', from: 5791, to: 6239.4, kind: 'res', value: '447ms' },
	{ label: 'LCP（首张卡片图）', from: 5812, to: 5812, kind: 'mark', value: '5812ms' }
];

export const PROD3_TRACE_CHAIN: ProdChainStep[] = [
	{
		stage: 'LCP 前',
		step: '文档 + 壳',
		window: '0–888',
		ms: '888ms',
		blocks: 'FCP 888ms；HTML 只有 2KB，代价在 app.js 2884KB 的解析执行（FCP 前一段 574ms 长任务）'
	},
	{
		stage: 'LCP 前',
		step: 'jump 初始化 7 接口',
		window: '988–1769.3',
		ms: '781.3ms',
		blocks:
			'两批接口，最长 applicationForm 296.3ms（wait 213）；第一批三条各被 OPTIONS 挡 45–57ms（预检没有 Access-Control-Max-Age）'
	},
	{
		stage: 'LCP 前',
		step: '列表路由 + listByCity ×2',
		window: '1769.3–2233',
		ms: '463.7ms',
		blocks:
			'1798.5 切路由；chunk ×14 只用 67ms；两次 listByCity 各约 205ms（162 / 144 wait），第二次回包 60ms 后 search 才发出'
	},
	{
		stage: '跨 LCP',
		step: 'hotel/search',
		window: '2233–5681.2',
		ms: '3448.2ms',
		blocks: 'wait 3405ms 占 98.7%、占 LCP 的 58.6%；gzip 3.8KB / 解码 20.8KB，时间基本都在服务端'
	},
	{
		stage: '跨 LCP',
		step: '解析 + 首图上屏',
		window: '5681.2–5812',
		ms: '130.8ms',
		blocks: '67ms 长任务 5685.5–5752.5 建卡；search_success 5698.5、TTI 5752.5；卡片图 5791 起请求，LCP 5812'
	},
	{
		stage: 'LCP 后',
		step: '定位链（与 search 并行）',
		window: '2186–2737',
		ms: '551ms',
		blocks:
			'log/init 141.6、regeo ×2、district ×2、坐标转换 171.9、百度 qt=coords 176；search 2233 已发出，locate_success 2744.5 不挡搜索，但 regeo / district 仍重复'
	},
	{
		stage: 'LCP 后',
		step: '卡片图补全',
		window: '5812–6239.4',
		ms: '427.4ms',
		blocks: '华住 3 张 258.1 / 376.8 / 447.4ms、艺龙最慢 308.5ms；LCP 已经定格，只影响列表完整度'
	},
	{
		stage: 'LCP 后',
		step: 'uranus / 埋点',
		window: '5694–6173',
		ms: '6 条',
		blocks: '4 条 5694–5784 压在列表上屏窗口，2 条 6115–6173 压在图片补全窗口'
	}
];

export const PROD3_TRACE_ACTIONS: ProdAction[] = [
	{
		priority: 'P0',
		title: '压 hotel/search 后端等待',
		detail:
			'wait 3405ms 占这次请求的 98.7%、占 LCP 的 58.6%，是唯一决定项；同一构建五个样本里它一直在剧烈波动：22:03 是 3104、23:26 是 3979、23:48 是 1787、00:01 是 2765、本次 3405，响应始终只有 3.8–20.8KB。首屏只回列表必需字段、加服务端缓存/预热、下游并行化。',
		gain: '决定 5.8s 的地板',
		apis: ['tmc-flow-director.jd.com/mall-hotel-web/hotel/search']
	},
	{
		priority: 'P0',
		title: '去掉 listByCity 重复调用',
		detail:
			'criteria/listByCityCodeWithSceneCascading 同一 URL 又发了两次：1814→2028.5（214.5ms，wait 162）、1966→2172.6（206.6ms，wait 144），第二次在第一次还没回来时发出；hotel/search 在第二次回包 60ms 后才发出（第一次回包时并没有发）。这次两次都只有 200ms 级，但结构上列表仍在为重复请求多付一整趟。',
		gain: '约 205ms + 省一次 RTT',
		apis: ['tmc-flow-director.jd.com/mall-web/csc/criteria/hotel/listByCityCodeWithSceneCascading']
	},
	{
		priority: 'P0',
		title: 'getInitInfo 别再调第二次',
		detail:
			'getInitInfo 在 jump（991–1217.7，226.7ms）和 list（1952–2084.7，132.7ms）各调一次，第二次正好落在 listByCity 第一次的等待窗口里，白占 4× CPU 的主线程。',
		gain: '省 133ms 主线程',
		apis: [
			'tmc-flow-director.jd.com/mall-web/csc/common/getInitInfo',
			'tmc-flow-director.jd.com/mall-web/csc/basics/user/findCurrentUser'
		]
	},
	{
		priority: 'P1',
		title: '给 preflight 加 Access-Control-Max-Age',
		detail:
			'全程仍是 15 次 OPTIONS 预检、响应头只有 cache-control: max-age=0，每个跨域请求都得先付一次预检：jump 第一批三条各被挡 45–57ms，第二批被挡 67–84ms，listByCity 51.3、findLandmark 37.8、search 41.2、filter 40.3。给 tmc-flow-director 的预检加 max-age=600 即可省掉重复预检。',
		gain: '首屏约 50–80ms，全程 15 次预检',
		apis: ['tmc-flow-director.jd.com/mall-web/common/server/time']
	},
	{
		priority: 'P1',
		title: '去掉 jump 中转',
		detail:
			'jump 初始化 781.3ms + 列表路由 45ms = 826ms，占 LCP 的 14.2%。jump 只做转发，却加载整壳 + 7 个接口；直接渲染列表并复用初始化结果。',
		gain: 'LCP 前移约 0.8s（估算）',
		apis: [
			'tmc-flow-director.jd.com/mall-web/csc/common/server/time',
			'tmc-flow-director.jd.com/mall-web/csc/basics/company/new/canPay'
		]
	},
	{
		priority: 'P1',
		title: '地图 SDK 也懒掉',
		detail:
			'瓦片已经不再请求（地图懒初始化生效），但 342KB 的 AMap SDK 仍在 1963–2123.5 落在 listByCity 的等待窗口里，只用到 Geolocation / Geocoder / DistrictSearch；把 SDK 加载推到用户真正打开地图 tab，或 search 回包后 idle 再加载。',
		gain: '省 161ms + 342KB 解析',
		apis: ['webapi.amap.com/maps', 'restapi.amap.com/v3/geocode/regeo']
	},
	{
		priority: 'P1',
		title: '定位链合并成一次',
		detail:
			'2186–2737 共 551ms、串行多段：log/init 141.6、regeo ×2、district ×2、坐标转换 171.9、百度 qt=coords 176。regeo 与 district 各重复一次；坐标直接从定位回调传给 search，由服务端做逆地理，省掉百度这一跳。',
		gain: '约 0.35s（与 search 并行）',
		apis: [
			'restapi.amap.com/v3/geocode/regeo',
			'restapi.amap.com/v3/config/district',
			'api.map.baidu.com/?qt=coords'
		]
	},
	{
		priority: 'P2',
		title: 'uranus 日志合并',
		detail:
			'21 条 /log/m：13 条在 2293–2383 集中爆发（正卡在 search 等待窗口开头），4 条 5694–5784 压在列表上屏、2 条 6115–6173 压在图片补全。合并批量并改 sendBeacon。',
		gain: '减少连接与主线程争用',
		apis: ['uranus.jd.com/log/m']
	},
	{
		priority: 'P2',
		title: 'wmstaff 与字体',
		detail:
			'wmstaff HTML + CSS 381KB（304）2011–2098.8、umi.js 2486KB（304）2109–2210.4 压在 search 发出前；字体 2×27KB 5757–5888.5 用掉 131.5ms。前者移到 load 后 idle，后者 preload + font-display: swap。',
		gain: '降 TBT / 消除文本延迟',
		apis: [
			'trip.jd.com/wmstaff/umi.4b9dbc36.js',
			'trip.jd.com/whotel/font/jd-font.ttf',
			'trip.jd.com/whotel/font/JDZhengHT-EN-Regular.ttf'
		]
	}
];

// 11-09 16:37（构建 1.20261106.213617）→ 11-13 01:04（1.20261112.205937，第五次）。
export const PROD3_TRACE_DELTA: ProdDeltaRow[] = [
	{ label: '构建版本', pre: '1.20261106.213617', prod: '1.20261112.205937', diff: '换代' },
	{ label: 'HAR 条目', pre: '163', prod: '128', diff: '−35' },
	{ label: 'TTFB', pre: '58.3ms', prod: '49.7ms', diff: '−8.6ms' },
	{ label: 'FCP', pre: '800ms', prod: '888ms', diff: '+88ms' },
	{ label: 'LCP', pre: '3776ms（地图首帧）', prod: '5812ms（首张卡片图）', diff: '元素变了' },
	{ label: 'TTI', pre: '3641.7ms', prod: '5752.5ms', diff: '+2110.8ms' },
	{ label: 'TBT', pre: '658ms', prod: '315ms', diff: '−343ms' },
	{ label: 'onLoad', pre: '2663.1ms', prod: '1383.5ms', diff: '−1279.6ms' },
	{ label: 'jump 初始化', pre: '1095–1892（797ms）', prod: '988–1769.3（781.3ms）', diff: '−15.7ms' },
	{ label: 'csc/jwt', pre: '331ms', prod: '无请求', diff: '登录态复用' },
	{ label: '地图首帧瓦片', pre: '3553ms 起', prod: '无瓦片请求', diff: '地图懒初始化' },
	{ label: '定位成功事件', pre: '3521.8ms', prod: '2744.5ms', diff: '早于 search_success' },
	{ label: 'hotel/search', pre: '5630ms（wait 5589）', prod: '3448.2ms（wait 3405）', diff: '−2181.8ms' },
	{ label: 'hotel_search_success', pre: '9226.8ms', prod: '5698.5ms', diff: '−3528.3ms' },
	{ label: '卡片首图', pre: '9297ms', prod: '5791ms', diff: '−3506ms' }
];

export const PROD3_TRACE_DATA: ProdTraceData = {
	key: 'r3',
	meta: PROD3_TRACE_META,
	vitals: PROD3_TRACE_VITALS,
	vitalsNote:
		'LCP 5812ms 是列表首张卡片图（dpa 明确，与 22:03 / 23:26 同一个元素），比 TTI 5752.5ms 还晚 59.5ms、比 hotel_search_success 5698.5ms 晚 113.5ms：主线程先在 5752.5 空下来，卡片图 5791 批量起请求，5812 才定格。TBT 315ms 是明确好转（11-09 是 658ms，降 52%），由 FCP 之后 7 段长任务的 (dur−50) 相加得到，最后一段 5685.5–5752.5 的结束时刻就是 TTI。LCP 5812ms 仍是「差」，瓶颈从地图首帧换成了 hotel/search 的 3405ms 等待（占 58.6%）。',
	lcp: PROD3_TRACE_LCP,
	scale: 6500,
	ticks: [0, 1000, 2000, 3000, 4000, 5000, 6000],
	marks: [
		{ ms: 888, label: 'FCP 888', cls: 'fcp' },
		{ ms: PROD3_TRACE_LCP.ms, label: 'LCP 5812', cls: 'lcp' },
		{ ms: 6239.4, label: '图片齐 6239', cls: 'end' }
	],
	lcpSection: {
		title: '一、LCP 5.81s 回到首张卡片图，其中 3.45s（58.6%）在等 hotel/search',
		lead: '这是同一构建里第一次既跑到 LCP 信标、又拿到 dpa 的样本：LCP 5812ms 是列表第一张酒店卡片的照片，元素与 22:03 / 23:26 两次完全相同（23:48 / 00:01 两次录制太短，LCP 信标没发出来）。链路很干净：hotel/search 2233ms 发出、5681.2ms 回包，wait 3405ms 占 58.6%；回包后一段 67ms 长任务建卡（5698.5 列表可用、5752.5 TTI），8 张卡片图 5791 批量起请求，LCP 5812 定格。LCP 之后还有 427.4ms 在补慢图（最慢 447.4ms）。',
		budgetTitle: 'LCP 5812ms 预算（0 → 5812）',
		budgetBadge: 'hotel/search wait 占 58.6%',
		budgetNote:
			'壳 888 · 脚本空窗 100 · jump 初始化 781.3 · 列表路由 45 · listByCity ×2 419 · hotel/search 3448.2 · 解析首图 130.8（ms）；jump 段（988–1769.3）占 13.4%。',
		tailTitle: 'LCP 之后的补全 427.4ms（5812 → 6239.4）',
		tailBadge: '卡片图 5791–6239.4',
		tailNote:
			'列表在 LCP 前 113.5ms 就可用（hotel_search_success 5698.5）、主线程 5752.5 就空了；LCP 之后只剩慢图补全（华住 3 张 258.1 / 376.8 / 447.4ms）和 useActivity / 字体的收尾。'
	},
	lcpPhases: PROD3_LCP_PHASES,
	tailPhases: PROD3_TAIL_PHASES,
	rows: PROD3_TRACE_ROWS,
	compare: {
		title: '二、与 11-09 16:37 对比（不同构建 · 单样本）',
		columns: ['指标', '11-09 16:37', '11-13 01:04', '差'],
		note: '两次是不同构建（11-09 是 1.20261106.213617，今天是 1.20261112.205937），都是单样本，而且 LCP 元素从地图首帧变成了首张卡片图，LCP 数值不能直接比。能对照的是结构：jwt 消失（登录态复用）、地图瓦片消失（地图懒初始化）、定位链 2186 起与 search 2233 并行、search wait 从 5589 降到 3405、列表可用从 9226.8 提前到 5698.5、TBT 从 658 降到 315。同一构建今晚已采五次：22:03（LCP 5344、wait 3104）、23:26（LCP 6360、wait 3979）、23:48（无 LCP、wait 1787）、00:01（无 LCP、wait 2765）、01:04（LCP 5812、wait 3405）——波动最大的一直是 search 的 wait，单样本只能看链路结构，不能当页面水位，也不做版本归因。',
		rows: PROD3_TRACE_DELTA
	},
	chain: { title: '三、串行阻塞链', rows: PROD3_TRACE_CHAIN },
	actions: { title: '四、优化方案', rows: PROD3_TRACE_ACTIONS },
	caliber:
		'口径与限制：单次采样（2026-11-13 01:04:19，生产 trip.jd.com），构建 1.20261112.205937，CPU 4× 降速，热缓存——app.js 2884KB、app.css 539KB、wmstaff 2.9MB 全是 304。完整 HAR 128 条（其中 15 条是 OPTIONS 预检，不计入业务请求）+ SGM 信标 5 条（sgm-web 4.2.1）。HAR 的 serverIPAddress 全部是 127.0.0.1（本地代理），绝对网络耗时含代理影响；HAR 本身不含 CPU 降速设置，按录制条件（4×）理解。LCP 取自最后一条信标（17.47s 发出）：5812ms，带 dpa，元素是列表首张卡片图；「列表可用」取业务事件 hotel_search_success（5698.5ms）。l[] 8 段长任务中 FCP 之后 7 段的 (dur−50) 相加正好等于 TBT 315，最后一段 5685.5–5752.5 的结束时刻等于 TTI 5752.5。HAR 与信标起点差约 5ms（search 回包 HAR 5681.2 / 信标 5682.9），预算中 FCP / LCP / TTI / 业务事件用信标口径、接口窗口用 HAR 口径。收益为按时间差的估算，不是 A/B 实测。'
};
