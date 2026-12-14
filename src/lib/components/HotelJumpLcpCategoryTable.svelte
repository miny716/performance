<script lang="ts">
	import raw from '../../data/hotel/perf/jump-lcp-category-daily-20261112-20261125.json';

	interface DayRow {
		date: string;
		realP95: number | null;
		tp95: number | null;
		mean: number | null;
		samples: number;
		activeMinutes: number;
	}
	interface CategorySeries {
		key: string;
		label: string;
		days: DayRow[];
	}
	interface CategoryData {
		meta: {
			window: string;
			verifiedWindows: number;
			unavailableDays: string[];
		};
		days: string[];
		series: CategorySeries[];
	}

	const data = raw as CategoryData;
	const ms = (value: number | null) =>
		value == null ? '—' : `${Math.round(value).toLocaleString('en-US')} ms`;
	const num = (value: number) => value.toLocaleString('en-US');
	const hasData = (day: DayRow) => day.tp95 != null || day.mean != null;
</script>

<div class="table-card">
	<div class="scroll">
		<table>
			<thead>
				<tr>
					<th>日期</th>
					<th class="num">LCP 样本数</th>
					<th class="num">真实 P95</th>
					<th class="num">TP95（分钟桶）</th>
					<th class="num">均值</th>
				</tr>
			</thead>
			{#each data.series as series (series.key)}
				<tbody>
					<tr class="group">
						<th colspan="5">
							<strong>{series.label}</strong>
							<span>{series.key === 'business' ? 'category=0' : 'category 其他值或缺失'}</span>
						</th>
					</tr>
					{#each series.days.filter(hasData) as day (day.date)}
						<tr>
							<th scope="row">{day.date.slice(5)}</th>
							<td class="num strong">{num(day.samples)}</td>
							<td class="num">
								<strong>{ms(day.tp95)}</strong>
								<small>{num(day.activeMinutes)} 个有效分钟</small>
							</td>
							<td class="num">
								<strong>{ms(day.mean)}</strong>
							</td>
						</tr>
					{/each}
				</tbody>
			{/each}
		</table>
	</div>
</div>

<p class="note">
	<strong>LCP 样本数：</strong>当天该场景去重后的 LCP 样本量。
	<strong>真实 P95：</strong>当天全部有效 LCP 样本（LCP &gt; 0 且 ≤ 60000ms）合并后升序排列，按线性插值取第 95 百分位。
	<strong>TP95（分钟桶）：</strong>先将每分钟内的 LCP 样本升序排列，按最近秩取该分钟 TP95；
	再对当天所有有样本分钟的 TP95 做等权算术平均，括号内为有效分钟数。两套 P95 算法不同源，不能横比。
	<strong>均值：</strong>当天全部 LCP 样本的算术平均。
	本次请求窗口为 {data.meta.window}；{data.meta.unavailableDays.join('、')}
	已超出当前 SGM log 原始样本保留窗口，表中不展示、不回填旧结果。
	所有数据来自 SGM <code>log(type=6)</code>，共 {data.meta.verifiedWindows} 个时间窗独立重查验证。
</p>

<style>
	.table-card {
		border: 1px solid var(--border);
		border-radius: 12px;
		background: var(--card);
		overflow: hidden;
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
		padding: 10px 14px;
		border-bottom: 1px solid var(--border);
		text-align: left;
		white-space: nowrap;
	}
	thead th {
		font-size: 12px;
		font-weight: 500;
		color: var(--muted);
		background: rgba(255, 255, 255, 0.025);
	}
	tr.group th {
		padding-top: 14px;
		padding-bottom: 10px;
		background: rgba(77, 208, 225, 0.055);
	}
	tr.group strong {
		margin-right: 9px;
		color: var(--fg);
	}
	tr.group span {
		font-size: 11px;
		font-weight: 400;
		color: var(--muted);
	}
	tbody tr:not(.group) th {
		color: var(--fg);
		font-weight: 600;
	}
	.num {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.num strong {
		display: block;
		color: var(--fg);
		font-weight: 600;
	}
	.num small {
		display: block;
		margin-top: 2px;
		font-size: 10px;
		color: var(--muted);
	}
	.note {
		margin: 10px 0 0;
		font-size: 12px;
		line-height: 1.75;
		color: var(--muted);
	}
	.note strong {
		color: var(--fg);
	}
	.note code {
		color: var(--accent);
	}
</style>
