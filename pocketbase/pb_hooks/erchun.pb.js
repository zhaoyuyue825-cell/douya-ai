/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/erchun.pb.js — 贰春（erchun.youkou.cc）上游通道
// 模型目录存 erchun_models（管理员后台从 /v2/models 同步，价格按上游点数入库，
// 人民币售价 = 单模型 rmb_price 优先，否则 = 点数 × 全站汇率 ERCHUN_CREDIT_RMB）。
// 会员 Key 复用 rh_key_pool：upstream_base == "erchun" 的 Key 只服务贰春模型，
// 反之 RH/Omni 调用绝不会用到贰春 Key（各调用点均有过滤）。
// Goja 约束（PB 0.38 实测）：路由回调执行时看不到文件顶层与外层闭包的函数/变量，
// 因此每条路由的 admin 校验与同步 helper 全部定义在回调体内部（自包含）。

onBootstrap(function (e) {
  e.next();
  try {
    var col = null;
    try {
      col = $app.findCollectionByNameOrId("erchun_models");
    } catch (_) {
      col = null;
    }
    if (!col) {
      col = new Collection({
        type: "base",
        name: "erchun_models",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "slug", type: "text", required: true, max: 80 },
          { name: "name", type: "text", max: 80 },
          { name: "display_name", type: "text", max: 80 },
          { name: "model_id", type: "text", max: 60 },
          {
            name: "output_type",
            type: "select",
            required: true,
            maxSelect: 1,
            values: ["image", "video"],
          },
          { name: "endpoints", type: "json" },
          { name: "opts", type: "json" },
          { name: "billing", type: "json" },
          { name: "credits_price", type: "number" },
          { name: "rmb_price", type: "number" },
          { name: "active", type: "bool" },
          { name: "sort", type: "number" },
          { name: "synced_at", type: "date" },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
        indexes: [
          "CREATE UNIQUE INDEX idx_ecm_slug ON erchun_models (slug)",
          "CREATE INDEX idx_ecm_active ON erchun_models (active)",
        ],
      });
      $app.save(col);
    } else {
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
        var need = ["model_id", "endpoints", "opts", "billing", "credits_price", "rmb_price", "active", "sort", "synced_at"];
        for (var fi = 0; fi < need.length; fi++) {
          if (hasF(need[fi])) continue;
          var t0 = need[fi];
          if (t0 === "model_id") col.fields.add(new Field({ name: t0, type: "text", max: 60 }));
          else if (t0 === "endpoints" || t0 === "opts" || t0 === "billing") col.fields.add(new Field({ name: t0, type: "json" }));
          else if (t0 === "credits_price" || t0 === "rmb_price" || t0 === "sort") col.fields.add(new Field({ name: t0, type: "number" }));
          else if (t0 === "active") col.fields.add(new Field({ name: t0, type: "bool" }));
          else if (t0 === "synced_at") col.fields.add(new Field({ name: t0, type: "date" }));
          changed = true;
        }
        if (changed) $app.save(col);
      } catch (_) {}
    }
    // 汇率设置项兜底：新环境首次启动自动建 ERCHUN_CREDIT_RMB=1，防止列表价全为 0
    try {
      var __ssCol = $app.findCollectionByNameOrId("site_settings");
      var __has = null;
      try { __has = $app.findFirstRecordByData("site_settings", "key", "ERCHUN_CREDIT_RMB"); } catch (_) {}
      if (!__has) {
        var __r0 = new Record(__ssCol);
        __r0.set("key", "ERCHUN_CREDIT_RMB");
        __r0.set("value", "1");
        $app.save(__r0);
      }
    } catch (_) {}
  } catch (_) {}
});

// ---------- GET /api/admin/erchun/models ----------
routerAdd(
  "GET",
  "/api/admin/erchun/models",
  function (c) {
    function adminOk(c) {
      var h = c.requestInfo().headers || {};
      var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
      var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
      try {
        var db = null;
        try {
          var sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
          if (sr) db = String(sr.get("value") || "");
        } catch (_) {
          db = null;
        }
        if (db) expected = db;
        else expected = $os.getenv("ADMIN_PASSWORD") || expected;
      } catch (_) {}
      return String(pwd) === String(expected);
    }
    try {
      if (!adminOk(c)) return c.json(401, { error: "admin_required" });
      var rate = 1;
      try {
        var rr = $app.findFirstRecordByData("site_settings", "key", "ERCHUN_CREDIT_RMB");
        if (rr) { var __rv = Number(rr.get("value")); if (!isNaN(__rv)) rate = __rv; }
      } catch (_) {}
      var out = [];
      try {
        var recs = $app.findRecordsByFilter("erchun_models", "", "sort,name", 300, 0) || [];
        for (var i = 0; i < recs.length; i++) {
          var r = recs[i];
          var optObj = null;
          try { optObj = JSON.parse(String(r.get("opts") || "null")); } catch (_) {}
          out.push({
            id: String(r.id || ""),
            slug: String(r.get("slug") || ""),
            name: String(r.get("name") || ""),
            display_name: String(r.get("display_name") || ""),
            output_type: String(r.get("output_type") || ""),
            credits_price: Number(r.get("credits_price")) || 0,
            rmb_price: Number(r.get("rmb_price")) || 0,
            active: !!r.get("active"),
            synced_at: String(r.get("synced_at") || ""),
            delivery: optObj && optObj.delivery != null ? optObj.delivery : null,
          });
        }
      } catch (_) {}
      return c.json(200, { ok: true, rate: rate, models: out });
    } catch (err) {
      var __m1 = String((err && err.message) || err);
      return c.json(500, { error: "server_error", message: __m1, fingerprint: __m1.substring(0, 80) });
    }
  },
);

// ---------- POST /api/admin/erchun/sync  {token?} ----------
routerAdd(
  "POST",
  "/api/admin/erchun/sync",
  function (c) {
    function adminOk(c) {
      var h = c.requestInfo().headers || {};
      var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
      var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
      try {
        var db = null;
        try {
          var sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
          if (sr) db = String(sr.get("value") || "");
        } catch (_) {
          db = null;
        }
        if (db) expected = db;
        else expected = $os.getenv("ADMIN_PASSWORD") || expected;
      } catch (_) {}
      return String(pwd) === String(expected);
    }
    // 首次同步默认上架名单（2026-10 与运营确认的 17 个调用 ID；后台仍可逐个开关）
    var ERCHUN_APPROVED_SLUGS = [
      "erchun-tt-image-2.5",
      "erchun-tt-image-2-xt2",
      "erchun-tt-image-2-ag-tu",
      "erchun-tt-image-2.5-ag-tu",
      "erchun-banana-2-br-banana2-6-2",
      "erchun-banana-2-wd-banana-2-2",
      "erchun-banana-pro-nano-2",
      "erchun-sd2.0-720p",
      "erchun-sd2.0-1080p",
      "erchun-sd-2.0-fast",
      "erchun-2-seedance2.5",
      "erchun-sd-2.5-2",
      "erchun-sd-2.5-1",
      "erchun-minimax-h3-dmc",
      "erchun-minimax-h3-dmc-default",
      "erchun-gk-video-3-mc-gk",
      "erchun-gk-video-3.5-mc-gk1.5",
    ];
    function initialActive(slugStr) {
      return ERCHUN_APPROVED_SLUGS.indexOf(String(slugStr || "")) >= 0;
    }
    // 名称 → 会员侧调用 ID：erchun- 前缀 + ASCII 化（含常用中文词映射），冲突自动加序号
    function slugify(nm, taken) {
      var s = String(nm || "").trim().toLowerCase();
      s = s.replace(/大香蕉/g, "banana").replace(/香蕉/g, "banana");
      s = s.replace(/全能/g, "omni").replace(/极速/g, "fast").replace(/官方/g, "official");
      s = s.replace(/专业/g, "pro").replace(/高清/g, "hd").replace(/视频/g, "video");
      s = s.replace(/图片|生图/g, "image").replace(/文生图/g, "t2i").replace(/图生图/g, "i2i");
      s = s.replace(/系列|版|专用|模型/g, "").replace(/[^\w\s.-]/g, " ").replace(/[_\s]+/g, "-");
      s = s.replace(/-+/g, "-").replace(/^-|-$/g, "");
      if (!s) s = "model";
      var base = "erchun-" + s, cand = base, n = 2;
      while (taken[cand]) {
        cand = base + "-" + n;
        n++;
      }
      taken[cand] = true;
      return cand;
    }
    // 上游点数价 → 一个可展示的基准点数（图片按默认清晰度、视频按最便宜档）
    function baseCredits(billing) {
      try {
        var p = (billing && billing.prices) || {};
        if (p.per_generation != null) return Number(p.per_generation) || 0;
        var pickMin = function (m) {
          var best = 0;
          for (var k in m) {
            var v = Number(m[k]) || 0;
            if (v > 0 && (!best || v < best)) best = v;
          }
          return best;
        };
        if (p.per_generation_by_resolution) return pickMin(p.per_generation_by_resolution);
        // 按秒计费视频：基准 = 最便宜分辨率的每秒点数
        if (p.per_second_by_resolution) return pickMin(p.per_second_by_resolution);
        if (p.per_second_default != null) return Number(p.per_second_default) || 0;
        if (p.by_quality) {
          var dq = p.default_quality != null ? p.by_quality[p.default_quality] : null;
          if (dq != null) return Number(dq) || 0;
          return pickMin(p.by_quality);
        }
      } catch (_) {}
      return 0;
    }
    try {
      if (!adminOk(c)) return c.json(401, { error: "admin_required" });
      var body = c.requestInfo().body || {};
      var tok = String(body.token || "").trim();
      // 2026-10 通道切换：未填 Token 时优先用站点统一贰春 Key（配置文件），再退回池内 Key
      if (!tok) {
        try {
          var siteBsS = $os.readFile("/workspace/app/project/vibex-capability-keys.json");
          var siteChS = [];
          for (var siteIs = 0; siteIs < siteBsS.length; siteIs++) siteChS.push(String.fromCharCode(siteBsS[siteIs] & 255));
          var siteJS = JSON.parse(siteChS.join(""));
          var siteKS = siteJS && siteJS.keys && siteJS.keys["youkou-openai-v1"];
          if (siteKS && String(siteKS.key || "")) tok = String(siteKS.key);
        } catch (_) {}
      }
      if (!tok) {
        try {
          var all = $app.findRecordsByFilter("rh_key_pool", "", "-created", 200, 0) || [];
          for (var ai = 0; ai < all.length; ai++) {
            var pb0 = "";
            try {
              pb0 = String(all[ai].get("upstream_base") || "");
            } catch (_) {}
            if (pb0 === "erchun") {
              if (String(all[ai].get("status")) === "free") {
                tok = String(all[ai].get("key_value") || "");
                break;
              }
              if (!tok) tok = String(all[ai].get("key_value") || "");
            }
          }
        } catch (_) {}
      }
      if (!tok)
        return c.json(400, {
          error: "no_token",
          message:
            "未提供二春 Token，且密钥池中没有已识别为贰春通道的 Key。请先在密钥池「录入站外 Key」录一把贰春 Token，或在本页直接填 Token 同步。",
        });
      var tr = null;
      try {
        tr = $http.send({
          url: "https://api.youkou.cc/v2/models",
          method: "GET",
          headers: { Authorization: "Bearer " + tok, Accept: "application/json" },
          timeout: 30,
        });
      } catch (_) {}
      if (!tr)
        return c.json(502, {
          error: "upstream_unreachable",
          message: "无法连接贰春目录接口，请检查网络后重试",
          fingerprint: "upstream_unreachable",
        });
      var tj = null;
      try {
        tj = JSON.parse(String(tr.raw || ""));
      } catch (_) {}
      var list = tj && Array.isArray(tj.models) ? tj.models : tj && Array.isArray(tj.data) ? tj.data : null;
      if (!list) {
        var code = (tj && tj.error && (tj.error.code || tj.error.message)) || "HTTP " + (tr.statusCode || "?");
        var __cm =
          "读取贰春目录失败：" +
          code +
          (String(code).indexOf("permission") >= 0 ? "（这把 Token 需要勾选「查看模型 models:read」权限）" : "");
        return c.json(tr.statusCode === 401 || tr.statusCode === 403 ? 400 : 502, {
          error: "catalog_failed",
          message: __cm,
          fingerprint: "catalog_failed:" + String(code).substring(0, 60),
        });
      }
      // v1 标准目录附带每模型提示词长度上限（v2 目录没有）；拉来合并进 opts，提交前预校验用
      var promptLimitMap = {};
      var tr2 = null;
      try {
        tr2 = $http.send({
          url: "https://api.youkou.cc/v1/models",
          method: "GET",
          headers: { Authorization: "Bearer " + tok, Accept: "application/json" },
          timeout: 30,
        });
      } catch (_) {}
      try {
        var tj2 = tr2 ? JSON.parse(String(tr2.raw || "")) : null;
        var list2 = tj2 && Array.isArray(tj2.data) ? tj2.data : [];
        for (var v1i = 0; v1i < list2.length; v1i++) {
          var v1m = list2[v1i] || {};
          var v1nm = String(v1m.id || v1m.display_name || "").trim();
          if (!v1nm) continue;
          var pf = null;
          var v1ps = v1m.parameters || {};
          for (var v1ep in v1ps) {
            var v1f = (v1ps[v1ep] && v1ps[v1ep].fields && v1ps[v1ep].fields.prompt) || null;
            if (v1f && (v1f.max_length != null || v1f.max_bytes != null)) { pf = v1f; break; }
          }
          if (pf) promptLimitMap[v1nm] = {
            chars: pf.max_length != null ? Number(pf.max_length) : null,
            bytes: pf.max_bytes != null ? Number(pf.max_bytes) : null,
          };
        }
      } catch (_) {}
      var taken = {};
      try {
        var old = $app.findRecordsByFilter("erchun_models", "", "slug", 300, 0) || [];
        for (var oi = 0; oi < old.length; oi++) taken[String(old[oi].get("slug") || "")] = true;
      } catch (_) {}
      var col = $app.findCollectionByNameOrId("erchun_models");
      var nowIso = new Date().toISOString();
      var added = [],
        updated = 0;
      for (var mi = 0; mi < list.length; mi++) {
        var m = list[mi] || {};
        var nm = String(m.name || m.display_name || "").trim();
        if (!nm) continue;
        var opts = {
          sizes: m.sizes || null,
          default_size: m.default_size || null,
          qualities: m.qualities || null,
          default_quality: m.default_quality || null,
          resolutions: m.resolutions || null,
          default_resolution: m.default_resolution || null,
          durations: m.durations || null,
          aspect_ratios: m.aspect_ratios || null,
          default_aspect_ratio: m.default_aspect_ratio || null,
          requires_image: m.requires_image == null ? null : !!m.requires_image,
          maxImg: null,
          maxVid: null,
          maxAud: null,
          delivery: null,
          maxPromptChars: promptLimitMap[nm] ? promptLimitMap[nm].chars : null,
          maxPromptBytes: promptLimitMap[nm] ? promptLimitMap[nm].bytes : null,
        };
        try {
          var caps = m.capabilities || {};
          if (caps.image && caps.image.max_count != null) opts.maxImg = Number(caps.image.max_count);
          if (caps.video && caps.video.max_count != null) opts.maxVid = Number(caps.video.max_count);
          if (caps.audio && caps.audio.max_count != null) opts.maxAud = Number(caps.audio.max_count);
        } catch (_) {}
        // 上游目录里的 result_delivery（v2 结果交付审核状态）原样保留，供后台显示
        try {
          for (var dk in m) {
            if (Object.prototype.hasOwnProperty.call(m, dk) && /deliver/i.test(dk)) {
              opts.delivery = m[dk];
              break;
            }
          }
        } catch (_) {}
        var eps = [];
        try {
          eps = (Array.isArray(m.endpoints) && m.endpoints.length ? m.endpoints : m.endpoint ? [m.endpoint] : []).map(function (x) {
            return String(x);
          });
        } catch (_) {}
        var credits = baseCredits(m.billing || {});
        var isVid = String(m.output_type || "") === "video";
        var exist = null;
        try {
          exist = $app.findFirstRecordByData("erchun_models", "name", nm);
        } catch (_) {
          exist = null;
        }
        var rec = exist;
        var isNew = false;
        if (!rec) {
          rec = new Record(col);
          rec.set("slug", slugify(nm, taken));
          isNew = true;
        }
        rec.set("name", nm);
        rec.set("display_name", String(m.display_name || nm));
        rec.set("model_id", String(m.id || ""));
        rec.set("output_type", isVid ? "video" : "image");
        rec.set("endpoints", eps);
        rec.set("opts", opts);
        rec.set("billing", m.billing || {});
        rec.set("credits_price", credits);
        rec.set("synced_at", nowIso);
        if (isNew) {
          rec.set("active", initialActive(String(rec.get("slug") || "")));
          rec.set("rmb_price", 0);
          rec.set("sort", added.length + 1);
        }
        $app.save(rec);
        if (isNew)
          added.push({
            slug: String(rec.get("slug") || ""),
            name: nm,
            output_type: isVid ? "video" : "image",
            credits_price: credits,
            active: !!rec.get("active"),
          });
        else updated++;
      }
      // 2026-10-28 自动清退：上游清单里已消失、但仍在上架的模型 → 自动下架（下单必失败的死模型）。
      // 只动 active 状态；上游若重新上架，再同步时该模型会重新出现在清单里，后台手动恢复即可。
      var retired = [];
      try {
        var __liveIds = {};
        for (var li = 0; li < list.length; li++) {
          __liveIds[String((list[li] || {}).id || "")] = true;
        }
        var __allRecs = $app.findRecordsByFilter("erchun_models", "active=true", "", 500, 0) || [];
        for (var ai = 0; ai < __allRecs.length; ai++) {
          var __ar = __allRecs[ai];
          var __amid = String(__ar.get("model_id") || "");
          if (!__amid || __liveIds[__amid]) continue;
          __ar.set("active", false);
          $app.save(__ar);
          retired.push({ slug: String(__ar.get("slug") || ""), name: String(__ar.get("name") || "") });
        }
      } catch (_) {}
      return c.json(200, { ok: true, total: list.length, added: added, updated: updated, retired: retired });
    } catch (err) {
      var __m2 = String((err && err.message) || err);
      return c.json(500, { error: "server_error", message: __m2, fingerprint: __m2.substring(0, 80) });
    }
  },
);

// ---------- POST /api/admin/erchun/model  {slug, active?, rmb_price?, sort?} ----------
routerAdd(
  "POST",
  "/api/admin/erchun/model",
  function (c) {
    function adminOk(c) {
      var h = c.requestInfo().headers || {};
      var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
      var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
      try {
        var db = null;
        try {
          var sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
          if (sr) db = String(sr.get("value") || "");
        } catch (_) {
          db = null;
        }
        if (db) expected = db;
        else expected = $os.getenv("ADMIN_PASSWORD") || expected;
      } catch (_) {}
      return String(pwd) === String(expected);
    }
    try {
      if (!adminOk(c)) return c.json(401, { error: "admin_required" });
      var body = c.requestInfo().body || {};
      var slug = String(body.slug || "").trim().toLowerCase();
      if (!slug) return c.json(400, { error: "invalid_request", message: "缺少 slug" });
      var rec = null;
      try {
        rec = $app.findFirstRecordByData("erchun_models", "slug", slug);
      } catch (_) {}
      if (!rec) return c.json(404, { error: "not_found", message: "目录里没有模型：" + slug });
      if (body.active === true || body.active === false) rec.set("active", !!body.active);
      if (body.rmb_price != null && body.rmb_price !== "") {
        var p = Number(body.rmb_price);
        if (isNaN(p) || p < 0) return c.json(400, { error: "invalid_request", message: "价格必须是不小于 0 的数字" });
        rec.set("rmb_price", p);
      }
      if (body.sort != null && body.sort !== "") {
        var sv = Number(body.sort);
        if (!isNaN(sv)) rec.set("sort", sv);
      }
      $app.save(rec);
      return c.json(200, { ok: true, slug: slug, active: !!rec.get("active"), rmb_price: Number(rec.get("rmb_price")) || 0 });
    } catch (err) {
      var __m3 = String((err && err.message) || err);
      return c.json(500, { error: "server_error", message: __m3, fingerprint: __m3.substring(0, 80) });
    }
  },
);

// ---------- POST /api/admin/erchun/rate  {rate} ----------
routerAdd(
  "POST",
  "/api/admin/erchun/rate",
  function (c) {
    function adminOk(c) {
      var h = c.requestInfo().headers || {};
      var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
      var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
      try {
        var db = null;
        try {
          var sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
          if (sr) db = String(sr.get("value") || "");
        } catch (_) {
          db = null;
        }
        if (db) expected = db;
        else expected = $os.getenv("ADMIN_PASSWORD") || expected;
      } catch (_) {}
      return String(pwd) === String(expected);
    }
    try {
      if (!adminOk(c)) return c.json(401, { error: "admin_required" });
      var body = c.requestInfo().body || {};
      var rate = Number(body.rate);
      if (isNaN(rate) || rate < 0) return c.json(400, { error: "invalid_request", message: "汇率必须是不小于 0 的数字（1 点数 = 多少人民币）" });
      var rec = null;
      try {
        rec = $app.findFirstRecordByData("site_settings", "key", "ERCHUN_CREDIT_RMB");
      } catch (_) {}
      if (!rec) {
        var col = $app.findCollectionByNameOrId("site_settings");
        rec = new Record(col);
        rec.set("key", "ERCHUN_CREDIT_RMB");
      }
      rec.set("value", String(rate));
      $app.save(rec);
      return c.json(200, { ok: true, rate: rate });
    } catch (err) {
      var __m4 = String((err && err.message) || err);
      return c.json(500, { error: "server_error", message: __m4, fingerprint: __m4.substring(0, 80) });
    }
  },
);

// ---------- POST /api/admin/erchun/diagnose  {user} ----------
// 一键诊断：某会员的 erchun 模型任务能否正确取到「贰春」Key 并连通上游
routerAdd(
  "POST",
  "/api/admin/erchun/diagnose",
  function (c) {
    function adminOk(c) {
      var h = c.requestInfo().headers || {};
      var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
      var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
      try {
        var db = null;
        try {
          var sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
          if (sr) db = String(sr.get("value") || "");
        } catch (_) {
          db = null;
        }
        if (db) expected = db;
        else expected = $os.getenv("ADMIN_PASSWORD") || expected;
      } catch (_) {}
      return String(pwd) === String(expected);
    }
    function upCn(h) {
      if (!h) return "未识别";
      if (h === "erchun") return "贰春平台";
      if (h === "omni") return "全能渠道";
      if (String(h).indexOf("runninghub") >= 0) return "RunningHub";
      return String(h);
    }
    try {
      if (!adminOk(c)) return c.json(401, { error: "admin_required" });
      var body = c.requestInfo().body || {};
      var uq = String(body.user || "").trim();
      if (!uq) return c.json(400, { error: "user_required", message: "请输入用户名 / 邮箱 / 用户ID" });
      var checks = [];
      var user = null;
      try {
        user = $app.findFirstRecordByData("douya_users", "username", uq);
      } catch (_) {}
      if (!user) {
        try {
          user = $app.findFirstRecordByData("douya_users", "email", uq);
        } catch (_) {}
      }
      if (!user) {
        try {
          user = $app.findRecordById("douya_users", uq);
        } catch (_) {}
      }
      checks.push({
        check: "会员存在",
        pass: !!user,
        detail: user ? String(user.get("username") || uq) : "找不到用户「" + uq + "」",
      });
      var uid = user ? String(user.id) : "";
      var assigned = [];
      var erchunKey = "";
      var erchunKeyPrefix = "";
      var siteKeyMode = false;
      // 2026-10 通道切换：站点统一贰春 Key 优先（会员无需再分配贰春 Key）
      try {
        var siteBsD = $os.readFile("/workspace/app/project/vibex-capability-keys.json");
        var siteChD = [];
        for (var siteId = 0; siteId < siteBsD.length; siteId++) siteChD.push(String.fromCharCode(siteBsD[siteId] & 255));
        var siteJD = JSON.parse(siteChD.join(""));
        var siteKD = siteJD && siteJD.keys && siteJD.keys["youkou-openai-v1"];
        if (siteKD && String(siteKD.key || "")) {
          erchunKey = String(siteKD.key);
          erchunKeyPrefix = "站点统一Key";
          siteKeyMode = true;
        }
      } catch (_) {}
      if (uid) {
        try {
          var asg = $app.findRecordsByFilter("rh_key_pool", "assigned_to={:u} && status={:s}", "-assigned_at", 50, 0, {
            u: uid,
            s: "assigned",
          }) || [];
          for (var i = 0; i < asg.length; i++) {
            var r = asg[i];
            var ub = "";
            try { ub = String(r.get("upstream_base") || ""); } catch (_) {}
            assigned.push({ prefix: String(r.get("key_prefix") || "••••"), upstream: upCn(ub) });
            if (ub === "erchun" && !erchunKey) {
              erchunKey = String(r.get("key_value") || "");
              erchunKeyPrefix = String(r.get("key_prefix") || "••••");
            }
          }
        } catch (_) {}
      }
      var erchunFreeN = 0;
      try {
        var free = $app.findRecordsByFilter("rh_key_pool", "status={:s}", "created", 200, 0, { s: "free" }) || [];
        for (var fj = 0; fj < free.length; fj++) {
          var ubf = "";
          try { ubf = String(free[fj].get("upstream_base") || ""); } catch (_) {}
          if (ubf === "erchun") erchunFreeN++;
        }
      } catch (_) {}
      checks.push({
        check: "会员已分配的 Key",
        pass: assigned.length > 0,
        detail: assigned.length
          ? assigned.map(function (a) { return a.prefix + "（" + a.upstream + "）"; }).join("、")
          : "该会员没有被分配任何 Key（去 RH池 → 分配给用户）",
      });
      checks.push({
        check: "其中可用的贰春 Key",
        pass: !!erchunKey,
        detail: siteKeyMode
          ? "走站点统一贰春 Key（站点配置，全模型转发），会员无需单独分配贰春 Key"
          : erchunKey
          ? "将使用 " + erchunKeyPrefix + " 转发二春模型任务"
          : assigned.length
            ? "分配的 Key 里没有被识别为「贰春平台」的（多半是旧版后台录入的——删掉重新「录入站外 Key」即可自动识别）；池内空闲贰春Key " + erchunFreeN + " 把"
            : "先在 RH池 录入贰春 Key 再分配给该会员；池内空闲贰春Key " + erchunFreeN + " 把",
      });
      var probeCode = 0;
      var probeNote = "";
      if (erchunKey) {
        var pr = null;
        try {
          pr = $http.send({
            url: "https://api.youkou.cc/v2/models",
            method: "GET",
            headers: { Authorization: "Bearer " + erchunKey, Accept: "application/json" },
            timeout: 10,
          });
        } catch (_) {}
        probeCode = pr ? Number(pr.statusCode || 0) : 0;
        probeNote = probeCode === 200 ? "上游连通，Key 有效" : probeCode === 403 ? "上游连通，Key 有效（无目录查看权限，提交仍可用，建议给 Key 勾选模型查看）" : probeCode === 401 ? "Key 无效或已过期（请重新录入）" : probeCode === 0 ? "网络不可达" : "上游返回 " + probeCode;
      } else {
        probeNote = "跳过（没有可测的贰春 Key）";
      }
      checks.push({
        check: "贰春上游连通测试",
        pass: probeCode === 200 || probeCode === 403,
        detail: probeNote,
      });
      var rate = 1;
      try {
        var rr = $app.findFirstRecordByData("site_settings", "key", "ERCHUN_CREDIT_RMB");
        if (rr) { var rv = Number(rr.get("value")); if (!isNaN(rv)) rate = rv; }
      } catch (_) {}
      checks.push({
        check: "汇率设置",
        pass: rate > 0,
        detail: rate > 0 ? "1 点数 = " + rate + " 元" : "汇率为 0，订单金额会算成 0！去上方「保存汇率」填 1",
      });
      var allOk = true;
      for (var ck = 0; ck < checks.length; ck++) if (!checks[ck].pass) allOk = false;
      return c.json(200, { ok: true, all_ok: allOk, user: uid, checks: checks });
    } catch (err) {
      var __m5 = String((err && err.message) || err);
      return c.json(500, { error: "server_error", message: __m5, fingerprint: __m5.substring(0, 80) });
    }
  },
);
