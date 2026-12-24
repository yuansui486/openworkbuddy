# 阿里巴巴国际站卖家查询

OpenWorkBuddy 会从本插件的 mcp.json 加载卖家查询，连接器在网页中显示为「阿里巴巴国际站卖家数据」。插件按需由 OpenWorkBuddy 启动，无需另起 HTTP 服务或配置端口。

## 本机使用

1. 源码运行时，本插件已经位于项目的 `plugins/alibaba-intl/`。桌面安装版从用户主目录的 `OpenWorkBuddy/` 加载插件；指定了 `OPENWORKBUDDY_HOME` 时以该目录为准。手动安装到另一数据目录时，把 `plugin.json`、`mcp.json`、`mcp.js`、`seller-client.js`、`seller-tools.js` 和插件的 `skills/` 目录按原结构复制到其 `plugins/alibaba-intl/`。
2. 将自己的现有卖家授权文件以 `seller-session.json` 为名放在上述数据根目录的 `data/plugin-data/alibaba-international/`。原有文件名与插件内授权目录仍受支持。在已登录的 OpenWorkBuddy 连接器页面重连「阿里巴巴国际站卖家数据」，或重启应用以加载插件。
3. 在主应用左侧打开「店铺数据」，点「立即采集」读取经营日报。店铺确认后，可在「每日采集」启用计划并选择本机时间。应用运行时执行，默认暂停，预设时间为 10:20。
4. 在对话里也可直接查询，例如「过去七天，本店搜索渠道的询盘转化与行业优秀水平相差多少」「列出最近收到消息的卖家会话」「查本月的国际站交易订单」。

授权文件需要 `accessToken` 和数字有效期 `expiresAt`（Unix 秒或毫秒），也接受旧文件里的 `token` 字段。插件每次查询都会重新读取授权并检查当前账号的会员等级，只接受 `freeMember`。

## 授权自动续期

文件含有效的 `refreshToken` 时，插件每次读取授权都会检查剩余时间。距离到期不足 **120 分钟**或已经到期时，插件会向生产网关发送续期请求。MCP 进程运行期间每 30 分钟也会检查一次，退出后停止。会员校验返回 HTTP 401 或未授权时，插件会尝试强制续期并重试一次校验。

可在插件进程环境中设置 `ALIBABA_TOKEN_REFRESH_THRESHOLD_MINUTES`，单位为分钟。设为 `0` 时仅在到期或校验被拒后尝试续期，负数或无效配置使用默认值。通过 OpenWorkBuddy 启动 MCP 时，可在 `mcp.json` 的 `mcpServers.seller` 下添加 `"env": { "ALIBABA_TOKEN_REFRESH_THRESHOLD_MINUTES": "60" }`，然后重连插件。

插件先查找 `PLUGIN_DATA`，再查找插件的 `.auth/`，每个目录内优先选 `seller-session.json`，其次为 `accio-token.json`。续期成功后只原子替换命中的文件，保留其他字段，用毫秒保存有效期。目录需要允许创建锁和临时文件。请尽量只保留一份正在使用的授权，以免刷新凭证轮换后其他副本失效。

续期失败时保留原文件并输出脱敏告警。原授权仍有效时继续使用，同一进程对同一版本的后续续期请求依次退避 5、15、30、60 秒，最长 60 秒。没有 `refreshToken` 时可用到原授权失效。若已到期或校验仍被拒且无法续期，请在签发凭证的客户端重新登录，更新本机授权文件后重试。请勿将授权文件、登录抓包或含授权参数的链接发到聊天或提交到仓库。

## 已接入的查询

| 功能 | OpenWorkBuddy 工具 | 上游工具标识 |
| --- | --- | --- |
| 近 30 个统计日的经营历史 | shop_data_snapshot | data_advisor_shop_summary |
| 店铺经营大盘 | shop_summary | data_advisor_shop_summary |
| 平台经营诊断、本店当前星级与各赛道门槛 | shop_diagnosis、shop_star_rating | store_diagnose_brief、icbu-starrating-cgs-pc-page-data-open |
| 搜索渠道逐日访客、询盘、TM 咨询及转化 | shop_search_channel_trend | data_advisor_shop_channel_trend |
| 本店访客、询盘等买家分组的进店词 | shop_search_terms | data_advisor_shop_customer_profile |
| 同一行业内各类目的规模、增速、供需或转化排名 | industry_category_rank | data_advisor_industry_cate_rank |
| 本店五层商品数量与净变化、单品两期指标与门槛 | product_tier_summary、product_tier_changes | query_tier_scale、query_tier_change_attribution |
| 本店商品按原产国和目的国查税则归类及税率参考 | product_tariff_estimate | icbu_logistics_customs_calculate_tariff_tool |
| 店铺流量 | shop_traffic | data_advisor_shop_flow |
| 本店各国访客或询盘、各渠道转化 | shop_region、shop_channel | data_advisor_shop_region、data_advisor_shop_channel |
| 来过本店的买家还浏览了哪些商品 | visitor_destinations | data_advisor_to_product |
| 本店滚动交易窗口及行业对标 | shop_trade_trend | data_advisor_trade_trend |
| 店铺访客 | shop_visitors | data_advisor_visitor_detail |
| 本店经营类目 | shop_categories | query_user_category |
| 根据名称匹配行业类目 | category_lookup | data_advisor_category_infer |
| 同类目候选店铺 | category_stores | data_advisor_supplier_selection |
| 同类目热门商品及其店铺链接 | category_products | data_advisor_product_selection |
| 行业卖家星级、询盘和交易分布 | industry_seller_profile | data_advisor_industry_seller_portrait |
| 指定同行店铺的商品表现 | peer_products | data_advisor_shop_product |
| 行业行情 | market_detail、market_trend | data_advisor_industry_market_detail、data_advisor_industry_market_trend |
| 类目国家排名、细分需求与热词、行业买家分组 | market_country_rank、market_opportunities、industry_buyer_profile | data_advisor_industry_country_rank、data_advisor_opportunity_discovery、data_advisor_industry_buyer_profile |
| 商品查询 | product_search、product_detail | list_products_by_name、list_products_by_id |
| 商品经营表现 | product_metrics | data_advisor_shop_product |
| 商品质量分 | product_score | get_product_score_detail |
| 本店商品分层指标、优品或爆品门槛 | product_workbench_metrics、product_requirements | query_product_metrics、query_qualification_requirements |
| 本店回复表现与同行服务基准 | shop_reply_benchmark | query_seller_shop_dim_diag_data |
| 商品异常列表 | zero_effect_products、low_score_products | diagnosis_list_zero_effect_products、diagnosis_list_low_score_products |
| IM 会话及历史 | im_conversations、im_history | query_recent_conversation、query_conversation_msg |
| RFQ 采购需求、报价记录及权益 | rfq_search、rfq_quote_history、rfq_quote_rights | rfq-aw-search、rfq-quote-history-search、rfq-quote-rights-detail |
| 店铺及商品违规 | shop_violations、product_violations | query_shop_violation_result、query_product_punish_result |
| 物流订单 | logistics_orders | seller_logistics_oder_list |
| 交易合同及订单 | trade_orders | queryTradeListMcp |
| 需求详情、报价明细 | rfq_detail、rfq_quote_detail | rfq-detail-search、rfq-quote-detail |
| 批量需求与报价明细 | rfq_detail_batch、rfq_quote_detail_batch | rfq-detail-search-batch、rfq-quote-detail-batch |
| 本人会话的买家信息、店铺知识 | get_buyer_basic_info、query_seller_knowledge | get_buyer_basic_info、query_seller_knowledge |
| 供应商候选与核验详情 | supplier_verification_recall、supplier_verification_detail | supplier_verification_recall、supplier_verification_detail |
| 聊天质检与主账号诊断 | chat_quality_detail、account_reply_diagnosis | query_seller_chat_quality_check_detail、query_seller_acct_dim_diag_data |
| 最近 30 天会话时段、结构化卡片 | im_history_range、query_im_card_info | query_conversation_msg_timeRange、query_im_card_info |
| 本店单指标圈选与推荐优化品 | products_by_metric、recommended_products | query_products_by_metric_condition、diagnosis_list_recommend_products |
| 类目风险词、商品订单统计有效性 | list_risk_brand_name、query_valid_orders | list_risk_brand_name、query_valid_orders |
| 推荐物流线路、运费和时效 | logistics_solutions | icbu_seller_query_lg_solution |
| 行业买家渠道与人群洞察 | industry_buyer_channel、industry_crowd_insight | data_advisor_industry_buyer_channel、data_advisor_industry_crowd_insight |
| 店铺流量画像与服务评分 | shop_flow_profile、shop_service_score | data_advisor_shop_flow_profile、data_advisor_shop_service_score |
| 跨平台热销商品样本 | global_hot_selling_products | global_hot_selling_products |

详情查询使用当前插件进程和授权下的上一步结果。重连或换号后请重新查询列表。网关拒绝权限或工具不可用时会返回 `TOOL_UNAVAILABLE`，空列表和空数据只表示没有取得样本。

- RFQ 先查 `rfq_search` 或 `rfq_quote_history`。数字标识用 rfqId 或 quoteId，ID1 开头的字符串用 encRfqId。批量字段加 s，需求最多 20 条，报价最多 10 条，同批不可混用标识。
- 用 `im_conversations` 返回的 conversationId 查买家与消息。卡片仅支持历史消息带结构化参数的情形，传 conversationId 和 timestamp，不传聊天凭证。供应商核验先查候选再传 company_id 字符串数组 comp_id_list。
- `query_valid_orders` 传本店 productId，可选 orderId 须来自本次 `trade_orders`。物流方案只保留前三条线路的价格、币种、时效及相关参考字段。

经营历史以北京时间前天为结束日，返回店铺公司 ID、展示名和每条日报的原始统计日。可传 `expectedShopId` 校验当前授权对应的店铺。覆盖率列出缺失日和未纳入的记录。响应包含指标名称和单位，缺失值留空。店铺展示名资料暂时不可用时，仍可按已验证的公司 ID 采集经营数据。支付金额的币种和倍率待核实。

搜索渠道趋势固定查询全部终端，按响应的 `statDate` 返回详情访客、询盘人数、TM 咨询人数、访客转商机比率和同行值。2026-11-30 实测返回最近七个统计日的四组记录。另测服务评分 `data_advisor_shop_service_score` 时，前天分区返回业务成功和空数据。

按 ID 查询商品详情、质量分和违规记录时，插件先通过上游校验商品属于当前店铺。IM 历史消息使用当前登录人作为卖家的会话 ID。

免费会员的 CRM 客户资料查询已下架。旧调用会收到本地诊断。2026-11-30 的上游复测和接口定义见文末研究记录。

交易记录按本店卖家账号过滤。分页时把返回的 `nextStart` 用作下一次的 `start`；当上游分页无法确定本店准确总数时，`totalCount` 为 `null`。

## 同行店铺与商品对标

可以直接问「我是做剪叉式升降平台的，找三家同类目店铺，列出各店询盘表现靠前的商品，并与我的商品做对比」。插件附带的 [同行对标技能](skills/alibaba-peer-benchmark/SKILL.md) 会查类目、寻找候选店铺，然后用同一周期、同一指标逐店比较。

类目店铺查询可能返回空结果。此时从该类目热门商品返回的店铺链接发现候选，并说明样本来源。单店接口每页最多 20 件，覆盖整家店铺；报告会注明其中有多少能确认属于目标类目。商品指数按上游日期和原始值展示。指标缺失、并列或排序无法确认时须标明。

## 选市场和复盘经营

可以问「我是做剪叉式升降机的，哪些国家值得优先了解？对照本店访客、询盘和美国仍有报价名额的 RFQ」。[市场分析技能](skills/alibaba-market-review/SKILL.md) 会将行业国家榜、本店地域数据与采购记录分别标明来源。国家榜按需传 `includeProductExamples=true` 查看商品样例。查细分市场用平台英文名，例如 `sceneName="Scissors Lift"`，配合 `leafCategoryName="Scissors Lift"` 和 `countryId="US"` 逐行核验。结果的 `coverage` 给出本页候选数与匹配数。需要逐日指数时传 `includeDailyTrend=true`。

查询某款本店商品时，可以问「它距离优品还差哪项指标？」。工具先验证商品归属，再查工作台快照与门槛，保留不同考核期限和缺失值。查近期 RFQ 可以指定类目或英文词、国家、最低采购量和是否仍有报价名额。查本店待付款订单使用 `trade_orders` 的 `pendingPaymentOnly=true`。

日常经营可直接问「结合平台本周诊断和星级门槛，列出最值得处理的两件事」「哪些进店词带来了询盘？」「核对这款商品发往美国和德国的平台关税估算」。需要跟单时可问「按承诺交期和未解答的问题排出今天的待办」。[日常运营技能](skills/alibaba-seller-operations/SKILL.md)

## 验证方法

在 OpenWorkBuddy 根目录运行：

~~~powershell
node plugins/alibaba-intl/test.js
node plugins/alibaba-intl/test.js --live
~~~

第一条在临时目录离线检查 MCP 注册、参数校验、归属、续期、并发锁、网关响应和错误处理。第二条使用本机账号执行只读业务查询，可能触发授权续期和文件更新。在线测试可将环境变量 `PLUGIN_DATA` 指向已有授权文件的目录，无需复制凭证。

目录里的早期 OAuth 和演示报告保留为研究记录，当前使用流程以本页为准。

[集成与验证记录](../../accio-analysis/IMPLEMENTATION-GUIDE.md) · [完整工具目录](../../accio-analysis/TOOLS-CATALOG.md) · [完整工具定义](../../accio-analysis/mcp-tools-complete.json)
