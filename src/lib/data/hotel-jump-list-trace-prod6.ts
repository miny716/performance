// 2026-11-16 生产「jump → list」第八次采样（13:32:35，构建 1.20261114.230524，CPU 4× 降速，关键词“汉庭”）。
// 数据源：完整 HAR 126 条（page_16，含 16 条 OPTIONS preflight）+ SGM 信标 5 条（sgm-web 4.2.1）。
// 口径提醒：
// 1) LCP 2704ms，dpa 仍指向列表第一张酒店卡片的照片。
// 2) LCP 2704 晚于 TTI 2655.8（晚 48.2ms）、晚于 hotel_search_success 2600.3（晚 103.7ms）。
// 3) l[] 9 段长任务：FCP 680 之后 8 段，(dur−50) 相加 = TBT 289，最后一段 2589.8–2655.8 结束 = TTI。
// 4) 无 csc/jwt、无地图瓦片 / POI 检索；定位仍失败（hotel_locate_failed 2263.3），但不阻塞 search。
// 5) listByCityCodeWithSceneCascading 仍发两次：1697–1905.7、1839–2052.9，search 在第二次回包 15.1ms 后发出。
// 6) 这次 URL 带 keywords=汉庭 和 tripPoiQueryType=3，与第七次的空关键词不是完全同一场景。
// 7) HAR 与信标起点约 16–17ms 偏差（search 回包 HAR 2583.8 / 信标 2600.3）：接口窗口用 HAR，FCP / LCP / TTI / 业务事件用信标。

import type {
	ProdAction,
	ProdChainStep,
	ProdDeltaRow,
	ProdPhase,
	ProdRow,
	ProdTraceData
} from './hotel-jump-list-trace-types';

export const PROD6_TRACE_META = {
	label: '2026-11-16 13:32:35',
	env: '生产 trip.jd.com',
	device: 'iPhone · iOS 18.5 · 375×667 · DPR 2 · 4G',
	throttle: 'CPU 4× 降速',
	sampling: '单次采样 · 热缓存 · 关键词“汉庭”',
	source: '完整 HAR 126 条（page_16，含 16 条 OPTIONS）+ SGM 信标 5 条'
};

export const PROD6_TRACE_VITALS = [
	{ label: 'TTFB', value: '57.9', unit: 'ms', hot: false },
	{ label: 'FCP', value: '680', unit: 'ms', hot: false },
	{ label: 'LCP', value: '2704', unit: 'ms', hot: true },
	{ label: 'TTI', value: '2655.8', unit: 'ms', hot: false },
	{ label: 'TBT', value: '289', unit: 'ms', hot: false },
	{ label: 'onLoad', value: '1301.6', unit: 'ms', hot: false }
];

export const PROD6_TRACE_LCP = {
	ms: 2704,
	dpaFound: true,
	kind: '列表第一张酒店卡片的酒店照片（img）',
	position:
		'列表页 .hotelSearchList > .list-panel > #scrollDom > .hotelPanel 的第一个 .hotel-item-wrapper，图片在 .hotel-image-container 的 .hotel-detail-img > img.img；dpa 路径 body>#root:nth-child(1)>div.hotelList:nth-child(2)>div.content.hotelContent:nth-child(2)>div.hotelSearchList.listMargin:nth-child(4)>div.list-panel:nth-child(2)>#scrollDom>div.hotelPanel:nth-child(1)>div>div.hotel-item-list>div.hotel-item-wrapper:nth-child(1)>div.eui-card.eui-card-radius-middle.eui-card-backgroud-white.eui-card-border-none.eui-card-shadow-none.card-container>div>li.item.hotel-item>div.hotel-image-container:nth-child(1)>div.hotel-detail-img>img.img。',
	evidence:
		'hotel/search 2068–2583.8ms（wait 475.1ms）→ hotel_search_success 2600.3ms → 2589.8–2655.8ms 一段 66ms 长任务建卡（TTI 2655.8ms）→ 8 张卡片图 2688ms 批量起请求 → LCP 2704ms；最后一张慢图 3052.4ms 才到，LCP 早于图片全部到齐 348.4ms。LCP 比 TTI 晚 48.2ms、比列表可用晚 103.7ms。',
	noSelector:
		'dpa 只给元素路径，不给尺寸和文本；HAR 里无法把 8 张卡片图逐张对应到第几张卡片、哪家酒店。本样本也没有逐条 LCP 候选（只有最终值），无法判断中途是否有更大的候选被替换。'
};

// LCP 2704ms 的预算：0 → 2704。
export const PROD6_LCP_PHASES: ProdPhase[] = [
	{
		key: 'shell',
		label: '壳 → FCP',
		from: 0,
		to: 680,
		color: '#94a3b8',
		detail:
			'文档 TTFB 51.8ms（HAR wait；信标 57.9）+ app.css 539KB / app.js 2892KB 全 304（104–256.2）→ FCP 680；FCP 前 270.4–652.4 一段 382ms 长任务'
	},
	{
		key: 'gap1',
		label: '脚本空窗',
		from: 680,
		to: 942,
		color: '#cbd5e1',
		detail: 'FCP 后 262ms 才发第一个业务接口（server/time 942 发出；OPTIONS 944–987 先行）'
	},
	{
		key: 'jump-a',
		label: 'jump 初始化 ×3',
		from: 942,
		to: 1121.4,
		color: '#a78bfa',
		detail:
			'server/time 942–1073.2（131.2ms）、getInitInfo 944–1121.4（177.4ms）、findCurrentUser 947–1083.6（136.6ms）；三条分别被 OPTIONS 挡 41–44ms'
	},
	{
		key: 'gap2',
		label: '第一批 → 第二批',
		from: 1121.4,
		to: 1374,
		color: '#cbd5e1',
		detail: '第一批接口结束后空 252.6ms，第二批接口到 1374ms 才发出'
	},
	{
		key: 'jump-b',
		label: 'jump 初始化 ×4',
		from: 1374,
		to: 1627.8,
		color: '#a78bfa',
		detail:
			'geo/data.json 1373–1450.5（77.5ms）、canPay 1374–1521.4、rank 1375–1522、applicationForm 1376–1627.8（wait 200.8ms）、banner 1389–1544；applicationForm 仍是这段最长项'
	},
	{
		key: 'gap3',
		label: '列表前空窗',
		from: 1627.8,
		to: 1678.3,
		color: '#cbd5e1',
		detail: '最后一条 jump 接口结束后等 50.5ms，1678.3 才 replace 到 /whotel/list'
	},
	{
		key: 'route',
		label: '列表路由 + listByCity ×2',
		from: 1678.3,
		to: 2068,
		color: '#f472b6',
		detail:
			'replace 1678.3；list chunk ×14 1679–1766.1；listByCity 第一次 1697–1905.7（wait 159.5）、第二次 1839–2052.9（wait 148.1）；期间 getInitInfo 第二次 1830–1969.3、HOTEL_SEARCH_COUNT 1833–1905.3、AMap SDK 1837–2052.2 并行；search 在第二次回包 15.1ms 后（2068）发出'
	},
	{
		key: 'search',
		label: 'hotel/search',
		from: 2068,
		to: 2583.8,
		color: '#ef4444',
		detail: '515.8ms：blocked 40.3 + wait 475.1；响应 20,810B，与第七次的 545.7ms / wait 491ms 基本同量级'
	},
	{
		key: 'render',
		label: '解析 + 首图上屏',
		from: 2583.8,
		to: 2704,
		color: '#22c55e',
		detail:
			'回包后 hotel_search_success 2600.3；2589.8–2655.8 一段 66ms 长任务建卡（TTI 2655.8），8 张卡片图 2688 起请求，LCP 2704 定格'
	}
];

// LCP 2704 → 卡片图齐 3052.4，共 348.4ms。
export const PROD6_TAIL_PHASES: ProdPhase[] = [
	{
		key: 'imgs',
		label: '卡片图补全',
		from: 2704,
		to: 3052.4,
		color: '#22c55e',
		detail:
			'8 张卡片图 2688 起请求；3 张 hdata 主图 71.5 / 105.6 / 157.4ms，5 张移动端图 2–364.4ms，最慢一张 3052.4ms 才到；LCP 已定格，只影响列表完整度'
	}
];

export const PROD6_TRACE_ROWS: ProdRow[] = [
	{ label: 'jump 文档 / TTFB', from: 0, to: 57.9, kind: 'doc', value: '57.9ms' },
	{ label: 'app.css 539KB + app.js 2892KB（304）', from: 104, to: 256.2, kind: 'res', value: '152ms' },
	{ label: 'jump 首屏 chunk 14 / 2014 / 7408（304）', from: 616, to: 699.5, kind: 'res', value: '84ms' },
	{
		label: 'jump 初始化 ×3（server/time · getInitInfo · findCurrentUser）',
		from: 942,
		to: 1121.4,
		kind: 'api',
		value: '179ms'
	},
	{ label: 'geo/data.json（200）', from: 1373, to: 1450.5, kind: 'res', value: '78ms' },
	{
		label: 'jump 初始化 ×4（canPay · rank · applicationForm · banner）',
		from: 1374,
		to: 1627.8,
		kind: 'api',
		value: '254ms'
	},
	{ label: '软导航 replace → /whotel/list', from: 1678.3, to: 1678.3, kind: 'gate', value: '1678.3' },
	{ label: 'list 路由 chunk ×14（304）', from: 1679, to: 1766.1, kind: 'res', value: '87ms' },
	{
		label: 'criteria/listByCityCodeWithSceneCascading ×2（同 URL）',
		from: 1697,
		to: 2052.9,
		kind: 'critical',
		value: '209+214'
	},
	{ label: 'getInitInfo（第二次 · 139ms）', from: 1830, to: 1969.3, kind: 'api', value: '139ms' },
	{ label: 'HOTEL_SEARCH_COUNT（api.m.jd.com）', from: 1833, to: 1905.3, kind: 'api', value: '72ms' },
	{ label: '高德 AMap SDK（只用于定位）', from: 1837, to: 2052.2, kind: 'map', value: '215ms' },
	{ label: 'hotel/bim/findLandmarkByCategory', from: 2060, to: 2211.3, kind: 'api', value: '151ms' },
	{ label: 'hotel/search POST（wait 475）', from: 2068, to: 2583.8, kind: 'critical', value: '516ms' },
	{ label: 'hotel/filter/list', from: 2070, to: 2278.8, kind: 'api', value: '209ms' },
	{ label: '高德 log/init + ipLocation', from: 2134, to: 2286.1, kind: 'map', value: '并行' },
	{ label: 'hotel/bim/locationCategory', from: 2226, to: 2379.7, kind: 'api', value: '154ms' },
	{ label: '定位失败（hotel_locate_failed）', from: 2263.3, to: 2263.3, kind: 'mark', value: '2263.3ms' },
	{ label: '列表可用（hotel_search_success）', from: 2600.3, to: 2600.3, kind: 'mark', value: '2600.3ms' },
	{ label: 'TTI（最后一段长任务结束）', from: 2655.8, to: 2655.8, kind: 'mark', value: '2655.8ms' },
	{ label: 'pay/activity/can/useActivity', from: 2642, to: 2816, kind: 'api', value: '174ms' },
	{ label: '字体 jd-font / JDZhengHT（304）', from: 2659, to: 2751.3, kind: 'res', value: '92ms' },
	{ label: '卡片图 ×8（3 张 hdata + 5 张移动端）', from: 2687, to: 3052.4, kind: 'res', value: '365ms' },
	{ label: 'LCP（首张卡片图）', from: 2704, to: 2704, kind: 'mark', value: '2704ms' }
];

export const PROD6_TRACE_CHAIN: ProdChainStep[] = [
	{
		stage: 'LCP 前',
		step: '文档 + 壳',
		window: '0–680',
		ms: '680ms',
		blocks: 'FCP 680ms；文档 TTFB 51.8 HAR / 57.9 信标；HTML 1.8KB，代价在 app.js 2892KB 的解析执行（FCP 前 382ms 长任务）'
	},
	{
		stage: 'LCP 前',
		step: 'jump 初始化 7 接口',
		window: '942–1627.8',
		ms: '685.8ms',
		blocks:
			'两批接口，最长 applicationForm 251.8ms（wait 200.8）；第一批三条各被 OPTIONS 挡 41–44ms，两批之间空 252.6ms；FCP 到第一个接口还空 262ms'
	},
	{
		stage: 'LCP 前',
		step: '列表前空窗 + 路由',
		window: '1627.8–1678.3',
		ms: '50.5ms',
		blocks: '最后一条 jump 接口结束后等 50.5ms 才 replace；list chunk ×14 与路由切换并行，1766.1ms 加载完'
	},
	{
		stage: 'LCP 前',
		step: 'listByCity ×2',
		window: '1697–2052.9',
		ms: '355.9ms',
		blocks:
			'两次同 URL 请求：第一次 208.7ms（wait 159.5）、第二次 213.9ms（wait 148.1）；第二次在第一次未回包时发出，search 在第二次回包 15.1ms 后发出'
	},
	{
		stage: '跨 LCP',
		step: 'hotel/search',
		window: '2068–2583.8',
		ms: '515.8ms',
		blocks: 'blocked 40.3 + wait 475.1ms 占请求 92.1%、占 LCP 17.6%；响应 20.8KB，与第七次基本同量级'
	},
	{
		stage: '跨 LCP',
		step: '解析 + 首图上屏',
		window: '2583.8–2704',
		ms: '120.2ms',
		blocks: '66ms 长任务 2589.8–2655.8 建卡；search_success 2600.3、TTI 2655.8；卡片图 2688 起请求，LCP 2704'
	},
	{
		stage: 'LCP 前',
		step: '定位链（与 search 并行）',
		window: '2134–2263.3',
		ms: '129.3ms',
		blocks:
			'AMap log/init、ipLocation 与 locationCategory 并行；2263.3 收到 hotel_locate_failed（定位失败，未返回数据），没有百度坐标转换，也没有阻塞 search'
	},
	{
		stage: 'LCP 后',
		step: '卡片图补全',
		window: '2704–3052.4',
		ms: '348.4ms',
		blocks: '3 张 hdata 主图 71.5 / 105.6 / 157.4ms，5 张移动端图 2–364.4ms；最慢一张 3052.4 才到，LCP 已定格，只影响列表完整度'
	}
];

export const PROD6_TRACE_ACTIONS: ProdAction[] = [
	{
		priority: 'P0',
		title: '让搜索结果直接进列表，缩短 jump 空壳链路',
		detail:
			'LCP 2704ms 中，0–1678.3ms（62.1%）都在 jump：FCP 680ms、jump 初始化 685.8ms，以及首个接口前 262ms 和第二批前 252.6ms 两个大空窗。中间页只做转发，建议酒店首页搜索直接进入列表或让 jump 首屏直接渲染列表。',
		gain: 'LCP 前移约 0.8–1.1s（估算）',
		apis: [
			'tmc-flow-director.jd.com/mall-web/csc/common/getInitInfo',
			'tmc-flow-director.jd.com/mall-web/csc/basics/applicationForm/findByTravelTypeAndUserId'
		]
	},
	{
		priority: 'P0',
		title: '去掉 listByCity 第二次调用',
		detail:
			'criteria/listByCityCodeWithSceneCascading 同一 URL 仍发两次：1697–1905.7（208.7ms）、1839–2052.9（213.9ms）。第一次结束后到 search 发出仍隔 162.3ms；若第一次回包直接触发 search，可省去第二次 RTT 与重复等待。',
		gain: '约 0.16–0.21s + 一次 RTT',
		apis: ['tmc-flow-director.jd.com/mall-web/csc/criteria/hotel/listByCityCodeWithSceneCascading']
	},
	{
		priority: 'P1',
		title: 'getInitInfo 只请求一次',
		detail:
			'getInitInfo 在 jump 944–1121.4（177.4ms）和 list 1830–1969.3（139.3ms）各调一次，第二次正好叠加在 listByCity 等待窗口和 4× CPU 主线程上；复用 jump 结果或让 jump 一次性返回列表所需字段。',
		gain: '省约 139ms 主线程与一次请求',
		apis: [
			'tmc-flow-director.jd.com/mall-web/csc/common/getInitInfo',
			'tmc-flow-director.jd.com/mall-web/csc/basics/user/findCurrentUser'
		]
	},
	{
		priority: 'P1',
		title: '定位失败后不要继续加载定位链',
		detail:
			'本次 2263.3ms 收到 hotel_locate_failed（未返回数据），AMap maps 仍在 1837–2052.2 加载，log/init + ipLocation 跑到 2286.1ms。先做定位可用性判断，失败时直接使用 URL cityId；AMap SDK 推到地图 tab 或 search 回包后 idle。',
		gain: '减少约 0.2–0.4s 主线程争用（与 search 并行）',
		apis: ['webapi.amap.com/maps', 'restapi.amap.com/v3/log/init', 'restapi.amap.com/maps/ipLocation']
	},
	{
		priority: 'P1',
		title: '给 preflight 加 Access-Control-Max-Age',
		detail:
			'本页仍有 16 次 OPTIONS 预检：jump 首批三条各被挡 41–44ms，listByCity 预检 47.6ms、findLandmark 55.7ms、search 39.3ms、filter 35.8ms。给 tmc-flow-director 的预检加 max-age=600，可直接省掉一批 RTT。',
		gain: '首屏约 40–80ms，全程 16 次预检',
		apis: ['tmc-flow-director.jd.com/mall-hotel-web/hotel/search']
	},
	{
		priority: 'P1',
		title: 'hotel/search 已回到 0.5s 级，继续压但优先度下降',
		detail:
			'hotel/search 这次 515.8ms（wait 475.1ms），与第七次 545.7ms（wait 491ms）基本同量级；仍占 LCP 17.6%。继续做首屏字段裁剪和服务端预热，但当前更大的地板已经转到 jump 初始化与列表前准备。',
		gain: '继续降低 0.1s 级',
		apis: ['tmc-flow-director.jd.com/mall-hotel-web/hotel/search']
	},
	{
		priority: 'P2',
		title: '卡片图尾部长，按首屏优先级调度',
		detail:
			'8 张卡片图 2688 起请求，最慢一张 364.4ms 到 3052.4ms，LCP 之后仍有 348.4ms 补图；字体 2659–2751.3 收尾。字体 preload + font-display: swap，首屏卡片图预连接并按卡片优先级加载。',
		gain: '减少 LCP 后 0.35s 补全',
		apis: ['trip.jd.com/whotel/font/jd-font.ttf', 'hdata_hcube.jd.com', 'img14.360buyimg.com']
	}
];

// 第七次 11-16 12:39（空关键词）→ 第八次 11-16 13:32（关键词“汉庭”）。
export const PROD6_TRACE_DELTA: ProdDeltaRow[] = [
	{ label: '构建版本', pre: '1.20261114.230524', prod: '1.20261114.230524', diff: '不变' },
	{ label: '搜索场景', pre: '空关键词', prod: 'keywords=汉庭 · queryType=3', diff: '场景不同' },
	{ label: 'HAR 条目', pre: '126', prod: '126', diff: '不变' },
	{ label: 'TTFB', pre: '41.4ms', prod: '57.9ms', diff: '+16.5ms' },
	{ label: 'FCP', pre: '812ms', prod: '680ms', diff: '−132ms' },
	{ label: 'LCP', pre: '2868ms（首张卡片图）', prod: '2704ms（首张卡片图）', diff: '−164ms' },
	{ label: 'TTI', pre: '2829.5ms', prod: '2655.8ms', diff: '−173.7ms' },
	{ label: 'TBT', pre: '440ms', prod: '289ms', diff: '−151ms' },
	{ label: 'onLoad', pre: '1488.7ms', prod: '1301.6ms', diff: '−187.1ms' },
	{ label: 'jump 初始化', pre: '1067–1696.8（629.8ms）', prod: '942–1627.8（685.8ms）', diff: '+56ms' },
	{ label: 'csc/jwt', pre: '无请求', prod: '无请求', diff: '登录态复用' },
	{ label: '地图首帧瓦片', pre: '无瓦片请求', prod: '无瓦片请求', diff: '地图懒初始化' },
	{ label: '定位事件', pre: 'locate_failed 2457.6ms', prod: 'locate_failed 2263.3ms', diff: '两次均失败，不可横比' },
	{ label: 'hotel/search', pre: '545.7ms（wait 491）', prod: '515.8ms（wait 475.1）', diff: '−29.9ms' },
	{ label: 'hotel_search_success', pre: '2775.6ms', prod: '2600.3ms', diff: '−175.3ms' },
	{ label: '卡片首图', pre: '2852ms', prod: '2688ms', diff: '−164ms' }
];

export const PROD6_TRACE_DATA: ProdTraceData = {
	key: 'r6',
	meta: PROD6_TRACE_META,
	vitals: PROD6_TRACE_VITALS,
	vitalsNote:
		'LCP 2704ms 是列表首张卡片图（dpa 明确），比 TTI 2655.8ms 晚 48.2ms、比 hotel_search_success 2600.3ms 晚 103.7ms。TBT 289ms（FCP 之后 8 段长任务的 (dur−50) 相加），最后一段 2589.8–2655.8 的结束时刻就是 TTI。与第七次同构建但从空关键词改成“汉庭”/queryType=3：LCP 提前 164ms，主要跟随 FCP 提前 132ms 和 search 小幅下降；TBT、onLoad 也明显回落，不能把差异全部归因于关键词。',
	lcp: PROD6_TRACE_LCP,
	scale: 3100,
	ticks: [0, 500, 1000, 1500, 2000, 2500, 3000],
	marks: [
		{ ms: 680, label: 'FCP 680', cls: 'fcp' },
		{ ms: PROD6_TRACE_LCP.ms, label: 'LCP 2704', cls: 'lcp' },
		{ ms: 3052.4, label: '图片齐 3052', cls: 'end' }
	],
	lcpSection: {
		title: '一、LCP 2.70s：搜索降到 0.52s，jump 与列表准备仍占 62.1%',
		lead:
			'本次仍采到了 LCP 和 dpa：LCP 2704ms 是列表第一张酒店卡片的照片。链路结构没有变：replace 1678.3ms，search 2068ms 发出、2583.8ms 回包，wait 475.1ms；回包后 66ms 长任务建卡（search_success 2600.3、TTI 2655.8），8 张卡片图 2688 批量起请求，LCP 2704 定格。LCP 之后还有 348.4ms 补慢图。',
		budgetTitle: 'LCP 2704ms 预算（0 → 2704）',
		budgetBadge: '0–1678.3 的 jump 段占 62.1%',
		budgetNote:
			'壳 680 · 脚本空窗 262 · jump 初始化（含两批之间的空窗）685.8 · 列表前空窗 50.5 · 列表路由 + listByCity ×2 389.7 · hotel/search 515.8 · 解析首图 120.2（ms）。search wait 475.1ms 只占 LCP 17.6%，当前更大的地板在 jump 和 list 准备段。',
		tailTitle: 'LCP 之后的补全 348.4ms（2704 → 3052.4）',
		tailBadge: '最慢卡片图 364.4ms',
		tailNote:
			'列表在 LCP 前 103.7ms 就可用（hotel_search_success 2600.3）、主线程 2655.8 就空了；LCP 之后仍有 3 张 hdata 主图和 5 张移动端图补全，最慢一张 3052.4ms 才到。'
	},
	lcpPhases: PROD6_LCP_PHASES,
	tailPhases: PROD6_TAIL_PHASES,
	rows: PROD6_TRACE_ROWS,
	compare: {
		title: '二、与第七次对比（同构建 · 搜索场景不同）',
		columns: ['指标', '11-16 12:39', '11-16 13:32', '差'],
		note:
			'两次都是构建 1.20261114.230524、生产 trip.jd.com、CPU 4× 降速、热缓存的单样本，LCP 元素同为列表首张卡片图。本次从空关键词改为“汉庭”/queryType=3：LCP / TTI / onLoad 再快约 0.16–0.19s，主要跟随 FCP 提前 132ms；hotel/search 只下降 29.9ms，说明这部分改善并非只来自搜索接口。两次都仍有 listByCity ×2、getInitInfo ×2、16 次 OPTIONS，且都定位失败。',
		rows: PROD6_TRACE_DELTA
	},
	chain: { title: '三、串行阻塞链', rows: PROD6_TRACE_CHAIN },
	actions: { title: '四、优化方案', rows: PROD6_TRACE_ACTIONS },
	caliber:
		'口径与限制：单次采样（2026-11-16 13:32:35，UTC+8；生产 trip.jd.com），构建 1.20261114.230524，CPU 4× 降速，热缓存；URL 搜索词“汉庭”且 tripPoiQueryType=3。完整 HAR 126 条 page_16（其中 16 条 OPTIONS 预检）+ SGM 信标 5 条（sgm-web 4.2.1）；pageTimings onContentLoad 884.2、onLoad 1301.6。HAR 的 serverIPAddress 全部是 127.0.0.1（本地代理），绝对网络耗时含代理影响；HAR 本身不含 CPU 降速设置，按录制条件（4×）理解。LCP / FCP / TTI / TTFB / TBT 取信标：FCP 680、TTFB 57.9、TTI 2655.8、TBT 289、LCP 2704（最后一条信标 15.97s 发出，带 dpa）。l[] 9 段长任务中 FCP 之后 8 段的 (dur−50) 相加等于 TBT 289，最后一段 2589.8–2655.8 结束等于 TTI。接口窗口取 HAR / SGM 同源数据；HAR search 回包 2583.8 与信标 2600.3 有约 16.5ms 起点差。收益为按时间差的估算，不是 A/B 实测。'
};
