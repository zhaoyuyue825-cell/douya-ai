/// <reference path="../pb_data/types.d.ts" />

// 读取 token 签名密钥（站点设置 > 环境变量；不再硬编码）
// pb_hooks/wallet.pb.js — 用户余额 / 充值 / 流水
// self-contained: helper 全部定义在顶层，Goja 全局可见。

// ---------- onBootstrap: 确保表存在 ----------
onBootstrap(function (e) {
  e.next();
  try {
    var pwu = null;
    try {
      pwu = $app.findCollectionByNameOrId("pocket_wallet_users");
    } catch (_) {
      pwu = null;
    }
    if (pwu) {
      try {
        var bf = pwu.fields.getByName("balance");
        if (bf) {
          try {
            bf.set("required", false);
          } catch (_) {}
          try {
            bf.required = false;
          } catch (_) {}
          $app.save(pwu);
        }
      } catch (_) {}
    }
    if (!pwu) {
      pwu = new Collection({
        type: "base",
        name: "pocket_wallet_users",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "user", type: "text", required: true, max: 64 },
          { name: "balance", type: "number", required: false },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
        indexes: ["CREATE UNIQUE INDEX idx_pwu_user ON pocket_wallet_users (user)"],
      });
      $app.save(pwu);
    }
    var tx = null;
    try {
      tx = $app.findCollectionByNameOrId("transactions");
    } catch (_) {
      tx = null;
    }
    if (!tx) {
      tx = new Collection({
        type: "base",
        name: "transactions",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "user", type: "text", required: true, max: 64 },
          { name: "type", type: "text", required: true, max: 16 },
          { name: "amount", type: "number", required: true },
          { name: "model_slug", type: "text", max: 64 },
          { name: "job_id", type: "text", max: 160 },
          { name: "result_url", type: "url" },
          { name: "remark", type: "text", max: 500 },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
        indexes: [
          "CREATE INDEX idx_tx_user ON transactions (user)",
          "CREATE INDEX idx_tx_created ON transactions (created)",
        ],
      });
      $app.save(tx);
    }
  } catch (err) {
    try {
      $app.logger().error("wallet bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// ---------- POST /api/wallet/charge ----------
routerAdd("POST", "/api/wallet/charge", function (e) {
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

  function douyaUserIdFromEvent(ev) {
    try {
      var info = ev.requestInfo();
      var hh = info.headers || info.header || {};
      var auth = String(
        hh["x_douya_token"] ||
          hh["x-douya-token"] ||
          hh["X-Douya-Token"] ||
          hh["authorization"] ||
          hh["Authorization"] ||
          "",
      ).replace(/^Bearer\s+/i, "");
      var parts = String(auth || "").split(".");
      if (parts.length !== 4) return "";
      var uid = parts[0],
        exp = parseInt(parts[1], 10),
        sig = parts[2],
        nonce = parts[3];
      var now = Math.floor(new Date().getTime() / 1000);
      if (!uid || !exp || exp < now) return "";
      var expected = String(
        $security.hs256(String(uid) + "." + String(exp) + "." + String(nonce), __douyaTokSec()),
      );
      if (expected !== String(sig)) return "";
      try {
        $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid);
      } catch (_) {
        return "";
      }
      return String(uid);
    } catch (_) {
      return "";
    }
  }
  function rhKeyFromEvent(ev) {
    try {
      var h = ev.requestInfo().headers || {};
      var k = h["x_rh_api_key"] || h["X-Rh-Api-Key"] || h["x-rh-api-key"] || "";
      return k ? String(k) : "";
    } catch (_) {
      return "";
    }
  }
  function keyFingerprintFn(k) {
    var s = String(k || "");
    if (!s) return "";
    var h1 = 0x811c9dc5 >>> 0,
      h2 = 0x1000193 >>> 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = (h1 ^ c) >>> 0;
      h1 = (h1 * 16777619) >>> 0;
      h2 = (h2 + c) >>> 0;
      h2 = (h2 * 2246822519) >>> 0;
    }
    function hex8(n) {
      var x = (n >>> 0).toString(16);
      while (x.length < 8) x = "0" + x;
      return x;
    }
    return hex8(h1) + hex8(h2);
  }
  function skUserIdFromEvent(ev) {
    try {
      var info = ev.requestInfo();
      var hh = info.headers || info.header || {};
      var authRaw =
        hh["x-api-key"] ||
        hh["X-Api-Key"] ||
        hh["x_api_key"] ||
        hh["authorization"] ||
        hh["Authorization"] ||
        "";
      var mm = String(authRaw).match(/^Bearer\s+(.+)$/i);
      var sk = (mm ? mm[1] : String(authRaw)).trim();
      if (/^sk_[A-Za-z0-9_-]{8,}$/.test(sk)) sk = "sk-" + sk.substring(3);
      if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(sk)) return "";
      var bytes = $security.sha256(sk);
      var kh = "";
      for (var i = 0; i < bytes.length; i++) {
        var v = bytes[i] & 0xff;
        var hx = v.toString(16);
        if (hx.length < 2) hx = "0" + hx;
        kh += hx;
      }
      var rec = null;
      try {
        var found =
          $app.findRecordsByFilter("api_keys", "key_hash={:kh}", "-created", 1, 0, { kh: kh }) ||
          [];
        if (found.length) rec = found[0];
      } catch (_) {}
      if (!rec) return "";
      if (String(rec.get("status")) !== "enabled") return "";
      return String(rec.get("user") || "");
    } catch (_) {
      return "";
    }
  }
  function currentUserId(ev) {
    var uid = douyaUserIdFromEvent(ev);
    if (uid) return uid;
    return skUserIdFromEvent(ev);
  }

  try {
    var userId = currentUserId(e);
    if (!userId) return e.json(401, { error: "login_required", message: "请先登录" });
    return e.json(410, { error: "charge_route_disabled", message: "请通过充值申请或在线支付充值" });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return e.json(500, {
      error: "wallet_charge_error",
      message: msg,
      fingerprint: msg.substring(0, 80),
    });
  }
});

// ---------- GET /api/wallet/summary ----------
routerAdd("GET", "/api/wallet/summary", function (e) {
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

  function douyaUserIdFromEvent(ev) {
    try {
      var info = ev.requestInfo();
      var hh = info.headers || info.header || {};
      var auth = String(
        hh["x_douya_token"] ||
          hh["x-douya-token"] ||
          hh["X-Douya-Token"] ||
          hh["authorization"] ||
          hh["Authorization"] ||
          "",
      ).replace(/^Bearer\s+/i, "");
      var parts = String(auth || "").split(".");
      if (parts.length !== 4) return "";
      var uid = parts[0],
        exp = parseInt(parts[1], 10),
        sig = parts[2],
        nonce = parts[3];
      var now = Math.floor(new Date().getTime() / 1000);
      if (!uid || !exp || exp < now) return "";
      var expected = String(
        $security.hs256(String(uid) + "." + String(exp) + "." + String(nonce), __douyaTokSec()),
      );
      if (expected !== String(sig)) return "";
      try {
        $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid);
      } catch (_) {
        return "";
      }
      return String(uid);
    } catch (_) {
      return "";
    }
  }
  function rhKeyFromEvent(ev) {
    try {
      var h = ev.requestInfo().headers || {};
      var k = h["x_rh_api_key"] || h["X-Rh-Api-Key"] || h["x-rh-api-key"] || "";
      return k ? String(k) : "";
    } catch (_) {
      return "";
    }
  }
  function keyFingerprintFn(k) {
    var s = String(k || "");
    if (!s) return "";
    var h1 = 0x811c9dc5 >>> 0,
      h2 = 0x1000193 >>> 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = (h1 ^ c) >>> 0;
      h1 = (h1 * 16777619) >>> 0;
      h2 = (h2 + c) >>> 0;
      h2 = (h2 * 2246822519) >>> 0;
    }
    function hex8(n) {
      var x = (n >>> 0).toString(16);
      while (x.length < 8) x = "0" + x;
      return x;
    }
    return hex8(h1) + hex8(h2);
  }
  function skUserIdFromEvent(ev) {
    try {
      var info = ev.requestInfo();
      var hh = info.headers || info.header || {};
      var authRaw =
        hh["x-api-key"] ||
        hh["X-Api-Key"] ||
        hh["x_api_key"] ||
        hh["authorization"] ||
        hh["Authorization"] ||
        "";
      var mm = String(authRaw).match(/^Bearer\s+(.+)$/i);
      var sk = (mm ? mm[1] : String(authRaw)).trim();
      if (/^sk_[A-Za-z0-9_-]{8,}$/.test(sk)) sk = "sk-" + sk.substring(3);
      if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(sk)) return "";
      var bytes = $security.sha256(sk);
      var kh = "";
      for (var i = 0; i < bytes.length; i++) {
        var v = bytes[i] & 0xff;
        var hx = v.toString(16);
        if (hx.length < 2) hx = "0" + hx;
        kh += hx;
      }
      var rec = null;
      try {
        var found =
          $app.findRecordsByFilter("api_keys", "key_hash={:kh}", "-created", 1, 0, { kh: kh }) ||
          [];
        if (found.length) rec = found[0];
      } catch (_) {}
      if (!rec) return "";
      if (String(rec.get("status")) !== "enabled") return "";
      return String(rec.get("user") || "");
    } catch (_) {
      return "";
    }
  }
  function currentUserId(ev) {
    var uid = douyaUserIdFromEvent(ev);
    if (uid) return uid;
    return skUserIdFromEvent(ev);
  }

  function ensureWalletUser(uid) {
    var col = $app.findCollectionByNameOrId("pocket_wallet_users");
    var rec = null;
    try {
      rec = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
    } catch (_) {
      rec = null;
    }
    if (!rec) {
      rec = new Record(col);
      rec.set("user", uid);
      rec.set("balance", 0);
      $app.save(rec);
    }
    return rec;
  }
  function writeTxn(d) {
    var col = $app.findCollectionByNameOrId("transactions");
    var r = new Record(col);
    r.set("user", String(d.user || ""));
    r.set("type", String(d.type || ""));
    r.set("amount", Number(d.amount) || 0);
    if (d.model_slug) r.set("model_slug", String(d.model_slug));
    if (d.job_id) r.set("job_id", String(d.job_id));
    if (d.result_url) r.set("result_url", String(d.result_url));
    if (d.remark) r.set("remark", String(d.remark));
    $app.save(r);
    return r;
  }
  function startOfMonth() {
    var d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  function sumAmount(uid, type, since) {
    var records = $app.findRecordsByFilter(
      "transactions",
      "user={:user} && type={:type}" + (since ? " && created>={:since}" : ""),
      "-created",
      1000,
      0,
      { user: uid, type: type, since: since },
    );
    var total = 0;
    for (var i = 0; i < records.length; i++) {
      total += Number(records[i].get("amount")) || 0;
    }
    return total;
  }
  function countConsume(uid, since) {
    var records = $app.findRecordsByFilter(
      "transactions",
      "user={:user} && type='consume' && created>={:since}",
      "-created",
      1000,
      0,
      { user: uid, since: since },
    );
    return records.length;
  }

  try {
    var userId = currentUserId(e);
    if (!userId) return e.json(401, { error: "login_required", message: "请先登录" });
    var userRec = ensureWalletUser(userId);
    var balance = Number(userRec.get("balance")) || 0;
    var totalCharge = sumAmount(userId, "charge", null);
    var grossConsume = sumAmount(userId, "consume", null);
    var totalRefund = sumAmount(userId, "refund", null);
    var totalConsume = Math.max(0, grossConsume - totalRefund);
    var monthStart = startOfMonth();
    var monthCharge = sumAmount(userId, "charge", monthStart);
    var monthGrossConsume = sumAmount(userId, "consume", monthStart);
    var monthRefund = sumAmount(userId, "refund", monthStart);
    var monthConsume = Math.max(0, monthGrossConsume - monthRefund);
    var monthCount = countConsume(userId, monthStart);
    return e.json(200, {
      ok: true,
      balance: Math.round(balance * 100) / 100,
      total_charge: Math.round(totalCharge * 100) / 100,
      gross_consume: Math.round(grossConsume * 100) / 100,
      refund_total: Math.round(totalRefund * 100) / 100,
      total_consume: Math.round(totalConsume * 100) / 100,
      month_charge: Math.round(monthCharge * 100) / 100,
      month_gross_consume: Math.round(monthGrossConsume * 100) / 100,
      month_refund: Math.round(monthRefund * 100) / 100,
      month_consume: Math.round(monthConsume * 100) / 100,
      month_count: monthCount,
      month_saved: 0,
    });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return e.json(500, {
      error: "wallet_summary_error",
      message: msg,
      fingerprint: msg.substring(0, 80),
    });
  }
});

// ---------- GET /api/wallet/transactions ----------
routerAdd("GET", "/api/wallet/transactions", function (e) {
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

  function douyaUserIdFromEvent(ev) {
    try {
      var info = ev.requestInfo();
      var hh = info.headers || info.header || {};
      var auth = String(
        hh["x_douya_token"] ||
          hh["x-douya-token"] ||
          hh["X-Douya-Token"] ||
          hh["authorization"] ||
          hh["Authorization"] ||
          "",
      ).replace(/^Bearer\s+/i, "");
      var parts = String(auth || "").split(".");
      if (parts.length !== 4) return "";
      var uid = parts[0],
        exp = parseInt(parts[1], 10),
        sig = parts[2],
        nonce = parts[3];
      var now = Math.floor(new Date().getTime() / 1000);
      if (!uid || !exp || exp < now) return "";
      var expected = String(
        $security.hs256(String(uid) + "." + String(exp) + "." + String(nonce), __douyaTokSec()),
      );
      if (expected !== String(sig)) return "";
      try {
        $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid);
      } catch (_) {
        return "";
      }
      return String(uid);
    } catch (_) {
      return "";
    }
  }
  function rhKeyFromEvent(ev) {
    try {
      var h = ev.requestInfo().headers || {};
      var k = h["x_rh_api_key"] || h["X-Rh-Api-Key"] || h["x-rh-api-key"] || "";
      return k ? String(k) : "";
    } catch (_) {
      return "";
    }
  }
  function keyFingerprintFn(k) {
    var s = String(k || "");
    if (!s) return "";
    var h1 = 0x811c9dc5 >>> 0,
      h2 = 0x1000193 >>> 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = (h1 ^ c) >>> 0;
      h1 = (h1 * 16777619) >>> 0;
      h2 = (h2 + c) >>> 0;
      h2 = (h2 * 2246822519) >>> 0;
    }
    function hex8(n) {
      var x = (n >>> 0).toString(16);
      while (x.length < 8) x = "0" + x;
      return x;
    }
    return hex8(h1) + hex8(h2);
  }
  function skUserIdFromEvent(ev) {
    try {
      var info = ev.requestInfo();
      var hh = info.headers || info.header || {};
      var authRaw =
        hh["x-api-key"] ||
        hh["X-Api-Key"] ||
        hh["x_api_key"] ||
        hh["authorization"] ||
        hh["Authorization"] ||
        "";
      var mm = String(authRaw).match(/^Bearer\s+(.+)$/i);
      var sk = (mm ? mm[1] : String(authRaw)).trim();
      if (/^sk_[A-Za-z0-9_-]{8,}$/.test(sk)) sk = "sk-" + sk.substring(3);
      if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(sk)) return "";
      var bytes = $security.sha256(sk);
      var kh = "";
      for (var i = 0; i < bytes.length; i++) {
        var v = bytes[i] & 0xff;
        var hx = v.toString(16);
        if (hx.length < 2) hx = "0" + hx;
        kh += hx;
      }
      var rec = null;
      try {
        var found =
          $app.findRecordsByFilter("api_keys", "key_hash={:kh}", "-created", 1, 0, { kh: kh }) ||
          [];
        if (found.length) rec = found[0];
      } catch (_) {}
      if (!rec) return "";
      if (String(rec.get("status")) !== "enabled") return "";
      return String(rec.get("user") || "");
    } catch (_) {
      return "";
    }
  }
  function currentUserId(ev) {
    var uid = douyaUserIdFromEvent(ev);
    if (uid) return uid;
    return skUserIdFromEvent(ev);
  }

  try {
    var userId = currentUserId(e);
    if (!userId) return e.json(401, { error: "login_required", message: "请先登录" });
    var q = e.requestInfo().query || {};
    var page = Math.max(1, parseInt(String(q.page || "1"), 10) || 1);
    var perPage = Math.min(
      100,
      Math.max(1, parseInt(String(q.perPage || q.per_page || "20"), 10) || 20),
    );
    var records = $app.findRecordsByFilter(
      "transactions",
      "user={:u}",
      "-created",
      perPage,
      (page - 1) * perPage,
      { u: userId },
    );
    var totalRecords = $app.findRecordsByFilter("transactions", "user={:u}", "-created", 0, 0, {
      u: userId,
    });
    var items = [];
    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      items.push({
        id: r.id,
        type: String(r.get("type") || ""),
        amount: Number(r.get("amount")) || 0,
        model_slug: String(r.get("model_slug") || ""),
        job_id: String(r.get("job_id") || ""),
        result_url: String(r.get("result_url") || ""),
        remark: String(r.get("remark") || ""),
        created: r.get("created"),
      });
    }
    return e.json(200, {
      ok: true,
      items: items,
      page: page,
      perPage: perPage,
      total: totalRecords.length,
    });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return e.json(500, {
      error: "wallet_tx_error",
      message: msg,
      fingerprint: msg.substring(0, 80),
    });
  }
});

// ---------- GET /api/wallet/models-stats ----------
routerAdd("GET", "/api/wallet/models-stats", function (e) {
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

  function douyaUserIdFromEvent(ev) {
    try {
      var info = ev.requestInfo();
      var hh = info.headers || info.header || {};
      var auth = String(
        hh["x_douya_token"] ||
          hh["x-douya-token"] ||
          hh["X-Douya-Token"] ||
          hh["authorization"] ||
          hh["Authorization"] ||
          "",
      ).replace(/^Bearer\s+/i, "");
      var parts = String(auth || "").split(".");
      if (parts.length !== 4) return "";
      var uid = parts[0],
        exp = parseInt(parts[1], 10),
        sig = parts[2],
        nonce = parts[3];
      var now = Math.floor(new Date().getTime() / 1000);
      if (!uid || !exp || exp < now) return "";
      var expected = String(
        $security.hs256(String(uid) + "." + String(exp) + "." + String(nonce), __douyaTokSec()),
      );
      if (expected !== String(sig)) return "";
      try {
        $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid);
      } catch (_) {
        return "";
      }
      return String(uid);
    } catch (_) {
      return "";
    }
  }
  function rhKeyFromEvent(ev) {
    try {
      var h = ev.requestInfo().headers || {};
      var k = h["x_rh_api_key"] || h["X-Rh-Api-Key"] || h["x-rh-api-key"] || "";
      return k ? String(k) : "";
    } catch (_) {
      return "";
    }
  }
  function keyFingerprintFn(k) {
    var s = String(k || "");
    if (!s) return "";
    var h1 = 0x811c9dc5 >>> 0,
      h2 = 0x1000193 >>> 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = (h1 ^ c) >>> 0;
      h1 = (h1 * 16777619) >>> 0;
      h2 = (h2 + c) >>> 0;
      h2 = (h2 * 2246822519) >>> 0;
    }
    function hex8(n) {
      var x = (n >>> 0).toString(16);
      while (x.length < 8) x = "0" + x;
      return x;
    }
    return hex8(h1) + hex8(h2);
  }
  function skUserIdFromEvent(ev) {
    try {
      var info = ev.requestInfo();
      var hh = info.headers || info.header || {};
      var authRaw =
        hh["x-api-key"] ||
        hh["X-Api-Key"] ||
        hh["x_api_key"] ||
        hh["authorization"] ||
        hh["Authorization"] ||
        "";
      var mm = String(authRaw).match(/^Bearer\s+(.+)$/i);
      var sk = (mm ? mm[1] : String(authRaw)).trim();
      if (/^sk_[A-Za-z0-9_-]{8,}$/.test(sk)) sk = "sk-" + sk.substring(3);
      if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(sk)) return "";
      var bytes = $security.sha256(sk);
      var kh = "";
      for (var i = 0; i < bytes.length; i++) {
        var v = bytes[i] & 0xff;
        var hx = v.toString(16);
        if (hx.length < 2) hx = "0" + hx;
        kh += hx;
      }
      var rec = null;
      try {
        var found =
          $app.findRecordsByFilter("api_keys", "key_hash={:kh}", "-created", 1, 0, { kh: kh }) ||
          [];
        if (found.length) rec = found[0];
      } catch (_) {}
      if (!rec) return "";
      if (String(rec.get("status")) !== "enabled") return "";
      return String(rec.get("user") || "");
    } catch (_) {
      return "";
    }
  }
  function currentUserId(ev) {
    var uid = douyaUserIdFromEvent(ev);
    if (uid) return uid;
    return skUserIdFromEvent(ev);
  }

  try {
    var userId = currentUserId(e);
    if (!userId) return e.json(401, { error: "login_required", message: "请先登录" });
    var records = $app.findRecordsByFilter(
      "transactions",
      "user={:u} && type='consume'",
      "-created",
      1000,
      0,
      { u: userId },
    );
    var agg = {};
    for (var i = 0; i < records.length; i++) {
      var slug = String(records[i].get("model_slug") || "unknown");
      if (!agg[slug]) agg[slug] = { slug: slug, count: 0, cost: 0 };
      agg[slug].count += 1;
      agg[slug].cost += Number(records[i].get("amount")) || 0;
    }
    var list = [];
    for (var k in agg) {
      agg[k].cost = Math.round(agg[k].cost * 100) / 100;
      list.push(agg[k]);
    }
    list.sort(function (a, b) {
      return b.cost - a.cost;
    });
    return e.json(200, { ok: true, items: list.slice(0, 20) });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return e.json(500, {
      error: "wallet_models_stats_error",
      message: msg,
      fingerprint: msg.substring(0, 80),
    });
  }
});

// ---------- POST /api/wallet/quote ----------
routerAdd("POST", "/api/wallet/quote", function (e) {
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

  function douyaUserIdFromEvent(ev) {
    try {
      var info = ev.requestInfo();
      var hh = info.headers || info.header || {};
      var auth = String(
        hh["x_douya_token"] ||
          hh["x-douya-token"] ||
          hh["X-Douya-Token"] ||
          hh["authorization"] ||
          hh["Authorization"] ||
          "",
      ).replace(/^Bearer\s+/i, "");
      var parts = String(auth || "").split(".");
      if (parts.length !== 4) return "";
      var uid = parts[0],
        exp = parseInt(parts[1], 10),
        sig = parts[2],
        nonce = parts[3];
      var now = Math.floor(new Date().getTime() / 1000);
      if (!uid || !exp || exp < now) return "";
      var expected = String(
        $security.hs256(String(uid) + "." + String(exp) + "." + String(nonce), __douyaTokSec()),
      );
      if (expected !== String(sig)) return "";
      try {
        $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid);
      } catch (_) {
        return "";
      }
      return String(uid);
    } catch (_) {
      return "";
    }
  }
  function rhKeyFromEvent(ev) {
    try {
      var h = ev.requestInfo().headers || {};
      var k = h["x_rh_api_key"] || h["X-Rh-Api-Key"] || h["x-rh-api-key"] || "";
      return k ? String(k) : "";
    } catch (_) {
      return "";
    }
  }
  function keyFingerprintFn(k) {
    var s = String(k || "");
    if (!s) return "";
    var h1 = 0x811c9dc5 >>> 0,
      h2 = 0x1000193 >>> 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = (h1 ^ c) >>> 0;
      h1 = (h1 * 16777619) >>> 0;
      h2 = (h2 + c) >>> 0;
      h2 = (h2 * 2246822519) >>> 0;
    }
    function hex8(n) {
      var x = (n >>> 0).toString(16);
      while (x.length < 8) x = "0" + x;
      return x;
    }
    return hex8(h1) + hex8(h2);
  }
  function skUserIdFromEvent(ev) {
    try {
      var info = ev.requestInfo();
      var hh = info.headers || info.header || {};
      var authRaw =
        hh["x-api-key"] ||
        hh["X-Api-Key"] ||
        hh["x_api_key"] ||
        hh["authorization"] ||
        hh["Authorization"] ||
        "";
      var mm = String(authRaw).match(/^Bearer\s+(.+)$/i);
      var sk = (mm ? mm[1] : String(authRaw)).trim();
      if (/^sk_[A-Za-z0-9_-]{8,}$/.test(sk)) sk = "sk-" + sk.substring(3);
      if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(sk)) return "";
      var bytes = $security.sha256(sk);
      var kh = "";
      for (var i = 0; i < bytes.length; i++) {
        var v = bytes[i] & 0xff;
        var hx = v.toString(16);
        if (hx.length < 2) hx = "0" + hx;
        kh += hx;
      }
      var rec = null;
      try {
        var found =
          $app.findRecordsByFilter("api_keys", "key_hash={:kh}", "-created", 1, 0, { kh: kh }) ||
          [];
        if (found.length) rec = found[0];
      } catch (_) {}
      if (!rec) return "";
      if (String(rec.get("status")) !== "enabled") return "";
      return String(rec.get("user") || "");
    } catch (_) {
      return "";
    }
  }
  function currentUserId(ev) {
    var uid = douyaUserIdFromEvent(ev);
    if (uid) return uid;
    return skUserIdFromEvent(ev);
  }

  try {
    var userId = currentUserId(e);
    if (!userId) return e.json(401, { error: "login_required", message: "请先登录" });
    var body = e.requestInfo().body || {};
    var slug = String(body.model || body.model_slug || "");
    var price = 0.16;
    if (slug.indexOf("video") >= 0) price = 0.5;
    return e.json(200, { ok: true, price: price, model: slug });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return e.json(500, {
      error: "wallet_quote_error",
      message: msg,
      fingerprint: msg.substring(0, 80),
    });
  }
});
