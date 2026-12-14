<script lang="ts">
	import weeklyRaw from '../../data/hotel/perf/lcp-weekly-20261012-20261122.json';

	// 周维度 LCP 指标与均值：每周一个 vitals_metric/summary 窗口，TP95 直接取 lcpTP.TP95；
	// 不是各日 TP95 再平均（与日柱是不同窗口的 SGM 聚合，不能跨表相减）。

	interface WeekRow {
		key: string;
		start: string;
		end: string;
		samples: number | null;
		tp50: number | null;
		tp75: number | null;
		tp90: number | null;
		tp95: number | null;
		lcp: number | null;
		score: number | null;
		tti: number | null;
	}
	interface PageRow {
		key: string;
		label: string;
		url: string;
		weeks: WeekRow[];
	}
	interface WeeklyData {
		meta: { label: string; fetchedAt: string; rawFiles: string; note: string };
		weeks: { key: string; label: string; start: string; end: string }[];
		pages: PageRow[];
	}

	const weekly = weeklyRaw as unknown as WeeklyData;

	/** 只显示指定页（key）；null = 全部四页。 */
	export let pages: string[] | null = null;

	const ms = (v: number | null | undefined) =>
		v == null ? '—' : `${Math.round(v).toLocaleString('en-US')} ms`;
	const num = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('en-US'));

	function diff(cur: number | null, prev: number | null): number | null {
		return cur == null || prev == null ? null : cur - prev;
	}
	const delta = (v: number | null) =>
		v == null ? '—' : `${v > 0 ? '+' : ''}${Math.round(v).toLocaleString('en-US')} ms`;

	const pathOf = (url: string) => url.replace('https://trip.jd.com', '') || '/';

	$: shown = pages ? weekly.pages.filter((p) => pages.includes(p.key)) : weekly.pages;
	$: weekCount = weekly.weeks.length;
	$: totals = shown.map((p) => {
		const rows = p.weeks;
		const first = rows[0]?.tp95 ?? null;
		const last = rows[rows.length - 1]?.tp95 ?? null;
		return {
			key: p.key,
			samples: rows.reduce((s, w) => s + (w.samples ?? 0), 0),
			first,
			last,
			change: diff(last, first)
		};
	});
	const totalOf = (key: string) => totals.find((t) => t.key === key)!;

	// 尾部分位退化与样本量都按表内实际显示的页面现算，避免在单页视图里说别的页。
	$: rows = shown.flatMap((p) => p.weeks);
	$: t90Count = rows.filter((w) => w.tp95 != null && w.tp90 === w.tp95).length;
	$: t75Count = rows.filter((w) => w.tp95 != null && w.tp75 === w.tp95).length;
	$: maxGap = rows.reduce(
		(m, w) => (w.tp95 == null || w.tp90 == null ? m : Math.max(m, Math.abs(w.tp95 - w.tp90))),
		0
	);
	$: tailNear = rows.length > 0 && t90Count >= rows.length / 2;
	$: ranges = shown.map((p) => {
		const vals = p.weeks.map((w) => w.samples ?? 0);
		return { label: p.label, min: Math.min(...vals), max: Math.max(...vals) };
	});
	$: thin = ranges.filter((r) => r.min < 100);
</script>

<div class="weekly-card">
	<div class="scroll">
		<table>
			<thead>
				<tr>
					<th>周次</th>
					<th>日期区间</th>
					<th class="num">LCP 样本数</th>
					<th class="num">LCP 均值</th>
					<th class="num">LCP TP95</th>
					<th class="num">环比</th>
				</tr>
			</thead>
			{#each shown as page (page.key)}
				{@const t = totalOf(page.key)}
				<tbody>
					<tr class="group">
						<th colspan="6">
							<strong>{page.label}</strong>
							<span class="path">{pathOf(page.url)}</span>
							<span class="trend">
								{weekCount} 周 TP95 {ms(t.first)} → {ms(t.last)}（{delta(t.change)}）· 样本合计 {num(t.samples)}
							</span>
						</th>
					</tr>
					{#each page.weeks as w, i (w.key)}
						{@const d = i === 0 ? null : diff(w.tp95, page.weeks[i - 1].tp95)}
						<tr>
							<th scope="row">{weekly.weeks[i]?.label ?? w.key}</th>
							<td>{w.start.slice(5)} ~ {w.end.slice(5)}</td>
							<td class="num">{num(w.samples)}</td>
							<td class="num">{ms(w.lcp)}</td>
							<td class="num">{ms(w.tp95)}</td>
							<td class="num" class:gain={d != null && d < 0} class:loss={d != null && d > 0}>
								{delta(d)}
							</td>
						</tr>
					{/each}
				</tbody>
			{/each}
		</table>
	</div>
</div>
<p class="note">
	<strong>口径：</strong>每行是 <code>vitals_metric/summary</code> 的一个周窗口（周一 00:00 ~ 下周一 00:00，UTC+8，7 个自然日），
	TP95 直接取该窗口返回的 <code>lcpTP.TP95</code> 字段，不是把各日 TP95 再平均；与逐条样本排序计算的 P95 不是一套口径，不能横比。
	LCP 均值直接取同周 <code>vitals_metric/summary</code> 的 <code>lcp</code> 字段，和 TP95、样本数来自同一次查询。
	环比是与上一周 TP95 的差，第 1 周没有上一周。
	{#if tailNear}
		<strong>尾部分位退化：</strong>{rows.length} 个周窗口里 {t90Count} 个的 TP90 与 TP95 完全相等{#if t90Count < rows.length}、其余最大只差 {Math.round(maxGap)} ms{/if}{#if t75Count}，其中 {t75Count} 个连 TP75 与 TP95 都相等{/if}——说明 SGM 的尾部分位在这批样本上反复落到同一档（很可能是直方图的最后一桶），TP95 实际读到的是该档的边界值，只能比趋势与量级，不能当精确分位。
	{/if}
	<strong>样本量：</strong>{ranges.map((r) => `${r.label} ${num(r.min)} ~ ${num(r.max)} 条`).join('，')}{#if thin.length}；
		{thin.map((r) => r.label).join('、')}有周次少于 100 条，那一周的分位几乎等于均值，不要当结论{/if}。
	{#if !pages}详情页无路由级 vitals 样本，不列。{/if}原始响应在 <code>{weekly.meta.rawFiles}</code>，由 <code>fetch-hotel-lcp-weekly.cjs</code> 取数并逐文件 verify；
	本表只搬字段，不补点、不二次聚合。
</p>

<style>
	.weekly-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 8px 16px 6px;
	}
	.scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 13px;
	}
	th,
	td {
		text-align: left;
		padding: 9px 8px;
		border-bottom: 1px solid var(--border);
		vertical-align: middle;
	}
	thead th {
		color: var(--muted);
		font-size: 12px;
		font-weight: 500;
		white-space: nowrap;
	}
	tr.group th {
		border-bottom: 1px solid var(--border);
		padding-top: 16px;
	}
	tr.group strong {
		color: var(--fg);
		font-size: 13px;
		margin-right: 8px;
	}
	tr.group .path {
		color: var(--muted);
		font-size: 11px;
		margin-right: 10px;
	}
	tr.group .trend {
		color: var(--muted);
		font-size: 11px;
	}
	tbody th {
		color: var(--fg);
		font-weight: 600;
		white-space: nowrap;
	}
	.num {
		text-align: right;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	tbody td.num {
		font-weight: 600;
		color: var(--fg);
	}
	.gain {
		color: #34d399;
	}
	.loss {
		color: #f87171;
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
	code {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 11px;
		color: var(--fg);
	}
	@media (max-width: 720px) {
		.weekly-card {
			padding: 6px 10px 4px;
		}
	}
</style>
