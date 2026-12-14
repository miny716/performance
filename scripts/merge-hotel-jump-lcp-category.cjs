#!/usr/bin/env node
/**
 * 合并两份已验证的 jump LCP 场景日聚合：
 *   base：已有的早窗口（如 11-12~11-19）
 *   extra：新补的增量窗口（如 11-20~11-25）
 *
 * 只合并按日聚合值，不重算分位；重叠日期若核心值不一致直接失败。
 * 输出保留所有日期，SGM log 已不可取的日期仍为 null，不回填。
 *
 * 用法：
 *   node scripts/merge-hotel-jump-lcp-category.cjs \
 *     --base src/data/hotel/perf/jump-lcp-category-daily-20261112-20261119.json \
 *     --extra src/data/hotel/perf/jump-lcp-category-daily-20261120-20261125.json \
 *     --out src/data/hotel/perf/jump-lcp-category-daily-20261112-20261125.json
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const argv = process.argv.slice(2);
const argOf = (name, fallback) => {
	const i = argv.indexOf(`--${name}`);
	return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const BASE = path.resolve(ROOT, argOf('base', 'src/data/hotel/perf/jump-lcp-category-daily-20261112-20261119.json'));
const EXTRA = path.resolve(ROOT, argOf('extra', 'src/data/hotel/perf/jump-lcp-category-daily-20261120-20261125.json'));
const OUT = path.resolve(ROOT, argOf('out', 'src/data/hotel/perf/jump-lcp-category-daily-20261112-20261125.json'));

function read(file) {
	if (!fs.existsSync(file)) throw new Error(`文件不存在：${path.relative(ROOT, file)}`);
	return JSON.parse(fs.readFileSync(file, 'utf8'));
}
function datesBetween(start, end) {
	const out = [];
	let t = Date.UTC(+start.slice(0, 4), +start.slice(4, 6) - 1, +start.slice(6, 8));
	const endMs = Date.UTC(+end.slice(0, 4), +end.slice(4, 6) - 1, +end.slice(6, 8));
	while (t <= endMs) {
		out.push(new Date(t).toISOString().slice(0, 10));
		t += 86400e3;
	}
	return out;
}
function nullDay(date) {
	return {
		date,
		realP95: null,
		tp95: null,
		hourlyTp95: null,
		mean: null,
		samples: 0,
		realP95Samples: 0,
		excludedOver60000: 0,
		activeMinutes: 0,
		hourlyTp95Hours: 0,
		hourlyTp95Samples: 0
	};
}
function sameCore(a, b) {
	for (const key of ['realP95', 'tp95', 'mean', 'samples', 'activeMinutes']) {
		if ((a?.[key] ?? null) !== (b?.[key] ?? null)) return false;
	}
	return true;
}

const base = read(BASE);
const extra = read(EXTRA);
if (base.meta?.url !== extra.meta?.url) throw new Error('base / extra 的 URL 不一致');
const baseKeys = base.series.map((s) => s.key).join(',');
const extraKeys = extra.series.map((s) => s.key).join(',');
if (baseKeys !== extraKeys) throw new Error(`业务场景不一致：${baseKeys} vs ${extraKeys}`);

const allDays = [...new Set([...base.days, ...extra.days])].sort();
const start = allDays[0];
const end = allDays.at(-1);
const days = datesBetween(start.replace(/-/g, ''), end.replace(/-/g, ''));

const series = base.series.map((bSeries) => {
	const eSeries = extra.series.find((s) => s.key === bSeries.key);
	const baseByDate = new Map(bSeries.days.map((d) => [d.date, d]));
	const extraByDate = new Map(eSeries.days.map((d) => [d.date, d]));
	return {
		key: bSeries.key,
		label: bSeries.label,
		days: days.map((date) => {
			const oldRow = baseByDate.get(date);
			const newRow = extraByDate.get(date);
			if (oldRow && newRow && oldRow.samples > 0 && newRow.samples > 0 && !sameCore(oldRow, newRow)) {
				throw new Error(`${bSeries.label} ${date} 在 base / extra 中核心值不一致`);
			}
			if (newRow && newRow.samples > 0) return newRow;
			if (oldRow && oldRow.samples > 0) return oldRow;
			return newRow ?? oldRow ?? nullDay(date);
		})
	};
});

const unavailableDays = [...new Set([...(base.meta.unavailableDays || []), ...(extra.meta.unavailableDays || [])])]
	.filter((date) => series.every((s) => !s.days.find((d) => d.date === date && d.samples > 0)))
	.sort();

const out = {
	meta: {
		...base.meta,
		...extra.meta,
		label: '中间页 /whotel/jump LCP 每日真实 P95 / TP95 / 均值 · 场景拆分',
		window: `${start} ~ ${end}（UTC+8 自然日）`,
		generatedBy: 'scripts/merge-hotel-jump-lcp-category.cjs',
		fetchedAt: new Date().toISOString(),
		rawRecords: (base.meta.rawRecords || 0) + (extra.meta.rawRecords || 0),
		lcpRecords: (base.meta.lcpRecords || 0) + (extra.meta.lcpRecords || 0),
		duplicates: (base.meta.duplicates || 0) + (extra.meta.duplicates || 0),
		skipped: (base.meta.skipped || 0) + (extra.meta.skipped || 0),
		verifiedWindows: (base.meta.verifiedWindows || 0) + (extra.meta.verifiedWindows || 0),
		unavailableDays,
		note:
			'11-12~11-19 沿用已有已验证日聚合；11-20~11-25 为本次增量取数，11-20 已超出 SGM log 当前保留窗口，保持 null。合并只做按日拼接，不重算真实 P95 / TP95 / 均值；重叠日核心值不一致会直接失败。'
	},
	days,
	series
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
console.log(`✓ ${path.relative(ROOT, OUT)}`);
console.log(`  ${out.meta.window}；因公 ${series[0].days.reduce((n, d) => n + d.samples, 0)} / 因私 ${series[1].days.reduce((n, d) => n + d.samples, 0)}`);
console.log(`  不可用日：${unavailableDays.join('、') || '无'}`);
