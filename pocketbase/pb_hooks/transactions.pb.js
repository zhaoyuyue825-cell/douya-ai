/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/transactions.pb.js — 业务 collection + REST CRUD 路由 (self-contained)
//
// 由 mcp__rh-pb-hooks__install_business_collection 装. 不要直接 Read+Write 这个文件.
// 业务字段: user:text, type:text, amount:number, model_slug:text, job_id:text, result_url:url, remark:text
// 路由: list,get,create,update,delete
// list filter 字段: user,type
// list 默认排序: -created

onBootstrap(function (e) {
  e.next();
  try {
    var existing = null;
    try {
      existing = $app.findCollectionByNameOrId("transactions");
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
      addField({ name: "type", type: "text", required: true });
      addField({ name: "amount", type: "number", required: true });
      addField({ name: "model_slug", type: "text" });
      addField({ name: "job_id", type: "text" });
      addField({ name: "result_url", type: "url" });
      addField({ name: "remark", type: "text" });
      addField({ name: "created", type: "autodate", onCreate: true });
      addField({ name: "updated", type: "autodate", onCreate: true, onUpdate: true });
      if (changed) {
        $app.save(existing);
        try {
          $app.logger().info("transactions collection upgraded");
        } catch (_) {}
      }
    } else {
      var col = new Collection({
        type: "base",
        name: "transactions",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "user", type: "text", required: true },
          { name: "type", type: "text", required: true },
          { name: "amount", type: "number", required: true },
          { name: "model_slug", type: "text" },
          { name: "job_id", type: "text" },
          { name: "result_url", type: "url" },
          { name: "remark", type: "text" },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
      });
      $app.save(col);
      try {
        $app.logger().info("transactions collection created");
      } catch (_) {}
    }
  } catch (err) {
    try {
      $app.logger().error("transactions bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// GET /api/transactions?page=1&perPage=50&sort=-created&user=...&type=...
routerAdd("GET", "/api/transactions", function (e) {
  function ensureCollLocal() {
    try {
      return $app.findCollectionByNameOrId("transactions");
    } catch (_) {}
    var col = new Collection({
      type: "base",
      name: "transactions",
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: "user", type: "text", required: true },
        { name: "type", type: "text", required: true },
        { name: "amount", type: "number", required: true },
        { name: "model_slug", type: "text" },
        { name: "job_id", type: "text" },
        { name: "result_url", type: "url" },
        { name: "remark", type: "text" },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    });
    $app.save(col);
    return $app.findCollectionByNameOrId("transactions");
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
    if (query.type !== undefined && query.type !== "") {
      filterParts.push("type = {:type}");
      params.type = String(query.type);
    }
    var filter = filterParts.length > 0 ? filterParts.join(" && ") : "";
    var records = filter
      ? $app.findRecordsByFilter(
          "transactions",
          filter,
          sort,
          perPage,
          (page - 1) * perPage,
          params,
        )
      : $app.findRecordsByFilter("transactions", "", sort, perPage, (page - 1) * perPage);
    var items = [];
    for (var i = 0; i < records.length; i++) {
      items.push(records[i].publicExport());
    }
    return e.json(200, { items: items, page: page, perPage: perPage, totalItems: items.length });
  } catch (err) {
    var msg = String((err && err.message) || err);
    try {
      $app.logger().error("transactions list: " + msg);
    } catch (_) {}
    return e.json(500, { error: "list_failed", message: msg, fingerprint: msg.substring(0, 80) });
  }
});
// GET /api/transactions/{id}
routerAdd("GET", "/api/transactions/{id}", function (e) {
  try {
    var id = e.request.pathValue("id");
    if (!id) return e.json(400, { error: "id_required" });
    var rec = null;
    try {
      rec = $app.findRecordById("transactions", id);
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
// POST /api/transactions  body 字段: user, type, amount, model_slug, job_id, result_url, remark
routerAdd("POST", "/api/transactions", function (e) {
  function ensureCollLocal() {
    try {
      return $app.findCollectionByNameOrId("transactions");
    } catch (_) {}
    var col = new Collection({
      type: "base",
      name: "transactions",
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: "user", type: "text", required: true },
        { name: "type", type: "text", required: true },
        { name: "amount", type: "number", required: true },
        { name: "model_slug", type: "text" },
        { name: "job_id", type: "text" },
        { name: "result_url", type: "url" },
        { name: "remark", type: "text" },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    });
    $app.save(col);
    return $app.findCollectionByNameOrId("transactions");
  }
  try {
    var coll = ensureCollLocal();
    var body = e.requestInfo().body || {};
    var rec = new Record(coll);
    rec.set("user", body.user === undefined || body.user === null ? "" : String(body.user));
    rec.set("type", body.type === undefined || body.type === null ? "" : String(body.type));
    rec.set("amount", body.amount === undefined || body.amount === null ? 0 : Number(body.amount));
    rec.set(
      "model_slug",
      body.model_slug === undefined || body.model_slug === null ? "" : String(body.model_slug),
    );
    rec.set("job_id", body.job_id === undefined || body.job_id === null ? "" : String(body.job_id));
    rec.set(
      "result_url",
      body.result_url === undefined || body.result_url === null ? "" : String(body.result_url),
    );
    rec.set("remark", body.remark === undefined || body.remark === null ? "" : String(body.remark));
    $app.save(rec);
    return e.json(200, rec.publicExport());
  } catch (err) {
    var msg = String((err && err.message) || err);
    try {
      $app.logger().error("transactions create: " + msg);
    } catch (_) {}
    return e.json(500, { error: "create_failed", message: msg, fingerprint: msg.substring(0, 80) });
  }
});
// PATCH /api/transactions/{id}  body 字段同 POST, 只更新 body 里出现的字段
routerAdd("PATCH", "/api/transactions/{id}", function (e) {
  try {
    var id = e.request.pathValue("id");
    if (!id) return e.json(400, { error: "id_required" });
    var rec = null;
    try {
      rec = $app.findRecordById("transactions", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return e.json(404, { error: "not_found" });
    var body = e.requestInfo().body || {};
    if ("user" in body)
      rec.set("user", body.user === undefined || body.user === null ? "" : String(body.user));
    if ("type" in body)
      rec.set("type", body.type === undefined || body.type === null ? "" : String(body.type));
    if ("amount" in body)
      rec.set(
        "amount",
        body.amount === undefined || body.amount === null ? 0 : Number(body.amount),
      );
    if ("model_slug" in body)
      rec.set(
        "model_slug",
        body.model_slug === undefined || body.model_slug === null ? "" : String(body.model_slug),
      );
    if ("job_id" in body)
      rec.set(
        "job_id",
        body.job_id === undefined || body.job_id === null ? "" : String(body.job_id),
      );
    if ("result_url" in body)
      rec.set(
        "result_url",
        body.result_url === undefined || body.result_url === null ? "" : String(body.result_url),
      );
    if ("remark" in body)
      rec.set(
        "remark",
        body.remark === undefined || body.remark === null ? "" : String(body.remark),
      );
    $app.save(rec);
    return e.json(200, rec.publicExport());
  } catch (err) {
    var msg = String((err && err.message) || err);
    return e.json(500, { error: "update_failed", message: msg, fingerprint: msg.substring(0, 80) });
  }
});
// DELETE /api/transactions/{id}
routerAdd("DELETE", "/api/transactions/{id}", function (e) {
  try {
    var id = e.request.pathValue("id");
    if (!id) return e.json(400, { error: "id_required" });
    var rec = null;
    try {
      rec = $app.findRecordById("transactions", id);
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
