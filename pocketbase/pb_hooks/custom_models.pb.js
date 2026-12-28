/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/custom_models.pb.js — 自定义模型登记（站长后台「模型管理」入口，2026年12月20日接入）
// 站长在后台填入调用信息（渠道/上游模型号/参数/售价），记录进 custom_models 表即完成上架：
// api_v1.pb.js 的目录展示、下单校验、模型元数据三处，以及 video_reconcile.pb.js 的对账表，
// 都会在请求进来时把本表 enabled 的记录合并进去，完全复用现有六条视频渠道协议
// （YF 全能 / lecapi / genvi / HY 幻境 / A创作 / 慧心）的下单、查询、恢复、超时对账链路。
// 新渠道（新站点协议）仍不可通过本表接入——那需要新的协议代码，走正常接入流程。
// Goja 约束（PB 0.38 实测）：路由回调执行时看不到文件顶层与其他闭包的函数/变量，
// 因此渠道清单、前缀映射、admin 校验与归一 helper 全部在每条回调体内部内联（自包含）。

onBootstrap(function (e) {
  e.next();
  try {
    var CM_CHANNELS = ["omni", "lec", "gv", "hy", "fc", "hx"];
    var col = null;
    try {
      col = $app.findCollectionByNameOrId("custom_models");
    } catch (_) {
      col = null;
    }
    if (!col) {
      col = new Collection({
        type: "base",
        name: "custom_models",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "slug", type: "text", required: true, max: 90 },
          { name: "cn_name", type: "text", required: true, max: 80 },
          { name: "channel", type: "select", required: true, maxSelect: 1, values: CM_CHANNELS },
          { name: "up_model", type: "text", required: true, max: 120 },
          { name: "unit", type: "select", required: true, maxSelect: 1, values: ["call", "second"] },
          { name: "res_options", type: "json" },
          { name: "res_def", type: "text", max: 20 },
          { name: "ratio_options", type: "json" },
          { name: "ratio_def", type: "text", max: 20 },
          { name: "dures", type: "json" },
          { name: "prices", type: "json" },
          { name: "max_img", type: "number" },
          { name: "max_aud", type: "number" },
          { name: "max_vid", type: "number" },
          { name: "max_ref_total", type: "number" },
          { name: "max_prompt", type: "number" },
          { name: "rate_cost", type: "number" },
          { name: "enabled", type: "bool" },
          { name: "note", type: "text", max: 300 },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
        indexes: ["CREATE UNIQUE INDEX idx_cm_slug ON custom_models (slug)"],
      });
      $app.save(col);
    } else {
      // 字段补齐迁移：老记录缺新字段时按需补列（与 erchun_models 同套路）
      try {
        var changed = false;
        function hasF(name) {
          try {
            for (var i = 0; i < col.fields.length; i++) {
              if (String(col.fields[i].name) === String(name)) return true;
            }
          } catch (_) {}
          return false;
        }
        var need = [
          ["res_options", "json"], ["res_def", "text"], ["ratio_options", "json"], ["ratio_def", "text"],
          ["dures", "json"], ["prices", "json"], ["max_img", "number"], ["max_aud", "number"],
          ["max_vid", "number"], ["max_ref_total", "number"], ["max_prompt", "number"],
          ["rate_cost", "number"], ["enabled", "bool"], ["note", "text"],
        ];
        for (var fi = 0; fi < need.length; fi++) {
          if (hasF(need[fi][0])) continue;
          var t0 = need[fi][1];
          if (t0 === "json") col.fields.add(new Field({ name: need[fi][0], type: "json" }));
          else if (t0 === "number") col.fields.add(new Field({ name: need[fi][0], type: "number" }));
          else if (t0 === "bool") col.fields.add(new Field({ name: need[fi][0], type: "bool" }));
          else col.fields.add(new Field({ name: need[fi][0], type: "text", max: 300 }));
          changed = true;
        }
        if (changed) $app.save(col);
      } catch (_) {}
    }
  } catch (err) {
    try {
      $app.logger().error("[custom_models] bootstrap failed: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// ===== 管理员接口（x-admin-password 鉴权，与后台其他接口同口径）=====

// GET /api/admin/custom-models — 列出全部自定义模型（含停用）
routerAdd("GET", "/api/admin/custom-models", function (c) {
  try {
    var CM_CHANNEL_CN = { omni: "YF 全能渠道", lec: "lecapi 新视频渠道", gv: "genvi 渠道", hy: "HY 幻境渠道", fc: "A创作渠道", hx: "慧心渠道" };
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
      if (sr && String(sr.get("value") || "")) expected = String(sr.get("value"));
      else expected = String($os.getenv("ADMIN_PASSWORD") || expected);
    } catch (_) {}
    if (!pwd || String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var recs = [];
    try {
      recs = $app.findRecordsByFilter("custom_models", "", "-created", 200, 0) || [];
    } catch (_) {
      recs = [];
    }
    var items = [];
    for (var i = 0; i < recs.length; i++) {
      var r = recs[i];
      var chStr = String(r.get("channel") || "");
      var pricesObj = {};
      try {
        var pj = JSON.parse(String(r.get("prices") || "{}"));
        if (pj && typeof pj === "object") pricesObj = pj;
      } catch (_) {}
      var enb = true;
      try { enb = r.get("enabled") !== false; } catch (_) { enb = true; }
      items.push({
        id: String(r.id || ""),
        slug: String(r.get("slug") || ""),
        cn_name: String(r.get("cn_name") || ""),
        channel: chStr,
        channel_cn: CM_CHANNEL_CN[chStr] || chStr,
        up_model: String(r.get("up_model") || ""),
        unit: String(r.get("unit") || "call"),
        res_options: (function () { try { var a = JSON.parse(String(r.get("res_options") || "[]")); return Array.isArray(a) ? a : []; } catch (_) { return []; } })(),
        res_def: String(r.get("res_def") || ""),
        ratio_options: (function () { try { var a = JSON.parse(String(r.get("ratio_options") || "[]")); return Array.isArray(a) ? a : []; } catch (_) { return []; } })(),
        ratio_def: String(r.get("ratio_def") || ""),
        dures: (function () { try { var a = JSON.parse(String(r.get("dures") || "[]")); return Array.isArray(a) ? a : []; } catch (_) { return []; } })(),
        prices: pricesObj,
        max_img: Number(r.get("max_img")) || 0,
        max_aud: Number(r.get("max_aud")) || 0,
        max_vid: Number(r.get("max_vid")) || 0,
        max_ref_total: Number(r.get("max_ref_total")) || 0,
        max_prompt: Number(r.get("max_prompt")) || 0,
        rate_cost: Number(r.get("rate_cost")) || 0,
        enabled: enb,
        note: String(r.get("note") || ""),
        created: String(r.get("created") || ""),
        updated: String(r.get("updated") || ""),
      });
    }
    return c.json(200, { ok: true, items: items });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: m, fingerprint: m.substring(0, 80) });
  }
});

// POST /api/admin/custom-models/upsert — 新增或更新自定义模型（管理员）
// body: { id?, name(货号短名), channel, cn_name, up_model, unit, res_text, res_def,
//         ratio_text, ratio_def, dures_text, prices({档位:售价}), max_img, max_aud, max_vid,
//         max_ref_total, max_prompt, rate_cost, note, enabled }
routerAdd("POST", "/api/admin/custom-models/upsert", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
      if (sr && String(sr.get("value") || "")) expected = String(sr.get("value"));
      else expected = String($os.getenv("ADMIN_PASSWORD") || expected);
    } catch (_) {}
    if (!pwd || String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });

    var body = c.requestInfo().body || {};
    // --- 归一 helper（回调内自包含）---
    function splitList(v, fallback) {
      var out = [];
      var src = v;
      if (Array.isArray(src)) {
        for (var ai = 0; ai < src.length; ai++) {
          var av = String(src[ai] || "").trim();
          if (av && out.indexOf(av) < 0) out.push(av);
        }
      } else {
        var parts = String(src == null ? "" : src).split(/[,，、\/\s]+/);
        for (var pi = 0; pi < parts.length; pi++) {
          var pv = String(parts[pi] || "").trim();
          if (pv && out.indexOf(pv) < 0) out.push(pv);
        }
      }
      return out.length ? out : fallback;
    }
    function parseIntList(v, fallback) {
      var out = [];
      var src = v;
      if (Array.isArray(src)) src = src.join(",");
      var parts = String(src == null ? "" : src).split(/[,，、\/\s]+/);
      for (var pi = 0; pi < parts.length; pi++) {
        var n = parseInt(String(parts[pi]).trim(), 10);
        if (!isNaN(n) && n >= 1 && n <= 300 && out.indexOf(n) < 0) out.push(n);
      }
      out.sort(function (a, b) { return a - b; });
      return out.length ? out : fallback;
    }
    function pickDef(list, v) {
      var s = String(v == null ? "" : v).trim().toLowerCase();
      if (!s) return String(list[0]);
      for (var i = 0; i < list.length; i++) {
        if (String(list[i]).toLowerCase() === s) return String(list[i]);
      }
      return String(list[0]);
    }

    var channel = String(body.channel || "").trim();
    var CM_CHANNELS = ["omni", "lec", "gv", "hy", "fc", "hx"];
    var CM_PREFIX = { omni: "omni-", lec: "lec-", gv: "gv-", hy: "hy-", fc: "fc-", hx: "hx-" };
    var chOk = false;
    for (var ci = 0; ci < CM_CHANNELS.length; ci++) if (CM_CHANNELS[ci] === channel) chOk = true;
    if (!chOk)
      return c.json(400, { error: "invalid_channel", message: "渠道不合法（可选：" + CM_CHANNELS.join(" / ") + "）" });

    var rawName = String(body.name == null ? "" : body.name || "").trim().toLowerCase();
    rawName = rawName.replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").substring(0, 60);
    if (!rawName)
      return c.json(400, { error: "invalid_name", message: "请填写货号短名（小写字母/数字/短横线，如 my-seedance）" });
    var slug = CM_PREFIX[channel] + rawName;

    var cnName = String(body.cn_name || "").trim();
    if (!cnName) return c.json(400, { error: "invalid_cn", message: "请填写展示名称" });
    var upModel = String(body.up_model || "").trim();
    if (!upModel) return c.json(400, { error: "invalid_up", message: "请填写上游模型 ID（模型卡上的调用标识）" });
    var unit = String(body.unit || "").trim() === "second" ? "second" : "call";

    var resList = splitList(body.res_text != null ? body.res_text : body.res_options, ["720p"]);
    var resDef = pickDef(resList, body.res_def);
    var ratioList = splitList(body.ratio_text != null ? body.ratio_text : body.ratio_options, ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"]);
    var ratioDef = pickDef(ratioList, body.ratio_def);
    var durList = parseIntList(body.dures_text != null ? body.dures_text : body.dures, [5]);

    // 售价表：{档位: 元}，只收正数；档位键归一到 resList（大小写不敏感），档位外价格丢弃
    var pricesIn = body.prices;
    if (typeof pricesIn === "string") {
      try { pricesIn = JSON.parse(pricesIn); } catch (_) { pricesIn = {}; }
    }
    if (!pricesIn || typeof pricesIn !== "object") pricesIn = {};
    var pricesOut = {};
    var pKeys = Object.keys(pricesIn);
    for (var rri = 0; rri < resList.length; rri++) {
      var rk = String(resList[rri]).toLowerCase();
      var matchKey = "";
      for (var pki = 0; pki < pKeys.length; pki++) {
        if (String(pKeys[pki]).trim().toLowerCase() === rk) { matchKey = pKeys[pki]; break; }
      }
      if (!matchKey) continue;
      var pv2 = Number(pricesIn[matchKey]);
      if (!isNaN(pv2) && pv2 > 0) pricesOut[String(resList[rri])] = Math.round(pv2 * 100) / 100;
    }

    var maxImg = Math.round(Number(body.max_img));
    if (isNaN(maxImg)) maxImg = 10;
    if (maxImg < 0) maxImg = 0;
    var maxAud = Math.round(Number(body.max_aud));
    if (isNaN(maxAud)) maxAud = 5;
    if (maxAud < 0) maxAud = 0;
    var maxVid = Math.round(Number(body.max_vid));
    if (isNaN(maxVid)) maxVid = 0;
    if (maxVid < 0) maxVid = 0;
    var maxRefTotal = Math.max(0, Math.round(Number(body.max_ref_total)) || 0);
    var maxPrompt = Math.max(0, Math.round(Number(body.max_prompt)) || 0);
    var rateCost = Math.max(0, Math.round((Number(body.rate_cost) || 0) * 10000) / 10000);
    var note = String(body.note || "").trim().substring(0, 300);
    var enabled = body.enabled === false ? false : true;

    // 唯一性：slug 在 custom_models 内不可重复（更新时排除自身）
    var id = String(body.id || "").trim();
    var all = [];
    try { all = $app.findRecordsByFilter("custom_models", "", "slug", 200, 0) || []; } catch (_) {}
    for (var ui = 0; ui < all.length; ui++) {
      var existId = String(all[ui].id || "");
      if (id && existId === id) continue;
      if (String(all[ui].get("slug") || "") === slug)
        return c.json(409, { error: "slug_exists", message: "货号 " + slug + " 已存在，请换个短名或直接编辑该条记录" });
    }

    var col = null;
    try { col = $app.findCollectionByNameOrId("custom_models"); } catch (_) { col = null; }
    if (!col) return c.json(500, { error: "collection_missing", message: "custom_models 表缺失，请重启服务后重试" });

    var rec = null;
    if (id) {
      try { rec = $app.findRecordById("custom_models", id); } catch (_) { rec = null; }
    }
    var isNew = !rec;
    if (!rec) rec = new Record(col);
    rec.set("slug", slug);
    rec.set("cn_name", cnName.substring(0, 80));
    rec.set("channel", channel);
    rec.set("up_model", upModel.substring(0, 120));
    rec.set("unit", unit);
    rec.set("res_options", JSON.stringify(resList));
    rec.set("res_def", resDef);
    rec.set("ratio_options", JSON.stringify(ratioList));
    rec.set("ratio_def", ratioDef);
    rec.set("dures", JSON.stringify(durList));
    rec.set("prices", JSON.stringify(pricesOut));
    rec.set("max_img", maxImg);
    rec.set("max_aud", maxAud);
    rec.set("max_vid", maxVid);
    rec.set("max_ref_total", maxRefTotal);
    rec.set("max_prompt", maxPrompt);
    rec.set("rate_cost", rateCost);
    rec.set("enabled", enabled);
    rec.set("note", note);
    $app.save(rec);

    var priced = Object.keys(pricesOut).length > 0;
    return c.json(200, {
      ok: true,
      id: String(rec.id || ""),
      slug: slug,
      priced: priced,
      message: priced
        ? (isNew ? "模型已上架，货号 " + slug : "已更新 " + slug)
        : "已保存，但尚未填售价——会员下单会被「尚未定价」拦截，请补价或到「模型定价」设置一口价",
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: m, fingerprint: m.substring(0, 80) });
  }
});

// POST /api/admin/custom-models/toggle — 上架/停用（管理员）
routerAdd("POST", "/api/admin/custom-models/toggle", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
      if (sr && String(sr.get("value") || "")) expected = String(sr.get("value"));
      else expected = String($os.getenv("ADMIN_PASSWORD") || expected);
    } catch (_) {}
    if (!pwd || String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var body = c.requestInfo().body || {};
    var id = String(body.id || "").trim();
    if (!id) return c.json(400, { error: "invalid_args", message: "缺少记录 ID" });
    var rec = null;
    try { rec = $app.findRecordById("custom_models", id); } catch (_) { rec = null; }
    if (!rec) return c.json(404, { error: "not_found", message: "记录不存在" });
    var en = body.enabled === true || String(body.enabled) === "true" || String(body.enabled) === "1";
    rec.set("enabled", en);
    $app.save(rec);
    return c.json(200, { ok: true, id: id, enabled: en });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: m, fingerprint: m.substring(0, 80) });
  }
});

// POST /api/admin/custom-models/delete — 删除记录（管理员；删除后在途任务的对账会因找不到货号
// 而挂起至 24 小时兜底，删除前请确认没有在途任务）
routerAdd("POST", "/api/admin/custom-models/delete", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
      if (sr && String(sr.get("value") || "")) expected = String(sr.get("value"));
      else expected = String($os.getenv("ADMIN_PASSWORD") || expected);
    } catch (_) {}
    if (!pwd || String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var body = c.requestInfo().body || {};
    var id = String(body.id || "").trim();
    if (!id) return c.json(400, { error: "invalid_args", message: "缺少记录 ID" });
    var rec = null;
    try { rec = $app.findRecordById("custom_models", id); } catch (_) { rec = null; }
    if (!rec) return c.json(404, { error: "not_found", message: "记录不存在" });
    $app.delete(rec);
    return c.json(200, { ok: true, id: id });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: m, fingerprint: m.substring(0, 80) });
  }
});