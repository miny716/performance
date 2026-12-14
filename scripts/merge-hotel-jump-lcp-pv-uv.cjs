#!/usr/bin/env node
/**
 * 合并 11-16~11-19 已验证日桶与 11-20~11-22 新取日桶。
 * 单日 PV/UV 仍为原始去重口径；跨日合计按各日聚合桶相加（PV 精确，UV 不做跨日去重），
 * 跨日 P50/P95 需要逐条原始样本，无法从日桶重算，保留 null。不得伪造。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OLD = path.join(ROOT, 'src/data/hotel/perf/jump-lcp-pv-uv-20261116-20261120.json');
const NEW = process.argv[2];
const OUT = path.join(ROOT, 'src/data/hotel/perf/jump-lcp-pv-uv-20261116-20261122.json');
if (!NEW) throw new Error('用法：node scripts/merge-hotel-jump-lcp-pv-uv.cjs <11-20~11-22.json>');

const oldData = JSON.parse(fs.readFileSync(OLD, 'utf8'));
const newData = JSON.parse(fs.readFileSync(NEW, 'utf8'));
const days = [
	...oldData.days.filter((d) => d.date < '2026-11-20'),
	...newData.days
].sort((a, b) => a.date.localeCompare(b.date));

const sum = (rows, key) => rows.reduce((s, row) => s + (row[key] || 0), 0);
const totalPv = sum(days, 'pv');
const totalUv = sum(days, 'uv');
const totalDeviceUv = sum(days, 'deviceUv');
const allBins = new Map();
for (const day of days) {
	for (const b of day.buckets) {
		if (!allBins.has(b.from)) allBins.set(b.from, { from: b.from, to: b.to, label: b.label, pv: 0, uv: 0, deviceUv: 0 });
		const target = allBins.get(b.from);
		target.pv += b.pv;
		target.uv += b.uv;
		target.deviceUv += b.deviceUv;
	}
}
const buckets = [...allBins.values()].sort((a, b) => a.from - b.from).map((b) => ({
	...b,
	pvShare: totalPv ? +((b.pv / totalPv) * 100).toFixed(1) : 0,
	uvShare: totalUv ? +((b.uv / totalUv) * 100).toFixed(1) : 0
}));
function sumIntervals(rows) {
	const map = new Map();
	for (const day of days) for (const r of day.intervals || []) {
		if (!map.has(r.key)) map.set(r.key, { key: r.key, label: r.label, from: r.from, to: r.to, pv: 0, uv: 0, deviceUv: 0 });
		const t = map.get(r.key); t.pv += r.pv; t.uv += r.uv; t.deviceUv += r.deviceUv;
	}
	return [...map.values()].map((r) => ({ ...r, pvShare: totalPv ? +((r.pv / totalPv) * 100).toFixed(1) : 0, uvShare: totalUv ? +((r.uv / totalUv) * 100).toFixed(1) : 0 }));
}
const intervals = sumIntervals();
const tailRows = days.map((d) => d.tail);
const tail = {
	key: '8s+', label: '8s+', from: 8000, to: null,
	pv: sum(tailRows, 'pv'), uv: sum(tailRows, 'uv'), deviceUv: sum(tailRows, 'deviceUv')
};
tail.pvShare = totalPv ? +((tail.pv / totalPv) * 100).toFixed(1) : 0;
tail.uvShare = totalUv ? +((tail.uv / totalUv) * 100).toFixed(1) : 0;
const validMeans = days.filter((d) => d.mean != null && d.pv > 0);
const mean = validMeans.length
	? Math.round((validMeans.reduce((s, d) => s + d.mean * d.pv, 0) / validMeans.reduce((s, d) => s + d.pv, 0)) * 10) / 10
	: null;
const out = {
	meta: {
		...oldData.meta,
		window: '2026-11-16 00:00 ~ 2026-11-22 23:59:59（UTC+8）',
		actualOriginRange: `${oldData.meta.actualOriginRange.split(' ~ ')[0]} ~ ${newData.meta.actualOriginRange.split(' ~ ')[1]}`,
		source: '11-16~11-19 已验证单日数据 + 11-20~11-22 SGM log(type=6) 新取数据',
		rows: oldData.meta.rows + newData.meta.rows,
		samples: totalPv,
		duplicates: oldData.meta.duplicates + newData.meta.duplicates,
		pv: totalPv,
		uv: totalUv,
		deviceUv: totalDeviceUv,
		mean,
		p50: null,
		p95: null,
		min: Math.min(...days.map((d) => d.min).filter((v) => v != null)),
		max: Math.max(...days.map((d) => d.max).filter((v) => v != null)),
		verifiedWindows: (oldData.meta.verifiedWindows || 0) + (newData.meta.verifiedWindows || 0),
		aggregationNote: '单日 PV/UV 精确；11-16~11-22 合计按日桶相加，跨日 UV 未按用户去重，P50/P95 需原始样本未重算。'
	},
	buckets,
	intervals,
	tail,
	days
};
fs.writeFileSync(OUT, `${JSON.stringify(out, null, '\t')}\n`);
console.log(`✓ ${path.relative(ROOT, OUT)}`);
console.log(`  ${out.meta.pv} PV / ${out.meta.uv} 日UV合计；${days.length} 天`);
for (const d of days) console.log(`  ${d.date} PV ${d.pv} · UV ${d.uv}`);
