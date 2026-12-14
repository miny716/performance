# hotel · 酒店

商旅酒店 H5（wmhotel / SGM 应用 `BTripHotel`）接口级分钟数据。

- `server/`：服务端 Excel 导出的分钟级接口调用统计
- `sgm/`：SGM 监控落地数据（sgm-fetch skill 取数）
- `perf/`：页面链路 Web Vitals / page_metric 性能数据（SGM 取数）

## 已有数据

### 11 个核心接口分钟级 TP99 · 2026-10-12 ~ 10-18

对应路由页 `/hotel`。服务端数据统一来自后端重新生成的工作簿
`server/tmc-flow-director接口性能耗时_20261012-20261018_每分钟.xlsx`，每个 sheet 一个接口。

| Sheet | 接口路径 | 作用 | 服务端数据（有效分钟点） | SGM 数据（去重分钟桶） | 页面口径 |
|---|---|---|---|---|---|
| `hotel_search` | `hotel/search` | 酒店列表搜索 | `server/hotelSearch-tp99-minute-20261012-20261018.json`（7849 点） | `sgm/hotelSearch-tp99-minute-20261012-20261018.json`（8369 桶） | 双口径 |
| `hotel_filter_list` | `hotel/filter/list` | 列表筛选项 | `server/hotelFilterList-tp99-minute-20261012-20261018.json`（7683 点） | `sgm/hotelFilterList-tp99-minute-20261012-20261018.json`（8355 桶） | 双口径 |
| `hotel_locationCategory` | `hotel/bim/locationCategory` | 位置类目（行政区/商圈） | `server/hotelLocationCategory-tp99-minute-20261012-20261018.json`（7688 点） | `sgm/hotelLocationCategory-tp99-minute-20261012-20261018.json`（8357 桶） | 双口径 |
| `hotel_detail` | `hotel/detail` | 酒店详情 | `server/hotelDetail-tp99-minute-20261012-20261018.json`（7739 点） | `sgm/hotelDetail-tp99-minute-20261012-20261018.json`（8333 桶） | 双口径 |
| `hotel_images` | `hotel/images` | 酒店图片列表 | `server/hotelImages-tp99-minute-20261012-20261018.json`（6940 点） | `sgm/hotelImages-tp99-minute-20261012-20261018.json`（7977 桶） | 双口径 |
| `hotel_ratePlans` | `hotel/hotelRatePlans` | 查报价：房型与报价计划 | `server/hotelRatePlans-tp99-minute-20261012-20261018.json`（7755 点） | `sgm/hotelRatePlans-tp99-minute-20261012-20261018.json`（8331 桶） | 双口径 |
| `order_validateOrder` | `mallHotelOrderWeb/validateOrder` | 验价：校验报价是否有效 | `server/validateOrder-tp99-minute-20261012-20261018.json`（6175 点） | `sgm/validateOrder-tp99-minute-20261012-20261018.json`（7821 桶） | 双口径 |
| `order_calculateAmount` | `mallHotelOrderWeb/calculateAmount` | 订单金额计算 | `server/calculateAmount-tp99-minute-20261012-20261018.json`（6132 点） | `sgm/calculateAmount-tp99-minute-20261012-20261018.json`（7812 桶） | 双口径 |
| `order_checkOrderInfo` | `mallHotelOrderWeb/checkOrderInfo` | 订单信息校验 | `server/checkOrderInfo-tp99-minute-20261012-20261018.json`（6035 点） | `sgm/checkOrderInfo-tp99-minute-20261012-20261018.json`（7805 桶） | 双口径 |
| `order_getVpUserIds` | `mallHotelOrderWeb/getVpUserIds` | 获取关联 VP 用户 ID | `server/getVpUserIds-tp99-minute-20261012-20261018.json`（6080 点） | `sgm/getVpUserIds-tp99-minute-20261012-20261018.json`（7808 桶） | 双口径 |
| `order_getPayTypeList` | `mallHotelOrderWeb/getPayTypeList` | 支付方式列表 | `server/getPayTypeList-tp99-minute-20261012-20261018.json`（5810 点） | `sgm/getPayTypeList-tp99-minute-20261012-20261018.json`（7821 桶） | 双口径 |

口径说明：

- 服务端 Excel 列为 `时间 / tp99 / tp999 / avg / max`（无调用次数），时间为 Excel 日期序列号。解析时按 UTC+8 转为秒级时间戳；只有时间、没有指标值的分钟视为该分钟无数据，跳过不补点。解析命令：
  ```bash
  node scripts/parse-server-excel.cjs src/data/hotel/server/tmc-flow-director接口性能耗时_20261012-20261018_每分钟.xlsx \
    --all-sheets --out-dir src/data/hotel/server
  ```
- SGM 为按小时分块 `duration=60` 查得的真分钟桶，合并去重、未聚合。11 个接口均已在 `sgm/` 落盘，页面全部为双口径。10-12 11:00-19:00 为整应用真实采集缺口（与 portal 的 jwt/banner 同一段）；其余部分夜间低流量小时接口无分钟桶但应用整体有流量，未计入整应用缺口，详见各 JSON 的 `meta.dataIntegrity.interfaceEmptyHours`。
- 数据核验：服务端 11 个 JSON 均校验时间戳递增无重复、`tp99 ≤ tp999`、缺口时段有数据；11 个 SGM 文件均通过 4 个抽样小时独立重查（逐项一致 + 结构正常）与逐日 `duration=600` 交叉核对（偏差 0.00%），结果写在各 JSON 的 `meta.dataIntegrity.verification`。
- 旧版单接口 Excel（`validateOrder/hotelRatePlans/queryLowPrice-...xlsx`）保留未删，但页面数据以上述新工作簿为准；`queryLowPrice` 不在新工作簿中，已从页面移除，旧数据仍保留在 `server/`。
- `sgm/api-timing-20261020.json` 是 10-20 接口总览（90 个接口的全天 avg/total）。页面上的四段链已改用 10.12–10.18 窗口的 `perf/api-daily-*`，该文件只作为 `PAGE_API_CHAIN` 的默认兜底。

### 页面四段链路 · 分钟 P95 · 2026-10-30 00:00–16:00

对应 `/hotel-perf` 的「四段」一节。`scripts/fetch-hotel-minute-p95.cjs` 按 2 小时分块 `duration=60` 取真分钟桶，每块 fetch 后 verify，合并去重，文件里不算分位数。

| 文件 | 内容 |
|---|---|
| `perf/minute-20261030/page-<home/jump/list/detail/order>.json` | 五页 page_metric 分钟桶 |
| `perf/minute-20261030/api-<接口名>.json` | 首屏链路接口的 api_metric 分钟桶 |

页面上每个数字是这些分钟均值按次数加权后的 P95（一个值）。`listByCityCodeWithSceneCascading` 与 `availableSceneByCityAndUser` 这个窗口是 0 桶，页面标未采集，不补值。优化方案一节仍用下面的 10.12–10.18 日桶。

### 页面四段链路 · 2026-10-12 ~ 10-18，LCP 日柱 + PV / 样本数 · 2026-10-19 ~ 11-22 全天

对应 `/hotel-perf` 的「四段」「LCP 日柱」「LCP 周 TP95」「周六 LCP 对比」「优化」几节，以及 `/hotel` 顶部的「各页面 LCP 每日 TP95」。批量取数脚本：`scripts/fetch-hotel-perf-daily.cjs`（日桶，LCP/PV 覆盖 11-18 完整自然日）、`scripts/fetch-hotel-lcp-weekly.cjs`（周窗口）、`scripts/fetch-hotel-lcp-saturday.cjs`（周六 00:00–17:30 窗口），内部调用 sgm-fetch skill，逐个文件跑 verify，任一 FAIL 即退出非 0。11-19 已是完整自然日：10-19~11-19 共 32 天，超过 SGM 单次查询 31 天上限，整窗一次查会「资源访问发生降级」，因此 11-19 单独单日取数（`vitals-daily-*-20261119.json` / `pv-daily-*-20261119.json`，单日全 24h），由数据模块与 31 天 base 拼接，不重算、不补点。

| 文件 | 内容 | 接口 | 数量 |
|---|---|---|---|
| `perf/page-daily-<home/jump/list/detail/order>-20261012-20261018.json` | 页面加载分段日桶（白屏/DNS/TCP/首字节/资源/DOM + total） | `/page_metric?duration=86400` | 5 |
| `perf/vitals-daily-<home/jump/list/order>-20261019-20261118.json` | 四页 Web Vitals 日桶（LCP/FCP/TTFB 均值、TP 分位、良好率/较差率），10-19 ~ 11-18 全天（base） | `/vitals_metric?duration=86400` | 4 |
| `perf/vitals-daily-<home/jump/list/order>-20261119.json` | 11-19 完整自然日的 vitals 日桶 | 同上（单日窗口） | 4 |
| `perf/vitals-daily-<home/jump/list/order>-20261120-20261122.json` | 11-20～11-22 三日 vitals 日桶，与 base、11-19 单日拼接成 10-19～11-22 序列 | `scripts/fetch-hotel-perf-daily-range.cjs` | 4 |
| `perf/vitals-daily-<home/jump/list/order>-20261012-20261108.json` | 四页 Web Vitals 历史日桶（页面已改用上面 10-19 ~ 11-19 序列） | 同上 | 4 |
| `perf/pv-daily-<home/jump/list/order>-20261019-20261118.json` | 同窗口 page_metric 日桶，取 `total` 作为每日 PV（页面加载次数）；覆盖 10-19 ~ 11-18 完整自然日（base） | `/page_metric?duration=86400` | 4 |
| `perf/pv-daily-<home/jump/list/order>-20261119.json` | 11-19 完整自然日的 page_metric 日桶 | 同上（单日窗口） | 4 |
| `perf/pv-daily-<home/jump/list/order>-20261120-20261122.json` | 11-20～11-22 三日 page_metric 日桶 | `scripts/fetch-hotel-perf-daily-range.cjs` | 4 |
| `perf/lcp-samples/<page>-<YYYYMMDD>.json` | 逐日 vitals summary 原始响应（含 `lcpTotal` = 当日 LCP 样本数） | `/vitals_metric/summary`（单日窗口） | — |
| `perf/lcp-samples-daily-<home/jump/list/order>-20261019-20261122.json` | 从逐日原始文件抽出的 `lcpTotal` 序列（只搬运、不聚合，缺失字段保留 null），10-19～11-22 | `scripts/build-hotel-lcp-samples.cjs --start 20261019 --end 20261122` | 4 |
| `perf/jump-lcp-tp95-distribution-500ms.json` | 4 组优化“灰度前一天 vs 全量后一天”的分钟级 LCP TP95 500ms 分布；每点取 `vitals_metric duration=60` 的 `lcpTP.TP95`，按每天有效分钟统计占比 | `scripts/build-hotel-jump-lcp-tp95-distribution.cjs` | 1 |
| `perf/jump-lcp-category-daily-20261112-20261119.json` | 中间页 LCP 每日真实 P95 / TP95（分钟桶、小时桶） / 均值的因公 / 因私拆分；`category=0` 为因公，其他为因私；真实 P95 对 `LCP > 0 && LCP <= 60000` 的全部样本线性插值取 95 分位；分钟桶 TP95 为每分钟最近秩 TP95 的等权日均；小时桶 TP95 为每小时 P95 按小时样本数加权平均；11-12 / 11-13 超出 log 保留窗口，留空不回填 | `scripts/fetch-hotel-jump-lcp-category.cjs` | 1 |
| `perf/jump-lcp-category-distribution-20261115-20261119.json` | 中间页 LCP 耗时分布：因公 / 因私各一套 100ms 直方图（0~10000ms + ≥10s 溢出桶），含桶计数、各场景内占比与累计占比；11-14 已超出 log 保留窗口，分布从 11-15 起 | `scripts/fetch-hotel-jump-lcp-distribution.cjs --start 20261115 --end 20261119` | 1 |
| `perf/jump-lcp-waterfall-20261122-231053.json` / `...-151139.json` / `jump-lcp-waterfall-20261121-232002.json` | 3 条单次 jump 访问的脱敏性能瀑布（导航/API/静态资源时间线 + Web Vitals）与四段式首屏拆解（①请求资源 ②domTime ③接口链 ④残差），页面用 tab 切换；按 `originTime+webviewId` 对齐，不落 userId/ip/deviceId/session/token；`responseStart` 缺失时 ① 用 `responseEnd` 计一次避免 ttfb/trans 重复 | `scripts/build-hotel-jump-lcp-waterfall.cjs --user <id> --date <yyyymmdd> --time <hh:mm:ss>` | 3 |
| `perf/weekly/<page>-<start>-<end>.json` | 每页每周一个 `vitals_metric/summary` 窗口的原始响应（周级 `lcpTP` / `lcp` / `lcpTotal`），10-12 ~ 11-22 共六周 | `/vitals_metric/summary`（周窗口） | 24 |
| `perf/lcp-weekly-20261012-20261122.json` | 从上面的原始响应抽出的周表数据（只搬字段、不重算），供 `/hotel-perf` 周 TP95/均值表 | `scripts/build-hotel-lcp-weekly.cjs` | 1 |
| `perf/saturday-window/<page>-<YYYYMMDD>.json` | 每页每个周六 **00:00–17:30（UTC+8）** 的 `vitals_metric/summary` 原始响应（`lcpTotal` / `lcp` / `lcpTP`），10-17、10-24、10-31、11-07、11-14 共五个窗口 | `/vitals_metric/summary`（同时段窗口） | 20 |
| `perf/lcp-saturday-window-20261017-20261114.json` | 从周六原始响应抽出的表格数据（只搬字段、不重算），供 `/hotel-perf` 周六同时段对比表 | `scripts/build-hotel-lcp-saturday.cjs` | 1 |
| `perf/api-daily-<接口名>-20261012-20261018.json` | 首屏接口链 22 个接口的日桶（avg/total） | `/api_metric?duration=86400` | 22 |
| `perf/hotel-search-api-scene-20261119-20261122.json` | `hotel_search_api` 自定义业务埋点按 `messageObj.searchScene` 聚合的 delay 均值/P95/分钟桶 TP90/TP95/TP99/事件数，以及 100ms 直方图（桶计数与各场景内占比）；窗口 11-19 ~ 11-22，只保留聚合结果 | `scripts/fetch-hotel-search-api-scene.cjs --start 20261119 --end 20261122` | 1 |

口径与限制：

- **边界桶**：SGM 按 `[start_second, end_second)` 返回，`end_second` 当天 00:00 的桶会被带出来（页面显示为 10-19 00:00），数据模块按 `time < end_second` 剔除。LCP 序列按 UTC+8 自然日裁到 11-22；10-19～11-22 均为完整自然日，图上不再标 `*`。
- **窗口均值**：日桶按 `total` 加权（等价于窗口内逐次加载平均），不是把 7 个日均值简单平均；某字段为 0 视为无样本（DNS/TCP/跳转 的 0 保留）。
- **LCP 日柱**：柱高是 SGM 日桶的 LCP TP95（与全局 P95 门禁同口径），不是均值；10-19～11-22 均为完整自然日；图上只有柱（单色，只标最高/最低值），不叠折线、不画阈值与发布参考线。日桶不含样本数，区间值是各日 TP95 再平均。均值、TP75、良好率与样本数在 tooltip 里做对照；样本很少时 SGM 分位会退化到接近均值（列表/下单的 TP75≈TP95）。
- **周级 LCP TP95**：以自然周（周一 00:00 ~ 下周一 00:00，UTC+8）为一个 `vitals_metric/summary` 窗口，TP95 直接取该窗口返回的 `lcpTP.TP95`，**不是**各日 TP95 再平均；不同窗口的 SGM 聚合数不相等，不能跨表相减。六周取数 `scripts/fetch-hotel-lcp-weekly.cjs`，抽表 `scripts/build-hotel-lcp-weekly.cjs`；均值列取同周 summary 的 `lcp`。
- **周级尾部分位退化**：SGM 的尾部分位在部分页面反复落到同一档（很可能是直方图最后一桶），读到的是该档边界值，只能比趋势与量级，不是精确分位；具体退化窗口数由页面按当前表内页面动态统计。列表/下单的硬加载样本仍偏少，首页个别周只有几十条，需结合样本量阅读。
- **周六同时段 LCP**：从 10-17 起每个周六单独查一个 `00:00–17:30` 的 `vitals_metric/summary` 窗口，TP50/TP75/TP90/TP95 直接取 `lcpTP` 字段；不是周六全天，也不是自然周。首页、列表的硬加载样本普遍少于 30 条，部分窗口只有个位数，分位几乎等于样本值，只能看方向。取数 `scripts/fetch-hotel-lcp-saturday.cjs`，抽表 `scripts/build-hotel-lcp-saturday.cjs`。
- **PV 日桶**：`page_metric` 日桶的 `total`（页面加载次数），按 UTC+8 自然日与 vitals 对齐；已不再画在日柱图上，文件与 `LcpDay.pv` 字段保留作为量级参考。SGM 无独立 PV 接口，这不是业务 PV，SPA 软导航不一定计入。
- **LCP 场景拆分**：SGM `vitals_metric` 的精确 URL 无法按 URL query 的 `category` 分组，改用 `log(type=6)` 逐条用户性能日志。真实 P95 对当天 `LCP > 0 && LCP <= 60000` 的全部样本升序后线性插值取第 95 百分位；分钟桶 TP95 先将每分钟 LCP 样本升序排列、按最近秩取该分钟 TP95，再对当日所有有样本分钟的 TP95 做等权算术平均；小时桶 TP95 先对每小时筛选后样本线性插值取 P95，再按各小时样本数加权平均。三套指标在同一表格分列展示。窗口为 11-12～11-19，11-12 / 11-13 超出当前 log 保留窗口，各指标均留空，不回填旧结果；log 仅约 5~6 天，11-19 用 `--start/--end/--out` 增量补取后与 11-14~11-18 已验证结果合并（不整窗重跑，避免丢更早数据）。取数脚本 `scripts/fetch-hotel-jump-lcp-category.cjs`。
- **LCP 样本数**：取 `vitals_metric/summary` 单日窗口的 `lcpTotal`（vitals 日桶没有样本数字段），现在只在日柱 tooltip 里显示，不再画折线。逐日查询与日桶同一天；11-18 及以前使用完整自然日窗口，`lcpTotal` 为当天全部样本数；11-19～11-22 为完整自然日窗口；缺失 lcpTotal 的日期保留 null。它远小于 PV，因为软导航不产生 LCP 样本。取数 `scripts/fetch-hotel-lcp-samples.cjs`，抽序列 `scripts/build-hotel-lcp-samples.cjs`。
- **详情页无 LCP 序列**：`/whotel/detail/:id` 带路径参数、且多为 SPA 软导航，vitals 无路由级样本；四段与链仍有数据（page_metric 子串匹配）。
- **availableSceneByCityAndUser 无数据**：22 个接口里该接口返回 0 个日桶，保持「未采集」，不补值。
- **verify 容差**：独立重查逐项比对加了 1e-9 相对容差——SGM 每次聚合末位会有 1 ulp 浮点差（如 203.3945663673535 vs 203.39456636735352），严格相等会误判，真实漂移仍判 FAIL。

### hotel_search_api 自定义埋点 · 2026-11-19 ~ 2026-11-22

对应 `/hotel` 的「hotel_search_api 自定义埋点分析 · 按 searchScene」一节。

- 数据源：SGM `log(type=4, code=hotel_search_api)`，合并 `BTripHotel` 与 `BTripPortal`，每个查询窗口 fetch 后立即 verify；达到 10000 条上限时递归拆窗；窗口前后各留 1h 边界，按 20h 递归拆窗后合并。
- 场景：从 `messageObj.searchScene` 分组。`prefetch` 由 `BTripPortal` 首页预取上报，`lcp` / `interaction` 由 `BTripHotel` 上报。SGM 原始记录把 `messageObj` 序列化在 `msg` 字段内，脚本会解析 `msg` 中版本前缀后的 JSON。
- 耗时：取 `messageObj.durationMs`；SGM 明细 `startTime` 是事件距 `originTime` 的时长，不是接口 `delay`。
- 聚合：按场景逐条计算 delay 均值、P95（线性插值）、最小/最大值和事件占比；P95 不是分钟桶分位的再平均。
- 分钟桶分位：按自然分钟先算该场景逐条 delay 的 TP90 / TP95 / TP99（线性插值），再对有效分钟分位取等权算术平均；这是「分钟分位的均值」，与逐条 P95 口径不同，不能直接相减。
- 耗时分布：按 100ms 分桶统计 0~10000ms 的逐条 delay 样本数与各场景内占比，并给出截至每桶的累计占比（`cumulativeShares`，图表右轴虚线）；最后一桶为 ≥10000ms 溢出桶；各场景样本量差异大，占比更适合横向比形状。
- 去重与时间：查询按 `sendTime` 多留 1 小时边界，事件按 `logTime` 归入 11-19 ~ 11-22；同一业务事件在极少数网络切换场景会重复上报，按 `uniqueId + logTime + code + msg` 去重。
- 隐私：原始日志只用于脚本内聚合，不落盘用户、设备、IP、session、token 或逐条样本。

### 中间页优化前后 LCP TP95 分布 · 500ms

对应 `/hotel` 的「中间页 /whotel/jump 优化动作与每日 LCP」一节。

- 每日 LCP TP95 / 平均值直接复用现有 `vitals_metric` 日桶，不重新取数。
- 优化动作按灰度日期、全量日期分两行标注；无动作日期留空。
- 分布图比较每次优化灰度前一天与全量后一天，取 `vitals_metric duration=60` 的真分钟桶，每个点取分钟 `lcpTP.TP95`，按 500ms 分桶统计有效分钟占比；≥20s 为溢出桶。
- 分钟数据由 `scripts/fetch-hotel-first-screen-minute.cjs --pages jump --only vitals-jump` 2.5h 分块取数，每个窗口独立重查验证；缺口不补点。

### 中间页 /jump LCP PV / UV 分布 · 2026-11-14 ~ 11-22 · 500ms

11-14～11-15 原始数据为 SGM `vitals` 明细 CSV；11-16～11-22 使用单日已验数据与 SGM `log(type=6)` 新取数据。两段原始明细均含用户/设备/IP/session/token，**原始数据不入仓**，仓内只保留 500ms 聚合桶。页面通过日期 tab 切换，图表、KPI 与表格同步更新。

| 文件 | 内容 |
|---|---|
| `perf/jump-lcp-pv-uv-20261114-20261115.json` | 11-14～11-15 中间页 LCP 的 500ms PV/UV 桶、两天合计与单日分布 |
| `perf/jump-lcp-pv-uv-20261116-20261122.json` | 11-16～11-22 中间页 LCP 的 500ms PV/UV 桶、合计与七天单日分布；11-20 为完整自然日 |
| `scripts/merge-hotel-jump-lcp-pv-uv.cjs` | 合并 11-16～11-19 已验证日桶与 11-20～11-22 新取数据；单日精确，跨日 UV 按日相加不去重 |
| `scripts/build-hotel-jump-lcp-pv-uv.cjs` | 11-14～11-15 CSV → 聚合 JSON；只写聚合值，不写用户/设备/IP/token |
| `scripts/fetch-hotel-jump-lcp-pv-uv-log.cjs` | SGM `log(type=6)` 逐窗口取数、验证并聚合；只写聚合值 |

口径：

- 窗口：2026-11-14 00:00 ~ 2026-11-15 23:59:59（UTC+8）；实际样本覆盖到 11-15 23:59:28。
- 过滤：`name=LCP`、`simpleUrl=https://trip.jd.com/whotel/jump`。
- 去重：按 `uniqueId`。
- 分桶：每 500ms 一档，保留空桶到样本最大值 16.5–17s。
- **PV**：去重后的 LCP 事件数。
- **UV**：桶内 `userId` 去重，缺失时回退 `deviceId`；跨桶 UV 会重复计数，不能把各桶 UV 相加当总 UV。
- 总量：**2,526 LCP PV / 1,004 UV**（同批数据按 deviceId 为 1,018 UV）；11-14 为 1,213 PV / 544 UV，11-15 为 1,313 PV / 599 UV。
- 峰值在 **2–2.5s**：PV 288、桶内 UV 214。
- 11-16～11-22：合计 **18,597 LCP PV / 8,416 日UV合计**；分日 PV / UV 为 3,302/1,409、3,411/1,539、3,577/1,566、3,117/1,412、2,186/1,057、1,718/774、1,286/659；11-20 已补齐为完整自然日。跨日 UV 按日相加，未做跨日用户去重。

生成：

```bash
node scripts/build-hotel-jump-lcp-pv-uv.cjs '/path/vitals明细数据.csv' --start 20261114 --end 20261115
node scripts/fetch-hotel-jump-lcp-pv-uv-log.cjs
```

### 中间页 /jump 逐条 LCP 样本 · 2026-10-29

运营后台导出的单日逐条 LCP 样本，用来回答「真实分布与长尾来自哪里」。原始 CSV 含 `deviceId` / `userId` / `ip` / `sessionId` 和 URL 里的 `accessToken`，**不入仓**；仓内只保留聚合结果。

| 文件 | 内容 |
|---|---|
| `perf/jump-lcp-samples-20261029.json` | 2,778 条去重样本的聚合：整体分位、直方图、24 小时 P50/P95/样本量、LCP 元素分组、系统/网络/运营商/来源页/城市分组，以及与 SGM 日桶的交叉核对 |

- **去重**：CSV 原始 2,779 行，按 `uniqueId` 去重后 2,778 条（重复 1 条，同值同 `originTime`，仅 `sendTime` 不同）。
- **窗口**：`originTime` 落在 2026-10-28 23:59:50 ~ 2026-10-29 23:58:18（UTC+8）；小时按 `originTime + 8h` 对齐。
- **分位**：直接对逐条样本排序计算（线性插值），样本单位是「条」，不是分钟桶/日桶，也不按分钟加权。
- **LCP 元素**：SGM 与 CSV 都没有结构化元素类型，按 `domPath` 文本归类；空 `domPath` 记「未采集」（50.4%），不猜测；`hotelMapPanel` 容器内的 `<img>` 记「地图面板图片」。
- **与 SGM 交叉核对**：同日 SGM `lcpTotal` 2,788（CSV 2,778，差 10 条）、均值 3,159.2ms、≤2.5s 62.58%、2.5–4s 13.34%、>4s 24.08%，与逐样本重算一致，确认是同一批样本。但 SGM 日桶 `lcpTP.TP95` = 4,521ms，逐样本 P95 = 8,963ms（SGM 的 TP50/TP90/TP95 也挤在 3.4–4.5s），两者分位算法不同源，**禁止横比**；LCP 日柱仍用 SGM 日桶值，本文件只做逐样本分析。
- 生成：`node scripts/build-hotel-jump-lcp-samples.cjs <csv> [out.json]`；数据模块 `src/lib/data/hotel-jump-lcp-samples.ts`，页面在 `/hotel-perf` 的「中间页 /jump LCP 逐样本分析」一节。

- 数据模块：`src/lib/data/hotel-perf-window.ts`（窗口聚合、接口窗口均值、LCP 序列）；`src/lib/data/hotel-lcp-elements.ts`（LCP 元素抓取结果与可归因判定）；链结构 `CHAIN_NODES` 只有一份，通过 `buildChains(apis)` 注入不同窗口的耗时。
- **LCP 元素**：SGM 不提供。用 `scripts/capture-lcp-element.cjs --url <预发页> --out <路径>` 现场抓（PerformanceObserver + 系统 Chrome；登录态用 `--storage <storageState.json>` 或直接 `--cookie "<Cookie 请求头>"`，含 httpOnly），产出 LCP 候选元素、选择器、尺寸与截图。五页批量用 `scripts/capture_lcp.sh --cookie-file /tmp/trip-pre-cookie.txt --detail-id <酒店id>`：逐页落到 `perf/lcp-element-<页>-<日期>.json`，末尾汇总每页 `landedOnLogin`（true 即 Cookie 无效），任一页无效则退出码非 0。
- **2026-10-30 抓取结果**（`perf/lcp-element-{home,jump,list,detail,order}-20261030.json` + 同名 `.png`，`meta.usable=true` 的才是有效样本）。页面「LCP 元素」一节的截图来自这些 `.png`，红框不画在图里，而是按 `element.rect` 与 `meta.viewport`（CSS px）换算成百分比叠上去，改抓取结果即可自动跟着变：

  | 页面 | LCP 元素 | 形态 | 尺寸 | LCP | 内容状态 |
  |---|---|---|---|---|---|
  | 首页 | `div.content` | 内容容器文本块 | 390×780 | 312ms | 完整加载（banner 是背景图，不进候选） |
  | 中间页 | `img`（客服图标） | 图标 | 18×18 | 120ms | 几乎空白：无城市/日期参数时不渲染内容，不可归因 |
  | 列表 | `img`（百度地图瓦片） | 第三方图片 | 256×256 | 456ms | 列表已加载，但地图层在列表之下不可见，仍按面积压过卡片图 |
  | 详情 | `div.noUrlImage` | CSS 背景图容器 | 390×214 | 348ms | 完整加载，首图不是 `<img>` |
  | 下单 | `div.eui-auto-center-content` | 弹层文案 | 199×20 | 588ms | 裸 URL 报「此酒店无法预订」，不可归因 |

  两个坑：① 匿名访问五页全部 302 到 `plogin.m.jd.com`，记到的 `p.policy_tip` 是登录页协议行（首轮结果即如此，已作废）；② 多企业账号会被守卫重定向到 `/whotel/enterprise-select`，而直接打开该地址会渲染「暂无企业列表」，必须经 `/whotel` 触发重定向后再点企业名。脚本已内置这两步（`--cookie-file` + `--enterprise-name`，默认「京东商旅」），并写 `landedOnLogin` / `landedOnEnterpriseSelect` / `usable` 三个标记。

## 中间页进入列表首屏拆解 · 尾部均值口径 · 2026-10-12 ~ 10-18 / 10-10 ~ 10-16 / 11-15

对应 `/hotel` 顶部与 `/hotel-perf` 的同名区块，页面复用 `HotelFirstScreenSection.svelte`。
完整口径见 [docs/hotel-first-screen-caliber.md](../../../docs/hotel-first-screen-caliber.md)。

**采样与阈值**：只用 jump URL 的 `vitals_metric` LCP 分钟样本；阈值取 jump 的
`vitals_metric/summary.lcpTP.TP95`。列表页 `/list` 的硬导航 LCP 样本少，不代表用户从中间页
SPA replace 进列表的真实链路，不池化、不合并、不参与主图。

**接口链**：jump 自身接口 + replace 后列表运行期请求。基础链路为
`getCurrentUser → 公司信息/申请配置/申请单取最大 → 可用场景（未采集）→ 差标/jwt 取最大 → saveBizDataInfo`；
随后列表运行期组为
`max(hotel/search, hotel/filter/list, hotel/bim/locationCategory, hotel/bim/findLandmarkByCategory)`。
组内请求并行，取最大避免重复相加；接口值用分钟 `avg`，不是 P99。

| 文件 | 内容 |
|---|---|
| `sgm/first-screen/minute/vitals-jump-minute-<窗口>.json` | jump URL 的 LCP 分钟原数，主图尾部样本来源 |
| `sgm/first-screen/minute/page-jump-minute-<窗口>.json` | jump 页 ① / ② 的 page_metric 分钟原数 |
| `sgm/first-screen/minute/api-*-minute-<窗口>.json` | jump 链路接口 + 列表运行期接口分钟原数 |
| `sgm/first-screen/vitals-summary-jump-<窗口>.json` | jump 样本级 TP95 阈值来源 |
| `sgm/first-screen/hotel-first-screen-breakdown-<窗口>.json` | 派生结果；`primary` 是页面主图，`pages` / `invalidPages` 仅备查 |

三个窗口的主图结果：

| 指标 | 10-12 ~ 10-18 | 10-10 ~ 10-16 | 11-15 |
|---|---:|---:|---:|
| jump LCP TP95 | 5,161.2ms | 5,206.0ms | 4,465.5ms |
| 尾部分钟 / 有 LCP 分钟 | 1,055 / 6,555 | 1,052 / 6,677 | 231 / 711 |
| 尾部均值 LCP | 7,032.1ms | 7,143.3ms | 6,249.5ms |
| ① / ② / ③ / ④ | 549.9 / 443.6 / 3,401.4 / 2,637.1ms | 541.0 / 441.0 / 3,459.7 / 2,701.6ms | 829.1 / 516.7 / 3,459.6 / 1,444.1ms |

11-15 的差标接口全天无分钟数据，229 个可拼接口链的尾部分钟中 171 个缺少必选组，接口段是下限。
列表页硬导航 LCP 不再把 11-15 阈值拉到 9.9s，也不再只剩 12 个尾部分钟。

取数与派生：

```bash
npm run fetch-hotel-first-screen -- --start 20261012 --end 20261018
npm run build-hotel-first-screen -- --start 20261012 --end 20261018

npm run fetch-hotel-first-screen -- --start 20261010 --end 20261016
npm run build-hotel-first-screen -- --start 20261010 --end 20261016

npm run fetch-hotel-first-screen -- --start 20261115 --end 20261115
npm run build-hotel-first-screen -- --start 20261115 --end 20261115
```

## 页面链路性能数据 · 2026-10-15 单日

对应路由页 `/hotel-perf`（页面加载链路、TP95 对比、评分雷达、四段耗时时序、首屏接口链、小时时序、加载量与异常小时）。
`perf/` 下三个文件均按小时桶原样落盘、未二次聚合：

| 文件 | 内容 | 接口 |
|---|---|---|
| `perf/vitals-summary-20261015.json` | 全天 Web Vitals 聚合（LCP/FCP/TTFB/INP/CLS/TBT/TTI 的 TP95、评分、样本数） | `/vitals_metric/summary` |
| `perf/vitals-hourly-20261015.json` | Web Vitals 小时桶（24 小时 + 边界桶） | `/vitals_metric?duration=3600` |
| `perf/page-hourly-20261015.json` | 页面加载分段小时桶（白屏/DNS/TCP/首字节/资源/DOM 等平均耗时 + total） | `/page_metric?duration=3600` |

覆盖节点：首页 `/whotel`、中间页 `/whotel/jump`、列表 `/whotel/list`、详情 `/whotel/detail/*`、下单 `/whotel/order`、订单详情 `/whotel/hotelOrder/*`，以及应用级基线。

口径与限制：

- **vitals 只能按精确 URL 取**：`vitals_metric` 的 `url_like` 会被服务端忽略并返回应用级，带路径参数的 `/detail/:id`、`/list/:city`、`/hotelOrder/:id` 无法单独取到。首页必须用不带尾斜杠的 `https://trip.jd.com/whotel`，带斜杠无样本。
- **SPA 软导航不采 vitals**：列表→详情基本是软跳转，详情页只有 1 个硬加载样本（空桶），因此详情页 vitals 缺失；page_metric 用 `url_like` 子串（`whotel/detail`）可覆盖全部详情页加载。
- **page_metric 的 `url_like` 是子串匹配，不是正则**；列表/详情/订单详情用子串覆盖路径参数，首页/中间页/下单用精确 URL。
- **SGM 不提供 LCP 元素选择器和单条长任务明细**：长任务只能用 TBT 近似，阻塞阶段只能用 page_metric 分段近似；LCP 元素与长任务归因需前端 PerformanceObserver / trace。
- **四段耗时的口径**：请求资源 = DNS+TCP/TLS+首字节+资源加载；代码执行&准备参数 = `domTimeAvg`；逻辑处理&渲染 = 白屏 → onLoad；接口耗时 = 该页首屏串行接口链的合计（`src/lib/data/hotel-api-chain.ts`）。链结构依据 `test-results/2026-10-30 酒店链路五页首屏接口清单.md`：串行步骤相加、并行步骤取最大，jwt / 第二页 search / 直接进入详情等条件接口不计入；节点耗时取同窗口 `perf/api-daily-*` 的接口均值（日桶按当日 total 加权；仍是全量调用均值，不是首屏单次调用）。「可用场景」「成本中心初始化」在接口总览中无对应接口，链合计偏小；应用整体与酒店订单页无首屏接口链。四段在浏览器里并行，不可相加当瀑布图。接口链表（`PerfPageApiChain.svelte`）拆到节点级，`*` 标记含未采集节点的链。链合计可能大于实测 onLoad（列表、下单）：接口均值含翻页/刷新等非首屏调用，且 onLoad 不等待全部异步接口，链合计只能当上界参考。
- **全天加权均值的两个修正**：小时桶里某字段为 0 视为该小时无样本、不计入分母（DNS/TCP/跳转 的 0 可能是真实值，保留）；详情页 00:00 判定为采集异常，不参与均值计算，原值保留在数据文件与页面异常表中。
- **page_metric 桶返回顺序不保证按时间递增**，使用时需按 `time` 排序；vitals 小时桶不含样本数，空桶与“有样本但值为 0”不可区分。
- 核验：3 组独立重查（summary/jump、vitals-hourly/jump、page-hourly/detailAll）数值相对误差 ≤ 1e-9 完全一致，结构无重复时间戳、无非法桶；结果写在各文件 `meta.verification` 与 `meta.structure`。

## 中间页 /jump 上线前后 LCP 对比 · 2026-10-19 ~ 10-25 vs 10-31 ~ 11-06

对应 `/hotel-perf` 的「中间页 /jump：上线前后 LCP 对比（10-19 ~ 10-25 vs 10-31 ~ 11-06）」一节。
「上线」指 **10-30 下午全量**的初始化接口聚合（`getInitInfo`，`POST /mall-web/csc/common/getInitInfo`，把首屏 7 个串行接口并成一次请求）。
窗口：上线前 = **10-19 ~ 10-25**（周一~周日），上线后 = **10-31 ~ 11-06**（周六~周五），两侧都是 5 个工作日 + 2 个周末。

两张表：

1. **同星期单日**：周一配周一……周日配周日，列出当日 PV（`page_metric` 日桶 `total`）、LCP 样本数（`vitals_metric/summary` 的 `lcpTotal`）、日桶 `lcpTP.TP95`，以及前后差值。
2. **同钟点**：两侧逐小时取桶（PV ≥ 100），钟点内按 PV 加权，再对 08:00 ~ 23:00 共 16 个钟点等权平均，给出均值 / TP95 / >4s 占比的前后对比，以及均值、P95、>4s 各有多少个钟点变好。

日桶 TP95 与当日 PV 强相关（10-19 ~ 10-25 日桶拟合 `P95 = a + b·ln(PV)`，b ≈ 925 ms，R² ≈ 0.79，PV 翻倍约 +641 ms），
所以表一只看方向；把 PV 折算到同一水平（发布前几何均值 PV ≈ 2,914）后，上线前 5 个工作日 4,902 ms → 上线后 11-02 ~ 11-06
五个工作日 4,676 ms（-226 ms），幅度明显小于原始日柱差值。

小时桶数据文件（`/vitals_metric?duration=3600` 与 `/page_metric?duration=3600`，成对存在）：

| 文件 | 覆盖（UTC+8） |
|---|---|
| `perf/{vitals,page}-hourly-whotel-jump-20261019-20261025.json` | 10-19 00:00 ~ 10-25 23:00 |
| `perf/{vitals,page}-hourly-whotel-jump-20261026-20261030.json` | 10-26 00:00 ~ 10-30 12:00 |
| `perf/{vitals,page}-hourly-whotel-jump-20261030-20261031.json` | 10-30 00:00 ~ 10-31 23:00（含 11-01 00:00 边界桶） |
| `perf/{vitals,page}-hourly-whotel-jump-20261101-20261103.json` | 11-01 00:00 ~ 11-03 23:00（含 11-04 00:00 边界桶） |
| `perf/{vitals,page}-hourly-whotel-jump-20261104.json` | 11-04 00:00 ~ 23:00（含 11-05 00:00 边界桶） |
| `perf/{vitals,page}-hourly-whotel-jump-20261105.json` | 11-05 00:00 ~ 23:00（含 11-06 00:00 边界桶） |
| `perf/{vitals,page}-hourly-whotel-jump-20261106.json` | 11-06 00:00 ~ 23:00（含 11-07 00:00 边界桶） |

口径：

- 分块文件在 10-30 00~12 时、11-01 00 时重叠，合并时按时间戳去重（后取覆盖先取）；各文件末尾的次日 00:00 边界桶在按 UTC+8 自然日归属时不会落进 10-19 ~ 11-06，无需额外裁剪。
- 同钟点配对两侧都要求 PV ≥ 100；同一钟点跨天按 PV 加权合成一个值，再对 16 个钟点等权（每个钟点一票）。
- 10-30（上线当天，下午才全量）和 10-26 ~ 10-29（第一版已全量）都不进前后窗口，避免混合状态。
- 小时桶没有样本数字段，PV（`page_metric` 的 `total`）只当权重代理；本窗口中间页 LCP 样本 / PV ≈ 0.82。
- 小时桶 LCP TP95 与 TP90 有 99.4% 相等（分位退化），TP95 只当尾部代理，不能和逐样本 P95 横比。
- 08:00（前 4 / 后 3 桶）与 23:00（前 4 / 后 2 桶）两侧桶数不足 4 个，这两个钟点的差值权重不稳。

**数据快照（10-19 ~ 10-25 vs 10-31 ~ 11-06）**（由数据模块现算，页面不写死）：

| 周几 | 上线前 | PV / 样本 / TP95 | 上线后 | PV / 样本 / TP95 | Δ TP95 |
|---|---|---|---|---|---|
| 周一 | 10-19 | 4,266 / 3,872 / 5,301 ms | 11-02 | 3,075 / 2,797 / 4,627 ms | -674 ms |
| 周二 | 10-20 | 4,160 / 3,373 / 5,411 ms | 11-03 | 3,585 / 3,300 / 4,794 ms | -617 ms |
| 周三 | 10-21 | 4,197 / 2,285 / 4,953 ms | 11-04 | 3,604 / 3,285 / 4,935 ms | -18 ms |
| 周四 | 10-22 | 3,939 / 2,367 / 4,969 ms | 11-05 | 3,153 / 2,864 / 4,877 ms | -93 ms |
| 周五 | 10-23 | 2,476 / 2,224 / 5,022 ms | 11-06 | 1,833 / 1,686 / 4,229 ms | -793 ms |
| 周六 | 10-24 | 1,578 / 1,427 / 4,367 ms | 10-31 | 1,310 / 774 / 3,704 ms | -663 ms |
| 周日 | 10-25 | 1,555 / 1,391 / 4,081 ms | 11-01 | 1,354 / 1,215 / 3,744 ms | -338 ms |
| **平均** | — | **22,171 / — / 4,872 ms** | — | **17,914 / — / 4,416 ms** | **-457 ms** |

同钟点（16 个钟点等权）：均值 3,468 → 3,161 ms（**-307 ms，15/16 个钟点变好**）、
TP95 5,053 → 4,725 ms（**-328 ms，12/16**）、>4s 占比 25.0% → 23.1%（**-1.89pp，13/16**）。
ΔTP95 降幅 ≥ 300 ms 的钟点：09:00 / 10:00 / 11:00 / 14:00 / 15:00 / 16:00 / 19:00 / 22:00；
没变好的：12:00、13:00、17:00、18:00、23:00（其中 23:00 三项都变差，但只有前 4 / 后 2 个桶）。

所有统计（同星期配对、同钟点配对、变好钟点数、PV 调整日 TP95）由 `src/lib/data/hotel-jump-release.ts` 现算。

## jump → list 现场链路样本 · 2026-11-02 ~ 2026-11-23

对应 `/hotel-perf` 的「现场链路」及多次「生产复测」。都是开发者本机单次抓取，不是 SGM 日桶聚合，不能与上方数字横比；不同生产样本之间也不能互相替代。

| 文件 | 内容 |
|---|---|
| `src/lib/data/hotel-jump-list-trace.ts` | 2026-11-02 08:57 预发（trip-pre）样本：HAR 47 条（只勾 Fetch/XHR）+ SGM 信标 6 条；LCP 6112ms，有 `dpa`（地图面板 img） |
| `src/lib/data/hotel-jump-list-trace-prod.ts` | 2026-11-09 16:19 生产（trip.jd.com）样本：完整 HAR 158 条 + 信标 6 条；LCP 2332ms，**无 `dpa`**（元素为时间对齐推断）；TTI 6488.8ms |
| `src/lib/data/hotel-jump-list-trace-prod2.ts` | 2026-11-09 16:37 生产同构建复测：完整 HAR 163 条 + 信标 7 条；LCP 3776ms，无 `dpa`；TTI 3641.7ms（**早于 LCP**）；列表可用 9226.8ms |
| `src/lib/data/hotel-jump-list-trace-prod3.ts` | 2026-11-13 01:04 生产第五次：完整 HAR 128 条 + 信标 5 条；LCP 5812ms，dpa 为首张酒店卡片图；hotel/search wait 3405ms |
| `src/lib/data/hotel-jump-list-trace-prod4.ts` | 2026-11-14 14:42 生产第六次：完整 HAR 131 条 + 信标 5 条；LCP 5516ms、TTI 5433.1ms；hotel/search wait 2950ms |
| `src/lib/data/hotel-jump-list-trace-prod5.ts` | 2026-11-16 12:39 生产第七次：完整 HAR 126 条 + 信标 5 条；构建 1.20261114.230524；LCP 2868ms、TTI 2829.5ms；hotel/search 545.7ms（wait 491ms） |
| `src/lib/data/hotel-jump-list-trace-prod6.ts` | 2026-11-16 13:32 生产第八次：关键词“汉庭”/queryType=3；完整 HAR 126 条 + 信标 5 条；LCP 2704ms、TTI 2655.8ms、TBT 289ms；hotel/search 515.8ms（wait 475.1ms） |
| `src/lib/data/hotel-jump-list-trace-prod7.ts` | 2026-11-16 13:44 生产第九次·因私场景：category=1/personal_travel；完整 HAR 125 条 + 信标 6 条；LCP 2844ms、TTI 2796.4ms、TBT 528ms；hotel/search 560.6ms（wait 516.2ms） |
| `src/lib/data/hotel-jump-list-trace-prod8.ts` | 2026-11-23 16:29 生产第十次·因私场景：构建 1.20261118.205830、空关键词；完整 HAR 126 条（page_5 125 条）+ 信标 5 条；LCP 3428ms、TTI 3343.5ms、TBT 337ms；hotel/search 1453.4ms（wait 1411.5ms） |
| `src/lib/data/hotel-jump-list-trace-types.ts` | 各样本共用的 `ProdTraceData` 结构；渲染统一走 `src/lib/components/ProdTraceView.svelte` |

口径要点：

- **11-09 的生产样本 LCP 取 `v[]`（2332 / 3776），不是 TTI。** 两条 HAR 的 `l[]` 都是长任务：FCP 之后各条 `(dur − 50)` 相加正好等于 TBT（652 / 658）；最后一条的结束时刻等于 TTI（6488.8 / 3641.7）。别把 `l[]` 当 LCP 记录。
- **TTI 不能当「列表可用」。** 16:37 那次 TTI 3641.7ms 比 LCP 3776ms 还早：主线程在等 hotel/search 时进入空闲，列表当时是空的。该样本用业务事件 `hotel_search_success` 9226.8ms 作为「列表可用」，并用 `hotel_locate_success` 3521.8ms 标定位完成。
- **LCP 落点不同**：11-02 的 LCP 对齐搜索返回后的地图重绘（瓦片 5985 → LCP 6112）；16:19 对齐首帧地图（瓦片 2027–2040 → LCP 2332）；16:37 也是首帧地图（瓦片 3553–3557 → LCP 3776），但首帧被定位链 + 百度坐标转换（2908–3515）推后了 1.5 秒。所以 11-02 → 11-09 的 −3780ms 不是版本改进幅度。
- **两次生产样本不可互替**：同一构建 `1.20261106.213617`、同一城市（URL cityId=110100，定位 geo=310100）、同一组瓦片坐标（z12 790/294 → z9 98/36），相隔 18 分钟；LCP 差 1444ms、hotel/search 差 2238ms、列表可用差 2800ms。两次都成立的是「LCP 由地图首帧决定」「列表可用由 hotel/search 的 wait 决定」。
- **环境不同**：预发 vs 生产（TTFB 278 vs 48.8 / 58.3ms），11-02 的搜索返回空（`hotel_search_empty`），11-09 有结果（首图 6501 / 9297ms 起）。差异只作方向参考。
- **生产样本的链路数值**（ms，16:19 / 16:37）：jump 初始化 7 接口 985–1678 / 1095–1892；jwt 1981–2378 / 2289–2620；定位链 2558–2983 / 2908–3310；hotel/search 3003–6395 / 3551–9181（wait 3358 / 5589，响应约 21KB）。
- **11-16 第七次**：LCP 2868ms 仍是列表首张卡片图，比第六次提前 2648ms；hotel/search 从 2990.1ms 降到 545.7ms，是最大变化。jump 初始化仍 629.8ms、0–1722.6ms 的 jump 段占 LCP 60.1%；listByCity 仍调两次、getInitInfo 仍调两次、仍有 16 次 OPTIONS。本次定位失败（hotel_locate_failed 2457.6ms），不能把定位事件时间当成优化收益。
- **11-16 第八次（关键词“汉庭”）**：同构建下 LCP 2704ms、TTI 2655.8ms、TBT 289ms；hotel/search 515.8ms（wait 475.1），与第七次基本同量级。LCP 再降 164ms 主要跟随 FCP 从 812ms 降到 680ms 和整体主线程/网络波动，不是搜索接口继续大降。jump 段仍占 LCP 62.1%，listByCity ×2、getInitInfo ×2、16 次 OPTIONS 仍在；定位继续失败，LCP 后最慢卡片图到 3052.4ms。
- **11-16 第九次（因私场景）**：category=1、personal_travel，同构建同关键词。LCP 2844ms、TTI 2796.4ms、TBT 528ms，比第八次慢约 140 / 140.6 / 239ms；FCP 676ms 基本不变。两次 listByCity 拉长到 369.4 / 379.3ms，hotel/search 560.6ms（wait 516.2），主因此私链路的列表初始化与主线程阻塞更重。因私仍加载企业配置类接口，需确认可剔除项；定位仍失败。
- **11-23 第十次（因私场景）**：构建升级到 1.20261118.205830，category=1、空关键词。LCP 3428ms、TTI 3343.5ms、TBT 337ms；dpa 指向列表第 2 张卡片图。search 发出、FCP、jump 初始化与两次 listByCity 均比第九次更快，但 hotel/search 涨到 1453.4ms（wait 1411.5ms，占 LCP 42.4%），最终 LCP 慢 584ms。16 次 OPTIONS 仍在，13 个 tmc-flow-director 预检响应没有 Access-Control-Max-Age；listByCity ×2、getInitInfo ×2 仍未解决。
- 原始 HAR 含 `accessToken` / `uid` / `sessionId` 等，**不入仓**；数据模块只落聚合后的时间戳与耗时。
