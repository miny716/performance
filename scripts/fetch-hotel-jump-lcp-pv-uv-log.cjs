#!/usr/bin/env node
/**
 * 中间页 /whotel/jump LCP 500ms PV/UV（SGM log type=6）。
 *
 * 时间：2026-11-16 ~ 2026-11-20；11-20 截到当前已完整入库的最后分钟。
 * 每个 12h 窗口独立重查验证；达到 10000 条上限时递归拆窗。
 * 输出只保留聚合桶，不落盘 userId/deviceId/IP/session/token 或逐条样本。
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FETCH = path.join(ROOT, '.claude/skills/sgm-fetch/scripts/sgm-fetch.cjs');
const APP = 'BTripHotel';
const URL = 'https://trip.jd.com/whotel/jump';
const argv = process.argv.slice(2);
const argOf = (name, fallback) => {
	const i = argv.indexOf(`--${name}`);
	return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const START = argOf('start', '20261116');
const END = argOf('end', '20261122');
const OUT = path.resolve(argOf('out', path.join(ROOT, `src/data/hotel/perf/jump-lcp-pv-uv-${START}-${END}.json`)));
const TMP = path.join(os.tmpdir(), `hotel-jump-pv-uv-log-${process.pid}`);
const BIN_MS = 500;
const TZ_OFFSET = 8 * 3600e3;
const MAX_RECORDS = 10000;
const MIN_SPLIT_MS = 5 * 60 * 1000;

function dayStart(compact) {
	return Date.UTC(+compact.slice(0, 4), +compact.slice(4, 6) - 1, +compact.slice(6, 8)) - TZ_OFFSET;
}
function dateOf(ms) {
	return new Date(ms + TZ_OFFSET).toISOString().slice(0, 10);
}
function localIso(ms) {
	return new Date(ms + TZ_OFFSET).toISOString().replace('T', ' ').slice(0, 19);
}
function run(args) {
	return spawnSync(process.execPath, [FETCH, ...args], {
		cwd: ROOT,
		stdio: 'ignore',
		env: { ...process.env, SGM_API_SERVER: process.env.SGM_API_SERVER || 'http://172.23.193.38' }
	}).status === 0;
}
function readWindow(file) {
	if (!fs.existsSync(file)) return null;
	try {
		const j = JSON.parse(fs.readFileSync(file, 'utf8'));
		return Array.isArray(j.data) ? j.data : null;
	} catch {
		return null;
	}
}
let verifiedWindows = 0;
let rawRecords = 0;
function collectWindow(startMs, endMs, label) {
	const file = path.join(TMP, `${label}-${startMs}-${endMs}.json`);
	const args = ['fetch', '--api', 'log', '--app', APP, '--set', 'type=6', '--set', `startTime=${startMs}`, '--set', `endTime=${endMs}`, '--set', 'size=10000', '--out', file];
	try { fs.unlinkSync(file); } catch { /* ignore */ }
	if (!run(args)) throw new Error(`fetch failed ${label}`);
	const data = readWindow(file);
	if (!data) throw new Error(`unreadable ${label}`);
	if (data.length >= MAX_RECORDS) {
		if (endMs - startMs <= MIN_SPLIT_MS) throw new Error(`saturated ${label}`);
		const mid = Math.floor((startMs + endMs) / 2 / 60000) * 60000;
		try { fs.unlinkSync(file); } catch { /* ignore */ }
		return [...collectWindow(startMs, mid, `${label}-a`), ...collectWindow(mid, endMs, `${label}-b`)];
	}
	if (!run(['verify', '--file', file])) throw new Error(`verify failed ${label}`);
	verifiedWindows++;
	rawRecords += data.length;
	try { fs.unlinkSync(file); } catch { /* ignore */ }
	return data;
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
		return { ...it, pv: subset.length, pvShare: totalPv ? +((subset.length / totalPv) * 100).toFixed(1) : 0, uv, uvShare: totalUv ? +((uv / totalUv) * 100).toFixed(1) : 0, deviceUv };
	});
}
function tailOf(samples, from = 8000) {
	const subset = samples.filter((s) => s.value >= from);
	const totalPv = samples.length;
	const totalUv = new Set(samples.map((s) => s.userKey).filter(Boolean)).size;
	const uv = new Set(subset.map((s) => s.userKey).filter(Boolean)).size;
	const deviceUv = new Set(subset.map((s) => s.deviceKey).filter(Boolean)).size;
	return { key: `${from / 1000}s+`, label: `${from / 1000}s+`, from, to: null, pv: subset.length, pvShare: totalPv ? +((subset.length / totalPv) * 100).toFixed(1) : 0, uv, uvShare: totalUv ? +((uv / totalUv) * 100).toFixed(1) : 0, deviceUv };
}
function bucketsOf(samples) {
	const max = samples.reduce((m, s) => Math.max(m, s.value), 0);
	const totalPv = samples.length;
	const totalUv = new Set(samples.map((s) => s.userKey).filter(Boolean)).size;
	const out = Array.from({ length: Math.floor(max / BIN_MS) + 1 }, (_, i) => ({
		from: i * BIN_MS, to: (i + 1) * BIN_MS, label: binLabel(i), pv: 0, users: new Set(), devices: new Set()
	}));
	for (const s of samples) {
		const b = out[Math.floor(s.value / BIN_MS)];
		b.pv++;
		if (s.userKey) b.users.add(s.userKey);
		if (s.deviceKey) b.devices.add(s.deviceKey);
	}
	return out.map((b) => ({
		from: b.from, to: b.to, label: b.label, pv: b.pv,
		pvShare: totalPv ? +((b.pv / totalPv) * 100).toFixed(1) : 0,
		uv: b.users.size,
		uvShare: totalUv ? +((b.users.size / totalUv) * 100).toFixed(1) : 0,
		deviceUv: b.devices.size
	}));
}

fs.mkdirSync(TMP, { recursive: true });
const startMs = dayStart(START);
const endMs = Math.min(dayStart(END) + 24 * 3600e3, Math.floor((Date.now() - 2 * 60e3) / 60e3) * 60e3);
const all = [];
try {
	let cur = startMs;
	while (cur < endMs) {
		const next = Math.min(cur + 12 * 3600e3, endMs);
		console.log(`→ ${localIso(cur)} ~ ${localIso(next)}`);
		all.push(...collectWindow(cur, next, `${dateOf(cur)}-${cur}`));
		cur = next;
	}
} finally {
	fs.rmSync(TMP, { recursive: true, force: true });
}

const seen = new Set();
const samples = [];
let duplicates = 0;
let skipped = 0;
for (const r of all) {
	if (r.name !== 'LCP' || r.simpleUrl !== URL) { skipped++; continue; }
	const value = Number(r.value);
	const originTime = Number(r.originTime);
	if (!Number.isFinite(value) || value < 0 || !Number.isFinite(originTime) || originTime < startMs || originTime >= endMs) { skipped++; continue; }
	const uid = String(r.uniqueId || '').trim();
	if (!uid) { skipped++; continue; }
	if (seen.has(uid)) { duplicates++; continue; }
	seen.add(uid);
	const userId = String(r.userId || '').trim();
	const deviceId = String(r.deviceId || '').trim();
	samples.push({ value, originTime, userKey: userId || deviceId, deviceKey: deviceId });
}
if (!samples.length) throw new Error('过滤后没有 LCP 样本');

const dates = [];
for (let cur = startMs; cur < endMs; cur += 24 * 3600e3) dates.push(dateOf(cur));
const days = dates.map((date) => {
	const daySamples = samples.filter((s) => dateOf(s.originTime) === date);
	const values = daySamples.map((s) => s.value).sort((a, b) => a - b);
	const pct = (p) => values[Math.floor((values.length - 1) * p)] ?? null;
	return {
		date, pv: daySamples.length,
		uv: new Set(daySamples.map((s) => s.userKey).filter(Boolean)).size,
		deviceUv: new Set(daySamples.map((s) => s.deviceKey).filter(Boolean)).size,
		mean: values.length ? Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 10) / 10 : null,
		p50: pct(0.5), p95: pct(0.95), min: values[0] ?? null, max: values.at(-1) ?? null,
		buckets: bucketsOf(daySamples), intervals: intervalsOf(daySamples), tail: tailOf(daySamples)
	};
});
const values = samples.map((s) => s.value).sort((a, b) => a - b);
const pct = (p) => values[Math.floor((values.length - 1) * p)] ?? null;
const minTime = Math.min(...samples.map((s) => s.originTime));
const maxTime = Math.max(...samples.map((s) => s.originTime));
const out = {
	meta: {
		label: '中间页 /whotel/jump · LCP PV/UV',
		url: URL,
		window: `${dateOf(startMs)} 00:00 ~ ${dateOf(endMs - 1)}（${endMs < dayStart(END) + 24 * 3600e3 ? '截至最近完整入库分钟' : '完整自然日'}，UTC+8）`,
		actualOriginRange: `${localIso(minTime)} ~ ${localIso(maxTime)}（UTC+8）`,
		source: 'SGM log(type=6) 用户性能指标日志（逐条 LCP 原数）',
		rows: rawRecords,
		samples: samples.length,
		duplicates,
		skipped,
		binMs: BIN_MS,
		pv: samples.length,
		uv: new Set(samples.map((s) => s.userKey).filter(Boolean)).size,
		deviceUv: new Set(samples.map((s) => s.deviceKey).filter(Boolean)).size,
		mean: Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 10) / 10,
		p50: pct(0.5), p95: pct(0.95), min: values[0], max: values.at(-1),
		dedupe: '按 uniqueId 去重，同一 uniqueId 只保留首条',
		uvDefinition: '桶内 userId 去重；userId 为空时回退 deviceId。跨桶 UV 会重复计数。',
		privacy: '输出只含聚合桶；userId/deviceId/ip/session/token 不落盘。',
		verifiedWindows,
		generatedBy: 'scripts/fetch-hotel-jump-lcp-pv-uv-log.cjs'
	},
	buckets: bucketsOf(samples), intervals: intervalsOf(samples), tail: tailOf(samples), days
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(out, null, '\t')}\n`);
console.log(`✓ ${path.relative(ROOT, OUT)}`);
console.log(`  ${samples.length} LCP PV / ${out.meta.uv} UV；验证窗口 ${verifiedWindows}`);
for (const d of days) console.log(`  ${d.date} PV ${d.pv} · UV ${d.uv}`);
