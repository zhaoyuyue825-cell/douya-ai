/// <reference path="../pb_data/types.d.ts" />

// 读取 token 签名密钥（站点设置 > 环境变量；不再硬编码）
// pb_hooks/api_v1.pb.js — OpenAI 兼容中转 API
// Goja 作用域坑: 顶层 var / function 在 routerAdd 回调内不可访问, 每个回调完全自包含.

// ---------- GET /v1/models ----------
routerAdd("GET", "/v1/models", function (e) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  var CATALOG = {
    "omni-sd25-manju": { kind: "video", base: 3.6104, cn: "Seedance 2.5 特价按次 视频（30秒）" },
    "omni-sd20-manju-sp": { kind: "video", base: 1.5698, cn: "Seedance 2.0 漫剧特价 视频" },
    // GT 2.5 Sunburst 高端生图（全能直连）：上游未公开单价，base 留空占位，
    // 售价以站长在「模型定价」设置的一口价为准（needFixed 守卫未定价拒调用）。
    "omni-gtimg25-sunburst": { kind: "image", base: 0, cn: "G-2.5 Sunburst 高端生图" },
    // GM 3.1 Flash（NB2 高速版，全能直连）：同样未公开单价，一口价守卫。
    "omni-gm31-flash": { kind: "image", base: 0, cn: "GM 3.1 Flash 香蕉生图" },
    // GM 3 Pro（香蕉高清版，全能直连）：文字渲染最强、擅长 8K 质感；未公开单价，一口价守卫。
    "omni-gm3-pro": { kind: "image", base: 0, cn: "GM 3 Pro 香蕉高清生图" },
    // GM NB 2.1（香蕉 2.1，全能直连，旧 ID gemini-nano-banana-2.1-image）：模型卡只给示例金额、确切单价未核实，一口价守卫。
    "omni-nb21": { kind: "image", base: 0, cn: "GM NB 2.1 香蕉生图" },
    // MJ 生图（全能直连，模型 ID mj-img、旧 ID mj_imagine）：MJ/Niji 双引擎，支持垫图与多图融合；
    // 模型卡只给示例金额、确切单价未核实，一口价守卫。
    "omni-mj-img": { kind: "image", base: 0, cn: "MJ 生图（MJ/Niji 双引擎·垫图·多图融合）" },
    // MU Video 全能视频（2026-11-17 上架，旧 ID muse-video）：文生/首帧/首尾帧/参考生/导演/续写六模式，
    // 原生同步生成音频。上游按渠道弹性计费未公开单价（base 0），售价以站长「模型定价」每秒售价为准
    //（needFixed 守卫未定价拒调用），结算按上游实付 1:1 多退少补。
    // MiniMax H3 全能视频（2026-11-17 上架）：文生/首帧/首尾帧/多模态参考四模式，2K 超清 + 原生音频，
    // 4~15 秒任意时长，数量 1~50。上游按渠道弹性计费（按秒/按次因渠道而异）未公开单价（base 0），
    // 售价以站长「模型定价」每秒售价为准（needFixed 守卫未定价拒调用），结算按上游实付 1:1 多退少补。
    // SEEDANCE 2.0 官方直连双渠道（2026-11-19 站长接入，上游均为 seedance-2-0-official，新协议 media）：
    // LMV 渠道成本 0.103 元/秒（4秒合计 0.413）、TPR 渠道成本 0.110 元/秒（4秒合计 0.438），
    // 均为 mini/480p 档口径（2026-11-19 上游渠道列表截图；标准/Fast 档与高分辨率按上游实付上浮）。
    // 按秒计费、数量 1~50 成倍；售价以站长「模型定价」每秒售价为准（needFixed 守卫未定价拒调用），
    // 结算按上游实付 1:1 多退少补。
    "omni-seedance20-lmv": { kind: "video", base: 0, cn: "Seedance 2.0 官方直连 LMV 渠道" },
    "omni-seedance20-tpr": { kind: "video", base: 0, cn: "Seedance 2.0 官方直连 TPR 渠道" },
    // GT IMAGE 2.6 SUNB（2026-11-18 上架；上游 gt-image-2.6-sunburst，旧 ID gpt-image-2.6-sunburst）：
    // GT 2.6 代高端生图，文生图/图编辑/多图融合，1K/2K/4K。站长指定只同步全能直连（zqpl）渠道，RH/贰春不建条目。
    // base 0 占位，售价走站长定价（needFixed 守卫未定价拒调用），结算按上游实付 1:1 多退少补。
    "omni-gtimg26-sunburst": { kind: "image", base: 0, cn: "G-2.6 Sunburst 高端生图" },
    // GT IMAGE 2.6 FLARE（2026-11-18 上架；上游 gt-image-2.6-flare，旧 ID gpt-image-2.6-flare）：
    // GT 2.6 代快速版生图，文生图/图编辑/多图融合，1K/2K/4K，参数族与 SUNB 完全一致。
    // 站长指定只同步全能直连（zqpl）渠道，RH/贰春不建条目。base 0 占位，售价走站长定价
    // （needFixed 守卫未定价拒调用），结算按上游实付 1:1 多退少补。
    "omni-gtimg26-flare": { kind: "image", base: 0, cn: "G-2.6 Flare 快速生图" },
    // GT 2.6 专属渠道双货号（2026-11-24 上架）：同一批 2.6 模型走 apigoto 专属渠道（站点共享 Key，
    // 会员无需绑定上游密钥），与 omni- 直连版货号区分、同时在售价目表互不影响。
    // base 0 占位，售价走站长分档一口价（needFixed 守卫未定价拒调用），一口价结算不随上游浮动。
    // 2026-11-26 站长要求接回：此前 11-25 目录整理时随非保留平台一并下线，分档售价表数据一直在，原样恢复。
    "ag-gtimg26-sunburst": { kind: "image", base: 0, cn: "G-2.6 Sunburst 高端生图（专属渠道）" },
    "ag-gtimg26-flare": { kind: "image", base: 0, cn: "G-2.6 Flare 快速生图（专属渠道）" },
    // Nano Banana 3（2026年12月接入，专属渠道 1a2.cn 站点共享密钥，Gemini 原生协议）：
    // 上游按张动态计费 1K 0.095 / 2K~8K 均 0.1，站内按最坏档成本 0.1×2 统一一口价 0.2 元/张（内置价，管理员可覆盖）。
    "ag-nanobanana3": { kind: "image", base: 0.2, tier: { "1K": 0.2, "2K": 0.2, "4K": 0.2, "8K": 0.2 }, cn: "Nano Banana 3 生图（专属渠道·按张）" },
    // 视频专属渠道（NovaAPI 协议，站点共享密钥）九货号（2026-11-24 上架）：
    // 会员无需绑定上游密钥，账户有余额即可下单。base=最低档售价（内置一口价），
    // 多分辨率货号带 tier 内置售价表——列表展示起步价 + 档位区间。
    // ===== 新视频专属渠道（lecapi，NovaAPI 同族协议，站点共享密钥 LEC_VIDEO_KEY，2026-11-24 接入）=====
    "lec-vidu-q4": { kind: "video", base: 1.4, tier: { "480p": 1.4, "720p": 1.8, "1080p": 2.2 }, cn: "Vidu Q4 视频（按次）" },
    // 2026-11-27 曾下架（上游 rs 渠道整体消失），同日重新上架：承接渠道为 MW 稳定版，见 OMNI_META 注释。
    "lec-sd20-fast": { kind: "video", base: 2, tier: { "720p": 2 }, cn: "Seedance 2.0 快速视频（MW 渠道稳定版·按次）" },
    // lecapi 渠道三款新增（2026-11-25）：base=最低档售价（按秒货号为每秒价），tier=内置分档售价表。
    "lec-minimax-h3-768p": { kind: "video", base: 0.12, cn: "MiniMax H3 特惠视频（768p·按秒）" },
    "lec-ty-seedance-2-5-1050-flxd": { kind: "video", base: 8, tier: { "480p": 8, "720p": 12 }, cn: "Seedance 2.5 FLXD 过人脸视频（按次）" },
    "lec-aj-wan-3-0": { kind: "video", base: 0.36, tier: { "480p": 0.36, "720p": 0.64, "1080p": 1.22 }, cn: "万相 3.0 视频（AJ 渠道·按秒）" },
    // Nano Banana 3 TY 渠道（2026年12月站长加接，上游 ID 即 lec-ty-nano-banana-3）：lecapi 同族平铺生图协议
    //（POST /v1/images/generations），画幅 7 档缺省 1:1、清晰度 1K/2K/4K/8K 四档缺省 1K、参考图 ≤14 张
    //（卡标只收公网直链，本站转存兜底兼容客户端上传）。模型卡成本 1K/2K 一毛、4K 一毛二、8K 三毛，
    // 售价成本×2 挂「生图分档售价表」（0.2/0.2/0.24/0.6 每张）；base 0 + needFixed 保留兜底——
    // 分档表命中即放行，若环境漏配表则拒单而非零扣费。
    "lec-ty-nano-banana-3": { kind: "image", base: 0, cn: "Nano Banana 3 生图（TY 渠道·1K~8K·按张）" },
    // Midjourney 8.2 MW 渠道（2026年12月站长接入，上游 ID 即 lec-mw-midjourney-8-2）：nb3 同款 lecapi 平铺生图协议，
    // 固定 1K PNG 单图直出、画幅 5 档缺省 1:1、垫图 ≤5 张；风格/主体参考与风格化全套结构化参数透传（见 OMNI_META mwx）。
    // 模型卡上游实付 0.2 元/次，内置售价 0.3 = 实付×1.5（sellByRes 同表锁定，后台「模型定价」固定价可覆盖）。
    "lec-mw-midjourney-8-2": { kind: "image", base: 0.3, tier: { "1k": 0.3 }, cn: "Midjourney 8.2 生图（MW 直连渠道·按张）" },
    // Image 2.6 Flare KR 渠道（2026年12月站长接入，上游 ID 即 lec-kr-image-2-6-flare）：nb3 同款 lecapi 平铺生图协议，
    // 单次单图、画幅 7 档缺省 1:1、清晰度 2K/4K 两档缺省 2K、垫图 ≤16 张（卡标只收公网 https 直链，本站转存兜底兼容客户端上传）。
    // 模型卡上游实付两档均 0.02 元/次，内置售价 0.03 = 实付×1.5（sellByRes 同表锁定，后台「模型定价」固定价可覆盖）。
    "lec-kr-image-2-6-flare": { kind: "image", base: 0.03, tier: { "2k": 0.03, "4k": 0.03 }, cn: "Image 2.6 Flare 生图（KR 直连渠道·按张）" },
    // 2026年12月初上游渠道 VP→HC（成本 5.5→2.8 元/次），售价随成本下调 8.25→5.5，见 OMNI_META 注释。
    "lec-vp-seedance-2-5-301010-49": { kind: "video", base: 5.5, cn: "Seedance 2.5 301010 视频（HC 渠道·按次）" },
    // 2026年12月初按站长模型卡新增（MM 渠道满血版）。上游 3.5 元/次，内置售价 7.0 = 约 2 倍成本，见 OMNI_META 注释。
    "lec-mm-seedance-2-5-full": { kind: "video", base: 7, tier: { "720p": 7 }, cn: "Seedance 2.5 满血版视频（MM 渠道·按次）" },
    // QN 2.5 满血（JW 渠道）：上游提示可能存在降智，售价按满血档 ×2 成本口径定价。
    "lec-jw-qn-2-5-full": { kind: "video", base: 6, tier: { "720p": 6 }, cn: "QN 2.5 满血版视频（JW 渠道·按次）" },
    // QN 2.0 满血 903（VG 渠道）：720p、4–15 秒，最多 9 图 + 3 音频参考（不支持视频参考），售价按满血档 ×2 成本口径定价。
    "lec-vg-qn-2-0-full-933": { kind: "video", base: 2.4, tier: { "720p": 2.4 }, cn: "QN 2.0 满血 903 视频（VG 渠道·按次）" },
    // Vidu Q4 标准（MW 渠道）：720p/1080p、4–10 秒，最多 15 图 + 3 音频参考（不支持视频参考），售价按 ×2 成本口径定价。
    "lec-mw-vidu-q4": { kind: "video", base: 1.4, tier: { "720p": 1.4, "1080p": 2.0 }, cn: "Vidu Q4 标准版视频（MW 渠道·按次）" },
    // QN 2.5 3010（渠道1）：固定 720p、固定 15 秒，最多 30 图 + 10 音频参考（不支持视频参考），售价按 ×2 成本口径定价。
    "lec-c1-qn-2-5-3010": { kind: "video", base: 3.6, tier: { "720p": 3.6 }, cn: "QN 2.5 3010 视频（渠道1·按次）" },
    // QN 2.5 Flash（JW 渠道）：720p/1080p 双档、5–30 秒，最多 10 图 + 5 视频 + 5 音频参考（支持视频参考），售价按 ×2 成本口径定价。
    "lec-jw-qn-2-5-flash": { kind: "video", base: 6, tier: { "720p": 6, "1080p": 7 }, cn: "QN 2.5 Flash 视频（JW 渠道·按次）" },
    // QN 2.0 Fast（JW 渠道）：固定 720p、4–15 秒，最多 9 图参考（不支持视频/音频参考），售价按 ×2 成本口径定价。
    "lec-jw-qn-2-0-fast": { kind: "video", base: 2, tier: { "720p": 2 }, cn: "QN 2.0 Fast 视频（JW 渠道·按次）" },
    // QN 2.0 Fast（VW 渠道）：固定 720p、固定 15 秒，必带 1–9 图参考（不支持视频/音频参考），售价按 ×2 成本口径定价。
    "lec-vw-qn-2-0-fast": { kind: "video", base: 1.8, tier: { "720p": 1.8 }, cn: "QN 2.0 Fast 视频（VW 渠道·按次）" },
    // QN 2.0 Fast（RS 渠道）：固定 720p、时长 5/10/15 秒三档，最多 9 图参考（支持人脸参考，不支持视频/音频参考），售价按 ×2 成本口径定价。
    "lec-rs-qn-2-0-fast": { kind: "video", base: 2, tier: { "720p": 2 }, cn: "QN 2.0 Fast 视频（RS 渠道·按次·支持人脸）" },
    // 火山视频超分（MF 渠道）：按成片秒计费，内置每秒分档售价表（极速档 30fps 口径 ×2 成本；6k/8k 为外推档），算法档/帧率差价由结算按上游实付补扣。
    "lec-mf-video-upscale": { kind: "video", base: 0.0104, tier: { "720p": 0.0104, "1080p": 0.0208, "2k": 0.0416, "4k": 0.083, "6k": 0.166, "8k": 0.332 }, cn: "火山视频超分（MF 渠道·按秒）" },
    // 阿里云视频超分（全能渠道）：固定 2 倍放大（最高 4K）、按秒计费；上游未公开单价（base 0 占位），
    // 售价以站长「模型定价」每秒售价为准（未定价拒调用），结算按上游实付 1:1 多退少补。
    "aliyun-video-superres": { kind: "video", base: 0, cn: "阿里云视频超分（全能渠道·按秒·固定2倍）" },
    // MiniMax H3 官方（AM 渠道）：768p/1440p 双档同价、5–15 秒，最多 9 图 + 3 视频 + 3 音频参考，售价按 ×2 成本口径定价。
    "lec-am-minimax-h3-official": { kind: "video", base: 3, tier: { "768p": 3, "1440p": 3 }, cn: "MiniMax H3 官方版视频（AM 渠道·按次）" },
    // QN 2.5 Flash（LD 渠道）：固定 720p、4–30 秒，最多 10 图 + 5 视频 + 5 音频参考（支持视频参考），售价按 ×2 成本口径定价。
    "lec-ld-qn-2-5": { kind: "video", base: 7, tier: { "720p": 7 }, cn: "QN 2.5 Flash 视频（LD 渠道·按次）" },
    // Wan 3.0 W 1055（TY 渠道）：480p/720p/1080p 三档、5–30 秒，最多 10 图 + 5 视频 + 5 音频参考（支持视频参考），售价按 ×2 成本口径定价。
    "lec-ty-wan-3-0-w-1055": { kind: "video", base: 6, tier: { "480p": 6, "720p": 6, "1080p": 8 }, cn: "Wan 3.0 W 1055 视频（TY 渠道·按次）" },
    // HappyWan（MVD 渠道）：720p/1080p 双档同价、2–45 秒，最多 50 图 + 10 视频 + 10 音频参考（合计 ≤70），支持纯文本，售价按 ×2 成本口径定价。
    "lec-mvd-happywan": { kind: "video", base: 5, tier: { "720p": 5, "1080p": 5 }, cn: "HappyWan 视频（MVD 渠道·按次）" },
    // ===== 2026-11-26 lecapi 渠道两款新增（MF/VG，均按次计费）=====
    // 2026-11-27 上游模型卡更新：收敛为 1080p 单档 6 元/次（真实 model ID 改 lec-am-magi-2，见 OMNI_META 注释）。
    // 2026-11-27 晚复核：AM 号又从上游客列表消失，上游在换渠道（jw/mg 候选）。映射暂保持 am（失败自动退款不扣费），待上游稳定+新模型卡再切。
    "lec-mf-magi-2": { kind: "video", base: 6, tier: { "1080p": 6 }, cn: "MAGI-2 视频（AM 渠道·按次）" },
    "lec-vg-seedance-2-0-fast-cc": { kind: "video", base: 2.6, cn: "Seedance 2.0 快速视频（VG 渠道·按次）" },
    // ===== 2026-11-26 lecapi 渠道再增两款 Seedance 2.0（AM/MD，均按次计费）=====
    "lec-am-seedance-2-0-fast-dola": { kind: "video", base: 2.6, cn: "Seedance 2.0 快速视频（AM 渠道·按次）" },
    // 2026-11-27 上游 2.0 版下架，映射已切 2.5 版（见 OMNI_META），展示名同步。
        // 2026-11-27 上游当日两度换号（2.0→2.5→回 2.0），现对 2.0 版在册号，见 OMNI_META 注释。展示名不再带版本号，免随上游反复改名。
    "lec-md-seedance-2-0-900-720p": { kind: "video", base: 2.4, cn: "Seedance 900 视频（MD 渠道·按次）" },
    // ===== genvi（AI工作台）第三视频站点首款（2026年12月接入，站点共享密钥 GENVI_VIDEO_KEY）=====
    // 站长指定：接 47-Happywan-超720-300积分 一款，售价沿用站内 HappyWan 现价 5 元/次（一口价内置表，管理员可覆盖）。
    "gv-happywan-720": { kind: "video", base: 5, tier: { "720p": 5 }, cn: "HappyWan 超720 视频（Genvi 渠道·按次）" },
    // 2026年12月站长要求加接该站其余三款 Happywan（超720 上游异常日的备选），售价按 300点=5元 成本比例折算。
    "gv-happywan-480": { kind: "video", base: 5, tier: { "480p": 5 }, cn: "HappyWan 480 视频（Genvi 渠道·按次）" },
    "gv-happywan-n720": { kind: "video", base: 9, tier: { "720p": 9 }, cn: "HappyWan 原生720 视频（Genvi 精准渠道·按次）" },
    "gv-happywan-10": { kind: "video", base: 4, tier: { "720p": 4 }, cn: "HappyWan 1.0 视频（Genvi 经济渠道·按次·20秒内）" },
    // genvi 生图货号（2026年12月站长加接）：上游 gpt-image-2.6，该站生图与视频共用同一提交通道。
    // 该站点无公开接口文档、积分价站外拿不到——base 0 占位 + needFixed 守卫，站长在「模型定价」设好一口价前拒单。
    "gv-gptimage26": { kind: "image", base: 0, cn: "G-2.6 生图（Genvi 渠道·按次）" },
    // HY（幻境工厂）第四视频站点两款 HappyWan（2026年12月站长接入）：按次一口价，上游单价由站长给定（3.5 元/条），
    // 售价未定（base 0 + needFixed 守卫，站长在「模型定价」设好每条一口价后才放行）。
    "hy-happywan-480": { kind: "video", base: 0, cn: "HappyWan 视频（HY 幻境渠道·480p·按次·45秒内）" },
    "hy-happywan-720": { kind: "video", base: 0, cn: "HappyWan 视频（HY 幻境渠道·720p超分·按次·45秒内）" },
    // HY 第三款：HappyWan 原生 720p（2026年12月站长加接）：上游按次 4 元（公开定价表 4 元档货号 Happywan-4.0，
    // 全表 4 元仅此一号；带分辨率标的 720 档均为其他价位），售价成本×2 挂模型定价一口价 8 元每条。
    "hy-happywan-n720": { kind: "video", base: 0, cn: "HappyWan 视频（HY 幻境渠道·原生720p·按次·45秒内）" },
    // A创作（fanai.ljvideo.cn）第五视频站点两款 HappyWan（2026年12月站长接入）：上游按次计费
    //（480P 3.5 积分/次、720P 5 积分/次，报价接口实测），售价未定（base 0 + needFixed 守卫，
    // 站长在「模型定价」设好每条一口价后才放行）。
    "fc-happywan-480": { kind: "video", base: 0, cn: "HappyWan 视频（A创作渠道·480p·按次·45秒内）" },
    "fc-happywan-720": { kind: "video", base: 0, cn: "HappyWan 视频（A创作渠道·720p·按次·45秒内）" },
    // lecapi AP 渠道 HappyWan（2026年12月接入）：成本 2.5/4/7.7，售价成本×2；上游近期实测偏慢（约1.5小时），见 OMNI_META。
    "lec-ap-happywan": { kind: "video", base: 5, tier: { "480p": 5, "720p": 8, "1080p": 15.4 }, cn: "HappyWan 视频（AP 渠道·按次）" },
    "lec-59-happywan-m2": { kind: "video", base: 6, tier: { "480p": 6, "720p": 7 }, cn: "HappyWan M2 视频（59 渠道·按次）" },
    "lec-mw-happywan": { kind: "video", base: 4.4, tier: { "480p": 4.4, "720p": 4.4 }, cn: "HappyWan 视频（MW 渠道·按次）" },
    // HappyWan HH 特惠（AM 渠道，2026年12月站长接入）：上游 ID 即 lec-am-happywan-hh，480p/720p 两档平时同价 3 元/次，
    // 4–45 秒、≤50 图/≤10 视频/≤10 音频（素材合计 ≤70）；含参考视频时上游实付翻倍（480p 6 元 / 720p 9 元）。
    // 卡上 first_frame/last_frame 首尾帧模式本站同渠道协议暂不透传（与 lec-mvd-happywan 同口径），仅接参考模式。
    // 售价未定（base 0 占位 + needFixed 守卫，站长在「模型定价」设好一口价后才放行）。
    "lec-am-happywan-hh": { kind: "video", base: 0, cn: "HappyWan HH 特惠视频（AM 渠道·480p/720p·45秒内·按次）" },
    // HappyWan（MF 渠道，2026年12月站长接入）：上游 ID 即 lec-mf-happywan，成本按档 3/5/8.5 元/次（480p/720p/1080p），
    // 4–45 秒、≤50 图/≤10 视频/≤10 音频（素材合计 ≤70、单段与累计视频/音频 ≤45 秒由上游兜底）；
    // 携带参考视频时上游另按 ceil(参考视频总秒数)×每秒加价加收（480p +0.1 / 720p +0.144 / 1080p +0.3 元/秒）。
    // 卡上 first_frame/last_frame 首尾帧模式本站同渠道协议暂不透传（与 lec-mvd-happywan 同口径），仅接参考模式。
    // 售价内置分档表（成本×2 口径 6/10/17，站长可在「模型定价」一口价覆盖），目录 tier 仅做展示。
    "lec-mf-happywan": { kind: "video", base: 6, tier: { "480p": 6, "720p": 10, "1080p": 17 }, cn: "HappyWan 视频（MF 渠道·480p/720p/1080p·45秒内·按次）" },
    // HappyWan 4.5 Prime（VP 渠道，2026年12月站长接入）：上游 ID 即 lec-vp-happywan-4-5-prime，
    // 模型卡公开价目表按次分档成本 480p ¥3 / 720p ¥4 / 1080p ¥5（时长 4–45 秒不改价）。
    // 内置分档售价 = 成本×2（6/8/10 元/次），站长可在「模型定价」一口价覆盖。
    "lec-vp-happywan-4-5-prime": { kind: "video", base: 6, tier: { "480p": 6, "720p": 8, "1080p": 10 }, cn: "HappyWan 4.5 Prime 视频（VP 渠道·480p/720p/1080p·45秒内·按次）" },
    // HappyWan 4.5 Prime（HAYA 渠道，2026年12月22日站长接入）：上游 ID 即 lec-haya-happywan-4-5-prime，
    // 模型卡公开价目表按次分档成本 480p ¥3 / 720p ¥3.5 / 1080p ¥4（时长 2–45 秒不改价）。
    // 内置分档售价 = 成本×2（6/7/8 元/次），站长可在「模型定价」一口价覆盖。
    "lec-haya-happywan-4-5-prime": { kind: "video", base: 6, tier: { "480p": 6, "720p": 7, "1080p": 8 }, cn: "HappyWan 4.5 Prime 视频（HAYA 渠道·480p/720p/1080p·45秒内·按次）" },
    // Seedance 2.6 冲量版（慧心渠道，2026年12月20日站长接入）：上游模型号 105，按条计费，
    // 平台定价接口实测 720P 19 积分/条（含参考视频时上游实付翻倍）；积分兑元比例平台未公布，
    // 售价未定（base 0 占位 + needFixed 守卫，站长在「模型定价」设好每条一口价后才放行）。
    "hx-seedance-2-6-cl": { kind: "video", base: 0, cn: "Seedance 2.6 冲量版 视频（慧心渠道·720P·按次·30秒内）" },
    // 火山视频超分（MF 渠道，2026年12月站长接入）：上游同一引擎 lec-mf-video-upscale，按「算法档×帧率」拆 4 个站内货号，
    // 每货号只开 1080p/2K/4K 三档、120fps/专业/大模型档不开放（2026年12月站长拍板收窄）。上游成本（元/秒，站长控制台价目表核实）：
    // 极速 30fps 0.0104/0.0208/0.0415、极速 60fps 0.0208/0.0415/0.083、标准 30fps 0.0362/0.0723/0.1445、标准 60fps 0.0723/0.1445/0.2889；
    // 售价内置成本×2（OMNI_META.sellByRes 逐秒计价，成片时长按源视频时长，站内预扣按客户端传时长口径）。tier 仅做展示。
    "lec-mf-ups-f30": { kind: "video", base: 0.0208, tier: { "1080p": 0.0208, "2k": 0.0416, "4k": 0.083 }, cn: "视频超分·极速 30帧（MF 渠道·1080p/2K/4K·按秒）" },
    "lec-mf-ups-f60": { kind: "video", base: 0.0416, tier: { "1080p": 0.0416, "2k": 0.083, "4k": 0.166 }, cn: "视频超分·极速 60帧（MF 渠道·1080p/2K/4K·按秒）" },
    "lec-mf-ups-s30": { kind: "video", base: 0.0724, tier: { "1080p": 0.0724, "2k": 0.1446, "4k": 0.289 }, cn: "视频超分·标准 30帧（MF 渠道·1080p/2K/4K·按秒）" },
    "lec-mf-ups-s60": { kind: "video", base: 0.1446, tier: { "1080p": 0.1446, "2k": 0.289, "4k": 0.578 }, cn: "视频超分·标准 60帧（MF 渠道·1080p/2K/4K·按秒）" },
  };
  function isOmni(s) {
    // ag- 前缀：GT 生图「专属渠道」货号（apigoto 站点共享 Key），处理链路与 omni- 完全一致，仅渠道不同。
    // lg- 前缀：视频专属渠道（NovaAPI 协议，站点共享 Key）货号，同样无需会员绑定。
    // gv- 前缀：genvi（AI工作台）第三视频站点货号（该站自有异步协议，站点共享密钥），无需会员绑定。
    // hy- 前缀：HY（幻境工厂）第四视频站点货号（该站自有异步协议，站点共享密钥），无需会员绑定。
    // hx- 前缀：慧心（ailingg.store）第六视频站点货号（该站自有异步协议，站点共享密钥），无需会员绑定。
    // 注意：hx-seedance-2-6-cl 货号名含 seedance-2 字样，不进本表会被 billingFor 误判「按视频时长计费」，必须登记。
    return /^(omni|ag|lg|lec|gv|hy|hx)-/.test(String(s || ""));
  }
    var OMNI_SECOND = {
      "omni-seedance20-lmv":1,
      "omni-seedance20-tpr":1,
      "omni-seedance20-full":1,
      "omni-wan27-video":1,
      "lec-mf-video-upscale":1,
      "aliyun-video-superres":1,
      "omni-sd25-full":1,
      "lec-minimax-h3-768p":1,
      "lec-aj-wan-3-0":1,
      // 火山超分四货号（2026年12月接入）：unit=second，漏进本表会被 billingFor 误标「按调用次数计费」（2026年12月站长纠错补录）。
      "lec-mf-ups-f30":1,
      "lec-mf-ups-f60":1,
      "lec-mf-ups-s30":1,
      "lec-mf-ups-s60":1,
    };
    var OMNI_SUB = {
      "omni-tt-image-2": "image-any",
      "omni-tt-image-2-5": "image-any",
      "omni-nanobanana-pro": "image-any",
      "omni-seedance20-full": "video-multimodal",
      "omni-sd20-manju": "video-multimodal",
      "omni-sd25-manju": "video-multimodal",
      "omni-veo31-manju": "video-multimodal",
      "omni-veo4-manju": "video-multimodal",
      "omni-grok-manju": "video-multimodal",
      "omni-wan27-video": "video-multimodal",
      "omni-sd25-full": "video-multimodal",
      "omni-sd20-special": "video-multimodal",
      "omni-sd20-manju-sp": "video-multimodal",
      "omni-sd20-9tu": "video-multimodal",
      "omni-seedance20-lmv": "video-multimodal",
      "omni-seedance20-tpr": "video-multimodal",
      "omni-gtimg25-sunburst": "image-any",
      "omni-gm31-flash": "image-any",
      "omni-gm3-pro": "image-any",
      "omni-nb21": "image-any",
      "omni-mj-img": "image-any",
      "omni-gtimg26-sunburst": "image-any",
      "omni-gtimg26-flare": "image-any",
      "ag-gtimg26-sunburst": "image-any",
      "ag-gtimg26-flare": "image-any",
      "ag-nanobanana3": "image-any",
      "lec-vidu-q4": "video-multimodal",
      "lec-minimax-h3-768p": "video-multimodal",
      "lec-ty-seedance-2-5-1050-flxd": "video-multimodal",
      "lec-ty-nano-banana-3": "image-any",
      "lec-mw-midjourney-8-2": "image-any",
      "lec-kr-image-2-6-flare": "image-any",
      "lec-aj-wan-3-0": "video-multimodal",
      "lec-vp-seedance-2-5-301010-49": "video-multimodal",
      "lec-mm-seedance-2-5-full": "video-multimodal",
      "lec-jw-qn-2-5-full": "video-multimodal",
      "lec-vg-qn-2-0-full-933": "video-multimodal",
      "lec-mw-vidu-q4": "video-multimodal",
      "lec-c1-qn-2-5-3010": "video-multimodal",
      "lec-jw-qn-2-5-flash": "video-multimodal",
      "lec-jw-qn-2-0-fast": "video-multimodal",
      "lec-vw-qn-2-0-fast": "video-multimodal",
      "lec-rs-qn-2-0-fast": "video-multimodal",
      "lec-mf-video-upscale": "video-multimodal",
      "aliyun-video-superres": "video-multimodal",
      "lec-am-minimax-h3-official": "video-multimodal",
      "lec-ld-qn-2-5": "video-multimodal",
      "lec-ty-wan-3-0-w-1055": "video-multimodal",
      "lec-mvd-happywan": "video-multimodal",
      "lec-mf-magi-2": "video-multimodal",
      "lec-vg-seedance-2-0-fast-cc": "video-multimodal",
      "lec-am-seedance-2-0-fast-dola": "video-multimodal",
      "lec-md-seedance-2-0-900-720p": "video-multimodal",
      "lec-sd20-fast": "video-multimodal",
      "gv-happywan-720": "video-multimodal",
      "gv-happywan-480": "video-multimodal",
      "gv-happywan-n720": "video-multimodal",
      "gv-happywan-10": "video-multimodal",
      "gv-gptimage26": "image-any",
      "hy-happywan-n720": "video-multimodal",
      "fc-happywan-480": "video-multimodal",
      "fc-happywan-720": "video-multimodal",
      "lec-ap-happywan": "video-multimodal",
      "lec-59-happywan-m2": "video-multimodal",
      "lec-mw-happywan": "video-multimodal",
      "lec-am-happywan-hh": "video-multimodal",
      "lec-mf-happywan": "video-multimodal",
      "lec-vp-happywan-4-5-prime": "video-multimodal",
      "lec-haya-happywan-4-5-prime": "video-multimodal",
      "hx-seedance-2-6-cl": "video-multimodal",
      "lec-mf-ups-f30": "video-multimodal",
      "lec-mf-ups-f60": "video-multimodal",
      "lec-mf-ups-s30": "video-multimodal",
      "lec-mf-ups-s60": "video-multimodal",
    };
  // ===== 自定义模型叠加（管理后台「模型管理」custom_models 表，2026年12月20日接入）=====
  // 站长后台填调用信息即可上架新货号：enabled 记录合并进展示目录 CATALOG（货号/起步价/分档表/中文名），
  // 按秒货号另登记 OMNI_SECOND（否则列表误标「按调用次数计费」），细分类统一 video-multimodal。
  // 下单侧（makeGen 作用域）有同构叠加，两边口径一致；内置货号优先——slug 撞内置时跳过自定义记录。
  // 首页模型广场、/v1/models、焕影等 catalog_cn 消费方自动看到新货号，无需改任何前端代码。
  try {
    var __cmLAll = $app.findRecordsByFilter("custom_models", "", "-created", 200, 0) || [];
    for (var __cmLI = 0; __cmLI < __cmLAll.length; __cmLI++) {
      try {
        var __cmLR = __cmLAll[__cmLI];
        if (__cmLR.get("enabled") === false) continue;
        var __cmLSlug = String(__cmLR.get("slug") || "").trim().toLowerCase();
        if (!__cmLSlug) continue;
        if (Object.prototype.hasOwnProperty.call(CATALOG, __cmLSlug)) continue;
        var __cmLUp = String(__cmLR.get("up_model") || "").trim();
        if (!__cmLUp) continue;
        var __cmLUnit = String(__cmLR.get("unit") || "") === "second" ? "second" : "call";
        var __cmLCn = String(__cmLR.get("cn_name") || "").trim() || __cmLSlug;
        var __cmLRes = [];
        try { var __tL = JSON.parse(String(__cmLR.get("res_options") || "[]")); if (Array.isArray(__tL)) __cmLRes = __tL.map(function (x) { return String(x); }).filter(Boolean); } catch (_) {}
        if (!__cmLRes.length) __cmLRes = ["720p"];
        var __cmLPR = {};
        try {
          var __pjL = JSON.parse(String(__cmLR.get("prices") || "{}"));
          if (__pjL && typeof __pjL === "object")
            for (var __pkL in __pjL) { var __pvL = Number(__pjL[__pkL]); if (!isNaN(__pvL) && __pvL > 0) __cmLPR[String(__pkL).toLowerCase()] = Math.round(__pvL * 100) / 100; }
        } catch (_) {}
        var __cmLTier = {};
        var __cmLMin = 0;
        var __cmLN = 0;
        for (var __rL = 0; __rL < __cmLRes.length; __rL++) {
          var __rkL = String(__cmLRes[__rL]).toLowerCase();
          var __pL = Number(__cmLPR[__rkL]) || 0;
          if (__pL > 0) {
            __cmLTier[String(__cmLRes[__rL])] = __pL;
            __cmLN++;
            if (!__cmLMin || __pL < __cmLMin) __cmLMin = __pL;
          }
        }
        var __cmLEntry = { kind: "video", base: __cmLMin, cn: __cmLCn };
        // 两档以上价格才挂分档表（列表展示起步价+档位区间）；单价只展示 base，避免无谓的区间徽标
        if (__cmLN > 1) __cmLEntry.tier = __cmLTier;
        CATALOG[__cmLSlug] = __cmLEntry;
        if (__cmLUnit === "second") OMNI_SECOND[__cmLSlug] = 1;
        OMNI_SUB[__cmLSlug] = "video-multimodal";
      } catch (_) {}
    }
  } catch (_) {}
  function billingFor(slug, c) {
    var s = String(slug || "").toLowerCase();
    if (OMNI_SECOND[s])
      return { unit: "second", label: "按视频时长计费", dimension: "duration" };
    if (isOmni(s))
      return { unit: "call", label: "按调用次数计费" };
    if (s.indexOf("seedance-2.5") >= 0)
      return { unit: "token", label: "按 Token 计费（以实际结算为准）", dimension: "token" };
    if (s.indexOf("seedance-2") >= 0 || s.indexOf("happyhorse") >= 0)
      return { unit: "second", label: "按视频时长计费", dimension: "duration" };
    if (s.indexOf("xai-grok-imagine") >= 0 && s.indexOf("v1-5") >= 0)
      return { unit: "second", label: "按视频时长计费", dimension: "duration" };
    if (s.indexOf("minimax-h3-max") >= 0)
      return { unit: "second", label: "按视频时长计费", dimension: "duration" };
    if (s.indexOf("minimax-h3") >= 0 && s.indexOf("regeneration") >= 0)
      return { unit: "second", label: "按视频时长计费", dimension: "duration" };
    return { unit: "call", label: "按调用次数计费" };
  }
  // 加价倍数：Omni 上游保持 1/0.9（与站点定价口径一致）；Grok V1.5 低价版 1.5 倍；其余 1.3 倍
  function markupFor(slug, kind) {
    return 1; // 2026-10 运营要求：全部模型平价透传（系数=1）
    var s = String(slug || "").toLowerCase();
    if (isOmni(s)) return 1 / 0.9;
    if (s.indexOf("xai-grok-imagine") >= 0 && s.indexOf("v1-5") >= 0) return 1.5;
    // 全能图片 G-2.5 高质量/极速低价版：统一定价为成本价 1.5 倍
    if (s.indexOf("gpt-image-2-5") >= 0) return 1.5;
    return 1.3;
  }
  // 细分类：生图(text2img/img2img/image-any) 与 视频(text2video/image2video/video-multimodal)
  function subKindFor(slug, kind, cn) {
    var s = String(slug || "").toLowerCase();
    if (isOmni(s)) return OMNI_SUB[s] || "video-multimodal";
    if (kind === "image") {
      if (s.indexOf("text-to-image") >= 0) return "text2img";
      if (
        s.indexOf("image-to-image") >= 0 ||
        s.indexOf("image-edit") >= 0 ||
        s.indexOf("-edit-") >= 0 ||
        s.indexOf("edit-channel") >= 0 ||
        s.indexOf("upscale") >= 0
      )
        return "img2img";
      // 无明确后缀的通用生图/编辑模型（如 nano-banana2、gpt-image-2、nano-banana-pro）归入「全能生图」
      return "image-any";
    }
    if (kind === "video") {
      if (
        s.indexOf("reference-to-video") >= 0 ||
        s.indexOf("video-to-video") >= 0 ||
        s.indexOf("start-end-to-video") >= 0 ||
        s.indexOf("video-extend") >= 0 ||
        s.indexOf("subtitle") >= 0 ||
        s.indexOf("frame") >= 0 ||
        s.indexOf("超分") >= 0 ||
        s.indexOf("enhance") >= 0 ||
        s.indexOf("continue") >= 0 ||
        s.indexOf("transition") >= 0 ||
        s.indexOf("extend") >= 0
      )
        return "video-multimodal";
      if (s.indexOf("image-to-video") >= 0) return "image2video";
      if (s.indexOf("text-to-video") >= 0) return "text2video";
      // 没有明确 text/image 前缀的视频模型（续写/超分/字幕擦除/角色上传等）归入多模态生视频
      return "video-multimodal";
    }
    return "";
  }
  try {
    // 展示价手动覆盖（只影响 /v1/models 列表展示价，不改实际计费）
    var DISPLAY_PRICE_OVERRIDE = {}; // 2026-10 平价透传：清空手动展示价，列表价=实际计费
    // ===== 管理员模型定价覆盖（展示价 + 下架隐藏）=====
    var __dpPmap = {};
    try {
      var __dpRecs = $app.findRecordsByFilter("model_pricing", "", "slug", 500, 0) || [];
      for (var __dpi = 0; __dpi < __dpRecs.length; __dpi++) {
        var __dpr = __dpRecs[__dpi];
        __dpPmap[String(__dpr.get("slug") || "").toLowerCase()] = {
          enabled: !!__dpr.get("enabled"),
          mode: String(__dpr.get("pricing_mode") || "auto"),
          sell: Number(__dpr.get("sell_price")) || 0,
          perSec: Number(__dpr.get("sell_per_sec")) || 0,
          tin: Number(__dpr.get("text_in")) || 0,
          tout: Number(__dpr.get("text_out")) || 0,
          cn: String(__dpr.get("cn_name") || ""), // 管理员改名：非空时覆盖目录展示名
        };
      }
    } catch (_) {}
    function __dpPo(slug) {
      return __dpPmap[String(slug || "").toLowerCase()] || null;
    }
    var nowSec = Math.floor(new Date().getTime() / 1000);
    var data = [];
    for (var slug in CATALOG) {
      if (!Object.prototype.hasOwnProperty.call(CATALOG, slug)) continue;
      var __dpC = __dpPo(slug);
      if (__dpC && !__dpC.enabled) continue; // 管理员下架：不在目录展示
      var c = CATALOG[slug];
      if (c.internal) continue; // 内部专用货号：不展示、只保留执行（啄木鸟资产生成）
      var billing = billingFor(slug, c);
      var displayBase = Number(c.base) || 0;
      if (billing.unit === "second") {
        var ss = String(slug || "").toLowerCase();
        if (!isOmni(ss)) {
          if (ss.indexOf("seedance-2") >= 0) displayBase = ss.indexOf("fast") >= 0 ? 1.0 : 1.2;
          else if (ss.indexOf("happyhorse") >= 0) displayBase = 0.67;
        }
      }
      var sell = Math.round(displayBase * markupFor(slug, c.kind) * 100) / 100;
      if (Object.prototype.hasOwnProperty.call(DISPLAY_PRICE_OVERRIDE, slug))
        sell = DISPLAY_PRICE_OVERRIDE[slug];
      if (__dpC && __dpC.mode === "fixed") {
        if (billing.unit === "second") {
          if (__dpC.perSec > 0) sell = Math.round(__dpC.perSec * 1000) / 1000;
          else if (__dpC.sell > 0) sell = __dpC.sell;
        } else if (__dpC.sell > 0) {
          sell = __dpC.sell;
        }
      }
      // 分档售价模型（fixed 但未填一口价）：列表价展示为分档表最低价（起步价），并带出档位区间，仍是真实档位价口径
      var __dTiered = false,
        __dTierMax = 0;
      if (__dpC && __dpC.mode === "fixed" && __dpC.sell <= 0 && billing.unit !== "second") {
        try {
          var __dItR = $app.findFirstRecordByData("site_settings", "key", "IMAGE_SELL_TABLES");
          if (__dItR) {
            var __dItJ = JSON.parse(String(__dItR.get("value") || "{}"));
            var __dItT = __dItJ && __dItJ[slug];
            if (__dItT && typeof __dItT === "object") {
              var __dKeys = Object.keys(__dItT);
              var __dMin = 0;
              for (var __dki = 0; __dki < __dKeys.length; __dki++) {
                var __dv = Number(__dItT[__dKeys[__dki]]) || 0;
                if (__dv > 0) {
                  if (__dMin <= 0 || __dv < __dMin) __dMin = __dv;
                  if (__dv > __dTierMax) __dTierMax = __dv;
                }
              }
              if (__dMin > 0) {
                sell = __dMin;
                if (__dTierMax > __dMin + 0.000001) __dTiered = true;
              }
            }
          }
        } catch (_) {}
      }
      if (__dTiered) billing = Object.assign({}, billing, { tiered: true, tier_max: __dTierMax });
      // 2026-11-24 站长拍板「按平台定价扣费、扣多不退、扣少补扣」：实付透传标记废止，
      // 展示价 = 结算价（unitSell 与预扣同口径），billing 不再下发 omni_actual。
      // 视频专属渠道内置分档售价（CATALOG tier）：列表价展示最低档（起步价）+ 档位区间，
      // 计费按同一张表（calculatedBase 同口径），零浮动零垫付；管理员固定价优先生效。
      if (
        c.tier &&
        typeof c.tier === "object" &&
        !(__dpC && __dpC.enabled && __dpC.mode === "fixed" && (__dpC.sell > 0 || __dpC.perSec > 0))
      ) {
        var __ltKeys = Object.keys(c.tier);
        var __ltMin = 0;
        for (var __lti = 0; __lti < __ltKeys.length; __lti++) {
          var __ltv = Number(c.tier[__ltKeys[__lti]]) || 0;
          if (__ltv > 0) {
            if (__ltMin <= 0 || __ltv < __ltMin) __ltMin = __ltv;
            if (__ltv > __dTierMax) __dTierMax = __ltv;
          }
        }
        if (__ltMin > 0) {
          sell = __ltMin;
          billing = Object.assign({}, billing, { tiered: true, tier_max: __dTierMax });
        }
      }
      data.push({
        id: slug,
        object: "model",
        created: nowSec,
        owned_by: "lvya-api",
        cn_name: __dpC && __dpC.cn ? __dpC.cn : c.cn, // 后台改名优先
        kind: c.kind,
        sub_kind: subKindFor(slug, c.kind, c.cn),
        price: sell,
        billing: billing,
      });
    }
    // 贰春通道模型（动态目录；展示价 = 单模型定价，或上游点数×后台汇率）
    try {
      var __ecRateM = 0;
      try {
        var __ecRrM = $app.findFirstRecordByData("site_settings", "key", "ERCHUN_CREDIT_RMB");
        if (__ecRrM) __ecRateM = Number(__ecRrM.get("value")) || 0;
        if (!__ecRateM) __ecRateM = 1; // 汇率未配置时默认平价透传（防止新环境列表价全为 0）
      } catch (_) {}
      var __ecListM = $app.findRecordsByFilter("erchun_models", "active=true", "sort,name", 200, 0) || [];
      for (var __eci = 0; __eci < __ecListM.length; __eci++) {
        var __ecrM = __ecListM[__eci];
        var __ecCredM = Number(__ecrM.get("credits_price")) || 0;
        var __ecOptM = {};
        try {
          __ecOptM = JSON.parse(String(__ecrM.get("opts") || "{}")) || {};
        } catch (_) {}
        var __ecBM = "";
        try {
          var __ecBillM = JSON.parse(String(__ecrM.get("billing") || "{}")) || {};
          __ecBM = String(__ecBillM.billing_mode || "");
        } catch (_) {}
        // 按秒计费的视频：展示基准 = 每秒点数 × 默认时长
        var __ecUnitM = "call";
        var __ecLabelM = "按次计费（按上游点数折算）";
        if (__ecBM === "video_per_second") {
          var __ecDurM = 5;
          try {
            if (__ecOptM.durations && __ecOptM.durations.default != null) __ecDurM = Number(__ecOptM.durations.default) || 5;
          } catch (_) {}
          __ecCredM = Math.round(__ecCredM * __ecDurM * 100000) / 100000;
          __ecUnitM = "second";
          __ecLabelM = "按秒计费（按上游点数折算）";
        }
        var __ecSellM = Number(__ecrM.get("rmb_price")) || 0;
        if (!__ecSellM) __ecSellM = Math.round(__ecCredM * __ecRateM * 100000) / 100000;
        var __ecKindM = String(__ecrM.get("output_type") || "image") === "video" ? "video" : "image";
        var __dpEcM = __dpPo(String(__ecrM.get("slug") || ""));
        data.push({
          id: String(__ecrM.get("slug") || ""),
          object: "model",
          created: nowSec,
          owned_by: "lvya-api",
          cn_name: __dpEcM && __dpEcM.cn ? __dpEcM.cn : String(__ecrM.get("display_name") || __ecrM.get("name") || ""),
          kind: __ecKindM,
          sub_kind: "erchun",
          price: __ecSellM,
          upstream_credits: __ecCredM,
          billing: { unit: __ecUnitM, label: __ecLabelM, dimension: __ecUnitM },
        });
      }
    } catch (_) {}
    // 语言模型（对话/文本生成）——按 token 计费，归为 text 大类。
    // 2026-11-25 目录口径：仅保留 1a2 聚合平台文本货号（dsx- 系）；YF 全能渠道与 MiniMax
    // 官方直连货号不进网站目录，旧货号调用仍照常可用。
    var __FX = 7.2,
      __MK = 1;
    function __cny1k(usd) {
      return Math.round(usd * __FX * __MK * 100000) / 100000;
    }
    var LLM_LIST = [
      // 1a2 聚合文本直连（2026-11-24 接入）：cny:true 表示 in/out 直接是人民币元/千token，不做美元换算；
      // 站点共享密钥、会员免绑 Key。2026-11-25 扣费口径修正：原按虚构「官方标价翻倍」定为输入 ¥4/输出 ¥16
      // 每百万 Token（约为上游实付的 10 倍），现按「上游实付 ×1.5」= 输入 ¥0.57、输出 ¥2.26 每百万 Token。
      { id: "dsx-v41-flash", cn: "DeepSeek V4.1 Flash（1a2 直连）", in: 0.00057, out: 0.00226, cny: true },
      // lecapi 聊天直连（2026-12-11 接入两款）：上游动态计费、渠道报价未回传，目录先按 0 展示占位；
      // 站长在后台「模型定价」设好输入/输出单价后，目录展示价与调用扣费同步生效（未设价前调用被拦截）。
      // 2026-12-23 定价定稿：售价 = 上游实付 ×1.5（元/千token 口径），与 MODELS 烧录价一致。
      { id: "gemini-4-argon", cn: "Gemini 4 Argon（lecapi 直连）", in: 0.00183, out: 0.00999, cny: true },
      { id: "gpt-6.1-sol", cn: "GPT 6.1 Sol（lecapi 直连）", in: 0.000528, out: 0.00264, cny: true },
      // lecapi 聊天直连 Gemini 4 Neon（2026-12-22 站长接入）：模型卡已给明上游实付
      // 输入 ¥1.485 / 输出 ¥7.425 每百万 Token，按平台惯例「实付 ×1.5」直接烧录售价
      // = 输入 ¥2.2275 / 输出 ¥11.1375 每百万 Token（in/out 为人民币元/千token），上架即可调用，无需再设价。
      { id: "gemini-4-neon", cn: "Gemini 4 Neon（lecapi 直连）", in: 0.0022275, out: 0.0111375, cny: true },
      // lecapi 聊天直连 DeepSeek V4.1 Flash（KR）（2026-12-22 站长接入）：模型卡已给明上游实付
      // 输入 ¥0.0825 / 输出 ¥0.33 每百万 Token，按平台惯例「实付 ×1.5」直接烧录售价
      // = 输入 ¥0.12375 / 输出 ¥0.495 每百万 Token（in/out 为人民币元/千token），上架即可调用，无需再设价。
      { id: "deepseek-v4.1-flash-kr", cn: "DeepSeek V4.1 Flash（KR）（lecapi 直连）", in: 0.00012375, out: 0.000495, cny: true },
      // lecapi 聊天直连三款（2026-12-22 站长接入），售价均按「上游实付 ×1.5」烧录（in/out 为元/千token）：
      // Astra 上游为上下文分档计费（>272K 档实付翻倍），本站按标准档定价——长上下文对话毛利会摊薄，
      // Opus 5.5 实付 ¥2.2/¥11、Fable 5 实付 ¥12.65/¥63.25 每百万 Token。长档差价可在定价页上调覆盖。
      { id: "gpt-6.3-astra-kr", cn: "GPT 6.3 Astra（KR）（lecapi 直连）", in: 0.000528, out: 0.00264, cny: true },
      { id: "claude-opus-5-5", cn: "Claude Opus 5.5（lecapi 直连）", in: 0.00033, out: 0.00165, cny: true },
      { id: "claude-fable-5", cn: "Claude Fable 5（lecapi 直连）", in: 0.0018975, out: 0.0094875, cny: true },
    ];
    for (var li = 0; li < LLM_LIST.length; li++) {
      var lm = LLM_LIST[li];
      var __dpT = __dpPo(lm.id);
      if (__dpT && !__dpT.enabled) continue; // 管理员下架：不在目录展示
      // 直连货号：in/out 已是人民币元/千token（报价单直读），不走美元换算
      var inCny = lm.omni || lm.cny ? Number(lm.in) || 0 : __cny1k(lm.in);
      var sellLm = lm.omni || lm.cny
        ? Math.round(inCny * 1000000000) / 1000000000
        : Math.round(inCny * 1.3 * 100000) / 100000;
      if (__dpT && __dpT.mode === "fixed" && __dpT.tin > 0)
        sellLm = lm.omni || lm.cny
          ? Math.round(__dpT.tin * 1000000000) / 1000000000
          : Math.round(__dpT.tin * 100000) / 100000;
      // 输出单价同口径计算并单独下发（out_price），卡片/清单展示「输入/输出」两个价
      var outCny = lm.omni || lm.cny ? Number(lm.out) || 0 : __cny1k(lm.out);
      var sellOutLm = lm.omni || lm.cny
        ? Math.round(outCny * 1000000000) / 1000000000
        : Math.round(outCny * 1.3 * 100000) / 100000;
      if (__dpT && __dpT.mode === "fixed" && __dpT.tout > 0)
        sellOutLm = lm.omni || lm.cny
          ? Math.round(__dpT.tout * 1000000000) / 1000000000
          : Math.round(__dpT.tout * 100000) / 100000;
      data.push({
        id: lm.id,
        object: "model",
        created: nowSec,
        owned_by: "lvya-api",
        cn_name: __dpT && __dpT.cn ? __dpT.cn : lm.cn, // 后台改名优先
        kind: "text",
        sub_kind: "chat",
        price: sellLm,
        out_price: sellOutLm,
        billing: (function () {
          // 2026-11-24 新规：按平台标价结算（单价即结算口径）
          return { unit: "token", label: "按 Token 计费（输入/输出分别计价）", dimension: "token" };
        })(),
      });
    }
    var __cnAll = {};
    try {
      for (var ck0 in CATALOG) {
        if (CATALOG[ck0] && CATALOG[ck0].cn) __cnAll[ck0] = String(CATALOG[ck0].cn);
      }
      // data 里的 cn_name 已是「后台改名优先」的最终展示名，回写覆盖硬编码 cn，
      // 保证首页模型广场、/v1/models、焕影等 catalog_cn 消费方同步看到改名后的名称。
      for (var cni0 = 0; cni0 < data.length; cni0++) {
        var __dRow = data[cni0];
        if (__dRow && __dRow.cn_name) __cnAll[String(__dRow.id)] = String(__dRow.cn_name);
      }
    } catch (_) {}
    return e.json(200, { object: "list", data: data, catalog_cn: __cnAll });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: { type: "server_error", message: m, fingerprint: fp(m) } });
  }
});

// ---------- 统一生成处理器 (在 each-router 回调内内联展开, 避免 Goja 顶层函数跨回调不可访问) ----------
var makeGen = function () {
  // 2026-11-18 新规则：无 Key 且名下有「余额不足自动退回」的通道时的提示。
  // 当前余额已高于退回时记录的余额 → 已充值，提示联系管理员重新配置；未充值 → 提示先充值。
  // 若之后又发生过会员到期/降级回收，则不属于余额场景，返回空串走默认文案。
  function __balReleaseHint(u0) {
    try {
      if (!u0) return "";
      var du0 = $app.findRecordById("douya_users", String(u0));
      if (!du0) return "";
      var un0 = String(du0.get("username") || du0.get("email") || u0);
      var rel0 = [];
      var tag0 = "｜原" + un0 + "｜";
      var cand0 =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "status='free' && remark~'余额不足自动退回'",
          "-updated",
          50,
          0,
        ) || [];
      for (var ci0 = 0; ci0 < cand0.length; ci0++) {
        if (String(cand0[ci0].get("remark") || "").indexOf(tag0) >= 0) {
          rel0 = [cand0[ci0]];
          break;
        }
      }
      if (!rel0.length) return "";
      var recUp0 = "";
      var candE0 =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "status='free' && remark~'会员到期/降级自动回收'",
          "-updated",
          50,
          0,
        ) || [];
      for (var cj0 = 0; cj0 < candE0.length; cj0++) {
        if (String(candE0[cj0].get("remark") || "").indexOf("｜原" + un0) >= 0) {
          recUp0 = String(candE0[cj0].get("updated") || "");
          break;
        }
      }
      if (recUp0 && recUp0 > String(rel0[0].get("updated") || "")) return "";
      var bal0 = 0;
      try {
        var __wb0 = $app.findFirstRecordByData("pocket_wallet_users", "user", String(u0));
        bal0 = Number(__wb0.get("balance")) || 0;
      } catch (_) {
        bal0 = Number(du0.get("balance") || 0);
      }
      var mm0 = String(rel0[0].get("remark") || "").match(/余额([0-9.]+)/);
      var relBal0 = mm0 ? Number(mm0[1]) : -1;
      if (relBal0 >= 0 ? bal0 > relBal0 : bal0 > 0)
        return "原APIkey因余额不足被退回，请联系管理员重新配置";
      return "豆芽余额不足，请充值后联系管理员重新配置APIKEY";
    } catch (_) {
      return "";
    }
  }
  return function (ev) {
    // 2026-11-19 修复：Goja 下工厂函数外层作用域的函数在内层回调里不可见（ReferenceError），
    // 定义必须与调用同层——以下为 makeGen 工厂层同名定义的副本，内层各分支调用全部走这份。
  function __balReleaseHint(u0) {
    try {
      if (!u0) return "";
      var du0 = $app.findRecordById("douya_users", String(u0));
      if (!du0) return "";
      var un0 = String(du0.get("username") || du0.get("email") || u0);
      var rel0 = [];
      var tag0 = "｜原" + un0 + "｜";
      var cand0 =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "status='free' && remark~'余额不足自动退回'",
          "-updated",
          50,
          0,
        ) || [];
      for (var ci0 = 0; ci0 < cand0.length; ci0++) {
        if (String(cand0[ci0].get("remark") || "").indexOf(tag0) >= 0) {
          rel0 = [cand0[ci0]];
          break;
        }
      }
      if (!rel0.length) return "";
      var recUp0 = "";
      var candE0 =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "status='free' && remark~'会员到期/降级自动回收'",
          "-updated",
          50,
          0,
        ) || [];
      for (var cj0 = 0; cj0 < candE0.length; cj0++) {
        if (String(candE0[cj0].get("remark") || "").indexOf("｜原" + un0) >= 0) {
          recUp0 = String(candE0[cj0].get("updated") || "");
          break;
        }
      }
      if (recUp0 && recUp0 > String(rel0[0].get("updated") || "")) return "";
      var bal0 = 0;
      try {
        var __wb0 = $app.findFirstRecordByData("pocket_wallet_users", "user", String(u0));
        bal0 = Number(__wb0.get("balance")) || 0;
      } catch (_) {
        bal0 = Number(du0.get("balance") || 0);
      }
      var mm0 = String(rel0[0].get("remark") || "").match(/余额([0-9.]+)/);
      var relBal0 = mm0 ? Number(mm0[1]) : -1;
      if (relBal0 >= 0 ? bal0 > relBal0 : bal0 > 0)
        return "原APIkey因余额不足被退回，请联系管理员重新配置";
      return "豆芽余额不足，请充值后联系管理员重新配置APIKEY";
    } catch (_) {
      return "";
    }
  }
    var __urlPath = String((ev.request && ev.request.url && ev.request.url.path) || "");
    // 调用方 IP：审计溯源用（2026-10-28 补）。优先反代头 X-Forwarded-For 首跳，再 X-Real-IP，最后连接地址。
    var __cip = (function () {
      try {
        var h = (ev.requestInfo && ev.requestInfo().headers) || {};
        var xff = String(h["x_forwarded_for"] || h["x-forwarded-for"] || "");
        if (xff) return xff.split(",")[0].trim();
        var xr = String(h["x_real_ip"] || h["x-real-ip"] || "");
        if (xr) return xr;
        return String((ev.requestInfo && ev.requestInfo().remoteAddr) || "");
      } catch (_) {
        return "";
      }
    })();
    var mode = "image";
    if (__urlPath.indexOf("/edits") >= 0) mode = "image_edit";
    else if (__urlPath.indexOf("/videos/") >= 0) mode = "video";
    function fp0(m) {
      return String(m || "").substring(0, 80);
    }
    var CATALOG = {
      "omni-sd25-manju": { kind: "video", base: 3.6104 },
      "omni-sd20-manju-sp": { kind: "video", base: 1.5698 },
      "omni-gtimg25-sunburst": { kind: "image", base: 0 },
      "omni-gtimg26-sunburst": { kind: "image", base: 0 },
      "omni-gtimg26-flare": { kind: "image", base: 0 },
      "ag-gtimg26-sunburst": { kind: "image", base: 0 },
      "ag-gtimg26-flare": { kind: "image", base: 0 },
      "ag-nanobanana3": { kind: "image", base: 0.2 },
      "omni-gm31-flash": { kind: "image", base: 0 },
      "omni-gm3-pro": { kind: "image", base: 0 },
      "omni-nb21": { kind: "image", base: 0 },
      "omni-mj-img": { kind: "image", base: 0 },
      "lec-ty-nano-banana-3": { kind: "image", base: 0 },
      "lec-mw-midjourney-8-2": { kind: "image", base: 0.3 },
      "lec-kr-image-2-6-flare": { kind: "image", base: 0.03 },
      // MU Video 全能视频（旧 ID muse-video）：base 0 占位，售价走站长定价（needFixed 守卫）
      // MiniMax H3 全能视频：base 0 占位，售价走站长定价（needFixed 守卫）
      // 视频专属渠道（NovaAPI 协议，站点共享密钥）九货号：base=最低档售价（内置一口价），
      // 多分辨率货号由 OMNI_META.sellByRes 按档位查价，目录 tier 仅做展示。
      "lec-vidu-q4": { kind: "video", base: 1.4 },
      "lec-minimax-h3-768p": { kind: "video", base: 0.12 },
      "lec-ty-seedance-2-5-1050-flxd": { kind: "video", base: 8 },
      "lec-aj-wan-3-0": { kind: "video", base: 0.36 },
      "lec-vp-seedance-2-5-301010-49": { kind: "video", base: 5.5 },
      "lec-mm-seedance-2-5-full": { kind: "video", base: 7 },
      "lec-jw-qn-2-5-full": { kind: "video", base: 6 },
      "lec-vg-qn-2-0-full-933": { kind: "video", base: 2.4 },
      "lec-mw-vidu-q4": { kind: "video", base: 1.4 },
      "lec-c1-qn-2-5-3010": { kind: "video", base: 3.6 },
      "lec-jw-qn-2-5-flash": { kind: "video", base: 6 },
      "lec-jw-qn-2-0-fast": { kind: "video", base: 2 },
      "lec-vw-qn-2-0-fast": { kind: "video", base: 1.8 },
      "lec-rs-qn-2-0-fast": { kind: "video", base: 2 },
      "lec-mf-video-upscale": { kind: "video", base: 0.0104 },
      "aliyun-video-superres": { kind: "video", base: 0 },
      "lec-am-minimax-h3-official": { kind: "video", base: 3 },
      "lec-ld-qn-2-5": { kind: "video", base: 7 },
      "lec-ty-wan-3-0-w-1055": { kind: "video", base: 6 },
      "lec-mvd-happywan": { kind: "video", base: 5 },
      "lec-mf-magi-2": { kind: "video", base: 6 },
      "lec-vg-seedance-2-0-fast-cc": { kind: "video", base: 2.6 },
      "lec-am-seedance-2-0-fast-dola": { kind: "video", base: 2.6 },
      "lec-md-seedance-2-0-900-720p": { kind: "video", base: 2.4 },
      "lec-sd20-fast": { kind: "video", base: 2 },
      // genvi（第三视频站点）：与列表目录同步登记，缺此条下单会误报「未知模型」（2026年12月补漏）。
      "gv-happywan-720": { kind: "video", base: 5 },
      "gv-happywan-480": { kind: "video", base: 5 },
      "gv-happywan-n720": { kind: "video", base: 9 },
      "gv-happywan-10": { kind: "video", base: 4 },
      "gv-gptimage26": { kind: "image", base: 0 },
      "hy-happywan-480": { kind: "video", base: 0 },
      "hy-happywan-720": { kind: "video", base: 0 },
      "hy-happywan-n720": { kind: "video", base: 0 },
      "fc-happywan-480": { kind: "video", base: 0 },
      "fc-happywan-720": { kind: "video", base: 0 },
      "lec-ap-happywan": { kind: "video", base: 5 },
      "lec-59-happywan-m2": { kind: "video", base: 6 },
      "lec-mw-happywan": { kind: "video", base: 4.4 },
      "lec-am-happywan-hh": { kind: "video", base: 0 },
      "lec-mf-happywan": { kind: "video", base: 6 },
      "lec-vp-happywan-4-5-prime": { kind: "video", base: 6 },
      "lec-haya-happywan-4-5-prime": { kind: "video", base: 6 },
      // 慧心（第六视频站点）：与列表目录同步登记，缺此条下单会误报「未知模型」。
      "hx-seedance-2-6-cl": { kind: "video", base: 0 },
      "lec-mf-ups-f30": { kind: "video", base: 0.0208 },
      "lec-mf-ups-f60": { kind: "video", base: 0.0416 },
      "lec-mf-ups-s30": { kind: "video", base: 0.0724 },
      "lec-mf-ups-s60": { kind: "video", base: 0.1446 },
    };
      // Omni 上游（yf.token6688.com）模型表：
      //   up=上游模型ID  out=image|video  unit=call|second  rate=上游价(元/次 或 元/秒)
      //   ratio/res/dures=该模型允许的宽高比/清晰度/时长枚举，缺省走上游默认
      var OMNI_META = {
        "omni-tt-image-2": { up: "doubao-seedream-5-0", out: "image", unit: "call", rate: 0.057, ratio: ["1:1","4:3","3:4","16:9","9:16","3:2","2:3","21:9","5:4","4:5","2:1","1:2","9:21"], res: ["2k","4k"] },
        "omni-tt-image-2-5": { up: "doubao-seedream-5-0-pro", out: "image", unit: "call", rate: 0.0855, ratio: ["1:1","4:3","3:4","16:9","9:16","3:2","2:3","21:9","5:4","4:5","2:1","1:2","auto"], res: ["1k","2k"] },
        "omni-nanobanana-pro": { up: "gemini-nano-banana-2.1-image", out: "image", unit: "call", rate: 0.0712, ratio: ["1:1","2:3","3:2","3:4","4:3","4:5","5:4","9:16","16:9","21:9","1:4","4:1","8:1"], res: ["1K","2K","4K"] },
        // Nano Banana 3（2026年12月接入）：专属渠道 1a2.cn（站点共享密钥，api:"gemini" 走 Gemini 原生 generateContent 协议，见 runOmni gemini 分支）；
        // 上游按张动态计费 1K 0.095、2K/4K/8K 均 0.1，rate 取最坏档 0.1，站内按成本×2 统一一口价 0.2 元/张（不传分辨率按 1K 计费、出图，档位口径一致）；
        // 14 档画幅固定（无 auto）；文生图与多图编辑，参考图直链下载转 inlineData 内嵌；8K 出图慢，同步窗口给足 420 秒。
        "ag-nanobanana3": { up: "gemini-nano-banana-3", ag: true, ag_up: "gemini-nano-banana-3", api: "gemini", out: "image", unit: "call", rate: 0.1, ratio: ["1:1","16:9","9:16","4:3","3:4","2:3","3:2","4:5","5:4","1:4","4:1","1:8","8:1","21:9"], ratioDef: "1:1", res: ["1K","2K","4K","8K"], resDef: "1K" },
        "omni-seedance20-full": { up: "seedance-2-0-official", out: "video", unit: "second", rate: 0.442, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9"], res: ["480p","720p","1080p","4k"], dures: [4,5,6,7,8,9,10,11,12,13,14,15], maxImg: 9 },
        "omni-sd20-manju": { up: "seedance-2-0-manju-special", out: "video", unit: "call", rate: 1.5698, ratio: ["16:9","9:16","1:1","4:3","3:4"], res: ["720p"], dures: [5,10,15], maxImg: 9 },
        // 模型卡校准：480p/1080p 上游标记不可用仅留 720p；无首尾帧模式
        "omni-sd25-manju": { up: "seedance-2-5-special", out: "video", unit: "call", rate: 3.6104, ratio: ["9:16","16:9","1:1","4:3","3:4","21:9"], res: ["720p"], dures: [30], modes: ["reference","first-frame","text-to-video"], maxImg: 30 },
        "omni-veo31-manju": { up: "veo-3-1-manju-special", out: "video", unit: "call", rate: 0.4709, ratio: ["16:9","9:16"], res: ["720p"], dures: [8], maxImg: 2 },
        "omni-veo4-manju": { up: "veo-4-omni-manju-special", out: "video", unit: "call", rate: 0.8006, ratio: ["16:9","9:16"], res: ["720p"], dures: [10], modes: ["text-to-video","first-frame","reference"], maxImg: 7 },
        "omni-grok-manju": { up: "grok-imagine-video-manju-special", out: "video", unit: "call", rate: 0.7849, dures: [10], modes: ["text-to-video","reference"], maxImg: 7 },
        "omni-wan27-video": { up: "wan2.7-video", out: "video", unit: "second", rate: 1.4592, ratio: ["16:9","9:16","1:1","4:3","3:4"], res: ["720p","1080p"], dures: [2,3,4,5,6,8,10,12,15], modes: ["text-to-video","first-frame","first-last","reference"], maxImg: 2 },
        // 2026-10-26 新增：用户 YF Key 勾选的三个全能渠道视频模型。
        // sd25-full / sd20-special 上游未公开单价，rate 为预扣估值，结算按上游实际费用多退少补。
        "omni-sd25-full": { up: "seedance-2-5", out: "video", unit: "second", rate: 0.5, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9"], res: ["720p","1080p"], dures: [4,5,6,7,8,9,10,11,12,13,14,15], modes: ["text-to-video","first-frame","first-last","reference"], maxImg: 9 },
        "omni-sd20-special": { up: "seedance-2-0-special", out: "video", unit: "call", rate: 1.2, ratio: ["16:9","9:16","1:1","4:3","3:4"], res: ["720p"], dures: [5,10,15], modes: ["text-to-video","first-frame","first-last","reference"], maxImg: 9 },
        "omni-sd20-manju-sp": { up: "seedance-2-0-manju-special", out: "video", unit: "call", rate: 1.5698, ratio: ["16:9","9:16","1:1","4:3","3:4"], res: ["720p"], dures: [5,10,15], modes: ["text-to-video","first-frame","first-last","reference"], maxImg: 9 },
        // 2026-11-03 九图特价：新协议 /v1/media/generate（params 嵌套 + quality 档位），按次计费。
        // 上游单价未公开（rate:0），needFixed 强制站长设好一口价后才放行提交，防止漏定价零扣费。
        "omni-sd20-9tu": { up: "seedance-2-0-9tu-special", out: "video", unit: "call", rate: 0, ratio: ["9:16","16:9"], res: ["720p","480p"], dures: [5,10,15], modes: ["text-to-video","reference","first-frame"], maxImg: 9, api: "media", quality: ["Fast","标准"], needFixed: true },
        // GT 2.5 Sunburst 高端生图（全能直连）：支持文生图/图编辑/多图融合（按图片数自动路由），
        // 参考图最多十六张；清晰度 1K/2K/4K、质量 low~max 均影响上游实价（上游未公开单价，
        // needFixed 强制站长设好一口价后才放行）。比例/清晰度/质量取值按模型卡目录。
        // 新渠道标记 ag：2.5 也切 apigoto 专属渠道（站点共享 Key，渠道编号用 ag_up，与 2.6 同形态 api:"images"）。
        "omni-gtimg25-sunburst": { up: "gt-image-2.5-sunburst", ag: true, ag_up: "gpt-image-2.5-sunburst", api: "images", res_key: "resolution", out: "image", unit: "call", rate: 0.065, ratio: ["1:1","auto","3:2","2:3","4:3","3:4","5:4","4:5","16:9","9:16","21:9","9:21"], res: ["1K","2K","4K"], qualities: ["low","medium","high","xhigh","max"], maxImg: 16, ratio_key: "aspect_ratio", qDef: "low", resDef: "4K", needFixed: true },
        // GT 2.6 Sunburst 高端生图（全能直连，2026-11-18 接入；站长指定只同步 zqpl 渠道，其它渠道不建条目）：
        // 参数族与 2.5 一致——文生图/图编辑/多图融合（按图片数自动路由，参考图 ≤16 张、单张 ≤25MB）、
        // 比例 12 档、清晰度 1K/2K/4K、质量 low~max；与 2.5 的差异：模型卡清晰度缺省为 1K（resDef 按 1K 显式下发，
        // 保证「扣费档位 = 实际出图档位」）。上游按渠道弹性计费（按次/按量因渠道而异）未公开单价
        // （rate 0.065 仅为模型卡示例估价），needFixed 强制站长设好每张一口价后才放行。
        // 追加55：按官方 2.6 卡改走平铺协议 POST /v1/images/generations（api:"images"，清晰度字段名 resolution）；
        // 输出格式 png/jpeg/gif/svg（缺省 jpeg）、GIF 动图带帧数/帧时长参数、审核 moderation low/auto——fmts/mods 声明。
        // 追加65：恢复全能直连（去掉 ag 标记，需会员绑定自己的上游 Key）；apigoto 专属渠道版另开 ag- 货号并存。
        "omni-gtimg26-sunburst": { up: "gt-image-2.6-sunburst", out: "image", unit: "call", rate: 0.065, ratio: ["1:1","auto","3:2","2:3","4:3","3:4","5:4","4:5","16:9","9:16","21:9","9:21"], res: ["1K","2K","4K"], qualities: ["low","medium","high","xhigh","max"], maxImg: 16, ratio_key: "aspect_ratio", qDef: "low", resDef: "1K", needFixed: true, api: "images", res_key: "resolution", fmts: ["png","jpeg","gif","svg"], mods: ["low","auto"] },
        // GT 2.6 Flare 快速生图（全能直连，2026-11-18 接入；站长指定只同步 zqpl 渠道，其它渠道不建条目）：
        // GT 2.6 代快速版，参数族与同代 SUNB 逐字段一致（文生图/图编辑/多图融合、参考图 ≤16 张、
        // 比例 12 档、清晰度 1K/2K/4K 缺省 1K、质量 low~max），仅上游模型 ID 与定位（快速档）不同；
        // resDef 显式下发保证扣费档位 = 实际出图档位。单价未公开
        // （rate 0.065 为模型卡示例估价），needFixed 强制站长设好每张一口价后才放行。
        // 追加55：按官方 2.6 卡（端点 /v1/images/generations）改走平铺协议，字段族同 SUNB。
        // 追加65：恢复全能直连（去掉 ag 标记，需会员绑定自己的上游 Key）；apigoto 专属渠道版另开 ag- 货号并存。
        "omni-gtimg26-flare": { up: "gt-image-2.6-flare", out: "image", unit: "call", rate: 0.065, ratio: ["1:1","auto","3:2","2:3","4:3","3:4","5:4","4:5","16:9","9:16","21:9","9:21"], res: ["1K","2K","4K"], qualities: ["low","medium","high","xhigh","max"], maxImg: 16, ratio_key: "aspect_ratio", qDef: "low", resDef: "1K", needFixed: true, api: "images", res_key: "resolution", fmts: ["png","jpeg","gif","svg"], mods: ["low","auto"] },
        // GT 2.6 专属渠道双货号（2026-11-24 上架）：与上面 omni- 直连版同参数族，但走 apigoto 专属渠道——
        // ag:true 时 runOmni 改用站点共享渠道密钥（APIGOTO_IMAGE_KEY）、直连专属渠道 1a2.cn、模型 ID 用 ag_up，
        // 会员无需绑定上游密钥；出图回传 b64 转存本站直链（保留 7 天）。售价走站长分档一口价。
        // 2026-11-26 接回：11-25 目录整理时曾随非保留平台下线，分档售价表（IMAGE_SELL_TABLES）一直在，原价恢复。
        "ag-gtimg26-sunburst": { up: "gt-image-2.6-sunburst", ag: true, ag_up: "gpt-image-2.6-sunburst", out: "image", unit: "call", rate: 0.065, ratio: ["1:1","auto","3:2","2:3","4:3","3:4","5:4","4:5","16:9","9:16","21:9","9:21"], res: ["1K","2K","4K"], qualities: ["low","medium","high","xhigh","max"], maxImg: 16, ratio_key: "aspect_ratio", qDef: "low", resDef: "1K", needFixed: true, api: "images", res_key: "resolution", fmts: ["png","jpeg","gif","svg"], mods: ["low","auto"] },
        "ag-gtimg26-flare": { up: "gt-image-2.6-flare", ag: true, ag_up: "gpt-image-2.6-flare", out: "image", unit: "call", rate: 0.065, ratio: ["1:1","auto","3:2","2:3","4:3","3:4","5:4","4:5","16:9","9:16","21:9","9:21"], res: ["1K","2K","4K"], qualities: ["low","medium","high","xhigh","max"], maxImg: 16, ratio_key: "aspect_ratio", qDef: "low", resDef: "1K", needFixed: true, api: "images", res_key: "resolution", fmts: ["png","jpeg","gif","svg"], mods: ["low","auto"] },
        // ===== 视频专属渠道（NovaAPI 协议，2026-11-24 接入，站点共享密钥 LINGE_VIDEO_KEY）=====
        // nova:true 时 runOmni 走 /v1/videos 协议：提交返回 video_ 任务号、轮询 GET /v1/videos/{id}、
        // 字段映射 duration→seconds / mode→generation_mode / 图组→image_url+reference_image_urls；
        // 会员无需绑定上游密钥，账户有余额即可下单。
        // sellByRes=内置售价表（分辨率→元，up 成本×2 取整到分）：预扣与结算同表锁定一口价，
        // 不看上游回传价（upstreamCostReal 恒 false）；管理员「模型定价」固定价仍可覆盖。
        // up=上游 model 字段（须逐字一致）；rate=up 成本单价（仅日志/兜底记账口径）。
        // ratioDef=固定出图比例（竖屏系列只有 9:16，未显式传时也必须显式下发）；
        // noRefV=上游不支持参考视频（官方不卡脸/过人脸通道），提交时丢弃视频参考不送上游。
        // lecapi 新视频渠道（lec-）：提交体字段是 images/audios/duration 整数（非 NovaAPI 的
        // reference_image_urls/seconds），故 meta 带 lec:true 让提交分支走平铺口径；
        // 两款的素材接口只有图+音频（vidu 必须 ≥1 图），无 generation_mode，modes 仅开 reference。
        "lec-vidu-q4": { up: "lec-mw-vidu-q4-nopeak", nova: true, lec: true, out: "video", unit: "call", rate: 0.9, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "16:9", res: ["480p","720p","1080p"], resDef: "720p", dures: [2,3,4,5,6,7,8,9,10,11,12,13,14,15,16], modes: ["reference"], maxImg: 10, minImg: 1, maxAud: 3, noRefV: true, sellByRes: { "480p": 1.4, "720p": 1.8, "1080p": 2.2 } },
        // 2026-11-27 重新上架：上游 rs 渠道消失后短暂下架，模型卡给出承接渠道 MW 稳定版 lec-mw-seedance-2-0-fast-stable
        //（¥1.00/次，4~15 秒步长 1，新增支持 ≤3 段音频，画幅新增 21:9，参考总数上限 15）。货号名与 ¥2 售价不变，客户端零改动。
        "lec-sd20-fast": { up: "lec-mw-seedance-2-0-fast-stable", nova: true, lec: true, out: "video", unit: "call", rate: 1.0, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "16:9", res: ["720p"], resDef: "720p", dures: [4,5,6,7,8,9,10,11,12,13,14,15], modes: ["reference"], maxImg: 9, maxAud: 3, noRefV: true, maxRefTotal: 15, sellByRes: { "720p": 2.0 } },
        // ===== 2026-11-25 lecapi 渠道三款新增（货号=上游公开模型ID，逐字一致，照模型卡抄即可）=====
        // MiniMax H3 特惠版（按秒）：768p 单一档，模型卡参数表无 resolution 字段（noRes 不下发，
        // 防严格校验拒单）；1~15 秒、缺省 5 秒；默认画幅 9:16（ratioDef 显式下发）；≤9 图 + ≤3 音频、
        // 不支持参考视频。内置售价 = 上游 0.06 元/秒 × 2 = 0.12 元/秒（站长「模型定价」可覆盖）。
        "lec-minimax-h3-768p": { up: "lec-minimax-h3-768p", nova: true, lec: true, noRes: true, out: "video", unit: "second", rate: 0.06, ratio: ["16:9","9:16"], ratioDef: "9:16", res: ["768p"], resDef: "768p", dures: [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15], dDef: 5, modes: ["reference"], maxImg: 9, maxAud: 3, noRefV: true, sellByRes: { "768p": 0.12 } },
        // Seedance 2.5 1050 FLXD（TY 渠道，官转过人脸、疑似 Flash）：按次按分辨率档位计费（480p/720p，
        // 与成片秒数无关）；5~30 秒；必须 1~10 图（minImg 提交前拦，缺图 400 不扣费）+ ≤5 音频、不支持视频。
        // 未显式传时长按按次一口价口径下发最大档 30 秒（同 vidu 惯例）。内置售价 = 上游 4/6 元/条 × 2 = 8/12 元。
        "lec-ty-seedance-2-5-1050-flxd": { up: "lec-ty-seedance-2-5-1050-flxd", nova: true, lec: true, out: "video", unit: "call", rate: 4, ratio: ["16:9","9:16"], ratioDef: "16:9", res: ["480p","720p"], resDef: "480p", dures: [5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30], modes: ["reference"], maxImg: 10, minImg: 1, maxAud: 5, noRefV: true, sellByRes: { "480p": 8, "720p": 12 } },
        // 万相 3.0（AJ 渠道，按秒）：480p/720p/1080p 三档、2~30 秒、画幅六档含 adaptive（缺省）；
        // ≤10 图 + ≤5 视频 + ≤5 音频——本渠道唯一支持参考视频的货号（无 noRefV，经 lcb.videos 透传、
        // maxVid 超限前置拦截不扣费）。注意上游口径：携带参考视频时「各段参考视频向上取整秒数」也并入
        // 计费秒数，本站预扣/结算只按成片时长（带视频参考的订单上游实付会高于站内扣费）。
        // 内置售价 = 上游 0.18/0.32/0.61 元/秒 × 2 = 0.36/0.64/1.22 元/秒。
        "lec-aj-wan-3-0": { up: "lec-aj-wan-3-0", nova: true, lec: true, out: "video", unit: "second", rate: 0.32, ratio: ["adaptive","16:9","4:3","1:1","3:4","9:16"], ratioDef: "adaptive", res: ["480p","720p","1080p"], resDef: "720p", dures: [2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30], dDef: 5, modes: ["reference"], maxImg: 10, maxAud: 5, maxVid: 5, sellByRes: { "480p": 0.36, "720p": 0.64, "1080p": 1.22 } },
        // Seedance 2.5 301010：按次计费，固定 720p。2026年12月初按站长模型卡切到 HC 渠道（up=lec-hc-seedance-2-5-720p，
        // 上游 2.8 元/次，较旧 VP 号 5.5 元/次成本大降）；货号名不变，客户端零改动。旧 VP 号上游仍在册，纯属主动换便宜渠道。
        // 新卡规格：4~30 秒、画幅扩为 16:9/9:16/1:1/4:3/3:4/21:9、≤30 图 / ≤10 视频 / ≤10 音频；生成参数无 resolution 字段（noRes 不下发）。
        // 售价随成本下调：8.25 → 5.5 元/条（约 2 倍成本，与站内其他按次货号习惯一致；单条毛利 2.75→2.7 基本持平，降价抢量）。
        "lec-vp-seedance-2-5-301010-49": { up: "lec-hc-seedance-2-5-720p", nova: true, lec: true, noRes: true, out: "video", unit: "call", rate: 2.8, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "16:9", res: ["720p"], resDef: "720p", dures: [4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30], modes: ["reference"], maxImg: 30, maxAud: 10, maxVid: 10, sellByRes: { "720p": 5.5 } },
        // Seedance 2.5 满血版（MM 渠道）：2026年12月初按站长模型卡新增，货号=上游公开模型 ID 逐字一致。
        // 上游 3.5 元/次按次计费（卡上时长行写「公开售价 5 元/次」与 price_per_request 3.5 冲突，以结构化字段 price_per_request 为准）。
        // 规格：固定 720p、5~30 秒、画幅 auto/16:9/9:16/1:1/4:3/3:4/21:9（auto 为卡上多出的档位，网关白名单透传上游自行处理）、
        // ≤30 图 / ≤10 视频 / ≤10 音频（素材总数上限 50 = 三槽之和，非约束，不设 maxRefTotal）。生成参数无 resolution 字段（noRes 不下发）。
        // 内置售价 7.0 元/条 = 约 2 倍成本（与站内按次货号习惯一致）；比 301010（成本 2.8 / 售 5.5）高一档，定位旗舰。
        "lec-mm-seedance-2-5-full": { up: "lec-mm-seedance-2-5-full", nova: true, lec: true, noRes: true, out: "video", unit: "call", rate: 3.5, ratio: ["auto","16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "16:9", res: ["720p"], resDef: "720p", dures: [5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30], modes: ["reference"], maxImg: 30, maxAud: 10, maxVid: 10, sellByRes: { "720p": 7 } },
        "lec-jw-qn-2-5-full": { up: "lec-jw-qn-2-5-full", nova: true, lec: true, out: "video", unit: "call", rate: 4, ratio: ["auto","16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "16:9", res: ["720p"], resDef: "720p", dures: [5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30], modes: ["reference"], maxImg: 30, maxAud: 10, maxVid: 10, maxRefTotal: 50, maxPrompt: 20000, sellByRes: { "720p": 6 } },
        "lec-vg-qn-2-0-full-933": { up: "lec-vg-qn-2-0-full-933", nova: true, lec: true, noRes: true, out: "video", unit: "call", rate: 1.2, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "16:9", res: ["720p"], resDef: "720p", dures: [4,5,6,7,8,9,10,11,12,13,14,15], modes: ["reference"], maxImg: 9, maxAud: 3, noRefV: true, refNeedImg: true, maxPrompt: 20000, sellByRes: { "720p": 2.4 } },
        // Vidu Q4 标准（MW 渠道）：照 2026年12月模型卡接入。720p/1080p 两档（成本 0.7 / 1.0 元/次，内置售价 ×2 = 1.4 / 2.0）、
        // 4~10 秒默认 5、画幅 1:1/16:9/9:16/4:3/3:4/21:9（卡默认 1:1，站内默认沿用 16:9 惯例）、
        // ≤15 图 + ≤3 音频（不支持视频参考，合计上限 18 = maxRefTotal）、prompt ≤5000。
        "lec-mw-vidu-q4": { up: "lec-mw-vidu-q4", nova: true, lec: true, out: "video", unit: "call", rate: 0.7, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "16:9", res: ["720p","1080p"], resDef: "720p", dures: [4,5,6,7,8,9,10], modes: ["reference"], maxImg: 15, maxAud: 3, noRefV: true, maxRefTotal: 18, maxPrompt: 5000, sellByRes: { "720p": 1.4, "1080p": 2.0 } },
        // QN 2.5 3010（渠道1）：固定 720p（noRes 单档不下发分辨率）、固定 15 秒；画幅 16:9/9:16；最多 30 图 + 10 音频，不支持视频参考（noRefV 站内丢弃）；
        // min_reference_images: 0（携音频不强制带图，不设 refNeedImg）；卡无合计上限，不设 maxRefTotal；提示词 ≤5000 字。成本 1.8 元/次，售价 ×2 口径 3.6 元/次。
        "lec-c1-qn-2-5-3010": { up: "lec-c1-qn-2-5-3010", nova: true, lec: true, noRes: true, out: "video", unit: "call", rate: 1.8, ratio: ["16:9","9:16"], ratioDef: "16:9", res: ["720p"], resDef: "720p", dures: [15], modes: ["reference"], maxImg: 30, maxAud: 10, noRefV: true, maxPrompt: 5000, sellByRes: { "720p": 3.6 } },
        // QN 2.5 Flash（JW 渠道）：720p/1080p 双档（下发 resolution）、5–30 秒步长 1；画幅含 auto（上游支持，透传）；最多 10 图 + 5 视频 + 5 音频，支持视频参考；
        // 图+视频+音频合计 ≤20（maxRefTotal 提交前拦截）；提示词 ≤20000 字。上游成本 720p 2.5 / 1080p 3.5 元/次（rate 按默认档 2.5 记账），
        // 售价 ×2 口径：720p 维持 6 元/次、1080p 7 元/次。音视频各自总时长 ≤30s 由上游校验。
        "lec-jw-qn-2-5-flash": { up: "lec-jw-qn-2-5-flash", nova: true, lec: true, out: "video", unit: "call", rate: 2.5, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9","auto"], ratioDef: "16:9", res: ["720p","1080p"], resDef: "720p", dures: [5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30], modes: ["reference"], maxImg: 10, maxVid: 5, maxAud: 5, maxRefTotal: 20, maxPrompt: 20000, sellByRes: { "720p": 6, "1080p": 7 } },
        // QN 2.0 Fast（JW 渠道）：固定 720p（noRes 单档不下发分辨率）、4–15 秒步长 1（上游默认 5）；画幅含 auto（上游支持，透传）；
        // 最多 9 图参考，不支持视频参考（noRefV 站内丢弃）与音频参考（noAud 提交前 400 拦截不扣费）；提示词 ≤20000 字。
        // 上游成本 1 元/次（rate: 1），售价 ×2 口径 720p 2 元/次。
        "lec-jw-qn-2-0-fast": { up: "lec-jw-qn-2-0-fast", nova: true, lec: true, noRes: true, out: "video", unit: "call", rate: 1, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9","auto"], ratioDef: "16:9", res: ["720p"], resDef: "720p", dures: [4,5,6,7,8,9,10,11,12,13,14,15], modes: ["reference"], maxImg: 9, noRefV: true, noAud: true, maxPrompt: 20000, sellByRes: { "720p": 2 } },
        // QN 2.0 Fast（VW 渠道）：固定 720p（noRes 单档不下发分辨率）、固定 15 秒（dures 单值）；画幅默认 auto（上游默认）；
        // 必带 1–9 图参考（minImg 缺图 400 拦截）、不支持视频参考（noRefV 站内丢弃）与音频参考（noAud 提交前 400 拦截不扣费）；提示词 ≤5000 字。
        // 上游成本 0.9 元/次（rate: 0.9），售价 ×2 口径 720p 1.8 元/次。单张参考图 ≤15MB 由上游校验。
        "lec-vw-qn-2-0-fast": { up: "lec-vw-qn-2-0-fast", nova: true, lec: true, noRes: true, out: "video", unit: "call", rate: 0.9, ratio: ["auto","16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "auto", res: ["720p"], resDef: "720p", dures: [15], modes: ["reference"], minImg: 1, maxImg: 9, noRefV: true, noAud: true, maxPrompt: 5000, sellByRes: { "720p": 1.8 } },
        // QN 2.0 Fast（RS 渠道）：固定 720p（noRes 单档不下发分辨率）、时长仅 5/10/15 秒三档（上游默认 10）；画幅五档（无 21:9/auto，上游默认 16:9）；
        // 最多 9 图参考、支持人脸参考（上游 face_policy=supported，无需过脸处理），不支持视频参考（noRefV 站内丢弃）与音频参考（noAud 提交前 400 拦截不扣费）；
        // 上游未公开提示词字数上限，不设站内限制。上游成本 1 元/次（rate: 1），售价 ×2 口径 720p 2 元/次。
        "lec-rs-qn-2-0-fast": { up: "lec-rs-qn-2-0-fast", nova: true, lec: true, noRes: true, out: "video", unit: "call", rate: 1, ratio: ["16:9","9:16","1:1","4:3","3:4"], ratioDef: "16:9", res: ["720p"], resDef: "720p", dures: [5,10,15], modes: ["reference"], maxImg: 9, noRefV: true, noAud: true, sellByRes: { "720p": 2 } },
        // 火山视频超分（MF 渠道）：输入恰好 1 段源视频（minVid/maxVid 1，vidOnly 带图 400 拦截），无提示词/时长/画幅字段（durNoSend：客户端传 duration 仅作站内按秒预扣口径、不下发上游；prompt 空不下发）；
        // 出片参数透传上游：resolution 六档（上游默认 720p）+ tier 算法档四档（上游默认 fast；6k/8k 仅 standard/professional 由上游卡组合）+ fps 30/60/120（上游默认 30），档/帧率传错站内白名单 400 拦截不扣费；
        // 源视频 ≤3600 秒、≤128MiB 由上游校验。上游成本：极速档 30fps 720p 0.0052 元/秒（rate 口径）、1080p 0.0104、2k 0.0208、4k 0.0415（6k/8k 上游未公开，按倍率外推）；
        // 售价按 ×2 成本口径出每秒分档表（极速/30fps 档）；其他算法档、帧率的差价结算按上游实付补扣（扣多不退、扣少补扣），零垫付。
        "lec-mf-video-upscale": { up: "lec-mf-video-upscale", nova: true, lec: true, out: "video", unit: "second", rate: 0.0052, upsell: true, durNoSend: true, vidOnly: true, minVid: 1, maxVid: 1, noAud: true, tierOpts: ["fast","standard","professional","generative"], tierDef: "fast", fpsOpts: [30,60,120], fpsDef: 30, res: ["720p","1080p","2k","4k","6k","8k"], resDef: "720p", modes: ["reference"], sellByRes: { "720p": 0.0104, "1080p": 0.0208, "2k": 0.0416, "4k": 0.083, "6k": 0.166, "8k": 0.332 } },
        // MiniMax H3 官方（AM 渠道）：768p/1440p 双档（下发 resolution）、5–15 秒步长 1；最多 9 图 + 3 视频 + 3 音频，支持视频参考；
        // 图+视频+音频合计 ≤15（maxRefTotal 提交前拦截）；提示词 ≤5000 字。成本两档同价 1.5 元/次，售价 ×2 口径 3 元/次。
        // 卡上 first_frame/last_frame 首尾帧模式本渠道协议暂不透传，仅接 reference 模式。
        "lec-am-minimax-h3-official": { up: "lec-am-minimax-h3-official", nova: true, lec: true, out: "video", unit: "call", rate: 1.5, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "16:9", res: ["768p","1440p"], resDef: "768p", dures: [5,6,7,8,9,10,11,12,13,14,15], modes: ["reference"], maxImg: 9, maxVid: 3, maxAud: 3, maxRefTotal: 15, maxPrompt: 5000, sellByRes: { "768p": 3, "1440p": 3 } },
        // QN 2.5 Flash（LD 渠道）：固定 720p（noRes 单档不下发分辨率）、4–30 秒步长 1；最多 10 图 + 5 视频 + 5 音频，支持视频参考；
        // 图+视频+音频合计 ≤20（maxRefTotal 提交前拦截）；提示词 ≤15000 字。成本 3.5 元/次，售价 ×2 口径 7 元/次。
        "lec-ld-qn-2-5": { up: "lec-ld-qn-2-5", nova: true, lec: true, noRes: true, out: "video", unit: "call", rate: 3.5, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "16:9", res: ["720p"], resDef: "720p", dures: [4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30], modes: ["reference"], maxImg: 10, maxVid: 5, maxAud: 5, maxRefTotal: 20, maxPrompt: 15000, sellByRes: { "720p": 7 } },
        // Wan 3.0 W 1055（TY 渠道）：480p/720p/1080p 三档（下发 resolution）、5–30 秒步长 1；最多 10 图 + 5 视频 + 5 音频，支持视频参考；
        // 图+视频+音频合计 ≤20（maxRefTotal 提交前拦截）；提示词 ≤10000 字。成本 480p/720p 3 元、1080p 4 元，售价 ×2 口径 6/6/8 元。
        "lec-ty-wan-3-0-w-1055": { up: "lec-ty-wan-3-0-w-1055", nova: true, lec: true, out: "video", unit: "call", rate: 3, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "16:9", res: ["480p","720p","1080p"], resDef: "720p", dures: [5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30], modes: ["reference"], maxImg: 10, maxVid: 5, maxAud: 5, maxRefTotal: 20, maxPrompt: 10000, sellByRes: { "480p": 6, "720p": 6, "1080p": 8 } },
        // HappyWan（MVD 渠道）：按次计费、720p/1080p 双档同价（上游单档成本 2.5 元/次），售价 ×2 口径 5 元/次；
        // 时长 2–45 秒步长 1（时长与参考素材不加价）；画幅七档含 auto（默认 16:9）；
        // 最多 50 图 + 10 段视频（合计 ≤45 秒）+ 10 段音频（每段 2–45 秒），图+视频+音频合计 ≤70（maxRefTotal 提交前拦截不扣费）；
        // 支持纯文本提示词（min_reference_images 0，不强制参考图）；提示词 ≤20000 字。
        "lec-mvd-happywan": { up: "lec-mvd-happywan", nova: true, lec: true, out: "video", unit: "call", rate: 2.5, ratio: ["auto","16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "16:9", res: ["720p","1080p"], resDef: "720p", dures: [2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], modes: ["reference"], maxImg: 50, maxVid: 10, maxAud: 10, maxRefTotal: 70, maxPrompt: 20000, sellByRes: { "720p": 5, "1080p": 5 } },
        // ===== 2026-11-26 lecapi 渠道两款新增（照模型卡抄，货号=上游公开模型ID，逐字一致）=====
        // MAGI-2（Sand.ai）：按次计费且时长不改价。货号名沿用 lec-mf-magi-2（焕影等客户端已在用，不对外改名）；
        // 2026-11-27 上游模型卡更新：真实 model ID 改为 lec-am-magi-2（MF 渠道下架，up 未同步时上游报
        // "model is unpublished"），分辨率收敛为 1080p 单一档（resolution_prices 仅 1080p=3.5），
        // 时长 4~25 秒，画幅默认 21:9，素材上限 ≤10 图 + ≤5 视频 + ≤5 音频、合计 ≤50。
        // 携带视频或音频必须搭配至少 1 张参考图的组合约束沿旧卡保留（refNeedImg/maxRefTotal 提交前拦截不扣费）。
        // 内置售价 = 1080p 单档 6 元/次（沿用旧 1080p 档价，上游成本 3.5 元/次，毛利仍在；站长「模型定价」可覆盖）。
        "lec-mf-magi-2": { up: "lec-am-magi-2", nova: true, lec: true, out: "video", unit: "call", rate: 3.5, ratio: ["21:9","16:9","4:3","1:1","3:4","9:16"], ratioDef: "21:9", res: ["1080p"], resDef: "1080p", dures: [4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25], modes: ["reference"], maxImg: 10, maxAud: 5, maxVid: 5, refNeedImg: true, maxRefTotal: 50, sellByRes: { "1080p": 6 } },
        // Seedance 2.0 Fast（VG 渠道）：按次计费、固定 720p（模型卡参数表无 resolution 字段，
        // noRes 不下发）；画幅六档含 21:9；≤9 图 + ≤3 音频、不支持参考视频。
        // 时长：模型卡标 4~15 秒，上游实测拒 4 秒（「视频时长低于模型规格限制」，2026-11-26），
        // 按实际口径收敛为 5~15 秒。内置售价 = 上游 1.3 元/次 × 2 = 2.6 元/次。
        "lec-vg-seedance-2-0-fast-cc": { up: "lec-vg-seedance-2-0-fast-cc", nova: true, lec: true, noRes: true, out: "video", unit: "call", rate: 1.3, ratio: ["16:9","9:16","21:9","4:3","1:1","3:4"], ratioDef: "16:9", res: ["720p"], resDef: "720p", dures: [5,6,7,8,9,10,11,12,13,14,15], modes: ["reference"], maxImg: 9, maxAud: 3, noRefV: true, sellByRes: { "720p": 2.6 } },
        // AM 快速版 / MD 900：本次接入未附模型卡，规格沿用 Seedance 2.0 同族基线
        // （720p 固定、5~15 秒、≤9 图 + ≤3 音频、不支持参考视频、画幅六档含 21:9），
        // 上游细节有出入时以实测/卡片修正。按次计费，内置售价 = 上游成本 × 2（1.3→2.6、1.2→2.4）。
        "lec-am-seedance-2-0-fast-dola": { up: "lec-am-seedance-2-0-fast-dola", nova: true, lec: true, noRes: true, out: "video", unit: "call", rate: 1.3, ratio: ["16:9","9:16","21:9","4:3","1:1","3:4"], ratioDef: "16:9", res: ["720p"], resDef: "720p", dures: [5,6,7,8,9,10,11,12,13,14,15], modes: ["reference"], maxImg: 9, maxAud: 3, noRefV: true, sellByRes: { "720p": 2.6 } },
        // 2026-11-27 晚：上游 MD 渠道回滚——2.5 版撤册，2.0 版编号 lec-md-seedance-2-0-900-720p 重新在册，up 随之切回
        //（货号名与 ¥2.4 售价不变，客户端零改动）。规格沿用旧卡（720p、5~15 秒、≤9 图+≤3 音频）；
        // 上游实付以账单为准，若高于 1.2 元/条请站长在「模型定价」覆盖。
        "lec-md-seedance-2-0-900-720p": { up: "lec-md-seedance-2-0-900-720p", nova: true, lec: true, noRes: true, out: "video", unit: "call", rate: 1.2, ratio: ["16:9","9:16","21:9","4:3","1:1","3:4"], ratioDef: "16:9", res: ["720p"], resDef: "720p", dures: [5,6,7,8,9,10,11,12,13,14,15], modes: ["reference"], maxImg: 9, maxAud: 3, noRefV: true, sellByRes: { "720p": 2.4 } },
        // ===== genvi（AI工作台）第三视频站点（2026年12月接入，站点共享密钥 GENVI_VIDEO_KEY）=====
        // gv:true 走该站自有异步协议：提交 POST {base}/videos/submit（体 {model,prompt,params:{duration,sd:{resolution,ratio,images,audios}}}）
        // 返回 {id,status:running}；查询 GET {base}/videos/tasks/{id}，状态 done=成功、url=成片直链。
        // 上游按该站点数计费（本货号 300 点/次），点价站点未公布——rate 按 100点=1元 通用口径折 3 元/次，仅记账口径，不参与会员扣费。
        // 规格照该站模型卡（站长二次确认）：SD-2.5 架构固定 720p、5~45 秒整数、画幅 16:9/9:16/1:1（站内默认 16:9）、
        // 最多 50 图 + 10 音频、无参考视频（noRefV 站内丢弃）；首尾帧字段本渠道不单独透传，素材统一走 reference 图组口径。
        // 售价站长拍板沿用站内 HappyWan 现价 5 元/次（一口价内置表锁定，管理员「模型定价」可覆盖）。
        "gv-happywan-720": { up: "47-Happywan-超720-300积分", nova: true, gv: true, out: "video", unit: "call", rate: 3, ratio: ["16:9","9:16","1:1"], ratioDef: "16:9", res: ["720p"], resDef: "720p", dures: [5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], modes: ["reference"], maxImg: 50, maxAud: 10, noRefV: true, sellByRes: { "720p": 5 } },
        // genvi 其余三款 Happywan（2026年12月站长加接）：口径同超720（按次一口价、rate 为 100点=1元 记账口径不参与扣费）。
        // 480p：5~45 秒，300 点/次；原生720p：5~45 秒，520 点/次（文档头图误写 300 以模型名 520 为准）。
        "gv-happywan-480": { up: "47-Happywan-480p-300积分", nova: true, gv: true, out: "video", unit: "call", rate: 3, ratio: ["16:9","9:16","1:1"], ratioDef: "16:9", res: ["480p"], resDef: "480p", dures: [5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], modes: ["reference"], maxImg: 50, maxAud: 10, noRefV: true, sellByRes: { "480p": 5 } },
        "gv-happywan-n720": { up: "47-Happywan-原生720p-520积分", nova: true, gv: true, out: "video", unit: "call", rate: 5.2, ratio: ["16:9","9:16","1:1"], ratioDef: "16:9", res: ["720p"], resDef: "720p", dures: [5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], modes: ["reference"], maxImg: 50, maxAud: 10, noRefV: true, sellByRes: { "720p": 9 } },
        // 1.0：固定 720p、最长 20 秒；该参数结构不同款——duration 必须嵌在 params.sd 内（gvDurSd 标记），
        // 在售清单名 Happywan-720-260积分（文档页另印 20s-130积分 旧名，以清单为准）。
        "gv-happywan-10": { up: "Happywan-720-260积分", nova: true, gv: true, gvDurSd: true, out: "video", unit: "call", rate: 2.6, ratio: ["16:9","9:16","1:1"], ratioDef: "16:9", res: ["720p"], resDef: "720p", dures: [5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20], modes: ["reference"], maxImg: 50, maxAud: 10, noRefV: true, sellByRes: { "720p": 4 } },
        // genvi 生图（2026年12月站长加接）：gpt-image-2.6 走该站与视频同款的 /videos/submit 通道（params.sd 形态、无时长参数）。
        // 该站点无公开接口文档——比例/清晰度取值照站内生图家族惯例猜接（比例五档、清晰度 1K/2K），若上游报参数错按报错实词改表即可；
        // rate 0 = 上游积分价站外不可得（记账口径留空），needFixed 强制站长在「模型定价」设好每张一口价后才放行，防止漏定价零扣费。
        "gv-gptimage26": { up: "gpt-image-2.6", nova: true, gv: true, out: "image", unit: "call", rate: 0, ratio: ["1:1","16:9","9:16","4:3","3:4"], ratioDef: "1:1", res: ["1K","2K"], resDef: "1K", maxImg: 16, needFixed: true },
        // ===== HY（幻境工厂）第四视频站点（2026年12月站长接入，站点共享密钥 HY_VIDEO_KEY）=====
        // hy:true 走该站自有异步协议：提交 POST {base}/v1/video/generations
        // （体 {model,prompt,duration(字符串秒),aspect_ratio,resolution,reference_images/audios/videos:[{url}]}，
        // 提示词需显式 @imageN/@audioN 编号引用——网关按素材顺序自动补挂在提示词尾部，会员侧无感知）；
        // 轮询 GET {base}/v1/video/generations/{id}，成功态 SUCCESS、成片 data.result_url、失败 FAILURE(data.fail_reason)。
        // 两款 HappyWan 均 5~45 秒、50 图 + 10 音、不支持视频参考（noRefV 站内丢弃）；画幅卡未列，照站内 HappyWan 惯例六档。
        // 上游单价站长给定 3.5 元/条（rate），售价未定（base 0 + needFixed 守卫）。
        "hy-happywan-480": { up: "Happywan-480-3.5", hy: true, nova: true, out: "video", unit: "call", rate: 3.5, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "16:9", hyRes: "480P", dures: [5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], maxImg: 50, maxAud: 10, noRefV: true, needFixed: true },
        "hy-happywan-720": { up: "Happywan-chao720-3.5", hy: true, nova: true, out: "video", unit: "call", rate: 3.5, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "16:9", hyRes: "720P", dures: [5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], maxImg: 50, maxAud: 10, noRefV: true, needFixed: true },
        // HY 原生 720p（2026年12月站长加接）：按次 4 元（rate），售价成本×2 一口价 8 元每条（needFixed 未定价拒单）；
        // 上游货号取公开定价表 4 元档 Happywan-4.0——全表 4 元档仅此一号，带 720 分辨率标的均为其他价位档。
        // 素材上限 50 图 + 10 音（模型卡口径）、无视频参考（noRefV）；5~45 秒、画幅照同渠道六档。
        "hy-happywan-n720": { up: "Happywan-4.0", hy: true, nova: true, out: "video", unit: "call", rate: 4, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "16:9", hyRes: "720P", dures: [5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], maxImg: 50, maxAud: 10, noRefV: true, needFixed: true },
        // ===== A创作（fanai.ljvideo.cn）第五视频站点（2026年12月站长接入，站点共享密钥 FC_VIDEO_KEY + 内置公用钥匙）=====
        // fc:true 走该站自有异步协议：提交 POST {base}/videos/generations（请求头 X-API-Key + Idempotency-Key；
        // 体 {model,variant,resolution(VIDEO_前缀),prompt,aspect_ratio,duration(数字秒),media:[{role,type,url}]}，
        // 素材必须是公网直链——role 枚举 reference_image/reference_audio（本站 Base64 转存段已统一成直链）；
        // 轮询 GET {base}/videos/generations/{id}（信封 {code,message,data}，状态与成片字段做防御性解析）。
        // 报价接口实测：480P 3.5 积分/次、720P 5 积分/次（rate 为上游积分口径）；两款均 5~45 秒、
        // 50 图 + 10 音、不支持视频参考（noRefV 站内丢弃）与首尾帧（上游拒绝）；画幅按模型卡六档。
        // 售价未定（base 0 + needFixed 守卫，站长在「模型定价」设好一口价后才放行）。
        "fc-happywan-480": { up: "model-391156574416556714", fc: true, nova: true, out: "video", unit: "call", rate: 3.5, fcVar: "480P", ratio: ["16:9","9:16","21:9","4:3","1:1","3:4"], ratioDef: "16:9", dures: [5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], maxImg: 50, maxAud: 10, noRefV: true, needFixed: true },
        "fc-happywan-720": { up: "model-391156574416556714", fc: true, nova: true, out: "video", unit: "call", rate: 5, fcVar: "720P", ratio: ["16:9","9:16","21:9","4:3","1:1","3:4"], ratioDef: "16:9", dures: [5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], maxImg: 50, maxAud: 10, noRefV: true, needFixed: true },
        // lecapi AP 渠道 HappyWan（2026年12月站长接入）：成本 2.5/4/7.7 三档，售价成本×2；
        // 上游参考视频加收（0.09/0.14/0.22 元/秒）无法在按次一口价里转嫁（与 MVD 款同口径，由毛利吸收）；
        // 上游近期实测平均耗时约 1.5 小时、成功率五成——结算走 nova 超时兜底（24 小时内不退款），提示用户耐心等成片。
        "lec-ap-happywan": { up: "lec-ap-happywan", nova: true, lec: true, out: "video", unit: "call", rate: 2.5, ratio: ["auto","16:9","9:16","4:3","3:4","1:1","21:9"], ratioDef: "16:9", res: ["480p","720p","1080p"], resDef: "720p", dures: [4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], modes: ["reference"], maxImg: 50, maxVid: 10, maxAud: 10, sellByRes: { "480p": 5, "720p": 8, "1080p": 15.4 } },
        // 59 渠道 HappyWan M2：480p 可拉到 45 秒、720p 上限 40 秒，用 duresByRes 分档收敛（2026年12月新增机制）。
        "lec-59-happywan-m2": { up: "lec-59-happywan-m2", nova: true, lec: true, out: "video", unit: "call", rate: 3, ratio: ["adaptive","21:9","16:9","4:3","1:1","3:4","9:16"], ratioDef: "16:9", res: ["480p","720p"], resDef: "720p", dures: [3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], duresByRes: { "480p": [3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], "720p": [3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40] }, modes: ["reference"], maxImg: 50, maxVid: 10, maxAud: 10, maxPrompt: 18000, sellByRes: { "480p": 6, "720p": 7 } },
        // HappyWan（MW 渠道）：按次计费，两档同价（成本 2.2，售价成本×2）；480p 与 720p（缺省）均 2–40 秒
        // （2026年12月站长核实上游时长上限 40 秒，720p 原按 20 秒收敛已放开、duresByRes 移除）；
        // 画幅 6 档固定（无 auto/adaptive）；仅图片参考（≤50 张、素材总量 ≤50），不支持视频参考（noRefV 站内丢弃）与音频参考（noAud 提交前 400 拦截不扣费）；提示词 ≤20000 字。
        "lec-mw-happywan": { up: "lec-mw-happywan", nova: true, lec: true, out: "video", unit: "call", rate: 2.2, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9"], ratioDef: "16:9", res: ["480p","720p"], resDef: "720p", dures: [2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40], modes: ["reference"], maxImg: 50, maxRefTotal: 50, noRefV: true, noAud: true, maxPrompt: 20000, sellByRes: { "480p": 4.4, "720p": 4.4 } },
        // HappyWan HH 特惠（AM 渠道，2026年12月站长接入）：上游 ID 即 lec-am-happywan-hh，按次固定计费、平时两档同价 3 元/次
        // （卡上 price_per_request 不分清晰度）；4–45 秒整数、时长不影响价格；画幅 6 档固定（无 auto/adaptive）、缺省 480p+16:9+5 秒；
        // ≤50 图/≤10 视频/≤10 音频、素材合计 ≤70、提示词 ≤15000 字，参考视频时长约束（总时长 ≤ 生成时长）由上游校验兜底。
        // 含参考视频时上游实付翻倍（480p 6 元 / 720p 9 元、多段只翻一次）——一口价下该场景的差价靠平时毛利对冲（2026年12月站长定价时已知悉）。
        // 卡上 first_frame/last_frame 首尾帧模式本站同渠道协议暂不透传（与 lec-mvd-happywan 同口径），仅接 reference 模式。
        // 售价以站长后台一口价为准（needFixed 守卫未定价拒调用），cost rate 为对账口径。
        "lec-am-happywan-hh": { up: "lec-am-happywan-hh", nova: true, lec: true, out: "video", unit: "call", rate: 3, ratio: ["16:9","9:16","3:4","4:3","1:1","21:9"], ratioDef: "16:9", res: ["480p","720p"], resDef: "480p", dures: [4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], modes: ["reference"], maxImg: 50, maxVid: 10, maxAud: 10, maxRefTotal: 70, maxPrompt: 15000, needFixed: true },
        // HappyWan（MF 渠道，2026年12月站长接入）：上游 ID 即 lec-mf-happywan，按次分档成本 480p ¥3 / 720p ¥5 / 1080p ¥8.5；
        // 4–45 秒整数、时长不影响价格；画幅 7 档含 adaptive、缺省 720p+16:9+5 秒；≤50 图/≤10 视频/≤10 音频、素材合计 ≤70、
        // 提示词 ≤10000 字；视频/音频单段 2–45 秒、累计 ≤45 秒由上游校验兜底。
        // 携带参考视频时上游另按 ceil(参考视频总秒数)×每秒加价加收（480p +0.1 / 720p +0.144 / 1080p +0.3 元/秒，
        // 最坏成本 480p 7.5 / 720p 11.48 / 1080p 22 元）——内置分档售价 6/10/17（成本×2）下重度参考视频场景靠平时毛利对冲。
        // 卡上 first_frame/last_frame 首尾帧模式本站同渠道协议暂不透传（与 lec-mvd-happywan 同口径），仅接 reference 模式。
        "lec-mf-happywan": { up: "lec-mf-happywan", nova: true, lec: true, out: "video", unit: "call", rate: 3, ratio: ["16:9","9:16","4:3","3:4","1:1","21:9","adaptive"], ratioDef: "16:9", res: ["480p","720p","1080p"], resDef: "720p", dures: [4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], modes: ["reference"], maxImg: 50, maxVid: 10, maxAud: 10, maxRefTotal: 70, maxPrompt: 10000, sellByRes: { "480p": 6, "720p": 10, "1080p": 17 } },
        // HappyWan 4.5 Prime（VP 渠道，2026年12月站长接入）：上游 ID 即 lec-vp-happywan-4-5-prime（模型卡逐字一致），
        // 走 lecapi 平铺协议 POST /v1/videos（Bearer LEC_VIDEO_KEY），任务号加 lcv- 前缀，查询/对账同族通用链路。
        // 按次分档成本 480p ¥3 / 720p ¥4 / 1080p ¥5（模型卡公开价目表，时长 4–45 秒不改价）；
        // 画幅七档含 auto（缺省 16:9）、清晰度三档（缺省 720p）、时长 4–45 秒步长 1（上游默认 4 秒；
        // 站内按次口径未传时长时发最大 45 秒，同价更划算）；≤50 图/≤10 视频/≤10 音频、素材合计 ≤70
        // （maxRefTotal 提交前拦截不扣费）；单素材 ≤20MiB 与格式约束由上游校验兜底。
        // 卡上参数表无首尾帧字段，仅接 reference 模式（与 lec-mvd-happywan/lec-mf-happywan 同口径）。
        // 内置分档售价 = 成本×2（6/8/10 元/次，站长可在「模型定价」一口价覆盖）。
        "lec-vp-happywan-4-5-prime": { up: "lec-vp-happywan-4-5-prime", nova: true, lec: true, out: "video", unit: "call", rate: 3, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9","auto"], ratioDef: "16:9", res: ["480p","720p","1080p"], resDef: "720p", dures: [4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], modes: ["reference"], maxImg: 50, maxVid: 10, maxAud: 10, maxRefTotal: 70, sellByRes: { "480p": 6, "720p": 8, "1080p": 10 } },
        // HappyWan 4.5 Prime（HAYA 渠道，2026年12月22日站长接入）：上游 ID 即 lec-haya-happywan-4-5-prime（模型卡逐字一致），
        // 走 lecapi 平铺协议 POST /v1/videos（Bearer LEC_VIDEO_KEY），任务号加 lcv- 前缀，查询/对账同族通用链路。
        // 按次分档成本 480p ¥3 / 720p ¥3.5 / 1080p ¥4（模型卡公开价目表，时长 2–45 秒不改价）；
        // 画幅七档含 adaptive（卡上注明 adaptive 需搭配参考视频；缺省 16:9）、清晰度三档（缺省 720p）、
        // 时长 2–45 秒步长 1（上游默认 5 秒；站内按次口径未传时长时发最大 45 秒，同价更划算）；
        // ≤50 图/≤10 视频/≤10 音频、素材合计 ≤70（maxRefTotal 提交前拦截不扣费）；提示词 ≤25000 字；
        // 单素材 ≤20MiB 与格式约束由上游校验兜底。卡上 first_frame/last_frame 首尾帧模式与普通参考素材互斥，
        // 本站同渠道协议暂不透传（与 lec-vp/lec-mvd/lec-mf 同口径），仅接 reference 模式。
        // 内置分档售价 = 成本×2（6/7/8 元/次，站长可在「模型定价」一口价覆盖）。
        "lec-haya-happywan-4-5-prime": { up: "lec-haya-happywan-4-5-prime", nova: true, lec: true, out: "video", unit: "call", rate: 3, ratio: ["16:9","9:16","1:1","21:9","4:3","3:4","adaptive"], ratioDef: "16:9", res: ["480p","720p","1080p"], resDef: "720p", dures: [2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45], modes: ["reference"], maxImg: 50, maxVid: 10, maxAud: 10, maxRefTotal: 70, maxPrompt: 25000, sellByRes: { "480p": 6, "720p": 7, "1080p": 8 } },
        // ===== 慧心（ailingg.store）第六视频站点（2026年12月20日站长接入，站点共享密钥 HX_VIDEO_KEY + 内置公用钥匙）=====
        // hx:true 走该站自有异步协议：提交 POST {base}/video/generations（Bearer 慧心钥匙；
        // 体 {model_id,prompt,size,seconds(整数秒),resolution,count:1,reference_images/audios/videos:[公网直链字符串数组]}，
        // 素材只收公网直链——本站 Base64 转存段已统一成直链；无首尾帧（上游 support_frame_start_end=false，
        // 图片一律按 reference_images 下发）；提交响应信封 {code,message,data:{task_id,status:0}}；
        // 轮询 GET {base}/tasks/{id}，状态为数字：0 等待/3 处理中/4 已提交=仍在生成、1 成功（成片 data.video_url 优先、
        // 其次 data.result）、2 失败（data.error）。任务号加 hx- 前缀，查询/对账走本站通用链路。
        // 上游按条计费 19 积分/条（720P，平台定价接口实测；multiply_by_count——本站固定 count=1 单条下发；
        // 含参考视频时上游实付翻倍 double_billing_with_video_ref——一口价下该场景差价靠平时毛利对冲，
        // 与 lec-ap-happywan/lec-am-happywan-hh 同口径）。积分兑元比例平台未公布，
        // rate 记 19 积分/条（仅对账记账口径，不参与会员扣费）；售价未定（base 0 + needFixed 守卫，
        // 站长在「模型定价」设好每条一口价后才放行）。
        // 规格照模型卡与平台能力配置实测：仅 720P 一档、4–30 秒整数（上游默认 4 秒；站内按次口径未传时长时
        // 发最大 30 秒，同价更划算）、画幅 6 档缺省 16:9、≤10 图 + ≤5 音频 + ≤5 视频参考（超限提交前拦截不扣费）。
        "hx-seedance-2-6-cl": { up: "105", hx: true, nova: true, out: "video", unit: "call", rate: 19, ratio: ["9:16","16:9","4:3","3:4","1:1","21:9"], ratioDef: "16:9", res: ["720P"], resDef: "720P", dures: [4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30], modes: ["reference"], maxImg: 10, maxVid: 5, maxAud: 5, needFixed: true },
        // 火山视频超分四货号（MF 渠道，2026年12月站长接入）：上游同一引擎（up 均为 lec-mf-video-upscale），按「算法档×帧率」拆货号，
        // tierOpts/fpsOpts 单值白名单锁档——算法档与帧率由货号决定，客户端传别的档直接 400 不扣费；res 只开 1080p/2k/4k（站长拍板收窄）。
        // durNoSend：上游无 duration 字段，成片时长=源视频时长；站内预扣按客户端传 duration×每秒售价（缺省 5 秒），结算同表锁定。
        // 成本见列表 CATALOG 注释（元/秒），sellByRes=成本×2 取整到万分位；vidOnly 带图拒绝、minVid 缺源视频拦截、noAud 提交前 400。
        "lec-mf-ups-f30": { up: "lec-mf-video-upscale", nova: true, lec: true, out: "video", unit: "second", rate: 0.0104, upsell: true, durNoSend: true, vidOnly: true, minVid: 1, maxVid: 1, noAud: true, tierOpts: ["fast"], tierDef: "fast", fpsOpts: [30], fpsDef: 30, res: ["1080p","2k","4k"], resDef: "1080p", sellByRes: { "1080p": 0.0208, "2k": 0.0416, "4k": 0.083 } },
        "lec-mf-ups-f60": { up: "lec-mf-video-upscale", nova: true, lec: true, out: "video", unit: "second", rate: 0.0208, upsell: true, durNoSend: true, vidOnly: true, minVid: 1, maxVid: 1, noAud: true, tierOpts: ["fast"], tierDef: "fast", fpsOpts: [60], fpsDef: 60, res: ["1080p","2k","4k"], resDef: "1080p", sellByRes: { "1080p": 0.0416, "2k": 0.083, "4k": 0.166 } },
        "lec-mf-ups-s30": { up: "lec-mf-video-upscale", nova: true, lec: true, out: "video", unit: "second", rate: 0.0362, upsell: true, durNoSend: true, vidOnly: true, minVid: 1, maxVid: 1, noAud: true, tierOpts: ["standard"], tierDef: "standard", fpsOpts: [30], fpsDef: 30, res: ["1080p","2k","4k"], resDef: "1080p", sellByRes: { "1080p": 0.0724, "2k": 0.1446, "4k": 0.289 } },
        "lec-mf-ups-s60": { up: "lec-mf-video-upscale", nova: true, lec: true, out: "video", unit: "second", rate: 0.0723, upsell: true, durNoSend: true, vidOnly: true, minVid: 1, maxVid: 1, noAud: true, tierOpts: ["standard"], tierDef: "standard", fpsOpts: [60], fpsDef: 60, res: ["1080p","2k","4k"], resDef: "1080p", sellByRes: { "1080p": 0.1446, "2k": 0.289, "4k": 0.578 } },
        // GM 3.1 Flash（又名 NB 2，NB Pro 的高速版，全能直连）：走平铺协议 /v1/images/generations
        // （api:"images"），清晰度字段名是 size（0.5K~4K 缺省 2K）、比例十五档含 1:4/1:8 极端比例；
        // 参考图最多 14 张、单张 ≤10MB（maxB64 按 Base64 载荷换算拦 10MB）；thinking_level 两档
        // （minimal/high，中转认 fast/deep 别名）。无 quality 档。上游单价未公开（rate 0.065 仅为
        // 模型卡示例估价），needFixed 强制站长在「生图分档售价表」设好一口价后才放行。
        "omni-gm31-flash": { up: "gm-3.1-flash-image", out: "image", unit: "call", rate: 0.065, ratio: ["1:1","2:3","3:2","3:4","4:3","4:5","5:4","9:16","16:9","21:9","auto","1:4","4:1","1:8","8:1"], res: ["0.5K","1K","2K","4K"], maxImg: 14, ratio_key: "aspect_ratio", resDef: "2K", needFixed: true, api: "images", maxB64: 13400000 },
        // GM NB 2.1（香蕉 2.1，2026年12月站长加接，旧 ID gemini-nano-banana-2.1-image）：走平铺协议 /v1/images/generations
        // （api:"images"），清晰度字段名是 size（1K/2K/4K 缺省 1K，模型卡口径）、比例十三档含 1:4/4:1/8:1 超宽幅；
        // 参考图最多 14 张、单张 ≤10MB（maxB64 按 Base64 载荷换算拦 10MB）。上游确切单价未公开
        // （rate 0.0712 沿用同款旧 ID 接入时核实值，模型卡金额仅为格式演示），needFixed 强制站长设好一口价后才放行。
        "omni-nb21": { up: "gm-nb-2.1-image", out: "image", unit: "call", rate: 0.0712, ratio: ["1:1","2:3","3:2","3:4","4:3","4:5","5:4","9:16","16:9","21:9","1:4","4:1","8:1"], res: ["1K","2K","4K"], resDef: "1K", maxImg: 14, ratio_key: "aspect_ratio", needFixed: true, api: "images", maxB64: 13400000 },
        // MJ 生图（2026年12月站长加接，模型 ID mj-img、旧 ID mj_imagine）：走平铺协议 /v1/images/generations
        // （api:"images"）。bot_type 双引擎必填（MJ 写实 / Niji 动漫，缺省显式发 MID_JOURNEY 保证扣费档=出图引擎）；
        // 卡上没有清晰度参数（noRes 不发 size）、没有 thinking_level（noThink）；比例十档缺省 1:1；
        // 只支持 text-to-image 与 multi-reference 两模式——单张参考图按「文生图垫图」处理，pf2 内按 mj 标记覆写 mode；
        // 参考图 ≤4 张（垫图与融合同上限）。质量档 0.25~2 缺省显式发 1（Niji 7/8 不生效、上游忽略）；
        // output_format 仅 png/jpeg（缺省走上游 jpeg）。上游确切单价未公开（rate 0.065 仅模型卡示例估价，
        // 且引擎/质量档实付有差，待实际对账校准），needFixed 强制站长设好一口价后才放行。
        "omni-mj-img": { up: "mj-img", mj: true, out: "image", unit: "call", rate: 0.065, ratio: ["1:1","16:9","9:16","4:3","3:4","3:2","2:3","4:5","5:4","21:9"], maxImg: 4, ratio_key: "aspect_ratio", needFixed: true, api: "images", maxB64: 13400000, noRes: true, noThink: true, bots: ["MID_JOURNEY","NIJI_JOURNEY"], botDef: "MID_JOURNEY", qualities: ["0.25","0.5","1","2"], qDef: "1", fmts: ["png","jpeg"] },
        // GM 3 Pro（香蕉高清版）：同平铺协议 POST /v1/images/generations。比例 11 档（无 1:4/8:1 系列）、
        // 清晰度 1K/2K/4K 缺省 1K（模型卡口径）；无 thinking_level 参数（noThink 拦住不透传）。
        // 参考图同 14 张、单张 ≤10MB。上游单价未公开（rate 0.065 仅为模型卡示例估价），
        // needFixed 强制站长在「生图分档售价表」设好一口价后才放行。
        "omni-gm3-pro": { up: "gm-3-pro-image", out: "image", unit: "call", rate: 0.065, ratio: ["1:1","2:3","3:2","3:4","4:3","4:5","5:4","9:16","16:9","21:9","auto"], res: ["1K","2K","4K"], maxImg: 14, ratio_key: "aspect_ratio", resDef: "1K", needFixed: true, api: "images", maxB64: 13400000, noThink: true },
        // Nano Banana 3（TY 渠道，2026年12月站长加接，上游 ID 即站内货号）：lecapi 同族平铺协议 api:"images"，
        // 清晰度字段名是 resolution（res_key）、画幅 7 档缺省 1:1、清晰度四档缺省 1K（模型卡口径）；
        // 参考图 ≤14 张（卡标只收公网直链，本站转存段兼容客户端上传后按口径传直链；单张拦 10MB 沿用同族 maxB64 口径）。
        // response_format 不上送——卡标缺省 url，与本站「返回图片直链」契约一致。
        // 模型卡成本 1K/2K 0.1、4K 0.12、8K 0.3 元每张（rate 0 仅作记账口径）；售价成本×2 挂系统设置
        // 「生图分档售价表」（low|1k/2k=0.2、low|4k=0.24、low|8k=0.6，键小写口径与本模型无质量档一致），
        // needFixed 分档表命中即放行；环境漏配表时拒单而非零扣费。
        "lec-ty-nano-banana-3": { up: "lec-ty-nano-banana-3", nova: true, lec: true, api: "images", out: "image", unit: "call", rate: 0, ratio: ["1:1","16:9","9:16","4:3","3:4","3:2","2:3"], ratio_key: "aspect_ratio", res: ["1K","2K","4K","8K"], res_key: "resolution", resDef: "1K", maxImg: 14, maxB64: 13400000, needFixed: true },
        // Midjourney 8.2（MW 渠道，2026年12月站长接入，上游 ID 即站内货号）：lecapi 同族平铺协议 api:"images"，任务轮询同族通用链路。
        // 卡标固定 1K PNG 出图、无清晰度参数（noRes 不发 size/resolution；resDef 仅作 sellByRes 与查价兜底键）、
        // 画幅 5 档缺省 1:1、prompt ≤8000 字；垫图 ≤5 张（卡标只收公网直链，本站转存段兼容，单张拦 10MB 同族口径）。
        // 全套结构化风格参数（iw/sref/sw/oref/ow/negative_prompt/stylize/chaos/weird/seed/exp/raw/tile/draft）
        // 由 mwx 声明、在提交构造器 mwx 校验块透传（越界 400，卡标别名 no/s/c/w/style 兼容收）。
        // response_format 不上送——卡标缺省 url，与本站「返回图片直链」契约一致。
        // 上游固定单价实付 0.2 元/次（rate 记账口径），内置售价 0.3 = 实付×1.5（站内现行口径），sellByRes 同表锁定一口价，
        // 后台「模型定价」固定价可覆盖。
        "lec-mw-midjourney-8-2": { up: "lec-mw-midjourney-8-2", nova: true, lec: true, api: "images", out: "image", unit: "call", rate: 0.2, ratio: ["1:1","16:9","9:16","4:3","3:4"], ratio_key: "aspect_ratio", ratioDef: "1:1", noRes: true, resDef: "1K", maxImg: 5, maxB64: 13400000, mwx: true, sellByRes: { "1k": 0.3 } },
        // Image 2.6 Flare（KR 渠道）：平铺生图协议，清晰度字段名 resolution（res_key），画幅 7 档缺省 1:1、清晰度两档缺省 2K；
        // 垫图 ≤16（卡标只收公网 https 直链，本站转存产出直链、客户端上传兼容）。krw：上游白名单严格，裁掉卡标未声明的通用字段（见构造器 krw 块）。
        // 上游实付两档均 0.02 元/次，售价 = 实付×1.5 两档均 0.03/张（sellByRes 同表锁定，后台「模型定价」固定价可覆盖）。
        "lec-kr-image-2-6-flare": { up: "lec-kr-image-2-6-flare", nova: true, lec: true, api: "images", out: "image", unit: "call", rate: 0.02, ratio: ["1:1","16:9","9:16","4:3","3:4","3:2","2:3"], ratio_key: "aspect_ratio", ratioDef: "1:1", res: ["2K","4K"], res_key: "resolution", resDef: "2K", maxImg: 16, maxB64: 13400000, krw: true, sellByRes: { "2k": 0.03, "4k": 0.03 } },
        // MU Video 全能视频（2026-11-17 上架；旧 ID muse-video 在提交入口做别名归一）。
        // 新协议 /v1/media/generate，六种模式：文生 / 首帧(1图) / 首尾帧(2图) / 参考生(≤9图，>4图仅10秒)
        // / 导演(按剧情分镜，≤6图，时长仅 10/20/30/60，按上限预扣、实付结算多退) / 续写(1段源视频≤10秒，
        // 成片补满20秒，画幅分辨率跟随源视频、时长不下发)。3:2/2:3 仅文生/参考生且仅10秒。
        // 720P，数量 1~50（按数量成倍预扣）。原生同步生成音频；mute_voice 可让人物不出声保留环境音。
        // 上游按渠道弹性计费（按次/按秒因渠道而异）未公开单价（rate 0），needFixed 强制站长
        // 在「模型定价」设好每秒售价（sell_per_sec，或按次一口价）后才放行；结算按上游实付 1:1 多退少补。
        // MiniMax H3 全能视频（2026-11-17 上架）。新协议 /v1/media/generate，四种模式：
        // 文生（禁参考图）/ 首帧 / 首尾帧（首尾帧模式比例由输入图决定、不下发 aspect_ratio）/
        // 多模态参考（≤9图 + ≤3参考视频 + ≤3参考音频，音频必须搭配图或视频、不能单独用）。
        // 2K 超清或 768P 省钱档；4~15 秒任意整数（缺省按 5 秒档，与预扣同口径）；数量 1~50 成倍计价。
        // 参考视频合计时长按输入秒并入计费（申报 video_total_duration_sec，实扣按上游探测真实秒数）。
        // 上游按渠道弹性计费（按秒/按次因渠道而异）未公开单价（rate 0），needFixed 强制站长
        // 在「模型定价」设好每秒售价后才放行；结算按上游实付 1:1 多退少补。
        // SEEDANCE 2.0 官方直连双渠道（2026-11-19 站长接入；LMV/TPR 两渠道上游模型同为 seedance-2-0-official，
        // 渠道成本：LMV 0.103 元/秒、TPR 0.110 元/秒（mini/480p 档，4秒合计 0.413/0.438，渠道截图口径），
        // 实扣按上游回传实付 1:1 透传，rate 0 仅作无实付时的兜底口径）。
        // 新协议 /v1/media/generate 六模式：文生 / 首帧 / 首尾帧（尾帧用 end_image_url，传两张图自动拆）/
        // 参考生（≤9图+≤3视频+≤3音频，参考视频秒数并入计费）/ 视频延续（1段源视频，时长=新增秒数）/
        // 视频编辑（片内物体换成参考图，≤3视频+≤9图+≤3音频）。档位 标准/fast/mini（fast/mini 仅 480p/720p，
        // 标准档才有 1080p/4k）；清晰度 480p~4k；4~15 秒；数量 1~50 成倍计价；return_last_frame 可选回传末帧。
        // 上游按档位/渠道弹性计价未公开全档单价（rate 0），needFixed 强制站长在「模型定价」设好每秒售价后才放行。
        "omni-seedance20-lmv": { up: "seedance-2-0-official", out: "video", unit: "second", rate: 0, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9","adaptive"], res: ["480p","720p","1080p","4k"], dures: [4,5,6,7,8,9,10,11,12,13,14,15], dDef: 4, modes: ["text-to-video","first-frame","first-last","reference","edit","extend"], maxImg: 9, maxVid: 3, maxAud: 3, vidByMode: { "reference": 3, "edit": 3 }, audModes: ["reference","edit","extend"], quality: ["标准","fast","mini"], qDef: "mini", resByQ: { "标准": ["480p","720p","1080p","4k"], fast: ["480p","720p"], mini: ["480p","720p"] }, extDur: true, endFrame: true, rlf: true, api: "media", needFixed: true, maxCount: 50 },
        "omni-seedance20-tpr": { up: "seedance-2-0-official", out: "video", unit: "second", rate: 0, ratio: ["16:9","9:16","1:1","4:3","3:4","21:9","adaptive"], res: ["480p","720p","1080p","4k"], dures: [4,5,6,7,8,9,10,11,12,13,14,15], dDef: 4, modes: ["text-to-video","first-frame","first-last","reference","edit","extend"], maxImg: 9, maxVid: 3, maxAud: 3, vidByMode: { "reference": 3, "edit": 3 }, audModes: ["reference","edit","extend"], quality: ["标准","fast","mini"], qDef: "mini", resByQ: { "标准": ["480p","720p","1080p","4k"], fast: ["480p","720p"], mini: ["480p","720p"] }, extDur: true, endFrame: true, rlf: true, api: "media", needFixed: true, maxCount: 50 },
        // 阿里云视频超分（全能渠道 yf，media 新协议）：对已有视频固定 2 倍放大（最高 4K），非生成式。params 合同只有 url+bitrate 两字段（vidUrl：mp0 重建只发这两项，
        // 图/音频带即拒、源视频恰好 1 段公网 http(s) URL ≤1GB、短边≥360px 总像素≤3584000 由上游校验）；bitrate 1~20 Mbps 站内白名单、缺省不下发走上游默认 10。
        // 上游要求 prompt 非空但不使用：客户端不传时站内自动垫 "video upscale"。按秒计费、上游未公开单价（rate 0 占位、base 0），
        // 售价以站长「模型定价」每秒售价为准（未定价拒调用），结算按上游实付 1:1 多退少补。
        "aliyun-video-superres": { up: "aliyun-video-superres", out: "video", unit: "second", api: "media", needFixed: true, rate: 0, vidUrl: true, maxVid: 1, modes: ["reference"] },
      };
    // ===== 自定义模型叠加（管理后台「模型管理」custom_models 表，2026年12月20日接入）=====
    // enabled 记录合并进下单校验表 CATALOG 与模型元数据 OMNI_META，完全复用现有六条视频渠道协议
    // （omni=YF 全能默认协议；lec/gv/hy/fc/hx 各自带渠道选择器旗标，走对应提交分支与任务号前缀）。
    // 内置货号优先：slug 撞内置时跳过。未配售价 → needFixed，被现有「尚未定价」守卫拦截，不会零扣费。
    // 素材上限 0 = 不支持该类素材（提交前拦截不扣费，见通用素材守卫）；视频参考不支持时 noRefV 站内丢弃。
    try {
      var __cmAll = $app.findRecordsByFilter("custom_models", "", "-created", 200, 0) || [];
      for (var __cmI = 0; __cmI < __cmAll.length; __cmI++) {
        try {
          var __cmR = __cmAll[__cmI];
          if (__cmR.get("enabled") === false) continue;
          var __cmSlug = String(__cmR.get("slug") || "").trim().toLowerCase();
          if (!__cmSlug) continue;
          if (Object.prototype.hasOwnProperty.call(CATALOG, __cmSlug)) continue;
          if (Object.prototype.hasOwnProperty.call(OMNI_META, __cmSlug)) continue;
          var __cmCh = String(__cmR.get("channel") || "");
          var __cmUp = String(__cmR.get("up_model") || "").trim();
          if (!__cmUp) continue;
          var __cmUnit = String(__cmR.get("unit") || "") === "second" ? "second" : "call";
          var __cmRes = []; var __cmRatio = []; var __cmDures = [];
          try { var __t1 = JSON.parse(String(__cmR.get("res_options") || "[]")); if (Array.isArray(__t1)) __cmRes = __t1.map(function (x) { return String(x); }).filter(Boolean); } catch (_) {}
          try { var __t2 = JSON.parse(String(__cmR.get("ratio_options") || "[]")); if (Array.isArray(__t2)) __cmRatio = __t2.map(function (x) { return String(x); }).filter(Boolean); } catch (_) {}
          try {
            var __t3 = JSON.parse(String(__cmR.get("dures") || "[]"));
            if (Array.isArray(__t3)) for (var __d3 = 0; __d3 < __t3.length; __d3++) { var __n3 = parseInt(String(__t3[__d3]), 10); if (!isNaN(__n3) && __n3 >= 1 && __n3 <= 300) __cmDures.push(__n3); }
          } catch (_) {}
          if (!__cmRes.length) __cmRes = ["720p"];
          if (!__cmRatio.length) __cmRatio = ["16:9", "9:16", "1:1"];
          if (!__cmDures.length) __cmDures = [5];
          __cmDures.sort(function (a, b) { return a - b; });
          var __cmResDef = String(__cmR.get("res_def") || "").trim();
          var __cmResOk = false;
          for (var __r4 = 0; __r4 < __cmRes.length; __r4++) if (String(__cmRes[__r4]).toLowerCase() === __cmResDef.toLowerCase()) { __cmResDef = String(__cmRes[__r4]); __cmResOk = true; break; }
          if (!__cmResOk) __cmResDef = String(__cmRes[0]);
          var __cmRatioDef = String(__cmR.get("ratio_def") || "").trim();
          var __cmRatioOk = false;
          for (var __r5 = 0; __r5 < __cmRatio.length; __r5++) if (String(__cmRatio[__r5]).toLowerCase() === __cmRatioDef.toLowerCase()) { __cmRatioDef = String(__cmRatio[__r5]); __cmRatioOk = true; break; }
          if (!__cmRatioOk) __cmRatioDef = String(__cmRatio[0]);
          // 售价表：{档位: 元} 只收正数；按秒货号档位价 = 元/秒（calculatedBase 乘时长）。
          // sellByRes 键统一小写（calculatedBase 按小写分辨率匹配），res/resDef 保留原样下发上游。
          var __cmPR = {};
          try {
            var __pj = JSON.parse(String(__cmR.get("prices") || "{}"));
            if (__pj && typeof __pj === "object")
              for (var __pk in __pj) { var __pv = Number(__pj[__pk]); if (!isNaN(__pv) && __pv > 0) __cmPR[String(__pk).toLowerCase()] = Math.round(__pv * 100) / 100; }
          } catch (_) {}
          var __cmSBR = {};
          var __cmMinP = 0;
          for (var __r6 = 0; __r6 < __cmRes.length; __r6++) {
            var __rk6 = String(__cmRes[__r6]).toLowerCase();
            var __p6 = Number(__cmPR[__rk6]) || 0;
            if (__p6 > 0) {
              __cmSBR[__rk6] = __p6;
              if (!__cmMinP || __p6 < __cmMinP) __cmMinP = __p6;
            }
          }
          var __cmMaxImg = Math.round(Number(__cmR.get("max_img"))); if (isNaN(__cmMaxImg)) __cmMaxImg = 10; if (__cmMaxImg < 0) __cmMaxImg = 0;
          var __cmMaxAud = Math.round(Number(__cmR.get("max_aud"))); if (isNaN(__cmMaxAud)) __cmMaxAud = 5; if (__cmMaxAud < 0) __cmMaxAud = 0;
          var __cmMaxVid = Math.round(Number(__cmR.get("max_vid"))); if (isNaN(__cmMaxVid)) __cmMaxVid = 0; if (__cmMaxVid < 0) __cmMaxVid = 0;
          var __cmMRT = Math.max(0, Math.round(Number(__cmR.get("max_ref_total")) || 0));
          var __cmMP = Math.max(0, Math.round(Number(__cmR.get("max_prompt")) || 0));
          var __cmRate = Math.max(0, Number(__cmR.get("rate_cost")) || 0);
          var __cmEm = { up: __cmUp, out: "video", unit: __cmUnit, rate: __cmRate, ratio: __cmRatio, ratioDef: __cmRatioDef, res: __cmRes, resDef: __cmResDef, dures: __cmDures, modes: ["reference"] };
          if (__cmCh === "lec") { __cmEm.nova = true; __cmEm.lec = true; }
          else if (__cmCh === "gv") { __cmEm.nova = true; __cmEm.gv = true; }
          else if (__cmCh === "hy") { __cmEm.nova = true; __cmEm.hy = true; }
          else if (__cmCh === "fc") { __cmEm.nova = true; __cmEm.fc = true; }
          else if (__cmCh === "hx") { __cmEm.nova = true; __cmEm.hx = true; }
          if (__cmMaxImg > 0) __cmEm.maxImg = __cmMaxImg;
          if (__cmMaxAud > 0) __cmEm.maxAud = __cmMaxAud;
          if (__cmMaxVid > 0) __cmEm.maxVid = __cmMaxVid;
          else __cmEm.noRefV = true;
          if (__cmMRT > 0) __cmEm.maxRefTotal = __cmMRT;
          if (__cmMP > 0) __cmEm.maxPrompt = __cmMP;
          if (Object.keys(__cmSBR).length) __cmEm.sellByRes = __cmSBR;
          else __cmEm.needFixed = true;
          CATALOG[__cmSlug] = { kind: "video", base: __cmMinP };
          OMNI_META[__cmSlug] = __cmEm;
        } catch (_) {}
      }
    } catch (_) {}
    var PARAMS = {
      "f-dev-lora": {
        scalar: [],
        media: [],
      },
      "f-dev": {
        scalar: [],
        media: [],
      },
      "gpt-image-1-5-image-to-image-official-stable": {
        scalar: [
          {
            name: "size",
            type: "string",
            enum: ["1024*1024", "1024*1536", "1536*1024"],
            def: "1024*1024",
            required: true,
          },
          {
            name: "quality",
            type: "string",
            enum: ["low", "medium", "high"],
            def: "medium",
            required: true,
          },
          {
            name: "background",
            type: "string",
            enum: ["auto", "transparent", "opaque"],
            def: "auto",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "gpt-image-1-5-text-to-image-official-stable": {
        scalar: [
          {
            name: "size",
            type: "string",
            enum: ["1024*1024", "1024*1536", "1536*1024"],
            def: "1024*1024",
            required: true,
          },
          {
            name: "quality",
            type: "string",
            enum: ["low", "medium", "high"],
            def: "medium",
            required: true,
          },
        ],
        media: [],
      },
      "gpt-image-2": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["1k", "2k", "4k"],
            def: "2k",
          },
          {
            name: "quality",
            type: "string",
            enum: ["low", "medium", "high"],
            def: "medium",
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"],
            def: "3:4",
          },
        ],
        media: [],
      },
      "nano-banana-edit-channel-low-price": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: [
              "empty",
              "auto",
              "1:1",
              "16:9",
              "9:16",
              "4:3",
              "3:4",
              "3:2",
              "2:3",
              "5:4",
              "4:5",
              "21:9",
            ],
            def: "auto",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "nano-banana-text-to-image-channel-low-price": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "5:4", "4:5", "21:9"],
            def: "3:4",
            required: true,
          },
        ],
        media: [],
      },
      "nano-banana2-gemini31flash-lite-image-to-image-channel-low-price": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: [
              "1:1",
              "16:9",
              "9:16",
              "4:3",
              "3:4",
              "3:2",
              "2:3",
              "5:4",
              "4:5",
              "21:9",
              "1:4",
              "4:1",
              "1:8",
              "8:1",
            ],
            def: "9:16",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "nano-banana2-gemini31flash-lite-text-to-image-channel-low-price": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: [
              "1:1",
              "16:9",
              "9:16",
              "4:3",
              "3:4",
              "3:2",
              "2:3",
              "5:4",
              "4:5",
              "21:9",
              "1:4",
              "4:1",
              "1:8",
              "8:1",
            ],
            def: "9:16",
            required: false,
          },
        ],
        media: [],
      },
      "grok-image-image-to-image-channel-low-price": {
        scalar: [
          {
            name: "model",
            type: "string",
            enum: ["g-3", "g-4", "g-4.1", "g-4.2"],
            def: "g-4.2",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "grok-image-text-to-image-channel-low-price": {
        scalar: [
          {
            name: "model",
            type: "string",
            enum: ["g-3", "g-4", "g-4.1", "g-4.2"],
            def: "g-4.2",
            required: true,
          },
        ],
        media: [],
      },
      "gpt-image-2-0-text-to-image-channel-low-price": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: [
              "empty", "3:2", "1:1", "2:3", "5:4", "4:5", "16:9", "9:16",
              "21:9", "3:4", "4:3", "9:21", "1:2", "2:1", "1:3", "3:1",
            ],
            def: "empty",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["1k", "2k", "4k"],
            def: "1k",
            required: false,
          },
        ],
        media: [],
      },
      "gpt-image-2-5-sunburst-text-to-image-economy": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "3:2", "2:3", "5:4", "4:5", "16:9", "9:16", "21:9", "3:4", "4:3", "9:21", "1:2", "2:1", "1:3", "3:1"],
            def: "16:9",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["1k", "2k", "4k"],
            def: "1k",
            required: false,
          },
        ],
        media: [],
      },
      "gpt-image-2-5-sunburst-image-to-image-economy": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "3:2", "2:3", "5:4", "4:5", "16:9", "9:16", "21:9", "3:4", "4:3", "9:21", "1:2", "2:1", "1:3", "3:1"],
            def: "16:9",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["1k", "2k", "4k"],
            def: "1k",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "gpt-image-2-5-flare-text-to-image-economy": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "3:2", "2:3", "5:4", "4:5", "16:9", "9:16", "21:9", "3:4", "4:3", "9:21", "1:2", "2:1", "1:3", "3:1"],
            def: "16:9",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["1k", "2k", "4k"],
            def: "1k",
            required: false,
          },
        ],
        media: [],
      },
      "gpt-image-2-5-flare-image-to-image-economy": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "3:2", "2:3", "5:4", "4:5", "16:9", "9:16", "21:9", "3:4", "4:3", "9:21", "1:2", "2:1", "1:3", "3:1"],
            def: "16:9",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["1k", "2k", "4k"],
            def: "1k",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "hypir-ultra": {
        scalar: [
          {
            name: "shortEdgeSize",
            type: "number",
            def: -1,
            required: false,
          },
          {
            name: "longEdgeSize",
            type: "number",
            def: -1,
            required: false,
          },
          {
            name: "textureLevel",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6", "7"],
            def: "3",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "qwen-image-2-0-image-edit": {
        scalar: [
          {
            name: "imageNum",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6"],
            def: "1",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "qwen-image-2-0-text-to-image": {
        scalar: [
          {
            name: "size",
            type: "string",
            enum: [
              "1024*1024",
              "1536*1536",
              "768*1152",
              "1024*1536",
              "1152*768",
              "1536*1024",
              "960*1280",
              "1080*1440",
              "1280*960",
              "1440*1080",
              "720*1280",
              "1080*1920",
              "1280*720",
              "1920*1080",
              "1344*576",
              "2048*872",
            ],
            def: "1024*1024",
            required: false,
          },
          {
            name: "imageNum",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6"],
            def: "1",
            required: false,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [],
      },
      "wan-2-5-preview-image-to-image": {
        scalar: [
          {
            name: "size",
            type: "string",
            enum: [
              "1280*1280",
              "1024*1024",
              "800*1200",
              "1200*800",
              "960*1280",
              "1280*960",
              "720*1280",
              "1280*720",
              "1344*576",
            ],
            def: "1280*1280",
            required: false,
          },
          {
            name: "n",
            type: "number",
            def: 1,
            required: true,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "wan-2-5-preview-text-to-image": {
        scalar: [
          {
            name: "size",
            type: "string",
            enum: ["1280*1280", "1104*1472", "1472*1104", "960*1696", "1696*960"],
            def: "1280*1280",
            required: true,
          },
          {
            name: "n",
            type: "number",
            def: 1,
            required: false,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [],
      },
      "seedream-v4-image-to-image": {
        scalar: [
          {
            name: "width",
            type: "number",
            def: 2048,
            required: false,
          },
          {
            name: "height",
            type: "number",
            def: 2048,
            required: false,
          },
          {
            name: "sequentialImageGeneration",
            type: "string",
            enum: ["disabled", "auto"],
            def: "disabled",
            required: false,
          },
          {
            name: "maxImages",
            type: "number",
            def: 1,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "seedream-v4-text-to-image": {
        scalar: [
          {
            name: "width",
            type: "number",
            def: 2048,
            required: false,
          },
          {
            name: "height",
            type: "number",
            def: 2048,
            required: false,
          },
          {
            name: "sequentialImageGeneration",
            type: "string",
            enum: ["disabled", "auto"],
            def: "disabled",
            required: false,
          },
          {
            name: "maxImages",
            type: "number",
            def: 1,
            required: false,
          },
        ],
        media: [],
      },
      "xai-grok-imagine-image-edit-official-stable": {
        scalar: [],
        media: [
          {
            name: "image",
            multiple: false,
            required: true,
          },
        ],
      },
      "xai-grok-imagine-image-text-to-image-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["2:1", "20:9", "16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16", "9:20", "1:2"],
            def: "1:1",
            required: false,
          },
          {
            name: "outputFormat",
            type: "string",
            enum: ["jpeg", "png"],
            def: "jpeg",
            required: true,
          },
        ],
        media: [],
      },
      "bytedance-jimeng-4-6-image-to-image": {
        scalar: [
          {
            name: "scale",
            type: "number",
            def: 50,
            required: false,
          },
          {
            name: "forceSingle",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "minRatio",
            type: "number",
            def: 0.333333,
            required: false,
          },
          {
            name: "maxRatio",
            type: "number",
            def: 3,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "bytedance-jimeng-4-6-text-to-image": {
        scalar: [
          {
            name: "scale",
            type: "number",
            def: 50,
            required: false,
          },
          {
            name: "forceSingle",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "minRatio",
            type: "number",
            def: 0.333333,
            required: false,
          },
          {
            name: "maxRatio",
            type: "number",
            def: 3,
            required: false,
          },
        ],
        media: [],
      },
      "qwen-image-3-0-text-to-image": {
        scalar: [
          {
            name: "imageNum",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6"],
            def: "1",
            required: false,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "promptExtendMode",
            type: "string",
            enum: ["direct", "agent"],
            def: "direct",
            required: false,
          },
        ],
        media: [],
      },
      "wan-2-7-image-edit": {
        scalar: [
          {
            name: "width",
            type: "number",
            def: 1024,
            required: false,
          },
          {
            name: "height",
            type: "number",
            def: 1024,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "wan-2-7-text-to-image": {
        scalar: [
          {
            name: "width",
            type: "number",
            def: 1024,
            required: false,
          },
          {
            name: "height",
            type: "number",
            def: 1024,
            required: false,
          },
          {
            name: "thinkingMode",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [],
      },
      "nano-banana-edit-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: [
              "empty",
              "auto",
              "1:1",
              "16:9",
              "9:16",
              "4:3",
              "3:4",
              "3:2",
              "2:3",
              "5:4",
              "4:5",
              "21:9",
            ],
            def: "auto",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "nano-banana-text-to-image-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "5:4", "4:5", "21:9"],
            def: "3:4",
            required: true,
          },
        ],
        media: [],
      },
      "seedream-v4-5-image-to-image": {
        scalar: [
          {
            name: "width",
            type: "number",
            def: 2048,
            required: false,
          },
          {
            name: "height",
            type: "number",
            def: 2048,
            required: false,
          },
          {
            name: "sequentialImageGeneration",
            type: "string",
            enum: ["disabled", "auto"],
            def: "disabled",
            required: false,
          },
          {
            name: "maxImages",
            type: "number",
            def: 1,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "seedream-v4-5-text-to-image": {
        scalar: [
          {
            name: "width",
            type: "number",
            def: 2048,
            required: false,
          },
          {
            name: "height",
            type: "number",
            def: 2048,
            required: false,
          },
          {
            name: "sequentialImageGeneration",
            type: "string",
            enum: ["disabled", "auto"],
            def: "disabled",
            required: false,
          },
          {
            name: "maxImages",
            type: "number",
            def: 1,
            required: false,
          },
        ],
        media: [],
      },
      "nano-banana2-gemini31flash-lite-image-to-image-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: [
              "auto",
              "1:1",
              "16:9",
              "9:16",
              "4:3",
              "3:4",
              "3:2",
              "2:3",
              "5:4",
              "4:5",
              "21:9",
              "4:1",
              "1:4",
              "8:1",
              "1:8",
            ],
            def: "auto",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "nano-banana2-gemini31flash-lite-text-to-image-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: [
              "1:1",
              "16:9",
              "9:16",
              "4:3",
              "3:4",
              "3:2",
              "2:3",
              "5:4",
              "4:5",
              "21:9",
              "4:1",
              "1:4",
              "8:1",
              "1:8",
            ],
            def: "1:1",
            required: false,
          },
        ],
        media: [],
      },
      "seedream-v5-lite-image-to-image": {
        scalar: [
          {
            name: "width",
            type: "number",
            def: 2048,
            required: false,
          },
          {
            name: "height",
            type: "number",
            def: 2048,
            required: false,
          },
          {
            name: "sequentialImageGeneration",
            type: "string",
            enum: ["disabled", "auto"],
            def: "disabled",
            required: false,
          },
          {
            name: "maxImages",
            type: "number",
            def: 1,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "seedream-v5-lite-text-to-image": {
        scalar: [
          {
            name: "width",
            type: "number",
            def: 2048,
            required: false,
          },
          {
            name: "height",
            type: "number",
            def: 2048,
            required: false,
          },
          {
            name: "sequentialImageGeneration",
            type: "string",
            enum: ["disabled", "auto"],
            def: "disabled",
            required: false,
          },
          {
            name: "maxImages",
            type: "number",
            def: 1,
            required: false,
          },
          {
            name: "toolsType",
            type: "string",
            enum: ["web_search"],
            def: "web_search",
            required: false,
          },
        ],
        media: [],
      },
      "seedream-v5-pro-image-to-image": {
        scalar: [
          {
            name: "width",
            type: "number",
            def: 1024,
            required: false,
          },
          {
            name: "height",
            type: "number",
            def: 1024,
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["empty", "1k", "2k"],
            def: "2k",
            required: false,
          },
          {
            name: "outputFormat",
            type: "string",
            enum: ["jpeg", "png"],
            def: "jpeg",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "seedream-v5-pro-text-to-image": {
        scalar: [
          {
            name: "width",
            type: "number",
            def: 1024,
            required: false,
          },
          {
            name: "height",
            type: "number",
            def: 1024,
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["empty", "1k", "2k"],
            def: "2k",
            required: false,
          },
          {
            name: "outputFormat",
            type: "string",
            enum: ["jpeg", "png"],
            def: "jpeg",
            required: false,
          },
        ],
        media: [],
      },
      "dola-seedream-5-0-pro-image-to-image": {
        scalar: [
          {
            name: "width",
            type: "number",
            def: 1024,
            required: false,
          },
          {
            name: "height",
            type: "number",
            def: 1024,
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["empty", "1k", "2k"],
            def: "2k",
            required: false,
          },
          {
            name: "outputFormat",
            type: "string",
            enum: ["jpeg", "png"],
            def: "jpeg",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "dola-seedream-5-0-pro-text-to-image": {
        scalar: [
          {
            name: "width",
            type: "number",
            def: 1024,
            required: false,
          },
          {
            name: "height",
            type: "number",
            def: 1024,
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["empty", "1k", "2k"],
            def: "2k",
            required: false,
          },
          {
            name: "outputFormat",
            type: "string",
            enum: ["jpeg", "png"],
            def: "jpeg",
            required: false,
          },
        ],
        media: [],
      },
      "qwen-image-2-0-pro-image-edit": {
        scalar: [
          {
            name: "imageNum",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6"],
            def: "1",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "qwen-image-2-0-pro-text-to-image": {
        scalar: [
          {
            name: "size",
            type: "string",
            enum: [
              "1024*1024",
              "1536*1536",
              "768*1152",
              "1024*1536",
              "1152*768",
              "1536*1024",
              "960*1280",
              "1080*1440",
              "1280*960",
              "1440*1080",
              "720*1280",
              "1080*1920",
              "1280*720",
              "1920*1080",
              "1344*576",
              "2048*872",
            ],
            def: "1024*1024",
            required: false,
          },
          {
            name: "imageNum",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6"],
            def: "1",
            required: false,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [],
      },
      "luma-uni-1-text-to-image": {
        scalar: [
          {
            name: "style",
            type: "string",
            enum: ["auto", "manga"],
            def: "auto",
            required: false,
          },
          {
            name: "webSearch",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [],
      },
      "qwen-image-3-0-image-edit": {
        scalar: [
          {
            name: "imageNum",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6"],
            def: "1",
            required: false,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "promptExtendMode",
            type: "string",
            enum: ["direct", "agent"],
            def: "direct",
            required: false,
          },
          {
            name: "seed",
            type: "number",
            def: 0,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "luma-uni-1-image-edit": {
        scalar: [
          {
            name: "style",
            type: "string",
            enum: ["auto", "manga"],
            def: "auto",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "xai-rhart-imagine-image-quality-text-to-image-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"],
            def: "1:1",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["1k", "2k"],
            def: "1k",
            required: true,
          },
          {
            name: "numImages",
            type: "string",
            enum: ["1", "2", "3", "4"],
            def: "1",
            required: true,
          },
          {
            name: "outputFormat",
            type: "string",
            enum: ["jpeg", "png", "webp"],
            def: "jpeg",
            required: false,
          },
        ],
        media: [],
      },
      "nano-banana-pro-edit-channel-low-price": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: [
              "empty",
              "1:1",
              "16:9",
              "9:16",
              "4:3",
              "3:4",
              "3:2",
              "2:3",
              "5:4",
              "4:5",
              "21:9",
            ],
            def: "empty",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["1k", "2k", "4k"],
            def: "1k",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "xai-rhart-imagine-image-quality-edit-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"],
            def: "auto",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["1k", "2k"],
            def: "1k",
            required: true,
          },
          {
            name: "numImages",
            type: "string",
            enum: ["1", "2", "3", "4"],
            def: "1",
            required: true,
          },
          {
            name: "outputFormat",
            type: "string",
            enum: ["jpeg", "png", "webp"],
            def: "jpeg",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "wan-2-7-image-edit-pro": {
        scalar: [
          {
            name: "width",
            type: "number",
            def: 1024,
            required: false,
          },
          {
            name: "height",
            type: "number",
            def: 1024,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "wan-2-7-text-to-image-pro": {
        scalar: [
          {
            name: "width",
            type: "number",
            def: 1024,
            required: false,
          },
          {
            name: "height",
            type: "number",
            def: 1024,
            required: false,
          },
          {
            name: "thinkingMode",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [],
      },
      "nano-banana2-gemini31flash-image-to-image-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: [
              "empty",
              "1:1",
              "16:9",
              "9:16",
              "4:3",
              "3:4",
              "3:2",
              "2:3",
              "5:4",
              "4:5",
              "21:9",
              "1:4",
              "4:1",
              "1:8",
              "8:1",
            ],
            def: "empty",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["1k", "2k", "4k"],
            def: "1k",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "nano-banana2-gemini31flash-text-to-image-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: [
              "1:1",
              "16:9",
              "9:16",
              "4:3",
              "3:4",
              "3:2",
              "2:3",
              "5:4",
              "4:5",
              "21:9",
              "1:4",
              "4:1",
              "1:8",
              "8:1",
            ],
            def: "21:9",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["1k", "2k", "4k"],
            def: "1k",
            required: true,
          },
        ],
        media: [],
      },
      "midjourney-text-to-image-niji6": {
        scalar: [
          {
            name: "chaos",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "quality",
            type: "string",
            enum: ["0.5", "1", "2"],
            def: "1",
            required: false,
          },
          {
            name: "stylize",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "weird",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "raw",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "iw",
            type: "number",
            def: 1,
            required: false,
          },
          {
            name: "cw",
            type: "number",
            def: 100,
            required: false,
          },
          {
            name: "sw",
            type: "number",
            def: 100,
            required: false,
          },
          {
            name: "sv",
            type: "number",
            def: 4,
            required: false,
          },
          {
            name: "stop",
            type: "number",
            def: 100,
            required: false,
          },
          {
            name: "tile",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "4:3", "3:2", "16:9", "3:4", "2:3", "9:16"],
            def: "1:1",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: false,
          },
          {
            name: "cref",
            multiple: false,
            required: false,
          },
          {
            name: "sref",
            multiple: false,
            required: false,
          },
        ],
      },
      "midjourney-text-to-image-niji7": {
        scalar: [
          {
            name: "chaos",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "stylize",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "weird",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "raw",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "iw",
            type: "number",
            def: 1,
            required: false,
          },
          {
            name: "sw",
            type: "number",
            def: 100,
            required: false,
          },
          {
            name: "sv",
            type: "number",
            def: 4,
            required: false,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "4:3", "3:2", "16:9", "3:4", "2:3", "9:16"],
            def: "1:1",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: false,
          },
          {
            name: "sref",
            multiple: false,
            required: false,
          },
        ],
      },
      "midjourney-text-to-image-v6": {
        scalar: [
          {
            name: "chaos",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "quality",
            type: "string",
            enum: ["0.5", "1", "2"],
            def: "1",
            required: false,
          },
          {
            name: "stylize",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "weird",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "raw",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "iw",
            type: "number",
            def: 1,
            required: false,
          },
          {
            name: "cw",
            type: "number",
            def: 100,
            required: false,
          },
          {
            name: "sw",
            type: "number",
            def: 100,
            required: false,
          },
          {
            name: "sv",
            type: "number",
            def: 4,
            required: false,
          },
          {
            name: "stop",
            type: "number",
            def: 100,
            required: false,
          },
          {
            name: "tile",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "4:3", "3:2", "16:9", "3:4", "2:3", "9:16"],
            def: "1:1",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: false,
          },
          {
            name: "cref",
            multiple: false,
            required: false,
          },
          {
            name: "sref",
            multiple: false,
            required: false,
          },
        ],
      },
      "midjourney-text-to-image-v61": {
        scalar: [
          {
            name: "chaos",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "quality",
            type: "string",
            enum: ["0.5", "1", "2"],
            def: "1",
            required: false,
          },
          {
            name: "stylize",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "weird",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "raw",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "iw",
            type: "number",
            def: 1,
            required: false,
          },
          {
            name: "cw",
            type: "number",
            def: 100,
            required: false,
          },
          {
            name: "sw",
            type: "number",
            def: 100,
            required: false,
          },
          {
            name: "sv",
            type: "number",
            def: 4,
            required: false,
          },
          {
            name: "stop",
            type: "number",
            def: 100,
            required: false,
          },
          {
            name: "tile",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: false,
          },
          {
            name: "cref",
            multiple: false,
            required: false,
          },
          {
            name: "sref",
            multiple: false,
            required: false,
          },
        ],
      },
      "midjourney-text-to-image-v7": {
        scalar: [
          {
            name: "chaos",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "quality",
            type: "string",
            enum: ["1", "2", "4"],
            def: "1",
            required: false,
          },
          {
            name: "stylize",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "weird",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "raw",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "iw",
            type: "number",
            def: 1,
            required: false,
          },
          {
            name: "sw",
            type: "number",
            def: 100,
            required: false,
          },
          {
            name: "sv",
            type: "number",
            def: 4,
            required: false,
          },
          {
            name: "ow",
            type: "number",
            def: 100,
            required: false,
          },
          {
            name: "tile",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: false,
          },
          {
            name: "sref",
            multiple: false,
            required: false,
          },
          {
            name: "oref",
            multiple: false,
            required: false,
          },
        ],
      },
      "midjourney-text-to-image-v8-1": {
        scalar: [
          {
            name: "chaos",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "quality",
            type: "string",
            enum: ["1", "4"],
            def: "1",
            required: false,
          },
          {
            name: "stylize",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "raw",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "iw",
            type: "number",
            def: 1,
            required: false,
          },
          {
            name: "sw",
            type: "number",
            def: 100,
            required: false,
          },
          {
            name: "sv",
            type: "number",
            def: 6,
            required: false,
          },
          {
            name: "hd",
            type: "bool",
            def: false,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: false,
          },
          {
            name: "sref",
            multiple: false,
            required: false,
          },
        ],
      },
      "midjourney-text-to-image-v8-2-preview": {
        scalar: [
          {
            name: "chaos",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "quality",
            type: "string",
            enum: ["1", "4"],
            def: "1",
            required: false,
          },
          {
            name: "stylize",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "raw",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "iw",
            type: "number",
            def: 1,
            required: false,
          },
          {
            name: "sw",
            type: "number",
            def: 100,
            required: false,
          },
          {
            name: "sv",
            type: "number",
            def: 6,
            required: false,
          },
          {
            name: "hd",
            type: "bool",
            def: false,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: false,
          },
          {
            name: "sref",
            multiple: false,
            required: false,
          },
        ],
      },
      "luma-uni-1-image-to-image": {
        scalar: [
          {
            name: "style",
            type: "string",
            enum: ["auto", "manga"],
            def: "auto",
            required: false,
          },
          {
            name: "webSearch",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "imageRef",
            multiple: true,
            required: false,
          },
        ],
      },
      "higgsfield-soul-image-to-image": {
        scalar: [
          {
            name: "size",
            type: "string",
            enum: [
              "960*1696",
              "1088*1632",
              "1152*1536",
              "1152*2048",
              "1536*1536",
              "1536*1152",
              "1536*2048",
              "1344*2016",
              "1632*1088",
              "1696*960",
              "2016*1344",
              "2048*1152",
              "2048*1536",
            ],
            def: "1152*2048",
            required: true,
          },
          {
            name: "style",
            type: "string",
            enum: [
              "Creatures",
              "Medieval",
              "Spotlight",
              "Giant People",
              "Red balloon",
              "green editorial",
              "Subway",
              "Library",
              "Realistic",
              "DigitalCam",
              "Grillz Selfie",
              "Bleached Brows",
              "Sitting on the Street",
              "Crossing the street",
              "Angel Wings",
              "Duplicate",
              "Quiet luxury",
              "Fireproof",
              "Elevator Mirror",
              "360 cam",
              "Glitch",
              "FashionShow",
              "PixeletedFace",
              "Sunbathing",
              "Paper Face",
              "90s Grain",
              "Geominimal",
              "Foggy Morning",
              "Overexposed",
              "Sunset beach",
              "Giant Accessory",
              "RingSelfie",
              "Street view",
              "90's Editorial",
              "Rhyme & blues",
              "2000s Cam",
              "CCTV",
              "0.5 Outfit",
              "Amalfi Summer",
              "Bimbocore",
              "0.5 Selfie",
              "Sand",
              "Vintage PhotoBooth",
              "afterparty cam",
              "Babydoll MakeUp",
              "Through The Glass",
              "Gallery",
              "Eating Food",
              "Swords Hill",
              "Office beach",
              "Help It's Too Big",
              "Japandi",
              "iPhone",
              "Gorpcore",
              "Indie sleaze",
              "Fairycore",
              "Tumblr",
              "Avant-garde",
              "HairClips",
              "birthday mess",
              "Clouded Dream",
              "Y2K Posters",
              "tokyo drift",
              "Object Makeup",
              "Graffiti",
              "Sunburnt",
              "hallway noir",
              "2000s Fashion",
              "Night Beach",
              "Movie",
              "Long legs",
              '7"',
              "General",
              "Nail Check",
              "Coquette core",
              "Mixed Media",
              "Selfcare",
              "Grunge",
              "Double take",
              "505room",
              "Flight mode",
              "Escalator",
              "burgundy suit",
              "Fisheye",
              "Shoe Check",
              "Rainy Day",
              "Mt. Fuji",
              "Sea breeze",
              "Invertethereal",
              "Y2K",
              "Tokyo Streetstyle",
              "chrome exit",
              "Night rider",
              "Artwork",
              "Glazed doll skin makeup",
              "mount view",
              "2049",
              "blackout fit",
              "Bike mafia",
              "static glow",
              "Nicotine glow",
              "brick shade",
              "dmv",
              "Fish-eye twin",
              "It's french",
              "cocktail",
            ],
            def: "Realistic",
            required: false,
          },
          {
            name: "strength",
            type: "number",
            def: 1,
            required: false,
          },
          {
            name: "quality",
            type: "string",
            enum: ["medium", "high"],
            def: "medium",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "qwen-image-3-0-pro-image-edit": {
        scalar: [
          {
            name: "imageNum",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6"],
            def: "1",
            required: false,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "promptExtendMode",
            type: "string",
            enum: ["direct", "agent"],
            def: "direct",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "qwen-image-3-0-pro-text-to-image": {
        scalar: [
          {
            name: "imageNum",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6"],
            def: "1",
            required: false,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "promptExtendMode",
            type: "string",
            enum: ["direct", "agent"],
            def: "direct",
            required: false,
          },
        ],
        media: [],
      },
      "topazlabs-image-upscale-cgi": {
        scalar: [
          {
            name: "scale",
            type: "string",
            enum: ["2x", "4x", "6x"],
            def: "2x",
            required: true,
          },
          {
            name: "subjectDetection",
            type: "string",
            enum: ["All", "Foreground", "Background"],
            def: "All",
            required: false,
          },
          {
            name: "faceEnhancement",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "faceEnhancementCreativity",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "faceEnhancementStrength",
            type: "number",
            def: 0.8,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "topazlabs-image-upscale-high-fidelity-v2": {
        scalar: [
          {
            name: "scale",
            type: "string",
            enum: ["2x", "4x", "6x"],
            def: "2x",
            required: true,
          },
          {
            name: "subjectDetection",
            type: "string",
            enum: ["All", "Foreground", "Background"],
            def: "All",
            required: false,
          },
          {
            name: "faceEnhancement",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "faceEnhancementCreativity",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "faceEnhancementStrength",
            type: "number",
            def: 0.8,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "topazlabs-image-upscale-low-resolution-v2": {
        scalar: [
          {
            name: "scale",
            type: "string",
            enum: ["2x", "4x", "6x"],
            def: "2x",
            required: true,
          },
          {
            name: "subjectDetection",
            type: "string",
            enum: ["All", "Foreground", "Background"],
            def: "All",
            required: false,
          },
          {
            name: "faceEnhancement",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "faceEnhancementCreativity",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "faceEnhancementStrength",
            type: "number",
            def: 0.8,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "topazlabs-image-upscale-standard-v2": {
        scalar: [
          {
            name: "scale",
            type: "string",
            enum: ["2x", "4x", "6x"],
            def: "2x",
            required: true,
          },
          {
            name: "subjectDetection",
            type: "string",
            enum: ["All", "Foreground", "Background"],
            def: "All",
            required: false,
          },
          {
            name: "faceEnhancement",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "faceEnhancementCreativity",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "faceEnhancementStrength",
            type: "number",
            def: 0.8,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "topazlabs-image-upscale-text-refine": {
        scalar: [
          {
            name: "scale",
            type: "string",
            enum: ["2x", "4x", "6x"],
            def: "2x",
            required: true,
          },
          {
            name: "subjectDetection",
            type: "string",
            enum: ["All", "Foreground", "Background"],
            def: "All",
            required: false,
          },
          {
            name: "faceEnhancement",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "faceEnhancementCreativity",
            type: "number",
            def: 0,
            required: false,
          },
          {
            name: "faceEnhancementStrength",
            type: "number",
            def: 0.8,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "nano-banana-pro-edit-official-stable": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["1k", "2k", "4k"],
            def: "1k",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: [
              "empty",
              "1:1",
              "3:2",
              "2:3",
              "3:4",
              "4:3",
              "4:5",
              "5:4",
              "9:16",
              "16:9",
              "21:9",
            ],
            def: "empty",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "nano-banana-pro-text-to-image-official-stable": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["1k", "2k", "4k"],
            def: "1k",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "3:2", "2:3", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"],
            def: "3:4",
            required: false,
          },
        ],
        media: [],
      },
      "luma-uni-1-max-text-to-image": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["3:1", "2:1", "16:9", "3:2", "1:1", "2:3", "9:16", "1:2", "1:3"],
            def: "16:9",
            required: false,
          },
          {
            name: "style",
            type: "string",
            enum: ["auto", "manga"],
            def: "auto",
            required: false,
          },
          {
            name: "webSearch",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [],
      },
      "luma-uni-1-max-image-edit": {
        scalar: [
          {
            name: "style",
            type: "string",
            enum: ["auto", "manga"],
            def: "auto",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "nano-banana-pro-edit-ultra-official-stable": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["4k", "8k"],
            def: "8k",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: [
              "empty",
              "1:1",
              "3:2",
              "2:3",
              "3:4",
              "4:3",
              "4:5",
              "5:4",
              "9:16",
              "16:9",
              "21:9",
            ],
            def: "empty",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "nano-banana-pro-text-to-image-ultra-official-stable": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["4k", "8k"],
            def: "8k",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "3:2", "2:3", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"],
            def: "3:4",
            required: false,
          },
        ],
        media: [],
      },
      "grok-3-image-text-to-image": {
        scalar: [],
        media: [],
      },
      "grok-3-image-to-image": {
        scalar: [],
        media: [
          {
            name: "imageUrls",
            multiple: false,
            required: true,
          },
        ],
      },
      "grok-4-image-image-to-image": {
        scalar: [],
        media: [
          {
            name: "imageUrls",
            multiple: false,
            required: false,
          },
        ],
      },
      "grok-4-image-text-to-image": {
        scalar: [],
        media: [],
      },
      "hypir-balance": {
        scalar: [
          {
            name: "upscale",
            type: "number",
            def: 1,
            required: true,
          },
          {
            name: "shortEdgeSize",
            type: "number",
            def: -1,
            required: false,
          },
          {
            name: "longEdgeSize",
            type: "number",
            def: -1,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "luma-uni-1-max-image-to-image": {
        scalar: [
          {
            name: "style",
            type: "string",
            enum: ["auto", "manga"],
            def: "auto",
            required: false,
          },
          {
            name: "webSearch",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "imageRef",
            multiple: true,
            required: false,
          },
        ],
      },
      "volc-subtitle-erase-video-standard-version": {
        scalar: [],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "sora-upload-character-official": {
        scalar: [],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "volc-subtitle-erase-video-refined-version": {
        scalar: [
          {
            name: "eraseType",
            type: "string",
            enum: ["subtitle", "text"],
            def: "subtitle",
            required: false,
          },
          {
            name: "encodeMode",
            type: "string",
            enum: ["size", "quality"],
            def: "size",
            required: false,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "xai-grok-imagine-image-to-video-channel-low-price-v1-5": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["2:3", "3:2", "1:1", "16:9", "9:16"],
            def: "16:9",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "480p"],
            def: "480p",
            required: true,
          },
          {
            name: "duration",
            type: "number",
            def: 6,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
        ],
      },
      "xai-grok-imagine-text-to-video-channel-low-price-v1-5": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["2:3", "3:2", "1:1", "16:9", "9:16"],
            def: "2:3",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "480p"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "number",
            def: 6,
            required: true,
          },
        ],
        media: [],
      },
      "rh-video-fps-increaser": {
        scalar: [],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "seedance-v1-5-pro-image-to-video": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "adaptive"],
            def: "adaptive",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "5", "6", "7", "8", "9", "10", "11", "12"],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "generateAudio",
            type: "string",
            enum: ["true", "false"],
            def: "true",
            required: true,
          },
          {
            name: "cameraFixed",
            type: "string",
            enum: ["false", "true"],
            def: "false",
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "seedance-v1-5-pro-text-to-video": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"],
            def: "3:4",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "5", "6", "7", "8", "9", "10", "11", "12"],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "generateAudio",
            type: "string",
            enum: ["true", "false"],
            def: "true",
            required: true,
          },
          {
            name: "cameraFixed",
            type: "string",
            enum: ["false", "true"],
            def: "false",
            required: true,
          },
        ],
        media: [],
      },
      "seedance-v1-lite-reference-to-video": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
            def: "5",
            required: true,
          },
          {
            name: "cameraFixed",
            type: "string",
            enum: ["false", "true"],
            def: "false",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "480p"],
            def: "720p",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "4:3", "3:4", "21:9", "1:1"],
            def: "16:9",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "skyreels-v4-omni-reference-fast": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1", "4:3", "3:4"],
            def: "16:9",
            required: false,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: false,
          },
          {
            name: "promptOptimizer",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "1080p"],
            def: "1080p",
            required: true,
          },
        ],
        media: [],
      },
      "skyreels-v4-omni-reference-std": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1", "4:3", "3:4"],
            def: "16:9",
            required: false,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: false,
          },
          {
            name: "sound",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "promptOptimizer",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "1080p"],
            def: "1080p",
            required: true,
          },
        ],
        media: [],
      },
      "wan-2-7-reference-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720P", "1080P"],
            def: "1080P",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["2", "3", "4", "5", "6", "7", "8", "9", "10"],
            def: "5",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1", "4:3", "3:4"],
            def: "16:9",
            required: true,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [
          {
            name: "videoUrls",
            multiple: true,
            required: false,
          },
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
          {
            name: "audioUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      // 万相3.0 参考生视频（多模态：参考视频≤5 / 参考图≤10 / 参考音频≤5），时长最长 30s
      "wan-3-0-reference-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["480P", "720P", "1080P"],
            def: "1080P",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16"],
            def: "adaptive",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["auto", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "30"],
            def: "5",
            required: true,
          },
          {
            name: "audio",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [
          {
            name: "videoUrls",
            multiple: true,
            required: false,
          },
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
          {
            name: "audioUrls",
            multiple: true,
            required: false,
          },
        ],
      },
      // 万相3.0高速版 参考生视频（出片更快，进价更高），参数与标准版一致
      "wan-3-0-prime-reference-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["480P", "720P", "1080P"],
            def: "1080P",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16"],
            def: "adaptive",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["auto", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "30"],
            def: "5",
            required: true,
          },
          {
            name: "audio",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [
          {
            name: "videoUrls",
            multiple: true,
            required: false,
          },
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
          {
            name: "audioUrls",
            multiple: true,
            required: false,
          },
        ],
      },
      "wan-2-6-image-to-video-flash": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "1080p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["single", "multi"],
            def: "single",
            required: true,
          },
          {
            name: "enablePromptExpansion",
            type: "bool",
            def: false,
            required: true,
          },
          {
            name: "enableAudio",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "audioUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "wan-2-6-reference-to-video-flash": {
        scalar: [
          {
            name: "size",
            type: "string",
            enum: [
              "1280*720",
              "720*1280",
              "960*960",
              "1088*832",
              "832*1088",
              "1920*1080",
              "1080*1920",
              "1440*1440",
              "1632*1248",
              "1248*1632",
            ],
            def: "1920*1080",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["2", "3", "4", "5", "6", "7", "8", "9", "10"],
            def: "5",
            required: true,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["single", "multi"],
            def: "single",
            required: false,
          },
          {
            name: "audio",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "videoUrls",
            multiple: true,
            required: false,
          },
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
        ],
      },
      "vidu-image-to-video-q2-turbo": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "movementAmplitude",
            type: "string",
            enum: ["auto", "small", "medium", "large"],
            def: "auto",
            required: true,
          },
          {
            name: "bgm",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "vidu-start-end-to-video-q2-turbo": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6", "7", "8"],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "movementAmplitude",
            type: "string",
            enum: ["auto", "small", "medium", "large"],
            def: "auto",
            required: true,
          },
          {
            name: "bgm",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "rh-video-upscaler": {
        scalar: [
          {
            name: "targetResolution",
            type: "string",
            enum: ["720p", "1080p", "2k", "4k"],
            def: "1080p",
            required: true,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "pixverse-v6-image-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["360p", "540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "generateAudioSwitch",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "pixverse-v6-text-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["360p", "540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "generateAudioSwitch",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "4:3", "1:1", "3:4", "9:16", "2:3", "3:2", "21:9"],
            def: "16:9",
            required: false,
          },
        ],
        media: [],
      },
      "pixverse-v6-transition": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["360p", "540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "generateAudioSwitch",
            type: "bool",
            def: false,
            required: true,
          },
          {
            name: "generateMultiClipSwitch",
            type: "bool",
            def: false,
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "4:3", "1:1", "3:4", "9:16", "2:3", "3:2", "21:9"],
            def: "1:1",
            required: false,
          },
          {
            name: "thinkingType",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "endImageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "seedance-v1-5-pro-image-to-video-fast": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "adaptive"],
            def: "adaptive",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "5", "6", "7", "8", "9", "10", "11", "12"],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "generateAudio",
            type: "string",
            enum: ["true", "false"],
            def: "true",
            required: true,
          },
          {
            name: "cameraFixed",
            type: "string",
            enum: ["false", "true"],
            def: "false",
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "seedance-v1-5-pro-text-to-video-fast": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"],
            def: "16:9",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "5", "6", "7", "8", "9", "10", "11", "12"],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "generateAudio",
            type: "string",
            enum: ["true", "false"],
            def: "true",
            required: true,
          },
          {
            name: "cameraFixed",
            type: "string",
            enum: ["false", "true"],
            def: "false",
            required: true,
          },
        ],
        media: [],
      },
      "vidu-image-to-video-q2-pro": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "movementAmplitude",
            type: "string",
            enum: ["auto", "small", "medium", "large"],
            def: "auto",
            required: true,
          },
          {
            name: "bgm",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "vidu-image-to-video-q2-pro-fast": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "movementAmplitude",
            type: "string",
            enum: ["auto", "small", "medium", "large"],
            def: "auto",
            required: true,
          },
          {
            name: "bgm",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "vidu-image-to-video-q3-turbo": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: [
              "1",
              "2",
              "3",
              "4",
              "5",
              "6",
              "7",
              "8",
              "9",
              "10",
              "11",
              "12",
              "13",
              "14",
              "15",
              "16",
            ],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "audio",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "vidu-start-end-to-video-q2-pro": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6", "7", "8"],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "movementAmplitude",
            type: "string",
            enum: ["auto", "small", "medium", "large"],
            def: "auto",
            required: true,
          },
          {
            name: "bgm",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "vidu-start-end-to-video-q2-pro-fast": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6", "7", "8"],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "movementAmplitude",
            type: "string",
            enum: ["auto", "small", "medium", "large"],
            def: "auto",
            required: true,
          },
          {
            name: "bgm",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "vidu-start-end-to-video-q3-turbo": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: [
              "1",
              "2",
              "3",
              "4",
              "5",
              "6",
              "7",
              "8",
              "9",
              "10",
              "11",
              "12",
              "13",
              "14",
              "15",
              "16",
            ],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "movementAmplitude",
            type: "string",
            enum: ["auto", "small", "medium", "large"],
            def: "auto",
            required: true,
          },
          {
            name: "audio",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "vidu-text-to-video-q3-turbo": {
        scalar: [
          {
            name: "style",
            type: "string",
            enum: ["general", "anime"],
            def: "general",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["4:3", "3:4", "16:9", "9:16", "1:1"],
            def: "16:9",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: [
              "1",
              "2",
              "3",
              "4",
              "5",
              "6",
              "7",
              "8",
              "9",
              "10",
              "11",
              "12",
              "13",
              "14",
              "15",
              "16",
            ],
            def: "5",
            required: true,
          },
          {
            name: "audio",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [],
      },
      "pixverse-c1-image-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["360p", "540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "generateAudioSwitch",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "pixverse-c1-reference-to-video": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "4:3", "1:1", "3:4", "9:16", "2:3", "3:2", "21:9"],
            def: "1:1",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["360p", "540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "generateAudioSwitch",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [],
      },
      "pixverse-c1-text-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["360p", "540p", "720p", "1080p"],
            def: "540p",
            required: true,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "4:3", "1:1", "3:4", "9:16", "2:3", "3:2", "21:9"],
            def: "16:9",
            required: false,
          },
          {
            name: "generateAudioSwitch",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [],
      },
      "google-veo3-1-lite-image-to-video-channel-low-price": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "16:9",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["8"],
            def: "8",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "4k"],
            def: "720p",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "google-veo3-1-lite-text-to-video-channel-low-price": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "9:16",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["8"],
            def: "8",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "720p",
            required: true,
          },
        ],
        media: [],
      },
      "wan-2-5-preview-image-to-video": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "1080p"],
            def: "1080p",
            required: true,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "audioUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "wan-2-5-preview-text-to-video": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "5",
            required: true,
          },
          {
            name: "size",
            type: "string",
            enum: [
              "832*480",
              "480*832",
              "624*624",
              "1280*720",
              "720*1280",
              "960*960",
              "1088*832",
              "832*1088",
              "1920*1080",
              "1080*1920",
              "1440*1440",
              "1632*1248",
              "1248*1632",
            ],
            def: "1920*1080",
            required: true,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [
          {
            name: "audioUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "runwayml-gen4-turbo-image-to-video-channel-low-price": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "10",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
            def: "16:9",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "skyreels-v3-shot-switching-video-extension": {
        scalar: [
          {
            name: "duration",
            type: "number",
            def: 5,
            required: false,
          },
          {
            name: "cutType",
            type: "string",
            enum: ["Auto", "Cut-In", "Cut-Out", "Shot/Reverse Shot", "Multi-Angle", "Cut Away"],
            def: "Auto",
            required: false,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "skyreels-v3-single-shot-video-extension": {
        scalar: [
          {
            name: "duration",
            type: "number",
            def: 5,
            required: false,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "vidu-reference-to-video-q3": {
        scalar: [
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "4:3", "3:4", "1:1", "auto"],
            def: "16:9",
            required: false,
          },
          {
            name: "audio",
            type: "string",
            enum: ["true", "false"],
            def: "true",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "vidu-text-to-video-q2": {
        scalar: [
          {
            name: "style",
            type: "string",
            enum: ["general", "anime"],
            def: "general",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["4:3", "3:4", "16:9", "9:16", "1:1"],
            def: "16:9",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "movementAmplitude",
            type: "string",
            enum: ["auto", "small", "medium", "large"],
            def: "auto",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
            def: "5",
            required: true,
          },
        ],
        media: [],
      },
      "skyreels-v3-reference-to-video": {
        scalar: [
          {
            name: "duration",
            type: "number",
            def: 5,
            required: false,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1", "4:3", "3:4"],
            def: "16:9",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "skyreels-v3-video-restyling": {
        scalar: [
          {
            name: "styleName",
            type: "string",
            enum: [
              "simpsons",
              "lego",
              "paper_cutting",
              "amigurumi",
              "animal_crossing",
              "van_gogh",
              "pixel_art",
            ],
            def: "simpsons",
            required: true,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "skyreels-v4-image-to-video-fast": {
        scalar: [
          {
            name: "duration",
            type: "number",
            def: 5,
            required: false,
          },
          {
            name: "promptOptimizer",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "1080p"],
            def: "1080p",
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "skyreels-v4-text-to-video-fast": {
        scalar: [
          {
            name: "duration",
            type: "number",
            def: 5,
            required: false,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1", "4:3", "3:4"],
            def: "16:9",
            required: false,
          },
          {
            name: "promptOptimizer",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "1080p"],
            def: "1080p",
            required: true,
          },
        ],
        media: [],
      },
      "gemini-omni-flash-video-edit-channel-low-price": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "720p",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "16:9",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "seedance-2-0-mini-image-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "1080p", "2k", "4k"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["-1", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "generateAudio",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "ratio",
            type: "string",
            enum: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16", "21:9"],
            def: "adaptive",
            required: false,
          },
          {
            name: "realPersonMode",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "conversionSlots",
            type: "string",
            enum: ["all", "firstFrameUrl", "lastFrameUrl"],
            def: "all",
            required: false,
          },
          {
            name: "returnLastFrame",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "seed",
            type: "number",
            def: -1,
            required: false,
          },
        ],
        media: [
          {
            name: "firstFrameUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastFrameUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "seedance-2-0-mini-multimodal-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "1080p", "2k", "4k"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["-1", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "generateAudio",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "ratio",
            type: "string",
            enum: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16", "21:9"],
            def: "adaptive",
            required: false,
          },
          {
            name: "realPersonMode",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "conversionSlots",
            type: "string",
            enum: [
              "all",
              "image1",
              "image2",
              "image3",
              "image4",
              "image5",
              "image6",
              "image7",
              "image8",
              "image9",
              "video1",
              "video2",
              "video3",
            ],
            def: "all",
            required: false,
          },
          {
            name: "returnLastFrame",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "seed",
            type: "number",
            def: -1,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
          {
            name: "videoUrls",
            multiple: true,
            required: false,
          },
          {
            name: "audioUrls",
            multiple: true,
            required: false,
          },
        ],
      },
      "seedance-2-0-mini-text-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "1080p", "2k", "4k"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["-1", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "generateAudio",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "ratio",
            type: "string",
            enum: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16", "21:9"],
            def: "adaptive",
            required: false,
          },
          {
            name: "webSearch",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "returnLastFrame",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "seed",
            type: "number",
            def: -1,
            required: false,
          },
        ],
        media: [],
      },
      "vidu-image-to-video-q3-pro": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: [
              "1",
              "2",
              "3",
              "4",
              "5",
              "6",
              "7",
              "8",
              "9",
              "10",
              "11",
              "12",
              "13",
              "14",
              "15",
              "16",
            ],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["360p", "540p", "720p", "1080p", "2k"],
            def: "720p",
            required: true,
          },
          {
            name: "audio",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "vidu-start-end-to-video-q3-pro": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: [
              "1",
              "2",
              "3",
              "4",
              "5",
              "6",
              "7",
              "8",
              "9",
              "10",
              "11",
              "12",
              "13",
              "14",
              "15",
              "16",
            ],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "movementAmplitude",
            type: "string",
            enum: ["auto", "small", "medium", "large"],
            def: "auto",
            required: true,
          },
          {
            name: "audio",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "vidu-text-to-video-q3-pro": {
        scalar: [
          {
            name: "style",
            type: "string",
            enum: ["general", "anime"],
            def: "general",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["4:3", "3:4", "16:9", "9:16", "1:1"],
            def: "16:9",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["360p", "540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: [
              "1",
              "2",
              "3",
              "4",
              "5",
              "6",
              "7",
              "8",
              "9",
              "10",
              "11",
              "12",
              "13",
              "14",
              "15",
              "16",
            ],
            def: "5",
            required: true,
          },
          {
            name: "audio",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [],
      },
      "google-veo3-1-lite-image-to-video-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "16:9",
            required: false,
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "6", "8"],
            def: "6",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "google-veo3-1-lite-text-to-video-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "16:9",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "1080p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "6", "8"],
            def: "6",
            required: true,
          },
        ],
        media: [],
      },
      "sd2-0-video-ref-to-video-trial": {
        scalar: [],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "vidu-reference-to-video-q2": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "4:3", "3:4", "1:1"],
            def: "3:4",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["540p", "720p", "1080p"],
            def: "1080p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
            def: "5",
            required: true,
          },
          {
            name: "movementAmplitude",
            type: "string",
            enum: ["auto", "small", "medium", "large"],
            def: "auto",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "kling-lip-sync-lip-sync-video": {
        scalar: [
          {
            name: "faceId",
            type: "string",
            def: "0",
            required: true,
          },
          {
            name: "audioId",
            type: "string",
            def: "865272148167389266",
            required: false,
          },
          {
            name: "soundStartTime",
            type: "number",
            def: 0,
            required: true,
          },
          {
            name: "soundEndTime",
            type: "number",
            def: 0,
            required: true,
          },
          {
            name: "soundInsertTime",
            type: "number",
            def: 0,
            required: true,
          },
          {
            name: "soundVolume",
            type: "number",
            def: 1,
            required: false,
          },
          {
            name: "originalAudioVolume",
            type: "number",
            def: 1,
            required: false,
          },
        ],
        media: [
          {
            name: "audioUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "kling-v2-6-std-motion-control": {
        scalar: [
          {
            name: "characterOrientation",
            type: "string",
            enum: ["image", "video"],
            def: "video",
            required: true,
          },
          {
            name: "keepOriginalSound",
            type: "string",
            enum: ["yes", "no"],
            def: "yes",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "kling-v2-ai-avatar-standard-image-audio-to-video": {
        scalar: [],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "audioUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "skyreels-v4-image-to-video-std": {
        scalar: [
          {
            name: "sound",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: false,
          },
          {
            name: "promptOptimizer",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "1080p"],
            def: "1080p",
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "skyreels-v4-text-to-video-std": {
        scalar: [
          {
            name: "sound",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: false,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1", "4:3", "3:4"],
            def: "16:9",
            required: false,
          },
          {
            name: "promptOptimizer",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "1080p"],
            def: "1080p",
            required: true,
          },
        ],
        media: [],
      },
      "topazlabs-video-upscale": {
        scalar: [
          {
            name: "targetResolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "1080p",
            required: true,
          },
          {
            name: "targetFps",
            type: "string",
            enum: ["30", "60"],
            def: "30",
            required: true,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "xai-grok-imagine-edit-video-official-stable": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "480p"],
            def: "480p",
            required: true,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "vidu-reference-to-video-q2-pro": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "4:3", "3:4", "1:1"],
            def: "16:9",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["540p", "720p", "1080p"],
            def: "720p",
            required: false,
          },
          {
            name: "duration",
            type: "string",
            enum: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
            def: "5",
            required: false,
          },
          {
            name: "movementAmplitude",
            type: "string",
            enum: ["auto", "small", "medium", "large"],
            def: "auto",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
          {
            name: "videos",
            multiple: true,
            required: false,
          },
        ],
      },
      "hailuo-02-fast": {
        scalar: [
          {
            name: "enablePromptExpansion",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["6", "10"],
            def: "6",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "wan-2-6-reference-to-video": {
        scalar: [
          {
            name: "size",
            type: "string",
            enum: [
              "1280*720",
              "720*1280",
              "960*960",
              "1088*832",
              "832*1088",
              "1920*1080",
              "1080*1920",
              "1440*1440",
              "1632*1248",
              "1248*1632",
            ],
            def: "1920*1080",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["2", "3", "4", "5", "6", "7", "8", "9", "10"],
            def: "5",
            required: true,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["single", "multi"],
            def: "single",
            required: false,
          },
        ],
        media: [
          {
            name: "videoUrls",
            multiple: true,
            required: false,
          },
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
        ],
      },
      "vidu-image-to-video-q3-pro-fast": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: [
              "1",
              "2",
              "3",
              "4",
              "5",
              "6",
              "7",
              "8",
              "9",
              "10",
              "11",
              "12",
              "13",
              "14",
              "15",
              "16",
            ],
            def: "5",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: false,
          },
          {
            name: "audio",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "vidu-start-end-to-video-q3-pro-fast": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: [
              "1",
              "2",
              "3",
              "4",
              "5",
              "6",
              "7",
              "8",
              "9",
              "10",
              "11",
              "12",
              "13",
              "14",
              "15",
              "16",
            ],
            def: "5",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: false,
          },
          {
            name: "audio",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "vidu-text-to-video-q3-pro-fast": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "4:3", "3:4", "1:1"],
            def: "16:9",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: false,
          },
          {
            name: "duration",
            type: "string",
            enum: [
              "1",
              "2",
              "3",
              "4",
              "5",
              "6",
              "7",
              "8",
              "9",
              "10",
              "11",
              "12",
              "13",
              "14",
              "15",
              "16",
            ],
            def: "5",
            required: false,
          },
          {
            name: "audio",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [],
      },
      "minimax-h3-image-to-video-first-last-frame": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["2K", "768P"],
            def: "2K",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
        ],
        media: [
          {
            name: "firstFrameUrl",
            multiple: false,
            required: false,
          },
          {
            name: "lastFrameUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "minimax-h3-multimodal-reference-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["2K", "768P"],
            def: "2K",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "ratio",
            type: "string",
            enum: ["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
            def: "adaptive",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
          {
            name: "videoUrls",
            multiple: true,
            required: false,
          },
          {
            name: "audioUrls",
            multiple: true,
            required: false,
          },
        ],
      },
      "minimax-h3-text-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["2K", "768P"],
            def: "2K",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "ratio",
            type: "string",
            enum: ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
            def: "16:9",
            required: false,
          },
        ],
        media: [],
      },
      "minimax-h3-max-turbo-text-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "768p"],
            def: "768p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
            def: "16:9",
            required: false,
          },
        ],
        media: [],
      },
      "minimax-h3-max-turbo-image-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "768p"],
            def: "768p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
        ],
        media: [
          {
            name: "firstFrameUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastFrameUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "minimax-h3-text-to-video-regeneration-768p-2k": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["2K"],
            def: "2K",
            required: true,
          },
        ],
        media: [
          {
            name: "baseVideoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "minimax-h3-image-to-video-regeneration-768p-2k": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["2K"],
            def: "2K",
            required: true,
          },
        ],
        media: [
          {
            name: "firstFrameUrl",
            multiple: false,
            required: false,
          },
          {
            name: "lastFrameUrl",
            multiple: false,
            required: false,
          },
          {
            name: "baseVideoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "minimax-h3-multimodal-reference-to-video-regeneration-768p-2k": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["2K"],
            def: "2K",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
          {
            name: "videoUrls",
            multiple: true,
            required: false,
          },
          {
            name: "audioUrls",
            multiple: true,
            required: false,
          },
          {
            name: "baseVideoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "seedance2-0-fast-image-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "native1080p", "1080p", "2k", "4k"],
            def: "720p",
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
          },
          {
            name: "ratio",
            type: "string",
            enum: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16", "21:9"],
            def: "adaptive",
          },
          {
            name: "generateAudio",
            type: "bool",
            def: true,
          },
          {
            name: "realPersonMode",
            type: "bool",
            def: true,
          },
          {
            name: "conversionSlots",
            type: "string",
            enum: ["all", "firstFrameUrl", "lastFrameUrl"],
            def: "all",
          },
          {
            name: "returnLastFrame",
            type: "bool",
            def: false,
          },
        ],
        media: [
          {
            name: "firstFrameUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastFrameUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "seedance2-0-fast-multimodal-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "native1080p", "1080p", "2k", "4k"],
            def: "720p",
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
          },
          {
            name: "ratio",
            type: "string",
            enum: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16", "21:9"],
            def: "adaptive",
          },
          {
            name: "generateAudio",
            type: "bool",
            def: true,
          },
          {
            name: "realPersonMode",
            type: "bool",
            def: true,
          },
          {
            name: "conversionSlots",
            type: "string",
            enum: ["all"],
            def: "all",
          },
          {
            name: "returnLastFrame",
            type: "bool",
            def: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
          {
            name: "videoUrls",
            multiple: true,
            required: false,
          },
          {
            name: "audioUrls",
            multiple: true,
            required: false,
          },
        ],
      },
      "seedance2-0-fast-text-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "native1080p", "1080p", "2k", "4k"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "generateAudio",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "ratio",
            type: "string",
            enum: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16", "21:9"],
            def: "adaptive",
            required: false,
          },
          {
            name: "webSearch",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "returnLastFrame",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [],
      },
      "sora-2-image-to-video-asyn-channel-low-price": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["10", "15"],
            def: "10",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["9:16", "16:9"],
            def: "9:16",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "wan-2-7-image-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720P", "1080P"],
            def: "720P",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
          {
            name: "audioUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "wan-2-7-text-to-video": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720P", "1080P"],
            def: "720P",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1", "4:3", "3:4"],
            def: "16:9",
            required: true,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [
          {
            name: "audioUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "wan-2-7-video-extend": {
        scalar: [
          {
            name: "negativePrompt",
            type: "string",
            def: "模糊，低画质，画面扭曲，卡通动画风格，人物肢体畸形，光线突变不自然，穿模，与前置视频风格不一致。",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720P", "1080P"],
            def: "1080P",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
          {
            name: "audioUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "kling-v3-0-std-image-to-video": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "cfgScale",
            type: "number",
            def: 0.8,
            required: false,
          },
          {
            name: "sound",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "multiShot",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["customize", "intelligence"],
            def: "customize",
            required: false,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "kling-v3-0-std-text-to-video": {
        scalar: [
          {
            name: "negativePrompt",
            type: "string",
            def: "画面闪烁，模糊，肢体畸变，水印。",
            required: false,
          },
          {
            name: "duration",
            type: "string",
            enum: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "16:9", "9:16"],
            def: "16:9",
            required: false,
          },
          {
            name: "cfgScale",
            type: "number",
            def: 0.5,
            required: false,
          },
          {
            name: "sound",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "multiShot",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["customize", "intelligence"],
            def: "customize",
            required: false,
          },
        ],
        media: [],
      },
      "kling-video-o3-std-image-to-video": {
        scalar: [
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "sound",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "multiShot",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["customize", "intelligence"],
            def: "customize",
            required: false,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "kling-video-o3-std-text-to-video": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "16:9", "9:16"],
            def: "16:9",
            required: false,
          },
          {
            name: "sound",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "multiShot",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["customize", "intelligence"],
            def: "customize",
            required: false,
          },
        ],
        media: [],
      },
      "kling-video-o3-std-reference-to-video": {
        scalar: [
          {
            name: "keepOriginalSound",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "sound",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1"],
            def: "16:9",
            required: false,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "multiShot",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: false,
          },
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
        ],
      },
      "midjourney-image-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p"],
            def: "720p",
            required: true,
          },
          {
            name: "motion",
            type: "string",
            enum: ["low", "high"],
            def: "low",
            required: false,
          },
          {
            name: "raw",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "loop",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "vidu-reference-to-video-q3-mix": {
        scalar: [
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "4:3", "3:4", "1:1", "auto"],
            def: "16:9",
            required: false,
          },
          {
            name: "audio",
            type: "string",
            enum: ["true", "false"],
            def: "true",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "seedance-2": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "native1080p", "1080p", "2k", "4k"],
            def: "720p",
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
          },
          {
            name: "ratio",
            type: "string",
            enum: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16", "21:9"],
            def: "adaptive",
          },
          {
            name: "generateAudio",
            type: "bool",
            def: true,
          },
        ],
        media: [],
      },
      "seedance2-0-image-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "native1080p", "native4k", "1080p", "2k", "4k"],
            def: "720p",
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
          },
          {
            name: "ratio",
            type: "string",
            enum: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16", "21:9"],
            def: "adaptive",
          },
          {
            name: "generateAudio",
            type: "bool",
            def: true,
          },
          {
            name: "realPersonMode",
            type: "bool",
            def: true,
          },
          {
            name: "conversionSlots",
            type: "string",
            enum: ["all", "firstFrameUrl", "lastFrameUrl"],
            def: "all",
          },
          {
            name: "returnLastFrame",
            type: "bool",
            def: false,
          },
        ],
        media: [
          {
            name: "firstFrameUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastFrameUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "seedance2-0-multimodal-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["480p", "720p", "native1080p", "native4k", "1080p", "2k", "4k"],
            def: "720p",
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
          },
          {
            name: "ratio",
            type: "string",
            enum: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16", "21:9"],
            def: "adaptive",
          },
          {
            name: "generateAudio",
            type: "bool",
            def: true,
          },
          {
            name: "realPersonMode",
            type: "bool",
            def: true,
          },
          {
            name: "conversionSlots",
            type: "string",
            enum: ["all"],
            def: "all",
          },
          {
            name: "returnLastFrame",
            type: "bool",
            def: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
          {
            name: "videoUrls",
            multiple: true,
            required: false,
          },
          {
            name: "audioUrls",
            multiple: true,
            required: false,
          },
        ],
      },
      "vidu-reference-to-video-q3-ad": {
        scalar: [
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "4:3", "3:4", "1:1", "auto"],
            def: "16:9",
            required: false,
          },
          {
            name: "audio",
            type: "string",
            enum: ["true", "false"],
            def: "true",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "pixverse-c1-transition": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["360p", "540p", "720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "generateAudioSwitch",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "4:3", "1:1", "3:4", "9:16", "2:3", "3:2", "21:9"],
            def: "1:1",
            required: false,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "endImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "happyhorse-1-0-image-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "1080p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "happyhorse-1-0-reference-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "1080p",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "3:4", "4:3", "1:1"],
            def: "16:9",
            required: false,
          },
          {
            name: "duration",
            type: "string",
            enum: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "happyhorse-1-0-text-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "1080p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1", "4:3", "3:4"],
            def: "16:9",
            required: false,
          },
        ],
        media: [],
      },
      "happyhorse-1-0-video-edit": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "1080p",
            required: true,
          },
          {
            name: "audioSetting",
            type: "string",
            enum: ["auto", "origin"],
            def: "origin",
            required: false,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
        ],
      },
      "happyhorse-1-1-image-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "1080p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "happyhorse-1-1-reference-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "1080p",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "3:4", "4:3", "1:1", "4:5", "5:4", "9:21", "21:9"],
            def: "16:9",
            required: false,
          },
          {
            name: "duration",
            type: "string",
            enum: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "happyhorse-1-1-text-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "1080p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1", "4:3", "3:4", "4:5", "5:4", "9:21", "21:9"],
            def: "16:9",
            required: false,
          },
        ],
        media: [],
      },
      "kling-v3-0-pro-image-to-video": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "cfgScale",
            type: "number",
            def: 0.5,
            required: false,
          },
          {
            name: "sound",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "multiShot",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["customize", "intelligence"],
            def: "customize",
            required: false,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "kling-v3-0-pro-text-to-video": {
        scalar: [
          {
            name: "negativePrompt",
            type: "string",
            def: "画面闪烁，模糊，皮肤塑料感，手指畸变，水印，低对比度。",
            required: false,
          },
          {
            name: "duration",
            type: "string",
            enum: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "16:9", "9:16"],
            def: "16:9",
            required: false,
          },
          {
            name: "cfgScale",
            type: "number",
            def: 0.5,
            required: false,
          },
          {
            name: "sound",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "multiShot",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["customize", "intelligence"],
            def: "customize",
            required: false,
          },
        ],
        media: [],
      },
      "kling-video-o3-pro-image-to-video": {
        scalar: [
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "sound",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "multiShot",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["customize", "intelligence"],
            def: "customize",
            required: false,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "kling-video-o3-pro-text-to-video": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "16:9", "9:16"],
            def: "16:9",
            required: false,
          },
          {
            name: "sound",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "multiShot",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["customize", "intelligence"],
            def: "customize",
            required: false,
          },
        ],
        media: [],
      },
      "vidu-reference-to-video-q3-drama": {
        scalar: [
          {
            name: "duration",
            type: "number",
            def: 8,
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["1080p"],
            def: "1080p",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "4:3", "3:4", "1:1", "auto"],
            def: "16:9",
            required: false,
          },
          {
            name: "audio",
            type: "string",
            enum: ["true", "false"],
            def: "true",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "kling-v2-ai-avatar-pro-image-audio-to-video": {
        scalar: [],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "audioUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "kling-video-o3-pro-reference-to-video": {
        scalar: [
          {
            name: "keepOriginalSound",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "sound",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1"],
            def: "16:9",
            required: false,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "multiShot",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: false,
          },
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
        ],
      },
      "kling-v3-turbo-std-text-to-video": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "16:9", "9:16"],
            def: "16:9",
            required: false,
          },
        ],
        media: [],
      },
      "google-veo3-1-pro-image-to-video-channel-low-price": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "16:9",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["8"],
            def: "8",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "720p",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "kling-v3-0-std-motion-control": {
        scalar: [
          {
            name: "characterOrientation",
            type: "string",
            enum: ["image", "video"],
            def: "video",
            required: true,
          },
          {
            name: "keepOriginalSound",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "kling-video-o3-std-video-edit": {
        scalar: [
          {
            name: "keepOriginalSound",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
        ],
      },
      "google-veo3-1-pro-start-end-to-video-channel-low-price": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "9:16",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["8"],
            def: "8",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "720p",
            required: true,
          },
        ],
        media: [
          {
            name: "firstFrameUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastFrameUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "google-veo3-1-pro-text-to-video-channel-low-price": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "9:16",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["8"],
            def: "8",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "720p",
            required: true,
          },
        ],
        media: [],
      },
      "higgsfield-dop-image-to-video": {
        scalar: [
          {
            name: "options",
            type: "string",
            enum: ["dop-lite", "dop-turbo", "dop-preview"],
            def: "dop-turbo",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "endImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "wan-2-7-spicy-image-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "audioUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "sora-2-image-to-video-channel-low-price": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["10", "15"],
            def: "10",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["9:16", "16:9"],
            def: "9:16",
            required: true,
          },
          {
            name: "storyboard",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "sora-2-text-to-video-channel-low-price": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["10", "15"],
            def: "10",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["9:16", "16:9"],
            def: "9:16",
            required: true,
          },
          {
            name: "storyboard",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [],
      },
      "hailuo-2-3-fast-image-to-video": {
        scalar: [
          {
            name: "enablePromptExpansion",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["6", "10"],
            def: "6",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "kling-v2-5-turbo-std-image-to-video": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "5",
            required: true,
          },
          {
            name: "guidanceScale",
            type: "number",
            def: 0.5,
            required: false,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "kling-v2-5-turbo-std-text-to-video": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "5",
            required: true,
          },
          {
            name: "guidanceScale",
            type: "number",
            def: 0.5,
            required: false,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "16:9", "9:16"],
            def: "9:16",
            required: true,
          },
        ],
        media: [],
      },
      "kling-v2-6-std-image-to-video": {
        scalar: [
          {
            name: "negativePrompt",
            type: "string",
            def: "不要改变主体身份，不要新增多余角色，不要画面闪烁，不要严重变形，不要文字水印，不要低清晰度，不要突然切换场景。",
            required: false,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "5",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "kling-v2-6-std-text-to-video": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "16:9", "9:16"],
            def: "16:9",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "5",
            required: true,
          },
        ],
        media: [],
      },
      "kling-v3-0-pro-motion-control": {
        scalar: [
          {
            name: "characterOrientation",
            type: "string",
            enum: ["image", "video"],
            def: "video",
            required: true,
          },
          {
            name: "keepOriginalSound",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "kling-video-o3-pro-video-edit": {
        scalar: [
          {
            name: "keepOriginalSound",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
        ],
      },
      "google-veo3-1-fast-image-to-video-channel-low-price": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "16:9",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["8"],
            def: "8",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "720p",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "google-veo3-1-fast-start-end-to-video-channel-low-price": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "9:16",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["8"],
            def: "8",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "720p",
            required: true,
          },
        ],
        media: [
          {
            name: "firstFrameUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastFrameUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "google-veo3-1-fast-text-to-video-channel-low-price": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "9:16",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["8"],
            def: "8",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "720p",
            required: true,
          },
        ],
        media: [],
      },
      "hailuo-02-i2v-standard": {
        scalar: [
          {
            name: "enablePromptExpansion",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["6", "10"],
            def: "6",
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "hailuo-02-standard": {
        scalar: [
          {
            name: "enablePromptExpansion",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["6", "10"],
            def: "6",
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: false,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "hailuo-02-t2v-standard": {
        scalar: [
          {
            name: "enablePromptExpansion",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["6", "10"],
            def: "6",
            required: true,
          },
        ],
        media: [],
      },
      "hailuo-2-3-i2v-standard": {
        scalar: [
          {
            name: "enablePromptExpansion",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["6", "10"],
            def: "6",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "hailuo-2-3-t2v-standard": {
        scalar: [
          {
            name: "enablePromptExpansion",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["6", "10"],
            def: "6",
            required: true,
          },
        ],
        media: [],
      },
      "hailuo-2-3-fast-pro-image-to-video": {
        scalar: [
          {
            name: "enablePromptExpansion",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["6"],
            def: "6",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "kling-v2-5-turbo-pro-image-to-video": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "5",
            required: true,
          },
          {
            name: "guidanceScale",
            type: "number",
            def: 0.5,
            required: false,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "kling-v2-5-turbo-pro-text-to-video": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "5",
            required: true,
          },
          {
            name: "guidanceScale",
            type: "number",
            def: 0.5,
            required: false,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "16:9", "9:16"],
            def: "9:16",
            required: true,
          },
        ],
        media: [],
      },
      "kling-v2-6-pro-image-to-video": {
        scalar: [
          {
            name: "sound",
            type: "string",
            enum: ["true", "false"],
            def: "true",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "5",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "kling-v2-6-pro-text-to-video": {
        scalar: [
          {
            name: "sound",
            type: "string",
            enum: ["true", "false"],
            def: "true",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "16:9", "9:16"],
            def: "9:16",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "5",
            required: true,
          },
        ],
        media: [],
      },
      "xai-grok-imagine-image-to-video-official-stable": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "480p"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["6", "10"],
            def: "6",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "xai-grok-imagine-text-to-video-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1"],
            def: "16:9",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "480p"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["6", "10"],
            def: "6",
            required: true,
          },
        ],
        media: [],
      },
      "xai-grok-imagine-video-reference-to-video-official-stable": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["6", "10"],
            def: "6",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "480p"],
            def: "720p",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "xai-grok-imagine-video-video-extend-official-stable": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["6", "10"],
            def: "6",
            required: true,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "gemini-omni-flash-image-to-video-channel-low-price": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["4", "6", "8", "10"],
            def: "6",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "720p",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "16:9",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "gemini-omni-flash-text-to-video-channel-low-price": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["4", "6", "8", "10"],
            def: "6",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "720p",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "16:9",
            required: false,
          },
        ],
        media: [],
      },
      "kling-video-o1-image-to-video": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "9:16", "16:9"],
            def: "9:16",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "5",
            required: true,
          },
          {
            name: "mode",
            type: "string",
            enum: ["std", "pro"],
            def: "std",
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "kling-video-o1-start-to-end": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "9:16", "16:9"],
            def: "9:16",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "5",
            required: true,
          },
          {
            name: "mode",
            type: "string",
            enum: ["std", "pro"],
            def: "std",
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "kling-video-o1-text-to-video": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "9:16", "16:9"],
            def: "9:16",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "5",
            required: true,
          },
          {
            name: "mode",
            type: "string",
            enum: ["std", "pro"],
            def: "std",
            required: true,
          },
        ],
        media: [],
      },
      "sora-2-image-to-video-pro-official-stable": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "8", "12", "16", "20"],
            def: "4",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "sora-2-text-to-video-pro-official-stable": {
        scalar: [
          {
            name: "size",
            type: "string",
            enum: ["720x1280", "1280x720", "1024x1792", "1792x1024", "1080x1920", "1920x1080"],
            def: "720x1280",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "8", "12", "16", "20"],
            def: "12",
            required: true,
          },
        ],
        media: [],
      },
      "alibaba-wan-2-6-image-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "1080p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "10", "15"],
            def: "5",
            required: true,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["single", "multi"],
            def: "single",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "alibaba-wan-2-6-text-to-video": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["5", "10", "15"],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["1280*720", "720*1280", "1920*1080", "1080*1920"],
            def: "1080*1920",
            required: true,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["single", "multi"],
            def: "single",
            required: true,
          },
        ],
        media: [],
      },
      "sora-2-image-to-video-official-stable": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["4", "8", "12"],
            def: "4",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "sora-2-text-to-video-official-stable": {
        scalar: [
          {
            name: "size",
            type: "string",
            enum: ["720x1280", "1280x720"],
            def: "720x1280",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "8", "12"],
            def: "4",
            required: true,
          },
        ],
        media: [],
      },
      "pixverse-v5-6-image-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["360p", "540p", "720p", "1080p"],
            def: "540p",
            required: false,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "8", "10"],
            def: "5",
            required: false,
          },
          {
            name: "generateAudioSwitch",
            type: "string",
            enum: ["true", "false"],
            def: "false",
            required: true,
          },
          {
            name: "thinkingType",
            type: "string",
            enum: ["auto", "enabled", "disabled"],
            def: "auto",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "pixverse-v5-6-text-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["360p", "540p", "720p", "1080p"],
            def: "540p",
            required: false,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "8", "10"],
            def: "5",
            required: false,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "4:3", "1:1", "3:4", "9:16"],
            def: "1:1",
            required: false,
          },
          {
            name: "generateAudioSwitch",
            type: "string",
            enum: ["true", "false"],
            def: "false",
            required: true,
          },
          {
            name: "thinkingType",
            type: "string",
            enum: ["auto", "enabled", "disabled"],
            def: "auto",
            required: false,
          },
        ],
        media: [],
      },
      "google-veo3-1-fast-image-to-video-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "9:16",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "6", "8"],
            def: "8",
            required: true,
          },
          {
            name: "generateAudio",
            type: "bool",
            def: false,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "google-veo3-1-fast-text-to-video-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "9:16",
            required: false,
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "6", "8"],
            def: "8",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "720p",
            required: true,
          },
          {
            name: "generateAudio",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [],
      },
      "google-veo3-1-lite-start-end-to-video-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "16:9",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "hailuo-02-i2v-pro": {
        scalar: [
          {
            name: "enablePromptExpansion",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "hailuo-02-pro": {
        scalar: [
          {
            name: "enablePromptExpansion",
            type: "bool",
            def: true,
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["6"],
            def: "6",
            required: true,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: false,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "hailuo-02-t2v-pro": {
        scalar: [
          {
            name: "enablePromptExpansion",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [],
      },
      "hailuo-2-3-i2v-pro": {
        scalar: [
          {
            name: "enablePromptExpansion",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "hailuo-2-3-t2v-pro": {
        scalar: [
          {
            name: "enablePromptExpansion",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [],
      },
      "kling-v3-0-4k-image-to-video": {
        scalar: [
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "cfgScale",
            type: "number",
            def: 0.5,
            required: false,
          },
          {
            name: "sound",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["customize", "intelligence"],
            def: "customize",
            required: false,
          },
          {
            name: "multiShot",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "endImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "kling-v3-4k-text-to-video": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"],
            def: "5",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1"],
            def: "16:9",
            required: false,
          },
          {
            name: "cfgScale",
            type: "number",
            def: 0.5,
            required: false,
          },
          {
            name: "sound",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["customize", "intelligence"],
            def: "customize",
            required: false,
          },
          {
            name: "multiShot",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [],
      },
      "kling-video-o3-4k-image-to-video": {
        scalar: [
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "sound",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["customize", "intelligence"],
            def: "customize",
            required: false,
          },
          {
            name: "multiShot",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [
          {
            name: "firstImageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "kling-video-o3-4k-reference-to-video": {
        scalar: [
          {
            name: "keepOriginalSound",
            type: "bool",
            def: true,
            required: false,
          },
          {
            name: "sound",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1"],
            def: "16:9",
            required: false,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["customize", "intelligence"],
            def: "customize",
            required: false,
          },
          {
            name: "multiShot",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
        ],
      },
      "kling-video-o3-4k-text-to-video": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1"],
            def: "16:9",
            required: false,
          },
          {
            name: "duration",
            type: "number",
            def: 5,
            required: true,
          },
          {
            name: "sound",
            type: "bool",
            def: false,
            required: false,
          },
          {
            name: "shotType",
            type: "string",
            enum: ["customize", "intelligence"],
            def: "customize",
            required: false,
          },
          {
            name: "multiShot",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [],
      },
      "pixverse-v5-5-effects": {
        scalar: [
          {
            name: "effect",
            type: "string",
            enum: [
              "Kiss Me AI",
              "Muscle Surge",
              "Anything",
              "Robot",
              "The Tiger Touch",
              "Holy Wings",
              "Hulk",
              "Venom",
              "Microwave",
              "Hug",
              "Kiss",
              "3D Figurine Factor",
              "Baby Face",
              "Bald Swipe",
              "Black Myth: Wukong",
              "BOOM DROP",
              "Squid Game",
              "Zombie Mode",
            ],
            def: "Kiss Me AI",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["360p", "540p", "720p", "1080p"],
            def: "540p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "8", "10"],
            def: "5",
            required: true,
          },
          {
            name: "thinkingType",
            type: "string",
            enum: ["auto", "enabled", "disabled"],
            def: "auto",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "pixverse-v5-5-image-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["360p", "540p", "720p", "1080p"],
            def: "540p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "8", "10"],
            def: "5",
            required: true,
          },
          {
            name: "thinkingType",
            type: "string",
            enum: ["auto", "enabled", "disabled"],
            def: "auto",
            required: false,
          },
          {
            name: "generateAudioSwitch",
            type: "string",
            enum: ["true", "false"],
            def: "false",
            required: true,
          },
          {
            name: "generateMultiClipSwitch",
            type: "string",
            enum: ["true", "false"],
            def: "false",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "pixverse-v5-5-text-to-video": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["360p", "540p", "720p", "1080p"],
            def: "540p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "8", "10"],
            def: "5",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "4:3", "1:1", "3:4", "9:16"],
            def: "1:1",
            required: false,
          },
          {
            name: "thinkingType",
            type: "string",
            enum: ["auto", "enabled", "disabled"],
            def: "auto",
            required: false,
          },
          {
            name: "generateAudioSwitch",
            type: "string",
            enum: ["true", "false"],
            def: "false",
            required: true,
          },
          {
            name: "generateMultiClipSwitch",
            type: "string",
            enum: ["true", "false"],
            def: "false",
            required: true,
          },
        ],
        media: [],
      },
      "pixverse-v5-5-transition": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "1:1", "4:3", "3:4", "9:16"],
            def: "16:9",
            required: false,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "8", "10"],
            def: "5",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["360p", "540p", "720p", "1080p"],
            def: "540p",
            required: true,
          },
          {
            name: "thinkingType",
            type: "string",
            enum: ["auto", "enabled", "disabled"],
            def: "auto",
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "endImageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "kling-video-o1-std-refrence-to-video": {
        scalar: [
          {
            name: "mode",
            type: "string",
            enum: ["std", "pro"],
            def: "std",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["1:1", "9:16", "16:9"],
            def: "9:16",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "5",
            required: true,
          },
          {
            name: "keepOriginalSound",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
          {
            name: "videoUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "runwayml-gen4-turbo-image-to-video-official-stable": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["5", "10"],
            def: "5",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "sora-2-image-to-video-realistic-official-stable": {
        scalar: [
          {
            name: "duration",
            type: "string",
            enum: ["4", "8", "12"],
            def: "4",
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "google-veo3-1-pro-image-to-video-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "9:16",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "720p",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "6", "8"],
            def: "8",
            required: true,
          },
          {
            name: "generateAudio",
            type: "bool",
            def: false,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrl",
            multiple: false,
            required: true,
          },
          {
            name: "lastImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "google-veo3-1-pro-text-to-video-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "9:16",
            required: false,
          },
          {
            name: "duration",
            type: "string",
            enum: ["4", "6", "8"],
            def: "8",
            required: true,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "720p",
            required: true,
          },
          {
            name: "generateAudio",
            type: "bool",
            def: false,
            required: true,
          },
        ],
        media: [],
      },
      "google-veo3-1-fast-reference-to-video-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16"],
            def: "16:9",
            required: false,
          },
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: true,
          },
          {
            name: "generateAudio",
            type: "bool",
            def: false,
            required: false,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "wan-2-7-video-edit": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720P", "1080P"],
            def: "720P",
            required: true,
          },
          {
            name: "duration",
            type: "string",
            enum: ["0", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
            def: "0",
            required: true,
          },
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1", "4:3", "3:4"],
            def: "16:9",
            required: true,
          },
          {
            name: "promptExtend",
            type: "bool",
            def: true,
            required: false,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: false,
          },
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "runwayml-gen4-aleph-video-to-video-official-stable": {
        scalar: [
          {
            name: "aspectRatio",
            type: "string",
            enum: ["16:9", "9:16", "1:1", "4:3", "3:4"],
            def: "16:9",
            required: false,
          },
        ],
        media: [
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
          {
            name: "referenceImageUrl",
            multiple: false,
            required: false,
          },
        ],
      },
      "kling-video-o1-std-edit-video": {
        scalar: [
          {
            name: "mode",
            type: "string",
            enum: ["std", "pro"],
            def: "std",
            required: true,
          },
          {
            name: "keepOriginalSound",
            type: "bool",
            def: true,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: false,
          },
          {
            name: "videoUrl",
            multiple: false,
            required: true,
          },
        ],
      },
      "google-veo3-1-fast-video-extend-official-stable": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: true,
          },
        ],
        media: [
          {
            name: "video",
            multiple: false,
            required: true,
          },
        ],
      },
      "google-veo3-1-pro-reference-to-video-official-stable": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p", "4k"],
            def: "1080p",
            required: true,
          },
          {
            name: "generateAudio",
            type: "bool",
            def: false,
            required: true,
          },
        ],
        media: [
          {
            name: "imageUrls",
            multiple: true,
            required: true,
          },
        ],
      },
      "google-veo3-1-pro-video-extend-official-stable": {
        scalar: [
          {
            name: "resolution",
            type: "string",
            enum: ["720p", "1080p"],
            def: "720p",
            required: true,
          },
        ],
        media: [
          {
            name: "video",
            multiple: false,
            required: true,
          },
        ],
      },
    };
    function shaHex(s) {
      try {
        var bytes = $security.sha256(String(s || ""));
        var hex = "";
        for (var i = 0; i < bytes.length; i++) {
          var v = bytes[i] & 0xff;
          var hh = v.toString(16);
          if (hh.length < 2) hh = "0" + hh;
          hex += hh;
        }
        return hex;
      } catch (_) {
        var str = String(s || "");
        var h1 = 0x811c9dc5 >>> 0,
          h2 = 0x1000193 >>> 0;
        for (var j = 0; j < str.length; j++) {
          var c = str.charCodeAt(j);
          h1 = (((h1 ^ c) >>> 0) * 16777619) >>> 0;
          h2 = (((h2 + c) >>> 0) * 2246822519) >>> 0;
        }
        function hx(n) {
          var x = (n >>> 0).toString(16);
          while (x.length < 8) x = "0" + x;
          return x;
        }
        return hx(h1) + hx(h2);
      }
    }
    function ensureUser(uid) {
      try {
        var r0 = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
        if (r0) return r0;
      } catch (_) {}
      var col = $app.findCollectionByNameOrId("pocket_wallet_users");
      var nr = new Record(col);
      nr.set("user", uid);
      nr.set("balance", 0);
      $app.save(nr);
      return nr;
    }
    function resText(res) {
      return res && typeof res.raw === "string" ? res.raw : "";
    }
    function normUrl(u0) {
      if (!u0) return u0;
      var u = String(u0);
      var idx = u.indexOf("myqcloud.com/");
      if (idx >= 0)
        u = "https://rh-images.xiaoyaoyou.com/" + u.substring(idx + "myqcloud.com/".length);
      return u;
    }
    function writeLog(d) {
      try {
        var col = $app.findCollectionByNameOrId("api_logs");
        var r = new Record(col);
        r.set("user", String(d.user || ""));
        r.set("key_id", String(d.key_id || ""));
        r.set("key_prefix", String(d.key_prefix || ""));
        r.set("model", String(d.model || ""));
        if (d.prompt_preview) r.set("prompt_preview", String(d.prompt_preview).substring(0, 200));
        r.set("cost", Number(d.cost) || 0);
        r.set("job_status", String(d.job_status || ""));
        if (d.error_message) r.set("error_message", String(d.error_message).substring(0, 1000));
        if (d.result_url) r.set("result_url", String(d.result_url).substring(0, 2048));
        var __ipV = String(d.ip || __cip || "");
        if (__ipV) r.set("ip", __ipV);
        if (d.duration_ms) r.set("duration_ms", Number(d.duration_ms));
        if (d.upstream_cost) r.set("upstream_cost", Number(d.upstream_cost) || 0);
        if (d.upstream_raw) r.set("upstream_raw", String(d.upstream_raw).substring(0, 2000));
        $app.save(r);
      } catch (__lwErr) {
        try {
          $app
            .logger()
            .error(
              "writeLog-fail: " +
                String((__lwErr && __lwErr.message) || __lwErr) +
                " | user=" +
                String((d && d.user) || "") +
                " | model=" +
                String((d && d.model) || ""),
            );
        } catch (__x) {}
      }
    }
    function writeTxn(d) {
      try {
        var col = $app.findCollectionByNameOrId("transactions");
        var r = new Record(col);
        r.set("user", String(d.user || ""));
        r.set("type", String(d.type || ""));
        r.set("amount", Number(d.amount) || 0);
        if (d.model_slug) r.set("model_slug", String(d.model_slug));
        if (d.job_id) r.set("job_id", String(d.job_id));
        if (d.result_url) r.set("result_url", String(d.result_url));
        if (d.remark) r.set("remark", String(d.remark).substring(0, 500));
        $app.save(r);
        return r;
      } catch (_) {
        return null;
      }
    }
    function authBearer() {
      // 鉴权收口: 图片/视频生成（分镜设计、短片生成）只认控制台创建的豆芽 sk- API Key。
      // 支持 Authorization: Bearer sk-xxx 与 OpenAI 系的 X-Api-Key/x-api-key 两种头。
      // 不再接受网页登录 token、啄木鸟登录态、或直接填上游 RH Key。
      var info = ev.requestInfo();
      var h = info.headers || {};
      var authRaw =
        h["x-api-key"] ||
        h["X-Api-Key"] ||
        h["x_api_key"] ||
        h["authorization"] ||
        h["Authorization"] ||
        "";
      if (!authRaw)
        return {
          err: {
            status: 401,
            body: {
              error: {
                type: "invalid_request_error",
                message: "缺少 API Key，请在客户端配置控制台创建的 sk- 豆芽密钥",
              },
            },
          },
        };
      var mm = String(authRaw).match(/^Bearer\s+(.+)$/i);
      var sk = (mm ? mm[1] : String(authRaw)).trim();
      // 兼容部分客户端把 sk- 写成 sk_
      if (/^sk_[A-Za-z0-9_-]{8,}$/.test(sk)) sk = "sk-" + sk.substring(3);
      if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(sk)) {
        return {
          err: {
            status: 401,
            body: {
              error: {
                type: "invalid_api_key",
                message:
                  "API Key 格式非法，请填控制台创建的 sk- 豆芽密钥（不要填 RunningHub 登录态或网页登录 token）",
              },
            },
          },
        };
      }
      var kh = shaHex(sk);
      var rec = null;
      try {
        var found =
          $app.findRecordsByFilter("api_keys", "key_hash={:kh}", "-created", 1, 0, { kh: kh }) ||
          [];
        if (found.length) rec = found[0];
      } catch (_) {}
      if (!rec)
        return {
          err: {
            status: 401,
            body: { error: { type: "invalid_api_key", message: "API key 不存在或已撤销" } },
          },
        };
      if (String(rec.get("status")) !== "enabled")
        return {
          err: {
            status: 403,
            body: { error: { type: "api_key_disabled", message: "API key 已禁用" } },
          },
        };
      var wl = String(rec.get("ip_whitelist") || "").trim();
      if (wl) {
        var remote = String(ev.request.remoteAddr || "");
        var clientIp = remote.split(":")[0];
        var list = wl.split(/[\n,]+/);
        var ok = false;
        for (var ii = 0; ii < list.length; ii++) {
          if (list[ii].trim() === clientIp) {
            ok = true;
            break;
          }
        }
        if (!ok)
          return {
            err: {
              status: 403,
              body: { error: { type: "ip_not_allowed", message: "IP 不在白名单内" } },
            },
          };
      }
      return { rec: rec };
    }
    // 滑动窗口限流：每个 key 每分钟最多 600 次调用（约每秒 10 次提交），足以吃满企业级 100 并发，同时仍能挡住异常盗刷
    function rateLimitCheck(keyRec) {
      try {
        var kid = String(keyRec.id || keyRec.get("id") || "k");
        var now = Math.floor(new Date().getTime() / 1000);
        var st = $app.store();
        var rk = "rl:" + kid;
        var bucket = st.has(rk) ? st.get(rk) : { windowStart: now, count: 0 };
        if (now - bucket.windowStart >= 60) {
          bucket.windowStart = now;
          bucket.count = 0;
        }
        bucket.count += 1;
        st.set(rk, bucket);
        if (bucket.count > 600)
          return {
            err: {
              status: 429,
              body: {
                error: {
                  type: "rate_limit_exceeded",
                  message: "调用过于频繁，请稍后再试（每分钟最多 600 次）",
                },
              },
            },
          };
        return { ok: true };
      } catch (_) {
        return { ok: true };
      }
    }
    function modelAllowed(keyRec, modelSlug) {
      var group = String(keyRec.get("group") || "all");
      if (group === "all") return true;
      var cfg0 = CATALOG[modelSlug];
      // 贰春动态目录模型不在 CATALOG 里：受限分组（image/video）需按 erchun_models 表的实际类型放行，
      // 否则 video/image 分组密钥会把这些模型全部误判为无权调用（2026-10-28 修复）。
      if (!cfg0 && /^erchun-/i.test(String(modelSlug || ""))) {
        try {
          var __ecA = $app.findFirstRecordByData("erchun_models", "slug", String(modelSlug || "").toLowerCase());
          if (__ecA && !!__ecA.get("active")) {
            var __ecKg = String(__ecA.get("output_type") || "image") === "video" ? "video" : "image";
            if (group === "image" || group === "video") return __ecKg === group;
            cfg0 = { kind: __ecKg }; // custom 分组继续走下方 group_models 白名单
          }
        } catch (_) {}
      }
      if (!cfg0) return false;
      if (group === "image") return cfg0.kind === "image";
      if (group === "video") return cfg0.kind === "video";
      if (group === "custom") {
        var gm = keyRec.get("group_models") || [];
        if (Array.isArray(gm)) return gm.indexOf(modelSlug) >= 0;
        if (typeof gm === "string") {
          try {
            var a = JSON.parse(gm);
            return Array.isArray(a) && a.indexOf(modelSlug) >= 0;
          } catch (_) {}
        }
      }
      return false;
    }
    function runRh(modelSlug, b, timeoutMs) {
      var cfg0 = CATALOG[modelSlug];
      var p0 = PARAMS[modelSlug] || { scalar: [], media: [] };
      var payload = {
        appCode: "vibex",
        vibexAppId: $os.getenv("VIBEX_APP_ID") || "app-97b9c39d5cc44f92868206b9027e648c",
      };
      // 图生图上游使用 aspectRatio，不使用 size。兼容 snake_case；显式比例优先于
      // OpenAI 客户端常自动附带的默认 size=1024x1024，避免用户选择的横向比例被覆盖。
      if (
        (b.aspectRatio === undefined ||
          b.aspectRatio === null ||
          b.aspectRatio === "" ||
          b.aspectRatio === "empty") &&
        b.aspect_ratio
      ) {
        b.aspectRatio = String(b.aspect_ratio);
      }
      var __explicitAspectRatio = !(
        b.aspectRatio === undefined ||
        b.aspectRatio === null ||
        b.aspectRatio === "" ||
        b.aspectRatio === "empty"
      );
      var prompt = String(b.prompt || "").trim();
      if (!prompt)
        return {
          error: {
            status: 400,
            body: { error: { type: "invalid_request_error", message: "prompt 必填" } },
          },
        };
      if (prompt.length > 8000) prompt = prompt.substring(0, 8000);
      payload.prompt = prompt;
      var scs = p0.scalar || [];
      for (var si = 0; si < scs.length; si++) {
        var p1 = scs[si];
        var n1 = p1.name;
        var v1;
        if (p1.type === "bool") v1 = b[n1] === undefined || b[n1] === null ? !!p1.def : !!b[n1];
        else if (p1.type === "number")
          v1 = b[n1] === undefined || b[n1] === null ? Number(p1.def) : Number(b[n1]);
        else if (p1.enum) {
          var rw = String(
            b[n1] === undefined || b[n1] === null || b[n1] === "" || b[n1] === "empty"
              ? p1.def || ""
              : b[n1],
          );
          if (p1.enum.indexOf(rw) < 0) rw = String(p1.def || p1.enum[0] || "");
          v1 = rw;
        } else v1 = String(b[n1] === undefined || b[n1] === null ? "" : b[n1]);
        // "empty" / 空串表示客户端不指定该参数（如比例自适应），直接省略让上游用默认值，
        // 否则上游会报 "value empty is not in the allowed options" 502。
        if (v1 === "" || v1 === "empty") continue;
        // conversionSlots 上游要求是数组（list），不能传字符串，否则报
        // "field 'conversionSlots' must be a list, but got java.lang.String"。
        // 这里把单个枚举值包成数组；若客户端已传数组则直接用。
        if (n1 === "conversionSlots") {
          if (Array.isArray(v1)) payload[n1] = v1;
          else payload[n1] = [String(v1)];
          continue;
        }
        payload[n1] = v1;
      }
      if (b.size) {
        var sz = String(b.size).toLowerCase().replace("*", "x");
        // size 只作为旧客户端兼容输入；显式比例存在时绝不覆盖。
        if (!__explicitAspectRatio) {
          if (sz === "1024x1024") payload.aspectRatio = "1:1";
          else if (sz === "1792x1024" || sz === "1920x1080" || sz === "1536x864")
            payload.aspectRatio = "16:9";
          else if (sz === "1024x1792" || sz === "1080x1920" || sz === "864x1536")
            payload.aspectRatio = "9:16";
          else if (sz === "1536x1024") payload.aspectRatio = "3:2";
          else if (sz === "1024x1536") payload.aspectRatio = "2:3";
        }
        if (!payload.resolution && (sz === "1024x1024" || sz === "1024x1536" || sz === "1536x1024"))
          payload.resolution = "1k";
      }
      var __consumedMedia = {};
      var mds = p0.media || [];
      for (var mj = 0; mj < mds.length; mj++) {
        var mm0 = mds[mj];
        var mn = mm0.name;
        // 兼容多种客户端字段名（焕影/啄木鸟漫剧/OpenAI/Stable Diffusion 风格都认）。
        // 按媒体类型给一组别名，seedance 多模态视频支持图片/视频/音频三类参考。
        var __candMap = {
          imageUrls: [
            "imageUrls",
            "image_urls",
            "images",
            "image",
            "imageUrl",
            "image_url",
            "init_image",
            "reference_image",
            "reference_images",
          ],
          videoUrls: [
            "videoUrls",
            "video_urls",
            "videos",
            "video",
            "videoUrl",
            "video_url",
            "reference_video",
            "reference_videos",
          ],
          audioUrls: [
            "audioUrls",
            "audio_urls",
            "audios",
            "audio",
            "audioUrl",
            "audio_url",
            "reference_audio",
            "reference_audios",
            "soundUrls",
            "sound_urls",
          ],
        };
        var raw = null;
        var __cands = __candMap[mn] ? __candMap[mn] : [mn];
        if (__candMap[mn] && __candMap[mn].indexOf(mn) < 0) __cands = [mn].concat(__candMap[mn]);
        for (var __ci = 0; __ci < __cands.length; __ci++) {
          var __cn = __cands[__ci];
          if (b[__cn] !== undefined && b[__cn] !== null && b[__cn] !== "") {
            // 同类媒体的所有非空别名字段都计为「已消费」：客户端常把同一素材
            // 同时写进多个字段名（如 imageUrl/image_url/init_image 齐发），
            // 重复写法不是野字段，不应被后面的守卫误拦。
            __consumedMedia[__cn] = true;
            if (raw === null) raw = b[__cn];
          }
        }
        var urls = [];
        if (Array.isArray(raw)) {
          for (var ai = 0; ai < raw.length; ai++) {
            var av = String(raw[ai] || "").trim();
            if (av) urls.push(av);
          }
        } else if (typeof raw === "string" && raw.trim()) {
          // 可能是逗号分隔的多个地址，或 JSON 数组字符串
          var __st = raw.trim();
          if (__st.charAt(0) === "[" && __st.charAt(__st.length - 1) === "]") {
            try {
              var __ja = JSON.parse(__st);
              if (Array.isArray(__ja)) {
                for (var __ji = 0; __ji < __ja.length; __ji++) {
                  var __jv = String(__ja[__ji] || "").trim();
                  if (__jv) urls.push(__jv);
                }
              }
            } catch (_) {
              for (var __pi = 0; __pi < raw.split(",").length; __pi++) {
                var __ppv = raw.split(",")[__pi].trim();
                if (__ppv) urls.push(__ppv);
              }
            }
          } else {
            var parts = raw.split(",");
            for (var pi = 0; pi < parts.length; pi++) {
              var pv = parts[pi].trim();
              if (pv) urls.push(pv);
            }
          }
        }
        if (urls.length) {
          if (mm0.multiple) payload[mn] = urls;
          else payload[mn] = urls[0];
        }
      }
      // 未声明媒体字段显式报错（2026-10-28）：往「只收首尾帧」的图生视频通道塞参考图时，
      // 旧行为是静默丢弃 → 上游只收到首帧，用户白花钱且无从排查（参考图 @图片N 锚定全空）。
      // 现在提交前拦截：明确告知该通道接受哪些媒体字段，并建议支持多图参考的兄弟通道。
      var __mediaAliasSet = (function () {
        var s = {};
        var lists = [
          ["imageUrls", "image_urls", "images", "image", "imageUrl", "image_url", "init_image", "reference_image", "reference_images"],
          ["videoUrls", "video_urls", "videos", "video", "videoUrl", "video_url", "reference_video", "reference_videos"],
          ["audioUrls", "audio_urls", "audios", "audio", "audioUrl", "audio_url", "reference_audio", "reference_audios", "soundUrls", "sound_urls"],
        ];
        for (var li = 0; li < lists.length; li++)
          for (var wi = 0; wi < lists[li].length; wi++) s[lists[li][wi]] = true;
        var decl = p0.media || [];
        for (var di = 0; di < decl.length; di++) s[String(decl[di].name)] = true;
        return s;
      })();
      var __stray = [];
      var __bk = Object.keys(b);
      for (var bi = 0; bi < __bk.length; bi++) {
        var bkn = __bk[bi];
        if (!__mediaAliasSet[bkn] || __consumedMedia[bkn]) continue;
        var bkv = b[bkn];
        var __nonEmpty =
          Array.isArray(bkv)
            ? bkv.length > 0
            : typeof bkv === "string"
              ? String(bkv).trim() !== "" && String(bkv).trim() !== "[]"
              : !!bkv;
        if (__nonEmpty) __stray.push(bkn);
      }
      if (__stray.length) {
        var __accept = [];
        var __declM = p0.media || [];
        for (var mi3 = 0; mi3 < __declM.length; mi3++) __accept.push(String(__declM[mi3].name));
        var __hint = "";
        if (/-image-to-video$/.test(String(modelSlug))) {
          var __sib = String(modelSlug).replace(/-image-to-video$/, "-multimodal-video");
          if (CATALOG[__sib]) __hint = "；如需多张参考图/角色锚定，请改用模型 " + __sib + "（支持 imageUrls 多图参考）";
        }
        return {
          error: {
            status: 400,
            body: {
              error: {
                type: "unsupported_media_param",
                message:
                  "模型 " + modelSlug + " 不支持字段 " + __stray.join(", ") +
                  "（该通道媒体入参仅 " + (__accept.length ? __accept.join(", ") : "无") + "）" + __hint,
              },
            },
          },
        };
      }
      // 2026-10-27 站长策略：解除多模态参考数量的本地拦截，一律带上转上游，
      // 超限由上游拒绝并透传失败原因（预扣自动原路退回）。
      var ep = String(cfg0.endpoint);
      if (ep.charAt(0) !== "/") ep = "/openapi/v2/" + ep.replace(/^\/?openapi\/v2\//, "");
      var __mediaBase = "";
      try {
        var __mb = $app.findFirstRecordByData(
          "site_settings",
          "key",
          "DOUYAAI_MEDIA_UPSTREAM_BASE_URL",
        );
        if (__mb) __mediaBase = String(__mb.get("value") || "");
      } catch (__e1) {}
      if (!__mediaBase) {
        try {
          __mediaBase = $os.getenv("DOUYAAI_MEDIA_UPSTREAM_BASE_URL") || "";
        } catch (__e2) {}
      }
      var upstreamBaseUrl = String(__mediaBase || "https://www.runninghub.ai").replace(/\/+$/, "");
      // ---- 本地 URL 自动回源 ----
      // 焕影客户端可能传 http://127.0.0.1:7000/api/files/... 这类内网地址，
      // 上游公网服务器访问不到。这里从本机 PocketBase 把文件下载回来，再重新上传
      // 到 RunningHub 媒体接口换成公网 download_url，保证上游能拉到参考素材。
      function __isLocalMediaUrl(u) {
        if (!u || typeof u !== "string") return false;
        var v = u.toLowerCase();
        if (v.indexOf("localhost") >= 0) return true;
        if (v.indexOf("127.0.0.1") >= 0) return true;
        if (v.indexOf("0.0.0.0") >= 0) return true;
        if (v.indexOf("192.168.") >= 0) return true;
        if (v.indexOf("10.") === 7 || v.indexOf("10.") === 8) return true;
        if (v.indexOf("/__pb/") >= 0 && v.indexOf("/api/files/") >= 0) return true;
        if (v.indexOf("/api/files/") === 0) return true;
        if (v.charAt(0) === "/") return true;
        return false;
      }
      function __toLocalFetchUrl(u) {
        var s = String(u);
        var fi = s.indexOf("/api/files/");
        if (fi >= 0) return "http://127.0.0.1:7000" + s.substring(fi);
        var pi = s.indexOf("/__pb/");
        if (pi >= 0) return "http://127.0.0.1:7000" + s.substring(pi + 6);
        return s;
      }
      function __reuploadLocalUrl(u, upKey, upBase) {
        try {
          var fetchUrl = __toLocalFetchUrl(u);
          var dl = $http.send({ url: fetchUrl, method: "GET", timeout: 30 });
          if (!dl || dl.statusCode < 200 || dl.statusCode >= 300) return "";
          var bytes = dl.raw;
          if (!bytes) return "";
          var ct = "application/octet-stream";
          try {
            var dh = dl.headers || {};
            ct =
              String(dh["Content-Type"] || dh["content-type"] || "application/octet-stream")
                .split(";")[0]
                .trim() || "application/octet-stream";
          } catch (_) {}
          var fname = "";
          try {
            var qidx = fetchUrl.indexOf("?");
            var pu = qidx >= 0 ? fetchUrl.substring(0, qidx) : fetchUrl;
            var sidx = pu.lastIndexOf("/");
            if (sidx >= 0) fname = decodeURIComponent(pu.substring(sidx + 1));
            if (fname && fname.indexOf(".") < 0) fname = "";
          } catch (_) {}
          if (!fname) {
            var ext = "bin";
            if (ct.indexOf("jpeg") >= 0 || ct.indexOf("jpg") >= 0) ext = "jpg";
            else if (ct.indexOf("png") >= 0) ext = "png";
            else if (ct.indexOf("webp") >= 0) ext = "webp";
            else if (ct.indexOf("gif") >= 0) ext = "gif";
            else if (ct.indexOf("bmp") >= 0) ext = "bmp";
            else if (ct.indexOf("mp4") >= 0) ext = "mp4";
            else if (ct.indexOf("quicktime") >= 0) ext = "mov";
            else if (ct.indexOf("webm") >= 0) ext = "webm";
            else if (ct.indexOf("mp3") >= 0) ext = "mp3";
            else if (ct.indexOf("wav") >= 0) ext = "wav";
            else if (ct.indexOf("m4a") >= 0) ext = "m4a";
            fname = "ref." + ext;
          }
          var upFile = $filesystem.fileFromBytes(bytes, fname);
          var uf = new FormData();
          uf.append("file", upFile);
          uf.append("apiKey", upKey);
          var ur = $http.send({
            url: upBase + "/openapi/v2/media/upload/binary",
            method: "POST",
            headers: { Authorization: "Bearer " + upKey },
            body: uf,
            timeout: 120,
          });
          var ut = ur && typeof ur.raw === "string" ? ur.raw : "";
          var uj = null;
          try {
            uj = JSON.parse(ut);
          } catch (_) {}
          var ud = uj && uj.data ? uj.data : uj;
          var durl = ud && (ud.download_url || ud.downloadUrl);
          return durl ? String(durl) : "";
        } catch (e) {
          return "";
        }
      }
      var __mediaUrlFields = [
        "imageUrls",
        "videoUrls",
        "audioUrls",
        "image",
        "video",
        "audio",
        "imageUrl",
        "videoUrl",
        "audioUrl",
        "init_image",
        "reference_image",
        "reference_images",
        "reference_video",
        "reference_videos",
        "reference_audio",
        "reference_audios",
      ];
      var __needReupload = false;
      for (var __mi = 0; __mi < __mediaUrlFields.length; __mi++) {
        var __mvCheck = payload[__mediaUrlFields[__mi]];
        if (typeof __mvCheck === "string" && __isLocalMediaUrl(__mvCheck)) {
          __needReupload = true;
          break;
        }
        if (Object.prototype.toString.call(__mvCheck) === "[object Array]") {
          for (var __mjCheck = 0; __mjCheck < __mvCheck.length; __mjCheck++) {
            if (
              typeof __mvCheck[__mjCheck] === "string" &&
              __isLocalMediaUrl(__mvCheck[__mjCheck])
            ) {
              __needReupload = true;
              break;
            }
          }
          if (__needReupload) break;
        }
      }
      if (__needReupload) {
        var __upKeyLocal = "";
        try {
          var __uidLocal = String(
            typeof uid !== "undefined" && uid
              ? uid
              : keyRec && keyRec.get
                ? keyRec.get("user")
                : "",
          );
          if (__uidLocal) {
            var __poolLocal =
              $app.findRecordsByFilter(
                "rh_key_pool",
                "assigned_to={:u} && status={:s}",
                "-assigned_at",
                50,
                0,
                { u: __uidLocal, s: "assigned" },
              ) || [];
            for (var __plI = 0; __plI < __poolLocal.length; __plI++) {
              var __plB = "";
              try { __plB = String(__poolLocal[__plI].get("upstream_base") || ""); } catch (_) {}
              if (__plB === "erchun" || __plB === "omni") continue; // 渠道隔离：RH 只取 RH Key（2026-10-28）
              __upKeyLocal = String(__poolLocal[__plI].get("key_value") || "");
              if (__upKeyLocal) break;
            }
          }
        } catch (_) {}
        // 2026-11-19 新规则：废除自动认领——名下无 Key 一律明确报「未绑定上游 Key」，由管理员统一配置，系统绝不自动补 Key。
        if (!__upKeyLocal) {
          try {
            if (false && __uidLocal) {
              var __reLocal =
                $app.findRecordsByFilter(
                  "rh_key_pool",
                  "assigned_to={:u} && status={:s}",
                  "-assigned_at",
                  50,
                  0,
                  { u: __uidLocal, s: "assigned" },
                ) || [];
              for (var __rlI = 0; __rlI < __reLocal.length; __rlI++) {
                var __rlB = "";
                try { __rlB = String(__reLocal[__rlI].get("upstream_base") || ""); } catch (_) {}
                if (__rlB === "erchun" || __rlB === "omni") continue; // 渠道隔离（2026-10-28）
                __upKeyLocal = String(__reLocal[__rlI].get("key_value") || "");
                if (__upKeyLocal) {
                  try {
                    if (__rlB && __rlB !== "omni") upstreamBaseUrl = __rlB.replace(/\/+$/, "");
                  } catch (_) {}
                  break;
                }
              }
              if (!__upKeyLocal) {
                var __freeLocal =
                  $app.findRecordsByFilter("rh_key_pool", "status={:s}", "created", 50, 0, {
                    s: "free",
                  }) || [];
                var __flk = null;
                for (var __flI = 0; __flI < __freeLocal.length; __flI++) {
                  var __flB = "";
                  try { __flB = String(__freeLocal[__flI].get("upstream_base") || ""); } catch (_) {}
                  if (__flB === "erchun" || __flB === "omni") continue; // 渠道隔离（2026-10-28）
                  __flk = __freeLocal[__flI];
                  break;
                }
                if (__flk) {
                  var __flUname = __uidLocal;
                  try {
                    var __flDu = $app.findRecordById("douya_users", __uidLocal);
                    if (__flDu) __flUname = String(__flDu.get("username") || __uidLocal);
                  } catch (_) {}
                  __flk.set("status", "assigned");
                  __flk.set("assigned_to", __uidLocal);
                  __flk.set("assigned_user", __flUname);
                  __flk.set("assigned_at", new Date().toISOString());
                  try {
                    __flk.set(
                      "api_key_id",
                      String((keyRec && (keyRec.id || (keyRec.get && keyRec.get("id")))) || ""),
                    );
                  } catch (_) {}
                  $app.save(__flk);
                  __upKeyLocal = String(__flk.get("key_value") || "");
                  try {
                    var __pbF = String(__flk.get("upstream_base") || "");
                    if (__pbF && __pbF !== "omni" && __pbF !== "erchun") upstreamBaseUrl = __pbF.replace(/\/+$/, "");
                  } catch (_) {}
                }
              }
            }
          } catch (_) {}
        }
        // 兜底单钥已彻底废除：名下无绑定且池无空闲时直接明确报错，绝不使用任何共享位置的单钥。
        if (!__upKeyLocal) {
          return {
            error: {
              status: 503,
              body: {
                error: {
                  type: "key_pool_exhausted",
                  message:
                    __balReleaseHint(__uidLocal) ||
                    "该账号未绑定上游 Key，且 Key 池暂无空闲 Key，请联系管理员绑定后重试",
                },
                fingerprint: "key_pool_exhausted",
                type: "error",
              },
            },
          };
        }
        for (var __ri = 0; __ri < __mediaUrlFields.length; __ri++) {
          var __rf = __mediaUrlFields[__ri];
          var __rv = payload[__rf];
          if (typeof __rv === "string" && __isLocalMediaUrl(__rv)) {
            var __replaced = __reuploadLocalUrl(__rv, __upKeyLocal, upstreamBaseUrl);
            if (__replaced) payload[__rf] = __replaced;
            else
              return {
                error: {
                  status: 400,
                  body: {
                    error: {
                      type: "local_file_unreachable",
                      message: "本地参考文件无法读取：" + String(__rv).substring(0, 120),
                    },
                    message: "本地参考文件无法读取，请确认文件已上传到资产库",
                  },
                },
              };
          } else if (Object.prototype.toString.call(__rv) === "[object Array]") {
            for (var __rj = 0; __rj < __rv.length; __rj++) {
              if (typeof __rv[__rj] === "string" && __isLocalMediaUrl(__rv[__rj])) {
                var __repArr = __reuploadLocalUrl(__rv[__rj], __upKeyLocal, upstreamBaseUrl);
                if (__repArr) __rv[__rj] = __repArr;
                else
                  return {
                    error: {
                      status: 400,
                      body: {
                        error: {
                          type: "local_file_unreachable",
                          message: "本地参考文件无法读取：" + String(__rv[__rj]).substring(0, 120),
                        },
                        message: "本地参考文件无法读取，请确认文件已上传到资产库",
                      },
                    },
                  };
              }
            }
          }
        }
      }
      var rhKey = "";
      var __leaseStore = $app.store();
      var __leaseCounterKey = "";
      var __leaseHeld = false;
      // 2026-11-19 新规则：废除「兜底1 自动认领」——无 Key 的用户不再自动占池，
      // 由下方负载均衡取不到 Key 时明确报「未绑定上游 Key」，等管理员配置。
      var __acquireUid = "";
      try {
        __acquireUid = String(
          (typeof uid !== "undefined" && uid) ||
            (keyRec && keyRec.get && keyRec.get("user")) ||
            "",
        );
      } catch (_) {}
      if (false && __acquireUid) {
        try {
          var __existingAssigned =
            $app.findRecordsByFilter(
              "rh_key_pool",
              "assigned_to={:u} && status={:s}",
              "-assigned_at",
              1,
              0,
              { u: __acquireUid, s: "assigned" },
            ) || [];
          if (!__existingAssigned.length) {
            var __assignLockKey = "rh_pool_assign_lock:" + __acquireUid;
            if (!__leaseStore.has(__assignLockKey)) {
              __leaseStore.set(__assignLockKey, "1");
              try {
                var __recheckAssigned =
                  $app.findRecordsByFilter(
                    "rh_key_pool",
                    "assigned_to={:u} && status={:s}",
                    "-assigned_at",
                    1,
                    0,
                    { u: __acquireUid, s: "assigned" },
                  ) || [];
                if (!__recheckAssigned.length) {
                  var __freeOne =
                    $app.findRecordsByFilter("rh_key_pool", "status={:s}", "created", 1, 0, {
                      s: "free",
                    }) || [];
                  if (__freeOne.length) {
                    var __fk = __freeOne[0];
                    var __uname0 = __acquireUid;
                    try {
                      var __du0 = $app.findRecordById("douya_users", __acquireUid);
                      if (__du0) __uname0 = String(__du0.get("username") || __acquireUid);
                    } catch (_) {}
                    __fk.set("status", "assigned");
                    __fk.set("assigned_to", __acquireUid);
                    __fk.set("assigned_user", __uname0);
                    __fk.set("assigned_at", new Date().toISOString());
                    try {
                      __fk.set(
                        "api_key_id",
                        String(
                          (keyRec && (keyRec.id || (keyRec.get && keyRec.get("id")))) || "",
                        ),
                      );
                    } catch (_) {}
                    $app.save(__fk);
                  }
                }
              } finally {
                try {
                  __leaseStore.remove(__assignLockKey);
                } catch (_) {}
              }
            }
          }
        } catch (_) {}
      }
      // 并发限制已全部交给本地 App 执行：服务端不再排队、不再设每 Key 上限。
      // 名下通道只做一次负载均衡，选在途最少的一把，选完立即放行。
      var __uidForKey = "";
      try {
        __uidForKey = String(
          typeof uid !== "undefined" && uid
            ? uid
            : keyRec && keyRec.get
              ? keyRec.get("user")
              : "",
        );
      } catch (__eU) {
        __uidForKey = "";
      }
      if (!__uidForKey) {
        try {
          __uidForKey = String(keyRec.get("user") || "");
        } catch (__eU2) {}
      }
      var __pool = [];
      try {
        if (__uidForKey)
          __pool =
            $app.findRecordsByFilter(
              "rh_key_pool",
              "assigned_to={:u} && status={:s}",
              "assigned_at",
              200,
              0,
              { u: String(__uidForKey), s: "assigned" },
            ) || [];
      } catch (__eP) {
        __pool = [];
      }
      // 任务映射：名下通道按绑定顺序「填满第一把再用下一把」——第一把在跑达到 5 个后溢出到第二把，
      // 以此类推。若所有通道都已达到 5 个（本地 App 失控多发），服务端不拒绝，退化为选在途最少的一把放行。
      var __perKeySoftCap = 5;
      var __candidateKey = "",
        __candidateId = "",
        __candidateCount = 0;
      var __fallbackCount = 1e12,
        __fbKey = "",
        __fbId = "";
      for (var __ki = 0; __ki < __pool.length; __ki++) {
        var __kv = String(__pool[__ki].get("key_value") || "");
        var __bseR = "";
        try { __bseR = String(__pool[__ki].get("upstream_base") || ""); } catch (_) {}
        if (__bseR === "erchun" || __bseR === "omni") continue; // 渠道隔离（2026-10-28）
        var __krid = String(
          __pool[__ki].id || (__pool[__ki].get && __pool[__ki].get("id")) || "",
        );
        if (!__kv || !__krid) continue;
        var __ck0 = "rh_upstream_inflight:" + __krid,
          __cnt0 = 0;
        try {
          __cnt0 = Number(__leaseStore.has(__ck0) ? __leaseStore.get(__ck0) : 0) || 0;
        } catch (_) {
          __cnt0 = 0;
        }
        if (__cnt0 < __perKeySoftCap && !__candidateKey) {
          __candidateKey = __kv;
          __candidateId = __krid;
          __candidateCount = __cnt0;
        }
        if (__cnt0 < __fallbackCount) {
          __fallbackCount = __cnt0;
          __fbKey = __kv;
          __fbId = __krid;
        }
      }
      if (!__candidateKey && __fbKey) {
        __candidateKey = __fbKey;
        __candidateId = __fbId;
        __candidateCount = __fallbackCount;
      }
      if (__candidateKey && __candidateId) {
        rhKey = __candidateKey;
        try {
          var __pinRecM = $app.findRecordById("rh_key_pool", String(__candidateId));
          if (__pinRecM) {
            var __pinM = String(__pinRecM.get("upstream_base") || "");
            if (__pinM && __pinM !== "omni" && __pinM !== "erchun") upstreamBaseUrl = __pinM.replace(/\/+$/, "");
          }
        } catch (_) {}
        __leaseCounterKey = "rh_upstream_inflight:" + __candidateId;
        try {
          __leaseStore.set(__leaseCounterKey, __candidateCount + 1);
        } catch (_) {}
      }
      if (!rhKey) {
        // 退款统一由外层 result.error 处理（此处若再退款会双重退款虚增余额）。
        return {
          error: {
            status: 503,
            body: {
              error: {
                type: "key_pool_exhausted",
                message:
                  __balReleaseHint(__uidForKey) ||
                  "该账号未绑定上游 Key，且 Key 池暂无空闲 Key，请联系管理员绑定后重试",
                fingerprint: "no_bound_upstream_key",
              },
              message:
                __balReleaseHint(__uidForKey) ||
                "该账号未绑定上游 Key，且 Key 池暂无空闲 Key，请联系管理员绑定后重试",
              fingerprint: "no_bound_upstream_key",
              type: "error",
            },
          },
        };
      }
      function __releaseUpstreamLease() {
        if (!__leaseCounterKey) return;
        try {
          var __curLease =
            Number(__leaseStore.has(__leaseCounterKey) ? __leaseStore.get(__leaseCounterKey) : 0) ||
            0;
          __leaseStore.set(__leaseCounterKey, Math.max(0, __curLease - 1));
        } catch (_) {}
        __leaseCounterKey = "";
      }
      var t0 = new Date().getTime();
      function isBusyMsg(s) {
        var x = String(s || "").toLowerCase();
        return (
          x.indexOf("busy") >= 0 ||
          x.indexOf("负载") >= 0 ||
          x.indexOf("稍后") >= 0 ||
          x.indexOf("congestion") >= 0 ||
          x.indexOf("too many") >= 0
        );
      }
      var sr = null,
        sraw = "",
        sp = null,
        em0 = "";
      for (var __try = 0; __try < 2; __try++) {
        try {
          sr = $http.send({
            url: upstreamBaseUrl + ep,
            method: "POST",
            headers: { Authorization: "Bearer " + rhKey, "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            timeout: 30,
          });
        } catch (__netErr) {
          // 提交请求抛异常（30s 超时/连接重置/DNS 抖动）不再静默冒泡成「上游异常退款」：
          // 先退避重试一次，仍失败则按普通错误分支返回结构化 502（错误详情会随日志入库）。
          sr = null;
          sp = null;
          sraw = String((__netErr && __netErr.message) || __netErr || "network_error");
          em0 = "上游连接异常: " + sraw;
          if (__try === 0) {
            try {
              sleep(1500);
            } catch (_) {}
            continue;
          }
          break;
        }
        sraw = resText(sr);
        sp = null;
        try {
          sp = JSON.parse(sraw);
        } catch (_) {}
        if (sr && sr.statusCode >= 200 && sr.statusCode < 300 && sp && sp.taskId) break;
        em0 =
          (sp &&
            (sp.errorMsg || sp.errorMessage || sp.message || (sp.error && sp.error.message))) ||
          sraw ||
          "上游提交失败";
        if (__try === 0 && isBusyMsg(em0)) {
          try {
            sleep(1500);
          } catch (_) {}
          continue;
        }
        break;
      }
      if (!sr || sr.statusCode < 200 || sr.statusCode >= 300) {
        __releaseUpstreamLease();
        var __m1 = String(em0 || sraw || "上游提交失败").substring(0, 500);
        return {
          error: {
            status: 502,
            body: {
              error: { type: "upstream_error", message: __m1, fingerprint: fp0(__m1) },
              message: __m1,
            },
          },
        };
      }
      if (!sp || !sp.taskId) {
        __releaseUpstreamLease();
        var __m2 = String(em0 || sraw || "上游未返回 taskId").substring(0, 500);
        return {
          error: {
            status: 502,
            body: {
              error: { type: "upstream_error", message: __m2, fingerprint: fp0(__m2) },
              message: __m2,
            },
          },
        };
      }
      var tid = String(sp.taskId);
      var deadline = t0 + (timeoutMs || 240000);
      var outs = [];
      var le = "";
      var __isVideo = cfg0 && String(cfg0.kind) === "video";
      // 一拿到上游任务 ID 就立刻登记待结算（即使后面请求被网关 504 断开，任务也已在库里，可被「恢复丢失」找回）。
      try {
        var __pcol0 = null;
        try {
          __pcol0 = $app.findCollectionByNameOrId("video_pending_jobs");
        } catch (_) {}
        if (__pcol0) {
          var __exist0 = null;
          try {
            __exist0 = $app.findFirstRecordByData("video_pending_jobs", "rh_task_id", tid);
          } catch (_) {}
          if (!__exist0) {
            // uid / minCost / discount / duration 在闭包里可用（makeGen 回调作用域）
            var __uid0 = "";
            try {
              __uid0 = String(
                typeof uid !== "undefined" && uid
                  ? uid
                  : keyRec && keyRec.get
                    ? keyRec.get("user")
                    : "",
              );
            } catch (_) {}
            var __mc0 = typeof minCost !== "undefined" ? Number(minCost) : 0;
            var __disc0 = typeof discount !== "undefined" ? Number(discount) : 1.0;
            var __dur0 = typeof duration !== "undefined" ? Number(duration) : 0;
            var __bu0 = typeof billUnit === "function" ? billUnit(modelSlug) : "call";
            var __pp0 = "";
            try {
              __pp0 = String((typeof body !== "undefined" && body.prompt) || "").substring(0, 200);
            } catch (_) {}
            var __pr0 = new Record(__pcol0);
            __pr0.set("rh_task_id", tid);
            __pr0.set("user", __uid0);
            __pr0.set(
              "key_id",
              String((keyRec && (keyRec.id || (keyRec.get && keyRec.get("id")))) || ""),
            );
            try {
              __pr0.set("key_prefix", String(keyRec.get("key_prefix") || ""));
            } catch (_) {}
            __pr0.set("model", typeof modelSlug !== "undefined" ? modelSlug : "");
            __pr0.set("rh_key_id", __candidateId);
            __pr0.set("status", "pending");
            __pr0.set("min_cost", __mc0);
            __pr0.set("discount", __disc0);
            __pr0.set("duration", __dur0);
            __pr0.set("media_kind", __isVideo ? "video" : "image");
            __pr0.set("billing_unit", __bu0);
            __pr0.set("prompt_preview", __pp0);
            __pr0.set("retry_count", 0);
            $app.save(__pr0);
          }
        }
      } catch (_) {}
      // 搭车取片心跳：距上轮对账超过 20 秒时，本请求顺带触发一轮轻量取片对账（?cap=15）。
      // 2026年12月资损防控：节流 120s→20s、cap 3→15，配合取单侧阶梯退避加快慢任务取片。
      // 本运行时实测无可用定时器（cronAdd 不触发、无 setInterval），取片由流量驱动。
      try {
        var __rbNow = new Date().getTime();
        var __rbRec = null;
        try { __rbRec = $app.findFirstRecordByData("site_settings", "key", "RECON_LAST_TS"); } catch (_rbf) {}
        var __rbLast = __rbRec ? Number(__rbRec.get("value")) || 0 : 0;
        if (__rbNow - __rbLast > 20000) {
          if (__rbRec) { __rbRec.set("value", String(__rbNow)); } else {
            var __rbCol = $app.findCollectionByNameOrId("site_settings");
            __rbRec = new Record(__rbCol);
            __rbRec.set("key", "RECON_LAST_TS");
            __rbRec.set("value", String(__rbNow));
          }
          $app.save(__rbRec);
          try {
            $http.send({ url: "http://127.0.0.1:7000/api/admin/video-reconcile/run?cap=15", method: "POST", headers: { "x_internal_tick": "dyc-tick-2026" }, timeout: 100 });
          } catch (_rbh) {}
        }
      } catch (_rb0) {}
      // 同步阶段按完整窗口轮询（图片10分钟/视频20分钟）。若期间被网关断开，任务已在上面登记，可被找回。
      while (new Date().getTime() < deadline) {
        try {
          var pr = $http.send({
            url: upstreamBaseUrl + "/openapi/v2/query",
            method: "POST",
            headers: { Authorization: "Bearer " + rhKey, "Content-Type": "application/json" },
            body: JSON.stringify({ taskId: tid }),
            timeout: 30,
          });
          var pw = resText(pr);
          var pd = null;
          try {
            pd = JSON.parse(pw);
          } catch (_) {}
          if (pd) {
            var st = String(pd.status || "RUNNING").toUpperCase();
            if (st === "SUCCESS") {
              // 上游不同模型返回结构不一致：results / fileList / data / outputs 都可能装结果 URL，这里全部兜底解析，
              // 避免 RH 实际已出图但因字段名对不上被误判为「无结果」而报错却已扣费。
              function __collectUrl(v) {
                if (!v) return;
                if (typeof v === "string") {
                  var __t = v.trim();
                  if (/^https?:\/\//i.test(__t) || /^[a-z0-9][a-z0-9.+-]*:\/\//i.test(__t))
                    outs.push(normUrl(__t));
                  return;
                }
                if (Array.isArray(v)) {
                  for (var __ai = 0; __ai < v.length; __ai++) __collectUrl(v[__ai]);
                  return;
                }
                if (typeof v === "object") {
                  var __keys = [
                    "url",
                    "fileUrl",
                    "imageUrl",
                    "image_url",
                    "downloadUrl",
                    "download_url",
                    "cdnUrl",
                    "cdn_url",
                    "fullUrl",
                    "previewUrl",
                    "resultUrl",
                    "result_url",
                    "outputUrl",
                    "output_url",
                    "path",
                    "filePath",
                    "videoUrl",
                    "audioUrl",
                  ];
                  for (var __ki = 0; __ki < __keys.length; __ki++) {
                    var __vv = v[__keys[__ki]];
                    if (typeof __vv === "string" && __vv) {
                      outs.push(normUrl(__vv));
                    }
                  }
                }
              }
              var rs = pd.results || [];
              __collectUrl(rs);
              if (!outs.length) __collectUrl(pd.fileList || pd.file_list || []);
              if (!outs.length) __collectUrl(pd.outputs);
              if (!outs.length && pd.data) {
                var __d = pd.data;
                __collectUrl(__d);
                if (!outs.length && Array.isArray(__d)) __collectUrl(__d);
              }
              if (!outs.length && pd.result) __collectUrl(pd.result);
              if (!outs.length && pd.data && typeof pd.data === "object") {
                // 某些模型把 URL 直接塞在 data.url / data.imageUrl
                __collectUrl({
                  url: pd.data.url,
                  imageUrl: pd.data.imageUrl,
                  fileUrl: pd.data.fileUrl,
                  outputUrl: pd.data.outputUrl,
                });
              }
              // 去重
              var __seen = {};
              var __uniq = [];
              for (var __ui = 0; __ui < outs.length; __ui++) {
                if (!__seen[outs[__ui]]) {
                  __seen[outs[__ui]] = 1;
                  __uniq.push(outs[__ui]);
                }
              }
              outs = __uniq;
              var upCost = 0;
              if (pd.usage && Number(pd.usage.thirdPartyConsumeMoney) > 0)
                upCost = Number(pd.usage.thirdPartyConsumeMoney);
              if (!upCost && pd.usage && Number(pd.usage.consumeMoney) > 0)
                upCost = Number(pd.usage.consumeMoney);
              if (!upCost)
                [
                  "cost",
                  "price",
                  "amount",
                  "fee",
                  "billingAmount",
                  "actualCost",
                  "charge",
                  "credits",
                ].forEach(function (nm) {
                  if (upCost) return;
                  var v = pd[nm];
                  if (typeof v === "number" && v > 0) upCost = v;
                  if (!v || typeof v !== "object") return;
                  ["amount", "cost", "price", "fee", "value"].forEach(function (inner) {
                    if (!upCost && typeof v[inner] === "number" && v[inner] > 0) upCost = v[inner];
                  });
                });
              __releaseUpstreamLease();
              // 同步链路直接成功：标记待结算记录为 settled（对账服务就不会重复处理）
              try {
                var __done = $app.findFirstRecordByData("video_pending_jobs", "rh_task_id", tid);
                if (__done && String(__done.get("status")) === "pending") {
                  var __u0 = (outs[0] || "").toString();
                  __done.set("status", "settled");
                  __done.set("result_url", __u0.substring(0, 2048));
                  $app.save(__done);
                }
              } catch (_) {}
              return {
                outputs: outs,
                duration: new Date().getTime() - t0,
                upstreamCost: upCost,
                upstreamRaw: pd,
              };
            }
            if (st === "FAILED" || st === "CANCEL") {
              __releaseUpstreamLease();
              le = String(pd.errorMessage || pd.errorCode || pd.message || "生成失败");
              try {
                var __fail = $app.findFirstRecordByData("video_pending_jobs", "rh_task_id", tid);
                if (__fail && String(__fail.get("status")) === "pending") {
                  __fail.set("status", "failed");
                  __fail.set("last_error", le.substring(0, 200));
                  $app.save(__fail);
                }
              } catch (_) {}
              return {
                error: {
                  status: 502,
                  body: {
                    error: { type: "upstream_failed", message: le, fingerprint: fp0(le) },
                    message: le,
                  },
                },
              };
            }
          }
        } catch (_) {}
        try {
          sleep(3000);
        } catch (_) {}
      }
      // 同步窗口耗尽：任务仍在上游运行，保留在途计数，交给后台对账终态时释放（见下方说明）。
      // 图片/视频任务超过本次同步等待上限是正常现象（上游可能还在跑），不应当作失败退款。
      // 返回 pending 标记（含上游 taskId + 选中的 RH Key id），由主链路登记待结算记录，
      // 交给后台对账轮询上游、出片后自动补扣费；客户端也可用 /v1/tasks/{id} 主动找回。
      // 注意：这里不递减在途计数——任务仍在上游跑，计数由后台对账在终态时释放。
      return {
        pending: true,
        taskId: tid,
        rhKeyId: __candidateId,
        duration: new Date().getTime() - t0,
        media_kind: __isVideo ? "video" : "image",
      };
    }

    // ===== 贰春上游适配器（api.youkou.cc /v1 标准接口）：异步任务，返回结构与 runRh 对齐 =====
    // 2026-10 通道切换：新 Key + api.youkou.cc/v1 交付链路实测可用；
    // 旧 api.erchun.youkou.cc/v2 提交被上游「结果交付审核」拦截（409），不再使用。
    var EC_BASE = "https://api.youkou.cc";
    // 站点级上游 Key：站长在配置里统一填一把，贰春按规则全模型转发；读不到再退回会员维度。
    function ecSiteKeyE() {
      try {
        var bsK = $os.readFile("/workspace/app/project/vibex-capability-keys.json");
        var chK = [];
        for (var biK = 0; biK < bsK.length; biK++) chK.push(String.fromCharCode(bsK[biK] & 255));
        var jK = JSON.parse(chK.join(""));
        var eK = jK && jK.keys && jK.keys["youkou-openai-v1"];
        if (eK && String(eK.key || "")) return String(eK.key);
      } catch (_) {}
      return "";
    }
    function erchunErrE(st, ty, msg) {
      return {
        error: {
          status: st,
          body: { error: { type: ty, message: msg }, message: msg, fingerprint: ty + ":ec" },
        },
      };
    }
    function erchunMemberKeyE(uidStr) {
      var kE = "", idE = "";
      var uE = String(uidStr || "");
      var siteK = ecSiteKeyE();
      if (siteK) return { key: siteK, id: "site-erchun-key" };
      if (!uE) return { key: "", id: "" };
      try {
        var asgE =
          $app.findRecordsByFilter(
            "rh_key_pool",
            "assigned_to={:u} && status={:s}",
            "-assigned_at",
            50,
            0,
            { u: uE, s: "assigned" },
          ) || [];
        for (var aiE = 0; aiE < asgE.length; aiE++) {
          var bpE = "";
          try { bpE = String(asgE[aiE].get("upstream_base") || ""); } catch (_) {}
          if (bpE !== "erchun") continue;
          kE = String(asgE[aiE].get("key_value") || "");
          idE = String(asgE[aiE].id || "");
          if (kE) break;
        }
      } catch (_) {}
      // 2026-11-19 新规则：废除自动认领贰春 Key；无站点 Key 且名下无绑定则明确报未绑定。
      if (false && !kE) {
        try {
          var freeE =
            $app.findRecordsByFilter("rh_key_pool", "status={:s}", "created", 100, 0, {
              s: "free",
            }) || [];
          for (var fjE = 0; fjE < freeE.length; fjE++) {
            var bpF = "";
            try { bpF = String(freeE[fjE].get("upstream_base") || ""); } catch (_) {}
            if (bpF !== "erchun") continue;
            var fkE = freeE[fjE];
            var fkuE = uE;
            try {
              var fduE = $app.findRecordById("douya_users", uE);
              if (fduE) fkuE = String(fduE.get("username") || uE);
            } catch (_) {}
            fkE.set("status", "assigned");
            fkE.set("assigned_to", uE);
            fkE.set("assigned_user", fkuE);
            fkE.set("assigned_at", new Date().toISOString());
            $app.save(fkE);
            kE = String(fkE.get("key_value") || "");
            idE = String(fkE.id || "");
            if (kE) break;
          }
        } catch (_) {}
      }
      return { key: kE, id: idE };
    }
    function runErchun(slug, b, timeoutMs, uidStr, row) {
      var mkE = erchunMemberKeyE(uidStr);
      if (!mkE.key)
        return erchunErrE(503, "no_bound_upstream_key", "该账号未绑定二春通道 Key，请联系管理员绑定「贰春」Key 后重试");
      var oE = row.opts || {};
      var isSrE = row.sr === true; // DMC 视频超分（平台扩展）专用口径
      // 2026-10-27 站长策略：解除本地预拦截——余额够扣即无条件转发上游。
      // 提示词超长等一律交上游判定，上游拒绝时原因原样透传，预扣自动原路退回。
      var promptE = String(b.prompt || "").trim();
      var refsE = (function () {
        var im = [], vd = [], au = [];
        function addL(arr, x0) {
          var push1 = function (t1) {
            var s1 = String(t1 == null ? "" : t1).trim();
            if (s1 && arr.indexOf(s1) < 0) arr.push(s1);
          };
          if (x0 == null) return;
          if (Object.prototype.toString.call(x0) === "[object Array]") {
            for (var k1 = 0; k1 < x0.length; k1++) push1(x0[k1]);
          } else push1(x0);
        }
        addL(im, b.imageUrls); addL(im, b.images); addL(im, b.image); addL(im, b.imageUrl);
        addL(im, b.image_url); addL(im, b.init_image); addL(im, b.reference_image);
        addL(im, b.reference_images); addL(im, b.first_frame_url); addL(im, b.last_frame_url);
        addL(vd, b.videoUrls); addL(vd, b.videos); addL(vd, b.video); addL(vd, b.videoUrl);
        addL(vd, b.video_url); addL(vd, b.reference_video); addL(vd, b.reference_videos);
        addL(au, b.audioUrls); addL(au, b.audios); addL(au, b.audio); addL(au, b.audioUrl);
        addL(au, b.audio_url); addL(au, b.reference_audio); addL(au, b.reference_audios);
        return { imgs: im, vids: vd, auds: au };
      })();
      // 2026-10-27 站长策略：参考素材数量不再本地拦截，全部带上转上游，超限由上游拒绝并透传原因（预扣自动退回）。
      // DMC 视频超分：需要且只需要 1 个源视频，图片/音频一律拒绝（上游合同不支持）
      if (isSrE && (refsE.vids.length !== 1 || refsE.imgs.length > 0 || refsE.auds.length > 0))
        return erchunErrE(400, "invalid_request_error", "视频超分需要且只能提供 1 个源视频（支持视频链接，豆芽会自动下载并转传二春），不需要也不支持图片/音频素材");
      // —— 参数解析（与扣费口径完全一致）——
      var pickE = function (listE, valE, defE) {
        var lv = Array.isArray(listE) ? listE : null;
        var s = String(valE == null ? "" : valE).trim();
        if (!s) return { ok: true, val: defE != null ? String(defE) : "" };
        if (!lv || !lv.length) return { ok: true, val: s };
        for (var iE = 0; iE < lv.length; iE++)
          if (String(lv[iE]).toLowerCase() === s.toLowerCase()) return { ok: true, val: String(lv[iE]) };
        return { ok: false, val: s };
      };
      var durE = function (d0, val0) {
        var n = parseInt(String(val0 == null ? "" : val0), 10);
        if (isNaN(n)) return { ok: false, val: null };
        if (d0 && d0.mode === "range") {
          var mn = Number(d0.min != null ? d0.min : 1), mx = Number(d0.max != null ? d0.max : 30), st = Number(d0.step || 1);
          if (n < mn || n > mx) return { ok: false, val: null };
          if (st > 1 && (n - mn) % st !== 0) return { ok: false, val: null };
          return { ok: true, val: n };
        }
        var op = d0 && Array.isArray(d0.options) && d0.options.length ? d0.options : null;
        if (op) {
          for (var jE = 0; jE < op.length; jE++) if (Number(op[jE]) === n) return { ok: true, val: n };
          return { ok: false, val: null };
        }
        if (n < 1 || n > 30) return { ok: false, val: null };
        return { ok: true, val: n };
      };
      var isVid = row.out === "video";
      var badE = [], ratioE = "", resE = "", durSel = null, sizeE = "", qualE = "", fpsE = null;
      if (isVid && isSrE) {
        // 超分：比例/时长/尺寸上游不支持，不接收；目标分辨率四档必选其一（无默认，不自动选第一档）
        var srListR = oE.resolutions && oE.resolutions.length ? oE.resolutions : ["720p", "1080p", "2k", "4k"];
        var srInR = String(b.resolution == null ? "" : b.resolution).trim();
        if (!srInR) badE.push("目标分辨率（视频超分必须从 720p/1080p/2k/4k 中显式选择）");
        else {
          var srPickR = pickE(srListR, srInR, null);
          if (!srPickR.ok) badE.push("目标分辨率 " + srPickR.val);
          else resE = srPickR.val;
        }
        // 2026-11-17 超分合同新增帧率档位：30/60/120/240，缺省 30；不传则透传给上游走默认
        var srInF = b.frame_rate != null ? b.frame_rate : b.frameRate;
        if (srInF != null && String(srInF).trim() !== "") {
          var srF = parseInt(String(srInF), 10);
          if (srF === 30 || srF === 60 || srF === 120 || srF === 240) fpsE = srF;
          else badE.push("帧率 " + String(srInF) + "（只支持 30/60/120/240）");
        }
      } else if (isVid) {
        var r1 = pickE(oE.aspect_ratios, b.aspectRatio != null ? b.aspectRatio : b.aspect_ratio, oE.default_aspect_ratio);
        if (!r1.ok) badE.push("比例 " + r1.val);
        ratioE = r1.val;
        var r2 = pickE(oE.resolutions, b.resolution, oE.default_resolution);
        if (!r2.ok) badE.push("清晰度 " + r2.val);
        resE = r2.val;
        var durRaw = b.duration != null ? b.duration : b.duration_seconds;
        if (durRaw != null && String(durRaw) !== "") {
          var r3 = durE(oE.durations, durRaw);
          if (!r3.ok) badE.push("时长 " + String(durRaw));
          durSel = r3.val;
        } else if (oE.durations && oE.durations.default != null) durSel = Number(oE.durations.default) || null;
      } else {
        var r4 = pickE(oE.sizes, b.size != null ? b.size : b.aspectRatio, oE.default_size);
        if (!r4.ok) badE.push("尺寸/比例 " + r4.val);
        sizeE = r4.val;
        var r5 = pickE(oE.qualities, b.quality, oE.default_quality);
        if (!r5.ok) badE.push("画质 " + r5.val);
        qualE = r5.val;
      }
      if (badE.length) return erchunErrE(400, "invalid_parameter", "参数不合法：" + badE.join("、") + "。请按模型允许的档位填写");
      // —— 素材转传二春（v2 协议只认 media_id）——
      function ecUpE(v) {
        try {
          var sU = String(v);
          var bytesU = "", mimeU = "application/octet-stream", fnameU = "";
          var extOf = function (mm) {
            var m = String(mm || "").toLowerCase();
            if (m.indexOf("jpeg") >= 0 || m.indexOf("jpg") >= 0) return "jpg";
            if (m.indexOf("png") >= 0) return "png";
            if (m.indexOf("webp") >= 0) return "webp";
            if (m.indexOf("gif") >= 0) return "gif";
            if (m.indexOf("bmp") >= 0) return "bmp";
            if (m.indexOf("mp4") >= 0) return "mp4";
            if (m.indexOf("quicktime") >= 0) return "mov";
            if (m.indexOf("webm") >= 0) return "webm";
            if (m.indexOf("mpeg") >= 0 || m.indexOf("mp3") >= 0) return "mp3";
            if (m.indexOf("wav") >= 0) return "wav";
            if (m.indexOf("m4a") >= 0) return "m4a";
            return "bin";
          };
          if (/^data:[a-z0-9.+-]+\/[^a-z0-9.+-]+;base64,/i.test(sU)) {
            var hm = sU.match(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,/i);
            mimeU = hm ? hm[1] : mimeU;
            var pl = sU.substring(sU.indexOf(",") + 1);
            try { bytesU = $jsvm.atob(pl); } catch (_) { try { bytesU = atob(pl); } catch (_) { bytesU = ""; } }
            if (!bytesU) return { err: "Base64 素材解码失败" };
            fnameU = "ref." + extOf(mimeU);
          } else if (sU.length > 1024 && /^[A-Za-z0-9+/=\-_.\s]+$/.test(sU) && !/^https?:/i.test(sU)) {
            // 无 data: 前缀的裸 Base64（含 URL-safe 变体）也在这里收口，避免被当网址去下载而报"网络错误"。
            // 自解 base64（Goja 无浏览器 b64 全局；此路径只用于请求体内嵌的小素材，大文件应走直链）
            var pl2 = sU.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
            while (pl2.length % 4 !== 0) pl2 += "=";
            var CH64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
            var out64 = "", i64 = 0;
            pl2 = pl2.replace(/[^A-Za-z0-9+/=]/g, "");
            try {
              while (i64 < pl2.length) {
                var c16 = CH64.indexOf(pl2.charAt(i64++));
                var c26 = CH64.indexOf(pl2.charAt(i64++));
                var c36 = CH64.indexOf(pl2.charAt(i64++));
                var c46 = CH64.indexOf(pl2.charAt(i64++));
                var b16 = (c16 << 2) | (c26 >> 4);
                var b26 = ((c26 & 15) << 4) | (c36 >> 2);
                var b36 = ((c36 & 3) << 6) | c46;
                out64 += String.fromCharCode(b16);
                if (c36 !== 64 && c36 >= 0) out64 += String.fromCharCode(b26);
                if (c46 !== 64 && c46 >= 0) out64 += String.fromCharCode(b36);
              }
            } catch (_) {}
            bytesU = out64;
            if (!bytesU) return { err: "Base64 素材解码失败" };
            fnameU = "ref." + extOf(mimeU);
          } else {
            var fU = String(sU).trim();
            var fli = fU.indexOf("/api/files/");
            var fpi = fU.indexOf("/__pb/");
            if (fU.charAt(0) === "/" || /^(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.|10\.)/i.test(fU)) {
              fU = "http://127.0.0.1:7000" + (fli >= 0 ? fU.substring(fli) : fpi >= 0 ? fU.substring(fpi + 6) : fU);
            } else {
              if (/^www\./i.test(fU)) fU = "https://" + fU;
              // 未编码的中文/空格等字符自动转码（已带 %XX 转义的不再二次转码）
              try {
                if (!/%[0-9A-Fa-f]{2}/.test(fU)) {
                  var encU = encodeURI(fU);
                  if (encU !== fU) fU = encU;
                }
              } catch (_) {}
            }
            var dlU = null;
            var dlErrU = "";
            try {
              dlU = $http.send({ url: fU, method: "GET", timeout: 60 });
            } catch (e1U) {
              dlU = null;
              dlErrU = String((e1U && e1U.message) || e1U || "");
            }
            if (!dlU) {
              // 第一次连不上/超时：放宽时限重试一次（大视频源站响应慢很常见）
              try {
                dlU = $http.send({ url: fU, method: "GET", timeout: 120 });
                dlErrU = "";
              } catch (e2U) {
                dlU = null;
                dlErrU = String((e2U && e2U.message) || e2U || "");
              }
            }
            if (!dlU || dlU.statusCode < 200 || dlU.statusCode >= 300) {
              var hostU = "";
              try {
                var hmU = String(fU).match(/^[a-z]+:\/\/([^\/?#]+)/i);
                hostU = hmU ? hmU[1] : "";
              } catch (_) {}
              if (!dlU) {
                var lowDU = String(dlErrU).toLowerCase();
                var whyDU = "地址无效，无法发起下载（素材需要浏览器里能直接打开的 http(s) 直链）";
                if (lowDU.indexOf("timeout") >= 0 || lowDU.indexOf("deadline") >= 0)
                  whyDU = "下载超时（素材地址响应太慢或文件太大）";
                else if (lowDU.indexOf("no such host") >= 0 || lowDU.indexOf("dns") >= 0 || lowDU.indexOf("lookup") >= 0)
                  whyDU = "域名无法解析（链接可能拼错了）";
                else if (lowDU.indexOf("refused") >= 0 || lowDU.indexOf("connect") >= 0 || lowDU.indexOf("tls") >= 0 || lowDU.indexOf("certificate") >= 0 || lowDU.indexOf("x509") >= 0)
                  whyDU = "无法连接该地址（服务器拒绝连接或证书异常）";
                return { err: "素材下载失败：" + whyDU + (hostU ? "（" + hostU + "）" : "（收到的内容不是有效链接）") };
              }
              return {
                err:
                  "素材下载失败：该地址返回 " + dlU.statusCode + (hostU ? "（" + hostU + "）" : "") + "，请换成本机浏览器能直接打开的图片/视频直链",
              };
            }
            bytesU = dlU.raw;
            if (!bytesU) return { err: "素材内容为空" };
            try {
              var dhU = dlU.headers || {};
              mimeU = String(dhU["Content-Type"] || dhU["content-type"] || mimeU).split(";")[0].trim() || mimeU;
            } catch (_) {}
            var fnU = "";
            try {
              var qiU = fU.indexOf("?");
              var puU = qiU >= 0 ? fU.substring(0, qiU) : fU;
              var siU = puU.lastIndexOf("/");
              if (siU >= 0) fnU = decodeURIComponent(puU.substring(siU + 1));
              if (fnU && fnU.indexOf(".") < 0) fnU = "";
            } catch (_) {}
            fnameU = fnU || "ref." + extOf(mimeU);
          }
          var fileU = $filesystem.fileFromBytes(bytesU, fnameU);
          var fdU = new FormData();
          fdU.append("file", fileU);
          var upU = $http.send({
            url: EC_BASE + "/v1/media/uploads",
            method: "POST",
            headers: { Authorization: "Bearer " + mkE.key },
            body: fdU,
            timeout: 120,
          });
          var ujU = null;
          try { ujU = JSON.parse(String((upU && upU.raw) || "")); } catch (_) {}
          var midU = ujU && (ujU.media_id || (ujU.data && ujU.data.media_id));
          if (!midU) {
            var emU = (ujU && ujU.error && (ujU.error.message || ujU.error.code)) || ("HTTP " + (upU ? upU.statusCode : "?"));
            return { err: "素材上传到二春失败：" + emU };
          }
          return { id: String(midU) };
        } catch (eU) {
          return { err: "素材处理异常：" + String((eU && eU.message) || eU) };
        }
      }
      var midI = [], midV = [], midA = [];
      var upLoop = function (arr, out) {
        for (var uq = 0; uq < arr.length; uq++) {
          var rU = ecUpE(arr[uq]);
          if (rU.err) return rU.err;
          out.push({ media_id: rU.id });
        }
        return "";
      };
      var uErr = upLoop(refsE.imgs, midI);
      if (!uErr) uErr = upLoop(refsE.vids, midV);
      if (!uErr) uErr = upLoop(refsE.auds, midA);
      if (uErr) return erchunErrE(400, "media_upload_failed", uErr);
      // —— 组装创建请求 ——
      // v1 标准接口实测：model 必须填目录中的展示名 id；mdl_xxx 形态会报 model_not_found
      var reqBody = { model: String(row.name || row.mid || "") };
      // 超分合同：prompt 可省略或为空（填了上游会自动过滤）；其余模型仍要求提示词必填
      if (promptE) reqBody.prompt = promptE;
      else if (!isSrE) return erchunErrE(400, "invalid_request_error", "提示词 prompt 不能为空");
      var pathE = "";
      var epsJoin = (row.eps || []).join(",");
      if (isVid) {
        pathE = "/v1/videos";
        if (ratioE) reqBody.aspect_ratio = ratioE;
        if (resE) reqBody.resolution = resE;
        if (durSel != null) reqBody.duration_seconds = durSel;
        if (isSrE && fpsE) reqBody.frame_rate = fpsE;
        if (midI.length) reqBody.input_images = midI;
        if (midV.length) reqBody.input_videos = midV;
        if (midA.length) reqBody.input_audios = midA;
      } else {
        var hasRef = refsE.imgs.length + refsE.vids.length + refsE.auds.length > 0;
        if (hasRef) {
          pathE = "/v1/images/edits";
          if (epsJoin && epsJoin.indexOf("images/edits") < 0)
            return erchunErrE(400, "model_no_reference", "该模型不支持参考图/参考素材，请去掉素材后重试或换用支持参考的模型");
        } else {
          pathE = epsJoin && epsJoin.indexOf("images/generations") < 0 && epsJoin.indexOf("images/edits") >= 0
            ? "/v1/images/edits"
            : "/v1/images/generations";
        }
        if (sizeE) reqBody.size = sizeE;
        // v1 图像接口 quality 只认 auto（OpenAI 语义）；模型清晰度档位（0.5K/1K/2K/4K 等）
        // 必须走 resolution 字段，把档位放 quality 会被上游拒绝（2026-10-26 实测）。
        if (qualE) reqBody.resolution = String(qualE);
        reqBody.output_format = String(b.output_format || "png");
        if (midI.length) reqBody.input_images = midI;
        if (midV.length) reqBody.input_videos = midV;
        if (midA.length) reqBody.input_audios = midA;
      }
      // v1 标准接口图片数量字段是 n（count 会被上游拒绝）；视频无该参数
      if (!isVid) reqBody.n = 1;
      var idemE = "";
      try { idemE = "dy" + String(new Date().getTime()) + "x" + String($security.randomString(10)).toLowerCase(); } catch (_) {}
      if (!idemE) idemE = "dy" + String(new Date().getTime()) + String(Math.floor(Math.random() * 1e9));
      var crE = null;
      try {
        crE = $http.send({
          url: EC_BASE + pathE,
          method: "POST",
          headers: {
            Authorization: "Bearer " + mkE.key,
            "Content-Type": "application/json",
            Accept: "application/json",
            "Idempotency-Key": idemE,
          },
          body: JSON.stringify(reqBody),
          timeout: 60,
        });
      } catch (_) {}
      if (!crE) return erchunErrE(502, "upstream_error", "二春上游无响应，请稍后重试");
      var cjE = null;
      try { cjE = JSON.parse(String(crE.raw || "")); } catch (_) {}
      var csE = Number(crE.statusCode || 0);
      if (csE !== 202) {
        var cerrE = (cjE && cjE.error && (cjE.error.message || cjE.error.code)) || ("HTTP " + csE);
        var cmsgE = "二春上游拒绝任务：" + String(cerrE);
        if (csE === 401 || csE === 403)
          cmsgE = "绑定的二春 Key 无效或权限不足（需开通生图/生视频权限），请管理员检查这把 Key";
        else if (/余额|balance|quota|insufficient/i.test(String(cerrE)))
          cmsgE = "二春通道余额或额度不足，请管理员为这把 Key 充值后重试（" + String(cerrE) + "）";
        else if (/交付|模型目录/.test(String(cerrE)))
          cmsgE = "二春平台提示该模型暂未开放 API 交付（上游原话：" + String(cerrE) + "）。请换其它二春模型试试，或联系贰春平台为这把 Key 开通该模型的交付权限";
        else if (/review|审核|content|sensitive/i.test(String(cerrE)))
          cmsgE = "内容未通过上游审核：" + String(cerrE);
        return erchunErrE(csE >= 400 && csE < 500 ? 400 : 502, "upstream_rejected", cmsgE);
      }
      if (!cjE || !cjE.id) return erchunErrE(502, "upstream_error", "二春未返回任务 ID");
      // 2026年12月「串台」修复：二春/GT/Omni 三个 NovaAPI 族上游各自发短序号，同表存储必撞号
      // （rh_task_id 唯一索引下第二单登记被静默吞掉，客户端拿裸号轮询会命中另一渠道的同号任务）。
      // 本站出口统一给任务号加渠道前缀，轮询剥前缀查上游、按前缀定渠道；旧裸号任务照常兼容。
      return { pending: true, taskId: /^ec-/.test(String(cjE.id)) ? String(cjE.id) : "ec-" + String(cjE.id), rhKeyId: mkE.id, media_kind: isVid ? "video" : "image" };
    }
    // ===== Omni 上游适配器（yf.token6688.com）：提交 + 同步轮询，返回结构与 runRh 对齐 =====
    // 上游 Key 一律取「会员本人名下」的绑定密钥：名下已分配 → 无则从空闲池认领一把；
    // 站点共享默认 Key 兜底已彻底废除（含环境变量兜底），查不到就明确报「未绑定上游 Key」。
    // 返回 { key, id }，id 为 rh_key_pool 记录 ID，写入待结算任务保证轮询用同一把 Key。
    function omniMemberKey(uidStr) {
      var k0 = "",
        id0 = "",
        b0 = "";
      var u0 = String(uidStr || "");
      if (!u0) return { key: "", id: "" };
      try {
        var asg0 =
          $app.findRecordsByFilter(
            "rh_key_pool",
            "assigned_to={:u} && status={:s}",
            "-assigned_at",
            50,
            0,
            { u: u0, s: "assigned" },
          ) || [];
        for (var aiO0 = 0; aiO0 < asg0.length; aiO0++) {
          var bpO0 = "";
          try { bpO0 = String(asg0[aiO0].get("upstream_base") || ""); } catch (_) {}
          if (bpO0 !== "omni") continue; // 渠道隔离：全能只取全能 Key（2026-10-28）
          k0 = String(asg0[aiO0].get("key_value") || "");
          id0 = String(asg0[aiO0].id || "");
          try { b0 = bpO0; } catch (_) {}
          if (k0) break;
        }
      } catch (_) {}
      // 2026-11-19 新规则：废除自动认领全能 Key；名下无绑定则明确报未绑定，等管理员配置。
      if (false && !k0) {
        try {
          var free0 =
            $app.findRecordsByFilter("rh_key_pool", "status={:s}", "created", 50, 0, {
              s: "free",
            }) || [];
          var fk0 = null;
          for (var fiO0 = 0; fiO0 < free0.length; fiO0++) {
            var bpF0 = "";
            try { bpF0 = String(free0[fiO0].get("upstream_base") || ""); } catch (_) {}
            if (bpF0 !== "omni") continue; // 渠道隔离（2026-10-28）
            fk0 = free0[fiO0];
            break;
          }
          if (fk0) {
            var fku0 = u0;
            try {
              var fdu0 = $app.findRecordById("douya_users", u0);
              if (fdu0) fku0 = String(fdu0.get("username") || u0);
            } catch (_) {}
            fk0.set("status", "assigned");
            fk0.set("assigned_to", u0);
            fk0.set("assigned_user", fku0);
            fk0.set("assigned_at", new Date().toISOString());
            $app.save(fk0);
            k0 = String(fk0.get("key_value") || "");
            id0 = String(fk0.id || "");
            try {
              b0 = String(fk0.get("upstream_base") || "");
            } catch (_) {}
          }
        } catch (_) {}
      }
      return { key: k0, id: id0, base: b0 };
    }
    function omniSnap(v0, list0, def0) {
      if (!list0 || !list0.length) return def0;
      var s0 = String(v0 == null ? "" : v0).trim().toLowerCase();
      for (var i0 = 0; i0 < list0.length; i0++) {
        if (String(list0[i0]).toLowerCase() === s0) return String(list0[i0]);
      }
      return def0;
    }
    function omniSnapDur(v0, list0, unit0) {
      if (!list0 || !list0.length) {
        var n1 = parseInt(String(v0 == null ? "" : v0), 10);
        return isNaN(n1) ? null : n1;
      }
      var n0 = parseInt(String(v0 == null ? "" : v0), 10);
      if (isNaN(n0)) {
        // 未传时长：按次一口价给最大时长（同样价格更划算）；按秒给最小档（少花钱）
        if (unit0 === "call") {
          var mx = list0[0];
          for (var j1 = 1; j1 < list0.length; j1++) if (list0[j1] > mx) mx = list0[j1];
          return mx;
        }
        return omniSnapDur(5, list0, "call") || list0[0];
      }
      var best = list0[0], bd = Math.abs(Number(list0[0]) - n0);
      for (var j0 = 1; j0 < list0.length; j0++) {
        var dd = Math.abs(Number(list0[j0]) - n0);
        if (dd < bd) { best = list0[j0]; bd = dd; }
      }
      return Number(best);
    }
    function omniPickMode(nImg, modes0) {
      var ml = modes0 || ["text-to-video", "first-frame", "first-last", "reference"];
      var cands = nImg === 0
        ? ["text-to-video", "reference", "first-frame"]
        : nImg === 1
          ? ["first-frame", "reference", "text-to-video"]
          : nImg === 2
            ? ["first-last", "reference", "first-frame"]
            : ["reference", "first-frame", "first-last"];
      for (var c0 = 0; c0 < cands.length; c0++) {
        for (var m0 = 0; m0 < ml.length; m0++) {
          if (ml[m0] === cands[c0]) return cands[c0];
        }
      }
      return ml[0];
    }
    function omniOutUrls(pj0) {
      var outs = [];
      function push0(u0) {
        var t0 = String(u0 || "").trim();
        if (/^https?:\/\//i.test(t0) && outs.indexOf(t0) < 0) outs.push(t0);
      }
      push0(pj0.output_url); push0(pj0.result_url); push0(pj0.url); push0(pj0.image_url); push0(pj0.video_url);
      if (pj0.output) push0(pj0.output.url);
      if (Array.isArray(pj0.data)) {
        for (var d0 = 0; d0 < pj0.data.length; d0++) if (pj0.data[d0]) push0(pj0.data[d0].url);
      }
      // HY/A创作 站点形态：data 是对象、成片可能在 data.result_url / data.video_url / data.url / data.urls[]；
      // A创作成片字段未文档化，再对 data 内 http 直链做防御性扫描兜底——
      // 优先收「视频语义键名或视频扩展名」的直链（排除封面/缩略图类键名），一个都没有才退回任意直链。
      if (pj0.data && typeof pj0.data === "object" && !Array.isArray(pj0.data)) {
        push0(pj0.data.result_url);
        push0(pj0.data.result);
        push0(pj0.data.video_url);
        push0(pj0.data.url);
        if (Array.isArray(pj0.data.urls))
          for (var fvu0 = 0; fvu0 < pj0.data.urls.length; fvu0++) push0(pj0.data.urls[fvu0]);
        var __vcHit = [],
          __vcAny = [];
        function __vcScan(o0, d0) {
          if (!o0 || d0 > 4) return;
          var ks0;
          try {
            ks0 = Object.keys(o0);
          } catch (_) {
            return;
          }
          for (var ki0 = 0; ki0 < ks0.length; ki0++) {
            var v0 = o0[ks0[ki0]];
            if (typeof v0 === "string" && /^https?:\/\//i.test(v0)) {
              __vcAny.push(v0);
              if (!/(cover|thumb|preview|poster|icon)/i.test(ks0[ki0]) && (/(video|result|output|asset|media)/i.test(ks0[ki0]) || /\.(mp4|webm|mov|m4v|m3u8)([?#]|$)/i.test(v0)))
                __vcHit.push(v0);
            } else if (v0 && typeof v0 === "object") __vcScan(v0, d0 + 1);
          }
        }
        __vcScan(pj0.data, 0);
        for (var vh0 = 0; vh0 < __vcHit.length; vh0++) push0(__vcHit[vh0]);
        if (!__vcHit.length) for (var va0 = 0; va0 < __vcAny.length; va0++) push0(__vcAny[va0]);
      }
      if (pj0.result) {
        var rr0 = [pj0.result.images, pj0.result.videos, pj0.result.audios];
        for (var g0 = 0; g0 < rr0.length; g0++) {
          if (Array.isArray(rr0[g0])) {
            for (var f0 = 0; f0 < rr0[g0].length; f0++) if (rr0[g0][f0]) push0(rr0[g0][f0].url);
          }
        }
      }
      return outs;
    }
    function omniActualCost(pj0) {
      try {
        if (pj0.billing && pj0.billing.actual_cost_credits != null) {
          var c0 = Number(pj0.billing.actual_cost_credits);
          if (c0 > 0) return Math.round(c0 * 100000) / 100000;
        }
        if (pj0.billing && pj0.billing.actual_cost_micro_usd != null && pj0.billing.credits_per_usd != null) {
          var c1 = (Number(pj0.billing.actual_cost_micro_usd) / 1000000) * Number(pj0.billing.credits_per_usd);
          if (c1 > 0) return Math.round(c1 * 100000) / 100000;
        }
        // 部分上游任务回传 usage.cost_rmb（人民币元）：作为真实成本口径（仅记账与 auto 模式结算参考）
        if (pj0.usage && pj0.usage.cost_rmb != null) {
          var c2 = Number(pj0.usage.cost_rmb);
          if (c2 > 0) return Math.round(c2 * 100000) / 100000;
        }
      } catch (_) {}
      return 0;
    }
    // —— Base64 参考图转存（YF 官方文件上传接口换公网直链）——
    // YF invoke 通道的 images[] 只认稳定 http(s) 直链：data: 前缀直发会被上游拒
    // （实测 502 not a stable http(s) URL），裸 Base64 会被静默忽略、退成文生图还照常扣费。
    // 故提交前把 Base64 形态（data: 与裸串两种）统一换成 YF 存储的公网直链再送上游；
    // 换不了就明确报错（预扣自动退回），绝不带病提交。
    function omniLooksB64(s9) {
      var t9 = String(s9 || "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
      if (t9.length < 128 || t9.length % 4 !== 0) return false;
      return /^[A-Za-z0-9+/]+={0,2}$/.test(t9);
    }
    function omniB64MagicExt(p9) {
      var h9 = String(p9 || "").replace(/\s+/g, "").substring(0, 12);
      if (/^iVBOR/.test(h9)) return "png";
      if (/^\/9j\//.test(h9)) return "jpg";
      if (/^UklGR/.test(h9)) return "webp";
      if (/^R0lGOD/.test(h9)) return "gif";
      return "";
    }
    function omniExtFromMime(m9) {
      var m9l = String(m9 || "").toLowerCase();
      if (m9l.indexOf("png") >= 0) return "png";
      if (m9l.indexOf("jpeg") >= 0 || m9l.indexOf("jpg") >= 0) return "jpg";
      if (m9l.indexOf("webp") >= 0) return "webp";
      if (m9l.indexOf("gif") >= 0) return "gif";
      return "";
    }
    // 表驱动 Base64 解码（Goja 无浏览器 b64 全局；逐字符 charCodeAt + 128 槽查表）。
    // 防锁死：单张解码前按载荷长度拦 25MB 上限，超限直接拒，不做半路解码。
    function omniB64Decode(p9) {
      var s9 = String(p9 || "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
      s9 = s9.replace(/[^A-Za-z0-9+/=]/g, "");
      while (s9.length % 4 !== 0) s9 += "=";
      var CH9 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
      var M9 = new Array(128);
      for (var z9 = 0; z9 < 128; z9++) M9[z9] = -1;
      for (var zb = 0; zb < 64; zb++) M9[CH9.charCodeAt(zb)] = zb;
      var out9 = "",
        i9 = 0,
        L9 = s9.length;
      while (i9 + 4 <= L9) {
        var a9 = M9[s9.charCodeAt(i9++)],
          b9 = M9[s9.charCodeAt(i9++)];
        var c39 = s9.charCodeAt(i9++),
          c49 = s9.charCodeAt(i9++);
        var c9 = c39 === 61 ? -2 : M9[c39];
        var d9 = c49 === 61 ? -2 : M9[c49];
        if (a9 < 0 || b9 < 0 || c9 === -1 || d9 === -1) continue;
        out9 += String.fromCharCode((a9 << 2) | (b9 >> 4));
        if (c9 >= 0) out9 += String.fromCharCode(((b9 & 15) << 4) | (c9 >> 2));
        if (c9 >= 0 && d9 >= 0) out9 += String.fromCharCode(((c9 & 3) << 6) | d9);
      }
      return out9;
    }
    // apigoto 大载荷专用解码：分块 substring 切片 + 直写预分配 Uint8Array。
    // 不走 omniB64Decode 的字符串累加路径——实测该形态对 ~330 万字符 Base64
    // 呈 O(n²) 级（单线程满载 500s+ 不返回），会卡死整个同步请求处理。
    function agB64ToBytes(pA) {
      var sA = String(pA || "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
      sA = sA.replace(/[^A-Za-z0-9+/=]/g, "");
      while (sA.length % 4 !== 0) sA += "=";
      var CHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
      var MA = new Array(128);
      for (var za = 0; za < 128; za++) MA[za] = -1;
      for (var zbA = 0; zbA < 64; zbA++) MA[CHA.charCodeAt(zbA)] = zbA;
      var Lb = sA.length;
      var padA = 0;
      if (Lb > 1 && sA.charAt(Lb - 1) === "=") padA++;
      if (Lb > 2 && sA.charAt(Lb - 2) === "=") padA++;
      var outA = new Uint8Array((Lb / 4) * 3 - padA);
      var wi = 0;
      var CHUNK = 4096;
      for (var off = 0; off < Lb; off += CHUNK) {
        var seg = sA.substring(off, off + CHUNK);
        var n = 0;
        while (n + 4 <= seg.length) {
          var aA = MA[seg.charCodeAt(n++)],
            bA = MA[seg.charCodeAt(n++)];
          var c1 = seg.charCodeAt(n++),
            c2 = seg.charCodeAt(n++);
          var cA = c1 === 61 ? -2 : MA[c1];
          var dA = c2 === 61 ? -2 : MA[c2];
          if (aA < 0 || bA < 0 || cA === -1 || dA === -1) continue;
          outA[wi++] = (aA << 2) | (bA >> 4);
          if (cA >= 0) outA[wi++] = ((bA & 15) << 4) | (cA >> 2);
          if (cA >= 0 && dA >= 0) outA[wi++] = ((cA & 3) << 6) | dA;
        }
      }
      return outA.subarray(0, wi);
    }
    // 表驱动 Base64 编码（Goja 无浏览器 btoa 全局）：Gemini 原生协议的参考图必须
    // inlineData 内嵌，参考图站内直链下载后在内存里编码，不经过文件系统。
    function omniBytesToB64(pB) {
      var ALE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
      var nB = pB.length;
      var oB = [];
      var iB = 0;
      for (; iB + 3 <= nB; iB += 3) {
        var x0 = pB[iB] & 255, x1 = pB[iB + 1] & 255, x2 = pB[iB + 2] & 255;
        oB.push(
          ALE.charAt(x0 >> 2) +
            ALE.charAt(((x0 & 3) << 4) | (x1 >> 4)) +
            ALE.charAt(((x1 & 15) << 2) | (x2 >> 6)) +
            ALE.charAt(x2 & 63),
        );
      }
      if (iB < nB) {
        var y0 = pB[iB] & 255;
        var y1 = iB + 1 < nB ? pB[iB + 1] & 255 : 0;
        oB.push(
          ALE.charAt(y0 >> 2) +
            ALE.charAt(((y0 & 3) << 4) | (y1 >> 4)) +
            (iB + 1 < nB ? ALE.charAt((y1 & 15) << 2) : "=") +
            "=",
        );
      }
      return oB.join("");
    }
    function runOmni(slug, b, timeoutMs, uidStr) {
      var em = OMNI_META[slug];
      var __omk = omniMemberKey(uidStr);
      var upKey = __omk.key;
      // 生图专属渠道 = 1a2.cn（omni-gtimg25-sunburst + ag-gtimg26 两款）：站点级共享 Key 从站内设置读取，不依赖会员绑定；
      // 2026-11-24 由 api.apigoto.com 切换为 1a2.cn（两家是不同平台，密钥不通用；1a2 实测接受本站全部扩展参数，同步返回 b64_json）。
      // 键缺失时下面明确报「渠道未配置」，绝不静默回退全能直连（防双渠道行为漂移）。
      var AG = !!(em && em.ag);
      if (AG) {
        var __agk0 = "";
        try {
          var __agr0 = $app.findFirstRecordByData("site_settings", "key", "APIGOTO_IMAGE_KEY");
          if (__agr0) __agk0 = String(__agr0.get("value") || "").trim();
        } catch (_) {}
        upKey = __agk0 || "";
      }
      // 视频专属渠道 = NovaAPI 协议站点：站点级共享 Key 从站内设置读取，会员无需绑定、有余额即可下单。
      // 键缺失时同样明确报「渠道未配置」，绝不静默回退全能直连（防双渠道行为漂移）。
      var NOVA = !!(em && em.nova);
      var NOVA_BASE = "https://linge.rqez.cn";
      // lecapi 新视频渠道与林哥渠道同族协议、不同站点不同密钥：em.lec 切 base 与密钥键名。
      var LEC_BASE = "https://api.lecapi.net";
      // genvi（AI工作台）第三站点：自有协议（非 NovaAPI 同族），base 含开放接口前缀，em.gv 切 base/密钥/请求口径。
      var GV_BASE = "https://genvi.cn/api/open/v1";
      // HY（幻境工厂）第四站点：自有协议（提交 /v1/video/generations），base 不带路径前缀，em.hy 切 base/密钥/请求口径。
      var HY_BASE = "https://go.huanjuegongjiang.xyz";
      // HY 幻境渠道「内置公用钥匙」（站长 2026-12-18 指定为全站公用）：
      // 后台「HY 幻境视频渠道密钥」留空时回退到这里，保证任何环境发布后无需手填、
      // 所有有余额的会员都能直接下单；后台一旦填了值，以后台值优先（方便随时换钥匙）。
      var HY_BUILTIN_KEY = "sk-QyKR1UmLhiwBgITuPTrKkx3KLCfFugIaCW7j4dATpcT2gfEP";
      // A创作第五站点：自有协议（提交 /videos/generations，请求头 X-API-Key + Idempotency-Key），
      // base 含开放接口前缀，em.fc 切 base/密钥/请求口径。
      var FC_BASE = "https://fanai.ljvideo.cn/api/open/v1";
      // A创作渠道「内置公用钥匙」（站长 2026-12-18 指定为全站公用）：
      // 后台「A创作视频渠道密钥」留空时回退到这里，任何环境发布后无需手填、
      // 所有有余额的会员都能直接下单；后台一旦填了值，以后台值优先（方便随时换钥匙）。
      var FC_BUILTIN_KEY = "ak_202e3166cc1997520c4943dc0471b3add44f7617ae32b1f0";
      // 慧心第六站点：自有协议（提交 /video/generations，轮询 /tasks/{id}，Bearer 鉴权），
      // base 含开放接口前缀，em.hx 切 base/密钥/请求口径。
      var HX_BASE = "https://ailingg.store/api/v1";
      // 慧心渠道「内置公用钥匙」（站长 2026-12-20 指定为全站公用）：
      // 后台「慧心视频渠道密钥」留空时回退到这里，保证任何环境发布后无需手填、
      // 所有有余额的会员都能直接下单；后台一旦填了值，以后台值优先（方便随时换钥匙）。
      var HX_BUILTIN_KEY = "ak_x4ztcAFWbgaflOxMvOQ76FbWLA6RMAwy";
      if (NOVA) {
        var __nvk0 = "";
        try {
          var __nvr0 = $app.findFirstRecordByData("site_settings", "key", em.fc ? "FC_VIDEO_KEY" : em.hy ? "HY_VIDEO_KEY" : em.hx ? "HX_VIDEO_KEY" : em.gv ? "GENVI_VIDEO_KEY" : em.lec ? "LEC_VIDEO_KEY" : "LINGE_VIDEO_KEY");
          if (__nvr0) __nvk0 = String(__nvr0.get("value") || "").trim();
        } catch (_) {}
        upKey = __nvk0 || (em.hy ? HY_BUILTIN_KEY : em.fc ? FC_BUILTIN_KEY : em.hx ? HX_BUILTIN_KEY : "");
      }
      // YF 全能渠道（yf.token6688.com，om- 系列货号与 aliyun-video-superres）「内置公用钥匙」
      //（站长 2026-12-18 指定为全站公用）：后台「YF 全能渠道密钥」留空时回退到这里，
      // 后台一旦填了值，以后台值优先（方便随时换钥匙）。会员无需再绑定 Key，有余额即可直接下单；
      // 旧的「会员绑定 Key」机制就此退役——老任务仍按任务记录里的 rh_key_id 查询/对账，不受影响。
      // 注意：2026-12-18 之前的旧钥匙已被 YF 平台停用（401 disabled），站长已重新生成替换。
      var YF_BUILTIN_KEY = "sk-omni-93ca3c08eb9b38fe5b1b6197c8b3e2e656fde973de04a2f339f5a724fab4c4641aa0";
      var YF_USED = false;
      if (em && !AG && !NOVA) {
        var __yfk0 = "";
        try {
          var __yfr0 = $app.findFirstRecordByData("site_settings", "key", "OMNI_VIDEO_KEY");
          if (__yfr0) __yfk0 = String(__yfr0.get("value") || "").trim();
        } catch (_) {}
        upKey = __yfk0 || YF_BUILTIN_KEY;
        YF_USED = true;
      }
      if (!em)
        return {
          error: {
            status: 503,
            body: {
              error: { type: "upstream_not_configured", message: "该模型暂未配置上游，请联系管理员" },
              message: "该模型暂未配置上游",
            },
          },
        };
      if (!upKey && !AG && !NOVA)
        return {
          error: {
            status: 503,
            body: {
              error: {
                type: "no_bound_upstream_key",
                message: __balReleaseHint(uidStr) || "该账号未绑定上游 Key，请联系管理员绑定后重试",
              },
              message: __balReleaseHint(uidStr) || "该账号未绑定上游 Key",
            },
          },
        };
      if (AG && !upKey)
        return {
          error: {
            status: 503,
            body: {
              error: {
                type: "channel_not_configured",
                message: "GT 生图渠道密钥未配置，请联系管理员在系统设置补填后重试",
              },
              message: "GT 生图渠道密钥未配置",
            },
          },
        };
      // 未配置提示必须点名「系统设置里那一栏的原文标题」：四个视频站点各有一栏独立密钥，
      // 旧文案对 hy-/gv- 也笼统报「新视频渠道密钥」，管理员照着字面去填 LEC 那一栏，
      // HY 栏依旧为空 → 永远报未配置（2026-12-18 实际踩中）。
      if (NOVA && !upKey) {
        var __nvLbl = em.fc
          ? "A创作视频渠道密钥"
          : em.hy
            ? "HY 幻境视频渠道密钥"
            : em.hx
              ? "慧心视频渠道密钥"
              : em.gv
                ? "Genvi 视频渠道密钥"
                : em.lec
                  ? "新视频渠道密钥"
                  : "视频专属渠道密钥";
        return {
          error: {
            status: 503,
            body: {
              error: {
                type: "channel_not_configured",
                message: __nvLbl + "未配置，请到 系统设置 → 渠道密钥 →「" + __nvLbl + "」一栏粘贴保存后重试",
              },
              message: __nvLbl + "未配置",
            },
          },
        };
      }
      var base0 = NOVA ? (em.fc ? FC_BASE : em.hy ? HY_BASE : em.hx ? HX_BASE : em.gv ? GV_BASE : em.lec ? LEC_BASE : NOVA_BASE) : "https://yf.token6688.com";
      // Base64 → 公网直链：走 YF 官方文件上传（multipart，字段 file）。
      // 官方契约要点：成功 = HTTP 201 + 顶层 url（指向平台外部存储域名，无法从 id 拼出）；
      // 201 但没有 url = 上游写存储失败，官方规定动作是重传（最多再试 2 次）；
      // /v1/files/{id}/content 需 Bearer，生图上游拉不到——禁用。
      // 任何 url 必须先通过"匿名可访问 + image 类型"校验，才允许填回 images[]。
      function omniAnonCheck(u8, kind8) {
        var h8 = null;
        var sc8 = 0;
        try {
          h8 = $http.send({ url: u8, method: "HEAD", timeout: 30 });
          sc8 = h8 ? h8.statusCode : 0;
        } catch (_) {
          h8 = null;
          sc8 = 0;
        }
        if (sc8 === 405 || sc8 === 501) {
          // 部分 CDN 不认 HEAD，退化为 1 字节 Range GET 再验一次
          try {
            h8 = $http.send({
              url: u8,
              method: "GET",
              headers: { Range: "bytes=0-0" },
              timeout: 30,
            });
            sc8 = h8 ? h8.statusCode : 0;
          } catch (_) {
            h8 = null;
            sc8 = 0;
          }
        }
        if (!h8) return { ok: false, reason: "无法匿名访问" };
        if (sc8 !== 200 && sc8 !== 206) return { ok: false, reason: "HTTP " + sc8 };
        var ct8 = "";
        try {
          ct8 = String(
            (h8.headers &&
              (h8.headers["Content-Type"] || h8.headers["content-type"])) ||
              ""
          );
        } catch (_) {}
        if (String(kind8 || "") === "video") {
          if (ct8.substring(0, 6) !== "video/" && ct8.indexOf("octet-stream") < 0 && ct8 !== "")
            return { ok: false, reason: "非视频类型 " + ct8.substring(0, 40) };
        } else if (String(kind8 || "") === "audio") {
          if (ct8.substring(0, 6) !== "audio/" && ct8.indexOf("octet-stream") < 0 && ct8 !== "")
            return { ok: false, reason: "非音频类型 " + ct8.substring(0, 40) };
        } else if (ct8.substring(0, 6) !== "image/" && ct8 !== "")
          return { ok: false, reason: "非图片类型 " + ct8.substring(0, 40) };
        return { ok: true };
      }
      function omniUploadOnce(bytes9, ext9, kind9) {
        try {
          var f9 = $filesystem.fileFromBytes(bytes9, "ref." + String(ext9 || "png"));
          var fd9 = new FormData();
          fd9.append("file", f9);
          var up9 = $http.send({
            url: base0 + "/v1/files",
            method: "POST",
            headers: { Authorization: "Bearer " + upKey },
            body: fd9,
            timeout: 60,
          });
          var raw9 = String((up9 && up9.raw) || "");
          var uj9 = null;
          try {
            uj9 = JSON.parse(raw9);
          } catch (_) {}
          // 顶层 url 为主（官方契约）；其余包装形态仅兜底，非 2xx 带 url 也不采信
          var uu9 = "";
          if (uj9) {
            uu9 = String(
              uj9.url ||
                (uj9.data && (uj9.data.url || uj9.data.download_url)) ||
                uj9.download_url ||
                ""
            );
          }
          var sc9 = up9 ? up9.statusCode : 0;
          var ok2xx = sc9 >= 200 && sc9 < 300;
          if (uu9 && ok2xx && /^https?:\/\//i.test(uu9)) {
            // ★ 硬门槛：不带任何鉴权实际访问一次，200/206 + image/* 才算数
            var v9 = omniAnonCheck(uu9, kind9);
            if (v9.ok) return { url: uu9 };
            // 校验不过视同上游存储失败 → 交给外层重传换新链接
            return {
              err:
                "转存链接匿名校验未过：" +
                v9.reason +
                " | " +
                String(uu9).substring(0, 80),
            };
          }
          var em9 = "";
          try {
            em9 =
              (uj9 &&
                ((uj9.error && (uj9.error.message || uj9.error.code)) ||
                  uj9.message ||
                  uj9.msg)) ||
              "";
          } catch (_) {}
          if (!em9)
            em9 = ok2xx
              ? "存储未返回URL (HTTP " + sc9 + ")"
              : "HTTP " + (sc9 || "?");
          // 附带上游原始响应片段，便于区分是文件权限、格式白名单还是体积超限
          if (raw9) em9 += " | " + raw9;
          var out9 = { err: String(em9).substring(0, 200) };
          // 鉴权/权限类错误重传无意义，直接终止
          if (sc9 === 401 || sc9 === 403) out9.fatal = true;
          return out9;
        } catch (e9) {
          return { err: String((e9 && e9.message) || e9 || "转存异常").substring(0, 160) };
        }
      }
      // —— 自托管兜底：本站 /api/files 公开直链，不依赖 YF 存储 ——
      // 地址来源与啄木鸟模块同款：站点配置 SELF_HOST_BASE_URL 优先，缺省内置线上域名。
      // 注意线上域名必须走 /__pb 前缀才是 API 入口（裸路径返回的是前端页面 HTML）。
      function omniSelfBase() {
        var base = "";
        try {
          var sr = $app.findFirstRecordByData("site_settings", "key", "SELF_HOST_BASE_URL");
          if (sr) base = String(sr.get("value") || "").trim();
        } catch (_) {}
        while (base.length > 1 && base.substring(base.length - 1) === "/")
          base = base.substring(0, base.length - 1);
        return base || "https://douyaai.apps.vibex.cn/__pb";
      }
      function omniSelfHost(bytes9, ext9, slug9, uid9) {
        try {
          var col9 = null;
          try {
            col9 = $app.findCollectionByNameOrId("douya_ref_files");
          } catch (_) {
            col9 = null;
          }
          if (!col9) return { err: "自托管存储未就绪" };
          var now9 = new Date().getTime();
          // 懒清理：先删掉超过 24 小时的旧参考图（每次最多 100 条）
          try {
            var old9 = $app.findRecordsByFilter(
              "douya_ref_files",
              "sec < " + (now9 - 24 * 3600 * 1000),
              "+sec",
              100,
              0,
              null
            );
            for (var oi9 = 0; oi9 < old9.length; oi9++) {
              try {
                $app.delete(old9[oi9]);
              } catch (_) {}
            }
          } catch (_) {}
          var rec9 = new Record(col9);
          // 注意：Goja 字符串经反射转 Go []byte 会按 UTF-8 重编码、破坏 ≥0x80 字节
          //（multipart 出站路径有专门处理，但记录入库落盘没有——必须显式转字节数组）。
          var bs9 = String(bytes9 || "");
          var u89 = new Uint8Array(bs9.length);
          for (var ui9 = 0; ui9 < bs9.length; ui9++) u89[ui9] = bs9.charCodeAt(ui9) & 255;
          rec9.set(
            "image",
            $filesystem.fileFromBytes(u89, "r" + now9 + "." + String(ext9 || "png"))
          );
          rec9.set("src", String(slug9 || "").substring(0, 60));
          rec9.set("uid", String(uid9 || "").substring(0, 40));
          rec9.set("sec", now9);
          $app.save(rec9);
          var fname9 = String(rec9.get("image") || "");
          var base9 = omniSelfBase();
          if (!base9 || !fname9) {
            try {
              $app.delete(rec9);
            } catch (_) {}
            return { err: "自托管直链拼不出来" };
          }
          return {
            url:
              base9 +
              "/api/files/douya_ref_files/" +
              String(rec9.id) +
              "/" +
              encodeURIComponent(fname9),
          };
        } catch (e9) {
          return {
            err: "自托管失败：" + String((e9 && e9.message) || e9).substring(0, 140),
          };
        }
      }
      // —— 生图成品转存（apigoto 渠道同步返回 b64 → 本站公开直链，保留 7 天）——
      function omniSelfHostOut(bytesA, extA, slugA, uidA) {
        try {
          var colA = null;
          try {
            colA = $app.findCollectionByNameOrId("douya_out_files");
          } catch (_) {
            colA = null;
          }
          if (!colA) return { err: "成品存储未就绪" };
          var nowA = new Date().getTime();
          // 懒清理：删掉超过 7 天的旧成品（每次最多 100 条）
          try {
            var oldA = $app.findRecordsByFilter(
              "douya_out_files",
              "sec < " + (nowA - 7 * 24 * 3600 * 1000),
              "+sec",
              100,
              0,
              null
            );
            for (var oaA = 0; oaA < oldA.length; oaA++) {
              try {
                $app.delete(oldA[oaA]);
              } catch (_) {}
            }
          } catch (_) {}
          var recA = new Record(colA);
          recA.set(
            "image",
            $filesystem.fileFromBytes(bytesA, "o" + nowA + "." + String(extA || "png"))
          );
          recA.set("src", String(slugA || "").substring(0, 60));
          recA.set("uid", String(uidA || "").substring(0, 40));
          recA.set("sec", nowA);
          $app.save(recA);
          var fnameA = String(recA.get("image") || "");
          var baseA = omniSelfBase();
          if (!baseA || !fnameA) {
            try {
              $app.delete(recA);
            } catch (_) {}
            return { err: "成品直链拼不出来" };
          }
          return {
            url:
              baseA +
              "/api/files/douya_out_files/" +
              String(recA.id) +
              "/" +
              encodeURIComponent(fnameA),
          };
        } catch (eA) {
          return {
            err: "成品转存失败：" + String((eA && eA.message) || eA).substring(0, 140),
          };
        }
      }
      function omniUploadRef(bytes9, ext9, slug9, uid9, kind9) {
        // apigoto 渠道：全能文件接口与本渠道 Key 不通用，参考图直接走本站自托管转存。
        // NovaAPI 视频渠道同理（无本站可用的素材上传需求）：转存出公网直链后提交时直传 URL。
        if (AG || NOVA) {
          var shg9 = omniSelfHost(bytes9, ext9, slug9, uid9);
          if (shg9.url) {
            var vgg9 = omniAnonCheck(shg9.url, kind9);
            if (vgg9.ok) return { url: shg9.url };
            return { err: "转存链接匿名校验未过：" + vgg9.reason };
          }
          return { err: String(shg9.err || "转存失败") };
        }
        var last9 = "转存失败";
        for (var at9 = 0; at9 < 2; at9++) {
          var r9 = omniUploadOnce(bytes9, ext9, kind9);
          if (r9.url) return r9;
          last9 = String(r9.err || "转存失败");
          if (r9.fatal) break; // 上游密钥/权限类错误重传无意义，直接走兜底
        }
        // YF 存储拿不到可用直链 → 本站自托管兜底（同样必须过匿名验证）
        var sh9 = omniSelfHost(bytes9, ext9, slug9, uid9);
        if (sh9.url) {
          var v2 = omniAnonCheck(sh9.url, kind9);
          if (v2.ok) return { url: sh9.url };
          return {
            err:
              "自托管直链匿名校验未过：" +
              v2.reason +
              "（上游转存失败：" +
              last9.substring(0, 80) +
              "）",
          };
        }
        return {
          err: String(
            last9 + "；本站兜底失败：" + String(sh9.err || "").substring(0, 120)
          ).substring(0, 240),
        };
      }
      var imgs = [];
      var capImg = Number(em.maxImg) || 9;
      function addImg0(u1) {
        var t1 = String(u1 || "").trim();
        if (!t1) return;
        // http(s) 直链直接进图组；data: 与裸 Base64 先收下，提交前统一转存成稳定直链
        //（invoke 通道只认 http(s) 直链：data: 直发被上游 502，裸 Base64 被静默忽略退成文生图）
        if (
          !/^https?:\/\//i.test(t1) &&
          !/^data:(image|video|audio)\//i.test(t1) &&
          !omniLooksB64(t1)
        )
          return;
        if (imgs.indexOf(t1) < 0 && imgs.length < capImg) imgs.push(t1);
      }
      // 参考图入参全别名收口：数组 / 单字符串都收
      var imgIn =
        b.images != null
          ? b.images
          : b.imageUrls != null
            ? b.imageUrls
            : b.image_urls != null
              ? b.image_urls
              : b.imageUrl != null
                ? b.imageUrl
                : b.image_url != null
                  ? b.image_url
                  : b.input_reference != null
                    ? b.input_reference
                    : b.image;
      if (Array.isArray(imgIn)) {
        for (var q0 = 0; q0 < imgIn.length; q0++) addImg0(imgIn[q0]);
      } else if (imgIn != null) addImg0(imgIn);
      // 显式尾帧入参（last_frame_url / end_image_url 等）：从图中移出并固定放到最后一位，
      // 上游首尾帧按 images 顺序取首帧/尾帧
      var tailImg = null;
      var tl0 = [b.last_frame_url, b.lastFrameUrl, b.end_image_url, b.endImageUrl];
      for (var tli = 0; tli < tl0.length; tli++) {
        var tt0 = String(tl0[tli] || "").trim();
        if (tt0 && (/^https?:\/\//i.test(tt0) || /^data:(image|video|audio)\//i.test(tt0))) {
          tailImg = tt0;
          break;
        }
      }
      if (tailImg) {
        var ti0 = imgs.indexOf(tailImg);
        if (ti0 >= 0) imgs.splice(ti0, 1);
        if (imgs.length < capImg) imgs.push(tailImg);
      }
      var prompt0 = String(b.prompt || "");
      var ratio0 = b.aspect_ratio != null ? b.aspect_ratio : b.ratio;
      if (ratio0 == null && /^[0-9]+:[0-9]+$/.test(String(b.size || ""))) ratio0 = b.size;
      var res0 = b.resolution != null ? b.resolution : b.quality;
      var subUrl = "", subBody = null;
      // 幂等键（HY 官方接入文档 2026年12月补发）：仅 hy 渠道赋值，统一发送段据此挂
      // Idempotency-Key 请求头并允许网络异常时同键重发一次（上游保证已建任务不再扣费）。
      var __idemKey = "";
      if (em.out === "image") {
        // —— Base64（data: 与裸串两种形态）先转存成稳定直链，再进 images[]。
        // 失败一律明确报错（调用方会把预扣原路退回），绝不静默丢图退成文生图扣费。——
        // 实验开关：站点配置 OMNI_B64_MODE=passthrough 时改为「补前缀 Data URL 原样透传」
        // （模型卡文档口径，上游是否兑现未实测；11/5 的 502 正是上游拒收 Data URL 的实测记录）。
        // 配置缺失/其他值 = 默认稳定链（转存 + 自托管兜底）。
        var b64Mode9 = "";
        try {
          var srM9 = $app.findFirstRecordByData("site_settings", "key", "OMNI_B64_MODE");
          if (srM9) b64Mode9 = String(srM9.get("value") || "").trim().toLowerCase();
        } catch (_) {}
        for (var bi9 = 0; bi9 < imgs.length; bi9++) {
          var rw9 = String(imgs[bi9]);
          var pl9 = "",
            ext9 = "";
          if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(rw9)) {
            var dm9 = rw9.match(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([\s\S]*)$/i);
            if (!dm9) continue;
            pl9 = dm9[2];
            ext9 = omniExtFromMime(dm9[1]) || omniB64MagicExt(pl9);
          } else if (omniLooksB64(rw9)) {
            pl9 = rw9;
            ext9 = omniB64MagicExt(rw9);
          } else continue;
          if (!ext9)
            return {
              error: {
                status: 400,
                body: {
                  error: {
                    type: "reference_image_invalid",
                    message:
                      "第 " +
                      (bi9 + 1) +
                      " 张参考图无法识别图片格式（支持 jpg/png/webp/gif 的直链或 Base64）",
                  },
                  message: "参考图无法识别图片格式",
                },
              },
            };
          // 体积上限按模型卡收紧：如 GM 3.1 Flash 单张 ≤10MB（maxB64 为 Base64 载荷上限），缺省 25MB
          var lim9 = em.maxB64 ? Number(em.maxB64) : 34000000;
          var limTx9 = em.maxB64 ? "10" : "25";
          if (String(pl9).length > lim9)
            return {
              error: {
                status: 400,
                body: {
                  error: {
                    type: "reference_image_too_large",
                    message: "第 " + (bi9 + 1) + " 张参考图超过单张 " + limTx9 + "MB 上限",
                  },
                  message: "参考图超过单张 " + limTx9 + "MB 上限",
                },
              },
            };
          if (b64Mode9 === "passthrough") {
            // 实验通道：Data URL 原样透传（裸 Base64 按魔数补前缀），
            // 不解码、不转存、不匿名验证——上游是否兑现模型卡承诺，一笔见真章。
            if (!/^data:image\//i.test(String(rw9))) {
              imgs[bi9] =
                "data:image/" +
                (ext9 === "jpg" ? "jpeg" : ext9) +
                ";base64," +
                String(pl9).replace(/\s+/g, "");
            }
            continue;
          }
          var dc9 = omniB64Decode(pl9);
          if (!dc9 || dc9.length < 64)
            return {
              error: {
                status: 400,
                body: {
                  error: {
                    type: "reference_image_invalid",
                    message: "第 " + (bi9 + 1) + " 张参考图 Base64 解码失败，请检查编码内容是否完整",
                  },
                  message: "参考图 Base64 解码失败",
                },
              },
            };
          var ur9 = omniUploadRef(dc9, ext9, slug, uidStr);
          if (ur9.err)
            return {
              error: {
                status: 400,
                body: {
                  error: {
                    type: "reference_image_upload_failed",
                    message: "第 " + (bi9 + 1) + " 张参考图转存失败：" + ur9.err,
                  },
                  message: "参考图转存失败，本次未扣费",
                },
              },
            };
          imgs[bi9] = ur9.url;
        }
        var modeI = imgs.length === 0 ? "text-to-image" : imgs.length === 1 ? "image-edit" : "multi-reference";
        var pr = { prompt: prompt0, count: 1, mode: modeI };
        var rp =
          em.up === "gemini-nano-banana-2.1-image" || em.ratio_key === "aspect_ratio"
            ? "aspect_ratio"
            : "size";
        var vp = em.up === "gemini-nano-banana-2.1-image" ? "size" : "resolution";
        pr[rp] = omniSnap(ratio0, em.ratio, null);
        // 清晰度缺省显式按模型卡口径 resDef 传给上游（与计费档位取值口径一致）。
        // 此前不传时上游按自家默认(1K)出图，而计费按 resDef(如 Sunburst 4K)收，
        // 造成「卡片标 4K 起、实际出图 1K」且未来分档异价后会多收钱。
        pr[vp] = omniSnap(res0, em.res, em.resDef || null);
        // 质量档位透传（如 GT 2.5 Sunburst 的 low~max）：只认该模型声明的枚举，认不出按没传处理；
        // 完全没传时同样按模型卡缺省 qDef 显式下发，保证「扣费档位 = 实际出图档位」
        if (em.qualities && b.quality == null && em.qDef) {
          pr.quality = String(em.qDef);
        }
        if (em.qualities && b.quality != null) {
          var qvI = String(b.quality).trim().toLowerCase();
          for (var qiI = 0; qiI < em.qualities.length; qiI++) {
            if (String(em.qualities[qiI]).toLowerCase() === qvI) {
              pr.quality = String(em.qualities[qiI]);
              break;
            }
          }
        }
        if (imgs.length) pr.images = imgs;
        if (em.api === "images") {
          // 平铺协议通道（POST /v1/images/generations，OpenAI 风格）：参数平铺在顶层，
          // 数量与站内口径一致固定 1 张，n/count 两名并发（模型卡 curl 示例用 n、参数表列 count，未知键上游按没传处理）。
          // 清晰度字段名随模型卡：GM 系列是 size，GT 2.6 是 resolution（res_key:"resolution"，追加55）。
          var pf2 = { model: AG && em.ag_up ? em.ag_up : em.up, prompt: prompt0, mode: modeI, n: 1, count: 1 };
          // MJ 卡只有 text-to-image / multi-reference 两模式、没有 image-edit：单张参考图按「文生图垫图」处理
          // （通用口径会判成 image-edit，上游没有该模式会直接拒单）。
          if (em.mj) pf2.mode = imgs.length >= 2 ? "multi-reference" : "text-to-image";
          // bot_type 双引擎（声明 bots 的模型如 MJ，卡标必填）：没传按 botDef 显式下发（保证扣费档=出图引擎）；
          // 传了只认枚举（大小写不敏感），认不出 400 列引擎（与格式/moderation 同一严格校验精神）。
          if (em.bots) {
            var btIn2 = b.bot_type != null ? String(b.bot_type).trim().toUpperCase() : "";
            if (btIn2 === "") {
              pf2.bot_type = String(em.botDef || em.bots[0]);
            } else {
              var btOk2 = "";
              for (var btK2 = 0; btK2 < em.bots.length; btK2++)
                if (String(em.bots[btK2]).toUpperCase() === btIn2) { btOk2 = String(em.bots[btK2]); break; }
              if (!btOk2)
                return { error: { status: 400, body: { error: { type: "invalid_parameter", message: "该模型仅支持以下引擎：" + em.bots.join(" / ") + "，当前传了 " + String(b.bot_type) }, message: "不支持的模型引擎：" + String(b.bot_type) } } };
              pf2.bot_type = btOk2;
            }
          }
          // output_format（声明 fmts 的模型如 GT 2.6）：认不出的值直接 400 列档位（追加55，与时长严格校验同一精神）；
          // 没传不发走上游缺省。gif/svg 时比例/清晰度/质量不适用（卡 available_when），不送无效组合。
          var fmtI2 = "";
          if (em.fmts && b.output_format != null && String(b.output_format) !== "") {
            var fq2 = String(b.output_format).trim().toLowerCase();
            for (var fi2 = 0; fi2 < em.fmts.length; fi2++)
              if (String(em.fmts[fi2]).toLowerCase() === fq2) { fmtI2 = String(em.fmts[fi2]); break; }
            if (!fmtI2)
              return { error: { status: 400, body: { error: { type: "invalid_parameter", message: "该模型仅支持以下输出格式：" + em.fmts.join(" / ") + "，当前传了 " + String(b.output_format) }, message: "不支持的输出格式：" + String(b.output_format) } } };
            pf2.output_format = fmtI2;
          }
          var fmtRatioOk2 = !em.fmts || fmtI2 === "" || fmtI2 === "png" || fmtI2 === "jpeg";
          if (fmtRatioOk2) {
            pf2.aspect_ratio = omniSnap(ratio0, em.ratio, null) || "1:1";
            // 清晰度缺省值按各模型卡口径（resDef）：Flash 缺省 2K、Pro/2.6 缺省 1K。
            // noRes：该模型卡没有清晰度参数（如 MJ 出图分辨率由引擎版本决定），不发 size/resolution 字段。
            if (!em.noRes)
              pf2[em.res_key === "resolution" ? "resolution" : "size"] = omniSnap(res0, em.res, null) || em.resDef || "2K";
            // 质量档（声明 qualities 的模型）：只认枚举；没传按 qDef 显式下发，保证扣费档 = 出图档
            if (em.qualities) {
              var qvI2 = "";
              if (b.quality != null && String(b.quality) !== "") {
                var qsI2 = String(b.quality).trim().toLowerCase();
                for (var qaI2 = 0; qaI2 < em.qualities.length; qaI2++)
                  if (String(em.qualities[qaI2]).toLowerCase() === qsI2) { qvI2 = String(em.qualities[qaI2]); break; }
                // 传了档位但不在枚举内（如上游通用文档的 standard）：明确 400，避免落到分档定价查不到报误导文案
                if (!qvI2)
                  return { error: { status: 400, body: { error: { type: "invalid_parameter", message: "该模型质量档仅支持：" + em.qualities.join(" / ") + "，当前传了 " + String(b.quality) }, message: "不支持的质量档位：" + String(b.quality) } } };
              } else if (em.qDef) qvI2 = String(em.qDef);
              if (qvI2) pf2.quality = qvI2;
            }
          }
          // GIF 动图参数（显式 gif 才送）：帧数 2~16（缺省 9）、每帧时长 20~655350ms（缺省 200），越界 400
          if (fmtI2 === "gif") {
            var fcIn2 = b.frame_count != null ? b.frame_count : b.frameCount;
            if (fcIn2 != null && String(fcIn2) !== "") {
              var fcn2 = parseInt(String(fcIn2), 10);
              if (isNaN(fcn2) || fcn2 < 2 || fcn2 > 16)
                return { error: { status: 400, body: { error: { type: "invalid_parameter", message: "GIF 帧数 frame_count 支持 2 ~ 16，当前传了 " + String(fcIn2) }, message: "帧数超出范围" } } };
              pf2.frame_count = fcn2;
            }
            var fdIn2 = b.frame_duration_ms != null ? b.frame_duration_ms : b.frameDurationMs;
            if (fdIn2 != null && String(fdIn2) !== "") {
              var fdn2 = parseInt(String(fdIn2), 10);
              if (isNaN(fdn2) || fdn2 < 20 || fdn2 > 655350)
                return { error: { status: 400, body: { error: { type: "invalid_parameter", message: "GIF 每帧时长 frame_duration_ms 支持 20 ~ 655350 毫秒，当前传了 " + String(fdIn2) }, message: "每帧时长超出范围" } } };
              pf2.frame_duration_ms = fdn2;
            }
          }
          // moderation（声明 mods 的模型）：low 宽松（上游缺省）/ auto 标准；认不出 400，没传不发
          if (em.mods && b.moderation != null && String(b.moderation) !== "") {
            var mdIn2 = String(b.moderation).trim().toLowerCase();
            var mdOk2 = false;
            for (var mdK2 = 0; mdK2 < em.mods.length; mdK2++)
              if (String(em.mods[mdK2]).toLowerCase() === mdIn2) { mdOk2 = true; break; }
            if (!mdOk2)
              return { error: { status: 400, body: { error: { type: "invalid_parameter", message: "内容审核 moderation 仅支持：" + em.mods.join(" / ") + "，当前传了 " + String(b.moderation) }, message: "无效的审核档位" } } };
            pf2.moderation = mdIn2;
          }
          var tl2 = String(
            b.thinking_level != null
              ? b.thinking_level
              : b.thinkingLevel != null
                ? b.thinkingLevel
                : "",
          )
            .trim()
            .toLowerCase();
          if (tl2 === "fast") tl2 = "minimal";
          if (tl2 === "deep" || tl2 === "depth") tl2 = "high";
          // noThink：该模型卡没有 thinking_level 参数（如 GM 3 Pro），不透传给上游
          if ((tl2 === "minimal" || tl2 === "high") && !em.noThink) pf2.thinking_level = tl2;
          // MJ MW 8.2 结构化风格参数（声明 mwx 的模型，模型卡口径）：全部可选，不传走上游缺省；
          // 数值参数越界 400（与引擎/格式同一严格校验精神），卡标别名 stylize←s / chaos←c / weird←w 兼容收；
          // sref ≤5 项（公网直链 / MJ 数字风格码 / "random"）、raw 兼容卡标 style:true 别名。
          if (em.mwx) {
            // 上游对本模型严格白名单校验（实测未声明字段直接拒单：unsupported parameter "mode"）：
            // 平铺构造器通用下发的 mode/n/count 与客户端可能带的 thinking_level 全部裁掉，只留卡标字段。
            delete pf2.mode;
            delete pf2.n;
            delete pf2.count;
            delete pf2.thinking_level;
            var mwmKs9 = [["iw",0,3,false],["sw",0,1000,true],["ow",0,1000,true],["stylize",0,1000,true],["chaos",0,100,true],["weird",0,3000,true],["seed",0,4294967295,true],["exp",0,100,true]];
            for (var mwi9 = 0; mwi9 < mwmKs9.length; mwi9++) {
              var mwk9 = mwmKs9[mwi9][0];
              var mwv9 = b[mwk9];
              if (mwv9 == null && mwk9 === "stylize") mwv9 = b.s;
              if (mwv9 == null && mwk9 === "chaos") mwv9 = b.c;
              if (mwv9 == null && mwk9 === "weird") mwv9 = b.w;
              if (mwv9 == null || String(mwv9) === "") continue;
              var mwn9 = Number(mwv9);
              if (isNaN(mwn9) || mwn9 < mwmKs9[mwi9][1] || mwn9 > mwmKs9[mwi9][2] || (mwmKs9[mwi9][3] && mwn9 !== Math.floor(mwn9)))
                return {
                  error: {
                    status: 400,
                    body: { error: { type: "invalid_parameter", message: mwk9 + " 支持 " + mwmKs9[mwi9][1] + " ~ " + mwmKs9[mwi9][2] + (mwmKs9[mwi9][3] ? "（整数）" : "") + "，当前传了 " + String(mwv9) }, message: mwk9 + " 超出范围" },
                  },
                };
              pf2[mwk9] = mwn9;
            }
            var mwneg9 = b.negative_prompt != null && String(b.negative_prompt) !== "" ? String(b.negative_prompt) : b.no != null ? String(b.no) : "";
            if (mwneg9 !== "") pf2.negative_prompt = mwneg9;
            if (b.sref != null && String(b.sref) !== "") {
              var mwsArr9 = [];
              if (Object.prototype.toString.call(b.sref) === "[object Array]") {
                for (var mwsI9 = 0; mwsI9 < b.sref.length; mwsI9++) {
                  var mwsS9 = String(b.sref[mwsI9] == null ? "" : b.sref[mwsI9]).trim();
                  if (mwsS9 !== "") mwsArr9.push(mwsS9);
                }
              } else {
                var mwsOne9 = String(b.sref).trim();
                if (mwsOne9 !== "") mwsArr9.push(mwsOne9);
              }
              if (mwsArr9.length > 5)
                return {
                  error: {
                    status: 400,
                    body: { error: { type: "invalid_parameter", message: "风格参考 sref 最多支持 5 项，当前传了 " + mwsArr9.length + " 项" }, message: "风格参考超出上限" },
                  },
                };
              if (mwsArr9.length) pf2.sref = mwsArr9;
            }
            if (b.oref != null && String(b.oref).trim() !== "") pf2.oref = String(b.oref).trim();
            if (b.raw === true || String(b.raw).toLowerCase() === "true" || b.style === true || String(b.style).toLowerCase() === "true") pf2.raw = true;
            if (b.tile === true || String(b.tile).toLowerCase() === "true") pf2.tile = true;
            if (b.draft === true || String(b.draft).toLowerCase() === "true") pf2.draft = true;
          }
          if (em.krw) {
            // Image 2.6 Flare（KR）：与 MW 同款严格白名单教训——平铺构造器通用下发的 mode/count 卡标未声明，全部裁掉；
            // n 保留（卡标允许 1~1，通用固定 1 合法）；客户端可能带的 thinking_level 一并裁掉。
            delete pf2.mode;
            delete pf2.count;
            delete pf2.thinking_level;
          }
          if (imgs.length) pf2.images = imgs;
          subUrl = (AG ? "https://1a2.cn" : base0) + "/v1/images/generations";
          subBody = pf2;
        } else if (em.api === "gemini") {
          // Gemini 原生协议通道（专属渠道 1a2.cn，POST /v1beta/models/<上游ID>:generateContent，2026年12月新增）：
          // 提示词与参考图平铺进 contents[0].parts（参考图按官方口径下载直链转 inlineData 内嵌，
          // 渠道不接受裸 URL 引用）；出图参数放 generationConfig.imageConfig（imageSize/aspectRatio）。
          var gParts = [{ text: prompt0 }];
          for (var giG = 0; giG < imgs.length; giG++) {
            var gdG = null;
            try {
              gdG = $http.send({ url: imgs[giG], method: "GET", timeout: 60 });
            } catch (_) {}
            var gRaw = null;
            if (gdG && gdG.statusCode >= 200 && gdG.statusCode < 300) {
              try { gRaw = gdG.RawData(); } catch (_) {}
            }
            if (!gRaw || gRaw.length < 64)
              return {
                error: {
                  status: 400,
                  body: {
                    error: {
                      type: "reference_image_invalid",
                      message: "第 " + (giG + 1) + " 张参考图直链读取失败，请重新上传或提供可直接访问的图片直链",
                    },
                    message: "参考图直链读取失败，本次未扣费",
                  },
                },
              };
            if (gRaw.length > 8000000)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "reference_image_invalid", message: "第 " + (giG + 1) + " 张参考图超过 8MB，请压缩后重试" },
                    message: "参考图过大（上限 8MB/张）",
                  },
                },
              };
            var gMime = "image/png";
            var gExtG = String(imgs[giG]).split("?")[0].split("#")[0].toLowerCase();
            if (/\.jpe?g$/.test(gExtG)) gMime = "image/jpeg";
            else if (/\.webp$/.test(gExtG)) gMime = "image/webp";
            gParts.push({ inlineData: { mimeType: gMime, data: omniBytesToB64(gRaw) } });
          }
          var gIc = {};
          var gResG = omniSnap(res0, em.res, em.resDef || null);
          var gRatioG = omniSnap(ratio0, em.ratio, em.ratioDef || null);
          if (gResG) gIc.imageSize = gResG;
          if (gRatioG) gIc.aspectRatio = gRatioG;
          var gBody = { contents: [{ role: "user", parts: gParts }] };
          // imageSize 必带（不传上游按 1K 计费出图，与站内计费档位口径保持显式一致）
          if (!gIc.imageSize && em.resDef) gIc.imageSize = String(em.resDef);
          if (gIc.imageSize || gIc.aspectRatio) gBody.generationConfig = { imageConfig: gIc };
          subUrl = "https://1a2.cn/v1beta/models/" + String(em.ag_up || em.up) + ":generateContent";
          subBody = gBody;
        } else {
          subUrl = base0 + "/api/v1/model-runtime/invoke";
          subBody = { modality: "image", model_id: em.up, operation: imgs.length ? "edit" : "generate", params: pr };
        }
      } else {
        // 分辨率分档时长（duresByRes）：按实际出片档位收敛秒数（未传分辨率时按缺省档判定）。
        var __dResG = em.dures;
        if (em.duresByRes) {
          var __dResK = String(res0 != null ? res0 : (em.resDef || "")).trim().toLowerCase();
          if (em.duresByRes[__dResK]) __dResG = em.duresByRes[__dResK];
        }
        var dur0 = omniSnapDur(b.duration != null ? b.duration : b.duration_seconds, __dResG, em.unit);
        // 显式 mode 优先（客户端可指定 text-to-video/first-frame/first-last/reference 等），
        // 未指定时按图片数量自动路由
        var modeV = String(b.mode || "").trim();
        if (!modeV) modeV = omniPickMode(imgs.length, em.modes);
        subBody = { model: em.up, prompt: prompt0, count: 1, mode: modeV };
        var ar0 = omniSnap(ratio0, em.ratio, null);
        if (ar0) subBody.aspect_ratio = ar0;
        var rv0 = omniSnap(res0, em.res, null);
        if (rv0) subBody.resolution = rv0;
        if (dur0 != null) subBody.duration = dur0;
        if (imgs.length) subBody.images = imgs;
        // 参考视频透传（SD2.5 特价按次等支持参考生：≤10 段、总时长 ≤30s）
        var vidsIn = b.videos != null ? b.videos : b.videoUrls != null ? b.videoUrls : b.video_urls;
        if (vidsIn != null) {
          var vids0 = [];
          var va0 = Array.isArray(vidsIn) ? vidsIn : [vidsIn];
          for (var vi0 = 0; vi0 < va0.length; vi0++) {
            var vu0 = String(va0[vi0] || "").trim();
            if (vu0 && (/^https?:\/\//i.test(vu0) || /^data:(image|video|audio)\//i.test(vu0) || omniLooksB64(vu0))) vids0.push(vu0);
          }
          if (vids0.length) subBody.videos = vids0;
        }
        // 参考视频合计秒数（上游按输入秒计费的估价依据，客户端如实申报则原样带上）
        if (subBody.videos) {
          var vtd0 = Number(b.video_total_duration_sec != null ? b.video_total_duration_sec : b.videoTotalDurationSec);
          if (!isNaN(vtd0) && vtd0 > 0) subBody.video_total_duration_sec = vtd0;
        }
        // 参考音频透传（≤10 段、总时长 ≤15s，须同时带参考图——由上游校验）
        var audsIn = b.audios != null ? b.audios : b.audioUrls != null ? b.audioUrls : b.audio_urls;
        if (audsIn != null) {
          var auds0 = [];
          var aa0 = Array.isArray(audsIn) ? audsIn : [audsIn];
          for (var ai0 = 0; ai0 < aa0.length; ai0++) {
            var au0 = String(aa0[ai0] || "").trim();
            if (au0 && (/^https?:\/\//i.test(au0) || /^data:(image|video|audio)\//i.test(au0) || omniLooksB64(au0))) auds0.push(au0);
          }
          if (auds0.length) subBody.audios = auds0;
        }
        // 记录归一后的时长供计费（按秒模型结算用）
        subBody.__omniDur = dur0;
        // 自定义货号（管理后台「模型管理」）素材支持开关：上限显式为 0 = 不支持该类素材，
        // 提交前拦截（不扣费）。内置货号不会显式配 0（缺省即不限制），不受影响；
        // 视频参考的不支持口径由各渠道分支的 noRefV 处理（站内丢弃不透传）。
        if (em && em.maxImg === 0 && subBody.images && subBody.images.length)
          return {
            error: {
              status: 400,
              body: {
                error: { type: "invalid_parameter", message: "该模型不支持图片参考（当前带了 " + subBody.images.length + " 张），请移除图片后重试" },
                message: "该模型不支持图片参考",
              },
            },
          };
        if (em && em.maxAud === 0 && subBody.audios && subBody.audios.length)
          return {
            error: {
              status: 400,
              body: {
                error: { type: "invalid_parameter", message: "该模型不支持音频参考（当前带了 " + subBody.audios.length + " 段），请移除音频后重试" },
                message: "该模型不支持音频参考",
              },
            },
          };
        if (em.api === "media") {
          // 2026-11-03 新协议（/v1/media/generate）：参数嵌套在 params、时长为字符串枚举。
          // 2026-11-17 起支持可声明 maxCount 的批量模型（MU 1~50 成倍计价）与六模式素材校验；
          // 未声明 maxCount 的旧媒体通道模型维持「按次特价一次一张」口径不变。
          var cntN0 = 1;
          if (em.maxCount) {
            var cin0 = parseInt(String(b.count == null ? "1" : b.count), 10);
            if (!isNaN(cin0) && cin0 > 1) cntN0 = Math.min(cin0, Number(em.maxCount) || 1);
          } else if (Number(b.count) > 1)
            return {
              error: {
                status: 400,
                body: {
                  error: { type: "invalid_parameter", message: "该模型按次特价出售，暂不支持一次生成多张（count 仅支持 1）" },
                  message: "该模型按次特价出售，暂不支持一次生成多张（count 仅支持 1）",
                },
              },
            };
          // 显式模式必须落在模型卡声明范围内（auto 路由已由 omniPickMode 收敛，不校验）
          var modeIn0 = String(b.mode || "").trim();
          if (modeIn0 && em.modes && em.modes.indexOf(modeIn0) < 0)
            return {
              error: {
                status: 400,
                body: {
                  error: { type: "invalid_parameter", message: "该模型不支持生成模式 " + modeIn0 + "（可用：" + em.modes.join(" / ") + "）" },
                  message: "不支持的生成模式 " + modeIn0,
                },
              },
            };
          var modeF0 = modeIn0 || modeV;
          // 源视频/参考视频收集（续写源片与多模态参考视频共用此组）：直链 / Data URL / 裸 Base64 都收
          var vidsM0 = [];
          var vtdM0 = 0;
          var vIn0 = b.videos != null ? b.videos : b.videoUrls != null ? b.videoUrls : b.video_urls;
          if (vIn0 != null) {
            var vaM0 = Array.isArray(vIn0) ? vIn0 : [vIn0];
            for (var viM0 = 0; viM0 < vaM0.length; viM0++) {
              var vuM0 = String(vaM0[viM0] || "").trim();
              if (!vuM0) continue;
              if (/^https?:\/\//i.test(vuM0) || /^data:(video|image|audio)\//i.test(vuM0) || omniLooksB64(vuM0)) vidsM0.push(vuM0);
            }
          }
          if (vidsM0.length) {
            var vtdIn0 = Number(b.video_total_duration_sec != null ? b.video_total_duration_sec : b.videoTotalDurationSec);
            if (!isNaN(vtdIn0) && vtdIn0 > 0) vtdM0 = vtdIn0;
          }
          // 参考音频收集（多模态参考模式的音色/配乐参考）：直链 / Data URL / 裸 Base64 都收
          var audsM0 = [];
          var aIn0 = b.audios != null ? b.audios : b.audioUrls != null ? b.audioUrls : b.audio_urls;
          if (aIn0 != null) {
            var aaA0 = Array.isArray(aIn0) ? aIn0 : [aIn0];
            for (var aiA0 = 0; aiA0 < aaA0.length; aiA0++) {
              var auA0 = String(aaA0[aiA0] || "").trim();
              if (!auA0) continue;
              if (/^https?:\/\//i.test(auA0) || /^data:(audio|image|video)\//i.test(auA0) || omniLooksB64(auA0)) audsM0.push(auA0);
            }
          }
          // 隐式模式纠偏：omniPickMode 只看图片数，带参考视频/音频的请求会被误判成文生/首帧。
          // 未显式传 mode 且模型卡声明了视频/音频所属模式时，按素材把模式纠到对应档。
          if (!modeIn0) {
            if (audsM0.length && em.audModes && em.audModes.length && em.audModes.indexOf(modeF0) < 0)
              modeF0 = em.audModes[0];
            else if (vidsM0.length && em.vidByMode && em.vidByMode[modeF0] == null) {
              for (var vkR0 in em.vidByMode) {
                modeF0 = vkR0;
                break;
              }
            }
          }
          // 模式级参考图上限（文生 0 / 首帧 1 / 首尾帧 2 / 导演 6 / 续写 1）
          if (em.maxImgByMode && em.maxImgByMode[modeF0] != null && imgs.length > Number(em.maxImgByMode[modeF0]))
            return {
              error: {
                status: 400,
                body: {
                  error: { type: "invalid_parameter", message: Number(em.maxImgByMode[modeF0]) === 0 ? modeF0 + " 模式不支持参考图，请去掉图片或改选生成模式（当前 " + imgs.length + " 张）" : modeF0 + " 模式最多支持 " + em.maxImgByMode[modeF0] + " 张参考图（当前 " + imgs.length + " 张）" },
                  message: "参考图数量超过该模式上限",
                },
              },
            };
          var isExt0 = modeF0 === "extend";
          var vidCap0 = isExt0 ? 1 : em.vidByMode && em.vidByMode[modeF0] != null ? Number(em.vidByMode[modeF0]) : null;
          if (isExt0) {
            if (vidsM0.length !== 1)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "视频续写需要且仅支持上传 1 段源视频（≤10 秒），请通过 videos 字段传入" },
                    message: "视频续写需要 1 段源视频",
                  },
                },
              };
          } else if (vidsM0.length && vidCap0 == null)
            return {
              error: {
                status: 400,
                body: {
                  error: { type: "invalid_parameter", message: em.vidByMode ? "参考视频仅 " + Object.keys(em.vidByMode).join(" / ") + " 模式支持（当前模式 " + modeF0 + "）" : "源视频仅视频续写（extend）模式支持，当前模式不支持上传源视频" },
                  message: "该模式不支持参考视频",
                },
              },
            };
          else if (vidCap0 != null && vidsM0.length > vidCap0)
            return {
              error: {
                status: 400,
                body: {
                  error: { type: "invalid_parameter", message: "该模式参考视频最多 " + vidCap0 + " 段（当前 " + vidsM0.length + " 段）" },
                  message: "参考视频数量超过上限",
                },
              },
            };
          // 参考音频模式/数量/搭配守卫（模型卡：仅声明模式可用、有数量上限、必须搭配图或视频）
          if (audsM0.length) {
            if (!em.audModes || em.audModes.indexOf(modeF0) < 0)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "参考音频仅 " + ((em.audModes && em.audModes.join(" / ")) || "无") + " 模式支持（当前模式 " + modeF0 + "）" },
                    message: "该模式不支持参考音频",
                  },
                },
              };
            if (em.maxAud && audsM0.length > Number(em.maxAud))
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "参考音频最多 " + em.maxAud + " 段（当前 " + audsM0.length + " 段）" },
                    message: "参考音频数量超过上限",
                  },
                },
              };
            if (imgs.length + vidsM0.length === 0)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "参考音频需搭配至少 1 张参考图或 1 段参考视频使用，不能单独上传" },
                    message: "参考音频缺少搭配的图或视频",
                  },
                },
              };
          }
          // 时长按模式档位收敛：导演 10/20/30/60，续写不单独下发（成片=源+续写）；参考生 >4 图只能 10 秒
          var dursF0 = (em.duresByMode && em.duresByMode[modeF0]) || em.dures;
          var durF0 = dur0;
          if (em.duresByMode && em.duresByMode[modeF0]) durF0 = omniSnapDur(b.duration != null ? b.duration : b.duration_seconds, dursF0, em.unit);
          // 「参考生 >4 图锁 10 秒」是 MU 模型卡特例（refImgDurLock 声明才生效），不再全局套用。
          // 2026-11-20 站长反馈「本地发 30 秒上游收到 10 秒」：显式要了更长秒数时不再静默降档，
          // 直接 400 讲清规则（少传参考图或改选时长）；没传时长的缺省补档仍按 10 秒静默放行。
          if (em.refImgDurLock && modeF0 === "reference" && imgs.length > 4) {
            var __durRawF0 = parseInt(String(b.duration != null ? b.duration : b.duration_seconds == null ? "" : b.duration_seconds), 10);
            if (!isNaN(__durRawF0) && __durRawF0 > Number(em.refImgDurLock))
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "参考生视频超过 4 张参考图时仅支持 " + em.refImgDurLock + " 秒，请减少参考图或改选 " + em.refImgDurLock + " 秒" },
                    message: "超过 4 张参考图仅支持 " + em.refImgDurLock + " 秒",
                  },
                },
              };
            durF0 = omniSnapDur(Number(em.refImgDurLock), dursF0 || em.dures, em.unit);
          }
          // 窄比例守卫：3:2 / 2:3 仅文生/参考模式且仅 10 秒档
          if (em.narrowRatio && ar0 && em.narrowRatio.list.indexOf(String(ar0)) >= 0) {
            if ((em.narrowRatio.modes || []).indexOf(modeF0) < 0)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "3:2 / 2:3 比例仅文生视频与参考生视频模式支持" },
                    message: "该模式不支持 3:2 / 2:3 比例",
                  },
                },
              };
            if ((em.narrowRatio.dures || []).length && em.narrowRatio.dures.indexOf(durF0) < 0)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "3:2 / 2:3 比例仅支持 10 秒时长，请改选 16:9 / 9:16 / 1:1 / 4:3 / 3:4" },
                    message: "该比例不支持所选时长",
                  },
                },
              };
          }
          // 媒体视频通道的 Base64 素材转存（此前仅生图通道做，视频路径裸 Base64 会被上游拒收）：
          // 图片走与生图同一套解码+转存；视频额外做魔数识别（mp4/webm）并按视频口径匿名验证
          var b64ModeV = "";
          try {
            var srMV = $app.findFirstRecordByData("site_settings", "key", "OMNI_B64_MODE");
            if (srMV) b64ModeV = String(srMV.get("value") || "").trim().toLowerCase();
          } catch (_) {}
          for (var biV = 0; biV < imgs.length; biV++) {
            var rwV = String(imgs[biV]);
            var plV = "", extV = "";
            if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(rwV)) {
              var dmV = rwV.match(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([\s\S]*)$/i);
              if (!dmV) continue;
              plV = dmV[2];
              extV = omniExtFromMime(dmV[1]) || omniB64MagicExt(plV);
            } else if (omniLooksB64(rwV)) {
              plV = rwV;
              extV = omniB64MagicExt(rwV);
            } else continue;
            if (!extV)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "reference_image_invalid", message: "第 " + (biV + 1) + " 张参考图无法识别图片格式（支持 jpg/png/webp/gif 的直链或 Base64）" },
                    message: "参考图无法识别图片格式",
                  },
                },
              };
            if (String(plV).length > 34000000)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "reference_image_too_large", message: "第 " + (biV + 1) + " 张参考图超过单张 25MB 上限" },
                    message: "参考图超过单张 25MB 上限",
                  },
                },
              };
            if (b64ModeV === "passthrough") {
              if (!/^data:image\//i.test(rwV))
                imgs[biV] = "data:image/" + (extV === "jpg" ? "jpeg" : extV) + ";base64," + String(plV).replace(/\s+/g, "");
              continue;
            }
            var dcV = omniB64Decode(plV);
            if (!dcV || dcV.length < 64)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "reference_image_invalid", message: "第 " + (biV + 1) + " 张参考图 Base64 解码失败，请检查编码内容是否完整" },
                    message: "参考图 Base64 解码失败",
                  },
                },
              };
            var urV = omniUploadRef(dcV, extV, slug, uidStr, "image");
            if (urV.err)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "reference_image_upload_failed", message: "第 " + (biV + 1) + " 张参考图转存失败：" + urV.err },
                    message: "参考图转存失败，本次未扣费",
                  },
                },
              };
            imgs[biV] = urV.url;
          }
          for (var vjV = 0; vjV < vidsM0.length; vjV++) {
            var rwV2 = String(vidsM0[vjV]);
            if (/^https?:\/\//i.test(rwV2)) continue;
            var plV2 = "", extV2 = "";
            if (/^data:(video|audio)\/[a-z0-9.+-]+;base64,/i.test(rwV2)) {
              var dmV2 = rwV2.match(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([\s\S]*)$/i);
              if (!dmV2)
                return { error: { status: 400, body: { error: { type: "reference_video_invalid", message: "源视频 Data URL 格式不正确" }, message: "源视频格式不正确" } } };
              plV2 = dmV2[2];
              var mm2 = String(dmV2[1]).toLowerCase();
              if (mm2.indexOf("mp4") >= 0) extV2 = "mp4";
              else if (mm2.indexOf("webm") >= 0) extV2 = "webm";
              else if (mm2.indexOf("quicktime") >= 0 || mm2.indexOf("mov") >= 0) extV2 = "mov";
            } else if (omniLooksB64(rwV2)) {
              plV2 = rwV2;
            } else
              return { error: { status: 400, body: { error: { type: "reference_video_invalid", message: "源视频需为直链、Data URL 或 Base64" }, message: "源视频格式不支持" } } };
            if (String(plV2).length > 34000000)
              return { error: { status: 400, body: { error: { type: "reference_video_too_large", message: "源视频超过 25MB 上限，请上传更短视频" }, message: "源视频超过 25MB 上限" } } };
            var dcV2 = omniB64Decode(plV2);
            if (!dcV2 || dcV2.length < 64)
              return { error: { status: 400, body: { error: { type: "reference_video_invalid", message: "源视频 Base64 解码失败，请检查编码内容是否完整" }, message: "源视频 Base64 解码失败" } } };
            if (!extV2) {
              if (String(dcV2).substring(4, 8) === "ftyp") extV2 = "mp4";
              else if (dcV2.charCodeAt(0) === 0x1a && dcV2.charCodeAt(1) === 0x45) extV2 = "webm";
            }
            if (!extV2)
              return { error: { status: 400, body: { error: { type: "reference_video_invalid", message: "无法识别源视频格式（支持 mp4 / webm，≤10 秒）" }, message: "无法识别源视频格式" } } };
            if (b64ModeV === "passthrough") {
              if (!/^data:/.test(rwV2))
                vidsM0[vjV] = "data:video/" + (extV2 === "mov" ? "quicktime" : extV2) + ";base64," + String(plV2).replace(/\s+/g, "");
              continue;
            }
            var urV2 = omniUploadRef(dcV2, extV2, slug, uidStr, "video");
            if (urV2.err)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "reference_video_upload_failed", message: "源视频转存失败：" + urV2.err },
                    message: "源视频转存失败，本次未扣费",
                  },
                },
              };
            vidsM0[vjV] = urV2.url;
          }
          // 参考音频 Base64 转存（与源视频同套路）：Data URL / 裸 Base64 换成稳定直链再送上游，
          // 魔数识别 mp3（ID3/帧同步）/ wav（RIFF+WAVE）/ m4a（ftyp），认不出明确报错
          for (var wjA0 = 0; wjA0 < audsM0.length; wjA0++) {
            var rwA0 = String(audsM0[wjA0]);
            if (/^https?:\/\//i.test(rwA0)) continue;
            var plA0 = "", extA0 = "";
            if (/^data:audio\/[a-z0-9.+-]+;base64,/i.test(rwA0)) {
              var dmA0 = rwA0.match(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([\s\S]*)$/i);
              if (!dmA0)
                return { error: { status: 400, body: { error: { type: "reference_audio_invalid", message: "第 " + (wjA0 + 1) + " 段参考音频 Data URL 格式不正确" }, message: "参考音频格式不正确" } } };
              plA0 = dmA0[2];
              var mmA0 = String(dmA0[1]).toLowerCase();
              if (mmA0.indexOf("wav") >= 0 || mmA0.indexOf("wave") >= 0) extA0 = "wav";
              else if (mmA0.indexOf("mp4") >= 0 || mmA0.indexOf("m4a") >= 0 || mmA0.indexOf("aac") >= 0) extA0 = "m4a";
              else extA0 = "mp3";
            } else if (omniLooksB64(rwA0)) {
              plA0 = rwA0;
            } else
              return { error: { status: 400, body: { error: { type: "reference_audio_invalid", message: "第 " + (wjA0 + 1) + " 段参考音频需为直链、Data URL 或 Base64" }, message: "参考音频格式不支持" } } };
            if (String(plA0).length > 20480000)
              return { error: { status: 400, body: { error: { type: "reference_audio_too_large", message: "第 " + (wjA0 + 1) + " 段参考音频超过单段 15MB 上限，请上传更短音频" }, message: "参考音频超过单段 15MB 上限" } } };
            var dcA0 = omniB64Decode(plA0);
            if (!dcA0 || dcA0.length < 32)
              return { error: { status: 400, body: { error: { type: "reference_audio_invalid", message: "第 " + (wjA0 + 1) + " 段参考音频 Base64 解码失败，请检查编码内容是否完整" }, message: "参考音频 Base64 解码失败" } } };
            if (!extA0) {
              var hdA0 = String(dcA0).substring(0, 12);
              var c0A0 = dcA0.charCodeAt(0), c1A0 = dcA0.charCodeAt(1);
              if (hdA0.substring(0, 3) === "ID3" || (c0A0 === 0xff && (c1A0 & 0xe0) === 0xe0)) extA0 = "mp3";
              else if (hdA0.substring(0, 4) === "RIFF" && hdA0.indexOf("WAVE") >= 0) extA0 = "wav";
              else if (String(dcA0).substring(4, 8) === "ftyp") extA0 = "m4a";
            }
            if (!extA0)
              return { error: { status: 400, body: { error: { type: "reference_audio_invalid", message: "无法识别参考音频格式（支持 mp3 / wav / m4a）" }, message: "无法识别参考音频格式" } } };
            if (b64ModeV === "passthrough") {
              if (!/^data:audio\//i.test(rwA0))
                audsM0[wjA0] = "data:audio/" + (extA0 === "wav" ? "wav" : extA0 === "m4a" ? "x-m4a" : "mpeg") + ";base64," + String(plA0).replace(/\s+/g, "");
              continue;
            }
            var urA0 = omniUploadRef(dcA0, extA0, slug, uidStr, "audio");
            if (urA0.err)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "reference_audio_upload_failed", message: "第 " + (wjA0 + 1) + " 段参考音频转存失败：" + urA0.err },
                    message: "参考音频转存失败，本次未扣费",
                  },
                },
              };
            audsM0[wjA0] = urA0.url;
          }
          var mp0 = { mode: modeF0, count: cntN0 };
          if (isExt0) {
            // 续写成片时长/比例/清晰度均跟随源视频，参数级不下发 duration/aspect_ratio/resolution；
            // 输入按源视频真实秒数计（申报值供上游预估，实扣按上游探测秒数）
            mp0.videos = vidsM0;
            if (vtdM0) mp0.video_total_duration_sec = vtdM0;
            if (imgs.length) mp0.images = imgs;
            // 续写时长语义因模型而异：MU 成片=补满目标秒（不下发）；Seedance 官方口径 duration=新增秒数（下发）
            if (em.extDur && durF0 != null) mp0.duration = String(durF0);
            if (audsM0.length && em.audModes && em.audModes.indexOf("extend") >= 0) mp0.audios = audsM0;
          } else {
            // 比例按模型卡模式放行（ratioModes 声明的才下发；如 H3 首帧/首尾帧由输入图决定、不发）
            if (ar0 && (!em.ratioModes || em.ratioModes.indexOf(modeF0) >= 0)) mp0.aspect_ratio = ar0;
            if (rv0) mp0.resolution = rv0;
            if (durF0 != null) mp0.duration = String(durF0);
            var qv0 = String(b.quality || "").trim();
            var qHit0 = "";
            if (em.quality && qv0) {
              // 档位名大小写/全半角容错（如 fast/FAST、Fast），命中后按模型卡声明值下发
              for (var qiO0 = 0; qiO0 < em.quality.length; qiO0++) {
                if (String(em.quality[qiO0]).toLowerCase() === qv0.toLowerCase()) {
                  qHit0 = String(em.quality[qiO0]);
                  break;
                }
              }
              if (qHit0) mp0.quality = qHit0;
            }
            // 档位×清晰度联动校验（resByQ 声明才生效）：未传档位按模型卡缺省档（qDef）校验，
            // 保证「扣费档位 = 实际出图档位」，避免上游拒单白等一轮
            if (em.resByQ && rv0) {
              var rqL0 = em.resByQ[qHit0 || String(em.qDef || "")] || null;
              if (rqL0 && rqL0.indexOf(String(rv0)) < 0)
                return {
                  error: {
                    status: 400,
                    body: {
                      error: { type: "invalid_parameter", message: "档位 " + (qHit0 || String(em.qDef || "")) + " 仅支持清晰度 " + rqL0.join(" / ") + "（当前 " + rv0 + "），请改选清晰度或切换档位" },
                      message: "该档位不支持所选清晰度",
                    },
                  },
                };
            }
            if (imgs.length) mp0.images = imgs;
            // 多模态参考的视频/音频（如 H3 参考生模式）：vidByMode/audModes 声明的模式才到这里，
            // 视频合计时长按申报透传（实扣以服务端探测真实秒数、多退少补）
            if (vidsM0.length && vidCap0 != null) {
              mp0.videos = vidsM0;
              if (vtdM0) mp0.video_total_duration_sec = vtdM0;
            }
            if (audsM0.length) mp0.audios = audsM0;
            // 原生音频开关：仅模型卡声明支持的模式透传，true/"true" 认，其余按不传（默认带音轨）
            if (em.muteModes && em.muteModes.indexOf(modeF0) >= 0 && b.mute_voice != null)
              mp0.mute_voice = b.mute_voice === true || String(b.mute_voice).toLowerCase() === "true";
            // 风格预设：仅支持模式生效，枚举校验后下发（none=不指定不占参数）
            if (em.styles && em.styleModes && em.styleModes.indexOf(modeF0) >= 0 && b.style_preset != null && String(b.style_preset) !== "") {
              var stIn0 = String(b.style_preset).trim().toLowerCase(), stHit0 = "";
              for (var stj0 = 0; stj0 < em.styles.length; stj0++)
                if (String(em.styles[stj0]).toLowerCase() === stIn0) { stHit0 = String(em.styles[stj0]); break; }
              if (!stHit0)
                return {
                  error: {
                    status: 400,
                    body: {
                      error: { type: "invalid_parameter", message: "无法识别的风格 style_preset：" + String(b.style_preset).substring(0, 40) + "（可用：" + em.styles.join(" / ") + "）" },
                      message: "style_preset 无效",
                    },
                  },
                };
              if (stHit0 !== "none") mp0.style_preset = stHit0;
            }
            // 技能预设：模型卡未公布枚举清单，支持模式下按数组/字符串原样透传，合法性由上游把关
            if (em.skillModes && em.skillModes.indexOf(modeF0) >= 0 && b.skill_preset != null) {
              var skA0 = [];
              if (Array.isArray(b.skill_preset)) {
                for (var skj0 = 0; skj0 < b.skill_preset.length; skj0++) {
                  var skv0 = String(b.skill_preset[skj0] || "").trim();
                  if (skv0) skA0.push(skv0);
                }
              } else {
                var sks0 = String(b.skill_preset).trim();
                if (sks0) skA0.push(sks0);
              }
              if (skA0.length) mp0.skill_preset = skA0;
            }
          }
          // 首尾帧（endFrame 声明的模型）：模型卡要求尾帧走 end_image_url。
          // 用户显式传 end_image_url/last_frame_url 优先（直链/Data URL/裸 Base64 都收，Base64 转存）；
          // 未显式传且恰好 2 张图时，按「第 1 张=首帧、第 2 张=尾帧」自动拆，images 只留首帧。
          if (em.endFrame && modeF0 === "first-last") {
            var efIn0 = String(
              b.end_image_url != null ? b.end_image_url : b.endImageUrl != null ? b.endImageUrl : b.last_frame_url || "",
            ).trim();
            if (efIn0 && /^https?:\/\//i.test(efIn0)) mp0.end_image_url = efIn0;
            else if (efIn0 && /^data:image\//i.test(efIn0)) mp0.end_image_url = efIn0;
            else if (efIn0 && omniLooksB64(efIn0)) {
              var dcEF0 = omniB64Decode(efIn0);
              var extEF0 = dcEF0 && dcEF0.length >= 64 ? omniB64MagicExt(efIn0) : "";
              if (!dcEF0 || dcEF0.length < 64 || !extEF0)
                return {
                  error: {
                    status: 400,
                    body: {
                      error: { type: "reference_image_invalid", message: "尾帧 Base64 无法识别图片格式（支持 jpg/png/webp 的直链或 Base64）" },
                      message: "尾帧无法识别图片格式",
                    },
                  },
                };
              if (String(efIn0).length > 34000000)
                return {
                  error: {
                    status: 400,
                    body: {
                      error: { type: "reference_image_too_large", message: "尾帧超过单张 25MB 上限" },
                      message: "尾帧超过单张 25MB 上限",
                    },
                  },
                };
              if (b64ModeV === "passthrough") {
                mp0.end_image_url = "data:image/" + (extEF0 === "jpg" ? "jpeg" : extEF0) + ";base64," + String(efIn0).replace(/\s+/g, "");
              } else {
                var urEF0 = omniUploadRef(dcEF0, extEF0, slug, uidStr, "image");
                if (urEF0.err)
                  return {
                    error: {
                      status: 400,
                      body: {
                        error: { type: "reference_image_upload_failed", message: "尾帧转存失败：" + urEF0.err },
                        message: "尾帧转存失败，本次未扣费",
                      },
                    },
                  };
                mp0.end_image_url = urEF0.url;
              }
            } else if (!efIn0 && imgs.length === 2) {
              mp0.end_image_url = imgs[1];
              mp0.images = [imgs[0]];
            }
          }
          // 可选回传成片末帧图（模型卡 rlf 声明；不额外收费，部分线路不提供由上游忽略）
          if (em.rlf && b.return_last_frame != null)
            mp0.return_last_frame = b.return_last_frame === true || String(b.return_last_frame).toLowerCase() === "true";
          // 视频超分合同（vidUrl）：params 只保留 url+bitrate 两字段——重建 mp0；源视频恰好 1 段公网 URL，带图/音频 400 拦截。全部提交前、不扣费。
          if (em.vidUrl) {
            if ((imgs || []).length || (audsM0 || []).length)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "视频超分只需要 1 段源视频（videos），不需要也不支持图片/音频素材" },
                    message: "超分输入素材不合法",
                  },
                },
              };
            if (!(vidsM0 || []).length)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "请提供 1 段源视频（videos，公网 http(s) 直链，单个 ≤1GB，短边≥360px）" },
                    message: "缺少源视频",
                  },
                },
              };
            if (vidsM0.length > 1)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "视频超分只需要 1 段源视频（当前 " + vidsM0.length + " 段）" },
                    message: "源视频数量超过上限",
                  },
                },
              };
            mp0 = { url: vidsM0[0] };
            var brS9 = String(b.bitrate != null ? b.bitrate : "").trim();
            if (brS9 !== "") {
              var brN9 = parseInt(brS9, 10);
              if (isNaN(brN9) || brN9 < 1 || brN9 > 20)
                return {
                  error: {
                    status: 400,
                    body: {
                      error: { type: "invalid_parameter", message: "输出码率 bitrate 只支持 1~20 的整数 Mbps（当前 " + b.bitrate + "）" },
                      message: "输出码率不合法",
                    },
                  },
                };
              mp0.bitrate = brN9;
            }
          }
          // 超分上游要求 prompt 非空但不使用其内容：vidUrl 货号客户端未传时垫占位文本。
          subBody = { model: em.up, prompt: prompt0 || (em.vidUrl ? "video upscale" : ""), params: mp0 };
          subBody.__omniDur = durF0;
          subUrl = base0 + "/v1/media/generate";
        } else if (em.nova) {
          // 2026-11-24：nova 系渠道（linge/lecapi）上游只认公网直链，Data URL / 裸 Base64
          // 必须先转存 douya_ref_files 公网直链再送上游——与 media 通道同一套路
          // （OMNI_B64_MODE 开关 + 格式/体积校验 + omniB64Decode 解码 + omniUploadRef 转存），
          // 解码或转存失败直接 400 报错、不扣费。subBody.images 与 imgs 同数组，原地改写两边同步生效。
          var b64ModeN = "";
          try {
            var srN = $app.findFirstRecordByData("site_settings", "key", "OMNI_B64_MODE");
            if (srN) b64ModeN = String(srN.get("value") || "").trim().toLowerCase();
          } catch (_) {}
          if (subBody.images && subBody.images.length) {
            for (var biN = 0; biN < subBody.images.length; biN++) {
              var rwIN = String(subBody.images[biN]);
              if (/^https?:\/\//i.test(rwIN)) continue;
              var plIN = "", extIN = "";
              if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(rwIN)) {
                var dmIN = rwIN.match(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([\s\S]*)$/i);
                if (!dmIN)
                  return { error: { status: 400, body: { error: { type: "reference_image_invalid", message: "第 " + (biN + 1) + " 张参考图 Data URL 格式不正确" }, message: "参考图格式不正确" } } };
                plIN = dmIN[2];
                extIN = omniExtFromMime(dmIN[1]) || omniB64MagicExt(plIN);
              } else if (omniLooksB64(rwIN)) {
                plIN = rwIN;
                extIN = omniB64MagicExt(rwIN);
              } else continue;
              if (!extIN)
                return { error: { status: 400, body: { error: { type: "reference_image_invalid", message: "第 " + (biN + 1) + " 张参考图无法识别图片格式（支持 jpg/png/webp/gif 的直链或 Base64）" }, message: "参考图无法识别图片格式" } } };
              if (String(plIN).length > 34000000)
                return { error: { status: 400, body: { error: { type: "reference_image_too_large", message: "第 " + (biN + 1) + " 张参考图超过单张 25MB 上限" }, message: "参考图超过单张 25MB 上限" } } };
              if (b64ModeN === "passthrough") {
                if (!/^data:image\//i.test(rwIN)) subBody.images[biN] = "data:image/" + (extIN === "jpg" ? "jpeg" : extIN) + ";base64," + String(plIN).replace(/\s+/g, "");
                continue;
              }
              var dcIN = omniB64Decode(plIN);
              if (!dcIN || dcIN.length < 64)
                return { error: { status: 400, body: { error: { type: "reference_image_invalid", message: "第 " + (biN + 1) + " 张参考图 Base64 解码失败，请检查编码内容是否完整" }, message: "参考图 Base64 解码失败" } } };
              var urIN = omniUploadRef(dcIN, extIN, slug, uidStr, "image");
              if (urIN.err)
                return { error: { status: 400, body: { error: { type: "reference_image_upload_failed", message: "第 " + (biN + 1) + " 张参考图转存失败：" + urIN.err }, message: "参考图转存失败，本次未扣费" } } };
              subBody.images[biN] = urIN.url;
            }
          }
          if (subBody.audios && subBody.audios.length) {
            for (var wjAN = 0; wjAN < subBody.audios.length; wjAN++) {
              var rwAN = String(subBody.audios[wjAN]);
              if (/^https?:\/\//i.test(rwAN)) continue;
              var plAN = "", extAN = "";
              if (/^data:audio\/[a-z0-9.+-]+;base64,/i.test(rwAN)) {
                var dmAN = rwAN.match(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([\s\S]*)$/i);
                if (!dmAN)
                  return { error: { status: 400, body: { error: { type: "reference_audio_invalid", message: "第 " + (wjAN + 1) + " 段参考音频 Data URL 格式不正确" }, message: "参考音频格式不正确" } } };
                plAN = dmAN[2];
                var mmAN = String(dmAN[1]).toLowerCase();
                if (mmAN.indexOf("wav") >= 0 || mmAN.indexOf("wave") >= 0) extAN = "wav";
                else if (mmAN.indexOf("mp4") >= 0 || mmAN.indexOf("m4a") >= 0 || mmAN.indexOf("aac") >= 0) extAN = "m4a";
                else extAN = "mp3";
              } else if (omniLooksB64(rwAN)) {
                plAN = rwAN;
              } else
                return { error: { status: 400, body: { error: { type: "reference_audio_invalid", message: "第 " + (wjAN + 1) + " 段参考音频需为直链、Data URL 或 Base64" }, message: "参考音频格式不支持" } } };
              if (String(plAN).length > 20480000)
                return { error: { status: 400, body: { error: { type: "reference_audio_too_large", message: "第 " + (wjAN + 1) + " 段参考音频超过单段 15MB 上限，请上传更短音频" }, message: "参考音频超过单段 15MB 上限" } } };
              var dcAN = omniB64Decode(plAN);
              if (!dcAN || dcAN.length < 32)
                return { error: { status: 400, body: { error: { type: "reference_audio_invalid", message: "第 " + (wjAN + 1) + " 段参考音频 Base64 解码失败，请检查编码内容是否完整" }, message: "参考音频 Base64 解码失败" } } };
              if (!extAN) {
                var hdAN = String(dcAN).substring(0, 12);
                var c0AN = dcAN.charCodeAt(0), c1AN = dcAN.charCodeAt(1);
                if (hdAN.substring(0, 3) === "ID3" || (c0AN === 0xff && (c1AN & 0xe0) === 0xe0)) extAN = "mp3";
                else if (hdAN.substring(0, 4) === "RIFF" && hdAN.indexOf("WAVE") >= 0) extAN = "wav";
                else if (String(dcAN).substring(4, 8) === "ftyp") extAN = "m4a";
              }
              if (!extAN)
                return { error: { status: 400, body: { error: { type: "reference_audio_invalid", message: "无法识别参考音频格式（支持 mp3 / wav / m4a）" }, message: "无法识别参考音频格式" } } };
              if (b64ModeN === "passthrough") {
                if (!/^data:audio\//i.test(rwAN)) subBody.audios[wjAN] = "data:audio/" + (extAN === "wav" ? "wav" : extAN === "m4a" ? "x-m4a" : "mpeg") + ";base64," + String(plAN).replace(/\s+/g, "");
                continue;
              }
              var urAN = omniUploadRef(dcAN, extAN, slug, uidStr, "audio");
              if (urAN.err)
                return { error: { status: 400, body: { error: { type: "reference_audio_upload_failed", message: "第 " + (wjAN + 1) + " 段参考音频转存失败：" + urAN.err }, message: "参考音频转存失败，本次未扣费" } } };
              subBody.audios[wjAN] = urAN.url;
            }
          }
          if (!em.noRefV && subBody.videos && subBody.videos.length) {
            for (var vjVN = 0; vjVN < subBody.videos.length; vjVN++) {
              var rwVN = String(subBody.videos[vjVN]);
              if (/^https?:\/\//i.test(rwVN)) continue;
              var plVN = "", extVN = "";
              if (/^data:(video|audio)\/[a-z0-9.+-]+;base64,/i.test(rwVN)) {
                var dmVN = rwVN.match(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([\s\S]*)$/i);
                if (!dmVN)
                  return { error: { status: 400, body: { error: { type: "reference_video_invalid", message: "第 " + (vjVN + 1) + " 段参考视频 Data URL 格式不正确" }, message: "参考视频格式不正确" } } };
                plVN = dmVN[2];
                var mmVN = String(dmVN[1]).toLowerCase();
                if (mmVN.indexOf("mp4") >= 0) extVN = "mp4";
                else if (mmVN.indexOf("webm") >= 0) extVN = "webm";
                else if (mmVN.indexOf("quicktime") >= 0 || mmVN.indexOf("mov") >= 0) extVN = "mov";
              } else if (omniLooksB64(rwVN)) {
                plVN = rwVN;
              } else
                return { error: { status: 400, body: { error: { type: "reference_video_invalid", message: "第 " + (vjVN + 1) + " 段参考视频需为直链、Data URL 或 Base64" }, message: "参考视频格式不支持" } } };
              if (String(plVN).length > 34000000)
                return { error: { status: 400, body: { error: { type: "reference_video_too_large", message: "第 " + (vjVN + 1) + " 段参考视频超过 25MB 上限，请上传更短视频" }, message: "参考视频超过 25MB 上限" } } };
              var dcVN = omniB64Decode(plVN);
              if (!dcVN || dcVN.length < 64)
                return { error: { status: 400, body: { error: { type: "reference_video_invalid", message: "第 " + (vjVN + 1) + " 段参考视频 Base64 解码失败，请检查编码内容是否完整" }, message: "参考视频 Base64 解码失败" } } };
              if (!extVN) {
                if (String(dcVN).substring(4, 8) === "ftyp") extVN = "mp4";
                else if (dcVN.charCodeAt(0) === 0x1a && dcVN.charCodeAt(1) === 0x45) extVN = "webm";
              }
              if (!extVN)
                return { error: { status: 400, body: { error: { type: "reference_video_invalid", message: "无法识别参考视频格式（支持 mp4 / webm）" }, message: "无法识别参考视频格式" } } };
              if (b64ModeN === "passthrough") {
                if (!/^data:/.test(rwVN)) subBody.videos[vjVN] = "data:video/" + (extVN === "mov" ? "quicktime" : extVN) + ";base64," + String(plVN).replace(/\s+/g, "");
                continue;
              }
              var urVN = omniUploadRef(dcVN, extVN, slug, uidStr, "video");
              if (urVN.err)
                return { error: { status: 400, body: { error: { type: "reference_video_upload_failed", message: "第 " + (vjVN + 1) + " 段参考视频转存失败：" + urVN.err }, message: "参考视频转存失败，本次未扣费" } } };
              subBody.videos[vjVN] = urVN.url;
            }
          }
          if (em.fc) {
            // A创作自有协议提交口径：平铺体 {model,variant,resolution,prompt,aspect_ratio,duration(数字秒),media}；
            // 素材走 media 数组 [{role,type,url}]——上游只认公网直链（b64/文件名一律拒收），
            // 前面 Base64 转存段已统一成直链。音图数量按模型卡上限前置拦截（不扣费）；
            // 视频参考与 hy/gv 渠道同 noRefV 口径：站内丢弃不透传。首尾帧上游不支持，
            // 图片一律按 reference_image 下发（与 hy 渠道同降级口径）。
            var __fcImgA = subBody.images && subBody.images.length ? subBody.images : [];
            var __fcAudA = subBody.audios && subBody.audios.length ? subBody.audios : [];
            if (em.maxImg && __fcImgA.length > Number(em.maxImg))
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "参考图最多 " + em.maxImg + " 张（当前 " + __fcImgA.length + " 张）" },
                    message: "参考图数量超过上限",
                  },
                },
              };
            if (em.maxAud && __fcAudA.length > Number(em.maxAud))
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "参考音频最多 " + em.maxAud + " 段（当前 " + __fcAudA.length + " 段）" },
                    message: "参考音频数量超过上限",
                  },
                },
              };
            var __fcMedia = [];
            for (var fiF = 0; fiF < __fcImgA.length; fiF++)
              __fcMedia.push({ role: "reference_image", type: "image", url: String(__fcImgA[fiF]) });
            for (var faF = 0; faF < __fcAudA.length; faF++)
              __fcMedia.push({ role: "reference_audio", type: "audio", url: String(__fcAudA[faF]) });
            var fcBody = {
              model: em.up,
              variant: em.fcVar || "720P",
              resolution: "VIDEO_" + (em.fcVar || "720P"),
              prompt: prompt0,
              aspect_ratio: ar0 || em.ratioDef || "16:9",
              duration: dur0 != null ? Number(dur0) : Number((em.dures && em.dures[0]) || 5),
              media: __fcMedia,
            };
            fcBody.__omniDur = dur0;
            // 幂等键：上游强制要求（文档明示「生成请求仍需幂等键」）。本地生成短号，
            // 同一次下单的网络异常重发复用该键——上游若已建任务原键返回原任务不重复扣费。
            __idemKey = "douya-" + new Date().getTime().toString(36) + "-" + String(Math.floor(Math.random() * 46656));
            subBody = fcBody;
            subUrl = base0 + "/videos/generations";
          } else if (em.hy) {
            // HY（幻境工厂）自有协议提交口径：平铺体，素材走 reference_* 的 {url} 对象数组（前面 Base64 转存段已统一成公网直链）；
            // 提示词需显式 @imageN/@audioN 引用（按类型独立编号、对应数组顺序）——由网关按素材顺序自动补挂尾部，会员无感知。
            // 音图数量按模型卡上限前置拦截（不扣费）；视频参考与 gv 渠道同 noRefV 口径：站内丢弃不透传。
            var __hyImgA = subBody.images && subBody.images.length ? subBody.images : [];
            var __hyAudA = subBody.audios && subBody.audios.length ? subBody.audios : [];
            if (em.maxImg && __hyImgA.length > Number(em.maxImg))
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "参考图最多 " + em.maxImg + " 张（当前 " + __hyImgA.length + " 张）" },
                    message: "参考图数量超过上限",
                  },
                },
              };
            if (em.maxAud && __hyAudA.length > Number(em.maxAud))
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "参考音频最多 " + em.maxAud + " 段（当前 " + __hyAudA.length + " 段）" },
                    message: "参考音频数量超过上限",
                  },
                },
              };
            var __hyRefs = [];
            var __hyTags = "";
            for (var hiH = 0; hiH < __hyImgA.length; hiH++) {
              __hyRefs.push({ url: String(__hyImgA[hiH]) });
              __hyTags += " @image" + (hiH + 1);
            }
            var hyBody = {
              model: em.up,
              prompt: prompt0 + __hyTags,
              duration: dur0 != null ? String(dur0) : String((em.dures && em.dures[0]) || 5),
              aspect_ratio: ar0 || em.ratioDef || "16:9",
              resolution: em.hyRes || "720P",
            };
            if (__hyRefs.length) hyBody.reference_images = __hyRefs;
            if (__hyAudA.length) {
              var __hyAuds = [];
              for (var haH = 0; haH < __hyAudA.length; haH++) {
                __hyAuds.push({ url: String(__hyAudA[haH]) });
                hyBody.prompt += " @audio" + (haH + 1);
              }
              hyBody.reference_audios = __hyAuds;
            }
            hyBody.__omniDur = dur0;
            // 幂等键：本地新任务号（字母数字短横线、≤128 字符满足文档约束）。同一次下单的网络异常
            // 重发复用该键——上游若已建任务原键返回原任务不重复扣费；若确实没建任务等价正常提交。
            __idemKey = "douya-" + new Date().getTime().toString(36) + "-" + String(Math.floor(Math.random() * 46656));
            subBody = hyBody;
            subUrl = base0 + "/v1/video/generations";
          } else if (em.gv) {
            // genvi 自有协议提交口径：参数嵌套 params.{duration,sd:{resolution,ratio,images,audios}}，
            // 素材在前面 Base64 转存段已统一成公网直链。音图数量按模型卡上限前置拦截（不扣费）；
            // 参考视频 noRefV 口径与 lec 渠道一致：站内丢弃不透传。
            var __gvAudN = subBody.audios && subBody.audios.length ? subBody.audios.length : 0;
            if (em.maxAud && __gvAudN > Number(em.maxAud))
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "参考音频最多 " + em.maxAud + " 段（当前 " + __gvAudN + " 段）" },
                    message: "参考音频数量超过上限",
                  },
                },
              };
            var __gvImgN = subBody.images && subBody.images.length ? subBody.images.length : 0;
            if (em.maxImg && __gvImgN > Number(em.maxImg))
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "参考图最多 " + em.maxImg + " 张（当前 " + __gvImgN + " 张）" },
                    message: "参考图数量超过上限",
                  },
                },
              };
            var gvSd = { resolution: rv0 || em.resDef || "720p", ratio: ar0 || em.ratioDef || "16:9" };
            if (__gvImgN) gvSd.images = subBody.images;
            if (__gvAudN) gvSd.audios = subBody.audios;
            var gvb = { model: em.up, prompt: prompt0, params: { sd: gvSd } };
            // gvDurSd 款（Happywan-1.0）：duration 必须嵌在 params.sd 内；其余 genvi 款放 params.duration。
            if (dur0 != null) { if (em.gvDurSd) gvSd.duration = dur0; else gvb.params.duration = dur0; }
            gvb.__omniDur = dur0;
            subBody = gvb;
            subUrl = base0 + "/videos/submit";
          } else if (em.lec) {
            // lecapi 平铺口径（与 NovaAPI 同族但字段名不同）：duration 是整数秒、
            // 图组走 images、音频走 audios，没有 generation_mode/references 拆分。
            // 素材硬约束按上游文档前置拦截（2026-11-24）：必带图款缺图报错、
            // 不支持音频款带音频报错、音频超上限报错——全部不扣费。
            var __lcImgN = subBody.images && subBody.images.length ? subBody.images.length : 0;
            var __lcAudN = subBody.audios && subBody.audios.length ? subBody.audios.length : 0;
            // 视频超分合同（vidOnly/minVid/tierOpts/fpsOpts）：输入只有 1 段源视频，带图拒绝、缺源视频拦截；
            // 算法档/帧率按模型卡白名单前置拦截。全部提交前 400、不扣费。
            if (em.vidOnly && __lcImgN > 0)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "视频超分只需要 1 段源视频（videos），不需要也不支持图片参考（当前 " + __lcImgN + " 张）" },
                    message: "超分输入素材不合法",
                  },
                },
              };
            if (em.minVid) {
              var __lcVidN = subBody.videos && subBody.videos.length ? subBody.videos.length : 0;
              if (__lcVidN < Number(em.minVid) || __lcVidN > Number(em.maxVid || em.minVid))
                return {
                  error: {
                    status: 400,
                    body: {
                      error: { type: "invalid_parameter", message: "视频超分必须提供 " + em.minVid + " 段源视频（videos），当前 " + __lcVidN + " 段" },
                      message: "源视频数量不满足模型要求",
                    },
                  },
                };
            }
            if (em.tierOpts && b.tier != null && String(b.tier)) {
              var __lcTierOk2 = false;
              for (var __lti2 = 0; __lti2 < em.tierOpts.length; __lti2++) if (em.tierOpts[__lti2] === String(b.tier)) __lcTierOk2 = true;
              if (!__lcTierOk2)
                return {
                  error: {
                    status: 400,
                    body: {
                      error: { type: "invalid_parameter", message: "超分算法档只支持 " + em.tierOpts.join(" / ") + "（当前 " + b.tier + "）" },
                      message: "算法档不合法",
                    },
                  },
                };
            }
            if (em.fpsOpts && b.fps != null && String(b.fps) !== "") {
              var __lcFpsV2 = parseInt(String(b.fps), 10);
              var __lcFpsOk2 = false;
              for (var __lfi2 = 0; __lfi2 < em.fpsOpts.length; __lfi2++) if (Number(em.fpsOpts[__lfi2]) === __lcFpsV2) __lcFpsOk2 = true;
              if (!__lcFpsOk2)
                return {
                  error: {
                    status: 400,
                    body: {
                      error: { type: "invalid_parameter", message: "输出帧率只支持 " + em.fpsOpts.join(" / ") + "（当前 " + b.fps + "）" },
                      message: "帧率不合法",
                    },
                  },
                };
            }
            if (em.minImg && __lcImgN < Number(em.minImg))
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "该模型必须携带至少 " + em.minImg + " 张参考图（当前 " + __lcImgN + " 张）" },
                    message: "参考图不满足模型要求",
                  },
                },
              };
            if (em.noAud && __lcAudN > 0)
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "该模型不支持参考音频，请去掉 audios（当前 " + __lcAudN + " 段）" },
                    message: "参考音频不受支持",
                  },
                },
              };
            if (em.maxAud && __lcAudN > Number(em.maxAud))
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "参考音频最多 " + em.maxAud + " 段（当前 " + __lcAudN + " 段）" },
                    message: "参考音频数量超过上限",
                  },
                },
              };
            // MAGI-2 素材组合口径（2026-11-26）：携带参考视频/音频时必须至少搭配 1 张参考图；
            // 图+视频+音频合计不超过 maxRefTotal（模型卡上限）。全部提交前拦截、不扣费。
            if (em.refNeedImg && __lcImgN === 0 && ((subBody.videos && subBody.videos.length) || __lcAudN > 0))
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "携带参考视频或音频时必须至少搭配 1 张参考图" },
                    message: "参考素材组合不合法",
                  },
                },
              };
            if (em.maxRefTotal) {
              var __lcRefN = __lcImgN + __lcAudN + (subBody.videos && subBody.videos.length ? subBody.videos.length : 0);
              if (__lcRefN > Number(em.maxRefTotal))
                return {
                  error: {
                    status: 400,
                    body: {
                      error: { type: "invalid_parameter", message: "参考素材（图+视频+音频）总共最多 " + em.maxRefTotal + " 个（当前 " + __lcRefN + " 个）" },
                      message: "参考素材总数超过上限",
                    },
                  },
                };
            }
            var lcb = { model: em.up, prompt: prompt0 };
            // 超分（upsell）等无提示词合同：prompt 空时不下发空字段，贴合上游参数表。
            if (!prompt0) delete lcb.prompt;
            // durNoSend：超分上游合同没有 duration 字段（成片时长=源视频时长），客户端传的时长只作站内预扣口径。
            if (dur0 != null && !em.durNoSend) lcb.duration = dur0;
            // noRes：模型卡参数表没有 resolution 字段的（如 MiniMax H3 特惠 768p 单一档）不下发，
            // 防上游严格参数校验把多余字段判成非法请求。
            if (!em.noRes) lcb.resolution = rv0 || em.resDef || "720p";
            var lcAr0 = ar0 || em.ratioDef || "";
            if (lcAr0) lcb.aspect_ratio = lcAr0;
            // 超分出片参数（tier 算法档 / fps 帧率）：仅模型卡声明白名单的货号下发，缺省取上游默认档。
            if (em.tierOpts) lcb.tier = b.tier != null && String(b.tier) ? String(b.tier) : String(em.tierDef || "fast");
            if (em.fpsOpts) lcb.fps = b.fps != null && String(b.fps) !== "" ? parseInt(String(b.fps), 10) : Number(em.fpsDef || 30);
            if (subBody.images && subBody.images.length) lcb.images = subBody.images;
            if (subBody.audios && subBody.audios.length) lcb.audios = subBody.audios;
            // 支持参考视频的 lec 货号（当前仅万相 3.0 AJ：≤5 段）：videos 透传上游，
            // 超限前置拦截不扣费；noRefV 货号维持既有「丢弃不透传」口径不变。
            if (!em.noRefV && subBody.videos && subBody.videos.length) {
              if (em.maxVid && subBody.videos.length > Number(em.maxVid))
                return {
                  error: {
                    status: 400,
                    body: {
                      error: { type: "invalid_parameter", message: "参考视频最多 " + em.maxVid + " 段（当前 " + subBody.videos.length + " 段）" },
                      message: "参考视频数量超过上限",
                    },
                  },
                };
              lcb.videos = subBody.videos;
            }
            lcb.__omniDur = dur0;
            subBody = lcb;
            subUrl = base0 + "/v1/videos";
          } else if (em.hx) {
            // 慧心自有协议提交口径：平铺体 {model_id,prompt,size,seconds(整数秒),resolution,count:1,
            // reference_images/audios/videos:公网直链字符串数组}（前面 Base64 转存段已统一成直链）；
            // 本站固定 count=1 单条下发（上游 multiply_by_count 多条会成倍计费，一口价口径无法转嫁）；
            // 图/音/视频数量按模型卡上限前置拦截（不扣费）；无首尾帧（上游不支持），图片一律按 reference_images 下发；
            // 该站文档未提供幂等键语义，维持单次发送（与 gv 渠道同口径）。
            var __hxImgA = subBody.images && subBody.images.length ? subBody.images : [];
            var __hxAudA = subBody.audios && subBody.audios.length ? subBody.audios : [];
            var __hxVidA = !em.noRefV && subBody.videos && subBody.videos.length ? subBody.videos : [];
            if (em.maxImg && __hxImgA.length > Number(em.maxImg))
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "参考图最多 " + em.maxImg + " 张（当前 " + __hxImgA.length + " 张）" },
                    message: "参考图数量超过上限",
                  },
                },
              };
            if (em.maxAud && __hxAudA.length > Number(em.maxAud))
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "参考音频最多 " + em.maxAud + " 段（当前 " + __hxAudA.length + " 段）" },
                    message: "参考音频数量超过上限",
                  },
                },
              };
            if (em.maxVid && __hxVidA.length > Number(em.maxVid))
              return {
                error: {
                  status: 400,
                  body: {
                    error: { type: "invalid_parameter", message: "参考视频最多 " + em.maxVid + " 段（当前 " + __hxVidA.length + " 段）" },
                    message: "参考视频数量超过上限",
                  },
                },
              };
            var hxb = {
              model_id: Number(em.up) || 105,
              prompt: prompt0,
              size: ar0 || em.ratioDef || "16:9",
              seconds: dur0 != null ? Number(dur0) : Number((em.dures && em.dures[em.dures.length - 1]) || 4),
              resolution: rv0 || em.resDef || "720P",
              count: 1,
            };
            if (__hxImgA.length) hxb.reference_images = __hxImgA;
            if (__hxAudA.length) hxb.reference_audios = __hxAudA;
            if (__hxVidA.length) hxb.reference_videos = __hxVidA;
            hxb.__omniDur = dur0;
            subBody = hxb;
            subUrl = base0 + "/video/generations";
          } else {
          // NovaAPI 视频协议：字段口径与全能渠道不同——时长是 seconds（字符串）、
          // 出图模式走 generation_mode（reference 缺省，不显式下发）、图组拆成
          // image_url（首帧）+ reference_image_urls（首尾帧模式第 1 张=尾帧；参考模式全部图）。
          // 素材全部已是公网直链（Base64 在前面统一转存过），直传 URL 即可，无需二次上传。
          var nvb = { model: em.up, prompt: prompt0 };
          if (dur0 != null) nvb.seconds = String(dur0);
          nvb.resolution = rv0 || em.resDef || "720p";
          var nvAr0 = ar0 || em.ratioDef || "";
          if (nvAr0) nvb.aspect_ratio = nvAr0;
          var nvImgs = subBody.images || [];
          if (modeV === "first-last") {
            nvb.generation_mode = "first_last_frame";
            if (nvImgs.length) nvb.image_url = nvImgs[0];
            if (nvImgs.length > 1) nvb.reference_image_urls = nvImgs.slice(1);
          } else if (modeV === "first-frame") {
            nvb.generation_mode = "first_frame";
            if (nvImgs.length) nvb.image_url = nvImgs[0];
          } else if (nvImgs.length) {
            nvb.reference_image_urls = nvImgs;
          }
          // 参考视频/音频：上游不支持参考视频的货号（noRefV）必须丢弃——误送会被上游拒单
          if (!em.noRefV && subBody.videos && subBody.videos.length) nvb.reference_videos = subBody.videos;
          if (subBody.audios && subBody.audios.length) nvb.audio_urls = subBody.audios;
          nvb.__omniDur = dur0;
          subBody = nvb;
          subUrl = base0 + "/v1/videos";
          }
        } else {
          subUrl = base0 + "/v1/videos/generations";
        }
      }
      // 2026-11-24：__omniDur 是站内计费内部字段（按秒模型时长口径），禁止泄漏进上游请求体——
      // 序列化前把时长存入局部变量 sentDur，再删除内部字段，然后才 $http.send。
      var sentDur = subBody.__omniDur;
      delete subBody.__omniDur;
      var t1 = new Date().getTime();
      var sr1 = null;
      // 幂等键渠道（hy，2026年12月按官方文档补接）：请求头带 Idempotency-Key；
      // 首发送网络异常（超时/断网）时同体同键自动重发一次——上游保证已建任务则原样返回原任务、
      // 不重复提交不重复扣费，未建任务则等价正常提交。其余渠道无幂等语义，维持单次发送。
      var __subHdr = em.fc
        ? {
            // A创作开放接口鉴权走 X-API-Key 请求头（文档口径），不是 Bearer。
            "X-API-Key": upKey,
            "Content-Type": "application/json",
          }
        : {
            Authorization: "Bearer " + upKey,
            "Content-Type": "application/json",
          };
      if (__idemKey) __subHdr["Idempotency-Key"] = __idemKey;
      var __omSendTimeout = (em.api === "images" || em.api === "gemini") ? (AG ? 420 : 120) : 30;
      var __netE1 = null;
      try {
        sr1 = $http.send({
          url: subUrl,
          method: "POST",
          headers: __subHdr,
          body: JSON.stringify(subBody),
          // 平铺协议端点可能同步返回成品（提交即出图），给足同步出图窗口；
          // 专属渠道（1a2）实测出图明显慢于旧渠道且高峰更慢：Flare 最低档 142~215s，
          // Sunburst 1K ~213s，4K（2.5 缺省档）裸测 288s——300s 窗口卡过边界。
          // 给到 420s 覆盖 4K 最坏情况：同步窗口掐早了会导致「上游已出图扣费、本站没接住」的白花钱，
          // 所以宁长勿短。
          // gemini 原生通道同属同步出图端点（8K 官方建议超时 300s+），与 AG images 共用 420s 窗口。
          timeout: __omSendTimeout,
        });
      } catch (netE) {
        __netE1 = netE;
      }
      if (!sr1 && __idemKey) {
        __netE1 = null;
        try {
          sr1 = $http.send({
            url: subUrl,
            method: "POST",
            headers: __subHdr,
            body: JSON.stringify(subBody),
            timeout: __omSendTimeout,
          });
        } catch (netE2) {
          __netE1 = netE2;
        }
      }
      if (!sr1) {
        return {
          error: {
            status: 502,
            body: {
              error: { type: "upstream_error", message: "上游连接失败，请稍后重试", fingerprint: fp0(__netE1) },
              message: "上游连接失败，请稍后重试",
            },
          },
        };
      }
      var sj0 = null;
      try {
        sj0 = JSON.parse(resText(sr1));
      } catch (_) {}
      // 平铺协议图片端点可能提交即出成品（顶层 data[].url + usage，无轮询环节）：
      // 提交 2xx 且结果 URL 已在，直接按成功返回，不能让它落进「未取得任务号=提交失败」分支。
      if (sj0 && sr1 && sr1.statusCode >= 200 && sr1.statusCode < 300) {
        var suSync = omniOutUrls(sj0);
        if (suSync.length) {
          var ocSync = omniActualCost(sj0);
          return {
            outputs: suSync,
            duration: new Date().getTime() - t1,
            upstreamCost: ocSync,
            // 上游真实回传费用标记：>0 才算实付价，可按 1:1 透传结算；
            // 否则是静态估价口径，结算仍走分档表/固定价。
            upstreamCostReal: ocSync > 0,
            upstreamRaw: sj0,
          };
        }
        // 专属渠道（1a2）同步返回只有 b64_json（无 url）：解码后转存本站公开直链，
        // 会员侧「返回图片直链」的契约保持不变；转存失败明确报错走退款，不带病返回。
        if (AG) {
          var __b64A = "";
          try {
            if (sj0.data && sj0.data[0] && sj0.data[0].b64_json)
              __b64A = String(sj0.data[0].b64_json).replace(/\s+/g, "");
            // Gemini 原生形态：成品在 candidates[0].content.parts[].inlineData.data（b64），
            // 取第一张图 part；纯文本回复（内容审核拒答等）没有图 part，落回下面的统一报错。
            else if (sj0.candidates && sj0.candidates[0] && sj0.candidates[0].content && sj0.candidates[0].content.parts) {
              var __ptG = sj0.candidates[0].content.parts;
              for (var __piG = 0; __piG < __ptG.length; __piG++) {
                var __idG = __ptG[__piG] && (__ptG[__piG].inlineData || __ptG[__piG].inline_data);
                if (__idG && __idG.data && String(__idG.data).length > 128) {
                  __b64A = String(__idG.data).replace(/\s+/g, "");
                  break;
                }
              }
            }
          } catch (_) {}
          if (__b64A.length > 128) {
            if (__b64A.length > 28000000)
              return {
                error: {
                  status: 502,
                  body: {
                    error: { type: "upstream_error", message: "上游回传出图过大，暂时无法返回，本次未扣费" },
                    message: "上游回传出图过大",
                  },
                },
              };
            var __extA = omniB64MagicExt(__b64A) || "png";
            var __u8A = agB64ToBytes(__b64A);
            if (__u8A.length > 128) {
              // SVG 嗅探只看头部 64 字节（文本形态），避免为大图再建巨串。
              var __hdA = "";
              var __hlA = __u8A.length < 64 ? __u8A.length : 64;
              for (var __hiA = 0; __hiA < __hlA; __hiA++) __hdA += String.fromCharCode(__u8A[__hiA]);
              if (/^\s*(<\?xml|<svg)/i.test(__hdA)) __extA = "svg";
              var __shA = omniSelfHostOut(__u8A, __extA, slug, uidStr);
              if (__shA.url) {
                return {
                  outputs: [__shA.url],
                  duration: new Date().getTime() - t1,
                  upstreamCost: 0,
                  upstreamCostReal: false,
                  upstreamRaw: {
                    channel: "apigoto",
                    created: sj0.created || 0,
                    reposted: "self",
                    format: __extA,
                    bytes: __u8A.length,
                  },
                };
              }
              return {
                error: {
                  status: 502,
                  body: {
                    error: {
                      type: "upstream_error",
                      message: "生图结果转存失败：" + String(__shA.err || "未知原因").substring(0, 120) + "，本次未扣费，请稍后重试",
                    },
                    message: "生图结果转存失败，本次未扣费",
                  },
                },
              };
            }
          }
        }
      }
      var upTaskId = "";
      if (sj0) {
        upTaskId = String(
          sj0.task_id ||
            sj0.id ||
            (sj0.result && sj0.result.task_id) ||
            (sj0.data && sj0.data.task_id) ||
            // A创作信封 {code,message,data}：任务号可能在 data.id / data.taskId / data.video_id / data.generation_id
            (sj0.data &&
              !Array.isArray(sj0.data) &&
              (sj0.data.id || sj0.data.taskId || sj0.data.video_id || sj0.data.generation_id)) ||
            (typeof sj0.data === "string" ? sj0.data : "") ||
            // 平铺协议异步形态：任务号可能藏在 data[0].creation_task_id（带 #序号 后缀，剥离后轮询）
            (sj0.data &&
              sj0.data[0] &&
              sj0.data[0].creation_task_id
              ? String(sj0.data[0].creation_task_id).split("#")[0]
              : "") ||
            "",
        );
      }
      if (!sr1 || sr1.statusCode < 200 || sr1.statusCode >= 300 || !upTaskId) {
        var emsg0 = String(
          (sj0 && (sj0.message || sj0.msg || (sj0.error && (sj0.error.message || sj0.error)))) || "上游提交失败",
        );
        // 2026-11-24：提交失败不再用鉴权通用文案盖掉真实上游原因——
        // 先提取上游真实错误文本（sk- 密钥脱敏 + 压缩空白 + 截 240 字符）写入服务端日志，
        // 仅 HTTP 401 才使用密钥鉴权失败专属文案；只要拿到 HTTP 响应就把真实原因拼进提示，
        // 让调用日志和前端都能直接看到 400/403 的参数或资源报错原文。
        var sc1E = sr1 ? Number(sr1.statusCode || 0) : 0;
        var raw0 = "";
        try {
          if (sr1) {
            var upMsg0 = (sj0 && ((sj0.error && (sj0.error.message || sj0.error)) || sj0.message || sj0.msg)) || "";
            upMsg0 = String(typeof upMsg0 === "string" ? upMsg0 : JSON.stringify(upMsg0) || "");
            raw0 = upMsg0 || (typeof sr1.raw === "string" ? String(sr1.raw) : "");
          } else {
            raw0 = "no_response";
          }
        } catch (_) {}
        var rawSnippet = String(raw0 || "")
          .replace(/sk-[A-Za-z0-9_-]{8,}/g, "sk-***")
          .replace(/\s+/g, " ")
          .trim()
          .substring(0, 240);
        try {
          $app.logger().error("[runOmni] upstream_fail model=" + slug + " status=" + sc1E + " body=" + rawSnippet);
        } catch (_) {}
        // sr1 为 null = 请求未拿到任何 HTTP 响应（连接被掐断 / 同步窗口内上游迟迟未回 = 出图超时）。
        // 专属渠道出图慢时这是高发指纹，文案需说清「未扣费可稍后重试 / 去任务恢复查询查成品」，避免误以为已提交成功。
        if (!sr1) {
          emsg0 = AG
            ? "生图专属渠道本次未在时限内返回（该渠道出图较慢，可能仍在排队），本次未扣费，请稍后重试"
            : NOVA
              ? "视频专属渠道本次未在时限内响应，本次未扣费，请稍后重试"
              : "上游连接失败或响应超时，本次未扣费，请稍后重试";
        }
        if (sr1 && sc1E === 401) {
          emsg0 = AG
            ? "生图专属渠道密钥鉴权失败，请联系管理员核对系统设置中的渠道密钥与令牌授权（未扣费）"
            : NOVA
              ? "视频专属渠道密钥鉴权失败，请联系管理员核对系统设置中的渠道密钥（未扣费）"
              : "绑定的上游 Key 未通过全能渠道鉴权，请确认这把 Key 适用于全能渠道（RunningHub 站点 Key 与全能渠道 Key 不通用）";
        }
        if (sr1 && (rawSnippet ? emsg0.indexOf(rawSnippet) < 0 : emsg0.indexOf("上游 HTTP") < 0))
          emsg0 = emsg0 + "（上游 HTTP " + sc1E + (rawSnippet ? ": " + rawSnippet : "") + "）";
        return {
          error: {
            status: sr1 && sr1.statusCode === 402 ? 402 : 502,
            body: { error: { type: "upstream_error", message: emsg0 }, message: emsg0 },
          },
        };
      }
      // sentDur 已在提交前保存（见 __omniDur 剥离逻辑），此处 subBody 上已无该字段
      // t1 已在提交前起表（同步返回耗时也计入），这里只设轮询截止
      var deadline1 = t1 + (timeoutMs || 240000);
      // 同步轮询
      while (new Date().getTime() < deadline1) {
        try {
          sleep(4000);
        } catch (_) {}
        var pr0 = null;
        try {
          pr0 = $http.send({
            url: (NOVA ? (em.fc ? base0 + "/videos/generations/" : em.hy ? base0 + "/v1/video/generations/" : em.hx ? base0 + "/tasks/" : em.gv ? base0 + "/videos/tasks/" : base0 + "/v1/videos/") : (AG ? "https://1a2.cn" : base0) + "/v1/tasks/") + upTaskId,
            method: "GET",
            headers: em.fc ? { "X-API-Key": upKey } : { Authorization: "Bearer " + upKey },
            timeout: 30,
          });
        } catch (_) {}
        var pj0 = null;
        try {
          pj0 = JSON.parse(resText(pr0));
        } catch (_) {}
        if (pj0) {
          // HY 站点状态在 data.status（顶层只有 code），其余协议 data 无此字段、兼容不受影响
          // 慧心站点状态是数字（data.status：1=成功、2=失败、0/3/4=仍在生成），String() 后按 "1"/"2" 判定
          var st0 = String(pj0.status || (pj0.data && pj0.data.status) || "").toLowerCase();
          // genvi 站点成功态是 done（非 completed），口径归一后同路处理；
          // A创作成功态未文档化，succeeded/success/done 一并归一（信封 data.status 与顶层 status 双取）
          if (st0 === "completed" || (em.gv && st0 === "done") || (em.hy && st0 === "success") || (em.hx && st0 === "1") || (em.fc && (st0 === "succeeded" || st0 === "success" || st0 === "done"))) {
            var urls0 = omniOutUrls(pj0);
            if (!urls0.length) {
              return {
                error: {
                  status: 502,
                  body: {
                    error: { type: "upstream_empty", message: "上游生成完成但未返回成品地址" },
                    message: "上游生成完成但未返回成品地址",
                  },
                },
              };
            }
            var upCost0 = omniActualCost(pj0);
            // NovaAPI 视频渠道固定一口价（内置售价表）：上游任务里的 price 是站点成本口径，
            // 绝不能当作「实付」透传结算（否则按成本价扣会员），锁死 real=false 走售价结算。
            var upCostReal0 = upCost0 > 0 && !em.nova;
            if (!upCost0) {
              if (em.unit === "second") {
                var ds0 = parseInt(String(pj0.request_duration_sec || sentDur || "5"), 10) || 5;
                upCost0 = Math.round(em.rate * ds0 * 1000) / 1000;
              } else {
                upCost0 = Number(em.rate) || 0;
              }
            }
            return {
              outputs: urls0,
              duration: new Date().getTime() - t1,
              upstreamCost: upCost0,
              upstreamCostReal: upCostReal0,
              upstreamRaw: pj0,
            };
          }
          if (st0 === "failed" || (em.hy && (st0 === "failure" || st0 === "cancelled")) || (em.hx && st0 === "2") || (em.fc && (st0 === "failure" || st0 === "cancelled" || st0 === "canceled" || st0 === "error"))) {
            var fe0 = String((pj0.error && (pj0.error.message || pj0.error)) || (pj0.data && (pj0.data.fail_reason || pj0.data.error || pj0.data.message)) || pj0.message || pj0.stage_message || "生成失败");
            return {
              error: {
                status: 502,
                body: { error: { type: "upstream_failed", message: fe0 }, message: fe0 },
              },
            };
          }
        }
      }
      // 串台修复（同二春注释）：GT 生图(1a2.cn)加 gt- 前缀、全能(token6688)加 om- 前缀。
      // 2026年12月补充：Nova 视频两站（林哥/lecapi）各自独立自产 video_ 短序号，
      // 并发跨站同样撞号（此前「video_ 已全局唯一」判断不成立，lec 视频串台实证），
      // 出口按站点加 lgv-/lcv- 前缀隔离；旧裸号记录按模型前缀路由，照常兼容。
      var __omTidOut = String(upTaskId);
      if (NOVA) {
        if (em.fc) { if (!/^fc-/.test(__omTidOut)) __omTidOut = "fc-" + __omTidOut; }
        else if (em.hy) { if (!/^hy-/.test(__omTidOut)) __omTidOut = "hy-" + __omTidOut; }
        else if (em.hx) { if (!/^hx-/.test(__omTidOut)) __omTidOut = "hx-" + __omTidOut; }
        else if (em.gv) { if (!/^gv-/.test(__omTidOut)) __omTidOut = "gv-" + __omTidOut; }
        else if (em.lec) { if (!/^lcv-/.test(__omTidOut)) __omTidOut = "lcv-" + __omTidOut; }
        else { if (!/^lgv-/.test(__omTidOut)) __omTidOut = "lgv-" + __omTidOut; }
      } else if (AG) {
        if (!/^gt-/.test(__omTidOut)) __omTidOut = "gt-" + __omTidOut;
      } else {
        if (!/^om-/.test(__omTidOut)) __omTidOut = "om-" + __omTidOut;
      }
      return {
        pending: true,
        taskId: __omTidOut,
        // 2026-12-18：YF 渠道新单一律走站点公用钥匙，不再登记会员名下密钥（YF_USED 时置空，
        // 查询/对账端见 OMNI_VIDEO_KEY/内置钥匙兜底）；其余老路径（会员绑钥时代任务）照旧。
        rhKeyId: (NOVA || YF_USED) ? "" : __omk.id,
        duration: new Date().getTime() - t1,
        media_kind: em.out === "image" ? "image" : "video",
      };
    }

    var refund;
    try {
      var au = authBearer();
      if (au.err) return ev.json(au.err.status, au.err.body);
      var keyRec = au.rec;
      var rl = rateLimitCheck(keyRec);
      if (rl.err) return ev.json(rl.err.status, rl.err.body);
      var body = ev.requestInfo().body || {};
      var modelSlug = String(body.model || "").trim();
      // 模型卡标注旧 ID muse-video 已更名 mu-video：别名归一，日志/计费统一走新 ID
      if (modelSlug === "muse-video") modelSlug = "mu-video";
      var __ecRow = null;
      function __ecRateNow() {
        try {
          var rrE = $app.findFirstRecordByData("site_settings", "key", "ERCHUN_CREDIT_RMB");
          if (rrE) { var __vE = Number(rrE.get("value")); if (!isNaN(__vE)) return __vE; }
        } catch (_) {}
        return 1; // 未配置默认 1（平价）
      }
      function __ecPickE(listE, valE, defE) {
        var lv = Array.isArray(listE) ? listE : null;
        var sE = String(valE == null ? "" : valE).trim();
        if (!sE) return { ok: true, val: defE != null ? String(defE) : "" };
        if (!lv || !lv.length) return { ok: true, val: sE };
        for (var iE = 0; iE < lv.length; iE++)
          if (String(lv[iE]).toLowerCase() === sE.toLowerCase()) return { ok: true, val: String(lv[iE]) };
        return { ok: false, val: sE };
      }
      function __ecDurE(d0, val0) {
        var n = parseInt(String(val0 == null ? "" : val0), 10);
        if (isNaN(n)) return { ok: false, val: null };
        if (d0 && d0.mode === "range") {
          var mn = Number(d0.min != null ? d0.min : 1), mx = Number(d0.max != null ? d0.max : 30), st = Number(d0.step || 1);
          if (n < mn || n > mx) return { ok: false, val: null };
          if (st > 1 && (n - mn) % st !== 0) return { ok: false, val: null };
          return { ok: true, val: n };
        }
        var op = d0 && Array.isArray(d0.options) && d0.options.length ? d0.options : null;
        if (op) {
          for (var jE = 0; jE < op.length; jE++) if (Number(op[jE]) === n) return { ok: true, val: n };
          return { ok: false, val: null };
        }
        if (n < 1 || n > 30) return { ok: false, val: null };
        return { ok: true, val: n };
      }
      function __ecRefsE(b0) {
        var im = [], vd = [], au = [];
        function addL(arr, x0) {
          var push1 = function (t1) {
            var s1 = String(t1 == null ? "" : t1).trim();
            if (s1 && arr.indexOf(s1) < 0) arr.push(s1);
          };
          if (x0 == null) return;
          if (Object.prototype.toString.call(x0) === "[object Array]") {
            for (var k1 = 0; k1 < x0.length; k1++) push1(x0[k1]);
          } else push1(x0);
        }
        addL(im, b0.imageUrls); addL(im, b0.images); addL(im, b0.image); addL(im, b0.imageUrl);
        addL(im, b0.image_url); addL(im, b0.init_image); addL(im, b0.reference_image);
        addL(im, b0.reference_images); addL(im, b0.first_frame_url); addL(im, b0.last_frame_url);
        addL(vd, b0.videoUrls); addL(vd, b0.videos); addL(vd, b0.video); addL(vd, b0.videoUrl);
        addL(vd, b0.video_url); addL(vd, b0.reference_video); addL(vd, b0.reference_videos);
        addL(au, b0.audioUrls); addL(au, b0.audios); addL(au, b0.audio); addL(au, b0.audioUrl);
        addL(au, b0.audio_url); addL(au, b0.reference_audio); addL(au, b0.reference_audios);
        return { imgs: im, vids: vd, auds: au };
      }
      function __ecSel(rowE, bE) {
        var oE = rowE.opts || {};
        var sel = { size: "", quality: "", res: "", dur: null, ratio: "", bad: [] };
        // DMC 视频超分（平台扩展）：目标分辨率必须显式选择；duration 必填（源视频时长，秒）——
        // 上游任务回包不含实际费用金额，按秒计费只能以会员申报时长为结算口径，缺省不再按 60 秒预扣以免多扣无法退回
        if (rowE.out === "video" && rowE.sr) {
          var srListE = oE.resolutions && oE.resolutions.length ? oE.resolutions : ["720p", "1080p", "2k", "4k"];
          var srInE = String(bE.resolution == null ? "" : bE.resolution).trim();
          if (!srInE) sel.bad.push("目标分辨率（视频超分必须从 720p/1080p/2k/4k 中显式选择）");
          else {
            var srPickE = __ecPickE(srListE, srInE, null);
            if (!srPickE.ok) sel.bad.push("目标分辨率 " + srPickE.val);
            else sel.res = srPickE.val;
          }
          var srDurIn = parseInt(String(bE.duration != null ? bE.duration : bE.duration_seconds != null ? bE.duration_seconds : ""), 10);
          if (isNaN(srDurIn))
            sel.bad.push("源视频时长 duration（视频超分按秒计费，必须填写源视频实际时长，单位秒，1~86400）");
          else if (srDurIn < 1 || srDurIn > 86400) sel.bad.push("源视频时长（应在 1~86400 秒之间）");
          else sel.dur = srDurIn;
          return sel;
        }
        if (rowE.out === "video") {
          var rE = __ecPickE(oE.aspect_ratios, bE.aspectRatio != null ? bE.aspectRatio : bE.aspect_ratio, oE.default_aspect_ratio);
          if (!rE.ok) sel.bad.push("比例 " + rE.val);
          sel.ratio = rE.val;
          var qE = __ecPickE(oE.resolutions, bE.resolution, oE.default_resolution);
          if (!qE.ok) sel.bad.push("清晰度 " + qE.val);
          sel.res = qE.val;
          var durRawE = bE.duration != null ? bE.duration : bE.duration_seconds;
          if (durRawE != null && String(durRawE) !== "") {
            var dE = __ecDurE(oE.durations, durRawE);
            if (!dE.ok) sel.bad.push("时长 " + String(durRawE));
            sel.dur = dE.val;
          }
        } else {
          var sE = __ecPickE(oE.sizes, bE.size != null ? bE.size : bE.aspectRatio, oE.default_size);
          if (!sE.ok) sel.bad.push("尺寸/比例 " + sE.val);
          sel.size = sE.val;
          var qqE = __ecPickE(oE.qualities, bE.quality, oE.default_quality);
          if (!qqE.ok) sel.bad.push("画质 " + qqE.val);
          sel.quality = qqE.val;
        }
        return sel;
      }
      function __ecSell(rowE, bE, selE) {
        // 人民币售价：单模型定价优先，否则上游点数×汇率（按上游价格上架，不加价）
        if (rowE.rmb > 0) return rowE.rmb;
        var rtE = __ecRateNow();
        if (!rtE) return 0;
        var creditsE = 0;
        try {
          var pE = (rowE.billing && rowE.billing.prices) || {};
          // DMC 视频超分：每秒单价（按所选分辨率）× 源视频时长（提交链路已强制 duration 必填；
          // 此处 60 秒兜底仅服务无 duration 的价格预估展示路径）
          if (rowE.out === "video" && rowE.sr) {
            var srPpE = 0;
            if (pE.per_second_by_resolution && selE && selE.res && pE.per_second_by_resolution[selE.res] != null)
              srPpE = Number(pE.per_second_by_resolution[selE.res]) || 0;
            if (!srPpE) srPpE = Number(pE.per_second_default) || 0;
            var srDurE = selE && selE.dur != null ? Number(selE.dur) || 60 : 60;
            creditsE = srPpE * srDurE;
            return Math.round(creditsE * rtE * 100000) / 100000;
          }
          if (rowE.out === "video") {
            if (pE.per_generation != null) creditsE = Number(pE.per_generation) || 0;
            else if (pE.per_generation_by_resolution && selE && selE.res && pE.per_generation_by_resolution[selE.res] != null)
              creditsE = Number(pE.per_generation_by_resolution[selE.res]) || 0;
            else if (pE.per_generation_by_resolution) {
              for (var kE in pE.per_generation_by_resolution) {
                creditsE = Number(pE.per_generation_by_resolution[kE]) || 0;
                break;
              }
            }
            // 按秒计费：单价按所选分辨率，时长取用户所选（缺省用模型默认档，再缺省 5 秒）
            if (!creditsE && (pE.per_second_by_resolution || pE.per_second_default != null)) {
              var ppsE = 0;
              if (pE.per_second_by_resolution && selE && selE.res && pE.per_second_by_resolution[selE.res] != null)
                ppsE = Number(pE.per_second_by_resolution[selE.res]) || 0;
              if (!ppsE && pE.per_second_by_resolution) {
                for (var ksE in pE.per_second_by_resolution) {
                  ppsE = Number(pE.per_second_by_resolution[ksE]) || 0;
                  break;
                }
              }
              if (!ppsE) ppsE = Number(pE.per_second_default) || 0;
              var durE2 = 5;
              try {
                if (selE && selE.dur != null) durE2 = Number(selE.dur) || 5;
                else if (rowE.opts && rowE.opts.durations && rowE.opts.durations.default != null) durE2 = Number(rowE.opts.durations.default) || 5;
              } catch (_) {}
              creditsE = ppsE * durE2;
            }
            try {
              var vrpE = pE.video_reference_pricing || {};
              if (vrpE.enabled === true) {
                var pvE = Number(vrpE.per_reference || vrpE.per_use || vrpE.price_per_reference || vrpE.price) || 0;
                if (pvE > 0 && (rowE.refsN || 0) > 0) creditsE += pvE * rowE.refsN;
              }
            } catch (_) {}
          } else {
            if (pE.by_quality) {
              var qkE = (selE && selE.quality) || pE.default_quality || "";
              if (qkE && pE.by_quality[qkE] != null) creditsE = Number(pE.by_quality[qkE]) || 0;
              if (!creditsE) {
                for (var kq in pE.by_quality) {
                  creditsE = Number(pE.by_quality[kq]) || 0;
                  break;
                }
              }
            } else if (pE.per_generation != null) creditsE = Number(pE.per_generation) || 0;
            try {
              var surE = rowE.billing && rowE.billing.reference_image_surcharge;
              if (surE) {
                var incN = Number(surE.included_count) || 0;
                var extraN = Math.max(0, (rowE.refsN || 0) - incN);
                creditsE += extraN * (Number(surE.per_extra_image) || 0);
              }
            } catch (_) {}
          }
        } catch (_) {}
        if (!creditsE) creditsE = rowE.credits || 0;
        return Math.round(creditsE * rtE * 100000) / 100000;
      }
      var cfg = CATALOG[modelSlug];
      if (!cfg && /^erchun-/i.test(String(modelSlug || ""))) {
        try {
          var __ecRec0 = $app.findFirstRecordByData("erchun_models", "slug", String(modelSlug).toLowerCase());
          if (__ecRec0 && !!__ecRec0.get("active")) {
            __ecRow = {
              id: String(__ecRec0.id || ""),
              mid: String(__ecRec0.get("model_id") || ""),
              name: String(__ecRec0.get("name") || ""),
              out: String(__ecRec0.get("output_type") || "image"),
              opts: (function () { try { return JSON.parse(String(__ecRec0.get("opts") || "{}")) || {}; } catch (_) { return {}; } })(),
              billing: (function () { try { return JSON.parse(String(__ecRec0.get("billing") || "{}")) || {}; } catch (_) { return {}; } })(),
              eps: (function () { try { var aE = JSON.parse(String(__ecRec0.get("endpoints") || "[]")); return Array.isArray(aE) ? aE : []; } catch (_) { return []; } })(),
              rmb: Number(__ecRec0.get("rmb_price")) || 0,
              credits: Number(__ecRec0.get("credits_price")) || 0,
              // DMC 视频超分（平台扩展）：resolution 必填四档、prompt 可空、恰好 1 个源视频、按秒×源视频时长计费
              sr:
                String(__ecRec0.get("model_id") || "") === "mdl_4e19f2c0d87b431405870ca746aa70bb" ||
                String(__ecRec0.get("model_id") || "") === "mdl_a14f75a48a3308d39d0aee92d6e66ffb" ||
                String(__ecRec0.get("name") || "") === "DMC 视频超分" ||
                String(__ecRec0.get("name") || "") === "视频超分",
            };
            cfg = {
              kind: __ecRow.out === "video" ? "video" : "image",
              base: 0.01,
              cn: String(__ecRec0.get("display_name") || __ecRow.name),
            };
            var __ecChkSel = __ecSel(__ecRow, body);
            var __ecChkRefs = __ecRefsE(body);
            __ecRow.refsN = __ecChkRefs.imgs.length + __ecChkRefs.vids.length + __ecChkRefs.auds.length;
            if (__ecRow.sr && (__ecChkRefs.vids.length !== 1 || __ecChkRefs.imgs.length > 0 || __ecChkRefs.auds.length > 0))
              return ev.json(400, {
                error: { type: "invalid_request_error", message: "视频超分需要且只能提供 1 个源视频（支持视频链接，豆芽会自动下载并转传二春），不需要也不支持图片/音频素材" },
                message: "视频超分需要且只能提供 1 个源视频（支持视频链接，豆芽会自动下载并转传二春），不需要也不支持图片/音频素材",
                fingerprint: "ec_sr_refs",
              });
            if (__ecChkSel.bad.length)
              return ev.json(400, {
                error: { type: "invalid_parameter", message: "参数不合法：" + __ecChkSel.bad.join("、") + "。请按模型允许的档位填写" },
                message: "参数不合法：" + __ecChkSel.bad.join("、"),
                fingerprint: "ec_bad_param",
              });
            if (__ecSell(__ecRow, body, __ecChkSel) <= 0)
              return ev.json(400, {
                error: { type: "model_not_priced", message: "该模型尚未定价，请联系管理员在后台设置汇率或单模型人民币价" },
                message: "该模型尚未定价，暂不开放提交",
                fingerprint: "ec_not_priced",
              });
          }
        } catch (_) {}
      }
      if (!cfg)
        return ev.json(400, {
          error: { type: "model_not_found", message: "未知模型: " + modelSlug },
          message: "未知模型: " + modelSlug,
        });
      // ===== 管理员模型定价覆盖（固定价 / 下架）=====
      function __loadPricingMP() {
        var map = {};
        try {
          var recs = $app.findRecordsByFilter("model_pricing", "", "slug", 500, 0) || [];
          for (var __pi = 0; __pi < recs.length; __pi++) {
            var __r = recs[__pi];
            map[String(__r.get("slug") || "").toLowerCase()] = {
              enabled: !!__r.get("enabled"),
              mode: String(__r.get("pricing_mode") || "auto"),
              sell: Number(__r.get("sell_price")) || 0,
              perSec: Number(__r.get("sell_per_sec")) || 0,
              tin: Number(__r.get("text_in")) || 0,
              tout: Number(__r.get("text_out")) || 0,
              minc: Number(__r.get("min_charge")) || 0,
            };
          }
        } catch (_) {}
        return map;
      }
      var __pmap = __loadPricingMP();
      function __poMP(slug) {
        return __pmap[String(slug || "").toLowerCase()] || null;
      }
      var __poCfg = __poMP(modelSlug);
      if (__poCfg && !__poCfg.enabled) {
        return ev.json(403, {
          error: { type: "model_disabled", message: "该模型已暂停服务，请联系管理员" },
          message: "该模型已暂停服务，请联系管理员",
        });
      }
      // 生图分档售价表（站长在系统设置 IMAGE_SELL_TABLES 维护）：
      // { slug: { "质量|清晰度": 每张售价 } }，键小写。命中即按该档价一口价结算（零浮动）；
      // 该模型已进表但请求组合没配价 → 直接拒提交，宁拒不错扣。
      var __itCfg = null;
      try {
        var __itRec0 = null;
        try {
          __itRec0 = $app.findFirstRecordByData("site_settings", "key", "IMAGE_SELL_TABLES");
        } catch (_) {
          __itRec0 = null;
        }
        if (__itRec0) {
          var __itAll = JSON.parse(String(__itRec0.get("value") || "{}"));
          if (__itAll && __itAll[modelSlug] && typeof __itAll[modelSlug] === "object")
            __itCfg = __itAll[modelSlug];
        }
      } catch (_) {
        __itCfg = null;
      }
      var __itTier = "";
      if (__itCfg) {
        var __emT = OMNI_META[modelSlug] || null;
        // 追加55：声明 fmts 的模型选 gif/svg 时无质量/清晰度概念（平台也不下发这两参数），
        // 计价键一律按缺省档，禁止让用户为不生效的档位付钱（同「扣费档=出图档」原则）。
        var __fmtT0 = "";
        if (__emT && __emT.fmts && body.output_format != null && String(body.output_format) !== "") {
          var __fqT = String(body.output_format).trim().toLowerCase();
          for (var __fiT = 0; __fiT < __emT.fmts.length; __fiT++)
            if (String(__emT.fmts[__fiT]).toLowerCase() === __fqT) { __fmtT0 = String(__emT.fmts[__fiT]).toLowerCase(); break; }
        }
        var __tierInert = __fmtT0 === "gif" || __fmtT0 === "svg";
        var __qT = String((__tierInert ? "" : body.quality) || (__emT && __emT.qDef) || "low").trim().toLowerCase();
        var __rT = String((__tierInert ? "" : body.resolution) || (__emT && __emT.resDef) || "").trim().toLowerCase();
        var __kT = __qT + "|" + __rT;
        if (Number(__itCfg[__kT]) > 0) __itTier = __kT;
      }
      // 模型卡声明了质量档的：传了档但不在枚举内（如上游通用文档的 standard 口径）→ 明确 400 参数错误，
      // 不允许以「分档表没配价」的误导文案露出（本站 2.6 系质量档 = low/medium/high/xhigh/max）。
      if (OMNI_META[modelSlug] && OMNI_META[modelSlug].qualities && body.quality != null && String(body.quality) !== "") {
        var __qInT = String(body.quality).trim().toLowerCase(), __qOkT = false;
        var __qListT = OMNI_META[modelSlug].qualities;
        for (var __qiT = 0; __qiT < __qListT.length; __qiT++)
          if (String(__qListT[__qiT]).toLowerCase() === __qInT) { __qOkT = true; break; }
        if (!__qOkT) {
          var __qMsgT =
            "该模型质量档仅支持：" + __qListT.join(" / ") + "，当前传了 " + String(body.quality) + "（本站不采用 standard 口径，未扣费）";
          return ev.json(400, {
            error: { type: "invalid_parameter", message: __qMsgT },
            message: __qMsgT,
          });
        }
      }
      // 新协议按次特价模型：站长没在定价里设好售价、且分档表也没给该档定价之前不放行
      // （上游单价未知，auto 模式会扣 0 元）
      var __nfPriced =
        __poCfg &&
        __poCfg.enabled &&
        __poCfg.mode === "fixed" &&
        (__poCfg.sell > 0 ||
          (OMNI_META[modelSlug] && OMNI_META[modelSlug].unit === "second" && __poCfg.perSec > 0));
      if (
        OMNI_META[modelSlug] &&
        OMNI_META[modelSlug].needFixed &&
        !__nfPriced &&
        !__itTier
      ) {
        var __npm =
          OMNI_META[modelSlug].unit === "second"
            ? "该模型尚未定价，请联系管理员在「模型定价」里填好每秒售价（或每次一口价）并上架后再使用"
            : "该模型尚未定价，请联系管理员在「模型定价」里填好每次售价并上架后再使用";
        if (__itCfg)
          __npm = "当前质量/清晰度组合尚未在分档售价表里定价，请换档或联系管理员在「生图分档售价表」补价";
        return ev.json(400, {
          error: { type: "model_not_priced", message: __npm },
          message: __npm,
        });
      }
      if (mode === "video" && cfg.kind !== "video")
        return ev.json(400, {
          error: { type: "invalid_request_error", message: "该模型不是视频模型" },
          message: "该模型不是视频模型",
        });
      if (mode === "image_edit" && cfg.kind !== "image")
        return ev.json(400, {
          error: { type: "invalid_request_error", message: "该模型不是图像模型" },
          message: "该模型不是图像模型",
        });
      if (!modelAllowed(keyRec, modelSlug))
        return ev.json(403, {
          error: { type: "model_not_allowed", message: "当前 API key 分组无权调用该模型" },
          message: "当前 API key 分组无权调用该模型",
        });

      var discount = Number(keyRec.get("group_discount")) || 1.0;
      var __omDurCap = 30;
      if (OMNI_META[modelSlug]) {
        var __emDC = OMNI_META[modelSlug];
        // 分辨率分档时长（duresByRes）：预扣校验也按下单分辨率解析档位（2026年12月新增，与下单入口同口径）。
        var __gridD = __emDC.dures;
        if (__emDC.duresByRes) {
          var __dRkC = String(body.resolution != null ? body.resolution : (__emDC.resDef || "")).trim().toLowerCase();
          if (__emDC.duresByRes[__dRkC]) __gridD = __emDC.duresByRes[__dRkC];
        }
        if (__gridD && __gridD.length) {
          __omDurCap = Number(__gridD[0]) || 30;
          for (var __dci = 1; __dci < __gridD.length; __dci++)
            if (Number(__gridD[__dci]) > __omDurCap) __omDurCap = Number(__gridD[__dci]);
        }
        var __dinC = String(body.duration_seconds != null ? body.duration_seconds : body.duration == null ? "" : body.duration).trim();
        // 缺时长：按模型卡缺省档补（MU 缺省 10 秒；续写成片固定 20 秒，按 20 秒口径预扣）。
        // 预扣与提交同口径，避免「站内按 5 秒预估、上游按更长成片扣费」的收少亏站点偏差。
        var __dExplicitC = __dinC !== "";
        if (__dinC === "") {
          var __mInC = String(body.mode || "").trim();
          if (__emDC.duresByMode && __mInC && __emDC.duresByMode[__mInC] && __emDC.duresByMode[__mInC].length)
            __dinC = String(__emDC.duresByMode[__mInC][0]);
          else if (__emDC.dDef != null) __dinC = String(__emDC.dDef);
        }
        var __eds = parseInt(__dinC, 10);
        // 2026-11-20 站长反馈「发 30 秒上游收到 10 秒」：视频类 omni 模型「显式传了时长」时，
        // 必须落在该模式允许的档位内，越界/不在档位直接 400 讲清可选值，不再静默吸附或裁剪；
        // 未显式传时长的缺省补档保持静默（与预扣同口径）。校验发生在预扣之前，报错不产生扣费。
        if (__dExplicitC && !isNaN(__eds) && cfg.kind === "video") {
          var __gridC = (__gridD && __gridD.length) ? __gridD : [];
          var __mExC = String(body.mode || "").trim();
          if (__emDC.duresByMode && __mExC && __emDC.duresByMode[__mExC] && __emDC.duresByMode[__mExC].length)
            __gridC = __emDC.duresByMode[__mExC];
          var __okGridC = false;
          if (__gridC.length) {
            for (var __dgiC = 0; __dgiC < __gridC.length; __dgiC++)
              if (Number(__gridC[__dgiC]) === __eds) { __okGridC = true; break; }
          } else {
            __okGridC = __eds >= 1 && __eds <= __omDurCap;
          }
          if (!__okGridC)
            return ev.json(400, {
              error: { type: "invalid_parameter", message: "该模型仅支持以下成片时长（秒）：" + (__gridC.length ? __gridC.join(" / ") : ("1 ~ " + __omDurCap)) + "，当前传了 " + __eds + " 秒" },
              message: "不支持的时长：" + __eds + " 秒",
            });
        }
        if (!isNaN(__eds)) body.duration = String(Math.min(Math.max(__eds, 1), __omDurCap));
      }
      var duration = 0;
      if (cfg.kind === "video") {
        // 注意「缺时长」与「非法时长」是两回事：parseInt(body.duration || "5") 会把缺省
        // 直接变成 5，永远走不进 <3 的兜底分支——所以必须单独判断空串。
        // 缺时长：二春模型按目录默认档取（对齐上游缺省出片时长，防站内按 5 秒预估、
        // 上游按默认 15 秒出片计费收少）；其余模型仍按 5 秒兜底。
        var durInStr = String(body.duration == null ? "" : body.duration).trim();
        var d = parseInt(durInStr || "5", 10);
        if (OMNI_META[modelSlug]) {
          // Omni 按秒视频允许 1 秒起，已在上面归一为 1–模型上限，这里只兜底范围；
          // 实际出片时长由 runOmni 吸附到该模型允许的枚举档
          if (isNaN(d) || d < 1) d = 5;
          if (d > __omDurCap) d = __omDurCap;
        } else if (durInStr === "") {
          d = 5;
          try {
            if (__ecRow && __ecRow.opts && __ecRow.opts.durations && __ecRow.opts.durations.default != null)
              d = Number(__ecRow.opts.durations.default) || 5;
          } catch (_) {}
        } else if (isNaN(d) || d < 3) d = 5;
        if (!OMNI_META[modelSlug] && d > 30) d = 30;
        duration = d;
        body.duration = String(d);
      }
      function billUnit(slug) {
        var s = String(slug || "").toLowerCase();
        if (/^erchun-/.test(s)) return "call";
        if (OMNI_META[s]) return OMNI_META[s].unit;
        if (s.indexOf("seedance-2.5") >= 0) return "token";
        if (s.indexOf("seedance-2") >= 0 || s.indexOf("happyhorse") >= 0) return "second";
        if (s.indexOf("minimax-h3-max") >= 0) return "second";
        if (s.indexOf("minimax-h3") >= 0 && s.indexOf("regeneration") >= 0) return "second";
        if (s.indexOf("xai-grok-imagine") >= 0 && s.indexOf("v1-5") >= 0) return "second";
        return "call";
      }
      // 加价倍数：只有 Grok V1.5 低价版按 RH 价 1.5 倍，其余保持 1.3 倍
      function markupFor(slug, kind) {
        return 1; // 2026-10 运营要求：全部模型平价透传（系数=1）
        var s = String(slug || "").toLowerCase();
        if (/^erchun-/.test(s)) return 1;
        if (OMNI_META[s]) return 1 / 0.9;
        if (s.indexOf("xai-grok-imagine") >= 0 && s.indexOf("v1-5") >= 0) return 1.5;
        // 全能图片 G-2.5 高质量/极速低价版：统一定价为成本价 1.5 倍
        if (s.indexOf("gpt-image-2-5") >= 0) return 1.5;
        return 1.3;
      }
      function calculatedBase(slug, c, b) {
        var s = String(slug || "").toLowerCase();
        if (/^erchun-/i.test(s) && __ecRow) {
          var __erSel = __ecSel(__ecRow, b);
          var __erRefs = __ecRefsE(b);
          __ecRow.refsN = __erRefs.imgs.length + __erRefs.vids.length + __erRefs.auds.length;
          return __ecSell(__ecRow, b, __erSel);
        }
        if (OMNI_META[s]) {
          var em = OMNI_META[s];
          // 视频专属渠道内置售价表（sellByRes）：按实际出图档位查价，按秒货号 × 时长。
          // 预扣与结算同表锁定一口价（upstreamCostReal 恒 false），与目录 tier 展示同口径。
          // 档位查不到（如缺省未传）按 resDef 档，保证「扣费档位 = 提交档位」。
          if (em.sellByRes && typeof em.sellByRes === "object") {
            var __srTab = em.sellByRes;
            var __srRes = String(b.resolution == null ? "" : b.resolution).toLowerCase();
            var __srP = Number(__srTab[__srRes]) || 0;
            if (!__srP) {
              __srP = Number(__srTab[String(em.resDef || "").toLowerCase()]) || 0;
              if (!__srP) {
                var __srK = Object.keys(__srTab);
                for (var __sri = 0; __sri < __srK.length; __sri++)
                  if ((Number(__srTab[__srK[__sri]]) || 0) > 0) { __srP = Number(__srTab[__srK[__sri]]); break; }
              }
            }
            if (em.unit === "second") {
              var dsnS = parseInt(String(b.duration || "5"), 10);
              if (isNaN(dsnS) || dsnS < 1) dsnS = 5;
              return Math.round(__srP * dsnS * 100000) / 100000;
            }
            return __srP;
          }
          if (em.unit === "second") {
            var dsn = parseInt(String(b.duration || "5"), 10);
            if (isNaN(dsn) || dsn < 1) dsn = 5;
            return Number(em.rate) * dsn;
          }
          return Number(em.rate) || Number(c.base);
        }
        var res = String(b.resolution || "");
        var quality = String(b.quality || "medium");
        if (s === "gpt-image-2" || s === "gpt-image-2-image-to-image-official-stable") {
          var table = {
            low: { "1k": 0.06, "2k": 0.13, "4k": 0.19 },
            medium: { "1k": 0.38, "2k": 0.76, "4k": 1.13 },
            high: { "1k": 1.39, "2k": 2.77, "4k": 4.16 },
          };
          return (table[quality] && table[quality][res]) || 0.76;
        }
        if (billUnit(s) === "second") {
          var rate = Number(c.base) || 0;
          if (s.indexOf("seedance-2") >= 0) {
            var rates =
              s.indexOf("fast") >= 0
                ? { "480p": 0.5, "720p": 1.0, "1080p": 1.28, "2k": 1.42, "4k": 1.63 }
                : {
                    "480p": 0.6,
                    "720p": 1.2,
                    "1080p": 1.48,
                    "2k": 1.62,
                    "4k": 1.83,
                    native1080p: 3.0,
                  };
            rate = rates[res] || rate;
          } else if (s.indexOf("happyhorse") >= 0)
            rate = { "720p": 0.67, "1080p": 1.19 }[res] || rate;
          return rate * Math.max(duration, 3);
        }
        return Math.max(Number(c.base) || 0, 0.01);
      }
      // 售价手动覆盖（优先于「底价×加价倍数」），与 /v1/models 展示价保持一致
      // 值为对象时按 resolution 查表（默认取 2k）
      var SELL_PRICE_OVERRIDE = {
        "gpt-image-2-0-text-to-image-channel-low-price": { "1k": 0.15, "2k": 0.26, "4k": 0.39 },
      };
      // 媒体通道可批量模型（如 MU 1~50）生成数量：预扣/兜底结算均按数量成倍，上游实付为整任务口径
      function __omN(slug0, b0) {
        var m0 = OMNI_META[slug0];
        if (!m0 || !m0.maxCount) return 1;
        var n0 = parseInt(String(b0 && b0.count != null ? b0.count : "1"), 10);
        if (isNaN(n0) || n0 < 1) return 1;
        return Math.min(n0, Number(m0.maxCount) || 1);
      }
      function unitSell(slug, c, b) {
        // 分档售价表最高优先：命中即返回该档价（预扣/结算同口径，优于一口价）
        if (__itCfg && __itTier) {
          var __tv = Number(__itCfg[__itTier]) || 0;
          if (__tv > 0) return __tv;
        }
        // 管理员自定义固定价优先（一口价，不走上游成本×加价）
        var __po = __poMP(slug);
        if (__po && __po.enabled && __po.mode === "fixed") {
          var __cnU = __omN(slug, b);
          if (billUnit(slug) === "second") {
            if (__po.perSec > 0)
              return Math.round(__po.perSec * Math.max(duration, 3) * __cnU * 100000) / 100000;
            if (__po.sell > 0) return Math.round(__po.sell * __cnU * 100000) / 100000;
          }
          if (__po.sell > 0) return Math.round(__po.sell * __cnU * 100000) / 100000;
        }
        if (Object.prototype.hasOwnProperty.call(SELL_PRICE_OVERRIDE, slug)) {
          var __ov = SELL_PRICE_OVERRIDE[slug];
          if (__ov && typeof __ov === "object") {
            var __res = String((b && b.resolution) || "2k").toLowerCase();
            return Number(__ov[__res] || __ov["2k"] || 0.26);
          }
          return __ov;
        }
        return calculatedBase(slug, c, b) * markupFor(slug, c.kind);
      }
      // Grok V1.5 生视频：预扣按 0.32/秒，生成后再按上游实际价×加价倍数多退少补
      var PREAUTH_PER_SEC = {
        "xai-grok-imagine-image-to-video-channel-low-price-v1-5": 0.32,
        "xai-grok-imagine-text-to-video-channel-low-price-v1-5": 0.32,
      };
      // SD2.5 特价按次：上游渠道单价差异大（最贵渠道每次十八元余），按最高渠道价预扣封顶；
      // 生成后按上游回传的真实渠道成本多退少补，未回传则按一口价结算并自动退回差额，站点零垫付。
      var PREAUTH_FLAT = {
        "omni-sd25-manju": 18.28,
      };
      var minCost;
      var __poPreauth =
        __poCfg && __poCfg.enabled && __poCfg.mode === "fixed" && __poCfg.perSec > 0
          ? __poCfg.perSec
          : 0;
      if (__poPreauth > 0) {
        minCost = Math.round(__poPreauth * Math.max(duration, 3) * __omN(modelSlug, body) * discount * 100) / 100;
      } else if (Object.prototype.hasOwnProperty.call(PREAUTH_PER_SEC, modelSlug)) {
        minCost =
          Math.round(
            PREAUTH_PER_SEC[modelSlug] * Math.max(duration, 3) * discount * 100,
          ) / 100;
      } else if (
        Object.prototype.hasOwnProperty.call(PREAUTH_FLAT, modelSlug) &&
        !(__poCfg && __poCfg.enabled && __poCfg.mode === "fixed" && __poCfg.sell > 0)
      ) {
        minCost = Math.round(PREAUTH_FLAT[modelSlug] * discount * 100) / 100;
      } else {
        // 管理员设了按次一口价时走这里：unitSell 直接返回 sell_price，预扣=结算，不多冻
        minCost = Math.round(unitSell(modelSlug, cfg, body) * discount * 100) / 100;
      }
      // 视频预扣封顶（站长策略 2026-11）：rate 为预估价、结算按上游实价多退少补的渠道，
      // 只按预估价预扣时，用户批量提交会把钱包扣到 0，结算补差扣不出、站点垫付差额。
      // site_settings.VIDEO_PREAUTH_CAPS 按 slug 配封顶售价（perSec 元每秒 / flat 元每次），
      // 预扣取「估价与封顶价」较大值；minCost 即待结算基准，结算时按封顶价多退少补，会员不吃亏。
      try {
        var __capRec = null;
        try {
          __capRec = $app.findFirstRecordByData("site_settings", "key", "VIDEO_PREAUTH_CAPS");
        } catch (_capf) {
          __capRec = null;
        }
        if (__capRec) {
          var __caps = JSON.parse(String(__capRec.get("value") || "{}"));
          var __capCfg = __caps && __caps[modelSlug];
          if (__capCfg) {
            var __capCost = 0;
            if (Number(__capCfg.perSec) > 0)
              __capCost =
                Math.round(Number(__capCfg.perSec) * Math.max(duration || 0, 3) * discount * 100) / 100;
            else if (Number(__capCfg.flat) > 0)
              __capCost = Math.round(Number(__capCfg.flat) * discount * 100) / 100;
            if (__capCost > minCost) minCost = __capCost;
          }
        }
      } catch (_capp) {}
      var holdCost = minCost;

      var totalQuota = Number(keyRec.get("total_quota")) || 0;
      var usedQuota = Number(keyRec.get("used_quota")) || 0;
      // total_quota>0 时表示该密钥的累计消费上限；0 表示不限制（只看钱包余额）
      if (totalQuota > 0 && usedQuota + holdCost > totalQuota) {
        var quotaMsg =
          "该密钥消费已达上限（已用 ¥" +
          usedQuota.toFixed(2) +
          " / 上限 ¥" +
          totalQuota.toFixed(2) +
          "），本次需 ¥" +
          holdCost.toFixed(2);
        writeLog({
          user: keyRec.get("user"),
          key_id: keyRec.id,
          key_prefix: keyRec.get("key_prefix"),
          model: modelSlug,
          cost: 0,
          job_status: "quota_exceeded",
          error_message: quotaMsg,
        });
        return ev.json(402, {
          type: "insufficient_quota",
          code: "quota_exceeded",
          message: quotaMsg,
          error: { type: "insufficient_quota", message: quotaMsg },
        });
      }
      var uid = String(keyRec.get("user") || "");
      // 新版计费：无论 sk 密钥还是登录态直调，一律直接从钱包余额实时扣费。
      // used_quota 仅用于统计该密钥的累计消费，不再代表预存额度。
      var prepaidMode = false;
      // 2026-11-03 视频重复提交拦截：客户端/网关超时重试会让同一次生成在上游变成两个任务、双份扣费。
      // 状态机 pre(占位不拦) → starting(同步执行中) → pending(异步等结果,以任务表实时状态为准) / done(已结束20秒内)。
      // 命中 409 发生在扣费之前，零扣费零退款。视频：执行中/刚结束20秒/异步出图期都拦；
      // 图片：只在任务真正执行中拦（同款连发是图片的正常使用方式，结束后再发一律放行）。
      var __ddRec = null;
      var __ddKind = String((cfg && cfg.kind) || "");
      var __ddOn = __ddKind === "video" || __ddKind === "image";
      function __ddFlip(pending, taskId0) {
        try {
          if (!__ddRec) return;
          if (String(__ddRec.get("status") || "") !== "starting") return;
          __ddRec.set("status", pending ? "pending" : "done");
          __ddRec.set("ts", new Date().getTime());
          if (pending && taskId0) __ddRec.set("task", String(taskId0).substring(0, 64));
          $app.save(__ddRec);
        } catch (_) {}
      }
      function __ddDupJson(ageSec) {
        var dm = "相同内容的生成任务正在进行中（" + ageSec + " 秒前已提交），请勿重复提交；可稍后用 /v1/tasks 查询结果";
        return ev.json(409, {
          type: "duplicate_request",
          code: "duplicate_request",
          message: dm,
          error: { type: "duplicate_request", message: dm },
        });
      }
      if (__ddOn) {
        try {
          var __ddCol = null;
          try {
            __ddCol = $app.findCollectionByNameOrId("submit_dedup");
          } catch (_ddc) {
            __ddCol = null;
          }
          if (__ddCol) {
            // 老表迁移：早期版本 key_hash 宽度 80 装不下本系统 shaHex 的 128 字符输出
            try {
              var __ddF = __ddCol.fields.getByName("key_hash");
              if (__ddF && Number(__ddF.max) < 160) {
                __ddF.max = 160;
                $app.save(__ddCol);
              }
            } catch (_ddm) {}
          }
          if (!__ddCol) {
            __ddCol = new Collection({
              type: "base",
              name: "submit_dedup",
              listRule: null,
              viewRule: null,
              createRule: null,
              updateRule: null,
              deleteRule: null,
              fields: [
                { name: "key_hash", type: "text", required: true, max: 160 },
                { name: "ts", type: "number" },
                { name: "status", type: "text", max: 10 },
                { name: "task", type: "text", max: 64 },
                { name: "model", type: "text", max: 120 },
                { name: "created", type: "autodate", onCreate: true },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
              ],
              indexes: ["CREATE UNIQUE INDEX idx_submit_dedup_key ON submit_dedup (key_hash)"],
            });
            $app.save(__ddCol);
          }
          var __ddSrc =
            uid + "|" + modelSlug + "|" + String(body.prompt || "") + "|" +
            String(body.duration != null ? body.duration : body.duration_seconds != null ? body.duration_seconds : "") + "|" +
            String(body.mode || "") + "|" +
            JSON.stringify(body.images != null ? body.images : body.imageUrls != null ? body.imageUrls : body.imageUrl != null ? body.imageUrl : "") + "|" +
            JSON.stringify(body.videos != null ? body.videos : body.videoUrls != null ? body.videoUrls : "") + "|" +
            JSON.stringify(body.audios != null ? body.audios : body.audioUrls != null ? body.audioUrls : "");
          var __ddKey = shaHex(__ddSrc);
          var __ddNow = new Date().getTime();
          var __ddOld = null;
          try {
            __ddOld = $app.findFirstRecordByData("submit_dedup", "key_hash", __ddKey);
          } catch (_ddn) {
            __ddOld = null;
          }
          if (__ddOld) {
            var __dSt = String(__ddOld.get("status") || "pre");
            var __dTs = Number(__ddOld.get("ts")) || 0;
            var __dAgeSec = Math.max(0, Math.round((__ddNow - __dTs) / 1000));
            var __dIsVid = __ddKind === "video";
            var __dBlock = false;
            if (__dSt === "starting" && __ddNow - __dTs < (__dIsVid ? 420000 : 300000)) __dBlock = true;
            else if (__dSt === "done" && __dIsVid && __ddNow - __dTs < 20000) __dBlock = true;
            else if (__dSt === "pending") {
              // 以任务表实时状态为准：任务还在跑才拦，已出结果/已判失败就放行
              var __dAlive = false;
              var __dTid = String(__ddOld.get("task") || "");
              if (__dTid) {
                try {
                  var __dJob = $app.findFirstRecordByData("video_pending_jobs", "rh_task_id", __dTid);
                  __dAlive = !!(__dJob && String(__dJob.get("status") || "") === "pending");
                } catch (_ddj) {
                  __dAlive = false;
                }
                if (!__dAlive) {
                  // 图片任务的待结算表是另一张，也要查
                  try {
                    var __dJobM = $app.findFirstRecordByData("media_pending_jobs", "rh_task_id", __dTid);
                    __dAlive = !!(__dJobM && String(__dJobM.get("status") || "") === "pending");
                  } catch (_ddjm) {
                    __dAlive = false;
                  }
                }
              }
              if (__dAlive) __dBlock = true;
              else {
                try {
                  __ddOld.set("status", "done");
                  __ddOld.set("ts", __ddNow);
                  $app.save(__ddOld);
                } catch (_ddf) {}
              }
            }
            if (__dBlock) {
              try {
                writeLog({
                  user: uid,
                  key_id: keyRec.id,
                  key_prefix: keyRec.get("key_prefix"),
                  model: modelSlug,
                  prompt_preview: String(body.prompt || ""),
                  cost: 0,
                  job_status: "duplicate",
                  error_message: "重复提交拦截（" + __dSt + "，" + __dAgeSec + " 秒前已提交）",
                });
              } catch (_) {}
              return __ddDupJson(__dAgeSec);
            }
            __ddRec = __ddOld;
          } else {
            __ddRec = new Record(__ddCol);
            __ddRec.set("key_hash", __ddKey);
            // 顺手清 7 天前的旧记录，表常年保持几十条以内
            try {
              var __dStale =
                $app.findRecordsByFilter("submit_dedup", "ts < {:t}", "ts", 200, 0, {
                  t: __ddNow - 604800000,
                }) || [];
              for (var __dsi = 0; __dsi < __dStale.length; __dsi++) {
                try {
                  $app.delete(__dStale[__dsi]);
                } catch (_) {}
              }
            } catch (_ddcl) {}
          }
          __ddRec.set("status", "pre");
          __ddRec.set("ts", __ddNow);
          __ddRec.set("model", modelSlug);
          $app.save(__ddRec);
        } catch (__ddErr) {
          var __ddEM = String((__ddErr && __ddErr.message) || __ddErr);
          __ddRec = null;
          // 唯一键冲突 = 同刻并发进来了一个一模一样的请求，按重复处理
          if (/idx_submit_dedup/i.test(__ddEM)) return __ddDupJson(0);
        }
      }
      // 原子预扣：在事务内重新读取余额并判断，防止并发请求把余额扣成负数。
      var holdOk = false;
      var balAfterHold = 0;
      var holdErr = "";
      try {
        $app.runInTransaction(function (txApp) {
          var txUser = txApp.findFirstRecordByData("pocket_wallet_users", "user", uid);
          if (!txUser) {
            var wcol = txApp.findCollectionByNameOrId("pocket_wallet_users");
            txUser = new Record(wcol);
            txUser.set("user", uid);
            txUser.set("balance", 0);
            txApp.save(txUser);
          }
          var txBal = Number(txUser.get("balance")) || 0;
          // 2026-11-19 新规则：任务消费必须严格低于当前余额才允许转发（余额==消费额也不放行）。
          if (txBal - 0.0000001 <= holdCost) throw new Error("insufficient_balance");
          balAfterHold = Math.round((txBal - holdCost) * 100) / 100;
          txUser.set("balance", balAfterHold);
          txApp.save(txUser);
          // 密钥已用量也在事务内累加（total_quota>0 时受上限约束）
          if (totalQuota > 0) {
            var txKey = txApp.findRecordById("api_keys", String(keyRec.id || ""));
            var txUsed = Number(txKey.get("used_quota")) || 0;
            if (txUsed + holdCost > totalQuota + 0.0000001) throw new Error("key_quota_exceeded");
            txKey.set("used_quota", Math.round((txUsed + holdCost) * 100) / 100);
            try {
              txKey.set(
                "last_used_at",
                new Date().toISOString().replace("T", " ").substring(0, 19) + ".000Z",
              );
            } catch (_) {}
            txApp.save(txKey);
          }
          holdOk = true;
        });
      } catch (he) {
        holdOk = false;
        holdErr = String((he && he.message) || he);
      }
      if (!holdOk) {
        // 事务里余额不足，重读余额给出准确提示
        var balNow = Number(ensureUser(uid).get("balance")) || 0;
        // 退回标记带上归属（原用户名 + 退回时余额），供之后无 Key 请求识别「余额不足退回」场景
        var __relU1 = String(uid);
        try {
          var __relD1 = $app.findRecordById("douya_users", String(uid));
          if (__relD1) __relU1 = String(__relD1.get("username") || __relD1.get("email") || uid);
        } catch (_) {}
        var __relMark1 = "余额不足自动退回｜原" + __relU1 + "｜余额" + balNow.toFixed(2);
        var __relN1 = 0;
        // 余额不足：该用户名下通道全部退回空闲池（手动绑定/会员自动配的都一样），
        // 但正在跑任务的通道跳过，等其结算后由对账流程再收口。
        try {
          var __frozenAll =
            $app.findRecordsByFilter(
              "rh_key_pool",
              "assigned_to={:u} && status={:s}",
              "assigned_at",
              200,
              0,
              { u: String(uid), s: "assigned" },
            ) || [];
          var __freezeStore = $app.store();
          // 2026-11-19 新规则：只要账户还有余额就不退回通道（防上游回退退款后「有余额没 Key」卡死）；只有余额归零才收回。
          for (var __fi = 0; __fi < __frozenAll.length && balNow < 0.01; __fi++) {
            var __frk = "rh_upstream_inflight:" + String(__frozenAll[__fi].id || "");
            var __finflight = 0;
            try {
              __finflight = Number(__freezeStore.has(__frk) ? __freezeStore.get(__frk) : 0) || 0;
            } catch (_) {
              __finflight = 0;
            }
            if (__finflight > 0) continue;
            __frozenAll[__fi].set("status", "free");
            try {
              __frozenAll[__fi].set("assigned_to", "");
              __frozenAll[__fi].set("assigned_user", "");
              __frozenAll[__fi].set("assigned_at", "");
              __frozenAll[__fi].set("api_key_id", "");
            } catch (_) {}
            try {
              __frozenAll[__fi].set("remark", __relMark1);
              __frozenAll[__fi].set("note", __relMark1);
            } catch (_) {}
            $app.save(__frozenAll[__fi]);
            __relN1 += 1;
          }
        } catch (_) {}
        var balDetail2 =
          "钱包余额不足，本次需 ¥" +
          holdCost.toFixed(2) +
          "，当前余额 ¥" +
          balNow.toFixed(2) +
          "。请充值后再试。";
        // 实际发生了通道退回 → 按新规则直接提示充值后联系管理员重新配置（明细数字只进日志）
        var balMsg2 = __relN1 > 0 ? "豆芽余额不足，请充值后联系管理员重新配置APIKEY" : balDetail2;
        writeLog({
          user: uid,
          key_id: keyRec.id,
          key_prefix: keyRec.get("key_prefix"),
          model: modelSlug,
          cost: 0,
          job_status: "insufficient_balance",
          error_message: balDetail2,
        });
        return ev.json(402, {
          type: "insufficient_quota",
          code: "insufficient_balance",
          message: balMsg2,
          need: holdCost,
          balance: balNow,
          error: { type: "insufficient_quota", message: balMsg2 },
        });
      }
      // 非限额密钥也更新一下最后使用时间（事务内重读再写，避免整条覆盖并发计数）
      if (!(totalQuota > 0)) {
        try {
          $app.runInTransaction(function (__txK) {
            var __kr = __txK.findRecordById("api_keys", String(keyRec.id || ""));
            if (!__kr) return;
            __kr.set(
              "last_used_at",
              new Date().toISOString().replace("T", " ").substring(0, 19) + ".000Z",
            );
            __txK.save(__kr);
            keyRec.set("last_used_at", __kr.get("last_used_at"));
          });
        } catch (_) {}
      }
      var txn = writeTxn({ user: uid, type: "consume", amount: holdCost, model_slug: modelSlug });

      var finalCost = minCost;
      function settle(delta, remark) {
        // delta>0 = 退差（把多扣的加回钱包），delta<0 = 补差（再扣不足部分）。
        // 补差时在事务内重读余额，余额不足则只扣到 0（不允许扣成负数），并如实记录。
        try {
          if (delta < 0) {
            // 补差扣款
            var need = Math.abs(delta);
            var actualDelta = delta;
            $app.runInTransaction(function (txApp) {
              var txU = txApp.findFirstRecordByData("pocket_wallet_users", "user", uid);
              if (!txU) {
                var wc = txApp.findCollectionByNameOrId("pocket_wallet_users");
                txU = new Record(wc);
                txU.set("user", uid);
                txU.set("balance", 0);
                txApp.save(txU);
              }
              var tb = Number(txU.get("balance")) || 0;
              if (tb < need - 0.0000001) {
                actualDelta = -tb;
              } // 余额不足，有多少扣多少
              txU.set("balance", Math.round((tb + actualDelta) * 100) / 100);
              txApp.save(txU);
            });
            // 事务内重读密钥再调已用量，防并发丢计数
            $app.runInTransaction(function (__txK) {
              var __kr = __txK.findRecordById("api_keys", String(keyRec.id || ""));
              if (!__kr) return;
              var __kq = Number(__kr.get("used_quota")) || 0;
              __kr.set("used_quota", Math.max(0, Math.round((__kq - actualDelta) * 100) / 100));
              __txK.save(__kr);
              keyRec.set("used_quota", __kr.get("used_quota"));
            });
            if (Math.abs(actualDelta) > 0.0001)
              writeTxn({
                user: uid,
                type: "consume",
                amount: Math.abs(actualDelta),
                model_slug: modelSlug,
                remark: remark,
              });
          } else if (delta > 0) {
            // 退差（事务内重读余额再加，防并发丢账）
            $app.runInTransaction(function (__txW) {
              var __wu = __txW.findFirstRecordByData("pocket_wallet_users", "user", uid);
              if (!__wu) {
                var __wc = __txW.findCollectionByNameOrId("pocket_wallet_users");
                __wu = new Record(__wc);
                __wu.set("user", uid);
                __wu.set("balance", 0);
                __txW.save(__wu);
              }
              __wu.set("balance", Math.round(((Number(__wu.get("balance")) || 0) + delta) * 100) / 100);
              __txW.save(__wu);
            });
            // 事务内重读密钥再调已用量，防并发丢计数
            $app.runInTransaction(function (__txK) {
              var __kr = __txK.findRecordById("api_keys", String(keyRec.id || ""));
              if (!__kr) return;
              var __kq = Number(__kr.get("used_quota")) || 0;
              __kr.set("used_quota", Math.max(0, Math.round((__kq - delta) * 100) / 100));
              __txK.save(__kr);
              keyRec.set("used_quota", __kr.get("used_quota"));
            });
            writeTxn({
              user: uid,
              type: "refund",
              amount: delta,
              model_slug: modelSlug,
              remark: remark,
            });
          }
        } catch (_) {}
      }
      var timeoutMs = cfg.kind === "video" ? 20 * 60 * 1000 : 10 * 60 * 1000;

      // multipart 上传分支的早返回发生在 runRh() 获取上游租约之前，此时无租约可释放。
      // 这里提供一个空实现，避免作用域里引用不到 runRh 内部的同名函数而抛 ReferenceError。
      function __releaseUpstreamLease() {
        return;
      }

      // 必须在调用 runRh() 之前赋值：runRh 内部（如上游 Key 排队超时）会调用 refund()，
      // 而 runRh 定义在外层 handler 作用域，看不到声明在本 try 块内的 function 声明，
      // 所以这里用 handler 作用域已声明的 refund 变量提前赋值，避免 ReferenceError。
      refund = function (reason) {
        try {
          if (prepaidMode) {
            // 预存额度模式：回退该密钥已用量，不动钱包、不记流水
            // 事务内重读密钥再调已用量，防并发丢计数。
            // findRecordById 对已删除密钥抛异常（不返回 null）——若不在事务内吞掉，
            // 整笔退款会被外层 catch 静默吞死（2026-11-24 事故：调用在途密钥被删 → 预扣悬挂）。
            // 密钥已删时额度随密钥作废（预存额度归属该密钥），退款函数正常走完即可。
            $app.runInTransaction(function (__txK) {
              var __kr = null;
              try {
                __kr = __txK.findRecordById("api_keys", String(keyRec.id || ""));
              } catch (_nf) {}
              if (!__kr) return;
              var __kq = Number(__kr.get("used_quota")) || 0;
              __kr.set("used_quota", Math.max(0, Math.round((__kq - minCost) * 100) / 100));
              __txK.save(__kr);
              keyRec.set("used_quota", __kr.get("used_quota"));
            });
            return;
          }
          // 事务内重读余额再加，防并发丢账
          $app.runInTransaction(function (__txW) {
            var __wu = __txW.findFirstRecordByData("pocket_wallet_users", "user", uid);
            if (!__wu) {
              var __wc = __txW.findCollectionByNameOrId("pocket_wallet_users");
              __wu = new Record(__wc);
              __wu.set("user", uid);
              __wu.set("balance", 0);
              __txW.save(__wu);
            }
            __wu.set("balance", Math.round(((Number(__wu.get("balance")) || 0) + minCost) * 100) / 100);
            __txW.save(__wu);
          });
          if (!au.douyaMode) {
            // 事务内重读密钥再调已用量，防并发丢计数。
            // 钱包已加回后这里绝不能再因「密钥已删除」抛异常，否则 consume 标记与 refund 流水丢失
            // （余额退了但账面无账，2026-11-24 同款事故）。
            $app.runInTransaction(function (__txK) {
              var __kr = null;
              try {
                __kr = __txK.findRecordById("api_keys", String(keyRec.id || ""));
              } catch (_nf) {}
              if (!__kr) return;
              var __kq = Number(__kr.get("used_quota")) || 0;
              __kr.set("used_quota", Math.max(0, Math.round((__kq - minCost) * 100) / 100));
              __txK.save(__kr);
              keyRec.set("used_quota", __kr.get("used_quota"));
            });
          }
          // 把预扣时写的那条 consume 标记为已退款（保留审计），再补一条 refund 流水
          try {
            if (txn) {
              txn.set("remark", (reason || "失败退款") + "（已退款）");
              $app.save(txn);
            }
          } catch (_) {}
          writeTxn({
            user: uid,
            type: "refund",
            amount: minCost,
            model_slug: modelSlug,
            remark: reason || "失败退款",
          });
        } catch (_) {}
      };

      // multipart/form-data 支持：图生图/图生视频客户端可能直接 -F image=@file.png 上传二进制。
      // 把文件传到 RH 媒体接口换成 download_url，再注入 body.image / body.imageUrls。
      var __mKeyPin = "";
      function readUpKeyForMedia() {
        var k = "";
        try {
          var __u = String(uid || "");
          if (__u) {
            var __asg =
              $app.findRecordsByFilter(
                "rh_key_pool",
                "assigned_to={:u} && status={:s}",
                "-assigned_at",
                50,
                0,
                { u: __u, s: "assigned" },
              ) || [];
            for (var __agI = 0; __agI < __asg.length; __agI++) {
              var __agB = "";
              try { __agB = String(__asg[__agI].get("upstream_base") || ""); } catch (_) {}
              if (__agB === "erchun" || __agB === "omni") continue; // 渠道隔离：媒体回源只用 RH Key（2026-10-28）
              k = String(__asg[__agI].get("key_value") || "");
              if (k) {
                try {
                  __mKeyPin = __agB;
                } catch (_) {}
                break;
              }
            }
          }
        } catch (_) {}
        // 2026-11-19 新规则：废除自动认领；名下无绑定直接返回空，由调用方明确报「未绑定上游 Key」。
        if (false && !k) {
          try {
            if (__u) {
              var __freeK =
                $app.findRecordsByFilter("rh_key_pool", "status={:s}", "created", 50, 0, {
                  s: "free",
                }) || [];
              var __fkM = null;
              for (var __fkI = 0; __fkI < __freeK.length; __fkI++) {
                var __fkB = "";
                try { __fkB = String(__freeK[__fkI].get("upstream_base") || ""); } catch (_) {}
                if (__fkB === "erchun" || __fkB === "omni") continue; // 渠道隔离（2026-10-28）
                __fkM = __freeK[__fkI];
                break;
              }
              if (__fkM) {
                var __fkUname = __u;
                try {
                  var __fkDu = $app.findRecordById("douya_users", __u);
                  if (__fkDu) __fkUname = String(__fkDu.get("username") || __u);
                } catch (_) {}
                __fkM.set("status", "assigned");
                __fkM.set("assigned_to", __u);
                __fkM.set("assigned_user", __fkUname);
                __fkM.set("assigned_at", new Date().toISOString());
                $app.save(__fkM);
                k = String(__fkM.get("key_value") || "");
                try {
                  __mKeyPin = String(__fkM.get("upstream_base") || "");
                } catch (_) {}
              }
            }
          } catch (_) {}
        }
        // 兜底单钥已废除：没有名下绑定/池内认领则返回空，由调用方明确报「未绑定上游 Key」。
        return k;
      }
      try {
        // 从当前请求读取 multipart headers，避免引用其它函数的局部变量导致比例字段被静默丢弃。
        var __mpInfo = ev.requestInfo();
        var __mpHeaders = (__mpInfo && __mpInfo.headers) || {};
        var __ct = String(
          __mpHeaders["content-type"] ||
            __mpHeaders["Content-Type"] ||
            __mpHeaders["CONTENT_TYPE"] ||
            "",
        ).toLowerCase();
        if (__ct.indexOf("multipart/form-data") >= 0) {
          try {
            ev.request.parseMultipartForm(64 << 20);
          } catch (_) {}
          var mf = ev.request.multipartForm;
          if (mf) {
            // 表单里的普通字段 (prompt/model/size/aspectRatio/...)
            if (mf.value) {
              var __vf = mf.value;
              for (var __vk in __vf) {
                if (!Object.prototype.hasOwnProperty.call(__vf, __vk)) continue;
                var __vv = __vf[__vk];
                if (Array.isArray(__vv) && __vv.length) body[__vk] = String(__vv[0] || "");
                else if (typeof __vv === "string") body[__vk] = __vv;
              }
            }
            // 收集上传的参考文件（图片/视频/音频，焕影/啄木鸟多模态生视频用）。
            // 按表单字段名先归类；字段名不明确的再按扩展名猜类型。
            var __imgExt = { jpg: 1, jpeg: 1, png: 1, webp: 1, gif: 1, bmp: 1, heic: 1, heif: 1 };
            var __vidExt = { mp4: 1, mov: 1, webm: 1, avi: 1, mkv: 1, m4v: 1, flv: 1, ts: 1 };
            var __audExt = { mp3: 1, wav: 1, m4a: 1, aac: 1, flac: 1, ogg: 1, opus: 1, amr: 1 };
            function __extOf(__fn2) {
              var __e = String(__fn2 || "").toLowerCase();
              var __i = __e.lastIndexOf(".");
              return __i >= 0 ? __e.substring(__i + 1) : "";
            }
            function __bucketOf(__field, __fname) {
              var __f = String(__field || "").toLowerCase();
              if (/video|vid_/.test(__f)) return "video";
              if (/audio|aud_|sound|voice/.test(__f)) return "audio";
              if (/image|img_|init_image|reference_image|pic|photo/.test(__f)) return "image";
              var __e2 = __extOf(__fname);
              if (__vidExt[__e2]) return "video";
              if (__audExt[__e2]) return "audio";
              return "image";
            }
            var __upBuckets = { image: [], video: [], audio: [] };
            if (mf.file) {
              var __allFields = [
                "image",
                "images",
                "imageUrls",
                "image_urls",
                "imageUrl",
                "image_url",
                "init_image",
                "reference_image",
                "reference_images",
                "video",
                "videos",
                "videoUrls",
                "video_urls",
                "videoUrl",
                "video_url",
                "reference_video",
                "reference_videos",
                "audio",
                "audios",
                "audioUrls",
                "audio_urls",
                "audioUrl",
                "audio_url",
                "reference_audio",
                "reference_audios",
                "soundUrls",
                "sound_urls",
                "file",
                "files",
              ];
              for (var __fi = 0; __fi < __allFields.length; __fi++) {
                var __fn = __allFields[__fi];
                if (mf.file[__fn] && mf.file[__fn].length) {
                  for (var __fj = 0; __fj < mf.file[__fn].length; __fj++) {
                    var __fh = mf.file[__fn][__fj];
                    var __fname2 = "";
                    try {
                      __fname2 = __fh.originalName || __fh.filename || __fh.name || "";
                    } catch (_) {}
                    __upBuckets[__bucketOf(__fn, __fname2)].push(__fh);
                  }
                }
              }
            }
            // 2026-10-27 站长策略：上传前不再本地拦截参考数量，照常转上游，由上游判定成败（预扣自动退回）。
            // 逐类上传（同一个媒体上传接口，按类型塞进对应字段）
            function __uploadBucket(__files) {
              var __out = [];
              if (!__files.length) return __out;
              var __upKey = readUpKeyForMedia();
              if (!__upKey) return { __err: "key_pool_exhausted" };
              var __upBase = "";
              try {
                var __umb = $app.findFirstRecordByData(
                  "site_settings",
                  "key",
                  "DOUYAAI_MEDIA_UPSTREAM_BASE_URL",
                );
                if (__umb) __upBase = String(__umb.get("value") || "");
              } catch (_) {}
              if (!__upBase) {
                try {
                  __upBase = $os.getenv("DOUYAAI_MEDIA_UPSTREAM_BASE_URL") || "";
                } catch (_) {}
              }
              __upBase = String(__upBase || "https://www.runninghub.ai").replace(/\/+$/, "");
              if (__mKeyPin && __mKeyPin !== "omni" && __mKeyPin !== "erchun") __upBase = String(__mKeyPin).replace(/\/+$/, "");
              for (var __ui = 0; __ui < __files.length; __ui++) {
                try {
                  var __rhFile = $filesystem.fileFromMultipart(__files[__ui]);
                  var __uf = new FormData();
                  __uf.append("file", __rhFile);
                  __uf.append("apiKey", __upKey);
                  var __ur = $http.send({
                    url: __upBase + "/openapi/v2/media/upload/binary",
                    method: "POST",
                    headers: { Authorization: "Bearer " + __upKey },
                    body: __uf,
                    timeout: 120,
                  });
                  var __ut = __ur && typeof __ur.raw === "string" ? __ur.raw : "";
                  var __uj = null;
                  try {
                    __uj = JSON.parse(__ut);
                  } catch (_) {}
                  var __ud = __uj && __uj.data ? __uj.data : __uj;
                  var __durl = __ud && (__ud.download_url || __ud.downloadUrl);
                  if (__durl) __out.push(String(__durl));
                } catch (_) {}
              }
              return __out;
            }
            var __upResI = __uploadBucket(__upBuckets.image);
            var __upResV = __uploadBucket(__upBuckets.video);
            var __upResA = __uploadBucket(__upBuckets.audio);
            if (__upResI && __upResI.__err) {
              __releaseUpstreamLease();
              return ev.json(503, {
                error: { type: "key_pool_exhausted", message: __balReleaseHint(uid) || "Key 已发完，请联系管理员" },
                message: __balReleaseHint(uid) || "Key 已发完，请联系管理员",
                fingerprint: "key_pool_exhausted",
              });
            }
            // 任一类型有文件但全部上传失败 -> 报错
            if (
              (__upBuckets.image.length && !__upResI.length) ||
              (__upBuckets.video.length && !__upResV.length) ||
              (__upBuckets.audio.length && !__upResA.length)
            ) {
              __releaseUpstreamLease();
              return ev.json(400, {
                error: {
                  type: "upload_failed",
                  message: "参考素材上传失败，请检查格式与大小（图片≤30M、视频/音频≤100M）",
                },
                message: "参考素材上传失败",
              });
            }
            // 回填 body，runRh 的媒体字段映射会按契约取走
            if (__upResI && __upResI.length) {
              body.image = __upResI[0];
              body.imageUrls = __upResI;
              if (!body.imageUrl) body.imageUrl = __upResI[0];
            }
            if (__upResV && __upResV.length) {
              body.video = __upResV[0];
              body.videoUrls = __upResV;
              if (!body.videoUrl) body.videoUrl = __upResV[0];
            }
            if (__upResA && __upResA.length) {
              body.audio = __upResA[0];
              body.audioUrls = __upResA;
              if (!body.audioUrl) body.audioUrl = __upResA[0];
            }
          }
        }
      } catch (__mpErr) {}

      // 提交前置体检：媒体字段值必须是 http(s) URL / data:Base64 / asset-xxx / 本地素材路径，
      // 空项自动剔除；格式不对在本地就明确报错并退款，不再白白走一趟上游拿模糊报错。
      try {
        var __preMediaF = [
          "imageUrls",
          "videoUrls",
          "audioUrls",
          "images",
          "videos",
          "audios",
          "image",
          "video",
          "audio",
          "imageUrl",
          "videoUrl",
          "audioUrl",
          "image_url",
          "video_url",
          "audio_url",
          "init_image",
          "reference_image",
          "reference_images",
          "reference_video",
          "reference_videos",
          "reference_audio",
          "reference_audios",
          "first_frame_url",
          "last_frame_url",
          "firstFrameUrl",
          "lastFrameUrl",
        ];
        var __preBad = [];
        var __preOkVal = function (x0) {
          var s0 = String(x0 == null ? "" : x0).trim();
          if (!s0) return false;
          if (/^https?:\/\//i.test(s0)) return true;
          if (/^data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,/i.test(s0)) return true;
          if (/^asset-[\w-]+$/.test(s0)) return true;
          if (s0.charAt(0) === "/") return true;
          if (/localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.|__pb\/api\/files\//i.test(s0))
            return true;
          if (s0.length > 1024 && /^[A-Za-z0-9+/=\s]+$/.test(s0)) return true;
          return false;
        };
        for (var __pmi = 0; __pmi < __preMediaF.length; __pmi++) {
          var __pmf = __preMediaF[__pmi];
          if (!(__pmf in body)) continue;
          var __pmv = body[__pmf];
          if (__pmv == null) {
            delete body[__pmf];
            continue;
          }
          if (Object.prototype.toString.call(__pmv) === "[object Array]") {
            var __pmArr = [];
            for (var __pmj = 0; __pmj < __pmv.length; __pmj++) {
              var __pme = __pmv[__pmj];
              if (__pme == null || String(__pme).trim() === "") continue;
              __pmArr.push(typeof __pme === "string" ? String(__pme).trim() : String(__pme));
            }
            if (__pmArr.length) body[__pmf] = __pmArr;
            else delete body[__pmf];
          } else if (typeof __pmv === "string") {
            var __pms = __pmv.trim();
            if (!__pms) delete body[__pmf];
            else body[__pmf] = __pms;
          }
        }
        // 2026-10-27 站长策略：素材格式不再本地拦截，原样转上游，由上游判定并透传失败原因（预扣自动退回）。
      } catch (_pmErr) {}
      if (__ddRec) {
        try {
          __ddRec.set("status", "starting");
          __ddRec.set("ts", new Date().getTime());
          $app.save(__ddRec);
        } catch (_ddst) {}
      }
      var result = null;
      try {
        result = __ecRow
          ? runErchun(modelSlug, body, timeoutMs, uid, __ecRow)
          : OMNI_META[modelSlug]
            ? runOmni(modelSlug, body, timeoutMs, uid)
            : runRh(modelSlug, body, timeoutMs);
      } catch (__rhErr) {
        __releaseUpstreamLease();
        var __rhMsg = String((__rhErr && __rhErr.message) || __rhErr || "上游调用异常");
        // 异常详情入库（此前只留 fingerprint，具体原因无法回查）。
        try {
          writeLog({
            user: uid,
            key_id: String((keyRec && (keyRec.id || (keyRec.get && keyRec.get("id")))) || ""),
            key_prefix: keyRec.get("key_prefix"),
            model: modelSlug,
            prompt_preview: body.prompt || "",
            cost: 0,
            job_status: "failed",
            error_message: __rhMsg.substring(0, 400),
          });
        } catch (_) {}
        refund("上游异常退款");
        return ev.json(502, {
          error: { type: "upstream_error", message: "上游调用失败，请稍后重试" },
          message: "上游调用失败，请稍后重试",
          fingerprint: fp0(__rhMsg),
        });
      } finally {
        try {
          __ddFlip(!!(result && result.pending), String((result && result.taskId) || ""));
        } catch (_ddfl) {}
        __releaseUpstreamLease();
      }
      // 图片/视频长任务：同步等待窗口内还没出结果。不退款，登记待结算记录，交给后台对账出结果后补扣费。
      if (result && result.pending) {
        var __mediaKind = String(result.media_kind || (cfg.kind === "video" ? "video" : "image"));
        try {
          // 注意：findCollectionByNameOrId 对不存在的集合是抛异常而非返回空，
          // 用 || 短路会让第一个集合缺失时整段注册被 catch 吞掉（2026-10-27 修复：
          // 二春/Omni 待结算任务此前因此从未落库，轮询报「未找到任务」、对账也无从结算）
          var pcol = null;
          try { pcol = $app.findCollectionByNameOrId("media_pending_jobs"); } catch (_pc1) { pcol = null; }
          if (!pcol) {
            try { pcol = $app.findCollectionByNameOrId("video_pending_jobs"); } catch (_pc2) { pcol = null; }
          }
          if (pcol) {
            var existing = null;
            try {
              existing = $app.findFirstRecordByData(pcol.name, "rh_task_id", String(result.taskId));
            } catch (_) {
              existing = null;
            }
            if (!existing) {
              var pr0 = new Record(pcol);
              pr0.set("rh_task_id", String(result.taskId));
              pr0.set("user", uid);
              pr0.set("key_id", String(keyRec.id || ""));
              pr0.set("key_prefix", String(keyRec.get("key_prefix") || ""));
              pr0.set("model", modelSlug);
              pr0.set("rh_key_id", String(result.rhKeyId || ""));
              pr0.set("status", "pending");
              pr0.set("min_cost", minCost);
              pr0.set("discount", discount);
              pr0.set("duration", duration || 0);
              pr0.set("media_kind", __mediaKind);
              pr0.set("billing_unit", billUnit(modelSlug));
              try { pr0.set("ref_count", __omN(modelSlug, body)); } catch (_) {}
              pr0.set("prompt_preview", String(body.prompt || "").substring(0, 200));
              pr0.set("retry_count", 0);
              $app.save(pr0);
            }
          }
        } catch (_) {}
        try {
          if (txn) {
            txn.set(
              "remark",
              (__mediaKind === "video" ? "视频" : "图片") + "生成中，出结果后自动结算",
            );
            txn.set("job_id", String(result.taskId));
            $app.save(txn);
          }
        } catch (_) {}
        return ev.json(200, {
          id: String(result.taskId),
          created: Math.floor(new Date().getTime() / 1000),
          data: [],
          pending: true,
          task_id: String(result.taskId),
          taskId: String(result.taskId),
          media_kind: __mediaKind,
          message:
            __mediaKind === "video"
              ? "视频生成时间较长，任务已提交，出片后自动完成扣费，可用任务 ID 查询结果"
              : "图片正在生成中，任务已提交，稍后可用任务 ID 找回结果，出图后自动扣费",
          billing: { cost: minCost, currency: "CNY", note: "预扣，出结果后按上游实际费用结算" },
        });
      }
      if (result.error) {
        var __eb = (result.error && result.error.body) || {};
        var __ee = __eb.error || __eb;
        var __emsg = "";
        try {
          if (typeof __ee === "string") __emsg = __ee;
          else if (__ee && typeof __ee.message === "string") __emsg = __ee.message;
          else if (__eb && typeof __eb.message === "string") __emsg = __eb.message;
          else __emsg = JSON.stringify(__eb || result.error).substring(0, 500);
        } catch (_) {
          __emsg = "上游失败";
        }
        var __kid = "";
        try {
          __kid = String((keyRec && (keyRec.id || (keyRec.get && keyRec.get("id")))) || "");
        } catch (_) {
          __kid = "";
        }
        // 退款流水备注直接带上游失败原因，前台流水页一眼可查，不用翻调用日志。
        refund(("上游失败退款：" + String(__emsg || "")).substring(0, 120));
        writeLog({
          user: uid,
          key_id: __kid,
          key_prefix: keyRec.get("key_prefix"),
          model: modelSlug,
          prompt_preview: body.prompt || "",
          cost: 0,
          job_status: "failed",
          error_message: __emsg,
          duration_ms: result.duration || 0,
        });
        // 同时给顶层 message，避免客户端 String(errorObject) 变成 [object Object]
        var __status = Number(result.error.status) || 502;
        var __body =
          __eb && typeof __eb === "object"
            ? __eb
            : { error: { type: "upstream_error", message: __emsg } };
        if (!__body.message) __body.message = __emsg;
        if (!__body.error) __body.error = { type: "upstream_error", message: __emsg };
        if (typeof __body.error === "object" && !__body.error.message)
          __body.error.message = __emsg;
        return ev.json(__status, __body);
      }
      var urls = result.outputs || [];
      if (!urls.length) {
        refund("无结果退款");
        var __kid2 = "";
        try {
          __kid2 = String((keyRec && (keyRec.id || (keyRec.get && keyRec.get("id")))) || "");
        } catch (_) {
          __kid2 = "";
        }
        // 把上游原始返回片段记下来，便于定位「RH 出图成功但字段没解析到」的情况
        var __rawSnippet = "";
        try {
          __rawSnippet = JSON.stringify(result.upstreamRaw || {}).substring(0, 800);
        } catch (_) {}
        writeLog({
          user: uid,
          key_id: __kid2,
          key_prefix: keyRec.get("key_prefix"),
          model: modelSlug,
          cost: 0,
          job_status: "failed",
          error_message: "上游返回空结果｜原始返回：" + __rawSnippet,
          duration_ms: result.duration,
        });
        return ev.json(502, {
          error: {
            type: "upstream_empty",
            message: "上游生成完成但未返回图片地址，请稍后重试或联系管理员",
            fingerprint: "empty",
          },
          message: "上游生成完成但未返回图片地址",
        });
      }
      var __poFixed = !!(
        __poCfg &&
        __poCfg.enabled &&
        __poCfg.mode === "fixed"
      );
      // 基准价仍取平台价目（unitSell：分档价目 > 管理员一口价 > 覆盖价 > 基准×加价）。
      finalCost = Math.round(unitSell(modelSlug, cfg, body) * discount * 100) / 100;
      // 2026-11-25 站长拍板新规：最终收费以平台价 P 为基准——
      // 上游实付 U > P 时按 1.5×U 收（补扣，写明原因）；P > 2×U 时只收 2×U
      // （差额退，原因「平台优惠活动退费」）；U 未回传则不动账。
      var __u0 = Math.round((Number(result.upstreamCost) || 0) * 1000) / 1000;
      if (__u0 > 0) {
        if (__u0 > finalCost) finalCost = Math.round(__u0 * 150) / 100;
        else if (finalCost > __u0 * 2) finalCost = Math.round(__u0 * 200) / 100;
      }
      var diff = Math.round((finalCost - minCost) * 100) / 100;
      if (diff > 0.0001) settle(-diff, "上游实际费用高于平台价，结算补差");
      else if (diff < -0.0001) settle(-diff, "平台优惠活动退费");
      // 预扣流水保持原金额，补差由独立流水记录，避免累计消费重复计算。
      try {
        if (txn) {
          txn.set("result_url", urls[0]);
          txn.set("remark", "生成成功");
          $app.save(txn);
        }
      } catch (_) {}
      writeLog({
        user: uid,
        key_id: keyRec.id,
        key_prefix: keyRec.get("key_prefix"),
        model: modelSlug,
        prompt_preview: body.prompt || "",
        cost: finalCost,
        job_status: "success",
        result_url: urls[0],
        ip: String(ev.request.remoteAddr || ""),
        duration_ms: result.duration,
        upstream_cost: Number(result.upstreamCost) || 0,
        upstream_raw: JSON.stringify(result.upstreamRaw || {}).substring(0, 2000),
      });
      var dataArr = [];
      for (var di = 0; di < urls.length; di++)
        dataArr.push({ url: urls[di], revised_prompt: String(body.prompt || "") });
      return ev.json(200, {
        created: Math.floor(new Date().getTime() / 1000),
        data: dataArr,
        billing: {
          cost: finalCost,
          currency: "CNY",
          upstream_cost: Number(result.upstreamCost) || 0,
        },
      });
    } catch (err) {
      var msg = String((err && err.message) || err);
      return ev.json(500, { error: { type: "server_error", message: msg, fingerprint: fp0(msg) } });
    }
  };
};

// OpenAI 标准路径 + 豆芽/绿芽/漫剧历史路径
// 密钥余额查询: 桌面端用 sk- 密钥查这把 key 的配额余额 + 账户余额。
// 完全自包含（Goja 顶层 helper 在回调内不可见）。兼容 OpenAI 系客户端常见 billing 路径。
function keyBalanceHandler() {
  return function (ev) {
    try {
      function shaHex(s) {
        try {
          var bytes = $security.sha256(String(s || ""));
          var hex = "";
          for (var i = 0; i < bytes.length; i++) {
            var v = bytes[i] & 0xff;
            var hh = v.toString(16);
            if (hh.length < 2) hh = "0" + hh;
            hex += hh;
          }
          return hex;
        } catch (_) {
          return String($security.sha256(String(s || "")));
        }
      }
      var info = ev.requestInfo();
      var h = info.headers || {};
      var authRaw =
        h["x-api-key"] ||
        h["X-Api-Key"] ||
        h["x_api_key"] ||
        h["authorization"] ||
        h["Authorization"] ||
        "";
      var mm = String(authRaw).match(/^Bearer\s+(.+)$/i);
      var sk = (mm ? mm[1] : String(authRaw)).trim();
      if (/^sk_[A-Za-z0-9_-]{8,}$/.test(sk)) sk = "sk-" + sk.substring(3);
      if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(sk)) {
        return ev.json(401, {
          error: {
            type: "invalid_request_error",
            message: "缺少 API Key，请使用控制台创建的 sk- 豆芽密钥",
          },
        });
      }
      var kh = shaHex(sk);
      var rec = null;
      try {
        var found =
          $app.findRecordsByFilter("api_keys", "key_hash={:kh}", "-created", 1, 0, { kh: kh }) ||
          [];
        if (found.length) rec = found[0];
      } catch (_) {}
      if (!rec)
        return ev.json(401, {
          error: { type: "invalid_api_key", message: "API key 不存在或已撤销" },
        });
      if (String(rec.get("status")) !== "enabled")
        return ev.json(403, { error: { type: "api_key_disabled", message: "API key 已禁用" } });

      var totalQuota = Number(rec.get("total_quota")) || 0;
      var usedQuota = Number(rec.get("used_quota")) || 0;
      // total_quota 现在是该密钥的累计消费上限（0=不限）。
      // 若设了上限，密钥本维度的「剩余可用」= 上限-已用；若没设上限，视为无上限。
      var keyRemaining =
        totalQuota > 0 ? Math.round(Math.max(0, totalQuota - usedQuota) * 100) / 100 : -1;

      // 账户余额（钱包）—— 新版计费的真实可用余额，所有密钥共享
      var uid = String(rec.get("user") || "");
      var accountBalance = 0;
      try {
        var w = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
        if (w) accountBalance = Number(w.get("balance")) || 0;
      } catch (_) {}
      accountBalance = Math.round(accountBalance * 100) / 100;

      // 实际可用余额：钱包余额受密钥上限约束
      var effective = accountBalance;
      if (keyRemaining >= 0 && keyRemaining < effective) effective = keyRemaining;

      return ev.json(200, {
        ok: true,
        object: "credit_summary",
        currency: "CNY",
        key: {
          id: rec.id,
          display_name: String(rec.get("display_name") || ""),
          key_prefix: String(rec.get("key_prefix") || ""),
          total_quota: Math.round(totalQuota * 100) / 100,
          used_quota: Math.round(usedQuota * 100) / 100,
          remaining_quota: keyRemaining < 0 ? -1 : keyRemaining,
          unlimited: keyRemaining < 0,
          group: String(rec.get("group") || "all"),
        },
        // 桌面端常直接读 total_available / balance；新版直接返回钱包可用余额
        balance: effective,
        total_available: effective,
        account_balance: accountBalance,
      });
    } catch (err) {
      var msg = String((err && err.message) || err);
      return ev.json(500, {
        error: { type: "server_error", message: msg },
        message: msg,
        fingerprint: msg.substring(0, 80),
      });
    }
  };
}
routerAdd("GET", "/v1/dashboard/billing/subscription", keyBalanceHandler());
routerAdd("GET", "/v1/dashboard/billing/credit_grants", keyBalanceHandler());
routerAdd("GET", "/api/douya/key/balance", keyBalanceHandler());
routerAdd("GET", "/api/douya/balance", keyBalanceHandler());

// ---------- GET /v1/tasks/{taskId} ----------
// 找回「提交成功但同步等待超时」的图片/视频任务结果。用 sk- 鉴权，只能查自己的任务。
// 返回 SUCCESS 时按真实费用完成结算并给出结果 URL；RUNNING 返回 pending；FAILED 退款。
function taskResultHandler() {
  // 2026-11-18 新规则：无 Key 且名下有「余额不足自动退回」的通道时的提示（详见 makeGen 内同名函数注释）。
  function __balReleaseHint(u0) {
    try {
      if (!u0) return "";
      var du0 = $app.findRecordById("douya_users", String(u0));
      if (!du0) return "";
      var un0 = String(du0.get("username") || du0.get("email") || u0);
      var rel0 = [];
      var tag0 = "｜原" + un0 + "｜";
      var cand0 =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "status='free' && remark~'余额不足自动退回'",
          "-updated",
          50,
          0,
        ) || [];
      for (var ci0 = 0; ci0 < cand0.length; ci0++) {
        if (String(cand0[ci0].get("remark") || "").indexOf(tag0) >= 0) {
          rel0 = [cand0[ci0]];
          break;
        }
      }
      if (!rel0.length) return "";
      var recUp0 = "";
      var candE0 =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "status='free' && remark~'会员到期/降级自动回收'",
          "-updated",
          50,
          0,
        ) || [];
      for (var cj0 = 0; cj0 < candE0.length; cj0++) {
        if (String(candE0[cj0].get("remark") || "").indexOf("｜原" + un0) >= 0) {
          recUp0 = String(candE0[cj0].get("updated") || "");
          break;
        }
      }
      if (recUp0 && recUp0 > String(rel0[0].get("updated") || "")) return "";
      var bal0 = 0;
      try {
        var __wb0 = $app.findFirstRecordByData("pocket_wallet_users", "user", String(u0));
        bal0 = Number(__wb0.get("balance")) || 0;
      } catch (_) {
        bal0 = Number(du0.get("balance") || 0);
      }
      var mm0 = String(rel0[0].get("remark") || "").match(/余额([0-9.]+)/);
      var relBal0 = mm0 ? Number(mm0[1]) : -1;
      if (relBal0 >= 0 ? bal0 > relBal0 : bal0 > 0)
        return "原APIkey因余额不足被退回，请联系管理员重新配置";
      return "豆芽余额不足，请充值后联系管理员重新配置APIKEY";
    } catch (_) {
      return "";
    }
  }
  return function (ev) {
    // 2026-11-19 修复：Goja 下工厂函数外层作用域的函数在内层回调里不可见（ReferenceError），
    // 定义必须与调用同层——以下为 makeGen 工厂层同名定义的副本，内层各分支调用全部走这份。
  function __balReleaseHint(u0) {
    try {
      if (!u0) return "";
      var du0 = $app.findRecordById("douya_users", String(u0));
      if (!du0) return "";
      var un0 = String(du0.get("username") || du0.get("email") || u0);
      var rel0 = [];
      var tag0 = "｜原" + un0 + "｜";
      var cand0 =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "status='free' && remark~'余额不足自动退回'",
          "-updated",
          50,
          0,
        ) || [];
      for (var ci0 = 0; ci0 < cand0.length; ci0++) {
        if (String(cand0[ci0].get("remark") || "").indexOf(tag0) >= 0) {
          rel0 = [cand0[ci0]];
          break;
        }
      }
      if (!rel0.length) return "";
      var recUp0 = "";
      var candE0 =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "status='free' && remark~'会员到期/降级自动回收'",
          "-updated",
          50,
          0,
        ) || [];
      for (var cj0 = 0; cj0 < candE0.length; cj0++) {
        if (String(candE0[cj0].get("remark") || "").indexOf("｜原" + un0) >= 0) {
          recUp0 = String(candE0[cj0].get("updated") || "");
          break;
        }
      }
      if (recUp0 && recUp0 > String(rel0[0].get("updated") || "")) return "";
      var bal0 = 0;
      try {
        var __wb0 = $app.findFirstRecordByData("pocket_wallet_users", "user", String(u0));
        bal0 = Number(__wb0.get("balance")) || 0;
      } catch (_) {
        bal0 = Number(du0.get("balance") || 0);
      }
      var mm0 = String(rel0[0].get("remark") || "").match(/余额([0-9.]+)/);
      var relBal0 = mm0 ? Number(mm0[1]) : -1;
      if (relBal0 >= 0 ? bal0 > relBal0 : bal0 > 0)
        return "原APIkey因余额不足被退回，请联系管理员重新配置";
      return "豆芽余额不足，请充值后联系管理员重新配置APIKEY";
    } catch (_) {
      return "";
    }
  }
    function fp(m) {
      return String(m || "").substring(0, 80);
    }
    function shaHex(s) {
      try {
        var bytes = $security.sha256(String(s || ""));
        var hex = "";
        for (var i = 0; i < bytes.length; i++) {
          var v = bytes[i] & 0xff;
          var hh = v.toString(16);
          if (hh.length < 2) hh = "0" + hh;
          hex += hh;
        }
        return hex;
      } catch (_) {
        return String($security.sha256(String(s || "")));
      }
    }
    function normUrl(u0) {
      if (!u0) return u0;
      var u = String(u0);
      var idx = u.indexOf("myqcloud.com/");
      if (idx >= 0)
        u = "https://rh-images.xiaoyaoyou.com/" + u.substring(idx + "myqcloud.com/".length);
      return u;
    }
    try {
      var info = ev.requestInfo();
      var h = info.headers || {};
      var authRaw =
        h["x-api-key"] ||
        h["X-Api-Key"] ||
        h["x_api_key"] ||
        h["authorization"] ||
        h["Authorization"] ||
        "";
      var mm = String(authRaw).match(/^Bearer\s+(.+)$/i);
      var sk = (mm ? mm[1] : String(authRaw)).trim();
      if (/^sk_[A-Za-z0-9_-]{8,}$/.test(sk)) sk = "sk-" + sk.substring(3);
      if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(sk))
        return ev.json(401, { error: { type: "invalid_request_error", message: "缺少 API Key" } });
      var kh = shaHex(sk);
      var keyRec = null;
      try {
        var f =
          $app.findRecordsByFilter("api_keys", "key_hash={:kh}", "-created", 1, 0, { kh: kh }) ||
          [];
        if (f.length) keyRec = f[0];
      } catch (_) {}
      if (!keyRec)
        return ev.json(401, {
          error: { type: "invalid_api_key", message: "API key 不存在或已撤销" },
        });
      if (String(keyRec.get("status")) !== "enabled")
        return ev.json(403, { error: { type: "api_key_disabled", message: "API key 已禁用" } });

      var taskId = String(ev.request.pathValue("taskId") || "").trim();
      if (!taskId)
        return ev.json(400, { error: { type: "invalid_request_error", message: "缺少任务 ID" } });
      // 串台修复（2026年12月）：NovaAPI 族三个上游（二春/Omni/GT 生图）各自发短序号，
      // 并发时跨渠道撞号导致任务互相命中。新任务号带渠道前缀：ec-=二春、om-=全能、gt-=GT 生图，
      // 查到记录后按前缀定上游、剥前缀拿真实任务号；旧任务（裸号）仍按记录里的模型前缀路由。
      var __pollRaw = taskId;
      var __pollChan = "";
      if (taskId.indexOf("ec-") === 0) { __pollChan = "ec"; __pollRaw = taskId.substring(3); }
      else if (taskId.indexOf("om-") === 0) { __pollChan = "om"; __pollRaw = taskId.substring(3); }
      else if (taskId.indexOf("gt-") === 0) { __pollChan = "gt"; __pollRaw = taskId.substring(3); }
      else if (taskId.indexOf("lgv-") === 0) { __pollChan = "lgv"; __pollRaw = taskId.substring(4); }
      else if (taskId.indexOf("lcv-") === 0) { __pollChan = "lcv"; __pollRaw = taskId.substring(4); }
      else if (taskId.indexOf("gv-") === 0) { __pollChan = "gv"; __pollRaw = taskId.substring(3); }
      else if (taskId.indexOf("hy-") === 0) { __pollChan = "hy"; __pollRaw = taskId.substring(3); }
      else if (taskId.indexOf("fc-") === 0) { __pollChan = "fc"; __pollRaw = taskId.substring(3); }
      else if (taskId.indexOf("hx-") === 0) { __pollChan = "hx"; __pollRaw = taskId.substring(3); }

      // 找该任务的待结算记录（同一用户）
      var uid = String(keyRec.get("user") || "");
      var pending = null;
      try {
        pending = $app.findFirstRecordByData("video_pending_jobs", "rh_task_id", taskId);
      } catch (_) {
        pending = null;
      }
      // 搭车取片心跳：距上轮对账超过 20 秒时，本请求顺带触发一轮轻量取片对账（?cap=15）。
      // 2026年12月资损防控：节流 120s→20s、cap 3→15，配合取单侧阶梯退避加快慢任务取片。
      // 本运行时实测无可用定时器（cronAdd 不触发、无 setInterval），取片由流量驱动。
      try {
        var __rbNow = new Date().getTime();
        var __rbRec = null;
        try { __rbRec = $app.findFirstRecordByData("site_settings", "key", "RECON_LAST_TS"); } catch (_rbf) {}
        var __rbLast = __rbRec ? Number(__rbRec.get("value")) || 0 : 0;
        if (__rbNow - __rbLast > 20000) {
          if (__rbRec) { __rbRec.set("value", String(__rbNow)); } else {
            var __rbCol = $app.findCollectionByNameOrId("site_settings");
            __rbRec = new Record(__rbCol);
            __rbRec.set("key", "RECON_LAST_TS");
            __rbRec.set("value", String(__rbNow));
          }
          $app.save(__rbRec);
          try {
            $http.send({ url: "http://127.0.0.1:7000/api/admin/video-reconcile/run?cap=15", method: "POST", headers: { "x_internal_tick": "dyc-tick-2026" }, timeout: 100 });
          } catch (_rbh) {}
        }
      } catch (_rb0) {}
      if (!pending) {
        // 可能已经在同步链路里成功了；查最近成功日志
        var logOk = null;
        try {
          var lf =
            $app.findRecordsByFilter(
              "api_logs",
              'user={:u} && job_status={:s} && result_url!=""',
              "-created",
              5,
              0,
              { u: uid, s: "success" },
            ) || [];
          for (var li = 0; li < lf.length; li++) {
            /* 无法按 taskId 精确匹配，仅返回未找到提示 */
          }
        } catch (_) {}
        return ev.json(404, {
          error: { type: "task_not_found", message: "未找到该任务，可能已结算完成或任务 ID 有误" },
        });
      }
      if (String(pending.get("user") || "") !== uid)
        return ev.json(404, { error: { type: "task_not_found", message: "未找到该任务" } });

      // 贰春上游任务：查 v1 任务状态；扣费由定时对账按固定价结算
      if (__pollChan === "ec" || (!__pollChan && /^erchun-/.test(String(pending.get("model") || "")))) {
        var ecKey = "";
        try {
          var ecSiteBs = $os.readFile("/workspace/app/project/vibex-capability-keys.json");
          var ecSiteCh = [];
          for (var ecSi = 0; ecSi < ecSiteBs.length; ecSi++) ecSiteCh.push(String.fromCharCode(ecSiteBs[ecSi] & 255));
          var ecSiteJ = JSON.parse(ecSiteCh.join(""));
          var ecSiteK = ecSiteJ && ecSiteJ.keys && ecSiteJ.keys["youkou-openai-v1"];
          if (ecSiteK && String(ecSiteK.key || "")) ecKey = String(ecSiteK.key);
        } catch (_) {}
        if (!ecKey) {
          try {
            var ecKid = String(pending.get("rh_key_id") || "");
            if (ecKid) {
              var ecRec = $app.findRecordById("rh_key_pool", ecKid);
              if (ecRec) ecKey = String(ecRec.get("key_value") || "");
            }
          } catch (_) {}
        }
        if (!ecKey) {
          try {
            var ecAsg =
              $app.findRecordsByFilter(
                "rh_key_pool",
                "assigned_to={:u} && status={:s}",
                "-assigned_at",
                50,
                0,
                { u: uid, s: "assigned" },
              ) || [];
            for (var __ecI = 0; __ecI < ecAsg.length; __ecI++) {
              var __ecB = "";
              try { __ecB = String(ecAsg[__ecI].get("upstream_base") || ""); } catch (_) {}
              if (__ecB !== "erchun") continue;
              ecKey = String(ecAsg[__ecI].get("key_value") || "");
              if (ecKey) break;
            }
          } catch (_) {}
        }
        if (!ecKey)
          return ev.json(503, {
            error: {
              type: "no_bound_upstream_key",
              message: "该账号未绑定二春通道 Key，请联系管理员绑定后重试",
              fingerprint: fp("ec_no_bound_upstream_key"),
            },
            message: "该账号未绑定二春通道 Key，请联系管理员绑定后重试",
            fingerprint: fp("ec_no_bound_upstream_key"),
          });
        var ecTr = null;
        try {
          ecTr = $http.send({
            url: "https://api.youkou.cc/v1/tasks/" + encodeURIComponent(__pollRaw),
            method: "GET",
            headers: { Authorization: "Bearer " + ecKey, Accept: "application/json" },
            timeout: 20,
          });
        } catch (_) {}
        var ecTj = null;
        try { ecTj = JSON.parse(String((ecTr && ecTr.raw) || "")); } catch (_) {}
        if (!ecTj)
          return ev.json(200, { pending: true, task_id: taskId, status: "processing", message: "任务仍在生成中，请稍后再查" });
        try {
          if (ecTj.requires_attention === true) {
            var ecAttn = String(ecTj.attention_message || "任务需要处理，请联系上游平台");
            return ev.json(200, {
              pending: true,
              task_id: taskId,
              status: "processing",
              message: "上游提示：" + ecAttn,
              attention: ecAttn,
            });
          }
        } catch (_) {}
        var ecSt = String(ecTj.status || "").toLowerCase();
        // v1 任务的结果地址是「本站需带鉴权」的相对路径，直接给客户端取不到；
        // 统一换成站点长期取件令牌（/v1/erchun/content/<令牌>，由取件路由代签转发）。
        function ecTokenUrlE(rel8) {
          // 同一任务多次轮询复用同一令牌，避免重复写令牌表
          var ex8 = null;
          try {
            ex8 = $app.findFirstRecordByData("erchun_content_tokens", "task_id", String(taskId));
          } catch (_) {}
          if (ex8 && String(ex8.get("token") || "")) return "/v1/erchun/content/" + String(ex8.get("token"));
          try {
            var tcol = $app.findCollectionByNameOrId("erchun_content_tokens");
            var tk8 = "";
            try { tk8 = "ec" + String($security.randomString(28)).toLowerCase(); } catch (_) {}
            if (!tk8) tk8 = "ec" + String(new Date().getTime()) + String(Math.floor(Math.random() * 1e6));
            var trec = new Record(tcol);
            trec.set("token", tk8);
            trec.set("task_id", String(taskId));
            trec.set("model", String(pending.get("model") || ""));
            $app.save(trec);
            return "/v1/erchun/content/" + tk8;
          } catch (_) { return ""; }
        }
        function ecPushE(u8, arr8) {
          var t8 = String(u8 || "").trim();
          if (!t8) return;
          if (t8.charAt(0) === "/") {
            if (t8.indexOf("/content") >= 0) {
              var tkU = ecTokenUrlE(t8);
              if (tkU && arr8.indexOf(tkU) < 0) arr8.push(tkU);
            }
            return;
          }
          if (/^https?:\/\//i.test(t8) && arr8.indexOf(t8) < 0) arr8.push(t8);
        }
        if (ecSt === "completed") {
          var ecOuts = [];
          ecPushE(ecTj.content_url, ecOuts);
          ecPushE(ecTj.result_url, ecOuts);
          ecPushE(ecTj.url, ecOuts);
          if (Array.isArray(ecTj.urls)) for (var eu8 = 0; eu8 < ecTj.urls.length; eu8++) ecPushE(ecTj.urls[eu8], ecOuts);
          if (Array.isArray(ecTj.data)) {
            for (var ed8 = 0; ed8 < ecTj.data.length; ed8++) if (ecTj.data[ed8]) ecPushE(ecTj.data[ed8].url || ecTj.data[ed8].content_url, ecOuts);
          }
          if (ecTj.result) ecPushE(ecTj.result.content_url || ecTj.result.url, ecOuts);
          if (!ecOuts.length)
            return ev.json(200, { pending: true, task_id: taskId, status: "SUCCESS_EMPTY", message: "上游已成功但未返回结果地址，正在重试" });
          return ev.json(200, {
            pending: false,
            status: "succeeded",
            task_id: taskId,
            data: ecOuts.map(function (u0) { return { url: u0 }; }),
            result_url: ecOuts[0],
          });
        }
        if (ecSt === "failed") {
          return ev.json(200, {
            pending: false,
            status: "failed",
            task_id: taskId,
            error: { message: String((ecTj.error && (ecTj.error.message || ecTj.error.code)) || ecTj.message || "生成失败") },
          });
        }
        return ev.json(200, {
          pending: true,
          task_id: taskId,
          status: ecSt || "processing",
          message: "任务仍在生成中，请稍后再查",
        });
      }

      // NovaAPI 视频专属渠道任务：站点共享密钥直查 /v1/videos/{id}；结算由对账任务完成
      // （lg- 走林哥站点密钥，lec- 走 lecapi 站点密钥，同族协议同查询口径）
      var __nvPModel = String(pending.get("model") || "");
      // genvi（AI工作台）第三站点任务（2026年12月接入）：该站自有协议 GET {base}/videos/tasks/{id}、
      // 成功态是 done（非 completed）、成片在顶层 url；站点共享密钥 GENVI_VIDEO_KEY。
      // 与 lcv 口径一致：这里只透传成片，最终结算+回填由对账侧完成。gv- 前缀直接定站，裸号按 gv- 货号前缀兜底。
      if (__pollChan === "gv" || (!__pollChan && /^gv-/i.test(__nvPModel))) {
        var gvPk = "";
        try {
          var gvPRec = $app.findFirstRecordByData("site_settings", "key", "GENVI_VIDEO_KEY");
          if (gvPRec) gvPk = String(gvPRec.get("value") == null ? "" : gvPRec.get("value")).trim();
        } catch (_) {}
        if (!gvPk)
          return ev.json(503, {
            error: { type: "channel_not_configured", message: "Genvi 视频渠道密钥未配置，请到 系统设置 → 渠道密钥 →「Genvi 视频渠道密钥」一栏粘贴保存后重试", fingerprint: fp("genvi_channel_not_configured") },
            message: "Genvi 视频渠道密钥未配置",
          });
        var gvPtr = null;
        try {
          gvPtr = $http.send({
            url: "https://genvi.cn/api/open/v1/videos/tasks/" + encodeURIComponent(__pollRaw),
            method: "GET",
            headers: { Authorization: "Bearer " + gvPk },
            timeout: 20,
          });
        } catch (_) {}
        var gvPtj = null;
        try {
          gvPtj = JSON.parse(String((gvPtr && gvPtr.raw) || ""));
        } catch (_) {}
        if (!gvPtj)
          return ev.json(200, { pending: true, task_id: taskId, status: "processing", message: "任务仍在生成中，请稍后再查" });
        var gvPst = String(gvPtj.status || "").toLowerCase();
        if (gvPst === "done" || gvPst === "completed") {
          var gvOuts = [];
          function gvPushP(u7, arr7) {
            var t7 = String(u7 || "").trim();
            if (/^https?:\/\//i.test(t7) && arr7.indexOf(t7) < 0) arr7.push(t7);
          }
          gvPushP(gvPtj.url, gvOuts); gvPushP(gvPtj.video_url, gvOuts); gvPushP(gvPtj.result_url, gvOuts);
          if (gvPtj.data && Array.isArray(gvPtj.data)) {
            for (var gvDp = 0; gvDp < gvPtj.data.length; gvDp++) if (gvPtj.data[gvDp]) gvPushP(gvPtj.data[gvDp].url, gvOuts);
          }
          if (!gvOuts.length)
            return ev.json(200, { pending: true, task_id: taskId, status: "SUCCESS_EMPTY", message: "上游已成功但未返回结果地址，正在重试" });
          return ev.json(200, {
            pending: false,
            status: "succeeded",
            task_id: taskId,
            data: gvOuts.map(function (u7) { return { url: u7 }; }),
            result_url: gvOuts[0],
          });
        }
        if (gvPst === "failed") {
          var gvPfm = String((gvPtj.error && (gvPtj.error.message || gvPtj.error)) || gvPtj.message || "生成失败");
          return ev.json(200, {
            pending: false,
            status: "failed",
            task_id: taskId,
            error: { message: gvPfm },
          });
        }
        return ev.json(200, {
          pending: true,
          task_id: taskId,
          status: gvPst || "processing",
          message: "任务仍在生成中，请稍后再查",
        });
      }
      // HY（幻境工厂）第四站点任务（2026年12月接入）：该站自有协议 GET {base}/v1/video/generations/{id}、
      // 状态在 data.status（成功 SUCCESS、成片 data.result_url、失败 FAILURE(data.fail_reason)）；站点共享密钥 HY_VIDEO_KEY。
      // 与 lcv 口径一致：这里只透传成片，最终结算+回填由对账侧完成。hy- 前缀直接定站，裸号按 hy- 货号前缀兜底。
      if (__pollChan === "hy" || (!__pollChan && /^hy-/i.test(__nvPModel))) {
        var hyPk = "";
        try {
          var hyPRec = $app.findFirstRecordByData("site_settings", "key", "HY_VIDEO_KEY");
          if (hyPRec) hyPk = String(hyPRec.get("value") == null ? "" : hyPRec.get("value")).trim();
        } catch (_) {}
        // 后台留空时回退到内置公用钥匙（与下单侧同一把，避免"能下单不能查片"）
        if (!hyPk) hyPk = "sk-QyKR1UmLhiwBgITuPTrKkx3KLCfFugIaCW7j4dATpcT2gfEP";
        if (!hyPk)
          return ev.json(503, {
            error: { type: "channel_not_configured", message: "HY 幻境视频渠道密钥未配置，请到 系统设置 → 渠道密钥 →「HY 幻境视频渠道密钥」一栏粘贴保存后重试", fingerprint: fp("hy_channel_not_configured") },
            message: "HY 幻境视频渠道密钥未配置",
          });
        var hyPtr = null;
        try {
          hyPtr = $http.send({
            url: "https://go.huanjuegongjiang.xyz/v1/video/generations/" + encodeURIComponent(__pollRaw),
            method: "GET",
            headers: { Authorization: "Bearer " + hyPk },
            timeout: 20,
          });
        } catch (_) {}
        var hyPtj = null;
        try {
          hyPtj = JSON.parse(String((hyPtr && hyPtr.raw) || ""));
        } catch (_) {}
        if (!hyPtj)
          return ev.json(200, { pending: true, task_id: taskId, status: "processing", message: "任务仍在生成中，请稍后再查" });
        var hyPdat = hyPtj.data && typeof hyPtj.data === "object" && !Array.isArray(hyPtj.data) ? hyPtj.data : {};
        var hyPst = String(hyPdat.status || hyPtj.status || "").toLowerCase();
        if (hyPst === "success" || hyPst === "completed") {
          var hyPurl = String(hyPdat.result_url || hyPtj.result_url || "").trim();
          if (!/^https?:\/\//i.test(hyPurl))
            return ev.json(200, { pending: true, task_id: taskId, status: "SUCCESS_EMPTY", message: "上游已成功但未返回结果地址，正在重试" });
          return ev.json(200, {
            pending: false,
            status: "succeeded",
            task_id: taskId,
            data: [{ url: hyPurl }],
            result_url: hyPurl,
          });
        }
        if (hyPst === "failure" || hyPst === "failed" || hyPst === "cancelled") {
          var hyPfm = String(hyPdat.fail_reason || hyPtj.message || "生成失败");
          return ev.json(200, {
            pending: false,
            status: "failed",
            task_id: taskId,
            error: { message: hyPfm },
          });
        }
        return ev.json(200, {
          pending: true,
          task_id: taskId,
          status: hyPst || "processing",
          message: "任务仍在生成中，请稍后再查",
        });
      }
      // A创作（fanai.ljvideo.cn）第五站点任务（2026年12月接入）：该站自有协议 GET {base}/videos/generations/{id}、
      // 信封 {code,message,data}；任务状态与成片字段未文档化——成功态 succeeded/success/done/completed 一并认，
      // 成片优先收视频语义直链、收不到再防御性扫描兜底。站点共享密钥 FC_VIDEO_KEY（内置公用钥匙回退）。
      // 与 hy 口径一致：这里只透传成片，最终结算+回填由对账侧完成。fc- 前缀直接定站，裸号按 fc- 货号前缀兜底。
      if (__pollChan === "fc" || (!__pollChan && /^fc-/i.test(__nvPModel))) {
        var fcPk = "";
        try {
          var fcPRec = $app.findFirstRecordByData("site_settings", "key", "FC_VIDEO_KEY");
          if (fcPRec) fcPk = String(fcPRec.get("value") == null ? "" : fcPRec.get("value")).trim();
        } catch (_) {}
        // 后台留空时回退到内置公用钥匙（与下单侧同一把，避免"能下单不能查片"）
        if (!fcPk) fcPk = "ak_202e3166cc1997520c4943dc0471b3add44f7617ae32b1f0";
        var fcPtr = null;
        try {
          fcPtr = $http.send({
            url: "https://fanai.ljvideo.cn/api/open/v1/videos/generations/" + encodeURIComponent(__pollRaw),
            method: "GET",
            headers: { "X-API-Key": fcPk },
            timeout: 20,
          });
        } catch (_) {}
        var fcPtj = null;
        try {
          fcPtj = JSON.parse(String((fcPtr && fcPtr.raw) || ""));
        } catch (_) {}
        if (!fcPtj)
          return ev.json(200, { pending: true, task_id: taskId, status: "processing", message: "任务仍在生成中，请稍后再查" });
        var fcPdat = fcPtj.data && typeof fcPtj.data === "object" && !Array.isArray(fcPtj.data) ? fcPtj.data : {};
        var fcPst = String(fcPdat.status || fcPtj.status || "").toLowerCase();
        if (fcPst === "succeeded" || fcPst === "success" || fcPst === "done" || fcPst === "completed") {
          var fcPOuts = [];
          function fcPushP(u9, arr9) {
            var t9 = String(u9 || "").trim();
            if (/^https?:\/\//i.test(t9) && arr9.indexOf(t9) < 0) arr9.push(t9);
          }
          fcPushP(fcPdat.result_url, fcPOuts);
          fcPushP(fcPdat.video_url, fcPOuts);
          fcPushP(fcPdat.url, fcPOuts);
          if (Array.isArray(fcPdat.urls)) for (var fupP = 0; fupP < fcPdat.urls.length; fupP++) fcPushP(fcPdat.urls[fupP], fcPOuts);
          if (Array.isArray(fcPtj.data)) for (var fdpP = 0; fdpP < fcPtj.data.length; fdpP++) if (fcPtj.data[fdpP]) fcPushP(fcPtj.data[fdpP].url, fcPOuts);
          // 防御性扫描：成片字段未文档化，递归收集任务对象里的直链（视频语义优先、排除封面缩略图）
          if (!fcPOuts.length) {
            var fcPHits = [],
              fcPAny = [];
            function fcScanP(o9, d9) {
              if (!o9 || d9 > 4) return;
              var ks9;
              try {
                ks9 = Object.keys(o9);
              } catch (_) {
                return;
              }
              for (var kk9 = 0; kk9 < ks9.length; kk9++) {
                var vv9 = o9[ks9[kk9]];
                if (typeof vv9 === "string" && /^https?:\/\//i.test(vv9)) {
                  fcPAny.push(vv9);
                  if (!/(cover|thumb|preview|poster|icon)/i.test(ks9[kk9]) && (/(video|result|output|asset|media)/i.test(ks9[kk9]) || /\.(mp4|webm|mov|m4v|m3u8)([?#]|$)/i.test(vv9)))
                    fcPHits.push(vv9);
                } else if (vv9 && typeof vv9 === "object") fcScanP(vv9, d9 + 1);
              }
            }
            fcScanP(fcPtj.data && typeof fcPtj.data === "object" ? fcPtj.data : fcPtj, 0);
            for (var fphP = 0; fphP < fcPHits.length; fphP++) fcPushP(fcPHits[fphP], fcPOuts);
            if (!fcPHits.length) for (var fpaP = 0; fpaP < fcPAny.length; fpaP++) fcPushP(fcPAny[fpaP], fcPOuts);
          }
          if (!fcPOuts.length)
            return ev.json(200, { pending: true, task_id: taskId, status: "SUCCESS_EMPTY", message: "上游已成功但未返回结果地址，正在重试" });
          return ev.json(200, {
            pending: false,
            status: "succeeded",
            task_id: taskId,
            data: fcPOuts.map(function (u9) { return { url: u9 }; }),
            result_url: fcPOuts[0],
          });
        }
        if (fcPst === "failed" || fcPst === "failure" || fcPst === "cancelled" || fcPst === "canceled" || fcPst === "error") {
          var fcPfm = String(fcPdat.fail_reason || (fcPdat.error && (fcPdat.error.message || fcPdat.error)) || fcPdat.message || fcPtj.message || "生成失败");
          return ev.json(200, {
            pending: false,
            status: "failed",
            task_id: taskId,
            error: { message: fcPfm },
          });
        }
        // 其余状态（排队/生成中/上游业务报错信封）一律按仍在生成处理，宁慢挂不误退
        return ev.json(200, {
          pending: true,
          task_id: taskId,
          status: fcPst || "processing",
          message: "任务仍在生成中，请稍后再查",
        });
      }
      // 慧心（ailingg.store）第六站点任务（2026年12月接入）：该站自有协议 GET {base}/tasks/{id}、
      // 信封 {code,message,data}；状态为数字（0 等待/3 处理中/4 已提交=仍在生成、1 成功、2 失败）；
      // 成片 data.video_url 优先、其次 data.result。站点共享密钥 HX_VIDEO_KEY（内置公用钥匙回退）。
      // 与 hy 口径一致：这里只透传成片，最终结算+回填由对账侧完成。hx- 前缀直接定站，裸号按 hx- 货号前缀兜底。
      if (__pollChan === "hx" || (!__pollChan && /^hx-/i.test(__nvPModel))) {
        var hxPk = "";
        try {
          var hxPRec = $app.findFirstRecordByData("site_settings", "key", "HX_VIDEO_KEY");
          if (hxPRec) hxPk = String(hxPRec.get("value") == null ? "" : hxPRec.get("value")).trim();
        } catch (_) {}
        // 后台留空时回退到内置公用钥匙（与下单侧同一把，避免「能下单不能查片」）
        if (!hxPk) hxPk = "ak_x4ztcAFWbgaflOxMvOQ76FbWLA6RMAwy";
        var hxPtr = null;
        try {
          hxPtr = $http.send({
            url: "https://ailingg.store/api/v1/tasks/" + encodeURIComponent(__pollRaw),
            method: "GET",
            headers: { Authorization: "Bearer " + hxPk },
            timeout: 20,
          });
        } catch (_) {}
        var hxPtj = null;
        try {
          hxPtj = JSON.parse(String((hxPtr && hxPtr.raw) || ""));
        } catch (_) {}
        if (!hxPtj)
          return ev.json(200, { pending: true, task_id: taskId, status: "processing", message: "任务仍在生成中，请稍后再查" });
        var hxPdat = hxPtj.data && typeof hxPtj.data === "object" && !Array.isArray(hxPtj.data) ? hxPtj.data : {};
        var hxPst = String(hxPdat.status != null ? hxPdat.status : hxPtj.status != null ? hxPtj.status : "");
        if (hxPst === "1") {
          var hxPOuts = [];
          function hxPushP(u5, arr5) {
            var t5 = String(u5 || "").trim();
            if (/^https?:\/\//i.test(t5) && arr5.indexOf(t5) < 0) arr5.push(t5);
          }
          hxPushP(hxPdat.video_url, hxPOuts);
          hxPushP(hxPdat.result, hxPOuts);
          hxPushP(hxPdat.result_url, hxPOuts);
          hxPushP(hxPdat.url, hxPOuts);
          if (!hxPOuts.length)
            return ev.json(200, { pending: true, task_id: taskId, status: "SUCCESS_EMPTY", message: "上游已成功但未返回结果地址，正在重试" });
          return ev.json(200, {
            pending: false,
            status: "succeeded",
            task_id: taskId,
            data: hxPOuts.map(function (u5) { return { url: u5 }; }),
            result_url: hxPOuts[0],
          });
        }
        if (hxPst === "2") {
          var hxPfm = String(hxPdat.error || hxPdat.fail_reason || hxPdat.message || hxPtj.message || "生成失败");
          return ev.json(200, {
            pending: false,
            status: "failed",
            task_id: taskId,
            error: { message: hxPfm },
          });
        }
        // 其余数字状态（0 等待/3 处理中/4 已提交）与业务报错信封一律按仍在生成处理，宁慢挂不误退
        return ev.json(200, {
          pending: true,
          task_id: taskId,
          status: hxPst || "processing",
          message: "任务仍在生成中，请稍后再查",
        });
      }
      // 串台修复：lcv-/lgv- 前缀直接定站（不依赖可能撞号串错的记录），查上游剥前缀用裸号；
      // 旧裸号记录仍按模型前缀定站，照常兼容。
      if (__pollChan === "lgv" || __pollChan === "lcv" || (!__pollChan && /^(lg|lec)-/.test(__nvPModel))) {
        var __nvPIsLec =
          __pollChan === "lcv" ? true : __pollChan === "lgv" ? false : /^lec-/.test(__nvPModel);
        var nvPk = "";
        try {
          var nvPRec = $app.findFirstRecordByData("site_settings", "key", __nvPIsLec ? "LEC_VIDEO_KEY" : "LINGE_VIDEO_KEY");
          if (nvPRec) nvPk = String(nvPRec.get("value") == null ? "" : nvPRec.get("value")).trim();
        } catch (_) {}
        if (!nvPk)
          return ev.json(503, {
            error: { type: "channel_not_configured", message: (__nvPIsLec ? "新视频渠道密钥未配置，请联系管理员在系统设置补填后重试" : "视频专属渠道密钥未配置，请联系管理员在系统设置补填后重试"), fingerprint: fp("channel_not_configured") },
            message: __nvPIsLec ? "新视频渠道密钥未配置" : "视频专属渠道密钥未配置",
          });
        var nvPtr = null;
        try {
          nvPtr = $http.send({
            url: (__nvPIsLec ? "https://api.lecapi.net" : "https://linge.rqez.cn") + "/v1/videos/" + encodeURIComponent(__pollRaw),
            method: "GET",
            headers: { Authorization: "Bearer " + nvPk },
            timeout: 20,
          });
        } catch (_) {}
        var nvPtj = null;
        try {
          nvPtj = JSON.parse(String((nvPtr && nvPtr.raw) || ""));
        } catch (_) {}
        if (!nvPtj)
          return ev.json(200, { pending: true, task_id: taskId, status: "processing", message: "任务仍在生成中，请稍后再查" });
        var nvPst = String(nvPtj.status || "").toLowerCase();
        if (nvPst === "completed") {
          var nvOuts = [];
          function nvPushP(u6, arr6) {
            var t6 = String(u6 || "").trim();
            if (/^https?:\/\//i.test(t6) && arr6.indexOf(t6) < 0) arr6.push(t6);
          }
          nvPushP(nvPtj.video_url, nvOuts); nvPushP(nvPtj.result_url, nvOuts); nvPushP(nvPtj.url, nvOuts);
          if (nvPtj.data && Array.isArray(nvPtj.data)) {
            for (var nvDp = 0; nvDp < nvPtj.data.length; nvDp++) if (nvPtj.data[nvDp]) nvPushP(nvPtj.data[nvDp].url, nvOuts);
          }
          if (!nvOuts.length)
            return ev.json(200, { pending: true, task_id: taskId, status: "SUCCESS_EMPTY", message: "上游已成功但未返回结果地址，正在重试" });
          return ev.json(200, {
            pending: false,
            status: "succeeded",
            task_id: taskId,
            data: nvOuts.map(function (u6) { return { url: u6 }; }),
            result_url: nvOuts[0],
          });
        }
        if (nvPst === "failed") {
          var nvPfm = String(
            (nvPtj.error && (nvPtj.error.message || nvPtj.error)) || nvPtj.message || "生成失败",
          );
          return ev.json(200, {
            pending: false,
            status: "failed",
            task_id: taskId,
            error: { message: nvPfm },
          });
        }
        return ev.json(200, {
          pending: true,
          task_id: taskId,
          status: nvPst || "processing",
          message: "任务仍在生成中，请稍后再查",
        });
      }

      // GT 生图专属渠道（1a2.cn）任务：串台修复后新增分支——此前 ag-* 任务号会误走 RunningHub 查询、
      // omni-gtimg* 会误走全能站点。站点共享密钥 APIGOTO_IMAGE_KEY；协议与全能同族（GET /v1/tasks/{id}）。
      if (__pollChan === "gt" || (!__pollChan && /^(ag-|omni-gtimg)/.test(String(pending.get("model") || "")))) {
        var gtPk = "";
        try {
          var gtPRec = $app.findFirstRecordByData("site_settings", "key", "APIGOTO_IMAGE_KEY");
          if (gtPRec) gtPk = String(gtPRec.get("value") == null ? "" : gtPRec.get("value")).trim();
        } catch (_) {}
        if (!gtPk)
          return ev.json(503, {
            error: { type: "channel_not_configured", message: "GT 生图渠道密钥未配置，请联系管理员在系统设置补填后重试", fingerprint: fp("gt_channel_not_configured") },
            message: "GT 生图渠道密钥未配置",
          });
        var gtPtr = null;
        try {
          gtPtr = $http.send({
            url: "https://1a2.cn/v1/tasks/" + encodeURIComponent(__pollRaw),
            method: "GET",
            headers: { Authorization: "Bearer " + gtPk, Accept: "application/json" },
            timeout: 20,
          });
        } catch (_) {}
        var gtPtj = null;
        try { gtPtj = JSON.parse(String((gtPtr && gtPtr.raw) || "")); } catch (_) {}
        if (!gtPtj)
          return ev.json(200, { pending: true, task_id: taskId, status: "processing", message: "任务仍在生成中，请稍后再查" });
        var gtPst = String(gtPtj.status || "").toLowerCase();
        function gtPushP(uG, arrG) {
          var tG = String(uG || "").trim();
          if (/^https?:\/\//i.test(tG) && arrG.indexOf(tG) < 0) arrG.push(tG);
        }
        if (gtPst === "completed") {
          var gtPOuts = [];
          gtPushP(gtPtj.output_url, gtPOuts); gtPushP(gtPtj.result_url, gtPOuts); gtPushP(gtPtj.url, gtPOuts); gtPushP(gtPtj.image_url, gtPOuts);
          if (Array.isArray(gtPtj.data)) {
            for (var gtDi = 0; gtDi < gtPtj.data.length; gtDi++) if (gtPtj.data[gtDi]) gtPushP(gtPtj.data[gtDi].url, gtPOuts);
          }
          if (gtPtj.result) {
            var gtGR = [gtPtj.result.images, gtPtj.result.videos, gtPtj.result.audios];
            for (var gtGi = 0; gtGi < gtGR.length; gtGi++) {
              if (Array.isArray(gtGR[gtGi])) {
                for (var gtGj = 0; gtGj < gtGR[gtGi].length; gtGj++) if (gtGR[gtGi][gtGj]) gtPushP(gtGR[gtGi][gtGj].url, gtPOuts);
              }
            }
          }
          if (!gtPOuts.length)
            return ev.json(200, { pending: true, task_id: taskId, status: "SUCCESS_EMPTY", message: "上游已成功但未返回结果地址，正在重试" });
          return ev.json(200, {
            pending: false,
            status: "succeeded",
            task_id: taskId,
            data: gtPOuts.map(function (uG) { return { url: uG }; }),
            result_url: gtPOuts[0],
          });
        }
        // 失败只透传状态给客户端，不改待结算记录——退款/标失败统一交给后台对账处理，避免双写打架
        if (gtPst === "failed")
          return ev.json(200, {
            pending: false,
            status: "failed",
            task_id: taskId,
            error: { message: String((gtPtj.error && (gtPtj.error.message || gtPtj.error)) || gtPtj.message || "生成失败") },
          });
        return ev.json(200, {
          pending: true,
          task_id: taskId,
          status: gtPst || "processing",
          message: "任务仍在生成中，请稍后再查",
        });
      }

      // Omni 上游任务：直接查新站点任务状态；扣费差额由定时对账任务结算
      if (__pollChan === "om" || (!__pollChan && /^omni-/.test(String(pending.get("model") || "")))) {
        // 轮询取 Key 顺序（2026-12-18 调整）：① 任务记录的 rh_key_id（会员绑钥时代的老任务，
        // 必须用提交时那把钥匙查）；② 站点公用钥匙（后台「YF 全能渠道密钥」填值优先，留空用内置）
        // ——新单一律走这条；③ 会员名下当前已分配的 Key（历史兜底，新钥匙内置后实际到不了这里）。
        var omKey = "";
        try {
          var omKid = String(pending.get("rh_key_id") || "");
          if (omKid) {
            var omRec = $app.findRecordById("rh_key_pool", omKid);
            if (omRec) omKey = String(omRec.get("key_value") || "");
          }
        } catch (_) {}
        if (!omKey) {
          try {
            var omSr0 = $app.findFirstRecordByData("site_settings", "key", "OMNI_VIDEO_KEY");
            if (omSr0) omKey = String(omSr0.get("value") || "").trim();
          } catch (_) {}
          if (!omKey) omKey = "sk-omni-93ca3c08eb9b38fe5b1b6197c8b3e2e656fde973de04a2f339f5a724fab4c4641aa0";
        }
        if (!omKey) {
          try {
            var omAsg =
              $app.findRecordsByFilter(
                "rh_key_pool",
                "assigned_to={:u} && status={:s}",
                "-assigned_at",
                50,
                0,
                { u: uid, s: "assigned" },
              ) || [];
            for (var __omI = 0; __omI < omAsg.length; __omI++) {
            var __omB = "";
            try { __omB = String(omAsg[__omI].get("upstream_base") || ""); } catch (_) {}
            if (__omB !== "omni") continue; // 渠道隔离（2026-10-28）
            omKey = String(omAsg[__omI].get("key_value") || "");
            if (omKey) break;
          }
          } catch (_) {}
        }
        if (!omKey)
          return ev.json(503, {
            error: {
              type: "no_bound_upstream_key",
              message: __balReleaseHint(uid) || "该账号未绑定上游 Key，请联系管理员绑定后重试",
              fingerprint: fp("no_bound_upstream_key"),
            },
            message: __balReleaseHint(uid) || "该账号未绑定上游 Key，请联系管理员绑定后重试",
            fingerprint: fp("no_bound_upstream_key"),
          });
        var omTr = null;
        try {
          omTr = $http.send({
            url: "https://yf.token6688.com/v1/tasks/" + encodeURIComponent(__pollRaw),
            method: "GET",
            headers: { Authorization: "Bearer " + omKey },
            timeout: 20,
          });
        } catch (_) {}
        var omTj = null;
        try {
          omTj = JSON.parse(String((omTr && omTr.raw) || ""));
        } catch (_) {}
        if (!omTj)
          return ev.json(200, { pending: true, task_id: taskId, status: "processing", message: "任务仍在生成中，请稍后再查" });
        var omSt = String(omTj.status || "").toLowerCase();
        function omPush(u9, arr9) {
          var t9 = String(u9 || "").trim();
          if (/^https?:\/\//i.test(t9) && arr9.indexOf(t9) < 0) arr9.push(t9);
        }
        if (omSt === "completed") {
          var omOuts = [];
          omPush(omTj.output_url, omOuts); omPush(omTj.result_url, omOuts); omPush(omTj.url, omOuts);
          omPush(omTj.image_url, omOuts); omPush(omTj.video_url, omOuts);
          if (omTj.output) omPush(omTj.output.url, omOuts);
          if (Array.isArray(omTj.data)) {
            for (var di9 = 0; di9 < omTj.data.length; di9++) if (omTj.data[di9]) omPush(omTj.data[di9].url, omOuts);
          }
          if (omTj.result) {
            var gs9 = [omTj.result.images, omTj.result.videos, omTj.result.audios];
            for (var gi9 = 0; gi9 < gs9.length; gi9++) {
              if (Array.isArray(gs9[gi9])) {
                for (var fi9 = 0; fi9 < gs9[gi9].length; fi9++) if (gs9[gi9][fi9]) omPush(gs9[gi9][fi9].url, omOuts);
              }
            }
          }
          if (!omOuts.length)
            return ev.json(200, { pending: true, task_id: taskId, status: "SUCCESS_EMPTY", message: "上游已成功但未返回结果地址，正在重试" });
          return ev.json(200, {
            pending: false,
            status: "succeeded",
            task_id: taskId,
            data: omOuts.map(function (u0) {
              return { url: u0 };
            }),
            result_url: omOuts[0],
          });
        }
        if (omSt === "failed") {
          return ev.json(200, {
            pending: false,
            status: "failed",
            task_id: taskId,
            error: { message: String((omTj.error && (omTj.error.message || omTj.error)) || omTj.message || "生成失败") },
          });
        }
        return ev.json(200, {
          pending: true,
          task_id: taskId,
          status: omSt || "processing",
          message: "任务仍在生成中，请稍后再查",
        });
      }

      // 选上游 Key：优先记录里绑定的，否则用用户绑定的第一个
      var rhKey = "";
      var __rkPin = "";
      try {
        var rk = $app.findRecordById("rh_key_pool", String(pending.get("rh_key_id") || ""));
        if (rk) {
          rhKey = String(rk.get("key_value") || "");
          try {
            __rkPin = String(rk.get("upstream_base") || "");
          } catch (_) {}
        }
      } catch (_) {}
      if (!rhKey) {
        try {
          var asg =
            $app.findRecordsByFilter(
              "rh_key_pool",
              "assigned_to={:u} && status={:s}",
              "-assigned_at",
              50,
              0,
              { u: uid, s: "assigned" },
            ) || [];
          for (var __agR = 0; __agR < asg.length; __agR++) {
            var __agB2 = "";
            try { __agB2 = String(asg[__agR].get("upstream_base") || ""); } catch (_) {}
            if (__agB2 === "erchun" || __agB2 === "omni") continue; // 渠道隔离（2026-10-28）
            rhKey = String(asg[__agR].get("key_value") || "");
            if (rhKey) {
              try {
                __rkPin = __agB2;
              } catch (_) {}
              break;
            }
          }
        } catch (_) {}
      }
      // 兜底单钥已废除：查不到任务记录的钥也没有名下绑定钥时，明确报错。
      if (!rhKey)
        return ev.json(503, {
          error: {
            type: "key_pool_exhausted",
            message: __balReleaseHint(uid) || "该账号未绑定上游 Key，请联系管理员绑定后重试",
            fingerprint: "no_bound_upstream_key",
          },
          message: __balReleaseHint(uid) || "该账号未绑定上游 Key，请联系管理员绑定后重试",
          fingerprint: "no_bound_upstream_key",
        });

      var upBase = "";
      try {
        var mb = $app.findFirstRecordByData(
          "site_settings",
          "key",
          "DOUYAAI_MEDIA_UPSTREAM_BASE_URL",
        );
        if (mb) upBase = String(mb.get("value") || "");
      } catch (_) {}
      if (!upBase) upBase = "https://www.runninghub.ai";
      upBase = String(upBase).replace(/\/+$/, "");
      if (__rkPin && __rkPin !== "omni" && __rkPin !== "erchun") upBase = String(__rkPin).replace(/\/+$/, "");

      var qr = $http.send({
        url: upBase + "/openapi/v2/query",
        method: "POST",
        headers: { Authorization: "Bearer " + rhKey, "Content-Type": "application/json" },
        body: JSON.stringify({ taskId: taskId }),
        timeout: 30,
      });
      var qraw = qr && typeof qr.raw === "string" ? qr.raw : "";
      var qj = null;
      try {
        qj = JSON.parse(qraw);
      } catch (_) {}
      if (!qj)
        return ev.json(502, { error: { type: "upstream_error", message: "上游返回无法解析" } });
      var st = String(qj.status || "RUNNING").toUpperCase();

      function collect(v, outs) {
        if (!v) return;
        if (typeof v === "string") {
          var t = v.trim();
          if (/^https?:\/\//i.test(t)) outs.push(normUrl(t));
          return;
        }
        if (Array.isArray(v)) {
          for (var i = 0; i < v.length; i++) collect(v[i], outs);
          return;
        }
        if (typeof v === "object") {
          var ks = [
            "url",
            "fileUrl",
            "imageUrl",
            "image_url",
            "downloadUrl",
            "download_url",
            "cdnUrl",
            "cdn_url",
            "fullUrl",
            "resultUrl",
            "result_url",
            "outputUrl",
            "output_url",
            "videoUrl",
            "audioUrl",
          ];
          for (var ki = 0; ki < ks.length; ki++) {
            var vv = v[ks[ki]];
            if (typeof vv === "string" && vv) outs.push(normUrl(vv));
          }
        }
      }

      if (st === "SUCCESS") {
        var outs = [];
        collect(qj.results || [], outs);
        if (!outs.length) collect(qj.fileList || qj.file_list || [], outs);
        if (!outs.length) collect(qj.outputs, outs);
        if (!outs.length && qj.data) collect(qj.data, outs);
        if (!outs.length && qj.result) collect(qj.result, outs);
        var seen = {};
        var uniq = [];
        for (var ui = 0; ui < outs.length; ui++) {
          if (!seen[outs[ui]]) {
            seen[outs[ui]] = 1;
            uniq.push(outs[ui]);
          }
        }
        if (!uniq.length)
          return ev.json(200, {
            pending: true,
            task_id: taskId,
            status: "SUCCESS_EMPTY",
            message: "上游已成功但未返回结果地址，正在重试",
          });
        var imgUrl = uniq[0];
        // 2026-11-25 新规：查到成片 ≠ 结算完成——补扣/退费要按上游实付核算，
        // 状态保持 pending 交给后台对账统一结算，避免客户端抢先取结果导致漏扣。
        return ev.json(200, {
          pending: false,
          status: "succeeded",
          task_id: taskId,
          data: uniq.map(function (u) {
            return { url: u };
          }),
          result_url: imgUrl,
        });
      }
      if (st === "FAILED" || st === "CANCEL") {
        if (String(pending.get("status")) === "pending") {
          pending.set("status", "failed");
          pending.set("last_error", String(qj.errorMessage || "上游生成失败").substring(0, 200));
          $app.save(pending);
        }
        return ev.json(200, {
          pending: false,
          status: "failed",
          task_id: taskId,
          error: { message: String(qj.errorMessage || "生成失败") },
        });
      }
      return ev.json(200, {
        pending: true,
        task_id: taskId,
        status: st.toLowerCase(),
        message: "任务仍在生成中，请稍后再查",
      });
    } catch (err) {
      var m = String((err && err.message) || err);
      return ev.json(500, {
        error: { type: "server_error", message: m.substring(0, 200) },
        fingerprint: fp(m),
      });
    }
  };
}
routerAdd("GET", "/v1/tasks/{taskId}", taskResultHandler());
routerAdd("GET", "/api/douya/tasks/{taskId}", taskResultHandler());

// ---------- GET /v1/tasks/recover/latest ----------
// 「恢复丢失」按钮：返回该密钥最近一个还在生成中 / 刚成功但未取走的任务，
// 用 sk- 鉴权，无需知道 task_id（适用于请求被网关 504 断开、客户端没拿到 ID 的情况）。
function taskRecoverLatestHandler() {
  // 2026-11-18 新规则：无 Key 且名下有「余额不足自动退回」的通道时的提示（详见 makeGen 内同名函数注释）。
  function __balReleaseHint(u0) {
    try {
      if (!u0) return "";
      var du0 = $app.findRecordById("douya_users", String(u0));
      if (!du0) return "";
      var un0 = String(du0.get("username") || du0.get("email") || u0);
      var rel0 = [];
      var tag0 = "｜原" + un0 + "｜";
      var cand0 =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "status='free' && remark~'余额不足自动退回'",
          "-updated",
          50,
          0,
        ) || [];
      for (var ci0 = 0; ci0 < cand0.length; ci0++) {
        if (String(cand0[ci0].get("remark") || "").indexOf(tag0) >= 0) {
          rel0 = [cand0[ci0]];
          break;
        }
      }
      if (!rel0.length) return "";
      var recUp0 = "";
      var candE0 =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "status='free' && remark~'会员到期/降级自动回收'",
          "-updated",
          50,
          0,
        ) || [];
      for (var cj0 = 0; cj0 < candE0.length; cj0++) {
        if (String(candE0[cj0].get("remark") || "").indexOf("｜原" + un0) >= 0) {
          recUp0 = String(candE0[cj0].get("updated") || "");
          break;
        }
      }
      if (recUp0 && recUp0 > String(rel0[0].get("updated") || "")) return "";
      var bal0 = 0;
      try {
        var __wb0 = $app.findFirstRecordByData("pocket_wallet_users", "user", String(u0));
        bal0 = Number(__wb0.get("balance")) || 0;
      } catch (_) {
        bal0 = Number(du0.get("balance") || 0);
      }
      var mm0 = String(rel0[0].get("remark") || "").match(/余额([0-9.]+)/);
      var relBal0 = mm0 ? Number(mm0[1]) : -1;
      if (relBal0 >= 0 ? bal0 > relBal0 : bal0 > 0)
        return "原APIkey因余额不足被退回，请联系管理员重新配置";
      return "豆芽余额不足，请充值后联系管理员重新配置APIKEY";
    } catch (_) {
      return "";
    }
  }
  return function (ev) {
    // 2026-11-19 修复：Goja 下工厂函数外层作用域的函数在内层回调里不可见（ReferenceError），
    // 定义必须与调用同层——以下为 makeGen 工厂层同名定义的副本，内层各分支调用全部走这份。
  function __balReleaseHint(u0) {
    try {
      if (!u0) return "";
      var du0 = $app.findRecordById("douya_users", String(u0));
      if (!du0) return "";
      var un0 = String(du0.get("username") || du0.get("email") || u0);
      var rel0 = [];
      var tag0 = "｜原" + un0 + "｜";
      var cand0 =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "status='free' && remark~'余额不足自动退回'",
          "-updated",
          50,
          0,
        ) || [];
      for (var ci0 = 0; ci0 < cand0.length; ci0++) {
        if (String(cand0[ci0].get("remark") || "").indexOf(tag0) >= 0) {
          rel0 = [cand0[ci0]];
          break;
        }
      }
      if (!rel0.length) return "";
      var recUp0 = "";
      var candE0 =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "status='free' && remark~'会员到期/降级自动回收'",
          "-updated",
          50,
          0,
        ) || [];
      for (var cj0 = 0; cj0 < candE0.length; cj0++) {
        if (String(candE0[cj0].get("remark") || "").indexOf("｜原" + un0) >= 0) {
          recUp0 = String(candE0[cj0].get("updated") || "");
          break;
        }
      }
      if (recUp0 && recUp0 > String(rel0[0].get("updated") || "")) return "";
      var bal0 = 0;
      try {
        var __wb0 = $app.findFirstRecordByData("pocket_wallet_users", "user", String(u0));
        bal0 = Number(__wb0.get("balance")) || 0;
      } catch (_) {
        bal0 = Number(du0.get("balance") || 0);
      }
      var mm0 = String(rel0[0].get("remark") || "").match(/余额([0-9.]+)/);
      var relBal0 = mm0 ? Number(mm0[1]) : -1;
      if (relBal0 >= 0 ? bal0 > relBal0 : bal0 > 0)
        return "原APIkey因余额不足被退回，请联系管理员重新配置";
      return "豆芽余额不足，请充值后联系管理员重新配置APIKEY";
    } catch (_) {
      return "";
    }
  }
    function fp(m) {
      return String(m || "").substring(0, 80);
    }
    function shaHex(s) {
      try {
        var bytes = $security.sha256(String(s || ""));
        var hex = "";
        for (var i = 0; i < bytes.length; i++) {
          var v = bytes[i] & 0xff;
          var hh = v.toString(16);
          if (hh.length < 2) hh = "0" + hh;
          hex += hh;
        }
        return hex;
      } catch (_) {
        return String($security.sha256(String(s || "")));
      }
    }
    function normUrl(u0) {
      if (!u0) return u0;
      var u = String(u0);
      var idx = u.indexOf("myqcloud.com/");
      if (idx >= 0)
        u = "https://rh-images.xiaoyaoyou.com/" + u.substring(idx + "myqcloud.com/".length);
      return u;
    }
    try {
      var info = ev.requestInfo();
      var h = info.headers || {};
      var authRaw =
        h["x-api-key"] ||
        h["X-Api-Key"] ||
        h["x_api_key"] ||
        h["authorization"] ||
        h["Authorization"] ||
        "";
      var mm = String(authRaw).match(/^Bearer\s+(.+)$/i);
      var sk = (mm ? mm[1] : String(authRaw)).trim();
      if (/^sk_[A-Za-z0-9_-]{8,}$/.test(sk)) sk = "sk-" + sk.substring(3);
      if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(sk))
        return ev.json(401, { error: { type: "invalid_request_error", message: "缺少 API Key" } });
      var kh = shaHex(sk);
      var keyRec = null;
      try {
        var f =
          $app.findRecordsByFilter("api_keys", "key_hash={:kh}", "-created", 1, 0, { kh: kh }) ||
          [];
        if (f.length) keyRec = f[0];
      } catch (_) {}
      if (!keyRec)
        return ev.json(401, {
          error: { type: "invalid_api_key", message: "API key 不存在或已撤销" },
        });
      if (String(keyRec.get("status")) !== "enabled")
        return ev.json(403, { error: { type: "api_key_disabled", message: "API key 已禁用" } });
      var uid = String(keyRec.get("user") || "");
      var kid = String(keyRec.id || "");

      // 最近 30 分钟内、该用户的 pending 任务（取最新一个）。
      // 串台修复（2026年12月）：图片+视频并发时「取最新一个」会拿错类型——
      // 支持 ?kind=image|video 按媒体类型过滤（焕影传 video、啄木鸟传 image）；不传保持旧行为。
      var __recKind = "";
      try {
        __recKind = String(((ev.requestInfo() || {}).query || {}).kind || "").toLowerCase();
      } catch (_rk0) {}
      var since = new Date(new Date().getTime() - 30 * 60 * 1000).toISOString();
      var pendings = [];
      if (__recKind === "image" || __recKind === "video") {
        pendings =
          $app.findRecordsByFilter(
            "video_pending_jobs",
            "user={:u} && status={:s} && created>{:d} && media_kind={:k}",
            "-created",
            1,
            0,
            { u: uid, s: "pending", d: since, k: __recKind },
          ) || [];
      } else {
        pendings =
          $app.findRecordsByFilter(
            "video_pending_jobs",
            "user={:u} && status={:s} && created>{:d}",
            "-created",
            1,
            0,
            { u: uid, s: "pending", d: since },
          ) || [];
      }
      if (!pendings.length) {
        return ev.json(200, {
          found: false,
          message:
            __recKind === "video"
              ? "最近没有正在生成的视频任务。若刚提交，请稍等几秒再点恢复。"
              : __recKind === "image"
                ? "最近没有正在生成的图片任务。若刚提交，请稍等几秒再点恢复。"
                : "最近没有正在生成的任务。若刚提交，请稍等几秒再点恢复。",
        });
      }
      var job = pendings[0];
      var taskId = String(job.get("rh_task_id") || "");
      // 串台修复：新任务号带渠道前缀（ec-/om-/gt-），回查上游要剥前缀；响应里的 task_id 保持存储号。
      var __recRaw = taskId;
      var __recChan = "";
      if (taskId.indexOf("ec-") === 0) { __recChan = "ec"; __recRaw = taskId.substring(3); }
      else if (taskId.indexOf("om-") === 0) { __recChan = "om"; __recRaw = taskId.substring(3); }
      else if (taskId.indexOf("gt-") === 0) { __recChan = "gt"; __recRaw = taskId.substring(3); }
      else if (taskId.indexOf("lgv-") === 0) { __recChan = "lgv"; __recRaw = taskId.substring(4); }
      else if (taskId.indexOf("lcv-") === 0) { __recChan = "lcv"; __recRaw = taskId.substring(4); }
      else if (taskId.indexOf("gv-") === 0) { __recChan = "gv"; __recRaw = taskId.substring(3); }
      else if (taskId.indexOf("hy-") === 0) { __recChan = "hy"; __recRaw = taskId.substring(3); }
      else if (taskId.indexOf("fc-") === 0) { __recChan = "fc"; __recRaw = taskId.substring(3); }
      else if (taskId.indexOf("hx-") === 0) { __recChan = "hx"; __recRaw = taskId.substring(3); }
      var __recModel = String(job.get("model") || "");
      var __recMedia = String(job.get("media_kind") || "");
      if (!__recMedia) __recMedia = /^(lg|lec)-/.test(__recModel) || /video/i.test(__recModel) ? "video" : "image";
      // NovaAPI 视频专属渠道任务：站点共享密钥直查 /v1/videos/{id}（lg-/lec- 分别对应两个站点）。
      // 串台修复：lcv-/lgv- 前缀直接定站、剥前缀查上游；旧裸号记录按模型前缀定站，照常兼容。
      var __nvLModel = String(job.get("model") || "");
      // HY（幻境工厂）第四站点任务回查：自有协议 GET {base}/v1/video/generations/{id}、
      // 状态在 data.status（成功 SUCCESS、成片 data.result_url）；只查不结算。
      if (__recChan === "hy" || (!__recChan && /^hy-/i.test(__nvLModel))) {
        var hyLk = "";
        try {
          var hyLRec = $app.findFirstRecordByData("site_settings", "key", "HY_VIDEO_KEY");
          if (hyLRec) hyLk = String(hyLRec.get("value") == null ? "" : hyLRec.get("value")).trim();
        } catch (_) {}
        // 后台留空时回退到内置公用钥匙，否则恢复查询会静默跳过、任务永远挂起
        if (!hyLk) hyLk = "sk-QyKR1UmLhiwBgITuPTrKkx3KLCfFugIaCW7j4dATpcT2gfEP";
        if (hyLk) {
          var hyLtr = null;
          try {
            hyLtr = $http.send({
              url: "https://go.huanjuegongjiang.xyz/v1/video/generations/" + encodeURIComponent(__recRaw),
              method: "GET",
              headers: { Authorization: "Bearer " + hyLk },
              timeout: 20,
            });
          } catch (_) {}
          var hyLtj = null;
          try { hyLtj = JSON.parse(String((hyLtr && hyLtr.raw) || "")); } catch (_) {}
          if (hyLtj) {
            var hyLdat = hyLtj.data && typeof hyLtj.data === "object" && !Array.isArray(hyLtj.data) ? hyLtj.data : {};
            var hyLst = String(hyLdat.status || hyLtj.status || "").toLowerCase();
            var hyLurl = String(hyLdat.result_url || hyLtj.result_url || "").trim();
            if (/^https?:\/\//i.test(hyLurl) && (hyLst === "success" || hyLst === "completed"))
              return ev.json(200, {
                found: true,
                task_id: taskId,
                pending: false,
                status: "succeeded",
                result_url: hyLurl,
                data: [{ url: hyLurl }],
              });
            if (hyLst === "failure" || hyLst === "failed" || hyLst === "cancelled")
              return ev.json(200, {
                found: true,
                task_id: taskId,
                pending: false,
                status: "failed",
                error: { message: String(hyLdat.fail_reason || hyLtj.message || "生成失败") },
              });
            return ev.json(200, { found: true, task_id: taskId, pending: true, status: hyLst || "processing" });
          }
        }
      }
      // A创作（fanai.ljvideo.cn）第五站点任务回查（2026年12月接入）：自有协议 GET {base}/videos/generations/{id}、
      // 信封 {code,message,data}；状态与成片字段防御性解析（同轮询路由口径）；只查不结算。
      if (__recChan === "fc" || (!__recChan && /^fc-/i.test(__nvLModel))) {
        var fcLk = "";
        try {
          var fcLRec = $app.findFirstRecordByData("site_settings", "key", "FC_VIDEO_KEY");
          if (fcLRec) fcLk = String(fcLRec.get("value") == null ? "" : fcLRec.get("value")).trim();
        } catch (_) {}
        // 后台留空时回退到内置公用钥匙，否则恢复查询会静默跳过、任务永远挂起
        if (!fcLk) fcLk = "ak_202e3166cc1997520c4943dc0471b3add44f7617ae32b1f0";
        if (fcLk) {
          var fcLtr = null;
          try {
            fcLtr = $http.send({
              url: "https://fanai.ljvideo.cn/api/open/v1/videos/generations/" + encodeURIComponent(__recRaw),
              method: "GET",
              headers: { "X-API-Key": fcLk },
              timeout: 20,
            });
          } catch (_) {}
          var fcLtj = null;
          try { fcLtj = JSON.parse(String((fcLtr && fcLtr.raw) || "")); } catch (_) {}
          if (fcLtj) {
            var fcLdat = fcLtj.data && typeof fcLtj.data === "object" && !Array.isArray(fcLtj.data) ? fcLtj.data : {};
            var fcLst = String(fcLdat.status || fcLtj.status || "").toLowerCase();
            var fcLOut = [];
            function fcPushL(u0, arr0) {
              var t0 = String(u0 || "").trim();
              if (/^https?:\/\//i.test(t0) && arr0.indexOf(t0) < 0) arr0.push(t0);
            }
            fcPushL(fcLdat.result_url, fcLOut);
            fcPushL(fcLdat.video_url, fcLOut);
            fcPushL(fcLdat.url, fcLOut);
            if (Array.isArray(fcLdat.urls)) for (var fulL = 0; fulL < fcLdat.urls.length; fulL++) fcPushL(fcLdat.urls[fulL], fcLOut);
            if (Array.isArray(fcLtj.data)) for (var fdL = 0; fdL < fcLtj.data.length; fdL++) if (fcLtj.data[fdL]) fcPushL(fcLtj.data[fdL].url, fcLOut);
            if (!fcLOut.length) {
              // 防御性扫描：视频语义直链优先、排除封面缩略图，收不到再退回任意直链
              var fcLHits = [], fcLAny = [];
              function fcScanL(o1, d1) {
                if (!o1 || d1 > 4) return;
                var ks1;
                try { ks1 = Object.keys(o1); } catch (_) { return; }
                for (var kk1 = 0; kk1 < ks1.length; kk1++) {
                  var vv1 = o1[ks1[kk1]];
                  if (typeof vv1 === "string" && /^https?:\/\//i.test(vv1)) {
                    fcLAny.push(vv1);
                    if (!/(cover|thumb|preview|poster|icon)/i.test(ks1[kk1]) && (/(video|result|output|asset|media)/i.test(ks1[kk1]) || /\.(mp4|webm|mov|m4v|m3u8)([?#]|$)/i.test(vv1)))
                      fcLHits.push(vv1);
                  } else if (vv1 && typeof vv1 === "object") fcScanL(vv1, d1 + 1);
                }
              }
              fcScanL(fcLtj.data && typeof fcLtj.data === "object" ? fcLtj.data : fcLtj, 0);
              for (var fhL = 0; fhL < fcLHits.length; fhL++) fcPushL(fcLHits[fhL], fcLOut);
              if (!fcLHits.length) for (var faL = 0; faL < fcLAny.length; faL++) fcPushL(fcLAny[faL], fcLOut);
            }
            if (fcLOut.length && (fcLst === "succeeded" || fcLst === "success" || fcLst === "done" || fcLst === "completed"))
              return ev.json(200, {
                found: true,
                task_id: taskId,
                pending: false,
                status: "succeeded",
                result_url: fcLOut[0],
                data: fcLOut.map(function (u1) { return { url: u1 }; }),
              });
            if (fcLst === "failed" || fcLst === "failure" || fcLst === "cancelled" || fcLst === "canceled" || fcLst === "error")
              return ev.json(200, {
                found: true,
                task_id: taskId,
                pending: false,
                status: "failed",
                error: { message: String(fcLdat.fail_reason || (fcLdat.error && (fcLdat.error.message || fcLdat.error)) || fcLdat.message || fcLtj.message || "生成失败") },
              });
            return ev.json(200, { found: true, task_id: taskId, pending: true, status: fcLst || "processing" });
          }
        }
      }
      // 慧心（ailingg.store）第六站点任务回查（2026年12月接入）：自有协议 GET {base}/tasks/{id}、
      // 信封 {code,message,data}；状态数字（1 成功/2 失败/其余生成中），成片 data.video_url 优先、其次 data.result；
      // 只查不结算。后台留空时回退内置公用钥匙，否则恢复查询会静默跳过、任务永远挂起。
      if (__recChan === "hx" || (!__recChan && /^hx-/i.test(__nvLModel))) {
        var hxLk = "";
        try {
          var hxLRec = $app.findFirstRecordByData("site_settings", "key", "HX_VIDEO_KEY");
          if (hxLRec) hxLk = String(hxLRec.get("value") == null ? "" : hxLRec.get("value")).trim();
        } catch (_) {}
        if (!hxLk) hxLk = "ak_x4ztcAFWbgaflOxMvOQ76FbWLA6RMAwy";
        if (hxLk) {
          var hxLtr = null;
          try {
            hxLtr = $http.send({
              url: "https://ailingg.store/api/v1/tasks/" + encodeURIComponent(__recRaw),
              method: "GET",
              headers: { Authorization: "Bearer " + hxLk },
              timeout: 20,
            });
          } catch (_) {}
          var hxLtj = null;
          try { hxLtj = JSON.parse(String((hxLtr && hxLtr.raw) || "")); } catch (_) {}
          if (hxLtj) {
            var hxLdat = hxLtj.data && typeof hxLtj.data === "object" && !Array.isArray(hxLtj.data) ? hxLtj.data : {};
            var hxLst = String(hxLdat.status != null ? hxLdat.status : hxLtj.status != null ? hxLtj.status : "");
            var hxLOut = [];
            function hxPushL(u0, arr0) {
              var t0 = String(u0 || "").trim();
              if (/^https?:\/\//i.test(t0) && arr0.indexOf(t0) < 0) arr0.push(t0);
            }
            hxPushL(hxLdat.video_url, hxLOut);
            hxPushL(hxLdat.result, hxLOut);
            hxPushL(hxLdat.result_url, hxLOut);
            hxPushL(hxLdat.url, hxLOut);
            if (hxLOut.length && hxLst === "1")
              return ev.json(200, {
                found: true,
                task_id: taskId,
                pending: false,
                status: "succeeded",
                result_url: hxLOut[0],
                data: hxLOut.map(function (u0) { return { url: u0 }; }),
              });
            if (hxLst === "1")
              return ev.json(200, { found: true, task_id: taskId, pending: true, status: "SUCCESS_EMPTY", message: "上游已成功但未返回结果地址，正在重试" });
            if (hxLst === "2")
              return ev.json(200, {
                found: true,
                task_id: taskId,
                pending: false,
                status: "failed",
                error: { message: String(hxLdat.error || hxLdat.fail_reason || hxLdat.message || hxLtj.message || "生成失败") },
              });
            return ev.json(200, { found: true, task_id: taskId, pending: true, status: hxLst || "processing" });
          }
        }
      }
      // genvi（AI工作台）第三站点任务回查：自有协议 GET {base}/videos/tasks/{id}、成功态 done、成片顶层 url；只查不结算。
      if (__recChan === "gv" || (!__recChan && /^gv-/i.test(__nvLModel))) {
        var gvLk = "";
        try {
          var gvLRec = $app.findFirstRecordByData("site_settings", "key", "GENVI_VIDEO_KEY");
          if (gvLRec) gvLk = String(gvLRec.get("value") == null ? "" : gvLRec.get("value")).trim();
        } catch (_) {}
        if (gvLk) {
          var gvLtr = null;
          try {
            gvLtr = $http.send({
              url: "https://genvi.cn/api/open/v1/videos/tasks/" + encodeURIComponent(__recRaw),
              method: "GET",
              headers: { Authorization: "Bearer " + gvLk },
              timeout: 20,
            });
          } catch (_) {}
          var gvLtj = null;
          try { gvLtj = JSON.parse(String((gvLtr && gvLtr.raw) || "")); } catch (_) {}
          if (gvLtj) {
            var gvLst = String(gvLtj.status || "").toLowerCase();
            var gvLOut = [];
            function gvPushL(u8, arr8) {
              var t8 = String(u8 || "").trim();
              if (/^https?:\/\//i.test(t8) && arr8.indexOf(t8) < 0) arr8.push(t8);
            }
            gvPushL(gvLtj.url, gvLOut); gvPushL(gvLtj.video_url, gvLOut); gvPushL(gvLtj.result_url, gvLOut);
            if (gvLOut.length && (gvLst === "done" || gvLst === "completed"))
              return ev.json(200, {
                found: true,
                task_id: taskId,
                pending: false,
                status: "succeeded",
                result_url: gvLOut[0],
                data: gvLOut.map(function (u8) { return { url: u8 }; }),
              });
            if (gvLst === "failed")
              return ev.json(200, {
                found: true,
                task_id: taskId,
                pending: false,
                status: "failed",
                message: String((gvLtj.error && (gvLtj.error.message || gvLtj.error)) || gvLtj.message || "生成失败"),
              });
            if (gvLst === "done" || gvLst === "completed")
              return ev.json(200, { found: true, task_id: taskId, pending: true, status: "SUCCESS_EMPTY", message: "上游已成功但未返回结果地址，正在重试" });
            return ev.json(200, { found: true, task_id: taskId, pending: true, status: gvLst || "processing", message: "任务仍在生成中" });
          }
        }
        return ev.json(200, { found: true, task_id: taskId, pending: true, status: "processing", message: "任务仍在生成中，请稍后再查" });
      }
      if (
        __recChan === "lgv" ||
        __recChan === "lcv" ||
        (!__recChan && /^(lg|lec)-/i.test(__nvLModel))
      ) {
        var __nvLIsLec =
          __recChan === "lcv" ? true : __recChan === "lgv" ? false : /^lec-/i.test(__nvLModel);
        var nvLk = "";
        try {
          var nvLRec = $app.findFirstRecordByData("site_settings", "key", __nvLIsLec ? "LEC_VIDEO_KEY" : "LINGE_VIDEO_KEY");
          if (nvLRec) nvLk = String(nvLRec.get("value") == null ? "" : nvLRec.get("value")).trim();
        } catch (_) {}
        if (nvLk) {
          var nvLtr = null;
          try {
            nvLtr = $http.send({
              url: (__nvLIsLec ? "https://api.lecapi.net" : "https://linge.rqez.cn") + "/v1/videos/" + encodeURIComponent(__recRaw),
              method: "GET",
              headers: { Authorization: "Bearer " + nvLk },
              timeout: 20,
            });
          } catch (_) {}
          var nvLtj = null;
          try { nvLtj = JSON.parse(String((nvLtr && nvLtr.raw) || "")); } catch (_) {}
          if (nvLtj) {
            var nvLst = String(nvLtj.status || "").toLowerCase();
            var nvLOut = [];
            function nvPushL(u5, arr5) {
              var t5 = String(u5 || "").trim();
              if (/^https?:\/\//i.test(t5) && arr5.indexOf(t5) < 0) arr5.push(t5);
            }
            nvPushL(nvLtj.video_url, nvLOut); nvPushL(nvLtj.result_url, nvLOut); nvPushL(nvLtj.url, nvLOut);
            if (nvLOut.length)
              return ev.json(200, {
                found: true,
                task_id: taskId,
                pending: false,
                status: "succeeded",
                result_url: nvLOut[0],
                data: nvLOut.map(function (u5) { return { url: u5 }; }),
              });
            if (nvLst === "failed")
              return ev.json(200, {
                found: true,
                task_id: taskId,
                pending: false,
                status: "failed",
                message: String((nvLtj.error && (nvLtj.error.message || nvLtj.error)) || nvLtj.message || "生成失败"),
              });
            if (nvLst === "completed")
              return ev.json(200, { found: true, task_id: taskId, pending: true, status: "SUCCESS_EMPTY", message: "上游已成功但未返回结果地址，正在重试" });
            return ev.json(200, { found: true, task_id: taskId, pending: true, status: nvLst || "processing", message: "任务仍在生成中" });
          }
        }
        return ev.json(200, { found: true, task_id: taskId, pending: true, status: "processing", message: "任务仍在生成中，请稍后再查" });
      }
      // 贰春任务：直接查 v1 任务状态返回
      if (__recChan === "ec" || (!__recChan && /^erchun-/i.test(String(job.get("model") || "")))) {
        var ecKeyR = "";
        try {
          var ecSiteBsR = $os.readFile("/workspace/app/project/vibex-capability-keys.json");
          var ecSiteChR = [];
          for (var ecRi = 0; ecRi < ecSiteBsR.length; ecRi++) ecSiteChR.push(String.fromCharCode(ecSiteBsR[ecRi] & 255));
          var ecSiteJR = JSON.parse(ecSiteChR.join(""));
          var ecSiteKR = ecSiteJR && ecSiteJR.keys && ecSiteJR.keys["youkou-openai-v1"];
          if (ecSiteKR && String(ecSiteKR.key || "")) ecKeyR = String(ecSiteKR.key);
        } catch (_) {}
        if (!ecKeyR) {
          try {
            var ecKidR = String(job.get("rh_key_id") || "");
            if (ecKidR) {
              var ecRecR = $app.findRecordById("rh_key_pool", ecKidR);
              if (ecRecR) ecKeyR = String(ecRecR.get("key_value") || "");
            }
          } catch (_) {}
        }
        if (!ecKeyR) {
          try {
            var ecAsgR =
              $app.findRecordsByFilter(
                "rh_key_pool",
                "assigned_to={:u} && status={:s}",
                "-assigned_at",
                50,
                0,
                { u: uid, s: "assigned" },
              ) || [];
            for (var __ecRI = 0; __ecRI < ecAsgR.length; __ecRI++) {
              var __ecRB = "";
              try { __ecRB = String(ecAsgR[__ecRI].get("upstream_base") || ""); } catch (_) {}
              if (__ecRB !== "erchun") continue;
              ecKeyR = String(ecAsgR[__ecRI].get("key_value") || "");
              if (ecKeyR) break;
            }
          } catch (_) {}
        }
        if (ecKeyR) {
          var ecTrR = null;
          try {
            ecTrR = $http.send({
              url: "https://api.youkou.cc/v1/tasks/" + encodeURIComponent(__recRaw),
              method: "GET",
              headers: { Authorization: "Bearer " + ecKeyR, Accept: "application/json" },
              timeout: 20,
            });
          } catch (_) {}
          var ecTjR = null;
          try { ecTjR = JSON.parse(String((ecTrR && ecTrR.raw) || "")); } catch (_) {}
          if (ecTjR) {
            var ecStR = String(ecTjR.status || "").toLowerCase();
            var ecOutR = [];
            function ecPushR(u7, arr7) {
              var t7 = String(u7 || "").trim();
              if (!t7) return;
              // v1 结果相对路径 → 站点长期取件令牌（同任务多次查询复用同一令牌）
              if (t7.charAt(0) === "/") {
                if (t7.indexOf("/content") < 0) return;
                var tokR = "", existR = null;
                try {
                  existR = $app.findFirstRecordByData("erchun_content_tokens", "task_id", String(taskId));
                } catch (_) {}
                if (existR) tokR = "/v1/erchun/content/" + String(existR.get("token") || "");
                if (!tokR) {
                  try {
                    var tkR = "ec" + String($security.randomString(28)).toLowerCase();
                    var rcR = new Record($app.findCollectionByNameOrId("erchun_content_tokens"));
                    rcR.set("token", tkR);
                    rcR.set("task_id", String(taskId));
                    rcR.set("model", String(job.get("model") || ""));
                    $app.save(rcR);
                    tokR = "/v1/erchun/content/" + tkR;
                  } catch (_) {}
                }
                if (tokR && arr7.indexOf(tokR) < 0) arr7.push(tokR);
                return;
              }
              if (/^https?:\/\//i.test(t7) && arr7.indexOf(t7) < 0) arr7.push(t7);
            }
            ecPushR(ecTjR.content_url, ecOutR);
            ecPushR(ecTjR.result_url, ecOutR);
            ecPushR(ecTjR.url, ecOutR);
            if (Array.isArray(ecTjR.urls)) for (var euR = 0; euR < ecTjR.urls.length; euR++) ecPushR(ecTjR.urls[euR], ecOutR);
            if (ecStR === "completed" && ecOutR.length)
              return ev.json(200, {
                found: true,
                task_id: taskId,
                model: __recModel,
                media_kind: __recMedia,
                pending: false,
                status: "succeeded",
                result_url: ecOutR[0],
                data: ecOutR.map(function (u7) { return { url: u7 }; }),
              });
            if (ecStR === "completed")
              return ev.json(200, { found: true, task_id: taskId, model: __recModel, media_kind: __recMedia, pending: true, status: "SUCCESS_EMPTY", message: "上游已成功但未返回结果地址，正在重试" });
            if (ecStR === "failed")
              return ev.json(200, {
                found: true,
                task_id: taskId,
                model: __recModel,
                media_kind: __recMedia,
                pending: false,
                status: "failed",
                message: String((ecTjR.error && (ecTjR.error.message || ecTjR.error.code)) || ecTjR.message || "生成失败"),
              });
            var ecAttnR = "";
            try { if (ecTjR.requires_attention === true) ecAttnR = String(ecTjR.attention_message || ""); } catch (_) {}
            return ev.json(200, {
              found: true,
              task_id: taskId,
              pending: true,
              status: ecStR || "processing",
              message: ecAttnR ? "上游提示：" + ecAttnR : "任务仍在生成中",
            });
          }
        }
        return ev.json(200, { found: true, task_id: taskId, pending: true, status: "processing", message: "任务仍在生成中，请稍后再查" });
      }
      // GT 生图专属渠道（1a2.cn）任务恢复：站点共享密钥，协议与全能同族。
      if (__recChan === "gt" || (!__recChan && /^(ag-|omni-gtimg)/i.test(__recModel))) {
        var gtRk = "";
        try {
          var gtRRec = $app.findFirstRecordByData("site_settings", "key", "APIGOTO_IMAGE_KEY");
          if (gtRRec) gtRk = String(gtRRec.get("value") == null ? "" : gtRRec.get("value")).trim();
        } catch (_) {}
        if (!gtRk)
          return ev.json(503, {
            found: true,
            task_id: taskId,
            pending: true,
            message: "GT 生图渠道密钥未配置，请联系管理员在系统设置补填后重试",
            error: { type: "channel_not_configured", message: "GT 生图渠道密钥未配置", fingerprint: fp("gt_channel_not_configured") },
            fingerprint: fp("gt_channel_not_configured"),
          });
        var gtRtr = null;
        try {
          gtRtr = $http.send({
            url: "https://1a2.cn/v1/tasks/" + encodeURIComponent(__recRaw),
            method: "GET",
            headers: { Authorization: "Bearer " + gtRk, Accept: "application/json" },
            timeout: 20,
          });
        } catch (_) {}
        var gtRtj = null;
        try { gtRtj = JSON.parse(String((gtRtr && gtRtr.raw) || "")); } catch (_) {}
        if (gtRtj) {
          var gtRst = String(gtRtj.status || "").toLowerCase();
          var gtROut = [];
          function gtPushR(uR, arrR) {
            var tR = String(uR || "").trim();
            if (/^https?:\/\//i.test(tR) && arrR.indexOf(tR) < 0) arrR.push(tR);
          }
          gtPushR(gtRtj.output_url, gtROut); gtPushR(gtRtj.result_url, gtROut); gtPushR(gtRtj.url, gtROut); gtPushR(gtRtj.image_url, gtROut);
          if (Array.isArray(gtRtj.data)) {
            for (var gtRd = 0; gtRd < gtRtj.data.length; gtRd++) if (gtRtj.data[gtRd]) gtPushR(gtRtj.data[gtRd].url, gtROut);
          }
          if (gtRtj.result) {
            var gtRR = [gtRtj.result.images, gtRtj.result.videos, gtRtj.result.audios];
            for (var gtRi = 0; gtRi < gtRR.length; gtRi++) {
              if (Array.isArray(gtRR[gtRi])) {
                for (var gtRj = 0; gtRj < gtRR[gtRi].length; gtRj++) if (gtRR[gtRi][gtRj]) gtPushR(gtRR[gtRi][gtRj].url, gtROut);
              }
            }
          }
          if (gtRst === "completed" && gtROut.length)
            return ev.json(200, {
              found: true,
              task_id: taskId,
              model: __recModel,
              media_kind: __recMedia,
              pending: false,
              status: "succeeded",
              result_url: gtROut[0],
              data: gtROut.map(function (uR) { return { url: uR }; }),
            });
          if (gtRst === "completed")
            return ev.json(200, { found: true, task_id: taskId, model: __recModel, media_kind: __recMedia, pending: true, status: "SUCCESS_EMPTY", message: "上游已成功但未返回结果地址，正在重试" });
          if (gtRst === "failed")
            return ev.json(200, {
              found: true,
              task_id: taskId,
              model: __recModel,
              media_kind: __recMedia,
              pending: false,
              status: "failed",
              message: String((gtRtj.error && (gtRtj.error.message || gtRtj.error)) || gtRtj.message || "生成失败"),
            });
          return ev.json(200, { found: true, task_id: taskId, model: __recModel, media_kind: __recMedia, pending: true, status: gtRst || "processing", message: "任务仍在生成中" });
        }
        return ev.json(200, { found: true, task_id: taskId, model: __recModel, media_kind: __recMedia, pending: true, status: "processing", message: "任务仍在生成中，请稍后再查" });
      }
      // 全能（token6688）任务恢复：此前会误落 RunningHub 查询兜底，按渠道密钥直查全能站点。
      if (__recChan === "om" || (!__recChan && /^omni-/i.test(__recModel))) {
        var omRKey = "";
        try {
          var omRkid = String(job.get("rh_key_id") || "");
          if (omRkid) {
            var omRrec = $app.findRecordById("rh_key_pool", omRkid);
            if (omRrec) omRKey = String(omRrec.get("key_value") || "");
          }
        } catch (_) {}
        // 2026-12-18 全站公用钥匙：新单无 rh_key_id，恢复查询直接用站点公用钥匙
        //（后台「YF 全能渠道密钥」填值优先，留空用内置）。
        if (!omRKey) {
          try {
            var omRsr = $app.findFirstRecordByData("site_settings", "key", "OMNI_VIDEO_KEY");
            if (omRsr) omRKey = String(omRsr.get("value") || "").trim();
          } catch (_) {}
          if (!omRKey) omRKey = "sk-omni-93ca3c08eb9b38fe5b1b6197c8b3e2e656fde973de04a2f339f5a724fab4c4641aa0";
        }
        if (!omRKey) {
          try {
            var omRasg =
              $app.findRecordsByFilter(
                "rh_key_pool",
                "assigned_to={:u} && status={:s}",
                "-assigned_at",
                50,
                0,
                { u: uid, s: "assigned" },
              ) || [];
            for (var __omRI = 0; __omRI < omRasg.length; __omRI++) {
              var __omRB = "";
              try { __omRB = String(omRasg[__omRI].get("upstream_base") || ""); } catch (_) {}
              if (__omRB !== "omni") continue;
              omRKey = String(omRasg[__omRI].get("key_value") || "");
              if (omRKey) break;
            }
          } catch (_) {}
        }
        if (omRKey) {
          var omRtr = null;
          try {
            omRtr = $http.send({
              url: "https://yf.token6688.com/v1/tasks/" + encodeURIComponent(__recRaw),
              method: "GET",
              headers: { Authorization: "Bearer " + omRKey, Accept: "application/json" },
              timeout: 20,
            });
          } catch (_) {}
          var omRtj = null;
          try { omRtj = JSON.parse(String((omRtr && omRtr.raw) || "")); } catch (_) {}
          if (omRtj) {
            var omRst = String(omRtj.status || "").toLowerCase();
            var omROut = [];
            function omPushR(uM, arrM) {
              var tM = String(uM || "").trim();
              if (/^https?:\/\//i.test(tM) && arrM.indexOf(tM) < 0) arrM.push(tM);
            }
            omPushR(omRtj.output_url, omROut); omPushR(omRtj.result_url, omROut); omPushR(omRtj.url, omROut);
            omPushR(omRtj.image_url, omROut); omPushR(omRtj.video_url, omROut);
            if (Array.isArray(omRtj.data)) {
              for (var omRd = 0; omRd < omRtj.data.length; omRd++) if (omRtj.data[omRd]) omPushR(omRtj.data[omRd].url, omROut);
            }
            if (omRtj.result) {
              var omRR = [omRtj.result.images, omRtj.result.videos, omRtj.result.audios];
              for (var omRi = 0; omRi < omRR.length; omRi++) {
                if (Array.isArray(omRR[omRi])) {
                  for (var omRj = 0; omRj < omRR[omRi].length; omRj++) if (omRR[omRi][omRj]) omPushR(omRR[omRi][omRj].url, omROut);
                }
              }
            }
            if (omRst === "completed" && omROut.length)
              return ev.json(200, {
                found: true,
                task_id: taskId,
                model: __recModel,
                media_kind: __recMedia,
                pending: false,
                status: "succeeded",
                result_url: omROut[0],
                data: omROut.map(function (uM) { return { url: uM }; }),
              });
            if (omRst === "completed")
              return ev.json(200, { found: true, task_id: taskId, model: __recModel, media_kind: __recMedia, pending: true, status: "SUCCESS_EMPTY", message: "上游已成功但未返回结果地址，正在重试" });
            if (omRst === "failed")
              return ev.json(200, {
                found: true,
                task_id: taskId,
                model: __recModel,
                media_kind: __recMedia,
                pending: false,
                status: "failed",
                message: String((omRtj.error && (omRtj.error.message || omRtj.error)) || omRtj.message || "生成失败"),
              });
            return ev.json(200, { found: true, task_id: taskId, model: __recModel, media_kind: __recMedia, pending: true, status: omRst || "processing", message: "任务仍在生成中" });
          }
        }
        return ev.json(200, { found: true, task_id: taskId, model: __recModel, media_kind: __recMedia, pending: true, status: "processing", message: "任务仍在生成中，请稍后再查" });
      }
      // 实时回查上游，拿到最新状态/结果
      var rhKey = "";
      var __rkPin = "";
      try {
        var rk = $app.findRecordById("rh_key_pool", String(job.get("rh_key_id") || ""));
        if (rk) {
          rhKey = String(rk.get("key_value") || "");
          try {
            __rkPin = String(rk.get("upstream_base") || "");
          } catch (_) {}
        }
      } catch (_) {}
      if (!rhKey) {
        try {
          var asg =
            $app.findRecordsByFilter(
              "rh_key_pool",
              "assigned_to={:u} && status={:s}",
              "-assigned_at",
              50,
              0,
              { u: uid, s: "assigned" },
            ) || [];
          for (var __agR = 0; __agR < asg.length; __agR++) {
            var __agB2 = "";
            try { __agB2 = String(asg[__agR].get("upstream_base") || ""); } catch (_) {}
            if (__agB2 === "erchun" || __agB2 === "omni") continue; // 渠道隔离（2026-10-28）
            rhKey = String(asg[__agR].get("key_value") || "");
            if (rhKey) {
              try {
                __rkPin = __agB2;
              } catch (_) {}
              break;
            }
          }
        } catch (_) {}
      }
      // 兜底单钥已废除：无任务钥也无名下绑定钥时明确报错。
      if (!rhKey)
        return ev.json(503, {
          found: true,
          task_id: taskId,
          pending: true,
          message: __balReleaseHint(uid) || "该账号未绑定上游 Key，请联系管理员绑定后重试",
          error: {
            type: "key_pool_exhausted",
            message: __balReleaseHint(uid) || "该账号未绑定上游 Key，请联系管理员绑定后重试",
            fingerprint: "no_bound_upstream_key",
          },
          fingerprint: "no_bound_upstream_key",
        });
      var upBase = "";
      try {
        var mb = $app.findFirstRecordByData(
          "site_settings",
          "key",
          "DOUYAAI_MEDIA_UPSTREAM_BASE_URL",
        );
        if (mb) upBase = String(mb.get("value") || "");
      } catch (_) {}
      upBase = String(upBase || "https://www.runninghub.ai").replace(/\/+$/, "");
      if (__rkPin && __rkPin !== "omni" && __rkPin !== "erchun") upBase = String(__rkPin).replace(/\/+$/, "");
      var qr = $http.send({
        url: upBase + "/openapi/v2/query",
        method: "POST",
        headers: { Authorization: "Bearer " + rhKey, "Content-Type": "application/json" },
        body: JSON.stringify({ taskId: taskId }),
        timeout: 30,
      });
      var qj = null;
      try {
        qj = JSON.parse((qr && qr.raw) || "{}");
      } catch (_) {}
      var st = String((qj && qj.status) || "RUNNING").toUpperCase();
      function collect(v, outs) {
        if (!v) return;
        if (typeof v === "string") {
          var t = v.trim();
          if (/^https?:\/\//i.test(t)) outs.push(normUrl(t));
          return;
        }
        if (Array.isArray(v)) {
          for (var i = 0; i < v.length; i++) collect(v[i], outs);
          return;
        }
        if (typeof v === "object") {
          var ks = [
            "url",
            "fileUrl",
            "imageUrl",
            "downloadUrl",
            "resultUrl",
            "outputUrl",
            "videoUrl",
            "audioUrl",
            "cdnUrl",
          ];
          for (var ki = 0; ki < ks.length; ki++) {
            var vv = v[ks[ki]];
            if (typeof vv === "string" && vv) outs.push(normUrl(vv));
          }
        }
      }
      if (st === "SUCCESS") {
        var outs = [];
        collect(qj.results || [], outs);
        if (!outs.length) collect(qj.fileList || qj.file_list || [], outs);
        if (!outs.length) collect(qj.outputs, outs);
        if (!outs.length && qj.data) collect(qj.data, outs);
        if (!outs.length && qj.result) collect(qj.result, outs);
        var seen = {};
        var uniq = [];
        for (var ui = 0; ui < outs.length; ui++) {
          if (!seen[outs[ui]]) {
            seen[outs[ui]] = 1;
            uniq.push(outs[ui]);
          }
        }
        if (uniq.length) {
          // 2026-11-25 新规：不在这里标 settled——补扣/退费由后台对账按上游实付
          // 统一核算，抢先标记会漏掉差额结算（与 /v1/tasks/{id} 同口径）。
          return ev.json(200, {
            found: true,
            pending: false,
            status: "succeeded",
            task_id: taskId,
            media_kind: String(job.get("media_kind") || "image"),
            data: uniq.map(function (u) {
              return { url: u };
            }),
            result_url: uniq[0],
          });
        }
        return ev.json(200, {
          found: true,
          pending: true,
          task_id: taskId,
          status: "success_empty",
          message: "上游已成功但暂未返回地址，请稍后再点恢复",
        });
      }
      if (st === "FAILED" || st === "CANCEL") {
        var em = String(qj.errorMessage || qj.errorCode || "生成失败").substring(0, 200);
        try {
          job.set("status", "failed");
          job.set("last_error", em);
          $app.save(job);
        } catch (_) {}
        return ev.json(200, {
          found: true,
          pending: false,
          status: "failed",
          task_id: taskId,
          error: { message: em },
        });
      }
      return ev.json(200, {
        found: true,
        pending: true,
        task_id: taskId,
        status: st.toLowerCase(),
        message: "任务仍在生成中，请稍后再点恢复",
      });
    } catch (err) {
      var m = String((err && err.message) || err);
      return ev.json(500, { error: { message: m.substring(0, 200) }, fingerprint: fp(m) });
    }
  };
}
routerAdd("GET", "/v1/tasks/recover/latest", taskRecoverLatestHandler());
routerAdd("GET", "/api/douya/tasks/recover/latest", taskRecoverLatestHandler());

// Goja 作用域坑: 顶层 var/function 在 routerAdd 回调内不可见。
// 必须把 makeGen() 的返回值直接交给 routerAdd（makeGen 内部已自包含 try/catch）。
// 客户端 base_url 常配 .../api/douya 再拼 /images/generations；之前只挂了 chat，生图 404。
routerAdd("POST", "/v1/images/generations", makeGen());
routerAdd("POST", "/v1/images/edits", makeGen());
routerAdd("POST", "/v1/videos/generations", makeGen());
routerAdd("POST", "/api/douya/images/generations", makeGen());
routerAdd("POST", "/api/douya/images/edits", makeGen());
routerAdd("POST", "/api/douya/videos/generations", makeGen());
routerAdd("POST", "/api/lvya/images/generations", makeGen());
routerAdd("POST", "/api/lvya/images/edits", makeGen());
routerAdd("POST", "/api/lvya/videos/generations", makeGen());
routerAdd("POST", "/api/mj/images/generations", makeGen());
routerAdd("POST", "/api/mj/images/edits", makeGen());
routerAdd("POST", "/api/mj/videos/generations", makeGen());
routerAdd("POST", "/api/openai/v1/images/generations", makeGen());
routerAdd("POST", "/api/openai/v1/images/edits", makeGen());
routerAdd("POST", "/api/openai/v1/videos/generations", makeGen());
routerAdd("POST", "/api/woodpecker/models/images/generations", makeGen());
routerAdd("POST", "/api/woodpecker/models/images/edits", makeGen());
routerAdd("POST", "/api/woodpecker/models/videos/generations", makeGen());

// ---------- POST /v1/messages (Anthropic Claude 兼容, 用于漫剧系统 cc-server) ----------
routerAdd("POST", "/v1/messages", function (ev) {
  // 2026-11-18 新规则：无 Key 且名下有「余额不足自动退回」的通道时的提示（详见 makeGen 内同名函数注释）。
  function __balReleaseHint(u0) {
    try {
      if (!u0) return "";
      var du0 = $app.findRecordById("douya_users", String(u0));
      if (!du0) return "";
      var un0 = String(du0.get("username") || du0.get("email") || u0);
      var rel0 = [];
      var tag0 = "｜原" + un0 + "｜";
      var cand0 =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "status='free' && remark~'余额不足自动退回'",
          "-updated",
          50,
          0,
        ) || [];
      for (var ci0 = 0; ci0 < cand0.length; ci0++) {
        if (String(cand0[ci0].get("remark") || "").indexOf(tag0) >= 0) {
          rel0 = [cand0[ci0]];
          break;
        }
      }
      if (!rel0.length) return "";
      var recUp0 = "";
      var candE0 =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "status='free' && remark~'会员到期/降级自动回收'",
          "-updated",
          50,
          0,
        ) || [];
      for (var cj0 = 0; cj0 < candE0.length; cj0++) {
        if (String(candE0[cj0].get("remark") || "").indexOf("｜原" + un0) >= 0) {
          recUp0 = String(candE0[cj0].get("updated") || "");
          break;
        }
      }
      if (recUp0 && recUp0 > String(rel0[0].get("updated") || "")) return "";
      var bal0 = 0;
      try {
        var __wb0 = $app.findFirstRecordByData("pocket_wallet_users", "user", String(u0));
        bal0 = Number(__wb0.get("balance")) || 0;
      } catch (_) {
        bal0 = Number(du0.get("balance") || 0);
      }
      var mm0 = String(rel0[0].get("remark") || "").match(/余额([0-9.]+)/);
      var relBal0 = mm0 ? Number(mm0[1]) : -1;
      if (relBal0 >= 0 ? bal0 > relBal0 : bal0 > 0)
        return "原APIkey因余额不足被退回，请联系管理员重新配置";
      return "豆芽余额不足，请充值后联系管理员重新配置APIKEY";
    } catch (_) {
      return "";
    }
  }
  var __douyaTokSec = function () {
    var s = "";
    try {
      var r = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (r) s = String(r.get("value") || "");
    } catch (e) {}
    if (!s) {
      try {
        s = $os.getenv("TOKEN_SECRET") || "";
      } catch (e) {}
    }
    if (!s) {
      s = String($security.randomStringWithAlphabet(64, "0123456789abcdef"));
      try {
        var c = $app.findCollectionByNameOrId("site_settings");
        var rc = new Record(c);
        rc.set("key", "TOKEN_SECRET");
        rc.set("value", s);
        rc.set("group", "安全");
        $app.save(rc);
      } catch (e) {}
    }
    return s;
  };

  function fp0(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    var info = ev.requestInfo();
    var hh = info.headers || info.header || {};
    function hdr() {
      for (var i = 0; i < arguments.length; i++) {
        var n = String(arguments[i]);
        // 直接按原大小写、lowercase、Title-Case 都试
        var candidates = [
          n,
          n.toLowerCase(),
          n.toUpperCase(),
          n
            .replace(/\b\w/g, function (c) {
              return c.toUpperCase();
            })
            .replace(/-/g, "-"),
        ];
        for (var ci = 0; ci < candidates.length; ci++) {
          try {
            var vv = hh[candidates[ci]];
            if (vv) return String(vv);
          } catch (_) {}
        }
      }
      return "";
    }
    // 1) 鉴权: 支持 x-api-key (Anthropic 标准) 和 Authorization Bearer
    // PocketBase Goja headers 键会被转成小写下划线形式 (x_api_key) 或原始连字符形式
    var rawKey = "";
    try {
      rawKey = String(
        hh["x_api_key"] ||
          hh["X-Api-Key"] ||
          hh["x-api-key"] ||
          hh["X-Api-Key"] ||
          hh["X-API-Key"] ||
          hh["apikey"] ||
          "",
      ).trim();
    } catch (_) {}
    if (!rawKey) {
      try {
        rawKey = String(hh["Authorization"] || hh["authorization"] || "")
          .replace(/^Bearer\s+/i, "")
          .trim();
      } catch (_) {}
    }
    if (!rawKey)
      return ev.json(401, {
        type: "error",
        error: { type: "authentication_error", message: "缺少 API key" },
      });

    // 2) 找 api_key 记录 (复用 sk-xxx 逻辑)
    var keyRec = null;
    function shaHex(s) {
      // 必须与建钥/主入口的哈希实现逐字节一致（无 hex 直通分支），否则同钥不同价
      var bytes = $security.sha256(String(s || ""));
      var out = "";
      for (var i = 0; i < bytes.length; i++) {
        var v = bytes[i] & 0xff;
        var hx = v.toString(16);
        if (hx.length < 2) hx = "0" + hx;
        out += hx;
      }
      return out;
    }
    // douya 登录 token 兼容 (4 段点分)
    var douyaUid = "";
    var pp = rawKey.split(".");
    if (pp.length === 4 && pp[0].length >= 10) {
      var e0 = parseInt(pp[1], 10);
      var now0 = Math.floor(new Date().getTime() / 1000);
      if (e0 && e0 >= now0) {
        var sig0 = String(
          $security.hs256(String(pp[0]) + "." + String(e0) + "." + String(pp[3]), __douyaTokSec()),
        );
        if (sig0 === String(pp[2])) {
          try {
            var ucol = $app.findCollectionByNameOrId("douya_users");
            if ($app.findRecordById(ucol, pp[0])) douyaUid = pp[0];
          } catch (_) {}
        }
      }
    }
    if (douyaUid) {
      keyRec = {
        _uid: douyaUid,
        get: function (f) {
          if (f === "user") return this._uid;
          if (f === "total_quota") return 0;
          if (f === "used_quota") return 0;
          if (f === "group") return "all";
          if (f === "group_discount") return 1.0;
          if (f === "status") return "enabled";
          if (f === "key_prefix") return "douya";
          if (f === "id") return "douya_" + this._uid;
          return "";
        },
      };
    } else {
      if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(rawKey))
        return ev.json(401, {
          type: "error",
          error: { type: "authentication_error", message: "API key 格式非法" },
        });
      var kh = shaHex(rawKey);
      try {
        var found =
          $app.findRecordsByFilter("api_keys", "key_hash={:kh}", "-created", 1, 0, { kh: kh }) ||
          [];
        if (found.length) keyRec = found[0];
      } catch (_) {}
      if (!keyRec)
        return ev.json(401, {
          type: "error",
          error: { type: "authentication_error", message: "API key 不存在或已撤销" },
        });
      if (String(keyRec.get("status")) !== "enabled")
        return ev.json(403, {
          type: "error",
          error: { type: "permission_error", message: "API key 已禁用" },
        });
    }

    // 2.5) 滑动窗口限流：按 key 或登录用户，每分钟 60 次
    try {
      var __rlId = keyRec
        ? String(keyRec.id || keyRec.get("id") || "k")
        : "u" + String(douyaUid || "anon");
      var __rlN = Math.floor(new Date().getTime() / 1000);
      var __rlSt = $app.store();
      var __rlB = __rlSt.has("rl2:" + __rlId)
        ? __rlSt.get("rl2:" + __rlId)
        : { windowStart: __rlN, count: 0 };
      if (__rlN - __rlB.windowStart >= 60) {
        __rlB.windowStart = __rlN;
        __rlB.count = 0;
      }
      __rlB.count += 1;
      __rlSt.set("rl2:" + __rlId, __rlB);
      if (__rlB.count > 600)
        return ev.json(429, {
          type: "error",
          error: {
            type: "rate_limit_exceeded",
            message: "调用过于频繁，请稍后再试（每分钟最多 600 次）",
          },
        });
    } catch (_) {}

    // 3) 解析 body
    var body = info.body || {};
    var reqModel = String(body.model || "nano-banana-pro");
    // ===== 管理员模型定价覆盖（固定价 / 下架）=====
    var __msgPmap = {};
    try {
      var __mpr = $app.findRecordsByFilter("model_pricing", "", "slug", 500, 0) || [];
      for (var __mpi = 0; __mpi < __mpr.length; __mpi++) {
        var __mrr = __mpr[__mpi];
        __msgPmap[String(__mrr.get("slug") || "").toLowerCase()] = {
          enabled: !!__mrr.get("enabled"),
          mode: String(__mrr.get("pricing_mode") || "auto"),
          sell: Number(__mrr.get("sell_price")) || 0,
          perSec: Number(__mrr.get("sell_per_sec")) || 0,
          tin: Number(__mrr.get("text_in")) || 0,
          tout: Number(__mrr.get("text_out")) || 0,
          minc: Number(__mrr.get("min_charge")) || 0,
        };
      }
    } catch (_) {}
    function __msgPo(slug) {
      return __msgPmap[String(slug || "").toLowerCase()] || null;
    }
    function __msgTextKey() {
      var rm = String(reqModel || "");
      if (rm.indexOf("/") >= 0) rm = rm.split("/").pop();
      return rm;
    }
    // 从 messages 里取文本 (把所有 user/tool content 串起来当 prompt)
    function extractText(msgs) {
      var out = [];
      function walk(c) {
        if (!c) return;
        if (typeof c === "string") {
          out.push(c);
          return;
        }
        if (Array.isArray(c)) {
          for (var i = 0; i < c.length; i++) walk(c[i]);
          return;
        }
        if (typeof c === "object") {
          if (c.type === "text" && c.text) out.push(String(c.text));
          else if (typeof c.text === "string") out.push(c.text);
          else if (typeof c.content === "string") out.push(c.content);
        }
      }
      if (Array.isArray(msgs))
        for (var j = 0; j < msgs.length; j++) walk(msgs[j].content || msgs[j].text);
      return out.join("\n").trim();
    }
    var prompt = extractText(body.messages);
    if (!prompt) prompt = String(body.prompt || "");
    if (!prompt)
      return ev.json(400, {
        type: "error",
        error: { type: "invalid_request_error", message: "prompt 不能为空" },
      });
    if (prompt.length > 8000) prompt = prompt.substring(0, 8000);

    // 4) 文本模型优先走 LLM 上游；图片模型才走媒体上游
    // 按 token 计费：in/out 为本站元/千token（= 上游美元单价 × FX7.2 × 1.5）。base 为无 usage 时的保底价。
    var __FX = 7.2,
      __MK = 1;
    function __cny1k(usd) {
      return Math.round(usd * __FX * __MK * 100000) / 100000;
    }
    function __tokCost(c, inT, outT) {
      return Math.max(
        ((Number(inT) || 0) * c.in + (Number(outT) || 0) * c.out) / 1000,
        Number(c.base) || 0.01,
      );
    }
    function __tc(up, base, inUsd, outUsd, mx) {
      return {
        upstream: up,
        base: base,
        max: mx || 16384,
        in: __cny1k(inUsd),
        out: __cny1k(outUsd),
      };
    }
    var TEXT_MODELS = {
      "gemini-3.1-flash-lite": __tc(
        "google/gemini-3.1-flash-lite-preview",
        0.005,
        0.000125,
        0.00075,
        8192,
      ),
      "doubao-seed-evolving": __tc(
        "bytedance/doubao-seed-evolving",
        0.01,
        0.00070833,
        0.00354167,
        8192,
      ),
      "qwen3.6-flash": __tc("qwen/qwen3.6-flash", 0.005, 0.00016667, 0.001, 8192),
      "deepseek-v4-flash": __tc("deepseek/deepseek-v4-flash", 0.005, 0.00009722, 0.00019445, 8192),
      "glm-5-turbo": __tc("glm-5-turbo", 0.01, 0.00069444, 0.00305556, 8192),
      "gemini-2.5-flash": __tc("google/gemini-2.5-flash", 0.005, 0.00015, 0.00125, 8192),
      "qwen3.7-max": __tc("qwen/qwen3.7-max", 0.015, 0.00166667, 0.005),
      "qwen3.7-plus": __tc("qwen/qwen3.7-plus", 0.01, 0.00027778, 0.00111111),
      "gemini-3.5-flash": __tc("google/gemini-3.5-flash", 0.01, 0.00075, 0.0045),
      "gemini-3.6-flash": __tc("google/gemini-3.6-flash", 0.01, 0.00075, 0.0045),
      "deepseek-v4-pro": __tc("deepseek/deepseek-v4-pro", 0.005, 0.00029167, 0.00058333),
      "glm-5.2": __tc("glm-5.2", 0.01, 0.00072222, 0.00252778),
      "doubao-seed-2.1-pro": __tc("bytedance/doubao-seed-2.1-pro", 0.01, 0.00070833, 0.00354167),
      "minimax-m2.7": __tc("minimax/minimax-m2.7", 0.005, 0.0003, 0.0012, 8192),
      // MiniMax 官方直连（2026-11-24 站长接入）：direct:"minimax" → 站点共享官方 Key（站点设置 MINIMAX_API_KEY），
      // 不走会员密钥池租约、会员免绑 Key；in/out 直接是人民币元/千token（官方标价口径 ×7.2×1.5 售价），
      // 与 llm_v1 文本网关的 mmx- 货号同价同渠道。
      "mmx-m3": { upstream: "MiniMax-M3", base: 0.02, max: 16384, in: 0.00648, out: 0.02592, direct: "minimax" },
      // 1a2 聚合文本直连（2026-11-24 站长接入）：Key 读站点设置 NEWAPI_TEXT_KEY，不进会员密钥池
      // 2026-11-25 扣费口径修正：单价 = 上游实付 ×1.5（输入 ¥0.57 / 输出 ¥2.26 每百万 Token），
      // 与 llm_v1 文本网关、/v1/models 目录的 dsx 条目同价。
      "dsx-v41-flash": { upstream: "deepseek-v4.1-flash", base: 0.01, max: 8192, in: 0.00057, out: 0.00226, direct: "1a2" },
      "mmx-m31-flash": { upstream: "MiniMax-M3.1-Flash", base: 0.01, max: 8192, in: 0.00216, out: 0.00648, direct: "minimax" },
      // lecapi 聊天直连（2026-12-11 站长接入两款）：direct:"lec" → Key 读站点设置 LEC_CHAT_KEY，
      // 未单独配置时回退复用视频渠道的 LEC_VIDEO_KEY（同一 lecapi 站点密钥）；不进会员密钥池、会员免绑 Key，
      // 平台单价 × 实际 token 结算。上游为动态计费渠道，站长未在定价页设好输入/输出单价前拦截调用（needPrice），
      // 后台设价后展示与扣费同步生效。
      // 2026-12-23 站长拍板「按上游实付 ×1.5 设价」：价格清单接口拿到实付口径（Argon 单档 输入 ¥1.22 / 输出 ¥6.66；
      // Sol 按上下文分档，≤272K 档 输入 ¥0.352 / 输出 ¥1.76，>272K 翻倍——长档敞口与 astra 同口径已知），
      // 烧录售价 Argon ¥1.83/¥9.99、Sol ¥0.528/¥2.64 每百万 Token，needPrice 拦截随之解除、上架即可调用，定价页固定价仍可覆盖。
      "gemini-4-argon": { upstream: "gemini-4-argon", base: 0.01, max: 16384, in: 0.00183, out: 0.00999, direct: "lec" },
      "gpt-6.1-sol": { upstream: "gpt-6.1-sol", base: 0.01, max: 16384, in: 0.000528, out: 0.00264, direct: "lec" },
      // Gemini 4 Neon（lecapi 聊天直连，2026-12-22 站长接入）：模型卡已给明上游实付单价
      // （输入 ¥1.485 / 输出 ¥7.425 每百万 Token），按「实付 ×1.5」直接烧录售价（元/千token），
      // 故不带 needPrice、上架即可调用；站长日后在定价页设固定价仍整体优先覆盖。
      "gemini-4-neon": { upstream: "gemini-4-neon", base: 0.01, max: 16384, in: 0.0022275, out: 0.0111375, direct: "lec" },
      // DeepSeek V4.1 Flash（KR）（lecapi 聊天直连，2026-12-22 站长接入）：模型卡已给明上游实付单价
      // （输入 ¥0.0825 / 输出 ¥0.33 每百万 Token），按「实付 ×1.5」直接烧录售价（元/千token）；
      // max 取 8192 与同系货号 dsx-v41-flash 保持一致。不带 needPrice、上架即可调用，定价页固定价可覆盖。
      "deepseek-v4.1-flash-kr": { upstream: "deepseek-v4.1-flash-kr", base: 0.01, max: 8192, in: 0.00012375, out: 0.000495, direct: "lec" },
      // 2026-12-22 站长接入 lecapi 三款（同渠道同密钥回退链，实付 ×1.5 直写售价，定价页可覆盖）：
      // Astra 上游按上下文长度分档（>272K 档实付约翻倍），此处按标准档定价，长档差价为已知毛利敞口；
      // max 沿用 lec 系 16384 口径。
      // 2026-12-23 上游把 -kr 变体撤册（model is unpublished），主渠道 gpt-6.3-astra 仍在册且实测可用；
      // 货号名对外不变，仅 upstream 切到主渠道（照 MAGI-2 换渠道不改名先例，与 llm_v1 文本网关同步）。
      "gpt-6.3-astra-kr": { upstream: "gpt-6.3-astra", base: 0.01, max: 16384, in: 0.000528, out: 0.00264, direct: "lec" },
      "claude-opus-5-5": { upstream: "claude-opus-5-5", base: 0.01, max: 16384, in: 0.00033, out: 0.00165, direct: "lec" },
      "claude-fable-5": { upstream: "claude-fable-5", base: 0.01, max: 16384, in: 0.0018975, out: 0.0094875, direct: "lec" },
      "gpt-5.5": __tc("openai/gpt-5.5", 0.03, 0.005, 0.03),
      "gpt-5.5-pro": __tc("openai/gpt-5.5-pro", 0.1, 0.03, 0.18),
      "claude-sonnet-5": __tc("anthropic/claude-sonnet-5", 0.02, 0.0016, 0.008),
      "claude-sonnet-5.5": __tc("anthropic/claude-sonnet-5.5", 0.02, 0.0016, 0.008),
      "claude-haiku-5.5": __tc("anthropic/claude-haiku-5.5", 0.005, 0.00008, 0.0004),
      "claude-opus-5": __tc("anthropic/claude-opus-5", 0.03, 0.004, 0.02),
      "claude-opus-5.5": __tc("anthropic/claude-opus-5.5", 0.03, 0.004, 0.02),
      // 2026-12-22 原 __tc("anthropic/claude-fable-5") 会员绑钥条目删除：同名货号改由上方 direct:"lec" 直连条目承接
      // （旧对象重复键会把直连条目反向覆盖，是当日 e2e 首测 no_bound_upstream_key 的根因）。
      // 全能渠道语言模型（yf.token6688.com 直连，2026-11-15 站长接入四款）：
      //   omni=true → Key 走渠道隔离（只取 upstream_base=omni 的 Key）、上游切全能网关、内部以流式取回；
      //   结算优先按上游回传 usage.cost_rmb 实付 1:1 透传（多退少补）。
      //   in/out 为默认预扣单价（元/千token = 上游渠道报价中位 ÷1000，站长给的 2026-11-15 报价单：
      //   CL Opus 5.5 3.01/15.06、GT-6 Sol 1.51/7.53、DS V4.1 Flash 1.05/4.22、豆包 2.0 Pro 3.69/18.44 元/1M）。
      //   预扣只决定额度占用，最终一律按上游实付结算；定价页覆盖（元/百万口径输入）会整体替换本组默认。
      // in/out = 上游「价格优先」路由下最低渠道报价 ÷1000（预扣口径，实付仍按 cost_rmb 1:1 结算多退少补）
      "cl-opus-5-5": { upstream: "cl-opus-5-5", base: 0.01, max: 16384, in: 0.00121, out: 0.00603, omni: true },
      "gt-6-sol": { upstream: "gt-6-sol", base: 0.01, max: 16384, in: 0.000603, out: 0.00301, omni: true },
      "deepseek-v4.1-flash": { upstream: "deepseek-v4.1-flash", base: 0.01, max: 16384, in: 0.000377, out: 0.00151, omni: true },
      "doubao-seed-2-0-pro": { upstream: "doubao-seed-2-0-pro", base: 0.01, max: 16384, in: 0.00337, out: 0.01687, omni: true },
      // 2026-11-21 站长接入：GLM/千问/CL Haiku/GT Luna 四款走全能渠道（价格优先渠道报价预扣，实付按 cost_rmb 1:1）
      "qwen3.8-flash": { upstream: "qwen3.8-flash", base: 0.01, max: 16384, in: 0.000452, out: 0.00136, omni: true },
      "cl-haiku-5-5": { upstream: "cl-haiku-5-5", base: 0.01, max: 16384, in: 0.000218, out: 0.00109, omni: true },
      "gt-5.6-luna": { upstream: "gt-5.6-luna", base: 0.01, max: 16384, in: 0.000122, out: 0.000725, omni: true },
      "glm-5.3-flash": { upstream: "glm-5.3-flash", base: 0.01, max: 16384, in: 0.000452, out: 0.00136, omni: true },
      "grok-4.5": __tc("xai/grok-4.5", 0.02, 0.0017, 0.0051),
      "qwen-max": __tc("qwen/qwen3.7-max", 0.015, 0.00166667, 0.005),
      qwen: __tc("qwen/qwen3.7-max", 0.015, 0.00166667, 0.005),
      "claude-sonnet": __tc("anthropic/claude-sonnet-5", 0.02, 0.0016, 0.008),
      deepseek: __tc("deepseek/deepseek-v4-pro", 0.005, 0.00029167, 0.00058333),
      "deepseek-chat": __tc("deepseek/deepseek-v4-pro", 0.005, 0.00029167, 0.00058333),
      "gpt-5": __tc("openai/gpt-5.5", 0.03, 0.005, 0.03),
      gemini: __tc("google/gemini-3.5-flash", 0.01, 0.00075, 0.0045),
    };
    var CATALOG = {
      "grok-image-text-to-image-channel-low-price": {
        ep: "rhart-image-g/text-to-image",
        kind: "image",
        base: 0.08,
      },
      "gpt-image-2": { ep: "rhart-image-g-2-official/text-to-image", kind: "image", base: 0.76 },
      "gpt-image-2-0-text-to-image-channel-low-price": {
        ep: "rhart-image-g-2/text-to-image",
        kind: "image",
        base: 0.1,
      },
      "gpt-image-2-5-sunburst-text-to-image-economy": {
        ep: "rhart-image-g-2.5/sunburst/text-to-image",
        kind: "image",
        base: 0.21,
      },
      "gpt-image-2-5-flare-text-to-image-economy": {
        ep: "rhart-image-g-2.5/flare/text-to-image",
        kind: "image",
        base: 0.21,
      },
      "gpt-image-2-text-to-image-channel-low-price": {
        ep: "rhart-image-g-2/text-to-image",
        kind: "image",
        base: 0.1,
      },
      "nano-banana-pro-text-to-image-channel-low-price": {
        ep: "rhart-image-n-pro/text-to-image",
        kind: "image",
        base: 0.4,
      },
      "nano-banana2-text-to-image-channel-low-price": {
        ep: "rhart-image-n-g31-flash/text-to-image",
        kind: "image",
        base: 0.16,
      },
      "nano-banana-pro-text-to-image-ultra-official-stable": {
        ep: "rhart-image-n-pro-official/text-to-image-ultra",
        kind: "image",
        base: 0.98,
      },
      "bytedance-jimeng-4-6-text-to-image": {
        ep: "bytedance/jimeng-4.6/text-to-image",
        kind: "image",
        base: 0.17,
      },
      "wan-2-5-preview-text-to-image": {
        ep: "alibaba/wan-2.5-preview/text-to-image",
        kind: "image",
        base: 0.13,
      },
      // 图生图 / 局部重绘
      "gpt-image-2-5-sunburst-image-to-image-economy": {
        ep: "rhart-image-g-2.5/sunburst/image-to-image",
        kind: "image",
        base: 0.21,
        edit: true,
      },
      "gpt-image-2-5-flare-image-to-image-economy": {
        ep: "rhart-image-g-2.5/flare/image-to-image",
        kind: "image",
        base: 0.21,
        edit: true,
      },
      "nano-banana-pro-edit-channel-low-price": {
        ep: "rhart-image-n-pro/edit",
        kind: "image",
        base: 0.4,
        edit: true,
      },
      "nano-banana-pro-edit-ultra-official-stable": {
        ep: "rhart-image-n-pro-official/edit-ultra",
        kind: "image",
        base: 0.98,
        edit: true,
      },
      "bytedance-jimeng-4-6-image-to-image": {
        ep: "bytedance/jimeng-4.6/image-to-image",
        kind: "image",
        base: 0.17,
        edit: true,
      },
      "nano-banana2-gemini31flash-lite-text-to-image-channel-low-price": {
        ep: "rhart-image-n-g31-flash-lite/text-to-image",
        kind: "image",
        base: 0.07,
      },
      "nano-banana2-gemini31flash-lite-image-to-image-channel-low-price": {
        ep: "rhart-image-n-g31-flash-lite/image-to-image",
        kind: "image",
        base: 0.07,
        edit: true,
      },
      "nano-banana-text-to-image-channel-low-price": {
        ep: "rhart-image-v1/text-to-image",
        kind: "image",
        base: 0.07,
      },
      "nano-banana-edit-channel-low-price": {
        ep: "rhart-image-v1/edit",
        kind: "image",
        base: 0.07,
        edit: true,
      },
      "gpt-image-1-5-text-to-image-official-stable": {
        ep: "rhart-image-g-1.5-official/text-to-image",
        kind: "image",
        base: 0.06,
      },
      "gpt-image-1-5-image-to-image-official-stable": {
        ep: "rhart-image-g-1.5-official/image-to-image",
        kind: "image",
        base: 0.06,
        edit: true,
      },
      "qwen-image-2-0-text-to-image": {
        ep: "alibaba/qwen-image-2.0/text-to-image",
        kind: "image",
        base: 0.13,
      },
      "qwen-image-2-0-image-edit": {
        ep: "alibaba/qwen-image-2.0/image-edit",
        kind: "image",
        base: 0.13,
        edit: true,
      },
      "wan-2-5-preview-image-to-image": {
        ep: "alibaba/wan-2.5-preview/image-to-image",
        kind: "image",
        base: 0.13,
        edit: true,
      },
      "wan-2-7-text-to-image": { ep: "alibaba/wan-2.7/text-to-image", kind: "image", base: 0.19 },
      "wan-2-7-image-edit": {
        ep: "alibaba/wan-2.7/image-edit",
        kind: "image",
        base: 0.19,
        edit: true,
      },
      "seedream-v5-lite-text-to-image": {
        ep: "seedream-v5-lite/text-to-image",
        kind: "image",
        base: 0.22,
      },
      "seedream-v5-lite-image-to-image": {
        ep: "seedream-v5-lite/image-to-image",
        kind: "image",
        base: 0.22,
        edit: true,
      },
    };

    function readSetting2(key) {
      try {
        var r0 = $app.findFirstRecordByData("site_settings", "key", key);
        if (r0) {
          var vv = String(r0.get("value") || "");
          if (vv) return vv;
        }
      } catch (_) {}
      try {
        var evv = $os.getenv(key);
        if (evv) return String(evv);
      } catch (_) {}
      return "";
    }

    var textCfg = TEXT_MODELS[reqModel] || null;
    if (!textCfg && reqModel.indexOf("/") >= 0)
      textCfg = TEXT_MODELS[reqModel.split("/").pop()] || null;
    // 全能渠道旧 ID 兼容（上游改过模型名）：命中后归一到正名，定价/日志/结算一律用正名
    // 2026-12-22：claude-opus-5-5 别名映射移除——该货号改走 lecapi 直连（direct:"lec"）；
    // 需要原全能渠道的继续用正主货号 cl-opus-5-5（omni:true 条目不动）。
    var __omniAliasM = { "gpt-6-sol": "gt-6-sol" };
    if (__omniAliasM[reqModel]) {
      reqModel = __omniAliasM[reqModel];
      textCfg = TEXT_MODELS[reqModel] || textCfg;
    }

    // ===== 定价覆盖：下架拦截 + 固定价 =====
    var __msgPoText = __msgPo(__msgTextKey());
    var __msgPoImg = __msgPo(reqModel);
    var __msgDisabled =
      (textCfg && __msgPoText && !__msgPoText.enabled) ||
      (!textCfg && __msgPoImg && !__msgPoImg.enabled);
    if (__msgDisabled) {
      return ev.json(403, {
        type: "error",
        error: { type: "model_disabled", message: "该模型已暂停服务，请联系管理员" },
        message: "该模型已暂停服务，请联系管理员",
      });
    }
    // 全能渠道 / lecapi 聊天直连语言模型：站长未在定价页设好单价前不放行提交（对齐全能生图 needFixed 口径；
    // 拦的是「预扣与结算单价都没依据」的裸奔状态，设价后自动放行）
    if (
      textCfg &&
      textCfg.needPrice &&
      !(__msgPoText && __msgPoText.enabled && (__msgPoText.tin > 0 || __msgPoText.tout > 0))
    ) {
      return ev.json(403, {
        type: "error",
        error: { type: "model_pricing_missing", message: "该模型暂未开放（站长尚未设置定价），请联系管理员" },
        message: "该模型暂未开放（站长尚未设置定价），请联系管理员",
      });
    }
    // 文本固定价：覆盖每千 token 单价与单次保底（预扣与结算同时生效）
    if (textCfg && __msgPoText && __msgPoText.enabled && __msgPoText.mode === "fixed") {
      if (__msgPoText.tin > 0 || __msgPoText.tout > 0 || __msgPoText.minc > 0) {
        textCfg = {
          upstream: textCfg.upstream,
          max: textCfg.max,
          in: __msgPoText.tin > 0 ? __msgPoText.tin : textCfg.in,
          out: __msgPoText.tout > 0 ? __msgPoText.tout : textCfg.out,
          base: __msgPoText.minc > 0 ? __msgPoText.minc : textCfg.base,
          // 全能渠道标记必须随覆盖一起带走，否则站长定价后渠道路由/实付结算会被冲掉（官方直连标记同理）
          omni: textCfg.omni,
          needPrice: textCfg.needPrice,
          direct: textCfg.direct,
        };
      }
    }
    // 图片固定价（每张一口价）
    var __msgImgFixed =
      !textCfg && __msgPoImg && __msgPoImg.enabled && __msgPoImg.mode === "fixed" && __msgPoImg.sell > 0
        ? __msgPoImg.sell
        : 0;

    // 5) 扣费：文本模型按 token 用量计费（预扣估算，拿到响应后按真实 usage 结算）；图片模型走媒体上游并按实际结算。
    var discount = 1.0;
    try {
      discount = Number(keyRec.get("group_discount")) || 1.0;
    } catch (_) {}
    var basePrice = textCfg
      ? Number(textCfg.base)
      : Number((CATALOG[reqModel] || CATALOG["nano-banana-pro"]).base);
    var uid = String(keyRec.get("user") || "");
    function ensureUser(u) {
      var col = $app.findCollectionByNameOrId("pocket_wallet_users");
      var r;
      try {
        r = $app.findFirstRecordByData(col, "user", u);
      } catch (_) {
        r = null;
      }
      if (!r) {
        r = new Record(col);
        r.set("user", u);
        r.set("balance", 0);
        $app.save(r);
      }
      return r;
    }
    // 文本模型按"输入文本粗估 + 最大输出"预扣上限；图片模型仍按 base×1.3 预扣。
    var holdCost, minCost;
    if (textCfg) {
      var __estChars = String(prompt || "").length;
      var __estIn = Math.ceil(__estChars / 1.2) + 64;
      var __maxOut = Math.min(Number(body.max_tokens) || textCfg.max || 4096, textCfg.max || 16384);
      holdCost = Math.round(__tokCost(textCfg, __estIn, __maxOut) * discount * 100) / 100;
      minCost = Math.max(
        Number(textCfg.base) || 0.01,
        Math.round(__tokCost(textCfg, __estIn, 0) * discount * 100) / 100,
      );
    } else if (__msgImgFixed > 0) {
      holdCost = Math.round(__msgImgFixed * discount * 100) / 100;
      minCost = holdCost;
    } else {
      // 2026-10 平价透传：与主入口同口径（加价系数=1），预扣=目录底价，不再隐性×1.3
      holdCost = Math.round(basePrice * discount * 100) / 100;
      minCost = holdCost;
    }
    // 新版计费：无论 sk 密钥还是登录态直调，一律直接从钱包实时扣费。
    // total_quota>0 表示该密钥累计消费上限，0 表示不限。
    var __msgCap = Number(keyRec.get("total_quota")) || 0;
    var __msgUsed = Number(keyRec.get("used_quota")) || 0;
    if (__msgCap > 0 && __msgUsed + holdCost > __msgCap + 0.0000001) {
      var __capMsg =
        "该密钥消费已达上限（已用 ¥" +
        __msgUsed.toFixed(2) +
        " / 上限 ¥" +
        __msgCap.toFixed(2) +
        "），本次最多需 ¥" +
        holdCost.toFixed(2);
      return ev.json(402, {
        type: "error",
        code: "quota_exceeded",
        message: __capMsg,
        need: holdCost,
        balance: __msgUsed,
        error: { type: "insufficient_quota", message: __capMsg },
      });
    }
    // 原子预扣：事务内重读余额并扣款，防止并发请求把余额扣成负数；限额密钥也在事务内校验已用量。
    var __holdOk = false;
    var __holdErr = "";
    try {
      $app.runInTransaction(function (txApp) {
        var txU = txApp.findFirstRecordByData("pocket_wallet_users", "user", uid);
        if (!txU) {
          var wc = txApp.findCollectionByNameOrId("pocket_wallet_users");
          txU = new Record(wc);
          txU.set("user", uid);
          txU.set("balance", 0);
          txApp.save(txU);
        }
        var txBal = Number(txU.get("balance")) || 0;
        // 2026-11-19 新规则：任务消费必须严格低于当前余额才允许转发（余额==消费额也不放行）。
          if (txBal - 0.0000001 <= holdCost) throw new Error("insufficient_balance");
        txU.set("balance", Math.round((txBal - holdCost) * 100) / 100);
        txApp.save(txU);
        if (__msgCap > 0) {
          var txK = txApp.findRecordById("api_keys", String(keyRec.id || ""));
          var txUsed = Number(txK.get("used_quota")) || 0;
          if (txUsed + holdCost > __msgCap + 0.0000001) throw new Error("key_quota_exceeded");
          txK.set("used_quota", Math.round((txUsed + holdCost) * 100) / 100);
          try {
            txK.set(
              "last_used_at",
              new Date().toISOString().replace("T", " ").substring(0, 19) + ".000Z",
            );
          } catch (_) {}
          txApp.save(txK);
        }
        __holdOk = true;
      });
    } catch (he) {
      __holdOk = false;
      __holdErr = String((he && he.message) || he);
    }
    if (!__holdOk) {
      var balNow = 0;
      try {
        balNow = Number(ensureUser(uid).get("balance")) || 0;
      } catch (_) {}
      // 退回标记带上归属（原用户名 + 退回时余额），供之后无 Key 请求识别「余额不足退回」场景
      var __relU2 = String(uid);
      try {
        var __relD2 = $app.findRecordById("douya_users", String(uid));
        if (__relD2) __relU2 = String(__relD2.get("username") || __relD2.get("email") || uid);
      } catch (_) {}
      var __relMark2 = "余额不足自动退回｜原" + __relU2 + "｜余额" + balNow.toFixed(2);
      var __relN2 = 0;
      // 余额不足：名下通道全部退回（含管理员手动绑定），在途通道跳过
      try {
        var __frozenAllM =
          $app.findRecordsByFilter(
            "rh_key_pool",
            "assigned_to={:u} && status={:s}",
            "assigned_at",
            200,
            0,
            { u: String(uid), s: "assigned" },
          ) || [];
        var __freezeStoreM = $app.store();
        // 2026-11-19 新规则：账户还有余额就不退回通道（防上游回退退款后「有余额没 Key」卡死）。
        for (var __fiM = 0; __fiM < __frozenAllM.length && balNow < 0.01; __fiM++) {
          var __frkM = "rh_upstream_inflight:" + String(__frozenAllM[__fiM].id || "");
          var __infM = 0;
          try {
            __infM = Number(__freezeStoreM.has(__frkM) ? __freezeStoreM.get(__frkM) : 0) || 0;
          } catch (_) {
            __infM = 0;
          }
          if (__infM > 0) continue;
          __frozenAllM[__fiM].set("status", "free");
          try {
            __frozenAllM[__fiM].set("assigned_to", "");
            __frozenAllM[__fiM].set("assigned_user", "");
            __frozenAllM[__fiM].set("assigned_at", "");
            __frozenAllM[__fiM].set("api_key_id", "");
          } catch (_) {}
          try {
            __frozenAllM[__fiM].set("remark", __relMark2);
            __frozenAllM[__fiM].set("note", __relMark2);
          } catch (_) {}
          $app.save(__frozenAllM[__fiM]);
          __relN2 += 1;
        }
      } catch (_) {}
      var msgMDetail2 =
        "钱包余额不足，本次最多需 ¥" +
        holdCost.toFixed(2) +
        "，当前余额 ¥" +
        balNow.toFixed(2) +
        "。请充值后再试。";
      // 实际发生了通道退回 → 按新规则直接提示充值后联系管理员重新配置（明细数字只进日志）
      var msgM2 = __relN2 > 0 ? "豆芽余额不足，请充值后联系管理员重新配置APIKEY" : msgMDetail2;
      try {
        $app.logger().info("insufficient_balance(uid=" + uid + "): " + msgMDetail2);
      } catch (_) {}
      return ev.json(402, {
        type: "error",
        code: "insufficient_balance",
        message: msgM2,
        need: holdCost,
        balance: balNow,
        error: { type: "insufficient_quota", message: msgM2 },
      });
    }
    if (!(__msgCap > 0)) {
      try {
        // 事务内重读密钥再累加，防并发丢计数
        $app.runInTransaction(function (__txK) {
          var __kr = __txK.findRecordById("api_keys", String(keyRec.id || ""));
          if (!__kr) return;
          var __kq = Number(__kr.get("used_quota")) || 0;
          __kr.set("used_quota", Math.round((__kq + holdCost) * 100) / 100);
          __kr.set(
            "last_used_at",
            new Date().toISOString().replace("T", " ").substring(0, 19) + ".000Z",
          );
          __txK.save(__kr);
          keyRec.set("used_quota", __kr.get("used_quota"));
        });
      } catch (_) {}
    }
    var __msgTxn = null;
    try {
      var __mcol = $app.findCollectionByNameOrId("transactions");
      __msgTxn = new Record(__mcol);
      __msgTxn.set("user", uid);
      __msgTxn.set("type", "consume");
      __msgTxn.set("amount", holdCost);
      __msgTxn.set("model_slug", reqModel);
      __msgTxn.set("remark", "预扣");
      $app.save(__msgTxn);
    } catch (_) {}
    function refund(reason) {
      try {
        // 事务内重读密钥再调已用量，防并发丢计数。
        // findRecordById 对已删密钥抛异常，必须事务内吞掉，否则整笔退款（含钱包退回与流水）被吞死。
        $app.runInTransaction(function (__txK) {
          var __kr = null;
          try {
            __kr = __txK.findRecordById("api_keys", String(keyRec.id || ""));
          } catch (_nf) {}
          if (!__kr) return;
          var __kq = Number(__kr.get("used_quota")) || 0;
          __kr.set("used_quota", Math.max(0, Math.round((__kq - holdCost) * 100) / 100));
          __txK.save(__kr);
          keyRec.set("used_quota", __kr.get("used_quota"));
        });
        // 事务内重读余额再加，防并发丢账
        $app.runInTransaction(function (__txW) {
          var __wu = __txW.findFirstRecordByData("pocket_wallet_users", "user", uid);
          if (!__wu) {
            var __wc = __txW.findCollectionByNameOrId("pocket_wallet_users");
            __wu = new Record(__wc);
            __wu.set("user", uid);
            __wu.set("balance", 0);
            __txW.save(__wu);
          }
          __wu.set("balance", Math.round(((Number(__wu.get("balance")) || 0) + holdCost) * 100) / 100);
          __txW.save(__wu);
        });
        try {
          if (__msgTxn) {
            __msgTxn.set("remark", (reason || "失败退款") + "（已退款）");
            $app.save(__msgTxn);
          }
        } catch (_) {}
        var __rcol = $app.findCollectionByNameOrId("transactions");
        var __rt = new Record(__rcol);
        __rt.set("user", uid);
        __rt.set("type", "refund");
        __rt.set("amount", holdCost);
        __rt.set("model_slug", reqModel);
        __rt.set("remark", reason || "失败退款");
        $app.save(__rt);
      } catch (_) {}
    }

    // 6a) 文本模型：走 LLM 上游，返回 Anthropic messages 兼容结构
    var __omniTextF = !!(textCfg && textCfg.omni);
    // 官方/聚合直连文本渠道（MiniMax 官方、1a2 聚合），共用「绕开会员密钥池」的租约豁免逻辑
    var __mmxTextF = !!(textCfg && (textCfg.direct === "minimax" || textCfg.direct === "1a2" || textCfg.direct === "lec"));
    function __parseOmniSse(raw0) {
      // 全能网关 SSE 组包：拼 delta.content、聚合 usage（token 计数取各块最大值、cost_rmb 实付取回传值）
      var res0 = { content: "", usage: null, got: false };
      if (!raw0) return res0;
      var ls0 = String(raw0).split("\n");
      for (var li0 = 0; li0 < ls0.length; li0++) {
        var ln0 = String(ls0[li0]).trim();
        if (ln0.substring(0, 5) !== "data:") continue;
        var pd0 = ln0.substring(5).trim();
        if (!pd0 || pd0 === "[DONE]") continue;
        var jo0 = null;
        try {
          jo0 = JSON.parse(pd0);
        } catch (_) {
          continue;
        }
        res0.got = true;
        try {
          var dl0 = ((jo0.choices && jo0.choices[0]) || {}).delta || {};
          if (dl0.content) res0.content += String(dl0.content);
        } catch (_) {}
        try {
          if (jo0.usage) {
            if (!res0.usage) res0.usage = {};
            var cu0 = jo0.usage;
            var pt0 = Number(cu0.prompt_tokens || cu0.input_tokens || 0) || 0;
            var ct0 = Number(cu0.completion_tokens || cu0.output_tokens || 0) || 0;
            var cr0 = Number(cu0.cost_rmb || cu0.cost_cny || 0) || 0;
            if (pt0 > (res0.usage.prompt_tokens || 0)) res0.usage.prompt_tokens = pt0;
            if (ct0 > (res0.usage.completion_tokens || 0)) res0.usage.completion_tokens = ct0;
            if (cr0 > 0) res0.usage.cost_rmb = cr0;
          }
        } catch (_) {}
      }
      return res0;
    }
    if (textCfg) {
      var upKeyT = "";
      var __omniUpKeyF = "";
      // 直连文本渠道（MiniMax 官方 / 1a2 聚合）：Key 读站点设置（全站共享），不进密钥池、不查会员绑定；
      // 未配置时明确报错退款，绝不回退到其他渠道的 Key。
      var __mmxSiteKey = "";
      var __directLabel =
        textCfg.direct === "1a2" ? "1a2 聚合" : textCfg.direct === "lec" ? "lecapi" : "MiniMax 官方";
      if (__mmxTextF) {
        // lecapi 聊天渠道未单独配 Key 时回退复用视频渠道的站点密钥（同一 lecapi 站点）
        __mmxSiteKey = String(
          textCfg.direct === "lec"
            ? readSetting2("LEC_CHAT_KEY") || readSetting2("LEC_VIDEO_KEY")
            : textCfg.direct === "1a2"
              ? readSetting2("NEWAPI_TEXT_KEY")
              : readSetting2("MINIMAX_API_KEY")
        ).trim();
        if (!__mmxSiteKey) {
          refund();
          return ev.json(503, {
            type: "error",
            error: {
              type: "channel_not_configured",
              message: __directLabel + "渠道密钥未配置，请联系管理员在站点设置中填写",
              fingerprint: "channel_not_configured",
            },
            message: __directLabel + "渠道密钥未配置，请联系管理员在站点设置中填写",
            fingerprint: "channel_not_configured",
          });
        }
      }
      // 全能渠道语言模型：Key 渠道隔离——只认名下 upstream_base=omni 的绑定；名下没有则从空闲池认领一把；
      // 一把都没有就明确报错退款（与全能生图 omniMemberKey 同口径，2026-11-15）
      if (__omniTextF) {
        try {
          var __oAsF =
            $app.findRecordsByFilter(
              "rh_key_pool",
              "assigned_to={:u} && status={:s}",
              "-assigned_at",
              50,
              0,
              { u: String(uid || ""), s: "assigned" },
            ) || [];
          for (var __oaiF = 0; __oaiF < __oAsF.length; __oaiF++) {
            var __obpF = "";
            try {
              __obpF = String(__oAsF[__oaiF].get("upstream_base") || "");
            } catch (_) {}
            if (__obpF !== "omni") continue;
            __omniUpKeyF = String(__oAsF[__oaiF].get("key_value") || "");
            if (__omniUpKeyF) break;
          }
        } catch (_) {}
        // 2026-11-19 新规则：废除全能文本链路的自动认领；无绑定直接走下方「未绑定」明确报错。
        if (false && !__omniUpKeyF) {
          try {
            var __oFrF =
              $app.findRecordsByFilter("rh_key_pool", "status={:s}", "created", 50, 0, {
                s: "free",
              }) || [];
            for (var __ofiF = 0; __ofiF < __oFrF.length; __ofiF++) {
              var __ofbF = "";
              try {
                __ofbF = String(__oFrF[__ofiF].get("upstream_base") || "");
              } catch (_) {}
              if (__ofbF !== "omni") continue;
              try {
                var __ofuF = String(uid || "");
                try {
                  var __ofdF = $app.findRecordById("douya_users", String(uid || ""));
                  if (__ofdF) __ofuF = String(__ofdF.get("username") || __ofuF);
                } catch (_) {}
                __oFrF[__ofiF].set("status", "assigned");
                __oFrF[__ofiF].set("assigned_to", String(uid || ""));
                __oFrF[__ofiF].set("assigned_user", __ofuF);
                __oFrF[__ofiF].set("assigned_at", new Date().toISOString());
                $app.save(__oFrF[__ofiF]);
              } catch (_) {}
              __omniUpKeyF = String(__oFrF[__ofiF].get("key_value") || "");
              if (__omniUpKeyF) break;
            }
          } catch (_) {}
        }
        if (!__omniUpKeyF) {
          refund();
          return ev.json(503, {
            type: "error",
            error: {
              type: "no_bound_upstream_key",
              message: "该账号未绑定全能渠道上游 Key，请联系管理员绑定后重试",
              fingerprint: "no_bound_omni_text_key",
            },
            message: "该账号未绑定全能渠道上游 Key，请联系管理员绑定后重试",
            fingerprint: "no_bound_omni_text_key",
          });
        }
      }
      var __claimOk = false; // 本轮是否刚从空闲池领到键（守卫判定用）
      // 名下一把通道都没有时（如老账号），先自动从空闲池领一把
      try {
        var __uidT0 = String(uid || "");
        if (__uidT0 && !__omniTextF) {
          var __ownedT0 =
            $app.findRecordsByFilter(
              "rh_key_pool",
              "assigned_to={:u} && status={:s}",
              "assigned_at",
              1,
              0,
              { u: __uidT0, s: "assigned" },
            ) || [];
          // 2026-11-19 新规则：废除「老账号首次调用自动领一把」；无绑定走下方明确报错。
          if (false && !__ownedT0.length) {
            var __freeT0 =
              $app.findRecordsByFilter("rh_key_pool", "status={:s}", "created", 1, 0, {
                s: "free",
              }) || [];
            if (__freeT0.length) {
              var __prT0 = __freeT0[0];
              var __unameT0 = __uidT0;
              try {
                var __duT0 = $app.findRecordById("douya_users", __uidT0);
                if (__duT0) __unameT0 = String(__duT0.get("username") || __uidT0);
              } catch (_) {}
              __prT0.set("status", "assigned");
              __prT0.set("assigned_to", __uidT0);
              __prT0.set("assigned_user", __unameT0);
              __prT0.set("assigned_at", new Date().toISOString());
              try {
                __prT0.set("remark", "首次调用自动领取");
                __prT0.set("note", "首次调用自动领取");
              } catch (_) {}
              $app.save(__prT0);
              __claimOk = true;
            }
          }
        }
      } catch (__eTP) {}
      var upUrlT =
        readSetting2("DOUYAAI_TEXT_UPSTREAM_URL") ||
        "https://llm.runninghub.cn/v1/chat/completions";
      // 全能渠道语言模型固定走全能网关（可用站点设置覆盖，默认官方地址）
      if (__omniTextF)
        upUrlT =
          readSetting2("DOUYAAI_OMNI_TEXT_UPSTREAM_URL") ||
          "https://yf.token6688.com/v1/chat/completions";
      // MiniMax 官方直连固定走国内官方站（可用站点设置覆盖）
      if (__mmxTextF && textCfg.direct === "lec")
        upUrlT =
          readSetting2("LEC_CHAT_UPSTREAM_URL") ||
          "https://api.lecapi.net/v1/chat/completions";
      else if (__mmxTextF && textCfg.direct === "1a2")
        upUrlT =
          readSetting2("NEWAPI_TEXT_UPSTREAM_URL") ||
          "https://1a2.cn/v1/chat/completions";
      else if (__mmxTextF)
        upUrlT =
          readSetting2("MINIMAX_CHAT_UPSTREAM_URL") ||
          "https://api.minimaxi.com/v1/chat/completions";
      // 兜底单钥已废除：名下无绑定且池无空闲时直接退款并明确报错。
      // 修复：此处不能再查 upKeyT（键要到下方租约选择段才真正取出，旧写法会恒真误报 503），改为按「名下是否已有绑定键 / 本轮领取是否成功」判定。
      var __noBoundT = (typeof __ownedT0 === "undefined" || !__ownedT0.length) && !__claimOk;
      if (__noBoundT && !__omniTextF && !__mmxTextF) {
        refund();
        return ev.json(503, {
          type: "error",
          error: {
            type: "key_pool_exhausted",
            message:
              __balReleaseHint(uid) ||
              "该账号未绑定上游 Key，且 Key 池暂无空闲 Key，请联系管理员绑定后重试",
            fingerprint: "no_bound_upstream_key",
          },
          message:
            __balReleaseHint(uid) ||
            "该账号未绑定上游 Key，且 Key 池暂无空闲 Key，请联系管理员绑定后重试",
          fingerprint: "no_bound_upstream_key",
        });
      }
      var oaiMessages = [];
      try {
        if (body.system) oaiMessages.push({ role: "system", content: String(body.system) });
        var ms = Array.isArray(body.messages) ? body.messages : [];
        for (var mi = 0; mi < ms.length; mi++) {
          var mm = ms[mi] || {};
          var role = String(mm.role || "user");
          var content = "";
          if (typeof mm.content === "string") content = mm.content;
          else if (Array.isArray(mm.content)) {
            var parts = [];
            for (var pi = 0; pi < mm.content.length; pi++) {
              var p0 = mm.content[pi];
              if (typeof p0 === "string") parts.push(p0);
              else if (p0 && p0.type === "text") parts.push(String(p0.text || ""));
              else if (p0 && p0.text) parts.push(String(p0.text));
            }
            content = parts.join("\n");
          } else content = String(mm.text || prompt || "");
          oaiMessages.push({ role: role, content: content });
        }
      } catch (_) {
        oaiMessages = [{ role: "user", content: prompt }];
      }
      if (!oaiMessages.length) oaiMessages = [{ role: "user", content: prompt }];
      var tPayload = {
        model: textCfg.upstream,
        messages: oaiMessages,
        max_tokens: Math.min(Number(body.max_tokens) || textCfg.max, textCfg.max),
      };
      if (body.temperature !== undefined && body.temperature !== null && body.temperature !== "")
        tPayload.temperature = Number(body.temperature);
      // 全能网关内部强制流式取回：最后一个含 usage 的块携带实付 cost_rmb（非流式响应不带实付费用）
      if (__omniTextF) tPayload.stream = true;
      // 全能网关多通道弹性计价：默认锁定「价格优先」策略（永远优先走最便宜渠道，渠道故障自动降级下一渠道、不中断）；
      // 可在设置里改 DOUYAAI_OMNI_TEXT_STRATEGY 换策略（balanced 智能 / cost_first 价格 / reliability_first 稳定 / latency_first 速度 / quality_first 质量）
      if (__omniTextF)
        tPayload.strategy = readSetting2("DOUYAAI_OMNI_TEXT_STRATEGY") || "cost_first";
      var __msgLeaseStore = $app.store(),
        __msgLeaseKey = "",
        __msgLeaseHeld = false;
      // 并发限制已全部交给本地 App 执行：服务端不再排队、不再设每 Key 上限。
      // 名下所有通道（含管理员手动绑定）只做一次负载均衡，选在途数最少的一把。
      var __msgPool = [];
      // 全能渠道直接用隔离 Key，不参与缺省通道租约池（防把 RH 渠道 Key 覆盖上去）；官方直连同理用站点 Key
      if (__omniTextF) upKeyT = __omniUpKeyF;
      else if (__mmxTextF) upKeyT = __mmxSiteKey;
      try {
        __msgPool = __omniTextF || __mmxTextF
          ? []
          : $app.findRecordsByFilter(
            "rh_key_pool",
            "assigned_to={:u} && status={:s}",
            "assigned_at",
            200,
            0,
            { u: uid, s: "assigned" },
          ) || [];
      } catch (_) {
        __msgPool = [];
      }
      // 任务映射：按绑定顺序填满第一把（同步在跑 5 个）再溢出第二把；全部达到 5 个时退化选最少的一把放行。
      var __msgSoftCap = 5;
      var __msgBestRec = null,
        __msgBestCount = 0;
      var __msgFbRec = null,
        __msgFbCount = 1e12;
      for (var __mki = 0; __mki < __msgPool.length; __mki++) {
        var __mkid = String(
          __msgPool[__mki].id || (__msgPool[__mki].get && __msgPool[__mki].get("id")) || "",
        );
        if (!__mkid || !String(__msgPool[__mki].get("key_value") || "")) continue;
        var __mck = "rh_upstream_inflight:" + __mkid,
          __mc = 0;
        try {
          __mc = Number(__msgLeaseStore.has(__mck) ? __msgLeaseStore.get(__mck) : 0) || 0;
        } catch (_) {
          __mc = 0;
        }
        if (__mc < __msgSoftCap && !__msgBestRec) {
          __msgBestRec = __msgPool[__mki];
          __msgBestCount = __mc;
        }
        if (__mc < __msgFbCount) {
          __msgFbCount = __mc;
          __msgFbRec = __msgPool[__mki];
        }
      }
      if (!__msgBestRec && __msgFbRec) {
        __msgBestRec = __msgFbRec;
        __msgBestCount = __msgFbCount;
      }
      if (__msgBestRec) {
        var __bestId = String(__msgBestRec.id || "");
        var __bestCk = "rh_upstream_inflight:" + __bestId;
        __msgLeaseStore.set(__bestCk, __msgBestCount + 1);
        __msgLeaseKey = __bestCk;
        upKeyT = String(__msgBestRec.get("key_value") || "");
        __msgLeaseHeld = true;
      }
      if (!__msgLeaseHeld && !__omniTextF && !__mmxTextF) {
        refund("文本上游无可用 Key");
        return ev.json(503, {
          type: "error",
          error: {
            type: "key_pool_exhausted",
            message: __balReleaseHint(uid) || "Key 已发完，请联系管理员",
            fingerprint: "key_pool_exhausted",
          },
          message: __balReleaseHint(uid) || "Key 已发完，请联系管理员",
          fingerprint: "key_pool_exhausted",
        });
      }
      var tr = null;
      try {
        tr = $http.send({
          url: upUrlT,
          method: "POST",
          headers: { Authorization: "Bearer " + upKeyT, "Content-Type": "application/json" },
          body: JSON.stringify(tPayload),
          timeout: 600,
        });
      } finally {
        if (__msgLeaseKey) {
          try {
            var __mlc =
              Number(__msgLeaseStore.has(__msgLeaseKey) ? __msgLeaseStore.get(__msgLeaseKey) : 0) ||
              0;
            __msgLeaseStore.set(__msgLeaseKey, Math.max(0, __mlc - 1));
          } catch (_) {}
          __msgLeaseKey = "";
          __msgLeaseHeld = false;
        }
      }
      var traw = tr && typeof tr.raw === "string" ? tr.raw : "";
      var tparsed = null;
      try {
        tparsed = JSON.parse(traw);
      } catch (_) {}
      // 全能渠道：非流式 JSON 解析失败时按 SSE 组包兜底（正常路径就是 SSE）
      var __omniSseF = null;
      if (__omniTextF && (!tparsed || !tparsed.choices)) __omniSseF = __parseOmniSse(traw);
      var __msgOkBody = __omniSseF ? __omniSseF.got : !!(tparsed && tparsed.choices);
      if (!tr || tr.statusCode < 200 || tr.statusCode >= 300 || !__msgOkBody) {
        refund();
        return ev.json(502, {
          type: "error",
          error: { type: "upstream_error", message: "文本上游调用失败: " + traw.substring(0, 200) },
          fingerprint: "text_upstream_http",
        });
      }
      var tcontent = "";
      try {
        if (__omniSseF) tcontent = __omniSseF.content;
        else tcontent = String(((tparsed.choices[0] || {}).message || {}).content || "");
      } catch (_) {
        tcontent = "";
      }
      while (true) {
        var tb = tcontent;
        tcontent = tcontent.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "");
        if (tcontent === tb) break;
      }
      tcontent = tcontent.trim();

      // 按真实 token 用量结算最终费用（文本模型）。
      // 全能渠道实付透传（2026-11-15，与全能生图同口径）：上游回传实付费用（cost_rmb）时一律 1:1 结算，
      // 站长设的千 token 单价只作预扣估算；未回传实付时退回按单价 × 真实 token 的常规结算。
      var __uu = (__omniSseF && __omniSseF.usage) || (tparsed && tparsed.usage) || {};
      var __omniRealF = 0;
      try {
        var __crF = Number(__uu.cost_rmb || __uu.cost_cny || 0) || 0;
        if (__omniTextF && __crF > 0) __omniRealF = Math.round(__crF * discount * 100) / 100;
      } catch (_) {}
      // 2026-11-24 站长拍板「所有模型按平台定价扣费」：结算取平台单价表 × 实际用量
      // （Omni 语言按上游实付透传条款废止，__omniRealF 仅保留作日志参考）。
      var finalMsgCost = holdCost;
      {
        try {
          var __inTok = Number(__uu.prompt_tokens || __uu.input_tokens || 0) || 0;
          var __outTok = Number(__uu.completion_tokens || __uu.output_tokens || 0) || 0;
          if ((__inTok > 0 || __outTok > 0) && textCfg) {
            finalMsgCost = Math.max(
              Number(textCfg.base) || 0.01,
              Math.round(__tokCost(textCfg, __inTok, __outTok) * discount * 100) / 100,
            );
          }
        } catch (_) {}
      }
      // 2026-11-24 站长拍板「扣多不退、扣少补扣」：实际用量低于预扣时差额不退，
      // 仅实际高于预扣时补扣（补差时原子扣款，余额不足有多少扣多少）。
      var __diffMsg = Math.round((finalMsgCost - holdCost) * 100) / 100;
      if (__diffMsg > 0) {
        // 补差
        try {
          var __extraActual = __diffMsg;
          $app.runInTransaction(function (txApp) {
            var txU2 = txApp.findFirstRecordByData("pocket_wallet_users", "user", uid);
            if (!txU2) {
              var wc2 = txApp.findCollectionByNameOrId("pocket_wallet_users");
              txU2 = new Record(wc2);
              txU2.set("user", uid);
              txU2.set("balance", 0);
              txApp.save(txU2);
            }
            var tb2 = Number(txU2.get("balance")) || 0;
            if (tb2 < __extraActual - 0.0000001) __extraActual = tb2;
            txU2.set("balance", Math.round((tb2 - __extraActual) * 100) / 100);
            txApp.save(txU2);
          });
          // 事务内重读密钥再调已用量，防并发丢计数（已删密钥抛异常需吞掉：钱包补差已先行完成，
          // 此处再抛会造成「钱包扣了、密钥用量没记」的半程状态）
          $app.runInTransaction(function (__txK) {
            var __kr = null;
            try {
              __kr = __txK.findRecordById("api_keys", String(keyRec.id || ""));
            } catch (_nf) {}
            if (!__kr) return;
            var __kq = Number(__kr.get("used_quota")) || 0;
            __kr.set("used_quota", Math.round((__kq + __extraActual) * 100) / 100);
            __txK.save(__kr);
            keyRec.set("used_quota", __kr.get("used_quota"));
          });
          if (__extraActual > 0) {
            var __tc2 = $app.findCollectionByNameOrId("transactions");
            var __tr2 = new Record(__tc2);
            __tr2.set("user", uid);
            __tr2.set("type", "consume");
            __tr2.set("amount", __extraActual);
            __tr2.set("model_slug", reqModel);
            __tr2.set("remark", __omniRealF > 0 ? "Omni语言模型按上游实付补扣差价" : "按实际用量补差");
            $app.save(__tr2);
          }
        } catch (_) {}
      }
      // 记账：把预扣那条流水更新为最终金额
      try {
        if (__msgTxn) {
          __msgTxn.set("amount", finalMsgCost);
          __msgTxn.set("remark", __omniRealF > 0 ? "Omni语言模型 /v1/messages 按上游实付结算" : "文本模型 /v1/messages 成功");
          $app.save(__msgTxn);
        }
      } catch (_) {}
      // 使用日志
      try {
        var __mkid = "";
        try {
          __mkid = String((keyRec && (keyRec.id || (keyRec.get && keyRec.get("id")))) || "");
        } catch (_) {}
        var __mkp = "";
        try {
          __mkp = String(
            (keyRec && keyRec.get && keyRec.get("key_prefix")) ||
              (keyRec && keyRec.key_prefix) ||
              "",
          );
        } catch (_) {}
        var __mlog = new Record($app.findCollectionByNameOrId("api_logs"));
        __mlog.set("user", uid);
        __mlog.set("key_id", __mkid);
        __mlog.set("key_prefix", __mkp);
        __mlog.set("model", reqModel);
        __mlog.set("cost", finalMsgCost);
        __mlog.set("job_status", "success");
        try {
          __mlog.set("prompt_preview", String(prompt || body.messages || "").substring(0, 200));
        } catch (_) {}
        $app.save(__mlog);
      } catch (_) {}
      var __retUsage = { input_tokens: 0, output_tokens: 0 };
      try {
        __retUsage = {
          input_tokens: Number(__uu.prompt_tokens || __uu.input_tokens || 0) || 0,
          output_tokens: Number(__uu.completion_tokens || __uu.output_tokens || 0) || 0,
        };
      } catch (_) {}
      return ev.json(200, {
        id: "msg_" + new Date().getTime(),
        type: "message",
        role: "assistant",
        model: reqModel,
        content: [{ type: "text", text: tcontent }],
        stop_reason: "end_turn",
        usage: __retUsage,
        billing: { cost: finalMsgCost, currency: "CNY", held: holdCost },
      });
    }

    // 6b) 图片模型：走媒体上游
    // 2026-10-28 站内瘦身：未知模型名不再隐默回落全能图片PRO（该模型已下架），
    // 未知一律 400，与 /v1/videos/generations 主入口口径一致。
    if (!CATALOG[reqModel]) {
      // 预扣发生在模型校验之前：未知模型必须原路退款，不能扣了钱报错
      refund();
      return ev.json(400, {
        error: { type: "model_not_found", message: "未知模型: " + reqModel + "（请参考 /v1/models 在线目录）" },
        message: "未知模型: " + reqModel + "（请参考 /v1/models 在线目录）",
      });
    }
    var cfg = CATALOG[reqModel];
    var modelSlug = reqModel;
    // 通道隔离：omni/二春 专属模型只能走主入口（本入口只支持 RH 渠道媒体上游），
    // 误投会提交到错误的网关，直接退款并给出正确指引。
    if (/^(omni|erchun)-/i.test(modelSlug)) {
      refund();
      return ev.json(400, {
        type: "error",
        error: {
          type: "invalid_request_error",
          message: "该模型是专属通道模型，请改用 /v1/videos/generations 或 /v1/images/generations 接口调用",
        },
        message: "该模型是专属通道模型，请改用 /v1/videos/generations 或 /v1/images/generations 接口调用",
      });
    }
    var __mediaBase2 = "";
    try {
      var __mb2 = $app.findFirstRecordByData(
        "site_settings",
        "key",
        "DOUYAAI_MEDIA_UPSTREAM_BASE_URL",
      );
      if (__mb2) __mediaBase2 = String(__mb2.get("value") || "");
    } catch (__e5) {}
    if (!__mediaBase2) {
      try {
        __mediaBase2 = $os.getenv("DOUYAAI_MEDIA_UPSTREAM_BASE_URL") || "";
      } catch (__e6) {}
    }
    var upstreamBase = String(__mediaBase2 || "https://www.runninghub.ai").replace(/\/+$/, "");
    var rhKey = "";
    var __msgRhKeyId = "";
    var __imgLeaseCk = "";
    function __releaseImgLease() {
      if (!__imgLeaseCk) return;
      try {
        var __lc = Number($app.store().has(__imgLeaseCk) ? $app.store().get(__imgLeaseCk) : 0) || 0;
        $app.store().set(__imgLeaseCk, Math.max(0, __lc - 1));
      } catch (_) {}
      __imgLeaseCk = "";
    }
    try {
      var __uidM = String(uid || "");
      if (__uidM) {
        var __mp =
          $app.findRecordsByFilter(
            "rh_key_pool",
            "assigned_to={:u} && status={:s}",
            "assigned_at",
            200,
            0,
            { u: __uidM, s: "assigned" },
          ) || [];
        // 2026-11-19 新规则：废除「老账号自动领一把」；无通道走下方「未绑定上游 Key」明确报错。
        if (false && !__mp.length) {
          var __freeM =
            $app.findRecordsByFilter("rh_key_pool", "status={:s}", "created", 1, 0, {
              s: "free",
            }) || [];
          if (__freeM.length) {
            var __prM = __freeM[0];
            var __unameM = __uidM;
            try {
              var __duM = $app.findRecordById("douya_users", __uidM);
              if (__duM) __unameM = String(__duM.get("username") || __uidM);
            } catch (_) {}
            __prM.set("status", "assigned");
            __prM.set("assigned_to", __uidM);
            __prM.set("assigned_user", __unameM);
            __prM.set("assigned_at", new Date().toISOString());
            try {
              __prM.set("remark", "首次调用自动领取");
              __prM.set("note", "首次调用自动领取");
            } catch (_) {}
            $app.save(__prM);
            __mp = [__prM];
          }
        }
        // 任务映射：按绑定顺序填满第一把（在跑 5 个）再溢出第二把；全部达到 5 个时退化选最少的一把。
        var __mStore = $app.store();
        var __mSoftCap = 5;
        var __mBestRec = null,
          __mBest = 0,
          __mBestId = "";
        var __mFbRec = null,
          __mFb = 1e12,
          __mFbId = "";
        for (var __miM = 0; __miM < __mp.length; __miM++) {
          var __midM = String(__mp[__miM].id || "");
          var __mkvM = String(__mp[__miM].get("key_value") || "");
          if (!__midM || !__mkvM) continue;
          var __mckM = "rh_upstream_inflight:" + __midM,
            __mcM = 0;
          try {
            __mcM = Number(__mStore.has(__mckM) ? __mStore.get(__mckM) : 0) || 0;
          } catch (_) {
            __mcM = 0;
          }
          if (__mcM < __mSoftCap && !__mBestRec) {
            __mBestRec = __mp[__miM];
            __mBest = __mcM;
            __mBestId = __midM;
          }
          if (__mcM < __mFb) {
            __mFb = __mcM;
            __mFbRec = __mp[__miM];
            __mFbId = __midM;
          }
        }
        if (!__mBestRec && __mFbRec) {
          __mBestRec = __mFbRec;
          __mBest = __mFb;
          __mBestId = __mFbId;
        }
        if (__mBestRec) {
          var __mck2M = "rh_upstream_inflight:" + __mBestId;
          __mStore.set(__mck2M, __mBest + 1);
          __imgLeaseCk = __mck2M;
          __msgRhKeyId = __mBestId;
          rhKey = String(__mBestRec.get("key_value") || "");
          try {
            var __mpinM = String(__mBestRec.get("upstream_base") || "");
            if (__mpinM && __mpinM !== "omni" && __mpinM !== "erchun") upstreamBase = __mpinM.replace(/\/+$/, "");
          } catch (_) {}
        }
      }
    } catch (__eMP) {}
    // 兜底单钥已废除：名下无绑定且池无空闲时直接退款并明确报错。
    if (!rhKey) {
      refund();
      return ev.json(503, {
        type: "error",
        error: {
          type: "key_pool_exhausted",
          message:
            __balReleaseHint(uid) ||
            "该账号未绑定上游 Key，且 Key 池暂无空闲 Key，请联系管理员绑定后重试",
          fingerprint: "no_bound_upstream_key",
        },
        message:
          __balReleaseHint(uid) ||
          "该账号未绑定上游 Key，且 Key 池暂无空闲 Key，请联系管理员绑定后重试",
        fingerprint: "no_bound_upstream_key",
      });
    }
    var payload = {
      appCode: "vibex",
      vibexAppId: $os.getenv("VIBEX_APP_ID") || "app-97b9c39d5cc44f92868206b9027e648c",
      prompt: prompt,
    };
    // 不同模型的默认参数 (Ultra 必须优先于 nano-banana 前缀匹配, 否则会被错误兜底到 1k)
    if (modelSlug === "nano-banana-pro-text-to-image-ultra-official-stable") {
      payload.resolution = "8k";
      payload.aspectRatio = "3:4";
    } else if (modelSlug === "nano-banana-pro-edit-ultra-official-stable") {
      payload.resolution = "8k";
    } else if (
      modelSlug === "nano-banana-pro" ||
      modelSlug === "nano-banana2" ||
      modelSlug === "nano-banana-pro-text-to-image-channel-low-price" ||
      modelSlug === "nano-banana2-text-to-image-channel-low-price" ||
      modelSlug === "nano-banana-pro-edit-channel-low-price" ||
      modelSlug === "nano-banana2-gemini31flash-image-to-image-channel-low-price"
    ) {
      payload.resolution = "1k";
      payload.aspectRatio = "3:4";
    } else if (modelSlug === "gpt-image-2") {
      payload.resolution = "2k";
      payload.quality = "medium";
      payload.aspectRatio = "3:4";
    } else if (modelSlug === "gpt-image-2-image-to-image-official-stable") {
      payload.resolution = "2k";
      payload.quality = "medium";
    } else if (
      modelSlug === "gpt-image-2-0-text-to-image-channel-low-price" ||
      modelSlug === "gpt-image-2-text-to-image-channel-low-price"
    ) {
      payload.resolution = "2k";
      payload.aspectRatio = "3:4";
    } else if (modelSlug === "gpt-image-2-0-edit-channel-low-price") {
      payload.resolution = "2k";
    } else if (modelSlug === "grok-image-text-to-image-channel-low-price") {
      payload.model = "g-4.2";
    } else if (
      modelSlug === "bytedance-jimeng-4-6-text-to-image" ||
      modelSlug === "bytedance-jimeng-4-6-image-to-image"
    ) {
      payload.scale = 50;
    } else if (modelSlug === "wan-2-5-preview-text-to-image") {
      payload.size = "1280*1280";
    } else if (
      modelSlug === "seedream-v4-text-to-image" ||
      modelSlug === "seedream-v4-5-text-to-image"
    ) {
      payload.width = 2048;
      payload.height = 2048;
      payload.maxImages = 1;
    }
    // 用户 body 参数覆盖默认 (跳过 Anthropic 专有字段和空值)
    try {
      var SKIP = {
        model: 1,
        messages: 1,
        max_tokens: 1,
        stream: 1,
        system: 1,
        temperature: 1,
        top_p: 1,
        top_k: 1,
        stop_sequences: 1,
        metadata: 1,
      };
      for (var bk in body) {
        if (SKIP[bk]) continue;
        if (!Object.prototype.hasOwnProperty.call(body, bk)) continue;
        var bv = body[bk];
        if (bv === undefined || bv === null || bv === "" || bv === "empty") continue;
        payload[bk] = bv;
      }
    } catch (_) {}
    // G2 官方图生图只接受 aspectRatio。兼容常见客户端字段，但显式比例始终优先，
    // 并删除无效别名，避免上游忽略比例后按参考图竖向构图。
    if (modelSlug === "gpt-image-2-image-to-image-official-stable") {
      var __msgRatio = payload.aspectRatio;
      if (
        __msgRatio === undefined ||
        __msgRatio === null ||
        __msgRatio === "" ||
        __msgRatio === "empty"
      )
        __msgRatio = payload.aspect_ratio;
      if (
        (__msgRatio === undefined ||
          __msgRatio === null ||
          __msgRatio === "" ||
          __msgRatio === "empty") &&
        payload.size
      ) {
        var __msgSize = String(payload.size).toLowerCase().replace("*", "x");
        if (__msgSize === "1792x1024" || __msgSize === "1920x1080" || __msgSize === "1536x864")
          __msgRatio = "16:9";
        else if (__msgSize === "1024x1792" || __msgSize === "1080x1920" || __msgSize === "864x1536")
          __msgRatio = "9:16";
        else if (__msgSize === "1024x1024") __msgRatio = "1:1";
        else if (__msgSize === "1536x1024") __msgRatio = "3:2";
        else if (__msgSize === "1024x1536") __msgRatio = "2:3";
      }
      if (
        (__msgRatio === undefined ||
          __msgRatio === null ||
          __msgRatio === "" ||
          __msgRatio === "empty") &&
        payload.width &&
        payload.height
      ) {
        var __msgW = Number(payload.width),
          __msgH = Number(payload.height);
        if (__msgW > 0 && __msgH > 0) {
          if (__msgW === __msgH) __msgRatio = "1:1";
          else if (__msgW > __msgH) __msgRatio = "16:9";
          else __msgRatio = "9:16";
        }
      }
      if (
        __msgRatio !== undefined &&
        __msgRatio !== null &&
        __msgRatio !== "" &&
        __msgRatio !== "empty"
      )
        payload.aspectRatio = String(__msgRatio);
      delete payload.aspect_ratio;
      delete payload.size;
      delete payload.width;
      delete payload.height;
    }
    var ep = String(cfg.ep);
    if (ep.charAt(0) !== "/") ep = "/openapi/v2/" + ep.replace(/^\/?openapi\/v2\//, "");
    var t0 = new Date().getTime();
    // Grok / 低价渠道经常 502 "Model is currently busy"，同步直连不重试就直接退款失败。
    // 最多重试 3 次 (首次+2次), 间隔 2s/4s, 仅对 busy/429/502/503/504 重试, 其它错误立即返回。
    var sr = null,
      raw = "",
      parsed = null,
      submitErr = "",
      submitFp = "upstream_http";
    var SUBMIT_URL = upstreamBase + ep;
    var SUBMIT_HEADERS = { Authorization: "Bearer " + rhKey, "Content-Type": "application/json" };
    var SUBMIT_BODY = JSON.stringify(payload);
    function isBusyErr(statusCode, p) {
      if (statusCode === 429 || statusCode === 502 || statusCode === 503 || statusCode === 504)
        return true;
      if (p) {
        var msg = String(
          p.errorMsg || p.errorMessage || p.msg || p.message || p.errorCode || "",
        ).toLowerCase();
        if (
          msg.indexOf("busy") >= 0 ||
          msg.indexOf("rate limit") >= 0 ||
          msg.indexOf("try again later") >= 0 ||
          msg.indexOf("timeout") >= 0 ||
          msg.indexOf("temporarily") >= 0
        )
          return true;
      }
      return false;
    }
    try {
    for (var attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) {
        var waitMs = attempt === 1 ? 2000 : 4000;
        sleep(waitMs);
      }
      sr = $http.send({
        url: SUBMIT_URL,
        method: "POST",
        headers: SUBMIT_HEADERS,
        body: SUBMIT_BODY,
        timeout: 60,
      });
      raw = sr && typeof sr.raw === "string" ? sr.raw : "";
      parsed = null;
      try {
        parsed = JSON.parse(raw);
      } catch (_) {}
      var sc = (sr && sr.statusCode) || 0;
      if (sc >= 200 && sc < 300 && parsed && !parsed.errorCode && !parsed.errorMsg) {
        submitErr = "";
        break;
      }
      if (sc >= 400 && sc < 500 && sc !== 429) {
        submitErr = String(
          (parsed && (parsed.errorMsg || parsed.errorMessage || parsed.msg)) ||
            raw.substring(0, 200),
        );
        submitFp = "upstream_http_" + sc;
        break;
      }
      if (!isBusyErr(sc, parsed)) {
        submitErr = String(
          (parsed && (parsed.errorMsg || parsed.errorMessage || parsed.msg)) ||
            raw.substring(0, 200),
        );
        submitFp = "upstream_http";
        break;
      }
      submitErr = String(
        (parsed && (parsed.errorMsg || parsed.errorMessage)) || "模型繁忙, 请稍后再试",
      );
      submitFp = "model_busy";
    }

    if (!sr || sr.statusCode < 200 || sr.statusCode >= 300 || !parsed) {
      refund();
      return ev.json(502, {
        type: "error",
        error: {
          type: "upstream_error",
          message: submitErr || "上游调用失败: " + raw.substring(0, 200),
        },
        fingerprint: submitFp,
      });
    }
    if (parsed.errorCode || parsed.errorMsg) {
      refund();
      var em = String(
        parsed.errorMsg || parsed.errorMessage || parsed.errorCode || submitErr || "上游失败",
      );
      return ev.json(502, {
        type: "error",
        error: { type: "upstream_error", message: em },
        fingerprint: em.substring(0, 80),
      });
    }
    var rhTaskId = String(parsed.taskId || "");
    if (!rhTaskId) {
      // 同步模型可能直接返回 results
      var outs0 = parsed.results || parsed.data || [];
      if (!outs0.length) {
        refund();
        return ev.json(502, {
          type: "error",
          error: { type: "upstream_error", message: "上游未返回 taskId" },
          fingerprint: "no_task_id",
        });
      }
    }

    // 7) 轮询结果 (最多 90 秒)
    var imgUrl = "";
    var finalCost = minCost;
    var deadline = new Date().getTime() + 90000;
    while (new Date().getTime() < deadline) {
      var qr = $http.send({
        url: upstreamBase + "/openapi/v2/query",
        method: "POST",
        headers: { Authorization: "Bearer " + rhKey, "Content-Type": "application/json" },
        body: JSON.stringify({ taskId: rhTaskId }),
        timeout: 30,
      });
      var qraw = qr && typeof qr.raw === "string" ? qr.raw : "";
      var qj = null;
      try {
        qj = JSON.parse(qraw);
      } catch (_) {}
      if (qj) {
        var st = String(qj.status || "RUNNING").toUpperCase();
        if (st === "SUCCESS") {
          var res = qj.results || [];
          for (var ri = 0; ri < res.length; ri++) {
            var u = (res[ri] && (res[ri].url || res[ri].fileUrl)) || "";
            if (u) {
              imgUrl = String(u);
              break;
            }
          }
          // 基准价 = 平台一口价（管理员定价锁定）。2026-11-25 新规：拿到上游实付
          // （thirdPartyConsumeMoney/consumeMoney）时按 clamp 规则核算——
          // 实付 U > 平台价 P → 按 1.5×U 收（补扣）；P > 2×U → 按 2×U 收（退差）；
          // U 未回传则不动账。差额在下方「结算差额」段双向处理。
          var __uMsg = 0;
          if (qj.usage && Number(qj.usage.thirdPartyConsumeMoney) > 0)
            __uMsg = Number(qj.usage.thirdPartyConsumeMoney);
          else if (qj.usage && Number(qj.usage.consumeMoney) > 0)
            __uMsg = Number(qj.usage.consumeMoney);
          if (__msgImgFixed > 0) {
            finalCost = Math.round(__msgImgFixed * discount * 100) / 100;
          }
          var __uMsgR = Math.round(__uMsg * 1000) / 1000;
          if (__uMsgR > 0) {
            if (__uMsgR > finalCost) finalCost = Math.round(__uMsgR * 150) / 100;
            else if (finalCost > __uMsgR * 2) finalCost = Math.round(__uMsgR * 200) / 100;
          }
          break;
        }
        if (st === "FAILED" || st === "CANCEL") {
          refund();
          var fem = String(qj.errorMessage || "生成失败");
          return ev.json(502, {
            type: "error",
            error: { type: "upstream_error", message: fem },
            fingerprint: fem.substring(0, 80),
          });
        }
      }
      try {
        sleep(2000);
      } catch (_) {}
    }

    if (!imgUrl) {
      // 轮询窗口内没出图 ≠ 上游失败：任务大概率仍在出片（上游也会扣费）。
      // 不退款，登记待结算交给后台对账：出片→按实际费用结算补扣；失败→对账退款。
      var __pendOk = false;
      try {
        if (rhTaskId) {
          var __pcolT = null;
          try {
            __pcolT = $app.findCollectionByNameOrId("video_pending_jobs");
          } catch (_pt0) {
            __pcolT = null;
          }
          if (__pcolT) {
            var __pExistT = null;
            try {
              __pExistT = $app.findFirstRecordByData("video_pending_jobs", "rh_task_id", String(rhTaskId));
            } catch (_) {
              __pExistT = null;
            }
            if (!__pExistT) {
              var __prT = new Record(__pcolT);
              __prT.set("rh_task_id", String(rhTaskId));
              __prT.set("user", uid);
              __prT.set("key_id", String((keyRec && keyRec.id) || ""));
              __prT.set("key_prefix", String((keyRec && keyRec.get("key_prefix")) || ""));
              __prT.set("model", modelSlug);
              __prT.set("rh_key_id", String(__msgRhKeyId || ""));
              __prT.set("status", "pending");
              __prT.set("min_cost", minCost);
              __prT.set("discount", discount);
              __prT.set("duration", 0);
              __prT.set("media_kind", "image");
              __prT.set("billing_unit", "call");
              __prT.set("prompt_preview", String(prompt || "").substring(0, 200));
              __prT.set("retry_count", 0);
              $app.save(__prT);
            }
            __pendOk = true;
            try {
              if (__msgTxn) {
                __msgTxn.set("remark", "图片生成中，出结果后自动结算");
                __msgTxn.set("job_id", String(rhTaskId));
                $app.save(__msgTxn);
              }
            } catch (_) {}
          }
        }
      } catch (_) {}
      if (!__pendOk) refund(); // 连任务号都没拿到，上游没有东西可扣，才退款
      return ev.json(504, {
        type: "error",
        error: {
          type: "timeout_error",
          message: __pendOk
            ? "生成未在窗口内完成，任务仍在进行，出结果后自动结算；可稍后用 /v1/tasks/" + String(rhTaskId) + " 查询"
            : "生成超时",
        },
        fingerprint: "timeout",
        task_id: String(rhTaskId || ""),
      });
    }

    // 8) 结算差额（diff>0 补差扣款，diff<0 退差加款）
    var diff = Math.round((finalCost - minCost) * 100) / 100;
    try {
      if (diff > 0.0001) {
        var u3 = ensureUser(uid);
        var b3 = Number(u3.get("balance")) || 0;
        // 2026-11-20 站长拍板「有多少扣多少」：补差不因余额不足而整笔跳过，
        // 事务内重读余额扣到 0 封顶，欠差如实进流水备注（与生图/语言模型两处同口径）。
        var __wb3 = b3;
        var __wd3 = Math.min(diff, b3);
        if (__wd3 > 0.0001) {
          $app.runInTransaction(function (__txW) {
            var __wu = __txW.findFirstRecordByData("pocket_wallet_users", "user", uid);
            if (!__wu) {
              var __wc = __txW.findCollectionByNameOrId("pocket_wallet_users");
              __wu = new Record(__wc);
              __wu.set("user", uid);
              __wu.set("balance", 0);
              __txW.save(__wu);
            }
            __wb3 = Number(__wu.get("balance")) || 0;
            __wd3 = Math.min(diff, __wb3);
            __wu.set("balance", Math.round((__wb3 - __wd3) * 100) / 100);
            __txW.save(__wu);
          });
        }
        var __balAfter3 = Math.round((__wb3 - __wd3) * 100) / 100;
        var __short3 = Math.round((diff - __wd3) * 100) / 100;
        if (__wd3 > 0.0001) {
          var __dt = new Record($app.findCollectionByNameOrId("transactions"));
          __dt.set("user", uid);
          __dt.set("type", "consume");
          __dt.set("amount", __wd3);
          __dt.set("model_slug", modelSlug);
          __dt.set("remark", __short3 > 0.0001 ? "按上游实际扣费补差（余额有多少扣多少，欠差¥" + __short3.toFixed(2) + "）" : "按上游实际扣费补差");
          $app.save(__dt);
        }
        if (b3 < diff) {
          // 退回标记带上归属（原用户名 + 退回时余额），供之后无 Key 请求识别「余额不足退回」场景
          var __relU3 = String(uid);
          try {
            var __relD3 = $app.findRecordById("douya_users", String(uid));
            if (__relD3) __relU3 = String(__relD3.get("username") || __relD3.get("email") || uid);
          } catch (_) {}
          var __relMark3 = "余额不足自动退回｜原" + __relU3 + "｜余额" + __balAfter3.toFixed(2) + (__short3 > 0.0001 ? "｜欠差¥" + __short3.toFixed(2) : "");
          // 补差也余额不足：名下空闲通道全部退回（含手动绑定），在途通道跳过
          try {
            var __frozenDAll =
              $app.findRecordsByFilter(
                "rh_key_pool",
                "assigned_to={:u} && status={:s}",
                "assigned_at",
                200,
                0,
                { u: String(uid), s: "assigned" },
              ) || [];
            var __freezeStoreD = $app.store();
            // 2026-11-19 新规则：补差时账户还有余额就不退回通道（防上游回退退款后「有余额没 Key」卡死）。
            for (var __fiD = 0; __fiD < __frozenDAll.length && __balAfter3 < 0.01; __fiD++) {
              var __frkD = "rh_upstream_inflight:" + String(__frozenDAll[__fiD].id || "");
              var __infD = 0;
              try {
                __infD = Number(__freezeStoreD.has(__frkD) ? __freezeStoreD.get(__frkD) : 0) || 0;
              } catch (_) {
                __infD = 0;
              }
              if (__infD > 0) continue;
              __frozenDAll[__fiD].set("status", "free");
              try {
                __frozenDAll[__fiD].set("assigned_to", "");
                __frozenDAll[__fiD].set("assigned_user", "");
                __frozenDAll[__fiD].set("assigned_at", "");
                __frozenDAll[__fiD].set("api_key_id", "");
              } catch (_) {}
              try {
                __frozenDAll[__fiD].set("remark", __relMark3);
                __frozenDAll[__fiD].set("note", __relMark3);
              } catch (_) {}
              $app.save(__frozenDAll[__fiD]);
            }
          } catch (_) {}
        }
      }
      // 2026-11-25 新规：diff<0（新规结算价低于预扣）退差，原因「平台优惠活动退费」；
      // diff>0 补扣（上方分支）。预扣流水保持原金额，差额单独记账，
      // 确保账本净额与实际余额变化一致。
      else if (diff < -0.0001) {
        var __rb5 = Math.round(-diff * 100) / 100;
        $app.runInTransaction(function (__txR5) {
          var __ru5 = __txR5.findFirstRecordByData("pocket_wallet_users", "user", uid);
          if (__ru5) {
            __ru5.set("balance", Math.round(((Number(__ru5.get("balance")) || 0) + __rb5) * 100) / 100);
            __txR5.save(__ru5);
          }
        });
        var __rt5 = new Record($app.findCollectionByNameOrId("transactions"));
        __rt5.set("user", uid);
        __rt5.set("type", "refund");
        __rt5.set("amount", __rb5);
        __rt5.set("model_slug", modelSlug);
        __rt5.set("remark", "平台优惠活动退费");
        $app.save(__rt5);
      }
      try {
        if (__msgTxn) {
          __msgTxn.set("result_url", imgUrl);
          __msgTxn.set("remark", "图片模型 /v1/messages 成功");
          $app.save(__msgTxn);
        }
      } catch (_) {}
    } catch (_) {}

    // 9) 规范化 URL
    var idx = imgUrl.indexOf("myqcloud.com/");
    if (idx >= 0)
      imgUrl = "https://rh-images.xiaoyaoyou.com/" + imgUrl.substring(idx + "myqcloud.com/".length);

    // 10) 写日志
    try {
      var lcol = $app.findCollectionByNameOrId("api_logs");
      var lr = new Record(lcol);
      lr.set("user", uid);
      lr.set("key_id", String(keyRec.id || "").substring(0, 40));
      lr.set("key_prefix", String(keyRec.get("key_prefix") || "").substring(0, 40));
      lr.set("model", modelSlug);
      lr.set("cost", finalCost);
      lr.set("job_status", "success");
      lr.set("result_url", imgUrl.substring(0, 2048));
      $app.save(lr);
    } catch (_) {}

    // 11) 返回 Anthropic Messages 格式
    var stopReason = "end_turn";
    if (body.stream) {
      // SSE streaming 简单实现: 直接返回 event: message_stop 之类, 先只做一次性返回
      ev.response.header().set("content-type", "text/event-stream");
      var sse =
        "event: message_start\ndata: " +
        JSON.stringify({
          type: "message_start",
          message: {
            id: "msg_douya_" + $security.randomStringWithAlphabet(24, "abcdef0123456789"),
            type: "message",
            role: "assistant",
            model: modelSlug,
            content: [],
            stop_reason: null,
            usage: { input_tokens: 1, output_tokens: 1 },
          },
        }) +
        "\n\n";
      sse +=
        "event: content_block_start\ndata: " +
        JSON.stringify({
          type: "content_block_start",
          index: 0,
          content_block: { type: "image", source: { type: "url", url: imgUrl } },
        }) +
        "\n\n";
      sse +=
        "event: content_block_stop\ndata: " +
        JSON.stringify({ type: "content_block_stop", index: 0 }) +
        "\n\n";
      sse +=
        "event: message_delta\ndata: " +
        JSON.stringify({
          type: "message_delta",
          delta: { stop_reason: stopReason },
          usage: { output_tokens: 1 },
        }) +
        "\n\n";
      sse += "event: message_stop\ndata: " + JSON.stringify({ type: "message_stop" }) + "\n\n";
      ev.string(200, sse);
      return;
    }
    return ev.json(200, {
      id: "msg_douya_" + $security.randomStringWithAlphabet(24, "abcdef0123456789"),
      type: "message",
      role: "assistant",
      model: modelSlug,
      content: [{ type: "image", source: { type: "url", url: imgUrl } }],
      stop_reason: stopReason,
      stop_sequence: null,
      usage: { input_tokens: 1, output_tokens: 1 },
    });
    } finally {
      __releaseImgLease();
    }
  } catch (err) {
    var m = String((err && err.message) || err);
    return ev.json(500, {
      type: "error",
      error: { type: "server_error", message: m.substring(0, 200) },
      fingerprint: m.substring(0, 80),
    });
  }
});
