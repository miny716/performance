// 2026-11-09 生产「jump → list」第二次采样（16:37:11，距第一次 18 分钟，同构建 1.20261106.213617）。
// 数据源：完整 HAR 163 条 + 页面自上报的 SGM 信标 7 条（sgm-web 4.2.1）。
// 口径提醒：
// 1) 本条样本 TTI 3641.7ms 早于 LCP 3776ms：TTI 是「最后一段长任务结束」，主线程在等 hotel/search 时进入了空闲，
//    不代表列表可用；本页用业务事件 hotel_search_success（9226.8ms）作为「列表可用」的终点。
// 2) v[] 的 LCP 3776ms 没有 dpa；元素仍是时间对齐推断（首帧瓦片 3553 → POI 检索 3638–3759 → LCP 3776）。
// 3) l[] 的 8 条 start/end 是长任务：FCP 800 之后各条 (dur−50) 相加 = TBT 658，最后一条 3565.7–3641.7 的结束时刻 = TTI。

import type {
	ProdAction,
	ProdChainStep,
	ProdDeltaRow,
	ProdPhase,
	ProdRow,
	ProdTraceData
} from './hotel-jump-list-trace-types';

export const PROD2_TRACE_META = {
	label: '2026-11-09 16:37:11',
	env: '生产 trip.jd.com',
	device: 'iPhone · iOS 18.5 · 375×667 · DPR 2 · 4G',
	throttle: 'CPU 4× 降速',
	sampling: '单次采样 · 热缓存',
	source: '完整 HAR 163 条（含静态资源）+ SGM 信标 7 条'
};

export const PROD2_TRACE_VITALS = [
	{ label: 'TTFB', value: '58.3', unit: 'ms', hot: false },
	{ label: 'FCP', value: '800', unit: 'ms', hot: false },
	{ label: 'LCP', value: '3776', unit: 'ms', hot: false },
	{ label: 'TTI', value: '3641.7', unit: 'ms', hot: false },
	{ label: 'TBT', value: '658', unit: 'ms', hot: true },
	{ label: 'onLoad', value: '2663', unit: 'ms', hot: false }
];

export const PROD2_TRACE_LCP = {
	ms: 3776,
	dpaFound: false,
	kind: '推断：地图面板内的瓦片 / 标记图',
	position:
		'列表页 .hotelSearchList 下的地图面板 .hotelMapPanel；元素是该面板内的 <img>（推断，本样本没有 dpa 可比对）。',
	evidence:
		'首批 4 块瓦片 3553–3557ms 返回（z12 x789–792/y294，和 16:19 那次完全同一组），地图 POI 检索（qt=business）3638–3759ms，LCP 3776ms 比瓦片晚 219ms、比 POI 检索返回晚 17ms；搜索成功后 9282ms 的第二批瓦片是同一中心缩到 z9（98/36），没有再抬高 LCP；酒店卡片首图 9297ms 才开始加载，远晚于 LCP，可以排除。',
	noSelector:
		'本 HAR 的信标 v[] 只带 name/value，没有 dpa 字段，无法给出元素选择器；元素结论是时间对齐推断，不是抓取到的 DOM 路径。'
};

export const PROD2_LCP_PHASES: ProdPhase[] = [
	{
		key: 'shell',
		label: '壳 → FCP',
		from: 0,
		to: 800,
		color: '#94a3b8',
		detail: '文档 TTFB 56ms（信标 58.3）+ app.css 537KB / app.js 2875KB 都是 304 复核 → FCP 800'
	},
	{
		key: 'gap1',
		label: '脚本空窗',
		from: 800,
		to: 1095,
		color: '#cbd5e1',
		detail: 'FCP 之后 295ms 才发第一个业务接口：2.9MB app.js 在 4× CPU 下解析执行'
	},
	{
		key: 'jump',
		label: 'jump 初始化',
		from: 1095,
		to: 1892,
		color: '#a78bfa',
		detail:
			'7 个接口分两批：1095–1331 三条（server/time、getInitInfo、findCurrentUser），1603–1892 四条（canPay、findRankApprove、findByTravelTypeAndUserId、getBusinessMallBanner）；最长一条 wait 242ms'
	},
	{
		key: 'handoff',
		label: '收尾 + 切路由',
		from: 1892,
		to: 2110,
		color: '#cbd5e1',
		detail: '最后一条 jump 接口结束到 list chunk 发起，空窗 218ms'
	},
	{
		key: 'map',
		label: '列表路由 + 地图首帧',
		from: 2110,
		to: 3776,
		color: '#22c55e',
		detail:
			'list chunk ×10（全 304）2110–2195；listByCity 2122–2349、jwt 2289–2620；定位链 2908–3310、百度坐标转换 3343–3515；首帧瓦片 z12 3553–3557 才发出，POI 检索 3638–3759，渲染到 LCP 3776'
	}
];

// LCP 3776 → 列表可用 9226.8（hotel_search_success），共 5450.8ms。
export const PROD2_TAIL_PHASES: ProdPhase[] = [
	{
		key: 'search',
		label: 'hotel/search 余下等待',
		from: 3776,
		to: 9181,
		color: '#ef4444',
		detail: 'hotel/search 3551 就发出（比 LCP 早 225ms），到 9181 才返回：总 5630ms，其中 wait 5589ms；响应只有 21KB'
	},
	{
		key: 'apply',
		label: '解析 + 列表上屏',
		from: 9181,
		to: 9226.8,
		color: '#22c55e',
		detail: '解析 21KB 响应并写入列表状态，hotel_search_success 9226.8ms'
	}
];

export const PROD2_TRACE_ROWS: ProdRow[] = [
	{ label: 'jump 文档 / TTFB', from: 0, to: 56, kind: 'doc', value: '56ms' },
	{ label: 'app.css 537KB + app.js 2875KB（304）', from: 105, to: 206, kind: 'res', value: '101ms · 304' },
	{
		label: '百度地图 JS API v2.0 + getscript',
		from: 747,
		to: 1856,
		kind: 'map',
		value: '747 → 1856',
		hollow: true
	},
	{ label: 'jump 首屏 chunk 14 / 2014 / 7408（304）', from: 749, to: 815, kind: 'res', value: '66ms' },
	{
		label: 'jump 初始化 ×3（server/time · getInitInfo · findCurrentUser）',
		from: 1095,
		to: 1331,
		kind: 'api',
		value: '1095 → 1331'
	},
	{
		label: 'jump 初始化 ×4（canPay · rank · applicationForm · banner）',
		from: 1603,
		to: 1892,
		kind: 'api',
		value: '1603 → 1892'
	},
	{ label: 'list 路由 chunk ×10（304）', from: 2110, to: 2195, kind: 'res', value: '85ms' },
	{
		label: 'criteria/listByCityCodeWithSceneCascading',
		from: 2122,
		to: 2349,
		kind: 'api',
		value: '227ms'
	},
	{ label: 'csc/jwt（列表页换票 · 串行闸门）', from: 2289, to: 2620, kind: 'gate', value: '331ms' },
	{
		label: 'wmstaff 预取 381KB CSS + 2486KB JS（304）',
		from: 2455,
		to: 2916,
		kind: 'res',
		value: '304',
		hollow: true
	},
	{ label: 'uranus 日志 ×14（首批）', from: 2662, to: 2772, kind: 'api', value: '并行', hollow: true },
	{ label: 'saveBizDataInfo', from: 2733, to: 2888, kind: 'api', value: '155ms' },
	{ label: 'getInitInfo（第二次）', from: 2735, to: 2863, kind: 'api', value: '128ms' },
	{ label: '高德 AMap SDK（342KB · 304）', from: 2740, to: 2828, kind: 'map', value: '88ms' },
	{
		label: '高德 regeo ×2 / coordinate / district ×2',
		from: 2908,
		to: 3310,
		kind: 'map',
		value: '402ms'
	},
	{ label: '百度坐标转换（qt=coords）', from: 3343, to: 3515, kind: 'map', value: '172ms' },
	{
		label: 'findLandmark / filter list / locationCategory',
		from: 3522,
		to: 3846,
		kind: 'api',
		value: '并行',
		hollow: true
	},
	{ label: 'hotel/search POST（后端 wait 5589）', from: 3551, to: 9181, kind: 'critical', value: '5630ms' },
	{ label: '百度地图瓦片首帧 ×4（z12 · 790/294）', from: 3553, to: 3557, kind: 'map', value: '4ms' },
	{ label: 'qt=business（地图 POI 检索）', from: 3638, to: 3759, kind: 'map', value: '121ms' },
	{ label: 'LCP', from: 3776, to: 3776, kind: 'mark', value: '3776ms' },
	{ label: '结果渲染长任务（90ms）', from: 9197, to: 9287, kind: 'critical', value: '9197 → 9287' },
	{ label: '列表可用（hotel_search_success）', from: 9226.8, to: 9226.8, kind: 'mark', value: '9226.8ms' },
	{ label: '字体 jd-font / JDZhengHT（304）', from: 9264, to: 9339, kind: 'res', value: '75ms' },
	{ label: '百度地图瓦片重绘 ×8（z12 → z9）', from: 9282, to: 9285, kind: 'map', value: '9282' },
	{ label: '酒店卡片首图 ×8（elong / 华住）', from: 9297, to: 9298, kind: 'res', value: '9297 起' }
];

export const PROD2_TRACE_CHAIN: ProdChainStep[] = [
	{
		stage: 'LCP 前',
		step: '文档 + 壳',
		window: '0–800',
		ms: '800ms',
		blocks: 'FCP 800ms；首屏 HTML 只有 2KB，代价在 2.9MB app.js 的解析执行'
	},
	{
		stage: 'LCP 前',
		step: 'jump 初始化 7 接口',
		window: '1095–1892',
		ms: '797ms',
		blocks: 'jump 收尾到 /list 的 chunk 发起还有 218ms 空窗'
	},
	{
		stage: 'LCP 前',
		step: 'list 路由 chunk ×10',
		window: '2110–2195',
		ms: '85ms',
		blocks: '比第一次晚 269ms；地图面板挂载的前提'
	},
	{
		stage: 'LCP 前',
		step: 'csc/jwt（列表页换票）',
		window: '2289–2620',
		ms: '331ms',
		blocks: '这次不挡 LCP：首帧瓦片 3553 才发'
	},
	{
		stage: 'LCP 前',
		step: '定位链（regeo / 坐标转换 / district）',
		window: '2908–3310',
		ms: '402ms',
		blocks: '定位成功事件 3521.8ms；地图首帧排在它后面'
	},
	{
		stage: 'LCP 前',
		step: '百度坐标转换',
		window: '3343–3515',
		ms: '172ms',
		blocks: '首帧瓦片 3553 在它返回 38ms 后才发出——直接把 LCP 推到 3776'
	},
	{
		stage: 'LCP 前',
		step: '百度地图首帧瓦片 ×4',
		window: '3553–3557',
		ms: '4ms',
		blocks: 'LCP 3776ms：POI 检索 3638–3759 之后 17ms 绘制完成'
	},
	{
		stage: '跨 LCP',
		step: 'hotel/search',
		window: '3551–9181',
		ms: '5630ms',
		blocks: '比 LCP 早 225ms 发出；wait 5589ms，响应仅 21KB'
	},
	{
		stage: 'LCP 后',
		step: '解析 + 列表上屏',
		window: '9181–9287',
		ms: '106ms',
		blocks: 'hotel_search_success 9226.8ms；90ms 渲染长任务 9197–9287'
	},
	{
		stage: 'LCP 后',
		step: '地图重绘 + 卡片首图',
		window: '9282–9298',
		ms: '16ms',
		blocks: 'z9 瓦片 8 块 + 首图；完整列表约 9.3s'
	}
];

export const PROD2_TRACE_ACTIONS: ProdAction[] = [
	{
		priority: 'P0',
		title: '压 hotel/search 后端等待',
		detail:
			'wait 5589ms 占「LCP → 列表可用」5.45 秒的 99.2%，是列表可用时间的唯一决定项；响应只有 21KB，说明时间全花在服务端。首屏只回列表必需字段、加服务端缓存/预热、下游并行化。',
		gain: '决定 9.2s 上限',
		apis: ['tmc-flow-director.jd.com/mall-hotel-web/hotel/search']
	},
	{
		priority: 'P0',
		title: '地图首帧别排在定位链后面',
		detail:
			'第一次首帧瓦片 2027ms 就发出（定位链 2558 之前），这次等到 3553ms（定位成功 3521.8、百度坐标转换 3515 之后），LCP 因此从 2332 涨到 3776。先用 URL 的 cityId=110100 画地图，定位结果回来只做增量移动，别等坐标转换。',
		gain: 'LCP 回到约 2.3s（按第一次）',
		apis: ['api.map.baidu.com/?qt=coords', 'apimaponline0.bdimg.com/tile/']
	},
	{
		priority: 'P0',
		title: '列表别重复初始化',
		detail:
			'getInitInfo 在 jump（1096–1331，235ms）和 list（2735–2863，128ms）各调一次，另加 saveBizDataInfo 155ms；list 这一次正好压在定位链与首帧瓦片之间，白占 4× CPU 的主线程。',
		gain: '省一次 128ms + 155ms 主线程占用',
		apis: [
			'tmc-flow-director.jd.com/mall-web/csc/common/getInitInfo',
			'tmc-flow-director.jd.com/mall-web/csc/saveBizDataInfo'
		]
	},
	{
		priority: 'P1',
		title: '定位链服务端化 / 并行',
		detail:
			'regeo 调了两次（2908、3158）、district 两次（3161、3241）、另加 coordinate/convert 与百度坐标转换 172ms，串行 402ms 全压在首帧瓦片和 hotel/search 前面。坐标直接传给 search，由服务端做 regeo。',
		gain: '约 500ms（同时前移 LCP）',
		apis: [
			'restapi.amap.com/v3/geocode/regeo',
			'restapi.amap.com/v3/config/district',
			'api.map.baidu.com/?qt=coords'
		]
	},
	{
		priority: 'P1',
		title: '列表复用 jump 已拿到的 token',
		detail:
			'jump 的 URL 本来就带 accessToken，history.replace 到 /list 后 token 从 URL 消失，列表 componentWillMount 又用空 jwtToken 换票：331ms、wait 289ms。这次它不挡 LCP，但挡在定位链前面。',
		gain: '约 330ms',
		apis: ['tmc-flow-director.jd.com/mall-web/csc/jwt']
	},
	{
		priority: 'P1',
		title: '去掉 jump 中转',
		detail:
			'jump 初始化 797ms + 收尾空窗 218ms = 1015ms，占 LCP 的 27%。jump 自身只做转发，却加载整壳 + 7 个接口，列表侧又调 getInitInfo / saveBizDataInfo。直接渲染列表并复用初始化结果。',
		gain: 'LCP 有望压到 1.5s 内（估算）',
		apis: [
			'tmc-flow-director.jd.com/mall-web/csc/common/server/time',
			'tmc-flow-director.jd.com/mall-web/csc/basics/user/findCurrentUser'
		]
	},
	{
		priority: 'P2',
		title: 'uranus 日志合并',
		detail:
			'22 条 /log/m 分六批（2662–2772、4022、9224–9234、9280、9629–9630、15390），正好压在 jwt 收尾、首帧瓦片和列表上屏窗口上；合并批量并改 sendBeacon。',
		gain: '减少连接与主线程争用',
		apis: ['uranus.jd.com/log/m']
	},
	{
		priority: 'P2',
		title: 'wmstaff 预取移出关键窗口',
		detail:
			'381KB CSS（2517–2569）+ 2486KB JS（2802–2916）虽然是 304，仍占连接与解析，时间点正好压在定位链上；移到 load 后 idle 或按需加载。',
		gain: '降低 TBT / 连接争用',
		apis: ['trip.jd.com/wmstaff/umi.4b9dbc36.js', 'trip.jd.com/wmstaff/umi.c972e051.css']
	},
	{
		priority: 'P2',
		title: '字体与可观测性',
		detail:
			'jd-font / JDZhengHT 9264ms 才到（各 27KB，304）：preload + font-display: swap；百度地图域名缺 Timing-Allow-Origin，瓦片耗时只能靠页面自上报的信标，补上才能进 SGM 资源分位。',
		gain: '消除文本延迟 / 补齐观测',
		apis: ['trip.jd.com/whotel/font/jd-font.ttf', 'trip.jd.com/whotel/font/JDZhengHT-EN-Regular.ttf']
	}
];

// 同一构建、同一城市、同一组瓦片坐标，相隔 18 分钟。
export const PROD2_TRACE_DELTA: ProdDeltaRow[] = [
	{ label: 'HAR 条目', pre: '158', prod: '163', diff: '+5' },
	{ label: 'TTFB', pre: '48.8ms', prod: '58.3ms', diff: '+9.5ms' },
	{ label: 'FCP', pre: '696ms', prod: '800ms', diff: '+104ms' },
	{ label: 'LCP', pre: '2332ms', prod: '3776ms', diff: '+1444ms' },
	{ label: 'TTI', pre: '6488.8ms', prod: '3641.7ms', diff: '−2847ms' },
	{ label: 'TBT', pre: '652ms', prod: '658ms', diff: '+6ms' },
	{ label: 'onLoad', pre: '2318.5ms', prod: '2663.1ms', diff: '+345ms' },
	{ label: 'jump 初始化 7 接口', pre: '985–1678（693ms）', prod: '1095–1892（797ms）', diff: '+104ms' },
	{ label: 'csc/jwt', pre: '397ms', prod: '331ms', diff: '−66ms' },
	{ label: '首帧瓦片（z12）', pre: '2027–2040', prod: '3553–3557', diff: '+1526ms' },
	{ label: '定位成功事件', pre: '2999.1ms', prod: '3521.8ms', diff: '+523ms' },
	{ label: 'hotel/search', pre: '3392ms（wait 3358）', prod: '5630ms（wait 5589）', diff: '+2238ms' },
	{ label: '搜索成功事件', pre: '6427.1ms', prod: '9226.8ms', diff: '+2800ms' },
	{ label: '卡片首图', pre: '6501ms', prod: '9297ms', diff: '+2796ms' }
];

const r2Search = PROD2_TAIL_PHASES.find((p) => p.key === 'search')!;
const R2_TAIL = 9226.8 - PROD2_TRACE_LCP.ms;

export const PROD2_TRACE_DATA: ProdTraceData = {
	key: 'r2',
	meta: PROD2_TRACE_META,
	vitals: PROD2_TRACE_VITALS,
	vitalsNote:
		'TTI 3641.7ms 早于 LCP 3776ms：那只是主线程在等 hotel/search 时进入的空闲点，列表当时还是空的。本页用业务事件 hotel_search_success（9226.8ms）表示「列表可用」。6 个 vitals 里只有 TBT 658ms 是明确的差，LCP 3776ms 落在「待改进」区间，CLS 0.014 正常——标准 vitals 都看不到这 5.6 秒的 XHR 等待。',
	lcp: PROD2_TRACE_LCP,
	scale: 10000,
	ticks: [0, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000],
	marks: [
		{ ms: 800, label: 'FCP 800', cls: 'fcp' },
		{ ms: PROD2_TRACE_LCP.ms, label: 'LCP 3776', cls: 'lcp' },
		{ ms: 9226.8, label: '列表可用 9227', cls: 'end' }
	],
	lcpSection: {
		title: '一、LCP 3.78s 是地图首帧，TTI 反而更早',
		lead: '第二次采样的地图首帧被排到了定位链和百度坐标转换之后：第一次 2027ms 就画出了瓦片，这次 3553ms 才发出请求，LCP 从 2332ms 涨到 3776ms。TTI 3641.7ms 比 LCP 还早 134ms——它只是「最后一段长任务结束」，那时 hotel/search 还在等，列表是空的。',
		budgetTitle: 'LCP 3776ms 预算（0 → 3776）',
		budgetBadge: '列表路由 + 地图首帧占 44%',
		budgetNote:
			'壳 800 · 脚本空窗 295 · jump 初始化 797 · 收尾切路由 218 · 列表路由与地图首帧 1666（ms）。',
		tailTitle: 'LCP → 列表可用 5451ms（3776 → 9226.8）',
		tailBadge: `hotel/search 占 ${(((r2Search.to - r2Search.from) / R2_TAIL) * 100).toFixed(1)}%`,
		tailNote:
			'hotel/search 余下等待 5405 · 解析上屏 46（ms）；9226.8 之后还有 60ms 渲染长任务、8 块 z9 瓦片、卡片首图 9297ms。'
	},
	lcpPhases: PROD2_LCP_PHASES,
	tailPhases: PROD2_TAIL_PHASES,
	rows: PROD2_TRACE_ROWS,
	compare: {
		title: '二、两次生产采样（16:19 vs 16:37，相隔 18 分钟）',
		columns: ['指标', '16:19 第一次', '16:37 第二次', '差'],
		note: '同一份构建 1.20261106.213617、同一城市（URL cityId=110100，定位 geo=310100）、同一组瓦片坐标（z12 790/294 → z9 98/36）。LCP 差 1.44 秒、hotel/search 差 2.24 秒、列表可用差 2.8 秒——单样本不能代表页面水位。两次都成立的是：LCP 由地图首帧决定（与搜索无关），列表可用由 hotel/search 的 wait 决定。TTI 差 −2847ms 是假象：第一次的长任务恰好在搜索回包后收尾（6488.8），第二次在搜索回包前 5.5 秒就进入空闲（3641.7）——越早反而说明主线程在干等。',
		rows: PROD2_TRACE_DELTA
	},
	chain: { title: '三、串行阻塞链', rows: PROD2_TRACE_CHAIN },
	actions: { title: '四、优化方案', rows: PROD2_TRACE_ACTIONS },
	caliber:
		'口径与限制：单次采样（2026-11-09 16:37:11，生产 trip.jd.com），CPU 4× 降速，热缓存——app.js 2875KB、app.css 537KB、wmstaff 2.9MB 全是 304；与 16:19 那次相隔 18 分钟。完整 HAR 163 条 + SGM 信标 7 条。SGM 的 l[] 不是 LCP：8 条 start/end 是长任务，FCP 之后各条 (dur−50) 相加 = TBT 658，最后一条 3565.7–3641.7 的结束时刻 = TTI；本页 LCP 取 v[] 的 3776ms。v[] 没有 dpa，LCP 元素是时间对齐推断。「列表可用」取业务事件 hotel_search_success（9226.8ms），因为 TTI 在主线程等待 XHR 时就已定格，不能代表列表可用。收益为按时间差的估算，不是 A/B 实测。'
};
