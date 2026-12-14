#!/usr/bin/env node
/**
 * 中间页 /whotel/jump 的 LCP 500ms PV/UV 分布。
 *
 * 输入：SGM「vitals 明细数据」CSV（原始含 userId/deviceId/ip/token，禁止入仓）
 * 输出：只含聚合桶，不写任何用户、设备、IP、session 或完整 URL。
 *
 * 用法：
 *   node scripts/build-hotel-jump-lcp-pv-uv.cjs <csv> [--start 20261114] [--end 20261115] [out.json]
 *
 * 口径：
 * - name=LCP、simpleUrl=https://trip.jd.com/whotel/jump；
 * - originTime 按 UTC+8 落在 [start 00:00, end+1 00:00)；
 * - 先按 uniqueId 去重，再按 LCP value 每 500ms 分桶；
 * - PV = 去重后的 LCP 事件数；
 * - UV = 桶内 userId 去重数，userId 为空时回退 deviceId；跨桶 UV 会重复计数。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CSV = process.argv[2];
const args = process.argv.slice(3);
const argVal = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const START = argVal('start', '20261114');
const END = argVal('end', '20261115');
const dateArgs = args.filter((a) => !a.startsWith('--') && !/^\d{8}$/.test(a));
const OUT = dateArgs[0]
	? path.resolve(dateArgs[0])
	: path.join(ROOT, `src/data/hotel/perf/jump-lcp-pv-uv-${START}-${END}.json`);
const BIN_MS = 500;
const TZ_OFFSET = 8 * 3600 * 1000;

if (!CSV) {
	console.error('用法：node scripts/build-hotel-jump-lcp-pv-uv.cjs <csv> [--start YYYYMMDD] [--end YYYYMMDD] [out.json]');
	process.exit(1);
}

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
				} else quoted = false;
			} else field += c;
		} else if (c === '"') quoted = true;
		else if (c === ',') {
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
		} else field += c;
	}
	if (field !== '' || row.length) {
		row.push(field);
		rows.push(row);
	}
	return rows;
}

function parseDateUtc8(d) {
	return Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)) - TZ_OFFSET;
}

function dateOf(ms) {
	return new Date(ms + TZ_OFFSET).toISOString().slice(0, 10);
}

function binLabel(i) {
	const sec = (i * BIN_MS) / 1000;
	const next = ((i + 1) * BIN_MS) / 1000;
	const fmt = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
	return `${fmt(sec)}–${fmt(next)}s`;
}

const INTERVALS = [
	{ key: '0-1s', label: '0–1s', from: 0, to: 1000 },
	{ key: '1-2s', label: '1–2s', from: 1000, to: 2000 },
	{ key: '2-2.5s', label: '2–2.5s', from: 2000, to: 2500 },
	{ key: '2.5-4s', label: '2.5–4s', from: 2500, to: 4000 },
	{ key: '4-6s', label: '4–6s', from: 4000, to: 6000 },
	{ key: '6-10s', label: '6–10s', from: 6000, to: 10000 },
	{ key: '10s+', label: '10s+', from: 10000, to: null }
];

function intervalsOf(samples) {
	const totalPv = samples.length;
	const totalUv = new Set(samples.map((s) => s.userKey).filter(Boolean)).size;
	return INTERVALS.map((it) => {
		const subset = samples.filter((s) => s.value >= it.from && (it.to == null || s.value < it.to));
		const uv = new Set(subset.map((s) => s.userKey).filter(Boolean)).size;
		const deviceUv = new Set(subset.map((s) => s.deviceKey).filter(Boolean)).size;
		return {
			...it,
			pv: subset.length,
			pvShare: totalPv ? +((subset.length / totalPv) * 100).toFixed(1) : 0,
			uv,
			uvShare: totalUv ? +((uv / totalUv) * 100).toFixed(1) : 0,
			deviceUv
		};
	});
}

function tailOf(samples, from = 8000) {
	const subset = samples.filter((s) => s.value >= from);
	const totalPv = samples.length;
	const totalUv = new Set(samples.map((s) => s.userKey).filter(Boolean)).size;
	const uv = new Set(subset.map((s) => s.userKey).filter(Boolean)).size;
	const deviceUv = new Set(subset.map((s) => s.deviceKey).filter(Boolean)).size;
	return {
		key: `${from / 1000}s+`,
		label: `${from / 1000}s+`,
		from,
		to: null,
		pv: subset.length,
		pvShare: totalPv ? +((subset.length / totalPv) * 100).toFixed(1) : 0,
		uv,
		uvShare: totalUv ? +((uv / totalUv) * 100).toFixed(1) : 0,
		deviceUv
	};
}

function bucketsOf(samples) {
	const max = samples.reduce((m, s) => Math.max(m, s.value), 0);
	const totalPv = samples.length;
	const totalUv = new Set(samples.map((s) => s.userKey).filter(Boolean)).size;
	const count = Math.floor(max / BIN_MS) + 1;
	const out = Array.from({ length: count }, (_, i) => ({
		from: i * BIN_MS,
		to: (i + 1) * BIN_MS,
		label: binLabel(i),
		pv: 0,
		uv: 0,
		deviceUv: 0,
		users: new Set(),
		devices: new Set()
	}));
	for (const s of samples) {
		const b = out[Math.floor(s.value / BIN_MS)];
		b.pv++;
		if (s.userKey) b.users.add(s.userKey);
		if (s.deviceKey) b.devices.add(s.deviceKey);
	}
	return out.map((b) => ({
		from: b.from,
		to: b.to,
		label: b.label,
		pv: b.pv,
		pvShare: totalPv ? +((b.pv / totalPv) * 100).toFixed(1) : 0,
		uv: b.users.size,
		uvShare: totalUv ? +((b.users.size / totalUv) * 100).toFixed(1) : 0,
		deviceUv: b.devices.size
	}));
}

const raw = parseCsv(fs.readFileSync(CSV, 'utf8'));
const header = raw.shift();
const col = Object.fromEntries(header.map((name, i) => [name, i]));
for (const need of ['name', 'value', 'simpleUrl', 'uniqueId', 'originTime', 'userId', 'deviceId']) {
	if (col[need] == null) {
		console.error(`✗ CSV 缺列：${need}`);
		process.exit(1);
	}
}

const startMs = parseDateUtc8(START);
const endMs = parseDateUtc8(END) + 86400000;
const seen = new Set();
const samples = [];
let duplicates = 0;
let skipped = 0;

for (const r of raw) {
	if ((r[col.name] || '').trim() !== 'LCP') {
		skipped++;
		continue;
	}
	if ((r[col.simpleUrl] || '').trim().replace(/\/$/, '') !== 'https://trip.jd.com/whotel/jump') {
		skipped++;
		continue;
	}
	const value = Number(r[col.value]);
	const originTime = Number(r[col.originTime]);
	if (!Number.isFinite(value) || value < 0 || !Number.isFinite(originTime) || originTime < startMs || originTime >= endMs) {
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
		originTime,
		userId: (r[col.userId] || '').trim(),
		deviceId: (r[col.deviceId] || '').trim(),
		userKey: (r[col.userId] || '').trim() || (r[col.deviceId] || '').trim(),
		deviceKey: (r[col.deviceId] || '').trim()
	});
}

if (!samples.length) {
	console.error('✗ 过滤后没有 LCP 样本');
	process.exit(1);
}

const days = [START, END].map((d) => {
	const date = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
	const daySamples = samples.filter((s) => dateOf(s.originTime) === date);
	const dayValues = daySamples.map((s) => s.value).sort((a, b) => a - b);
	const dayPct = (p) => dayValues[Math.floor((dayValues.length - 1) * p)] ?? null;
	return {
		date,
		pv: daySamples.length,
		uv: new Set(daySamples.map((s) => s.userKey).filter(Boolean)).size,
		deviceUv: new Set(daySamples.map((s) => s.deviceKey).filter(Boolean)).size,
		mean: dayValues.length
			? Math.round((dayValues.reduce((s, v) => s + v, 0) / dayValues.length) * 10) / 10
			: null,
		p50: dayPct(0.5),
		p95: dayPct(0.95),
		min: dayValues[0] ?? null,
		max: dayValues[dayValues.length - 1] ?? null,
		buckets: bucketsOf(daySamples),
		intervals: intervalsOf(daySamples),
		tail: tailOf(daySamples)
	};
});

const allBuckets = bucketsOf(samples);
const minTime = Math.min(...samples.map((s) => s.originTime));
const maxTime = Math.max(...samples.map((s) => s.originTime));
const values = samples.map((s) => s.value).sort((a, b) => a - b);
const percentile = (p) => values[Math.floor((values.length - 1) * p)] ?? null;
const out = {
	meta: {
		label: '中间页 /whotel/jump · LCP PV/UV',
		url: 'https://trip.jd.com/whotel/jump',
		window: `${dateOf(startMs)} 00:00 ~ ${dateOf(endMs - 1)} 23:59:59（UTC+8）`,
		actualOriginRange: `${new Date(minTime + TZ_OFFSET).toISOString().replace('T', ' ').slice(0, 19)} ~ ${new Date(maxTime + TZ_OFFSET).toISOString().replace('T', ' ').slice(0, 19)}（UTC+8）`,
		source: 'SGM vitals 明细 CSV（逐条样本）',
		rows: raw.length,
		samples: samples.length,
		duplicates,
		skipped,
		binMs: BIN_MS,
		pv: samples.length,
		uv: new Set(samples.map((s) => s.userKey).filter(Boolean)).size,
		deviceUv: new Set(samples.map((s) => s.deviceKey).filter(Boolean)).size,
		mean: Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10,
		p50: percentile(0.5),
		p95: percentile(0.95),
		min: values[0],
		max: values[values.length - 1],
		dedupe: '按 uniqueId 去重，同一 uniqueId 只保留首条',
		uvDefinition: '桶内 userId 去重；userId 为空时回退 deviceId。跨桶 UV 会重复计数。',
		privacy: '输出只含聚合桶；userId/deviceId/ip/session/token 不落盘。',
		generatedBy: 'scripts/build-hotel-jump-lcp-pv-uv.cjs'
	},
	buckets: allBuckets,
	intervals: intervalsOf(samples),
	tail: tailOf(samples),
	days
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(out, null, '\t')}\n`);
console.log(`✓ ${path.relative(ROOT, OUT)}`);
console.log(`  ${samples.length} LCP PV / ${out.meta.uv} UV / ${out.meta.deviceUv} device UV`);
console.log(`  ${allBuckets.length} 个 500ms 桶；范围 ${values[0]}–${values[values.length - 1]}ms`);
for (const d of days) console.log(`  ${d.date}  PV ${d.pv} · UV ${d.uv} · device UV ${d.deviceUv}`);
