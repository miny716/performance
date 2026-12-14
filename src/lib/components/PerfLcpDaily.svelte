<script lang="ts">
	import Chart from './Chart.svelte';
	import type { EChartsOption } from 'echarts';
	import {
		LCP_PAGE_MISSING,
		LCP_SERIES,
		LCP_WINDOW_END,
		LCP_WINDOW_END_IS_PARTIAL,
		LCP_WINDOW_END_LABEL,
		LCP_WINDOW_LABEL,
		type LcpDay,
		type LcpPageSeries
	} from '$lib/data/hotel-perf-window';

	// 每页一张 LCP 日柱：
	// 一天一根柱，只有最高/最低标数字，其余靠悬停；不叠折线、不画阈值与发布参考线。
	// 默认画当日 lcpTP.TP95；metric="mean" 时画当日 lcp 均值。
	// 日桶不带样本数，柱高是当日原值；其他分位 / 均值 / 良好率 / 样本数放在 tooltip 里做对照。

	type LcpMetric = 'p95' | 'mean';

	export let pages: LcpPageSeries[] = LCP_SERIES;
	export let metric: LcpMetric = 'p95';
	export let windowLabel = LCP_WINDOW_LABEL;
	export let showNote = true;
	export let showSamplesOnBar = false;
	export let sourceLabel = 'SGM vitals 日桶';
	/** SGM *TP.TP95 用 TP95；逐条样本排序计算时由调用方传 P95。 */
	export let p95Label: 'TP95' | 'P95' = 'TP95';

	const C = { fg: '#e6e8eb', muted: '#8b939d', border: '#2a323d', bar: 'rgb(214, 39, 40)' };
	const WEEK = '日一二三四五六';
	$: metricLabel = metric === 'mean' ? '均值' : p95Label;

	const ms = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v)} ms`);

	// 日期字符串按 UTC 解析取星期，避免本地时区把 00:00 挪到前一天。
	function weekdayOf(date: string): string {
		const [y, m, d] = date.split('-').map(Number);
		return WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
	}

	function optionOf(
		page: LcpPageSeries,
		selectedMetric: LcpMetric,
		selectedMetricLabel: string,
		seriesWindowLabel: string
	): EChartsOption {
		const days: LcpDay[] = page.days;
		const values = days.map((d) => {
			const value = selectedMetric === 'mean' ? d.lcp : d.tp95;
			return value == null ? null : Math.round(value);
		});
		const present = values.filter((v): v is number => v != null);
		const maxValue = present.length ? Math.max(...present) : 0;
		const minValue = present.length ? Math.min(...present) : 0;

		return {
			title: {
				text: `${page.label} · LCP 每日 ${selectedMetricLabel}`,
				subtext: `BTripHotel · ${page.url} · ${sourceLabel} · ${seriesWindowLabel}`,
				left: 'center',
				textStyle: { color: C.fg, fontSize: 15, fontWeight: 600 },
				subtextStyle: { color: C.muted, fontSize: 12 }
			},
			tooltip: {
				trigger: 'axis',
				axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(139, 147, 157, 0.12)' } },
				backgroundColor: '#0f1419',
				borderColor: C.border,
				borderWidth: 1,
				textStyle: { color: C.fg, fontSize: 12 },
				formatter: (params: any) => {
					const p = Array.isArray(params) ? params[0] : params;
					const d: LcpDay | undefined = days[p?.dataIndex ?? -1];
					if (!d) return '';
					const partial =
						LCP_WINDOW_END_IS_PARTIAL && d.date === LCP_WINDOW_END ? '（部分日）' : '';
					const head = `<div style="font-weight:600;margin-bottom:4px">${d.date}（周${weekdayOf(d.date)}）${partial}</div>`;
					const primary = selectedMetric === 'mean' ? d.lcp : d.tp95;
					if (primary == null) {
						return [head, `<div style="color:${C.muted}">当日无 LCP 样本</div>`].join('');
					}
					const detail =
						selectedMetric === 'mean'
							? `${p95Label} ${ms(d.tp95)} · TP75 ${ms(d.tp75)}`
							: `日均 ${ms(d.lcp)} · TP75 ${ms(d.tp75)}`;
					return [
						head,
						`<div>LCP ${selectedMetricLabel} <b>${ms(primary)}</b></div>`,
						`<div style="color:${C.muted}">${detail}</div>`,
						`<div style="color:${C.muted}">良好率 ${d.goodRate == null ? '—' : d.goodRate.toFixed(1) + '%'}</div>`,
						`<div style="color:${C.muted}">LCP 样本数 ${d.samples == null ? '—' : d.samples}</div>`
					].join('');
				}
			},
			grid: { left: 64, right: 24, top: 76, bottom: 44 },
			xAxis: {
				type: 'category',
				data: days.map(
					(d) =>
						`${d.date.slice(5)}${LCP_WINDOW_END_IS_PARTIAL && d.date === LCP_WINDOW_END ? '*' : ''}`
				),
				axisLine: { lineStyle: { color: C.border } },
				axisTick: { lineStyle: { color: C.border } },
				axisLabel: { color: C.muted, fontSize: 11 },
				splitLine: { show: false }
			},
			yAxis: {
				type: 'value',
				name: 'ms',
				nameTextStyle: { color: C.muted },
				axisLabel: { color: C.muted, fontSize: 11 },
				splitLine: { lineStyle: { color: C.border } }
			},
			series: [
				{
					type: 'bar',
					name: `LCP ${selectedMetricLabel}`,
					barMaxWidth: 34,
					itemStyle: { color: C.bar, borderRadius: [4, 4, 0, 0] },
					data: values,
					label: {
						show: true,
						position: 'top',
						fontSize: 11,
						color: C.fg,
						// 只标最高/最低，其余靠悬停（不做每根都标）
						// eslint-disable-next-line @typescript-eslint/no-explicit-any
						formatter: (p: any) => {
							if (typeof p.value !== 'number') return '';
							const sample = days[p.dataIndex]?.samples;
							if (showSamplesOnBar) {
								return sample == null
									? p.value.toLocaleString('en-US')
									: `${p.value.toLocaleString('en-US')} · n=${sample.toLocaleString('en-US')}`;
							}
							return p.value === maxValue || p.value === minValue
								? p.value.toLocaleString('en-US')
								: '';
						}
					}
				}
			]
		};
	}
</script>

<div class="lcp-grid">
	{#each pages as page (page.key)}
		<div class="lcp-card">
			<Chart option={optionOf(page, metric, metricLabel, windowLabel)} height="320px" />
		</div>
	{/each}
</div>
{#if showNote}
<p class="note">
	{#if metric === 'mean'}
		<strong>口径：</strong>柱高为 SGM vitals_metric 日桶的 LCP <strong>日均值</strong>（{windowLabel}，UTC+8 自然日），
		取日桶 <code>lcp</code> 字段原值；一天一根柱，缺失日留空，不补点。
		{#if LCP_WINDOW_END_IS_PARTIAL}{LCP_WINDOW_END}* 为部分日，不与完整自然日横比。{:else}{LCP_WINDOW_END} 已按完整自然日统计。{/if}
		{p95Label}、TP75、良好率与样本数在 tooltip 里做对照；日均同样受当日 PV 与样本结构影响，横比先看同星期和样本数。
	{:else}
		<strong>口径：</strong>柱高为 SGM vitals_metric 日桶的 LCP <strong>TP95</strong>（{windowLabel}，UTC+8 自然日），
		与全局 TP95 门禁同口径；一天一根柱，缺失日留空，不补点。
		{#if LCP_WINDOW_END_IS_PARTIAL}{LCP_WINDOW_END}* 为部分日，不与完整自然日横比。{:else}{LCP_WINDOW_END} 已按完整自然日统计。{/if}
		日桶本身不带样本数，区间值是各日 TP95 再平均，不是按样本加权；日均、TP75、良好率与样本数在 tooltip 里做对照。
		当日样本很少时 SGM 的分位会退化（列表、下单的 TP75 与 TP95 基本相等即是旁证），这类柱子更接近均值，横比先看同星期与样本数。
		{LCP_PAGE_MISSING.label}页无序列：{LCP_PAGE_MISSING.reason}。
		周维度的合并值见下一节。
	{/if}
</p>
{/if}

<style>
	/* 每页一张图，各占一整行。 */
	.lcp-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 14px;
	}
	.lcp-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 12px 12px 6px;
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
</style>
