// 2026-11-09 生产「jump → list」单次链路实测（4× CPU 降速）。
// 数据源：完整 HAR 158 条（document 1 / script 43 / stylesheet 6 / fetch 29 / xhr 22 / image 37 / font 2 / preflight 18）
//        + 页面自上报的 SGM 信标 6 条（sgm-web 4.2.1）。
// 口径提醒：
// 1) SGM v[] 的 LCP 是 2332ms，且本条样本没有 dpa（LCP 元素选择器），元素只能推断。
// 2) SGM l[] 里的 10 条 start/end 是长任务（各条 (dur-50) 相加正好等于 TBT 652），不是 LCP 记录；
//    最后一条 6399.8–6488.8ms 的 89ms 长任务结束时刻等于 TTI，别把它当 LCP。
// 3) 11-02 那次是预发 + Fetch/XHR 过滤 HAR（47 条），这次是生产 + 全量 HAR；两次不等价，差异只作方向参考。

import type {
	ProdAction,
	ProdChainStep,
	ProdDeltaRow,
	ProdPhase,
	ProdRow,
	ProdTraceData
} from './hotel-jump-list-trace-types';

export const PROD_TRACE_META = {
	label: '2026-11-09 16:19:06',
	env: '生产 trip.jd.com',
	device: 'iPhone · iOS 18.5 · 375×667 · DPR 2 · 4G',
	throttle: 'CPU 4× 降速',
	sampling: '单次采样 · 热缓存',
	source: '完整 HAR 158 条（含静态资源）+ SGM 信标 6 条'
};

export const PROD_TRACE_VITALS = [
	{ label: 'TTFB', value: '48.8', unit: 'ms', hot: false },
	{ label: 'FCP', value: '696', unit: 'ms', hot: false },
	{ label: 'LCP', value: '2332', unit: 'ms', hot: false },
	{ label: 'TTI', value: '6489', unit: 'ms', hot: true },
	{ label: 'TBT', value: '652', unit: 'ms', hot: true },
	{ label: 'onLoad', value: '2319', unit: 'ms', hot: false }
];

export const PROD_TRACE_LCP = {
	ms: 2332,
	dpaFound: false,
	kind: '推断：地图面板内的瓦片 / 标记图',
	position:
		'列表页 .hotelSearchList 下的地图面板 .hotelMapPanel；元素是该面板内的 <img>（推断，本样本没有 dpa 可比对）。',
	evidence:
		'第一批 4 块瓦片 2027–2040ms 返回，随后是地图 POI 检索（qt=business）2131–2244ms，LCP 2332ms 分别比它们晚 292 / 88ms（4× CPU 下的解码 + 绘制）；搜索返回后的第二批瓦片 6483–6487ms 是同一中心、缩放从 z12 拉到 z9（790/294 → 98.75/36.75），没有再抬高 LCP；酒店卡片首图 6501ms 才开始加载，晚于 LCP，可以排除。',
	noSelector:
		'本 HAR 的信标 v[] 只带 name/value，没有 dpa 字段，无法像 11-02 那次一样给出元素选择器；元素结论是时间对齐推断，不是抓取到的 DOM 路径。'
};

// LCP 2332ms 的预算：0 → 2332。
export const PROD_LCP_PHASES: ProdPhase[] = [
	{
		key: 'shell',
		label: '壳 → FCP',
		from: 0,
		to: 696,
		color: '#94a3b8',
		detail: '文档 TTFB 46ms（信标 48.8）+ app.css 537KB / app.js 2875KB 都是 304 复核 → FCP 696'
	},
	{
		key: 'gap1',
		label: '脚本空窗',
		from: 696,
		to: 985,
		color: '#cbd5e1',
		detail: 'FCP 之后 289ms 才发第一个业务接口：2.9MB app.js 在 4× CPU 下解析执行'
	},
	{
		key: 'jump',
		label: 'jump 初始化',
		from: 985,
		to: 1678,
		color: '#a78bfa',
		detail:
			'7 个接口分两批：985–1236 三条（server/time、getInitInfo、findCurrentUser），1400–1678 四条（canPay、findRankApprove、findByTravelTypeAndUserId、getBusinessMallBanner）；最长一条 wait 227ms'
	},
	{
		key: 'handoff',
		label: '收尾 + 切路由',
		from: 1678,
		to: 1841,
		color: '#cbd5e1',
		detail: '最后一条 jump 接口结束到 list chunk 发起，空窗 163ms'
	},
	{
		key: 'map',
		label: '列表路由 + 地图首帧',
		from: 1841,
		to: 2332,
		color: '#22c55e',
		detail:
			'list chunk ×10（全 304）1841–1936；首帧瓦片 z12 x789–792/y294 2027–2040，随后 POI 检索（qt=business）2131–2244；渲染到 LCP 2332'
	}
];

// LCP → TTI 的补链：2332 → 6488.8，共 4156.8ms。
export const PROD_TAIL_PHASES: ProdPhase[] = [
	{
		key: 'jwt',
		label: 'jwt 收尾',
		from: 2332,
		to: 2378,
		color: '#fb7185',
		detail: 'csc/jwt 397ms（wait 360）在 LCP 之后 46ms 才结束；高德 SDK 在它返回 12ms 后发起'
	},
	{
		key: 'reinit',
		label: '二次初始化',
		from: 2378,
		to: 2558,
		color: '#a78bfa',
		detail: 'saveBizDataInfo 2386–2550（164ms）；getInitInfo 第二次 2387 发起（470ms，跨到下一段）'
	},
	{
		key: 'locate',
		label: '定位链',
		from: 2558,
		to: 2983,
		color: '#fbbf24',
		detail:
			'高德 regeo ×2（2558–2627、2735–2795）、coordinate/convert 2576–2652、district ×2（2732–2801、2820–2891）、百度坐标转换 2899–2983'
	},
	{
		key: 'gap2',
		label: '空窗',
		from: 2983,
		to: 3003,
		color: '#cbd5e1',
		detail: '百度坐标转换返回到 hotel/search 发起，20ms'
	},
	{
		key: 'search',
		label: 'hotel/search',
		from: 3003,
		to: 6395,
		color: '#ef4444',
		detail: '3392ms，其中 wait 3358ms；响应只有 20.9KB'
	},
	{
		key: 'render',
		label: '结果渲染',
		from: 6395,
		to: 6488.8,
		color: '#22c55e',
		detail: '一段 89ms 长任务（6399.8–6488.8）：渲染列表 + 地图从 z12 换到 z9 重绘；字体 6466–6543 与之重叠'
	}
];

export const PROD_TRACE_ROWS: ProdRow[] = [
	{ label: 'jump 文档 / TTFB', from: 0, to: 46, kind: 'doc', value: '46ms' },
	{
		label: 'app.css 537KB + app.js 2875KB（304）',
		from: 87,
		to: 158,
		kind: 'res',
		value: '71ms · 304'
	},
	{
		label: '百度地图 JS API v2.0 + getscript',
		from: 641,
		to: 1015,
		kind: 'map',
		value: '645 → 1015',
		hollow: true
	},
	{ label: 'jump 首屏 chunk 14 / 2014 / 7408（304）', from: 642, to: 707, kind: 'res', value: '65ms' },
	{
		label: 'jump 初始化 ×3（server/time · getInitInfo · findCurrentUser）',
		from: 985,
		to: 1236,
		kind: 'api',
		value: '985 → 1236'
	},
	{
		label: 'jump 初始化 ×4（canPay · rank · applicationForm · banner）',
		from: 1400,
		to: 1678,
		kind: 'api',
		value: '1400 → 1678'
	},
	{ label: 'SPA replace → /whotel/list', from: 1837, to: 1837, kind: 'mark', value: '1837ms' },
	{ label: 'list 路由 chunk ×10（304）', from: 1841, to: 1936, kind: 'res', value: '95ms' },
	{
		label: 'criteria/listByCityCodeWithSceneCascading',
		from: 1855,
		to: 2093,
		kind: 'api',
		value: '238ms'
	},
	{ label: 'csc/jwt（列表页换票 · 串行闸门）', from: 1981, to: 2378, kind: 'gate', value: '397ms' },
	{ label: '百度地图瓦片首帧 ×4（z12 · 790/294）', from: 2027, to: 2040, kind: 'map', value: '13ms' },
	{ label: 'qt=business（地图 POI 检索）', from: 2131, to: 2244, kind: 'map', value: '113ms' },
	{ label: 'LCP', from: 2332, to: 2332, kind: 'mark', value: '2332ms' },
	{ label: 'saveBizDataInfo', from: 2386, to: 2550, kind: 'api', value: '164ms' },
	{ label: 'getInitInfo（第二次）', from: 2387, to: 2857, kind: 'api', value: '470ms · wait 469' },
	{ label: '高德 AMap SDK（342KB · 304）', from: 2390, to: 2480, kind: 'map', value: '90ms' },
	{ label: 'uranus 日志 ×13', from: 2448, to: 2508, kind: 'api', value: '并行', hollow: true },
	{
		label: '高德 regeo ×2 / coordinate / district ×2',
		from: 2558,
		to: 2891,
		kind: 'map',
		value: '333ms'
	},
	{ label: '百度坐标转换（qt=coords）', from: 2899, to: 2983, kind: 'map', value: '84ms' },
	{
		label: 'wmstaff 预取 381KB CSS + 2486KB JS（304）',
		from: 2725,
		to: 2872,
		kind: 'res',
		value: '304',
		hollow: true
	},
	{
		label: 'findLandmark / filter list / locationCategory',
		from: 2998,
		to: 3287,
		kind: 'api',
		value: '并行',
		hollow: true
	},
	{
		label: 'hotel/search POST（后端 wait 3358）',
		from: 3003,
		to: 6395,
		kind: 'critical',
		value: '3392ms'
	},
	{ label: '字体 jd-font / JDZhengHT（304）', from: 6466, to: 6543, kind: 'res', value: '77ms' },
	{ label: '百度地图瓦片重绘 ×8（z12 → z9）', from: 6483, to: 6487, kind: 'map', value: '6483' },
	{ label: '结果渲染长任务（89ms）', from: 6399.8, to: 6488.8, kind: 'critical', value: '6399.8 → 6488.8' },
	{ label: 'TTI / 首屏可交互', from: 6488.8, to: 6488.8, kind: 'mark', value: '6488.8ms' },
	{ label: '酒店卡片首图 ×8（elong / 华住）', from: 6501, to: 6544, kind: 'res', value: '6501 起' }
];

export const PROD_TRACE_CHAIN: ProdChainStep[] = [
	{
		stage: 'LCP 前',
		step: '文档 + 壳',
		window: '0–696',
		ms: '696ms',
		blocks: 'FCP 696ms；首屏 HTML 只有 2KB，代价在 2.9MB app.js 的解析执行'
	},
	{
		stage: 'LCP 前',
		step: 'jump 初始化 7 接口',
		window: '985–1678',
		ms: '693ms',
		blocks: 'SPA replace：最后一条 findByTravelTypeAndUserId 结束 159ms 后 /list 的 chunk 才发起'
	},
	{
		stage: 'LCP 前',
		step: 'list 路由 chunk ×10',
		window: '1841–1936',
		ms: '95ms',
		blocks: '地图面板挂载：chunk 到位后才发起首帧瓦片'
	},
	{
		stage: 'LCP 前',
		step: '百度地图首帧瓦片 ×4',
		window: '2027–2040',
		ms: '13ms',
		blocks: 'LCP 2332ms：瓦片返回后还有约 292ms 的渲染延迟（4× CPU）'
	},
	{
		stage: 'LCP 后',
		step: 'csc/jwt（列表页换票）',
		window: '1981–2378',
		ms: '397ms',
		blocks: '高德 SDK：jwt 返回 12ms 后才发起；它在 LCP 之后才结束，不影响 LCP'
	},
	{
		stage: 'LCP 后',
		step: 'saveBizDataInfo + getInitInfo 第二次',
		window: '2386–2857',
		ms: '471ms',
		blocks: '主线程：与定位链重叠，不在网络关键路径上，但 4× CPU 下白占主线程'
	},
	{
		stage: 'LCP 后',
		step: '定位链（regeo / 坐标转换 / district）',
		window: '2558–2983',
		ms: '425ms',
		blocks: 'hotel/search：百度坐标转换返回 20ms 后发起搜索'
	},
	{
		stage: 'LCP 后',
		step: 'hotel/search',
		window: '3003–6395',
		ms: '3392ms',
		blocks: '列表数据 + 地图重绘：wait 3358ms，响应仅 20.9KB'
	},
	{
		stage: 'LCP 后',
		step: '结果渲染 + 瓦片重绘',
		window: '6395–6488.8',
		ms: '94ms',
		blocks: 'TTI 6488.8ms；酒店卡片首图 6501ms 才开始加载'
	}
];

export const PROD_TRACE_ACTIONS: ProdAction[] = [
	{
		priority: 'P0',
		title: '压 hotel/search 后端等待',
		detail:
			'wait 3358ms 占「LCP → TTI」4.16 秒里的 81.6%，是首屏可用时间的唯一决定项；响应只有 20.9KB，说明时间全花在服务端。首屏只回列表必需字段、加服务端缓存/预热、下游并行化。',
		gain: '决定 6.5s 上限',
		apis: ['tmc-flow-director.jd.com/mall-hotel-web/hotel/search']
	},
	{
		priority: 'P0',
		title: '搜索结果只更新 marker，别重绘整片地图',
		detail:
			'搜索返回后地图从 z12 缩到 z9（中心没变：z12 的 790/294 在 z9 正好是 98.75/36.75），6483ms 又拉 8 块瓦片，叠在 89ms 长任务上把 TTI 推到 6488.8ms。LCP 已经由首帧瓦片在 2332ms 拿到，后续整片重绘不会再抬高 LCP，只会拖 TTI。',
		gain: 'TTI 前移约 90ms + 少一轮瓦片',
		apis: ['apimaponline0.bdimg.com/tile/', 'apimaponline1.bdimg.com/tile/']
	},
	{
		priority: 'P0',
		title: '列表别重复初始化',
		detail:
			'getInitInfo 在 jump（987–1236，249ms）和 list（2387–2857，470ms）各调一次，另加 saveBizDataInfo 164ms。list 这一次与定位链重叠，白占 4× CPU 的主线程，也拖住后续渲染。',
		gain: '省一次 470ms 主线程占用',
		apis: [
			'tmc-flow-director.jd.com/mall-web/csc/common/getInitInfo',
			'tmc-flow-director.jd.com/mall-web/csc/saveBizDataInfo'
		]
	},
	{
		priority: 'P1',
		title: '列表复用 jump 已拿到的 token',
		detail:
			'jump 的 URL 本来就带 accessToken，history.replace 到 /list 后 token 从 URL 消失，列表 componentWillMount 又用空 jwtToken 换票：397ms、wait 360ms，高德 SDK 一直在等它。',
		gain: '约 400ms（只影响 LCP 之后的链）',
		apis: ['tmc-flow-director.jd.com/mall-web/csc/jwt']
	},
	{
		priority: 'P1',
		title: '定位链服务端化 / 并行',
		detail:
			'regeo 调了两次（2558、2735）、district 两次、另加 coordinate/convert 与百度坐标转换，串行 425ms 全压在 hotel/search 前面。坐标直接传给 search，由服务端做 regeo。',
		gain: '约 300ms',
		apis: [
			'restapi.amap.com/v3/geocode/regeo',
			'restapi.amap.com/v3/config/district',
			'api.map.baidu.com/?qt=coords'
		]
	},
	{
		priority: 'P1',
		title: '去掉 jump 中转',
		detail:
			'jump 占 LCP 的 49%（696–1841 共 1145ms）：自身只做转发，却加载整壳 + 7 个接口，列表侧又调 getInitInfo / saveBizDataInfo。直接渲染列表并复用初始化结果。',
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
			'21 条 /log/m 分五批（2318、2448–2508、3463、6424–6518、6840），正好压在 jwt 收尾、定位链和结果渲染窗口上；合并批量并改 sendBeacon。',
		gain: '减少连接与主线程争用',
		apis: ['uranus.jd.com/log/m']
	},
	{
		priority: 'P2',
		title: 'wmstaff 预取移出关键窗口',
		detail:
			'381KB CSS（2725–2765）+ 2486KB JS（2832–2872）虽然是 304，仍占连接与解析，时间点正好压在定位链上；移到 load 后 idle 或按需加载。',
		gain: '降低 TBT / 连接争用',
		apis: ['trip.jd.com/wmstaff/umi.4b9dbc36.js', 'trip.jd.com/wmstaff/umi.c972e051.css']
	},
	{
		priority: 'P2',
		title: '字体与可观测性',
		detail:
			'jd-font / JDZhengHT 6466ms 才到（各 27KB，304）：preload + font-display: swap；百度地图域名缺 Timing-Allow-Origin，瓦片耗时只能靠页面自上报的信标，补上才能进 SGM 资源分位。',
		gain: '消除文本延迟 / 补齐观测',
		apis: ['trip.jd.com/whotel/font/jd-font.ttf', 'trip.jd.com/whotel/font/JDZhengHT-EN-Regular.ttf']
	}
];

// 11-02 预发样本 vs 11-09 生产样本。环境不同、数据不同（11-02 搜索返回空），只作方向参考。
export const PROD_TRACE_DELTA: ProdDeltaRow[] = [
	{ label: 'TTFB', pre: '278ms', prod: '48.8ms', diff: '−229ms' },
	{ label: 'FCP', pre: '848ms', prod: '696ms', diff: '−152ms' },
	{ label: 'LCP', pre: '6112ms', prod: '2332ms', diff: '−3780ms' },
	{ label: 'TTI', pre: '5987.2ms', prod: '6488.8ms', diff: '+502ms' },
	{ label: 'TBT', pre: '449ms', prod: '652ms', diff: '+203ms' },
	{ label: 'onLoad', pre: '2162ms', prod: '2318.5ms', diff: '+157ms' },
	{ label: 'jump 初始化 7 接口窗口', pre: '915–1272（357ms）', prod: '985–1678（693ms）', diff: '+336ms' },
	{ label: 'csc/jwt', pre: '798ms', prod: '397ms', diff: '−401ms' },
	{ label: '定位 + 二次初始化窗口', pre: '2514–3139（625ms）', prod: '2378–3003（625ms）', diff: '0' },
	{ label: 'hotel/search', pre: '2774ms（wait 2740）', prod: '3392ms（wait 3358）', diff: '+618ms' },
	{ label: 'FCP → LCP', pre: '5264ms', prod: '1636ms', diff: '−3628ms' }
];

const r1Search = PROD_TAIL_PHASES.find((p) => p.key === 'search')!;
const R1_TAIL = 6488.8 - PROD_TRACE_LCP.ms;

export const PROD_TRACE_DATA: ProdTraceData = {
	key: 'r1',
	meta: PROD_TRACE_META,
	vitals: PROD_TRACE_VITALS,
	lcp: PROD_TRACE_LCP,
	scale: 6800,
	ticks: [0, 1000, 2000, 3000, 4000, 5000, 6000],
	marks: [
		{ ms: 696, label: 'FCP 696', cls: 'fcp' },
		{ ms: PROD_TRACE_LCP.ms, label: 'LCP 2332', cls: 'lcp' },
		{ ms: 6488.8, label: 'TTI 6489', cls: 'end' }
	],
	lcpSection: {
		title: '一、LCP 2.33s 已经不算差，但只是「地图出来了」',
		lead: '列表页的地图面板在 jwt、定位、hotel/search 全都还没回来之前就画出了首帧瓦片（2027–2040ms）——那时能用的只有 URL 里的 cityId=110100。LCP 2332ms 就落在这段时间里，和搜索接口无关。真正把「能看到酒店」推迟到 6.5 秒的，是 LCP 之后的 4.16 秒。',
		budgetTitle: 'LCP 2332ms 预算（0 → 2332）',
		budgetBadge: 'jump 中转 + 初始化占 49%',
		budgetNote: '壳 696 · 脚本空窗 289 · jump 初始化 693 · 收尾切路由 163 · 列表路由与地图首帧 491（ms）。',
		tailTitle: 'LCP → TTI 4157ms（2332 → 6488.8）',
		tailBadge: `hotel/search 单项占 ${(((r1Search.to - r1Search.from) / R1_TAIL) * 100).toFixed(1)}%`,
		tailNote: 'jwt 收尾 46 · 二次初始化 180 · 定位链 425 · 空窗 20 · hotel/search 3392 · 结果渲染 94（ms）。'
	},
	lcpPhases: PROD_LCP_PHASES,
	tailPhases: PROD_TAIL_PHASES,
	rows: PROD_TRACE_ROWS,
	compare: {
		title: '二、与 11-02 预发样本的差异',
		columns: ['指标', '11-02 预发', '11-09 生产', '差'],
		note: 'LCP −3780ms 不是版本改好了。两次的 LCP 落在不同绘制上：11-02 有 dpa，元素是地图面板 img，时间上对齐搜索返回后的重绘（5985 瓦片 → 6112）；11-09 没有 dpa，2332 对齐首帧地图（2027 瓦片 → 2332），搜索返回后的重绘（6483）没有再成为更大的候选。两次环境也不同（预发 vs 生产，TTFB 差 229ms，11-02 的搜索还返回空），只能看方向：LCP 变早，TTI 反而慢了 502ms，瓶颈从「地图什么时候画」挪到了「搜索什么时候回」。',
		rows: PROD_TRACE_DELTA
	},
	chain: { title: '三、串行阻塞链', rows: PROD_TRACE_CHAIN },
	actions: { title: '四、优化方案', rows: PROD_TRACE_ACTIONS },
	caliber:
		'口径与限制：单次采样（2026-11-09 16:19:06，生产 trip.jd.com），CPU 4× 降速，热缓存——app.js 2875KB、app.css 537KB、wmstaff 2.9MB 全是 304；冷启动会明显更差，需另采冷缓存样本。这是完整 HAR（158 条，含静态资源），与 11-02 只勾 Fetch/XHR 的 47 条不是同一口径。SGM 的 l[] 不是 LCP：那 10 条 start/end 是长任务，各条 (dur−50) 相加正好等于 TBT 652，最后一条 6399.8–6488.8ms 的结束时刻等于 TTI；本页 LCP 取 v[] 的 2332ms。v[] 没有 dpa，LCP 元素是时间对齐推断，不能当抓取到的 DOM 路径。收益为按时间差的估算，不是 A/B 实测。'
};
