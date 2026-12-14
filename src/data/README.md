# data 数据目录

本仓只保留酒店业务数据，统一放在 `hotel/`。

## 目录结构

```
src/data/
└── hotel/
    ├── server/  # 服务端 Excel 导出的分钟级接口调用统计
    ├── sgm/     # SGM OpenAPI 拉取的接口/首屏分钟数据
    └── perf/    # Web Vitals、page_metric、LCP 样本与页面链路数据
```

## 数据来源

- `server/`：服务端接口性能工作簿解析结果。
- `sgm/`：SGM（Service Governance Monitoring）OpenAPI 拉取后落地的原始数据。
- `perf/`：酒店页面链路、LCP 分布、抓包与派生分析数据。

酒店数据说明见 [hotel/README.md](./hotel/README.md)。
