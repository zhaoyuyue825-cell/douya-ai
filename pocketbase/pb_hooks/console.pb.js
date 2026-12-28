/// <reference path="../pb_data/types.d.ts" />

// 读取 token 签名密钥（站点设置 > 环境变量；不再硬编码）
// pb_hooks/console.pb.js — 控制台管理路由 (登录态 x-rh-api-key)

// Goja: 每个 routerAdd 回调内自包含, 不共享顶层 var/function.

// ---------- POST /api/console/keys ----------
// ---------- onBootstrap: 确保 api_keys / api_logs 表存在 ----------
onBootstrap(function (e) {
  e.next();
  try {
    var ak = null;
    try {
      ak = $app.findCollectionByNameOrId("api_keys");
    } catch (_) {
      ak = null;
    }
    if (!ak) {
      ak = new Collection({
        type: "base",
        name: "api_keys",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "user", type: "text", required: true, max: 64 },
          { name: "display_name", type: "text", required: true, max: 80 },
          { name: "key_hash", type: "text", required: true, max: 128 },
          { name: "key_prefix", type: "text", required: true, max: 20 },
          {
            name: "status",
            type: "select",
            required: true,
            maxSelect: 1,
            values: ["enabled", "disabled"],
          },
          { name: "total_quota", type: "number", required: false },
          { name: "used_quota", type: "number", required: false },
          { name: "group", type: "text", max: 32 },
          { name: "group_models", type: "json" },
          { name: "group_discount", type: "number" },
          { name: "ip_whitelist", type: "text", max: 1000 },
          { name: "last_used_at", type: "date" },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
        indexes: [
          "CREATE INDEX idx_ak_user ON api_keys (user)",
          "CREATE UNIQUE INDEX idx_ak_hash ON api_keys (key_hash)",
        ],
      });
      $app.save(ak);
    }
    var al = null;
    try {
      al = $app.findCollectionByNameOrId("api_logs");
    } catch (_) {
      al = null;
    }
    if (!al) {
      al = new Collection({
        type: "base",
        name: "api_logs",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "user", type: "text", required: true, max: 64 },
          { name: "key_id", type: "text", max: 64 },
          { name: "key_prefix", type: "text", max: 32 },
          { name: "model", type: "text", max: 80 },
          { name: "prompt_preview", type: "text", max: 500 },
          { name: "cost", type: "number" },
          {
            name: "job_status",
            type: "select",
            required: true,
            maxSelect: 1,
            values: ["success", "failed", "insufficient_balance", "quota_exceeded"],
          },
          { name: "error_message", type: "text", max: 1000 },
          { name: "result_url", type: "url" },
          { name: "ip", type: "text", max: 64 },
          { name: "duration_ms", type: "number" },
          { name: "upstream_cost", type: "number" },
          { name: "upstream_raw", type: "text", max: 2500 },
          { name: "created", type: "autodate", onCreate: true },
        ],
        indexes: [
          "CREATE INDEX idx_al_user ON api_logs (user)",
          "CREATE INDEX idx_al_created ON api_logs (created)",
          "CREATE INDEX idx_al_model ON api_logs (model)",
        ],
      });
      $app.save(al);
    }
  } catch (err) {
    try {
      $app.logger().error("console bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

routerAdd("POST", "/api/console/keys", function (e) {
  var __douyaTokSec = function () {
    var s = "";
    try {
      var r = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (r) s = String(r.get("value") || "");
    } catch (e) {}
    if (!s) {
      try {
        s = $os.getenv("TOKEN_SECRET") || "";
      } catch (e) {}
    }
    if (!s) {
      s = String($security.randomStringWithAlphabet(64, "0123456789abcdef"));
      try {
        var c = $app.findCollectionByNameOrId("site_settings");
        var rc = new Record(c);
        rc.set("key", "TOKEN_SECRET");
        rc.set("value", s);
        rc.set("group", "安全");
        $app.save(rc);
      } catch (e) {}
    }
    return s;
  };

  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  function readRhKey(ev) {
    try {
      var h = ev.requestInfo().headers || {};
      var k = h["x_rh_api_key"] || h["X-Rh-Api-Key"] || h["x-rh-api-key"] || "";
      if (k) return String(k);
    } catch (_) {}
    return "";
  }
  function keyFingerprint(k) {
    var s = String(k || "");
    var h1 = 0x811c9dc5 >>> 0,
      h2 = 0x1000193 >>> 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = (((h1 ^ c) >>> 0) * 16777619) >>> 0;
      h2 = (((h2 + c) >>> 0) * 2246822519) >>> 0;
    }
    function hx(n) {
      var x = (n >>> 0).toString(16);
      while (x.length < 8) x = "0" + x;
      return x;
    }
    return hx(h1) + hx(h2);
  }
  function ensureUser(uid) {
    try {
      var r0 = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
      if (r0) return r0;
    } catch (_) {}
    var col = $app.findCollectionByNameOrId("pocket_wallet_users");
    var nr = new Record(col);
    nr.set("user", uid);
    nr.set("balance", 0);
    $app.save(nr);
    return nr;
  }
  function randomHex(n) {
    return String($security.randomStringWithAlphabet(n, "0123456789abcdef"));
  }
  function shaHex(s) {
    try {
      var bytes = $security.sha256(String(s || ""));
      var hex = "";
      for (var i = 0; i < bytes.length; i++) {
        var v = bytes[i] & 0xff;
        var hh = v.toString(16);
        if (hh.length < 2) hh = "0" + hh;
        hex += hh;
      }
      return hex;
    } catch (_) {
      return keyFingerprint(s);
    }
  }
  try {
    var douyaUserId0 = function () {
      try {
        var info0 = e.requestInfo();
        var h0 = info0.headers || info0.header || {};
        var auth0 = String(
          h0["x_douya_token"] ||
            h0["x-douya-token"] ||
            h0["X-Douya-Token"] ||
            h0["authorization"] ||
            h0["Authorization"] ||
            "",
        ).replace(/^Bearer\s+/i, "");
        var parts0 = String(auth0 || "").split(".");
        if (parts0.length !== 4) return "";
        var uid0 = parts0[0],
          exp0 = parseInt(parts0[1], 10),
          sig0 = parts0[2],
          nonce0 = parts0[3];
        var now0 = Math.floor(new Date().getTime() / 1000);
        if (!uid0 || !exp0 || exp0 < now0) return "";
        var expSig0 = String(
          $security.hs256(
            String(uid0) + "." + String(exp0) + "." + String(nonce0),
            __douyaTokSec(),
          ),
        );
        if (expSig0 !== String(sig0)) return "";
        try {
          $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid0);
        } catch (_) {
          return "";
        }
        return String(uid0);
      } catch (_) {
        return "";
      }
    };
    var currentConsoleUserId0 = function () {
      return douyaUserId0();
    };
    var uid = currentConsoleUserId0();
    if (!uid) return e.json(401, { error: "login_required", message: "请先登录" });
    var userRec = ensureUser(uid);
    var body = e.requestInfo().body || {};
    var displayName = String(body.display_name || body.name || "未命名").trim() || "未命名";
    // 新版：不再预存额度。total_quota 表示该密钥的累计消费上限（0=不限，直接用钱包余额）。
    var totalQuota = Math.max(0, Math.round((Number(body.total_quota) || 0) * 100) / 100);
    var group = String(body.group || "all");
    var groupModels = body.group_models || [];
    var groupDiscount = Number(body.group_discount) || 1.0;
    var ipWhitelist = String(body.ip_whitelist || "");

    // 若设置了消费上限，不能超过钱包当前余额
    var balance = Number(userRec.get("balance")) || 0;
    var balRounded = Math.round(balance * 100) / 100;
    if (totalQuota > 0 && balRounded + 0.0000001 < totalQuota) {
      return e.json(402, {
        error: "quota_exceeded",
        message:
          "消费上限 ¥" +
          totalQuota.toFixed(2) +
          " 超过钱包余额 ¥" +
          balRounded.toFixed(2) +
          "，请先充值或调低上限",
      });
    }

    var hex = randomHex(32);
    var full = "sk-" + hex;
    var prefix = "sk-" + hex.substring(0, 4) + "..." + hex.substring(hex.length - 4);
    var kh = shaHex(full);
    var col = $app.findCollectionByNameOrId("api_keys");
    var rec = new Record(col);
    rec.set("user", uid);
    rec.set("display_name", displayName);
    rec.set("key_prefix", prefix);
    rec.set("key_hash", kh);
    rec.set("status", "enabled");
    rec.set("total_quota", totalQuota);
    rec.set("used_quota", 0);
    rec.set("group", group);
    rec.set("group_models", groupModels);
    rec.set("group_discount", groupDiscount);
    rec.set("ip_whitelist", ipWhitelist);

    // 用户级 RH Key：普通用户 1 个；黄金会员补齐 4 个。
    // 等级以已激活且未过期的会员订单为准，其次回退到有效会员注册码。
    var rhKeyValue = "",
      rhKeyPreview = "",
      rhKeyId = "",
      rhPoolLow = false;
    try {
      var desiredCount = 1;
      var __nowMs = new Date().getTime();
      var __tierCount = function () {
        // 只保留黄金会员一档：4 个上游通道（历史白金/钻石订单同等待遇）
        return 4;
      };
      var __resolved = false;
      try {
        var __orders =
          $app.findRecordsByFilter(
            "douya_membership_orders",
            "rh_user_id={:u} && status={:s}",
            "-expires_at",
            100,
            0,
            { u: uid, s: "activated" },
          ) || [];
        for (var __oi = 0; __oi < __orders.length; __oi++) {
          var __ot = String(__orders[__oi].get("tier") || "");
          var __ox = new Date(String(__orders[__oi].get("expires_at") || "")).getTime();
          if (!/^(gold|platinum|diamond)$/.test(__ot) || !__ox || __ox <= __nowMs) continue;
          desiredCount = __tierCount(__ot);
          __resolved = true;
          break;
        }
      } catch (_) {}
      if (!__resolved) {
        var membershipRows =
          $app.findRecordsByFilter(
            "license_keys",
            "owner_user={:u} && status={:s}",
            "-activated_at",
            100,
            0,
            { u: uid, s: "active" },
          ) || [];
        for (var mi = 0; mi < membershipRows.length; mi++) {
          var mn = String(membershipRows[mi].get("note") || "");
          var mm = mn.match(/^\[MEMBERSHIP:(gold|platinum|diamond)\]/);
          var mx = new Date(String(membershipRows[mi].get("expires_at") || "")).getTime();
          if (!mm || !mx || mx <= __nowMs) continue;
          desiredCount = __tierCount(mm[1]);
          break;
        }
      }
      var userNameForAssign = uid;
      try {
        var __u = $app.findRecordById("douya_users", uid);
        if (__u) userNameForAssign = String(__u.get("username") || __u.get("email") || uid);
      } catch (_) {}
      var __assignTs = new Date().toISOString();
      // 2026-11-19 新规则：创建密钥不再按会员等级自动从池中补 Key，通道由管理员统一配置。
      while (false) {
        var mineNow =
          $app.findRecordsByFilter(
            "rh_key_pool",
            "assigned_to={:u} && status={:s}",
            "assigned_at",
            20,
            0,
            { u: uid, s: "assigned" },
          ) || [];
        if (mineNow.length >= desiredCount) break;
        var freeOne = null;
        try {
          var __free =
            $app.findRecordsByFilter("rh_key_pool", "status={:s}", "created", 1, 0, {
              s: "free",
            }) || [];
          if (__free.length) freeOne = __free[0];
        } catch (_) {}
        if (!freeOne) break;
        freeOne.set("status", "assigned");
        freeOne.set("assigned_to", uid);
        try {
          freeOne.set("assigned_user", userNameForAssign);
        } catch (_) {}
        freeOne.set("assigned_at", __assignTs);
        try {
          freeOne.set("remark", "创建密钥时按会员等级自动分配");
        } catch (_) {}
        try {
          freeOne.set("note", "创建密钥时按会员等级自动分配");
        } catch (_) {}
        $app.save(freeOne);
      }
      var mine =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "assigned_to={:u} && status={:s}",
          "assigned_at",
          20,
          0,
          { u: uid, s: "assigned" },
        ) || [];
      if (mine.length) {
        var poolRec = mine[0];
        rhKeyValue = String(poolRec.get("key_value") || "");
        rhKeyPreview = String(poolRec.get("key_prefix") || "");
        rhKeyId = poolRec.id;
        try {
          rec.set("rh_key_id", rhKeyId);
        } catch (_) {}
        try {
          rec.set("rh_key_preview", rhKeyPreview);
        } catch (_) {}
      }
      rhPoolLow = mine.length < desiredCount;
    } catch (perr) {
      rhPoolLow = true;
    }

    $app.save(rec);

    // 新版：创建密钥不再预扣钱包。total_quota 仅作为该密钥的累计消费上限（0=不限），
    // 调用时直接从钱包实时扣费，used_quota 记录该密钥的累计消费。

    // 回填 api_key_id 到 pool 记录（rec.id 保存后才有值）
    if (rhKeyId) {
      try {
        var pr = $app.findRecordById("rh_key_pool", rhKeyId);
        if (pr) {
          pr.set("api_key_id", rec.id);
          $app.save(pr);
        }
      } catch (_) {}
    }

    var hints = {
      reserve_hint:
        totalQuota > 0
          ? "该密钥累计消费上限 ¥" + totalQuota.toFixed(2) + "，调用费用从钱包余额实时扣除"
          : "该密钥无消费上限，调用费用从钱包余额实时扣除",
    };
    if (rhPoolLow) {
      hints.rh_key_warning = "Key 已发完，请联系管理员";
    }
    var respBody = { ok: true, id: rec.id, api_key: full, item: rec.publicExport(), hints: hints };
    // 上游 RH Key 仅服务端持有，不再回传给前端/客户端，避免被填进漫剧导致"请登录 RH"
    return e.json(200, respBody);
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "key_create_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- GET /api/console/keys ----------
routerAdd("GET", "/api/console/keys", function (e) {
  var __douyaTokSec = function () {
    var s = "";
    try {
      var r = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (r) s = String(r.get("value") || "");
    } catch (e) {}
    if (!s) {
      try {
        s = $os.getenv("TOKEN_SECRET") || "";
      } catch (e) {}
    }
    if (!s) {
      s = String($security.randomStringWithAlphabet(64, "0123456789abcdef"));
      try {
        var c = $app.findCollectionByNameOrId("site_settings");
        var rc = new Record(c);
        rc.set("key", "TOKEN_SECRET");
        rc.set("value", s);
        rc.set("group", "安全");
        $app.save(rc);
      } catch (e) {}
    }
    return s;
  };

  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  function readRhKey(ev) {
    try {
      var h = ev.requestInfo().headers || {};
      var k = h["x_rh_api_key"] || h["X-Rh-Api-Key"] || h["x-rh-api-key"] || "";
      if (k) return String(k);
    } catch (_) {}
    return "";
  }
  function keyFingerprint(k) {
    var s = String(k || "");
    var h1 = 0x811c9dc5 >>> 0,
      h2 = 0x1000193 >>> 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = (((h1 ^ c) >>> 0) * 16777619) >>> 0;
      h2 = (((h2 + c) >>> 0) * 2246822519) >>> 0;
    }
    function hx(n) {
      var x = (n >>> 0).toString(16);
      while (x.length < 8) x = "0" + x;
      return x;
    }
    return hx(h1) + hx(h2);
  }
  try {
    var douyaUserId0 = function () {
      try {
        var info0 = e.requestInfo();
        var h0 = info0.headers || info0.header || {};
        var auth0 = String(
          h0["x_douya_token"] ||
            h0["x-douya-token"] ||
            h0["X-Douya-Token"] ||
            h0["authorization"] ||
            h0["Authorization"] ||
            "",
        ).replace(/^Bearer\s+/i, "");
        var parts0 = String(auth0 || "").split(".");
        if (parts0.length !== 4) return "";
        var uid0 = parts0[0],
          exp0 = parseInt(parts0[1], 10),
          sig0 = parts0[2],
          nonce0 = parts0[3];
        var now0 = Math.floor(new Date().getTime() / 1000);
        if (!uid0 || !exp0 || exp0 < now0) return "";
        var expSig0 = String(
          $security.hs256(
            String(uid0) + "." + String(exp0) + "." + String(nonce0),
            __douyaTokSec(),
          ),
        );
        if (expSig0 !== String(sig0)) return "";
        try {
          $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid0);
        } catch (_) {
          return "";
        }
        return String(uid0);
      } catch (_) {
        return "";
      }
    };
    var currentConsoleUserId0 = function () {
      return douyaUserId0();
    };
    var uid = currentConsoleUserId0();
    if (!uid) return e.json(401, { error: "login_required", message: "请先登录" });
    var q = e.requestInfo().query || {};
    var page = Math.max(1, parseInt(String(q.page || "1"), 10) || 1);
    var perPage = Math.min(200, Math.max(1, parseInt(String(q.perPage || "50"), 10) || 50));
    var search = String(q.search || "").trim();
    var filter = "user={:uid}";
    var params = { uid: uid };
    if (search) {
      filter += " && (display_name~{:s} || key_prefix~{:s})";
      params.s = search;
    }
    var records =
      $app.findRecordsByFilter(
        "api_keys",
        filter,
        "-created",
        perPage,
        (page - 1) * perPage,
        params,
      ) || [];
    var items = [];
    for (var i = 0; i < records.length; i++) items.push(records[i].publicExport());
    return e.json(200, { ok: true, items: items, page: page, perPage: perPage });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "keys_list_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- PATCH /api/console/keys/{id} ----------
routerAdd("PATCH", "/api/console/keys/{id}", function (e) {
  var __douyaTokSec = function () {
    var s = "";
    try {
      var r = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (r) s = String(r.get("value") || "");
    } catch (e) {}
    if (!s) {
      try {
        s = $os.getenv("TOKEN_SECRET") || "";
      } catch (e) {}
    }
    if (!s) {
      s = String($security.randomStringWithAlphabet(64, "0123456789abcdef"));
      try {
        var c = $app.findCollectionByNameOrId("site_settings");
        var rc = new Record(c);
        rc.set("key", "TOKEN_SECRET");
        rc.set("value", s);
        rc.set("group", "安全");
        $app.save(rc);
      } catch (e) {}
    }
    return s;
  };

  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  function readRhKey(ev) {
    try {
      var h = ev.requestInfo().headers || {};
      var k = h["x_rh_api_key"] || h["X-Rh-Api-Key"] || h["x-rh-api-key"] || "";
      if (k) return String(k);
    } catch (_) {}
    return "";
  }
  function keyFingerprint(k) {
    var s = String(k || "");
    var h1 = 0x811c9dc5 >>> 0,
      h2 = 0x1000193 >>> 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = (((h1 ^ c) >>> 0) * 16777619) >>> 0;
      h2 = (((h2 + c) >>> 0) * 2246822519) >>> 0;
    }
    function hx(n) {
      var x = (n >>> 0).toString(16);
      while (x.length < 8) x = "0" + x;
      return x;
    }
    return hx(h1) + hx(h2);
  }
  try {
    var douyaUserId0 = function () {
      try {
        var info0 = e.requestInfo();
        var h0 = info0.headers || info0.header || {};
        var auth0 = String(
          h0["x_douya_token"] ||
            h0["x-douya-token"] ||
            h0["X-Douya-Token"] ||
            h0["authorization"] ||
            h0["Authorization"] ||
            "",
        ).replace(/^Bearer\s+/i, "");
        var parts0 = String(auth0 || "").split(".");
        if (parts0.length !== 4) return "";
        var uid0 = parts0[0],
          exp0 = parseInt(parts0[1], 10),
          sig0 = parts0[2],
          nonce0 = parts0[3];
        var now0 = Math.floor(new Date().getTime() / 1000);
        if (!uid0 || !exp0 || exp0 < now0) return "";
        var expSig0 = String(
          $security.hs256(
            String(uid0) + "." + String(exp0) + "." + String(nonce0),
            __douyaTokSec(),
          ),
        );
        if (expSig0 !== String(sig0)) return "";
        try {
          $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid0);
        } catch (_) {
          return "";
        }
        return String(uid0);
      } catch (_) {
        return "";
      }
    };
    var currentConsoleUserId0 = function () {
      return douyaUserId0();
    };
    var uid = currentConsoleUserId0();
    if (!uid) return e.json(401, { error: "login_required", message: "请先登录" });
    var id = e.request.pathValue("id");
    if (!id) return e.json(400, { error: "id_required" });
    var rec = null;
    try {
      rec = $app.findRecordById("api_keys", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return e.json(404, { error: "not_found" });
    if (String(rec.get("user")) !== uid) return e.json(403, { error: "forbidden" });
    var body = e.requestInfo().body || {};
    if ("display_name" in body) rec.set("display_name", String(body.display_name || ""));
    if ("total_quota" in body) {
      var newQuota = Math.max(0, Math.round((Number(body.total_quota) || 0) * 100) / 100);
      // 新版：total_quota 是该密钥的累计消费上限（0=不限，直接用钱包余额）。
      // 设置了上限时不能超过钱包当前余额。
      if (newQuota > 0) {
        var uRec2 = null;
        try {
          uRec2 = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
        } catch (_) {}
        var balance2 = uRec2 ? Math.round((Number(uRec2.get("balance")) || 0) * 100) / 100 : 0;
        if (newQuota > balance2 + 0.0000001) {
          return e.json(402, {
            error: "quota_exceeded",
            message: "消费上限 ¥" + newQuota.toFixed(2) + " 超过钱包余额 ¥" + balance2.toFixed(2),
          });
        }
      }
      rec.set("total_quota", newQuota);
    }
    if ("group" in body) rec.set("group", String(body.group || "all"));
    if ("group_models" in body) rec.set("group_models", body.group_models || []);
    if ("group_discount" in body) rec.set("group_discount", Number(body.group_discount) || 1.0);
    if ("ip_whitelist" in body) rec.set("ip_whitelist", String(body.ip_whitelist || ""));
    if ("status" in body) rec.set("status", String(body.status || "enabled"));
    $app.save(rec);
    return e.json(200, { ok: true, item: rec.publicExport() });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "key_update_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- POST /api/console/keys/{id}/renew  (从账户余额给单个密钥加额度) ----------
routerAdd("POST", "/api/console/keys/{id}/renew", function (e) {
  var __douyaTokSec = function () {
    var s = "";
    try {
      var r = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (r) s = String(r.get("value") || "");
    } catch (e) {}
    if (!s) {
      try {
        s = $os.getenv("TOKEN_SECRET") || "";
      } catch (e) {}
    }
    if (!s) {
      s = String($security.randomStringWithAlphabet(64, "0123456789abcdef"));
      try {
        var c = $app.findCollectionByNameOrId("site_settings");
        var rc = new Record(c);
        rc.set("key", "TOKEN_SECRET");
        rc.set("value", s);
        rc.set("group", "安全");
        $app.save(rc);
      } catch (e) {}
    }
    return s;
  };

  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  function ensureUser(uid) {
    try {
      var r0 = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
      if (r0) return r0;
    } catch (_) {}
    var col = $app.findCollectionByNameOrId("pocket_wallet_users");
    var nr = new Record(col);
    nr.set("user", uid);
    nr.set("balance", 0);
    $app.save(nr);
    return nr;
  }
  try {
    var douyaUserId0 = function () {
      try {
        var info0 = e.requestInfo();
        var h0 = info0.headers || info0.header || {};
        var auth0 = String(
          h0["x_douya_token"] ||
            h0["x-douya-token"] ||
            h0["X-Douya-Token"] ||
            h0["authorization"] ||
            h0["Authorization"] ||
            "",
        ).replace(/^Bearer\s+/i, "");
        var parts0 = String(auth0 || "").split(".");
        if (parts0.length !== 4) return "";
        var uid0 = parts0[0],
          exp0 = parseInt(parts0[1], 10),
          sig0 = parts0[2],
          nonce0 = parts0[3];
        var now0 = Math.floor(new Date().getTime() / 1000);
        if (!uid0 || !exp0 || exp0 < now0) return "";
        var expSig0 = String(
          $security.hs256(
            String(uid0) + "." + String(exp0) + "." + String(nonce0),
            __douyaTokSec(),
          ),
        );
        if (expSig0 !== String(sig0)) return "";
        try {
          $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid0);
        } catch (_) {
          return "";
        }
        return String(uid0);
      } catch (_) {
        return "";
      }
    };
    var currentConsoleUserId0 = function () {
      return douyaUserId0();
    };
    var uid = currentConsoleUserId0();
    if (!uid) return e.json(401, { error: "login_required", message: "请先登录" });
    var id = e.request.pathValue("id");
    if (!id) return e.json(400, { error: "id_required", message: "缺少密钥 ID" });
    var rec = null;
    try {
      rec = $app.findRecordById("api_keys", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return e.json(404, { error: "not_found", message: "密钥不存在" });
    if (String(rec.get("user")) !== uid)
      return e.json(403, { error: "forbidden", message: "无权操作该密钥" });

    var body = e.requestInfo().body || {};
    var amount = Math.round((Number(body.amount) || 0) * 100) / 100;
    if (!(amount > 0))
      return e.json(400, { error: "amount_required", message: "调整金额必须大于 0" });
    if (amount > 100000)
      return e.json(400, { error: "amount_too_large", message: "单次调整金额不能超过 ¥100000" });

    var userRec = ensureUser(uid);
    var balance = Math.round((Number(userRec.get("balance")) || 0) * 100) / 100;

    // 新版：renew 表示「提高该密钥的累计消费上限」，不在此刻扣款（费用在调用时实时从钱包扣）。
    // 上限不能超过钱包当前余额。
    var oldCap = Math.round((Number(rec.get("total_quota")) || 0) * 100) / 100;
    var newCap = Math.round((oldCap + amount) * 100) / 100;
    if (newCap > balance + 0.0000001) {
      return e.json(402, {
        error: "cap_exceeds_balance",
        message:
          "消费上限不能超过钱包余额：本次调至 ¥" +
          newCap.toFixed(2) +
          "，当前钱包余额 ¥" +
          balance.toFixed(2),
        balance: balance,
      });
    }
    rec.set("total_quota", newCap);
    $app.save(rec);

    return e.json(200, {
      ok: true,
      item: rec.publicExport(),
      amount: amount,
      total_quota: newCap,
      remaining: Math.round(Math.max(0, newCap - (Number(rec.get("used_quota")) || 0)) * 100) / 100,
      balance: balance,
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "key_renew_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- DELETE /api/console/keys/{id} ----------
routerAdd("DELETE", "/api/console/keys/{id}", function (e) {
  var __douyaTokSec = function () {
    var s = "";
    try {
      var r = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (r) s = String(r.get("value") || "");
    } catch (e) {}
    if (!s) {
      try {
        s = $os.getenv("TOKEN_SECRET") || "";
      } catch (e) {}
    }
    if (!s) {
      s = String($security.randomStringWithAlphabet(64, "0123456789abcdef"));
      try {
        var c = $app.findCollectionByNameOrId("site_settings");
        var rc = new Record(c);
        rc.set("key", "TOKEN_SECRET");
        rc.set("value", s);
        rc.set("group", "安全");
        $app.save(rc);
      } catch (e) {}
    }
    return s;
  };

  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  function readRhKey(ev) {
    try {
      var h = ev.requestInfo().headers || {};
      var k = h["x_rh_api_key"] || h["X-Rh-Api-Key"] || h["x-rh-api-key"] || "";
      if (k) return String(k);
    } catch (_) {}
    return "";
  }
  function keyFingerprint(k) {
    var s = String(k || "");
    var h1 = 0x811c9dc5 >>> 0,
      h2 = 0x1000193 >>> 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = (((h1 ^ c) >>> 0) * 16777619) >>> 0;
      h2 = (((h2 + c) >>> 0) * 2246822519) >>> 0;
    }
    function hx(n) {
      var x = (n >>> 0).toString(16);
      while (x.length < 8) x = "0" + x;
      return x;
    }
    return hx(h1) + hx(h2);
  }
  try {
    var douyaUserId0 = function () {
      try {
        var info0 = e.requestInfo();
        var h0 = info0.headers || info0.header || {};
        var auth0 = String(
          h0["x_douya_token"] ||
            h0["x-douya-token"] ||
            h0["X-Douya-Token"] ||
            h0["authorization"] ||
            h0["Authorization"] ||
            "",
        ).replace(/^Bearer\s+/i, "");
        var parts0 = String(auth0 || "").split(".");
        if (parts0.length !== 4) return "";
        var uid0 = parts0[0],
          exp0 = parseInt(parts0[1], 10),
          sig0 = parts0[2],
          nonce0 = parts0[3];
        var now0 = Math.floor(new Date().getTime() / 1000);
        if (!uid0 || !exp0 || exp0 < now0) return "";
        var expSig0 = String(
          $security.hs256(
            String(uid0) + "." + String(exp0) + "." + String(nonce0),
            __douyaTokSec(),
          ),
        );
        if (expSig0 !== String(sig0)) return "";
        try {
          $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid0);
        } catch (_) {
          return "";
        }
        return String(uid0);
      } catch (_) {
        return "";
      }
    };
    var currentConsoleUserId0 = function () {
      return douyaUserId0();
    };
    var uid = currentConsoleUserId0();
    if (!uid) return e.json(401, { error: "login_required", message: "请先登录" });
    var id = e.request.pathValue("id");
    if (!id) return e.json(400, { error: "id_required" });
    var rec = null;
    try {
      rec = $app.findRecordById("api_keys", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return e.json(404, { error: "not_found" });
    if (String(rec.get("user")) !== uid) return e.json(403, { error: "forbidden" });
    // 新版计费：费用已在调用时实时从钱包扣除，删除密钥不涉及退款。
    var rhId = String(rec.get("rh_key_id") || "");
    var balanceAfter = 0;
    $app.runInTransaction(function (txApp) {
      var txRec = txApp.findRecordById("api_keys", id);
      if (String(txRec.get("user") || "") !== uid) throw new Error("forbidden");
      var wallet = null;
      try {
        wallet = txApp.findFirstRecordByData("pocket_wallet_users", "user", uid);
      } catch (_) {
        wallet = null;
      }
      if (wallet) balanceAfter = Math.round((Number(wallet.get("balance")) || 0) * 100) / 100;
      txApp.delete(txRec);
    });
    // 释放关联的 RH key 回池
    if (rhId) {
      try {
        var pr = $app.findRecordById("rh_key_pool", rhId);
        if (pr && String(pr.get("status")) === "assigned") {
          pr.set("status", "free");
          pr.set("assigned_to", "");
          pr.set("assigned_user", "");
          pr.set("assigned_at", "");
          pr.set("api_key_id", "");
          $app.save(pr);
        }
      } catch (_) {}
    }
    return e.json(200, { ok: true, balance: balanceAfter, note: "密钥已删除" });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "key_delete_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- POST /api/console/keys/{id}/rotate ----------
routerAdd("POST", "/api/console/keys/{id}/rotate", function (e) {
  var __douyaTokSec = function () {
    var s = "";
    try {
      var r = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (r) s = String(r.get("value") || "");
    } catch (e) {}
    if (!s) {
      try {
        s = $os.getenv("TOKEN_SECRET") || "";
      } catch (e) {}
    }
    if (!s) {
      s = String($security.randomStringWithAlphabet(64, "0123456789abcdef"));
      try {
        var c = $app.findCollectionByNameOrId("site_settings");
        var rc = new Record(c);
        rc.set("key", "TOKEN_SECRET");
        rc.set("value", s);
        rc.set("group", "安全");
        $app.save(rc);
      } catch (e) {}
    }
    return s;
  };

  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  function readRhKey(ev) {
    try {
      var h = ev.requestInfo().headers || {};
      var k = h["x_rh_api_key"] || h["X-Rh-Api-Key"] || h["x-rh-api-key"] || "";
      if (k) return String(k);
    } catch (_) {}
    return "";
  }
  function keyFingerprint(k) {
    var s = String(k || "");
    var h1 = 0x811c9dc5 >>> 0,
      h2 = 0x1000193 >>> 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = (((h1 ^ c) >>> 0) * 16777619) >>> 0;
      h2 = (((h2 + c) >>> 0) * 2246822519) >>> 0;
    }
    function hx(n) {
      var x = (n >>> 0).toString(16);
      while (x.length < 8) x = "0" + x;
      return x;
    }
    return hx(h1) + hx(h2);
  }
  function randomHex(n) {
    return String($security.randomStringWithAlphabet(n, "0123456789abcdef"));
  }
  function shaHex(s) {
    try {
      var bytes = $security.sha256(String(s || ""));
      var hex = "";
      for (var i = 0; i < bytes.length; i++) {
        var v = bytes[i] & 0xff;
        var hh = v.toString(16);
        if (hh.length < 2) hh = "0" + hh;
        hex += hh;
      }
      return hex;
    } catch (_) {
      return keyFingerprint(s);
    }
  }
  try {
    var douyaUserId0 = function () {
      try {
        var info0 = e.requestInfo();
        var h0 = info0.headers || info0.header || {};
        var auth0 = String(
          h0["x_douya_token"] ||
            h0["x-douya-token"] ||
            h0["X-Douya-Token"] ||
            h0["authorization"] ||
            h0["Authorization"] ||
            "",
        ).replace(/^Bearer\s+/i, "");
        var parts0 = String(auth0 || "").split(".");
        if (parts0.length !== 4) return "";
        var uid0 = parts0[0],
          exp0 = parseInt(parts0[1], 10),
          sig0 = parts0[2],
          nonce0 = parts0[3];
        var now0 = Math.floor(new Date().getTime() / 1000);
        if (!uid0 || !exp0 || exp0 < now0) return "";
        var expSig0 = String(
          $security.hs256(
            String(uid0) + "." + String(exp0) + "." + String(nonce0),
            __douyaTokSec(),
          ),
        );
        if (expSig0 !== String(sig0)) return "";
        try {
          $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid0);
        } catch (_) {
          return "";
        }
        return String(uid0);
      } catch (_) {
        return "";
      }
    };
    var currentConsoleUserId0 = function () {
      return douyaUserId0();
    };
    var uid = currentConsoleUserId0();
    if (!uid) return e.json(401, { error: "login_required", message: "请先登录" });
    var id = e.request.pathValue("id");
    if (!id) return e.json(400, { error: "id_required" });
    var rec = null;
    try {
      rec = $app.findRecordById("api_keys", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return e.json(404, { error: "not_found" });
    if (String(rec.get("user")) !== uid) return e.json(403, { error: "forbidden" });
    var hex = randomHex(32);
    var full = "sk-" + hex;
    var prefix = "sk-" + hex.substring(0, 4) + "..." + hex.substring(hex.length - 4);
    rec.set("key_hash", shaHex(full));
    rec.set("key_prefix", prefix);
    $app.save(rec);
    return e.json(200, { ok: true, api_key: full, item: rec.publicExport() });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "key_rotate_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- GET /api/console/keys/{id}/rh-keys  (查看该密钥已绑定的上游 RH Key) ----------
routerAdd("GET", "/api/console/keys/{id}/rh-keys", function (e) {
  var __douyaTokSec = function () {
    var s = "";
    try {
      var r = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (r) s = String(r.get("value") || "");
    } catch (e) {}
    if (!s) {
      try {
        s = $os.getenv("TOKEN_SECRET") || "";
      } catch (e) {}
    }
    if (!s) {
      s = String($security.randomStringWithAlphabet(64, "0123456789abcdef"));
      try {
        var c = $app.findCollectionByNameOrId("site_settings");
        var rc = new Record(c);
        rc.set("key", "TOKEN_SECRET");
        rc.set("value", s);
        rc.set("group", "安全");
        $app.save(rc);
      } catch (e) {}
    }
    return s;
  };
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    var douyaUserId0 = function () {
      try {
        var info0 = e.requestInfo();
        var h0 = info0.headers || info0.header || {};
        var auth0 = String(
          h0["x_douya_token"] ||
            h0["x-douya-token"] ||
            h0["X-Douya-Token"] ||
            h0["authorization"] ||
            h0["Authorization"] ||
            "",
        ).replace(/^Bearer\s+/i, "");
        var parts0 = String(auth0 || "").split(".");
        if (parts0.length !== 4) return "";
        var uid0 = parts0[0],
          exp0 = parseInt(parts0[1], 10),
          sig0 = parts0[2],
          nonce0 = parts0[3];
        var now0 = Math.floor(new Date().getTime() / 1000);
        if (!uid0 || !exp0 || exp0 < now0) return "";
        var expSig0 = String(
          $security.hs256(
            String(uid0) + "." + String(exp0) + "." + String(nonce0),
            __douyaTokSec(),
          ),
        );
        if (expSig0 !== String(sig0)) return "";
        try {
          $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid0);
        } catch (_) {
          return "";
        }
        return String(uid0);
      } catch (_) {
        return "";
      }
    };
    var currentConsoleUserId0 = function () {
      return douyaUserId0();
    };
    var uid = currentConsoleUserId0();
    if (!uid) return e.json(401, { error: "login_required", message: "请先登录" });
    var id = e.request.pathValue("id");
    if (!id) return e.json(400, { error: "id_required" });
    var rec = null;
    try {
      rec = $app.findRecordById("api_keys", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return e.json(404, { error: "not_found" });
    if (String(rec.get("user")) !== uid) return e.json(403, { error: "forbidden" });
    var bound =
      $app.findRecordsByFilter(
        "rh_key_pool",
        "api_key_id={:k} && status={:s}",
        "assigned_at",
        50,
        0,
        { k: id, s: "assigned" },
      ) || [];
    var list = [];
    for (var i = 0; i < bound.length; i++) {
      list.push({
        id: bound[i].id,
        key_prefix: String(bound[i].get("key_prefix") || ""),
        assigned_at: bound[i].get("assigned_at"),
      });
    }
    return e.json(200, { ok: true, count: list.length, items: list });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "rh_keys_list_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- POST /api/console/keys/{id}/rh-keys  (手动追加绑定 N 个空闲上游 RH Key) ----------
routerAdd("POST", "/api/console/keys/{id}/rh-keys", function (e) {
  var __douyaTokSec = function () {
    var s = "";
    try {
      var r = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (r) s = String(r.get("value") || "");
    } catch (e) {}
    if (!s) {
      try {
        s = $os.getenv("TOKEN_SECRET") || "";
      } catch (e) {}
    }
    if (!s) {
      s = String($security.randomStringWithAlphabet(64, "0123456789abcdef"));
      try {
        var c = $app.findCollectionByNameOrId("site_settings");
        var rc = new Record(c);
        rc.set("key", "TOKEN_SECRET");
        rc.set("value", s);
        rc.set("group", "安全");
        $app.save(rc);
      } catch (e) {}
    }
    return s;
  };
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    var douyaUserId0 = function () {
      try {
        var info0 = e.requestInfo();
        var h0 = info0.headers || info0.header || {};
        var auth0 = String(
          h0["x_douya_token"] ||
            h0["x-douya-token"] ||
            h0["X-Douya-Token"] ||
            h0["authorization"] ||
            h0["Authorization"] ||
            "",
        ).replace(/^Bearer\s+/i, "");
        var parts0 = String(auth0 || "").split(".");
        if (parts0.length !== 4) return "";
        var uid0 = parts0[0],
          exp0 = parseInt(parts0[1], 10),
          sig0 = parts0[2],
          nonce0 = parts0[3];
        var now0 = Math.floor(new Date().getTime() / 1000);
        if (!uid0 || !exp0 || exp0 < now0) return "";
        var expSig0 = String(
          $security.hs256(
            String(uid0) + "." + String(exp0) + "." + String(nonce0),
            __douyaTokSec(),
          ),
        );
        if (expSig0 !== String(sig0)) return "";
        try {
          $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid0);
        } catch (_) {
          return "";
        }
        return String(uid0);
      } catch (_) {
        return "";
      }
    };
    var currentConsoleUserId0 = function () {
      return douyaUserId0();
    };
    var uid = currentConsoleUserId0();
    if (!uid) return e.json(401, { error: "login_required", message: "请先登录" });
    var id = e.request.pathValue("id");
    if (!id) return e.json(400, { error: "id_required" });
    var rec = null;
    try {
      rec = $app.findRecordById("api_keys", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return e.json(404, { error: "not_found" });
    if (String(rec.get("user")) !== uid) return e.json(403, { error: "forbidden" });

    var body = e.requestInfo().body || {};
    var addN = parseInt(String(body.count || body.n || "1"), 10);
    if (!(addN > 0)) addN = 1;
    if (addN > 20) addN = 20;

    var userName = "";
    try {
      var u0 = $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid);
      userName = String(u0.get("username") || u0.get("name") || u0.get("email") || "");
    } catch (_) {}
    var ts = new Date().toISOString();
    var added = [];

    for (var ai = 0; ai < addN; ai++) {
      var freeOne = null;
      try {
        var fr =
          $app.findRecordsByFilter("rh_key_pool", "status={:s}", "created", 20, 0, { s: "free" }) ||
          [];
        for (var fi = 0; fi < fr.length; fi++) {
          if (!String(fr[fi].get("api_key_id") || "") && !String(fr[fi].get("assigned_to") || "")) {
            freeOne = fr[fi];
            break;
          }
        }
      } catch (_) {}
      if (!freeOne) break;
      freeOne.set("status", "assigned");
      freeOne.set("assigned_to", uid);
      try {
        if (userName) freeOne.set("assigned_user", userName);
      } catch (_) {}
      freeOne.set("assigned_at", ts);
      try {
        freeOne.set("api_key_id", id);
      } catch (_) {}
      $app.save(freeOne);
      added.push({ id: freeOne.id, key_prefix: String(freeOne.get("key_prefix") || "") });
    }

    // 统计该密钥当前绑定总数
    var bound =
      $app.findRecordsByFilter(
        "rh_key_pool",
        "api_key_id={:k} && status={:s}",
        "assigned_at",
        50,
        0,
        { k: id, s: "assigned" },
      ) || [];
    return e.json(200, {
      ok: true,
      added_count: added.length,
      added: added,
      total_bound: bound.length,
      note: added.length < addN ? "空闲 RH Key 已不足，已分配全部可用" : "",
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "rh_key_assign_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- DELETE /api/console/keys/{id}/rh-keys/{rhId}  (解绑单个上游 RH Key) ----------
routerAdd("DELETE", "/api/console/keys/{id}/rh-keys/{rhId}", function (e) {
  var __douyaTokSec = function () {
    var s = "";
    try {
      var r = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (r) s = String(r.get("value") || "");
    } catch (e) {}
    if (!s) {
      try {
        s = $os.getenv("TOKEN_SECRET") || "";
      } catch (e) {}
    }
    if (!s) {
      s = String($security.randomStringWithAlphabet(64, "0123456789abcdef"));
      try {
        var c = $app.findCollectionByNameOrId("site_settings");
        var rc = new Record(c);
        rc.set("key", "TOKEN_SECRET");
        rc.set("value", s);
        rc.set("group", "安全");
        $app.save(rc);
      } catch (e) {}
    }
    return s;
  };
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    var douyaUserId0 = function () {
      try {
        var info0 = e.requestInfo();
        var h0 = info0.headers || info0.header || {};
        var auth0 = String(
          h0["x_douya_token"] ||
            h0["x-douya-token"] ||
            h0["X-Douya-Token"] ||
            h0["authorization"] ||
            h0["Authorization"] ||
            "",
        ).replace(/^Bearer\s+/i, "");
        var parts0 = String(auth0 || "").split(".");
        if (parts0.length !== 4) return "";
        var uid0 = parts0[0],
          exp0 = parseInt(parts0[1], 10),
          sig0 = parts0[2],
          nonce0 = parts0[3];
        var now0 = Math.floor(new Date().getTime() / 1000);
        if (!uid0 || !exp0 || exp0 < now0) return "";
        var expSig0 = String(
          $security.hs256(
            String(uid0) + "." + String(exp0) + "." + String(nonce0),
            __douyaTokSec(),
          ),
        );
        if (expSig0 !== String(sig0)) return "";
        try {
          $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid0);
        } catch (_) {
          return "";
        }
        return String(uid0);
      } catch (_) {
        return "";
      }
    };
    var currentConsoleUserId0 = function () {
      return douyaUserId0();
    };
    var uid = currentConsoleUserId0();
    if (!uid) return e.json(401, { error: "login_required", message: "请先登录" });
    var id = e.request.pathValue("id");
    var rhId = e.request.pathValue("rhId");
    if (!id || !rhId) return e.json(400, { error: "id_required" });
    var rec = null;
    try {
      rec = $app.findRecordById("api_keys", id);
    } catch (_) {
      rec = null;
    }
    if (!rec) return e.json(404, { error: "not_found" });
    if (String(rec.get("user")) !== uid) return e.json(403, { error: "forbidden" });
    var pr = null;
    try {
      pr = $app.findRecordById("rh_key_pool", rhId);
    } catch (_) {
      pr = null;
    }
    if (!pr) return e.json(404, { error: "rh_key_not_found" });
    if (String(pr.get("api_key_id")) !== id || String(pr.get("assigned_to")) !== uid)
      return e.json(403, { error: "forbidden" });
    pr.set("status", "free");
    pr.set("assigned_to", "");
    try {
      pr.set("assigned_user", "");
    } catch (_) {}
    pr.set("assigned_at", "");
    try {
      pr.set("api_key_id", "");
    } catch (_) {}
    $app.save(pr);
    return e.json(200, { ok: true, released: rhId });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "rh_key_release_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- GET /api/console/logs ----------
routerAdd("GET", "/api/console/logs", function (e) {
  var __douyaTokSec = function () {
    var s = "";
    try {
      var r = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (r) s = String(r.get("value") || "");
    } catch (e) {}
    if (!s) {
      try {
        s = $os.getenv("TOKEN_SECRET") || "";
      } catch (e) {}
    }
    if (!s) {
      s = String($security.randomStringWithAlphabet(64, "0123456789abcdef"));
      try {
        var c = $app.findCollectionByNameOrId("site_settings");
        var rc = new Record(c);
        rc.set("key", "TOKEN_SECRET");
        rc.set("value", s);
        rc.set("group", "安全");
        $app.save(rc);
      } catch (e) {}
    }
    return s;
  };

  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  function readRhKey(ev) {
    try {
      var h = ev.requestInfo().headers || {};
      var k = h["x_rh_api_key"] || h["X-Rh-Api-Key"] || h["x-rh-api-key"] || "";
      if (k) return String(k);
    } catch (_) {}
    return "";
  }
  function keyFingerprint(k) {
    var s = String(k || "");
    var h1 = 0x811c9dc5 >>> 0,
      h2 = 0x1000193 >>> 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = (((h1 ^ c) >>> 0) * 16777619) >>> 0;
      h2 = (((h2 + c) >>> 0) * 2246822519) >>> 0;
    }
    function hx(n) {
      var x = (n >>> 0).toString(16);
      while (x.length < 8) x = "0" + x;
      return x;
    }
    return hx(h1) + hx(h2);
  }
  try {
    var douyaUserId0 = function () {
      try {
        var info0 = e.requestInfo();
        var h0 = info0.headers || info0.header || {};
        var auth0 = String(
          h0["x_douya_token"] ||
            h0["x-douya-token"] ||
            h0["X-Douya-Token"] ||
            h0["authorization"] ||
            h0["Authorization"] ||
            "",
        ).replace(/^Bearer\s+/i, "");
        var parts0 = String(auth0 || "").split(".");
        if (parts0.length !== 4) return "";
        var uid0 = parts0[0],
          exp0 = parseInt(parts0[1], 10),
          sig0 = parts0[2],
          nonce0 = parts0[3];
        var now0 = Math.floor(new Date().getTime() / 1000);
        if (!uid0 || !exp0 || exp0 < now0) return "";
        var expSig0 = String(
          $security.hs256(
            String(uid0) + "." + String(exp0) + "." + String(nonce0),
            __douyaTokSec(),
          ),
        );
        if (expSig0 !== String(sig0)) return "";
        try {
          $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid0);
        } catch (_) {
          return "";
        }
        return String(uid0);
      } catch (_) {
        return "";
      }
    };
    var currentConsoleUserId0 = function () {
      return douyaUserId0();
    };
    var uid = currentConsoleUserId0();
    if (!uid) return e.json(401, { error: "login_required", message: "请先登录" });
    var q = e.requestInfo().query || {};
    var page = Math.max(1, parseInt(String(q.page || "1"), 10) || 1);
    var perPage = Math.min(100, Math.max(1, parseInt(String(q.perPage || "20"), 10) || 20));
    var parts = ["user={:uid}"];
    var params = { uid: uid };
    var model = String(q.model || "").trim();
    if (model) {
      parts.push("model={:m}");
      params.m = model;
    }
    var status = String(q.job_status || q.status || "").trim();
    if (status) {
      parts.push("job_status={:s}");
      params.s = status;
    }
    var keyId = String(q.key_id || "").trim();
    if (keyId) {
      parts.push("key_id={:k}");
      params.k = keyId;
    }
    var from = String(q.from || "").trim();
    var to = String(q.to || "").trim();
    if (from) {
      parts.push("created>={:from}");
      params.from = from;
    }
    if (to) {
      parts.push("created<={:to}");
      params.to = to;
    }
    var search = String(q.search || "").trim();
    if (search) {
      parts.push("prompt_preview~{:p}");
      params.p = search;
    }
    var filter = parts.join(" && ");
    var records =
      $app.findRecordsByFilter(
        "api_logs",
        filter,
        "-created",
        perPage,
        (page - 1) * perPage,
        params,
      ) || [];
    var items = [];
    for (var i = 0; i < records.length; i++) items.push(records[i].publicExport());
    var total = $app.findRecordsByFilter("api_logs", filter, "-created", 500, 0, params).length;
    return e.json(200, { ok: true, items: items, page: page, perPage: perPage, total: total });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "logs_list_failed", message: m, fingerprint: fp(m) });
  }
});

// ---------- GET /api/console/stats ----------
routerAdd("GET", "/api/console/stats", function (e) {
  var __douyaTokSec = function () {
    var s = "";
    try {
      var r = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (r) s = String(r.get("value") || "");
    } catch (e) {}
    if (!s) {
      try {
        s = $os.getenv("TOKEN_SECRET") || "";
      } catch (e) {}
    }
    if (!s) {
      s = String($security.randomStringWithAlphabet(64, "0123456789abcdef"));
      try {
        var c = $app.findCollectionByNameOrId("site_settings");
        var rc = new Record(c);
        rc.set("key", "TOKEN_SECRET");
        rc.set("value", s);
        rc.set("group", "安全");
        $app.save(rc);
      } catch (e) {}
    }
    return s;
  };

  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  function readRhKey(ev) {
    try {
      var h = ev.requestInfo().headers || {};
      var k = h["x_rh_api_key"] || h["X-Rh-Api-Key"] || h["x-rh-api-key"] || "";
      if (k) return String(k);
    } catch (_) {}
    return "";
  }
  function keyFingerprint(k) {
    var s = String(k || "");
    var h1 = 0x811c9dc5 >>> 0,
      h2 = 0x1000193 >>> 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = (((h1 ^ c) >>> 0) * 16777619) >>> 0;
      h2 = (((h2 + c) >>> 0) * 2246822519) >>> 0;
    }
    function hx(n) {
      var x = (n >>> 0).toString(16);
      while (x.length < 8) x = "0" + x;
      return x;
    }
    return hx(h1) + hx(h2);
  }
  function ensureUser(uid) {
    try {
      var r0 = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
      if (r0) return r0;
    } catch (_) {}
    var col = $app.findCollectionByNameOrId("pocket_wallet_users");
    var nr = new Record(col);
    nr.set("user", uid);
    nr.set("balance", 0);
    $app.save(nr);
    return nr;
  }
  function pad(n) {
    return n < 10 ? "0" + n : "" + n;
  }
  function fmtDT(d) {
    return (
      d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " 00:00:00.000Z"
    );
  }
  function fmtDate(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  try {
    var douyaUserId0 = function () {
      try {
        var info0 = e.requestInfo();
        var h0 = info0.headers || info0.header || {};
        var auth0 = String(
          h0["x_douya_token"] ||
            h0["x-douya-token"] ||
            h0["X-Douya-Token"] ||
            h0["authorization"] ||
            h0["Authorization"] ||
            "",
        ).replace(/^Bearer\s+/i, "");
        var parts0 = String(auth0 || "").split(".");
        if (parts0.length !== 4) return "";
        var uid0 = parts0[0],
          exp0 = parseInt(parts0[1], 10),
          sig0 = parts0[2],
          nonce0 = parts0[3];
        var now0 = Math.floor(new Date().getTime() / 1000);
        if (!uid0 || !exp0 || exp0 < now0) return "";
        var expSig0 = String(
          $security.hs256(
            String(uid0) + "." + String(exp0) + "." + String(nonce0),
            __douyaTokSec(),
          ),
        );
        if (expSig0 !== String(sig0)) return "";
        try {
          $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid0);
        } catch (_) {
          return "";
        }
        return String(uid0);
      } catch (_) {
        return "";
      }
    };
    var currentConsoleUserId0 = function () {
      return douyaUserId0();
    };
    var uid = currentConsoleUserId0();
    if (!uid) return e.json(401, { error: "login_required", message: "请先登录" });
    var uRec = ensureUser(uid);
    var balance = Number(uRec.get("balance")) || 0;
    var now = new Date();
    var todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    var prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    var prevEnd = new Date(now.getFullYear(), now.getMonth(), 1);

    // 数据看板日期范围：?days= 1/7/14/30（缺省 30），模型分布按该范围聚合
    // 范围：预设档（days=1/7/14/30）或自定义档（start/end=YYYY-MM-DD，含首尾，≤92 天）
    var __q = e.requestInfo().query || {};
    var daysQ = parseInt(String(__q.days || ""), 10);
    var __dRe = /^\d{4}-\d{2}-\d{2}$/;
    var csStr = String(__q.start || "").trim();
    var ceStr = String(__q.end || "").trim();
    var rangeStart = null;
    var rangeEnd = null;
    var rangeDays = 0;
    var isCustom = false;
    if (__dRe.test(csStr) && __dRe.test(ceStr) && csStr <= ceStr) {
      var csD = new Date(csStr + "T00:00:00");
      var ceD = new Date(ceStr + "T00:00:00");
      var span = Math.round((ceD.getTime() - csD.getTime()) / 86400000) + 1;
      if (span >= 1 && span <= 92) {
        isCustom = true;
        rangeStart = csD;
        rangeEnd = new Date(ceD.getTime() + 86400000);
        rangeDays = span;
      }
    }
    if (!isCustom) {
      rangeDays =
        daysQ === 1 || daysQ === 7 || daysQ === 14 || daysQ === 30 ? daysQ : 30;
      rangeStart = new Date(now);
      rangeStart.setDate(rangeStart.getDate() - (rangeDays - 1));
      rangeStart.setHours(0, 0, 0, 0);
      rangeEnd = new Date(now);
      rangeEnd.setDate(rangeEnd.getDate() + 1);
      rangeEnd.setHours(0, 0, 0, 0);
    }

    var todayLogs =
      $app.findRecordsByFilter(
        "api_logs",
        "user={:u} && job_status='success' && created>={:t}",
        "-created",
        1000,
        0,
        { u: uid, t: fmtDT(todayStart) },
      ) || [];
    var todayCalls = todayLogs.length;
    var todayCost = 0;
    for (var i = 0; i < todayLogs.length; i++) todayCost += Number(todayLogs[i].get("cost")) || 0;

    var monthLogs =
      $app.findRecordsByFilter(
        "api_logs",
        "user={:u} && job_status='success' && created>={:t}",
        "-created",
        1000,
        0,
        { u: uid, t: fmtDT(monthStart) },
      ) || [];
    var monthCost = 0;
    var monthCalls = monthLogs.length;
    for (var j = 0; j < monthLogs.length; j++) monthCost += Number(monthLogs[j].get("cost")) || 0;

    var prevLogs =
      $app.findRecordsByFilter(
        "api_logs",
        "user={:u} && job_status='success' && created>={:a} && created<{:b}",
        "-created",
        1000,
        0,
        { u: uid, a: fmtDT(prevStart), b: fmtDT(prevEnd) },
      ) || [];
    var prevCost = 0;
    for (var p = 0; p < prevLogs.length; p++) prevCost += Number(prevLogs[p].get("cost")) || 0;

    // 模型目录归类（语言/图片/视频）供日趋势按类型细分；目录不可达时细分记 0，总量趋势不受影响
    var __kindMapC = {};
    try {
      var __kRespC = $http.send({ url: "http://127.0.0.1:7000/v1/models", method: "GET", timeout: 8 });
      if (__kRespC.statusCode === 200) {
        var __kDataC = (JSON.parse(String(__kRespC.rawBody)) || {}).data || [];
        for (var ki = 0; ki < __kDataC.length; ki++) {
          if (__kDataC[ki] && __kDataC[ki].id)
            __kindMapC[String(__kDataC[ki].id)] = String(__kDataC[ki].kind || "");
        }
      }
    } catch (_) {}
    var __kAliasC = { "claude-opus-5-5": "cl-opus-5-5", "gpt-6-sol": "gt-6-sol" };
    var __logKindC = function (slug) {
      var kk = __kindMapC[__kAliasC[slug] || slug] || "";
      return kk === "text" || kk === "image" || kk === "video" ? kk : "";
    };

    var daySeries = [];
    for (var d = 29; d >= 0; d--) {
      var day = new Date(now);
      day.setDate(day.getDate() - d);
      day.setHours(0, 0, 0, 0);
      var next = new Date(day);
      next.setDate(next.getDate() + 1);
      var recs =
        $app.findRecordsByFilter(
          "api_logs",
          "user={:u} && job_status='success' && created>={:a} && created<{:b}",
          "-created",
          1000,
          0,
          { u: uid, a: fmtDT(day), b: fmtDT(next) },
        ) || [];
      var cCost = 0;
      var cT = 0, cI = 0, cV = 0, cCT = 0, cCI = 0, cCV = 0;
      for (var r2 = 0; r2 < recs.length; r2++) {
        var c1v = Number(recs[r2].get("cost")) || 0;
        cCost += c1v;
        var kkl = __logKindC(String(recs[r2].get("model") || ""));
        if (kkl === "text") { cT++; cCT += c1v; }
        else if (kkl === "image") { cI++; cCI += c1v; }
        else if (kkl === "video") { cV++; cCV += c1v; }
      }
      daySeries.push({
        date: fmtDate(day),
        count: recs.length,
        cost: Math.round(cCost * 100) / 100,
        text_count: cT,
        image_count: cI,
        video_count: cV,
        text_cost: Math.round(cCT * 100) / 100,
        image_cost: Math.round(cCI * 100) / 100,
        video_cost: Math.round(cCV * 100) / 100,
      });
    }

    var rangeLogs =
      $app.findRecordsByFilter(
        "api_logs",
        "user={:u} && job_status='success' && created>={:t} && created<{:t2}",
        "-created",
        1000,
        0,
        { u: uid, t: fmtDT(rangeStart), t2: fmtDT(rangeEnd) },
      ) || [];

    var modelMap = {};
    for (var mi = 0; mi < rangeLogs.length; mi++) {
      var slug = String(rangeLogs[mi].get("model") || "");
      if (!modelMap[slug]) modelMap[slug] = { model: slug, count: 0, cost: 0 };
      modelMap[slug].count += 1;
      // 修复：cost 必须累加 rangeLogs 自身对应行（原误引 monthLogs 错位行）
      modelMap[slug].cost += Number(rangeLogs[mi].get("cost")) || 0;
    }
    var modelDist = [];
    for (var k in modelMap) {
      if (Object.prototype.hasOwnProperty.call(modelMap, k)) {
        modelMap[k].cost = Math.round(modelMap[k].cost * 100) / 100;
        modelDist.push(modelMap[k]);
      }
    }

    var recent =
      $app.findRecordsByFilter("api_logs", "user={:u}", "-created", 10, 0, { u: uid }) || [];
    var recentItems = [];
    for (var ri = 0; ri < recent.length; ri++) {
      var r = recent[ri];
      recentItems.push({
        id: r.id,
        created: r.get("created"),
        model: r.get("model"),
        key_prefix: r.get("key_prefix"),
        cost: Number(r.get("cost")) || 0,
        job_status: r.get("job_status"),
        result_url: r.get("result_url") || "",
        error_message: r.get("error_message") || "",
        prompt_preview: r.get("prompt_preview") || "",
      });
    }

    var monthDelta =
      prevCost > 0
        ? Math.round(((monthCost - prevCost) * 100) / prevCost)
        : monthCost > 0
          ? 100
          : 0;

    return e.json(200, {
      ok: true,
      range_days: rangeDays,
      balance: Math.round(balance * 100) / 100,
      today_calls: todayCalls,
      today_cost: Math.round(todayCost * 100) / 100,
      month_cost: Math.round(monthCost * 100) / 100,
      month_calls: monthCalls,
      month_delta_pct: monthDelta,
      daily_series: daySeries,
      model_distribution: modelDist,
      recent_logs: recentItems,
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { error: "stats_failed", message: m, fingerprint: fp(m) });
  }
});
