// 2026-11-16 生产「jump → list」第九次采样（13:44:32，构建 1.20261114.230524，CPU 4× 降速，因私场景）。
// 数据源：完整 HAR 125 条（page_18，含 16 条 OPTIONS preflight）+ SGM 信标 6 条（sgm-web 4.2.1）。
// 口径提醒：
// 1) URL category=1，埋点为 personal_travel，搜索词“汉庭”/queryType=3，属于因私场景。
// 2) LCP 2844ms，dpa 仍指向列表第一张酒店卡片照片。
// 3) LCP 2844 晚于 TTI 2796.4（晚 47.6ms）、晚于 hotel_search_success 2742.6（晚 101.4ms）。
// 4) l[] 9 段长任务：FCP 676 之后 8 段，(dur−50) 相加 = TBT 528，最后一段 2730.4–2796.4 结束 = TTI。
// 5) 无 csc/jwt、无地图瓦片 / POI 检索；定位失败（hotel_locate_failed 2142.6），但不阻塞 search。
// 6) listByCityCodeWithSceneCascading 仍发两次：1635–2004.4、1767–2146.3，单次都涨到约 0.37–0.38s。
// 7) HAR 与信标起点约 16–17ms 偏差（search 回包 HAR 2724.6 / 信标 2742.6）：接口窗口用 HAR，FCP / LCP / TTI / 业务事件用信标。

import type {
	ProdAction,
	ProdChainStep,
	ProdDeltaRow,
	ProdPhase,
	ProdRow,
	ProdTraceData
} from './hotel-jump-list-trace-types';

export const PROD7_TRACE_META = {
	label: '2026-11-16 13:44:32',
	env: '生产 trip.jd.com',
	device: 'iPhone · iOS 18.5 · 375×667 · DPR 2 · 4G',
	throttle: 'CPU 4× 降速',
	sampling: '单次采样 · 热缓存 · 因私场景',
	source: '完整 HAR 125 条（page_18，含 16 条 OPTIONS）+ SGM 信标 6 条'
};

export const PROD7_TRACE_VITALS = [
	{ label: 'TTFB', value: '50.4', unit: 'ms', hot: false },
	{ label: 'FCP', value: '676', unit: 'ms', hot: false },
	{ label: 'LCP', value: '2844', unit: 'ms', hot: true },
	{ label: 'TTI', value: '2796.4', unit: 'ms', hot: false },
	{ label: 'TBT', value: '528', unit: 'ms', hot: false },
	{ label: 'onLoad', value: '1522.9', unit: 'ms', hot: false }
];

export const PROD7_TRACE_LCP = {
	ms: 2844,
	dpaFound: true,
	kind: '列表第一张酒店卡片的酒店照片（img）',
	position:
		'列表页 .hotelSearchList > .list-panel > #scrollDom > .hotelPanel 的第一个 .hotel-item-wrapper，图片在 .hotel-image-container 的 .hotel-detail-img > img.img；dpa 路径 body>#root:nth-child(1)>div.hotelList:nth-child(2)>div.content.hotelContent:nth-child(2)>div.hotelSearchList.listMargin:nth-child(3)>div.list-panel:nth-child(2)>#scrollDom>div.hotelPanel:nth-child(1)>div>div.hotel-item-list>div.hotel-item-wrapper:nth-child(1)>div.eui-card.eui-card-radius-middle.eui-card-backgroud-white.eui-card-border-none.eui-card-shadow-none.card-container>div>li.item.hotel-item>div.hotel-image-container:nth-child(1)>div.hotel-detail-img>img.img。',
	evidence:
		'hotel/search 2164–2724.6ms（wait 516.2ms）→ hotel_search_success 2742.6ms → 2730.4–2796.4ms 一段 66ms 长任务建卡（TTI 2796.4ms）→ 8 张卡片图 2826/2827ms 批量起请求 → LCP 2844ms；最慢资源 2913.5ms，LCP 早于资源全部到齐 69.5ms。LCP 比 TTI 晚 47.6ms、比列表可用晚 101.4ms。',
	noSelector:
		'dpa 只给元素路径，不给尺寸和文本；HAR 里无法把 8 张卡片图逐张对应到第几张卡片、哪家酒店。本样本也没有逐条 LCP 候选（只有最终值），无法判断中途是否有更大的候选被替换。'
};

// LCP 2844ms 的预算：0 → 2844。
export const PROD7_LCP_PHASES: ProdPhase[] = [
	{
		key: 'shell',
		label: '壳 → FCP',
		from: 0,
		to: 676,
		color: '#94a3b8',
		detail:
			'文档 TTFB 48ms（HAR；信标 50.4）+ app.css 539KB / app.js 2892KB 全 304（101–218.9）→ FCP 676；FCP 前 285.9–651.9 一段 366ms 长任务'
	},
	{
		key: 'gap1',
		label: '脚本空窗',
		from: 676,
		to: 897,
		color: '#cbd5e1',
		detail: 'FCP 后 221ms 才发第一个业务接口（server/time 897 发出；OPTIONS 900–950 先行）'
	},
	{
		key: 'jump-a',
		label: 'jump 初始化 ×3',
		from: 897,
		to: 1098.1,
		color: '#a78bfa',
		detail:
			'server/time 897–1048.7（151.7ms）、getInitInfo 900–1098.1（198.1ms）、findCurrentUser 902–1048.4（146.4ms）；三条分别被 OPTIONS 挡 48–54ms'
	},
	{
		key: 'gap2',
		label: '第一批 → 第二批',
		from: 1098.1,
		to: 1291,
		color: '#cbd5e1',
		detail: '第一批接口结束后空 192.9ms，第二批接口到 1291ms 才发出'
	},
	{
		key: 'jump-b',
		label: 'jump 初始化 ×4',
		from: 1291,
		to: 1579.5,
		color: '#a78bfa',
		detail:
			'geo/data.json 1289–1357（68ms）、canPay 1291–1442.9、rank 1291–1462.4、applicationForm 1293–1579.5（wait 232.5ms）、banner 1301–1462.8；applicationForm 是这段最长项'
	},
	{
		key: 'gap3',
		label: '列表前空窗',
		from: 1579.5,
		to: 1616.6,
		color: '#cbd5e1',
		detail: '最后一条 jump 接口结束后等 37.1ms，1616.6 才 replace 到 /whotel/list'
	},
	{
		key: 'route',
		label: '列表路由 + listByCity ×2',
		from: 1616.6,
		to: 2164,
		color: '#f472b6',
		detail:
			'replace 1616.6；list chunk ×14 1618–1698.1；listByCity 第一次 1635–2004.4（wait 316.7）、第二次 1767–2146.3（blocked 237.3 + wait 141.1）；期间 getInitInfo 第二次 1758–1889.7、HOTEL_SEARCH_COUNT 1760–1820.7、AMap SDK 1763–1847.9 并行；search 在第二次回包 17.7ms 后（2164）发出'
	},
	{
		key: 'search',
		label: 'hotel/search',
		from: 2164,
		to: 2724.6,
		color: '#ef4444',
		detail: '560.6ms：blocked 44 + wait 516.2；响应 20,801B，比第八次 515.8ms / wait 475.1ms 慢约 45ms'
	},
	{
		key: 'render',
		label: '解析 + 首图上屏',
		from: 2724.6,
		to: 2844,
		color: '#22c55e',
		detail:
			'回包后 hotel_search_success 2742.6；2730.4–2796.4 一段 66ms 长任务建卡（TTI 2796.4），8 张卡片图 2826/2827 起请求，LCP 2844 定格'
	}
];

// LCP 2844 → 最慢资源 2913.5，共 69.5ms。
export const PROD7_TAIL_PHASES: ProdPhase[] = [
	{
		key: 'imgs',
		label: '卡片图补全',
		from: 2844,
		to: 2913.5,
		color: '#22c55e',
		detail:
			'8 张卡片图 2826/2827 起请求，大部分 1–2ms；一张移动端图 86.5ms 到 2913.5ms；LCP 已定格，只影响列表完整度'
	}
];

export const PROD7_TRACE_ROWS: ProdRow[] = [
	{ label: 'jump 文档 / TTFB', from: 0, to: 50.4, kind: 'doc', value: '50.4ms' },
	{ label: 'app.css 539KB + app.js 2892KB（304）', from: 101, to: 218.9, kind: 'res', value: '118ms' },
	{ label: 'jump 首屏 chunk 14 / 2014 / 7408（304）', from: 608, to: 685.6, kind: 'res', value: '78ms' },
	{
		label: 'jump 初始化 ×3（server/time · getInitInfo · findCurrentUser）',
		from: 897,
		to: 1098.1,
		kind: 'api',
		value: '201ms'
	},
	{ label: 'geo/data.json（200）', from: 1289, to: 1357, kind: 'res', value: '68ms' },
	{
		label: 'jump 初始化 ×4（canPay · rank · applicationForm · banner）',
		from: 1291,
		to: 1579.5,
		kind: 'api',
		value: '289ms'
	},
	{ label: '软导航 replace → /whotel/list', from: 1616.6, to: 1616.6, kind: 'gate', value: '1616.6' },
	{ label: 'list 路由 chunk ×14（304）', from: 1618, to: 1698.1, kind: 'res', value: '80ms' },
	{
		label: 'criteria/listByCityCodeWithSceneCascading ×2（同 URL）',
		from: 1635,
		to: 2146.3,
		kind: 'critical',
		value: '369+379'
	},
	{ label: 'getInitInfo（第二次 · 132ms）', from: 1758, to: 1889.7, kind: 'api', value: '132ms' },
	{ label: 'HOTEL_SEARCH_COUNT（api.m.jd.com）', from: 1760, to: 1820.7, kind: 'api', value: '61ms' },
	{ label: '高德 AMap SDK（只用于定位）', from: 1763, to: 1847.9, kind: 'map', value: '85ms' },
	{ label: 'hotel/bim/findLandmarkByCategory', from: 2156, to: 2288.4, kind: 'api', value: '132ms' },
	{ label: 'hotel/search POST（wait 516）', from: 2164, to: 2724.6, kind: 'critical', value: '561ms' },
	{ label: 'hotel/filter/list', from: 2166, to: 2370.8, kind: 'api', value: '205ms' },
	{ label: '高德 log/init + ipLocation', from: 2016, to: 2188.4, kind: 'map', value: '并行' },
	{ label: 'hotel/bim/locationCategory', from: 2300, to: 2436.9, kind: 'api', value: '137ms' },
	{ label: '定位失败（hotel_locate_failed）', from: 2142.6, to: 2142.6, kind: 'mark', value: '2142.6ms' },
	{ label: '列表可用（hotel_search_success）', from: 2742.6, to: 2742.6, kind: 'mark', value: '2742.6ms' },
	{ label: 'TTI（最后一段长任务结束）', from: 2796.4, to: 2796.4, kind: 'mark', value: '2796.4ms' },
	{ label: 'pay/activity/can/useActivity', from: 2786, to: 2924, kind: 'api', value: '138ms' },
	{ label: '字体 jd-font / JDZhengHT（304）', from: 2801, to: 2940.9, kind: 'res', value: '140ms' },
	{ label: '卡片图 ×8（3 张 hdata + 5 张移动端）', from: 2826, to: 2913.5, kind: 'res', value: '87ms' },
	{ label: 'LCP（首张卡片图）', from: 2844, to: 2844, kind: 'mark', value: '2844ms' }
];

export const PROD7_TRACE_CHAIN: ProdChainStep[] = [
	{
		stage: 'LCP 前',
		step: '文档 + 壳',
		window: '0–676',
		ms: '676ms',
		blocks: 'FCP 676ms；文档 TTFB 48 HAR / 50.4 信标；HTML 1.8KB，代价在 app.js 2892KB 的解析执行（FCP 前 366ms 长任务）'
	},
	{
		stage: 'LCP 前',
		step: 'jump 初始化 7 接口',
		window: '897–1579.5',
		ms: '682.5ms',
		blocks:
			'两批接口，最长 applicationForm 286.5ms（wait 232.5）；第一批三条各被 OPTIONS 挡 48–54ms，两批之间空 192.9ms；FCP 到第一个接口还空 221ms'
	},
	{
		stage: 'LCP 前',
		step: '列表前空窗 + 路由',
		window: '1579.5–1616.6',
		ms: '37.1ms',
		blocks: '最后一条 jump 接口结束后等 37.1ms 才 replace；list chunk ×14 与路由切换并行，1698.1ms 加载完'
	},
	{
		stage: 'LCP 前',
		step: 'listByCity ×2',
		window: '1635–2146.3',
		ms: '511.3ms',
		blocks:
			'两次同 URL 请求：第一次 369.4ms（wait 316.7）、第二次 379.3ms（blocked 237.3 + wait 141.1）；第二次在第一次未回包时发出，search 在第二次回包 17.7ms 后发出'
	},
	{
		stage: '跨 LCP',
		step: 'hotel/search',
		window: '2164–2724.6',
		ms: '560.6ms',
		blocks: 'blocked 44 + wait 516.2ms 占请求 92.1%、占 LCP 18.1%；响应 20.8KB，比第八次慢约 45ms'
	},
	{
		stage: '跨 LCP',
		step: '解析 + 首图上屏',
		window: '2724.6–2844',
		ms: '119.4ms',
		blocks: '66ms 长任务 2730.4–2796.4 建卡；search_success 2742.6、TTI 2796.4；卡片图 2826/2827 起请求，LCP 2844'
	},
	{
		stage: 'LCP 前',
		step: '定位链（与 search 并行）',
		window: '2016–2142.6',
		ms: '126.6ms',
		blocks:
			'AMap log/init、ipLocation 与 locationCategory 并行；2142.6 收到 hotel_locate_failed（定位失败，未返回数据），没有百度坐标转换，也没有阻塞 search'
	},
	{
		stage: 'LCP 后',
		step: '卡片图补全',
		window: '2844–2913.5',
		ms: '69.5ms',
		blocks: '8 张卡片图大部分 1–2ms，一张移动端图 86.5ms 到 2913.5ms；LCP 已定格，只影响列表完整度'
	}
];

export const PROD7_TRACE_ACTIONS: ProdAction[] = [
	{
		priority: 'P0',
		title: '因私场景确认并剔除无依赖的企业配置接口',
		detail:
			'URL 已明确 category=1，埋点为 personal_travel，但 jump 仍请求 getInitInfo、canPay、findRankApprove、findByTravelTypeAndUserId、getBusinessMallBanner 等企业/差标初始化链。先逐项确认因私是否真的依赖：不依赖的请求应在因私模式跳过，避免把公费配置成本带到因私首屏。',
		gain: '按依赖裁剪可省约 0.2–0.5s',
		apis: [
			'tmc-flow-director.jd.com/mall-web/csc/common/getInitInfo',
			'tmc-flow-director.jd.com/mall-web/csc/basics/company/new/canPay',
			'tmc-flow-director.jd.com/mall-web/csc/basics/rank/findRankApprove',
			'tmc-flow-director.jd.com/mall-web/csc/basics/applicationForm/findByTravelTypeAndUserId',
			'tmc-flow-director.jd.com/mall-web/csc/basics/company/getBusinessMallBanner'
		]
	},
	{
		priority: 'P0',
		title: '去掉 listByCity 第二次调用',
		detail:
			'criteria/listByCityCodeWithSceneCascading 同一 URL 仍发两次：1635–2004.4（369.4ms，wait 316.7）、1767–2146.3（379.3ms，blocked 237.3 + wait 141.1）。第一次结束后到 search 发出隔 159.6ms；若第一次回包直接触发 search，可省去第二次 RTT 与等待。',
		gain: '约 0.16–0.2s + 一次 RTT',
		apis: ['tmc-flow-director.jd.com/mall-web/csc/criteria/hotel/listByCityCodeWithSceneCascading']
	},
	{
		priority: 'P1',
		title: '让因私搜索直接进列表，缩短 jump 空壳链路',
		detail:
			'LCP 2844ms 中，0–1616.6ms（56.8%）仍在 jump：FCP 676ms、jump 初始化 682.5ms，以及首个接口前 221ms 和第二批前 192.9ms 两个空窗。因私场景不需要完整的公费差标等待，建议搜索结果直接进入列表并复用初始化结果。',
		gain: 'LCP 前移约 0.8–1.1s（估算）',
		apis: ['tmc-flow-director.jd.com/mall-web/csc/common/getInitInfo']
	},
	{
		priority: 'P1',
		title: '定位失败后不要继续加载定位链',
		detail:
			'本次 2142.6ms 收到 hotel_locate_failed（未返回数据），AMap maps 仍在 1763–1847.9 加载，log/init + ipLocation 跑到 2188.4ms。先做定位可用性判断，失败时直接使用 URL cityId；因私场景可优先使用手输城市。',
		gain: '减少约 0.1–0.2s 主线程争用（与 search 并行）',
		apis: ['webapi.amap.com/maps', 'restapi.amap.com/v3/log/init', 'restapi.amap.com/maps/ipLocation']
	},
	{
		priority: 'P1',
		title: '给 preflight 加 Access-Control-Max-Age',
		detail:
			'本页仍有 16 次 OPTIONS 预检：jump 首批三条各被挡 48–54ms，listByCity 预检 48.8ms、findLandmark 34.4ms、search 43.3ms、filter 46.3ms。给 tmc-flow-director 的预检加 max-age=600，可直接省掉一批 RTT。',
		gain: '首屏约 40–80ms，全程 16 次预检',
		apis: ['tmc-flow-director.jd.com/mall-hotel-web/hotel/search']
	},
	{
		priority: 'P1',
		title: '继续压 hotel/search 与主线程长任务',
		detail:
			'hotel/search 这次 560.6ms（wait 516.2ms），比第八次 515.8ms / wait 475.1ms 慢约 45ms；TBT 从 289ms 升到 528ms，说明因私场景的主线程阻塞也更重。继续做首屏字段裁剪，同时拆分长任务。',
		gain: '约 0.05–0.15s',
		apis: ['tmc-flow-director.jd.com/mall-hotel-web/hotel/search']
	},
	{
		priority: 'P2',
		title: '卡片图与字体收尾',
		detail:
			'卡片图 2826/2827 起请求，最慢一张 86.5ms 到 2913.5ms；字体 2801–2940.9 收尾。字体 preload + font-display: swap，首屏卡片图预连接并按卡片优先级加载。',
		gain: '减少 LCP 后 0.07–0.1s 补全',
		apis: ['trip.jd.com/whotel/font/jd-font.ttf', 'hdata_hcube.jd.com']
	}
];

// 第八次 11-16 13:32（公费/默认场景）→ 第九次 11-16 13:44（因私场景）。
export const PROD7_TRACE_DELTA: ProdDeltaRow[] = [
	{ label: '构建版本', pre: '1.20261114.230524', prod: '1.20261114.230524', diff: '不变' },
	{ label: '场景', pre: 'category=0 · 默认', prod: 'category=1 · personal_travel', diff: '因私场景' },
	{ label: 'HAR 条目', pre: '126', prod: '125', diff: '−1' },
	{ label: 'TTFB', pre: '57.9ms', prod: '50.4ms', diff: '−7.5ms' },
	{ label: 'FCP', pre: '680ms', prod: '676ms', diff: '−4ms' },
	{ label: 'LCP', pre: '2704ms（首张卡片图）', prod: '2844ms（首张卡片图）', diff: '+140ms' },
	{ label: 'TTI', pre: '2655.8ms', prod: '2796.4ms', diff: '+140.6ms' },
	{ label: 'TBT', pre: '289ms', prod: '528ms', diff: '+239ms' },
	{ label: 'onLoad', pre: '1301.6ms', prod: '1522.9ms', diff: '+221.3ms' },
	{ label: 'jump 初始化', pre: '942–1627.8（685.8ms）', prod: '897–1579.5（682.5ms）', diff: '−3.3ms' },
	{ label: 'listByCity 第一次', pre: '208.7ms', prod: '369.4ms', diff: '+160.7ms' },
	{ label: 'listByCity 第二次', pre: '213.9ms', prod: '379.3ms', diff: '+165.4ms' },
	{ label: 'hotel/search', pre: '515.8ms（wait 475.1）', prod: '560.6ms（wait 516.2）', diff: '+44.8ms' },
	{ label: 'hotel_search_success', pre: '2600.3ms', prod: '2742.6ms', diff: '+142.3ms' },
	{ label: '定位事件', pre: 'locate_failed 2263.3ms', prod: 'locate_failed 2142.6ms', diff: '两次均失败，不可横比' },
	{ label: '卡片首图', pre: '2688ms', prod: '2826ms', diff: '+138ms' }
];

export const PROD7_TRACE_DATA: ProdTraceData = {
	key: 'r7',
	meta: PROD7_TRACE_META,
	vitals: PROD7_TRACE_VITALS,
	vitalsNote:
		'LCP 2844ms 是列表首张卡片图（dpa 明确），比 TTI 2796.4ms 晚 47.6ms、比 hotel_search_success 2742.6ms 晚 101.4ms。TBT 528ms（FCP 之后 8 段长任务的 (dur−50) 相加），最后一段 2730.4–2796.4 的结束时刻就是 TTI。与第八次同构建但切到因私场景：FCP 基本一致，LCP / TTI 慢约 140ms，主要来自两次 listByCity 各慢约 160ms、search 慢约 45ms，以及 TBT 增加 239ms。',
	lcp: PROD7_TRACE_LCP,
	scale: 3100,
	ticks: [0, 500, 1000, 1500, 2000, 2500, 3000],
	marks: [
		{ ms: 676, label: 'FCP 676', cls: 'fcp' },
		{ ms: PROD7_TRACE_LCP.ms, label: 'LCP 2844', cls: 'lcp' },
		{ ms: 2913.5, label: '资源齐 2914', cls: 'end' }
	],
	lcpSection: {
		title: '一、因私场景 LCP 2.84s：jump 仍占 56.8%，两次 listByCity 涨到约 0.37–0.38s',
		lead:
			'本次 URL category=1 且埋点为 personal_travel，采到了 LCP 和 dpa：LCP 2844ms 是列表第一张酒店卡片照片。链路结构与第八次一致：replace 1616.6ms，search 2164ms 发出、2724.6ms 回包，wait 516.2ms；回包后 66ms 长任务建卡（search_success 2742.6、TTI 2796.4），卡片图 2826/2827 批量起请求，LCP 2844 定格。',
		budgetTitle: 'LCP 2844ms 预算（0 → 2844）',
		budgetBadge: '0–1616.6 的 jump 段占 56.8%',
		budgetNote:
			'壳 676 · 脚本空窗 221 · jump 初始化（含两批之间的空窗）682.5 · 列表前空窗 37.1 · 列表路由 + listByCity ×2 547.4 · hotel/search 560.6 · 解析首图 119.4（ms）。search wait 516.2ms 占 LCP 18.1%；因私场景的 listByCity 和 TBT 明显比第八次重。',
		tailTitle: 'LCP 之后的补全 69.5ms（2844 → 2913.5）',
		tailBadge: '最慢卡片资源 86.5ms',
		tailNote:
			'列表在 LCP 前 101.4ms 就可用（hotel_search_success 2742.6）、主线程 2796.4 就空了；LCP 后 8 张卡片图大部分 1–2ms，只有一张移动端图到 2913.5ms，尾部补全比第八次短得多。'
	},
	lcpPhases: PROD7_LCP_PHASES,
	tailPhases: PROD7_TAIL_PHASES,
	rows: PROD7_TRACE_ROWS,
	compare: {
		title: '二、与第八次对比（同构建 · 因私场景）',
		columns: ['指标', '11-16 13:32 默认', '11-16 13:44 因私', '差'],
		note:
			'两次都是构建 1.20261114.230524、生产 trip.jd.com、CPU 4× 降速、热缓存的单样本，LCP 元素同为列表首张卡片图。因私样本 FCP 几乎不变，但 listByCity 各慢约 160ms，search 慢约 45ms，TBT 增加 239ms，最终 LCP / TTI 慢约 140ms。两次都仍有 listByCity ×2、getInitInfo ×2、16 次 OPTIONS，且都定位失败。',
		rows: PROD7_TRACE_DELTA
	},
	chain: { title: '三、串行阻塞链', rows: PROD7_TRACE_CHAIN },
	actions: { title: '四、优化方案', rows: PROD7_TRACE_ACTIONS },
	caliber:
		'口径与限制：单次采样（2026-11-16 13:44:32，UTC+8；生产 trip.jd.com），构建 1.20261114.230524，CPU 4× 降速，热缓存；URL category=1，页面埋点 personal_travel，搜索词“汉庭”且 tripPoiQueryType=3。完整 HAR 125 条 page_18（其中 16 条 OPTIONS 预检）+ SGM 信标 6 条（sgm-web 4.2.1）；pageTimings onContentLoad 678.2、onLoad 1522.9。HAR 的 serverIPAddress 全部是 127.0.0.1（本地代理），绝对网络耗时含代理影响；HAR 本身不含 CPU 降速设置，按录制条件（4×）理解。LCP / FCP / TTI / TTFB / TBT 取信标：FCP 676、TTFB 50.4、TTI 2796.4、TBT 528、LCP 2844（最后一条信标 15.67s 发出，带 dpa）。l[] 9 段长任务中 FCP 之后 8 段的 (dur−50) 相加等于 TBT 528，最后一段 2730.4–2796.4 结束等于 TTI。接口窗口取 HAR / SGM 同源数据；HAR search 回包 2724.6 与信标 2742.6 有约 16ms 起点差。收益为按时间差的估算，不是 A/B 实测。'
};
