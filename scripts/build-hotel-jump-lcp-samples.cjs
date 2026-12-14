#!/usr/bin/env node
/**
 * 把运营后台导出的逐条 LCP 样本 CSV 聚合成 /hotel-perf 展示用的统计 JSON。
 *
 * 输入 CSV 含 deviceId / userId / ip / sessionId 以及 url 里的 accessToken，
 * 因此这里只输出聚合结果：不写任何单条样本、设备标识、IP、URL 参数或明文 token。
 *
 * 口径：
 *  - 只收 name=LCP 且 simpleUrl 指向 /whotel/jump 的行；
 *  - 按 uniqueId 去重（同一 uniqueId 只保留首条），重复条数记录在 meta 里；
 *  - 分位用线性插值（与常见 percentile 实现一致），样本单位是「条」不是「分钟桶」；
 *  - 小时按 originTime + 8h 的 UTC+8 自然小时对齐；
 *  - LCP 元素按 domPath 归类，空 domPath 记为「未采集」，不猜测；
 *  - 同时读取仓内 SGM 日桶做交叉核对（均值与三档占比），但 SGM 的 tp 分位与逐样本分位
 *    不同源，只记录不下结论。
 *
 * 用法：node scripts/build-hotel-jump-lcp-samples.cjs <csv> [out.json]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SOURCE_DATE = '2026-10-29';
const OUT_DEFAULT = path.join(ROOT, 'src/data/hotel/perf/jump-lcp-samples-20261029.json');

function parseCsv(text) {
	const src = text.replace(/^\uFEFF/, '');
	const rows = [];
	let row = [];
	let field = '';
	let quoted = false;
	for (let i = 0; i < src.length; i++) {
		const c = src[i];
		if (quoted) {
			if (c === '"') {
				if (src[i + 1] === '"') {
					field += '"';
					i++;
				} else {
					quoted = false;
				}
			} else {
				field += c;
			}
		} else if (c === '"') {
			quoted = true;
		} else if (c === ',') {
			row.push(field);
			field = '';
		} else if (c === '\n' || c === '\r') {
			if (field !== '' || row.length) {
				row.push(field);
				rows.push(row);
				row = [];
				field = '';
			}
			if (c === '\r' && src[i + 1] === '\n') i++;
		} else {
			field += c;
		}
	}
	if (field !== '' || row.length) {
		row.push(field);
		rows.push(row);
	}
	return rows;
}

function percentile(sorted, p) {
	if (!sorted.length) return null;
	const idx = (sorted.length - 1) * p;
	const lo = Math.floor(idx);
	const hi = Math.ceil(idx);
	if (lo === hi) return sorted[lo];
	return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

const round1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);

function summarize(values) {
	const sorted = [...values].sort((a, b) => a - b);
	const n = sorted.length;
	const poor = values.filter((v) => v > 4000).length;
	return {
		count: n,
		share: null,
		mean: n ? round1(values.reduce((s, v) => s + v, 0) / n) : null,
		p50: round1(percentile(sorted, 0.5)),
		p95: round1(percentile(sorted, 0.95)),
		poorShare: pct(poor, n)
	};
}

function groupBy(rows, getKey, valueOf, limit = 0) {
	const map = new Map();
	for (const r of rows) {
		const key = getKey(r) || '未知';
		if (!map.has(key)) map.set(key, []);
		map.get(key).push(valueOf(r));
	}
	const groups = [...map.entries()].sort((a, b) => b[1].length - a[1].length);
	if (limit > 0 && groups.length > limit) {
		const tail = groups.splice(limit);
		const merged = tail.flatMap(([, values]) => values);
		groups.push(['其他（合并尾部）', merged]);
	}
	const total = rows.length;
	return groups.map(([label, values]) => {
		const s = summarize(values);
		return { label, count: s.count, share: pct(s.count, total), mean: s.mean, p50: s.p50, p95: s.p95, poorShare: s.poorShare };
	});
}

function normOs(v) {
	const s = (v || '').trim();
	if (!s) return '未知';
	if (/^android/i.test(s)) return 'Android';
	if (/^(ios|iphone|ipad)/i.test(s)) return 'iOS';
	return '其他';
}

function normNetwork(v) {
	const s = (v || '').trim().toLowerCase();
	if (!s || s === 'unknown' || s === 'other') return '未知';
	if (s === 'wifi') return 'Wi-Fi';
	return s.toUpperCase();
}

function normCity(v) {
	const s = (v || '').trim();
	if (!s) return '未知';
	if (/^other$/i.test(s)) return '未标注';
	return s;
}

function elementKey(domPath) {
	const p = (domPath || '').trim();
	if (!p) return '未采集';
	if (p.includes('hotelMapPanel')) return '地图面板图片';
	if (p.includes('floating-customer-service')) return '客服悬浮图标';
	if (p.includes('>img') || /(^|>)img/.test(p)) return '其他图片';
	return '文本 / 其他元素';
}

function refererLabel(referer) {
	const v = (referer || '').trim();
	if (!v) return '未采集';
	try {
		return new URL(v).host || '未采集';
	} catch {
		return '无法解析';
	}
}

function findSgmCrossCheck() {
	const vitalsFile = path.join(ROOT, 'src/data/hotel/perf/vitals-daily-jump-20261012-20261103.json');
	const samplesFile = path.join(ROOT, 'src/data/hotel/perf/lcp-samples-daily-jump-20261012-20261103.json');
	if (!fs.existsSync(vitalsFile)) return null;
	const vitals = JSON.parse(fs.readFileSync(vitalsFile, 'utf8'));
	const row = (vitals.data || []).find(
		(x) => new Date(x.logTime + 8 * 3600e3).toISOString().slice(0, 10) === SOURCE_DATE
	);
	if (!row) return null;
	const sampleRow = fs.existsSync(samplesFile)
		? (JSON.parse(fs.readFileSync(samplesFile, 'utf8')).days || []).find((d) => d.date === SOURCE_DATE)
		: null;
	return {
		source: 'SGM vitals_metric 日桶（同一 URL、同一自然日）',
		lcpTotal: sampleRow?.lcpTotal ?? null,
		mean: round1(row.lcp),
		excellentRate: row.lcpExcellentRate,
		goodRate: row.lcpGoodRate,
		poorRate: row.lcpPoorRate,
		tp50: round1(row.lcpTP?.TP50),
		tp90: round1(row.lcpTP?.TP90),
		tp95: round1(row.lcpTP?.TP95)
	};
}

function main() {
	const csvPath = process.argv[2];
	const outPath = process.argv[3] ? path.resolve(process.argv[3]) : OUT_DEFAULT;
	if (!csvPath) {
		console.error('用法：node scripts/build-hotel-jump-lcp-samples.cjs <csv> [out.json]');
		process.exit(1);
	}
	if (!fs.existsSync(csvPath)) {
		console.error(`✗ CSV 不存在：${csvPath}`);
		process.exit(1);
	}

	const rows = parseCsv(fs.readFileSync(csvPath, 'utf8'));
	const header = rows.shift();
	const col = Object.fromEntries(header.map((name, i) => [name, i]));
	for (const need of ['name', 'value', 'simpleUrl', 'uniqueId', 'originTime']) {
		if (col[need] == null) {
			console.error(`✗ CSV 缺列：${need}`);
			process.exit(1);
		}
	}

	const seen = new Set();
	const samples = [];
	let duplicates = 0;
	let skipped = 0;
	for (const r of rows) {
		if ((r[col.name] || '').trim() !== 'LCP') {
			skipped++;
			continue;
		}
		if (!(r[col.simpleUrl] || '').includes('/whotel/jump')) {
			skipped++;
			continue;
		}
		const value = Number(r[col.value]);
		if (!Number.isFinite(value) || value <= 0) {
			skipped++;
			continue;
		}
		const uid = (r[col.uniqueId] || '').trim();
		if (!uid) {
			skipped++;
			continue;
		}
		if (seen.has(uid)) {
			duplicates++;
			continue;
		}
		seen.add(uid);
		samples.push({
			value,
			originTime: Number(r[col.originTime]),
			os: (r[col.os] || '').trim(),
			network: (r[col.network] || '').trim(),
			isp: (r[col.isp] || '').trim(),
			referer: (r[col.referer] || '').trim(),
			city: (r[col.city] || '').trim(),
			domPath: (r[col.domPath] || '').trim()
		});
	}

	if (!samples.length) {
		console.error('✗ 没有可用的 LCP 样本');
		process.exit(1);
	}

	const values = samples.map((s) => s.value);
	const sorted = [...values].sort((a, b) => a - b);
	const n = values.length;
	const over = (ms) => values.filter((v) => v > ms).length;

	const buckets = [
		{ label: '0–1s', from: 0, to: 1000 },
		{ label: '1–2s', from: 1000, to: 2000 },
		{ label: '2–2.5s', from: 2000, to: 2500 },
		{ label: '2.5–4s', from: 2500, to: 4000 },
		{ label: '4–6s', from: 4000, to: 6000 },
		{ label: '6–10s', from: 6000, to: 10000 },
		{ label: '10s+', from: 10000, to: null }
	].map((b) => {
		const count = values.filter((v) => v >= b.from && (b.to == null || v < b.to)).length;
		return { ...b, count, share: pct(count, n) };
	});

	const hourly = Array.from({ length: 24 }, (_, hour) => {
		const hv = samples
			.filter((s) => new Date(s.originTime + 8 * 3600e3).getUTCHours() === hour)
			.map((s) => s.value);
		const s = summarize(hv);
		return { hour, count: s.count, p50: s.p50, p95: s.p95, poorShare: s.poorShare };
	});

	const elementOrder = ['未采集', '地图面板图片', '客服悬浮图标', '其他图片', '文本 / 其他元素'];
	const elements = groupBy(samples, (s) => elementKey(s.domPath), (s) => s.value).sort(
		(a, b) => elementOrder.indexOf(a.label) - elementOrder.indexOf(b.label)
	);

	const os = groupBy(samples, (s) => normOs(s.os), (s) => s.value, 3);
	const network = groupBy(samples, (s) => normNetwork(s.network), (s) => s.value, 3);
	const isp = groupBy(samples, (s) => s.isp || '未知', (s) => s.value, 3);
	const referer = groupBy(samples, (s) => refererLabel(s.referer), (s) => s.value, 3);
	const city = groupBy(samples, (s) => normCity(s.city), (s) => s.value).slice(0, 10);

	const times = samples.map((s) => s.originTime).filter(Number.isFinite);
	const fmt = (t) => new Date(t + 8 * 3600e3).toISOString().replace('T', ' ').slice(0, 19);

	const out = {
		meta: {
			label: '中间页 /jump',
			url: 'https://trip.jd.com/whotel/jump',
			date: SOURCE_DATE,
			window: `${fmt(Math.min(...times))} ~ ${fmt(Math.max(...times))}（UTC+8）`,
			rows: rows.length,
			samples: n,
			duplicates,
			skipped,
			source: '运营后台「LCP 指标」导出 CSV（逐条样本）',
			generatedBy: 'scripts/build-hotel-jump-lcp-samples.cjs',
			dedupe: '按 uniqueId 去重，同一 uniqueId 只保留首条',
			percentile: '线性插值分位；样本单位为条，未按分钟桶加权',
			privacy: '输出只含聚合值；CSV 中的 deviceId / userId / ip / sessionId / accessToken 一律不落盘',
			sgmCrossCheck: findSgmCrossCheck()
		},
		overall: {
			count: n,
			mean: round1(values.reduce((s, v) => s + v, 0) / n),
			min: round1(sorted[0]),
			p10: round1(percentile(sorted, 0.1)),
			p25: round1(percentile(sorted, 0.25)),
			p50: round1(percentile(sorted, 0.5)),
			p75: round1(percentile(sorted, 0.75)),
			p90: round1(percentile(sorted, 0.9)),
			p95: round1(percentile(sorted, 0.95)),
			p99: round1(percentile(sorted, 0.99)),
			max: round1(sorted[n - 1]),
			goodRate: pct(values.filter((v) => v <= 2500).length, n),
			needsImprovementRate: pct(values.filter((v) => v > 2500 && v <= 4000).length, n),
			poorRate: pct(values.filter((v) => v > 4000).length, n),
			over2500: { count: over(2500), share: pct(over(2500), n) },
			over4000: { count: over(4000), share: pct(over(4000), n) },
			over6000: { count: over(6000), share: pct(over(6000), n) },
			over10000: { count: over(10000), share: pct(over(10000), n) }
		},
		histogram: buckets,
		hourly,
		elements,
		dimensions: { os, network, isp, referer, city }
	};

	fs.mkdirSync(path.dirname(outPath), { recursive: true });
	fs.writeFileSync(outPath, `${JSON.stringify(out)}\n`);

	const o = out.overall;
	console.log(`✓ ${n} 条样本（原始 ${rows.length} 行，重复 ${duplicates}，跳过 ${skipped}）`);
	console.log(`  均值 ${o.mean}ms · P50 ${o.p50} · P95 ${o.p95} · P99 ${o.p99} · >4s ${o.over4000.share}%`);
	console.log(`  窗口 ${out.meta.window}`);
	console.log(`  → ${path.relative(ROOT, outPath)}`);
}

main();
