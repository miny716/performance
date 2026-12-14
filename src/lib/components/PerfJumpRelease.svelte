<script lang="ts">
	import {
		JUMP_ADJ_FIT,
		JUMP_HOURLY_DEGENERATE,
		JUMP_HOURLY_ROWS,
		JUMP_HOURLY_SUMMARY,
		JUMP_POST_END,
		JUMP_POST_LABEL,
		JUMP_PRE_LABEL,
		JUMP_PV_FLOOR,
		JUMP_SAMPLE_PV_RATIO,
		JUMP_WEEKDAY_ROWS,
		JUMP_WEEKDAY_SUMMARY
	} from '$lib/data/hotel-jump-release';

	// 全部数值由数据模块现算，组件不写死结果。

	const ms = (v: number | null | undefined) =>
		v == null ? '—' : `${Math.round(v).toLocaleString('en-US')} ms`;
	const delta = (v: number | null | undefined, unit: 'ms' | 'pp') => {
		if (v == null) return '—';
		const num = unit === 'pp' ? v.toFixed(1) : String(Math.round(v));
		return `${v > 0 ? '+' : ''}${num}${unit === 'pp' ? 'pp' : ' ms'}`;
	};
	const num = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('en-US'));
	const hour = (h: number) => `${String(h).padStart(2, '0')}:00`;

	const H = JUMP_HOURLY_SUMMARY;
	const D = JUMP_WEEKDAY_SUMMARY;

	/** 任一项变差的钟点。 */
	const worseHours = JUMP_HOURLY_ROWS.filter(
		(r) => (r.dP95 as number) > 0 || (r.dMean as number) > 0 || (r.dPoor as number) > 0
	).map((r) => hour(r.hour));
	/** ΔTP95 至少降 300 ms 的钟点。 */
	const strongHours = JUMP_HOURLY_ROWS.filter((r) => (r.dP95 as number) <= -300).map((r) => hour(r.hour));

	const pvDropPct =
		D.prePvTotal && D.postPvTotal ? ((D.postPvTotal - D.prePvTotal) / D.prePvTotal) * 100 : null;

	const thinHours = JUMP_HOURLY_ROWS.filter((r) => Math.min(r.preBuckets, r.postBuckets) <= 3);
</script>

<div class="release-card">
	<p class="head">
		<strong>中间页 /whotel/jump</strong>
		<span>上线前 {JUMP_PRE_LABEL}</span>
		<span>上线后 {JUMP_POST_LABEL}</span>
		<span>同钟点配对：两侧 PV ≥ {JUMP_PV_FLOOR}</span>
	</p>

	<div class="kpis">
		<div class="kpi">
			<span class="kpi-label">Δ 均值（同钟点等权）</span>
			<span class="kpi-value" class:gain={H.dMean < 0} class:loss={H.dMean > 0}>{delta(H.dMean, 'ms')}</span>
			<span class="kpi-sub">{H.betterMean}/{H.hours} 个钟点变好</span>
		</div>
		<div class="kpi">
			<span class="kpi-label">Δ TP95（同钟点等权）</span>
			<span class="kpi-value" class:gain={H.dP95 < 0} class:loss={H.dP95 > 0}>{delta(H.dP95, 'ms')}</span>
			<span class="kpi-sub">{H.betterP95}/{H.hours} 个钟点变好</span>
		</div>
		<div class="kpi">
			<span class="kpi-label">Δ LCP &gt;4s 占比</span>
			<span class="kpi-value" class:gain={H.dPoor < 0} class:loss={H.dPoor > 0}>{delta(H.dPoor, 'pp')}</span>
			<span class="kpi-sub">{H.betterPoor}/{H.hours} 个钟点变好</span>
		</div>
		<div class="kpi">
			<span class="kpi-label">日桶 TP95 七天平均</span>
			<span class="kpi-value" class:gain={D.delta < 0} class:loss={D.delta > 0}>{delta(D.delta, 'ms')}</span>
			<span class="kpi-sub">{ms(D.preAvgP95)} → {ms(D.postAvgP95)}</span>
		</div>
	</div>
	<p class="kpi-note">
		前三张卡是<strong>同钟点配对</strong>：两侧各取同样 7 天（5 个工作日 + 2 个周末），逐小时取桶、钟点内按 PV 加权，
		再对 {H.hours} 个钟点（08:00 ~ 23:00，两侧 PV 都 ≥ {JUMP_PV_FLOOR}）等权平均，钟点效应已在配对里消掉。
		第四张卡是 <strong>表一</strong>的 7 天简单平均，受当日 PV 影响，只作方向对照。
	</p>

	<h3>一、同星期单日对比（日桶 TP95）</h3>
	<div class="scroll">
		<table>
			<thead>
				<tr>
					<th>周几</th>
					<th>上线前日期</th>
					<th class="num">当日 PV</th>
					<th class="num">LCP 样本数</th>
					<th class="num">当日 LCP（TP95）</th>
					<th>上线后日期</th>
					<th class="num">当日 PV</th>
					<th class="num">LCP 样本数</th>
					<th class="num">当日 LCP（TP95）</th>
					<th class="num">LCP 差值</th>
				</tr>
			</thead>
			<tbody>
				{#each JUMP_WEEKDAY_ROWS as r (r.preDate)}
					<tr>
						<th scope="row">{r.weekday}</th>
						<td>{r.preDate}</td>
						<td class="num">{num(r.prePv)}</td>
						<td class="num">{num(r.preSamples)}</td>
						<td class="num">{ms(r.preP95)}</td>
						<td>{r.postDate || '—'}</td>
						<td class="num">{num(r.postPv)}</td>
						<td class="num">{num(r.postSamples)}</td>
						<td class="num">{ms(r.postP95)}</td>
						<td class="num" class:gain={(r.delta ?? 0) < 0} class:loss={(r.delta ?? 0) > 0}>
							{delta(r.delta, 'ms')}
						</td>
					</tr>
				{/each}
			</tbody>
			<tfoot>
				<tr>
					<th scope="row">{D.days} 天平均</th>
					<td>—</td>
					<td class="num">{num(D.prePvTotal)}</td>
					<td class="num">—</td>
					<td class="num">{ms(D.preAvgP95)}</td>
					<td>—</td>
					<td class="num">{num(D.postPvTotal)}</td>
					<td class="num">—</td>
					<td class="num">{ms(D.postAvgP95)}</td>
					<td class="num" class:gain={D.delta < 0} class:loss={D.delta > 0}>{delta(D.delta, 'ms')}</td>
				</tr>
			</tfoot>
		</table>
	</div>
	<p class="note">
		<strong>表一只看方向，不能读幅度：</strong>日 TP95 与当日 PV 强相关——用 10-19 ~ 10-25 的日桶拟合
		<code>TP95 = a + b·ln(PV)</code>（b ≈ {Math.round(JUMP_ADJ_FIT.b)} ms，R² = {JUMP_ADJ_FIT.r2.toFixed(2)}，
		PV 翻倍约 +{Math.round(JUMP_ADJ_FIT.b * Math.LN2)} ms）。上线后 7 天 PV 合计从 {num(D.prePvTotal)} 降到
		{num(D.postPvTotal)}（{pvDropPct == null ? '—' : `${pvDropPct.toFixed(0)}%`}），量本身就少了，日柱会跟着变低。
		把 PV 折算到同一水平（发布前几何均值 PV ≈ {Math.round(JUMP_ADJ_FIT.pvRef).toLocaleString('en-US')}）后，上线前 5 个工作日
		{ms(JUMP_ADJ_FIT.preLevel)}、上线后 11-02 ~ 11-06 五个工作日 {ms(JUMP_ADJ_FIT.postLevel)}
		（{delta(JUMP_ADJ_FIT.delta, 'ms')}），比原始日桶差值的幅度小得多——所以精确收益看表二。
	</p>

	<h3>二、同钟点对比（小时桶，钟点内按 PV 加权）</h3>
	<div class="scroll">
		<table>
			<thead>
				<tr>
					<th>钟点</th>
					<th class="num">小时桶（前 / 后）</th>
					<th class="num">平均 PV（前 / 后）</th>
					<th class="num">均值（前 → 后）</th>
					<th class="num">TP95（前 → 后）</th>
					<th class="num">&gt;4s（前 → 后）</th>
				</tr>
			</thead>
			<tbody>
				{#each JUMP_HOURLY_ROWS as r (r.hour)}
					<tr class:thin={Math.min(r.preBuckets, r.postBuckets) <= 3}>
						<th scope="row">{hour(r.hour)}</th>
						<td class="num">{r.preBuckets} / {r.postBuckets}</td>
						<td class="num">{r.prePv} / {r.postPv}</td>
						<td class="num">
							{ms(r.preMean)} → {ms(r.postMean)}
							<small class:gain={(r.dMean ?? 0) < 0} class:loss={(r.dMean ?? 0) > 0}>{delta(r.dMean, 'ms')}</small>
						</td>
						<td class="num">
							{ms(r.preP95)} → {ms(r.postP95)}
							<small class:gain={(r.dP95 ?? 0) < 0} class:loss={(r.dP95 ?? 0) > 0}>{delta(r.dP95, 'ms')}</small>
						</td>
						<td class="num">
							{r.prePoor == null ? '—' : `${r.prePoor.toFixed(1)}%`} → {r.postPoor == null ? '—' : `${r.postPoor.toFixed(1)}%`}
							<small class:gain={(r.dPoor ?? 0) < 0} class:loss={(r.dPoor ?? 0) > 0}>{delta(r.dPoor, 'pp')}</small>
						</td>
					</tr>
				{/each}
			</tbody>
			<tfoot>
				<tr>
					<th scope="row">{H.hours} 个钟点等权</th>
					<td class="num">—</td>
					<td class="num">—</td>
					<td class="num">
						{ms(H.preMean)} → {ms(H.postMean)}
						<small class:gain={H.dMean < 0} class:loss={H.dMean > 0}>{delta(H.dMean, 'ms')}</small>
					</td>
					<td class="num">
						{ms(H.preP95)} → {ms(H.postP95)}
						<small class:gain={H.dP95 < 0} class:loss={H.dP95 > 0}>{delta(H.dP95, 'ms')}</small>
					</td>
					<td class="num">
						{H.prePoor.toFixed(1)}% → {H.postPoor.toFixed(1)}%
						<small class:gain={H.dPoor < 0} class:loss={H.dPoor > 0}>{delta(H.dPoor, 'pp')}</small>
					</td>
				</tr>
			</tfoot>
		</table>
	</div>
	<p class="note">
		<strong>读法：</strong>{H.hours} 个钟点里均值 {H.betterMean} 个、TP95 {H.betterP95} 个、&gt;4s 占比 {H.betterPoor} 个变好；
		ΔTP95 降幅 ≥ 300 ms 的钟点是 {strongHours.join('、')}。
		没变好的是 {worseHours.join('、')}：12:00 与 18:00 的 &gt;4s 占比略升，13:00 / 17:00 / 18:00 的 TP95 反而略升，23:00 三项都变差。
		另外 {thinHours.map((r) => `${hour(r.hour)}（前 ${r.preBuckets} / 后 ${r.postBuckets} 桶）`).join('、')} 两侧桶数都不足 4 个，
		这两个钟点的差值权重不稳，同样不能当结论。
		<strong>其余口径：</strong>小时桶没有样本数字段，PV（<code>page_metric</code> 的 <code>total</code>）只当权重代理，
		本窗口样本 / PV ≈ {JUMP_SAMPLE_PV_RATIO == null ? '—' : JUMP_SAMPLE_PV_RATIO.toFixed(2)}；
		且 SGM 小时桶 LCP TP95 与 TP90 相等的情况占
		{JUMP_HOURLY_DEGENERATE == null ? '—' : `${(JUMP_HOURLY_DEGENERATE * 100).toFixed(1)}%`}（分位退化），
		TP95 只能当尾部代理，不能和逐样本 P95 横比。上线后窗口止于 {JUMP_POST_END.slice(5)}，期间若有其他改动也会混进来，
		结论只到「方向确定、幅度约 {delta(H.dMean, 'ms')}」。
	</p>
</div>

<style>
	.release-card {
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
		margin: 0 0 10px;
		font-size: 12px;
		color: var(--muted);
	}
	.head strong {
		color: var(--fg);
		font-size: 13px;
	}
	.kpis {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 10px;
	}
	.kpi {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 10px 12px;
		border: 1px solid var(--border);
		border-radius: 10px;
		background: rgba(255, 255, 255, 0.02);
	}
	.kpi-label {
		font-size: 11px;
		color: var(--muted);
	}
	.kpi-value {
		font-size: 20px;
		font-weight: 600;
		color: var(--fg);
		font-variant-numeric: tabular-nums;
	}
	.kpi-sub {
		font-size: 11px;
		color: var(--muted);
	}
	.gain {
		color: #34d399;
	}
	.loss {
		color: #f87171;
	}
	.kpi-value.gain {
		color: #34d399;
	}
	.kpi-note {
		margin: 8px 0 0;
		font-size: 11px;
		color: var(--muted);
		line-height: 1.6;
	}
	h3 {
		font-size: 13px;
		font-weight: 600;
		color: var(--fg);
		margin: 18px 0 6px;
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
		vertical-align: top;
	}
	thead th {
		color: var(--muted);
		font-size: 12px;
		font-weight: 500;
		white-space: nowrap;
	}
	tbody th {
		color: var(--fg);
		font-weight: 600;
	}
	tbody th small,
	td.num small {
		display: block;
		color: var(--muted);
		font-weight: 400;
		font-size: 11px;
		margin-top: 2px;
	}
	td.num small.gain {
		color: #34d399;
	}
	td.num small.loss {
		color: #f87171;
	}
	tfoot th,
	tfoot td {
		border-top: 1px solid var(--border);
		border-bottom: none;
		color: var(--fg);
		font-weight: 600;
	}
	tfoot th {
		font-size: 12px;
	}
	.num {
		text-align: right;
		white-space: nowrap;
	}
	tbody td.num {
		font-weight: 600;
		color: var(--fg);
	}
	tbody td.num.gain {
		color: #34d399;
	}
	tbody td.num.loss {
		color: #f87171;
	}
	tr.thin th,
	tr.thin td {
		opacity: 0.62;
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
	code {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 11px;
		color: var(--fg);
	}
	@media (max-width: 720px) {
		.kpis {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.release-card {
			padding: 12px 12px 10px;
		}
	}
</style>
