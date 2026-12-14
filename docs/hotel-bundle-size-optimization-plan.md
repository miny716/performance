# 酒店首屏包体积优化方案

> 版本：2026-11-28  
> 适用仓库：`/Users/dongmingming8/JD/Wine/business-travel-fed-test/wmhotel`  
> 分析对象：入口 `app` bundle、首屏 CSS、首屏依赖图  
> 目标：降低 HTML 首屏的 JS/CSS 下载、解析和执行成本，改善 FCP、TBT，并为 LCP 稳定性提供空间

## 一、目标与边界

### 1.1 目标

以当前生产构建为基线，分两阶段压缩首屏静态资源：

| 阶段 | `app.js` gzip 目标 | `app.css` gzip 目标 | 首屏 JS+CSS gzip |
|---|---:|---:|---:|
| 当前基线（2026-11-28 工作区重建） | 1,165,177B | 159,435B | 约 1.32MB |
| 阶段 1：清理依赖边界 | ≤ 1.00MB | ≤ 150KB | ≤ 1.15MB |
| 阶段 2：依赖裁剪 + CSS 治理 | ≤ 0.85MB | ≤ 125KB | ≤ 0.98MB |
| 挑战目标 | ≤ 0.75MB | ≤ 110KB | ≤ 0.86MB |

首屏性能目标：

- FCP P75：`-0.2–0.4s`
- FCP P95：`-0.2–0.5s`
- FCP 前长任务/TBT：`-0.1–0.25s`
- 不在本方案中承诺单独把 LCP 降低 1s 以上；LCP 仍受 `hotel/search` 接口 wait 影响

### 1.2 不在本方案内

- 不优化 `hotel/search` 服务端耗时；
- 不调整业务接口调用链；
- 不先做大规模 `splitChunks`；
- 不为了减包删除真实业务能力；
- 不把图片、字体、地图资源混入 bundle 指标中重复计算。

## 二、当前基线

### 2.1 当前构建体积

2026-11-28 使用当前工作区依赖重新构建：

| 文件 | raw | gzip |
|---|---:|---:|
| `app.js` | 3,735,371B / 3.56MiB | 1,165,177B / 1.11MiB |
| `app.css` | 656,415B / 641KiB | 159,435B / 156KiB |
| 首屏 JS+CSS | 4,391,786B / 4.19MiB | 1,324,612B / 1.26MiB |

> 2026-11-23 生产 Trace 记录的是 `app.js 2,964,436B / gzip 909,055B`、`app.css 539KB`。当前工作区构建比线上采样大约 `+0.25MB gzip JS`、`+40KB gzip CSS`，说明存在依赖版本漂移或新增入口依赖。优化前必须先固定发布版本，重新产出一份线上基线，避免拿不同版本做对比。

### 2.2 当前入口的主要负担

bundle analysis 显示入口及默认路由链路中存在以下问题：

1. **组件 barrel 被大范围引用**
   - `src/components/index.ts` 集中 import/re-export 全部组件；
   - 当前 `src` 中有 `63` 个文件、`81` 处引用 `@/components`；
   - 入口只直接需要很少几个组件，但因为其他页面也引用 barrel，Rspack 会把共享结果放到入口/共享 chunk。

2. **第三方组件包从根入口导入**
   - 当前有 `15` 个文件、`18` 处从 `@jd/btrip-component` 根入口导入；
   - 根入口包含组件样式、antd-mobile 样式、Sensors、pinyin-pro 等依赖；
   - 默认 `/jump` 页面的 `MoreTrip`、`Banner`、`SankeInvoice` 等也从根入口引入。

3. **非首屏 Store 在入口实例化**
   - `src/platforms/hotel/stores.js` 在模块加载时 `new` 所有模型；
   - 包含 `HotelOrder`、`CrossApplicationSharing`、`Coupon`、`RedPacket`、`Approval`、`Staff` 等；
   - 这些模型只在部分路由使用，不应成为入口初始化成本。

4. **全量工具库/旧兼容代码**
   - `lodash` 全量包约 `531KB`（源码口径）；
   - `moment` 约 `171KB`；
   - `pinyin-pro` 约 `336KB`；
   - `core-js` 相关约 `767KB`（源码口径，最终产物会经过 tree-shaking/minify）。

5. **CSS 全量进入首屏**
   - 当前 `app.css` 约 `641KB / 159KB gzip`；
   - `antd-mobile`、`btrip-component`、`btrip-eui-mobile`、项目组件样式均可能在首屏 CSS 中；
   - 页面级 CSS 没有按真实首屏需要严格收敛。

### 2.3 已做的实验结论

为了确认优先级，本次做了两个小实验：

1. 删除 `CityFilters.js` 里未使用的 `import { _ } from 'core-js'`：
   - `app.js` 仅变化约 `15B`，没有可感知收益；
   - 说明当前构建中 `core-js` 的来源不止这一处，或已被 tree-shaking/其他依赖共同引入；
   - 该 import 仍应删除，但**不能把它当作主要减包方案**。

2. 只把入口、`app.js`、`router.js` 和默认 `/jump`、`/list` 的少量 barrel/root import 改为直接路径：
   - `app.js` 减少约 `25KB raw / 8KB gzip`；
   - 原因不是改动无效，而是其他路由仍引用 barrel，Rspack 仍把组件图放进共享入口 chunk；
   - 结论：**必须做全仓 import boundary 治理，不能只改入口 4 行。**

## 三、问题清单与优先级

每条问题都按「问题描述、优先级、修复方案、风险与成本、预估收益」对齐，详细实现见后半部分。

| 编号 | 问题描述 | 证据 | 优先级 | 修复方案 | 风险与成本 | 预估收益 |
|---|---|---|---|---|---|---|
| PKG-1 | 包管理器版本与 lockfile 不一致，且本地依赖漂移 | `package.json` 的 `packageManager` 是 pnpm `7.33.7`，`pnpm-lock.yaml` 是 `lockfileVersion: 9.0`；本地 `@jd/btrip-component` 实际为 `1.2.11-beta.4`，package/lock 声明 `1.2.9` | P0 | 统一到支持 lockfile v9 的 pnpm 9.x；清理 node_modules 后执行 `pnpm install --frozen-lockfile`；CI 加版本校验 | 低；1 人日；需要确认发布机/CI 的 corepack 版本 | 先消除“同一份代码构建出不同包体”的风险，才能可靠衡量减包收益 |
| BL-1 | 组件 barrel 导致非首屏组件进入共享入口 | `63` 个文件、`81` 处引用 `@/components` | P0 | 全仓改为具体组件路径，并加 ESLint/import boundary 校验 | 中；1–2 人日 + UI 回归 | 去除大量组件 JS/CSS 对入口的污染，预计 gzip 减少 `0.05–0.20MB` |
| PKG-2 | `@jd/btrip-component` 根入口带入整包样式和依赖 | `15` 个文件、`18` 处根入口导入；根入口还会带入 antd-mobile、Sensors 等 | P0 | 改 `es/components/...`、`es/auth-session/...` 深路径；建立 btrip 适配层 | 中；1–2 人日；深路径依赖包内部结构 | 减少整包组件/CSS，预计 gzip 减少 `0.05–0.15MB` |
| STORE-1 | 入口一次性实例化全部业务 Store | `src/platforms/hotel/stores.js` 直接 `new` 订单、合住、审批、优惠券、选人等 Store | P1 | 拆 `coreStores` / `featureStores`，按路由或首次使用懒创建 | 中；1–2 人日；MobX inject 和 `window.apt.Store` 回归 | 降低入口初始化 JS/执行时间，预计 TBT/FCP 前长任务 `-0.05–0.15s` |
| DEP-1 | 全量 lodash / moment / pinyin-pro / core-js | 源码扫描：lodash 48 处、moment 18 处、pinyin-pro 1 处、core-js 2 处；pinyin-pro 只属于城市选择等页面 | P1 | 单方法 lodash import；moment 逐步迁移 dayjs；pinyin 保持路由懒加载；删除无用 core-js 入口 | 中；2–4 人日；日期/数据逻辑需要回归 | JS gzip `-0.08–0.20MB`，并降低入口解析/执行成本 |
| CSS-1 | 首屏 CSS 包含全量组件/第三方样式 | 当前 `app.css` 约 `641KB / 159KB gzip` | P1 | btrip 子路径样式；antd-mobile 按需；页面级 CSS 留路由；首屏关键 CSS 内联 | 中；1–2 人日；样式顺序和视觉回归 | CSS gzip `-0.03–0.08MB`，FCP 前置渲染成本下降 |
| LEG-1 | `target: es5 + >5%` 带来兼容转换，且 polyfill 边界不清 | `target: ['web','es5']`；SWC `targets: '> 5%, iOS > 12'`；core-js 来源分散 | P1 | 用真实设备分布确定浏览器矩阵；集中 polyfill 入口；验证 `core-js/full/index.js` 是否仍被引用 | 中；1–2 人日；旧设备/WebView 风险 | 减少兼容 helper/polyfill；预计 JS gzip `-0.03–0.10MB` |
| SPLIT-1 | 列表 route chunk 较碎，切换时有请求瀑布 | 11-23 Trace 中 list route chunk `79ms`，约 10 个左右请求 | P2 | 模块裁剪完成后再做 route prefetch、vendor/runtime split | 中；1–2 人日；额外流量和缓存命中 | 列表切换 `-50–100ms`，不保证降低首屏 LCP |
| CI-1 | 没有包体积门禁，容易回退 | 当前没有 dedicated bundle budget 脚本 | P1 | CI 记录 app.js/app.css gzip、入口依赖、关键 chunk 数 | 低；0.5–1 人日 | 防止后续迭代回退；不直接产生 UX 收益 |

> 优先级判断标准：P0 = 先修复否则无法稳定测量或会影响绝大多数首屏；P1 = 明确有收益、需要业务回归；P2 = 在前置优化完成后再做。

## 四、总体策略


按以下顺序执行，不要先拆 vendor：

```text
固定基线
  → 包管理/依赖版本统一
  → 全仓禁止 barrel / 根入口导入
  → 入口 Store 分层
  → 依赖库按需化
  → CSS 收敛
  → 必要时再做 splitChunks / route preload
  → CI 体积门禁
```

核心原则：

- **先减少“被打进图的模块”，再讨论“拆成几个请求”**；
- **每个入口 import 都必须能说明为什么首屏需要它**；
- **动态路由只有在其依赖没有被入口/共享 chunk 吃掉时才有意义**；
- **任何优化都要同时看 gzip、FCP、TBT 和业务回归**。

## 五、实施工作流

### 阶段 0：固定基线和测量口径（0.5 人日）

**动作**

1. 用真实发布配置重新构建一次，不使用本地旧 `dist`。
2. 产出以下基线文件：
   - bundle analyzer 的 JSON/HTML；
   - `app.js` raw/gzip；
   - `app.css` raw/gzip；
   - 首屏入口 chunk 列表；
   - `/jump`、`/list` 实际请求资源列表。
3. 在 CI 或本地脚本中固定统计命令，例如：

```bash
npx rspack build -c ./config/rspack.hotel.prod.js --json /tmp/wmhotel-stats.json
node scripts/check-bundle-size.cjs
```

> 当前仓库可以直接用 `ANALYZER=true npm run buildHotel` 或 `npx rspack build --analyze` 生成可视化分析；建议另存一份 JSON，便于 CI 比较。

**验收**

- 基线版本、依赖版本、构建命令、输出 hash 全部记录；
- 后续每个 PR 都能对比同一份基线。

---

### 阶段 0B：包管理统一与依赖引用审计（P0，1–2 人日）

#### 问题

当前包管理和本地安装状态存在两个会直接污染包体结论的问题：

1. `package.json` 的 `packageManager` 仍是 pnpm `7.33.7`，但 `pnpm-lock.yaml` 是 `lockfileVersion: 9.0`。pnpm 7 与 lockfile v9 不匹配，`pnpm why` 当前也会报错，无法可靠做依赖溯源。
2. 本地 `node_modules/@jd/btrip-component` 实际解析到 `1.2.11-beta.4`，而 `package.json` 和 lockfile 声明的是 `1.2.9`。这说明当前工作区的 node_modules 不是按 lockfile 安装的；用它构建出的 `app.js` 不能直接和线上 1.2.9 版本做减包前后的比较。

#### 具体修复

1. **统一包管理器版本**
   - 选择与 lockfile v9 兼容的 pnpm 9.x；
   - 更新 `package.json` 的 `packageManager`；
   - CI、发布机、开发机统一使用 corepack：

```bash
corepack use pnpm@9
pnpm --version
```

2. **强制按 lockfile 安装**

```bash
pnpm install --frozen-lockfile
```

发布流程中禁止：

```bash
pnpm install --no-frozen-lockfile
pnpm update
```

3. **增加依赖一致性检查**
   - CI 检查 `package.json`、`pnpm-lock.yaml`、`node_modules` 的版本是否一致；
   - 检查 `packageManager` 与 lockfile 版本兼容；
   - 检查 `@jd/btrip-component` 等核心包实际解析版本；
   - 检查 node_modules 是否存在多个主版本。

```bash
node -p "require('./package.json').packageManager"
head -5 pnpm-lock.yaml
pnpm list --depth 0
pnpm why @jd/btrip-component
readlink node_modules/@jd/btrip-component
```

4. **每次包体对比必须使用干净安装**
   - 优化前：记录 lockfile hash；
   - 优化后：同一 lockfile、同一 pnpm 版本、同一 Node 版本重新安装并构建；
   - 否则不能比较 `app.js` 大小。

#### 依赖引用审计结论

以下是 2026-11-28 对 `src/`、`config/`、`scripts/` 的静态扫描结果。计数是“import/require 出现次数”，不等于运行时下载体积。

**A. 业务代码有直接引用，保留，但需要治理导入方式**

| 包 | 引用情况 | 处理结论 |
|---|---|---|
| `@jd/btrip-component` | 15 个文件、20 处 | 保留能力，禁止根入口，改深路径 |
| `@jd/btrip-eui-icons` | 47 个文件、48 处 | 保留；按具体 icon 导入 |
| `@jd/btrip-eui-mobile` | 76 个文件、90 处 | 保留；按组件/样式导入 |
| `@jd/btrip-eui-theme` | 2 处 CSS | 保留，但去重，不全局重复引入 |
| `@jd/btrip-operational-core` | 1 处，`src/services/banner.js` | 保留，按运营广告能力使用 |
| `@jd/btrip-operational-react` | 1 处，`src/services/banner.js` | 保留 |
| `@jd/btrip-rpc` | 3 处 | 保留 |
| `@jd/btrip-utils` | 18 处 | 保留 |
| `@jd/h2o-js-sdk` | 1 处，`src/models/HotelFilters.js` | 保留；确认 `getConfig` 是否为列表首屏必需 |
| `@jd/jme-sdk-adapter` | 1 处，`src/utils/jmeShare.js` | 保留，分享场景按需加载 |
| `@jd/sgm-event-reporting` | 9 个文件、10 处 | 保留；不要在多个入口重复初始化 |
| `@jd/sgm-web` | 1 处源码 + 构建插件 | 保留，注意 HTML 脚本阻塞 |
| `big.js` | 13 处 | 保留；金额计算不可随意删 |
| `clipboard` | 7 处 | 保留；仅详情/分享等页面使用 |
| `compressorjs` | 1 处 | 保留；仅图片上传使用 |
| `dingtalk-jsapi` | 1 处，平台适配层 | 保留，按平台动态加载 |
| `i18next` / `react-i18next` | 1 / 2 处 | 保留 |
| `lodash` | 43–48 个文件 | 保留能力，改单方法导入 |
| `mobx` / `mobx-react` | 63 / 82 处 | 保留，但 Store 需要分层 |
| `moment` | 18 处 | 保留能力，逐步迁移 dayjs |
| `pinyin-pro` | 1 处，`CitySelection` | 保留，但必须保持路由懒加载 |
| `qiankun` | 3 处 | 保留；首屏不加载 wmstaff 预取 |
| `react` / `react-dom` | 156 / 11 处 | 保留 |
| `react-content-loader` | 1 处 | 保留，首屏骨架需要 |
| `react-loadable` | 4 处 | 保留，但检查重复加载 |
| `react-router-dom` | 2 处 | 保留 |
| `uuid` | 3 处 | 保留 |

**B. 业务代码没有直接 import，但可能是 peer/transitive/build-time，不能直接删**

| 包 | 原因 | 处理动作 |
|---|---|---|
| `antd-mobile` | `@jd/btrip-component` 的 peer dependency | 先改掉 btrip 根入口，再用 `pnpm why antd-mobile` 判断是否仍需要 |
| `sa-sdk-javascript` | `@jd/btrip-component` 的 peer dependency；SGM/Sensors 链路可能间接使用 | 不能仅凭源码无 import 删除，先检查 btrip 与 SGM 依赖树 |
| `tslib` | btrip 多个包的运行时 helper 依赖 | 保留为兼容依赖；不要和业务 import 数量混淆 |
| `intersection-observer` | 业务源码无直接 import | 干净安装后执行 `pnpm why`；确认无 polyfill 需求后再删 |
| `events`、`process`、`url`、`util`、`https-browserify`、`stream-http` | `config/rspack.base.js` 的 fallback / polyfill | 保留到 fallback 移除；如只用于构建，可移到 devDependencies |
| `sm-crypto` | 业务源码无直接 import；由 `@jd/btrip-fetch` 间接使用 | 保留为 transitive 依赖，禁止业务代码直接引用 |
| `simple-endpoint` 等 override | 通过 pnpm override 指向 JD 包，业务源码无直接 import | 先用 `pnpm why` 确认 transitive 使用者，暂时不要删除 |
| `mini-css-extract-plugin`、`file-loader`、`url-loader`、`ts-loader` | 当前 config 已主要使用 Rspack 内置 CSS/asset/SWC 能力，未直接引用 | 清理前先确认没有旧配置或脚本依赖，再从 devDependencies 删除 |
| `stylelint-formatter-gitlab` | 被 `stylelint:ci` 脚本路径引用 | 保留在 devDependencies，不放进 dependencies |
| `@jd/btrip-cli-core` / `@jd/btrip-cli-rules` | 通过 `ekb-cli` 工具链使用，不是业务源码 import | 保留在 devDependencies |
| `@commitlint/config-conventional`、`commitlint`、`conventional-changelog-cli`、`cz-conventional-changelog`、`husky`、`lint-staged`、`prettier` | 提交/发布工具链 | 作为 devDependencies 管理，不参与 bundle |

**C. 需要进一步核验的包**

- `antd-mobile`：根入口是否真的被业务使用，还是只被 btrip-component 的样式入口带入；
- `sa-sdk-javascript`：是否存在 SGM/Sensors 的间接调用；
- `intersection-observer`：是否有旧浏览器补丁需求；
- `core-js`：哪些 polyfill 是实际需要的，哪些是全量入口/依赖副作用；
- `tslib`：是否应该由 peer dependency 统一版本，避免多份 helper。

#### 风险与成本

- **成本**：1–2 人日，主要是发布机/CI 版本切换和一次干净安装回归。
- **风险**：升级 pnpm 后 lockfile 解析、store 布局变化、发布脚本环境差异。
- **禁止动作**：不要通过 `pnpm update`、删除 lockfile、或手动改 node_modules 来“暂时让构建通过”。

#### 预估收益

- 直接包体收益：**0**（这是基线治理）；
- 间接收益：避免把 `1.2.11-beta.4` 和 `1.2.9` 的差异误判为优化成果；
- 使后续 `app.js`/`app.css` 对比具备可信度；
- 让“某个包是否被引用”从猜测变成可重复的审计结果。

---

### 阶段 1：全仓 import boundary 治理（2–3 人日）

这是本方案的第一优先级，收益确定性最高。

#### 1.1 禁止业务代码引用组件 barrel

新增规则：

```text
禁止：import { Header } from '@/components'
改为：import Header from '@/components/Header'
```

需要处理：

- `src/components/index.ts` 保留兼容导出，但业务代码不再引用；
- `src/pages/**`、`src/platforms/**`、`src/components/**` 全部改造；
- 组件内部也不能再通过 barrel 互相引用，否则会形成循环拉取。

建议用 ESLint 规则固化：

```js
'no-restricted-imports': [
  'error',
  {
    paths: [{
      name: '@/components',
      message: '请使用具体组件路径，避免把整个组件 barrel 打入首屏'
    }]
  }
]
```

也可以用仓库内脚本：

```bash
rg -n "from ['\"]@/components['\"]" src
```

**目标**

- 将当前 `63` 个文件、`81` 处 barrel 引用清零；
- `src/components/index.ts` 不再出现在入口依赖图中。

**成本**

- 机械改造 1 人日；
- 组件互相依赖和 CSS 顺序回归 1–2 人日。

**风险**

- 某些组件依赖 barrel 的导出顺序或 CSS 顺序；
- 改造后需要重点回归日期选择、Modal、HotelItem、Header/Content。

---

#### 1.2 `@jd/btrip-component` 改深路径

禁止：

```js
import { MoreTrip, Banner, createAuthSession } from '@jd/btrip-component';
```

改为：

```js
import MoreTrip from '@jd/btrip-component/es/components/MoreTrip/MoreTrip';
import Banner from '@jd/btrip-component/es/components/Banner';
import { createAuthSession } from '@jd/btrip-component/es/auth-session/createAuthSession';
```

当前重点文件：

- `src/platforms/hotel/app.js`
- `src/pages/Jump/Jump.js`
- `src/pages/Home/Home.js`
- `src/pages/CTrip/Ctrip.js`
- `src/pages/OrderList/OrderList.js`
- `src/pages/OrderDetail/OrderDetail.js`
- `src/pages/OrderPage/OrderPage.js`
- `src/pages/HotelLeave/HotelLeave.js`

建议建立 `src/components/btrip/` 适配层，避免业务代码直接散落大量包内部路径：

```ts
// src/components/btrip/MoreTrip.ts
export { default } from '@jd/btrip-component/es/components/MoreTrip/MoreTrip';
```

这样即使上游包内部路径变化，也只需要改一层。

**目标**

- 不再加载 `@jd/btrip-component` 根入口的整包组件和样式；
- 预计可移除一部分 `antd-mobile`、`btrip-component`、Sensors 相关首屏 CSS/JS。

**成本**

- 1–2 人日；
- 组件路径、样式、默认导出/命名导出需要逐个确认。

**风险**

- 深路径依赖包内部结构，升级 `@jd/btrip-component` 时可能变化；
- 必须锁定版本并补回归清单。

---

#### 1.3 去掉全量 `core-js`/无关 polyfill

当前至少有以下点需要处理：

- `src/models/CityFilters.js:5`：`import { _ } from "core-js"` 未使用；
- `src/platforms/hotel/app.js:20`：显式引入 `core-js/modules/es.promise.all-settled.js`。

处理原则：

1. 未使用的 `core-js` import 直接删除；
2. 只保留真实用到的 polyfill；
3. 将 polyfill 集中到入口/兼容层，不要散落在每个业务模块；
4. 不要使用 `import 'core-js'`、`import 'core-js/stable'` 这类全量入口，除非明确需要旧浏览器全量支持。

> 注意：本次实验删除 `CityFilters` 中的 `core-js` import 没有明显减包，说明它不能单独解决问题；仍需结合全仓依赖和浏览器目标一起处理。

---

### 阶段 2：入口 Store 分层（1–2 人日）

当前 `src/platforms/hotel/stores.js` 在模块初始化时创建所有 Store。建议改成“核心 Store + 懒加载 Store”。

#### 2.1 核心 Store

默认 `/jump -> /list` 首屏保留：

- `User`
- `Organization`
- `HotelFilters`
- `HotelFiltersState`
- `Hotels`
- `HotelInfo`
- `Rooms`
- `FeatureConfig`
- `CityFilters`（如果首屏仍需要城市选择）

#### 2.2 路由/交互 Store

按路由或首次使用再创建：

- `HotelOrder`
- `OrderListModel`
- `Coupon`
- `RedPacket`
- `HotelCheck`
- `Approval`
- `CrossApplicationSharing`
- `Staff`
- `PersonnelSelection`

#### 2.3 实现建议

不要简单用 `Proxy` 直接“看起来懒加载”，因为：

```jsx
<Provider {...stores}>
```

在 spread 时会枚举所有属性，可能立刻触发所有 getter，反而失去懒加载效果。

建议：

- 拆成 `coreStores` 和 `featureStores`；
- `App` 首屏只注入 `coreStores`；
- 页面/弹窗需要额外 Store 时，在自己的路由层创建或提供；
- 对 `window.apt.Store` 保留兼容时，用显式 `ensureStore(name)`；
- 对 MobX `inject` 的 key 做一次全量扫描，确保没有运行时拿到 `undefined`。

实现形态可以按下面的边界拆分：

```js
// src/platforms/hotel/core-stores.js
export const coreStores = {
  User,
  Organization,
  Filters: new HotelFilters(),
  FiltersState: new HotelFiltersState(),
  Hotels: new Hotels(15),
  HotelInfo: new HotelInfo(),
  Rooms: new Rooms(),
  FeatureConfig: new FeatureConfig(),
};

// src/platforms/hotel/feature-stores.js
const factories = {
  HotelOrder: () => new HotelOrder(),
  Coupon: () => new Coupon(),
  CrossApplicationSharing: () => new CrossApplicationSharing(),
  // ...
};
const instances = {};

export function ensureStore(name) {
  if (!instances[name]) instances[name] = factories[name]();
  return instances[name];
}
```

`App` 首屏使用 `Provider {...coreStores}`；订单/合住等页面进入时再创建对应 feature store，并通过子级 `Provider` 注入。若必须保留 `window.apt.Store`，通过 `ensureStore` 代理访问，但不要让首屏 `Provider` spread 一个包含所有 getter 的对象。


**收益**

- 减少入口初始化模块；
- 减少 `CrossApplicationSharing`、订单/合住等模型对入口的依赖；
- 降低移动端低端机首屏执行时间。

**风险**

- Store 初始化顺序、跨页面缓存、window.apt 兼容；
- 需要重点回归详情、下单、订单列表、合住、审批。

---

### 阶段 3：依赖库按需化（2–4 人日）

按 ROI 排序：

#### 3.1 lodash

当前大量使用：

```js
import { get, each, map, cloneDeep } from 'lodash';
```

CJS 全量 `lodash` 不易 tree-shake。

方案：

- 短期改成 `lodash/get`、`lodash/merge`、`lodash/cloneDeep` 等单方法路径；
- 或统一迁移到 `lodash-es`，但需要确认 Rspack 产物和运行时；
- 优先处理入口链路：`app.js`、`tools.js`、`stores.js`、`services/index.ts`；
- 低优先级页面可分批迁移。

**目标**

- 入口不再包含完整 `lodash`；
- 预计 JS gzip 减少 `0.05–0.15MB`。

#### 3.2 moment

当前多个 Store/Service 依赖 `moment`。

方案：

- 新代码使用已有 `dayjs`；
- 老代码分批把 `moment` 调用替换为 `dayjs`；
- 如果短期不能替换，至少避免入口 `services/index.ts` 一次性引入所有使用 moment 的模块。

**目标**

- 降低 `moment + locales` 体积；
- 预计 JS gzip 减少 `0.03–0.08MB`。

#### 3.3 pinyin-pro

`pinyin-pro` 只应在城市选择等页面使用。

方案：

- 确认它不再被 `@jd/btrip-component` 根入口或共享组件间接带入；
- 将 `CitySelection`/`IndexBar` 保持为异步路由 chunk；
- 如果必须首屏使用，评估轻量拼音库或服务端返回拼音。

#### 3.4 浏览器目标与 polyfill

当前：

```js
target: ['web', 'es5']
env: { targets: '> 5%, iOS > 12' }
```

方案：

1. 从真实用户设备分布确认最低支持版本；
2. 如果不再支持很老 WebView，改为明确 targets，例如：
   - `iOS >= 14`
   - `last 2 Chrome versions`
   - `Android >= 8`
3. 不直接删除所有 polyfill，先确认 `Promise`、`URL`、`fetch`、`Object.assign` 等真实需求；
4. 把 polyfill 收敛到独立兼容入口；
5. 用 bundle analyzer 验证 `core-js/full/index.js`、`regenerator-runtime` 是否还在。

**注意**

`target` 改新不等于自动减包；必须同时清理显式 polyfill import 和全量依赖入口。

---

### 阶段 4：CSS 治理（1–2 人日）

当前首屏 CSS 约 `641KB / 159KB gzip`，需要单独治理。

动作：

1. `@jd/btrip-component` 改深路径后，只引入实际使用的组件样式；
2. `antd-mobile` 样式按实际组件导入，不再由第三方根入口整体带入；
3. 检查 `eui-style.css` 是否被重复引入；
4. 将 `Jump`、`HotelList` 的页面级样式留在各自 route chunk；
5. 对首屏做关键 CSS：
   - 首屏壳、header、搜索框、骨架样式内联或高优先级加载；
   - 非首屏筛选器、弹窗、地图样式延后；
6. 用构建产物确认 `app.css` 没有再包含订单、详情、退款等路由样式。

**目标**

- 阶段 1 `app.css gzip ≤ 150KB`；
- 阶段 2 `app.css gzip ≤ 125KB`；
- 不出现样式顺序导致的 UI 回归。

---

### 阶段 5：按需拆包和预取（1–2 人日，最后做）

只有在前面的模块清理完成后，才评估：

1. `HotelList` 路由 chunk 的请求数是否仍然过多；
2. 是否需要在 Jump 搜索接口发出后预取列表路由；
3. 是否需要 vendor chunk；
4. 是否需要 runtime chunk。

建议：

- 先看请求数和实际 waterfall，不要只看 chunk 数；
- `splitChunks` 的目标是缓存复用和并行加载，不是掩盖大依赖；
- 对于 `/jump -> /list`，优先预取 `HotelList` 首屏依赖，不预取订单/详情/退款。

---

### 阶段 6：CI 体积门禁（0.5–1 人日）

增加自动化检查，防止回退：

```text
app.js gzip ≤ 阈值
app.css gzip ≤ 阈值
入口依赖不得包含 @/components barrel
入口依赖不得包含 @jd/btrip-component 根入口
入口不得包含 pinyin-pro / CrossApplicationSharing / full core-js
```

建议输出格式：

```text
app.js   1,165,177B gzip  (baseline)
app.css    159,435B gzip  (baseline)
delta JS  +12.4KB          (FAIL: budget +10KB)
```

门禁策略：

- PR 阶段只警告，不阻断主干；
- 连续两周稳定后改为 blocking；
- 发版前必须跑一次生产配置构建。

## 六、工作量与收益汇总

| 工作项 | 成本 | 预估收益 | 优先级 | 依赖 |
|---|---:|---|---|---|
| 包管理统一 + 依赖审计 | 1–2 人日 | 消除 lockfile/node_modules 漂移，基线可信 | P0 | pnpm/CI/发布机 |
| 固定基线 + analyzer | 0.5 人日 | 可度量，避免误判 | P0 | 无 |
| 全仓 barrel 清理（63 文件/81 处） | 1–2 人日 | 去除组件图对入口的污染 | P0 | ESLint/回归 |
| btrip-component 深路径（15 文件/18 处） | 1–2 人日 | 减少整包组件、antd/Sensors 样式 | P0 | 包版本锁定 |
| 入口 Store 分层 | 1–2 人日 | 降低入口初始化与共享依赖 | P1 | MobX/路由回归 |
| lodash 按需化 | 1–2 人日 | JS gzip `-0.05–0.15MB` | P1 | 多文件改造 |
| moment/dayjs 迁移 | 1–2 人日 | JS gzip `-0.03–0.08MB` | P1 | 日期逻辑回归 |
| CSS 收敛 | 1–2 人日 | CSS gzip `-0.03–0.06MB` | P1 | 视觉回归 |
| 浏览器目标/polyfill 治理 | 1–2 人日 | 减少兼容代码 | P1 | 设备分布确认 |
| route prefetch/splitChunks | 1–2 人日 | 请求 waterfall 改善 | P2 | 前置清理完成 |
| CI 体积门禁 | 0.5–1 人日 | 防止回退 | P1 | 构建脚本 |

**首期建议只做 P0 + CSS 收敛**，控制在 **4–6 人日**；不要一次性把所有依赖升级作为同一批改动。

## 七、验收标准

### 7.1 构建验收

- `app.js gzip ≤ 1.00MB`（阶段 1）
- `app.css gzip ≤ 150KB`（阶段 1）
- `app.js gzip ≤ 0.85MB`（阶段 2）
- `app.css gzip ≤ 125KB`（阶段 2）

### 7.2 依赖图验收

- `src/components/index.ts` 不出现在入口依赖图；
- `@jd/btrip-component` 根入口不出现在入口依赖图；
- `pinyin-pro` 不出现在入口依赖图；
- `CrossApplicationSharing` 不出现在入口依赖图；
- `core-js/full/index.js` 不被入口引用；
- `app.css` 不包含非首屏页面的样式。

### 7.3 运行时验收

- `/jump -> /list` 首屏请求列表无新增非预期 chunk；
- FCP P75/P95、TBT P95、LCP P75/P95 与基线对比；
- 独立 H5 与 qiankun 嵌入模式分别验证；
- 弱网 4G + CPU 4× 降速下至少跑 3 次完整 HAR；
- 首屏业务功能、登录态、城市选择、筛选器、酒店卡片、下单入口均回归。

## 八、风险与控制

| 风险 | 影响 | 控制 |
|---|---|---|
| 深路径依赖第三方包内部结构 | 升级后构建失败 | 锁定版本 + `src/components/btrip` 适配层 |
| barrel 改直接 import 导致 CSS 顺序变化 | UI 样式错乱 | 逐路由视觉回归，先低风险组件 |
| Store 懒加载导致 inject 缺值 | 页面运行时异常 | 先做 key 扫描，再按路由灰度 |
| lodash/moment 替换改变边界行为 | 业务数据错误 | 保持纯函数测试，分批迁移 |
| SGM/埋点脚本异步化 | 指标采集不完整 | 与 SGM 团队确认 LCP Observer 初始化时机 |
| 只看 raw size 不看 gzip | 错误判断收益 | 统一记录 raw + gzip + 请求数 |
| 过早 splitChunks | 请求变多但执行不变 | 先做模块裁剪，再看 chunk |

## 九、发布与回滚

1. 以 5% 灰度发布，先观察错误率、白屏率、TBT；
2. 通过后 20%，再全量；
3. 每次只引入一个主要变量：先 import boundary，再 Store，再依赖库；
4. 使用 content hash 构建产物，回滚时切回上一版本 hash；
5. 灰度期间保留一次完整 HAR 和 SGM 对比，不只看前端本地构建。

## 十、最终交付物

1. 生产构建 baseline 报告；
2. 全仓 import boundary 清理 PR；
3. Store 分层 PR；
4. bundle analyzer 前后对比表；
5. CI 体积预算脚本；
6. `/jump -> /list` 独立 H5 + qiankun 两种模式的回归记录；
7. 一页结论：实际减包量、FCP/TBT/LCP 变化、风险与后续事项。
