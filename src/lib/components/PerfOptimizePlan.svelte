<script lang="ts">
	import {
		LCP_SERIES,
		LCP_WINDOW_LABEL,
		PERF_WINDOW_LABEL,
		WINDOW_PAGE_AGGREGATES,
		WINDOW_PAGE_API_CHAIN
	} from '$lib/data/hotel-perf-window';
	import { LCP_ELEMENT_CAPTURES } from '$lib/data/hotel-lcp-elements';

	// 优化方案：结论只引用同窗口的实测数字（四段、接口链、LCP 日柱），不引入新数据；
	// 代码位置对应 wmhotel 五页首屏接口清单里的行号。

	interface ActionApi {
		label: string;
		path: string;
	}

	interface Action {
		title: string;
		detail: string;
		ref?: string;
		/** 该动作涉及的接口（等待/串并行的那几个），路径同 SGM 接口总览的「域名 + path」写法。 */
		apis?: ActionApi[];
	}

	// 接口路径：前 21 个来自 sgm/api-timing-20261020.json 的接口总览（域名 + 完整 path）；
	// availableSceneByCityAndUser 在总览里没有，路径取自 wmhotel 代码 Action.get('newhotel', ...) 与
	// api-daily 的 server_path_like，域名未在总览中出现，故只给相对路径。
	const U = {
		getCurrentUser: 'tmc-flow-director.jd.com/mall-web/csc/basics/user/getCurrentUser',
		findCompanyById: 'tmc-flow-director.jd.com/mall-web/csc/basics/company/findCompanyById',
		getApplyConfig: 'tmc-flow-director.jd.com/mall-web/csc/companyConfig/getApplyConfig',
		findByTravelTypeAndUserId:
			'tmc-flow-director.jd.com/mall-web/csc/basics/applicationForm/findByTravelTypeAndUserId',
		getWhiteUserIdList: 'tmc-flow-director.jd.com/mall-web/csc/companyConfig/getWhiteUserIdList',
		findUserInfoByNew:
			'tmc-flow-director.jd.com/mall-web/csc/standard/secretaryRule/findUserInfoByNew',
		findRankApprove: 'tmc-flow-director.jd.com/mall-web/csc/basics/rank/findRankApprove',
		canPay: 'tmc-flow-director.jd.com/mall-web/csc/basics/company/new/canPay',
		scene: 'csc/criteria/hotel/availableSceneByCityAndUser',
		criteriaCascading:
			'tmc-flow-director.jd.com/mall-web/csc/criteria/hotel/listByCityCodeWithSceneCascading',
		criteriaV1: 'tmc-flow-director.jd.com/mall-web/csc/criteria/hotel/listByCityCodeWithScene',
		search: 'tmc-flow-director.jd.com/mall-hotel-web/hotel/search',
		detail: 'tmc-flow-director.jd.com/mall-hotel-web/hotel/detail',
		ratePlans: 'tmc-flow-director.jd.com/mall-hotel-web/hotel/hotelRatePlans',
		validateOrder: 'tmc-flow-director.jd.com/mall-hotel-web/mallHotelOrderWeb/validateOrder',
		calculateAmount: 'tmc-flow-director.jd.com/mall-hotel-web/mallHotelOrderWeb/calculateAmount',
		checkOrderInfo: 'tmc-flow-director.jd.com/mall-hotel-web/mallHotelOrderWeb/checkOrderInfo',
		getPayTypeList: 'tmc-flow-director.jd.com/mall-hotel-web/mallHotelOrderWeb/getPayTypeList',
		getByChannelId: 'tmc-flow-director.jd.com/mall-web/csc/basics/channelConfig/getByChannelId',
		memberStatus: 'tmc-flow-director.jd.com/mall-hotel-web/hotel/basics/platformAccountApply/status',
		sexControl: 'tmc-flow-director.jd.com/mall-web/csc/companyConfig/getHotelSexControlConfig',
		findByIdsIsRank: 'tmc-flow-director.jd.com/mall-web/csc/basics/user/findByIdsIsRank'
	};

	interface Plan {
		key: string;
		priority: 'P0' | 'P1' | 'P2';
		verdict: string;
		actions: Action[];
	}	const PLANS: Plan[] = [
		{
			key: 'jump',
			priority: 'P0',
			verdict:
				'页面本身很快，时间不在下载，在「等接口 → 再跳转」。LCP P95 日均 4.9s（最差 5.7s），而 onLoad 只有 843ms。',
			actions: [
				{
					title: '打断「可用场景 → 差标」串行',
					detail:
						'场景接口无 SGM 数据，差标紧随其后 257ms。在首页/入口预取差标并缓存（企业+城市+场景），中间页直接读，删掉一次串行等待。',
					ref: 'Jump.js:938 / Jump.js:947',
					apis: [
						{ label: '可用场景', path: U.scene },
						{ label: '差标', path: U.criteriaCascading }
					]
				},
				{
					title: '先跳列表，差标并行加载',
					detail:
						'中间页只做过渡：立即导航到列表并渲染骨架，差标在列表侧并行补齐（列表本来就有无缓存判断），LCP 由「等差标」提前到「骨架出现」。',
					ref: 'HotelList.js:124-126',
					apis: [
						{ label: '差标', path: U.criteriaCascading }
					]
				},
				{
					title: '路由级拆包',
					detail:
						'过渡页 res 300ms + dom 388ms 偏重，按路由拆 bundle，中间页只留跳转与骨架所需代码。'
				}
			]
		},
		{
			key: 'list',
			priority: 'P1',
			verdict:
				'hotel/search 1804ms 是最大单项；LCP 三天超 2.5s（10-12 / 10-17 / 10-24），资源段 DNS 144ms 明显高于其他页。',
			actions: [
				{
					title: '给首屏 search 瘦身',
					detail:
						'搜索接口先看首屏那一次的耗时与入参（当前 1804ms 是全量调用均值，含翻页），裁字段、定分页大小、加服务端缓存；首屏只召回首屏卡片所需字段。',
					ref: 'HotelList.js:612',
					apis: [
						{ label: 'hotel/search', path: U.search }
					]
				},
				{
					title: '差标不挡搜索',
					detail:
						'无缓存时差标（257ms）挡在 search 前：改成先发 search，差标后到再重排价格标签；或复用中间页已取到的差标。',
					ref: 'HotelList.js:124-126',
					apis: [
						{ label: '差标', path: U.criteriaCascading },
						{ label: 'hotel/search', path: U.search }
					]
				},
				{
					title: 'DNS 与资源收敛',
					detail:
						'DNS 144ms 是五页最高（首页 69 / 详情 68），预连接搜索与图片域名、收敛域名数；资源段 466ms 做图片懒加载与代码分割。现场抓取显示 LCP 是 256×256 的百度地图瓦片（apimaponline0.bdimg.com）且位于列表层之下不可见：地图只在切到地图模式时加载，别让它抢首屏带宽和 DNS。'
				}
			]
		},
		{
			key: 'order',
			priority: 'P1',
			verdict:
				'接口链合计最长，validateOrder 独占四成；资源段 798ms 占实测 onLoad 的六成。LCP 达标，但「可提交」时间晚。',
			actions: [
				{
					title: 'validateOrder 前移或拆分',
					detail:
						'校验 1123ms 排在 calculateAmount（522ms）之后串行执行；改为并行预校验、或把校验拆成可提前算的静态规则，提交时只做最终确认。',
					ref: 'OrderPage.js:933 / HotelOrder.js:409-413',
					apis: [
						{ label: 'validateOrder', path: U.validateOrder },
						{ label: 'calculateAmount', path: U.calculateAmount }
					]
				},
				{
					title: '配置接口合成 BFF',
					detail:
						'getCurrentUser、会员状态、性别管控、差标 V1、getApplyConfig、findRankApprove、getWhiteUserIdList、findUserInfoByNew 现在 8 个并行扛着 282ms；合成一个聚合接口可省 7 次 RT。',
					ref: 'OrderPage.js:958-975',
					apis: [
						{ label: 'getCurrentUser', path: U.getCurrentUser },
						{ label: '会员状态', path: U.memberStatus },
						{ label: '性别管控', path: U.sexControl },
						{ label: '差标 V1', path: U.criteriaV1 },
						{ label: 'getApplyConfig', path: U.getApplyConfig },
						{ label: 'findRankApprove', path: U.findRankApprove },
						{ label: 'getWhiteUserIdList', path: U.getWhiteUserIdList },
						{ label: 'findUserInfoByNew', path: U.findUserInfoByNew }
					]
				},
				{
					title: '首屏资源减重',
					detail:
						'res 798ms 是五页最高；优惠、支付方式、发票等组件按需加载，price/calculator 相关代码拆包。'
				},
				{
					title: '按「可提交」而不是 LCP 优化',
					detail:
						'链合计 2838ms > onLoad 1330ms：这些接口大多在 onLoad 之后完成，不影响 LCP，但决定用户什么时候能点提交。'
				}
			]
		},
		{
			key: 'home',
			priority: 'P2',
			verdict:
				'LCP 日均 1.65s，五页最好。接口链 1334ms 全串行是主要余量，资源段 1220ms 偏重；优化以「不回退」为前提。',
			actions: [
				{
					title: '前两步改并行',
					detail:
						'getCurrentUser（240ms）→ findCompanyById（205ms）目前串行，二者无依赖，合并成一次并发批可省约 200ms。',
					ref: 'Home.js:225 / Home.js:227',
					apis: [
						{ label: 'getCurrentUser', path: U.getCurrentUser },
						{ label: 'findCompanyById', path: U.findCompanyById }
					]
				},
				{
					title: '配置批聚合成一个接口',
					detail:
						'5 个配置接口并行取最大 462ms；聚合成一个接口后省 4 次 RT，也少一次并发调度。canPay（171ms）依赖前序，考虑并入该批。',
					ref: 'Home.js:260-266 / Home.js:325',
					apis: [
						{ label: 'getApplyConfig', path: U.getApplyConfig },
						{ label: 'findByTravelTypeAndUserId', path: U.findByTravelTypeAndUserId },
						{ label: 'getWhiteUserIdList', path: U.getWhiteUserIdList },
						{ label: 'findUserInfoByNew', path: U.findUserInfoByNew },
						{ label: 'findRankApprove', path: U.findRankApprove },
						{ label: 'canPay', path: U.canPay }
					]
				},
				{
					title: '确认「可用场景」是否阻塞差标',
					detail:
						'场景接口是差标的入参但 SGM 无采集；若它真的挡在差标前，需一起预取/缓存，否则首页接口链仍有未计入的一段。',
					ref: 'Home.js:1723 / Home.js:1732',
					apis: [
						{ label: '可用场景', path: U.scene },
						{ label: '差标', path: U.criteriaCascading }
					]
				},
				{
					title: '资源与首字节',
					detail:
						'res 760ms + 首字节 303ms；拆首屏 bundle、关键 CSS 内联、静态资源走同一 CDN 域名。现场抓取显示 LCP 是 390×780 的内容容器文本块而不是 banner（banner 是背景图、不进候选）：优先保文本块尽早成型，图片优化对 LCP 收益有限。'
				}
			]
		},
		{
			key: 'detailAll',
			priority: 'P2',
			verdict:
				'没有路由级 vitals，只能看分段：首字节 343ms 占比高（服务端主导），ratePlans 889ms 是接口主项。',
			actions: [
				{
					title: '压首字节',
					detail:
						'TTFB 343ms 是五页最高；详情首屏数据做服务端渲染或边缘缓存，减少一次回源。',
					apis: [{ label: 'hotel/detail', path: U.detail }]
				},
				{
					title: '房型数据后置',
					detail:
						'hotelRatePlans 889ms 已与 hotel/detail 并行，但仍在首屏关键路径上；按房型分批返回，非默认房型懒加载。',
					ref: 'HotelDetail.js:281 / HotelDetail.js:292',
					apis: [
						{ label: 'hotel/detail', path: U.detail },
						{ label: 'hotelRatePlans', path: U.ratePlans }
					]
				},
				{
					title: '列表点击预取',
					detail:
						'列表项曝光/点击时预取 detail + ratePlans（带上列表已有的价格参数），把 889ms 前移到用户停留时间。'
				},
				{
					title: '首屏大图改成可被预加载的 <img>',
					detail:
						'现场抓取的 LCP 是 390×214 的顶部大图容器（CSS 背景图，类名 noUrlImage），背景图不会进入 preload 扫描器，只能等 CSSOM 就绪后才发现。改成带 fetchpriority="high" 的 <img> 并 preconnect img 域名，让首图与 JS 并行下载。'
				},
				{
					title: '补自埋点',
					detail:
						'详情多为 SPA 软导航，SGM 不采 vitals；需自埋 custom metric 才能有详情页 LCP 与元素。'
				}
			]
		}
	];

	const byKey = new Map(WINDOW_PAGE_AGGREGATES.map((r) => [r.key, r]));
	const lcpByKey = new Map(LCP_SERIES.map((s) => [s.key, s]));
	const num = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v)}ms`);

	function evidence(key: string): string {
		const r = byKey.get(key);
		if (!r) return '';
		const chain = WINDOW_PAGE_API_CHAIN[key];
		const lcp = lcpByKey.get(key);
		return [
			`请求资源 ${num(r.dns + r.connect + r.firstByte + r.res)}`,
			`代码 ${num(r.dom)}`,
			`接口 ${chain ? num(chain.critical) + (chain.incomplete ? '*' : '') : '—'}`,
			`渲染 ${num(Math.max(r.cost - r.fpt, 0))}`,
			`onLoad ${num(r.cost)}`,
			lcp ? `LCP 日均 ${num(lcp.mean)}` : 'LCP 无样本'
		].join(' · ');
	}

	const priorityClass: Record<Plan['priority'], string> = {
		P0: 'p0',
		P1: 'p1',
		P2: 'p2'
	};

	const elByKey = new Map(LCP_ELEMENT_CAPTURES.map((c) => [c.key, c]));
	// detailAll 是 page_metric 的子串口径，对应抓取里的 detail 页。
	const elementOf = (key: string) => elByKey.get(key === 'detailAll' ? 'detail' : key);
</script>

<div class="plan-grid">
	{#each PLANS as plan (plan.key)}
		{@const row = byKey.get(plan.key)}
		{@const el = elementOf(plan.key)}
		<article class="plan-card">
			<header>
				<h3>{row?.label ?? plan.key}</h3>
				<span class="badge {priorityClass[plan.priority]}">{plan.priority}</span>
			</header>
			<p class="evidence">{evidence(plan.key)}</p>
			{#if el}
				<p class="element" class:invalid={!el.attributable}>
					<span>LCP 元素</span>
					<code>{el.selector}</code>
					<span>{el.kind} · {el.rect.w}×{el.rect.h} · {el.lcpMs}ms 现场</span>
					{#if !el.attributable}<em>抓取时页面不可用，不可作为归因依据</em>{/if}
				</p>
			{/if}
			<p class="verdict">{plan.verdict}</p>
			<ol>
				{#each plan.actions as a}
					<li>
						<strong>{a.title}</strong>
						{#if a.ref}<code>{a.ref}</code>{/if}
						<span>{a.detail}</span>
						{#if a.apis?.length}
							<div class="apis">
								{#each a.apis as api (api.label + api.path)}
									<div class="api-row">
										<span class="api-label">{api.label}</span>
										<code class="api-path">{api.path}</code>
									</div>
								{/each}
							</div>
						{/if}
					</li>
				{/each}
			</ol>
		</article>
	{/each}
</div>

<p class="note">
	<strong>口径与前提：</strong>本节仍用 {PERF_WINDOW_LABEL} 的日均，和上方四段链路的页面 P95、接口 P99 不是同一套数字，不要直接对比。另加 {LCP_WINDOW_LABEL} LCP 日柱。下面那节分钟 P95 是聚合上线后的另一口径；
	每条动作下列的是它要等/要改的接口（域名 + path，取自 SGM 接口总览，均可直接搜索；可用场景不在总览里，只给相对路径）。
	接口段是 api_metric 全量调用均值，列表的 hotel/search 还包含翻页调用，链合计是上界，不等于首屏关键路径耗时；
	<em>*</em> 表示链中有节点无采集（可用场景 / 成本中心初始化）。
	LCP 元素为 2026-10-30 预发现场抓取（单次采样，<code>scripts/capture_lcp.sh</code>）：
	首页是内容容器文本块、列表是百度地图瓦片、详情是背景图容器，这三页可作为元素级归因；
	中间页与下单页抓取时页面不可用（无参空白 / 报「此酒店无法预订」），这两页只按分段与接口归因。
</p>

<style>
	.plan-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 14px;
	}
	@media (max-width: 900px) {
		.plan-grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.plan-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 14px 16px 6px;
	}
	header {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	h3 {
		margin: 0;
		font-size: 15px;
		color: var(--fg);
	}
	.badge {
		font-size: 11px;
		font-weight: 600;
		padding: 1px 7px;
		border-radius: 999px;
		border: 1px solid;
	}
	.badge.p0 {
		color: #ef4444;
		border-color: rgba(239, 68, 68, 0.5);
	}
	.badge.p1 {
		color: #f59e0b;
		border-color: rgba(245, 158, 11, 0.5);
	}
	.badge.p2 {
		color: #22c55e;
		border-color: rgba(34, 197, 94, 0.5);
	}
	.evidence {
		margin: 6px 0 8px;
		font-size: 11px;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.element {
		margin: 0 0 8px;
		font-size: 11px;
		color: var(--muted);
		line-height: 1.6;
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		align-items: baseline;
	}
	.element > span:first-child {
		color: var(--fg);
	}
	.element code {
		font-size: 11px;
		color: #93c5fd;
		word-break: break-all;
	}
	.element em {
		color: #ef4444;
		font-style: normal;
	}
	.element.invalid {
		padding: 2px 8px;
		border-left: 2px solid rgba(239, 68, 68, 0.6);
		background: rgba(239, 68, 68, 0.05);
	}
	.verdict {
		margin: 0 0 10px;
		font-size: 13px;
		color: var(--fg);
		line-height: 1.7;
	}
	ol {
		margin: 0;
		padding-left: 18px;
	}
	li {
		margin-bottom: 10px;
		font-size: 12.5px;
		color: var(--muted);
		line-height: 1.7;
	}
	li strong {
		display: block;
		color: var(--fg);
		font-weight: 600;
	}
	li code {
		font-size: 11px;
		color: #fb923c;
		background: rgba(251, 146, 60, 0.08);
		padding: 0 4px;
		border-radius: 4px;
	}
	.apis {
		margin: 4px 0 2px;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.api-row {
		display: flex;
		gap: 6px;
		align-items: baseline;
		font-size: 11px;
		line-height: 1.5;
	}
	.api-label {
		flex: none;
		min-width: 84px;
		color: var(--muted);
	}
	.api-path {
		word-break: break-all;
	}
	.note {
		font-size: 12px;
		color: var(--muted);
		margin: 12px 0 0;
		line-height: 1.7;
	}
	.note strong {
		color: var(--fg);
		font-weight: 600;
	}
	.note em {
		font-style: normal;
		color: #fb923c;
	}
	.note code {
		font-size: 11px;
		color: #fb923c;
	}
</style>
