<script lang="ts">
	import {
		INIT_RELEASE_LABEL,
		INIT_AGG_PATH,
		INIT_AGG_SOURCE,
		INIT_COMPARE_LABEL,
		INIT_SCENARIOS,
		INIT_AFTER_AVG,
		AGG_SINGLE_COMPARE,
		AGG_INIT_COMPARE,
		AGG_FIELDS,
		INIT_HOURLY,
		INIT_TP_MISSING,
		INIT_UNMIGRATED,
		INIT_PV_COMPARE,
		INIT_CALL_DELTA_RANGE
	} from '$lib/data/hotel-init-aggregate';

	// 接口聚合优化（getInitInfo）上线前后对比。原有首屏串行接口链不变，这里只做增量对比。
	// 优化前链路耗时取 10-29 上线前同时段的单接口均值，优化后取 10-30 同时段聚合接口均值。

	const ms = (v: number | null) => (v == null ? '—' : `${Math.round(v)} ms`);
	const pct = (v: number | null) => (v == null ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`);
	const retryOf = (key: string) => AGG_FIELDS.find((f) => f.key === key)?.retry ?? '';
	const fieldOf = (key: string) => AGG_FIELDS.find((f) => f.key === key)?.field ?? '';
	const maxHourly = Math.max(1, ...INIT_HOURLY.map((h) => h.total));
</script>

<div class="perf-card">
	<p class="head">
		<strong>{INIT_AGG_PATH}</strong>
		<span>上线 {INIT_RELEASE_LABEL}</span>
		<span>{INIT_AGG_SOURCE}</span>
	</p>

	<h3>一、首屏聚合段：优化前串行链 vs 优化后单次聚合</h3>
	<table>
		<thead>
			<tr>
				<th>页面 / 场景</th>
				<th>优化前（→ 串行 · 并行）</th>
				<th class="num">优化前</th>
				<th>优化后</th>
				<th class="num">优化后</th>
				<th class="num">节省</th>
			</tr>
		</thead>
		<tbody>
			{#each INIT_SCENARIOS as s (s.id)}
				<tr>
					<th scope="row">
						{s.page}
						<small>{s.scene}</small>
						<small class="src">{s.source}</small>
					</th>
					<td>
						<div class="chain">
							{#each s.steps as step, i (step.group)}
								{#if i > 0}<span class="arrow">→</span>{/if}
								<span class="group">
									{#each step.nodes as node, j (node.key)}
										{#if j > 0}<span class="sep">·</span>{/if}
										<span class="chip" title={`${fieldOf(node.key)} · 降级重试走 ${retryOf(node.key)}`}>
											{node.key}
											{#if node.avg != null}<b>{Math.round(node.avg)}</b>{:else}<em>未采集</em>{/if}
										</span>
									{/each}
									{#if step.nodes.length > 1}
										<span class="par">并行 ×{step.nodes.length} 取 {Math.round(step.cost)}ms</span>
									{/if}
								</span>
							{/each}
						</div>
						{#if s.note}<p class="sub">{s.note}</p>{/if}
					</td>
					<td class="num">
						{ms(s.beforeCost)}
						<small>{s.beforeReq} 个请求</small>
					</td>
					<td>
						<span class="chip agg">
							getInitInfo
							{#if INIT_AFTER_AVG != null}<b>{Math.round(INIT_AFTER_AVG)}</b>{:else}<em>未采集</em>{/if}
						</span>
					</td>
					<td class="num">
						{ms(s.afterCost)}
						<small>{s.initCalls} 个请求</small>
					</td>
					<td class="num" class:gain={(s.saved ?? 0) > 0} class:loss={(s.saved ?? 0) < 0}>
						{s.saved == null ? '—' : `${s.saved > 0 ? '-' : '+'}${Math.abs(Math.round(s.saved))} ms`}
						<small>{s.savedPct == null ? '—' : `${s.savedPct.toFixed(0)}%`}</small>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
	<p class="note">
		<strong>口径：</strong>优化前耗时用 10-29 上线前同时段（00:00~12:59）各单接口 total 加权均值，
		串行组相加、并行组取组内最大；优化后用 10-30 同时段 getInitInfo 均值 {ms(INIT_AFTER_AVG)}。
		场景结构来自 Home.js / Jump.js / HotelList.js 实际传入的 apiNames，未纳入聚合的接口（findByTravelTypeAndUserId、
		findRankApprove、canPay、可用场景、差标）不在本表范围，原有接口链一节仍是完整首屏链。
	</p>

	<h3>二、被聚合单接口的调用量与耗时（{INIT_COMPARE_LABEL}）</h3>
	<table>
		<thead>
			<tr>
				<th>接口</th>
				<th class="num">上线前调用</th>
				<th class="num">上线前均值</th>
				<th class="num">上线后调用</th>
				<th class="num">上线后均值</th>
				<th class="num">调用量变化</th>
			</tr>
		</thead>
		<tbody>
			{#each AGG_SINGLE_COMPARE as r (r.key)}
				<tr>
					<th scope="row">
						{r.label}
						<small class="src">{r.serverPath}</small>
					</th>
					<td class="num">{r.beforeCalls.toLocaleString()}</td>
					<td class="num">{ms(r.beforeAvg)}</td>
					<td class="num">{r.afterCalls.toLocaleString()}</td>
					<td class="num">{ms(r.afterAvg)}</td>
					<td class="num" class:gain={(r.callDeltaPct ?? 0) < 0}>{pct(r.callDeltaPct)}</td>
				</tr>
			{/each}
			<tr class="agg-row">
				<th scope="row">
					{AGG_INIT_COMPARE.label}
					<small class="src">{AGG_INIT_COMPARE.serverPath}</small>
				</th>
				<td class="num">{AGG_INIT_COMPARE.beforeCalls.toLocaleString()}</td>
				<td class="num">{ms(AGG_INIT_COMPARE.beforeAvg)}</td>
				<td class="num">{AGG_INIT_COMPARE.afterCalls.toLocaleString()}</td>
				<td class="num">{ms(AGG_INIT_COMPARE.afterAvg)}</td>
				<td class="num">新增</td>
			</tr>
		</tbody>
	</table>
	<p class="note">
		<strong>读法：</strong>7 个单接口调用量同时段{#if INIT_CALL_DELTA_RANGE}变化
		{INIT_CALL_DELTA_RANGE.min.toFixed(1)}% ~ {INIT_CALL_DELTA_RANGE.max.toFixed(1)}%{:else}变化{/if}，getInitInfo 从 0 涨到
		{AGG_INIT_COMPARE.afterCalls.toLocaleString()} 次，方向与聚合一致。但同时段页面 PV 本身也在回落（见下表对照组），
		所以降幅不能全部归因于聚合，只能作为「聚合已生效」的证据，不能直接当作流量收益。
		单接口也不会归零：{INIT_UNMIGRATED.join(' / ')} 未改造，仍走原单接口，聚合失败时还会降级回单接口。
	</p>

	<h3>三、对照组：同时段页面 PV</h3>
	<table>
		<thead>
			<tr>
				<th>页面</th>
				<th class="num">上线前 PV</th>
				<th class="num">上线后 PV</th>
				<th class="num">变化</th>
			</tr>
		</thead>
		<tbody>
			{#each INIT_PV_COMPARE as p (p.page)}
				<tr>
					<th scope="row">{p.page}</th>
					<td class="num">{p.before.toLocaleString()}</td>
					<td class="num">{p.after.toLocaleString()}</td>
					<td class="num">{pct(p.deltaPct)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
	<p class="note">
		<strong>为什么要看它：</strong>PV 来自 SGM page_metric 同时段同口径。只有「单接口降幅明显大于 PV 降幅」才说明聚合真的替掉了请求；
		若两者降幅接近，更可能只是流量回落。本表不参与收益计算，只用于归因校准。
	</p>

	<h3>四、getInitInfo 上线后小时明细</h3>
	<div class="bars">
		{#each INIT_HOURLY as h (h.time)}
			<div class="bar-row">
				<span class="bar-label">{h.label}</span>
				<span class="bar-track"><span class="bar-fill" style={`width:${(h.total / maxHourly) * 100}%`}></span></span>
				<span class="bar-val">{h.total} 次 · {h.avg} ms{#if h.fail > 0}<em class="fail"> · 失败 {h.fail}</em>{/if}</span>
			</div>
		{/each}
	</div>
	<p class="note">
		<strong>局限：</strong>上线时间为 21:38，10-29 当天只有尾部零星流量，可比的「上线后」只有 10-30 的
		00:00~12:59，样本量仍小。{#if INIT_TP_MISSING}SGM 对该接口未返回 tp90/tp99（恒为 0），本节所有对比只能用均值，
		无法判断长尾是否变差；{/if}另外 60s 粒度跨天查询会被 SGM 聚合回小时桶，拿不到更细分位。
		结论稳定性需等 10-31 之后再取一次整天数据复核。
	</p>
</div>

<style>
	.perf-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 14px 20px 12px;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 14px;
		align-items: baseline;
		margin: 0 0 6px;
		font-size: 12px;
		color: var(--muted);
	}
	.head strong {
		color: var(--fg);
		font-size: 13px;
	}
	h3 {
		font-size: 13px;
		font-weight: 600;
		color: var(--fg);
		margin: 18px 0 6px;
	}
	h3:first-of-type {
		margin-top: 10px;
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
		vertical-align: top;
	}
	thead th {
		color: var(--muted);
		font-size: 12px;
		font-weight: 500;
	}
	tbody th {
		color: var(--fg);
		font-weight: 600;
		width: 150px;
	}
	tbody th small,
	td.num small {
		display: block;
		color: var(--muted);
		font-weight: 400;
		font-size: 11px;
		margin-top: 2px;
	}
	.src {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		word-break: break-all;
	}
	.num {
		text-align: right;
		white-space: nowrap;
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
	.agg-row th,
	.agg-row td {
		background: rgba(251, 146, 60, 0.07);
	}
	.chain {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 6px;
	}
	.group {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
	}
	.arrow,
	.sep {
		color: var(--muted);
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 2px 7px;
		border: 1px solid var(--border);
		border-radius: 6px;
		background: rgba(255, 255, 255, 0.02);
		color: var(--fg);
		font-size: 12px;
		white-space: nowrap;
	}
	.chip b {
		color: #fb923c;
		font-weight: 600;
	}
	.chip.agg {
		border-color: #fb923c;
	}
	.chip em {
		font-style: normal;
		font-size: 11px;
		color: var(--muted);
	}
	.par {
		color: var(--muted);
		font-size: 11px;
	}
	.sub {
		margin: 6px 0 0;
		font-size: 11px;
		color: var(--muted);
		line-height: 1.6;
	}
	.bars {
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin-top: 6px;
	}
	.bar-row {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 12px;
	}
	.bar-label {
		width: 90px;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.bar-track {
		flex: 1;
		height: 10px;
		background: rgba(255, 255, 255, 0.05);
		border-radius: 3px;
		overflow: hidden;
	}
	.bar-fill {
		display: block;
		height: 100%;
		background: #fb923c;
	}
	.bar-val {
		width: 190px;
		color: var(--fg);
		white-space: nowrap;
	}
	.fail {
		font-style: normal;
		color: #f87171;
	}
	.note {
		font-size: 12px;
		color: var(--muted);
		margin: 10px 0 0;
		line-height: 1.7;
	}
	.note strong {
		color: var(--fg);
		font-weight: 600;
	}
</style>