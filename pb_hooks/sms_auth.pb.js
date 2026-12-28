/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/sms_auth.pb.js — 手机号+短信验证码登录（首次验证自动注册）
// 上游：腾讯云短信 SMS API v3（TC3-HMAC-SHA256，$security.sha256/hs256 已实测可用）。
// 配置项在 site_settings（group=短信登录）：SMS_ENABLED / SMS_SECRET_ID / SMS_SECRET_KEY /
//   SMS_SDK_APP_ID / SMS_SIGN_NAME / SMS_TEMPLATE_ID / SMS_PHONE_DAILY_LIMIT / SMS_IP_DAILY_LIMIT。
// 每个 router 回调自包含（Goja 不能跨回调引用顶层 helper）。

onBootstrap(function (e) {
  e.next();
  function ensureCol(name, fields, indexes) {
    try {
      $app.findCollectionByNameOrId(name);
    } catch (_) {
      try {
        var col = new Collection({
          type: "base",
          name: name,
          listRule: null,
          viewRule: null,
          createRule: null,
          updateRule: null,
          deleteRule: null,
          fields: fields,
          indexes: indexes || [],
        });
        $app.save(col);
      } catch (err) {
        try {
          $app.logger().error("sms_auth bootstrap(" + name + "): " + String((err && err.message) || err));
        } catch (_) {}
      }
    }
  }
  ensureCol("sms_codes", [
    { name: "phone", type: "text", required: true, max: 20 },
    { name: "code_hash", type: "text", required: true, max: 80 },
    { name: "salt", type: "text", required: true, max: 40 },
    { name: "scene", type: "text", required: true, max: 10 },
    { name: "expires", type: "number", required: false },
    { name: "attempts", type: "number", required: false },
    { name: "used", type: "bool", required: false },
    { name: "created", type: "autodate", onCreate: true },
    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
  ], ["CREATE INDEX idx_sms_codes_phone ON sms_codes (phone)"]);
  ensureCol("sms_captcha", [
    { name: "token", type: "text", required: true, max: 64 },
    { name: "answer", type: "text", required: true, max: 10 },
    { name: "used", type: "bool", required: false },
    { name: "created", type: "autodate", onCreate: true },
  ], []);
  ensureCol("sms_sends", [
    { name: "phone", type: "text", required: true, max: 20 },
    { name: "ip", type: "text", max: 64 },
    { name: "ok", type: "bool", required: false },
    { name: "err", type: "text", max: 300 },
    { name: "created", type: "autodate", onCreate: true },
  ], ["CREATE INDEX idx_sms_sends_phone ON sms_sends (phone)"]);

  // douya_users 补 phone 字段（元数据 + 物理列双保险，与 created/updated 迁移同款做法）
  try {
    var ucol = $app.findCollectionByNameOrId("douya_users");
    if (ucol) {
      var __fldJson = "";
      try { __fldJson = String(JSON.stringify(ucol.fields)); } catch (_j) { __fldJson = ""; }
      var __hasFld = function (n) {
        if (!__fldJson) return true;
        return __fldJson.indexOf('"name":"' + n + '"') >= 0;
      };
      var __sql = function (s) {
        try { $app.db().newQuery(s).execute(); return true; } catch (_) { return false; }
      };
      if (!__hasFld("phone")) {
        try {
          ucol.fields.add(new Field({ name: "phone", type: "text", required: false, max: 20 }));
        } catch (_) {}
      }
      __sql("ALTER TABLE douya_users ADD COLUMN phone TEXT");
      __sql("CREATE INDEX idx_douya_phone ON douya_users (phone)");
      if (!__hasFld("phone")) {
        try { $app.save(ucol); } catch (_) {}
      }
    }
  } catch (err) {
    try {
      $app.logger().error("sms_auth phone-field migrate: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// GET /api/auth/sms/status — 短信登录是否可用（前端据此决定是否显示验证码页签）
routerAdd("GET", "/api/auth/sms/status", function (c) {
  try {
    function g(k) {
      try {
        var r = $app.findFirstRecordByData("site_settings", "key", k);
        if (r) {
          var v = String(r.get("value") || "");
          if (v) return v;
        }
      } catch (_) {}
      try {
        var ev = $os.getenv(k);
        if (ev) return String(ev);
      } catch (_) {}
      return "";
    }
    var enabled =
      g("SMS_ENABLED") === "1" &&
      !!g("SMS_SECRET_ID") &&
      !!g("SMS_SECRET_KEY") &&
      !!g("SMS_SDK_APP_ID") &&
      !!g("SMS_SIGN_NAME") &&
      !!g("SMS_TEMPLATE_ID");
    c.json(200, { ok: true, enabled: enabled });
  } catch (err) {
    var m = String((err && err.message) || err);
    c.json(500, { ok: false, error: m, message: m, fingerprint: m.slice(0, 80) });
  }
});

// GET /api/auth/sms/captcha — 图形人机验证码（发送短信的前置防刷门槛）
routerAdd("GET", "/api/auth/sms/captcha", function (c) {
  try {
    var chars = "2345678abcdefghjkmnpqrstuvwxyz";
    var ans = "";
    for (var i = 0; i < 4; i++) {
      ans += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    var token = String($security.randomString(28));
    var pal = ["#2563eb", "#0f766e", "#b45309", "#7c3aed", "#dc2626", "#0369a1"];
    var parts = ['<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40" viewBox="0 0 120 40">'];
    parts.push('<rect width="120" height="40" rx="6" fill="none"/>');
    for (var l = 0; l < 3; l++) {
      parts.push(
        '<line x1="' + Math.floor(Math.random() * 40) + '" y1="' + Math.floor(Math.random() * 40) +
          '" x2="' + (80 + Math.floor(Math.random() * 40)) + '" y2="' + Math.floor(Math.random() * 40) +
          '" stroke="' + pal[Math.floor(Math.random() * pal.length)] + '" stroke-width="1" opacity="0.35"/>',
      );
    }
    for (var d = 0; d < 24; d++) {
      parts.push('<circle cx="' + Math.floor(Math.random() * 120) + '" cy="' + Math.floor(Math.random() * 40) + '" r="1" fill="' + pal[Math.floor(Math.random() * pal.length)] + '" opacity="0.4"/>');
    }
    for (var ch = 0; ch < 4; ch++) {
      var rot = Math.floor(Math.random() * 40) - 20;
      parts.push(
        '<text x="' + (14 + ch * 27) + '" y="' + (26 + Math.floor(Math.random() * 6) - 3) +
          '" font-size="22" font-family="monospace" font-weight="bold" fill="' +
          pal[Math.floor(Math.random() * pal.length)] + '" transform="rotate(' + rot + " " + (14 + ch * 27) + ' 22)">' +
          ans.charAt(ch).toUpperCase() + "</text>",
      );
    }
    parts.push("</svg>");
    var col = $app.findCollectionByNameOrId("sms_captcha");
    var rec = new Record(col);
    rec.set("token", token);
    rec.set("answer", ans.toLowerCase());
    $app.save(rec);
    c.json(200, { ok: true, token: token, svg: parts.join("") });
  } catch (err) {
    var m = String((err && err.message) || err);
    c.json(500, { ok: false, error: m, message: m, fingerprint: m.slice(0, 80) });
  }
});

// POST /api/auth/sms/send { phone, scene(login|bind), captcha_token, captcha_answer }
routerAdd("POST", "/api/auth/sms/send", function (c) {
  function cfg() {
    function g(k, def) {
      try {
        var r = $app.findFirstRecordByData("site_settings", "key", k);
        if (r) {
          var v = String(r.get("value") || "");
          if (v) return v;
        }
      } catch (_) {}
      try {
        var ev = $os.getenv(k);
        if (ev) return String(ev);
      } catch (_) {}
      return def || "";
    }
    return {
      enabled: g("SMS_ENABLED") === "1",
      secret_id: g("SMS_SECRET_ID"),
      secret_key: g("SMS_SECRET_KEY"),
      sdk_app_id: g("SMS_SDK_APP_ID"),
      sign_name: g("SMS_SIGN_NAME"),
      template_id: g("SMS_TEMPLATE_ID"),
      phone_limit: parseInt(g("SMS_PHONE_DAILY_LIMIT", "8"), 10) || 8,
      ip_limit: parseInt(g("SMS_IP_DAILY_LIMIT", "30"), 10) || 30,
    };
  }
  function clientIp() {
    try {
      var h = c.requestInfo().headers || {};
      var xff = String(h["x_forwarded_for"] || h["x-forwarded-for"] || "");
      if (xff) return xff.split(",")[0].trim();
      var xr = String(h["x_real_ip"] || h["x-real-ip"] || "");
      if (xr) return xr;
    } catch (_) {}
    return String(c.request.remoteAddr || "").split(":")[0] || "unknown";
  }
  function tc3Send(cf, phone, code) {
    // 纯 JS SHA-256/HMAC-SHA256（Goja 里 $security.hs256 不接受原始字节密钥，
    // 与腾讯云 TC3 要求的原始链式密钥不兼容，已用固定向量实测比对通过）。
    var utf8Bytes = function (s) {
      var out = [];
      for (var i = 0; i < s.length; i++) {
        var cc = s.charCodeAt(i);
        if (cc < 128) out.push(cc);
        else if (cc < 2048) { out.push(192 | (cc >> 6), 128 | (cc & 63)); }
        else if (cc >= 55296 && cc < 56320 && i + 1 < s.length) {
          var c2 = s.charCodeAt(i + 1);
          var cp = 65536 + ((cc - 55296) << 10) + (c2 - 56320);
          out.push(240 | (cp >> 18), 128 | ((cp >> 12) & 63), 128 | ((cp >> 6) & 63), 128 | (cp & 63));
          i++;
        } else { out.push(224 | (cc >> 12), 128 | ((cc >> 6) & 63), 128 | (cc & 63)); }
      }
      return out;
    };
    var SHA_K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    var rotr = function (x, n) { return ((x >>> n) | (x << (32 - n))) >>> 0; };
    var sha256Bytes = function (bytes) {
      var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
      var msg = bytes.slice(0);
      var l = bytes.length;
      msg.push(128);
      while (msg.length % 64 !== 56) msg.push(0);
      var hi = Math.floor(l / 536870912);
      var lo = (l * 8) >>> 0;
      msg.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
      msg.push((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
      var w = [];
      for (var off = 0; off < msg.length; off += 64) {
        var i;
        for (i = 0; i < 16; i++) {
          w[i] = ((msg[off + i * 4] << 24) | (msg[off + i * 4 + 1] << 16) | (msg[off + i * 4 + 2] << 8) | msg[off + i * 4 + 3]) >>> 0;
        }
        for (i = 16; i < 64; i++) {
          var x = w[i - 15], y = w[i - 2];
          var s0 = (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) >>> 0;
          var s1 = (rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10)) >>> 0;
          w[i] = (((w[i - 16] + s0) >>> 0) + ((w[i - 7] + s1) >>> 0)) >>> 0;
        }
        var a = H[0], b = H[1], c2 = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
        for (i = 0; i < 64; i++) {
          var S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
          var ch = ((e & f) ^ (~e & g)) >>> 0;
          var t1 = (((((h + S1) >>> 0) + ch) >>> 0) + ((SHA_K[i] + w[i]) >>> 0)) >>> 0;
          var S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
          var mj = ((a & b) ^ (a & c2) ^ (b & c2)) >>> 0;
          var t2 = ((S0 + mj) >>> 0) >>> 0;
          h = g; g = f; f = e; e = ((d + t1) >>> 0) >>> 0;
          d = c2; c2 = b; b = a; a = ((t1 + t2) >>> 0) >>> 0;
        }
        H[0] = ((H[0] + a) >>> 0); H[1] = ((H[1] + b) >>> 0); H[2] = ((H[2] + c2) >>> 0); H[3] = ((H[3] + d) >>> 0);
        H[4] = ((H[4] + e) >>> 0); H[5] = ((H[5] + f) >>> 0); H[6] = ((H[6] + g) >>> 0); H[7] = ((H[7] + h) >>> 0);
      }
      var outB = [];
      for (var j = 0; j < 8; j++) outB.push((H[j] >>> 24) & 255, (H[j] >>> 16) & 255, (H[j] >>> 8) & 255, H[j] & 255);
      return outB;
    };
    var hexOf = function (bytes) {
      var s = "";
      for (var i = 0; i < bytes.length; i++) {
        var hx = (bytes[i] & 255).toString(16);
        if (hx.length < 2) hx = "0" + hx;
        s += hx;
      }
      return s;
    };
    var hexToBytes = function (hex) {
      var o = [];
      for (var i = 0; i < hex.length; i += 2) o.push(parseInt(hex.substr(i, 2), 16));
      return o;
    };
    var hmacBytes = function (keyBytes, msgBytes) {
      if (keyBytes.length > 64) keyBytes = sha256Bytes(keyBytes);
      var key = keyBytes.slice(0);
      while (key.length < 64) key.push(0);
      var ipad = [], opad = [];
      for (var i = 0; i < 64; i++) {
        ipad.push((key[i] ^ 0x36) & 255);
        opad.push((key[i] ^ 0x5c) & 255);
      }
      var inner = sha256Bytes(ipad.concat(msgBytes));
      return sha256Bytes(opad.concat(inner));
    };
    var sha256Hex = function (s) { return hexOf(sha256Bytes(utf8Bytes(s))); };
    var hmacHex = function (kb, s) { return hexOf(hmacBytes(kb, utf8Bytes(s))); };

    var host = "sms.tencentcloudapi.com";
    var contentType = "application/json; charset=utf-8";
    var payload = JSON.stringify({
      PhoneNumberSet: ["+86" + phone],
      SmsSdkAppId: cf.sdk_app_id,
      SignName: cf.sign_name,
      TemplateId: cf.template_id,
      TemplateParamSet: [code, "5"],
    });
    var timestamp = Math.floor(new Date().getTime() / 1000);
    var date = new Date(timestamp * 1000).toISOString().slice(0, 10);
    var canonicalHeaders = "content-type:" + contentType + "\nhost:" + host + "\nx-tc-action:sendsms\n";
    var signedHeaders = "content-type;host;x-tc-action";
    var canonicalRequest = "POST\n/\n\n" + canonicalHeaders + "\n" + signedHeaders + "\n" + sha256Hex(payload);
    var credentialScope = date + "/sms/tc3_request";
    var stringToSign = "TC3-HMAC-SHA256\n" + timestamp + "\n" + credentialScope + "\n" + sha256Hex(canonicalRequest);
    var sd = hmacHex(utf8Bytes("TC3" + cf.secret_key), date);
    var ss = hmacHex(hexToBytes(sd), "sms");
    var sk = hmacHex(hexToBytes(ss), "tc3_request");
    var sig = hmacHex(hexToBytes(sk), stringToSign);
    var authorization =
      "TC3-HMAC-SHA256 Credential=" + cf.secret_id + "/" + credentialScope +
      ", SignedHeaders=" + signedHeaders + ", Signature=" + sig;
    var res = $http.send({
      url: "https://" + host + "/",
      method: "POST",
      headers: {
        "Content-Type": contentType,
        "X-TC-Action": "SendSms",
        "X-TC-Version": "2021-01-11",
        "X-TC-Region": "ap-guangzhou",
        "X-TC-Timestamp": String(timestamp),
        "Authorization": authorization,
      },
      body: payload,
      timeout: 15,
    });
    var txt = "";
    try { txt = String(res.raw || res || ""); } catch (_) { txt = String(res); }
    var j = null;
    try { j = JSON.parse(txt); } catch (_) {}
    if (!j || !j.Response) return { ok: false, code: "BadResponse", message: txt.slice(0, 200) };
    var r = j.Response;
    if (r.Error) return { ok: false, code: String(r.Error.Code || "Error"), message: String(r.Error.Message || "") };
    var set = r.SendStatusSet || [];
    if (set.length && String(set[0].Code || "") === "Ok") return { ok: true, code: "Ok", message: "" };
    return {
      ok: false,
      code: String((set[0] && set[0].Code) || "SendFailed"),
      message: String((set[0] && set[0].Message) || ""),
    };
  }
  try {
    var body = c.requestInfo().body || {};
    var phone = String(body.phone || "").trim();
    var scene = String(body.scene || "login");
    if (!/^1[3-9]\d{9}$/.test(phone)) return c.json(400, { ok: false, error: "请输入正确的手机号" });
    if (scene !== "login" && scene !== "bind") scene = "login";

    // 1) 图形验证码（一次性，5 分钟有效）
    var ctok = String(body.captcha_token || "");
    var cens = String(body.captcha_answer || "").trim().toLowerCase();
    if (!ctok || !cens) return c.json(400, { ok: false, error: "请先完成图形验证码" });
    var ccap = null;
    try { ccap = $app.findFirstRecordByData("sms_captcha", "token", ctok); } catch (_) { ccap = null; }
    if (!ccap || Boolean(ccap.get("used"))) return c.json(400, { ok: false, error: "图形验证码已失效，请点击图片刷新" });
    var capAge = (new Date().getTime() - new Date(String(ccap.get("created"))).getTime()) / 1000;
    if (capAge > 300) {
      try { ccap.set("used", true); $app.save(ccap); } catch (_) {}
      return c.json(400, { ok: false, error: "图形验证码已过期，请点击图片刷新" });
    }
    try { ccap.set("used", true); $app.save(ccap); } catch (_) {}
    if (String($security.equal(String(ccap.get("answer")), cens)) !== "true") {
      return c.json(400, { ok: false, error: "图形验证码错误" });
    }

    // 2) 配置就绪
    var cf = cfg();
    if (!cf.enabled || !cf.secret_id || !cf.secret_key || !cf.sdk_app_id || !cf.sign_name || !cf.template_id) {
      return c.json(400, { ok: false, error: "短信服务尚未开通，请联系管理员", code: "sms_not_configured" });
    }

    // 3) bind 场景必须已登录
    if (scene === "bind") {
      var auth = "";
      try {
        var h = c.requestInfo().headers || {};
        auth = String(h["x_douya_token"] || h["x-douya-token"] || "").replace(/^Bearer\s+/i, "");
      } catch (_) {}
      var parts = String(auth || "").split(".");
      var okTok = false;
      if (parts.length === 4) {
        var exp = parseInt(parts[1], 10);
        if (exp && exp > Math.floor(new Date().getTime() / 1000)) {
          try {
            var tsr = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
            var sec = tsr ? String(tsr.get("value") || "") : "";
            if (sec) {
              var exSig = String($security.hs256(parts[0] + "." + parts[1] + "." + parts[3], sec));
              okTok = String($security.equal(exSig, parts[2])) === "true";
            }
          } catch (_) {}
        }
      }
      if (!okTok) return c.json(401, { ok: false, error: "请先登录后再绑定手机号" });
    }

    var ip = clientIp();
    var today = (function () {
      var d = new Date();
      var p = function (n) { return (n < 10 ? "0" : "") + n; };
      return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " 00:00:00.000Z";
    })();

    // 4) 防刷：同号码 60 秒冷却、同号码/同 IP 当日限额
    try {
      var last = $app.findRecordsByFilter("sms_sends", "phone={:p} && ok={:o}", "-created", 1, 0, { p: phone, o: true }) || [];
      if (last.length) {
        var age = (new Date().getTime() - new Date(String(last[0].get("created"))).getTime()) / 1000;
        if (age < 60) return c.json(429, { ok: false, error: "发送太快，请 " + (60 - Math.floor(age)) + " 秒后重试" });
      }
    } catch (_) {}
    try {
      var byPhone = $app.findRecordsByFilter("sms_sends", "phone={:p} && ok={:o} && created>={:t}", "-created", 50, 0, { p: phone, o: true, t: today }) || [];
      if (byPhone.length >= cf.phone_limit) return c.json(429, { ok: false, error: "该手机号今日验证码次数已用完，请明天再试" });
    } catch (_) {}
    try {
      var byIp = $app.findRecordsByFilter("sms_sends", "ip={:i} && ok={:o} && created>={:t}", "-created", 100, 0, { i: ip, o: true, t: today }) || [];
      if (byIp.length >= cf.ip_limit) return c.json(429, { ok: false, error: "当前网络今日请求过多，请稍后再试" });
    } catch (_) {}

    // 5) 作废旧码 → 发新码
    try {
      var olds = $app.findRecordsByFilter("sms_codes", "phone={:p} && scene={:s} && used={:u}", "-created", 10, 0, { p: phone, s: scene, u: false }) || [];
      for (var oi = 0; oi < olds.length; oi++) {
        try { olds[oi].set("used", true); $app.save(olds[oi]); } catch (_) {}
      }
    } catch (_) {}
    var code = String($security.randomStringWithAlphabet(6, "0123456789"));
    var salt = String($security.randomStringWithAlphabet(16, "0123456789abcdef"));

    var out = tc3Send(cf, phone, code);
    try {
      var scol = $app.findCollectionByNameOrId("sms_sends");
      var srec = new Record(scol);
      srec.set("phone", phone);
      srec.set("ip", ip);
      srec.set("ok", out.ok);
      srec.set("err", out.ok ? "" : String(out.code + " " + out.message).slice(0, 280));
      $app.save(srec);
    } catch (_) {}
    if (!out.ok) {
      var fm = String(out.code + " " + out.message);
      return c.json(502, {
        ok: false,
        error: "短信发送失败，请稍后重试",
        message: "上游返回：" + (out.message || out.code),
        fingerprint: fm.slice(0, 80),
      });
    }
    var col = $app.findCollectionByNameOrId("sms_codes");
    var rec = new Record(col);
    rec.set("phone", phone);
    rec.set("code_hash", String($security.sha256(code + "|" + salt)));
    rec.set("salt", salt);
    rec.set("scene", scene);
    rec.set("expires", Math.floor(new Date().getTime() / 1000) + 300);
    rec.set("attempts", 0);
    rec.set("used", false);
    $app.save(rec);
    c.json(200, { ok: true, expires_in: 300, cooldown: 60 });
  } catch (err) {
    var m = String((err && err.message) || err);
    c.json(500, { ok: false, error: m, message: m, fingerprint: m.slice(0, 80) });
  }
});

// POST /api/auth/sms/login { phone, code } — 校验通过即登录；未注册手机号自动注册
routerAdd("POST", "/api/auth/sms/login", function (c) {
  try {
    var body = c.requestInfo().body || {};
    var phone = String(body.phone || "").trim();
    var code = String(body.code || "").trim();
    if (!/^1[3-9]\d{9}$/.test(phone)) return c.json(400, { ok: false, error: "请输入正确的手机号" });
    if (!/^\d{6}$/.test(code)) return c.json(400, { ok: false, error: "请输入6位验证码" });

    var rec = null;
    try {
      var found = $app.findRecordsByFilter("sms_codes", "phone={:p} && scene={:s} && used={:u}", "-created", 1, 0, { p: phone, s: "login", u: false }) || [];
      if (found.length) rec = found[0];
    } catch (_) {}
    if (!rec) return c.json(400, { ok: false, error: "验证码不存在或已使用，请重新获取" });
    var now = Math.floor(new Date().getTime() / 1000);
    if (Number(rec.get("expires")) < now) return c.json(400, { ok: false, error: "验证码已过期，请重新获取" });
    var attempts = Number(rec.get("attempts")) || 0;
    if (attempts >= 5) return c.json(400, { ok: false, error: "验证码已失效，请重新获取" });
    var calc = String($security.sha256(code + "|" + String(rec.get("salt"))));
    if (String($security.equal(String(rec.get("code_hash")), calc)) !== "true") {
      try { rec.set("attempts", attempts + 1); $app.save(rec); } catch (_) {}
      return c.json(400, { ok: false, error: "验证码错误，还可尝试 " + (4 - attempts) + " 次" });
    }
    try { rec.set("used", true); $app.save(rec); } catch (_) {}

    var col = $app.findCollectionByNameOrId("douya_users");
    if (!col) return c.json(500, { ok: false, error: "account_system_not_ready", message: "账号系统未初始化", fingerprint: "account_system_not_ready" });

    function gTokSec() {
      var s = "";
      try {
        var r = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
        if (r) s = String(r.get("value") || "");
      } catch (_) {}
      if (!s) {
        try { s = $os.getenv("TOKEN_SECRET") || ""; } catch (_) {}
      }
      return s;
    }
    function signToken(uid, secs) {
      var sec = gTokSec();
      if (!sec) throw new Error("token_secret_missing");
      var exp = Math.floor(new Date().getTime() / 1000) + secs;
      var nonce = String($security.randomStringWithAlphabet(48, "0123456789abcdef"));
      var sig = String($security.hs256(uid + "." + exp + "." + nonce, sec));
      return uid + "." + exp + "." + sig + "." + nonce;
    }

    var userRec = null;
    try {
      var hits = $app.findRecordsByFilter(col, "phone={:p}", "created", 1, 0, { p: phone }) || [];
      if (hits.length) userRec = hits[0];
    } catch (_) {}

    var uid = "";
    var username = "";
    var email = "";
    var balance = 0;
    if (userRec) {
      uid = String(userRec.id);
      username = String(userRec.get("username") || "");
      email = String(userRec.get("email") || "");
    } else {
      // 自动注册：占位邮箱与随机不可用密码；用户名冲突时自动加后缀重试
      email = phone + "@phone.douya.local";
      var baseName = "用户" + phone.slice(-4);
      var tryName = baseName;
      var created = null;
      var __hash = function (p) {
        var salt2 = String($security.randomStringWithAlphabet(32, "0123456789abcdef"));
        var h = String(p) + ":" + salt2;
        for (var i = 0; i < 60000; i++) h = String($security.sha256(h));
        return "pbkdf2$60000$" + salt2 + "$" + h;
      };
      for (var attempt = 0; attempt < 6 && !created; attempt++) {
        try {
          var nr = new Record(col);
          nr.set("username", tryName);
          nr.set("email", email);
          nr.set("password_hash", __hash(String($security.randomString(32))));
          nr.set("balance", 0);
          nr.set("phone", phone);
          $app.save(nr);
          created = nr;
          username = tryName;
        } catch (e1) {
          var m1 = String((e1 && e1.message) || e1);
          if (m1.indexOf("exist") >= 0 || m1.indexOf("BEA2362") >= 0) {
            tryName = baseName + String($security.randomStringWithAlphabet(4, "abcdefghjkmnpqrstuvwxyz"));
            continue;
          }
          return c.json(500, { ok: false, error: m1, message: m1, fingerprint: m1.slice(0, 80) });
        }
      }
      if (!created) return c.json(500, { ok: false, error: "username_taken", message: "创建账号失败，请重试", fingerprint: "sms_username_taken" });
      uid = String(created.id);
      try {
        var wcol = $app.findCollectionByNameOrId("pocket_wallet_users");
        var w = new Record(wcol);
        w.set("user", uid);
        w.set("balance", 0);
        $app.save(w);
      } catch (wErr) {
        var wm = String((wErr && wErr.message) || wErr);
        try { $app.delete(created); } catch (_) {}
        return c.json(500, { ok: false, error: "账号初始化失败，请重试", message: wm, fingerprint: wm.slice(0, 80) });
      }
    }

    // 余额取钱包
    try {
      var wcol2 = $app.findCollectionByNameOrId("pocket_wallet_users");
      var w2 = null;
      try { w2 = $app.findFirstRecordByData(wcol2, "user", uid); } catch (_) {}
      if (w2) balance = Number(w2.get("balance")) || 0;
      else {
        w2 = new Record(wcol2);
        w2.set("user", uid);
        w2.set("balance", 0);
        $app.save(w2);
      }
    } catch (_) {}

    var token = signToken(uid, 60 * 60 * 24 * 30);
    c.json(200, {
      ok: true,
      token: token,
      user: {
        id: uid,
        username: username,
        email: email,
        phone: phone,
        balance: balance,
        email_verified: true,
        membership_tier: "free",
        membership_tier_name: "普通用户",
        membership_expires_at: "",
        membership_active: false,
        concurrency_limit: 3,
      },
      auto_registered: !userRec,
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    c.json(500, { ok: false, error: m, message: m, fingerprint: m.slice(0, 80) });
  }
});

// POST /api/auth/sms/bind { phone, code } — 登录状态下绑定手机号
routerAdd("POST", "/api/auth/sms/bind", function (c) {
  try {
    var auth = "";
    try {
      var h = c.requestInfo().headers || {};
      auth = String(h["x_douya_token"] || h["x-douya-token"] || "").replace(/^Bearer\s+/i, "");
    } catch (_) {}
    var parts = String(auth || "").split(".");
    var uid = "";
    if (parts.length === 4) {
      var exp = parseInt(parts[1], 10);
      if (exp && exp > Math.floor(new Date().getTime() / 1000)) {
        var sec = "";
        try {
          var tsr = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
          if (tsr) sec = String(tsr.get("value") || "");
        } catch (_) {}
        if (!sec) { try { sec = $os.getenv("TOKEN_SECRET") || ""; } catch (_) {} }
        if (sec) {
          var exSig = String($security.hs256(parts[0] + "." + parts[1] + "." + parts[3], sec));
          if (String($security.equal(exSig, parts[2])) === "true") uid = parts[0];
        }
      }
    }
    if (!uid) return c.json(401, { ok: false, error: "未登录" });

    var body = c.requestInfo().body || {};
    var phone = String(body.phone || "").trim();
    var code = String(body.code || "").trim();
    if (!/^1[3-9]\d{9}$/.test(phone)) return c.json(400, { ok: false, error: "请输入正确的手机号" });
    if (!/^\d{6}$/.test(code)) return c.json(400, { ok: false, error: "请输入6位验证码" });

    var rec = null;
    try {
      var found = $app.findRecordsByFilter("sms_codes", "phone={:p} && scene={:s} && used={:u}", "-created", 1, 0, { p: phone, s: "bind", u: false }) || [];
      if (found.length) rec = found[0];
    } catch (_) {}
    if (!rec) return c.json(400, { ok: false, error: "验证码不存在或已使用，请重新获取" });
    var now = Math.floor(new Date().getTime() / 1000);
    if (Number(rec.get("expires")) < now) return c.json(400, { ok: false, error: "验证码已过期，请重新获取" });
    var attempts = Number(rec.get("attempts")) || 0;
    if (attempts >= 5) return c.json(400, { ok: false, error: "验证码已失效，请重新获取" });
    var calc = String($security.sha256(code + "|" + String(rec.get("salt"))));
    if (String($security.equal(String(rec.get("code_hash")), calc)) !== "true") {
      try { rec.set("attempts", attempts + 1); $app.save(rec); } catch (_) {}
      return c.json(400, { ok: false, error: "验证码错误，还可尝试 " + (4 - attempts) + " 次" });
    }
    try { rec.set("used", true); $app.save(rec); } catch (_) {}

    var col = $app.findCollectionByNameOrId("douya_users");
    var me = null;
    try { me = $app.findRecordById(col, uid); } catch (_) {}
    if (!me) return c.json(401, { ok: false, error: "账号不存在" });
    if (String(me.get("phone") || "")) return c.json(400, { ok: false, error: "本账号已绑定过手机号" });
    try {
      var holders = $app.findRecordsByFilter(col, "phone={:p}", "created", 2, 0, { p: phone }) || [];
      for (var hi = 0; hi < holders.length; hi++) {
        if (String(holders[hi].id) !== uid) return c.json(400, { ok: false, error: "该手机号已绑定其他账号" });
      }
    } catch (_) {}
    me.set("phone", phone);
    $app.save(me);
    c.json(200, { ok: true, phone: phone.slice(0, 3) + "****" + phone.slice(-4) });
  } catch (err) {
    var m = String((err && err.message) || err);
    c.json(500, { ok: false, error: m, message: m, fingerprint: m.slice(0, 80) });
  }
});

// POST /api/admin/sms-test { phone } — 后台连通性测试（跳图形码，保留冷却）
routerAdd("POST", "/api/admin/sms-test", function (c) {
  function adminOk() {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var db = null;
      try {
        var rec = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (rec) db = String(rec.get("value") || "");
      } catch (_) { db = null; }
      if (db) expected = db;
      else {
        var env = null;
        try { env = $os.getenv("ADMIN_PASSWORD"); } catch (_) { env = null; }
        if (env) expected = env;
      }
    } catch (_) {}
    return String(pwd) === String(expected);
  }
  function cfg() {
    function g(k, def) {
      try {
        var r = $app.findFirstRecordByData("site_settings", "key", k);
        if (r) {
          var v = String(r.get("value") || "");
          if (v) return v;
        }
      } catch (_) {}
      try {
        var ev = $os.getenv(k);
        if (ev) return String(ev);
      } catch (_) {}
      return def || "";
    }
    return {
      enabled: g("SMS_ENABLED") === "1",
      secret_id: g("SMS_SECRET_ID"),
      secret_key: g("SMS_SECRET_KEY"),
      sdk_app_id: g("SMS_SDK_APP_ID"),
      sign_name: g("SMS_SIGN_NAME"),
      template_id: g("SMS_TEMPLATE_ID"),
    };
  }
  function tc3Send(cf, phone, code) {
    // 纯 JS SHA-256/HMAC-SHA256（Goja 里 $security.hs256 不接受原始字节密钥，
    // 与腾讯云 TC3 要求的原始链式密钥不兼容，已用固定向量实测比对通过）。
    var utf8Bytes = function (s) {
      var out = [];
      for (var i = 0; i < s.length; i++) {
        var cc = s.charCodeAt(i);
        if (cc < 128) out.push(cc);
        else if (cc < 2048) { out.push(192 | (cc >> 6), 128 | (cc & 63)); }
        else if (cc >= 55296 && cc < 56320 && i + 1 < s.length) {
          var c2 = s.charCodeAt(i + 1);
          var cp = 65536 + ((cc - 55296) << 10) + (c2 - 56320);
          out.push(240 | (cp >> 18), 128 | ((cp >> 12) & 63), 128 | ((cp >> 6) & 63), 128 | (cp & 63));
          i++;
        } else { out.push(224 | (cc >> 12), 128 | ((cc >> 6) & 63), 128 | (cc & 63)); }
      }
      return out;
    };
    var SHA_K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    var rotr = function (x, n) { return ((x >>> n) | (x << (32 - n))) >>> 0; };
    var sha256Bytes = function (bytes) {
      var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
      var msg = bytes.slice(0);
      var l = bytes.length;
      msg.push(128);
      while (msg.length % 64 !== 56) msg.push(0);
      var hi = Math.floor(l / 536870912);
      var lo = (l * 8) >>> 0;
      msg.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
      msg.push((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
      var w = [];
      for (var off = 0; off < msg.length; off += 64) {
        var i;
        for (i = 0; i < 16; i++) {
          w[i] = ((msg[off + i * 4] << 24) | (msg[off + i * 4 + 1] << 16) | (msg[off + i * 4 + 2] << 8) | msg[off + i * 4 + 3]) >>> 0;
        }
        for (i = 16; i < 64; i++) {
          var x = w[i - 15], y = w[i - 2];
          var s0 = (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) >>> 0;
          var s1 = (rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10)) >>> 0;
          w[i] = (((w[i - 16] + s0) >>> 0) + ((w[i - 7] + s1) >>> 0)) >>> 0;
        }
        var a = H[0], b = H[1], c2 = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
        for (i = 0; i < 64; i++) {
          var S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
          var ch = ((e & f) ^ (~e & g)) >>> 0;
          var t1 = (((((h + S1) >>> 0) + ch) >>> 0) + ((SHA_K[i] + w[i]) >>> 0)) >>> 0;
          var S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
          var mj = ((a & b) ^ (a & c2) ^ (b & c2)) >>> 0;
          var t2 = ((S0 + mj) >>> 0) >>> 0;
          h = g; g = f; f = e; e = ((d + t1) >>> 0) >>> 0;
          d = c2; c2 = b; b = a; a = ((t1 + t2) >>> 0) >>> 0;
        }
        H[0] = ((H[0] + a) >>> 0); H[1] = ((H[1] + b) >>> 0); H[2] = ((H[2] + c2) >>> 0); H[3] = ((H[3] + d) >>> 0);
        H[4] = ((H[4] + e) >>> 0); H[5] = ((H[5] + f) >>> 0); H[6] = ((H[6] + g) >>> 0); H[7] = ((H[7] + h) >>> 0);
      }
      var outB = [];
      for (var j = 0; j < 8; j++) outB.push((H[j] >>> 24) & 255, (H[j] >>> 16) & 255, (H[j] >>> 8) & 255, H[j] & 255);
      return outB;
    };
    var hexOf = function (bytes) {
      var s = "";
      for (var i = 0; i < bytes.length; i++) {
        var hx = (bytes[i] & 255).toString(16);
        if (hx.length < 2) hx = "0" + hx;
        s += hx;
      }
      return s;
    };
    var hexToBytes = function (hex) {
      var o = [];
      for (var i = 0; i < hex.length; i += 2) o.push(parseInt(hex.substr(i, 2), 16));
      return o;
    };
    var hmacBytes = function (keyBytes, msgBytes) {
      if (keyBytes.length > 64) keyBytes = sha256Bytes(keyBytes);
      var key = keyBytes.slice(0);
      while (key.length < 64) key.push(0);
      var ipad = [], opad = [];
      for (var i = 0; i < 64; i++) {
        ipad.push((key[i] ^ 0x36) & 255);
        opad.push((key[i] ^ 0x5c) & 255);
      }
      var inner = sha256Bytes(ipad.concat(msgBytes));
      return sha256Bytes(opad.concat(inner));
    };
    var sha256Hex = function (s) { return hexOf(sha256Bytes(utf8Bytes(s))); };
    var hmacHex = function (kb, s) { return hexOf(hmacBytes(kb, utf8Bytes(s))); };

    var host = "sms.tencentcloudapi.com";
    var contentType = "application/json; charset=utf-8";
    var payload = JSON.stringify({
      PhoneNumberSet: ["+86" + phone],
      SmsSdkAppId: cf.sdk_app_id,
      SignName: cf.sign_name,
      TemplateId: cf.template_id,
      TemplateParamSet: [code, "5"],
    });
    var timestamp = Math.floor(new Date().getTime() / 1000);
    var date = new Date(timestamp * 1000).toISOString().slice(0, 10);
    var canonicalHeaders = "content-type:" + contentType + "\nhost:" + host + "\nx-tc-action:sendsms\n";
    var signedHeaders = "content-type;host;x-tc-action";
    var canonicalRequest = "POST\n/\n\n" + canonicalHeaders + "\n" + signedHeaders + "\n" + sha256Hex(payload);
    var credentialScope = date + "/sms/tc3_request";
    var stringToSign = "TC3-HMAC-SHA256\n" + timestamp + "\n" + credentialScope + "\n" + sha256Hex(canonicalRequest);
    var sd = hmacHex(utf8Bytes("TC3" + cf.secret_key), date);
    var ss = hmacHex(hexToBytes(sd), "sms");
    var sk = hmacHex(hexToBytes(ss), "tc3_request");
    var sig = hmacHex(hexToBytes(sk), stringToSign);
    var authorization =
      "TC3-HMAC-SHA256 Credential=" + cf.secret_id + "/" + credentialScope +
      ", SignedHeaders=" + signedHeaders + ", Signature=" + sig;
    var res = $http.send({
      url: "https://" + host + "/",
      method: "POST",
      headers: {
        "Content-Type": contentType,
        "X-TC-Action": "SendSms",
        "X-TC-Version": "2021-01-11",
        "X-TC-Region": "ap-guangzhou",
        "X-TC-Timestamp": String(timestamp),
        "Authorization": authorization,
      },
      body: payload,
      timeout: 15,
    });
    var txt = "";
    try { txt = String(res.raw || res || ""); } catch (_) { txt = String(res); }
    var j = null;
    try { j = JSON.parse(txt); } catch (_) {}
    if (!j || !j.Response) return { ok: false, code: "BadResponse", message: txt.slice(0, 200) };
    var r = j.Response;
    if (r.Error) return { ok: false, code: String(r.Error.Code || "Error"), message: String(r.Error.Message || "") };
    var set = r.SendStatusSet || [];
    if (set.length && String(set[0].Code || "") === "Ok") return { ok: true, code: "Ok", message: "" };
    return {
      ok: false,
      code: String((set[0] && set[0].Code) || "SendFailed"),
      message: String((set[0] && set[0].Message) || ""),
    };
  }
  try {
    if (!adminOk()) return c.json(401, { ok: false, error: "admin_required" });
    var body = c.requestInfo().body || {};
    var phone = String(body.phone || "").trim();
    if (!/^1[3-9]\d{9}$/.test(phone)) return c.json(400, { ok: false, error: "请输入正确的手机号" });
    var cf = cfg();
    if (!cf.secret_id || !cf.secret_key || !cf.sdk_app_id || !cf.sign_name || !cf.template_id) {
      return c.json(400, { ok: false, error: "请先在系统设置中填齐短信服务参数" });
    }
    try {
      var last = $app.findRecordsByFilter("sms_sends", "phone={:p} && ok={:o}", "-created", 1, 0, { p: phone, o: true }) || [];
      if (last.length) {
        var age = (new Date().getTime() - new Date(String(last[0].get("created"))).getTime()) / 1000;
        if (age < 60) return c.json(429, { ok: false, error: "发送太快，请 " + (60 - Math.floor(age)) + " 秒后重试" });
      }
    } catch (_) {}
    var code = String($security.randomStringWithAlphabet(6, "0123456789"));
    var out = tc3Send(cf, phone, code);
    try {
      var scol = $app.findCollectionByNameOrId("sms_sends");
      var srec = new Record(scol);
      srec.set("phone", phone);
      srec.set("ip", "admin-test");
      srec.set("ok", out.ok);
      srec.set("err", out.ok ? "" : String(out.code + " " + out.message).slice(0, 280));
      $app.save(srec);
    } catch (_) {}
    if (!out.ok) {
      return c.json(502, {
        ok: false,
        error: "测试发送失败",
        message: "上游返回：" + (out.message || out.code),
        fingerprint: String(out.code + " " + out.message).slice(0, 80),
      });
    }
    c.json(200, { ok: true, message: "验证码已发出（该测试不写登录状态）" });
  } catch (err) {
    var m = String((err && err.message) || err);
    c.json(500, { ok: false, error: m, message: m, fingerprint: m.slice(0, 80) });
  }
});
