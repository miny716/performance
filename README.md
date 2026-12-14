# tmc-perf · 酒店 H5 性能看板

酒店 H5 接口与页面链路性能看板。SvelteKit + ECharts，按路由展示酒店接口分钟级 TP99，以及 Web Vitals、首屏拆解、LCP 分布等性能数据。

## 现在看什么

| 路由 | 内容 |
|---|---|
| `/` | 重定向到 `/hotel` |
| `/hotel` | 酒店核心接口 TP99、首屏拆解、LCP 分布与搜索场景分析 |
| `/hotel-perf` | 酒店完整链路性能：Vitals、四段耗时、LCP 日/周对比、发布效果、现场抓取与优化记录 |

页面右侧有**纵向快速索引轴**：列出当前页区块，点击平滑滚动定位，滚动时高亮当前区块。

## 技术栈

- SvelteKit 2 + Svelte 4（文件路由，纯 SPA：`ssr=false`、`prerender=false`，`adapter-static` + `fallback: index.html`）
- TypeScript 5 + Vite 5
- ECharts 5.5（暗色监控大盘配色）
- `@jd/sgm-web/open-api`（SGM OpenAPI 客户端，devDependencies，仅取数脚本用）

## 目录结构

```
src/
├─ routes/
│  ├─ +layout.svelte          # 侧栏（可折叠）+ 内容居中 + 索引轴挂载
│  ├─ +page.ts                # / → /hotel
│  ├─ hotel/+page.svelte      # 酒店接口、首屏、LCP 与场景分析
│  └─ hotel-perf/+page.svelte # 酒店完整链路性能
├─ lib/
│  ├─ components/             # 酒店图表与通用 ECharts/索引组件
│  ├─ stores/page-index.ts    # 页面索引 store
│  └─ data/                   # 酒店数据模块与业务元数据
└─ data/hotel/                # 酒店原始数据（入仓）
   ├─ server/                 # 服务端 Excel 导出的分钟级接口数据
   ├─ sgm/                    # SGM 接口与首屏分钟数据
   └─ perf/                   # Vitals、page_metric、LCP 样本与链路数据
scripts/
├─ sync-data.cjs              # src/data → static/data（仅 dev 前跑）
├─ build.cjs                  # 生产构建包装：抬高 Node 堆上限
├─ parse-server-excel.cjs     # 服务端 Excel → 分钟级 JSON
├─ fetch-hotel-*.cjs          # 酒店 SGM 取数
└─ build-hotel-*.cjs          # 酒店派生分析数据
.claude/skills/
├─ sgm-fetch/                 # SGM OpenAPI 取数 + verify
└─ gen-api-tp99-chart/        # 生成接口 TP99 折线图
```

## 数据流

```
SGM OpenAPI ──sgm-fetch──▶ src/data/hotel/sgm/*.json ─┐
服务端 Excel ─parse-server-excel──▶ src/data/hotel/server/*.json ─┤
                                                                  ├─ import 进 JS bundle ─▶ 图表
酒店派生脚本 ─────────────────────────────────────────────────────┘
                                                                     │
                                                                     └─ npm run sync-data ─▶ static/data/（仅 dev 调试）
```

- **原始数据在 `src/data/hotel/`，入仓**，拉取仓库即可本地查看。
- **生产环境数据走 `import`**：路由页 `import sgmData from '../../data/hotel/...'` 把 JSON 打进 bundle/chunk，再传对象给图表组件。**不要用 `fetch('/data/...')`**——生产部署平台不 serve `/data/`，404 会回退 `index.html` 并导致 JSON 解析错误。
- **`static/data/` 只是 dev 副本**，`sync-data` 生成，生产构建会清理。

## 本地开发

```bash
npm install
npm run dev        # http://localhost:5173（自动 sync-data）
npm run build      # 生产构建 → build/
npm run check      # 类型检查
npm run sync-data  # 单独同步数据
```

## 新增酒店接口 TP99 图

用 `gen-api-tp99-chart` Skill（`.claude/skills/gen-api-tp99-chart/SKILL.md`）。输入形如「生成 hotel/xxx 接口 BTripHotel 10-12 ~ 10-18 的 TP99 折线图」，它会：

1. 问要**双口径**（服务端 Excel + SGM）还是**单口径**（只 SGM）；
2. 按小时分块查 SGM `duration=60` 取**真分钟桶**（不聚合），合并去重落盘 `src/data/hotel/sgm/`；
3. 双口径时用 `parse-server-excel.cjs` 解析 Excel 到 `src/data/hotel/server/`；
4. 在 `src/routes/hotel/+page.svelte` **`import` JSON 进 bundle** + 用 `ApiTp99Chart` + `PageIndex` 接图；
5. 用 `sgm-fetch verify` 校验数据真实。

> **不要复制图表逻辑**——暗色配色、日期切换、缺口检测、有效天过滤都在 `ApiTp99Chart.svelte` 里。
> **不要用 `fetch('/data/...')`**——生产不 serve `/data/` 会 404；数据 `import` 进 bundle。

## 酒店首屏与链路分析

酒店首屏口径、LCP 与链路资源分析见：

- [`docs/hotel-first-screen-caliber.md`](./docs/hotel-first-screen-caliber.md)
- [`docs/hotel-first-screen-resource-analysis.md`](./docs/hotel-first-screen-resource-analysis.md)
- [`docs/hotel-jump-list-optimization-plan.md`](./docs/hotel-jump-list-optimization-plan.md)
- [`docs/hotel-bundle-size-optimization-plan.md`](./docs/hotel-bundle-size-optimization-plan.md)

常用命令：

```bash
npm run fetch-hotel-first-screen
npm run build-hotel-first-screen
npm run fetch-hotel-lcp-samples
npm run build-hotel-lcp-samples
npm run build-hotel-jump-post-html
```

## SGM 取数口径

- **分钟级点位，不聚合**：全天一次查 `duration=60` 会被 SGM 自动聚合成 10 分钟桶；必须按小时分块，每小时一次，得真分钟桶。
- **SGM time 是毫秒**，服务端 Excel 解析后 time 是秒，通用组件内部统一成 ms。
- **接口路径用 `server_path_like` 模糊匹配**（如 `hotel/search`），不是精确匹配。
- **采集缺口如实断线**：SGM 整应用某时段无数据是真实缺口，图中断线 + 告警，不拿服务端数据填、不伪造补点。
- **有效天过滤**：按小时分块查询的 end 边界会返回孤立边界桶，展示层按 UTC+8 自然日点数过滤，原始 JSON 不动。

SGM 应用名见 `.claude/skills/sgm-fetch/references/app-registry.md`。API 地址 `http://phevos.jdfin.local`，密钥默认值内置。

## 组件

- **`ApiTp99Chart.svelte`**：通用接口 TP99 折线图。Props：`sgmData`、`title`、`dualCaliber`、`serverData`、`rangeText`、`caliberNote`。内置暗色配色、日期缩放、SGM 缺口断线与有效天过滤。
- **`Chart.svelte`**：ECharts 包装。传 `option` + 可选 `onReady`；resize 有防抖。
- **`IndexRail.svelte`**：纵向索引轴，scroll-spy + 点击平滑滚动。
- **`PageIndex.svelte`**：路由页声明索引项，挂载/变化写入 store，销毁清空。

## 数据完整性约束

- **数据禁止伪造和出错**：采集缺口如实呈现，不补点、不填值。
- **不聚合**：落盘原始分钟点。
- **不自动提交/推送**：数据文件和路由页改动由人决定何时提交。
