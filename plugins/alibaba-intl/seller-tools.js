"use strict";

const object = (properties = {}, required = []) => ({
  type: "object", properties, ...(required.length ? { required } : {}), additionalProperties: false,
});
const text = (description, rules = {}) => ({ type: "string", minLength: 1, description, ...rules });
const int = (description, minimum = 1, maximum = Number.MAX_SAFE_INTEGER) => ({
  type: "integer", description, minimum, maximum,
});
const date = (description) => text(description, { pattern: "^\\d{4}-\\d{2}-\\d{2}$" });
const dateTime = (description) => text(description, { pattern: "^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}$" });
const choice = (description, ...values) => text(description, { enum: values });
const page = int("页码，从 1 开始");
const pageSize = int("每页记录数", 1, 20);
const productId = int("本店商品 ID");
const cateId = int("国际站行业或类目 ID，可先使用 category_lookup 或 shop_categories 查询");
const startDate = date("开始日期，yyyy-MM-dd");
const countryCode = text("两位大写国家代码", { pattern: "^[A-Z]{2}$", maxLength: 2 });
const endDate = date("结束日期，yyyy-MM-dd");
const terminalType = choice("终端类型，TOTAL 为全部", "TOTAL", "PC", "APP", "WAP");
const channelTerminalType = choice("终端类型，TOTAL 为全部，WS 为无线端", "TOTAL", "PC", "WS");
const channelStatisticsType = choice("统计周期，默认 day", "day", "week", "month");
const limitTimeStamp = int("Unix 毫秒时间戳，用于翻页");
const score = (description) => ({ type: "number", description, minimum: 0, maximum: 5 });
const categoryRank = {
  cateId,
  statisticsType: choice("统计周期，默认 30d", "1d", "7d", "30d"),
  orderBy: choice("排序指标，默认 ab_cnt。prepay_ord_cnt 为挂账订单，rec_ord_amt 为实收 GMV，uv_detail 为详情访问 UV",
    "ab_cnt", "prepay_ord_cnt", "rec_ord_amt", "uv_detail"),
};
const categoryRankDefaults = { statisticsType: "30d", orderBy: "ab_cnt", order: "desc" };
const peerMetricFields = {
  inquiries: "sumProdFbNum",
  visitors: "sumProdVisitorCnt",
  crtOrd: "crtOrd",
  rtsOnlineAmt: "rtsOnlineAmt",
  totalClkCnt: "totalClkCnt",
  totalImpsCnt: "totalImpsCnt",
};

const shopHistoryMetrics = Object.freeze({
  totalImpsCnt: { label: "全站曝光", unit: "次" },
  totalClkCnt: { label: "全站点击", unit: "次" },
  uvCnt: { label: "访客数", unit: "人" },
  pvCnt: { label: "浏览量", unit: "次" },
  fbCnt: { label: "询盘数", unit: "次" },
  abCnt: { label: "商机数", unit: "次" },
  crtOrdCnt: { label: "创建订单", unit: "笔" },
  sucOrdCnt: { label: "支付订单", unit: "笔" },
});

function query(name, title, upstream, description, properties, required, wrapper, defaults = {}) {
  return {
    definition: {
      name, title, description,
      inputSchema: object(properties, required),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    upstream,
    wrapper,
    defaults,
  };
}

const list = (items, maxItems) => ({ type: "array", items, minItems: 1, maxItems, uniqueItems: true });
const rfqId = int("rfq_search 或 rfq_quote_history 返回的数字 RFQ ID");
const encRfqId = text("搜索返回的 ID1 开头的密文 rfqId，原样传入", { pattern: "^ID1\\S+$", maxLength: 1024 });
const quoteId = int("rfq_quote_history 返回的数字报价 ID");
const language = choice("详情语言", "zh", "en");
const conversationId = text("本次 im_conversations 返回的本人卖家会话 ID", { maxLength: 256 });
const queryDate = date("查询日期，最晚为北京时间前两天");
const numericId = text("平台返回的数字 ID 字符串", { pattern: "^[1-9][0-9]*$", maxLength: 32 });
const amount = (description, minimum = 0) => ({ type: "number", minimum, maximum: Number.MAX_SAFE_INTEGER, description });
const zipCode = text("邮编", { pattern: "^[A-Za-z0-9 -]+$", maxLength: 20 });

// Only explicitly reviewed read-only operations belong here. Availability varies by account.
const tools = [
  query("shop_diagnosis", "店铺经营诊断", "store_diagnose_brief", "读取平台现有的本店经营诊断、各期指标及文字建议。近七日与历周可能重叠。", {}, [], "qry"),
  query("shop_star_rating", "商家星级与门槛", "icbu-starrating-cgs-pc-page-data-open", "查询本店最新评定星级、分赛道预测星级、能力、门槛与降星预警。按返回的 statDate 报告。",
    {}, [], undefined, { terminal: "chrome", locale: "zh_CN" }),
  query("product_tariff_estimate", "商品出口关税估算", "icbu_logistics_customs_calculate_tariff_tool", "查询本店商品在指定原产国、目的国组合下的平台税则归类和税率估算，按上游公式和单位展示。完税价格、附加税、运费等需另行核实。",
    { productId, originCountryCode: countryCode, destinationCountryCode: countryCode },
    ["productId", "originCountryCode", "destinationCountryCode"], "fieldName_0", { productSource: "ICBU", source: "ACCIO_WORK" }),
  query("shop_data_snapshot", "店铺经营历史快照", null, "读取当前授权店铺近 30 个已发布统计日的经营指标。expectedShopId 仅用于确认店铺身份。",
    { expectedShopId: text("本店公司 ID，省略时返回当前授权店铺", { pattern: "^[1-9][0-9]*$", maxLength: 32 }) }),
  query("shop_summary", "店铺经营概览", "data_advisor_shop_summary", "查询本店曝光、点击、询盘和下单等经营大盘指标。",
    { startDate, endDate, statisticsType: choice("统计周期，默认 day", "day", "7d", "30d") },
    ["startDate", "endDate"], "advisorQueryParam", { statisticsType: "day" }),
  query("shop_traffic", "店铺流量分析", "data_advisor_shop_flow", "查询本店搜索、场景、互动和自增流量表现。",
    { startDate, endDate, terminalType }, ["startDate", "endDate"], "channelQueryParam", { terminalType: "TOTAL" }),
  query("shop_region", "访客与询盘地域分布", "data_advisor_shop_region", "按国家查询本店指定指标的数量和占比，日期跨度最长三个月。countryUv 随所选指标变化，只有 shop_uv 表示访客数。周或月统计以数据源返回的周期为准。",
    {
      startDate, endDate, statisticsType: channelStatisticsType, terminalType: channelTerminalType,
      dimensionType: choice("指标。shop_uv 为访客数，comp_imps_cnt / comp_clk_cnt 为搜索曝光 / 点击，comp_atm_uv 为 TM 咨询人数，total_imps_cnt / total_clk_cnt / total_bus_cnt 为全站曝光 / 点击 / 商机，comp_fb_uv / comp_fb_cnt 为询盘人数 / 次数",
        "shop_uv", "comp_imps_cnt", "comp_clk_cnt", "comp_atm_uv", "total_imps_cnt", "total_clk_cnt", "total_bus_cnt", "comp_fb_uv", "comp_fb_cnt"),
    }, ["startDate", "endDate", "dimensionType"], "regionQueryParam", { statisticsType: "day", terminalType: "TOTAL" }),
  query("shop_channel", "流量渠道与转化", "data_advisor_shop_channel", "按搜索、推荐、站内外等来源渠道查询本店访问、询盘、TM 咨询和商机转化。周或月统计以数据源返回的周期为准。",
    { startDate, endDate, statisticsType: channelStatisticsType, terminalType: channelTerminalType },
    ["startDate", "endDate"], "channelQueryParam", { statisticsType: "day", terminalType: "TOTAL" }),
  query("shop_search_channel_trend", "搜索渠道经营趋势", "data_advisor_shop_channel_trend", "查询本店搜索渠道全部终端的逐日详情访客、询盘人数、TM 咨询人数和访客转商机比率。结束日最晚为北京时间前两天，范围最长 30 天。",
    { startDate, endDate }, ["startDate", "endDate"], undefined, {
      channelType: "搜索", terminalType: "TOTAL", statisticsType: "day",
      dimensionType: "shop_uv,fb_mc_uv,fb_uv,visitor_to_fb_rate",
    }),
  query("shop_search_terms", "进店搜索词", "data_advisor_shop_customer_profile", "查询本店买家的进店搜索词及聚合表现。保留数据源的 query 和 queryRaw，店铺访客数看 shopUv。空结果表示数据源未返回该分组的关键词。",
    {
      nd: choice("统计窗口，默认 30d", "7d", "30d"),
      byrGroup: choice("买家分组，默认 visit 访客。mc 为询盘，tm 为聊天，trd 为订单，custbank 为本店全部买家",
        "visit", "mc", "tm", "trd", "custbank"),
      byrGrowthLevel: choice("仅查询 L1+ 买家时传 L1+", "L1+"),
    }, [], undefined, { dimensionType: "shop_keyword", nd: "30d", byrGroup: "visit", terminalType: "TOTAL" }),
  query("visitor_destinations", "访客还浏览的商品", "data_advisor_to_product", "查询访问本店的买家还浏览了哪些商品，返回数据源最近一期的商品和聚合访问数据。",
    {
      terminalType: channelTerminalType,
      sourceType: choice("流量来源，默认 total_traffic 全部。search_traffic 为搜索，scenario_traffic 为场景，interaction_traffic 为互动，increase_traffic 为自增流量",
        "total_traffic", "search_traffic", "scenario_traffic", "interaction_traffic", "increase_traffic"),
    }, [], "flowProductQueryParam", { terminalType: "TOTAL", sourceType: "total_traffic" }),
  query("shop_trade_trend", "店铺交易趋势", "data_advisor_trade_trend", "查询本店指定统计日的交易滚动窗口快照及行业对标。按不同日期分别查询可比较变化，各周期返回的指标可能不同。",
    { statDate: date("统计日期，省略取最新可用数据"), statisticsType: choice("交易统计窗口，默认 30d", "30d", "90d", "180d") },
    [], undefined, { statisticsType: "30d" }),
  query("shop_visitors", "店铺访客记录", "data_advisor_visitor_detail", "查询本店访客列表及地域和行为数据，日期范围最长一个月。",
    { startDate, endDate, pageNO: page, pageSize: int("每页记录数", 1, 10), buyerCountry: text("买家国家英文名") },
    ["startDate", "endDate"], "visitorQueryParam", { pageNO: 1, pageSize: 10 }),
  query("shop_categories", "本店经营类目", "query_user_category", "查询本店的经营类目和类目 ID。"),
  query("category_lookup", "查找行业类目", "data_advisor_category_infer", "根据中英文商品或类目描述匹配国际站类目 ID。",
    { categoryDesc: text("中英文商品或类目描述", { maxLength: 200 }) }, ["categoryDesc"]),
  query("category_products", "同类目热门商品", "data_advisor_product_selection", "查询行业热门商品并向数据源请求降序。店铺链接可用于发现同行。每种指数最多返回最近一个原始日期观测，保留数据源单位。",
    categoryRank, ["cateId"], "productSelectionParam", categoryRankDefaults),
  query("category_stores", "同类目店铺", "data_advisor_supplier_selection", "查询行业候选店铺。若返回空数据，可通过 category_products 中的店铺链接发现同行。",
    categoryRank, ["cateId"], undefined, categoryRankDefaults),
  query("industry_seller_profile", "行业卖家分布", "data_advisor_industry_seller_portrait", "查询类目商家的星级、询盘和 GMV 等行业分布。",
    { cateId }, ["cateId"]),
  query("market_detail", "行业行情", "data_advisor_industry_market_detail", "按类目查询国际站行业市场规模和供需等市场指标。",
    { cateId }, ["cateId"]),
  query("market_trend", "行业趋势", "data_advisor_industry_market_trend", "按类目查询国际站行业市场趋势。",
    { cateId }, ["cateId"]),
  query("industry_category_rank", "行业类目排行", "data_advisor_industry_cate_rank", "查询行业下的类目排名。优先传上级类目 ID，传叶类目时数据源可能返回同级榜。以返回的类目 ID 和统计日期为准，保留原始指标单位。",
    {
      cateId,
      orderBy: choice("排序指标，默认 abCnt 市场规模。abCntYoy 为市场规模增速，supplyDemandRate 为市场供需，dAbRate 为市场转化",
        "abCnt", "abCntYoy", "supplyDemandRate", "dAbRate"),
      orderModel: choice("排序方向，默认 desc", "asc", "desc"),
    }, ["cateId"], "industryRankQueryParam", { orderBy: "abCnt", orderModel: "desc" }),
  query("market_country_rank", "国家市场排行", "data_advisor_industry_country_rank", "按类目查询国家市场榜单及相关商品，使用数据源的市场规模、增速、供需和转化指标。",
    {
      cateId,
      rankType: choice("榜单类型，1 人气，2 飙升，3 蓝海，4 效果", "1", "2", "3", "4"),
      orderBy: choice("排序指标。abCnt 为市场规模，abCntYoy 为市场规模增速，supplyDemandRate 为市场供需，dAbRate 为市场转化",
        "abCnt", "abCntYoy", "supplyDemandRate", "dAbRate"),
      orderModel: choice("排序方向，默认 desc", "asc", "desc"),
      includeProductExamples: { type: "boolean", description: "同时返回各国样例商品，默认只返回国家榜指标" },
    }, ["cateId", "rankType", "orderBy"], "industryRankQueryParam", { orderModel: "desc" }),
  query("market_opportunities", "细分市场机会", "data_advisor_opportunity_discovery", "按关键词查询细分市场的供需指数及热词。限同类目时传平台原始叶类目名，逐行核验；coverage 标明本页筛选前后的数量。",
    {
      countryId: text("两位大写国家代码，如 US，省略时可返回多个地域分组", { pattern: "^[A-Z]{2}$", maxLength: 2 }),
      sceneName: text("细分市场关键词，优先用 category_lookup 确认的英文品类名"),
      leafCategoryName: text("仅保留 cateLeafDesc 匹配该叶类目英文名的行，可使用 category_lookup 返回的 cateDesc"),
      statCycle: choice("统计窗口，默认 30d", "30d", "90d"), terminalType,
      currentPage: page, pageSize: int("每页记录数", 1, 10),
      includeDailyTrend: { type: "boolean", description: "同时返回各指数的逐日观测，默认只返回细分市场摘要" },
    }, ["sceneName"], "sceneTermQueryParam", { statCycle: "30d", terminalType: "TOTAL", currentPage: 1, pageSize: 5 }),
  query("industry_buyer_profile", "行业买家画像", "data_advisor_industry_buyer_profile", "按类目查询行业买家的偏好类目、国家分布或身份分组，返回聚合指标。",
    {
      cateId, indexName: choice("画像维度。cate_total 为偏好类目，visitor_country 为访客国家，buyers_identity 为身份分组",
        "cate_total", "visitor_country", "buyers_identity"),
      nd: choice("统计窗口，默认 30d", "7d", "30d", "90d"),
      prodAction: choice("买家类型，visit 访问，fb 询盘，trd 交易，默认 visit", "visit", "fb", "trd"), terminalType,
    }, ["cateId", "indexName"], "industryPortraitQueryParam", { nd: "30d", prodAction: "visit", terminalType: "TOTAL" }),
  query("product_search", "本店商品搜索", "list_products_by_name", "按商品名称查询当前卖家的商品。",
    { productName: text("商品名称关键词") }, ["productName"]),
  query("product_detail", "本店商品详情", "list_products_by_id", "按本店商品 ID 查询详情、图片和类目。",
    { productId }, ["productId"]),
  query("product_metrics", "本店商品经营指标", "data_advisor_shop_product", "查询本店商品曝光、点击和询盘等表现。日统计日期须在近 90 天内。",
    {
      statDate: date("统计日期，yyyy-MM-dd"),
      statisticsType: choice("统计周期，默认 day。week 时忽略日期，month 时传当月 1 日", "day", "week", "month"),
      productName: text("商品名称或 ID"), pageNo: page, pageSize,
    },
    ["statDate"], "shopProductQueryParam", { statisticsType: "day", pageNo: 1, pageSize: 10 }),
  query("peer_products", "同行店铺商品表现", "data_advisor_shop_product", "查询同行店铺商品表现并向数据源请求降序。sort.observedDescending 仅验证当前页的指标顺序，sort.allTied 标明该页指标是否全部相同。",
    {
      domain: text("店铺域名 ID，为已核实的国际站店铺链接的首段，例如 bosing", {
        pattern: "^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?![\\s\\S])",
      }),
      statDate: date("日或月统计必填，须在近 90 天内。月统计传月初，周统计省略日期"),
      statisticsType: choice("统计周期，默认 day", "day", "week", "month"),
      orderBy: choice("排序指标，默认 inquiries。crtOrd 为起草订单数，rtsOnlineAmt 为信保实收金额",
        ...Object.keys(peerMetricFields)),
      pageNo: page, pageSize,
    }, ["domain"], "shopProductQueryParam", { statisticsType: "day", pageNo: 1, pageSize: 20, orderBy: "inquiries", orderModel: "DESC" }),
  query("product_score", "商品质量评分", "get_product_score_detail", "查询本店商品质量分及明细。",
    { productId }, ["productId"]),
  query("product_tier_summary", "商品分层概览", "query_tier_scale", "查询本店五个商品层级的每日数量。保留快照可用状态，日期区间包含两端。单独提供一个日期时查询当天。",
    {
      startDate: text("开始工作台日期，yyyyMMdd", { pattern: "^\\d{8}$" }),
      endDate: text("结束工作台日期，yyyyMMdd。起止日期均省略时查询最新工作台快照", { pattern: "^\\d{8}$" }),
    }, [], "query", { levels: [], idMode: "NONE" }),
  query("product_tier_changes", "单品分层变化", "query_tier_change_attribution", "对比本店商品的两个工作台快照，返回前后层级、指标、阈值及快照可用状态。变化仅供分析，快照缺失时无法判断原因。",
    {
      productId,
      beforeDate: text("对比基准工作台日期，yyyyMMdd", { pattern: "^\\d{8}$" }),
      afterDate: text("对比目标工作台日期，yyyyMMdd，须晚于基准日期", { pattern: "^\\d{8}$" }),
    }, ["productId", "beforeDate", "afterDate"], "query"),
  query("product_workbench_metrics", "商品工作台指标", "query_product_metrics", "查询本店商品工作台的分层指标，包括质量、评价、曝光、访客、询盘、支付买家和竞争力状态。缺失值须保留为未知。",
    { productId, queryDate: text("工作台日期，yyyyMMdd。省略时查询最新可用快照", { pattern: "^\\d{8}$" }) },
    ["productId"], "query"),
  query("product_requirements", "优品与爆品门槛", "query_qualification_requirements", "查询本店商品在优品或爆品层级的最新考核要求，保留原始要求及考核状态。",
    { productId, level: choice("目标层级，GREAT 为优品，SUPER 为爆品", "GREAT", "SUPER") },
    ["productId", "level"], "query"),
  query("shop_reply_benchmark", "客服回复同行对标", "query_seller_shop_dim_diag_data", "查询本店回复时长、5 分钟回复率、已读未回率、服务评价及同行对比数据。按返回的统计日期展示，保留数据源口径。",
    {
      queryDate: date("查询日期，yyyy-MM-dd，最晚为北京时间前两天"),
      buyerType: { ...int("买家类型，0 为全部买家，1 为 L1+ 买家", 0, 1), enum: [0, 1] },
      dateType: { ...int("查询粒度，0 为按日，1 为按周", 0, 1), enum: [0, 1] },
    }, ["queryDate"], undefined, { buyerType: 0, dateType: 0 }),
  query("zero_effect_products", "零效果商品", "diagnosis_list_zero_effect_products", "查询本店零效果商品。"),
  query("low_score_products", "低评分商品", "diagnosis_list_low_score_products", "按质量分区间查询本店低质量分商品。",
    { minScore: score("最低分，0 到 5"), maxScore: score("最高分，0 到 5") }, ["minScore", "maxScore"]),
  query("im_conversations", "近期卖家会话", "query_recent_conversation", "按时间游标查询本人作为卖家的最近会话、未读数及最新消息摘要。",
    { limitTimeStamp }, [], "request"),
  query("im_history", "卖家会话记录", "query_conversation_msg", "只读查询本次插件运行中从 im_conversations 查到的卖家会话消息。返回的时间游标可用于翻页。",
    {
      conversationId: text("im_conversations 原样返回的会话 ID"),
      limitTimeStamp: int("Unix 毫秒时间戳，缺省从当前时刻向前查询"),
      count: int("消息条数", 1, 50),
      forward: { type: "boolean", description: "为 true 时，从指定游标向后查询" },
    }, ["conversationId"], "request", { count: 10 }),
  query("rfq_search", "采购需求搜索", "rfq-aw-search", "查询卖家可见的采购需求。英文关键词、类目 ID 至少提供一项，可筛选国家、最低采购量和仍有报价名额的需求。",
    {
      searchText: text("英文搜索词"), cateId,
      gmtOpenFrom: dateTime("开放开始时间，北京时间"), gmtOpenTo: dateTime("开放结束时间，北京时间"),
      countryCode: text("采购国家的两位大写代码", { pattern: "^[A-Z]{2}$", maxLength: 2 }),
      quantityMin: int("最低采购数量，结果按每条 RFQ 自己的采购单位解释"),
      excludeQuoReached: { type: "boolean", description: "仅返回仍有报价名额的 RFQ" },
      pageNum: page, pageSize,
    }, [], undefined, { pageNum: 1, pageSize: 10 }),
  query("rfq_quote_history", "历史报价记录", "rfq-quote-history-search", "查询本账号已有的 RFQ 报价记录。",
    { currentPage: page, pageSize, gmtCreateFrom: dateTime("创建起始时间，北京时间"), gmtCreateTo: dateTime("创建截止时间，北京时间") },
    [], undefined, { currentPage: 1, pageSize: 10 }),
  query("rfq_quote_rights", "报价权益", "rfq-quote-rights-detail", "查询本账号的 RFQ 报价权益余额及使用情况。"),
  query("rfq_detail", "采购需求详情", "rfq-detail-search", "仅使用本次搜索或历史报价中的 RFQ ID，数字与密文二选一。",
    { rfqId, encRfqId, language }),
  query("rfq_detail_batch", "批量采购需求详情", "rfq-detail-search-batch", "仅用本次搜索或历史报价中的 RFQ ID，一种标识，最多 20 条。",
    { rfqIds: list(rfqId, 20), encRfqIds: list(encRfqId, 20), language }),
  query("rfq_quote_detail", "本人报价明细", "rfq-quote-detail", "本次搜索或报价历史中的 RFQ ID、密文 ID 或历史报价 ID 三选一。",
    { rfqId, encRfqId, quoteId }),
  query("rfq_quote_detail_batch", "批量本人报价明细", "rfq-quote-detail-batch", "一次仅一种来源 ID，最多 10 条。分别检查 successMap 与 failedMap。",
    { rfqIds: list(rfqId, 10), encRfqIds: list(encRfqId, 10), quoteIds: list(quoteId, 10) }),
  query("get_buyer_basic_info", "会话买家基础信息", "get_buyer_basic_info", "从本人卖家会话确定双方身份，查询买家层级、国家、标签和浏览证据。可指定本店商品。",
    { conversationId, productId }, ["conversationId"]),
  query("query_seller_knowledge", "本店客服知识库", "query_seller_knowledge", "按买家问题查询本人的店铺政策、包装等知识，可关联本店商品。",
    { query: text("买家的具体问题", { maxLength: 1000 }), productId }, ["query"]),
  query("supplier_verification_recall", "查找供应商候选", "supplier_verification_recall", "先按完整企业名或国际站店铺网址查候选，确认主体后再查核验详情。",
    { supplier_name: text("完整企业名称或国际站店铺网址", { maxLength: 512 }), top_k: int("候选数，默认 10", 1, 100) },
    ["supplier_name"], undefined, { candidates_only: true, top_k: 10 }),
  query("supplier_verification_detail", "供应商核验详情", "supplier_verification_detail", "仅可查询本次 supplier_verification_recall 返回的候选 company_id。",
    { comp_id_list: list(numericId, 100) }, ["comp_id_list"]),
  query("chat_quality_detail", "聊天质检明细", "query_seller_chat_quality_check_detail", "查本店聊天离线质检明细，包括重复、过短及超时回复。",
    { queryDate }, ["queryDate"]),
  query("account_reply_diagnosis", "主账号客服诊断", "query_seller_acct_dim_diag_data", "仅当前登录主账号可查。子账号请用 shop_reply_benchmark。",
    { queryDate, buyerType: int("0 全部，1 为 L1+", 0, 1), dateType: int("0 按日，1 按月", 0, 1) },
    ["queryDate"], undefined, { buyerType: 0, dateType: 0 }),
  query("im_history_range", "按时段查卖家会话", "query_conversation_msg_timeRange", "仅可查询本人卖家会话最近 30 天的消息，起止时间为 Unix 毫秒。",
    { conversationId, startTime: int("起始毫秒"), endTime: int("结束毫秒") }, ["conversationId", "startTime", "endTime"]),
  query("query_im_card_info", "会话卡片描述", "query_im_card_info", "仅使用 im_history 或 im_history_range 返回的结构化卡片记录。已解析为文本的消息直接阅读原文。",
    { conversationId, timestamp: int("卡片消息的毫秒时间戳") }, ["conversationId", "timestamp"]),
  query("products_by_metric", "单指标圈选商品", "query_products_by_metric_condition", "本店最多 500 个候选。RANGE 传 compareType 和 compareValue，BETWEEN 加 compareValueUpper。THRESHOLD_GAP 传 targetLevel 和 gap。",
    {
      metric: choice("DUV 近30天访客，FB 近90天询盘人数，PB 近90天支付买家", "DUV", "FB", "PB"),
      currentLevel: choice("当前层级", "GREAT", "SUPER", "POTENTIAL", "NORMAL", "LOW_QUALITY"),
      conditionType: choice("范围或目标差距", "RANGE", "THRESHOLD_GAP"),
      compareType: choice("比较方式", "GE", "LE", "EQ", "BETWEEN"),
      compareValue: amount("比较值或下界", -Number.MAX_SAFE_INTEGER), compareValueUpper: amount("上界", -Number.MAX_SAFE_INTEGER),
      targetLevel: choice("目标层级", "GREAT", "SUPER"), gap: amount("差距上限"),
    }, ["metric", "conditionType"], "query"),
  query("recommended_products", "推荐优化商品", "diagnosis_list_recommend_products", "查询本店商品诊断的推荐优化品。"),
  query("list_risk_brand_name", "按类目查询风险品牌词", "list_risk_brand_name", "按指定类目批量查风险词，用于人工排查。",
    { catIdList: list(cateId, 20) }, ["catIdList"]),
  query("query_valid_orders", "本店商品订单统计有效性", "query_valid_orders", "查询本店商品订单能否计入近90天支付买家数。省略订单时查商品近500天支付记录。",
    { productId, orderId: numericId }, ["productId"], "query"),
  query("logistics_solutions", "物流线路与运费", "icbu_seller_query_lg_solution", "按包裹重量和目的国查最多三条推荐线路、折扣运费和工作日时效。核实平台计量单位。",
    {
      destinationCountryCode: countryCode, originCountryCode: countryCode, originZipCode: zipCode, destinationZipCode: zipCode,
      packageWeight: amount("包裹重量", Number.MIN_VALUE), quantity: int("包裹数"),
      packageLength: amount("长度", Number.MIN_VALUE), packageWidth: amount("宽度", Number.MIN_VALUE),
      packageHeight: amount("高度", Number.MIN_VALUE),
    }, ["destinationCountryCode", "packageWeight"], "querySolutionDTO", { originCountryCode: "CN", quantity: 1 }),
  query("industry_buyer_channel", "行业买家渠道偏好", "data_advisor_industry_buyer_channel", "查询类目买家对搜索、推荐等渠道的偏好。",
    { cateId, terminalType, nd: choice("窗口", "7d", "30d", "90d"), prodAction: choice("访问、询盘或交易", "visit", "fb", "trd") },
    ["cateId"], "industryPortraitQueryParam", { indexName: "channel_total", nd: "30d", prodAction: "visit", terminalType: "TOTAL" }),
  query("industry_crowd_insight", "行业人群洞察", "data_advisor_industry_crowd_insight", "查询行业偏好与热词。30d 默认前天，1m 传月初。",
    { industryId: text("行业 ID 或 TOTAL", { pattern: "^(TOTAL|[1-9][0-9]*)$", maxLength: 32 }), terminalType,
      nd: choice("近30天或自然月", "30d", "1m"), statDate: date("统计日") },
    [], "crowdInsightQueryParam", { nd: "30d", industryId: "TOTAL", terminalType: "TOTAL" }),
  query("shop_flow_profile", "本店流量画像", "data_advisor_shop_flow_profile", "按日期、来源和终端查询本店地域、类目或渠道偏好。",
    { startDate, endDate, terminalType, indexName: choice("偏好类型", "visitor_country", "cate_total", "channel_total"),
      sourceType: choice("流量来源", "total_traffic", "search_traffic", "scenario_traffic", "interaction_traffic", "increase_traffic") },
    ["startDate", "endDate", "indexName"], "flowProfileQueryParam", { sourceType: "total_traffic", terminalType: "TOTAL" }),
  query("shop_service_score", "店铺服务评分", "data_advisor_shop_service_score", "查询店铺与行业优秀商家的服务评分，区分总体和 L1+。",
    { statDate: date("统计日") }, ["statDate"]),
  query("global_hot_selling_products", "跨平台热销样本", "global_hot_selling_products", "按关键词和市场查询指定平台热销样本，默认美国 Amazon 销量排序。",
    { query: text("搜索关键词", { maxLength: 200 }), region: countryCode,
      platform: choice("平台", "amazon", "1688", "alibaba", "aliexpress", "temu", "shein", "shopee", "walmart", "ebay"),
      sorting_rule: choice("排序", "sales", "price") },
    ["query"], undefined, { type: "hot_selling", region: "US", platform: "amazon", sorting_rule: "sales" }),
  query("shop_violations", "店铺违规记录", "query_shop_violation_result", "查询本店违规记录及扣分情况。",
    { limit: pageSize, violationType: text("违规类型") }, [], undefined, { limit: 10 }),
  query("product_violations", "商品违规记录", "query_product_punish_result", "查询本店指定商品的违规和处置记录。",
    { productId, limit: pageSize, violationType: text("违规类型") }, ["productId"], undefined, { limit: 10 }),
  query("logistics_orders", "物流订单", "seller_logistics_oder_list", "查询本店卖家物流订单，可按物流单号或信保单号筛选。",
    { currentPage: page, pageSize, number: text("ALS 开头的物流订单号"), tradeBizId: text("信保单 ID") },
    [], "queryDTO", { currentPage: 1, pageSize: 10 }),
  query("trade_orders", "交易订单", "queryTradeListMcp", "分页查询本店交易合同和订单。使用 nextStart 继续翻页。无法确认本店总数时，totalCount 为 null。",
    {
      start: int("记录偏移量，从 0 开始", 0), limit: pageSize, tradeId: int("交易 ID"),
      pendingPaymentOnly: { type: "boolean", description: "只查询待付款的本店交易" },
      createDateFrom: dateTime("创建起始时间，北京时间"), createDateTo: dateTime("创建截止时间，北京时间"),
      logisticsStatus: choice("物流状态", "not_shipped", "shipped", "in_transit", "delivered"),
    }, [], "fieldName_0", { start: 0, limit: 10 }),
];

const byName = new Map(tools.map((tool) => [tool.definition.name, tool]));

function validateInput(input, schema) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("查询参数须为 JSON 对象");
  for (const key of schema.required || []) {
    if (!Object.hasOwn(input, key)) throw new Error("缺少查询参数 " + key);
  }
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(schema.properties, key)) throw new Error("存在不受支持的查询参数");
    const field = schema.properties[key];
    let valid;
    switch (field.type) {
      case "array":
        valid = Array.isArray(value) && value.length >= field.minItems && value.length <= field.maxItems
          && new Set(value).size === value.length;
        if (valid) {
          for (const item of value) validateInput({ [key]: item }, object({ [key]: field.items }));
        }
        break;
      case "string":
        valid = typeof value === "string" && value.trim().length >= field.minLength
          && (field.maxLength === undefined || value.length <= field.maxLength);
        break;
      case "boolean":
        valid = typeof value === "boolean";
        break;
      case "integer":
      case "number":
        valid = Number.isFinite(value) && (field.type !== "integer" || Number.isSafeInteger(value))
          && value >= field.minimum && value <= field.maximum;
        break;
    }
    if (!valid || (field.enum && !field.enum.includes(value)) || (field.pattern && !new RegExp(field.pattern).test(value))) {
      throw new Error("无效查询参数 " + key);
    }
  }
}

module.exports = { tools, byName, validateInput, peerMetricFields, shopHistoryMetrics };
