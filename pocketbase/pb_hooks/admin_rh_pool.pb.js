// RH 上游 Key 池管理接口（管理密码鉴权，仅站长使用）
// Goja: 每个 routerAdd 回调自包含，读密码逻辑内联，不依赖顶层函数。

// ---------- GET /api/admin/rh-pool  (列出/导出整个 Key 池) ----------
routerAdd("GET", "/api/admin/rh-pool", function (e) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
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
    return String(pwd) === String(expected);
  }
  try {
    if (!requireAdmin()) return e.json(401, { error: "admin_required" });
    var q = e.requestInfo().query || {};
    var status = String(q.status || "").trim();
    var wantRaw = String(q.raw || q.export || "") === "1";
    var perPage = 500;
    var recs;
    if (status) {
      recs =
        $app.findRecordsByFilter("rh_key_pool", "status={:s}", "-created", perPage, 0, {
          s: status,
        }) || [];
    } else {
      recs = $app.findAllRecords("rh_key_pool") || [];
    }

    var items = [];
    var byStatus = {};
    for (var i = 0; i < recs.length; i++) {
      var r = recs[i];
      var st = String(r.get("status") || "free");
      byStatus[st] = (byStatus[st] || 0) + 1;
      var row = {
        id: r.id,
        key_prefix: String(r.get("key_prefix") || ""),
        status: st,
        assigned_to: String(r.get("assigned_to") || ""),
        assigned_user: String(r.get("assigned_user") || ""),
        api_key_id: String(r.get("api_key_id") || ""),
        assigned_at: r.get("assigned_at") || "",
        note: String(r.get("note") || ""),
        // 渠道归属展示（2026-10-28）
        remark: String(r.get("remark") || ""),
        upstream_base: String(r.get("upstream_base") || ""),
        upstream_cn: (function (h) {
          h = String(h || "");
          if (h === "erchun") return "贰春平台";
          if (h === "omni") return "全能渠道";
          if (h.indexOf("runninghub.cn") >= 0) return "RH 中国站";
          if (h.indexOf("runninghub.ai") >= 0) return "RH 国际站";
          return "未归类";
        })(String(r.get("upstream_base") || "")),
      };
      if (wantRaw) row.key_value = String(r.get("key_value") || "");
      items.push(row);
    }
    return e.json(200, { ok: true, total: items.length, by_status: byStatus, items: items });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "rh_pool_list_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- POST /api/admin/rh-pool/import  (批量导入 Key，body: {keys:["rk-...",...]}) ----------
routerAdd("POST", "/api/admin/rh-pool/import", function (e) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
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
    return String(pwd) === String(expected);
  }
  try {
    if (!requireAdmin()) return e.json(401, { error: "admin_required" });
    var body = e.requestInfo().body || {};
    var keys = body.keys || body.items || [];
    if (Object.prototype.toString.call(keys) !== "[object Array]")
      return e.json(400, { error: "keys_array_required" });

    var col = $app.findCollectionByNameOrId("rh_key_pool");
    var added = 0,
      skipped = 0;
    var now = new Date().toISOString();
    for (var i = 0; i < keys.length; i++) {
      var kv = String(keys[i] || "").trim();
      if (kv.length < 8) {
        skipped++;
        continue;
      }
      var exists = null;
      try {
        exists = $app.findFirstRecordByData("rh_key_pool", "key_value", kv);
      } catch (_) {
        exists = null;
      }
      if (exists) {
        skipped++;
        continue;
      }
      var prefix =
        kv.length > 12
          ? kv.substring(0, 8) + "..." + kv.substring(kv.length - 4)
          : kv.substring(0, 4);
      var rec = new Record(col);
      rec.set("key_value", kv);
      rec.set("key_prefix", prefix);
      rec.set("status", "free");
      rec.set("assigned_to", "");
      rec.set("assigned_user", "");
      rec.set("api_key_id", "");
      rec.set("assigned_at", "");
      // 2026-10-28 备注即权威：批量导入也认备注/显式 upstream 字段，当场归类上游渠道，
      // 不再留空让后续流程靠联网探测猜（猜错=模型拿错渠道 Key 的根源）。
      var __rmIn = String(body.remark || body.note || "").trim();
      var __clsP = (function (s) {
        s = String(s || "").toLowerCase();
        if (!s) return "";
        if (/(贰春|二春|youkou|erchun)/.test(s)) return "erchun";
        if (/(全能|omni|token6688)/.test(s)) return "omni";
        if (/(中国|国内|runninghub\.cn|\bcn\b)/.test(s)) return "https://www.runninghub.cn";
        if (/(国际|海外|runninghub\.ai|rh|runninghub)/.test(s)) return "https://www.runninghub.ai";
        return "";
      })(String(body.upstream || "") || __rmIn);
      if (__clsP) {
        try {
          rec.set("upstream_base", __clsP);
        } catch (_) {}
      }
      try {
        rec.set("note", "导入于 " + now + (__rmIn ? "｜" + __rmIn : ""));
        if (__rmIn) rec.set("remark", __rmIn);
      } catch (_) {}
      $app.save(rec);
      added++;
    }
    return e.json(200, {
      ok: true,
      added: added,
      skipped: skipped,
      upstream: (function () {
        try {
          return String(body.upstream || "") || __clsP || "auto";
        } catch (_) {
          return "auto";
        }
      })(),
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "rh_pool_import_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- POST /api/admin/rh-pool/{id}/release  (强制把某个 Key 释放回空闲池) ----------
routerAdd("POST", "/api/admin/rh-pool/{id}/release", function (e) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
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
    return String(pwd) === String(expected);
  }
  try {
    if (!requireAdmin()) return e.json(401, { error: "admin_required" });
    var rid = e.request.pathValue("id");
    var rec = null;
    try {
      rec = $app.findRecordById("rh_key_pool", rid);
    } catch (_) {
      rec = null;
    }
    if (!rec) return e.json(404, { error: "not_found" });
    rec.set("status", "free");
    rec.set("assigned_to", "");
    try {
      rec.set("assigned_user", "");
    } catch (_) {}
    try {
      rec.set("api_key_id", "");
    } catch (_) {}
    rec.set("assigned_at", "");
    $app.save(rec);
    return e.json(200, { ok: true, released: rid });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "rh_pool_release_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- DELETE /api/admin/rh-pool/{id}  (彻底删除一把 Key，用于作废/回收) ----------
routerAdd("DELETE", "/api/admin/rh-pool/{id}", function (e) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  function readDb(key) {
    try {
      var rec = $app.findFirstRecordByData("site_settings", "key", key);
      if (!rec) return null;
      return String(rec.get("value") == null ? "" : String(rec.get("value")));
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
    return String(pwd) === String(expected);
  }
  try {
    if (!requireAdmin()) return e.json(401, { error: "admin_required" });
    var rid = e.request.pathValue("id");
    var rec = null;
    try {
      rec = $app.findRecordById("rh_key_pool", rid);
    } catch (_) {
      rec = null;
    }
    if (!rec) return e.json(404, { error: "not_found" });
    $app.delete(rec);
    return e.json(200, { ok: true, deleted: rid });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "rh_pool_delete_failed", message: m, fingerprint: fp(m) });
  }
});
