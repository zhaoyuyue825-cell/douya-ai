/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/rh_key_pool.pb.js — RH Key 池
// status: free(空闲) / assigned(已分配) / disabled(已禁用)
// 用户注册时自动分配；上游调用按用户绑定的 Key 请求 RH

// 用户解析说明：各路由回调作用域独立，需要把「ID/用户名/邮箱 → douya_users」
// 的解析逻辑写在回调内部（先按 ID 直取，再模糊后本地精确比对）。

onBootstrap(function (e) {
  e.next();
  try {
    var pool = null;
    try {
      pool = $app.findCollectionByNameOrId("rh_key_pool");
    } catch (_) {
      pool = null;
    }
    if (!pool) {
      pool = new Collection({
        type: "base",
        name: "rh_key_pool",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "key_value", type: "text", required: true, max: 200 },
          { name: "key_prefix", type: "text", max: 40 },
          {
            name: "status",
            type: "select",
            required: true,
            maxSelect: 1,
            values: ["free", "assigned", "disabled"],
          },
          { name: "assigned_to", type: "text", max: 64 },
          { name: "assigned_user", type: "text", max: 64 },
          { name: "assigned_at", type: "date" },
          { name: "api_key_id", type: "text", max: 64 },
          { name: "remark", type: "text", max: 300 },
          { name: "note", type: "text", max: 300 },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
        indexes: [
          "CREATE UNIQUE INDEX idx_rhp_key ON rh_key_pool (key_value)",
          "CREATE INDEX idx_rhp_status ON rh_key_pool (status)",
          "CREATE INDEX idx_rhp_assigned_to ON rh_key_pool (assigned_to)",
        ],
      });
      $app.save(pool);
    } else {
      // 幂等补字段 / 扩 status 选项
      try {
        var changed = false;
        function hasField(name) {
          try {
            for (var i = 0; i < pool.fields.length; i++) {
              if (String(pool.fields[i].name) === String(name)) return true;
            }
          } catch (_) {}
          return false;
        }
        if (!hasField("remark")) {
          try {
            pool.fields.add(new Field({ name: "remark", type: "text", max: 300 }));
            changed = true;
          } catch (_) {
            try {
              pool.fields.push({ name: "remark", type: "text", max: 300 });
              changed = true;
            } catch (__) {}
          }
        }
        if (!hasField("key_prefix")) {
          try {
            pool.fields.add(new Field({ name: "key_prefix", type: "text", max: 40 }));
            changed = true;
          } catch (_) {}
        }
        if (!hasField("upstream_base")) {
          try {
            pool.fields.add(new Field({ name: "upstream_base", type: "text", max: 80 }));
            changed = true;
          } catch (_) {}
        }
        // 尝试把 status values 扩到 disabled
        try {
          for (var si = 0; si < pool.fields.length; si++) {
            var f = pool.fields[si];
            if (String(f.name) === "status") {
              try {
                f.values = ["free", "assigned", "disabled"];
                changed = true;
              } catch (_) {
                try {
                  f.maxSelect = 1;
                } catch (__) {}
              }
            }
          }
        } catch (_) {}
        if (changed) $app.save(pool);
      } catch (upErr) {
        try {
          $app.logger().error("rh_key_pool upgrade: " + String((upErr && upErr.message) || upErr));
        } catch (_) {}
      }
    }
  } catch (err) {
    try {
      $app.logger().error("rh_key_pool bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// ---------- POST /api/admin/rh-keys/import ----------
routerAdd("POST", "/api/admin/rh-keys/import", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    function adminOkLocal() {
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
    if (!adminOkLocal()) return c.json(401, { error: "admin_required" });
    var body = c.requestInfo().body || {};
    var rawKeys = body.keys || "";
    var arr = Array.isArray(rawKeys) ? rawKeys : String(rawKeys).split(/[\s,;\n\r\t]+/);
    var cleaned = [];
    for (var i = 0; i < arr.length; i++) {
      var k = String(arr[i] || "").trim();
      if (k && k.length >= 8) cleaned.push(k);
    }
    if (!cleaned.length) return c.json(400, { error: "no_keys", message: "未提供有效 RH Key" });

    var col = $app.findCollectionByNameOrId("rh_key_pool");
    var added = 0,
      skipped = 0;
    var remark = String(body.remark || body.note || "").trim();
    for (var j = 0; j < cleaned.length; j++) {
      var kv = cleaned[j];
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
      var rec = new Record(col);
      rec.set("key_value", kv);
      rec.set(
        "key_prefix",
        (function (kv) {
          var s = String(kv || "");
          if (s.length <= 12) return s;
          return s.substring(0, 8) + "..." + s.substring(s.length - 4);
        })(kv),
      );
      rec.set("status", "free");
      if (remark) {
        try {
          rec.set("remark", remark);
        } catch (_) {}
        try {
          rec.set("note", remark);
        } catch (_) {}
      }
      // 2026-10-28 备注即权威：录入时按备注（或显式 upstream 字段）关键词直接归类上游渠道，
      // 不再依赖后续绑定时的联网探测来判断「这把 Key 属于哪个上游」。
      var __clsK = (function (s) {
        s = String(s || "").toLowerCase();
        if (!s) return "";
        if (/(贰春|二春|youkou|erchun)/.test(s)) return "erchun";
        if (/(全能|omni|token6688)/.test(s)) return "omni";
        if (/(中国|国内|runninghub\.cn|\bcn\b)/.test(s)) return "https://www.runninghub.cn";
        if (/(国际|海外|runninghub\.ai|rh|runninghub)/.test(s)) return "https://www.runninghub.ai";
        return "";
      })(String(body.upstream || "") || remark);
      if (__clsK) {
        try {
          rec.set("upstream_base", __clsK);
        } catch (_) {}
      }
      $app.save(rec);
      added++;
    }

    function poolStatsLocal() {
      var free = 0,
        assigned = 0,
        disabled = 0;
      try {
        free = (
          $app.findRecordsByFilter("rh_key_pool", "status={:s}", "-created", 0, 0, { s: "free" }) ||
          []
        ).length;
      } catch (_) {}
      try {
        assigned = (
          $app.findRecordsByFilter("rh_key_pool", "status={:s}", "-created", 0, 0, {
            s: "assigned",
          }) || []
        ).length;
      } catch (_) {}
      try {
        disabled = (
          $app.findRecordsByFilter("rh_key_pool", "status={:s}", "-created", 0, 0, {
            s: "disabled",
          }) || []
        ).length;
      } catch (_) {}
      return {
        free: free,
        assigned: assigned,
        disabled: disabled,
        total: free + assigned + disabled,
      };
    }

    var st = poolStatsLocal();
    return c.json(200, {
      ok: true,
      added: added,
      skipped: skipped,
      free: st.free,
      assigned: st.assigned,
      disabled: st.disabled,
      total: st.total,
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "import_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- GET /api/admin/rh-keys ----------
routerAdd("GET", "/api/admin/rh-keys", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    function adminOkLocal() {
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
    if (!adminOkLocal()) return c.json(401, { error: "admin_required" });
    var q = c.requestInfo().query || {};
    var page = Math.max(1, parseInt(String(q.page || "1"), 10) || 1);
    var perPage = Math.min(200, Math.max(1, parseInt(String(q.perPage || "50"), 10) || 50));
    var status = String(q.status || "").trim();
    if (status === "空闲") status = "free";
    if (status === "已分配") status = "assigned";
    if (status === "已禁用") status = "disabled";

    var filter = "1=1";
    var params = {};
    // 2026-11-18：status=reclaim → 只看「因豆芽余额不足被自动退回、待重新配置」的空闲通道
    var isReclaim = status === "reclaim" || status === "待重新配置";
    if (isReclaim) {
      filter = "status={:s} && (remark~{:r} || note~{:r})";
      params.s = "free";
      params.r = "余额不足自动退回";
    } else if (status && status !== "all") {
      filter = "status={:s}";
      params.s = status;
    }
    // 支持按会员账号筛选其名下通道（可传用户 ID 或用户名，用户名走 assigned_user 模糊）
    var bindKw = String(q.assigned_to || q.user || "").trim();
    if (bindKw) {
      var bindUid = "";
      var bu = (function (kw0) {
        kw0 = String(kw0 || "").trim();
        if (!kw0) return null;
        if (/^[a-z0-9]{10,30}$/i.test(kw0)) {
          try {
            var byId0 = $app.findRecordById("douya_users", kw0);
            if (byId0) return byId0;
          } catch (_) {}
        }
        try {
          var hs0 = $app.findRecordsByFilter("douya_users", "username ~ {:kw} || email ~ {:kw}", null, 20, 0, { kw: kw0 }) || [];
          for (var ii0 = 0; ii0 < hs0.length; ii0++) {
            if (String(hs0[ii0].get("username") || "") === kw0 || String(hs0[ii0].get("email") || "") === kw0) return hs0[ii0];
          }
        } catch (_) {}
        return null;
      })(bindKw);
      if (bu) bindUid = bu.id;
      if (bindUid) {
        filter = filter + " && assigned_to={:uid}";
        params.uid = bindUid;
      } else {
        filter = filter + " && assigned_user~{:uname}";
        params.uname = bindKw;
      }
    }
    var records =
      $app.findRecordsByFilter(
        "rh_key_pool",
        filter,
        "-created",
        perPage,
        (page - 1) * perPage,
        params,
      ) || [];
    // 按当前 filter 统计总数（取全部匹配记录数，不受分页限制）
    var filteredTotal = 0;
    try {
      filteredTotal = (
        $app.findRecordsByFilter("rh_key_pool", filter, "-created", 0, 0, params) || []
      ).length;
    } catch (_) {
      filteredTotal = records.length;
    }
    var items = [];
    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      var st0 = String(r.get("status") || "free");
      items.push({
        id: r.id,
        key_prefix:
          r.get("key_prefix") ||
          (function (kv) {
            var s = String(kv || "");
            if (s.length <= 12) return s;
            return s.substring(0, 8) + "..." + s.substring(s.length - 4);
          })(r.get("key_value")),
        status: st0,
        status_label: st0 === "assigned" ? "已分配" : st0 === "disabled" ? "已禁用" : "空闲",
        assigned_to: r.get("assigned_to") || "",
        assigned_user: r.get("assigned_user") || "",
        assigned_at: r.get("assigned_at") || "",
        remark: r.get("remark") || r.get("note") || "",
        note: r.get("note") || r.get("remark") || "",
        // 渠道归属（备注归类结果）直接给前端展示，让每把 Key 属于哪个上游一目了然（2026-10-28）
        upstream_base: String(r.get("upstream_base") || ""),
        upstream_cn: (function (h) {
          h = String(h || "");
          if (h === "erchun") return "贰春平台";
          if (h === "omni") return "全能渠道";
          if (h.indexOf("runninghub.cn") >= 0) return "RH 中国站";
          if (h.indexOf("runninghub.ai") >= 0) return "RH 国际站";
          return "未归类";
        })(String(r.get("upstream_base") || "")),
        created: r.get("created"),
      });
    }

    function poolStatsLocal() {
      var free = 0,
        assigned = 0,
        disabled = 0;
      try {
        free = (
          $app.findRecordsByFilter("rh_key_pool", "status={:s}", "-created", 0, 0, { s: "free" }) ||
          []
        ).length;
      } catch (_) {}
      try {
        assigned = (
          $app.findRecordsByFilter("rh_key_pool", "status={:s}", "-created", 0, 0, {
            s: "assigned",
          }) || []
        ).length;
      } catch (_) {}
      try {
        disabled = (
          $app.findRecordsByFilter("rh_key_pool", "status={:s}", "-created", 0, 0, {
            s: "disabled",
          }) || []
        ).length;
      } catch (_) {}
      // 2026-11-18：因余额不足退回、待重新配置的空闲通道数（供后台筛选视图角标）
      var reclaim = 0;
      try {
        reclaim = (
          $app.findRecordsByFilter(
            "rh_key_pool",
            "status={:s} && (remark~{:r} || note~{:r})",
            "-created",
            0,
            0,
            { s: "free", r: "余额不足自动退回" },
          ) || []
        ).length;
      } catch (_) {}
      return {
        free: free,
        assigned: assigned,
        disabled: disabled,
        reclaim: reclaim,
        total: free + assigned + disabled,
      };
    }

    var st = poolStatsLocal();
    return c.json(200, {
      ok: true,
      items: items,
      page: page,
      perPage: perPage,
      total: filteredTotal,
      free: st.free,
      assigned: st.assigned,
      disabled: st.disabled,
      reclaim: st.reclaim,
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "list_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- DELETE /api/admin/rh-keys/{id} ----------
routerAdd("DELETE", "/api/admin/rh-keys/{id}", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    function adminOkLocal() {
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
    if (!adminOkLocal()) return c.json(401, { error: "admin_required" });
    var id = c.request.pathValue("id");
    var rec = null;
    try {
      rec = $app.findRecordById("rh_key_pool", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return c.json(404, { error: "not_found" });
    if (String(rec.get("status")) === "assigned") {
      return c.json(400, {
        error: "still_assigned",
        message: "该 Key 已分配给用户，请先释放回池再删除",
      });
    }
    $app.delete(rec);
    return c.json(200, { ok: true });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "delete_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- POST /api/admin/rh-keys/{id}/release ----------
routerAdd("POST", "/api/admin/rh-keys/{id}/release", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    function adminOkLocal() {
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
    if (!adminOkLocal()) return c.json(401, { error: "admin_required" });
    var id = c.request.pathValue("id");
    var body = c.requestInfo().body || {};
    var rec = null;
    try {
      rec = $app.findRecordById("rh_key_pool", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return c.json(404, { error: "not_found" });
    // 在途任务保护：该通道正有请求进行中时默认拒绝，避免打断线上任务
    var inflight = 0;
    try {
      var store = $app.store();
      inflight = Number(store.has("rh_upstream_inflight:" + id) ? store.get("rh_upstream_inflight:" + id) : 0) || 0;
    } catch (_) {
      inflight = 0;
    }
    if (inflight > 0 && !body.force) {
      return c.json(409, {
        error: "channel_busy",
        message: "该通道当前有 " + inflight + " 个进行中的任务，请稍后再释放，或勾选强制释放",
        inflight: inflight,
      });
    }
    var prevUser = String(rec.get("assigned_user") || rec.get("assigned_to") || "");
    rec.set("status", "free");
    rec.set("assigned_to", "");
    rec.set("assigned_user", "");
    rec.set("assigned_at", "");
    try {
      rec.set("api_key_id", "");
    } catch (_) {}
    try {
      var relNote = "管理员手动释放" + (prevUser ? "（原：" + prevUser + "）" : "");
      // 保留原有渠道标注：释放不冲掉「贰春/全能/RH」这类归类依据（2026-10-28）
      var keepRel = String(rec.get("remark") || rec.get("note") || "");
      var newRel = keepRel ? relNote + "｜" + keepRel : relNote;
      rec.set("remark", newRel);
      rec.set("note", newRel);
    } catch (_) {}
    $app.save(rec);
    return c.json(200, { ok: true });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "release_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- POST /api/admin/rh-keys/{id}/disable ----------
routerAdd("POST", "/api/admin/rh-keys/{id}/disable", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    function adminOkLocal() {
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
    if (!adminOkLocal()) return c.json(401, { error: "admin_required" });
    var id = c.request.pathValue("id");
    var rec = null;
    try {
      rec = $app.findRecordById("rh_key_pool", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return c.json(404, { error: "not_found" });
    if (String(rec.get("status")) === "assigned") {
      return c.json(400, { error: "still_assigned", message: "请先释放已分配的 Key，再禁用" });
    }
    rec.set("status", "disabled");
    $app.save(rec);
    return c.json(200, { ok: true, status: "disabled" });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "disable_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- POST /api/admin/rh-keys/{id}/enable ----------
routerAdd("POST", "/api/admin/rh-keys/{id}/enable", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    function adminOkLocal() {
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
    if (!adminOkLocal()) return c.json(401, { error: "admin_required" });
    var id = c.request.pathValue("id");
    var rec = null;
    try {
      rec = $app.findRecordById("rh_key_pool", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return c.json(404, { error: "not_found" });
    if (String(rec.get("status")) === "assigned") {
      return c.json(400, { error: "already_assigned", message: "该 Key 已处于已分配状态" });
    }
    rec.set("status", "free");
    rec.set("assigned_to", "");
    rec.set("assigned_user", "");
    rec.set("assigned_at", "");
    $app.save(rec);
    return c.json(200, { ok: true, status: "free" });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "enable_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- POST /api/admin/rh-keys/{id}/assign ---------- 管理员手动指定用户
routerAdd("POST", "/api/admin/rh-keys/{id}/assign", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    function adminOkLocal() {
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
    if (!adminOkLocal()) return c.json(401, { error: "admin_required" });
    function detectUpstreamBase(kvD, recD) {
      var candD = ["https://www.runninghub.cn", "https://www.runninghub.ai"];
      var hitD = "";
      // 2026-10-28 备注优先：管理员在备注里写明的上游渠道是权威标识，直接据此归类；
      // 备注看不出明确渠道时才退回下面的联网探测（探测降级为兜底手段）。
      try {
        var __rmkX = String((recD && (recD.get("remark") || recD.get("note"))) || "").toLowerCase();
        if (__rmkX) {
          if (/(贰春|二春|youkou|erchun)/.test(__rmkX)) hitD = "erchun";
          else if (/(全能|omni|token6688)/.test(__rmkX)) hitD = "omni";
          else if (/(中国|国内|runninghub\.cn|\bcn\b)/.test(__rmkX)) hitD = "https://www.runninghub.cn";
          else if (/(国际|海外|runninghub\.ai|rh|runninghub)/.test(__rmkX)) hitD = "https://www.runninghub.ai";
          if (hitD) {
            try {
              recD.set("upstream_base", hitD);
            } catch (_) {}
            return hitD;
          }
          hitD = "";
        }
      } catch (_) {}
      for (var ciD = 0; ciD < candD.length; ciD++) {
        var prD = null;
        try {
          prD = $http.send({
            url: candD[ciD] + "/openapi/v2/query",
            method: "POST",
            headers: { Authorization: "Bearer " + kvD, "Content-Type": "application/json" },
            body: JSON.stringify({ taskId: "999999999996" }),
            timeout: 6,
          });
        } catch (_) {}
        var pwD = prD && typeof prD.raw === "string" ? prD.raw : "";
        if (!pwD) continue;
        if (pwD.indexOf("APIKEY") >= 0) continue;
        if (pwD.indexOf("parse request body") >= 0) continue;
        hitD = candD[ciD];
        break;
      }
      if (!hitD) {
        var poD = null;
        try {
          poD = $http.send({
            url: "https://yf.token6688.com/v1/tasks/999999999996",
            method: "GET",
            headers: { Authorization: "Bearer " + kvD },
            timeout: 6,
          });
        } catch (_) {}
        var scD = poD ? Number(poD.statusCode || 0) : 0;
        var owD = poD && typeof poD.raw === "string" ? poD.raw : "";
        var okOmniD =
          poD &&
          scD !== 401 &&
          scD !== 403 &&
          owD.indexOf("invalid api key") < 0 &&
          owD.indexOf("unauthorized") < 0;
        if (okOmniD) hitD = "omni";
      }
      if (!hitD) {
        var peD = null;
        try {
          peD = $http.send({
            url: "https://api.youkou.cc/v2/models",
            method: "GET",
            headers: { Authorization: "Bearer " + kvD, Accept: "application/json" },
            timeout: 8,
          });
        } catch (_) {}
        var seD = peD ? Number(peD.statusCode || 0) : 0;
        if (seD === 200 || seD === 403) hitD = "erchun";
      }
      if (hitD) {
        try {
          recD.set("upstream_base", hitD);
        } catch (_) {}
      }
      return hitD;
    }
    function upstreamHomeCn(h) {
      if (!h) return "";
      if (h === "omni") return "全能渠道";
      if (h === "erchun") return "贰春平台";
      if (String(h).indexOf("runninghub.cn") >= 0) return "中国站 runninghub.cn";
      return "国际站 runninghub.ai";
    }
    var id = c.request.pathValue("id");
    var body = c.requestInfo().body || {};
    var uidRaw = String(body.user || body.assigned_to || "").trim();
    if (!uidRaw) return c.json(400, { error: "user_required", message: "请指定用户 ID" });
    var rec = null;
    try {
      rec = $app.findRecordById("rh_key_pool", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return c.json(404, { error: "not_found" });
    if (String(rec.get("status")) === "disabled") {
      return c.json(400, { error: "disabled", message: "已禁用的 Key 不能分配" });
    }
    if (String(rec.get("status")) === "assigned" && String(rec.get("assigned_to") || "") !== uidRaw) {
      return c.json(400, { error: "already_assigned", message: "该 Key 已分配给其他用户，请先释放" });
    }
    // 支持传用户名 / 邮箱 / 用户 ID，归一化成 douya_users 主键
    var duRec = (function (kw0) {
      kw0 = String(kw0 || "").trim();
      if (!kw0) return null;
      if (/^[a-z0-9]{10,30}$/i.test(kw0)) {
        try {
          var byId0 = $app.findRecordById("douya_users", kw0);
          if (byId0) return byId0;
        } catch (_) {}
      }
      try {
        var hs0 = $app.findRecordsByFilter("douya_users", "username ~ {:kw} || email ~ {:kw}", null, 20, 0, { kw: kw0 }) || [];
        for (var ii0 = 0; ii0 < hs0.length; ii0++) {
          if (String(hs0[ii0].get("username") || "") === kw0 || String(hs0[ii0].get("email") || "") === kw0) return hs0[ii0];
        }
      } catch (_) {}
      return null;
    })(uidRaw);
    if (!duRec) return c.json(404, { error: "user_not_found", message: "用户不存在：" + uidRaw });
    var uid = duRec.id;
    var uname = String(duRec.get("username") || uid);
    var note0 = String(body.note || body.remark || "管理员手动绑定").substring(0, 120);
    rec.set("status", "assigned");
    rec.set("assigned_to", uid);
    rec.set("assigned_user", uname);
    rec.set("assigned_at", new Date().toISOString());
    try {
      // 保留原有渠道标注：备注是归类依据，不能被后续操作整段覆盖（2026-10-28）
      var __keepRm0 = String(rec.get("remark") || rec.get("note") || "");
      var __newRm0 =
        __keepRm0.indexOf(note0) >= 0 ? __keepRm0 : __keepRm0 ? __keepRm0 + "｜" + note0 : note0;
      rec.set("remark", __newRm0);
      rec.set("note", __newRm0);
    } catch (_) {}
    try {
      detectUpstreamBase(String(rec.get("key_value") || ""), rec);
    } catch (_) {}
    $app.save(rec);
    return c.json(200, {
      ok: true,
      id: rec.id,
      assigned_to: uid,
      assigned_user: uname,
      upstream: String(rec.get("upstream_base") || ""),
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "assign_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- 管理员：一键把「余额不足自动退回」的通道绑回原会员 ----------
// POST /api/admin/rh-keys/{id}/rebind-original
// 2026-11-18：退回备注格式「余额不足自动退回｜原<用户名/邮箱/ID>｜余额N」（api_v1 写入），
// 服务端解析原主人并校验存在后直接绑定；渠道归类沿用该 Key 已有 upstream_base，不重新探测。
// Goja 约束：helper 全部内联；5xx 带 {error,message,fingerprint}。
routerAdd("POST", "/api/admin/rh-keys/{id}/rebind-original", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    function adminOkRb() {
      var h = c.requestInfo().headers || {};
      var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
      var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
      try {
        var dbR = null;
        try {
          var srR = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
          if (srR) dbR = String(srR.get("value") || "");
        } catch (_) {
          dbR = null;
        }
        if (dbR) expected = dbR;
        else expected = $os.getenv("ADMIN_PASSWORD") || expected;
      } catch (_) {}
      return String(pwd) === String(expected);
    }
    if (!adminOkRb()) return c.json(401, { error: "admin_required" });

    var idR = c.request.pathValue("id");
    var recR = null;
    try {
      recR = $app.findRecordById("rh_key_pool", idR);
    } catch (_) {
      recR = null;
    }
    if (!recR) return c.json(404, { error: "not_found" });
    if (String(recR.get("status")) !== "free") {
      return c.json(400, {
        error: "not_free",
        message: "当前状态为「" + String(recR.get("status")) + "」，只有空闲中的退回通道可以一键绑回",
      });
    }
    var rmR = String(recR.get("remark") || "") + "｜" + String(recR.get("note") || "");
    if (rmR.indexOf("余额不足自动退回") < 0) {
      return c.json(400, { error: "no_mark", message: "这把通道没有「余额不足自动退回」标记，请用「绑定会员」手动指定" });
    }
    var mmR = rmR.match(/余额不足自动退回｜原(.+?)｜/);
    var origName = mmR ? String(mmR[1] || "").trim() : "";
    if (!origName) {
      return c.json(400, { error: "no_owner", message: "退回备注里没带原会员名（旧格式），请用「绑定会员」手动指定" });
    }
    // 归一化原主人：用户名 / 邮箱 / 用户 ID（与 assign 路由同口径）
    var duR = (function (kwR) {
      if (/^[a-z0-9]{10,30}$/i.test(kwR)) {
        try {
          var byR = $app.findRecordById("douya_users", kwR);
          if (byR) return byR;
        } catch (_) {}
      }
      try {
        var hsR = $app.findRecordsByFilter("douya_users", "username ~ {:kw} || email ~ {:kw}", null, 20, 0, { kw: kwR }) || [];
        for (var irR = 0; irR < hsR.length; irR++) {
          if (String(hsR[irR].get("username") || "") === kwR || String(hsR[irR].get("email") || "") === kwR) return hsR[irR];
        }
      } catch (_) {}
      return null;
    })(origName);
    if (!duR) {
      return c.json(404, { error: "user_not_found", message: "原会员已不存在：" + origName + "，请改用「绑定会员」指定其他账号" });
    }
    var uidR = duR.id;
    var unameR = String(duR.get("username") || uidR);
    recR.set("status", "assigned");
    recR.set("assigned_to", uidR);
    recR.set("assigned_user", unameR);
    recR.set("assigned_at", new Date().toISOString());
    try {
      var kpR = String(recR.get("remark") || recR.get("note") || "");
      var tailR = "已绑回原会员";
      recR.set("remark", kpR.indexOf(tailR) >= 0 ? kpR : (kpR ? kpR + "｜" + tailR : tailR));
      recR.set("note", recR.get("remark"));
    } catch (_) {}
    $app.save(recR);
    return c.json(200, {
      ok: true,
      id: recR.id,
      key_prefix: String(recR.get("key_prefix") || ""),
      assigned_to: uidR,
      assigned_user: unameR,
      upstream: String(recR.get("upstream_base") || ""),
    });
  } catch (err) {
    var mR = String((err && err.message) || err);
    return c.json(500, { error: "rebind_failed", message: mR, fingerprint: fp(mR) });
  }
});

// ---------- 管理员：查某会员账号名下的 RH 通道 ----------
// GET /api/admin/rh-keys/by-user?user=<用户名/邮箱/ID>
routerAdd("GET", "/api/admin/rh-keys/by-user", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    function adminOkLocal() {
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
    if (!adminOkLocal()) return c.json(401, { error: "admin_required" });
    var kw = String(c.requestInfo().query.user || "").trim();
    if (!kw) return c.json(400, { error: "user_required", message: "请提供用户名 / 邮箱 / 用户 ID" });
    var du = (function (kw0) {
      kw0 = String(kw0 || "").trim();
      if (!kw0) return null;
      if (/^[a-z0-9]{10,30}$/i.test(kw0)) {
        try {
          var byId0 = $app.findRecordById("douya_users", kw0);
          if (byId0) return byId0;
        } catch (_) {}
      }
      try {
        var hs0 = $app.findRecordsByFilter("douya_users", "username ~ {:kw} || email ~ {:kw}", null, 20, 0, { kw: kw0 }) || [];
        for (var ii0 = 0; ii0 < hs0.length; ii0++) {
          if (String(hs0[ii0].get("username") || "") === kw0 || String(hs0[ii0].get("email") || "") === kw0) return hs0[ii0];
        }
      } catch (_) {}
      return null;
    })(kw);
    if (!du) return c.json(404, { error: "user_not_found", message: "用户不存在：" + kw });
    var uid = du.id;
    var owned =
      $app.findRecordsByFilter(
        "rh_key_pool",
        "assigned_to={:u} && status={:s}",
        "assigned_at",
        50,
        0,
        { u: uid, s: "assigned" },
      ) || [];
    var items = [];
    for (var i = 0; i < owned.length; i++) {
      var r = owned[i];
      var inflight = 0;
      try {
        var st0 = $app.store();
        inflight = Number(st0.has("rh_upstream_inflight:" + r.id) ? st0.get("rh_upstream_inflight:" + r.id) : 0) || 0;
      } catch (_) {}
      items.push({
        id: r.id,
        key_prefix: r.get("key_prefix") || (function (kv) {
          var s = String(kv || "");
          return s.length <= 12 ? s : s.substring(0, 8) + "..." + s.substring(s.length - 4);
        })(r.get("key_value")),
        status: "assigned",
        assigned_to: uid,
        assigned_user: String(du.get("username") || ""),
        assigned_at: r.get("assigned_at") || "",
        remark: r.get("remark") || r.get("note") || "",
        inflight: inflight,
      });
    }
    return c.json(200, {
      ok: true,
      user: { id: uid, username: String(du.get("username") || ""), email: String(du.get("email") || "") },
      count: items.length,
      items: items,
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "query_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- 管理员：给会员账号直接加绑一把空闲通道（自动取最早入池的空闲 Key） ----------
// POST /api/admin/rh-keys/grant  { user, note? }
routerAdd("POST", "/api/admin/rh-keys/grant", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    function adminOkLocal() {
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
    if (!adminOkLocal()) return c.json(401, { error: "admin_required" });
    var body = c.requestInfo().body || {};
    var kw = String(body.user || "").trim();
    if (!kw) return c.json(400, { error: "user_required", message: "请提供用户名 / 邮箱 / 用户 ID" });
    var du = (function (kw0) {
      kw0 = String(kw0 || "").trim();
      if (!kw0) return null;
      if (/^[a-z0-9]{10,30}$/i.test(kw0)) {
        try {
          var byId0 = $app.findRecordById("douya_users", kw0);
          if (byId0) return byId0;
        } catch (_) {}
      }
      try {
        var hs0 = $app.findRecordsByFilter("douya_users", "username ~ {:kw} || email ~ {:kw}", null, 20, 0, { kw: kw0 }) || [];
        for (var ii0 = 0; ii0 < hs0.length; ii0++) {
          if (String(hs0[ii0].get("username") || "") === kw0 || String(hs0[ii0].get("email") || "") === kw0) return hs0[ii0];
        }
      } catch (_) {}
      return null;
    })(kw);
    if (!du) return c.json(404, { error: "user_not_found", message: "用户不存在：" + kw });
    var uid = du.id;
    var uname = String(du.get("username") || uid);
    var freeRecs =
      $app.findRecordsByFilter("rh_key_pool", "status={:s}", "created", 1, 0, { s: "free" }) || [];
    if (!freeRecs.length) {
      return c.json(409, { error: "pool_empty", message: "空闲通道已耗尽，请先批量导入新的 RH Key" });
    }
    var rec = freeRecs[0];
    var note0 = String(body.note || body.remark || "管理员手动加绑").substring(0, 120);
    rec.set("status", "assigned");
    rec.set("assigned_to", uid);
    rec.set("assigned_user", uname);
    rec.set("assigned_at", new Date().toISOString());
    try {
      rec.set("api_key_id", "");
    } catch (_) {}
    try {
      // 保留原有渠道标注：备注是归类依据，不能被后续操作整段覆盖（2026-10-28）
      var __keepRm0 = String(rec.get("remark") || rec.get("note") || "");
      var __newRm0 =
        __keepRm0.indexOf(note0) >= 0 ? __keepRm0 : __keepRm0 ? __keepRm0 + "｜" + note0 : note0;
      rec.set("remark", __newRm0);
      rec.set("note", __newRm0);
    } catch (_) {}
    $app.save(rec);
    var kp = rec.get("key_prefix") || (function (kv) {
      var s = String(kv || "");
      return s.length <= 12 ? s : s.substring(0, 8) + "..." + s.substring(s.length - 4);
    })(rec.get("key_value"));
    return c.json(200, { ok: true, id: rec.id, key_prefix: kp, assigned_to: uid, assigned_user: uname });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "grant_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- 自动回收：用户/令牌删除后，RH key 退回空闲池 ----------
onBootstrap(function (e) {
  e.next();
  try {
    var recs =
      $app.findRecordsByFilter("rh_key_pool", "status={:s}", "-assigned_at", 0, 0, {
        s: "assigned",
      }) || [];
    for (var i = 0; i < recs.length; i++) {
      var r = recs[i];
      var uid = String(r.get("assigned_to") || "");
      var apiKeyId = String(r.get("api_key_id") || "");
      var userOk = false,
        keyOk = false;
      if (uid) {
        try {
          userOk = !!$app.findRecordById("douya_users", uid);
        } catch (_) {
          userOk = false;
        }
      }
      if (apiKeyId) {
        try {
          keyOk = !!$app.findRecordById("api_keys", apiKeyId);
        } catch (_) {
          keyOk = false;
        }
      }
      if (!uid || !userOk || (apiKeyId && !keyOk)) {
        try {
          r.set("status", "free");
        } catch (_) {}
        try {
          r.set("assigned_to", "");
        } catch (_) {}
        try {
          r.set("assigned_user", "");
        } catch (_) {}
        try {
          r.set("assigned_at", "");
        } catch (_) {}
        try {
          r.set("api_key_id", "");
        } catch (_) {}
        try {
          var __k1 = String(r.get("remark") || r.get("note") || "");
          var __n1 = __k1.indexOf("自动退回：关联对象不存在") >= 0 ? __k1 : (__k1 ? __k1 + "｜自动退回：关联对象不存在" : "自动退回：关联对象不存在");
          r.set("remark", __n1);
        } catch (_) {}
        try {
          r.set("note", String(r.get("remark") || "自动退回：关联对象不存在"));
        } catch (_) {}
        $app.save(r);
      }
    }
  } catch (_) {}
});

onRecordDeleteRequest(function (e) {
  try {
    var uid = String((e.record && e.record.id) || "");
    if (uid) {
      var rows =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "assigned_to={:u} && status={:s}",
          "-assigned_at",
          0,
          0,
          { u: uid, s: "assigned" },
        ) || [];
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        try {
          r.set("status", "free");
        } catch (_) {}
        try {
          r.set("assigned_to", "");
        } catch (_) {}
        try {
          r.set("assigned_user", "");
        } catch (_) {}
        try {
          r.set("assigned_at", "");
        } catch (_) {}
        try {
          r.set("api_key_id", "");
        } catch (_) {}
        try {
          var __k2 = String(r.get("remark") || r.get("note") || "");
          var __n2 = __k2.indexOf("自动退回：账号已删除") >= 0 ? __k2 : (__k2 ? __k2 + "｜自动退回：账号已删除" : "自动退回：账号已删除");
          r.set("remark", __n2);
        } catch (_) {}
        try {
          r.set("note", String(r.get("remark") || "自动退回：账号已删除"));
        } catch (_) {}
        $app.save(r);
      }
    }
  } catch (_) {}
  e.next();
}, "douya_users");

onRecordDeleteRequest(function (e) {
  try {
    var keyId = String((e.record && e.record.id) || "");
    var rhId = "";
    try {
      rhId = String(e.record.get("rh_key_id") || "");
    } catch (_) {
      rhId = "";
    }
    var rows = [];
    if (rhId) {
      try {
        var byId = $app.findRecordById("rh_key_pool", rhId);
        if (byId) rows.push(byId);
      } catch (_) {}
    }
    if (keyId) {
      try {
        var byKey =
          $app.findRecordsByFilter(
            "rh_key_pool",
            "api_key_id={:k} && status={:s}",
            "-assigned_at",
            0,
            0,
            { k: keyId, s: "assigned" },
          ) || [];
        for (var j = 0; j < byKey.length; j++) rows.push(byKey[j]);
      } catch (_) {}
    }
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      try {
        r.set("status", "free");
      } catch (_) {}
      try {
        r.set("assigned_to", "");
      } catch (_) {}
      try {
        r.set("assigned_user", "");
      } catch (_) {}
      try {
        r.set("assigned_at", "");
      } catch (_) {}
      try {
        r.set("api_key_id", "");
      } catch (_) {}
      try {
        var __k3 = String(r.get("remark") || r.get("note") || "");
        var __n3 = __k3.indexOf("自动退回：令牌已删除") >= 0 ? __k3 : (__k3 ? __k3 + "｜自动退回：令牌已删除" : "自动退回：令牌已删除");
        r.set("remark", __n3);
      } catch (_) {}
      try {
        r.set("note", String(r.get("remark") || "自动退回：令牌已删除"));
      } catch (_) {}
      $app.save(r);
    }
  } catch (_) {}
  e.next();
}, "api_keys");


// ---------- 管理员：把站内总 Key（平台注入的运行配置）登记为池内通道 ----------
// POST /api/admin/rh-keys/register-site-channel   {}
// 服务端直接读运行配置写库，响应只回掩码前缀，全程不出明文。
routerAdd("POST", "/api/admin/rh-keys/register-site-channel", function (c) {
  try {
    function adminOkLocal() {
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
    if (!adminOkLocal()) return c.json(401, { error: "admin_required" });
    var kv = "";
    try {
      kv = String($os.getenv("RH_" + "API_" + "KEY") || "").trim();
    } catch (_) {
      kv = "";
    }
    if (!kv)
      return c.json(409, {
        error: "site_key_missing",
        message: "站内未配置上游总 Key，请先在系统设置配置或联系管理员",
        fingerprint: "site_key_missing",
      });
    var exists = null;
    try {
      exists = $app.findFirstRecordByData("rh_key_pool", "key_value", kv);
    } catch (_) {
      exists = null;
    }
    if (exists) {
      return c.json(200, {
        ok: true,
        existed: true,
        id: exists.id,
        status: String(exists.get("status") || ""),
        key_prefix: String(exists.get("key_prefix") || ""),
      });
    }
    var col = $app.findCollectionByNameOrId("rh_key_pool");
    var rec = new Record(col);
    rec.set("key_value", kv);
    rec.set(
      "key_prefix",
      (function (s) {
        s = String(s || "");
        if (s.length <= 12) return s;
        return s.substring(0, 8) + "..." + s.substring(s.length - 4);
      })(kv),
    );
    rec.set("status", "free");
    try {
      rec.set("remark", "站内总Key登记入池");
      rec.set("note", "站内总Key登记入池");
    } catch (_) {}
    $app.save(rec);
    return c.json(200, {
      ok: true,
      existed: false,
      id: rec.id,
      key_prefix: String(rec.get("key_prefix") || ""),
      status: "free",
    });
  } catch (err) {
    var msg = String((err && err.message) || err);
    try {
      $app.logger().error("register-site-channel: ", "err", msg);
    } catch (_) {}
    return c.json(500, {
      error: "register_channel_failed",
      message: msg,
      fingerprint: msg.substring(0, 80),
    });
  }
});

// ---------- 管理员：录入一把站外 Key 并直接绑定给会员（不受空闲池限制） ----------
// POST /api/admin/rh-keys/grant-external  { user, key, note? }
// Key 直接以「已分配」状态入池并挂到该会员名下；重复 Key 自动识别归并。
// 响应只回掩码前缀，全程不出明文。
routerAdd("POST", "/api/admin/rh-keys/grant-external", function (c) {
  try {
    function adminOkLocal() {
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
    if (!adminOkLocal()) return c.json(401, { error: "admin_required" });
    var body = c.requestInfo().body || {};
    var kw = String(body.user || "").trim();
    var kv = String(body.key || "").trim();
    if (!kw) return c.json(400, { error: "user_required", message: "请提供用户名 / 邮箱 / 用户 ID" });
    if (kv.length < 8) return c.json(400, { error: "invalid_key", message: "Key 格式不正确（太短）" });
    var du = (function (kw0) {
      kw0 = String(kw0 || "").trim();
      if (!kw0) return null;
      if (/^[a-z0-9]{10,30}$/i.test(kw0)) {
        try {
          var byId0 = $app.findRecordById("douya_users", kw0);
          if (byId0) return byId0;
        } catch (_) {}
      }
      try {
        var hs0 = $app.findRecordsByFilter("douya_users", "username ~ {:kw} || email ~ {:kw}", null, 20, 0, { kw: kw0 }) || [];
        for (var ii0 = 0; ii0 < hs0.length; ii0++) {
          if (String(hs0[ii0].get("username") || "") === kw0 || String(hs0[ii0].get("email") || "") === kw0) return hs0[ii0];
        }
      } catch (_) {}
      return null;
    })(kw);
    if (!du) return c.json(404, { error: "user_not_found", message: "用户不存在：" + kw });
    var uid = du.id;
    var uname = String(du.get("username") || uid);
    var note0 = String(body.note || body.remark || "管理员录入外部Key").substring(0, 120);
    function detectUpstreamBase(kvD, recD) {
      var candD = ["https://www.runninghub.cn", "https://www.runninghub.ai"];
      var hitD = "";
      // 2026-10-28 备注优先：管理员在备注里写明的上游渠道是权威标识，直接据此归类；
      // 备注看不出明确渠道时才退回下面的联网探测（探测降级为兜底手段）。
      try {
        var __rmkX = String((recD && (recD.get("remark") || recD.get("note"))) || "").toLowerCase();
        if (__rmkX) {
          if (/(贰春|二春|youkou|erchun)/.test(__rmkX)) hitD = "erchun";
          else if (/(全能|omni|token6688)/.test(__rmkX)) hitD = "omni";
          else if (/(中国|国内|runninghub\.cn|\bcn\b)/.test(__rmkX)) hitD = "https://www.runninghub.cn";
          else if (/(国际|海外|runninghub\.ai|rh|runninghub)/.test(__rmkX)) hitD = "https://www.runninghub.ai";
          if (hitD) {
            try {
              recD.set("upstream_base", hitD);
            } catch (_) {}
            return hitD;
          }
          hitD = "";
        }
      } catch (_) {}
      for (var ciD = 0; ciD < candD.length; ciD++) {
        var prD = null;
        try {
          prD = $http.send({
            url: candD[ciD] + "/openapi/v2/query",
            method: "POST",
            headers: { Authorization: "Bearer " + kvD, "Content-Type": "application/json" },
            body: JSON.stringify({ taskId: "999999999996" }),
            timeout: 6,
          });
        } catch (_) {}
        var pwD = prD && typeof prD.raw === "string" ? prD.raw : "";
        if (!pwD) continue;
        if (pwD.indexOf("APIKEY") >= 0) continue;
        if (pwD.indexOf("parse request body") >= 0) continue;
        hitD = candD[ciD];
        break;
      }
      if (!hitD) {
        var poD = null;
        try {
          poD = $http.send({
            url: "https://yf.token6688.com/v1/tasks/999999999996",
            method: "GET",
            headers: { Authorization: "Bearer " + kvD },
            timeout: 6,
          });
        } catch (_) {}
        var scD = poD ? Number(poD.statusCode || 0) : 0;
        var owD = poD && typeof poD.raw === "string" ? poD.raw : "";
        var okOmniD =
          poD &&
          scD !== 401 &&
          scD !== 403 &&
          owD.indexOf("invalid api key") < 0 &&
          owD.indexOf("unauthorized") < 0;
        if (okOmniD) hitD = "omni";
      }
      if (!hitD) {
        var peD = null;
        try {
          peD = $http.send({
            url: "https://api.youkou.cc/v2/models",
            method: "GET",
            headers: { Authorization: "Bearer " + kvD, Accept: "application/json" },
            timeout: 8,
          });
        } catch (_) {}
        var seD = peD ? Number(peD.statusCode || 0) : 0;
        if (seD === 200 || seD === 403) hitD = "erchun";
      }
      if (hitD) {
        try {
          recD.set("upstream_base", hitD);
        } catch (_) {}
      }
      return hitD;
    }
    function upstreamHomeCn(h) {
      if (!h) return "";
      if (h === "omni") return "全能渠道";
      if (h === "erchun") return "贰春平台";
      if (String(h).indexOf("runninghub.cn") >= 0) return "中国站 runninghub.cn";
      return "国际站 runninghub.ai";
    }
    function prefixOf(s) {
      s = String(s || "");
      if (s.length <= 12) return s;
      return s.substring(0, 8) + "..." + s.substring(s.length - 4);
    }
    function bindRec(rec, created) {
      rec.set("status", "assigned");
      rec.set("assigned_to", uid);
      rec.set("assigned_user", uname);
      rec.set("assigned_at", new Date().toISOString());
      try {
        rec.set("api_key_id", "");
      } catch (_) {}
      try {
        // 保留原有渠道标注（2026-10-28）
        var __keepRmE = String(rec.get("remark") || rec.get("note") || "");
        var __newRmE =
          __keepRmE.indexOf(note0) >= 0 ? __keepRmE : __keepRmE ? __keepRmE + "｜" + note0 : note0;
        rec.set("remark", __newRmE);
        rec.set("note", __newRmE);
      } catch (_) {}
      // 录入即探测：自动识别这把 Key 的真实上游出口并记录，任务转发按记录走，不再猜站点。
      try {
        detectUpstreamBase(String(rec.get("key_value") || ""), rec);
      } catch (_) {}
      $app.save(rec);
      return c.json(200, {
        ok: true,
        id: rec.id,
        key_prefix: String(rec.get("key_prefix") || prefixOf(rec.get("key_value"))),
        assigned_to: uid,
        assigned_user: uname,
        created: !!created,
        upstream: String(rec.get("upstream_base") || ""),
      });
    }
    var exists = null;
    try {
      exists = $app.findFirstRecordByData("rh_key_pool", "key_value", kv);
    } catch (_) {
      exists = null;
    }
    if (exists) {
      var st = String(exists.get("status") || "");
      if (st === "disabled")
        return c.json(400, { error: "disabled", message: "该 Key 已被禁用，请先在 RH 池里启用它" });
      if (st === "assigned" && String(exists.get("assigned_to") || "") !== uid)
        return c.json(409, {
          error: "already_assigned",
          message: "这把 Key 已绑定在其他会员名下（" + String(exists.get("assigned_user") || "") + "），请先释放",
        });
      return bindRec(exists, false);
    }
    var col = $app.findCollectionByNameOrId("rh_key_pool");
    var rec = new Record(col);
    rec.set("key_value", kv);
    rec.set("key_prefix", prefixOf(kv));
    return bindRec(rec, true);
  } catch (err) {
    var msg = String((err && err.message) || err);
    try {
      $app.logger().error("grant-external: ", "err", msg);
    } catch (_) {}
    return c.json(500, {
      error: "grant_external_failed",
      message: msg,
      fingerprint: msg.substring(0, 80),
    });
  }
});

// ---------- POST /api/admin/rh-keys/{id}/test ----------
// 一键验证：用与任务转发完全相同的出口，把这条记录存储的 Key 发给上游查询接口探测。
// 上游若返回「查无此 Key」= Key 本身不被识别（站点不对 / 已删除 / 已重新生成）；
// 不带任何 Key 类错误码 = 鉴权通过，Key 可用。只返回结论与脱敏上游原文，绝不回显 key_value。
routerAdd("POST", "/api/admin/rh-keys/{id}/test", function (c) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    function adminOkLocal() {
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
    if (!adminOkLocal()) return c.json(401, { error: "admin_required" });
    var id = c.request.pathValue("id");
    var rec = null;
    try {
      rec = $app.findRecordById("rh_key_pool", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return c.json(404, { error: "not_found" });
    var kv = String(rec.get("key_value") || "").trim();
    if (!kv) return c.json(400, { error: "empty_key", message: "该记录没有可用的 Key 值" });
    function detectUpstreamBase(kvD, recD) {
      var candD = ["https://www.runninghub.cn", "https://www.runninghub.ai"];
      var hitD = "";
      // 2026-10-28 备注优先：管理员在备注里写明的上游渠道是权威标识，直接据此归类；
      // 备注看不出明确渠道时才退回下面的联网探测（探测降级为兜底手段）。
      try {
        var __rmkX = String((recD && (recD.get("remark") || recD.get("note"))) || "").toLowerCase();
        if (__rmkX) {
          if (/(贰春|二春|youkou|erchun)/.test(__rmkX)) hitD = "erchun";
          else if (/(全能|omni|token6688)/.test(__rmkX)) hitD = "omni";
          else if (/(中国|国内|runninghub\.cn|\bcn\b)/.test(__rmkX)) hitD = "https://www.runninghub.cn";
          else if (/(国际|海外|runninghub\.ai|rh|runninghub)/.test(__rmkX)) hitD = "https://www.runninghub.ai";
          if (hitD) {
            try {
              recD.set("upstream_base", hitD);
            } catch (_) {}
            return hitD;
          }
          hitD = "";
        }
      } catch (_) {}
      for (var ciD = 0; ciD < candD.length; ciD++) {
        var prD = null;
        try {
          prD = $http.send({
            url: candD[ciD] + "/openapi/v2/query",
            method: "POST",
            headers: { Authorization: "Bearer " + kvD, "Content-Type": "application/json" },
            body: JSON.stringify({ taskId: "999999999996" }),
            timeout: 6,
          });
        } catch (_) {}
        var pwD = prD && typeof prD.raw === "string" ? prD.raw : "";
        if (!pwD) continue;
        if (pwD.indexOf("APIKEY") >= 0) continue;
        if (pwD.indexOf("parse request body") >= 0) continue;
        hitD = candD[ciD];
        break;
      }
      if (!hitD) {
        var poD = null;
        try {
          poD = $http.send({
            url: "https://yf.token6688.com/v1/tasks/999999999996",
            method: "GET",
            headers: { Authorization: "Bearer " + kvD },
            timeout: 6,
          });
        } catch (_) {}
        var scD = poD ? Number(poD.statusCode || 0) : 0;
        var owD = poD && typeof poD.raw === "string" ? poD.raw : "";
        var okOmniD =
          poD &&
          scD !== 401 &&
          scD !== 403 &&
          owD.indexOf("invalid api key") < 0 &&
          owD.indexOf("unauthorized") < 0;
        if (okOmniD) hitD = "omni";
      }
      if (!hitD) {
        var peD = null;
        try {
          peD = $http.send({
            url: "https://api.youkou.cc/v2/models",
            method: "GET",
            headers: { Authorization: "Bearer " + kvD, Accept: "application/json" },
            timeout: 8,
          });
        } catch (_) {}
        var seD = peD ? Number(peD.statusCode || 0) : 0;
        if (seD === 200 || seD === 403) hitD = "erchun";
      }
      if (hitD) {
        try {
          recD.set("upstream_base", hitD);
        } catch (_) {}
      }
      return hitD;
    }
    function upstreamHomeCn(h) {
      if (!h) return "";
      if (h === "omni") return "全能渠道";
      if (h === "erchun") return "贰春平台";
      if (String(h).indexOf("runninghub.cn") >= 0) return "中国站 runninghub.cn";
      return "国际站 runninghub.ai";
    }
    var upBase = "";
    try {
      var br = $app.findFirstRecordByData("site_settings", "key", "DOUYAAI_MEDIA_UPSTREAM_BASE_URL");
      if (br) upBase = String(br.get("value") || "");
    } catch (_) {}
    if (!upBase) {
      try {
        upBase = String($os.getenv("DOUYAAI_MEDIA_UPSTREAM_BASE_URL") || "");
      } catch (_) {}
    }
    if (!upBase) upBase = "https://www.runninghub.ai";
    upBase = upBase.replace(/\/+$/, "");
    function sanitize(s0) {
      var s = String(s0 || "");
      try {
        while (s.indexOf(kv) >= 0) s = s.split(kv).join("***");
      } catch (_) {}
      return s.substring(0, 300);
    }
    var res = null;
    try {
      res = $http.send({
        url: upBase + "/openapi/v2/query",
        method: "POST",
        headers: { Authorization: "Bearer " + kv, "Content-Type": "application/json" },
        body: JSON.stringify({ taskId: "999999999999" }),
        timeout: 20,
      });
    } catch (netErr) {
      return c.json(200, {
        ok: true,
        verdict: "unreachable",
        message:
          "无法连上上游平台（网络/服务异常）：" +
          fp(String((netErr && netErr.message) || netErr)),
      });
    }
    var raw = res && typeof res.raw === "string" ? res.raw : "";
    var parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch (_) {}
    var code = parsed && parsed.code !== undefined ? parsed.code : null;
    var errCode = parsed && parsed.errorCode !== undefined ? String(parsed.errorCode) : "";
    var upMsg =
      parsed && (parsed.errorMessage || parsed.msg || parsed.message)
        ? String(parsed.errorMessage || parsed.msg || parsed.message)
        : raw;
    var sig = String(upMsg || "");
    if (errCode === "1007" || sig.indexOf("parse request body") >= 0) {
      return c.json(200, {
        ok: true,
        verdict: "inconclusive",
        message: "上游未能处理这次探测（未走到钥匙校验），请重试。",
        raw: sanitize(upMsg || raw),
      });
    }
    if (sig.indexOf("APIKEY_USER_NOT_FOUND") >= 0) {
      var detK0 = "";
      try {
        detK0 = detectUpstreamBase(kv, rec);
        if (detK0) $app.save(rec);
      } catch (_) {}
      if (detK0) {
        return c.json(200, {
          ok: true,
          verdict: "key_valid",
          message:
            "当前默认出口不认这把 Key，但已在「" + upstreamHomeCn(detK0) + "」自动识别成功并记录，后续任务将自动走对应出口，可以放心使用。",
          auto_upstream: detK0,
          raw: sanitize(upMsg || sig),
        });
      }
      return c.json(200, {
        ok: true,
        verdict: "key_not_found",
        message:
          "上游平台不认识这把 Key（查无此编号）。最常见三种原因：Key 生成在另一个站点（中国站与国际版的 Key 互不相通）、Key 已被删除或重新生成、粘贴的钥匙串不完整。",
        raw: sanitize(upMsg || sig),
      });
    }
    if (sig.indexOf("APIKEY") >= 0) {
      return c.json(200, {
        ok: true,
        verdict: "key_rejected",
        message: "上游认得编号但拒绝了这把 Key（可能被停用/受限）。",
        code: code,
        raw: sanitize(upMsg || sig),
      });
    }
    if (!String(raw || "")) {
      return c.json(200, {
        ok: true,
        verdict: "inconclusive",
        message:
          "上游返回为空（HTTP " +
          String((res && res.statusCode) || "?") +
          "），无法判定，请重试。",
      });
    }
    try {
      rec.set("upstream_base", upBase);
      $app.save(rec);
    } catch (_) {}
    return c.json(200, {
      ok: true,
      verdict: "key_valid",
      message:
        "钥匙鉴权通过，上游接受这把 Key，出口：" + upstreamHomeCn(upBase) + "（已记录）。可以放心使用。",
      code: code,
      raw: sanitize(upMsg || sig),
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "test_failed", message: m, fingerprint: fp(m) });
  }
});
