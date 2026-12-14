<!-- CODEGRAPH_START -->
## CodeGraph

In repositories indexed by CodeGraph (a `.codegraph/` directory exists at the repo root), reach for it BEFORE grep/find or reading files when you need to understand or locate code:

- **MCP tool** (when available): `codegraph_explore` answers most code questions in one call — the relevant symbols' verbatim source plus the call paths between them, including dynamic-dispatch hops grep can't follow. Name a file or symbol in the query to read its current line-numbered source. If it's listed but deferred, load it by name via tool search.
- **Shell** (always works): `codegraph explore "<symbol names or question>"` prints the same output.

If there is no `.codegraph/` directory, skip CodeGraph entirely — indexing is the user's decision.
<!-- CODEGRAPH_END -->

---

# AGENTS

本仓是酒店 H5 性能看板（tmc-perf），SvelteKit + ECharts，展示酒店接口级 TP99、首屏拆解与页面链路性能数据。日常入口：[README.md](./README.md)。

Claude Code、Cursor、VS Code Copilot 都应走同一套流程，不要各写一套。**脚本与参考资料的唯一权威源在 `.claude/skills/`**，其他工具入口都指向它。

## 识别 Skill

| 工具 | 入口 |
|---|---|
| Claude Code | `.claude/skills/sgm-fetch`、`.claude/skills/gen-api-tp99-chart` |
| Cursor | `.cursor/skills/sgm-fetch`、`.cursor/skills/gen-api-tp99-chart`（指向 .claude 权威源） |
| GitHub Copilot | `.github/copilot-instructions.md`（指向 .claude 权威源） |

用户说「生成 xxx接口 xx应用 xx时间段的 TP99 折线图」时，执行 `gen-api-tp99-chart` skill（先问双口径还是单口径）。需要从 SGM 取数或验证数据时，执行 `sgm-fetch` skill。

## 构建

```bash
npm install
npm run dev        # 本地开发（自动 sync-data），http://localhost:5173
npm run build      # 生产构建 → build/（build.cjs：抬高 Node 堆上限 + 清理 static/data，数据走 import/chunk）
npm run check      # svelte-check 类型检查
npm run sync-data  # src/data → static/data 构建副本
```

产物目录是 **`build/`**（不是 dist）。`dev` / `build` 都内置 `sync-data` 前置步骤。

## 取数命令（兜底，不会用 Skill 时直接跑）

```bash
# SGM 取原数（按小时分块 duration=60 得真分钟桶，不聚合）
node .claude/skills/sgm-fetch/scripts/sgm-fetch.cjs fetch \
  --api api_metric --app BTripHotel \
  --start <YYYYMMDD> --end <YYYYMMDD> --duration 60 --path <接口路径> \
  --out src/data/hotel/sgm/<接口>-tp99-minute-<起>-<止>.json

# 对抗验证（fetch 后必须跑，PASS 才可用）
node .claude/skills/sgm-fetch/scripts/sgm-fetch.cjs verify --file <产出的 json>

# 服务端 Excel → 分钟级 JSON
node scripts/parse-server-excel.cjs <excel> src/data/hotel/server/<接口>-tp99-minute-<起>-<止>.json
```

酒店首屏/链路数据使用酒店专用脚本，例如：

```bash
npm run fetch-hotel-first-screen
npm run build-hotel-first-screen
```

SGM 应用名查 `.claude/skills/sgm-fetch/references/app-registry.md`（app 名 ≠ 仓 ID，本仓固定为 `BTripHotel`，不要猜）。

## 硬规则

- **数据禁止伪造和出错**：SGM 采集缺口如实断线呈现，不补点、不填值、不聚合。
- **只取分钟级原数**：按小时分块查 `duration=60` 得真分钟桶，落盘原始点。
- **密钥默认值已内置**，开箱即用；换账号用环境变量 `SGM_OPENAPI_APP_ID` / `SGM_OPENAPI_SECRET` 覆盖。API 地址 `http://phevos.jdfin.local`（内网才可达）。
- **不自动提交/推送/建 PR**：数据文件和路由页改动由人决定何时提交。
- **不要复制图表逻辑**：通用能力在 `src/lib/components/ApiTp99Chart.svelte`，引用它传 props 即可。
- **数据用 `import` 进 bundle，不要 `fetch('/data/...')`**：生产部署平台不 serve `/data/` 目录会 404 回退 index.html（页面报 `Unexpected token '<'` JSON 解析错）。路由页 `import` 酒店数据后传对象给组件。
- 原始数据在 `src/data/hotel/`（入仓）；`static/data/` 是 dev 调试副本（`.gitignore` 不入仓，`sync-data` 生成，生产不依赖）。
