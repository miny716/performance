# 酒店中间页进入列表首屏耗时拆解 · 尾部均值口径

> 图在 `/hotel-perf` 的「中间页进入列表首屏耗时拆解」，`/hotel` 顶部复用同一组件。
> 取数：`npm run fetch-hotel-first-screen -- --start <起> --end <止>`
> 派生：`npm run build-hotel-first-screen -- --start <起> --end <止>`

## 核心口径

用户从中间页 `/whotel/jump` 进入后，通过 SPA `history.replace` 切到列表页。jump URL 的 LCP 元素实际是列表页酒店卡片，因此：

- **主样本只用 jump URL 的 LCP 分钟序列**；
- **不使用列表页 `/list` 的硬导航 LCP 样本**，不与 jump 池化；
- **不再取两页 TP95 的较大值**；
- TP95 阈值取 jump 的 `vitals_metric/summary.lcpTP.TP95`；
- 对 LCP ≥ 阈值的 jump 尾部分钟求均值，作为轴总长；
- 各段只在同一批 jump 尾部分钟上求均值，末段为残差。

列表页硬导航只有少量硬加载样本，不代表用户从中间页 replace 进列表的真实链路，只保留在 `pages` / `invalidPages` 里备查，不参与主图。

## 六步算法

1. 取 jump URL 的 `vitals_metric` 分钟桶；
2. 取 jump 的 `vitals_metric/summary` 样本级 TP95；
3. 选出 LCP ≥ 阈值的 jump 尾部分钟；
4. 从 jump `page_metric` 取同一批分钟的 ①②；
5. 从 `api_metric` 逐分钟拼接口链，串行组相加、并行组取最大；
6. ④ = jump 尾部均值 LCP − ① − ② − ③。

每分钟等权，不按页面样本量加权；缺口不补点、不插值。

## 四段口径

### ① 请求资源耗时

- 来源：jump 页 `page_metric`
- 字段：`dnsTimeAvg + connectTimeAvg + ttfbTimeAvg + transTimeAvg + resTimeAvg`
- 不含列表页硬导航的 page_metric

### ② 代码执行&准备参数

- 来源：jump 页 `page_metric.domTimeAvg`
- 不含列表页硬导航的 DOM 时间

### ③ 接口耗时

- 来源：`api_metric` 分钟 `avg`，**不是 P99**
- 逐分钟按链路依赖拼接：

```text
getCurrentUser
→ max(findCompanyById, getApplyConfig, findByTravelTypeAndUserId)
→ 可用场景（SGM 未采集）
→ max(差标, jwt 换票)
→ saveBizDataInfo
→ max(
    hotel/search,
    hotel/filter/list,
    hotel/bim/locationCategory,
    hotel/bim/findLandmarkByCategory
  )
```

- 列表运行期请求与 `hotel/search` 并行，组内取最大，避免把并行请求重复相加；
- `hotel/search` 通常是该组最慢项；
- 未采集组不计入，接口段是下限；
- 不把多个接口 P99 相加。

### ④ 逻辑处理&渲染耗时

- 残差项：`尾部均值 LCP − ① − ② − ③`
- 包含：
  - jump `history.replace` 后的列表 route chunk；
  - 高德定位 / 逆地理 / 百度坐标转换；
  - `hotel/search` 返回后的建卡、卡片图片加载与绘制；
  - 列表 SPA 挂载与渲染；
  - 未采集接口与「应用级分钟 avg vs 尾部单次」的口径差。
- 不能当作纯逐帧渲染耗时。

## 三个窗口结果

| 指标 | 10-12 ~ 10-18 | 10-10 ~ 10-16 | 11-15 |
|---|---:|---:|---:|
| jump LCP TP95 阈值 | 5,161.2ms | 5,206.0ms | 4,465.5ms |
| 尾部分钟 / 有 LCP 分钟 | 1,055 / 6,555 | 1,052 / 6,677 | 231 / 711 |
| 尾部均值 LCP | 7,032.1ms | 7,143.3ms | 6,249.5ms |
| ① 请求资源 | 549.9ms · 7.8% | 541.0ms · 7.6% | 829.1ms · 13.3% |
| ② 代码执行&准备参数 | 443.6ms · 6.3% | 441.0ms · 6.2% | 516.7ms · 8.3% |
| ③ 接口耗时 | 3,401.4ms · 48.4% | 3,459.7ms · 48.4% | 3,459.6ms · 55.4% |
| ④ 逻辑处理&渲染 | 2,637.1ms · 37.5% | 2,701.6ms · 37.8% | 1,444.1ms · 23.1% |

11-15 的差标接口 `listByCityCodeWithSceneCascading` 全天无分钟数据，229 个可拼接口链的尾部分钟中有 171 个缺少必选组；接口段是下限。页面会如实展示该警告。

## 与旧合并口径的差异

旧口径把 `/list` 的硬导航 LCP 与 jump LCP 池化，并取两页 TP95 的较大值。11-15 因此被列表硬导航的高 TP95 拉到 `9,945.6ms`，尾部分钟只剩 12 个，不能代表真实用户链路。

新口径回到 jump 自身的 `4,465.5ms` 阈值和 231 个尾部分钟，同时把 replace 后的列表运行期接口补进 ③。列表硬导航不再影响主图。

## 已知边界

- jump 的 ① / ② 只代表 jump 硬加载；列表软导航的 route chunk 等没有分钟级 page_metric，留在 ④。
- `hotel/search`、`hotel/filter/list` 等是应用级接口，没有 URL 维度；按同一分钟 join，不代表同一次用户请求。
- 接口分钟 `avg` 是全量调用平均，尾部慢用户实际耗时可能更高，因此 ③ 是下限、④ 含口径差。
- `availableSceneByCityAndUser` 未采集。
- 第三方高德 / 百度请求不在 SGM。
- 详情页 `/detail/:id` 无路由级 vitals，不参与拆解。
- SGM `end_second` 含端点，派生时按 `[start, end)` 过滤，原数保留。

## 数据真实性

- 分钟数据按 2.5h 分块查 `duration=60`，每个窗口独立重查并逐项深比较。
- 新增列表运行期接口：`hotel/filter/list`、`hotel/bim/locationCategory`、`hotel/bim/findLandmarkByCategory`。
- 部分低样本分钟 SGM 返回 `tp99=0` 但 `tp90>0`；该 0 原样保留并在 `dataIntegrity.tp99ZeroWithTp90` 计数，不用于分位分析。接口段只使用 `avg`。
- 原始逐条 CSV 不入仓；聚合 JSON 不含用户标识。

## 复现

```bash
npm run fetch-hotel-first-screen -- --start 20261012 --end 20261018
npm run build-hotel-first-screen -- --start 20261012 --end 20261018

npm run fetch-hotel-first-screen -- --start 20261010 --end 20261016
npm run build-hotel-first-screen -- --start 20261010 --end 20261016

npm run fetch-hotel-first-screen -- --start 20261115 --end 20261115
npm run build-hotel-first-screen -- --start 20261115 --end 20261115
```
