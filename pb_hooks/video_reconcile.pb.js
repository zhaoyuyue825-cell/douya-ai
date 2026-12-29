/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/video_reconcile.pb.js
// 视频长任务漏计费兜底：
//   视频在上游可能跑 5~15 分钟，超过同步等待上限后，主链路不再退款，
//   而是把任务记到 video_pending_jobs；本文件提供对账接口 POST /api/admin/video-reconcile/run
//   （管理密码保护），由系统级定时任务每 5 分钟调用一次。对账成功就补扣费 + 补日志 + 补流水，
//   失败才退款，彻底杜绝「上游出片了但豆芽没扣费」。
// Goja: 每个回调完全自包含，不引用顶层 helper。这里不用 cronAdd（热重载会叠加注册）。

onBootstrap(function (e) {
  e.next();
  try {
    var col = null;
    try {
      col = $app.findCollectionByNameOrId("video_pending_jobs");
    } catch (_) {
      col = null;
    }
    function hasField(c, name) {
      try {
        return !!c.fields.getByName(name);
      } catch (_) {}
      try {
        for (var i = 0; i < c.fields.length; i++) {
          if (String(c.fields[i].name) === String(name)) return true;
        }
      } catch (_) {}
      return false;
    }
    if (!col) {
      col = new Collection({
        type: "base",
        name: "video_pending_jobs",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "rh_task_id", type: "text", required: true, max: 160 },
          { name: "user", type: "text", max: 80 },
          { name: "key_id", type: "text", max: 80 },
          { name: "key_prefix", type: "text", max: 40 },
          { name: "model", type: "text", max: 160 },
          { name: "rh_key_id", type: "text", max: 80 },
          { name: "status", type: "text", max: 16 },
          { name: "min_cost", type: "number" },
          { name: "discount", type: "number" },
          { name: "duration", type: "number" },
          { name: "media_kind", type: "text", max: 16 },
          { name: "billing_unit", type: "text", max: 16 },
          { name: "prompt_preview", type: "text", max: 200 },
          { name: "result_url", type: "text", max: 2048 },
          { name: "final_cost", type: "number" },
          { name: "upstream_cost", type: "number" },
          { name: "retry_count", type: "number" },
          { name: "last_error", type: "text", max: 500 },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
        indexes: [
          "CREATE INDEX idx_vpj_status ON video_pending_jobs (status)",
          "CREATE UNIQUE INDEX idx_vpj_rh_task ON video_pending_jobs (rh_task_id)",
        ],
      });
      $app.save(col);
    } else if (!hasField(col, "media_kind")) {
      // 给老表补 media_kind 字段（默认 video，兼容历史数据）
      try {
        col.fields.add(new Field({ name: "media_kind", type: "text", max: 16 }));
        $app.save(col);
      } catch (_) {}
    }
    // 2026-11-17 补生成数量字段（媒体通道批量模型兜底结算按此成倍）
    try {
      var colRC = $app.findCollectionByNameOrId("video_pending_jobs");
      if (colRC && !hasField(colRC, "ref_count")) {
        colRC.fields.add(new Field({ name: "ref_count", type: "number" }));
        $app.save(colRC);
      }
    } catch (_) {}
  } catch (err) {
    try {
      $app.logger().error("video_pending_jobs bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// ---------- POST /api/admin/video-reconcile/run ----------
// 系统级定时任务每 5 分钟带 x-admin-password 调用一次；也可手动触发。
routerAdd("POST", "/api/admin/video-reconcile/run", function (e) {
  function readDb(key) {
    try {
      var rec = $app.findFirstRecordByData("site_settings", "key", key);
      if (!rec) return null;
      return String(rec.get("value") == null ? "" : rec.get("value"));
    } catch (_) {
      return null;
    }
  }
  function requireAdmin() {
    var h = e.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var db = readDb("ADMIN_PASSWORD");
      if (db !== null && String(db).length > 0) expected = String(db);
      else {
        var env = $os.getenv("ADMIN_PASSWORD");
        if (env !== null && String(env).length > 0) expected = String(env);
      }
    } catch (_) {}
    if (String(pwd) === String(expected)) return true;
    // 内部对账通道：专用标记头即可触发（此版 requestInfo 无 ip 字段；触发对账本身幂等无害，
    // 返回只有计数不泄数据，被仿冒最多是多跑一轮对账）。仅供内置定时器使用，外部无人知晓该标记值。
    try {
      var tick0 = h["x_internal_tick"] || h["x-internal-tick"] || "";
      if (String(tick0) === "dyc-tick-2026") return true;
    } catch (_) {}
    return false;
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
    if (!requireAdmin()) return e.json(401, { error: "admin_required" });

    var META = {
      "omni-tt-image-2": { up:"doubao-seedream-5-0", out:"image", unit:"call", rate:0.057 },
      "omni-tt-image-2-5": { up:"doubao-seedream-5-0-pro", out:"image", unit:"call", rate:0.0855 },
      "omni-nanobanana-pro": { up:"gemini-nano-banana-2.1-image", out:"image", unit:"call", rate:0.0712 },
      "omni-seedance20-full": { up:"seedance-2-0-official", out:"video", unit:"second", rate:0.442 },
      "omni-sd20-manju": { up:"seedance-2-0-manju-special", out:"video", unit:"call", rate:1.5698 },
      "omni-sd25-manju": { up:"seedance-2-5-special", out:"video", unit:"call", rate:3.6104 },
      "omni-veo31-manju": { up:"veo-3-1-manju-special", out:"video", unit:"call", rate:0.4709 },
      "omni-veo4-manju": { up:"veo-4-omni-manju-special", out:"video", unit:"call", rate:0.8006 },
      "omni-grok-manju": { up:"grok-imagine-video-manju-special", out:"video", unit:"call", rate:0.7849 },
      "omni-wan27-video": { up:"wan2.7-video", out:"video", unit:"second", rate:1.4592 },
      "omni-sd25-full": { up:"seedance-2-5", out:"video", unit:"second", rate:0.5 },
      "omni-sd20-special": { up:"seedance-2-0-special", out:"video", unit:"call", rate:1.2 },
      "omni-sd20-manju-sp": { up:"seedance-2-0-manju-special", out:"video", unit:"call", rate:1.5698 },
      "omni-sd20-9tu": { up:"seedance-2-0-9tu-special", out:"video", unit:"call", rate:0 },
      // MU Video 全能视频：rate 0（上游按渠道弹性计费未公开单价），上线以站长每秒售价定价，
      // 上游回传实付（billing/usage.cost_rmb）时按实付 1:1 多退少补
      "mu-video": { up:"mu-video", out:"video", unit:"second", rate:0 },
      // 2026-11-20 补挂：H3 上架时漏配本表，超时/恢复任务对账会标「Omni 上游未配置」挂起、预扣不结算。
      // rate 0 仅作无实付兜底口径，实扣按上游回传实付 1:1 多退少补（与 MU 同构）。
      "minimax-h3": { up:"minimax-h3", out:"video", unit:"second", rate:0 },
      // GT 2.5 Sunburst 高端生图：rate 为占位（上游未公开单价）；上线以站长定价一口价结算
      "omni-gtimg25-sunburst": { up:"gt-image-2.5-sunburst", out:"image", unit:"call", rate:0.065 },
      // 2026-11-20 补齐盘点：G-2.6 SUNB/FLARE、GM 3.1 Flash、GM 3 Pro 上架时同样漏挂本表，
      // 超时/恢复任务会标「Omni 上游未配置」挂起。rate 0.065 仅兜底口径，实扣按上游实付 1:1。
      "omni-gtimg26-sunburst": { up:"gt-image-2.6-sunburst", out:"image", unit:"call", rate:0.065 },
      "omni-gtimg26-flare": { up:"gt-image-2.6-flare", out:"image", unit:"call", rate:0.065 },
      // 2026年12月串台修复配套：GT 直售双货号此前漏挂本表（缺失会被标「上游未配置」搁浅预扣），
      // 与 omni-gtimg26 系同口径，实扣按上游回传实付 1:1 多退少补。
      "ag-gtimg26-sunburst": { up:"gt-image-2.6-sunburst", out:"image", unit:"call", rate:0.065 },
      "ag-gtimg26-flare": { up:"gt-image-2.6-flare", out:"image", unit:"call", rate:0.065 },
      // Nano Banana 3（2026年12月接入，专属渠道 Gemini 原生协议）：Gemini 回传无金额字段、按固定价结算，
      // rate 取上游最坏档成本（1K 0.095 / 2K~8K 0.1）作兜底口径。
      "ag-nanobanana3": { up:"gemini-nano-banana-3", out:"image", unit:"call", rate:0.1 },
      "omni-gm31-flash": { up:"gm-3.1-flash-image", out:"image", unit:"call", rate:0.065 },
      "omni-gm3-pro": { up:"gm-3-pro-image", out:"image", unit:"call", rate:0.065 },
      // GM NB 2.1（2026年12月接入，旧 ID gemini-nano-banana-2.1-image）：rate 沿用同款旧 ID 接入时核实值，结算优先按上游回传实付。
      "omni-nb21": { up:"gm-nb-2.1-image", out:"image", unit:"call", rate:0.0712 },
      // Nano Banana 3 TY 渠道（2026年12月站长加接）：售价挂「生图分档售价表」（1K/2K 0.2、4K 0.24、
      // 8K 0.6 每张，成本 0.1/0.1/0.12/0.3 ×2），进表模型按提交时预扣的档位价结算（零浮动）；
      // rate 0 仅作无实付兜底口径，needFixed 在未进表环境拒单防零扣费。
      "lec-ty-nano-banana-3": { up:"lec-ty-nano-banana-3", out:"image", unit:"call", rate:0, nova:true, lec:true },
      // Midjourney 8.2 MW 渠道（2026年12月站长接入）：上游固定单价实付 0.2 元/次，内置售价 0.3（×1.5）同表锁定一口价结算；
      // rate 为对账记账口径。
      "lec-mw-midjourney-8-2": { up:"lec-mw-midjourney-8-2", out:"image", unit:"call", rate:0.2, nova:true, lec:true },
      "lec-kr-image-2-6-flare": { up:"lec-kr-image-2-6-flare", out:"image", unit:"call", rate:0.02, nova:true, lec:true },
      // SEEDANCE 2.0 官方直连双渠道（2026-11-19 接入）：rate 0（渠道成本 LMV 0.103 / TPR 0.110 元每秒为
      // mini/480p 档截图口径，全档单价未公开），结算优先按上游回传实付 1:1，站长固定价兜底
      "omni-seedance20-lmv": { up:"seedance-2-0-official", out:"video", unit:"second", rate:0 },
      "omni-seedance20-tpr": { up:"seedance-2-0-official", out:"video", unit:"second", rate:0 },
      // 视频专属渠道（NovaAPI 协议，站点共享密钥）九货号：固定一口价结算（finalCost=预扣价），
      // rate 仅成本记账口径（up 上游成本单价），不参与会员扣费。
      "lg-sd25-max": { up:"满血Seedance2.5现在可以用", out:"video", unit:"call", rate:7.363, nova:true },
      "lg-sd25-official": { up:"官方按条SD2.5现在可以用原生不卡脸", out:"video", unit:"call", rate:8.375, nova:true },
      "lg-sd25-cheap": { up:"特价渠道Seedance2.5", out:"video", unit:"call", rate:6.24, nova:true },
      "lg-sd25-hf": { up:"yk-seedance25-hf", out:"video", unit:"second", rate:0.455, nova:true },
      "lg-sd20-portrait": { up:"gy-model-13", out:"video", unit:"call", rate:2.34, nova:true },
      "lg-sd20-portrait-fast": { up:"gy-model-20", out:"video", unit:"call", rate:1.82, nova:true },
      "lg-sd20-portrait-mini": { up:"gy-model-19", out:"video", unit:"call", rate:1.3, nova:true },
      "lg-wan30": { up:"Wan3.0", out:"video", unit:"call", rate:3.68, nova:true },
      "lg-wan30-pro": { up:"wan3.0稳定官渠", out:"video", unit:"second", rate:0.419, nova:true },
      "lec-vidu-q4": { up:"lec-mw-vidu-q4-nopeak", out:"video", unit:"call", rate:0.9, nova:true, lec:true },
      "lec-sd20-fast": { up:"lec-mw-seedance-2-0-fast-stable", out:"video", unit:"call", rate:1.0, nova:true, lec:true },
      // 2026年12月盘点补齐：本表是超时任务的结算兜底，此前只挂了最早两款 lec 货号，
      // 之后接入的 lec 视频货号全部漏配——同步等待超时的任务在「未配置该货号」处空转挂起、
      // 永不结算（HappyWan 出片慢首发踩中）。rate 为成本记账口径（与提交端 OMNI_META 一致），
      // 结算固定一口价收预扣价，rate 不参与会员扣费。
      "lec-minimax-h3-768p": { up:"lec-minimax-h3-768p", out:"video", unit:"second", rate:0.06, nova:true, lec:true },
      "lec-ty-seedance-2-5-1050-flxd": { up:"lec-ty-seedance-2-5-1050-flxd", out:"video", unit:"call", rate:4, nova:true, lec:true },
      "lec-aj-wan-3-0": { up:"lec-aj-wan-3-0", out:"video", unit:"second", rate:0.32, nova:true, lec:true },
      "lec-vp-seedance-2-5-301010-49": { up:"lec-hc-seedance-2-5-720p", out:"video", unit:"call", rate:2.8, nova:true, lec:true },
      "lec-mm-seedance-2-5-full": { up:"lec-mm-seedance-2-5-full", out:"video", unit:"call", rate:3.5, nova:true, lec:true },
      "lec-jw-qn-2-5-full": { up:"lec-jw-qn-2-5-full", out:"video", unit:"call", rate:4, nova:true, lec:true },
      "lec-vg-qn-2-0-full-933": { up:"lec-vg-qn-2-0-full-933", out:"video", unit:"call", rate:1.2, nova:true, lec:true },
      "lec-mw-vidu-q4": { up:"lec-mw-vidu-q4", out:"video", unit:"call", rate:0.7, nova:true, lec:true },
      "lec-c1-qn-2-5-3010": { up:"lec-c1-qn-2-5-3010", out:"video", unit:"call", rate:1.8, nova:true, lec:true },
      "lec-jw-qn-2-5-flash": { up:"lec-jw-qn-2-5-flash", out:"video", unit:"call", rate:2.5, nova:true, lec:true },
      "lec-jw-qn-2-0-fast": { up:"lec-jw-qn-2-0-fast", out:"video", unit:"call", rate:1, nova:true, lec:true },
      "lec-vw-qn-2-0-fast": { up:"lec-vw-qn-2-0-fast", out:"video", unit:"call", rate:0.9, nova:true, lec:true },
      "lec-hl-qn-2-5-flash": { up:"lec-hl-qn-2-5-flash", out:"video", unit:"call", rate:2.5, nova:true, lec:true },
      "lec-hl-qn-2-6-flash": { up:"lec-hl-qn-2-6-flash", out:"video", unit:"call", rate:2.5, nova:true, lec:true },
      "lec-rs-qn-2-0-fast": { up:"lec-rs-qn-2-0-fast", out:"video", unit:"call", rate:1, nova:true, lec:true },
      "lec-mf-video-upscale": { up:"lec-mf-video-upscale", out:"video", unit:"second", rate:0.0052, nova:true, lec:true },
      "lec-am-minimax-h3-official": { up:"lec-am-minimax-h3-official", out:"video", unit:"call", rate:1.5, nova:true, lec:true },
      "lec-ld-qn-2-5": { up:"lec-ld-qn-2-5", out:"video", unit:"call", rate:3.5, nova:true, lec:true },
      "lec-ty-wan-3-0-w-1055": { up:"lec-ty-wan-3-0-w-1055", out:"video", unit:"call", rate:3, nova:true, lec:true },
      "lec-mvd-happywan": { up:"lec-mvd-happywan", out:"video", unit:"call", rate:2.5, nova:true, lec:true },
      "lec-ap-happywan": { up:"lec-ap-happywan", out:"video", unit:"call", rate:2.5, nova:true, lec:true },
      "lec-59-happywan-m2": { up:"lec-59-happywan-m2", out:"video", unit:"call", rate:3, nova:true, lec:true },
      "lec-mw-happywan": { up:"lec-mw-happywan", out:"video", unit:"call", rate:2.2, nova:true, lec:true },
      "lec-mf-magi-2": { up:"lec-am-magi-2", out:"video", unit:"call", rate:3.5, nova:true, lec:true },
      "lec-vg-seedance-2-0-fast-cc": { up:"lec-vg-seedance-2-0-fast-cc", out:"video", unit:"call", rate:1.3, nova:true, lec:true },
      "lec-am-seedance-2-0-fast-dola": { up:"lec-am-seedance-2-0-fast-dola", out:"video", unit:"call", rate:1.3, nova:true, lec:true },
      "lec-md-seedance-2-0-900-720p": { up:"lec-md-seedance-2-0-900-720p", out:"video", unit:"call", rate:1.2, nova:true, lec:true },
      // genvi（AI工作台）第三视频站点（2026年12月接入）：同 nova 一口价口径，rate 为点价折算记账口径（不参与扣费）。
      "gv-happywan-720": { up:"47-Happywan-超720-300积分", out:"video", unit:"call", rate:3, nova:true, gv:true },
      "gv-happywan-480": { up:"47-Happywan-480p-300积分", out:"video", unit:"call", rate:3, nova:true, gv:true },
      "gv-happywan-n720": { up:"47-Happywan-原生720p-520积分", out:"video", unit:"call", rate:5.2, nova:true, gv:true },
      "gv-happywan-10": { up:"Happywan-720-260积分", out:"video", unit:"call", rate:2.6, nova:true, gv:true },
      // genvi 生图（2026年12月接入）：rate 0 = 该站点积分价站外不可得，对账按站内一口价结算。
      "gv-gptimage26": { up:"gpt-image-2.6", out:"image", unit:"call", rate:0, nova:true, gv:true },
      // HY（幻境工厂）第四站点 HappyWan 三款（2026年12月站长接入，第三款为原生720p加接）：按次一口价结算（售价即预扣价），rate 为上游单价口径。
      "hy-happywan-480": { up:"Happywan-480-3.5", out:"video", unit:"call", rate:3.5, nova:true, hy:true },
      "hy-happywan-720": { up:"Happywan-chao720-3.5", out:"video", unit:"call", rate:3.5, nova:true, hy:true },
      "hy-happywan-n720": { up:"Happywan-4.0", out:"video", unit:"call", rate:4, nova:true, hy:true },
      // HappyWan HH 特惠（AM 渠道，2026年12月接入）：rate 为平时成本记账口径（含参考视频时上游实付翻倍，不参与会员扣费）。
      "lec-am-happywan-hh": { up:"lec-am-happywan-hh", out:"video", unit:"call", rate:3, nova:true, lec:true },
      // HappyWan（MF 渠道，2026年12月接入）：rate 为最低档成本记账口径（参考视频秒数加价不参与会员扣费）。
      "lec-mf-happywan": { up:"lec-mf-happywan", out:"video", unit:"call", rate:3, nova:true, lec:true },
      // HappyWan 4.5 Prime（VP 渠道，2026年12月接入）：rate 为最低档（480p ¥3/次）成本记账口径，结算按站内售价锁定。
      "lec-vp-happywan-4-5-prime": { up:"lec-vp-happywan-4-5-prime", out:"video", unit:"call", rate:3, nova:true, lec:true },
      // HappyWan 4.5 Prime（HAYA 渠道，2026年12月22日接入）：rate 为最低档（480p ¥3/次）成本记账口径，结算按站内售价锁定。
      "lec-haya-happywan-4-5-prime": { up:"lec-haya-happywan-4-5-prime", out:"video", unit:"call", rate:3, nova:true, lec:true },
      // Seedance 2.6 冲量版（慧心渠道，2026年12月20日接入）：rate 为 19 积分/条（720P，平台定价接口实测，积分口径记账，不参与会员扣费）。
      "hx-seedance-2-6-cl": { up:"105", out:"video", unit:"call", rate:19, nova:true, hx:true },
      // 火山视频超分四货号（MF 渠道，2026年12月接入）：同一上游引擎按算法档×帧率拆货号，rate 为 1080p 档成本记账口径（结算按站内售价锁定）。
      "lec-mf-ups-f30": { up:"lec-mf-video-upscale", out:"video", unit:"second", rate:0.0104, nova:true, lec:true },
      "lec-mf-ups-f60": { up:"lec-mf-video-upscale", out:"video", unit:"second", rate:0.0208, nova:true, lec:true },
      "lec-mf-ups-s30": { up:"lec-mf-video-upscale", out:"video", unit:"second", rate:0.0362, nova:true, lec:true },
      "lec-mf-ups-s60": { up:"lec-mf-video-upscale", out:"video", unit:"second", rate:0.0723, nova:true, lec:true },
    };
    // ===== 自定义模型叠加（管理后台「模型管理」custom_models 表，2026年12月20日接入）=====
    // enabled 记录合并进对账表：omni 渠道（YF 全能）不带渠道旗标、走 omniReconcileOne；
    // lec/gv/hy/fc/hx 五渠道带 nova+渠道旗标、走 novaReconcileOne（按模型前缀定站查询）。
    // 内置货号优先：slug 撞内置时跳过。记录被删除后在途任务会因找不到货号挂起至 24 小时兜底。
    try {
      var __cmAll2 = $app.findRecordsByFilter("custom_models", "", "-created", 200, 0) || [];
      for (var __cmI2 = 0; __cmI2 < __cmAll2.length; __cmI2++) {
        try {
          var __cmR2 = __cmAll2[__cmI2];
          if (__cmR2.get("enabled") === false) continue;
          var __cmSlug2 = String(__cmR2.get("slug") || "").trim().toLowerCase();
          if (!__cmSlug2) continue;
          if (Object.prototype.hasOwnProperty.call(META, __cmSlug2)) continue;
          var __cmCh2 = String(__cmR2.get("channel") || "");
          var __cmUp2 = String(__cmR2.get("up_model") || "").trim();
          if (!__cmUp2) continue;
          var __cmUnit2 = String(__cmR2.get("unit") || "") === "second" ? "second" : "call";
          var __cmRate2 = Math.max(0, Number(__cmR2.get("rate_cost")) || 0);
          var __cmE2 = { up: __cmUp2, out: "video", unit: __cmUnit2, rate: __cmRate2 };
          if (__cmCh2 === "lec") { __cmE2.nova = true; __cmE2.lec = true; }
          else if (__cmCh2 === "gv") { __cmE2.nova = true; __cmE2.gv = true; }
          else if (__cmCh2 === "hy") { __cmE2.nova = true; __cmE2.hy = true; }
          else if (__cmCh2 === "fc") { __cmE2.nova = true; __cmE2.fc = true; }
          else if (__cmCh2 === "hx") { __cmE2.nova = true; __cmE2.hx = true; }
          META[__cmSlug2] = __cmE2;
        } catch (_) {}
      }
    } catch (_) {}
    var OMNI_BASE = "https://yf.token6688.com";
    // ===== Omni 上游超时任务处理（同一待结算表，按 omni- 前缀识别） =====
    // 串台修复配套：tidQuery = 剥掉本站渠道前缀后的裸号（仅用于查上游）；
    // tid 仍是存储全号（流水 job_id、对账回填全用全号，与提交端一致）。
    function omniReconcileOne(job, tid, modelSlug, tidQuery) {
      var em = META[modelSlug];
      var tQ = String(tidQuery == null ? tid : tidQuery);
      // GT 生图渠道（1a2.cn，NovaAPI 同族协议）：站点共享密钥，不按会员绑钥。
      // 2026-12-18 修正：omni-gtimg26 系货号自「追加65」起已恢复全能直连（提交走 YF 站点），
      // 对账站点必须跟随提交端——只有 ag- 系货号与 omni-gtimg25-sunburst（ag:true）查 1a2；
      // omni-gtimg26 系与其余 omni- 货号查 YF。此前正则把 omni-gtimg 系一律划去 1a2，
      // 那些任务在 1a2 永远查不到，会一直挂到 24 小时超时。
      var __gtR = /^ag-/.test(String(modelSlug || "")) || String(modelSlug || "") === "omni-gtimg25-sunburst" || /^gt-/.test(String(tid));
      var __gtKey = "";
      if (__gtR) {
        try {
          var gkrR = $app.findFirstRecordByData("site_settings", "key", "APIGOTO_IMAGE_KEY");
          if (gkrR) __gtKey = String(gkrR.get("value") == null ? "" : gkrR.get("value")).trim();
        } catch (_) {}
      }
      // 对账取 Key 顺序（2026-12-18 调整）：① 任务记录的 rh_key_id（会员绑钥时代的老任务）；
      // ② 站点公用钥匙（后台「YF 全能渠道密钥」填值优先，留空用内置）——新单一律走这条；
      // ③ 会员名下已分配 Key（历史兜底）。GT 系（__gtR）仍用 1a2 站点密钥，见下方 __gtR 分支。
      var upKey = "";
      var uid = String(job.get("user") || "");
      try {
        var rkId0 = String(job.get("rh_key_id") || "");
        if (rkId0) {
          var kRec = $app.findRecordById("rh_key_pool", rkId0);
          if (kRec) upKey = String(kRec.get("key_value") || "");
        }
      } catch (_) {}
      if (!__gtR && !upKey) {
        try {
          var omSrR = $app.findFirstRecordByData("site_settings", "key", "OMNI_VIDEO_KEY");
          if (omSrR) upKey = String(omSrR.get("value") || "").trim();
        } catch (_) {}
        if (!upKey) upKey = "sk-omni-93ca3c08eb9b38fe5b1b6197c8b3e2e656fde973de04a2f339f5a724fab4c4641aa0";
      }
      if (!upKey && uid) {
        try {
          var asgK =
            $app.findRecordsByFilter(
              "rh_key_pool",
              "assigned_to={:u} && status={:s}",
              "-assigned_at",
              50,
              0,
              { u: uid, s: "assigned" },
            ) || [];
          for (var akO = 0; akO < asgK.length; akO++) {
            var bkO = "";
            try { bkO = String(asgK[akO].get("upstream_base") || ""); } catch (_) {}
            if (bkO === "erchun" || bkO === "omni") continue; // 渠道隔离：对账只取 RH Key（2026-10-28）
            upKey = String(asgK[akO].get("key_value") || "");
            if (upKey) {
              // 顺手回填任务记录，后续轮询与再对账用同一把 Key
              try {
                job.set("rh_key_id", String(asgK[akO].id || ""));
                $app.save(job);
              } catch (_) {}
              break;
            }
          }
        } catch (_) {}
      }
      var minCost = Number(job.get("min_cost")) || 0;
      var discount = Number(job.get("discount")) || 1.0;
      var keyId = String(job.get("key_id") || "");
      var keyPrefix = String(job.get("key_prefix") || "");
      var promptPreview = String(job.get("prompt_preview") || "");
      function markFail(reason) {
        job.set("status", "failed");
        job.set("last_error", String(reason).substring(0, 200));
        job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
        $app.save(job);
      }
      // 2026年12月资损防控：瞬态状况（上游未配置/密钥缺失/未绑定/非JSON/网络异常）不再标 failed 杀任务——
      // 只记 last_error + retry 递增保持 pending，补齐配置后自动续对；满 24 小时统一转 timeout（绝不退款）。
      // markFail 仅保留给「上游明确终态失败且已完成退款」的收尾。
      function bumpPend(reasonB) {
        job.set("last_error", String(reasonB).substring(0, 200));
        job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
        $app.save(job);
      }
      if (!em) {
        bumpPend("Omni 上游未配置，等待配置后自动继续对账");
        return "pending";
      }
      if (__gtR) {
        if (!__gtKey) {
          bumpPend("GT生图渠道密钥未配置，补填后自动继续对账");
          return "pending";
        }
        upKey = __gtKey;
      } else if (!upKey) {
        bumpPend("该会员未绑定上游 Key，待绑定后自动继续对账");
        return "pending";
      }
      var tr = null;
      try {
        tr = $http.send({
          url: (__gtR ? "https://1a2.cn" : OMNI_BASE) + "/v1/tasks/" + encodeURIComponent(tQ),
          method: "GET",
          headers: { Authorization: "Bearer " + upKey },
          timeout: 30,
        });
      } catch (_) {
        job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
        $app.save(job);
        return "pending";
      }
      var tj = null;
      try {
        tj = JSON.parse(String(tr.raw || ""));
      } catch (_) {}
      if (!tj) {
        bumpPend("上游返回非JSON，等待下轮重查");
        return "pending";
      }

      // 成品地址：output_url / result_url / data[] / result.images|videos[]
      function outUrls0() {
        var outs = [];
        function push0(u0) {
          var t0 = String(u0 || "").trim();
          if (/^https?:\/\//i.test(t0) && outs.indexOf(t0) < 0) outs.push(t0);
        }
        push0(tj.output_url); push0(tj.result_url); push0(tj.url); push0(tj.image_url); push0(tj.video_url);
        if (tj.output) push0(tj.output.url);
        if (Array.isArray(tj.data)) {
          for (var d0 = 0; d0 < tj.data.length; d0++) if (tj.data[d0]) push0(tj.data[d0].url);
        }
        if (tj.result) {
          var g0 = [tj.result.images, tj.result.videos, tj.result.audios];
          for (var b0 = 0; b0 < g0.length; b0++) {
            if (Array.isArray(g0[b0])) {
              for (var f0 = 0; f0 < g0[b0].length; f0++) if (g0[b0][f0]) push0(g0[b0][f0].url);
            }
          }
        }
        return outs;
      }

      var st0 = String(tj.status || "").toLowerCase();
      if (st0 === "completed") {
        var urls0 = outUrls0();
        if (!urls0.length) {
          // 2026年12月资损防控：「完成但无成品地址」不属于上游终态失败，不退款不标失败——
          // 部分渠道地址会后置补回，retry+1 等下轮重查；满 24 小时统一转 timeout 走人工。
          bumpPend("上游报生成完成但未返回成品地址，等待下轮重查（未退款）");
          return "pending";
        }
      }
      if (st0 === "completed") {
        var proxyUrl0 = urls0[0];
        // 上游成本：优先真实结算值 actual_cost_credits（⚡=元），否则按静态价×时长
        var upCost = 0;
        var upCostReal = false;
        try {
          if (tj.billing && tj.billing.actual_cost_credits != null) {
            upCost = Number(tj.billing.actual_cost_credits) || 0;
            if (upCost > 0) upCostReal = true;
          }
          if (
            !upCost &&
            tj.billing &&
            tj.billing.actual_cost_micro_usd != null &&
            tj.billing.credits_per_usd != null
          ) {
            upCost =
              (Number(tj.billing.actual_cost_micro_usd) / 1000000) *
              Number(tj.billing.credits_per_usd);
            if (upCost > 0) upCostReal = true;
          }
          // 部分上游任务回传 usage.cost_rmb（人民币元）：作为真实成本口径
          if (!upCost && tj.usage && tj.usage.cost_rmb != null) {
            var cU0 = Number(tj.usage.cost_rmb);
            if (cU0 > 0) {
              upCost = cU0;
              upCostReal = true;
            }
          }
        } catch (_) {}
        // 批量生成数量兜底乘数（上游回传实付为整任务口径不需要乘；历史任务无该字段按 1）
        var __cntR1 = 1;
        try {
          var __rcR = parseInt(String(job.get("ref_count")), 10);
          if (!isNaN(__rcR) && __rcR > 1) __cntR1 = __rcR;
        } catch (_) {}
        if (!upCost) {
          if (em.unit === "second") {
            var durSec =
              parseInt(
                String(tj.request_duration_sec || tj.duration_seconds || job.get("duration") || "5"),
                10,
              ) || 5;
            upCost = Math.round(Number(em.rate) * durSec * __cntR1 * 1000) / 1000;
          } else {
            upCost = (Number(em.rate) || 0) * __cntR1;
          }
        }
        // 管理员固定价（按次/按秒一口价）：存在则结算锁定该价，不随上游渠道成本浮动，
        // 与同步链路、列表展示价保持同一口径（按次模型 sell_price=每次售价）。
        var __oFix = 0;
        try {
          var __oPr = $app.findFirstRecordByData("model_pricing", "slug", String(modelSlug).toLowerCase());
          if (__oPr && !!__oPr.get("enabled") && String(__oPr.get("pricing_mode") || "auto") === "fixed") {
            var __oSell = Number(__oPr.get("sell_price")) || 0;
            var __oPer = Number(__oPr.get("sell_per_sec")) || 0;
            if (em.unit === "second") {
              if (__oPer > 0) {
                var __oDur = parseInt(String(tj.request_duration_sec || tj.duration_seconds || job.get("duration") || "5"), 10) || 5;
                __oFix = __oPer * __oDur * __cntR1;
              } else if (__oSell > 0) __oFix = __oSell * __cntR1;
            } else if (__oSell > 0) __oFix = __oSell * __cntR1;
          }
        } catch (_) {
          __oFix = 0;
        }
        // 生图分档售价表：该模型进表则按提交时预扣价结算（min_cost 已是档位价×折扣），
        // 与同步链路「命中即一口价」保持同口径——零浮动零垫付。
        var __itF = -1;
        try {
          var __itR = null;
          try {
            __itR = $app.findFirstRecordByData("site_settings", "key", "IMAGE_SELL_TABLES");
          } catch (_) {
            __itR = null;
          }
          if (__itR) {
            var __itJ = JSON.parse(String(__itR.get("value") || "{}"));
            if (__itJ && __itJ[String(modelSlug)] && typeof __itJ[String(modelSlug)] === "object")
              __itF = minCost;
          }
        } catch (_) {
          __itF = -1;
        }
        // 严格按上游实付 ×1.5 结算（精确到 4 位小数，多退少补）；U 未回传则按提交预扣价不动账。
        var finalCost = minCost;
        var __u0Omni = Number(upCost) || 0;
        if (__u0Omni > 0) {
          finalCost = Math.round(__u0Omni * 1.5 * 10000) / 10000;
        }
        var diff = Math.round((finalCost - minCost) * 10000) / 10000;
        // 钱包结算差价（双向：diff>0 补扣，diff<0 退费）
        try {
          if (Math.abs(diff) > 0.00005) {
            var wu = ensureUser(uid);
            if (wu) {
              wu.set("balance", Math.round((Number(wu.get("balance")) - diff) * 10000) / 10000);
              $app.save(wu);
            }
            var kr = null;
            try { kr = $app.findRecordById("api_keys", keyId); } catch (_) {}
            if (kr) {
              kr.set(
                "used_quota",
                Math.max(0, Math.round((Number(kr.get("used_quota")) + diff) * 10000) / 10000),
              );
              $app.save(kr);
            }
            var tcol = $app.findCollectionByNameOrId("transactions");
            var txr = new Record(tcol);
            txr.set("user", uid);
            txr.set("type", diff > 0 ? "consume" : "refund");
            txr.set("amount", Math.abs(diff));
            txr.set("model_slug", modelSlug);
            txr.set("job_id", tid);
            txr.set("result_url", proxyUrl0);
            txr.set("remark", diff > 0 ? "Omni任务上游实际费用高于平台价，结算补差" : "平台优惠活动退费");
            $app.save(txr);
          }
        } catch (_) {}
        // 日志
        try {
          var lcol = $app.findCollectionByNameOrId("api_logs");
          var lr = new Record(lcol);
          lr.set("user", uid);
          lr.set("key_id", keyId);
          lr.set("key_prefix", keyPrefix);
          lr.set("model", modelSlug);
          lr.set("prompt_preview", promptPreview);
          lr.set("cost", finalCost);
          lr.set("job_status", "success");
          lr.set("result_url", proxyUrl0);
          lr.set("upstream_cost", upCost);
          $app.save(lr);
        } catch (_) {}
        // 成片自动展示：地址回填到提交时的预扣消费流水（提交已写 job_id），
        // 出片后流水页「结果」列与本地 APP 无需任何人工动作即可看到成片
        try {
          var tpz0 =
            $app.findRecordsByFilter(
              "transactions",
              "job_id = {:j} && type = 'consume' && result_url = ''",
              "-created",
              2,
              0,
              { j: tid }
            ) || [];
          for (var pz0 = 0; pz0 < tpz0.length; pz0++) {
            tpz0[pz0].set("result_url", proxyUrl0);
            var rm0 = String(tpz0[pz0].get("remark") || "");
            if (!rm0 || rm0.indexOf("生成中") >= 0)
              tpz0[pz0].set("remark", "生成成功，点击查看成片");
            $app.save(tpz0[pz0]);
          }
        } catch (_) {}
        job.set("status", "settled");
        job.set("result_url", proxyUrl0);
        job.set("final_cost", finalCost);
        job.set("upstream_cost", upCost);
        $app.save(job);
        return "settled";
      }
      if (st0 === "failed") {
        // 退回预扣
        try {
          var wu2 = ensureUser(uid);
          if (wu2) {
            wu2.set("balance", Math.round((Number(wu2.get("balance")) + minCost) * 100) / 100);
            $app.save(wu2);
          }
          var kr2 = null;
          try { kr2 = $app.findRecordById("api_keys", keyId); } catch (_) {}
          if (kr2) {
            kr2.set(
              "used_quota",
              Math.max(0, Math.round((Number(kr2.get("used_quota")) - minCost) * 100) / 100),
            );
            $app.save(kr2);
          }
          var tc3 = $app.findCollectionByNameOrId("transactions");
          var tx3 = new Record(tc3);
          tx3.set("user", uid);
          tx3.set("type", "refund");
          tx3.set("amount", minCost);
          tx3.set("model_slug", modelSlug);
          tx3.set("job_id", tid);
          tx3.set("remark", "Omni任务上游失败退款");
          $app.save(tx3);
          var lc2 = $app.findCollectionByNameOrId("api_logs");
          var l2 = new Record(lc2);
          l2.set("user", uid);
          l2.set("key_id", keyId);
          l2.set("key_prefix", keyPrefix);
          l2.set("model", modelSlug);
          l2.set("prompt_preview", promptPreview);
          l2.set("cost", 0);
          l2.set("job_status", "failed");
          l2.set(
            "error_message",
            String((tj.error && (tj.error.message || tj.error)) || tj.message || tj.stage_message || "上游生成失败").substring(0, 300),
          );
          $app.save(l2);
        } catch (_) {}
        markFail(String((tj.error && (tj.error.message || tj.error)) || tj.message || "上游生成失败"));
        return "failed";
      }
      // 仍在生成
      job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
      $app.save(job);
      return "pending";
    }

    // ===== NovaAPI 视频专属渠道超时任务处理（站点共享密钥，固定一口价：售价即预扣价，不多退少补） =====
    // 串台修复配套：tidQuery = 剥掉 lgv-/lcv- 站点前缀后的真实号（仅用于查上游）；
    // tid 仍是存储全号（流水 job_id 与成片回填用，与提交端一致）。站点仍按模型 lg-/lec- 前缀区分。
    function novaReconcileOne(job, tid, modelSlug, tidQuery) {
      var tQn = String(tidQuery == null ? tid : tidQuery);
      var emN = META[modelSlug];
      var uid = String(job.get("user") || "");
      var minCost = Number(job.get("min_cost")) || 0;
      var keyId = String(job.get("key_id") || "");
      var keyPrefix = String(job.get("key_prefix") || "");
      var promptPreview = String(job.get("prompt_preview") || "");
      function markFailN(reason) {
        job.set("status", "failed");
        job.set("last_error", String(reason).substring(0, 200));
        job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
        $app.save(job);
      }
      // 同 Omni 口径（2026年12月）：瞬态状况不标 failed，保持 pending 等补齐配置（退款禁令）
      function bumpPendN(reasonB) {
        job.set("last_error", String(reasonB).substring(0, 200));
        job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
        $app.save(job);
      }
      if (!emN) {
        bumpPendN("视频专属渠道未配置该货号，等待配置后自动继续对账");
        return "pending";
      }
      // 站点共享密钥：不依赖会员绑定；缺失时挂起等补填（预扣不动）
      // lg- 走林哥站点，lec- 走 lecapi 站点（同族协议，仅密钥与域名不同）；gv- 走 genvi 第三站点（自有协议，查询端点与成功态不同）
      var __nvIsHy = /^hy-/i.test(String(modelSlug || ""));
      var __nvIsGv = !__nvIsHy && /^gv-/i.test(String(modelSlug || ""));
      var __nvIsLec = !__nvIsGv && !__nvIsHy && /^lec-/i.test(String(modelSlug || ""));
      var __nvIsFc = !__nvIsGv && !__nvIsHy && !__nvIsLec && /^fc-/i.test(String(modelSlug || ""));
      var __nvIsHx = !__nvIsGv && !__nvIsHy && !__nvIsLec && !__nvIsFc && /^hx-/i.test(String(modelSlug || ""));
      var upKeyN = "";
      try {
        var krN = $app.findFirstRecordByData("site_settings", "key", __nvIsFc ? "FC_VIDEO_KEY" : __nvIsHy ? "HY_VIDEO_KEY" : __nvIsHx ? "HX_VIDEO_KEY" : __nvIsGv ? "GENVI_VIDEO_KEY" : __nvIsLec ? "LEC_VIDEO_KEY" : "LINGE_VIDEO_KEY");
        if (krN) upKeyN = String(krN.get("value") == null ? "" : krN.get("value")).trim();
      } catch (_) {}
      // HY 幻境渠道内置公用钥匙回退（与下单侧同一把）：后台留空也能正常查片结算，
      // 否则任务会一直挂起等补填、永远走不到结算。A创作渠道同理。慧心渠道同理（2026年12月20日接入）。
      if (!upKeyN && __nvIsHy) upKeyN = "sk-QyKR1UmLhiwBgITuPTrKkx3KLCfFugIaCW7j4dATpcT2gfEP";
      if (!upKeyN && __nvIsFc) upKeyN = "ak_202e3166cc1997520c4943dc0471b3add44f7617ae32b1f0";
      if (!upKeyN && __nvIsHx) upKeyN = "ak_x4ztcAFWbgaflOxMvOQ76FbWLA6RMAwy";
      if (!upKeyN) {
        // 同 api_v1：点名系统设置里那一栏的原文标题，避免管理员把密钥填错栏
        bumpPendN((__nvIsFc ? "A创作视频渠道密钥" : __nvIsHy ? "HY 幻境视频渠道密钥" : __nvIsHx ? "慧心视频渠道密钥" : __nvIsGv ? "Genvi 视频渠道密钥" : __nvIsLec ? "新视频渠道密钥" : "视频专属渠道密钥") + "未配置，补填后自动继续对账");
        return "pending";
      }
      var trN = null;
      try {
        trN = $http.send({
          url: (__nvIsFc ? "https://fanai.ljvideo.cn/api/open/v1/videos/generations/" : __nvIsHy ? "https://go.huanjuegongjiang.xyz/v1/video/generations/" : __nvIsHx ? "https://ailingg.store/api/v1/tasks/" : __nvIsGv ? "https://genvi.cn/api/open/v1/videos/tasks/" : (__nvIsLec ? "https://api.lecapi.net" : "https://linge.rqez.cn") + "/v1/videos/") + encodeURIComponent(tQn),
          method: "GET",
          headers: __nvIsFc ? { "X-API-Key": upKeyN } : { Authorization: "Bearer " + upKeyN },
          timeout: 30,
        });
      } catch (_) {
        job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
        $app.save(job);
        return "pending";
      }
      var tjN = null;
      try {
        tjN = JSON.parse(String(trN.raw || ""));
      } catch (_) {}
      if (!tjN) {
        bumpPendN("上游返回非JSON，等待下轮重查");
        return "pending";
      }
      function outUrlsN() {
        var outsN = [];
        function pushN(u0) {
          var t0 = String(u0 || "").trim();
          if (/^https?:\/\//i.test(t0) && outsN.indexOf(t0) < 0) outsN.push(t0);
        }
        pushN(tjN.video_url); pushN(tjN.result_url); pushN(tjN.url);
        if (Array.isArray(tjN.data)) {
          for (var d0N = 0; d0N < tjN.data.length; d0N++) if (tjN.data[d0N]) pushN(tjN.data[d0N].url);
        }
        // HY/A创作 站点形态：data 是对象、成片可能在 data.result_url / data.video_url / data.url / data.urls[]
        if (tjN.data && typeof tjN.data === "object" && !Array.isArray(tjN.data)) {
          pushN(tjN.data.result_url);
          pushN(tjN.data.result);
          pushN(tjN.data.video_url);
          pushN(tjN.data.url);
          if (Array.isArray(tjN.data.urls))
            for (var duN = 0; duN < tjN.data.urls.length; duN++) pushN(tjN.data.urls[duN]);
          // A创作成片字段未文档化：防御性扫描 data 内直链（视频语义优先、排除封面缩略图）兜底
          if (__nvIsFc) {
            var fcNHits = [], fcNAny = [];
            function fcScanN(o2, d2) {
              if (!o2 || d2 > 4) return;
              var ks2;
              try { ks2 = Object.keys(o2); } catch (_) { return; }
              for (var kk2 = 0; kk2 < ks2.length; kk2++) {
                var vv2 = o2[ks2[kk2]];
                if (typeof vv2 === "string" && /^https?:\/\//i.test(vv2)) {
                  fcNAny.push(vv2);
                  if (!/(cover|thumb|preview|poster|icon)/i.test(ks2[kk2]) && (/(video|result|output|asset|media)/i.test(ks2[kk2]) || /\.(mp4|webm|mov|m4v|m3u8)([?#]|$)/i.test(vv2)))
                    fcNHits.push(vv2);
                } else if (vv2 && typeof vv2 === "object") fcScanN(vv2, d2 + 1);
              }
            }
            fcScanN(tjN.data, 0);
            for (var fhN = 0; fhN < fcNHits.length; fhN++) pushN(fcNHits[fhN]);
            if (!fcNHits.length) for (var faN = 0; faN < fcNAny.length; faN++) pushN(fcNAny[faN]);
          }
        }
        return outsN;
      }
      // HY 站点状态在 data.status（顶层只有 code），其余协议 data 无 status 字段、兼容不受影响
      var stN = String(tjN.status || (tjN.data && typeof tjN.data === "object" && !Array.isArray(tjN.data) ? tjN.data.status : "") || "").toLowerCase();
      // genvi 第三站点成功态是 done，归一为 completed 后同路结算（一口价收预扣价，成片回填不变）
      if (__nvIsGv && stN === "done") stN = "completed";
      // HY 第四站点：成功 SUCCESS、失败 FAILURE/CANCELLED，归一后同路结算/退款
      if (__nvIsHy && stN === "success") stN = "completed";
      if (__nvIsHy && (stN === "failure" || stN === "cancelled")) stN = "failed";
      // A创作 第五站点：成功态未文档化，succeeded/success/done 一并归一；失败态同路退款
      if (__nvIsFc && (stN === "succeeded" || stN === "success" || stN === "done")) stN = "completed";
      if (__nvIsFc && (stN === "failure" || stN === "cancelled" || stN === "canceled" || stN === "error")) stN = "failed";
      // 慧心 第六站点：状态为数字（1 成功 / 2 失败 / 0、3、4 仍在生成），归一后同路结算/退款
      if (__nvIsHx && stN === "1") stN = "completed";
      if (__nvIsHx && stN === "2") stN = "failed";
      if (stN === "completed") {
        var urlsN = outUrlsN();
        if (!urlsN.length) {
          // 同 Omni 口径（2026年12月）：无成品地址非终态失败，不退款，等下轮或转 24h timeout
          bumpPendN("上游报生成完成但未返回成品地址，等待下轮重查（未退款）");
          return "pending";
        }
      }
      if (stN === "completed") {
        var proxyUrlN = urlsN[0];
        // 严格按上游实付 ×1.5 精准结算：若 Lec 上游回传 billing.charged_amount（含视频分辨率/超分档位+帧率+实际秒数/参考视频加价），
        // 直接按 charged_amount × 1.5 多退少补；未回传则保留提交时按规格表预扣的 1.5× 价格。
        var __lecUpN = 0;
        try {
          if (tjN && tjN.billing && Number(tjN.billing.charged_amount) > 0)
            __lecUpN = Number(tjN.billing.charged_amount);
          else if (tjN && tjN.data && tjN.data.billing && Number(tjN.data.billing.charged_amount) > 0)
            __lecUpN = Number(tjN.data.billing.charged_amount);
        } catch (_) {}
        var finalCostN = __lecUpN > 0 ? Math.round(__lecUpN * 1.5 * 10000) / 10000 : minCost;
        var diffN = Math.round((finalCostN - minCost) * 10000) / 10000;
        try {
          var wuN = ensureUser(uid);
          if (wuN && Math.abs(diffN) > 0.00005) {
            wuN.set("balance", Math.max(0, Math.round((Number(wuN.get("balance")) - diffN) * 10000) / 10000));
            $app.save(wuN);
          }
          if (Math.abs(diffN) > 0.00005) {
            try {
              var krN = $app.findRecordById("api_keys", keyId);
              if (krN) {
                krN.set("used_quota", Math.max(0, Math.round((Number(krN.get("used_quota")) + diffN) * 10000) / 10000));
                $app.save(krN);
              }
            } catch (_) {}
            var tcolN = $app.findCollectionByNameOrId("transactions");
            var txrN = new Record(tcolN);
            txrN.set("user", uid);
            txrN.set("type", diffN > 0 ? "consume" : "refund");
            txrN.set("amount", Math.abs(diffN));
            txrN.set("model_slug", modelSlug);
            txrN.set("job_id", tid);
            txrN.set("result_url", proxyUrlN);
            txrN.set("remark", diffN > 0 ? "按实际规格/时长结算补差" : "按实际规格/时长结算退差");
            $app.save(txrN);
          }
        } catch (_) {}
        try {
          var lcolN = $app.findCollectionByNameOrId("api_logs");
          var lrN = new Record(lcolN);
          lrN.set("user", uid);
          lrN.set("key_id", keyId);
          lrN.set("key_prefix", keyPrefix);
          lrN.set("model", modelSlug);
          lrN.set("prompt_preview", promptPreview);
          lrN.set("cost", finalCostN);
          lrN.set("job_status", "success");
          lrN.set("result_url", proxyUrlN);
          lrN.set("upstream_cost", __lecUpN > 0 ? __lecUpN : (Number(emN.rate) || 0));
          $app.save(lrN);
        } catch (_) {}
        // 成片回填提交时的预扣流水（流水页/账单直接可看成片）
        try {
          var tpzN =
            $app.findRecordsByFilter(
              "transactions",
              "job_id = {:j} && type = 'consume' && result_url = ''",
              "-created",
              2,
              0,
              { j: tid }
            ) || [];
          for (var pzN = 0; pzN < tpzN.length; pzN++) {
            tpzN[pzN].set("result_url", proxyUrlN);
            var rmN = String(tpzN[pzN].get("remark") || "");
            if (!rmN || rmN.indexOf("生成中") >= 0)
              tpzN[pzN].set("remark", "生成成功，点击查看成片");
            $app.save(tpzN[pzN]);
          }
        } catch (_) {}
        job.set("status", "settled");
        job.set("result_url", proxyUrlN);
        job.set("final_cost", finalCostN);
        job.set("upstream_cost", __lecUpN > 0 ? __lecUpN : (Number(emN.rate) || 0));
        $app.save(job);
        return "settled";
      }
      if (stN === "failed") {
        // 上游失败自带 refunded（渠道退站点），本站退会员预扣
        try {
          var wuF = ensureUser(uid);
          if (wuF) {
            wuF.set("balance", Math.round((Number(wuF.get("balance")) + minCost) * 100) / 100);
            $app.save(wuF);
          }
          var krF = null;
          try { krF = $app.findRecordById("api_keys", keyId); } catch (_) {}
          if (krF) {
            krF.set(
              "used_quota",
              Math.max(0, Math.round((Number(krF.get("used_quota")) - minCost) * 100) / 100),
            );
            $app.save(krF);
          }
          var tcF = $app.findCollectionByNameOrId("transactions");
          var txF = new Record(tcF);
          txF.set("user", uid);
          txF.set("type", "refund");
          txF.set("amount", minCost);
          txF.set("model_slug", modelSlug);
          txF.set("job_id", tid);
          txF.set("remark", "视频专属渠道任务上游失败退款");
          $app.save(txF);
          var lcF = $app.findCollectionByNameOrId("api_logs");
          var lF = new Record(lcF);
          lF.set("user", uid);
          lF.set("key_id", keyId);
          lF.set("key_prefix", keyPrefix);
          lF.set("model", modelSlug);
          lF.set("prompt_preview", promptPreview);
          lF.set("cost", 0);
          lF.set("job_status", "failed");
          lF.set(
            "error_message",
            String((tjN.error && (tjN.error.message || tjN.error)) || (tjN.data && (tjN.data.fail_reason || tjN.data.error || tjN.data.message)) || tjN.message || "上游生成失败").substring(0, 300),
          );
          $app.save(lF);
        } catch (_) {}
        markFailN(String((tjN.error && (tjN.error.message || tjN.error)) || (tjN.data && (tjN.data.fail_reason || tjN.data.error || tjN.data.message)) || tjN.message || "上游生成失败"));
        return "failed";
      }
      // 仍在生成（queued / in_progress）
      job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
      $app.save(job);
      return "pending";
    }

    // ===== 贰春上游超时任务处理（v2 异步任务，固定价结算：售价即预扣价，不多退少补） =====
    // 串台修复配套：tidQuery = 剥掉 ec- 前缀后的裸号（仅用于查上游）；
    // tid 仍是存储全号（流水 job_id 与取件令牌表保持全号，与提交端一致）。
    function erchunReconcileOne(job, tid, modelSlug, tidQuery) {
      var tQ = String(tidQuery == null ? tid : tidQuery);
      var uid = String(job.get("user") || "");
      var upKey = "";
      // 2026-10 通道切换：站点统一贰春 Key 优先（贰春按规则全模型转发），读不到退回会员维度
      try {
        var siteBsRc = $os.readFile("/workspace/app/project/vibex-capability-keys.json");
        var siteChRc = [];
        for (var siteI = 0; siteI < siteBsRc.length; siteI++) siteChRc.push(String.fromCharCode(siteBsRc[siteI] & 255));
        var siteJRc = JSON.parse(siteChRc.join(""));
        var siteKRc = siteJRc && siteJRc.keys && siteJRc.keys["youkou-openai-v1"];
        if (siteKRc && String(siteKRc.key || "")) upKey = String(siteKRc.key);
      } catch (_) {}
      if (!upKey) {
        try {
          var rkId0 = String(job.get("rh_key_id") || "");
          if (rkId0) {
            var kRec = $app.findRecordById("rh_key_pool", rkId0);
            if (kRec) upKey = String(kRec.get("key_value") || "");
          }
        } catch (_) {}
      }
      if (!upKey && uid) {
        try {
          var asgK =
            $app.findRecordsByFilter(
              "rh_key_pool",
              "assigned_to={:u} && status={:s}",
              "-assigned_at",
              50,
              0,
              { u: uid, s: "assigned" },
            ) || [];
          for (var akE = 0; akE < asgK.length; akE++) {
            var bkE = "";
            try { bkE = String(asgK[akE].get("upstream_base") || ""); } catch (_) {}
            if (bkE !== "erchun") continue;
            upKey = String(asgK[akE].get("key_value") || "");
            if (upKey) {
              // 顺手回填任务记录，后续轮询与再对账用同一把 Key
              try {
                job.set("rh_key_id", String(asgK[akE].id || ""));
                $app.save(job);
              } catch (_) {}
              break;
            }
          }
        } catch (_) {}
      }
      var minCost = Number(job.get("min_cost")) || 0;
      var keyId = String(job.get("key_id") || "");
      var keyPrefix = String(job.get("key_prefix") || "");
      var promptPreview = String(job.get("prompt_preview") || "");
      function markFailE(reason) {
        job.set("status", "failed");
        job.set("last_error", String(reason).substring(0, 200));
        job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
        $app.save(job);
      }
      // 同 Omni 口径（2026年12月）：瞬态状况不标 failed，保持 pending 等补齐配置（退款禁令）
      function bumpPendE(reasonB) {
        job.set("last_error", String(reasonB).substring(0, 200));
        job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
        $app.save(job);
      }
      if (!upKey) {
        bumpPendE("该会员未绑定二春通道 Key，待绑定后自动继续对账");
        return "pending";
      }
      var trE = null;
      try {
        trE = $http.send({
          url: "https://api.youkou.cc/v1/tasks/" + encodeURIComponent(tQ),
          method: "GET",
          headers: { Authorization: "Bearer " + upKey, Accept: "application/json" },
          timeout: 30,
        });
      } catch (_) {
        job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
        $app.save(job);
        return "pending";
      }
      var tjE = null;
      try { tjE = JSON.parse(String(trE.raw || "")); } catch (_) {}
      if (!tjE) {
        bumpPendE("二春上游返回非JSON，等待下轮重查");
        return "pending";
      }
      try {
        if (tjE.requires_attention === true) {
          job.set("last_error", String(tjE.attention_message || "上游任务需要处理").substring(0, 200));
          job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
          $app.save(job);
          return "pending";
        }
      } catch (_) {}
      function outUrlsE() {
        var outs = [];
        function pushE(u0) {
          var t0 = String(u0 || "").trim();
          if (!t0) return;
          // v1 结果地址是需鉴权的相对路径 → 换成站点长期取件令牌（按任务复用）
          if (t0.charAt(0) === "/") {
            if (t0.indexOf("/content") < 0) return;
            var tokRc = "", exRc = null;
            try {
              exRc = $app.findFirstRecordByData("erchun_content_tokens", "task_id", String(tid));
            } catch (_) {}
            if (exRc && String(exRc.get("token") || "")) tokRc = "/v1/erchun/content/" + String(exRc.get("token"));
            if (!tokRc) {
              try {
                var nkRc = "ec" + String($security.randomString(28)).toLowerCase();
                var nrRc = new Record($app.findCollectionByNameOrId("erchun_content_tokens"));
                nrRc.set("token", nkRc);
                nrRc.set("task_id", String(tid));
                nrRc.set("model", String(modelSlug || ""));
                $app.save(nrRc);
                tokRc = "/v1/erchun/content/" + nkRc;
              } catch (_) {}
            }
            if (tokRc && outs.indexOf(tokRc) < 0) outs.push(tokRc);
            return;
          }
          if (/^https?:\/\//i.test(t0) && outs.indexOf(t0) < 0) outs.push(t0);
        }
        pushE(tjE.content_url); pushE(tjE.result_url); pushE(tjE.url);
        if (Array.isArray(tjE.urls)) for (var uE = 0; uE < tjE.urls.length; uE++) pushE(tjE.urls[uE]);
        if (Array.isArray(tjE.data)) {
          for (var dE = 0; dE < tjE.data.length; dE++)
            if (tjE.data[dE]) pushE(tjE.data[dE].content_url || tjE.data[dE].url);
        }
        if (tjE.result) pushE(tjE.result.content_url || tjE.result.url);
        return outs;
      }
      var stE = String(tjE.status || "").toLowerCase();
      if (stE === "completed") {
        var urlsE = outUrlsE();
        if (!urlsE.length) {
          // 同 Omni 口径（2026年12月）：无成品地址非终态失败，不退款，等下轮或转 24h timeout
          bumpPendE("上游报生成完成但未返回成品地址，等待下轮重查（未退款）");
          return "pending";
        }
      }
      if (stE === "completed") {
        var proxyUrlE = urlsE[0];
        // 2026-11-24 站长拍板「所有模型按豆芽平台定价扣费，扣多不退、扣少补扣」：
        // 固定价结算 = 提交时锁定的平台预扣价，无差额；DMC 超分旧「按上游实际费用
        // 多退少补」条款废止（上游实费仅留在原始返回里可查）。
        var finalCostE = minCost;
        try {
          var lcolE = $app.findCollectionByNameOrId("api_logs");
          var lrE = new Record(lcolE);
          lrE.set("user", uid);
          lrE.set("key_id", keyId);
          lrE.set("key_prefix", keyPrefix);
          lrE.set("model", modelSlug);
          lrE.set("prompt_preview", promptPreview);
          lrE.set("cost", finalCostE);
          lrE.set("job_status", "success");
          lrE.set("result_url", proxyUrlE);
          lrE.set("upstream_cost", finalCostE);
          $app.save(lrE);
        } catch (_) {}
        // 成片自动展示：地址回填到提交时的预扣消费流水（同 Omni 分支口径）
        try {
          var tpzE =
            $app.findRecordsByFilter(
              "transactions",
              "job_id = {:j} && type = 'consume' && result_url = ''",
              "-created",
              2,
              0,
              { j: tid }
            ) || [];
          for (var pzE = 0; pzE < tpzE.length; pzE++) {
            tpzE[pzE].set("result_url", proxyUrlE);
            var rmE = String(tpzE[pzE].get("remark") || "");
            if (!rmE || rmE.indexOf("生成中") >= 0)
              tpzE[pzE].set("remark", "生成成功，点击查看成片");
            $app.save(tpzE[pzE]);
          }
        } catch (_) {}
        job.set("status", "settled");
        job.set("result_url", proxyUrlE);
        job.set("final_cost", finalCostE);
        job.set("upstream_cost", finalCostE);
        $app.save(job);
        return "settled";
      }
      if (stE === "failed") {
        var failMsgE = String((tjE.error && (tjE.error.message || tjE.error.code || tjE.error)) || tjE.message || "上游生成失败");
        try {
          var wuE = ensureUser(uid);
          if (wuE) {
            wuE.set("balance", Math.round((Number(wuE.get("balance")) + minCost) * 100) / 100);
            $app.save(wuE);
          }
          var krE = null;
          try { krE = $app.findRecordById("api_keys", keyId); } catch (_) {}
          if (krE) {
            krE.set(
              "used_quota",
              Math.max(0, Math.round((Number(krE.get("used_quota")) - minCost) * 100) / 100),
            );
            $app.save(krE);
          }
          var tcE = $app.findCollectionByNameOrId("transactions");
          var txE = new Record(tcE);
          txE.set("user", uid);
          txE.set("type", "refund");
          txE.set("amount", minCost);
          txE.set("model_slug", modelSlug);
          txE.set("job_id", tid);
          txE.set("remark", ("二春任务上游失败退款：" + failMsgE).substring(0, 100));
          $app.save(txE);
          var lcE = $app.findCollectionByNameOrId("api_logs");
          var lE = new Record(lcE);
          lE.set("user", uid);
          lE.set("key_id", keyId);
          lE.set("key_prefix", keyPrefix);
          lE.set("model", modelSlug);
          lE.set("prompt_preview", promptPreview);
          lE.set("cost", 0);
          lE.set("job_status", "failed");
          lE.set("error_message", failMsgE.substring(0, 300));
          $app.save(lE);
        } catch (_) {}
        markFailE(failMsgE);
        return "failed";
      }
      job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
      $app.save(job);
      return "pending";
    }


    var col = null;
    try {
      col = $app.findCollectionByNameOrId("video_pending_jobs");
    } catch (_) {
      col = null;
    }
    if (!col)
      return e.json(200, {
        ok: true,
        scanned: 0,
        settled: 0,
        failed: 0,
        pending: 0,
        note: "table_not_ready",
      });

    // 24 小时生命周期调度（2026年12月资损防控改版）：
    //  - 取消 retry_count 上限截断；只要 created 未满 24 小时就持续轮询。
    //  - 阶梯退避（按任务年龄 age 决定查询间隔，按 updated 距今判定是否到期；
    //    retry_count 为 0 的首次立即查）：不满 10 分钟每 tick 都查（最小间隔 15 秒）；
    //    10–60 分钟每 60 秒；1–6 小时每 300 秒；6–24 小时每 900 秒。
    //  - 未到退避间隔的任务只跳过本轮，不落库、不递增 retry_count。
    //  - created 满 24 小时：标 status='timeout' 停止轮询——绝不退款，last_error 写明需人工核对。
    //  - 先按 updated 升序预取 200 条再过滤到期任务，避免大量未到间隔的低频任务占满 cap 名额。
    // ?cap=N：轻量模式（搭车对账用），单轮最多实际发请求 N 条，控制请求延迟
    var capN = 100;
    try {
      var cq0 = String(e.request().url.query().get("cap") || "");
      if (/^[0-9]+$/.test(cq0)) capN = Math.max(1, Math.min(100, parseInt(cq0, 10)));
    } catch (_) {}
    var __rcNow = new Date().getTime();
    function __rcMs(rawR) {
      var sR = String(rawR || "").replace(" ", "T");
      var tR = new Date(sR).getTime();
      return isNaN(tR) ? 0 : tR;
    }
    var __rcDayMs = 24 * 60 * 60 * 1000;
    var cutoff = new Date(__rcNow - 2 * 60 * 1000).toISOString();
    var pendingAll =
      $app.findRecordsByFilter(
        "video_pending_jobs",
        "status={:s} && created<{:d}",
        "updated",
        200,
        0,
        { s: "pending", d: cutoff },
      ) || [];
    var pending = [];
    var timedOut = 0;
    for (var _pi = 0; _pi < pendingAll.length; _pi++) {
      var _pj = pendingAll[_pi];
      var _cMs = __rcMs(_pj.get("created"));
      if (_cMs === 0) {
        pending.push(_pj); // 时间戳解析失败：宁可多查不误杀
        if (pending.length >= capN) break;
        continue;
      }
      var _ageMs = __rcNow - _cMs;
      if (_ageMs >= __rcDayMs) {
        try {
          _pj.set("status", "timeout");
          _pj.set(
            "last_error",
            "生成任务超过24小时仍未终态，已停止自动轮询；未自动退款，需人工核对",
          );
          $app.save(_pj);
          timedOut++;
        } catch (_) {}
        continue;
      }
      if ((Number(_pj.get("retry_count")) || 0) > 0) {
        var _gapMs =
          _ageMs < 600000 ? 15000 : _ageMs < 3600000 ? 60000 : _ageMs < 21600000 ? 300000 : 900000;
        if (__rcNow - __rcMs(_pj.get("updated")) < _gapMs) continue; // 未到退避间隔，本轮跳过
      }
      pending.push(_pj);
      if (pending.length >= capN) break;
    }
    if (!pending.length)
      return e.json(200, { ok: true, scanned: 0, settled: 0, failed: 0, pending: 0, timed_out: timedOut });

    var upstreamBase = "";
    try {
      var mb = $app.findFirstRecordByData(
        "site_settings",
        "key",
        "DOUYAAI_MEDIA_UPSTREAM_BASE_URL",
      );
      if (mb) upstreamBase = String(mb.get("value") || "");
    } catch (_) {}
    if (!upstreamBase) {
      try {
        upstreamBase = String($os.getenv("DOUYAAI_MEDIA_UPSTREAM_BASE_URL") || "");
      } catch (_) {}
    }
    upstreamBase = String(upstreamBase || "https://www.runninghub.ai").replace(/\/+$/, "");

    var __resolveRhBase = "";
    function resolveRhKey(rhKeyId) {
      var k = "";
      __resolveRhBase = "";
      try {
        if (rhKeyId) {
          var kr = $app.findRecordById("rh_key_pool", String(rhKeyId));
          if (kr) {
            k = String(kr.get("key_value") || "");
            try {
              __resolveRhBase = String(kr.get("upstream_base") || "");
            } catch (_) {}
          }
        }
      } catch (_) {}
      // 兜底单钥已废除：任务记录的钥不存在就返回空，由调用方处理，绝不使用共享位置的单钥。
      return k;
    }
    function ensureUser(uid) {
      try {
        var r0 = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
        if (r0) return r0;
      } catch (_) {}
      try {
        var uc = $app.findCollectionByNameOrId("pocket_wallet_users");
        var nr = new Record(uc);
        nr.set("user", uid);
        nr.set("balance", 0);
        $app.save(nr);
        return nr;
      } catch (_) {
        return null;
      }
    }
    function collectUrl(v, outs) {
      if (!v) return;
      if (typeof v === "string") {
        var t = v.trim();
        if (/^https?:\/\//i.test(t)) outs.push(normUrl(t));
        return;
      }
      if (Array.isArray(v)) {
        for (var i = 0; i < v.length; i++) collectUrl(v[i], outs);
        return;
      }
      if (typeof v === "object") {
        var keys = [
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
          "videoUrl",
          "audioUrl",
          "path",
          "filePath",
        ];
        for (var ki = 0; ki < keys.length; ki++) {
          var vv = v[keys[ki]];
          if (typeof vv === "string" && vv) outs.push(normUrl(vv));
        }
      }
    }

    var settled = 0,
      failed = 0,
      stillPending = 0;
    for (var i = 0; i < pending.length; i++) {
      var job = pending[i];
      try {
        var tid = String(job.get("rh_task_id") || "");
        var __erModel = String(job.get("model") || "");
        // 2026年12月串台修复配套：本站出口任务号带 ec-/om-/gt- 渠道前缀，查上游用剥前缀的裸号；
        // 流水 job_id / token 表仍用存储全号（与提交端一致）；旧裸号记录按模型前缀判定（向后兼容）。
        var __recChan = "";
        if (/^ec-/.test(tid)) __recChan = "ec";
        else if (/^om-/.test(tid)) __recChan = "om";
        else if (/^gt-/.test(tid)) __recChan = "gt";
        else if (/^lgv-/.test(tid)) __recChan = "lgv";
        else if (/^lcv-/.test(tid)) __recChan = "lcv";
        else if (/^gv-/.test(tid)) __recChan = "gv";
        else if (/^hy-/.test(tid)) __recChan = "hy";
        else if (/^fc-/.test(tid)) __recChan = "fc";
        else if (/^hx-/.test(tid)) __recChan = "hx";
        var __tidRaw = __recChan ? tid.replace(/^(ec|om|gt|lgv|lcv|gv|hy|fc|hx)-/, "") : tid;
        if (
          __recChan === "lgv" ||
          __recChan === "lcv" ||
          __recChan === "gv" ||
          __recChan === "hy" ||
          __recChan === "fc" ||
          __recChan === "hx" ||
          (!__recChan && /^(lg|lec|gv|hy|fc|hx)-/i.test(__erModel))
        ) {
          var __nvRes = novaReconcileOne(job, tid, __erModel, __tidRaw);
          if (__nvRes === "settled") settled++;
          else if (__nvRes === "failed") failed++;
          else stillPending++;
          continue;
        }
        if (__recChan === "ec" || (!__recChan && /^erchun-/i.test(__erModel))) {
          var __ecRes = erchunReconcileOne(job, tid, __erModel, __tidRaw);
          if (__ecRes === "settled") settled++;
          else if (__ecRes === "failed") failed++;
          else stillPending++;
          continue;
        }
        if (__recChan === "om" || __recChan === "gt" || (!__recChan && /^(omni-|ag-)/.test(__erModel))) {
          var __erRes = omniReconcileOne(job, tid, __erModel, __tidRaw);
          if (__erRes === "settled") settled++;
          else if (__erRes === "failed") failed++;
          else stillPending++;
          continue;
        }
        var rhKey = resolveRhKey(String(job.get("rh_key_id") || ""));
        if (!rhKey) {
          job.set("last_error", "无可用上游 Key");
          job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
          $app.save(job);
          stillPending++;
          continue;
        }

        var qr = $http.send({
          url:
            (__resolveRhBase && __resolveRhBase !== "omni" && __resolveRhBase !== "erchun"
              ? String(__resolveRhBase).replace(/\/+$/, "")
              : upstreamBase) + "/openapi/v2/query",
          method: "POST",
          headers: { Authorization: "Bearer " + rhKey, "Content-Type": "application/json" },
          body: JSON.stringify({ taskId: tid }),
          timeout: 30,
        });
        var qraw = qr && typeof qr.raw === "string" ? qr.raw : "";
        var qj = null;
        try {
          qj = JSON.parse(qraw);
        } catch (_) {}
        if (!qj) {
          job.set("last_error", "上游返回非 JSON");
          job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
          $app.save(job);
          stillPending++;
          continue;
        }

        var st = String(qj.status || "RUNNING").toUpperCase();
        var uid = String(job.get("user") || "");
        var minCost = Number(job.get("min_cost")) || 0;
        var discount = Number(job.get("discount")) || 1.0;
        var modelSlug = String(job.get("model") || "");
        var mediaKind = String(job.get("media_kind") || "video") || "video";
        var thingLabel = mediaKind === "image" ? "图片" : "视频";
        // 加价倍数：Grok V1.5 按 1.5，其余 1.3
        var __ms = modelSlug.toLowerCase();
        var markup = 1; // 2026-10 平价透传：全部 1×        // 管理员固定价模型：一口价，最终结算锁定为预扣金额（不按上游实际成本浮动）
        var __rcFixed = false;
        try {
          var __rcRec = $app.findFirstRecordByData("model_pricing", "slug", __ms);
          if (
            __rcRec &&
            !!__rcRec.get("enabled") &&
            String(__rcRec.get("pricing_mode") || "auto") === "fixed"
          ) {
            __rcFixed = true;
          }
        } catch (_) {
          __rcFixed = false;
        }

        if (st === "SUCCESS") {
          var outs = [];
          collectUrl(qj.results || [], outs);
          if (!outs.length) collectUrl(qj.fileList || qj.file_list || [], outs);
          if (!outs.length) collectUrl(qj.outputs, outs);
          if (!outs.length && qj.data) collectUrl(qj.data, outs);
          if (!outs.length && qj.result) collectUrl(qj.result, outs);
          var seen = {};
          var uniq = [];
          for (var ui = 0; ui < outs.length; ui++) {
            if (!seen[outs[ui]]) {
              seen[outs[ui]] = 1;
              uniq.push(outs[ui]);
            }
          }
          var imgUrl = uniq.length ? uniq[0] : "";

          var upCost = 0;
          if (qj.usage && Number(qj.usage.thirdPartyConsumeMoney) > 0)
            upCost = Number(qj.usage.thirdPartyConsumeMoney);
          else if (qj.usage && Number(qj.usage.consumeMoney) > 0)
            upCost = Number(qj.usage.consumeMoney);
          // 严格按上游实付 ×1.5 结算（精确到 4 位小数，多退少补）；U 未回传不动账。
          var finalCost = minCost;
          var __u0G = Number(upCost) || 0;
          if (__u0G > 0) {
            finalCost = Math.round(__u0G * 1.5 * 10000) / 10000;
          }
          var diff = Math.round((finalCost - minCost) * 10000) / 10000;

          // 新版计费：统一从钱包结算差价（diff>0 补差扣款，diff<0 退差加款），并同步密钥已用量
          try {
            var u3 = ensureUser(uid);
            if (u3) {
              var b3 = Number(u3.get("balance")) || 0;
              u3.set("balance", Math.round((b3 - diff) * 100) / 100);
              $app.save(u3);
            }
            try {
              var keyRec = null;
              try {
                keyRec = $app.findRecordById("api_keys", String(job.get("key_id") || ""));
              } catch (_) {
                keyRec = null;
              }
              if (keyRec) {
                var qp = Number(keyRec.get("used_quota")) || 0;
                keyRec.set("used_quota", Math.max(0, Math.round((qp + diff) * 100) / 100));
                $app.save(keyRec);
              }
            } catch (_) {}
            if (Math.abs(diff) > 0.0001) {
              var tc = $app.findCollectionByNameOrId("transactions");
              var tr = new Record(tc);
              tr.set("user", uid);
              tr.set("type", diff > 0 ? "consume" : "refund");
              tr.set("amount", Math.abs(diff));
              tr.set("model_slug", modelSlug);
              tr.set("job_id", tid);
              if (imgUrl) tr.set("result_url", imgUrl);
              tr.set(
                "remark",
                diff > 0
                  ? thingLabel + "任务上游实际费用高于平台价，结算补差"
                  : "平台优惠活动退费",
              );
              $app.save(tr);
            }
          } catch (_) {}

          try {
            var lc = $app.findCollectionByNameOrId("api_logs");
            var lr = new Record(lc);
            lr.set("user", uid);
            lr.set("key_id", String(job.get("key_id") || "").substring(0, 40));
            lr.set("key_prefix", String(job.get("key_prefix") || ""));
            lr.set("model", modelSlug);
            lr.set("prompt_preview", String(job.get("prompt_preview") || "").substring(0, 200));
            lr.set("cost", finalCost);
            lr.set("job_status", "success");
            if (imgUrl) lr.set("result_url", imgUrl.substring(0, 2048));
            lr.set("upstream_cost", upCost || 0);
            lr.set("duration_ms", 0);
            try {
              lr.set("upstream_raw", JSON.stringify(qj).substring(0, 2000));
            } catch (_) {}
            $app.save(lr);
          } catch (_) {}

          // 成片自动展示：地址回填到提交时的预扣消费流水（同 Omni 分支口径）
          try {
            var tpzM =
              $app.findRecordsByFilter(
                "transactions",
                "job_id = {:j} && type = 'consume' && result_url = ''",
                "-created",
                2,
                0,
                { j: tid }
              ) || [];
            for (var pzM = 0; pzM < tpzM.length; pzM++) {
              tpzM[pzM].set("result_url", imgUrl);
              var rmM = String(tpzM[pzM].get("remark") || "");
              if (!rmM || rmM.indexOf("生成中") >= 0)
                tpzM[pzM].set("remark", "生成成功，点击查看成片");
              $app.save(tpzM[pzM]);
            }
          } catch (_) {}

          job.set("status", "settled");
          job.set("result_url", imgUrl);
          job.set("final_cost", finalCost);
          job.set("upstream_cost", upCost || 0);
          job.set("last_error", "");
          $app.save(job);
          // 释放该任务占用的通道在途计数（提交链路在转 pending 时保留了计数）
          try {
            var __rk0 = String(job.get("rh_key_id") || "");
            if (__rk0) {
              var __st0 = $app.store(),
                __ck0 = "rh_upstream_inflight:" + __rk0;
              var __n0 = Number(__st0.has(__ck0) ? __st0.get(__ck0) : 0) || 0;
              __st0.set(__ck0, Math.max(0, __n0 - 1));
            }
          } catch (_) {}
          settled++;
        } else if (st === "FAILED" || st === "CANCEL") {
          // 上游明确失败：退回预扣金额到钱包，并回退密钥已用量
          try {
            var u4 = ensureUser(uid);
            if (u4) {
              var b4 = Number(u4.get("balance")) || 0;
              u4.set("balance", Math.round((b4 + minCost) * 100) / 100);
              $app.save(u4);
            }
            try {
              var keyRec2 = null;
              try {
                keyRec2 = $app.findRecordById("api_keys", String(job.get("key_id") || ""));
              } catch (_) {
                keyRec2 = null;
              }
              if (keyRec2) {
                var qp2 = Number(keyRec2.get("used_quota")) || 0;
                keyRec2.set("used_quota", Math.max(0, Math.round((qp2 - minCost) * 100) / 100));
                $app.save(keyRec2);
              }
            } catch (_) {}
            var tc2 = $app.findCollectionByNameOrId("transactions");
            var tr2 = new Record(tc2);
            tr2.set("user", uid);
            tr2.set("type", "refund");
            tr2.set("amount", minCost);
            tr2.set("model_slug", modelSlug);
            tr2.set("job_id", tid);
            tr2.set("remark", thingLabel + "任务上游失败退款");
            $app.save(tr2);
          } catch (_) {}
          try {
            var lc2 = $app.findCollectionByNameOrId("api_logs");
            var lr2 = new Record(lc2);
            lr2.set("user", uid);
            lr2.set("key_id", String(job.get("key_id") || "").substring(0, 40));
            lr2.set("key_prefix", String(job.get("key_prefix") || ""));
            lr2.set("model", modelSlug);
            lr2.set("prompt_preview", String(job.get("prompt_preview") || "").substring(0, 200));
            lr2.set("cost", 0);
            lr2.set("job_status", "failed");
            lr2.set(
              "error_message",
              String(qj.errorMessage || qj.errorCode || "上游生成失败").substring(0, 500),
            );
            $app.save(lr2);
          } catch (_) {}
          var fem = String(qj.errorMessage || qj.errorCode || "上游生成失败").substring(0, 200);
          job.set("status", "failed");
          job.set("last_error", fem);
          $app.save(job);
          // 失败终态同样释放通道在途计数
          try {
            var __rkF = String(job.get("rh_key_id") || "");
            if (__rkF) {
              var __stF = $app.store(),
                __ckF = "rh_upstream_inflight:" + __rkF;
              var __nF = Number(__stF.has(__ckF) ? __stF.get(__ckF) : 0) || 0;
              __stF.set(__ckF, Math.max(0, __nF - 1));
            }
          } catch (_) {}
          failed++;
        } else {
          job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
          try {
            job.set("last_error", String(qj.errorMessage || st).substring(0, 200));
          } catch (_) {}
          $app.save(job);
          stillPending++;
        }
      } catch (perr) {
        try {
          job.set("last_error", String((perr && perr.message) || perr).substring(0, 200));
          job.set("retry_count", Number(job.get("retry_count") || 0) + 1);
          $app.save(job);
          stillPending++;
        } catch (_) {}
      }
    }
    return e.json(200, {
      ok: true,
      scanned: pending.length,
      settled: settled,
      failed: failed,
      pending: stillPending,
      timed_out: timedOut,
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "reconcile_failed", message: m, fingerprint: m.substring(0, 80) });
  }
});

// ---------- GET /api/admin/video-reconcile/pending (查待结算列表，排查用) ----------
routerAdd("GET", "/api/admin/video-reconcile/pending", function (e) {
  function readDb(key) {
    try {
      var rec = $app.findFirstRecordByData("site_settings", "key", key);
      if (!rec) return null;
      return String(rec.get("value") == null ? "" : rec.get("value"));
    } catch (_) {
      return null;
    }
  }
  function requireAdmin() {
    var h = e.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var db = readDb("ADMIN_PASSWORD");
      if (db !== null && String(db).length > 0) expected = String(db);
      else {
        var env = $os.getenv("ADMIN_PASSWORD");
        if (env !== null && String(env).length > 0) expected = String(env);
      }
    } catch (_) {}
    if (String(pwd) === String(expected)) return true;
    // 内部对账通道：与 run 路由同一标记（清单只含任务号/状态/计数，不泄密钥）
    try {
      var tick1 = h["x_internal_tick"] || h["x-internal-tick"] || "";
      if (String(tick1) === "dyc-tick-2026") return true;
    } catch (_) {}
    return false;
  }
  try {
    if (!requireAdmin()) return e.json(401, { error: "admin_required" });
    var q = e.requestInfo().query || {};
    var status = String(q.status || "pending");
    var recs =
      $app.findRecordsByFilter("video_pending_jobs", "status={:s}", "-created", 100, 0, {
        s: status,
      }) || [];
    var items = [];
    for (var i = 0; i < recs.length; i++) {
      var r = recs[i];
      items.push({
        id: r.id,
        rh_task_id: String(r.get("rh_task_id") || ""),
        user: String(r.get("user") || ""),
        model: String(r.get("model") || ""),
        min_cost: Number(r.get("min_cost")) || 0,
        prepaid: !!r.get("prepaid"),
        retry_count: Number(r.get("retry_count")) || 0,
        last_error: String(r.get("last_error") || ""),
        created: r.get("created") || "",
      });
    }
    return e.json(200, { ok: true, count: items.length, items: items });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "list_failed", message: m, fingerprint: m.substring(0, 80) });
  }
});

// ---------- 内置对账心跳 ----------
// 本分支（PocketBase 0.38 定制版）实测：cronAdd 注册不报错但定时器从不触发，
// Goja 也没有 setInterval。因此取片对账由「流量搭车」驱动：
// 客户查询任务 / 提交新任务的请求会复制调用下方 __reconHeartbeat0 的同款逻辑，
// 经内部标记头触发一轮轻量对账（?cap=3，2 分钟节流）。cronAdd 保留注册——
// 若平台修复定时器则自动恢复 5 分钟全量轮，两者幂等共存。
function __reconTickFull() {
  try {
    $http.send({
      url: "http://127.0.0.1:7000/api/admin/video-reconcile/run",
      method: "POST",
      headers: { "x_internal_tick": "dyc-tick-2026" },
      timeout: 240,
    });
  } catch (_) {}
}
try {
  // 本分支实测：cron 回调在全新 Goja VM 中执行，看不到文件作用域函数
  // （2026-11-16 起持续 ReferenceError: __reconTickFull is not defined，
  //   每 5 分钟失败一次）。因此回调体内直接内联同款请求，不再引用外部函数。
  // 周期固定 5 分钟（满足 >=5min 约定）；热重载时同名 id 幂等覆盖，
  // 本任务仅自触发一次内部 HTTP，不与前端 poll 抢 VM。
  // 2026年12月资损防控：定时周期受平台校验强制 >=5min 保持不动；分钟级低延迟
  // 由流量搭车路径（api_v1 提交/查询触发，节流 20 秒、cap=15）+ 每分钟常驻 python 对账
  // 服务 + 本文件取单侧 24 小时阶梯退避共同保证。
  cronAdd("dyc_video_reconcile", "*/5 * * * *", function () {
    try {
      $http.send({
        url: "http://127.0.0.1:7000/api/admin/video-reconcile/run",
        method: "POST",
        headers: { "x_internal_tick": "dyc-tick-2026" },
        timeout: 240,
      });
    } catch (_) {}
  });
} catch (_) {}
