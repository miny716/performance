<script lang="ts">
	import type { PageAggregate } from '$lib/data/hotel-perf';
	import { API_CHAIN_DATE_LABEL, PAGE_API_CHAIN, type PageApiChain } from '$lib/data/hotel-api-chain';

	// 首屏接口链明细：结构按 10-30 接口清单，节点耗时取注入的接口均值（默认 SGM 接口总览）。
	// 串行步骤（→）相加，并行步骤（·）取最大，得到该页首屏接口段的串行合计。

	export let rows: PageAggregate[] = [];
	export let chains: Record<string, PageApiChain> = PAGE_API_CHAIN;
	export let chainDateLabel = API_CHAIN_DATE_LABEL;

	const withChain = rows.filter((r) => chains[r.key]);
	const withoutChain = rows.filter((r) => !chains[r.key]);
</script>

<div class="perf-card">
	<table>
		<thead>
			<tr>
				<th>页面</th>
				<th>首屏串行接口链（→ 串行 · 并行）</th>
				<th class="total-col">串行合计</th>
			</tr>
		</thead>
		<tbody>
			{#each withChain as row (row.key)}
				{@const chain = chains[row.key]}
				<tr>
					<th scope="row">
						{row.label}
						<small>{row.loads.toLocaleString()} 次加载</small>
					</th>
					<td>
						<div class="chain">
							{#each chain.steps as step, i (step.group)}
								{#if i > 0}<span class="arrow">→</span>{/if}
								<span class="group">
									{#each step.nodes as node, j (node.label)}
										{#if j > 0}<span class="sep">·</span>{/if}
										<span
											class="chip"
											class:missing={node.avg == null}
											title={[node.note, node.missing].filter(Boolean).join('；') || undefined}
										>
											{node.label}
											{#if node.avg != null}<b>{Math.round(node.avg)}</b>{:else}<em>未采集</em>{/if}
										</span>
									{/each}
									{#if step.nodes.filter((n) => n.avg != null).length > 1}
										<span class="par"
											>并行 ×{step.nodes.filter((n) => n.avg != null).length} 取 {Math.round(step.cost)}ms</span
										>
									{/if}
								</span>
							{/each}
						</div>
					</td>
					<td class="total">
						{Math.round(chain.critical)} ms{#if chain.incomplete}<em class="star">*</em>{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
	<p class="note">
		<strong>口径：</strong>结构依据 10-30 五页首屏接口清单（jwt、第二页 search、直接进入详情等条件接口不计入）；
		节点耗时为 {chainDateLabel} 窗口接口均值（api_metric，全量调用均值），与左侧四段图的页面数据同窗口。
		<em>*</em> 表示链中有节点在 SGM 接口总览里没有对应接口，合计偏小（「可用场景」「成本中心初始化」均为多接口/未覆盖）。
		{withoutChain.map((r) => r.label).join(' / ')} 没有首屏接口链清单，未列出。
	</p>
</div>

<style>
	.perf-card {
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 14px 20px 12px;
		margin-top: 14px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 13px;
	}
	th,
	td {
		text-align: left;
		padding: 10px 8px;
		border-bottom: 1px solid var(--border);
		vertical-align: top;
	}
	thead th {
		color: var(--muted);
		font-size: 12px;
		font-weight: 500;
	}
	tbody th {
		white-space: nowrap;
		color: var(--fg);
		font-weight: 600;
		width: 96px;
	}
	tbody th small {
		display: block;
		color: var(--muted);
		font-weight: 400;
		font-size: 11px;
		margin-top: 2px;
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
	.arrow {
		color: var(--muted);
		margin: 0 2px;
	}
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
	.chip.missing {
		color: var(--muted);
		border-style: dashed;
		background: transparent;
	}
	.chip em {
		font-style: normal;
		font-size: 11px;
	}
	.par {
		color: var(--muted);
		font-size: 11px;
	}
	.total-col {
		text-align: right;
		width: 96px;
	}
	.total {
		text-align: right;
		white-space: nowrap;
		color: var(--fg);
		font-weight: 600;
		width: 96px;
	}
	.star {
		color: #fb923c;
		font-style: normal;
		margin-left: 2px;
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
	.note em {
		font-style: normal;
		color: #fb923c;
	}
</style>
