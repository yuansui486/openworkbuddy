---
name: alibaba-market-review
description: 用阿里巴巴国际站卖家数据选择目标国家、筛细分市场，或按地域和渠道复盘本店经营。适用于比较行业需求与本店覆盖、用 RFQ 验证商机和分析店铺周度变化。
---

# 国际站目标市场与店铺复盘

使用 `alibaba-international__seller` 连接器按问题取数。输出时注明行业类目、本店覆盖范围、终端、实际统计期及对应指标。

## 选目标国家或细分需求

- 从本店商品的 `categoryId` 或 `category_lookup` 确认品类。用 `market_country_rank` 选择与问题一致的榜单及排序，例如人气榜用 `rankType="1"` 和 `orderBy="abCnt"`。记录实际国家、名次、统计日和原始指标单位。询问增长或供需机会时按相应指标查；区分市场规模和增速。
- 用 `shop_region` 分别查询 `shop_uv`（访客）和 `comp_fb_cnt`（询盘次数）。同一个返回键 `countryUv` 会随请求指标改变含义。用国家和日期对齐行业与本店结果；本店地域数据是全店口径。榜单截断、缺行和空画像保留为未知。报告分别指出已有询盘的市场和行业有需求、尚待验证的市场。
- 用 `market_opportunities` 取细分需求、供给指数和热词。同品类分析时，将 `category_lookup` 确认的英文叶类目名传给 `leafCategoryName`，先用原名作 `sceneName`（例如 `Scissors Lift`）；按市场指定 `countryId`。读本页 `coverage`，若源页有候选但匹配数为零，说明本页缺少同类目证据，可按需翻页。查相邻类目时列出各行的实际 `cateLeafDesc`。用匹配行的英文词或原类目 ID 查 `rfq_search`，按 `countryCode`、`quantityMin`、`excludeQuoReached` 核对仍可报价的需求。展示采购数量时带上该条 RFQ 的单位并核对具体规格。可用 `industry_buyer_profile` 查行业询盘或交易买家分布；用上级类目补充背景时列明其名称和 ID。

## 复盘本店经营

- 以两个相邻且已发布的等长期间查询 `shop_summary`，再用 `shop_channel`、`shop_region` 定位变化集中在哪些渠道和国家。日期以响应的周期键为准。逐日 UV 包含重复访客，跨日应标作日访客数之和；比率要先对齐分子分母。只在确有可比口径时计算差值、占比或环比。
- 交易使用 `shop_trade_trend` 的当前窗口与行业对标字段。每次查询对应一个滚动窗口快照；避免把相邻 30 日滚动快照解释为两周独立业绩。服务环节用 `shop_reply_benchmark`，商品环节用本店商品 ID 查 `product_workbench_metrics` 和 `product_requirements`。按返回的观察日期、买家分组、商品类型及门槛逐项比较。
- 每条后续运营动作关联一项可核查的观察，并说明下期用什么指标判断。自有数据、同行基准和行业样本分列。遇到空数据、服务拒绝或缺少单位时，写清缺口与受影响的判断。给出一次复盘结果或按用户要求交付本地报告；持续复盘可复用宿主的定时任务与运行记录。

## 市场周报

1. 以已发布的最近完整周和前一周为基准，固定时区、类目、国家、终端与买家分组。逐日核对 `shop_summary` 和 `shop_channel` 的统计日，按同一日期区间查 `shop_flow_profile`（indexName 取 visitor_country、cate_total 或 channel_total）和 `shop_region`。列有效日期数 / 7、地区匹配数 / 目标数及缺失日，分母未知就写实际覆盖数。
2. 用同一 cateId 查 `industry_buyer_channel`，记录 nd=7d 和 prodAction。另查 `industry_crowd_insight` 的 industryId、30d 统计日或自然月月初，结合 `market_trend` 与 `market_country_rank` 解释需求。仅有最近一期时用上次留存的同口径周报对比，否则列为单期观察。用 `shop_service_score` 核实对应日总体与 L1+ 服务差距，空分区标未知。
3. 按市场给出本周、上周、可比变化、实际统计日、来源和覆盖率。只对齐相同周期与指标，滚动月指标单列。每项机会附一条已核实 RFQ 或注明待验证，并安排下周复查指标。
