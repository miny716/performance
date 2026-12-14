// 2026-11-02 预发「jump → list」单次链路实测（4× CPU 降速）。
// 数据源：DevTools 导出的 HAR（Network 面板只勾了 Fetch/XHR，47 条）
//        + 页面自上报的 SGM 信标（sgm-w.jd.com/h5，6 条，含 LCP 元素选择器与 Resource Timing）。
// 注意：这是单次采样、热缓存场景，和 SGM 日桶聚合不是同一套口径，不要和上方分段数字直接对比。

export const TRACE_META = {
	label: '2026-11-02 08:57:33',
	env: '预发 trip-pre.jd.com',
	device: 'iPhone · iOS 18.5 · 375×667 · DPR 2 · 4G',
	throttle: 'CPU 4× 降速',
	sampling: '单次采样 · 热缓存',
	source: 'HAR 47 条（Fetch/XHR 过滤）+ SGM 信标 6 条'
};

export const TRACE_VITALS = [
	{ label: 'TTFB', value: '278', unit: 'ms', hot: false },
	{ label: 'FCP', value: '848', unit: 'ms', hot: false },
	{ label: 'LCP', value: '6112', unit: 'ms', hot: true },
	{ label: 'TTI', value: '5987', unit: 'ms', hot: false },
	{ label: 'TBT', value: '449', unit: 'ms', hot: true },
	{ label: 'onLoad', value: '2162', unit: 'ms', hot: false }
];

export const TRACE_LCP = {
	ms: 6112,
	selector:
		'body>#root:nth-child(1)>div.hotelList:nth-child(2)>div.content.hotelContent:nth-child(2)>div.hotelSearchList.listMargin:nth-child(3)>div.hotelMapPanel-wrapper:nth-child(1)>div.hotelMapPanel>div.hotelMapPanel-container:nth-child(1)>div:nth-child(1)>div:nth-child(3)>div>img:nth-child(1)',
	brief: '#root > .hotelList > .hotelContent > .hotelSearchList > .hotelMapPanel-wrapper > … > img',
	position:
		'列表页 .hotelSearchList 的第 1 个子节点：地图面板 .hotelMapPanel 内的 <img>，不是酒店卡片、也不是列表文字。',
	kind: '百度地图瓦片 / 地图标记图',
	evidence:
		'第二批瓦片 5985–5988ms 返回，与 LCP 6112ms 相差 124ms（4× CPU 下的解码 + 绘制）。更早一批瓦片在 1783–1787ms，是另一个中心（x=790,y=294）；结果返回后重定位到 x=825,y=222 并重绘，LCP 落在这次重绘上。选择器无法区分瓦片与地图内标记图，与 10-30 列表页抓取（百度地图瓦片）一致。'
};

export interface TracePhase {
	key: string;
	label: string;
	from: number;
	to: number;
	color: string;
	detail: string;
}

export const TRACE_PHASES: TracePhase[] = [
	{
		key: 'shell',
		label: '壳',
		from: 0,
		to: 848,
		color: '#94a3b8',
		detail: '文档 TTFB 278 + 壳加载/执行 → FCP 848'
	},
	{
		key: 'jump',
		label: 'jump 中转',
		from: 848,
		to: 1526,
		color: '#cbd5e1',
		detail: 'jump 页 7 个初始化接口 915→1272；getToken 命中 URL accessToken 捷径，未发请求'
	},
	{
		key: 'auth',
		label: 'jwt',
		from: 1526,
		to: 2514,
		color: '#fb7185',
		detail: 'replace 同步挂载列表 → 列表 componentWillMount 换票 798ms'
	},
	{
		key: 'locate',
		label: '定位',
		from: 2514,
		to: 3139,
		color: '#fbbf24',
		detail: '高德 SDK 104 + 逆地理/坐标转换 352 + 百度坐标 31'
	},
	{
		key: 'search',
		label: 'hotel/search',
		from: 3139,
		to: 5913,
		color: '#ef4444',
		detail: '服务端 wait 2740ms，响应仅 20.9KB'
	},
	{
		key: 'paint',
		label: '绘制',
		from: 5913,
		to: 6112,
		color: '#22c55e',
		detail: '字体 + 瓦片重绘 + 4× CPU 绘制，共 199ms'
	}
];

export interface TraceRow {
	label: string;
	from: number;
	to: number;
	kind: 'doc' | 'res' | 'api' | 'map' | 'gate' | 'critical' | 'mark';
	value: string;
	hollow?: boolean;
	note?: string;
}

export const TRACE_ROWS: TraceRow[] = [
	{ label: 'jump 文档 / TTFB', from: 0, to: 278, kind: 'doc', value: '278ms' },
	{
		label: 'app.css + app.js 2.94MB（缓存）',
		from: 335,
		to: 390,
		kind: 'res',
		value: '55ms · cache'
	},
	{ label: '百度地图 JS API', from: 710, to: 711, kind: 'map', value: '710ms' },
	{ label: 'jump 初始化 7 接口（并行）', from: 915, to: 1272, kind: 'api', value: '915 → 1272' },
	{ label: 'SPA replace → /whotel/list', from: 1526, to: 1526, kind: 'mark', value: '1526ms' },
	{ label: 'list 路由 chunk ×10（缓存）', from: 1530, to: 1590, kind: 'res', value: '60ms' },
	{
		label: 'criteria/listByCityCodeWithSceneCascading',
		from: 1543,
		to: 2029,
		kind: 'api',
		value: '486ms'
	},
	{ label: 'csc/jwt（列表页换票 · 串行闸门）', from: 1716, to: 2514, kind: 'gate', value: '798ms' },
	{
		label: 'wmstaff 预取 2.5MB JS + 390KB CSS',
		from: 2305,
		to: 2400,
		kind: 'res',
		value: '304 · 95ms',
		hollow: true
	},
	{ label: 'saveBizDataInfo / getInitInfo', from: 2518, to: 2687, kind: 'api', value: '169ms' },
	{ label: '高德 AMap SDK（HTTP/1.1）', from: 2523, to: 2627, kind: 'map', value: '104ms' },
	{ label: '高德 regeo / 坐标转换 / district', from: 2772, to: 3124, kind: 'map', value: '352ms' },
	{ label: '百度坐标转换', from: 3093, to: 3124, kind: 'map', value: '31ms' },
	{
		label: 'hotel/search POST（后端 2.74s）',
		from: 3139,
		to: 5913,
		kind: 'critical',
		value: '2774ms · wait 2740'
	},
	{
		label: 'filter/list + landmark + locationCategory',
		from: 3132,
		to: 3341,
		kind: 'api',
		value: '并行',
		hollow: true
	},
	{ label: 'webfont jd-font / JDZhengHT', from: 5940, to: 6047, kind: 'res', value: '107ms' },
	{ label: '百度地图瓦片重绘 ×4', from: 5985, to: 5988, kind: 'map', value: '5985' },
	{ label: 'LCP 绘制完成', from: 6112, to: 6112, kind: 'mark', value: '6112ms' }
];

export interface TraceChainStep {
	step: string;
	window: string;
	ms: string;
	blocks: string;
}

export const TRACE_CHAIN: TraceChainStep[] = [
	{ step: 'SPA replace → /whotel/list', window: '1526–1590', ms: '64ms', blocks: '后续全部列表请求' },
	{
		step: 'csc/jwt（列表页换票）',
		window: '1716–2514',
		ms: '798ms',
		blocks: '高德 SDK：jwt 返回后 9ms 才发起'
	},
	{ step: '高德 AMap SDK', window: '2523–2627', ms: '104ms', blocks: '定位链（走 HTTP/1.1）' },
	{
		step: '高德 regeo 逆地理',
		window: '2772–2986',
		ms: '214ms',
		blocks: 'hotel/search：请求体里的 userLocation.destination 就是它的结果'
	},
	{ step: '坐标转换 + district', window: '2805–3084', ms: '接续', blocks: '百度坐标转换' },
	{ step: '百度坐标转换', window: '3093–3124', ms: '31ms', blocks: 'hotel/search：15ms 后发起' },
	{ step: 'hotel/search', window: '3139–5913', ms: '2774ms', blocks: '地图重定位与首屏卡片' },
	{ step: '百度瓦片 + 绘制', window: '5985–6112', ms: '127ms', blocks: 'LCP' }
];

export interface TraceAction {
	priority: 'P0' | 'P1' | 'P2';
	title: string;
	detail: string;
	gain: string;
	apis: string[];
}

export const TRACE_ACTIONS: TraceAction[] = [
	{
		priority: 'P0',
		title: '列表复用 jump 已拿到的 token，别重复换票',
		detail:
			'jump 的 getToken 命中了 URL accessToken 捷径（Jump.js:98 / getToken.js:118），本身没发网络请求；但 setJumpData 里 history.replace 到 /list 时 accessToken 从 URL 消失，列表 componentWillMount 又用空 jwtToken 换了一次票，白付 798ms。让列表继承 jump 已落盘的 token，或把换票结果透传过去。',
		gain: '约 600–800ms',
		apis: ['tmc-flow-director-pre.jd.com/mall-web/csc/jwt']
	},
	{
		priority: 'P0',
		title: '地图中心用 URL 的 cityId 先画',
		detail:
			'地图只需要城市中心，cityId=110100 一开始就在 URL 里，却等 hotel/search 返回才重定位（瓦片中心从 790/294 改到 825/222）。先按城市中心绘制，搜索回来只更新 marker。',
		gain: 'LCP 有望提前到 ~3.3s 量级（估算）',
		apis: [
			'apimaponline0.bdimg.com/tile/?qt=vtile',
			'tmc-flow-director-pre.jd.com/mall-hotel-web/hotel/search'
		]
	},
	{
		priority: 'P0',
		title: '压 hotel/search 后端',
		detail:
			'wait 2740ms 占 LCP 的 45%，是最大单项；首屏只回列表必需字段、加服务端缓存/预热、下游并行化。',
		gain: '决定上限',
		apis: ['tmc-flow-director-pre.jd.com/mall-hotel-web/hotel/search']
	},
	{
		priority: 'P1',
		title: '定位链服务端化 / 并行',
		detail:
			'坐标直接传给 search，由服务端做 regeo；或 jump 阶段预取定位与高德 SDK，别让逆地理串在搜索前。',
		gain: '约 300–500ms',
		apis: [
			'webapi.amap.com/maps',
			'restapi.amap.com/v3/geocode/regeo',
			'api.map.baidu.com/?qt=coords'
		]
	},
	{
		priority: 'P1',
		title: '去掉 jump 中转',
		detail:
			'jump 只做转发，却加载整壳 + 7 个接口；列表侧又调 getInitInfo / saveBizDataInfo。直接渲染列表并复用初始化结果。',
		gain: '约 700ms 空窗',
		apis: [
			'tmc-flow-director-pre.jd.com/mall-web/csc/common/getInitInfo',
			'tmc-flow-director-pre.jd.com/mall-web/csc/saveBizDataInfo'
		]
	},
	{
		priority: 'P1',
		title: '高德 SDK 改走 HTTP/2',
		detail:
			'webapi.amap.com/maps 单文件 350KB 解码、104ms，且是 HTTP/1.1；预连接、自托管或换 HTTP/2。',
		gain: '约 50–100ms',
		apis: ['webapi.amap.com/maps?v=1.4.15']
	},
	{
		priority: 'P2',
		title: 'wmstaff 预取移出关键窗口',
		detail:
			'2305ms 预取 2.5MB JS + 390KB CSS，虽 304 命中缓存，仍占连接与后续解析；移到 load 后 idle 或按需加载。',
		gain: '降低 TBT / 连接争用',
		apis: [
			'trip-pre.jd.com/wmstaff/umi.4b9dbc36.js',
			'trip-pre.jd.com/wmstaff/umi.c972e051.css'
		]
	},
	{
		priority: 'P2',
		title: '日志上报合并',
		detail:
			'17 条 uranus.jd.com/log/m 分两批（2165–2288、5957–6020）发送，与 jwt、搜索窗口重叠；合并批量并放 sendBeacon。',
		gain: '减少连接争用',
		apis: ['uranus.jd.com/log/m']
	},
	{
		priority: 'P2',
		title: '字体与可观测性',
		detail:
			'jd-font / JDZhengHT 5940ms 才到（各 27KB）：preload + font-display: swap；同时给百度地图域名加 Timing-Allow-Origin，否则瓦片耗时永远测不到。',
		gain: '消除文本延迟 / 补齐观测',
		apis: [
			'trip-pre.jd.com/whotel/font/jd-font.ttf',
			'trip-pre.jd.com/whotel/font/JDZhengHT-EN-Regular.ttf'
		]
	}
];
