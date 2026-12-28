/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/payment_requests.pb.js — 业务 collection + REST CRUD 路由 (self-contained)
//
// 由 mcp__rh-pb-hooks__install_business_collection 装. 不要直接 Read+Write 这个文件.
// 业务字段: user:text, amount:number, method:text, transaction_no:text, remark:text, job_status:text
// 路由: list,get,create,update,delete
// list filter 字段: user,job_status,method
// list 默认排序: -created

onBootstrap(function (e) {
  e.next();
  try {
    var existing = null;
    try {
      existing = $app.findCollectionByNameOrId("payment_requests");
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
      addField({ name: "amount", type: "number", required: true });
      addField({ name: "method", type: "text", required: true });
      addField({ name: "transaction_no", type: "text" });
      addField({ name: "remark", type: "text" });
      addField({ name: "job_status", type: "text", required: true });
      addField({ name: "created", type: "autodate", onCreate: true });
      addField({ name: "updated", type: "autodate", onCreate: true, onUpdate: true });
      if (changed) {
        $app.save(existing);
        try {
          $app.logger().info("payment_requests collection upgraded");
        } catch (_) {}
      }
    } else {
      var col = new Collection({
        type: "base",
        name: "payment_requests",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "user", type: "text", required: true },
          { name: "amount", type: "number", required: true },
          { name: "method", type: "text", required: true },
          { name: "transaction_no", type: "text" },
          { name: "remark", type: "text" },
          { name: "job_status", type: "text", required: true },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
      });
      $app.save(col);
      try {
        $app.logger().info("payment_requests collection created");
      } catch (_) {}
    }
  } catch (err) {
    try {
      $app.logger().error("payment_requests bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// GET /api/payment_requests?page=1&perPage=50&sort=-created&user=...&job_status=...&method=...
routerAdd("GET", "/api/payment_requests", function (e) {
  function ensureCollLocal() {
    try {
      return $app.findCollectionByNameOrId("payment_requests");
    } catch (_) {}
    var col = new Collection({
      type: "base",
      name: "payment_requests",
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: "user", type: "text", required: true },
        { name: "amount", type: "number", required: true },
        { name: "method", type: "text", required: true },
        { name: "transaction_no", type: "text" },
        { name: "remark", type: "text" },
        { name: "job_status", type: "text", required: true },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    });
    $app.save(col);
    return $app.findCollectionByNameOrId("payment_requests");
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
    if (query.job_status !== undefined && query.job_status !== "") {
      filterParts.push("job_status = {:job_status}");
      params.job_status = String(query.job_status);
    }
    if (query.method !== undefined && query.method !== "") {
      filterParts.push("method = {:method}");
      params.method = String(query.method);
    }
    var filter = filterParts.length > 0 ? filterParts.join(" && ") : "";
    var records = filter
      ? $app.findRecordsByFilter(
          "payment_requests",
          filter,
          sort,
          perPage,
          (page - 1) * perPage,
          params,
        )
      : $app.findRecordsByFilter("payment_requests", "", sort, perPage, (page - 1) * perPage);
    var items = [];
    for (var i = 0; i < records.length; i++) {
      items.push(records[i].publicExport());
    }
    return e.json(200, { items: items, page: page, perPage: perPage, totalItems: items.length });
  } catch (err) {
    var msg = String((err && err.message) || err);
    try {
      $app.logger().error("payment_requests list: " + msg);
    } catch (_) {}
    return e.json(500, { error: "list_failed", message: msg, fingerprint: msg.substring(0, 80) });
  }
});
// GET /api/payment_requests/{id}
routerAdd("GET", "/api/payment_requests/{id}", function (e) {
  try {
    var id = e.request.pathValue("id");
    if (!id) return e.json(400, { error: "id_required" });
    var rec = null;
    try {
      rec = $app.findRecordById("payment_requests", id);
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
// POST /api/payment_requests  body 字段: user, amount, method, transaction_no, remark, job_status
routerAdd("POST", "/api/payment_requests", function (e) {
  function ensureCollLocal() {
    try {
      return $app.findCollectionByNameOrId("payment_requests");
    } catch (_) {}
    var col = new Collection({
      type: "base",
      name: "payment_requests",
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: "user", type: "text", required: true },
        { name: "amount", type: "number", required: true },
        { name: "method", type: "text", required: true },
        { name: "transaction_no", type: "text" },
        { name: "remark", type: "text" },
        { name: "job_status", type: "text", required: true },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    });
    $app.save(col);
    return $app.findCollectionByNameOrId("payment_requests");
  }
  try {
    var coll = ensureCollLocal();
    var body = e.requestInfo().body || {};
    var rec = new Record(coll);
    rec.set("user", body.user === undefined || body.user === null ? "" : String(body.user));
    rec.set("amount", body.amount === undefined || body.amount === null ? 0 : Number(body.amount));
    rec.set("method", body.method === undefined || body.method === null ? "" : String(body.method));
    rec.set(
      "transaction_no",
      body.transaction_no === undefined || body.transaction_no === null
        ? ""
        : String(body.transaction_no),
    );
    rec.set("remark", body.remark === undefined || body.remark === null ? "" : String(body.remark));
    rec.set(
      "job_status",
      body.job_status === undefined || body.job_status === null ? "" : String(body.job_status),
    );
    $app.save(rec);
    return e.json(200, rec.publicExport());
  } catch (err) {
    var msg = String((err && err.message) || err);
    try {
      $app.logger().error("payment_requests create: " + msg);
    } catch (_) {}
    return e.json(500, { error: "create_failed", message: msg, fingerprint: msg.substring(0, 80) });
  }
});
// PATCH /api/payment_requests/{id}  body 字段同 POST, 只更新 body 里出现的字段
routerAdd("PATCH", "/api/payment_requests/{id}", function (e) {
  try {
    var id = e.request.pathValue("id");
    if (!id) return e.json(400, { error: "id_required" });
    var rec = null;
    try {
      rec = $app.findRecordById("payment_requests", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return e.json(404, { error: "not_found" });
    var body = e.requestInfo().body || {};
    if ("user" in body)
      rec.set("user", body.user === undefined || body.user === null ? "" : String(body.user));
    if ("amount" in body)
      rec.set(
        "amount",
        body.amount === undefined || body.amount === null ? 0 : Number(body.amount),
      );
    if ("method" in body)
      rec.set(
        "method",
        body.method === undefined || body.method === null ? "" : String(body.method),
      );
    if ("transaction_no" in body)
      rec.set(
        "transaction_no",
        body.transaction_no === undefined || body.transaction_no === null
          ? ""
          : String(body.transaction_no),
      );
    if ("remark" in body)
      rec.set(
        "remark",
        body.remark === undefined || body.remark === null ? "" : String(body.remark),
      );
    if ("job_status" in body)
      rec.set(
        "job_status",
        body.job_status === undefined || body.job_status === null ? "" : String(body.job_status),
      );
    $app.save(rec);
    return e.json(200, rec.publicExport());
  } catch (err) {
    var msg = String((err && err.message) || err);
    return e.json(500, { error: "update_failed", message: msg, fingerprint: msg.substring(0, 80) });
  }
});
// DELETE /api/payment_requests/{id}
routerAdd("DELETE", "/api/payment_requests/{id}", function (e) {
  try {
    var id = e.request.pathValue("id");
    if (!id) return e.json(400, { error: "id_required" });
    var rec = null;
    try {
      rec = $app.findRecordById("payment_requests", id);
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
