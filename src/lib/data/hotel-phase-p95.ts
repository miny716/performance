// 四段链路的单个统计值：2026-10-30 00:00–16:00 真分钟桶。
// 每个有流量的分钟是一个样本，样本值是该分钟均值，权重是该分钟次数。
// P95 = 按值从小到大累加权重，第一次达到总权重 95% 的那个分钟。
// 这是分钟均值的加权 P95，不是请求级 TP95：page_metric 没有分位字段，
// api_metric 分钟桶没有 tp95，不用 tp90/tp99 去冒充。

import pageHome from '../../data/hotel/perf/minute-20261030/page-home.json';
import pageJump from '../../data/hotel/perf/minute-20261030/page-jump.json';
import pageList from '../../data/hotel/perf/minute-20261030/page-list.json';
import pageDetail from '../../data/hotel/perf/minute-20261030/page-detail.json';
import pageOrder from '../../data/hotel/perf/minute-20261030/page-order.json';

import apiInit from '../../data/hotel/perf/minute-20261030/api-getInitInfo.json';
import apiRequisition from '../../data/hotel/perf/minute-20261030/api-findByTravelTypeAndUserId.json';
import apiRank from '../../data/hotel/perf/minute-20261030/api-findRankApprove.json';
import apiScene from '../../data/hotel/perf/minute-20261030/api-availableSceneByCityAndUser.json';
import apiStandard from '../../data/hotel/perf/minute-20261030/api-listByCityCodeWithSceneCascading.json';
import apiSearch from '../../data/hotel/perf/minute-20261030/api-search.json';
import apiDetail from '../../data/hotel/perf/minute-20261030/api-detail.json';
import apiRate from '../../data/hotel/perf/minute-20261030/api-hotelRatePlans.json';
import apiChannel from '../../data/hotel/perf/minute-20261030/api-getByChannelId.json';
import apiAmount from '../../data/hotel/perf/minute-20261030/api-calculateAmount.json';
import apiCheck from '../../data/hotel/perf/minute-20261030/api-checkOrderInfo.json';
import apiPayType from '../../data/hotel/perf/minute-20261030/api-getPayTypeList.json';
import apiValidate from '../../data/hotel/perf/minute-20261030/api-validateOrder.json';
import apiUser from '../../data/hotel/perf/minute-20261030/api-getCurrentUser.json';
import apiStatus from '../../data/hotel/perf/minute-20261030/api-status.json';
import apiSex from '../../data/hotel/perf/minute-20261030/api-getHotelSexControlConfig.json';
import apiStandardV1 from '../../data/hotel/perf/minute-20261030/api-listByCityCodeWithScene.json';
import apiApply from '../../data/hotel/perf/minute-20261030/api-getApplyConfig.json';
import apiWhite from '../../data/hotel/perf/minute-20261030/api-getWhiteUserIdList.json';
import apiSecretary from '../../data/hotel/perf/minute-20261030/api-findUserInfoByNew.json';
import apiRankUser from '../../data/hotel/perf/minute-20261030/api-findByIdsIsRank.json';
import apiCanPay from '../../data/hotel/perf/minute-20261030/api-canPay.json';

export const PHASE_P95_LABEL = '2026-10-30 00:00–16:00';

export interface PageBucket {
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
export interface PageFile {
	meta: { key: string };
	data: PageBucket[];
}
export interface ApiBucket {
	time: number;
	total: number;
	avg: number;
}
export interface ApiFile {
	meta: { path: string | null };
	data: ApiBucket[];
}

export interface PhaseApi {
	letter: string;
	label: string;
	ms: number | null;
	calls: number | null;
	group: number;
	/** 与关键路径并行，但不挡后续步骤，不进接口段。 */
	offPath: boolean;
}

export interface PhaseCard {
	key: string;
	icon: string;
	title: string;
	path: string;
	loadsLabel: string;
	req: number | null;
	code: number | null;
	api: number | null;
	render: number | null;
	apis: PhaseApi[];
	sideApis: PhaseApi[];
	/** 聚合图的第二页接口。 */
	extraTitle?: string;
	extraApis?: PhaseApi[];
	extraSide?: PhaseApi[];
	note: string;
	incomplete: boolean;
}

export interface NodeDef {
	label: string;
	suffix: string | null;
	group: number;
	offPath?: boolean;
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function weightedP95(samples: { value: number; weight: number }[]): number | null {
	const rows = samples.filter((s) => s.weight > 0 && Number.isFinite(s.value));
	if (!rows.length) return null;
	rows.sort((a, b) => a.value - b.value || a.weight - b.weight);
	const total = rows.reduce((sum, s) => sum + s.weight, 0);
	const target = total * 0.95;
	let acc = 0;
	for (const row of rows) {
		acc += row.weight;
		if (acc >= target) return row.value;
	}
	return rows[rows.length - 1].value;
}

function pageStats(file: PageFile): { loads: number; req: number | null; code: number | null; render: number | null } {
	const samples = file.data.filter((b) => b.total > 0);
	const loads = samples.reduce((sum, b) => sum + b.total, 0);
	const p95 = (value: (b: PageBucket) => number) =>
		weightedP95(samples.map((b) => ({ value: value(b), weight: b.total })));
	return {
		loads,
		req: p95((b) => b.dnsTimeAvg + b.connectTimeAvg + b.firstByteTimeAvg + b.resTimeAvg),
		code: p95((b) => b.domTimeAvg),
		render: p95((b) => Math.max(b.costAvg - b.fptTimeAvg, 0))
	};
}

function apiStats(file: ApiFile): { ms: number | null; calls: number } {
	const samples = file.data.filter((b) => b.total > 0 && Number.isFinite(b.avg));
	const calls = samples.reduce((sum, b) => sum + b.total, 0);
	return {
		calls,
		ms: weightedP95(samples.map((b) => ({ value: b.avg, weight: b.total })))
	};
}

export const PAGE_FILES = [pageHome, pageJump, pageList, pageDetail, pageOrder] as PageFile[];

const PAGE_STATS = new Map(PAGE_FILES.map((file) => [file.meta.key, pageStats(file)]));

export const API_FILES = [
	apiInit,
	apiRequisition,
	apiRank,
	apiScene,
	apiStandard,
	apiSearch,
	apiDetail,
	apiRate,
	apiChannel,
	apiAmount,
	apiCheck,
	apiPayType,
	apiValidate,
	apiUser,
	apiStatus,
	apiSex,
	apiStandardV1,
	apiApply,
	apiWhite,
	apiSecretary,
	apiRankUser,
	apiCanPay
] as ApiFile[];

const API_STATS = new Map(API_FILES.map((file) => [file.meta.path, apiStats(file)]));

function round(v: number | null): number | null {
	return v == null ? null : Math.round(v);
}

function resolve(nodes: NodeDef[]): { apis: PhaseApi[]; sideApis: PhaseApi[]; api: number | null; incomplete: boolean } {
	let letter = 0;
	const built = nodes.map((node) => {
		const stat = node.suffix ? API_STATS.get(node.suffix) : undefined;
		const item: PhaseApi = {
			letter: LETTERS[letter] ?? String(letter + 1),
			label: node.label,
			ms: node.suffix ? round(stat?.ms ?? null) : null,
			calls: node.suffix ? (stat?.calls ?? 0) : null,
			group: node.group,
			offPath: Boolean(node.offPath)
		};
		letter += 1;
		return item;
	});
	const apis = built.filter((n) => !n.offPath);
	const sideApis = built.filter((n) => n.offPath);
	const groups = [...new Set(apis.map((n) => n.group))].sort((a, b) => a - b);
	let cost = 0;
	let incomplete = false;
	for (const group of groups) {
		const members = apis.filter((n) => n.group === group);
		const known = members.filter((n) => n.ms != null).map((n) => n.ms as number);
		if (!known.length) {
			incomplete = true;
			continue;
		}
		if (known.length < members.length) incomplete = true;
		cost += Math.max(...known);
	}
	return { apis, sideApis, api: apis.length ? cost : null, incomplete };
}

function loadsLabel(n: number): string {
	return n > 0 ? `页面请求 ${n.toLocaleString('zh-CN')}` : '无加载样本';
}

const HOME_NODES: NodeDef[] = [
	{ group: 0, label: 'getInitInfo', suffix: 'csc/common/getInitInfo' },
	{ group: 1, label: '申请单', suffix: 'csc/basics/applicationForm/findByTravelTypeAndUserId' },
	{ group: 1, label: '逢单必审', suffix: 'csc/basics/rank/findRankApprove' },
	{ group: 2, label: 'canPay', suffix: 'csc/basics/company/new/canPay' },
	{ group: 3, label: '可用场景', suffix: 'csc/criteria/hotel/availableSceneByCityAndUser' },
	{ group: 4, label: '差标', suffix: 'csc/criteria/hotel/listByCityCodeWithSceneCascading' }
];

const JUMP_NODES: NodeDef[] = [
	{ group: 0, label: 'getInitInfo', suffix: 'csc/common/getInitInfo' },
	{ group: 1, label: '申请单', suffix: 'csc/basics/applicationForm/findByTravelTypeAndUserId' },
	{ group: 2, label: '逢单必审', suffix: 'csc/basics/rank/findRankApprove', offPath: true },
	{ group: 2, label: 'canPay', suffix: 'csc/basics/company/new/canPay', offPath: true }
];

const LIST_NODES: NodeDef[] = [
	{ group: 0, label: '差标', suffix: 'csc/criteria/hotel/listByCityCodeWithSceneCascading' },
	{ group: 1, label: '酒店搜索', suffix: 'hotel/search' },
	{ group: 2, label: 'getInitInfo', suffix: 'csc/common/getInitInfo', offPath: true },
	{ group: 2, label: '每页条数', suffix: null, offPath: true }
];

const DETAIL_NODES: NodeDef[] = [
	{ group: 0, label: '酒店详情', suffix: 'hotel/detail' },
	{ group: 0, label: '报价', suffix: 'hotel/hotelRatePlans' }
];

const ORDER_NODES: NodeDef[] = [
	{ group: 0, label: '渠道配置', suffix: 'csc/basics/channelConfig/getByChannelId' },
	{ group: 1, label: '成本中心初始化', suffix: null },
	{ group: 2, label: '算价', suffix: 'mallHotelOrderWeb/calculateAmount' },
	{ group: 3, label: '校验订单', suffix: 'mallHotelOrderWeb/checkOrderInfo' },
	{ group: 4, label: '支付方式', suffix: 'mallHotelOrderWeb/getPayTypeList' },
	{ group: 5, label: '验价', suffix: 'mallHotelOrderWeb/validateOrder' },
	{ group: 6, label: '当前用户', suffix: 'csc/basics/user/getCurrentUser' },
	{ group: 6, label: '会员状态', suffix: 'hotel/basics/platformAccountApply/status' },
	{ group: 6, label: '性别管控', suffix: 'csc/companyConfig/getHotelSexControlConfig' },
	{ group: 6, label: '差标 V1', suffix: 'csc/criteria/hotel/listByCityCodeWithScene' },
	{ group: 6, label: '申请配置', suffix: 'csc/companyConfig/getApplyConfig' },
	{ group: 6, label: '逢单必审', suffix: 'csc/basics/rank/findRankApprove' },
	{ group: 6, label: '白名单', suffix: 'csc/companyConfig/getWhiteUserIdList' },
	{ group: 6, label: '差旅秘书', suffix: 'csc/standard/secretaryRule/findUserInfoByNew' },
	{ group: 7, label: '职级', suffix: 'csc/basics/user/findByIdsIsRank' },
	{ group: 7, label: 'canPay', suffix: 'csc/basics/company/new/canPay' }
];

function card(
	key: string,
	icon: string,
	title: string,
	path: string,
	pageKey: string,
	nodes: NodeDef[],
	note: string
): PhaseCard {
	const page = PAGE_STATS.get(pageKey);
	const chain = resolve(nodes);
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
		sideApis: chain.sideApis,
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
	HOME_NODES,
	'可用场景、差标未采集。本窗口加载少，P95 易被慢分钟抬高。'
);
const jump = card(
	'jump',
	'↪️',
	'中间页',
	'/whotel/jump',
	'jump',
	JUMP_NODES,
	'逢单必审、canPay 不挡跳转。差标在跳转后才请求。'
);
const list = card(
	'list',
	'📋',
	'酒店列表页',
	'/whotel/list',
	'list',
	LIST_NODES,
	'差标未采集，接口段只剩搜索。getInitInfo 与每页条数都不挡搜索。每页条数这次读本地缓存，getConfig 只写入下次缓存，SGM 无耗时。'
);
const detail = card(
	'detail',
	'🛎️',
	'酒店详情页',
	'/whotel/detail',
	'detail',
	DETAIL_NODES,
	'详情与报价并行，取较大值。'
);
const order = card(
	'order',
	'✅',
	'酒店下单页',
	'/whotel/order',
	'order',
	ORDER_NODES,
	'同批接口取最大。成本中心初始化未采集。'
);

function sum(a: number | null, b: number | null): number | null {
	if (a == null || b == null) return null;
	return a + b;
}

const jumpList: PhaseCard = {
	key: 'jump-list',
	icon: '🧭',
	title: '首页进列表',
	path: '/whotel/jump → /whotel/list',
	loadsLabel: `中间页 ${(PAGE_STATS.get('jump')?.loads ?? 0).toLocaleString('zh-CN')} · 列表 ${(PAGE_STATS.get('list')?.loads ?? 0).toLocaleString('zh-CN')}`,
	req: sum(jump.req, list.req),
	code: sum(jump.code, list.code),
	api: sum(jump.api, list.api),
	render: sum(jump.render, list.render),
	apis: jump.apis,
	sideApis: jump.sideApis,
	extraTitle: '列表页',
	extraApis: list.apis,
	extraSide: list.sideApis,
	note: '微前端经中间页再进列表，四段分别相加。独立 H5 不经中间页。',
	incomplete: jump.incomplete || list.incomplete
};

/** 五页 + 首页进列表的聚合图。顺序即页面上的顺序。 */
export const PHASE_CARDS: PhaseCard[] = [home, jump, list, jumpList, detail, order];

export const PHASE_P95_FOOT =
	'分钟均值按次数加权的 P95，不是请求级 TP95。合计是四段相加，看占比，不是一次访问的墙上时间。未采集不补 0，* 表示接口段偏小。';
