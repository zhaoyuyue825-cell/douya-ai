/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/api_keys.pb.js — 业务 collection + REST CRUD 路由 (self-contained)
//
// 由 mcp__rh-pb-hooks__install_business_collection 装. 不要直接 Read+Write 这个文件.
// 业务字段: user:text, display_name:text, key_prefix:text, key_hash:text, status:text, total_quota:number, used_quota:number, group:text, group_models:json, group_discount:number, ip_whitelist:text, last_used_at:date
// 路由: list,get,create,update,delete
// list filter 字段: user,status,group
// list 默认排序: -created

onBootstrap(function (e) {
  e.next();
  try {
    var existing = null;
    try {
      existing = $app.findCollectionByNameOrId("api_keys");
    } catch (_) {
      existing = null;
    }
    if (existing) {
      var changed = false;
      function hasField(name) {
        try {
          return !!existing.fields.getByName(name);
        } catch (_) {}
        try {
          for (var i = 0; i < existing.fields.length; i++) {
            if (String(existing.fields[i].name) === String(name)) return true;
          }
        } catch (_) {}
        return false;
      }
      function addField(def) {
        if (hasField(def.name)) return;
        try {
          existing.fields.add(new Field(def));
          changed = true;
        } catch (_) {}
      }
      addField({ name: "user", type: "text", required: true });
      addField({ name: "display_name", type: "text", required: true });
      addField({ name: "key_prefix", type: "text", required: true });
      addField({ name: "key_hash", type: "text", required: true });
      addField({ name: "status", type: "text", required: true });
      addField({ name: "total_quota", type: "number" });
      addField({ name: "used_quota", type: "number" });
      addField({ name: "group", type: "text", required: true });
      addField({ name: "group_models", type: "json" });
      addField({ name: "group_discount", type: "number" });
      addField({ name: "ip_whitelist", type: "text" });
      addField({ name: "last_used_at", type: "date" });
      addField({ name: "created", type: "autodate", onCreate: true });
      addField({ name: "updated", type: "autodate", onCreate: true, onUpdate: true });
      if (changed) {
        $app.save(existing);
        try {
          $app.logger().info("api_keys collection upgraded");
        } catch (_) {}
      }
    } else {
      var col = new Collection({
        type: "base",
        name: "api_keys",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "user", type: "text", required: true },
          { name: "display_name", type: "text", required: true },
          { name: "key_prefix", type: "text", required: true },
          { name: "key_hash", type: "text", required: true },
          { name: "status", type: "text", required: true },
          { name: "total_quota", type: "number" },
          { name: "used_quota", type: "number" },
          { name: "group", type: "text", required: true },
          { name: "group_models", type: "json" },
          { name: "group_discount", type: "number" },
          { name: "ip_whitelist", type: "text" },
          { name: "last_used_at", type: "date" },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
      });
      $app.save(col);
      try {
        $app.logger().info("api_keys collection created");
      } catch (_) {}
    }
  } catch (err) {
    try {
      $app.logger().error("api_keys bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// GET /api/api_keys?page=1&perPage=50&sort=-created&user=...&status=...&group=...
routerAdd("GET", "/api/api_keys", function (e) {
  // 管理员鉴权（恒定时间比较）
  var __h = e.requestInfo().headers || {};
  var __pwd = String(__h["x_admin_password"] || __h["x-admin-password"] || "");
  var __exp = "__UNCONFIGURED_ADMIN_PASSWORD__";
  try {
    var __db = null;
    try {
      var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
      if (__sr) __db = String(__sr.get("value") || "");
    } catch (_) {}
    if (__db) __exp = __db;
    else __exp = $os.getenv("ADMIN_PASSWORD") || __exp;
  } catch (_) {}
  if (!__pwd || !$security.equal(__pwd, __exp))
    return e.json(401, { error: "unauthorized", message: "需要管理员权限" });
  function ensureCollLocal() {
    try {
      return $app.findCollectionByNameOrId("api_keys");
    } catch (_) {}
    var col = new Collection({
      type: "base",
      name: "api_keys",
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: "user", type: "text", required: true },
        { name: "display_name", type: "text", required: true },
        { name: "key_prefix", type: "text", required: true },
        { name: "key_hash", type: "text", required: true },
        { name: "status", type: "text", required: true },
        { name: "total_quota", type: "number" },
        { name: "used_quota", type: "number" },
        { name: "group", type: "text", required: true },
        { name: "group_models", type: "json" },
        { name: "group_discount", type: "number" },
        { name: "ip_whitelist", type: "text" },
        { name: "last_used_at", type: "date" },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    });
    $app.save(col);
    return $app.findCollectionByNameOrId("api_keys");
  }
  try {
    ensureCollLocal();
    var info = e.requestInfo();
    var query = info.query || {};
    var page = parseInt(String(query.page || "1"), 10) || 1;
    var perPage = parseInt(String(query.perPage || "50"), 10) || 50;
    if (perPage > 200) perPage = 200;
    var sort = String(query.sort || "-created");
    var filterParts = [];
    var params = {};
    if (query.user !== undefined && query.user !== "") {
      filterParts.push("user = {:user}");
      params.user = String(query.user);
    }
    if (query.status !== undefined && query.status !== "") {
      filterParts.push("status = {:status}");
      params.status = String(query.status);
    }
    if (query.group !== undefined && query.group !== "") {
      filterParts.push("group = {:group}");
      params.group = String(query.group);
    }
    var filter = filterParts.length > 0 ? filterParts.join(" && ") : "";
    var records = filter
      ? $app.findRecordsByFilter("api_keys", filter, sort, perPage, (page - 1) * perPage, params)
      : $app.findRecordsByFilter("api_keys", "", sort, perPage, (page - 1) * perPage);
    var items = [];
    for (var i = 0; i < records.length; i++) {
      items.push(records[i].publicExport());
    }
    return e.json(200, { items: items, page: page, perPage: perPage, totalItems: items.length });
  } catch (err) {
    var msg = String((err && err.message) || err);
    try {
      $app.logger().error("api_keys list: " + msg);
    } catch (_) {}
    return e.json(500, { error: "list_failed", message: msg, fingerprint: msg.substring(0, 80) });
  }
});
// GET /api/api_keys/{id}
routerAdd("GET", "/api/api_keys/{id}", function (e) {
  try {
    // 管理员鉴权（恒定时间比较，防时序侧信道）
    var __h = e.requestInfo().headers || {};
    var __pwd = String(__h["x_admin_password"] || __h["x-admin-password"] || "");
    var __exp = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __db = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __db = String(__sr.get("value") || "");
      } catch (_) {}
      if (__db) __exp = __db;
      else __exp = $os.getenv("ADMIN_PASSWORD") || __exp;
    } catch (_) {}
    if (!__pwd || !$security.equal(__pwd, __exp))
      return e.json(401, { error: "unauthorized", message: "需要管理员权限" });

    var id = e.request.pathValue("id");
    if (!id) return e.json(400, { error: "id_required" });
    var rec = null;
    try {
      rec = $app.findRecordById("api_keys", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return e.json(404, { error: "not_found" });
    return e.json(200, rec.publicExport());
  } catch (err) {
    var msg = String((err && err.message) || err);
    return e.json(500, { error: "get_failed", message: msg, fingerprint: msg.substring(0, 80) });
  }
});
// POST /api/api_keys  body 字段: user, display_name, key_prefix, key_hash, status, total_quota, used_quota, group, group_models, group_discount, ip_whitelist, last_used_at
routerAdd("POST", "/api/api_keys", function (e) {
  // 管理员鉴权（恒定时间比较）
  var __h = e.requestInfo().headers || {};
  var __pwd = String(__h["x_admin_password"] || __h["x-admin-password"] || "");
  var __exp = "__UNCONFIGURED_ADMIN_PASSWORD__";
  try {
    var __db = null;
    try {
      var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
      if (__sr) __db = String(__sr.get("value") || "");
    } catch (_) {}
    if (__db) __exp = __db;
    else __exp = $os.getenv("ADMIN_PASSWORD") || __exp;
  } catch (_) {}
  if (!__pwd || !$security.equal(__pwd, __exp))
    return e.json(401, { error: "unauthorized", message: "需要管理员权限" });
  function ensureCollLocal() {
    try {
      return $app.findCollectionByNameOrId("api_keys");
    } catch (_) {}
    var col = new Collection({
      type: "base",
      name: "api_keys",
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: "user", type: "text", required: true },
        { name: "display_name", type: "text", required: true },
        { name: "key_prefix", type: "text", required: true },
        { name: "key_hash", type: "text", required: true },
        { name: "status", type: "text", required: true },
        { name: "total_quota", type: "number" },
        { name: "used_quota", type: "number" },
        { name: "group", type: "text", required: true },
        { name: "group_models", type: "json" },
        { name: "group_discount", type: "number" },
        { name: "ip_whitelist", type: "text" },
        { name: "last_used_at", type: "date" },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    });
    $app.save(col);
    return $app.findCollectionByNameOrId("api_keys");
  }
  try {
    var coll = ensureCollLocal();
    var body = e.requestInfo().body || {};
    var rec = new Record(coll);
    rec.set("user", body.user === undefined || body.user === null ? "" : String(body.user));
    rec.set(
      "display_name",
      body.display_name === undefined || body.display_name === null
        ? ""
        : String(body.display_name),
    );
    rec.set(
      "key_prefix",
      body.key_prefix === undefined || body.key_prefix === null ? "" : String(body.key_prefix),
    );
    rec.set(
      "key_hash",
      body.key_hash === undefined || body.key_hash === null ? "" : String(body.key_hash),
    );
    rec.set("status", body.status === undefined || body.status === null ? "" : String(body.status));
    rec.set(
      "total_quota",
      body.total_quota === undefined || body.total_quota === null ? 0 : Number(body.total_quota),
    );
    rec.set(
      "used_quota",
      body.used_quota === undefined || body.used_quota === null ? 0 : Number(body.used_quota),
    );
    rec.set("group", body.group === undefined || body.group === null ? "" : String(body.group));
    rec.set("group_models", body.group_models);
    rec.set(
      "group_discount",
      body.group_discount === undefined || body.group_discount === null
        ? 0
        : Number(body.group_discount),
    );
    rec.set(
      "ip_whitelist",
      body.ip_whitelist === undefined || body.ip_whitelist === null
        ? ""
        : String(body.ip_whitelist),
    );
    rec.set(
      "last_used_at",
      body.last_used_at === undefined || body.last_used_at === null
        ? ""
        : String(body.last_used_at),
    );
    $app.save(rec);
    return e.json(200, rec.publicExport());
  } catch (err) {
    var msg = String((err && err.message) || err);
    try {
      $app.logger().error("api_keys create: " + msg);
    } catch (_) {}
    return e.json(500, { error: "create_failed", message: msg, fingerprint: msg.substring(0, 80) });
  }
});
// PATCH /api/api_keys/{id}  body 字段同 POST, 只更新 body 里出现的字段
routerAdd("PATCH", "/api/api_keys/{id}", function (e) {
  try {
    // 管理员鉴权（恒定时间比较，防时序侧信道）
    var __h = e.requestInfo().headers || {};
    var __pwd = String(__h["x_admin_password"] || __h["x-admin-password"] || "");
    var __exp = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __db = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __db = String(__sr.get("value") || "");
      } catch (_) {}
      if (__db) __exp = __db;
      else __exp = $os.getenv("ADMIN_PASSWORD") || __exp;
    } catch (_) {}
    if (!__pwd || !$security.equal(__pwd, __exp))
      return e.json(401, { error: "unauthorized", message: "需要管理员权限" });

    var id = e.request.pathValue("id");
    if (!id) return e.json(400, { error: "id_required" });
    var rec = null;
    try {
      rec = $app.findRecordById("api_keys", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return e.json(404, { error: "not_found" });
    var body = e.requestInfo().body || {};
    if ("user" in body)
      rec.set("user", body.user === undefined || body.user === null ? "" : String(body.user));
    if ("display_name" in body)
      rec.set(
        "display_name",
        body.display_name === undefined || body.display_name === null
          ? ""
          : String(body.display_name),
      );
    if ("key_prefix" in body)
      rec.set(
        "key_prefix",
        body.key_prefix === undefined || body.key_prefix === null ? "" : String(body.key_prefix),
      );
    if ("key_hash" in body)
      rec.set(
        "key_hash",
        body.key_hash === undefined || body.key_hash === null ? "" : String(body.key_hash),
      );
    if ("status" in body)
      rec.set(
        "status",
        body.status === undefined || body.status === null ? "" : String(body.status),
      );
    if ("total_quota" in body)
      rec.set(
        "total_quota",
        body.total_quota === undefined || body.total_quota === null ? 0 : Number(body.total_quota),
      );
    if ("used_quota" in body)
      rec.set(
        "used_quota",
        body.used_quota === undefined || body.used_quota === null ? 0 : Number(body.used_quota),
      );
    if ("group" in body)
      rec.set("group", body.group === undefined || body.group === null ? "" : String(body.group));
    if ("group_models" in body) rec.set("group_models", body.group_models);
    if ("group_discount" in body)
      rec.set(
        "group_discount",
        body.group_discount === undefined || body.group_discount === null
          ? 0
          : Number(body.group_discount),
      );
    if ("ip_whitelist" in body)
      rec.set(
        "ip_whitelist",
        body.ip_whitelist === undefined || body.ip_whitelist === null
          ? ""
          : String(body.ip_whitelist),
      );
    if ("last_used_at" in body)
      rec.set(
        "last_used_at",
        body.last_used_at === undefined || body.last_used_at === null
          ? ""
          : String(body.last_used_at),
      );
    $app.save(rec);
    return e.json(200, rec.publicExport());
  } catch (err) {
    var msg = String((err && err.message) || err);
    return e.json(500, { error: "update_failed", message: msg, fingerprint: msg.substring(0, 80) });
  }
});
// DELETE /api/api_keys/{id}
routerAdd("DELETE", "/api/api_keys/{id}", function (e) {
  try {
    // 管理员鉴权（恒定时间比较，防时序侧信道）
    var __h = e.requestInfo().headers || {};
    var __pwd = String(__h["x_admin_password"] || __h["x-admin-password"] || "");
    var __exp = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __db = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __db = String(__sr.get("value") || "");
      } catch (_) {}
      if (__db) __exp = __db;
      else __exp = $os.getenv("ADMIN_PASSWORD") || __exp;
    } catch (_) {}
    if (!__pwd || !$security.equal(__pwd, __exp))
      return e.json(401, { error: "unauthorized", message: "需要管理员权限" });

    var id = e.request.pathValue("id");
    if (!id) return e.json(400, { error: "id_required" });
    var rec = null;
    try {
      rec = $app.findRecordById("api_keys", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return e.json(404, { error: "not_found" });
    $app.delete(rec);
    return e.json(200, { ok: true });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return e.json(500, { error: "delete_failed", message: msg, fingerprint: msg.substring(0, 80) });
  }
});
