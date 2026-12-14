# 酒店首屏资源专项分析

> 分析日期：2026-11-26  
> 指标窗口：SGM `2026-11-16 ~ 2026-11-22`（UTC+8），辅以 2026-11-23 生产 Trace 与当前仓库本地构建  
> 业务代码：`/Users/dongmingming8/JD/Wine/business-travel-fed-test/wmhotel`  
> 指标代码：`/Users/dongmingming8/JD/Wine/business-travel-fed-test/tmc-perf`

## 一、结论先行

1. **首屏总耗时的第一矛盾仍是 `hotel/search` 接口 wait，不是静态资源。** 11-16~11-22 的 `jump -> list` 尾部链路中，接口耗时 `3254.9ms`，占 `5801.8ms` 尾部均值 LCP 的 `56.1%`；`hotel/search` 组在 `969/981` 个尾部分钟里是最后一组最慢项，平均 `2161ms`。资源优化不能替代 search 优化。
2. **资源侧确实有明确的工程问题，核心是“入口包过大 + 动态路由依赖被提前收进主包”。** 当前构建 `app.js 3.49MB / gzip 1.11MB`，`app.css 631KB / gzip 156KB`；入口首屏同时加载二者，资源+代码执行合计已占尾部 LCP 的约 `29.9%`。
3. **最应优先修的是低风险、确定性高的包体污染，而不是先做 `splitChunks`。**
   - `components/index.ts` barrel 让入口一次带入约 `297` 个模块，源码口径约 `JS 376KB + CSS 224KB + 图片资产 994KB`；
   - 全量 `lodash 531KB`、`pinyin-pro 336KB`、`moment 171KB`、`sa-sdk 163KB` 被入口或共享 chunk 带入；
   - `@jd/btrip-component` 根入口引入整包组件和样式；
   - `stores.js` 在入口实例化所有业务 Store，其中仅 `CrossApplicationSharing` 就约 `103KB`。
4. **独立 H5 路径还有一个高风险资源项：`qiankun.start({ prefetch: 'all' })` 会在首屏窗口预取 wmstaff。** 11-09 的生产 HAR 记录到 `381KB CSS + 2486KB JS`，总约 `2.9MB`，在列表定位/搜索阶段占用连接和解析时间。微前端嵌入模式不走该分支，但独立 `trip.jd.com/whotel` 路径需要按 P0 处理。
5. **图片和字体不是当前最大瓶颈，但会拉高尾部稳定性。** 11-23 Trace 中 LCP 是第 2 张酒店卡片图：图片请求在 `3374ms` 开始，LCP `3428ms`，从图片请求到 LCP 约 `54ms`；全部图片到 `3533.9ms`，尾部补全约 `160ms`。字体在 `3350–3427.2ms` 拉取，约 `77ms`，属于 LCP 前后的抖动因素。

**总体判断：**
- 若目标是把 FCP/白屏拉低：入口包、CSS、静态壳、阻塞脚本是主要抓手，预计可争取 `0.3–0.7s`。
- 若目标是把 LCP P95 拉低：应先解决 `hotel/search`，资源侧单独能稳定拿到的空间更接近 `0.1–0.4s`，不能承诺 `1s+`。
- 不能把各项收益直接相加；搜索 wait、图片、字体、地图 SDK 存在时序重叠。

## 二、指标基线

### 2.1 `jump -> list` 尾部链路

数据来源：`src/data/hotel/sgm/first-screen/hotel-first-screen-breakdown-20261116-20261122.json`

| 指标 | 数值 | 说明 |
|---|---:|---|
| jump LCP TP95 阈值 | 4515.2ms | 样本级 TP95，用于选择尾部分钟 |
| 尾部分钟均值 LCP | 5801.8ms | 983 个尾部分钟等权 |
| 请求资源耗时 | 899.7ms / 15.5% | DNS+TCP+TTFB+传输+静态资源，分钟均值 |
| 代码执行&准备参数 | 838.6ms / 14.5% | `domTime`，包含 HTML 解析、入口 JS 执行和初始化 |
| 接口耗时 | 3254.9ms / 56.1% | 串行组相加、并行组取最大；接口段仍是下限 |
| 逻辑处理&渲染耗时 | 808.5ms / 13.9% | 残差，包含列表 route chunk、定位、建卡、卡片图片绘制等 |
| jump FCP TP95 | 1307.1ms | 11-16~11-22 样本级 |
| jump TTFB TP95 | 235.2ms | HTML 首字节 |
| jump TBT TP95 | 186.4ms | 仅 16 条 TBT 样本，仅作方向参考 |

> 说明：`page_metric` 的请求资源、DOM、资源加载在浏览器中可能重叠，不能把各段当作严格串行瀑布相加。

### 2.2 当前仓库构建体积

当前仓库本地生产构建结果：

| 资源 | 原始体积 | gzip | 备注 |
|---|---:|---:|---|
| `app.js` | 3,487,612B / 3.33MiB | 1,107,493B / 1.06MiB | 入口主包 |
| `app.css` | 631,462B / 617KiB | 155,564B / 152KiB | 全量首屏样式 |
| 首屏 JS+CSS 合计 | 4,119,074B / 3.93MiB | 1,263,057B / 1.20MiB | 不含 HTML、字体、图片、SGM SDK |

对比 11-23 生产 Trace：

| 资源 | 11-23 线上 Trace | 当前本地构建 | 差异 |
|---|---:|---:|---:|
| `app.js` | 2,964,436B / gzip 909,055B | 3,487,612B / gzip 1,107,493B | +523,176B raw / +198,438B gzip |
| `app.css` | 539KB | 631KB / gzip 156KB | +约 92KB raw / +约 40KB gzip |

> 当前构建比 11-23 线上采样更大。上线前需要确认实际发布版本、构建命令和 source map 是否一致；若线上确为当前代码，应立即设置包体预算并排查新增依赖。

### 2.3 生产单次 Trace

数据来源：`src/lib/data/hotel-jump-list-trace-prod8.ts`，2026-11-23 16:29:43，生产 `trip.jd.com`，CPU 4× 降速，热缓存。

| 节点 | 时间 | 说明 |
|---|---:|---|
| 文档 TTFB | 52.5ms | HTML 首字节 |
| app.css + app.js | 95–222.9ms | 539KB + 2964KB，均为 304 |
| FCP 前长任务 | 296.9–612.9ms | 316ms |
| FCP | 636ms | 热缓存 |
| list route chunk | 1414–1492.7ms | 79ms |
| AMap SDK | 1553–1620.4ms | 68ms |
| `hotel/search` | 1828–3281.4ms | 1453.4ms，其中 wait 1411.5ms |
| 字体 | 3350–3427.2ms | 77ms |
| 9 张卡片图 | 3374–3533.9ms | 最慢图片补全 159.9ms |
| LCP | 3428ms | 第 2 张酒店卡片图 |

## 三、问题、优先级、修复方案、成本与收益

### P0-1：独立 H5 首屏预取 wmstaff 2.9MB

**问题描述**

`src/platforms/qiankun.js:292-342` 在非 qiankun 环境下注册 `staff` 子应用并执行：

```js
start({
  prefetch: 'all'
});
```

11-09 生产 HAR 记录到 `wmstaff` 的 `381KB CSS + 2486KB JS`，约 `2.9MB`，时间落在列表定位/搜索关键窗口（`tmc-perf/src/lib/data/hotel-jump-list-trace-prod2.ts:149-154`）。11-23 最新 Trace 未记录到该预取，可能是运行在 qiankun 主应用模式或采样范围不同，不能据此认为代码已修复；当前独立 H5 分支仍保留 `prefetch: 'all'`。即使资源是 304，仍要占用连接、解码/解析预算，并可能与 `hotel/search`、地图 SDK、卡片图片争抢带宽和主线程。

**优先级**

- 独立 `trip.jd.com/whotel` 路径：**P0**
- 只在主应用 qiankun 内运行、不会执行该分支的路径：P1（仍需确认主应用是否有等价预取）

**修复方案**

1. 将 `start({ prefetch: 'all' })` 改为 `prefetch: false`，或仅在用户触发“选择出行人/进入 wmstaff”时按需预取。
2. 把 `qiankun` 的注册/启动代码从首屏入口拆到独立异步模块，首屏只加载当前酒店页面。
3. 对已有的 `wmstaff` 预取做一次 HAR 回归，确认不在 `FCP → hotel_search_success` 窗口内出现 `umi.*.js`/`umi.*.css`。
4. 若业务确实需要预取，使用 `requestIdleCallback`/用户意图触发，并设置单次预算，不允许超过 200–300KB。

**成本预估**

- 0.5–1 人日；加上回归验证约 1–1.5 人日。
- 风险低，主要风险是影响 wmstaff 首次打开速度，需要加“用户点击后预取”兜底。

**收益预估**

- 独立 H5 首屏关键窗口移除约 2.9MB 预取流量；
- 预期减少连接/TBT 竞争，按 11-09 Trace 结构估计可降低首屏 `0.1–0.4s`，尾部收益取决于网络；
- 不直接把 2.9MB 当作“节省 2.9MB 首屏传输”，因为它是 304 且未进入 LCP 关键路径，但会抢占关键窗口资源。

**验收**

- HAR 中 `wmstaff` 资源不出现在 `FCP + 0ms` 到 `hotel_search_success + 500ms` 区间；
- 首屏 `onLoad` 前后网络请求数下降，TBT 不退化；
- 点击选人入口后 wmstaff 仍能正常加载。

---

### P0-2：入口包过大，组件 barrel 与根入口依赖把非首屏代码带入主包

**问题描述**

当前 `app.js 3.49MB / gzip 1.11MB`、`app.css 631KB / gzip 156KB`。本地 bundle analysis 显示入口主包中有明显的非首屏/非当前路由依赖：

| 模块/依赖 | 源码口径体积 | 问题 |
|---|---:|---|
| `src/components/index.ts` 及其依赖 | JS 376KB + CSS 224KB + 图片资产 994KB | 入口只用了 `loadingFunction`、`GuardRoute`、`FloatingCustomerService`，却触发整个 barrel；图片资产是构建产物口径，不一定全部首屏下载 |
| `lodash` 全量包 | 531KB | `app.js:10` 只用了 `merge`，但加载了整个 lodash |
| `pinyin-pro` | 336KB | 属于城市选择等页面，却在主包出现 |
| `moment` | 171KB | 由 services/store 依赖链带入；主包不只需要它 |
| `sa-sdk-javascript` | 163KB | 由 `@jd/btrip-component` 根入口等依赖带入 |
| `CrossApplicationSharing` | 103KB | 只在合住/申请单相关页面使用，入口 Store 却立即实例化 |
| `@jd/btrip-component` 根入口样式 | CSS 约 263KB | `Jump.js:26` 从根入口导入，带入整包组件样式 |
| `antd-mobile` 样式 | CSS 约 214KB | 由 btrip-component 根入口依赖带入 |
| `core-js` 相关 | 约 850KB 源码 | `target: ['web','es5']` 与旧浏览器目标带来大量 polyfill |

**关键代码位置**

- `wmhotel/src/platforms/qiankun.js:16`：`loadingFunction` 从 `@/components` barrel 引入。
- `wmhotel/src/platforms/hotel/app.js:15`：`GuardRoute`、`FloatingCustomerService` 从 barrel 引入。
- `wmhotel/src/platforms/hotel/app.js:25`：`createAuthSession` 从 `@jd/btrip-component` 根入口引入。
- `wmhotel/src/platforms/hotel/router.js:2`：`loadingFunction` 从 barrel 引入。
- `wmhotel/src/pages/Jump/Jump.js:26`：从 `@jd/btrip-component` 根入口引入 `MoreTrip`、`SankeInvoice`、`Banner` 等。
- `wmhotel/src/components/index.ts:1-104`：集中 import/re-export 全部组件。
- `wmhotel/src/platforms/hotel/stores.js:1-48`：入口一次性实例化所有模型。
- `wmhotel/config/rspack.hotel.prod.js:61-68`：当前只有 minimizer，没有显式 vendor split；先不要把 `splitChunks` 当第一刀。

**修复方案**

1. **入口与默认路由禁止 barrel import**
   - `loadingFunction` 改为 `@/components/Loading` 直接路径；
   - `GuardRoute`、`FloatingCustomerService` 改为各自目录直接路径；
   - `router.js`、`app.js`、`Jump.js`、`HotelList.js` 及其首屏子组件同理；否则默认 `/jump -> /list` 路由仍会重新拉起 barrel。
2. **包入口改为深路径**
   - `createAuthSession` 改为 `@jd/btrip-component/es/auth-session/createAuthSession`；
   - `Jump.js` 的 `MoreTrip`、`SankeInvoice`、`Banner`、`MHomeRule`、`MHomeCategory`、`getEkbApplyBillUrl` 改为各自 `es/components/...` 或 `es/utils/...` 子路径；
   - 只引入对应子组件的 CSS，不再从根入口引整包样式。
3. **入口 Store 分层**
   - `jump/list` 首屏只实例化 `User`、`Organization`、`HotelFilters`、`HotelFiltersState`、`Hotels`、`HotelInfo`、`Rooms`、`FeatureConfig` 等必要 Store；
   - `CrossApplicationSharing`、`HotelOrder`、`Coupon`、`RedPacket`、`Approval`、`Staff` 等按路由/交互懒创建；
   - 对外保留 `window.apt.Store` 兼容，但通过 getter 或 `ensureStore()` 延迟实例化。
4. **依赖按需导入**
   - `lodash` 改为 `lodash/merge`、`lodash/get` 等，或统一迁移到 `lodash-es`；
   - `moment` 逐步替换为已有 `dayjs`，或至少使用模块化日期工具；
   - 评估 `target`/browserslist 是否还需要 `es5 + core-js` 全量兼容；把浏览器支持范围和产品确认后再裁剪。
5. **在上述模块裁剪完成后再评估 `splitChunks`**
   - 否则只是把大依赖拆成多个仍然会被执行/加载的请求，不能解决根因。

**成本预估**

- 入口 barrel + btrip-component 深路径 + auth-session 深路径：2–3 人日；
- Store 分层：1–2 人日；
- lodash/moment/core-js 逐步治理：2–4 人日（可分批）；
- 首期建议只做 1–4，控制在 **4–6 人日**，不动全量依赖升级。

**收益预估**

- 预计 `app.js` gzip 下降约 `0.20–0.40MB`，`app.css` gzip 下降约 `0.05–0.08MB`；
- FCP `-0.2–0.4s`，FCP 前长任务/TBT 下降 `0.1–0.25s`；
- 当前构建比线上大 0.19MB gzip 的部分，应优先被找回；
- 对 LCP 的收益取决于 `hotel/search` 返回时间，不应单独承诺 LCP 大幅下降。

**验收**

- bundle analyzer 中 `src/components/index.ts` 不再作为入口依赖；
- 入口主包不再出现 `pinyin-pro`、`CrossApplicationSharing`、完整 `@jd/btrip-component` 样式；
- `app.js` gzip ≤ 0.9MB、`app.css` gzip ≤ 110KB 作为第一阶段目标；
- 首屏路由功能、微前端挂载/卸载、`wmstaff` 入口均回归。

---

### P1-1：HTML 首屏没有静态壳，入口脚本和第三方脚本仍可能阻塞首屏

**问题描述**

`wmhotel/index.qiankun.html:61-63` 只放两个空 div，没有静态骨架；`config/rspack.hotel.prod.js:26` 的生产配置为 `scriptLoading: 'blocking'`。生成的 `dist/index.html` 还会在头部注入 SGM 脚本；`index.qiankun.html:68` 的 GIAS `m-tk.js` 也是同步脚本。

这意味着：
- 用户先看到空白，直到 CSS/JS 加载并执行 React；
- SGM、m-tk、app.js 任一处慢，都会把首屏变长；
- 当前 FCP 热缓存 636ms，冷缓存/弱网下白屏风险更高。

**修复方案**

1. 在 HTML 中加入首屏静态壳：
   - 顶部搜索条/日期区域/列表卡片骨架；
   - 样式内联在 head 的关键 CSS，尺寸固定，避免 CLS；
   - React 挂载后平滑覆盖，不允许闪烁两次。
2. 生产入口脚本改为 `scriptLoading: 'defer'`，与 base 配置一致；`app.js` 下载与 HTML 解析并行。
3. `m-tk.js` 改为 `defer`/`async`，先使用 `localStorage` 缓存 `x-api-eid-token`，避免阻塞首个接口和页面脚本。
4. SGM 脚本与 SGM 团队确认采集完整性后，改为 `defer` 或“预加载但不阻塞执行”；不能为了指标而丢失 LCP 采集。
5. 静态壳只覆盖“壳”，不要把酒店卡片假数据当真实结果；真实数据返回前应保持 skeleton 状态。

**成本预估**

- 2–3 人日（含微前端宿主、独立 H5、弱网回归）。
- 风险中等：骨架与真实页面布局不一致会增加 CLS/闪烁。

**收益预估**

- FCP/首屏可见时间 `-0.2–0.4s`；
- 不直接解决 `hotel/search` wait，但能消除“白屏等 JS”的体感问题；
- 对 LCP 的收益取决于骨架是否包含最终 LCP 元素，原则上不作为 LCP 主收益。

---

### P1-2：静态资源仍频繁 304，内容哈希未充分换成 immutable 缓存

**问题描述**

生产 Trace 中 `app.js`、`app.css`、字体均为 304，app.js + app.css 热缓存仍需 `128ms`，字体 `77ms`。文件名本身已经带 content hash，理论上可以长期缓存；当前 304 说明浏览器仍在发起条件请求，重复进入/软导航时会产生额外 RTT 和校验开销。

**修复方案**

1. 对 `/whotel/js/*`、`/whotel/css/*`、`/whotel/font/*`、`/whotel/img/*` 设置：
   - `Cache-Control: public, max-age=31536000, immutable`
2. HTML 使用 `no-cache`/短缓存，确保发版后拿到新 hash。
3. 确认 CDN 不把 `index.html` 与 hash 资源使用同一缓存策略。
4. 在 SGM 资源数据中补 `cache-control`/`transferSize`/`encodedBodySize`，验证命中率。

**成本预估**

- 0.5 人日配置 + 0.5 人日回归，约 1 人日（依赖发布/CDN 同学）。

**收益预估**

- 热缓存重复进入 `-0.1–0.2s`；
- 对首次访问无直接收益；
- 是低成本、低风险的稳定性优化。

---

### P1-3：字体 TTF 体积小但加载时点晚，且有一个字体缺少 `font-display`

**问题描述**

- `src/styles/portal.less:66-76` 引入两个本地 TTF：`jd-font.ttf`、`JDZhengHT-EN-Regular.ttf`，各约 27KB；
- `JDZhengHT` 有 `font-display: swap`，`JDZhengHT-EN` 没有；
- 11-23 Trace 中字体在 `3350–3427.2ms` 才拉取，约 `77ms`，与 LCP 几乎重叠；
- 字体文件仍是 TTF，没有 woff2、subset。

**修复方案**

1. 两个字体都加 `font-display: swap`（或 `optional`，按品牌要求）。
2. 如果字体只用于价格/数字，生成仅包含数字、货币符号、拉丁字符的 woff2 subset；不要预加载全量中文字体。
3. 对首屏实际使用的字体，在 HTML 中 `preload`；不用的字体按需加载。
4. 检查 `JDZhengHT-EN` 是否真的在首屏使用；如果没有，直接删除首屏引用。

**成本预估**

- 1–2 人日（字体子集化 + 视觉回归）。

**收益预估**

- 减少字体 FOIT/延迟，Trace 维度约 `50–100ms`；
- 对 LCP 主要影响是减少“价格/文字最后一次绘制”抖动，不改变 search wait。

---

### P1-4：卡片图统一 `loading="lazy"`，首屏图片没有优先级

**问题描述**

`src/components/HotelItem/components/ImageSize/ImageSize.js:64-67` 对所有酒店图片统一使用：

```jsx
<img src={imageUrl} loading="lazy" ... />
```

没有 `fetchpriority`、`srcset`、`decoding` 区分；而 11-23 Trace 的 LCP 元素正是第 2 张卡片图。当前图片请求 `3374ms` 开始、LCP `3428ms`，本次图片本身只占约 54ms，但：
- 首屏前 2–3 张卡片的图片优先级没有显式声明，弱网下容易被其他资源挤出；
- 当前只在华住、部分 bthhotels、亚朵 URL 上做缩略图，Elong 等域名没有统一尺寸参数；
- 没有统一 WebP/AVIF 协商。

**修复方案**

1. `HotelItem` 把 `index`/`isAboveFold` 传给 `ImageSize`；
2. 首屏前 2–3 张：
   - `loading="eager"`
   - `fetchpriority="high"`（LCP 卡片图）
   - `decoding="async"`
3. 其余图片继续 `loading="lazy"`，避免全量并发。
4. 图片 CDN 统一输出 `w=220`（列表）/`w=440`（详情）尺寸，支持 WebP/AVIF；`srcset` 至少给 1x/2x。
5. 明确图片容器宽高，避免图片加载导致 CLS；已有 CSS 固定宽度，建议补 `width`/`height` 或 aspect-ratio。
6. 用 LCP 元素/图片 URL 采样确认首屏真正的 2–3 张图，不要按接口顺序猜测。

**成本预估**

- 前端 1–2 人日；图片 CDN/供应商支持 1–2 人日，合计 **2–4 人日**。

**收益预估**

- LCP P75 约 `-0.1–0.3s`，LCP 尾部 `-0.2–0.5s`（弱网/图片 CDN 慢时更明显）；
- 图片全部到齐时间约 `-0.1–0.2s`；
- 当前 search wait 占主导，不能把图片优化当作 LCP 的唯一方案。

---

### P2-1：地图 SDK 在定位失败/已有城市时仍继续加载

**问题描述**

- `src/platforms/qiankun.js:236-242` 在 mount 时只要没有 `window.BMap` 就加载百度地图；
- 列表侧还会加载高德 SDK、`log/init`、`ipLocation`、regeo/坐标转换；
- 11-23 Trace 中 AMap SDK `68ms`，`log/init + ipLocation` 与 search 并行；`1872.9ms` 已收到 `hotel_locate_failed`，说明定位失败后仍继续了地图/定位资源。

**修复方案**

1. 用户 URL 已有 `cityId` 且未打开地图态时，跳过 IP 定位和地图 SDK。
2. 定位权限缺失/失败后停止后续 regeo/坐标转换，切换 URL 城市或手动选择城市。
3. 地图 SDK 改为地图面板首次可见时加载，不要 mount 时统一加载。
4. 清理百度/高德双 SDK 的重复兜底，确认当前业务到底使用哪一套；不能同时为两套 SDK 付首屏成本。

**成本预估**

- 1–2 人日；风险中，需回归地图、定位、城市选择、搜索结果一致性。

**收益预估**

- Trace 维度减少约 `50–150ms` 资源与主线程竞争；
- 对 LCP 不保证，但可降低 search 并行阶段的带宽/TBT 干扰。

---

### P2-2：列表 route chunk 仍有 10 个左右请求，可做可控预取

**问题描述**

11-23 Trace 中 list route chunk `1414–1492.7ms`，约 `79ms`，10 个左右 304 请求。动态路由本身是正确方向，但当前 chunk 粒度较碎，切换列表时会出现一次小型请求瀑布。

**修复方案**

1. Jump 页面在首屏搜索接口发出后，用 `requestIdleCallback` 预取 `HotelList` 路由 chunk；不要在所有页面无条件预取。
2. 将 `HotelList` 的首屏依赖（HotelSearchList、HotelItem、图片加载器）与筛选器/地图等非首屏模块继续拆开。
3. 等模块裁剪完成后再做 `splitChunks`/`chunkIds` 调整，避免只改变请求数量不改变执行成本。

**成本预估**

- 1–2 人日。

**收益预估**

- 软导航 `-50–100ms`；
- 对首屏 LCP 的直接收益有限，主要是列表切换体感。

---

### P2-3：资源可观测性不足，无法把 LCP 稳定归因到元素/资源

**问题描述**

现有 SGM 已经能给出 LCP 总量，但对首屏资源的 URL、元素类型、缓存状态、图片厂商、字体加载没有稳定维度；本次只能结合 3 个 Trace 和 bundle analysis 推断。尤其百度/地图域名缺少 `Timing-Allow-Origin`，前端拿不到完整 Resource Timing。

**修复方案**

1. LCP 采样补：`element_type`、图片 URL 域名/尺寸、`fetchpriority`、是否 lazy、是否命中缓存。
2. 首屏资源补：`app.js`、`app.css`、字体、前 3 张卡片图的 `startTime/duration/transferSize/encodedBodySize`。
3. 将 `hotel_search_success`、卡片首图请求开始/结束、地图 SDK 开始/结束纳入同一条 trace。
4. CI 增加预算：`app.js gzip`、`app.css gzip`、首屏请求数、LCP 元素类型占比。
5. 客服浮层、Toast、地图控件与酒店卡片分开统计，避免非核心元素污染 LCP。

**成本预估**

- 1–2 人日接入 + 持续维护。

**收益预估**

- 不直接降低首屏耗时，但能把后续每次优化从“猜测”变成可验收的 A/B；
- 是防止本次包体/预取问题回退的必要条件。

## 四、优先级汇总

| 优先级 | 优化项 | 预计成本 | 预估直接收益 | 主要风险/依赖 |
|---|---|---:|---|---|
| P0 | 独立 H5 移除/延后 wmstaff `prefetch:'all'` | 0.5–1.5 人日 | 关键窗口移除约 2.9MB 预取，首屏竞争 `-0.1–0.4s` | 影响 wmstaff 首开，需点击后预取兜底 |
| P0 | 入口包治理：barrel/深路径/Store 分层 | 4–6 人日 | `app.js gzip -0.20–0.40MB`，`app.css gzip -0.05–0.08MB`，FCP `-0.2–0.4s` | 微前端挂载、路由、UI 回归 |
| P1 | 静态壳 + `defer` + 第三方脚本非阻塞 | 2–3 人日 | FCP/首屏可见 `-0.2–0.4s`，减少白屏 | 骨架闪烁/CLS，SGM 采集完整性 |
| P1 | hash 资源 immutable 缓存 | 1 人日 | 重复进入 `-0.1–0.2s` | CDN/发布配置 |
| P1 | 字体 woff2/subset/preload/swap | 1–2 人日 | 字体链路 `-50–100ms`，减少文字抖动 | 品牌字体授权/视觉 |
| P1 | 首屏卡片图 eager/high + CDN 尺寸/格式 | 2–4 人日 | LCP P75 `-0.1–0.3s`，尾部 `-0.2–0.5s` | 图片供应商、CDN 支持 |
| P2 | 定位失败/已有城市跳过地图与 IP 定位 | 1–2 人日 | 资源竞争 `-50–150ms` | 地图/定位/城市一致性 |
| P2 | 列表 route chunk 按需预取/重组 | 1–2 人日 | 列表切换 `-50–100ms` | 额外流量、缓存命中 |
| P2 | 资源可观测性与 CI 预算 | 1–2 人日 | 无直接 UX 收益，防止回退 | SGM/埋点字段扩展 |

> 说明：表中收益是“单次 Trace + 当前 bundle 结构”的工程估算，不是 A/B 实测。接口 wait、图片、字体、地图存在重叠，禁止简单相加。

## 五、建议实施顺序

### 第 1 周：先做确定性和低风险项

1. 独立 H5 移除 `prefetch:'all'`，改为用户意图/空闲预取。
2. 入口 barrel 改直接 import；`createAuthSession`、Jump 的 btrip-component 改深路径。
3. 静态资源 immutable 缓存配置。
4. 加一次 bundle analyzer 报告作为基线，冻结当前体积。

### 第 2 周：入口包和首屏壳

1. 入口 Store 分层，移除 `CrossApplicationSharing`、订单/合住等非首屏模型。
2. 处理 `lodash`、`moment`、`pinyin-pro`、`core-js` 的按需/目标浏览器策略。
3. 增加静态骨架 + `defer`，把 SGM/m-tk 移出阻塞路径。
4. 用真实 LCP 元素采样确认首屏前 3 张卡片图。

### 第 3 周：图片、字体、地图

1. 首屏图片 `eager`/`fetchpriority`/CDN 尺寸和格式。
2. 字体 woff2/subset/preload/swap。
3. 地图/定位按条件加载，定位失败后停止后续链路。
4. 基于新数据做一次 A/B 或灰度对比。

### 第 4 周起：持续治理

1. 把 `app.js gzip`、`app.css gzip`、首屏请求数、LCP 元素类型、search wait 纳入 CI/看板。
2. 每次发布检查是否新增了入口依赖。
3. 只有在前述模块裁剪完成后，再评估 `splitChunks`/vendor chunk 的收益。

## 六、验收指标

每次优化至少同时看：

- `app.js` gzip、`app.css` gzip；
- FCP P50/P75/P95、FCP 前长任务、TBT P95；
- LCP P50/P75/P95、LCP 元素类型与图片 URL；
- `hotel/search` wait 和 `hotel_search_success`；
- 首屏请求数、`app.js`/`app.css`/字体/首屏图片的 cache 状态；
- 首屏图片全部到齐时间；
- 地图 SDK、IP 定位、wmstaff 预取是否出现在首屏窗口；
- 微前端模式与独立 H5 模式分别验收。

## 七、数据与代码索引

- 指标拆解：`tmc-perf/src/data/hotel/sgm/first-screen/hotel-first-screen-breakdown-20261116-20261122.json`
- HTML 后资源分析：`tmc-perf/src/data/hotel/perf/jump-post-html-20261116-20261122.json`
- 11-23 生产 Trace：`tmc-perf/src/lib/data/hotel-jump-list-trace-prod8.ts`
- wmstaff 预取 Trace：`tmc-perf/src/lib/data/hotel-jump-list-trace-prod2.ts`
- 入口：`wmhotel/src/platforms/qiankun.js`
- 路由与 barrel：`wmhotel/src/platforms/hotel/router.js`、`wmhotel/src/components/index.ts`
- Store：`wmhotel/src/platforms/hotel/stores.js`
- 构建：`wmhotel/config/rspack.hotel.prod.js`、`wmhotel/config/rspack.base.js`
- 卡片图：`wmhotel/src/components/HotelItem/components/ImageSize/ImageSize.js`
- 字体：`wmhotel/src/styles/portal.less`
