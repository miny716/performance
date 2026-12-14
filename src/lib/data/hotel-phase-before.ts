// 10.12–10.18 四段。
// 页面：page_metric 没有分位字段。每个有分段样本的分钟是一个样本，样本值是该分钟均值，权重是加载次数。
// P95 = 按值从小到大累加权重，第一次达到 95% 的那个分钟。costAvg 为 0 的分钟视为没有分段样本，不计入。
// 接口：api_metric 分钟桶没有 tp95，用该分钟 tp99。窗口值是分钟 tp99 按调用次数加权后的 P99。
// 链路按聚合接口合入之前的代码：首页进列表只计打开列表前等待的接口，再加上列表上的差标和搜索。

import { CHAIN_NODES, type ApiChainNode } from './hotel-api-chain';
import { PERF_WINDOW_LABEL } from './hotel-perf-window';
import type { PhaseApi, PhaseCard } from './hotel-phase-p95';

import pageHome from '../../data/hotel/perf/minute-20261012-20261018/page-home.json';
import pageJump from '../../data/hotel/perf/minute-20261012-20261018/page-jump.json';
import pageList from '../../data/hotel/perf/minute-20261012-20261018/page-list.json';
import pageDetail from '../../data/hotel/perf/minute-20261012-20261018/page-detail.json';
import pageOrder from '../../data/hotel/perf/minute-20261012-20261018/page-order.json';

import apiUser from '../../data/hotel/perf/minute-20261012-20261018/api-getCurrentUser.json';
import apiCompany from '../../data/hotel/perf/minute-20261012-20261018/api-findCompanyById.json';
import apiApply from '../../data/hotel/perf/minute-20261012-20261018/api-getApplyConfig.json';
import apiRequisition from '../../data/hotel/perf/minute-20261012-20261018/api-findByTravelTypeAndUserId.json';
import apiWhite from '../../data/hotel/perf/minute-20261012-20261018/api-getWhiteUserIdList.json';
import apiSecretary from '../../data/hotel/perf/minute-20261012-20261018/api-findUserInfoByNew.json';
import apiRank from '../../data/hotel/perf/minute-20261012-20261018/api-findRankApprove.json';
import apiCanPay from '../../data/hotel/perf/minute-20261012-20261018/api-canPay.json';
import apiStandard from '../../data/hotel/perf/minute-20261012-20261018/api-listByCityCodeWithSceneCascading.json';
import apiStandardV1 from '../../data/hotel/perf/minute-20261012-20261018/api-listByCityCodeWithScene.json';
import apiChannel from '../../data/hotel/perf/minute-20261012-20261018/api-getByChannelId.json';
import apiStatus from '../../data/hotel/perf/minute-20261012-20261018/api-status.json';
import apiSex from '../../data/hotel/perf/minute-20261012-20261018/api-getHotelSexControlConfig.json';
import apiRankUser from '../../data/hotel/perf/minute-20261012-20261018/api-findByIdsIsRank.json';

import apiSearch from '../../data/hotel/sgm/hotelSearch-tp99-minute-20261012-20261018.json';
import apiDetail from '../../data/hotel/sgm/hotelDetail-tp99-minute-20261012-20261018.json';
import apiRate from '../../data/hotel/sgm/hotelRatePlans-tp99-minute-20261012-20261018.json';
import apiAmount from '../../data/hotel/sgm/calculateAmount-tp99-minute-20261012-20261018.json';
import apiCheck from '../../data/hotel/sgm/checkOrderInfo-tp99-minute-20261012-20261018.json';
import apiPayType from '../../data/hotel/sgm/getPayTypeList-tp99-minute-20261012-20261018.json';
import apiValidate from '../../data/hotel/sgm/validateOrder-tp99-minute-20261012-20261018.json';

export const PHASE_BEFORE_LABEL = PERF_WINDOW_LABEL;

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const DISPLAY: Record<string, string> = {
	getCurrentUser: '当前用户',
	findCompanyById: '企业信息',
	getApplyConfig: '申请配置',
	findByTravelTypeAndUserId: '申请单',
	getWhiteUserIdList: '白名单',
	findUserInfoByNew: '差旅秘书',
	findRankApprove: '逢单必审',
	'hotel/search': '酒店搜索',
	'hotel/detail': '酒店详情',
	hotelRatePlans: '报价',
	getByChannelId: '渠道配置',
	calculateAmount: '算价',
	checkOrderInfo: '校验订单',
	getPayTypeList: '支付方式',
	validateOrder: '验价',
	findByIdsIsRank: '职级'
};

interface PageBucket {
	time: number;
	total: number;
	dnsTimeAvg: number;
	connectTimeAvg: number;
	firstByteTimeAvg: number;
	resTimeAvg: number;
	domTimeAvg: number;
	fptTimeAvg: number;
	costAvg: number;
}
interface PageFile {
	meta: { key: string };
	data: PageBucket[];
}
interface ApiBucket {
	time: number;
	total: number;
	avg: number;
	tp99: number;
}
interface ApiFile {
	meta: { path: string | null };
	data: ApiBucket[];
}

function round(v: number | null): number | null {
	return v == null ? null : Math.round(v);
}

function weightedQuantile(samples: { value: number; weight: number }[], q: number): number | null {
	const rows = samples.filter((s) => s.weight > 0 && Number.isFinite(s.value));
	if (!rows.length) return null;
	rows.sort((a, b) => a.value - b.value || a.weight - b.weight);
	const total = rows.reduce((sum, s) => sum + s.weight, 0);
	const target = total * q;
	let acc = 0;
	for (const row of rows) {
		acc += row.weight;
		if (acc >= target) return row.value;
	}
	return rows[rows.length - 1].value;
}

function pageStats(file: PageFile): {
	loads: number;
	req: number | null;
	code: number | null;
	render: number | null;
} {
	const loaded = file.data.filter((b) => b.total > 0);
	const loads = loaded.reduce((sum, b) => sum + b.total, 0);
	const p95 = (pick: (b: PageBucket) => boolean, value: (b: PageBucket) => number) =>
		weightedQuantile(
			loaded.filter(pick).map((b) => ({ value: value(b), weight: b.total })),
			0.95
		);
	return {
		loads,
		req: p95(
			(b) => b.firstByteTimeAvg > 0 || b.resTimeAvg > 0,
			(b) => b.dnsTimeAvg + b.connectTimeAvg + b.firstByteTimeAvg + b.resTimeAvg
		),
		code: p95(
			(b) => b.domTimeAvg > 0,
			(b) => b.domTimeAvg
		),
		render: p95(
			(b) => b.costAvg > 0 && b.fptTimeAvg > 0,
			(b) => Math.max(b.costAvg - b.fptTimeAvg, 0)
		)
	};
}

function apiStats(file: ApiFile): { ms: number | null; calls: number } {
	const loaded = file.data.filter((b) => b.total > 0);
	const calls = loaded.reduce((sum, b) => sum + b.total, 0);
	const ms = weightedQuantile(
		loaded.filter((b) => b.tp99 > 0).map((b) => ({ value: b.tp99, weight: b.total })),
		0.99
	);
	return { ms, calls };
}

const PAGE_STATS = new Map(
	([pageHome, pageJump, pageList, pageDetail, pageOrder] as PageFile[]).map((file) => [
		file.meta.key,
		pageStats(file)
	])
);

const API_STATS = new Map(
	(
		[
			apiUser,
			apiCompany,
			apiApply,
			apiRequisition,
			apiWhite,
			apiSecretary,
			apiRank,
			apiCanPay,
			apiStandard,
			apiStandardV1,
			apiChannel,
			apiStatus,
			apiSex,
			apiRankUser,
			apiSearch,
			apiDetail,
			apiRate,
			apiAmount,
			apiCheck,
			apiPayType,
			apiValidate
		] as ApiFile[]
	).map((file) => [file.meta.path, apiStats(file)])
);

function timingOf(suffix: string | null): { ms: number | null; calls: number } | null {
	if (!suffix) return null;
	for (const [path, stat] of API_STATS) {
		if (path === suffix || path?.endsWith('/' + suffix)) return stat;
	}
	return null;
}

function resolve(nodes: ApiChainNode[]): { apis: PhaseApi[]; api: number | null; incomplete: boolean } {
	const apis: PhaseApi[] = nodes.map((node, index) => {
		const stat = timingOf(node.suffix);
		return {
			letter: LETTERS[index] ?? String(index + 1),
			label: DISPLAY[node.label] ?? node.label,
			ms: round(stat?.ms ?? null),
			calls: stat ? stat.calls : null,
			group: node.group,
			offPath: false
		};
	});
	const groups = [...new Set(apis.map((api) => api.group))].sort((a, b) => a - b);
	let cost = 0;
	let incomplete = false;
	for (const group of groups) {
		const members = apis.filter((api) => api.group === group);
		const known = members.filter((api) => api.ms != null).map((api) => api.ms as number);
		if (!known.length || known.length < members.length) incomplete = true;
		if (known.length) cost += Math.max(...known);
	}
	return { apis, api: apis.length ? cost : null, incomplete };
}

function loadsLabel(n: number): string {
	return n > 0 ? `页面请求 ${n.toLocaleString('zh-CN')}` : '无加载样本';
}

function card(
	key: string,
	icon: string,
	title: string,
	path: string,
	pageKey: string,
	chainKey: string,
	note: string
): PhaseCard {
	const page = PAGE_STATS.get(pageKey);
	const chain = resolve(CHAIN_NODES[chainKey].nodes);
	return {
		key,
		icon,
		title,
		path,
		loadsLabel: loadsLabel(page?.loads ?? 0),
		req: round(page?.req ?? null),
		code: round(page?.code ?? null),
		api: chain.api,
		render: round(page?.render ?? null),
		apis: chain.apis,
		sideApis: [],
		note,
		incomplete: chain.incomplete || page == null
	};
}

const home = card(
	'home',
	'🏨',
	'酒店独立首页',
	'/whotel',
	'home',
	'home',
	'可用场景没有样本，接口段偏小。'
);
const detail = card(
	'detail',
	'🛎️',
	'酒店详情页',
	'/whotel/detail',
	'detail',
	'detailAll',
	''
);
const order = card(
	'order',
	'✅',
	'酒店下单页',
	'/whotel/order',
	'order',
	'order',
	'成本中心初始化拆成多个接口，没有单独耗时。'
);

function sum(a: number | null, b: number | null): number | null {
	if (a == null || b == null) return null;
	return a + b;
}

// 聚合前：跳转页等完用户、企业、申请配置、申请单就去列表。
// 可用场景和差标在打开列表之后才发，不挡这次进入。
// 列表上没有差标缓存才等差标，然后搜索。每页条数读本地缓存，配置请求不挡搜索。
const ENTER_LIST_NODES: ApiChainNode[] = [
	{ group: 0, label: 'getCurrentUser', suffix: 'csc/basics/user/getCurrentUser' },
	{ group: 1, label: 'findCompanyById', suffix: 'csc/basics/company/findCompanyById' },
	{ group: 1, label: 'getApplyConfig', suffix: 'csc/companyConfig/getApplyConfig' },
	{ group: 1, label: 'findByTravelTypeAndUserId', suffix: 'csc/basics/applicationForm/findByTravelTypeAndUserId' },
	{ group: 2, label: '差标', suffix: 'csc/criteria/hotel/listByCityCodeWithSceneCascading' },
	{ group: 3, label: 'hotel/search', suffix: 'hotel/search' }
];

const jumpPage = PAGE_STATS.get('jump');
const listPage = PAGE_STATS.get('list');
const enterChain = resolve(ENTER_LIST_NODES);

const jumpList: PhaseCard = {
	key: 'jump-list',
	icon: '🧭',
	title: '首页进列表',
	path: '/whotel → /whotel/list',
	loadsLabel: `首页进入 ${(jumpPage?.loads ?? 0).toLocaleString('zh-CN')} · 列表 ${(listPage?.loads ?? 0).toLocaleString('zh-CN')}`,
	req: sum(round(jumpPage?.req ?? null), round(listPage?.req ?? null)),
	code: sum(round(jumpPage?.code ?? null), round(listPage?.code ?? null)),
	api: enterChain.api,
	render: sum(round(jumpPage?.render ?? null), round(listPage?.render ?? null)),
	apis: enterChain.apis,
	sideApis: [
		{
			letter: LETTERS[ENTER_LIST_NODES.length] ?? 'G',
			label: '每页条数',
			ms: null,
			calls: null,
			group: 4,
			offPath: true
		}
	],
	note: '没有差标缓存时，先取差标再搜索。每页条数用上次缓存，这次不等配置。搜索的 P99 含翻页。',
	incomplete: enterChain.incomplete || jumpPage == null || listPage == null
};

export const PHASE_BEFORE_CARDS: PhaseCard[] = [home, jumpList, detail, order];

export const PHASE_BEFORE_FOOT =
	'页面四段是有样本的分钟耗时按加载次数加权后的 P95，分段为 0 的分钟不算样本。接口没有 P95，用各分钟 P99 按调用次数加权后的 P99。合计是四段相加，用来看占比，不是用户一次等待的总时长。没有样本的不补 0。';
