<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import Chart from './Chart.svelte';
	import type { EChartsOption, ECharts } from 'echarts';

	// 通用接口 TP99 折线图组件。由 gen-api-tp99-chart skill 生成的路由页引用，
	// 避免每个接口复制一份图表逻辑。支持：
	//   - 双口径（dualCaliber=true）：服务端 Excel 口径 + SGM 口径，两线同图对比
	//   - 单口径（dualCaliber=false）：只 SGM 一条线
	//   - 仅服务端（serverOnly=true）：只服务端 Excel 一条线（SGM 无对应接口时用）
	// 通用能力：暗色监控大盘配色、日期快速切换、SGM 采集缺口断线、有效天过滤。

	export let sgmData: SgmData | null = null; // SGM JSON（import 对象），serverOnly 时可省略
	export let title: string; // 图表标题
	export let dualCaliber = false; // true=双口径（需 serverData）
	export let serverOnly = false; // true=只画服务端 Excel（需 serverData，不画 SGM）
	export let serverData: ServerData | null = null; // 服务端口径 JSON
	export let serverSeriesName = '服务端口径 (Excel)';
	export let sgmSeriesName = 'SGM 口径';
	export let showTp90 = false; // 同图再画一条 SGM TP90。服务端 Excel 没有 TP90，不补这条线。
	export let tp90SeriesName = 'SGM TP90';
	export let rangeText = ''; // 副标题范围，空则从数据 meta.range 读
	export let caliberNote = ''; // 底部口径说明，空则用默认

	// SGM 分钟桶：time 是毫秒时间戳
	interface SgmBucket {
		time: number; // ms
		tp99: number;
		tp90?: number;
		avg?: number;
		total?: number;
	}
	interface SgmData {
		meta: { caliber?: string; range?: string };
		data: SgmBucket[];
	}

	// 服务端口径（Excel 解析）：time 是秒时间戳，tp99 可能是浮点
	interface ServerBucket {
		time: number; // 秒
		timeStr: string;
		tp99: number | null;
		tp999?: number | null;
		avg?: number | null;
		max?: number | null;
		total?: number | null;
	}
	interface ServerData {
		meta: { caliber?: string; range?: string };
		data: ServerBucket[];
	}

	let option: EChartsOption = {};
	let loading = true;
	let error = '';
	let stats: { server: number; sgm: number; sgmTp90: number; range: string; sgmGaps: string[] } | null = null;
	let chartInstance: ECharts | null = null;
	let days: { label: string; start: number; end: number }[] = [];
	let activeDay = 'all';
	// datazoom 事件 rAF 合并：getOption() 会深拷贝整个 option（~1.7 万数据点），
	// 拖动滑杆时按 ~10 次/秒触发，不合并会给主线程和 GC 带来无谓压力。每帧最多读一次。
	let dzRaf = 0;

	onDestroy(() => cancelAnimationFrame(dzRaf));

	// 默认口径说明（外部未传 caliberNote 时用）
	$: defaultNote = dualCaliber
		? '服务端口径来自服务端日志统计（Excel），SGM 口径来自 SGM 监控按小时分块查询合并。低频接口分钟 TP99 波动大、尖峰多，属正常现象。SGM 线断开处为该时段无 SGM 分钟桶（真实采集缺口或该分钟无流量），非绘图错误。'
		: serverOnly
			? '服务端口径来自服务端日志统计（Excel）的分钟级原始点。Excel 仅包含有流量的分钟，无流量分钟未补点。低频接口分钟 TP99 波动大、尖峰多，属正常现象。'
			: 'SGM 口径来自 SGM 监控按小时分块查询合并的真分钟桶。低频接口分钟 TP99 波动大、尖峰多，属正常现象。线断开处为该时段无 SGM 分钟桶（真实采集缺口或该分钟无流量），非绘图错误。';
	$: noteText = caliberNote || defaultNote;

	onMount(async () => {
		try {
			// 数据已 import 进 bundle（不再 fetch 静态文件，避免部署不 serve /data/ 时 404）。
			// 双口径取 server + sgm，单口径只取 sgm，serverOnly 只取 server。
			const showServer = dualCaliber || serverOnly;
			const showSgm = !serverOnly;
			if (showServer && !serverData) {
				throw new Error(dualCaliber ? '双口径模式下未提供 serverData' : '仅服务端模式下未提供 serverData');
			}
			if (showSgm && !sgmData) throw new Error('未提供 sgmData');
			const server: ServerData | null = showServer ? serverData : null;
			const sgm: SgmData | null = showSgm ? sgmData : null;

			// 统一成毫秒时间戳。SGM 已是 ms，服务端是秒 → *1000。
			const serverPoints = server
				? server.data
						.filter((b) => b.tp99 != null && b.time != null)
						.map((b) => [b.time * 1000, Math.round(b.tp99!)] as [number, number])
				: [];

			// SGM 点位：先取原始有效点（tp99>0），后续按有效天裁剪后再做缺口断点。
			const sgmRaw = sgm
				? sgm.data
						.filter((b) => b.tp99 > 0 && b.time != null)
						.map((b) => [b.time, Math.round(b.tp99)] as [number, number])
						.sort((a, b) => a[0] - b[0])
				: [];

			// 展示层裁剪：优先按 meta.range 声明区间过滤（排除查询边界的孤立桶，如 10-19 00:00）。
			// 不能用「每天 >=60 点才算有效天」：低频接口一天可能只有几个点，会被整段误删。
			const dayLabelOf = (ms: number) => {
				const d8 = new Date(ms + 8 * 3600 * 1000);
				return `${String(d8.getUTCMonth() + 1).padStart(2, '0')}-${String(d8.getUTCDate()).padStart(2, '0')}`;
			};
			const rangeStr = rangeText || server?.meta.range || sgm!.meta.range || '';
			const parseRangeMs = (s: string): { start: number; end: number } | null => {
				// "20261012 ~ 20261018 (UTC+8)"
				let m = /^(\d{4})(\d{2})(\d{2})\s*~\s*(\d{4})(\d{2})(\d{2})/.exec(s);
				if (m) {
					return {
						start: Date.UTC(+m[1], +m[2] - 1, +m[3]) - 8 * 3600 * 1000,
						end: Date.UTC(+m[4], +m[5] - 1, +m[6] + 1) - 8 * 3600 * 1000
					};
				}
				// "2026-10-12 00:00:00 ~ 2026-10-18 23:59:00" 或 "2026-10-12 ~ 2026-10-18 (UTC+8)"
				m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T]\d{2}:\d{2}:\d{2})?\s*~\s*(\d{4})-(\d{2})-(\d{2})/.exec(s);
				if (m) {
					return {
						start: Date.UTC(+m[1], +m[2] - 1, +m[3]) - 8 * 3600 * 1000,
						end: Date.UTC(+m[4], +m[5] - 1, +m[6] + 1) - 8 * 3600 * 1000
					};
				}
				return null;
			};
			const bounds = parseRangeMs(rangeStr);
			let inScope: (t: number) => boolean;
			if (bounds) {
				inScope = (t) => t >= bounds.start && t < bounds.end;
			} else {
				// 兼容无法解析 range 的旧数据：退回按自然日点数剔除孤立边界桶。
				const DAY_MIN_POINTS = 60;
				const dayCounts = new Map<string, number>();
				for (const p of [...serverPoints, ...sgmRaw]) {
					const k = dayLabelOf(p[0]);
					dayCounts.set(k, (dayCounts.get(k) ?? 0) + 1);
				}
				const validDays = new Set(
					[...dayCounts.entries()].filter(([, n]) => n >= DAY_MIN_POINTS).map(([k]) => k)
				);
				inScope = (t) => validDays.has(dayLabelOf(t));
			}
			const serverValid = serverPoints.filter((p) => inScope(p[0]));
			const sgmValid = sgmRaw.filter((p) => inScope(p[0]));

			// SGM 点位：检测大时间缺口并在缺口处插入 null 让折线断开。
			// 但 SGM 对「该分钟没有请求」也会返回 tp99=0 的点（会被上面过滤掉），
			// 这种空档不是采集缺口。只有原始点里两段之间完全没有点时，才判定为真实采集缺口断线。
			const sgmAllTimes = sgm!.data
				.filter(
					(b: any) =>
						b.time != null && (!bounds || (b.time >= bounds.start && b.time < bounds.end))
				)
				.map((b: any) => b.time as number)
				.sort((a: number, b: number) => a - b);
			function hasRawBetween(a: number, b: number): boolean {
				let lo = 0;
				let hi = sgmAllTimes.length;
				while (lo < hi) {
					const mid = (lo + hi) >> 1;
					if (sgmAllTimes[mid] <= a) lo = mid + 1;
					else hi = mid;
				}
				return lo < sgmAllTimes.length && sgmAllTimes[lo] < b;
			}

			// SGM 点位：检测大时间缺口（>10 分钟无数据），在缺口处插入 null 让折线断开，
			// 避免跨越 SGM 采集缺口连成一条误导性的连续线。
			const GAP_MS = 10 * 60 * 1000; // 10 分钟
			const withGaps = (points: [number, number][]) => {
				const out: ([number, number] | [number, null])[] = [];
				for (let i = 0; i < points.length; i++) {
					if (i > 0 && points[i][0] - points[i - 1][0] > GAP_MS) {
						out.push([points[i - 1][0] + 1, null]);
						out.push([points[i][0] - 1, null]);
					}
					out.push(points[i]);
				}
				return out;
			};
			const sgmPoints = withGaps(sgmValid);
			const tp90Valid = showTp90
				? sgm!.data
						.filter((b) => (b.tp90 ?? 0) > 0 && b.time != null && inScope(b.time))
						.map((b) => [b.time, Math.round(b.tp90!)] as [number, number])
						.sort((a, b) => a[0] - b[0])
				: [];
			const tp90Points = withGaps(tp90Valid);

			// SGM 数据完整性信息（采集缺口）
			const sgmMeta = sgm
				? (sgm.meta as { dataIntegrity?: { missingHours?: string[]; missingHoursNote?: string } })
				: null;
			const sgmGaps = sgmMeta?.dataIntegrity?.missingHours || [];

			stats = {
				server: serverValid.length,
				sgm: sgmValid.length,
				sgmTp90: tp90Valid.length,
				range: rangeText || server?.meta.range || sgm!.meta.range || '',
				sgmGaps
			};

			// 日期快速切换：按有效天的 UTC+8 自然日生成缩放区间（startValue/endValue 精确到 ms）
			const dayStart = new Map<string, number>();
			for (const p of [...serverValid, ...sgmValid]) {
				const label = dayLabelOf(p[0]);
				if (!dayStart.has(label)) {
					const d8 = new Date(p[0] + 8 * 3600 * 1000);
					const start = Date.UTC(d8.getUTCFullYear(), d8.getUTCMonth(), d8.getUTCDate()) - 8 * 3600 * 1000;
					dayStart.set(label, start);
				}
			}
			days = [...dayStart.entries()]
				.map(([label, start]) => ({ label, start, end: start + 24 * 3600 * 1000 }))
				.sort((a, b) => a.start - b.start);

			// 暗色监控大盘配色：坐标轴/网格用低对比暗灰，数据线用高饱和亮色。
			// 颜色与 layout 的 CSS 变量对齐（--muted/--border/--fg）。
			const C = {
				fg: '#e6e8eb',
				muted: '#8b939d',
				border: '#2a323d',
				server: '#60a5fa',
				sgm: '#fb923c',
				tp90: '#4dd0e1'
			};
			const series: any[] = [];
			if (showServer) {
				series.push({
					name: serverSeriesName,
					type: 'line',
					data: serverValid,
					showSymbol: false,
					smooth: false,
					connectNulls: false,
					lineStyle: { width: 1.3, color: C.server },
					itemStyle: { color: C.server },
					emphasis: { focus: 'series' }
				});
			}
			if (showSgm) {
				series.push({
					name: sgmSeriesName,
					type: 'line',
					data: sgmPoints,
					showSymbol: false,
					smooth: false,
					connectNulls: false,
					lineStyle: { width: 1.3, color: C.sgm },
					itemStyle: { color: C.sgm },
					emphasis: { focus: 'series' }
				});
			}

			const caliberLabel = serverOnly ? '服务端统计 (Excel)' : dualCaliber ? '服务端统计 vs SGM 监控' : 'SGM 监控';
			const legendData = serverOnly
				? [serverSeriesName]
				: dualCaliber
					? [serverSeriesName, sgmSeriesName]
					: [sgmSeriesName];

			if (showTp90) {
				series.push({
					name: tp90SeriesName,
					type: 'line',
					data: tp90Points,
					showSymbol: false,
					smooth: false,
					connectNulls: false,
					lineStyle: { width: 1.3, color: C.tp90 },
					itemStyle: { color: C.tp90 },
					emphasis: { focus: 'series' }
				});
			}

			option = {
				title: {
					text: title,
					subtext: stats.range ? `${caliberLabel} · ${stats.range}` : caliberLabel,
					left: 'center',
					textStyle: { color: C.fg, fontSize: 15, fontWeight: 600 },
					subtextStyle: { color: C.muted, fontSize: 12 }
				},
				tooltip: {
					trigger: 'axis',
					axisPointer: { type: 'line', lineStyle: { color: C.muted, type: 'dashed' } },
					backgroundColor: '#0f1419',
					borderColor: C.border,
					borderWidth: 1,
					textStyle: { color: C.fg, fontSize: 12 },
					valueFormatter: (v) => (v == null ? '— (缺口)' : v + ' ms')
				},
				legend: {
					data: [
            ...legendData,
						...(showTp90 ? [tp90SeriesName] : [])
					],
					top: 52,
					left: 'center',
					textStyle: { color: C.muted, fontSize: 12 },
					inactiveColor: '#4a5260'
				},
				grid: { left: 64, right: 24, top: 90, bottom: 64 },
				dataZoom: [
					{ type: 'inside', start: 0, end: 100 },
					{
						type: 'slider',
						start: 0,
						end: 100,
						height: 20,
						bottom: 8,
						borderColor: 'transparent',
						backgroundColor: '#0f1419',
						fillerColor: 'rgba(77, 208, 225, 0.12)',
						handleStyle: { color: C.muted, borderColor: C.muted },
						moveHandleStyle: { color: C.muted },
						textStyle: { color: C.muted },
						dataBackground: { lineStyle: { color: C.border }, areaStyle: { color: C.border } },
						selectedDataBackground: { lineStyle: { color: C.sgm }, areaStyle: { color: C.sgm } }
					}
				],
				xAxis: {
					type: 'time',
					axisLine: { lineStyle: { color: C.border } },
					axisTick: { lineStyle: { color: C.border } },
					axisLabel: {
						color: C.muted,
						formatter: (v: number) => {
							const d = new Date(v + 8 * 3600 * 1000); // UTC+8 显示
							return `${d.getUTCDate()}日 ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
						}
					},
					splitLine: { show: false }
				},
				yAxis: {
					type: 'value',
					name: 'TP99 (ms)',
					nameTextStyle: { color: C.muted, fontSize: 11 },
					scale: true,
					axisLine: { show: false },
					axisTick: { show: false },
					axisLabel: { color: C.muted, formatter: '{value}' },
					splitLine: { lineStyle: { color: C.border, type: 'dashed' } }
				},
				series
			};
			loading = false;
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
			loading = false;
		}
	});

	// Chart 实例就绪：缓存实例 + 监听 datazoom 同步按钮高亮
	function handleReady(c: ECharts) {
		chartInstance = c;
		c.on('datazoom', () => {
			// rAF 合并：一帧内多次 datazoom 只读一次 getOption（深拷贝，昂贵）
			cancelAnimationFrame(dzRaf);
			dzRaf = requestAnimationFrame(() => {
				const dz = (c.getOption() as EChartsOption & { dataZoom?: any[] })?.dataZoom?.[0];
				if (!dz) return;
				if (dz.start === 0 && dz.end === 100) {
					activeDay = 'all';
					return;
				}
				// 按窗口起始值归属的自然日判定，而不是与 day.start/end 精确比对：
				// ECharts 会把窗口边界吸附到相邻数据点（如低峰接口当天 00:04 才有首个点，
				// 窗口起点会从 00:00 变为 00:04），两端精确比对会丢失按钮高亮。
				const startValue = Number(dz.startValue);
				const match = Number.isFinite(startValue)
					? days.find((d) => startValue >= d.start - 60000 && startValue < d.end)
					: undefined;
				activeDay = match ? match.label : '';
			});
		});
	}

	function zoomTo(day: { label: string; start: number; end: number }) {
		chartInstance?.dispatchAction({ type: 'dataZoom', startValue: day.start, endValue: day.end });
		activeDay = day.label;
	}

	function zoomAll() {
		chartInstance?.dispatchAction({ type: 'dataZoom', start: 0, end: 100 });
		activeDay = 'all';
	}
</script>

<div class="compare-card">
	{#if loading}
		<div class="state">⏳ 加载分钟级数据…</div>
	{:else if error}
		<div class="state error">
			⚠️ {error}
			{#if error.includes('SGM')}
				<br /><span class="hint">SGM 数据由 sgm-fetch skill 生成中，稍后刷新即可。</span>
			{/if}
		</div>
	{:else}
		{#if stats}
			<div class="legend-bar">
				{#if dualCaliber || serverOnly}
					<span class="chip server">{serverSeriesName} {stats.server} 点</span>
				{/if}
				<span class="chip sgm">{sgmSeriesName} {stats.sgm} 点</span>
				{#if showTp90}
					<span class="chip tp90">{tp90SeriesName} {stats.sgmTp90} 点</span>
				{/if}
				<span class="range">{stats.range}</span>
			</div>
		{/if}
		<Chart {option} height="460px" onReady={handleReady} />
		{#if days.length}
			<div class="day-toolbar">
				<button class="day-btn" class:active={activeDay === 'all'} on:click={zoomAll}>全部</button>
				{#each days as day (day.label)}
					<button
						class="day-btn"
						class:active={activeDay === day.label}
						on:click={() => zoomTo(day)}>{day.label}</button
					>
				{/each}
			</div>
		{/if}
		{#if stats && stats.sgmGaps.length}
			<div class="gap-warn">
				⚠️ SGM 采集缺口（{stats.sgmGaps.length} 小时无数据，图中橙色线断开处）：
				{stats.sgmGaps.join('、')}。该时段 SGM 无数据，为真实采集缺口，非绘图错误。
			</div>
		{/if}
		<p class="caliber-note">
			{noteText}
		</p>
	{/if}
</div>

<style>
	.compare-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 20px;
	}
	.state {
		padding: 60px 0;
		text-align: center;
		color: var(--muted);
		font-size: 15px;
	}
	.state.error {
		color: #dc2626;
	}
	.hint {
		font-size: 13px;
		color: var(--muted);
	}
	.legend-bar {
		display: flex;
		gap: 12px;
		align-items: center;
		flex-wrap: wrap;
		margin-bottom: 12px;
	}
	.chip {
		font-size: 12px;
		padding: 3px 10px;
		border-radius: 999px;
		font-weight: 500;
	}
	.chip.server {
		background: rgba(96, 165, 250, 0.14);
		color: #60a5fa;
	}
	.chip.sgm {
		background: rgba(251, 146, 60, 0.14);
		color: #fb923c;
	}
	.chip.tp90 {
		background: rgba(77, 208, 225, 0.14);
		color: #4dd0e1;
	}
	.range {
		font-size: 12px;
		color: var(--muted);
		margin-left: auto;
	}
	.caliber-note {
		font-size: 12px;
		color: var(--muted);
		margin: 12px 0 0;
		line-height: 1.6;
	}
	.day-toolbar {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
		margin: 12px 0 0;
	}
	.day-btn {
		font-size: 12px;
		padding: 4px 12px;
		border: 1px solid var(--border);
		background: transparent;
		color: var(--muted);
		border-radius: 6px;
		cursor: pointer;
		font-family: inherit;
		transition: color 0.15s, border-color 0.15s, background 0.15s;
	}
	.day-btn:hover {
		color: var(--fg);
		border-color: #4a5260;
	}
	.day-btn.active {
		background: rgba(77, 208, 225, 0.14);
		color: var(--accent);
		border-color: rgba(77, 208, 225, 0.4);
		font-weight: 500;
	}
	.day-btn:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.gap-warn {
		font-size: 12px;
		color: #fbbf24;
		background: rgba(251, 191, 36, 0.1);
		border: 1px solid rgba(251, 191, 36, 0.28);
		border-radius: 6px;
		padding: 8px 12px;
		margin: 12px 0 0;
		line-height: 1.6;
	}
</style>
