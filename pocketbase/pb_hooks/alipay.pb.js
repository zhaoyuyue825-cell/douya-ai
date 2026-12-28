/// <reference path="../pb_data/types.d.ts" />

// 读取 token 签名密钥（站点设置 > 环境变量；不再硬编码）
// 支付宝当面付自动到账：create / query / notify 三个路由

// ---------- onBootstrap: 确保支付订单表存在 ----------
onBootstrap(function (e) {
  e.next();
  try {
    var col = null;
    try {
      col = $app.findCollectionByNameOrId("alipay_orders");
    } catch (_) {
      col = null;
    }
    if (!col) {
      col = new Collection({
        type: "base",
        name: "alipay_orders",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "user", type: "text", required: true, max: 64 },
          { name: "out_trade_no", type: "text", required: true, max: 64 },
          { name: "amount", type: "number", required: true },
          { name: "subject", type: "text", max: 128 },
          { name: "qr_code", type: "text", max: 512 },
          { name: "trade_no", type: "text", max: 64 },
          { name: "status", type: "text", max: 16, required: true }, // pending / paid / failed / closed
          { name: "paid_at", type: "date" },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
        indexes: [
          "CREATE UNIQUE INDEX idx_alipay_out_trade_no ON alipay_orders (out_trade_no)",
          "CREATE INDEX idx_alipay_user ON alipay_orders (user)",
          "CREATE INDEX idx_alipay_status ON alipay_orders (status)",
        ],
      });
      $app.save(col);
    }
  } catch (err) {
    try {
      $app.logger().error("alipay bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// ---------- POST /api/payment/alipay-create ----------
routerAdd("POST", "/api/payment/alipay-create", function (e) {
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

  try {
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
    function genOutTradeNo(uid) {
      var cs = "0123456789";
      var r = "";
      for (var i = 0; i < 12; i++) r += cs.charAt(Math.floor(Math.random() * cs.length));
      var d = new Date();
      var ymd =
        d.getFullYear() + ("0" + (d.getMonth() + 1)).slice(-2) + ("0" + d.getDate()).slice(-2);
      return "DY" + ymd + r + uid.substring(0, 4);
    }
    function httpPostJson(url, bodyObj) {
      var payload = JSON.stringify(bodyObj);
      var bytes = $http.send({
        url: url,
        method: "POST",
        body: payload,
        headers: { "Content-Type": "application/json" },
        timeout: 15,
      });
      var txt = "";
      try {
        txt = String(bytes.raw || bytes || "");
      } catch (_) {
        txt = String(bytes);
      }
      try {
        return { ok: true, data: JSON.parse(txt) };
      } catch (_) {
        return { ok: false, raw: txt };
      }
    }
    function httpGet(url) {
      var bytes = $http.send({ url: url, method: "GET", timeout: 10 });
      var txt = "";
      try {
        txt = String(bytes.raw || bytes || "");
      } catch (_) {
        txt = String(bytes);
      }
      try {
        return { ok: true, data: JSON.parse(txt) };
      } catch (_) {
        return { ok: false, raw: txt };
      }
    }
    function creditBalance(uid, amount, outTradeNo, tradeNo) {
      var wcol = $app.findCollectionByNameOrId("pocket_wallet_users");
      var w = null;
      try {
        w = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
      } catch (_) {
        w = null;
      }
      if (!w) {
        w = new Record(wcol);
        w.set("user", uid);
        w.set("balance", 0);
        $app.save(w);
      }
      var cur = Number(w.get("balance")) || 0;
      w.set("balance", Math.round((cur + amount) * 100) / 100);
      $app.save(w);
      var tcol = $app.findCollectionByNameOrId("transactions");
      var t = new Record(tcol);
      t.set("user", uid);
      t.set("type", "charge");
      t.set("amount", amount);
      t.set("remark", "支付宝充值 #" + outTradeNo + (tradeNo ? " / " + tradeNo : ""));
      $app.save(t);
    }

    var uid = douyaUserIdFromEvent(e);
    if (!uid) return e.json(401, { error: "login_required" });
    var body = e.requestInfo().body || {};
    var amount = Number(body.amount);
    if (isNaN(amount) || amount < 0.01 || amount > 10000)
      return e.json(400, { error: "invalid_amount" });
    amount = Math.round(amount * 100) / 100;
    var outTradeNo = genOutTradeNo(uid);
    var subject = "豆芽AI充值 ¥" + amount.toFixed(2);

    // 建订单（pending）
    var ocol = $app.findCollectionByNameOrId("alipay_orders");
    var order = new Record(ocol);
    order.set("user", uid);
    order.set("out_trade_no", outTradeNo);
    order.set("amount", amount);
    order.set("subject", subject);
    order.set("status", "pending");
    $app.save(order);

    var r = httpPostJson("http://127.0.0.1:9001/create", {
      out_trade_no: outTradeNo,
      total_amount: amount.toFixed(2),
      subject: subject,
    });
    if (!r.ok || !r.data.ok) {
      order.set("status", "failed");
      $app.save(order);
      return e.json(500, {
        error: "alipay_create_failed",
        message: (r.data && r.data.error) || r.raw,
      });
    }
    order.set("qr_code", String(r.data.qr_code || ""));
    $app.save(order);
    return e.json(200, {
      ok: true,
      out_trade_no: outTradeNo,
      qr_code: r.data.qr_code,
      amount: amount,
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, {
      error: "alipay_create_error",
      message: m,
      fingerprint: m.substring(0, 80),
    });
  }
});

// ---------- GET /api/payment/alipay-query?out_trade_no=xxx ----------
routerAdd("GET", "/api/payment/alipay-query", function (e) {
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

  try {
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
    function genOutTradeNo(uid) {
      var cs = "0123456789";
      var r = "";
      for (var i = 0; i < 12; i++) r += cs.charAt(Math.floor(Math.random() * cs.length));
      var d = new Date();
      var ymd =
        d.getFullYear() + ("0" + (d.getMonth() + 1)).slice(-2) + ("0" + d.getDate()).slice(-2);
      return "DY" + ymd + r + uid.substring(0, 4);
    }
    function httpPostJson(url, bodyObj) {
      var payload = JSON.stringify(bodyObj);
      var bytes = $http.send({
        url: url,
        method: "POST",
        body: payload,
        headers: { "Content-Type": "application/json" },
        timeout: 15,
      });
      var txt = "";
      try {
        txt = String(bytes.raw || bytes || "");
      } catch (_) {
        txt = String(bytes);
      }
      try {
        return { ok: true, data: JSON.parse(txt) };
      } catch (_) {
        return { ok: false, raw: txt };
      }
    }
    function httpGet(url) {
      var bytes = $http.send({ url: url, method: "GET", timeout: 10 });
      var txt = "";
      try {
        txt = String(bytes.raw || bytes || "");
      } catch (_) {
        txt = String(bytes);
      }
      try {
        return { ok: true, data: JSON.parse(txt) };
      } catch (_) {
        return { ok: false, raw: txt };
      }
    }
    function creditBalance(uid, amount, outTradeNo, tradeNo) {
      var wcol = $app.findCollectionByNameOrId("pocket_wallet_users");
      var w = null;
      try {
        w = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
      } catch (_) {
        w = null;
      }
      if (!w) {
        w = new Record(wcol);
        w.set("user", uid);
        w.set("balance", 0);
        $app.save(w);
      }
      var cur = Number(w.get("balance")) || 0;
      w.set("balance", Math.round((cur + amount) * 100) / 100);
      $app.save(w);
      var tcol = $app.findCollectionByNameOrId("transactions");
      var t = new Record(tcol);
      t.set("user", uid);
      t.set("type", "charge");
      t.set("amount", amount);
      t.set("remark", "支付宝充值 #" + outTradeNo + (tradeNo ? " / " + tradeNo : ""));
      $app.save(t);
    }

    var uid = douyaUserIdFromEvent(e);
    if (!uid) return e.json(401, { error: "login_required" });
    var q = e.requestInfo().query || {};
    var outTradeNo = String(q.out_trade_no || "");
    if (!outTradeNo) return e.json(400, { error: "missing_out_trade_no" });
    var order = null;
    try {
      order = $app.findFirstRecordByData("alipay_orders", "out_trade_no", outTradeNo);
    } catch (_) {}
    if (!order) return e.json(404, { error: "order_not_found" });
    if (String(order.get("user")) !== uid) return e.json(403, { error: "forbidden" });
    var curStatus = String(order.get("status") || "pending");
    // 已经是 paid 直接返回
    if (curStatus === "paid") {
      return e.json(200, { ok: true, status: "paid", amount: Number(order.get("amount")) || 0 });
    }
    // 否则去支付宝查
    var r = httpGet("http://127.0.0.1:9001/query?out_trade_no=" + encodeURIComponent(outTradeNo));
    var tradeStatus = "";
    if (r.ok && r.data.ok) tradeStatus = String(r.data.trade_status || "");
    if (tradeStatus === "TRADE_SUCCESS" || tradeStatus === "TRADE_FINISHED") {
      order.set("status", "paid");
      order.set("paid_at", new Date().toISOString());
      if (r.data && r.data.trade_no) order.set("trade_no", String(r.data.trade_no));
      $app.save(order);
      // 加余额（幂等：重复加有 status=paid 保护，但再加一层 try/catch）
      try {
        creditBalance(
          uid,
          Number(order.get("amount")) || 0,
          outTradeNo,
          String(order.get("trade_no") || ""),
        );
      } catch (_) {}
      return e.json(200, { ok: true, status: "paid", amount: Number(order.get("amount")) || 0 });
    }
    return e.json(200, { ok: true, status: curStatus, trade_status: tradeStatus });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, {
      error: "alipay_query_error",
      message: m,
      fingerprint: m.substring(0, 80),
    });
  }
});

// ---------- POST /api/payment/alipay-notify（支付宝异步通知）----------
// 支付宝服务器 POST form 数据，我们把原始 body 转发给 9001 验签。
// 验签通过后立即加余额并返回 "success"（支付宝要求）。
routerAdd("POST", "/api/payment/alipay-notify", function (e) {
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

  try {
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
    function genOutTradeNo(uid) {
      var cs = "0123456789";
      var r = "";
      for (var i = 0; i < 12; i++) r += cs.charAt(Math.floor(Math.random() * cs.length));
      var d = new Date();
      var ymd =
        d.getFullYear() + ("0" + (d.getMonth() + 1)).slice(-2) + ("0" + d.getDate()).slice(-2);
      return "DY" + ymd + r + uid.substring(0, 4);
    }
    function httpPostJson(url, bodyObj) {
      var payload = JSON.stringify(bodyObj);
      var bytes = $http.send({
        url: url,
        method: "POST",
        body: payload,
        headers: { "Content-Type": "application/json" },
        timeout: 15,
      });
      var txt = "";
      try {
        txt = String(bytes.raw || bytes || "");
      } catch (_) {
        txt = String(bytes);
      }
      try {
        return { ok: true, data: JSON.parse(txt) };
      } catch (_) {
        return { ok: false, raw: txt };
      }
    }
    function httpGet(url) {
      var bytes = $http.send({ url: url, method: "GET", timeout: 10 });
      var txt = "";
      try {
        txt = String(bytes.raw || bytes || "");
      } catch (_) {
        txt = String(bytes);
      }
      try {
        return { ok: true, data: JSON.parse(txt) };
      } catch (_) {
        return { ok: false, raw: txt };
      }
    }
    function creditBalance(uid, amount, outTradeNo, tradeNo) {
      var wcol = $app.findCollectionByNameOrId("pocket_wallet_users");
      var w = null;
      try {
        w = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
      } catch (_) {
        w = null;
      }
      if (!w) {
        w = new Record(wcol);
        w.set("user", uid);
        w.set("balance", 0);
        $app.save(w);
      }
      var cur = Number(w.get("balance")) || 0;
      w.set("balance", Math.round((cur + amount) * 100) / 100);
      $app.save(w);
      var tcol = $app.findCollectionByNameOrId("transactions");
      var t = new Record(tcol);
      t.set("user", uid);
      t.set("type", "charge");
      t.set("amount", amount);
      t.set("remark", "支付宝充值 #" + outTradeNo + (tradeNo ? " / " + tradeNo : ""));
      $app.save(t);
    }

    // 读取原始 form body
    var rawBody = "";
    try {
      rawBody = String(e.requestInfo().body || "");
    } catch (_) {}
    // body 在 Goja 里可能已经被解析成 object，重新拼回 urlencoded 形式
    if (typeof e.requestInfo().body === "object" && e.requestInfo().body !== null) {
      var parts = [];
      var b = e.requestInfo().body;
      for (var k in b) {
        parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(b[k])));
      }
      rawBody = parts.join("&");
    }
    // 直接把 form 透传给 9001 验签
    var bytes = $http.send({
      url: "http://127.0.0.1:9001/notify",
      method: "POST",
      body: rawBody,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      timeout: 10,
    });
    var txt = "";
    try {
      txt = String(bytes.raw || bytes || "");
    } catch (_) {
      txt = String(bytes);
    }
    var resp = null;
    try {
      resp = JSON.parse(txt);
    } catch (_) {
      resp = null;
    }
    if (!resp || !resp.ok || !resp.verified || resp.trade_status !== "TRADE_SUCCESS") {
      e.write("fail");
      return;
    }
    var outTradeNo = String(resp.out_trade_no || "");
    var amount = Number(resp.total_amount) || 0;
    var tradeNo = String(resp.trade_no || "");
    var order = null;
    try {
      order = $app.findFirstRecordByData("alipay_orders", "out_trade_no", outTradeNo);
    } catch (_) {}
    if (order && String(order.get("status")) !== "paid") {
      var uid = String(order.get("user") || "");
      order.set("status", "paid");
      order.set("paid_at", new Date().toISOString());
      order.set("trade_no", tradeNo);
      $app.save(order);
      try {
        creditBalance(uid, amount, outTradeNo, tradeNo);
      } catch (_) {}
    }
    e.write("success");
  } catch (err) {
    try {
      $app.logger().error("alipay notify: " + String((err && err.message) || err));
    } catch (_) {}
    e.write("fail");
  }
});
