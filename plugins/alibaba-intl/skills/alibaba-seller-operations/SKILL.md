---
name: alibaba-seller-operations
description: 国际站卖家的每日待办、店铺体检、商品升降层和出口报价准备。适用于今日 RFQ 与报价草稿、买家背景、供应商核验、聊天质检、问题商品、交期跟进和线路利润试算。
---

# 国际站卖家日常运营

按用户要做的决定，选用 `alibaba-international__seller` 已注册的查询。先取得能支持决定的最少数据。每个待办注明依据、观察日、待核实项和下一步；面向客户的文字交付为本地待审稿。

## 今日 RFQ 与待审报价

1. 先用 `shop_categories` 或 `category_lookup` 确认类目。给 `rfq_search` 传 `cateId` 或英文 `searchText`，用 `gmtOpenFrom`、`gmtOpenTo` 限定北京时间今天 00:00:00 到查询时刻，格式为 yyyy-MM-dd HH:mm:ss。按 `pageNum` 翻页并按 rfqId 去重，记录筛选条件、已查页和总页。完整清单保留名额已满项，仅找可报机会再传 `excludeQuoReached=true`。
2. 用 `rfq_quote_history`（currentPage 翻页）按同一 RFQ ID 交叉核对本人报价，另查 `rfq_quote_rights` 记录账号可用权益。逐条列需求、国家、数量与单位、单条剩余名额 remainingQuota、已报或未报、历史单价和币种。历史没查全、ID 无法对齐时标“待核对”，不能按全站 quotedCount 推断本人已报。额度不足或已报的需求单列。
3. 对入选项调用 `rfq_detail` 或 `rfq_detail_batch`，数字用 rfqId，ID1 开头的原值用 encRfqId。历史报价用 `rfq_quote_detail` 或 `rfq_quote_detail_batch`，优先用历史返回的 quoteId，也可用已查 RFQ 标识。批量字段加 s，每批一种 ID，需求最多 20 个，报价最多 10 个。核查 successMap 和 failedMap，空明细不当作零报价。只能使用同一次连接返回的 ID。
4. 每条可报需求先核对 `product_detail`、库存和成本，列出缺失的规格、认证、数量单位、目的地邮编、贸易术语和交付日期，按买家语言写追问。信息够时给单独可复制的报价草稿，写明型号规格、数量、单价与币种、总价、报价有效期、运费税费承担、付款及交期。未经证实的价格或承诺留待确认。只交付本地草稿，不发送、不占用报价权益。

## 今天先跟进什么

- 查 `im_conversations`，按需用本次返回的会话 ID 查 `im_history`。优先列有明确截止日、未解决的规格问题或已承诺寄样的事项。未读数可以用来分诊；判断谁还欠回复要看消息方向和上下文。
- 免费会员连接器可读取本店卖家会话和交易记录。CRM 客户档案查询已下架，客户档案缺失时注明来源限制。
- 查 `rfq_quote_history`、`trade_orders`（可用 `pendingPaymentOnly`）和 `logistics_orders` 对照已报价、待付款及履约记录。订单按 `nextStart` 翻页。仅用可核对的订单或客户标识关联，日期使用来源时区。缺少商定交期的订单列为“待确认交期”；一次空物流列表不足以断定所有订单已发货。按用户要求生成优先清单、交接摘要或回复草稿。

- 把待回复、待付款、临近或已过交期分组。会话按 nextTimeStamp 续查，核对最后一条尚未回答的买家问题。付款查 `trade_orders` 的 `pendingPaymentOnly=true`，交期另查未发货和在途订单，按信保单号传 `logistics_orders.tradeBizId`。逐行附依据时间、订单号或会话、金额币种、承诺日、物流状态和建议联系时间，不执行催付或改状态。

## 背景核对与聊天质检

1. 从 `im_conversations` 选本人卖家会话，把原样 conversationId 传给 `get_buyer_basic_info`，必要时附本店 productId。用 `im_history` 或 `im_history_range`（最近 30 天内 startTime、endTime，Unix 毫秒）核对采购意向。只列平台实际披露的等级、国家、标签、行为及带日期的沟通证据。缺失项写未知，不能推导付款能力、信用等级或欺诈结论。卡片优先读消息中的语义文本，仅有结构化卡片时用 conversationId 和 timestamp 查 `query_im_card_info`。绝不索取或展示聊天凭证。
2. 供应商另查 `supplier_verification_recall`，supplier_name 传完整公司名或国际站店铺网址。对照中英文名与店铺，重名先请用户选择。仅将已选候选的 company_id 字符串数组传入 `supplier_verification_detail.comp_id_list`。按主体列资质、产能和数据缺口，营收档位保留原单位。不能拿供应商报告替代买家信用证明。
3. 选截至北京时间前天的 7 个完整统计日，逐日用 queryDate 查 `chat_quality_detail` 和 `shop_reply_benchmark`，主账号可加 `account_reply_diagnosis`（dateType=0 按日，1 按月）。按实际 statsDate、买家层级和质检标志整理超时、过短、重复回复，摘录最少且脱敏的证据。用 `query_seller_knowledge` 的 query 检索店铺政策，写改进草稿和下周复核指标。无授权或 TOOL_UNAVAILABLE 时注明受影响项目并继续可查项。

## 本店体检与商品维护

- `shop_diagnosis` 提供平台已生成的多期诊断。保留每个 `scope` 的起止日期；近七天和上周可能重叠。`shop_star_rating` 将当前评定、分赛道预测、已满足的门槛和降星预警分开展示。选择有实际指标差距、且用户能采取行动的一两项。
- 查 `product_tier_summary` 核对五层商品数量和净变化。对关注的本店商品用 `product_tier_changes` 比较两天快照，并结合 `product_requirements` 的考核窗口。缺失快照或阈值保留为未知。层级保持相同也可能有指标波动；只有数据可证实时才归因。
- 想知道哪些词值得补内容时，用 `shop_search_terms` 比较访客和询盘分组，保留原词与规范词。分组关键词表可能缺行，只有同一关键词的分子、分母和窗口均能核对时才算转化率。研究相邻品类用 `industry_category_rank`，从响应确认是子类目还是同级榜。

### 问题商品清单

1. 合并 `zero_effect_products`、`low_score_products`（说明 minScore、maxScore，如 0 至 3）和 `recommended_products`，按本店商品 ID 去重并保留每个来源。需要圈选时调用一次 `products_by_metric`，如 `{"metric":"FB","conditionType":"RANGE","compareType":"EQ","compareValue":0}`。阈值差距用 THRESHOLD_GAP、targetLevel 和 gap。命中 500 个视为可能截断，不能逐条请求或断言仅缺此指标。
2. 按影响和风险选少量重点 SKU。查 `product_score`、`product_tier_changes`（beforeDate、afterDate 用 yyyyMMdd）与 `product_requirements`（GREAT 或 SUPER）。支付买家指标有争议时用 `query_valid_orders` 传 productId，可附本次 trade_orders 返回的 orderId 字符串。有效订单笔数不等于新增支付买家数。
3. 查 `shop_violations`、重点商品的 `product_violations`，按类目 ID 数组 catIdList 查 `list_risk_brand_name`。风险词只作排查线索。列出商品 ID、问题证据、快照日、阈值差距、处置优先级和复查日期，不自动改品。

## 报价、备货与利润

- 先核对平台重量和尺寸单位。用 `logistics_solutions` 传 packageWeight、destinationCountryCode 和已知的发货国、邮编、尺寸及包裹数，按原币列最多三条线路的 discountFreight、transportTime 和 includeTariff。时效保留工作日口径。报价条件或单位不清时列出追问。
- 逐线路试算预计利润 = 报价净收入 − 本地商品和包装成本 − 卖方运费 − 平台费 − 卖方承担且未包含的税费。注明单件或整单口径、汇率来源与日期。缺汇率按原币分列，缺税基或费用只给已知分项，不跨币种相减，不重复扣除含税运费。

- 出口报价前，用本店真实商品 ID、确认过的原产国和目的国查 `product_tariff_estimate`，列出平台建议的税则号、税率或计算式。区分原产国与发货地；完税价格、币种、运费、附加税和贸易术语分别记录。缺少这些条件时只报告归类和税率参考。
- 用户提供库存表时，按 SKU 与单位核对可售量、锁定量、在途、到货日、需求和补货周期。提供成本表时，按订单行核对净收入、商品成本、平台费、履约费和币种。先确认退款和锁定量是否已在来源字段中扣除。对未匹配的 SKU 或缺少费用、汇率的行单列差额或标为待补；滚动交易额无法直接代替利润或实际到账。
