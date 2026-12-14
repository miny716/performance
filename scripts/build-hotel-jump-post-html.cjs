#!/usr/bin/env node
/**
 * 中间页 /whotel/jump「HTML 后阶段」派生分析。
 *
 * 输入全部是仓内已验证原数：
 *   - page_metric 真分钟桶：src/data/hotel/sgm/first-screen/minute/page-jump-minute-20261116-20261122.json
 *   - vitals 真分钟桶：src/data/hotel/sgm/first-screen/minute/vitals-jump-minute-20261116-20261122.json
 *   - vitals summary 7 天：src/data/hotel/sgm/first-screen/vitals-summary-jump-20261116-20261122.json
 *   - 单用户现场 waterfall：src/data/hotel/perf/jump-lcp-waterfall-*.json
 *
 * 只做派生聚合，不补点、不改写原数。page_metric 各字段是独立均值，资源与 DOM 可能重叠，
 * 输出里不会把 ready/res/dom 相加成串行瀑布。
 *
 * 用法：node scripts/build-hotel-jump-post-html.cjs
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'src/data/hotel/perf/jump-post-html-20261116-20261122.json');
const PAGE_FILE = path.join(ROOT, 'src/data/hotel/sgm/first-screen/minute/page-jump-minute-20261116-20261122.json');
const VITALS_FILE = path.join(ROOT, 'src/data/hotel/sgm/first-screen/minute/vitals-jump-minute-20261116-20261122.json');
const SUMMARY_FILE = path.join(ROOT, 'src/data/hotel/sgm/first-screen/vitals-summary-jump-20261116-20261122.json');
const WATERFALL_FILES = [
	path.join(ROOT, 'src/data/hotel/perf/jump-lcp-waterfall-20261121-232002.json'),
	path.join(ROOT, 'src/data/hotel/perf/jump-lcp-waterfall-20261122-151139.json'),
	path.join(ROOT, 'src/data/hotel/perf/jump-lcp-waterfall-20261122-231053.json')
];

const RANGE_LABEL = '2026-11-16 ~ 2026-11-22';
const TZ = 8 * 3600e3;
const START_MS = Date.UTC(2026, 10, 15, 16, 0, 0); // 2026-11-16 00:00 CST
const END_MS = Date.UTC(2026, 10, 22, 16, 0, 0); // 2026-11-23 00:00 CST

const PAGE_FIELDS = [
	'readyTimeAvg',
	'resTimeAvg',
	'domTimeAvg',
	'fptTimeAvg',
	'costAvg',
	'firstByteTimeAvg',
	'ttfbTimeAvg'
];
const ZERO_MEANINGFUL = new Set(['dnsTimeAvg', 'connectTimeAvg', 'transTimeAvg']);

function readJson(file, label) {
	if (!fs.existsSync(file)) throw new Error(`${label} 不存在：${path.relative(ROOT, file)}`);
	return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function localDay(ms) {
	return new Date(ms + TZ).toISOString().slice(0, 10);
}

function round(v, digits = 1) {
	if (v == null || !Number.isFinite(v)) return null;
	const p = 10 ** digits;
	return Math.round(v * p) / p;
}

function weightedMean(rows) {
	const use = rows.filter((r) => Number.isFinite(r.value) && r.weight > 0);
	const weight = use.reduce((sum, r) => sum + r.weight, 0);
	return weight ? use.reduce((sum, r) => sum + r.value * r.weight, 0) / weight : null;
}

function weightedP95(rows) {
	const use = rows
		.filter((r) => Number.isFinite(r.value) && r.weight > 0)
		.sort((a, b) => a.value - b.value || a.weight - b.weight);
	const weight = use.reduce((sum, r) => sum + r.weight, 0);
	if (!weight) return null;
	const target = weight * 0.95;
	let acc = 0;
	for (const row of use) {
		acc += row.weight;
		if (acc >= target) return row.value;
	}
	return use[use.length - 1].value;
}

function mean(values) {
	const use = values.filter((v) => Number.isFinite(v) && v > 0);
	return use.length ? use.reduce((sum, v) => sum + v, 0) / use.length : null;
}

function pageMetricRows(buckets, field) {
	return buckets
		.filter((b) => ZERO_MEANINGFUL.has(field) || (b[field] || 0) > 0)
		.map((b) => ({ value: b[field] || 0, weight: b.total || 0 }));
}

function pageStats(buckets) {
	const active = buckets.filter((b) => b.total > 0);
	const loads = active.reduce((sum, b) => sum + b.total, 0);
	const out = {
		loads,
		minutes: buckets.length,
		activeMinutes: active.length
	};

	for (const field of PAGE_FIELDS) {
		const rows = pageMetricRows(active, field);
		out[field] = {
			mean: round(weightedMean(rows)),
			p95: round(weightedP95(rows)),
			weight: rows.reduce((sum, r) => sum + r.weight, 0)
		};
	}
	const transRows = pageMetricRows(active, 'transTimeAvg');
	out.transTimeAvg = {
		mean: round(weightedMean(transRows)),
		p95: round(weightedP95(transRows)),
		weight: transRows.reduce((sum, r) => sum + r.weight, 0)
	};
	const htmlRows = active
		.filter((b) => (b.firstByteTimeAvg || 0) > 0 || (b.transTimeAvg || 0) > 0)
		.map((b) => ({ value: (b.firstByteTimeAvg || 0) + (b.transTimeAvg || 0), weight: b.total || 0 }));
	out.htmlRequest = {
		mean: round(weightedMean(htmlRows)),
		p95: round(weightedP95(htmlRows)),
		weight: htmlRows.reduce((sum, r) => sum + r.weight, 0)
	};
	return out;
}

function vitalMean(buckets, field) {
	return mean(buckets.map((b) => b[field]));
}

function vitalStats(buckets) {
	const out = {};
	for (const field of ['lcp', 'tti', 'tbt', 'fcp', 'ttfb']) {
		out[field] = round(vitalMean(buckets, field));
	}
	out.minutes = buckets.filter((b) => (b.lcp || 0) > 0 || (b.tti || 0) > 0 || (b.tbt || 0) > 0).length;
	return out;
}

function groupedByDay(items, timeField) {
	const map = new Map();
	for (const item of items) {
		const time = item[timeField];
		if (time < START_MS || time >= END_MS) continue;
		const day = localDay(time);
		if (!map.has(day)) map.set(day, []);
		map.get(day).push(item);
	}
	return map;
}

function summaryOf(raw) {
	const d = raw.data || {};
	const tp = (key) => d[`${key}TP`]?.TP95 ?? null;
	return {
		lcpTP95: round(tp('lcp')),
		ttiTP95: round(tp('tti')),
		tbtTP95: round(tp('tbt')),
		fcpTP95: round(tp('fcp')),
		ttfbTP95: round(tp('ttfb')),
		lcpMean: round(d.lcp),
		ttiMean: round(d.tti),
		tbtMean: round(d.tbt),
		fcpMean: round(d.fcp),
		ttfbMean: round(d.ttfb),
		lcpTotal: d.lcpTotal ?? null,
		ttiTotal: d.ttiTotal ?? null,
		tbtTotal: d.tbtTotal ?? null
	};
}

function sampleOf(raw, index) {
	const meta = raw.meta || {};
	const nav = new Map((raw.navigation || []).map((n) => [n.key, { ...n, ms: Math.max(0, (n.end || 0) - (n.start || 0)) }]));
	const top = [...(raw.resources || [])].sort((a, b) => (b.cost || 0) - (a.cost || 0)).slice(0, 8);
	const phases = raw.phases4 || [];
	const detail = raw.phases4Detail || [];
	return {
		id: `${meta.date || 'unknown'}-${String(meta.time || index).replace(/:/g, '')}`,
		date: meta.date || null,
		time: meta.time || null,
		lcp: round(meta.lcp),
		fcp: round(meta.fcp),
		ttfb: round(meta.ttfb),
		loadEnd: round(meta.loadEnd),
		navType: meta.navType || null,
		navigation: ['ttfb', 'dom', 'subres', 'load'].map((key) => {
			const n = nav.get(key);
			return n ? { key, label: n.label, start: n.start, end: n.end, ms: n.ms } : null;
		}).filter(Boolean),
		phases4: phases.map((p) => ({ key: p.key, label: p.label, ms: round(p.ms), share: round(p.share) })),
		phases4Detail: detail.map((p) => ({ label: p.label, ms: round(p.ms) })),
		topResources: top.map((r) => ({
			kind: r.kind,
			type: r.type,
			name: r.name,
			start: round(r.start),
			end: round(r.end),
			cost: round(r.cost),
			size: r.size || 0,
			status: r.status ?? null
		}))
	};
}

function resourceAggregate(samples) {
	const map = new Map();
	for (const sample of samples) {
		const seen = new Set();
		for (const r of sample.topResources) {
			const key = `${r.kind}|${r.type}|${r.name}`;
			if (!map.has(key)) {
				map.set(key, {
					kind: r.kind,
					type: r.type,
					name: r.name,
					sampleCount: 0,
					requests: 0,
					costs: [],
					starts: [],
					totalBytes: 0,
					byteRecords: 0
				});
			}
			const item = map.get(key);
			item.requests++;
			item.costs.push(r.cost || 0);
			item.starts.push(r.start || 0);
			if ((r.size || 0) > 0) {
				item.totalBytes += r.size;
				item.byteRecords++;
			}
			if (!seen.has(key)) {
				seen.add(key);
				item.sampleCount++;
			}
		}
	}
	return [...map.values()]
		.map((r) => ({
			kind: r.kind,
			type: r.type,
			name: r.name,
			sampleCount: r.sampleCount,
			requests: r.requests,
			avgCost: round(mean(r.costs)),
			maxCost: round(r.costs.length ? Math.max(...r.costs) : null),
			avgStart: round(mean(r.starts)),
			totalBytes: r.byteRecords ? r.totalBytes : null
		}))
		.sort((a, b) => (b.maxCost || 0) - (a.maxCost || 0) || (b.avgCost || 0) - (a.avgCost || 0));
}

function typeAggregate(samples) {
	const map = new Map();
	for (const sample of samples) {
		for (const r of sample.topResources) {
			const key = `${r.kind}|${r.type}`;
			if (!map.has(key)) map.set(key, { kind: r.kind, type: r.type, requests: 0, costs: [], bytes: 0 });
			const item = map.get(key);
			item.requests++;
			item.costs.push(r.cost || 0);
			item.bytes += r.size || 0;
		}
	}
	return [...map.values()].map((r) => ({
		kind: r.kind,
		type: r.type,
		requests: r.requests,
		avgCost: round(mean(r.costs)),
		maxCost: round(r.costs.length ? Math.max(...r.costs) : null),
		bytes: r.bytes || null
	}));
}

const pageRaw = readJson(PAGE_FILE, 'page_metric');
const vitalsRaw = readJson(VITALS_FILE, 'vitals_metric');
const summaryRaw = readJson(SUMMARY_FILE, 'vitals summary');
const pageData = Array.isArray(pageRaw.data) ? pageRaw.data : [];
const vitalsData = Array.isArray(vitalsRaw.data) ? vitalsRaw.data : [];
if (!pageData.length || !vitalsData.length) throw new Error('page_metric / vitals 分钟数据为空或格式不正确');

const pageByDay = groupedByDay(pageData, 'time');
const vitalsByDay = groupedByDay(vitalsData, 'logTime');
const days = [...new Set([...pageByDay.keys(), ...vitalsByDay.keys()])].sort();

const daily = days.map((day) => {
	const page = pageStats(pageByDay.get(day) || []);
	const vitals = vitalStats(vitalsByDay.get(day) || []);
	return {
		day,
		loads: page.loads,
		pageMinutes: page.activeMinutes,
		htmlRequest: page.htmlRequest.mean,
		htmlRequestP95: page.htmlRequest.p95,
		ready: page.readyTimeAvg.mean,
		readyP95: page.readyTimeAvg.p95,
		res: page.resTimeAvg.mean,
		resP95: page.resTimeAvg.p95,
		dom: page.domTimeAvg.mean,
		domP95: page.domTimeAvg.p95,
		fpt: page.fptTimeAvg.mean,
		fptP95: page.fptTimeAvg.p95,
		cost: page.costAvg.mean,
		costP95: page.costAvg.p95,
		lcp: vitals.lcp,
		tti: vitals.tti,
		tbt: vitals.tbt,
		fcp: vitals.fcp,
		ttfb: vitals.ttfb,
		vitalsMinutes: vitals.minutes
	};
});

const allPage = pageStats(pageData.filter((b) => b.time >= START_MS && b.time < END_MS));
const allVitals = vitalStats(vitalsData.filter((b) => b.logTime >= START_MS && b.logTime < END_MS));
const summary = summaryOf(summaryRaw);

const waterfallSamples = WATERFALL_FILES.map((file, i) => sampleOf(readJson(file, 'waterfall'), i));
const resourceTop = resourceAggregate(waterfallSamples).slice(0, 16);
const resourceTypes = typeAggregate(waterfallSamples).sort((a, b) => (b.maxCost || 0) - (a.maxCost || 0));

const out = {
	meta: {
		label: '中间页 /whotel/jump · HTML 后阶段分析',
		url: 'https://trip.jd.com/whotel/jump',
		app: 'BTripHotel',
		range: RANGE_LABEL,
		timezone: 'UTC+8',
		builtBy: 'scripts/build-hotel-jump-post-html.cjs',
		builtAt: new Date().toISOString(),
		caliber: {
			page: 'page_metric 真分钟桶；按分钟 total 加权。ready/res/dom/fpt/cost 是各自独立均值，资源与 DOM 可能重叠，不能相加成串行瀑布。p95 是分钟均值的加权 P95，不是请求级 P95。',
			htmlRequest: 'HTML 文档网络耗时 = firstByteTimeAvg + transTimeAvg；来自 page_metric 分钟均值，不是单次请求。',
			vitals: 'vitals 分钟桶；每日均值对有数据的分钟等权。summary 的 TP95 是 7 天样本级分位，与 page_metric 不是同一批样本，不能与 page_metric 的均值直接相减当作单次耗时。',
			waterfall: '3 个单用户现场 waterfall，仅代表这 3 次加载；不能外推为全量资源分布。'
		},
		limits: [
			'SGM page_metric 只有平均值，没有 ready/res/dom 的请求级 P95。',
			'page_metric 段间在浏览器里并行，资源加载与 DOM 解析可能重叠。',
			'SGM 不提供单条长任务明细；TBT 是长任务总阻塞时间的近似，函数级归因需要 Performance trace。',
			'3 个 waterfall 是单用户样本，不是全量资源排行；全量资源归因需继续抽样 log type=5。'
		],
		sources: {
			page: {
				file: path.relative(ROOT, PAGE_FILE),
				caliber: pageRaw.meta?.caliber || null,
				dataIntegrity: pageRaw.meta?.dataIntegrity || null
			},
			vitals: {
				file: path.relative(ROOT, VITALS_FILE),
				caliber: vitalsRaw.meta?.caliber || null,
				dataIntegrity: vitalsRaw.meta?.dataIntegrity || null
			},
			summary: {
				file: path.relative(ROOT, SUMMARY_FILE),
				fetchedAt: summaryRaw.meta?.fetchedAt || null,
				fetchVersion: summaryRaw.meta?.fetchVersion || null
			},
			waterfalls: WATERFALL_FILES.map((f) => path.relative(ROOT, f))
		}
	},
	overall: {
		loads: allPage.loads,
		pageMinutes: allPage.activeMinutes,
		vitalsMinutes: allVitals.minutes,
		htmlRequest: allPage.htmlRequest.mean,
		htmlRequestP95: allPage.htmlRequest.p95,
		ready: allPage.readyTimeAvg.mean,
		readyP95: allPage.readyTimeAvg.p95,
		res: allPage.resTimeAvg.mean,
		resP95: allPage.resTimeAvg.p95,
		dom: allPage.domTimeAvg.mean,
		domP95: allPage.domTimeAvg.p95,
		fpt: allPage.fptTimeAvg.mean,
		fptP95: allPage.fptTimeAvg.p95,
		cost: allPage.costAvg.mean,
		costP95: allPage.costAvg.p95,
		ttfb: allPage.ttfbTimeAvg.mean,
		lcp: allVitals.lcp,
		tti: allVitals.tti,
		tbt: allVitals.tbt,
		fcp: allVitals.fcp,
		vitalsTtfb: allVitals.ttfb,
		summary
	},
	daily,
	resourceTop,
	resourceTypes,
	waterfallSamples
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
console.log(`✓ ${path.relative(ROOT, OUT)}`);
console.log(`  日数 ${daily.length}，加载 ${out.overall.loads}，页面分钟 ${out.overall.pageMinutes}，vitals 分钟 ${out.overall.vitalsMinutes}`);
console.log(`  7日加权：HTML请求 ${out.overall.htmlRequest}ms，ready ${out.overall.ready}ms，资源 ${out.overall.res}ms，DOM ${out.overall.dom}ms，onLoad ${out.overall.cost}ms`);
console.log(`  summary TP95：LCP ${summary.lcpTP95}ms，TTI ${summary.ttiTP95}ms，TBT ${summary.tbtTP95}ms`);
console.log(`  资源样本 ${waterfallSamples.length}，Top 资源 ${resourceTop.length}`);
