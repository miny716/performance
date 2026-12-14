<script lang="ts">
	import Chart from './Chart.svelte';
	import type { EChartsOption } from 'echarts';
	import { PERF_DATE, type PageAggregate } from '$lib/data/hotel-perf';
	import { API_CHAIN_DATE_LABEL, PAGE_API_CHAIN, type PageApiChain } from '$lib/data/hotel-api-chain';

	// 页面四段耗时：请求资源 → 代码执行&准备参数 → 接口耗时 → 逻辑处理&渲染。
	// 前两段与渲染段来自 page_metric 加权均值，接口段为该页首屏串行接口链合计（api_metric 接口均值，
	// 与页面数据同窗口）。四段在浏览器里并行，堆叠长度是量级对比，不是串行累加，实测总耗时见左侧轴标签。

	export let rows: PageAggregate[] = [];
	/** 接口链（结构与节点耗时随窗口注入），key 与 rows[].key 对齐。 */
	export let chains: Record<string, PageApiChain> = PAGE_API_CHAIN;
	/** 页面分段的统计窗口，显示在副标题与口径里。 */
	export let windowLabel = PERF_DATE;
	/** 接口节点耗时的统计窗口。 */
	export let chainDateLabel = API_CHAIN_DATE_LABEL;
	/** 额外口径说明（如当日异常小时）。 */
	export let extraNote = '';

	const C = {
		fg: '#e6e8eb',
		muted: '#8b939d',
		border: '#2a323d'
	};

	type PhaseKey = 'req' | 'code' | 'api' | 'render';

	const PHASES: { key: PhaseKey; label: string; color: string; desc: string }[] = [
		{ key: 'req', label: '请求资源', color: '#60a5fa', desc: 'DNS + TCP/TLS + 首字节 + 资源加载' },
		{ key: 'code', label: '代码执行&准备参数', color: '#4dd0e1', desc: 'DOM 解析与脚本执行（domTimeAvg）' },
		{ key: 'api', label: '接口耗时', color: '#fb923c', desc: '首屏串行接口链合计（串行相加、并行取最大）' },
		{ key: 'render', label: '逻辑处理&渲染', color: '#a78bfa', desc: '白屏 → onLoad（异步接口等待、渲染、资源补齐）' }
	];

	function chainOf(r: PageAggregate): PageApiChain | null {
		return chains[r.key] ?? null;
	}

	function phaseValue(r: PageAggregate, key: PhaseKey): number {
		switch (key) {
			case 'req':
				return r.dns + r.connect + r.firstByte + r.res;
			case 'code':
				return r.dom;
			case 'api':
				return chainOf(r)?.critical ?? 0;
			case 'render':
				return Math.max(r.cost - r.fpt, 0);
		}
	}

	const byLabel = new Map(rows.map((r) => [r.label, r]));

	function chainLines(chain: PageApiChain): string[] {
		return chain.steps.map((s) => {
			const withData = s.nodes.filter((n) => n.avg != null).sort((a, b) => (b.avg as number) - (a.avg as number));
			if (!withData.length) {
				const names = s.nodes.map((n) => n.label).join(' / ');
				return `<div style="white-space:normal;color:#8b939d">→ ${names} 未采集</div>`;
			}
			const top = withData[0];
			const tail =
				withData.length > 1
					? ` <span style="color:${C.muted}">（并行 ×${withData.length}，取最大）</span>`
					: '';
			return `<div style="white-space:normal;color:${C.fg}">→ ${top.label} ${Math.round(top.avg as number)}ms${tail}</div>`;
		});
	}

	const option: EChartsOption = {
		title: {
			text: '页面四段耗时（加权均值）',
			subtext: `${windowLabel} · 按 请求资源 → 代码执行&准备参数 → 接口耗时 → 逻辑处理&渲染 排列；四段独立统计，非串行累加`,
			left: 'center',
			textStyle: { color: C.fg, fontSize: 15, fontWeight: 600 },
			subtextStyle: { color: C.muted, fontSize: 12 }
		},
		tooltip: {
			trigger: 'axis',
			confine: true,
			extraCssText: 'max-width: 420px; max-height: 400px; overflow-y: auto;',
			axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(255,255,255,0.04)' } },
			backgroundColor: '#0f1419',
			borderColor: C.border,
			borderWidth: 1,
			textStyle: { color: C.fg, fontSize: 12 },
			formatter: (params: any) => {
				const list = Array.isArray(params) ? params : [params];
				if (!list.length) return '';
				const row = rows[list[0].dataIndex];
				if (!row) return '';
				const chain = chainOf(row);
				const lines = [
					`<div style="font-weight:600;margin-bottom:4px">${row.label} <span style="color:${C.muted};font-weight:400">${row.loads.toLocaleString()} 次加载</span></div>`
				];
				for (const p of PHASES) {
					const v = phaseValue(row, p.key);
					const missing = p.key === 'api' && !chain;
					lines.push(
						`<div style="display:flex;gap:14px;justify-content:space-between"><span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${p.color};margin-right:6px"></i>${p.label}</span><b>${
							missing ? '<span style="color:#8b939d;font-weight:400">未采集</span>' : Math.round(v) + ' ms'
						}</b></div>`
					);
				}
				lines.push(
					`<div style="margin-top:4px;padding-top:4px;border-top:1px solid ${C.border};color:${C.muted}">实测总耗时（onLoad）：${Math.round(row.cost)} ms · 白屏：${Math.round(row.fpt)} ms</div>`
				);
				if (chain) {
					lines.push(
						`<div style="margin-top:6px;padding-top:6px;border-top:1px solid ${C.border};color:${C.muted}">首屏接口链（${chainDateLabel} 接口均值，→ 串行、· 并行）${chain.incomplete ? '，含未采集节点' : ''}</div>`,
						...chainLines(chain),
						`<div style="color:${C.muted};margin-top:2px">串行合计 ${Math.round(chain.critical)} ms${chain.incomplete ? '（偏小）' : ''}</div>`
					);
				}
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
		grid: { left: 172, right: 40, top: 96, bottom: 30 },
		xAxis: {
			type: 'value',
			name: 'ms',
			nameTextStyle: { color: C.muted, fontSize: 11 },
			axisLine: { show: false },
			axisTick: { show: false },
			axisLabel: { color: C.muted },
			splitLine: { lineStyle: { color: C.border, type: 'dashed' } }
		},
		yAxis: {
			type: 'category',
			inverse: true,
			data: rows.map((r) => r.label),
			axisLine: { lineStyle: { color: C.border } },
			axisTick: { show: false },
			axisLabel: {
				color: C.fg,
				fontSize: 11,
				lineHeight: 16,
				formatter: (value: string) => {
					const row = byLabel.get(value);
					return row ? `${value}\n${row.loads.toLocaleString()}次 · 实测 ${Math.round(row.cost)}ms` : value;
				}
			}
		},
		series: PHASES.map((p) => ({
			name: p.label,
			type: 'bar' as const,
			stack: 'phase',
			barMaxWidth: 26,
			itemStyle: { color: p.color },
			emphasis: { focus: 'series' as const },
			data: rows.map((r) => Math.round(phaseValue(r, p.key)))
		}))
	};
</script>

<div class="perf-card">
	<Chart {option} height="460px" />
	<p class="note">
		<strong>口径：</strong>请求资源 = DNS + TCP/TLS + 首字节 + 资源加载；代码执行&准备参数 = DOM 解析均值（domTimeAvg）；
		逻辑处理&渲染 = 白屏 → onLoad。页面分段统计窗口 {windowLabel}，按日桶 total 加权（等价于窗口内逐次加载平均）。
		接口耗时 = 该页首屏串行接口链合计，结构按 10-30 接口清单，串行步骤相加、并行步骤取最大，
		节点耗时取 {chainDateLabel} 接口均值（api_metric，全量调用均值，不是首屏单次调用）。
		「可用场景」「成本中心初始化」在 SGM 接口总览中没有对应接口，链合计偏小；应用整体与酒店订单页无首屏接口链，该段留空。
		条件接口（jwt、第二页 search、直接进入详情等）不计入链，避免与常规路径重复计算。
		四段在浏览器中并行，长度相加会大于实测总耗时（见左侧轴标签），不能当串行瀑布图用。
		{extraNote}
	</p>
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
		line-height: 1.7;
	}
	.note strong {
		color: var(--fg);
		font-weight: 600;
	}
</style>
