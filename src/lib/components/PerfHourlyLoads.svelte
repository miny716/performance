<script lang="ts">
	import Chart from './Chart.svelte';
	import type { EChartsOption } from 'echarts';
	import { PERF_DATE, hourlyLoads, hourLabel, type PageRouteMeta } from '$lib/data/hotel-perf';

	// 逐小时加载量：各业务路由堆叠柱 + 应用整体虚线（应用总量还包含链路外页面）。
	// 用于解释高峰小时与分段耗时抬升的时间相关性。

	export let routes: PageRouteMeta[] = [];
	export let title = '逐小时加载量';

	const C = {
		fg: '#e6e8eb',
		muted: '#8b939d',
		border: '#2a323d'
	};

	const PALETTE: Record<string, string> = {
		home: '#60a5fa',
		jump: '#f87171',
		list: '#34d399',
		detailAll: '#a78bfa',
		order: '#fbbf24',
		hotelOrderAll: '#4dd0e1'
	};

	const HOURS = Array.from({ length: 24 }, (_, i) => i);
	const HOUR_LABELS = HOURS.map(hourLabel);
	const APP_LOADS = hourlyLoads('app');

	const bars = routes.filter((r) => r.key !== 'app');

	const option: EChartsOption = {
		title: {
			text: title,
			subtext: `${PERF_DATE} · 堆叠为各业务路由，虚线为应用整体`,
			left: 'center',
			textStyle: { color: C.fg, fontSize: 15, fontWeight: 600 },
			subtextStyle: { color: C.muted, fontSize: 12 }
		},
		tooltip: {
			trigger: 'axis',
			axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(255,255,255,0.04)' } },
			backgroundColor: '#0f1419',
			borderColor: C.border,
			borderWidth: 1,
			textStyle: { color: C.fg, fontSize: 12 },
			formatter: (params: any) => {
				const list = Array.isArray(params) ? params : [params];
				if (!list.length) return '';
				const idx = list[0].dataIndex;
				const lines = [
					`<div style="font-weight:600;margin-bottom:4px">${HOUR_LABELS[idx]}</div>`
				];
				for (const p of list) {
					if (p.seriesName === '应用整体') continue;
					lines.push(
						`<div style="display:flex;gap:14px;justify-content:space-between"><span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${p.color};margin-right:6px"></i>${p.seriesName}</span><b>${p.value ?? 0} 次</b></div>`
					);
				}
				lines.push(
					`<div style="margin-top:4px;padding-top:4px;border-top:1px solid ${C.border}">应用整体：<b>${APP_LOADS[idx] ?? 0}</b> 次</div>`
				);
				return lines.join('');
			}
		},
		legend: {
			top: 52,
			left: 'center',
			textStyle: { color: C.muted, fontSize: 12 },
			inactiveColor: '#4a5260',
			itemWidth: 12,
			itemHeight: 8
		},
		grid: { left: 56, right: 28, top: 94, bottom: 46 },
		xAxis: {
			type: 'category',
			data: HOUR_LABELS,
			axisLine: { lineStyle: { color: C.border } },
			axisTick: { lineStyle: { color: C.border } },
			axisLabel: { color: C.muted, fontSize: 11, interval: 1 },
			splitLine: { show: false }
		},
		yAxis: {
			type: 'value',
			name: '加载次数',
			nameTextStyle: { color: C.muted, fontSize: 11 },
			axisLine: { show: false },
			axisTick: { show: false },
			axisLabel: { color: C.muted },
			splitLine: { lineStyle: { color: C.border, type: 'dashed' } }
		},
		series: [
			...bars.map((r) => ({
				name: r.label,
				type: 'bar' as const,
				stack: 'loads',
				barMaxWidth: 22,
				itemStyle: { color: PALETTE[r.key] ?? C.muted },
				emphasis: { focus: 'series' as const },
				data: hourlyLoads(r.key).map((v) => v ?? 0)
			})),
			{
				name: '应用整体',
				type: 'line' as const,
				data: APP_LOADS,
				showSymbol: false,
				connectNulls: false,
				lineStyle: { width: 1.6, color: C.fg, type: 'dashed' },
				itemStyle: { color: C.fg },
				markArea: {
					silent: true,
					itemStyle: { color: 'rgba(251, 191, 36, 0.06)' },
					data: [[{ xAxis: '17:00' }, { xAxis: '19:00' }]]
				}
			}
		]
	};
</script>

<div class="perf-card">
	<Chart {option} height="340px" />
	<p class="note">17–19 时为全天加载高峰（黄色背景），列表与下单页在此后的 17:00 / 18:00 出现分段耗时抬升。</p>
</div>

<style>
	.perf-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 18px 20px 14px;
	}
	.note {
		font-size: 12px;
		color: var(--muted);
		margin: 4px 0 0;
		line-height: 1.6;
	}
</style>
