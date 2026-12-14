/**
 * 酒店首屏耗时拆解 —— 尾部均值口径
 *
 * 口径（逐步）：
 *   1. 取窗口内每页 LCP **分钟序列**（每个分钟桶 = 一个样本）
 *   2. TP95 阈值取 SGM **样本级** LCP TP95（vitals_metric/summary 的 lcpTP.TP95），
 *      不对分钟均值序列自算分位——均值序列的分位会低于样本分位，和对外口径对不上
 *   3. 取 LCP >= 阈值的分钟（尾部分钟），求均值 → 尾部均值（= 轴总长）
 *   4. 对**同一批尾部分钟**逐段求均值：① 请求资源 ② 代码执行 ③ 首屏接口链 ④ 残差
 *   5. 另外找 LCP 最接近尾部均值的代表分钟，单独拆一遍做交叉校验
 *
 * 合并口径（jump + list）：
 *   中间页 /jump 是空白过渡页，LCP 元素实际落在列表页地图面板（hotelSearchList 图片），
 *   两页视为同一张屏。分钟桶池化，统一慢档阈值取两页 TP95 的较大值。
 *   ①② 用该分钟所属页面的 page_metric；③ 按同一张屏拼接：
 *   中间页分钟 = 中间页链（当前用户 / 公司信息 / 差标 + jwt 换票 + saveBizDataInfo）+ 列表的 hotel/search（同一分钟），
 *   列表分钟 = [差标 / jwt 换票] + saveBizDataInfo + hotel/search。差标、jwt 是应用级同一条序列，跨页只计一次。
 *   列表页多为 SPA 软导航，vitals 只在硬加载采集，LCP 分钟远少于中间页。
 *
 * 接口段 ③：逐分钟算链耗时（串行组相加、并行组取最大），再对尾部分钟求均值。
 * 必须先逐分钟求最大再平均；先各自平均再取最大会换掉口径。
 * 未采集节点（可用场景、成本中心初始化）不补 0：该组当分钟无数据就不计，并在警告里说明链路偏小。
 *
 * 只做求均值、减法。不补点、不插值、不缩放。
 *
 *   node scripts/build-hotel-first-screen.cjs [--start 20261012 --end 20261018]
 *
 * 输出 src/data/hotel/sgm/first-screen/hotel-first-screen-breakdown-<range>.json
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const argVal = (n) => {
	const i = args.indexOf(n);
	return i >= 0 ? args[i + 1] : null;
};
const START = argVal('--start') || '20261012';
const END = argVal('--end') || '20261018';
const RANGE = `${START}-${END}`;
const fmtDate = (d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;

const SGM_DIR = path.join(ROOT, 'src/data/hotel/sgm/first-screen');
const MIN_DIR = path.join(SGM_DIR, 'minute');
const OUT = path.join(SGM_DIR, `hotel-first-screen-breakdown-${RANGE}.json`);

const utcSec = (d) => Math.floor(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8) - 1, 16, 0, 0) / 1000);
const RS_MS = utcSec(START) * 1000;
const RE_MS = (utcSec(END) + 86400) * 1000;

let boundaryExcluded = 0;
const minuteCache = new Map();
const boundaryById = new Map();
const readMinute = (id, timeField) => {
	const cacheKey = `${id}:${timeField}`;
	if (minuteCache.has(cacheKey)) return minuteCache.get(cacheKey);
	const f = JSON.parse(fs.readFileSync(path.join(MIN_DIR, `${id}-minute-${RANGE}.json`), 'utf8'));
	const grid = f.data.filter((p) => p[timeField] >= RS_MS && p[timeField] < RE_MS);
	const outside = f.data.length - grid.length;
	boundaryById.set(cacheKey, outside);
	boundaryExcluded += outside;
	minuteCache.set(cacheKey, f);
	return f;
};
const readSummary = (page) =>
	JSON.parse(fs.readFileSync(path.join(SGM_DIR, `vitals-summary-${page}-${RANGE}.json`), 'utf8'));

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const round1 = (v) => +v.toFixed(1);

const PAGES = [
	{ key: 'home', label: '首页', url: 'https://trip.jd.com/whotel' },
	{ key: 'jump', label: '中间页', url: 'https://trip.jd.com/whotel/jump' },
	{ key: 'list', label: '列表', url: 'https://trip.jd.com/whotel/list' },
	{ key: 'order', label: '下单', url: 'https://trip.jd.com/whotel/order' }
];

// 接口链结构在 src/lib/data/hotel-api-chain.ts 的 CHAIN_NODES 基础上补入两个首屏串行闸门：
// csc/jwt（进列表后换票，与差标并行重叠）与 csc/saveBizDataInfo（换票返回后、搜索前）。
// CHAIN_NODES 仍服务四段 / 上线前对比区块（数据源是服务端 Excel，没有这两条序列），不改动。
// 同一 group 在代码里并行 → 取最大；group 之间串行 → 相加。
// suffix 为 null 表示清单里有、SGM 无对应接口（未采集，不补值）。
const CHAINS = {
	home: [
		{ group: 0, label: 'getCurrentUser', suffix: 'csc/basics/user/getCurrentUser' },
		{ group: 1, label: 'findCompanyById', suffix: 'csc/basics/company/findCompanyById' },
		{ group: 2, label: 'getApplyConfig', suffix: 'csc/companyConfig/getApplyConfig' },
		{ group: 2, label: 'findByTravelTypeAndUserId', suffix: 'csc/basics/applicationForm/findByTravelTypeAndUserId' },
		{ group: 2, label: 'getWhiteUserIdList', suffix: 'csc/companyConfig/getWhiteUserIdList' },
		{ group: 2, label: 'findUserInfoByNew', suffix: 'csc/standard/secretaryRule/findUserInfoByNew' },
		{ group: 2, label: 'findRankApprove', suffix: 'csc/basics/rank/findRankApprove' },
		{ group: 3, label: 'canPay', suffix: 'csc/basics/company/new/canPay' },
		{ group: 4, label: '可用场景', suffix: null, missing: 'SGM 无 availableSceneByCityAndUser' },
		{ group: 5, label: '差标', suffix: 'csc/criteria/hotel/listByCityCodeWithSceneCascading' }
	],
	jump: [
		{ group: 0, label: 'getCurrentUser', suffix: 'csc/basics/user/getCurrentUser' },
		{ group: 1, label: 'findCompanyById', suffix: 'csc/basics/company/findCompanyById' },
		{ group: 1, label: 'getApplyConfig', suffix: 'csc/companyConfig/getApplyConfig' },
		{ group: 1, label: 'findByTravelTypeAndUserId', suffix: 'csc/basics/applicationForm/findByTravelTypeAndUserId' },
		{ group: 2, label: '可用场景', suffix: null, missing: 'SGM 无 availableSceneByCityAndUser' },
		{ group: 3, label: '差标', suffix: 'csc/criteria/hotel/listByCityCodeWithSceneCascading' },
		// 进列表后列表页换票：与差标重叠，同一组取最大，不与差标相加
		{ group: 3, label: 'jwt 换票', suffix: 'csc/jwt' },
		{ group: 4, label: 'saveBizDataInfo', suffix: 'csc/saveBizDataInfo' },
		// replace 进入列表后，首屏卡片数据请求。hotel/search 是串行主等待；
		// filter/list、位置类目、地标分类与搜索并行，组内取最大，避免把并行请求重复相加。
		{ group: 5, label: '酒店搜索', suffix: 'hotel/search' },
		{ group: 5, label: '列表筛选项', suffix: 'hotel/filter/list' },
		{ group: 5, label: '位置类目', suffix: 'hotel/bim/locationCategory' },
		{ group: 5, label: '地标分类', suffix: 'hotel/bim/findLandmarkByCategory' }
	],
	list: [
		{ group: 0, label: '差标', suffix: 'csc/criteria/hotel/listByCityCodeWithSceneCascading' },
		{ group: 0, label: 'jwt 换票', suffix: 'csc/jwt' },
		{ group: 1, label: 'saveBizDataInfo', suffix: 'csc/saveBizDataInfo' },
		{ group: 2, label: '酒店搜索', suffix: 'hotel/search' }
	],
	order: [
		{ group: 0, label: '渠道配置', suffix: 'csc/basics/channelConfig/getByChannelId' },
		{ group: 1, label: '成本中心初始化', suffix: null, missing: '组合接口（getCompareData/getCostCenter/getFeeType）无单一耗时' },
		{ group: 2, label: '算价', suffix: 'mallHotelOrderWeb/calculateAmount' },
		{ group: 3, label: '校验订单', suffix: 'mallHotelOrderWeb/checkOrderInfo' },
		{ group: 4, label: '支付方式', suffix: 'mallHotelOrderWeb/getPayTypeList' },
		{ group: 5, label: '验价', suffix: 'mallHotelOrderWeb/validateOrder' },
		{ group: 6, label: '当前用户', suffix: 'csc/basics/user/getCurrentUser' },
		{ group: 6, label: '会员状态', suffix: 'hotel/basics/platformAccountApply/status' },
		{ group: 6, label: '性别管控', suffix: 'csc/companyConfig/getHotelSexControlConfig' },
		{ group: 6, label: '差标 V1', suffix: 'csc/criteria/hotel/listByCityCodeWithScene' },
		{ group: 6, label: 'getApplyConfig', suffix: 'csc/companyConfig/getApplyConfig' },
		{ group: 6, label: 'findRankApprove', suffix: 'csc/basics/rank/findRankApprove' },
		{ group: 6, label: 'getWhiteUserIdList', suffix: 'csc/companyConfig/getWhiteUserIdList' },
		{ group: 6, label: 'findUserInfoByNew', suffix: 'csc/standard/secretaryRule/findUserInfoByNew' },
		{ group: 7, label: 'findByIdsIsRank', suffix: 'csc/basics/user/findByIdsIsRank' },
		{ group: 7, label: 'canPay', suffix: 'csc/basics/company/new/canPay' }
	]
};

const API_FILE_IDS = {
	'hotel/filter/list': 'api-filterList',
	'hotel/bim/locationCategory': 'api-locationCategory',
	'hotel/bim/findLandmarkByCategory': 'api-findLandmarkByCategory'
};
const apiId = (p) => API_FILE_IDS[p] || 'api-' + p.split('/').filter(Boolean).pop();

const COLORS = { resource: '#6597d3', script: '#b48e2c', api: '#ad563d', render: '#3f6eac' };

function chainAt(s, t, trackWins = true) {
	let cost = 0;
	let groupsWithData = 0;
	let groupsExpected = 0;
	const detail = [];
	for (const g of s.groups) {
		const mapped = s.nodes.filter((n) => n.group === g && n.suffix);
		if (!mapped.length) continue; // 整组未采集：不计入，链路偏小
		groupsExpected += 1;
		let best = null;
		for (const n of mapped) {
			const p = n.byTime.get(t);
			if (!p) continue;
			if (!best || p.avg > best.avg) best = { avg: p.avg, label: n.label };
		}
		if (!best) continue;
		groupsWithData += 1;
		cost += best.avg;
		if (trackWins) s.maxWins.set(best.label, s.maxWins.get(best.label) + 1);
		detail.push(`${best.label} ${best.avg.toFixed(0)}ms`);
	}
	// 合并轴：把后续页面的阶段接在同一分钟后面（例如中间页分钟 + hotel/search）
	for (const n of s.extras || []) {
		const p = n.byTime.get(t);
		if (!p) continue;
		cost += p.avg;
		detail.push(`${n.label} ${p.avg.toFixed(0)}ms`);
	}
	return { cost, groupsWithData, groupsExpected, detail };
}

function chainDescOf(s) {
	return s.groups
		.map((g) => {
			const members = s.nodes.filter((n) => n.group === g);
			if (!members.some((n) => n.suffix)) return null;
			const names = members.map((n) => (n.suffix ? n.label : `${n.label}(未采集)`));
			return names.length > 1 ? `[${names.join(' / ')}] 取最大` : names[0];
		})
		.filter(Boolean)
		.join(' → ');
}

/**
 * 单页或合并页的通用拆解。
 * thresholdMode='own'：阈值用该页自己的 TP95；thresholdMode='max'：多页取较大值。
 * 合并时 ①② 用分钟所属页面的 page_metric，再由 pageStages 声明「分钟所属页面之后还要进入的页面」的 ①②
 * （中间页 → 列表：LCP 元素在列表页，链路是 中间页①②③ → 列表①②③ → 绘制，两页是同一张屏）；
 * ③ 由 flowExtras 声明「同屏后续阶段」，例如中间页分钟还要接上列表的 hotel/search。
 */
function buildBreakdown({
	key,
	label,
	url,
	sources,
	thresholdMode,
	scope,
	flowExtras = {},
	pageStages = {}
}) {
	const readKeys = new Set();
	const readMinuteForBuild = (id, timeField) => {
		readKeys.add(`${id}:${timeField}`);
		return readMinute(id, timeField);
	};
	const src = sources.map((s) => {
		const vitals = readMinuteForBuild(`vitals-${s.key}`, 'logTime');
		const pageMetric = readMinuteForBuild(`page-${s.key}`, 'time');
		const summary = readSummary(s.key);
		const tp95 = summary.data.lcpTP && summary.data.lcpTP.TP95;
		const lcpByMinute = new Map();
		for (const p of vitals.data) {
			if (typeof p.lcp === 'number' && p.lcp > 0) lcpByMinute.set(p.logTime, p.lcp);
		}
		const pageByTime = new Map(pageMetric.data.map((p) => [p.time, p]));
		// 分钟所属页面之后还要进入的页面（合并轴：中间页 → 列表），只用于取该页 page_metric 的 ①②
		const stages = (pageStages[s.key] || []).map((st) => {
			const f = readMinuteForBuild(`page-${st.key}`, 'time');
			return { ...st, byTime: new Map(f.data.map((p) => [p.time, p])) };
		});
		const nodes = CHAINS[s.key].map((n) => {
			if (!n.suffix) return { ...n, byTime: null };
			const f = readMinuteForBuild(apiId(n.suffix), 'time');
			return {
				...n,
				byTime: new Map(f.data.filter((p) => p.total > 0 && typeof p.avg === 'number').map((p) => [p.time, p]))
			};
		});
		const groups = [...new Set(nodes.map((n) => n.group))].sort((a, b) => a - b);
		const mappedNodes = nodes.filter((n) => n.suffix);
		// 同一张屏的后续阶段（合并轴专用）：中间页分钟还要接列表的 hotel/search。
		// api_metric 是应用级、没有 url 维度，所以按同一分钟 join；跨页共用节点（差标）不重复计入。
		const extras = (flowExtras[s.key] || []).map((n) => {
			const f = readMinuteForBuild(apiId(n.suffix), 'time');
			return {
				...n,
				byTime: new Map(f.data.filter((p) => p.total > 0 && typeof p.avg === 'number').map((p) => [p.time, p]))
			};
		});
		return {
			...s,
			vitals,
			pageByTime,
			stages,
			tp95,
			lcpByMinute,
			nodes,
			extras,
			groups,
			mappedNodes,
			maxWins: new Map(mappedNodes.map((n) => [n.label, 0])),
			ownTail: [],
			commonTail: [],
			resourceSeries: [],
			scriptSeries: [],
			costSeries: [],
			tailPageSamples: 0,
			chainMinutes: 0,
			completeMinutes: 0,
			noChainMinutes: 0
		};
	});

	if (src.some((s) => !s.tp95 || s.tp95 <= 0)) {
		return { key, label, url, skipped: 'SGM summary 无 LCP TP95' };
	}
	const threshold = thresholdMode === 'max' ? Math.max(...src.map((s) => s.tp95)) : src[0].tp95;

	// 1. 尾部分钟：跨页池化；单页时与原逻辑一致
	const tail = [];
	for (const s of src) {
		for (const [t, v] of s.lcpByMinute) {
			if (v >= s.tp95) s.ownTail.push({ t, v });
			if (v >= threshold) {
				s.commonTail.push({ t, v });
				tail.push({ s, t, v });
			}
		}
	}
	tail.sort((a, b) => a.t - b.t);
	if (!tail.length) {
		return { key, label, url, skipped: `无 LCP≥${round1(threshold)}ms 的分钟` };
	}
	const tailMean = mean(tail.map((e) => e.v));

	// 2. 页面分段（① ②）：只用尾部分钟里 page_metric 也有数据的那些
	const PAGE_SUM = ['dnsTimeAvg', 'connectTimeAvg', 'ttfbTimeAvg', 'transTimeAvg', 'resTimeAvg'];
	for (const e of tail) {
		const p = e.s.pageByTime.get(e.t);
		if (!p || !p.total) continue;
		e.s.resourceSeries.push(PAGE_SUM.reduce((s, f) => s + (p[f] || 0), 0));
		e.s.scriptSeries.push(p.domTimeAvg || 0);
		e.s.costSeries.push(p.costAvg || 0);
		e.s.tailPageSamples += p.total;
	}
	const resourceSeries = src.flatMap((s) => s.resourceSeries);
	const scriptSeries = src.flatMap((s) => s.scriptSeries);
	const costSeries = src.flatMap((s) => s.costSeries);
	const tailPageSamples = src.reduce((n, s) => n + s.tailPageSamples, 0);

	// 3. 接口链：逐分钟算（串行组相加、并行组取最大），再对尾部分钟求均值
	const chainSeries = [];
	let completeMinutes = 0;
	let noChainMinutes = 0;
	// 合并轴的后续阶段（flowExtras）单独统计覆盖：没有该阶段数据的分钟只算到前一段，接口段是下限。
	const extraNodes = src.flatMap((s) => s.extras || []);
	const extraSeries = [];
	let extraMinutes = 0;
	let extraMissing = 0;
	let extraEligible = 0;
	for (const e of tail) {
		const c = chainAt(e.s, e.t);
		if (!c.groupsWithData) {
			e.s.noChainMinutes += 1;
			noChainMinutes += 1;
			continue;
		}
		chainSeries.push(c.cost);
		e.s.chainMinutes += 1;
		if (e.s.extras && e.s.extras.length) {
			extraEligible += 1;
			let v = 0;
			for (const n of e.s.extras) v += n.byTime.get(e.t)?.avg || 0;
			if (v > 0) {
				extraMinutes += 1;
				extraSeries.push(v);
			} else {
				extraMissing += 1;
			}
		}
		if (c.groupsWithData === c.groupsExpected) {
			completeMinutes += 1;
			e.s.completeMinutes += 1;
		}
	}

	const ownerResourceMs = resourceSeries.length ? mean(resourceSeries) : 0;
	const ownerScriptMs = scriptSeries.length ? mean(scriptSeries) : 0;

	// 2b. 后续页面阶段（合并轴：中间页分钟之后进入列表页）。
	// 列表进入是 SPA 软导航，page_metric 只有 total、分段全 0，所以取「同一分钟列表页硬加载」的分段做样本，
	// 均值代入该页面的全部尾部分钟；没有样本就不加（不补 0、不外推）。
	const warnings = [];
	const pageStageNotes = [];
	let stageResourceMs = 0;
	let stageScriptMs = 0;
	for (const s of src) {
		const ownTailCount = tail.filter((e) => e.s === s).length;
		for (const st of s.stages || []) {
			const res = [];
			const dom = [];
			for (const e of tail) {
				if (e.s !== s) continue;
				const p = st.byTime.get(e.t);
				if (!p || !p.total || !(p.costAvg > 0)) continue;
				res.push(PAGE_SUM.reduce((a, f) => a + (p[f] || 0), 0));
				dom.push(p.domTimeAvg || 0);
			}
			const note = {
				label: st.label,
				sourceLabel: sources.length > 1 ? s.label : null,
				pageKey: st.key,
				sampleMinutes: res.length,
				tailMinutes: ownTailCount,
				resourceMs: res.length ? round1(mean(res)) : null,
				scriptMs: dom.length ? round1(mean(dom)) : null
			};
			pageStageNotes.push(note);
			// 代表分钟也要用同一口径，段和代表分钟才对得上
			st.resMs = note.resourceMs;
			st.domMs = note.scriptMs;
			if (!res.length) {
				warnings.push(
					`${s.label}之后还要进入${st.label}，但尾部分钟里没有该页硬加载的分段样本，${st.label}的 ①② 未计入，段占比偏低。`
				);
				continue;
			}
			stageResourceMs += (ownTailCount / tail.length) * mean(res);
			stageScriptMs += (ownTailCount / tail.length) * mean(dom);
		}
	}

	const resourceMs = ownerResourceMs + stageResourceMs;
	const scriptMs = ownerScriptMs + stageScriptMs;
	const apiMs = chainSeries.length ? mean(chainSeries) : 0;
	const renderMs = tailMean - resourceMs - scriptMs - apiMs;

	const missingNodes = [];
	for (const s of src) {
		for (const n of CHAINS[s.key].filter((n) => !n.suffix)) {
			missingNodes.push({ ...n, sourceLabel: sources.length > 1 ? s.label : null });
		}
	}

	let invalid = false;
	if (renderMs < 0) {
		invalid = true;
		warnings.push(
			`残差段 ④ 为负 (${renderMs.toFixed(1)}ms)：前三段之和已超过尾部均值 LCP，说明尾部分钟里接口与资源加载重叠严重，减法口径不成立。页面照常出条，但只画前三段实测并标注残差为负，不得按 0 处理。`
		);
	}
	const covPage = resourceSeries.length / tail.length;
	const covApi = chainSeries.length / tail.length;
	if (covPage < 0.8) warnings.push(`尾部分钟里只有 ${(covPage * 100).toFixed(1)}% 有 page_metric 数据，页面分段代表性不足。`);
	if (covApi < 0.8) warnings.push(`尾部分钟里只有 ${(covApi * 100).toFixed(1)}% 有接口链数据，接口段代表性不足。`);
	if (missingNodes.length) {
		warnings.push(
			`接口链未采集：${missingNodes
				.map((n) => `${n.sourceLabel ? `${n.sourceLabel} ` : ''}${n.label}（${n.missing}）`)
				.join('；')}。该组不计入，接口段是下限。`
		);
	}
	if (completeMinutes < chainSeries.length) {
		warnings.push(
			`${chainSeries.length - completeMinutes}/${chainSeries.length} 个尾部分钟存在必选组无数据，接口段偏小。`
		);
	}

	// 合并口径的覆盖说明：列表多为软导航，LCP 分钟远少于中间页
	const perSource = src.map((s) => ({
		key: s.key,
		label: s.label,
		url: s.url,
		ownTp95Ms: round1(s.tp95),
		lcpMinutes: s.lcpByMinute.size,
		ownTailMinutes: s.ownTail.length,
		ownTailMeanMs: s.ownTail.length ? round1(mean(s.ownTail.map((x) => x.v))) : null,
		commonTailMinutes: s.commonTail.length,
		commonTailMeanMs: s.commonTail.length ? round1(mean(s.commonTail.map((x) => x.v))) : null,
		tailPageSamples: s.tailPageSamples,
		withApi: s.chainMinutes
	}));
	if (sources.length > 1) {
		warnings.push(
			`合并口径：两页分钟池化，统一慢档阈值取两页 TP95 的较大值 ${round1(threshold)}ms；` +
				`有 LCP 的分钟 ${perSource.map((p) => `${p.label} ${p.lcpMinutes} 个`).join('、')}，` +
				`合并后 ${tail.length} 个尾部分钟里 ${perSource.map((p) => `${p.label} ${p.commonTailMinutes} 个`).join('、')}。` +
				'列表页多为 SPA 软导航，vitals 只在硬加载采集；①② 以分钟所属页面为主，再叠加进入列表页后的 ①②，' +
				`③ 按同一张屏拼接：中间页分钟接上 ${extraNodes.map((n) => n.label).join('/')}，列表分钟用自身链；差标、jwt 是应用级同一条序列，跨页只计一次。`
		);
	}
	if (pageStageNotes.length) {
		warnings.push(
			`后续页面阶段：${pageStageNotes
				.map(
					(n) =>
						`${n.label} 的 ①② 取同分钟硬加载实测均值（样本 ${n.sampleMinutes} 分钟 / 该页尾部分钟 ${n.tailMinutes} 个，${n.resourceMs}ms / ${n.scriptMs}ms）`
				)
				.join('；')}。列表软导航没有 page_metric 分段，这里把列表页硬加载的分段代入每个中间页分钟；` +
				'硬加载含文档 TTFB、软导航没有，所以这段是上界，残差相应偏小。'
		);
	}
	if (extraNodes.length && extraMissing) {
		warnings.push(
			`${extraMissing}/${extraEligible} 个中间页尾部分钟没有 ${extraNodes.map((n) => n.label).join('/')} 数据，这些分钟只算到中间页链，接口段是下限。`
		);
	}

	// 4. 代表分钟：LCP 最接近尾部均值，且页面与接口链都有数据
	let rep = null;
	for (const e of tail) {
		const p = e.s.pageByTime.get(e.t);
		if (!p || !p.total) continue;
		const d = Math.abs(e.v - tailMean);
		if (rep && d >= rep.diff) continue;
		const c = chainAt(e.s, e.t, false);
		if (!c.groupsWithData) continue;
		const r = PAGE_SUM.reduce((s, f) => s + (p[f] || 0), 0);
		const stage = (e.s.stages || []).filter((x) => x.resMs != null);
		const stageRes = stage.reduce((n, x) => n + x.resMs, 0);
		const stageDom = stage.reduce((n, x) => n + x.domMs, 0);
		rep = {
			diff: d,
			minute: new Date(e.t).toISOString(),
			minuteLocal: new Date(e.t + 8 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 16) + ' (UTC+8)',
			sourceLabel: sources.length > 1 ? e.s.label : undefined,
			lcpMs: round1(e.v),
			pageSamples: p.total,
			resourceMs: round1(r),
			scriptMs: round1(p.domTimeAvg || 0),
			...(stageRes
				? {
						stageResourceMs: round1(stageRes),
						stageScriptMs: round1(stageDom),
						stageNote: `${stage.map((x) => x.label).join('/')}按该页硬加载实测均值代入`
					}
				: {}),
			apiMs: round1(c.cost),
			apiDetail: c.detail.join(' + '),
			renderMs: round1(e.v - r - (p.domTimeAvg || 0) - stageRes - stageDom - c.cost)
		};
	}
	if (rep) delete rep.diff;

	// 敏感性：按分钟样本量加权的尾部均值（用户口径是每分钟等权，这里只做对照）
	let weightedNum = 0;
	let weightedDen = 0;
	for (const e of tail) {
		const p = e.s.pageByTime.get(e.t);
		if (!p || !p.total) continue;
		weightedNum += e.v * p.total;
		weightedDen += p.total;
	}
	const weightedTailMean = weightedDen ? weightedNum / weightedDen : null;

	const total = resourceMs + scriptMs + apiMs + renderMs;
	const seg = (label, ms, color, detail) => ({ label, ms: round1(ms), pct: round1((ms / total) * 100), color, detail });

	// 接口清单：只列 SGM 有数据的节点；未采集节点在 warnings / missingNodes 里单独说明
	// 同屏后续阶段（flowExtras）按 suffix 归并到对应接口行：hotel/search 的均值与调用量
	// 既包含列表分钟，也包含被接上它的中间页分钟——否则权重又只剩列表那 26 个分钟。
	const extraBySuffix = new Map();
	for (const s of src) {
		for (const n of s.extras || []) {
			if (!extraBySuffix.has(n.suffix)) extraBySuffix.set(n.suffix, []);
			extraBySuffix.get(n.suffix).push({ source: s, node: n });
		}
	}
	const apis = [];
	for (const s of src) {
		const groupPositions = s.groups.filter((g) => s.nodes.some((x) => x.group === g));
		for (const n of s.mappedNodes) {
			const viaFlow = (extraBySuffix.get(n.suffix) || []).filter((x) => x.source !== s);
			const vals = [];
			let calls = 0;
			for (const e of tail) {
				const hit = e.s === s ? { node: n } : viaFlow.find((x) => x.source === e.s);
				if (!hit) continue;
				const p = hit.node.byTime.get(e.t);
				if (!p) continue;
				vals.push(p.avg);
				calls += p.total;
			}
			const pos = groupPositions.indexOf(n.group) + 1;
			const parallel = s.nodes.filter((x) => x.group === n.group && x.suffix).length;
			const role =
				parallel > 1
					? `串行第 ${pos} 组（并行 ×${parallel}，在 ${s.maxWins.get(n.label)}/${s.chainMinutes} 个尾部分钟里是该组最慢）`
					: `串行第 ${pos} 组`;
			apis.push({
				label: sources.length > 1 ? `${n.label}（${s.label}）` : n.label,
				path: n.suffix,
				role: role + (viaFlow.length ? '；同一张屏下也接在中间页分钟后（均值按全部参与分钟算）' : ''),
				avgMs: vals.length ? Math.round(mean(vals)) : 0,
				calls
			});
		}
	}

	// 单看中间页时 hotel/search 只存在于 flowExtras，不在 CHAINS.jump 的基础节点里。
	// 合并轴中它已由列表链节点合并计算，这里只补 extra-only 的同屏后续接口，避免明细表漏项。
	const representedPaths = new Set(apis.map((a) => a.path));
	for (const n of extraNodes) {
		if (representedPaths.has(n.suffix)) continue;
		const vals = [];
		let calls = 0;
		for (const e of tail) {
			const linked = (extraBySuffix.get(n.suffix) || []).find(
				(x) => x.node === n && x.source === e.s
			);
			if (!linked) continue;
			const p = n.byTime.get(e.t);
			if (!p) continue;
			vals.push(p.avg);
			calls += p.total;
		}
		apis.push({
			label: n.label,
			path: n.suffix,
			role: '同屏后续组（LCP 落列表页，业务归属列表）',
			avgMs: vals.length ? Math.round(mean(vals)) : 0,
			calls
		});
		representedPaths.add(n.suffix);
	}

	const flowExtra = extraNodes.length
		? {
				label: [...new Set(extraNodes.map((n) => n.label))].join('/'),
				path: [...new Set(extraNodes.map((n) => n.suffix))].join(','),
				minutes: extraMinutes,
				tailMinutes: extraEligible,
				missingMinutes: extraMissing,
				meanMs: extraSeries.length ? round1(mean(extraSeries)) : null
			}
		: undefined;

	const lcpMinutes = src.reduce((n, s) => n + s.lcpByMinute.size, 0);
	const expectedMinutes = src.reduce((n, s) => n + (s.vitals.meta.dataIntegrity.expectedMinutes || 0), 0);
	const lcpCoverage = lcpMinutes / (expectedMinutes || 1);
	// 只统计本次拆解实际读到的文件，共享接口（差标等）去重，避免跨页累计
	const boundaryForBuild = [...readKeys].reduce((n, k) => n + (boundaryById.get(k) || 0), 0);

	// 帮助面板用的一句话链路：串行组用 → 连接，组内并行写 [a/b] 取最大
	const chainDescs =
		sources.length > 1
			? src
					.map(
						(s) =>
							`${s.label}：${chainDescOf(s)}${
								s.extras && s.extras.length ? ` → ${s.extras.map((n) => n.label).join(' → ')}` : ''
							}`
					)
					.join('；')
			: chainDescOf(src[0]);
	const apiStep =
		(sources.length > 1
			? `合并图按同一张屏逐分钟算——${chainDescs}；中间页尾部分钟在中间页链后接后续页面的搜索阶段，列表分钟用自身链；把串行组相加、并行组取最大（api_metric），再对尾部分钟平均；差标是应用级同一条序列，跨页只计一次`
			: `每分钟按「${chainDescs}」把串行组相加、并行组取最大（api_metric），再对尾部分钟平均`) +
		(missingNodes.length ? '；未采集组不计入，接口段是下限' : '');

	const mergeCaliber =
		sources.length > 1
			? '合并口径：中间页与列表的分钟桶池化，统一阈值取两页 TP95 的较大值；LCP 元素在列表页，链路按同一张屏串起来——' +
				'① / ② = 分钟所属页面的 page_metric + 进入列表页后的 ①②（列表软导航无分段，取同分钟列表页硬加载实测均值），' +
				'③ = 中间页链 + 列表的 hotel/search（同一分钟），列表分钟 = [差标 / jwt 换票] + saveBizDataInfo + hotel/search；' +
				'差标、jwt 是应用级同一条序列，跨页只计一次；末段为残差（逻辑处理&渲染 + 无分钟级指标的环节）。'
			: '';

	return {
		key,
		label,
		url,
		apiStep,
		invalid,
		// 残差为负时仍保留：页面照常出条（只画前三段实测）并在条下标明口径不成立
		skipped: invalid ? `减法口径不成立：①+②+③ 已超过尾部均值 LCP，残差 ${renderMs.toFixed(0)}ms` : undefined,
		meta: {
			scope,
			range: `${fmtDate(START)} ~ ${fmtDate(END)} (UTC+8)`,
			caliberName: '尾部均值口径',
			caliber:
				'样本单位 = 分钟桶。TP95 阈值 = SGM 样本级 LCP TP95（vitals_metric/summary，对外汇报口径）；' +
				'取 LCP≥阈值的尾部分钟求均值 = 轴总长；对同一批尾部分钟逐段求均值得各段；末段为残差。' +
				'每分钟等权（不按样本量加权）。SGM 没有「超过阈值的样本均值」聚合，尾部均值只能按分钟桶自算。' +
				mergeCaliber,
			caliberDoc: 'docs/hotel-first-screen-caliber.md',
			builtBy: 'scripts/build-hotel-first-screen.cjs',
			builtAt: new Date().toISOString().slice(0, 10),
			warnings
		},
		headline: {
			caliberLabel: '尾部均值口径',
			tp95ThresholdMs: round1(threshold),
			tailMeanMs: round1(tailMean),
			totalMs: round1(total),
			tailMinutes: tail.length,
			lcpMinutes,
			expectedMinutes,
			tailPageSamples
		},
		segments: [
			seg(
				'请求资源耗时',
				resourceMs,
				COLORS.resource,
				`page_metric 尾部分钟均值：DNS+TCP+TTFB+传输+静态资源（n=${resourceSeries.length} 分钟）` +
					(stageResourceMs
						? `；再加后续页面的 ①②（${pageStageNotes.map((n) => `${n.label} ${n.resourceMs}ms`).join('、')}，SPA 软导航无分段，取同分钟该页硬加载实测均值，n=${pageStageNotes.map((n) => n.sampleMinutes).join('/')} 分钟），两页是同一张屏`
						: '')
			),
			seg(
				'代码执行&准备参数',
				scriptMs,
				COLORS.script,
				`page_metric domTime 尾部分钟均值（HTML 解析 + 入口 JS 执行 / 初始化 / 组装参数，n=${scriptSeries.length} 分钟）` +
					(stageScriptMs
						? `；再加后续页面的 ②（${pageStageNotes.map((n) => `${n.label} ${n.scriptMs}ms`).join('、')}，同上）`
						: '')
			),
			seg(
				'接口耗时',
				apiMs,
				COLORS.api,
				`逐分钟按串行组相加、并行组取最大${extraNodes.length ? `（中间页分钟再接 ${extraNodes.map((n) => n.label).join('/')}）` : ''}，再对尾部分钟求均值（n=${chainSeries.length} 分钟）`
			),
			seg(
				'逻辑处理&渲染耗时',
				renderMs,
				COLORS.render,
				`残差 = 尾部均值 LCP ${tailMean.toFixed(0)}ms − 前三段；jump 的 ①② 只算硬加载，接口段补到列表运行期请求。这里包含 SPA replace 后的 route chunk、高德定位 / 逆地理 / 坐标转换、卡片图片加载与绘制、列表渲染，以及「应用级分钟均值 vs 尾部单次」的口径差`
			)
		],
		apis,
		...(flowExtra ? { flowExtra } : {}),
		missingNodes: missingNodes.map((n) => ({ label: n.label, reason: n.missing })),
		representativeMinute: rep,
		coverage: {
			note: '尾部分钟里各序列的数据覆盖率。SGM 采集缺口如实剔除，不补点。',
			tailMinutes: tail.length,
			withPageMetric: resourceSeries.length,
			withFullApi: chainSeries.length,
			completeApiMinutes: completeMinutes,
			noApiMinutes: noChainMinutes,
			lcpMinuteCoveragePct: round1(lcpCoverage * 100),
			boundaryPointsExcluded: boundaryForBuild,
			boundaryNote: 'SGM end_second 含端点，原数文件多带结束边界分钟（属窗口外），分析时已过滤，原数未动。'
		},
		consistency: {
			note:
				'①+② 只取 jump 页自身的 page_metric，应≈ 同一批尾部分钟的 costAvg 均值（load 事件口径），用于验证分段没有错位；' +
				'列表页软导航没有可比的 page_metric，不代入硬导航分段，相关成本留在残差。',
			sumResourceAndScript: round1(ownerResourceMs + ownerScriptMs),
			costAvg: costSeries.length ? round1(mean(costSeries)) : null,
			driftPct: costSeries.length
				? round1((Math.abs(ownerResourceMs + ownerScriptMs - mean(costSeries)) / mean(costSeries)) * 100)
				: null,
			weightedTailMeanMs: weightedTailMean ? round1(weightedTailMean) : null,
			weightedNote: '按分钟样本量加权的尾部均值，仅作对照；轴用的是每分钟等权的值。'
		},
		...(pageStageNotes.length ? { pageStages: pageStageNotes } : {}),
		...(sources.length > 1 ? { sources: perSource } : {})
	};
}

function main() {
	const built = PAGES.map((page) =>
		buildBreakdown({
			key: page.key,
			label: page.label,
			url: page.url,
			sources: [{ key: page.key, label: page.label, url: page.url }],
			thresholdMode: 'own',
			scope:
				page.key === 'jump'
					? `${page.label} ${page.url}（jump URL 的 LCP 样本；LCP 元素落列表页，接口链补至 replace 后列表运行期请求）`
					: `${page.label} ${page.url}（硬加载；仅作参考，不参与中间页主图）`
		})
	);

	const primary = built.find((p) => p.key === 'jump');
	if (!primary || primary.skipped) throw new Error(`中间页主链路无数据：${primary?.skipped || 'missing'}`);
	const pages = built.filter((p) => !p.skipped);
	const invalidPages = built.filter((p) => p.invalid);
	const otherSkipped = built.filter((p) => p.skipped && !p.invalid);
	const out = {
		meta: {
			app: 'BTripHotel',
			range: `${fmtDate(START)} ~ ${fmtDate(END)} (UTC+8)`,
			caliberName: '尾部均值口径',
			builtBy: 'scripts/build-hotel-first-screen.cjs',
			builtAt: new Date().toISOString().slice(0, 10),
			minuteSource: 'src/data/hotel/sgm/first-screen/minute（2.5h 窗口 duration=60，真分钟桶，逐窗口重查验证）',
			summarySource: 'src/data/hotel/sgm/first-screen/vitals-summary-<page>（SGM 样本级 TP95）',
			chartPage: 'jump-flow',
			chartNote:
				'页面只画「中间页进入列表」主链路：样本来自 jump URL 的 LCP，不使用列表硬导航 LCP 样本，也不与 /list 合并；接口链补至 replace 后列表运行期请求。列表硬导航页面仅保留在 pages / invalidPages 里备查。',
			notCaptured: [
				{
					key: 'detail',
					label: '详情',
					reason: 'vitals 只按精确 URL 采集，/whotel/detail/:id 带路径参数且多为 SPA 软导航，SGM 无路由级 LCP 序列，无法按分钟筛尾部'
				}
			],
			invalidCaliber: invalidPages.map((p) => ({
				key: p.key,
				label: p.label,
				reason: p.skipped
			})),
			skipRule: '残差为负说明 page_metric 的段间重叠 / 接口链晚于 LCP，减法口径不成立；该页仍留在 invalidPages 并照常出条（只画前三段实测），页面上注明残差为负，不按 0 处理。'
		},
		primary,
		pages,
		invalidPages
	};
	fs.writeFileSync(OUT, JSON.stringify(out, null, '\t') + '\n');

	console.log(`✓ ${path.relative(ROOT, OUT)}`);
	const c = primary;
	if (c.skipped) {
		console.log(`  - 中间页主链路无数据：${c.skipped}`);
	} else {
		const h = c.headline;
		console.log(
			`  ${c.label} 自身 TP95 ${h.tp95ThresholdMs}ms → 尾部分钟 ${h.tailMinutes}/${h.lcpMinutes} → 尾部均值 ${h.tailMeanMs}ms`
		);
		for (const s of c.segments) console.log(`      ${s.label.padEnd(18)} ${String(s.ms).padStart(8)}ms ${String(s.pct).padStart(5)}%`);
		if (c.meta.warnings.length) for (const w of c.meta.warnings) console.log(`      ⚠ ${w}`);
	}
	// 其余页面数据仍派生，便于复核；页面不再渲染
	for (const p of built) {
		if (p.skipped) {
			console.log(`  · ${p.label} 残差为负（数据保留，页面不渲染）：${p.skipped}`);
			continue;
		}
		const h = p.headline;
		console.log(
			`  · ${p.label.padEnd(4)} TP95 ${String(h.tp95ThresholdMs).padStart(6)}ms → 尾部分钟 ${String(h.tailMinutes).padStart(4)}/${h.lcpMinutes} → 尾部均值 ${String(h.tailMeanMs).padStart(7)}ms`
		);
	}
	if (otherSkipped.length) for (const p of otherSkipped) console.log(`  · ${p.label} 无数据：${p.skipped}`);
	if (boundaryExcluded) console.log(`  边界点已剔除 ${boundaryExcluded} 个（窗口外）`);
}

main();
