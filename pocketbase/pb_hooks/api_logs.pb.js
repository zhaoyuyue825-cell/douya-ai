/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/api_logs.pb.js — 业务 collection + REST CRUD 路由 (self-contained)
//
// 由 mcp__rh-pb-hooks__install_business_collection 装. 不要直接 Read+Write 这个文件.
// 业务字段: user:text, key_id:text, key_prefix:text, model:text, prompt_preview:text, cost:number, job_status:text, error_message:text, result_url:url, ip:text, duration_ms:number
// 路由: list,get,create,update,delete
// list filter 字段: user,model,job_status,key_id
// list 默认排序: -created

onBootstrap(function (e) {
  e.next();
  try {
    var existing = null;
    try {
      existing = $app.findCollectionByNameOrId("api_logs");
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
      addField({ name: "key_id", type: "text", required: true });
      addField({ name: "key_prefix", type: "text", required: true });
      addField({ name: "model", type: "text", required: true });
      addField({ name: "prompt_preview", type: "text" });
      addField({ name: "cost", type: "number" });
      addField({ name: "job_status", type: "text", required: true });
      addField({ name: "error_message", type: "text" });
      addField({ name: "result_url", type: "url" });
      addField({ name: "ip", type: "text" });
      addField({ name: "duration_ms", type: "number" });
      addField({ name: "created", type: "autodate", onCreate: true });
      addField({ name: "updated", type: "autodate", onCreate: true, onUpdate: true });
      // 失败调用的 cost 恒为 0：必填数字字段会把 0 判成「空值」而拒写，
      // 曾导致失败日志静默丢失（控制台看不到失败、也查不到用的哪把通道）。费用字段必须允许 0。
      try {
        var __costF = existing.fields.getByName("cost");
        if (__costF && __costF.required) {
          __costF.required = false;
          changed = true;
        }
      } catch (_) {}
      if (changed) {
        $app.save(existing);
        try {
          $app.logger().info("api_logs collection upgraded");
        } catch (_) {}
      }
    } else {
      var col = new Collection({
        type: "base",
        name: "api_logs",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "user", type: "text", required: true },
          { name: "key_id", type: "text", required: true },
          { name: "key_prefix", type: "text", required: true },
          { name: "model", type: "text", required: true },
          { name: "prompt_preview", type: "text" },
          { name: "cost", type: "number", required: true },
          { name: "job_status", type: "text", required: true },
          { name: "error_message", type: "text" },
          { name: "result_url", type: "url" },
          { name: "ip", type: "text" },
          { name: "duration_ms", type: "number" },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
      });
      $app.save(col);
      try {
        $app.logger().info("api_logs collection created");
      } catch (_) {}
    }
  } catch (err) {
    try {
      $app.logger().error("api_logs bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// GET /api/api_logs?page=1&perPage=50&sort=-created&user=...&model=...&job_status=...&key_id=...
routerAdd("GET", "/api/api_logs", function (e) {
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
      return $app.findCollectionByNameOrId("api_logs");
    } catch (_) {}
    var col = new Collection({
      type: "base",
      name: "api_logs",
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: "user", type: "text", required: true },
        { name: "key_id", type: "text", required: true },
        { name: "key_prefix", type: "text", required: true },
        { name: "model", type: "text", required: true },
        { name: "prompt_preview", type: "text" },
        { name: "cost", type: "number", required: true },
        { name: "job_status", type: "text", required: true },
        { name: "error_message", type: "text" },
        { name: "result_url", type: "url" },
        { name: "ip", type: "text" },
        { name: "duration_ms", type: "number" },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    });
    $app.save(col);
    return $app.findCollectionByNameOrId("api_logs");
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
    if (query.model !== undefined && query.model !== "") {
      filterParts.push("model = {:model}");
      params.model = String(query.model);
    }
    if (query.job_status !== undefined && query.job_status !== "") {
      filterParts.push("job_status = {:job_status}");
      params.job_status = String(query.job_status);
    }
    if (query.key_id !== undefined && query.key_id !== "") {
      filterParts.push("key_id = {:key_id}");
      params.key_id = String(query.key_id);
    }
    var filter = filterParts.length > 0 ? filterParts.join(" && ") : "";
    var records = filter
      ? $app.findRecordsByFilter("api_logs", filter, sort, perPage, (page - 1) * perPage, params)
      : $app.findRecordsByFilter("api_logs", "", sort, perPage, (page - 1) * perPage);
    var items = [];
    for (var i = 0; i < records.length; i++) {
      items.push(records[i].publicExport());
    }
    return e.json(200, { items: items, page: page, perPage: perPage, totalItems: items.length });
  } catch (err) {
    var msg = String((err && err.message) || err);
    try {
      $app.logger().error("api_logs list: " + msg);
    } catch (_) {}
    return e.json(500, { error: "list_failed", message: msg, fingerprint: msg.substring(0, 80) });
  }
});
// GET /api/api_logs/{id}
routerAdd("GET", "/api/api_logs/{id}", function (e) {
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
      rec = $app.findRecordById("api_logs", id);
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
// POST /api/api_logs  body 字段: user, key_id, key_prefix, model, prompt_preview, cost, job_status, error_message, result_url, ip, duration_ms
routerAdd("POST", "/api/api_logs", function (e) {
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
      return $app.findCollectionByNameOrId("api_logs");
    } catch (_) {}
    var col = new Collection({
      type: "base",
      name: "api_logs",
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: "user", type: "text", required: true },
        { name: "key_id", type: "text", required: true },
        { name: "key_prefix", type: "text", required: true },
        { name: "model", type: "text", required: true },
        { name: "prompt_preview", type: "text" },
        { name: "cost", type: "number", required: true },
        { name: "job_status", type: "text", required: true },
        { name: "error_message", type: "text" },
        { name: "result_url", type: "url" },
        { name: "ip", type: "text" },
        { name: "duration_ms", type: "number" },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    });
    $app.save(col);
    return $app.findCollectionByNameOrId("api_logs");
  }
  try {
    var coll = ensureCollLocal();
    var body = e.requestInfo().body || {};
    var rec = new Record(coll);
    rec.set("user", body.user === undefined || body.user === null ? "" : String(body.user));
    rec.set("key_id", body.key_id === undefined || body.key_id === null ? "" : String(body.key_id));
    rec.set(
      "key_prefix",
      body.key_prefix === undefined || body.key_prefix === null ? "" : String(body.key_prefix),
    );
    rec.set("model", body.model === undefined || body.model === null ? "" : String(body.model));
    rec.set(
      "prompt_preview",
      body.prompt_preview === undefined || body.prompt_preview === null
        ? ""
        : String(body.prompt_preview),
    );
    rec.set("cost", body.cost === undefined || body.cost === null ? 0 : Number(body.cost));
    rec.set(
      "job_status",
      body.job_status === undefined || body.job_status === null ? "" : String(body.job_status),
    );
    rec.set(
      "error_message",
      body.error_message === undefined || body.error_message === null
        ? ""
        : String(body.error_message),
    );
    rec.set(
      "result_url",
      body.result_url === undefined || body.result_url === null ? "" : String(body.result_url),
    );
    rec.set("ip", body.ip === undefined || body.ip === null ? "" : String(body.ip));
    rec.set(
      "duration_ms",
      body.duration_ms === undefined || body.duration_ms === null ? 0 : Number(body.duration_ms),
    );
    $app.save(rec);
    return e.json(200, rec.publicExport());
  } catch (err) {
    var msg = String((err && err.message) || err);
    try {
      $app.logger().error("api_logs create: " + msg);
    } catch (_) {}
    return e.json(500, { error: "create_failed", message: msg, fingerprint: msg.substring(0, 80) });
  }
});
// PATCH /api/api_logs/{id}  body 字段同 POST, 只更新 body 里出现的字段
routerAdd("PATCH", "/api/api_logs/{id}", function (e) {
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
      rec = $app.findRecordById("api_logs", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return e.json(404, { error: "not_found" });
    var body = e.requestInfo().body || {};
    if ("user" in body)
      rec.set("user", body.user === undefined || body.user === null ? "" : String(body.user));
    if ("key_id" in body)
      rec.set(
        "key_id",
        body.key_id === undefined || body.key_id === null ? "" : String(body.key_id),
      );
    if ("key_prefix" in body)
      rec.set(
        "key_prefix",
        body.key_prefix === undefined || body.key_prefix === null ? "" : String(body.key_prefix),
      );
    if ("model" in body)
      rec.set("model", body.model === undefined || body.model === null ? "" : String(body.model));
    if ("prompt_preview" in body)
      rec.set(
        "prompt_preview",
        body.prompt_preview === undefined || body.prompt_preview === null
          ? ""
          : String(body.prompt_preview),
      );
    if ("cost" in body)
      rec.set("cost", body.cost === undefined || body.cost === null ? 0 : Number(body.cost));
    if ("job_status" in body)
      rec.set(
        "job_status",
        body.job_status === undefined || body.job_status === null ? "" : String(body.job_status),
      );
    if ("error_message" in body)
      rec.set(
        "error_message",
        body.error_message === undefined || body.error_message === null
          ? ""
          : String(body.error_message),
      );
    if ("result_url" in body)
      rec.set(
        "result_url",
        body.result_url === undefined || body.result_url === null ? "" : String(body.result_url),
      );
    if ("ip" in body)
      rec.set("ip", body.ip === undefined || body.ip === null ? "" : String(body.ip));
    if ("duration_ms" in body)
      rec.set(
        "duration_ms",
        body.duration_ms === undefined || body.duration_ms === null ? 0 : Number(body.duration_ms),
      );
    $app.save(rec);
    return e.json(200, rec.publicExport());
  } catch (err) {
    var msg = String((err && err.message) || err);
    return e.json(500, { error: "update_failed", message: msg, fingerprint: msg.substring(0, 80) });
  }
});
// DELETE /api/api_logs/{id}
routerAdd("DELETE", "/api/api_logs/{id}", function (e) {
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
      rec = $app.findRecordById("api_logs", id);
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
