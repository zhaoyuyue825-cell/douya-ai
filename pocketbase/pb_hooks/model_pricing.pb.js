/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/model_pricing.pb.js — 模型定价覆盖表 + 管理员专用定价接口
//
// 每条记录 = 某个模型 slug 的定价覆盖：
//   enabled=false        → 下架（调用直接拒绝）
//   pricing_mode="fixed" → 自定义固定价（按张/按次模型 sell_price；按秒视频 sell_per_sec/秒（也可 sell_price 一口价）；文本 text_in/text_out 每千 token，min_charge 单次保底）
//   按次收费：计费单位为「次」的模型（如 Seedance 2.5 特价按次、2.0 漫剧特价）填 sell_price 即每次售价，
//   同步链路与超时对账都锁定该价结算，不随上游渠道成本浮动；unit 字段记录该模型的计费单位供后台展示。
//   pricing_mode="auto"  → 恢复系统默认加价（记录仅用于显式标记，不覆盖价格）
// 没有记录的模型一律走系统默认计费逻辑，零影响。
//
// 安全：所有写操作必须带 x-admin-password（与系统设置同一套管理员密码）。
// Goja 坑：顶层 function 在 routerAdd 回调内不可见，helper 必须在每个回调内内联。
// 计费热路径不经过这些 HTTP 路由，直接查本表。

onBootstrap(function (e) {
  e.next();
  try {
    var col = null;
    try {
      col = $app.findCollectionByNameOrId("model_pricing");
    } catch (_) {
      col = null;
    }
    if (!col) {
      col = new Collection({
        type: "base",
        name: "model_pricing",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "slug", type: "text", required: true, max: 120 },
          { name: "kind", type: "text", max: 20 },
          { name: "billing_unit", type: "text", max: 16 },
          { name: "cn_name", type: "text", max: 120 },
          { name: "enabled", type: "bool" },
          { name: "pricing_mode", type: "text", max: 10 },
          { name: "sell_price", type: "number", min: 0 },
          { name: "sell_per_sec", type: "number", min: 0 },
          { name: "text_in", type: "number", min: 0 },
          { name: "text_out", type: "number", min: 0 },
          { name: "min_charge", type: "number", min: 0 },
          { name: "success_rate", type: "number", min: 0, max: 100 },
          { name: "success_count", type: "number", min: 0 },
          { name: "total_count", type: "number", min: 0 },
          { name: "rate_source", type: "text", max: 20 },
          { name: "rate_synced_at", type: "text", max: 40 },
          { name: "note", type: "text", max: 200 },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
        indexes: ["CREATE UNIQUE INDEX idx_model_pricing_slug ON model_pricing (slug)"],
      });
      $app.save(col);
    } else {
      // 老表补 billing_unit 字段（记录按次/按秒/按张，下架后重进编辑框也不会认错计费方式）
      var __hasBU = false;
      try {
        __hasBU = !!col.fields.getByName("billing_unit");
      } catch (_) {
        try {
          for (var __fi = 0; __fi < col.fields.length; __fi++) {
            if (String(col.fields[__fi].name) === "billing_unit") __hasBU = true;
          }
        } catch (_2) {}
      }
      if (!__hasBU) {
        try {
          col.fields.add(new Field({ name: "billing_unit", type: "text", max: 16 }));
          $app.save(col);
        } catch (_3) {}
      }
      // 老表补「成功率」统计字段：success_rate(0-100)/success_count/total_count/
      // rate_source(local_stats|upstream)/rate_synced_at(ISO 时间)。
      // total_count=0 或 rate_synced_at 为空 = 从未同步 → 前端显示「暂无数据」，与真 0% 区分。
      var __rateCols = [
        { name: "success_rate", type: "number", min: 0, max: 100 },
        { name: "success_count", type: "number", min: 0 },
        { name: "total_count", type: "number", min: 0 },
        { name: "rate_source", type: "text", max: 20 },
        { name: "rate_synced_at", type: "text", max: 40 },
      ];
      for (var __rci = 0; __rci < __rateCols.length; __rci++) {
        var __rc = __rateCols[__rci];
        var __hasRC = false;
        try {
          __hasRC = !!col.fields.getByName(__rc.name);
        } catch (_) {
          __hasRC = false;
          try {
            for (var __rj = 0; __rj < col.fields.length; __rj++) {
              if (String(col.fields[__rj].name) === __rc.name) __hasRC = true;
            }
          } catch (_4) {}
        }
        if (!__hasRC) {
          try {
            col.fields.add(new Field(__rc));
            $app.save(col);
          } catch (_5) {}
        }
      }
    }
  } catch (err) {
    try {
      $app.logger().error("model_pricing bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// 一次性兜底下架：Omni 上游（yf.token6688.com）渠道模型暂时全部暂停。
// 只在「该模型完全没有定价记录」时补建下架记录；若管理员已在后台重新上架
// （记录存在且 enabled=true），本逻辑不会覆盖，随时可在后台恢复。
// 2026年12月 目录收敛：原 __OMNI_SEED 兜底（omni-tt-image-2 系、nanobanana、
// veo31/veo4/grok-manju、wan27-video 共 9 条非保留货号）已随硬编码目录一并移除，
// 不再于启动时向 model_pricing 表补写；表内既有记录保持不动。
// GET /api/admin/pricing — 列出全部定价覆盖（管理员）
routerAdd("GET", "/api/admin/pricing", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  function requireAdmin() {
    try {
      var h = c.requestInfo().headers || {};
      var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
      var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
      var dbPwd = null;
      try {
        var sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (sr) dbPwd = String(sr.get("value") || "");
      } catch (_) {
        dbPwd = null;
      }
      if (dbPwd) expected = dbPwd;
      else {
        try {
          var env = $os.getenv("ADMIN_PASSWORD");
          if (env) expected = String(env);
        } catch (_) {}
      }
      return String(pwd) === String(expected) && String(pwd).length > 0;
    } catch (_) {
      return false;
    }
  }
  function exp(rec) {
    // 未同步（rate_synced_at 为空）或零样本（total_count=0）→ success_rate=null，
    // 前端渲染「暂无数据」；只有同步过且有样本才回数值，与真 0% 严格区分。
    var syncedAt = String(rec.get("rate_synced_at") || "");
    var totN = Number(rec.get("total_count")) || 0;
    var hasRate = syncedAt !== "" && totN > 0;
    return {
      id: rec.id,
      slug: String(rec.get("slug") || ""),
      kind: String(rec.get("kind") || ""),
      billing_unit: String(rec.get("billing_unit") || ""),
      cn_name: String(rec.get("cn_name") || ""),
      enabled: !!rec.get("enabled"),
      pricing_mode: String(rec.get("pricing_mode") || "auto"),
      sell_price: Number(rec.get("sell_price")) || 0,
      sell_per_sec: Number(rec.get("sell_per_sec")) || 0,
      text_in: Number(rec.get("text_in")) || 0,
      text_out: Number(rec.get("text_out")) || 0,
      min_charge: Number(rec.get("min_charge")) || 0,
      note: String(rec.get("note") || ""),
      updated: rec.get("updated") || "",
      success_rate: hasRate ? Math.round((Number(rec.get("success_rate")) || 0) * 10) / 10 : null,
      success_count: Number(rec.get("success_count")) || 0,
      total_count: totN,
      rate_source: String(rec.get("rate_source") || ""),
      rate_synced_at: syncedAt,
    };
  }
  try {
    if (!requireAdmin()) return c.json(401, { error: "admin_required" });
    var recs = [];
    try {
      recs = $app.findRecordsByFilter("model_pricing", "", "slug", 500, 0) || [];
    } catch (_) {
      recs = [];
    }
    var items = [];
    for (var i = 0; i < recs.length; i++) items.push(exp(recs[i]));
    return c.json(200, { ok: true, items: items });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "pricing_list_failed", message: m, fingerprint: fp(m) });
  }
});

// POST /api/admin/pricing/upsert — 按 slug 保存覆盖（管理员）
routerAdd("POST", "/api/admin/pricing/upsert", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  function requireAdmin() {
    try {
      var h = c.requestInfo().headers || {};
      var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
      var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
      var dbPwd = null;
      try {
        var sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (sr) dbPwd = String(sr.get("value") || "");
      } catch (_) {
        dbPwd = null;
      }
      if (dbPwd) expected = dbPwd;
      else {
        try {
          var env = $os.getenv("ADMIN_PASSWORD");
          if (env) expected = String(env);
        } catch (_) {}
      }
      return String(pwd) === String(expected) && String(pwd).length > 0;
    } catch (_) {
      return false;
    }
  }
  function num(v) {
    var n = Number(v);
    if (!isFinite(n) || n < 0) return 0;
    return Math.round(n * 100000) / 100000;
  }
  function exp(rec) {
    // 未同步（rate_synced_at 为空）或零样本（total_count=0）→ success_rate=null，
    // 前端渲染「暂无数据」；只有同步过且有样本才回数值，与真 0% 严格区分。
    var syncedAt = String(rec.get("rate_synced_at") || "");
    var totN = Number(rec.get("total_count")) || 0;
    var hasRate = syncedAt !== "" && totN > 0;
    return {
      id: rec.id,
      slug: String(rec.get("slug") || ""),
      kind: String(rec.get("kind") || ""),
      billing_unit: String(rec.get("billing_unit") || ""),
      cn_name: String(rec.get("cn_name") || ""),
      enabled: !!rec.get("enabled"),
      pricing_mode: String(rec.get("pricing_mode") || "auto"),
      sell_price: Number(rec.get("sell_price")) || 0,
      sell_per_sec: Number(rec.get("sell_per_sec")) || 0,
      text_in: Number(rec.get("text_in")) || 0,
      text_out: Number(rec.get("text_out")) || 0,
      min_charge: Number(rec.get("min_charge")) || 0,
      note: String(rec.get("note") || ""),
      updated: rec.get("updated") || "",
      success_rate: hasRate ? Math.round((Number(rec.get("success_rate")) || 0) * 10) / 10 : null,
      success_count: Number(rec.get("success_count")) || 0,
      total_count: totN,
      rate_source: String(rec.get("rate_source") || ""),
      rate_synced_at: syncedAt,
    };
  }
  try {
    if (!requireAdmin()) return c.json(401, { error: "admin_required" });
    var body = c.requestInfo().body || {};
    var slug = String(body.slug || "").trim().toLowerCase();
    if (!slug) return c.json(400, { error: "slug_required", message: "缺少模型标识" });

    var mode = String(body.pricing_mode || "fixed").toLowerCase();
    if (mode !== "fixed" && mode !== "auto") mode = "fixed";

    var col = null;
    try {
      col = $app.findCollectionByNameOrId("model_pricing");
    } catch (_) {
      col = null;
    }
    if (!col) return c.json(500, { error: "collection_missing", message: "定价表未初始化" });

    var rec = null;
    try {
      rec = $app.findFirstRecordByData("model_pricing", "slug", slug);
    } catch (_) {
      rec = null;
    }
    var isNew = !rec;
    if (!rec) {
      rec = new Record(col);
      rec.set("slug", slug);
    }
    // 「未传字段保留原值」：只改 cn_name（行内改名）或只翻 enabled（上下架）时，
    // 不得重置上下架状态、定价模式与价格；新记录才落默认值（上架 + fixed + 价格 0）。
    if (body.kind !== undefined) rec.set("kind", String(body.kind || ""));
    if (body.unit !== undefined) rec.set("billing_unit", String(body.unit || "").substring(0, 16));
    if (body.cn_name !== undefined) rec.set("cn_name", String(body.cn_name || "").substring(0, 120));
    if (isNew || body.enabled !== undefined) rec.set("enabled", body.enabled === undefined ? true : !!body.enabled);
    if (isNew || body.pricing_mode !== undefined) rec.set("pricing_mode", mode);
    if (isNew || body.sell_price !== undefined) rec.set("sell_price", num(body.sell_price));
    if (isNew || body.sell_per_sec !== undefined) rec.set("sell_per_sec", num(body.sell_per_sec));
    if (isNew || body.text_in !== undefined) rec.set("text_in", num(body.text_in));
    if (isNew || body.text_out !== undefined) rec.set("text_out", num(body.text_out));
    if (isNew || body.min_charge !== undefined) rec.set("min_charge", num(body.min_charge));
    if (body.note !== undefined) rec.set("note", String(body.note || "").substring(0, 200));
    $app.save(rec);
    return c.json(200, { ok: true, item: exp(rec) });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "pricing_save_failed", message: m, fingerprint: fp(m) });
  }
});

// POST /api/admin/pricing/reset — 删除覆盖、恢复系统默认（管理员）
routerAdd("POST", "/api/admin/pricing/reset", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  function requireAdmin() {
    try {
      var h = c.requestInfo().headers || {};
      var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
      var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
      var dbPwd = null;
      try {
        var sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (sr) dbPwd = String(sr.get("value") || "");
      } catch (_) {
        dbPwd = null;
      }
      if (dbPwd) expected = dbPwd;
      else {
        try {
          var env = $os.getenv("ADMIN_PASSWORD");
          if (env) expected = String(env);
        } catch (_) {}
      }
      return String(pwd) === String(expected) && String(pwd).length > 0;
    } catch (_) {
      return false;
    }
  }
  try {
    if (!requireAdmin()) return c.json(401, { error: "admin_required" });
    var body = c.requestInfo().body || {};
    var slug = String(body.slug || "").trim().toLowerCase();
    if (!slug) return c.json(400, { error: "slug_required", message: "缺少模型标识" });
    var rec = null;
    try {
      rec = $app.findFirstRecordByData("model_pricing", "slug", slug);
    } catch (_) {
      rec = null;
    }
    if (rec) {
      $app.delete(rec);
      return c.json(200, { ok: true, reset: true });
    }
    return c.json(200, { ok: true, reset: false });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "pricing_reset_failed", message: m, fingerprint: fp(m) });
  }
});

// POST /api/admin/pricing/sync-success-rate — 同步各模型上游成功率（管理员）
//
// 上游检查结论（2026年12月）：逐个核对了 pb_hooks 全部渠道脚本的出站接口
// （全能渠道 / 贰春 / GT 直连 / lecapi(NovaAPI) / 1a2 文本聚合 / minimax 语音），
// 全部是「提交任务 → 轮询任务」式 API，没有任何一家提供模型成功率统计端点，
// 因此 upstream_supported 恒为 false，统一走本地统计（api_logs + transactions，
// 最近 30 天、每模型最多 500 条样本）。日后某渠道若提供成功率接口，在
// collectUpstreamRates() 里补实现并把 rate_source 改回 "upstream" 即可。
routerAdd("POST", "/api/admin/pricing/sync-success-rate", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  function requireAdmin() {
    try {
      var h = c.requestInfo().headers || {};
      var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
      var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
      var dbPwd = null;
      try {
        var sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (sr) dbPwd = String(sr.get("value") || "");
      } catch (_) {
        dbPwd = null;
      }
      if (dbPwd) expected = dbPwd;
      else {
        try {
          var env = $os.getenv("ADMIN_PASSWORD");
          if (env) expected = String(env);
        } catch (_) {}
      }
      return String(pwd) === String(expected) && String(pwd).length > 0;
    } catch (_) {
      return false;
    }
  }
  try {
    if (!requireAdmin()) return c.json(401, { error: "admin_required" });
    var col = null;
    try {
      col = $app.findCollectionByNameOrId("model_pricing");
    } catch (_) {
      col = null;
    }
    if (!col) return c.json(500, { error: "collection_missing", message: "定价表未初始化" });

    // —— 上游成功率接口（当前所有渠道均无，保留占位供未来接入）——
    function collectUpstreamRates() {
      return null; // {slugLower: ratePercent} | null（null=上游不支持）
    }

    // —— 本地统计口径 ——
    // api_logs.job_status：success=成功、failed=失败；duplicate/insufficient_balance/
    //   quota_exceeded 属「未开跑」不计入分母。
    // transactions（补 api_logs 未覆盖的文本/语音等链路）：
    //   type=consume 且 remark 含「成功」且不含「退款」= 成功；type=refund = 失败。
    // 两表对同一任务会对称双计（成功与失败都双计），比例口径无偏。
    var PER_MODEL_CAP = 500;
    var counts = {}; // slugLower -> {ok, bad}
    function bump(slugOrRec, ok) {
      var k = String(slugOrRec || "").trim().toLowerCase();
      if (!k) return;
      if (!counts[k]) counts[k] = { ok: 0, bad: 0 };
      var t = counts[k];
      if (t.ok + t.bad >= PER_MODEL_CAP) return;
      if (ok) t.ok++;
      else t.bad++;
    }
    var cutoff = new Date(new Date().getTime() - 30 * 24 * 3600 * 1000)
      .toISOString()
      .replace("T", " ")
      .substring(0, 19);
    try {
      var logs = $app.findRecordsByFilter("api_logs", "created>='" + cutoff + "'", "-created", 2000, 0) || [];
      for (var li = 0; li < logs.length; li++) {
        var st = String(logs[li].get("job_status") || "");
        if (st === "success") bump(logs[li].get("model"), true);
        else if (st === "failed") bump(logs[li].get("model"), false);
      }
    } catch (_) {}
    try {
      var txs = $app.findRecordsByFilter("transactions", "created>='" + cutoff + "'", "-created", 3000, 0) || [];
      for (var ti = 0; ti < txs.length; ti++) {
        var ty = String(txs[ti].get("type") || "");
        var rm = String(txs[ti].get("remark") || "");
        if (ty === "consume" && rm.indexOf("成功") >= 0 && rm.indexOf("退款") < 0) bump(txs[ti].get("model_slug"), true);
        else if (ty === "refund") bump(txs[ti].get("model_slug"), false);
      }
    } catch (_) {}

    var upstream = collectUpstreamRates();
    var recs = [];
    try {
      recs = $app.findRecordsByFilter("model_pricing", "", "slug", 500, 0) || [];
    } catch (_) {
      recs = [];
    }
    var nowIso = new Date().toISOString();
    var synced = 0, withData = 0, noData = 0;
    var items = [];
    for (var i = 0; i < recs.length; i++) {
      var rec = recs[i];
      var slugL = String(rec.get("slug") || "").toLowerCase();
      var okN = 0, badN = 0, src = "local_stats";
      if (upstream && upstream[slugL] !== undefined) {
        okN = 1; badN = 0;
        rec.set("success_rate", Math.round(Number(upstream[slugL]) * 10) / 10);
        src = "upstream";
      } else {
        var t = counts[slugL];
        okN = t ? t.ok : 0;
        badN = t ? t.bad : 0;
      }
      var tot = okN + badN;
      if (src === "local_stats") rec.set("success_rate", tot > 0 ? Math.round((okN / tot) * 1000) / 10 : 0);
      rec.set("success_count", okN);
      rec.set("total_count", tot);
      rec.set("rate_source", src);
      rec.set("rate_synced_at", nowIso);
      try {
        $app.save(rec);
        synced++;
      } catch (_) {}
      if (tot > 0) withData++;
      else noData++;
      items.push({
        slug: slugL,
        success_rate: tot > 0 ? Math.round((okN / tot) * 1000) / 10 : null,
        total_count: tot,
        source: src,
      });
    }
    return c.json(200, {
      ok: true,
      synced: synced,
      upstream_supported: false,
      summary: { with_data: withData, no_data: noData, window_days: 30, per_model_cap: PER_MODEL_CAP },
      items: items,
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "rate_sync_failed", message: m, fingerprint: fp(m) });
  }
});

// 2026年12月 目录收敛：omni-sd20-9tu（非保留货号）启动占位一并移除，不再补写表。
// GT 2.5 Sunburst 高端生图（全能直连）占位：上游未公开单价，目录不展示（enabled=false），
// 等站长在定价里填「每张售价」并上架。热路径另有 needFixed 守卫双保险：没设价直接拒提交。
onBootstrap(function (e) {
  e.next();
  try {
    var col = null;
    try {
      col = $app.findCollectionByNameOrId("model_pricing");
    } catch (_) {
      col = null;
    }
    if (!col) return;
    var existing = null;
    try {
      existing = $app.findFirstRecordByData("model_pricing", "slug", "omni-gtimg25-sunburst");
    } catch (_) {
      existing = null;
    }
    if (existing) return;
    var rec = new Record(col);
    rec.set("slug", "omni-gtimg25-sunburst");
    rec.set("kind", "image");
    rec.set("billing_unit", "call");
    rec.set("cn_name", "G-2.5 Sunburst 高端生图");
    rec.set("enabled", false);
    rec.set("pricing_mode", "fixed");
    rec.set("sell_price", 0);
    rec.set("note", "全能直连高端生图：请先填「每张售价」再上架（未定价前调用会被拒绝）");
    $app.save(rec);
  } catch (err) {
    try {
      $app.logger().error("gtimg25-sunburst seed bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// GT 2.6 Sunburst 高端生图（全能直连，2026-11-18 接入，只同步 zqpl 渠道）占位：上游单价未公开，目录不展示（enabled=false），
// 等站长在定价里填「每张售价」并上架。热路径另有 needFixed 守卫双保险：没设价直接拒提交。
onBootstrap(function (e) {
  e.next();
  try {
    var col = null;
    try {
      col = $app.findCollectionByNameOrId("model_pricing");
    } catch (_) {
      col = null;
    }
    if (!col) return;
    var existing = null;
    try {
      existing = $app.findFirstRecordByData("model_pricing", "slug", "omni-gtimg26-sunburst");
    } catch (_) {
      existing = null;
    }
    if (existing) return;
    var rec = new Record(col);
    rec.set("slug", "omni-gtimg26-sunburst");
    rec.set("kind", "image");
    rec.set("billing_unit", "call");
    rec.set("cn_name", "G-2.6 Sunburst 高端生图");
    rec.set("enabled", false);
    rec.set("pricing_mode", "fixed");
    rec.set("sell_price", 0);
    rec.set("note", "全能直连高端生图（zqpl 渠道）：请先填「每张售价」再上架（未定价前调用会被拒绝）");
    $app.save(rec);
  } catch (err) {
    try {
      $app.logger().error("gtimg26-sunburst seed bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// GT 2.6 Flare 快速生图（全能直连，2026-11-18 接入，只同步 zqpl 渠道）占位：上游单价未公开，目录不展示（enabled=false），
// 等站长在定价里填「每张售价」并上架。热路径另有 needFixed 守卫双保险：没设价直接拒提交。
onBootstrap(function (e) {
  e.next();
  try {
    var col = null;
    try {
      col = $app.findCollectionByNameOrId("model_pricing");
    } catch (_) {
      col = null;
    }
    if (!col) return;
    var existing = null;
    try {
      existing = $app.findFirstRecordByData("model_pricing", "slug", "omni-gtimg26-flare");
    } catch (_) {
      existing = null;
    }
    if (existing) return;
    var rec = new Record(col);
    rec.set("slug", "omni-gtimg26-flare");
    rec.set("kind", "image");
    rec.set("billing_unit", "call");
    rec.set("cn_name", "G-2.6 Flare 快速生图");
    rec.set("enabled", false);
    rec.set("pricing_mode", "fixed");
    rec.set("sell_price", 0);
    rec.set("note", "全能直连快速生图（zqpl 渠道）：请先填「每张售价」再上架（未定价前调用会被拒绝）");
    $app.save(rec);
  } catch (err) {
    try {
      $app.logger().error("gtimg26-flare seed bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});
