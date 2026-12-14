// 2026-11-23 生产「jump → list」第十次采样（16:29:43，构建 1.20261118.205830，CPU 4× 降速，因私场景）。
// 数据源：完整 HAR 126 条（page_5 125 条，其中 16 条 OPTIONS preflight；另有上页 1 条信标）+ SGM 信标 5 条（sgm-web 4.2.1）。
// 口径提醒：
// 1) URL category=1，属于因私场景；本次关键词为空，历史第九次因私样本搜索“汉庭”，不是完全同场景。
// 2) LCP 3428ms，dpa 指向列表第 2 个酒店卡片的照片（img）。
// 3) LCP 晚于 TTI 3343.5ms 84.5ms、晚于 hotel_search_success 3294.9ms 133.1ms。
// 4) l[] 共 9 段长任务：FCP 636 之后 8 段，(dur−50) 相加 = TBT 337，最后一段 3284.5–3343.5 结束 = TTI。
// 5) hotel/search 1828–3281.4ms，durationMs 1457；wait 1411.5ms，占 LCP 42.4%。
// 6) listByCityCodeWithSceneCascading 仍发两次，search 在第二次回包 10.7ms 后发出；getInitInfo 仍有第二次。
// 7) 16 次 OPTIONS，其中 13 次来自 tmc-flow-director，响应均无 Access-Control-Max-Age。
// 8) HAR 与信标起点约 2ms 偏差；接口窗口用 HAR，FCP / LCP / TTI / 业务事件用信标。

import type {
	ProdAction,
	ProdChainStep,
	ProdDeltaRow,
	ProdPhase,
	ProdRow,
	ProdTraceData
} from './hotel-jump-list-trace-types';

export const PROD8_TRACE_META = {
	label: '2026-11-23 16:29:43',
	env: '生产 trip.jd.com',
	device: 'iPhone · iOS 18.5 · 375×667 · DPR 2 · 4G',
	throttle: 'CPU 4× 降速',
	sampling: '单次采样 · 热缓存 · 因私场景 · 空关键词',
	source: '完整 HAR 126 条（page_5 125 条，含 16 条 OPTIONS）+ SGM 信标 5 条'
};

export const PROD8_TRACE_VITALS = [
	{ label: 'TTFB', value: '52.5', unit: 'ms', hot: false },
	{ label: 'FCP', value: '636', unit: 'ms', hot: false },
	{ label: 'LCP', value: '3428', unit: 'ms', hot: true },
	{ label: 'TTI', value: '3343.5', unit: 'ms', hot: false },
	{ label: 'TBT', value: '337', unit: 'ms', hot: false },
	{ label: 'onLoad', value: '1074.2', unit: 'ms', hot: false }
];

export const PROD8_TRACE_LCP = {
	ms: 3428,
	dpaFound: true,
	kind: '列表第 2 个酒店卡片的酒店照片（img）',
	position:
		'列表页 .hotelSearchList > .list-panel > #scrollDom > .hotelPanel 的第 2 个 .hotel-item-wrapper，图片在 .hotel-image-container 的 .hotel-detail-img > img.img；dpa 路径 body>#root:nth-child(1)>div.hotelList:nth-child(2)>div.content.hotelContent:nth-child(2)>div.hotelSearchList.listMargin:nth-child(3)>div.list-panel:nth-child(2)>#scrollDom>div.hotelPanel:nth-child(1)>div>div.hotel-item-list>div.hotel-item-wrapper:nth-child(2)>div.eui-card.eui-card-radius-middle.eui-card-backgroud-white.eui-card-border-none.eui-card-shadow-none.card-container>div>li.item.hotel-item>div.hotel-image-container:nth-child(1)>div.hotel-detail-img>img.img。',
	evidence:
		'hotel/search 1828–3281.4ms（wait 1411.5ms）→ hotel_search_success 3294.9ms → 3284.5–3343.5ms 一段 59ms 长任务建卡（TTI 3343.5ms）→ 9 张卡片图 3374ms 批量起请求 → LCP 3428ms；两张移动端图 3533.9ms 到齐，已在 LCP 后 105.9ms。LCP 比 TTI 晚 84.5ms、比列表可用晚 133.1ms。',
	noSelector:
		'dpa 只给元素路径，不给尺寸和文本；HAR 里无法把这 9 张卡片图逐张对应到具体酒店。本样本没有逐条 LCP 候选，无法判断中途是否有更大的候选被替换。'
};

// LCP 3428ms 的预算：0 → 3428。
export const PROD8_LCP_PHASES: ProdPhase[] = [
	{
		key: 'shell',
		label: '壳 → FCP',
		from: 0,
		to: 636,
		color: '#94a3b8',
		detail:
			'文档 TTFB 52.5ms + app.css 539KB / app.js 2964KB 全 304（95–222.9）→ FCP 636；FCP 前 296.9–612.9 一段 316ms 长任务'
	},
	{
		key: 'gap1',
		label: '脚本空窗',
		from: 636,
		to: 751,
		color: '#cbd5e1',
		detail: 'FCP 后 115ms 发第一个业务接口（server/time 751 发出；OPTIONS 751–794 先行）'
	},
	{
		key: 'jump-a',
		label: 'jump 初始化 ×3',
		from: 751,
		to: 959.9,
		color: '#a78bfa',
		detail:
			'server/time 751–888.6（137.6ms）、getInitInfo 753–959.9（206.9ms）、findCurrentUser 755–888.6（133.6ms）；三条分别被 OPTIONS 挡约 40–44ms'
	},
	{
		key: 'gap2',
		label: '第一批 → 第二批',
		from: 959.9,
		to: 1107,
		color: '#cbd5e1',
		detail: '第一批接口结束后空 147.1ms，第二批接口到 1107ms 才发出'
	},
	{
		key: 'jump-b',
		label: 'jump 初始化 ×4',
		from: 1107,
		to: 1387.7,
		color: '#a78bfa',
		detail:
			'geo/data.json 1107–1183.2（76.2ms）、canPay 1108–1255、rank 1109–1255.4、applicationForm 1110–1387.7（wait 231.5ms）、banner 1155–1322.8；applicationForm 是这段最长项'
	},
	{
		key: 'gap3',
		label: '列表前空窗',
		from: 1387.7,
		to: 1410.9,
		color: '#cbd5e1',
		detail: '最后一条 jump 接口结束后等 23.2ms，1410.9 才 replace 到 /whotel/list'
	},
	{
		key: 'route',
		label: '列表路由 + listByCity ×2',
		from: 1410.9,
		to: 1828,
		color: '#f472b6',
		detail:
			'replace 1410.9；list chunk 1414–1492.7；listByCity 第一次 1428–1670.5（wait 185.4）、第二次 1556–1817.3（blocked 114 + wait 147）；期间 getInitInfo 第二次 1549–1670.5、AMap SDK 1553–1620.4、ipLocation 1777–1868.4 并行；search 在第二次回包 10.7ms 后（1828）发出'
	},
	{
		key: 'search',
		label: 'hotel/search',
		from: 1828,
		to: 3281.4,
		color: '#ef4444',
		detail:
			'1453.4ms：blocked 41.5 + wait 1411.5；响应 20,704B / gzip 3819B。自定义埋点 durationMs 1457、searchScene=lcp，占 LCP 42.4%'
	},
	{
		key: 'render',
		label: '解析 + 首图上屏',
		from: 3281.4,
		to: 3428,
		color: '#22c55e',
		detail:
			'回包后 hotel_search_success 3294.9；3284.5–3343.5 一段 59ms 长任务建卡（TTI 3343.5），9 张卡片图 3374 起请求，LCP 3428 定格'
	}
];

// LCP 3428 → 最慢资源 3533.9，共 105.9ms。
export const PROD8_TAIL_PHASES: ProdPhase[] = [
	{
		key: 'imgs',
		label: '卡片图补全',
		from: 3428,
		to: 3533.9,
		color: '#22c55e',
		detail:
			'9 张卡片图 3374 批量起请求，多数命中缓存并在 1–2ms 返回；两张移动端图耗时 159.9ms，到 3533.9ms 才完成。LCP 已定格，尾图只影响列表完整度'
	}
];

export const PROD8_TRACE_ROWS: ProdRow[] = [
	{ label: 'jump 文档 / TTFB', from: 0, to: 52.5, kind: 'doc', value: '52.5ms' },
	{ label: 'app.css 539KB + app.js 2964KB（304）', from: 95, to: 222.9, kind: 'res', value: '128ms' },
	{ label: 'FCP 前长任务', from: 296.9, to: 612.9, kind: 'res', value: '316ms' },
	{ label: 'FCP', from: 636, to: 636, kind: 'mark', value: '636ms' },
	{
		label: 'jump 初始化 ×3（server/time · getInitInfo · findCurrentUser）',
		from: 751,
		to: 959.9,
		kind: 'api',
		value: '209ms'
	},
	{ label: 'geo/data.json（200）', from: 1107, to: 1183.2, kind: 'res', value: '76ms' },
	{
		label: 'jump 初始化 ×4（canPay · rank · applicationForm · banner）',
		from: 1107,
		to: 1387.7,
		kind: 'api',
		value: '281ms'
	},
	{ label: '软导航 replace → /whotel/list', from: 1410.9, to: 1410.9, kind: 'gate', value: '1410.9' },
	{ label: 'list 路由 chunk（304）', from: 1414, to: 1492.7, kind: 'res', value: '79ms' },
	{
		label: 'criteria/listByCityCodeWithSceneCascading ×2（同 URL）',
		from: 1428,
		to: 1817.3,
		kind: 'critical',
		value: '243+261'
	},
	{ label: 'getInitInfo（第二次）', from: 1549, to: 1670.5, kind: 'api', value: '122ms' },
	{ label: '高德 AMap SDK', from: 1553, to: 1620.4, kind: 'map', value: '68ms' },
	{ label: '高德 log/init + ipLocation', from: 1757, to: 1868.4, kind: 'map', value: '并行' },
	{ label: 'hotel/bim/findLandmarkByCategory', from: 1821, to: 2364, kind: 'api', value: '543ms' },
	{ label: 'hotel/search POST（wait 1412）', from: 1828, to: 3281.4, kind: 'critical', value: '1453ms' },
	{ label: 'hotel/filter/list', from: 1830, to: 2055, kind: 'api', value: '225ms' },
	{ label: 'hotel/bim/locationCategory', from: 2375, to: 2492.5, kind: 'api', value: '118ms' },
	{ label: '定位失败（hotel_locate_failed）', from: 1872.9, to: 1872.9, kind: 'mark', value: '1872.9ms' },
	{ label: '列表可用（hotel_search_success）', from: 3294.9, to: 3294.9, kind: 'mark', value: '3294.9ms' },
	{ label: 'TTI（最后一段长任务结束）', from: 3343.5, to: 3343.5, kind: 'mark', value: '3343.5ms' },
	{ label: 'pay/activity/can/useActivity', from: 3335, to: 4470.2, kind: 'api', value: '1135ms' },
	{ label: '字体 jd-font / JDZhengHT（304）', from: 3350, to: 3427.2, kind: 'res', value: '77ms' },
	{ label: '卡片图 ×9（6 张 Elong + 2 张华住 + 1 张亚朵）', from: 3374, to: 3533.9, kind: 'res', value: '160ms' },
	{ label: 'LCP（第 2 张卡片图）', from: 3428, to: 3428, kind: 'mark', value: '3428ms' }
];

export const PROD8_TRACE_CHAIN: ProdChainStep[] = [
	{
		stage: 'LCP 前',
		step: '文档 + 壳',
		window: '0–636',
		ms: '636ms',
		blocks: 'FCP 636ms；文档 TTFB 52.5ms；app.js 2964KB 虽为 304，仍有 FCP 前 316ms 长任务'
	},
	{
		stage: 'LCP 前',
		step: 'jump 初始化 7 接口',
		window: '751–1387.7',
		ms: '636.7ms',
		blocks:
			'两批接口，最长 applicationForm 277.7ms（wait 231.5）；第一批 209ms，两批之间空 147.1ms；FCP 到第一个接口还空 115ms'
	},
	{
		stage: 'LCP 前',
		step: '列表前空窗 + 路由',
		window: '1387.7–1410.9',
		ms: '23.2ms',
		blocks: '最后一条 jump 接口结束后等 23.2ms 才 replace；list chunk 1414–1492.7 与路由切换并行'
	},
	{
		stage: 'LCP 前',
		step: 'listByCity ×2',
		window: '1428–1817.3',
		ms: '389.3ms',
		blocks:
			'两次同 URL 请求：第一次 242.5ms（wait 185.4）、第二次 261.3ms（blocked 114 + wait 147）；第二次在第一次未回包时发出，search 在第二次回包 10.7ms 后发出'
	},
	{
		stage: '跨 LCP',
		step: 'hotel/search',
		window: '1828–3281.4',
		ms: '1453.4ms',
		blocks: 'blocked 41.5 + wait 1411.5ms 占请求 97.1%、占 LCP 42.4%；响应 20.7KB，自定义埋点 durationMs 1457'
	},
	{
		stage: '跨 LCP',
		step: '解析 + 首图上屏',
		window: '3281.4–3428',
		ms: '146.6ms',
		blocks: '59ms 长任务 3284.5–3343.5 建卡；search_success 3294.9、TTI 3343.5；卡片图 3374 起请求，LCP 3428'
	},
	{
		stage: 'LCP 前',
		step: '定位链（与 search 并行）',
		window: '1553–1872.9',
		ms: '319.9ms',
		blocks:
			'AMap SDK、log/init、ipLocation 与 search 并行；1872.9 收到 hotel_locate_failed，search 已在 1828 发出，定位未串行阻塞搜索'
	},
	{
		stage: 'LCP 后',
		step: '卡片图补全',
		window: '3428–3533.9',
		ms: '105.9ms',
		blocks: '9 张卡片图多数 1–2ms，两张移动端图 159.9ms 到 3533.9ms；LCP 已定格，只影响列表完整度'
	},
	{
		stage: 'LCP 后',
		step: '活动接口收尾',
		window: '3335–4470.2',
		ms: '1135.2ms',
		blocks: 'pay/activity/can/useActivity 在 LCP 后继续 1.14s，不影响本次 LCP，但会占用网络并推迟页面稳定'
	}
];

export const PROD8_TRACE_ACTIONS: ProdAction[] = [
	{
		priority: 'P0',
		title: '优先压 hotel/search 的 1.41s wait',
		detail:
			'hotel/search 本次 1453.4ms，其中 wait 1411.5ms，占 LCP 42.4%；响应只有 20.7KB / gzip 3.8KB。自定义埋点已记录 searchScene=lcp、inLcpChain=true、durationMs=1457，应直接沿该 trace 排查服务端下游、缓存和超时降级。',
		gain: '若恢复到 11-16 的约 560ms，LCP 可降约 0.89s',
		apis: ['tmc-flow-director.jd.com/mall-hotel-web/hotel/search']
	},
	{
		priority: 'P0',
		title: '去掉 listByCity 第二次调用',
		detail:
			'criteria/listByCityCodeWithSceneCascading 同一 URL 仍发两次：1428–1670.5（242.5ms）和 1556–1817.3（261.3ms）。search 在第二次回包 10.7ms 后才发出；第一次回包时 getInitInfo 第二次也同时结束，合并后可直接触发 search。',
		gain: '本样本可提前约 0.15s',
		apis: ['tmc-flow-director.jd.com/mall-web/csc/criteria/hotel/listByCityCodeWithSceneCascading']
	},
	{
		priority: 'P1',
		title: '去掉 list 第二次 getInitInfo 并复核因私企业配置链',
		detail:
			'jump 已在 753–959.9ms 请求 getInitInfo，list 又在 1549–1670.5ms 请求一次。因私场景还继续加载 canPay、findRankApprove、applicationForm、banner，需要逐项确认依赖；本样本第二次 getInitInfo 与第一次 listByCity 同时结束，虽未额外拖后 search，但仍是多余请求。',
		gain: '减少约 0.12s 请求与主线程开销',
		apis: [
			'tmc-flow-director.jd.com/mall-web/csc/common/getInitInfo',
			'tmc-flow-director.jd.com/mall-web/csc/basics/company/new/canPay',
			'tmc-flow-director.jd.com/mall-web/csc/basics/rank/findRankApprove',
			'tmc-flow-director.jd.com/mall-web/csc/basics/applicationForm/findByTravelTypeAndUserId'
		]
	},
	{
		priority: 'P1',
		title: '给 tmc-flow-director 预检补 Access-Control-Max-Age',
		detail:
			'本次仍有 16 次 OPTIONS，其中 13 次来自 tmc-flow-director；逐条检查响应头均没有 Access-Control-Max-Age。search 预检 38.9ms，jump 首批与 listByCity/getInitInfo 预检约 39–56ms。首次访问各唯一接口仍需预检，但加 max-age=600 可消除后续进入与重复请求的预检等待。',
		gain: '重复进入首屏约省 40–80ms，不能把 16 次预检简单相加',
		apis: ['tmc-flow-director.jd.com/mall-hotel-web/hotel/search']
	},
	{
		priority: 'P1',
		title: '继续压 app.js 与 FCP 前长任务',
		detail:
			'app.js 原始 2,964,436B / gzip 909,055B，热缓存 304 仍需 127.9ms；FCP 前 296.9–612.9ms 一段 316ms 长任务。FCP 已从第九次的 676ms 降到 636ms，但入口解析执行仍是 FCP/TBT 的主要成本。',
		gain: 'FCP 与 TBT 约 0.2–0.4s',
		apis: []
	},
	{
		priority: 'P2',
		title: '避免定位失败后继续加载地图与 IP 定位',
		detail:
			'本次没有地图瓦片，但 AMap SDK、log/init、ipLocation 仍在 1553–1868.4ms 加载并与 search 并行；1872.9ms 又收到 hotel_locate_failed。应在缺失定位权限或 URL 已有 cityId 时直接跳过 IP 定位，减少网络和主线程竞争。',
		gain: '减少与 search 并行阶段的资源竞争',
		apis: ['webapi.amap.com/maps', 'restapi.amap.com/v3/log/init', 'restapi.amap.com/maps/ipLocation']
	},
	{
		priority: 'P2',
		title: '卡片图优先级与字体收尾',
		detail:
			'9 张卡片图 3374ms 同时起请求，LCP 3428ms；两张移动端图 159.9ms 到 3533.9ms。字体 3350–3427.2ms 与图片并行。当前图片不是主瓶颈，可给 LCP 卡片图 fetchpriority=high，字体 preload + font-display: swap，降低稳定性波动。',
		gain: '本轮 LCP 收益有限，主要减少 LCP 后 0.1s 补全',
		apis: ['trip.jd.com/whotel/font/jd-font.ttf', 'pavo.elongstatic.com']
	}
];

// 第九次 11-16 13:44（因私、关键词“汉庭”）→ 第十次 11-23 16:29（因私、空关键词）。
export const PROD8_TRACE_DELTA: ProdDeltaRow[] = [
	{ label: '构建版本', pre: '1.20261114.230524', prod: '1.20261118.205830', diff: '已升级' },
	{ label: '场景', pre: 'category=1 · 关键词“汉庭”', prod: 'category=1 · 空关键词', diff: '搜索条件不同' },
	{ label: 'HAR 条目', pre: '125', prod: '126', diff: '+1' },
	{ label: 'TTFB', pre: '50.4ms', prod: '52.5ms', diff: '+2.1ms' },
	{ label: 'FCP', pre: '676ms', prod: '636ms', diff: '−40ms' },
	{ label: 'LCP', pre: '2844ms（首张卡片图）', prod: '3428ms（第 2 张卡片图）', diff: '+584ms' },
	{ label: 'TTI', pre: '2796.4ms', prod: '3343.5ms', diff: '+547.1ms' },
	{ label: 'TBT', pre: '528ms', prod: '337ms', diff: '−191ms' },
	{ label: 'onLoad', pre: '1522.9ms', prod: '1074.2ms', diff: '−448.7ms' },
	{ label: 'search 发出', pre: '2164ms', prod: '1828ms', diff: '−336ms' },
	{ label: 'jump 初始化', pre: '897–1579.5（682.5ms）', prod: '751–1387.7（636.7ms）', diff: '−45.8ms' },
	{ label: 'listByCity 第一次', pre: '369.4ms', prod: '242.5ms', diff: '−126.9ms' },
	{ label: 'listByCity 第二次', pre: '379.3ms', prod: '261.3ms', diff: '−118ms' },
	{ label: 'hotel/search', pre: '560.6ms（wait 516.2）', prod: '1453.4ms（wait 1411.5）', diff: '+892.8ms' },
	{ label: 'hotel_search_success', pre: '2742.6ms', prod: '3294.9ms', diff: '+552.3ms' },
	{ label: '定位事件', pre: 'locate_failed 2142.6ms', prod: 'locate_failed 1872.9ms', diff: '两次均失败，不可横比' },
	{ label: '卡片首图请求', pre: '2826ms', prod: '3374ms', diff: '+548ms' }
];

export const PROD8_TRACE_DATA: ProdTraceData = {
	key: 'r8',
	meta: PROD8_TRACE_META,
	vitals: PROD8_TRACE_VITALS,
	vitalsNote:
		'LCP 3428ms 是列表第 2 张卡片图（dpa 明确），比 TTI 3343.5ms 晚 84.5ms、比 hotel_search_success 3294.9ms 晚 133.1ms。TBT 337ms（FCP 之后 8 段长任务的 (dur−50) 相加），最后一段 3284.5–3343.5 的结束时刻就是 TTI。与第九次因私样本相比，FCP / TBT / onLoad 都改善，但 search wait 增加 895.3ms，最终 LCP / TTI 分别慢 584 / 547.1ms。两次搜索词和构建不同，差异不能全部归因于版本。',
	lcp: PROD8_TRACE_LCP,
	scale: 3700,
	ticks: [0, 500, 1000, 1500, 2000, 2500, 3000, 3500],
	marks: [
		{ ms: 636, label: 'FCP 636', cls: 'fcp' },
		{ ms: PROD8_TRACE_LCP.ms, label: 'LCP 3428', cls: 'lcp' },
		{ ms: 3533.9, label: '资源齐 3534', cls: 'end' }
	],
	lcpSection: {
		title: '一、因私 LCP 3.43s：search wait 1.41s 占 42.4%，前端准备已提前 336ms',
		lead:
			'本次 category=1、空关键词，采到了 LCP 和 dpa：LCP 3428ms 是列表第 2 张酒店卡片照片。与第九次因私样本相比，search 发出从 2164ms 提前到 1828ms、FCP 快 40ms、jump 初始化快 45.8ms、两次 listByCity 都快约 0.12s；但 hotel/search 从 560.6ms 涨到 1453.4ms（wait 1411.5ms），把 LCP 反向推高 584ms。',
		budgetTitle: 'LCP 3428ms 预算（0 → 3428）',
		budgetBadge: 'hotel/search 占 42.4%',
		budgetNote:
			'壳 636 · 脚本空窗 115 · jump 初始化（含两批之间的空窗）636.7 · 列表前空窗 23.2 · 列表路由 + listByCity ×2 417.1 · hotel/search 1453.4 · 解析首图 146.6（ms）。search 发出前已比第九次提前 336ms，但 search wait 多 895.3ms。',
		tailTitle: 'LCP 之后的补全 105.9ms（3428 → 3533.9）',
		tailBadge: '最慢卡片资源 159.9ms',
		tailNote:
			'列表在 LCP 前 133.1ms 就可用（hotel_search_success 3294.9）、主线程 3343.5ms 就空了；9 张卡片图 3374ms 批量起请求，LCP 在图片请求开始 54ms 后定格，两张移动端图到 3533.9ms 才完成。图片不是本轮主瓶颈。'
	},
	lcpPhases: PROD8_LCP_PHASES,
	tailPhases: PROD8_TAIL_PHASES,
	rows: PROD8_TRACE_ROWS,
	compare: {
		title: '二、与第九次对比（同为因私 · 搜索条件与构建不同）',
		columns: ['指标', '11-16 13:44 因私', '11-23 16:29 因私', '差'],
		note:
			'两次都是生产 trip.jd.com、CPU 4× 降速、热缓存的单样本；历史搜索词为“汉庭”，本次为空关键词，构建也从 1.20261114.230524 升级到 1.20261118.205830。前端准备整体提前 336ms，但 hotel/search wait 从 516.2ms 涨到 1411.5ms，最终 LCP 慢 584ms。单样本差异不能直接归因到某个版本，但接口方向明确。',
		rows: PROD8_TRACE_DELTA
	},
	chain: { title: '三、串行阻塞链', rows: PROD8_TRACE_CHAIN },
	actions: { title: '四、优化方案', rows: PROD8_TRACE_ACTIONS },
	caliber:
		'口径与限制：单次采样（2026-11-23 16:29:43，UTC+8；生产 trip.jd.com），构建 1.20261118.205830，CPU 4× 降速，热缓存；URL category=1，空关键词。完整 HAR 126 条（page_5 125 条，其中 16 条 OPTIONS preflight；另有上页 1 条信标）+ SGM 信标 5 条（sgm-web 4.2.1）；pageTimings onContentLoad 669.5、onLoad 1074.2。HAR 的 serverIPAddress 全部是 127.0.0.1（本地代理），绝对网络耗时含代理影响；HAR 本身不含 CPU 降速设置，按录制条件（4×）理解。LCP / FCP / TTI / TTFB / TBT 取信标：FCP 636、TTFB 52.5、TTI 3343.5、TBT 337、LCP 3428（最后一条信标在被测起点后约 15.70s 发出，带 dpa）。l[] 共 9 段长任务；FCP 之后 8 段的 (dur−50) 相加等于 TBT 337，最后一段 3284.5–3343.5 结束等于 TTI。接口窗口取 HAR / SGM 同源数据；自定义 hotel_search_api 记录 searchScene=lcp、durationMs=1457。收益为按时间差的估算，不是 A/B 实测。'
};
