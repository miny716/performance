<script lang="ts">
	import { LCP_ELEMENT_CAPTURES, LCP_ELEMENT_CAPTURE_LABEL } from '$lib/data/hotel-lcp-elements';

	const STATE_LABEL: Record<string, string> = {
		loaded: '内容已加载',
		skeleton: '骨架',
		blank: '几乎空白',
		error: '报错弹层'
	};

	function srcLabel(src: string | null): string {
		if (!src) return '';
		if (src.startsWith('data:')) return '内联 SVG';
		try {
			return new URL(src).hostname;
		} catch {
			return src.slice(0, 40);
		}
	}

	/** 元素 rect 是 CSS px，截图是整屏视口，按百分比叠框即可，不用改图。 */
	function pct(v: number, total: number): string {
		return ((v / total) * 100).toFixed(2);
	}
</script>

<div class="lcp-el-wrap">
	<table class="lcp-el">
		<colgroup>
			<col class="c-page" />
			<col class="c-time" />
			<col class="c-el" />
			<col class="c-state" />
			<col class="c-note" />
		</colgroup>
		<thead>
			<tr>
				<th>页面</th>
				<th>LCP 时刻</th>
				<th>LCP 元素</th>
				<th>抓取时内容状态</th>
				<th>结论</th>
			</tr>
		</thead>
		<tbody>
			{#each LCP_ELEMENT_CAPTURES as c (c.key)}
				<tr class:unusable={!c.attributable}>
					<td>
						<div class="page">{c.label}</div>
						<div class="url">{c.url.replace('https://trip-pre.jd.com', '')}</div>
					</td>
					<td class="num">
						{c.lcpMs}ms
						<div class="sub">面积 {c.size.toLocaleString()}</div>
					</td>
					<td>
						<code class="sel">{c.selector}</code>
						<div class="meta">{c.kind} · {c.rect.w}×{c.rect.h}</div>
						{#if c.text}<div class="txt">“{c.text.split('\n')[0]}”</div>{/if}
						{#if c.src}<div class="txt">资源：{srcLabel(c.src)}</div>{/if}
						<div class="sub">共 {c.candidateCount} 个候选</div>
					</td>
					<td>
						<span class="chip {c.contentState}">{STATE_LABEL[c.contentState]}</span>
						{#if !c.attributable}<div class="sub">不可归因</div>{/if}
					</td>
					<td class="note-cell">{c.note}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<div class="shots">
	{#each LCP_ELEMENT_CAPTURES as c (c.key)}
		<figure class="shot" class:invalid={!c.attributable}>
			<div class="frame" style="aspect-ratio: {c.viewport.width} / {c.viewport.height}">
				<img src={c.shot} alt={`${c.label}抓取截图`} loading="lazy" />
				{#if c.rect.w > 0 && c.rect.h > 0}
					<span
						class="box"
						title={`LCP ${c.rect.w}×${c.rect.h} @ (${c.rect.x}, ${c.rect.y})`}
						style="left: {pct(c.rect.x, c.viewport.width)}%; top: {pct(c.rect.y, c.viewport.height)}%; width: {pct(c.rect.w, c.viewport.width)}%; height: {pct(c.rect.h, c.viewport.height)}%"
					></span>
				{/if}
			</div>
			<figcaption>
				<div class="cap-head">
					<span class="page">{c.label}</span>
					<span class="num">{c.lcpMs}ms</span>
					{#if !c.attributable}<span class="badge">不可归因</span>{/if}
				</div>
				<div class="cap-sub">{c.rect.w}×{c.rect.h} · {c.kind}</div>
			</figcaption>
		</figure>
	{/each}
</div>

<p class="note">
	<strong>口径：</strong>来自 {LCP_ELEMENT_CAPTURE_LABEL} 的现场抓取（<code>scripts/capture_lcp.sh</code>：
	Playwright + 系统 Chrome，移动模拟 390×844 @3x，Cookie 登录态 + 选择企业后进入，取
	<code>largest-contentful-paint</code> 的全部 buffered 候选，最后一条即最终 LCP）。
	截图是整屏视口，<span class="legend">红框</span>为最终 LCP 元素，按 DOMRect 在 390×844 内的百分比叠加。
	这是<strong>单次采样</strong>，只回答「LCP 是哪个元素」，不能替代 SGM 的 LCP 时长统计；
	中间页与下单页的抓取无效（中间页无参几乎空白、下单页裸路径报「此酒店无法预订」），
	这两页的元素不可用于归因，仍按分段与接口归因。截图与原始候选在
	<code>src/data/hotel/perf/lcp-element-*-20261030.json</code> 与同名 <code>.png</code>。
</p>

<style>
	.lcp-el-wrap {
		overflow-x: auto;
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 12px;
	}
	.lcp-el {
		width: 100%;
		min-width: 720px;
		border-collapse: collapse;
		table-layout: fixed;
		font-size: 12px;
	}
	.c-page {
		width: 112px;
	}
	.c-time {
		width: 88px;
	}
	.c-el {
		width: 232px;
	}
	.c-state {
		width: 104px;
	}
	.lcp-el th {
		text-align: left;
		font-weight: 600;
		color: var(--muted);
		padding: 10px 12px;
		border-bottom: 1px solid var(--border);
		white-space: nowrap;
	}
	.lcp-el td {
		padding: 10px 12px;
		border-bottom: 1px solid var(--border);
		vertical-align: top;
		color: var(--fg);
	}
	.lcp-el tr:last-child td {
		border-bottom: none;
	}
	.lcp-el tr.unusable {
		background: rgba(239, 68, 68, 0.05);
	}
	.page {
		font-weight: 600;
	}
	.url,
	.sub {
		color: var(--muted);
		font-size: 11px;
	}
	.url {
		word-break: break-all;
		line-height: 1.4;
	}
	.num {
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	code.sel {
		font-size: 11px;
		color: #93c5fd;
		word-break: break-all;
	}
	.txt {
		color: var(--muted);
		margin-top: 2px;
	}
	.note-cell {
		line-height: 1.6;
		color: var(--muted);
		white-space: normal;
		word-break: break-word;
	}
	.meta {
		margin-top: 3px;
		color: var(--fg);
	}
	.chip {
		display: inline-block;
		padding: 1px 8px;
		border-radius: 999px;
		font-size: 11px;
		white-space: nowrap;
		border: 1px solid transparent;
	}
	.chip.loaded {
		color: #22c55e;
		border-color: rgba(34, 197, 94, 0.4);
	}
	.chip.skeleton {
		color: #f59e0b;
		border-color: rgba(245, 158, 11, 0.4);
	}
	.chip.blank,
	.chip.error {
		color: #ef4444;
		border-color: rgba(239, 68, 68, 0.4);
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
	.legend {
		color: #ef4444;
		font-weight: 600;
	}
	.shots {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: 14px;
		margin-top: 16px;
	}
	.shot {
		margin: 0;
		min-width: 0;
	}
	.frame {
		position: relative;
		overflow: hidden;
		border: 1px solid var(--border);
		border-radius: 10px;
		background: #0b0f17;
	}
	.shot.invalid .frame {
		border-color: rgba(239, 68, 68, 0.45);
	}
	.frame img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.box {
		position: absolute;
		box-sizing: border-box;
		border: 2px solid #ef4444;
		background: rgba(239, 68, 68, 0.12);
		box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.45);
		pointer-events: none;
	}
	figcaption {
		margin-top: 6px;
		font-size: 11px;
		line-height: 1.5;
	}
	.cap-head {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}
	.cap-sub {
		color: var(--muted);
	}
	.badge {
		padding: 0 6px;
		border-radius: 999px;
		font-size: 10px;
		color: #ef4444;
		border: 1px solid rgba(239, 68, 68, 0.45);
		white-space: nowrap;
	}
	@media (max-width: 900px) {
		.lcp-el {
			min-width: 860px;
		}
	}
</style>
