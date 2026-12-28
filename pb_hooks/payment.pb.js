// 读取 token 签名密钥（站点设置 > 环境变量；不再硬编码）
// ---------- onBootstrap: 确保 payment_requests 表存在 / 补齐字段 ----------
onBootstrap(function (e) {
  e.next();
  try {
    var pr = null;
    try {
      pr = $app.findCollectionByNameOrId("payment_requests");
    } catch (_) {
      pr = null;
    }
    if (!pr) {
      pr = new Collection({
        type: "base",
        name: "payment_requests",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "user", type: "text", required: true, max: 64 },
          { name: "amount", type: "number", required: true },
          { name: "method", type: "text", max: 16 },
          { name: "transaction_no", type: "text", max: 128 },
          { name: "screenshot_url", type: "url", max: 500 },
          { name: "contact", type: "text", max: 128 },
          { name: "remark", type: "text", max: 500 },
          {
            name: "job_status",
            type: "select",
            required: true,
            maxSelect: 1,
            values: ["pending", "approved", "rejected"],
          },
          { name: "reviewed_at", type: "date" },
          { name: "review_note", type: "text", max: 500 },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
        indexes: [
          "CREATE INDEX idx_pr_user ON payment_requests (user)",
          "CREATE INDEX idx_pr_status ON payment_requests (job_status)",
        ],
      });
      $app.save(pr);
    } else {
      // 幂等补齐老表缺失字段
      var changed = false;
      function hasField(name) {
        try {
          for (var i = 0; i < pr.fields.length; i++) {
            if (String(pr.fields[i].name) === name) return true;
          }
        } catch (_) {}
        return false;
      }
      function addField(def) {
        if (!hasField(def.name)) {
          try {
            pr.fields.add(new Field(def));
            changed = true;
          } catch (_) {}
        }
      }
      addField({ name: "contact", type: "text", max: 128 });
      addField({ name: "review_note", type: "text", max: 500 });
      if (changed) {
        try {
          $app.save(pr);
        } catch (_) {}
      }
    }
  } catch (err) {
    try {
      $app.logger().error("payment bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// 充值申请：用户扫码转账后提交凭证，管理员人工审核通过后加余额。
// 资金直接进入站长个人微信/支付宝，平台不经手资金，只负责记账与发余额。

// 公开：返回收款码配置（充值弹窗用，不需要登录）
routerAdd("GET", "/api/payment/config", (e) => {
  try {
    function readSetting(key) {
      try {
        var rec = $app.findFirstRecordByData("site_settings", "key", key);
        if (rec) return String(rec.get("value") == null ? "" : rec.get("value"));
      } catch (_) {}
      return "";
    }
    return e.json(200, {
      ok: true,
      methods: {
        wechat: {
          enabled: true,
          qr: "/pay/wechat.jpg",
          payee: readSetting("PAY_WECHAT_PAYEE") || "个人微信",
          label: "微信",
        },
        alipay: {
          enabled: true,
          qr: "/pay/alipay.png",
          payee: readSetting("PAY_ALIPAY_PAYEE") || "个人支付宝",
          label: "支付宝",
        },
      },
      notice:
        readSetting("PAY_NOTICE") ||
        "扫码付款后请把付款截图发给客服 DouyaAIGC，同时提交充值申请；备注请填写你的微信号或名字，管理员核对后到账。",
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { ok: false, error: m, message: m, fingerprint: m.slice(0, 80) });
  }
});

routerAdd("POST", "/api/payment/submit", (e) => {
  try {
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
    function fp(k) {
      var s = String(k || "");
      if (!s) return "";
      var h1 = 0x811c9dc5 >>> 0;
      for (var i = 0; i < s.length; i++) {
        h1 = (((h1 ^ s.charCodeAt(i)) >>> 0) * 16777619) >>> 0;
      }
      var x = (h1 >>> 0).toString(16);
      while (x.length < 8) x = "0" + x;
      return x;
    }
    var info = e.requestInfo();
    var h = info.headers || {};
    var userId = "";
    var bearer = String(
      h["x_douya_token"] ||
        h["x-douya-token"] ||
        h["X-Douya-Token"] ||
        h["authorization"] ||
        h["Authorization"] ||
        "",
    ).replace(/^Bearer\s+/i, "");
    var parts = bearer.split(".");
    if (parts.length === 4) {
      var uid0 = parts[0],
        exp0 = parseInt(parts[1], 10),
        sig0 = parts[2],
        nonce0 = parts[3];
      if (uid0 && exp0 && exp0 >= Math.floor(new Date().getTime() / 1000)) {
        var expected0 = String(
          $security.hs256(
            String(uid0) + "." + String(exp0) + "." + String(nonce0),
            __douyaTokSec(),
          ),
        );
        if (expected0 === String(sig0)) userId = String(uid0);
      }
    }
    if (!userId) {
      var key0 = String(h["x_rh_api_key"] || h["X-Rh-Api-Key"] || h["x-rh-api-key"] || "");
      if (key0) userId = fp(key0);
    }
    if (!userId) return e.json(401, { error: "login_required", message: "请先登录后再充值" });
    var body = info.body || {};
    var amount = Number(body.amount);
    var method = String(body.method || "wechat");
    var txno = String(body.transaction_no || "").trim();
    var screenshotUrl = String(body.screenshot_url || "").trim();
    var contact = String(body.contact || "").trim();
    var remark = String(body.remark || "").trim();
    if (!amount || amount <= 0)
      return e.json(400, { error: "invalid_amount", message: "请输入正确的充值金额" });
    if (amount > 5000)
      return e.json(400, { error: "amount_too_large", message: "单笔充值不能超过 5000 元" });
    if (method !== "wechat" && method !== "alipay")
      return e.json(400, { error: "invalid_method", message: "暂不支持该支付方式" });
    if (!contact && !remark)
      return e.json(400, { error: "contact_required", message: "请填写你的微信号或名字" });
    if (!screenshotUrl && !remark)
      return e.json(400, {
        error: "proof_required",
        message: "请把付款截图发给客服 DouyaAIGC，并在这里提交申请",
      });
    var col = $app.findCollectionByNameOrId("payment_requests");
    var rec = new Record(col);
    rec.set("user", userId);
    rec.set("amount", Math.round(amount * 100) / 100);
    rec.set("method", method);
    rec.set("transaction_no", txno);
    rec.set("screenshot_url", screenshotUrl);
    rec.set("contact", contact);
    rec.set("remark", remark);
    rec.set("job_status", "pending");
    $app.save(rec);
    return e.json(200, { ok: true, id: rec.id, status: "pending" });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { ok: false, error: m, message: m, fingerprint: m.slice(0, 80) });
  }
});

routerAdd("GET", "/api/payment/my", (e) => {
  try {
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
    function fp(k) {
      var s = String(k || "");
      if (!s) return "";
      var h1 = 0x811c9dc5 >>> 0;
      for (var i = 0; i < s.length; i++) {
        h1 = (((h1 ^ s.charCodeAt(i)) >>> 0) * 16777619) >>> 0;
      }
      var x = (h1 >>> 0).toString(16);
      while (x.length < 8) x = "0" + x;
      return x;
    }
    var info = e.requestInfo();
    var h = info.headers || {};
    var userId = "";
    var bearer = String(
      h["x_douya_token"] ||
        h["x-douya-token"] ||
        h["X-Douya-Token"] ||
        h["authorization"] ||
        h["Authorization"] ||
        "",
    ).replace(/^Bearer\s+/i, "");
    var parts = bearer.split(".");
    if (parts.length === 4) {
      var uid0 = parts[0],
        exp0 = parseInt(parts[1], 10),
        sig0 = parts[2],
        nonce0 = parts[3];
      if (uid0 && exp0 && exp0 >= Math.floor(new Date().getTime() / 1000)) {
        var expected0 = String(
          $security.hs256(
            String(uid0) + "." + String(exp0) + "." + String(nonce0),
            __douyaTokSec(),
          ),
        );
        if (expected0 === String(sig0)) userId = String(uid0);
      }
    }
    if (!userId) {
      var key0 = String(h["x_rh_api_key"] || h["X-Rh-Api-Key"] || h["x-rh-api-key"] || "");
      if (key0) userId = fp(key0);
    }
    if (!userId) return e.json(401, { error: "login_required" });
    var limit = Math.min(Number(info.query.limit || 20), 100);
    var page = Math.max(1, Number(info.query.page || 1));
    var records = $app.findRecordsByFilter("payment_requests", "user = {:u}", "-created", 500, 0, {
      u: userId,
    });
    var total = records.length;
    var start = Math.max(0, (page - 1) * limit);
    var items = [];
    for (var i = start; i < Math.min(records.length, start + limit); i++) {
      var r = records[i];
      items.push({
        id: r.id,
        amount: r.get("amount"),
        method: r.get("method"),
        transaction_no: r.get("transaction_no"),
        screenshot_url: r.get("screenshot_url"),
        contact: r.get("contact"),
        remark: r.get("remark"),
        status: r.get("job_status"),
        review_note: r.get("review_note"),
        created: r.get("created"),
      });
    }
    return e.json(200, { ok: true, items: items, page: page, perPage: limit, totalItems: total });
  } catch (err) {
    var m = String((err && err.message) || err);
    return e.json(500, { ok: false, error: m, message: m, fingerprint: m.slice(0, 80) });
  }
});

// 加余额与写流水由管理员审核接口 /api/admin/payments/review 在通过时直接处理
