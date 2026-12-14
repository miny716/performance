<script lang="ts">
	import saturdayRaw from '../../data/hotel/perf/lcp-saturday-window-20261017-20261114.json';

	interface SaturdayRow {
		date: string;
		samples: number | null;
		lcp: number | null;
		tp50: number | null;
		tp75: number | null;
		tp90: number | null;
		tp95: number | null;
		lcpScore: number | null;
		score: number | null;
	}
	interface PageRow {
		key: string;
		label: string;
		url: string;
		saturdays: SaturdayRow[];
	}
	interface SaturdayData {
		meta: { label: string; fetchedAt: string; rawFiles: string; note: string };
		saturdays: string[];
		pages: PageRow[];
	}

	const data = saturdayRaw as unknown as SaturdayData;
	const ms = (v: number | null | undefined) =>
		v == null ? '—' : `${Math.round(v).toLocaleString('en-US')} ms`;
	const num = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('en-US'));
	const pathOf = (url: string) => url.replace('https://trip.jd.com', '') || '/';

	function diff(cur: number | null, prev: number | null): number | null {
		return cur == null || prev == null ? null : cur - prev;
	}
	function pct(cur: number | null, prev: number | null): number | null {
		return cur == null || prev == null || prev === 0 ? null : ((cur - prev) / prev) * 100;
	}
	const delta = (v: number | null, p: number | null) => {
		if (v == null) return '—';
		const abs = `${v > 0 ? '+' : ''}${Math.round(v).toLocaleString('en-US')} ms`;
		const rel = p == null ? '' : ` / ${p > 0 ? '+' : ''}${p.toFixed(1)}%`;
		return `${abs}${rel}`;
	};

	$: comparison = data.pages.map((page) => {
		const rows = page.saturdays;
		return {
			key: page.key,
			first: rows[0]?.tp95 ?? null,
			last: rows[rows.length - 1]?.tp95 ?? null,
			change: diff(rows[rows.length - 1]?.tp95 ?? null, rows[0]?.tp95 ?? null),
			samples: rows.reduce((sum, row) => sum + (row.samples ?? 0), 0)
		};
	});
	const comparisonOf = (key: string) => comparison.find((row) => row.key === key)!;
</script>

<div class="saturday-card">
	<div class="scroll">
		<table>
			<thead>
				<tr>
					<th>周六</th>
					<th class="num">LCP 样本数</th>
					<th class="num">LCP 均值</th>
					<th class="num">TP50</th>
					<th class="num">TP75</th>
					<th class="num">TP90</th>
					<th class="num">TP95</th>
					<th class="num">TP95 环比</th>
					<th class="num">LCP 得分</th>
				</tr>
			</thead>
			{#each data.pages as page (page.key)}
				{@const c = comparisonOf(page.key)}
				<tbody>
					<tr class="group">
						<th colspan="9">
							<strong>{page.label}</strong>
							<span class="path">{pathOf(page.url)}</span>
							<span class="trend">
								10-17 → 11-14 TP95 {ms(c.first)} → {ms(c.last)}（{delta(c.change, pct(c.last, c.first))}）·
								样本合计 {num(c.samples)}
							</span>
						</th>
					</tr>
					{#each page.saturdays as row, i (row.date)}
						{@const d = i === 0 ? null : diff(row.tp95, page.saturdays[i - 1].tp95)}
						{@const p = i === 0 ? null : pct(row.tp95, page.saturdays[i - 1].tp95)}
						<tr>
							<th scope="row">{row.date.slice(5)}</th>
							<td class="num" class:thin={row.samples != null && row.samples < 30}>
								{num(row.samples)}{#if row.samples != null && row.samples < 30}<span title="少于 30 条，尾部分位参考性弱">*</span>{/if}
							</td>
							<td class="num">{ms(row.lcp)}</td>
							<td class="num">{ms(row.tp50)}</td>
							<td class="num">{ms(row.tp75)}</td>
							<td class="num">{ms(row.tp90)}</td>
							<td class="num strong">{ms(row.tp95)}</td>
							<td class="num" class:gain={d != null && d < 0} class:loss={d != null && d > 0}>
								{delta(d, p)}
							</td>
							<td class="num">{row.lcpScore ?? '—'}</td>
						</tr>
					{/each}
				</tbody>
			{/each}
		</table>
	</div>
</div>
<p class="note">
	<strong>口径：</strong>每行是 <code>vitals_metric/summary</code> 的一个独立窗口，固定为对应周六
	<strong>00:00–17:30（UTC+8）</strong>；TP50 / TP75 / TP90 / TP95 直接取该窗口返回的 <code>lcpTP</code> 字段，
	不是对逐条样本重新排序计算，也不是各日 TP95 再平均。TP95 环比只与上一个周六比，10-17 没有前序窗口。
	<strong>样本量：</strong>带 <code>*</code> 的窗口少于 30 条，分位很容易落到同一档甚至等于单条样本值，
	首页和列表尤其明显，只能看方向，不能把毫秒差当稳定结论。原始响应在
	<code>{data.meta.rawFiles}</code>，逐文件 verify；本表只搬字段，不补点、不二次聚合。
</p>

<style>
	.saturday-card {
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
		color: var(--fg);
	}
	tbody td.num.strong {
		font-weight: 600;
	}
	.thin,
	.thin span {
		color: #fbbf24;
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
		.saturday-card {
			padding: 6px 10px 4px;
		}
	}
</style>
