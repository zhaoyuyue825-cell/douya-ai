/// <reference path="../pb_data/types.d.ts" />
// 豆芽AI 自主账号：注册/登录/me（自包含，不依赖顶层 helper）

// ---------- 密码与 token 安全工具 ----------
// 加盐慢哈希：格式 "pbkdf2$<iterations>$<saltHex>$<hashHex>"，与旧的无盐 sha256 兼容验证。
onBootstrap(function (e) {
  e.next();
  try {
    // 1) 清掉历史遗留的空账号表，避免后台/前端误以为存在多套数据源。
    //    只在表空、且没有任何 pb_hook 代码引用时才 DROP，绝不删除业务数据。
    var legacyTables = ["local_users", "users"];
    for (var li = 0; li < legacyTables.length; li++) {
      var ltName = legacyTables[li];
      try {
        var ltCol = $app.findCollectionByNameOrId(ltName);
        if (ltCol) {
          var ltCount = 0;
          try {
            ltCount = $app.countRecords(ltName);
          } catch (_) {
            ltCount = 0;
          }
          if (ltCount === 0) {
            try {
              $app.delete(ltCol);
            } catch (de) {
              try {
                $app
                  .logger()
                  .warn("drop legacy " + ltName + ": " + String((de && de.message) || de));
              } catch (_) {}
            }
          }
        }
      } catch (_) {
        /* 表本就不存在 */
      }
    }

    // 2) 确保 douya_users 存在，字段与代码声明一致（created/updated autodate）。
    var col = null;
    try {
      col = $app.findCollectionByNameOrId("douya_users");
    } catch (_) {
      col = null;
    }
    if (!col) {
      col = new Collection({
        type: "base",
        name: "douya_users",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "username", type: "text", required: true, min: 3, max: 64 },
          { name: "email", type: "email", required: true },
          { name: "password_hash", type: "text", required: true, max: 128 },
          { name: "balance", type: "number", required: false },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
        indexes: [
          "CREATE UNIQUE INDEX idx_douya_email ON douya_users (email)",
          "CREATE UNIQUE INDEX idx_douya_username ON douya_users (username)",
        ],
      });
      // 焕影 APP：设备绑定 + 单点登录字段
      try {
        col.fields.add(new Field({ name: "app_machine_id", type: "text", required: false, max: 255 }));
      } catch (_) {}
      try {
        col.fields.add(new Field({ name: "app_session_nonce", type: "text", required: false, max: 128 }));
      } catch (_) {}
      $app.save(col);
    } else {
      // 老库是手工 DDL 建的，字段名是 created_at/updated_at（不是 autodate），
      // 导致后台看到的 created 永远是空字符串、列表排序错乱。做一次性平滑迁移：
      //   - 把旧 created_at 的值搬到 created（PB 约定的 autodate 列）
      //   - 把旧 updated_at 的值搬到 updated
      //   - 补齐缺失的 created/updated 列
      //   - 新增/更新 Collection.fields 声明，让 PB 认识这两个 autodate
      try {
        // 本分支实测：$app.db().newQuery(...).all() 直接不可用（一调用即抛
        // "Invalid variable type: must be a pointer"），PRAGMA 探测整段从未跑通过。
        // 改为：字段存在性以集合元数据（JSON）为准；每条补列/回填 SQL 独立
        // try/catch，列已存在或历史列缺失的报错都自动忽略，不再中断启动迁移。
        var __fldJson = "";
        try { __fldJson = String(JSON.stringify(col.fields)); } catch (_j) { __fldJson = ""; }
        function __hasFld(n) {
          if (!__fldJson) return true;
          return __fldJson.indexOf('"name":"' + n + '"') >= 0;
        }
        function __sql(s) {
          try { $app.db().newQuery(s).execute(); return true; } catch (_) { return false; }
        }
        __sql("ALTER TABLE douya_users ADD COLUMN created TEXT NOT NULL DEFAULT (datetime('now'))");
        __sql("ALTER TABLE douya_users ADD COLUMN updated TEXT NOT NULL DEFAULT (datetime('now'))");
        __sql("ALTER TABLE douya_users ADD COLUMN app_machine_id TEXT NOT NULL DEFAULT ''");
        __sql("ALTER TABLE douya_users ADD COLUMN app_session_nonce TEXT NOT NULL DEFAULT ''");
        __sql("UPDATE douya_users SET created = created_at WHERE (created IS NULL OR created = '') AND created_at IS NOT NULL AND created_at != ''");
        __sql("UPDATE douya_users SET updated = updated_at WHERE (updated IS NULL OR updated = '') AND updated_at IS NOT NULL AND updated_at != ''");
        __sql("UPDATE douya_users SET created = datetime('now') WHERE created IS NULL OR created = ''");
        __sql("UPDATE douya_users SET updated = created WHERE updated IS NULL OR updated = ''");
        var __migChanged = false;
        var __addF = [
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
          { name: "app_machine_id", type: "text", required: false, max: 255 },
          { name: "app_session_nonce", type: "text", required: false, max: 128 },
        ];
        for (var fi = 0; fi < __addF.length; fi++) {
          if (__hasFld(__addF[fi].name)) continue;
          try { col.fields.add(new Field(__addF[fi])); }
          catch (_) { try { col.fields.push(__addF[fi]); } catch (_p) { continue; } }
          __migChanged = true;
        }
        if (__migChanged) $app.save(col);
      } catch (migErr) {
        try {
          $app
            .logger()
            .warn("douya_users migrate: " + String((migErr && migErr.message) || migErr));
        } catch (_) {}
      }
    }
    // 启动只负责建表/迁移/清理空的遗留表，绝不删除账号、钱包、令牌或流水。
    // 三端必须共享同一份后端数据，任何账号/业务数据清理都必须通过显式管理员操作完成。
  } catch (err) {
    try {
      $app.logger().error("douya_users bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

routerAdd("POST", "/api/auth/register", (c) => {
  var __secHex = function (n) {
    return String($security.randomStringWithAlphabet(n * 2, "0123456789abcdef"));
  };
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
        var cc = $app.findCollectionByNameOrId("site_settings");
        var rc = new Record(cc);
        rc.set("key", "TOKEN_SECRET");
        rc.set("value", s);
        rc.set("group", "安全");
        $app.save(rc);
      } catch (e) {}
    }
    return s;
  };
  var __hashPassword = function (p) {
    var salt = __secHex(16),
      it = 60000,
      h = String(p) + ":" + salt;
    for (var i = 0; i < it; i++) h = String($security.sha256(h));
    return "pbkdf2$" + it + "$" + salt + "$" + h;
  };
  var __signToken = function (uid, secs) {
    var secret = __douyaTokSec();
    var exp = Math.floor(new Date().getTime() / 1000) + secs;
    var nonce = __secHex(24);
    var sig = String($security.hs256(uid + "." + exp + "." + nonce, secret));
    return uid + "." + exp + "." + sig + "." + nonce;
  };
  try {
    var col = $app.findCollectionByNameOrId("douya_users");
    if (!col)
      return c.json(500, {
        ok: false,
        error: "account_system_not_ready",
        message: "账号系统未初始化",
        fingerprint: "account_system_not_ready",
      });
    var body = c.requestInfo().body || {};
    var username = String(body.username || "").trim();
    var email = String(body.email || "")
      .trim()
      .toLowerCase();
    var password = String(body.password || "");
    // 数字图形验证码（防机器批量注册）：一次性、5 分钟有效，任何一次提交后即作废
    var capTok = String(body.captcha_token || "").trim();
    var capAns = String(body.captcha_answer || "").trim();
    if (!capTok || !/^[0-9]{4}$/.test(capAns)) {
      return c.json(400, { ok: false, error: "captcha_required", message: "请填写图形验证码（4 位数字）" });
    }
    var capRec = null;
    try { capRec = $app.findFirstRecordByData("sms_captcha", "token", capTok); } catch (_) { capRec = null; }
    var capConsumed = false;
    var capConsume = function () {
      if (capConsumed || !capRec) return;
      try { capRec.set("used", true); $app.save(capRec); capConsumed = true; } catch (_) {}
    };
    if (!capRec || Boolean(capRec.get("used"))) {
      return c.json(400, { ok: false, error: "captcha_expired", message: "验证码已失效，请点击图片刷新后重试" });
    }
    var capAge = -1;
    try {
      var capCts = String(capRec.get("created") || "").replace(" ", "T");
      capAge = Math.floor(new Date().getTime() / 1000) - Math.floor(new Date(capCts).getTime() / 1000);
    } catch (_) {}
    if (!(capAge >= 0 && capAge < 300)) {
      capConsume();
      return c.json(400, { ok: false, error: "captcha_expired", message: "验证码已过期，请点击图片刷新后重试" });
    }
    if (String($security.equal(capAns, String(capRec.get("answer") || ""))) !== "true") {
      capConsume();
      return c.json(400, { ok: false, error: "captcha_wrong", message: "验证码错误，请重新输入" });
    }
    capConsume();
    if (username.length < 3) return c.json(400, { ok: false, error: "用户名至少3位" });
    if (!email) return c.json(400, { ok: false, error: "请填写邮箱" });
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
      return c.json(400, { ok: false, error: "邮箱格式不正确" });
    if (password.length < 6) return c.json(400, { ok: false, error: "密码至少6位" });
    try {
      if ($app.findFirstRecordByData(col, "email", email))
        return c.json(400, { ok: false, error: "邮箱已注册" });
    } catch (_) {}
    var rec = new Record(col);
    rec.set("username", username);
    rec.set("email", email);
    rec.set("password_hash", __hashPassword(password));
    rec.set("balance", 0);
    $app.save(rec);
    var uid = String(rec.id);
    // 钱包必须与账号同时存在；创建失败时回滚账号，禁止产生后台不可见的孤立账号。
    try {
      var wcol = $app.findCollectionByNameOrId("pocket_wallet_users");
      var w = null;
      try {
        w = $app.findFirstRecordByData(wcol, "user", uid);
      } catch (_) {}
      if (!w) {
        w = new Record(wcol);
        w.set("user", uid);
        w.set("balance", 0);
        $app.save(w);
      }
    } catch (walletErr) {
      try {
        $app.delete(rec);
      } catch (_) {}
      var wm = String((walletErr && walletErr.message) || walletErr);
      return c.json(500, {
        ok: false,
        error: "账号初始化失败，请重试",
        message: wm,
        fingerprint: wm.slice(0, 80),
      });
    }
    // 注册时从 RH Key 池分配一条空闲 Key
    var rhAssigned = false;
    var rhWarning = "";
    try {
      var existed = null;
      try {
        var olds =
          $app.findRecordsByFilter(
            "rh_key_pool",
            "assigned_to={:u} && status={:s}",
            "-created",
            1,
            0,
            { u: uid, s: "assigned" },
          ) || [];
        if (olds.length) existed = olds[0];
      } catch (_) {
        existed = null;
      }
      // 2026-11-19 新规则：注册不再自动分配池内 Key，通道由管理员统一配置。
      if (false && !existed) {
        var freeRecs =
          $app.findRecordsByFilter("rh_key_pool", "status={:s}", "created", 1, 0, { s: "free" }) ||
          [];
        if (freeRecs.length) {
          var pr = freeRecs[0];
          pr.set("status", "assigned");
          pr.set("assigned_to", uid);
          pr.set("assigned_user", username);
          pr.set("assigned_at", new Date().toISOString());
          $app.save(pr);
          rhAssigned = true;
        } else {
          rhWarning = "Key 已发完，请联系管理员";
        }
      }
    } catch (poolErr) {
      rhWarning = "Key 已发完，请联系管理员";
    }
    // 2026-11-19：注册不再自动配 Key，给客户端统一的引导文案。
    if (!rhAssigned && !rhWarning) rhWarning = "API 通道由管理员统一配置，请联系管理员开通";
    // token
    var token = __signToken(uid, 60 * 60 * 24 * 30);
    c.json(200, {
      ok: true,
      token: token,
      user: {
        id: uid,
        username: username,
        email: email,
        balance: 0,
        email_verified: true,
        membership_tier: "free",
        membership_tier_name: "普通用户",
        membership_expires_at: "",
        membership_active: false,
        concurrency_limit: 3,
      },
      rh_key_assigned: rhAssigned,
      rh_key_warning: rhWarning,
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    c.json(500, { ok: false, error: m, message: m, fingerprint: m.slice(0, 80) });
  }
});

// GET /api/auth/login-captcha — 数字图形验证码（登录防脚本撞库；一次性、5 分钟有效）
routerAdd("GET", "/api/auth/login-captcha", function (c) {
  try {
    // 顺带清理 1 小时前的废弃验证码记录（含未使用的旧码），防表无限膨胀
    try {
      $app.db().newQuery("DELETE FROM sms_captcha WHERE created < strftime('%Y-%m-%d %H:%M:%fZ','now','-1 hour')").execute();
    } catch (_) {}
    var capCol = null;
    try { capCol = $app.findCollectionByNameOrId("sms_captcha"); } catch (_) { capCol = null; }
    if (!capCol) {
      capCol = new Collection({
        name: "sms_captcha",
        type: "base",
        fields: [
          { name: "token", type: "text", required: true, max: 64 },
          { name: "answer", type: "text", required: true, max: 10 },
          { name: "used", type: "bool", required: false },
          { name: "created", type: "autodate", onCreate: true },
        ],
      });
      $app.save(capCol);
      capCol = $app.findCollectionByNameOrId("sms_captcha");
    }
    var ans = "";
    for (var i = 0; i < 4; i++) ans += String(Math.floor(Math.random() * 10));
    var token = String($security.randomString(28));
    var pal = ["#1d4ed8", "#0f766e", "#b45309", "#6d28d9", "#dc2626", "#0369a1"];
    var pr = function (n) { return Math.floor(Math.random() * n); };
    var parts = ['<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40" viewBox="0 0 120 40">'];
    parts.push('<rect width="120" height="40" rx="6" fill="#f8fafc"/>');
    for (var l = 0; l < 5; l++) {
      parts.push('<line x1="' + pr(50) + '" y1="' + pr(40) + '" x2="' + (70 + pr(50)) + '" y2="' + pr(40) +
        '" stroke="' + pal[pr(pal.length)] + '" stroke-width="1.5" opacity="0.3"/>');
    }
    for (var d = 0; d < 36; d++) {
      parts.push('<circle cx="' + pr(120) + '" cy="' + pr(40) + '" r="' + (Math.random() < 0.5 ? 1 : 1.5) +
        '" fill="' + pal[pr(pal.length)] + '" opacity="0.45"/>');
    }
    for (var ch = 0; ch < 4; ch++) {
      var rot = pr(50) - 25;
      parts.push('<text x="' + (15 + ch * 27) + '" y="' + (27 + pr(6) - 3) +
        '" font-size="24" font-family="monospace" font-weight="bold" fill="' + pal[pr(pal.length)] +
        '" transform="rotate(' + rot + " " + (15 + ch * 27) + ' 22)">' + ans.charAt(ch) + "</text>");
    }
    parts.push("</svg>");
    var rec = new Record(capCol);
    rec.set("token", token);
    rec.set("answer", ans);
    $app.save(rec);
    c.json(200, { ok: true, token: token, svg: parts.join(""), slide_code: ans });
  } catch (err) {
    var m = String((err && err.message) || err);
    c.json(500, { ok: false, error: m, message: m, fingerprint: m.slice(0, 80) });
  }
});

routerAdd("POST", "/api/auth/login", (c) => {
  var __secHex = function (n) {
    return String($security.randomStringWithAlphabet(n * 2, "0123456789abcdef"));
  };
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
        var cc = $app.findCollectionByNameOrId("site_settings");
        var rc = new Record(cc);
        rc.set("key", "TOKEN_SECRET");
        rc.set("value", s);
        rc.set("group", "安全");
        $app.save(rc);
      } catch (e) {}
    }
    return s;
  };
  var __hashPassword = function (p) {
    var salt = __secHex(16),
      it = 60000,
      h = String(p) + ":" + salt;
    for (var i = 0; i < it; i++) h = String($security.sha256(h));
    return "pbkdf2$" + it + "$" + salt + "$" + h;
  };
  var __verifyPassword = function (p, st) {
    st = String(st || "");
    if (st.indexOf("pbkdf2$") === 0) {
      var pp = st.split("$");
      if (pp.length !== 4) return false;
      var it = parseInt(pp[1], 10) || 0;
      var h = String(p) + ":" + pp[2];
      for (var i = 0; i < it; i++) h = String($security.sha256(h));
      return $security.equal(h, pp[3]);
    }
    if (st.length === 64 && /^[0-9a-f]{64}$/.test(st)) {
      return $security.equal(String($security.sha256(p)), st);
    }
    return false;
  };
  var __signToken = function (uid, secs) {
    var secret = __douyaTokSec();
    var exp = Math.floor(new Date().getTime() / 1000) + secs;
    var nonce = __secHex(24);
    var sig = String($security.hs256(uid + "." + exp + "." + nonce, secret));
    return uid + "." + exp + "." + sig + "." + nonce;
  };
  var __loginLocked = function (cc) {
    var ip = String(cc.request.remoteAddr || "").split(":")[0] || "unknown";
    var now = Math.floor(new Date().getTime() / 1000);
    var k = "login_fail:" + ip;
    var st2 = $app.store();
    var rc = st2.has(k) ? st2.get(k) : null;
    if (rc && rc.lockedUntil && now < rc.lockedUntil) return rc.lockedUntil - now;
    return 0;
  };
  var __recordLoginFail = function (cc) {
    try {
      var ip = String(cc.request.remoteAddr || "").split(":")[0] || "unknown";
      var now = Math.floor(new Date().getTime() / 1000);
      var k = "login_fail:" + ip;
      var st2 = $app.store();
      var fr = st2.has(k) ? st2.get(k) : { count: 0 };
      fr.count = (fr.count || 0) + 1;
      if (fr.count >= 10) {
        fr.lockedUntil = now + 900;
        fr.count = 0;
      }
      st2.set(k, fr);
    } catch (e) {}
  };
  var __clearLoginFail = function (cc) {
    try {
      var ip = String(cc.request.remoteAddr || "").split(":")[0] || "unknown";
      $app.store().remove("login_fail:" + ip);
    } catch (e) {}
  };
  try {
    var col = $app.findCollectionByNameOrId("douya_users");
    if (!col)
      return c.json(500, {
        ok: false,
        error: "account_system_not_ready",
        message: "账号系统未初始化",
        fingerprint: "account_system_not_ready",
      });
    var body = c.requestInfo().body || {};
    var account = String(body.account || body.email || body.username || "").trim();
    var password = String(body.password || "");
    // 防爆破
    var wait = __loginLocked(c);
    if (wait > 0)
      return c.json(429, {
        ok: false,
        error: "locked",
        message: "登录失败次数过多，请 " + wait + " 秒后再试",
      });
    // 数字图形验证码：一次性、5 分钟有效，任何一次提交后即作废（防重放）
    var capTok = String(body.captcha_token || "").trim();
    var capAns = String(body.captcha_answer || "").trim();
    if (!capTok || !/^[0-9]{4}$/.test(capAns)) {
      return c.json(400, { ok: false, error: "captcha_required", message: "请填写图形验证码（4 位数字）" });
    }
    var capRec = null;
    try { capRec = $app.findFirstRecordByData("sms_captcha", "token", capTok); } catch (_) { capRec = null; }
    var capConsumed = false;
    var capConsume = function () {
      if (capConsumed || !capRec) return;
      try { capRec.set("used", true); $app.save(capRec); capConsumed = true; } catch (_) {}
    };
    if (!capRec || Boolean(capRec.get("used"))) {
      __recordLoginFail(c);
      return c.json(400, { ok: false, error: "captcha_expired", message: "验证码已失效，请点击图片刷新后重试" });
    }
    var capAge = -1;
    try {
      var capCts = String(capRec.get("created") || "").replace(" ", "T");
      capAge = Math.floor(new Date().getTime() / 1000) - Math.floor(new Date(capCts).getTime() / 1000);
    } catch (_) {}
    if (!(capAge >= 0 && capAge < 300)) {
      capConsume();
      __recordLoginFail(c);
      return c.json(400, { ok: false, error: "captcha_expired", message: "验证码已过期，请点击图片刷新后重试" });
    }
    if (String($security.equal(capAns, String(capRec.get("answer") || ""))) !== "true") {
      capConsume();
      __recordLoginFail(c);
      return c.json(400, { ok: false, error: "captcha_wrong", message: "验证码错误，请重新输入" });
    }
    capConsume();
    var rec = null;
    try {
      rec = $app.findFirstRecordByData(col, "email", account);
    } catch (_) {}
    if (!rec) {
      try {
        rec = $app.findFirstRecordByData(col, "email", account.toLowerCase());
      } catch (_) {}
    }
    if (!rec) {
      try {
        rec = $app.findFirstRecordByData(col, "username", account);
      } catch (_) {}
    }
    if (!rec || !__verifyPassword(password, String(rec.get("password_hash") || ""))) {
      __recordLoginFail(c);
      return c.json(401, { ok: false, error: "账号或密码错误" });
    }
    __clearLoginFail(c);
    var uid = String(rec.id);
    var username = String(rec.get("username") || "");
    var email = String(rec.get("email") || "");
    var balance = 0;
    try {
      var wcol = $app.findCollectionByNameOrId("pocket_wallet_users");
      var w = null;
      try {
        w = $app.findFirstRecordByData(wcol, "user", uid);
      } catch (_) {}
      if (w) balance = Number(w.get("balance")) || 0;
      else {
        w = new Record(wcol);
        w.set("user", uid);
        w.set("balance", 0);
        $app.save(w);
      }
    } catch (_) {}
    // 旧 sha256 密码登录成功后自动升级为加盐慢哈希
    var storedHash = String(rec.get("password_hash") || "");
    if (storedHash.length === 64 && /^[0-9a-f]{64}$/.test(storedHash)) {
      try {
        rec.set("password_hash", __hashPassword(password));
        $app.save(rec);
      } catch (_) {}
    }
    var token = __signToken(uid, 60 * 60 * 24 * 30);

    // 桌面端自动配置：auto_config=true 且该账号还没有 API Key 时，自动建一把并返回明文 sk-，
    // 桌面端拿到后直接填入，省去单独配置。网页登录（不带该参数）不主动建 key。
    var apiKeyFull = "",
      apiKeyPrefix = "",
      apiKeyId = "",
      autoCreated = false;
    try {
      var wantAuto = String(body.auto_config || "").toLowerCase() === "true";
      var anyKeys =
        $app.findRecordsByFilter("api_keys", "user={:u}", "-created", 1, 0, { u: uid }) || [];
      if (wantAuto && !anyKeys.length) {
        function __sh(s) {
          try {
            var b = $security.sha256(String(s || ""));
            var hx = "";
            for (var __i = 0; __i < b.length; __i++) {
              var __v = b[__i] & 255;
              var __h = __v.toString(16);
              if (__h.length < 2) __h = "0" + __h;
              hx += __h;
            }
            return hx;
          } catch (_) {
            return "";
          }
        }
        var __hx = String($security.randomStringWithAlphabet(32, "0123456789abcdef"));
        apiKeyFull = "sk-" + __hx;
        apiKeyPrefix = "sk-" + __hx.substring(0, 4) + "..." + __hx.substring(__hx.length - 4);
        var __ak = new Record($app.findCollectionByNameOrId("api_keys"));
        __ak.set("user", uid);
        __ak.set("display_name", "桌面端自动配置");
        __ak.set("key_prefix", apiKeyPrefix);
        __ak.set("key_hash", __sh(apiKeyFull));
        __ak.set("status", "enabled");
        __ak.set("total_quota", 0);
        __ak.set("used_quota", 0);
        __ak.set("group", "all");
        __ak.set("group_models", []);
        __ak.set("group_discount", 1.0);
        __ak.set("ip_whitelist", "");
        $app.save(__ak);
        apiKeyId = String(__ak.id || "");
        autoCreated = true;
      } else if (anyKeys.length) {
        apiKeyId = String(anyKeys[0].id || "");
        apiKeyPrefix = String(anyKeys[0].get("key_prefix") || "");
      }
    } catch (kerr) {
      var __km = String((kerr && kerr.message) || kerr);
      return c.json(500, {
        ok: false,
        error: "api_key_provision_failed",
        message: __km,
        fingerprint: __km.slice(0, 80),
      });
    }

    c.json(200, {
      ok: true,
      token: token,
      user: (function () {
        var __mb = {
          tier: "free",
          tier_name: "普通用户",
          expires_at: "",
          is_active: false,
          concurrency_limit: 3,
        };
        try {
          var __now = new Date().getTime();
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
            if (!/^(gold|platinum|diamond)$/.test(__ot)) continue;
            var __oe = String(__orders[__oi].get("expires_at") || "");
            var __oem = __oe ? new Date(__oe).getTime() : 0;
            if (!__oem || __oem <= __now) {
              var __ob = new Date(
                String(__orders[__oi].get("activated_at") || __orders[__oi].get("created") || ""),
              ).getTime();
              if (__ob) __oem = __ob + 2592000000;
            }
            if (!__oem || __oem <= __now) continue;
            __mb = {
              tier: "gold",
              tier_name: String(
                __orders[__oi].get("tier_name") ||
                  ("黄金会员"),
              ),
              expires_at: new Date(__oem).toISOString(),
              is_active: true,
              concurrency_limit: 20,
            };
            break;
          }
          if (!__mb.is_active) {
            var __lks =
              $app.findRecordsByFilter(
                "license_keys",
                "owner_user={:u} && status={:s}",
                "-expires_at",
                100,
                0,
                { u: uid, s: "active" },
              ) || [];
            for (var __li = 0; __li < __lks.length; __li++) {
              var __mn = String(__lks[__li].get("note") || "");
              var __mm = __mn.match(/^\[MEMBERSHIP:(gold|platinum|diamond)\]/);
              if (!__mm) continue;
              var __mlx = String(__lks[__li].get("expires_at") || "");
              var __mem = __mlx ? new Date(__mlx).getTime() : 0;
              if (!__mem || __mem <= __now) {
                var __mbase = new Date(
                  String(
                    __lks[__li].get("activated_at") ||
                      __lks[__li].get("generated_at") ||
                      __lks[__li].get("created") ||
                      "",
                  ),
                ).getTime();
                if (__mbase) __mem = __mbase + 2592000000;
              }
              if (!__mem || __mem <= __now) continue;
              var __mt = String(__mm[1]);
              __mb = {
                tier: "gold",
                tier_name:
                  "黄金会员",
                expires_at: new Date(__mem).toISOString(),
                is_active: true,
                concurrency_limit: 20,
              };
              break;
            }
          }
        } catch (_) {}
        return {
          id: uid,
          username: username,
          email: email,
          balance: balance,
          email_verified: true,
          membership_tier: __mb.tier,
          membership_tier_name: __mb.tier_name,
          membership_expires_at: __mb.expires_at,
          membership_active: __mb.is_active,
          concurrency_limit: __mb.concurrency_limit,
        };
      })(),
      api_config: {
        base_url: "/v1",
        api_key: apiKeyFull,
        api_key_id: apiKeyId,
        api_key_prefix: apiKeyPrefix,
        auto_created: autoCreated,
      },
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    c.json(500, { ok: false, error: m, message: m, fingerprint: m.slice(0, 80) });
  }
});

routerAdd("GET", "/api/auth/me", (c) => {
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
        var cc = $app.findCollectionByNameOrId("site_settings");
        var rc = new Record(cc);
        rc.set("key", "TOKEN_SECRET");
        rc.set("value", s);
        rc.set("group", "安全");
        $app.save(rc);
      } catch (e) {}
    }
    return s;
  };
  var __verifyToken = function (auth) {
    var parts = String(auth || "").split(".");
    if (parts.length !== 4) return "";
    var uid = parts[0],
      exp = parseInt(parts[1], 10),
      sig = parts[2],
      nonce = parts[3];
    var now = Math.floor(new Date().getTime() / 1000);
    if (!uid || !exp || exp < now) return "";
    var ex = String(
      $security.hs256(String(uid) + "." + String(exp) + "." + String(nonce), __douyaTokSec()),
    );
    if (!$security.equal(ex, String(sig))) return "";
    return String(uid);
  };
  try {
    var auth = "";
    try {
      var ri = c.requestInfo ? c.requestInfo() : null;
      var h = ri.headers || ri.header || {};
      auth = String(
        h["x_douya_token"] ||
          h["x-douya-token"] ||
          h["X-Douya-Token"] ||
          h["authorization"] ||
          h["Authorization"] ||
          "",
      ).replace(/^Bearer\s+/i, "");
    } catch (_) {}
    var uid = __verifyToken(auth);
    if (!uid) return c.json(401, { ok: false, error: "未登录" });
    var col = $app.findCollectionByNameOrId("douya_users");
    var rec = null;
    try {
      rec = $app.findRecordById(col, uid);
    } catch (_) {
      return c.json(401, { ok: false, error: "账号不存在" });
    }
    if (!rec) return c.json(401, { ok: false, error: "账号不存在" });
    var balance = 0;
    try {
      var wcol = $app.findCollectionByNameOrId("pocket_wallet_users");
      var w = null;
      try {
        w = $app.findFirstRecordByData(wcol, "user", uid);
      } catch (_) {}
      if (w) balance = Number(w.get("balance")) || 0;
    } catch (_) {}
    var membership = {
      tier: "free",
      tier_name: "普通用户",
      expires_at: "",
      is_active: false,
      concurrency_limit: 3,
    };
    try {
      var nowMs = new Date().getTime();
      var orders =
        $app.findRecordsByFilter(
          "douya_membership_orders",
          "rh_user_id={:u} && status={:s}",
          "-expires_at",
          100,
          0,
          { u: uid, s: "activated" },
        ) || [];
      for (var oi = 0; oi < orders.length; oi++) {
        var orderTier = String(orders[oi].get("tier") || "");
        if (!/^(gold|platinum|diamond)$/.test(orderTier)) continue;
        var orderExpiresAt = String(orders[oi].get("expires_at") || "");
        var orderExpiresMs = orderExpiresAt ? new Date(orderExpiresAt).getTime() : 0;
        if (!orderExpiresMs || orderExpiresMs <= nowMs) {
          var orderBase = new Date(
            String(orders[oi].get("activated_at") || orders[oi].get("created") || ""),
          ).getTime();
          if (orderBase) orderExpiresMs = orderBase + 2592000000;
        }
        if (!orderExpiresMs || orderExpiresMs <= nowMs) continue;
        membership = {
          tier: "gold",
          tier_name: String(
            orders[oi].get("tier_name") ||
              ("黄金会员"),
          ),
          expires_at: new Date(orderExpiresMs).toISOString(),
          is_active: true,
          concurrency_limit: 20,
        };
        break;
      }
      if (!membership.is_active) {
        var memberships =
          $app.findRecordsByFilter(
            "license_keys",
            "owner_user={:u} && status={:s}",
            "-expires_at",
            100,
            0,
            { u: uid, s: "active" },
          ) || [];
        for (var mi = 0; mi < memberships.length; mi++) {
          var membershipNote = String(memberships[mi].get("note") || "");
          var membershipMatch = membershipNote.match(/^\[MEMBERSHIP:(gold|platinum|diamond)\]/);
          if (!membershipMatch) continue;
          var membershipExpiresAt = String(memberships[mi].get("expires_at") || "");
          var membershipExpiresMs = membershipExpiresAt
            ? new Date(membershipExpiresAt).getTime()
            : 0;
          if (!membershipExpiresMs || membershipExpiresMs <= nowMs) {
            var membershipBase = new Date(
              String(
                memberships[mi].get("activated_at") ||
                  memberships[mi].get("generated_at") ||
                  memberships[mi].get("created") ||
                  "",
              ),
            ).getTime();
            if (membershipBase) membershipExpiresMs = membershipBase + 2592000000;
          }
          if (!membershipExpiresMs || membershipExpiresMs <= nowMs) continue;
          var membershipTier = String(membershipMatch[1]);
          membership = {
            tier: "gold",
            tier_name:
              "黄金会员",
            expires_at: new Date(membershipExpiresMs).toISOString(),
            is_active: true,
            concurrency_limit: 20,
          };
          break;
        }
      }
    } catch (_) {}
    var __phoneStr = "";
    try { __phoneStr = String(rec.get("phone") || ""); } catch (_) { __phoneStr = ""; }
    c.json(200, {
      ok: true,
      user: {
        id: uid,
        username: String(rec.get("username")),
        email: String(rec.get("email")),
        phone: __phoneStr,
        balance: balance,
        email_verified: true,
        membership_tier: membership.tier,
        membership_tier_name: membership.tier_name,
        membership_expires_at: membership.expires_at,
        membership_active: membership.is_active,
        concurrency_limit: membership.concurrency_limit,
      },
      membership: membership,
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    c.json(500, { ok: false, error: m, message: m, fingerprint: m.slice(0, 80) });
  }
});

routerAdd("GET", "/api/auth/ping", (c) => {
  try {
    c.json(200, { ok: true, v: "2026-08-03" });
  } catch (e) {
    var m = String((e && e.message) || e);
    c.json(500, { error: "ping_err", message: m, fingerprint: m.slice(0, 80) });
  }
});

// 桌面客户端配置接口：客户端首次填写 Base URL + Key 后会 GET /api/douya/config 校验。
// 返回 ok:true 即视为校验通过；不强制鉴权，让客户端能先拿到配置再进入登录流程。
routerAdd("GET", "/api/douya/config", (c) => {
  try {
    c.json(200, {
      ok: true,
      name: "豆芽AI",
      version: "2026-08-03",
      // 告知客户端后续接口的相对前缀（与网关 __pb 透传保持一致）
      api_prefix: "/",
      // 是否支持「主账号」可选登录（客户端 UI 上那个账号/密码框）
      account_login: true,
      // 文案
      site_name: "豆芽AI",
    });
  } catch (e) {
    var m = String((e && e.message) || e);
    c.json(500, { ok: false, error: "config_err", message: m, fingerprint: m.slice(0, 80) });
  }
});

// 桌面客户端可选「主账号登录」时调用：复用 /api/auth/login 同一套账号体系。
// 既支持 query token（?key=sk-xxx），也支持 Authorization: Bearer sk-xxx。
routerAdd("POST", "/api/douya/account-login", (c) => {
  var __verifyPassword = function (p, st) {
    st = String(st || "");
    if (st.indexOf("pbkdf2$") === 0) {
      var pp = st.split("$");
      if (pp.length !== 4) return false;
      var it = parseInt(pp[1], 10) || 0;
      var h = String(p) + ":" + pp[2];
      for (var i = 0; i < it; i++) h = String($security.sha256(h));
      return $security.equal(h, pp[3]);
    }
    if (st.length === 64 && /^[0-9a-f]{64}$/.test(st)) {
      return $security.equal(String($security.sha256(p)), st);
    }
    return false;
  };
  var __loginLocked = function (cc) {
    var ip = String(cc.request.remoteAddr || "").split(":")[0] || "unknown";
    var now = Math.floor(new Date().getTime() / 1000);
    var k = "login_fail:" + ip;
    var st2 = $app.store();
    var rc = st2.has(k) ? st2.get(k) : null;
    if (rc && rc.lockedUntil && now < rc.lockedUntil) return rc.lockedUntil - now;
    return 0;
  };
  var __recordLoginFail = function (cc) {
    try {
      var ip = String(cc.request.remoteAddr || "").split(":")[0] || "unknown";
      var now = Math.floor(new Date().getTime() / 1000);
      var k = "login_fail:" + ip;
      var st2 = $app.store();
      var fr = st2.has(k) ? st2.get(k) : { count: 0 };
      fr.count = (fr.count || 0) + 1;
      if (fr.count >= 10) {
        fr.lockedUntil = now + 900;
        fr.count = 0;
      }
      st2.set(k, fr);
    } catch (e) {}
  };
  var __clearLoginFail = function (cc) {
    try {
      var ip = String(cc.request.remoteAddr || "").split(":")[0] || "unknown";
      $app.store().remove("login_fail:" + ip);
    } catch (e) {}
  };
  try {
    var ri = c.requestInfo ? c.requestInfo() : null;
    var h = (ri && (ri.headers || ri.header)) || {};
    var q = (ri && ri.query) || {};
    var body = (ri && ri.body) || {};
    var account = String(body.account || body.username || body.email || q.account || "").trim();
    var password = String(body.password || q.password || "");
    if (!account || !password) return c.json(400, { ok: false, error: "账号和密码不能为空" });
    var wait = __loginLocked(c);
    if (wait > 0)
      return c.json(429, {
        ok: false,
        error: "locked",
        message: "登录失败次数过多，请 " + wait + " 秒后再试",
      });
    var col = $app.findCollectionByNameOrId("douya_users");
    var rec = null;
    try {
      rec = $app.findFirstRecordByData(col, "email", account);
    } catch (_) {}
    if (!rec) {
      try {
        rec = $app.findFirstRecordByData(col, "email", account.toLowerCase());
      } catch (_) {}
    }
    if (!rec) {
      try {
        rec = $app.findFirstRecordByData(col, "username", account);
      } catch (_) {}
    }
    if (!rec || !__verifyPassword(password, String(rec.get("password_hash") || ""))) {
      __recordLoginFail(c);
      return c.json(401, { ok: false, error: "账号或密码错误" });
    }
    __clearLoginFail(c);
    var uid = String(rec.id);

    // ===== 焕影 APP：注册码拦截 + 设备绑定 + 单设备登录 =====
    // 桌面客户端登录时会带 registration_code 和 device_id（主板+CPU 指纹）。
    // 网页控制台登录不带这两个字段，保持原有流程不受影响。
    var regCode = String(body.registration_code || body.code || q.registration_code || q.code || "")
      .trim()
      .toUpperCase();
    var deviceId = String(
      body.device_id ||
        body.machine_id ||
        q.device_id ||
        q.machine_id ||
        h["x-device-id"] ||
        h["X-Device-Id"] ||
        "",
    ).trim();
    var isAppLogin = !!(
      regCode ||
      deviceId ||
      String(body.client || q.client || "").toLowerCase() === "huanying"
    );
    if (isAppLogin) {
      if (!regCode)
        return c.json(400, {
          ok: false,
          error: "registration_code_required",
          message: "请输入注册码",
        });
      if (!deviceId)
        return c.json(400, {
          ok: false,
          error: "device_id_required",
          message: "无法获取设备标识，请检查客户端权限",
        });
      // 注册码校验
      var __lic = null;
      try {
        __lic = $app.findFirstRecordByData("license_keys", "code", regCode);
      } catch (_) {
        __lic = null;
      }
      if (!__lic)
        return c.json(404, { ok: false, error: "license_not_found", message: "注册码不存在" });
      var __lstatus = String(__lic.get("status") || "unused");
      if (__lstatus === "revoked")
        return c.json(403, { ok: false, error: "license_revoked", message: "注册码已作废" });
      var __nowMs = new Date().getTime();
      var __expRaw = String(__lic.get("expires_at") || "");
      var __expMs = __expRaw ? new Date(__expRaw).getTime() : 0;
      if (__expMs && __expMs <= __nowMs) {
        try {
          __lic.set("status", "expired");
          $app.save(__lic);
        } catch (_) {}
        return c.json(403, {
          ok: false,
          error: "license_expired",
          message: "注册码已到期，请续费或购买新注册码",
        });
      }
      var __licOwner = String(__lic.get("owner_user") || "");
      if (__licOwner && __licOwner !== uid) {
        return c.json(403, {
          ok: false,
          error: "license_bound_other_account",
          message: "该注册码已绑定其他豆芽账号",
        });
      }
      var __boundMachine = String(__lic.get("machine_id") || "");
      if (__lstatus === "active" && __boundMachine && __boundMachine !== deviceId) {
        return c.json(403, {
          ok: false,
          error: "license_bound_another_machine",
          message: "该注册码已绑定其他电脑，请先解绑",
          bound_machine: __boundMachine,
          current_machine: deviceId,
          need_unbind: true,
        });
      }
      // 单设备登录：该账号已在其他设备登录则拒绝
      var __acctMachine = String(rec.get("app_machine_id") || "");
      if (__acctMachine && __acctMachine !== deviceId) {
        return c.json(403, {
          ok: false,
          error: "account_logged_in_elsewhere",
          message: "该账号已在其他设备登录，请先在原设备退出或联系客服",
          current_machine: deviceId,
          bound_machine: __acctMachine,
        });
      }
      // 首次绑定：写入归属账号 + 机器码 + 激活有效期
      if (!__licOwner) {
        __lic.set("owner_user", uid);
        __lic.set("owner_name", String(rec.get("username") || rec.get("email") || account));
      }
      if (!__boundMachine) {
        var __activatedRaw = String(__lic.get("activated_at") || "");
        if (!__activatedRaw) {
          var __dur = String(__lic.get("duration") || "");
          var __durMs = 0;
          if (__dur === "1d") __durMs = 86400000;
          else if (__dur === "1w") __durMs = 604800000;
          else if (__dur === "1m") __durMs = 2592000000;
          else if (__dur === "1y") __durMs = 31536000000;
          if (!__durMs)
            return c.json(500, {
              ok: false,
              error: "invalid_license_duration",
              message: "注册码有效期配置错误",
              fingerprint: "invalid_license_duration",
            });
          __lic.set("activated_at", new Date(__nowMs).toISOString());
          __lic.set("expires_at", new Date(__nowMs + __durMs).toISOString());
        }
        __lic.set("machine_id", deviceId);
        __lic.set("status", "active");
      }
      $app.save(__lic);
      // 账号记录当前设备（用于单设备登录校验）
      try {
        rec.set("app_machine_id", deviceId);
        $app.save(rec);
      } catch (_) {}
    }

    // ===== 会员码「免账号激活」登录后自动补发权益 =====
    // 会员码可先凭「码+本机」激活（/api/license/verify），激活时不归属任何账号；
    // 用户在本机登录豆芽账号后，这里自动把这些会员码认领到该账号：回填归属、
    // 幂等补建会员订单、按等级补齐上游通道。全程幂等，任何失败都不阻断登录。
    if (deviceId) {
      try {
        // 只有黄金会员一档：任意历史会员码都补建为黄金订单（2026-11-18 起不再自动补齐上游通道）
        var __mcRank = { gold: 1, platinum: 1, diamond: 1 };
        var __mcTierName = function () {
          return "黄金会员";
        };
        var __mcHighest = "";
        var __mcDevLicenses =
          $app.findRecordsByFilter(
            "license_keys",
            "machine_id={:d} && status={:s}",
            "-expires_at",
            20,
            0,
            { d: deviceId, s: "active" },
          ) || [];
        for (var __mci = 0; __mci < __mcDevLicenses.length; __mci++) {
          var __mcRec = __mcDevLicenses[__mci];
          var __mcM = String(__mcRec.get("note") || "").match(
            /^\[MEMBERSHIP:(gold|platinum|diamond)\]/,
          );
          if (!__mcM) continue;
          var __mcTier = String(__mcM[1]);
          var __mcOwner = String(__mcRec.get("owner_user") || "");
          if (__mcOwner && __mcOwner !== uid) continue; // 已归属其他账号，无权认领
          if (!__mcOwner) {
            __mcRec.set("owner_user", uid);
            __mcRec.set("owner_name", String(rec.get("username") || rec.get("email") || uid));
            $app.save(__mcRec);
          }
          var __mcLicId = String(__mcRec.id || "");
          var __mcExistOrd =
            $app.findRecordsByFilter(
              "douya_membership_orders",
              "license_id={:lid}",
              "-created",
              1,
              0,
              { lid: __mcLicId },
            ) || [];
          if (!__mcExistOrd.length) {
            var __mcOrd = new Record($app.findCollectionByNameOrId("douya_membership_orders"));
            __mcOrd.set("rh_user_id", uid);
            __mcOrd.set("tier", "gold");
            __mcOrd.set("tier_name", __mcTierName(__mcTier));
            __mcOrd.set("amount", 99);
            __mcOrd.set("status", "activated");
            __mcOrd.set("registration_code", String(__mcRec.get("code") || ""));
            __mcOrd.set("license_id", __mcLicId);
            __mcOrd.set("transaction_id", "membership:" + __mcLicId);
            __mcOrd.set("activated_at", String(__mcRec.get("activated_at") || ""));
            __mcOrd.set("expires_at", String(__mcRec.get("expires_at") || ""));
            $app.save(__mcOrd);
          }
          if ((__mcRank[__mcTier] || 0) > (__mcRank[__mcHighest] || 0)) __mcHighest = __mcTier;
        }
        // 以本账号全部有效会员订单为准复核最高等级（含在其它设备激活的情况）
        var __mcNowMs = new Date().getTime();
        var __mcAllOrd =
          $app.findRecordsByFilter(
            "douya_membership_orders",
            "rh_user_id={:u} && status={:s}",
            "-expires_at",
            50,
            0,
            { u: uid, s: "activated" },
          ) || [];
        for (var __mco = 0; __mco < __mcAllOrd.length; __mco++) {
          var __mcOt = String(__mcAllOrd[__mco].get("tier") || "");
          var __mcOx = new Date(String(__mcAllOrd[__mco].get("expires_at") || "")).getTime();
          if (!/^(gold|platinum|diamond)$/.test(__mcOt) || !__mcOx || __mcOx <= __mcNowMs) continue;
          if ((__mcRank[__mcOt] || 0) > (__mcRank[__mcHighest] || 0)) __mcHighest = __mcOt;
        }
        // 2026-11-18：会员码激活自动补 key 方案已删除；通道由管理员统一配置。
      } catch (__mcErr) {
        try {
          $app
            .logger()
            .error(
              "membership code claim on login failed uid=" +
                uid +
                ": " +
                String((__mcErr && __mcErr.message) || __mcErr),
            );
        } catch (_) {}
      }
    }

    // 若请求带了 sk- key，记录该 key 最后使用时间
    var rawKey = String(
      h["x-api-key"] || h["X-Api-Key"] || h["authorization"] || h["Authorization"] || q.key || "",
    )
      .replace(/^Bearer\s+/i, "")
      .trim();
    if (rawKey) {
      try {
        var kh0 = "";
        try {
          var bytes0 = $security.sha256(rawKey);
          for (var bi0 = 0; bi0 < bytes0.length; bi0++) {
            var v0 = bytes0[bi0] & 255;
            var hh0 = v0.toString(16);
            if (hh0.length < 2) hh0 = "0" + hh0;
            kh0 += hh0;
          }
        } catch (_) {
          kh0 = String($security.sha256(rawKey));
        }
        var keyRec0 = null;
        try {
          keyRec0 = $app.findFirstRecordByData("api_keys", "key_hash", kh0);
        } catch (_) {}
        if (keyRec0 && String(keyRec0.get("status") || "enabled") === "enabled") {
          keyRec0.set("last_used_at", new Date().toISOString());
          $app.save(keyRec0);
        }
      } catch (_) {}
    }

    // 自动关联 API 配置：桌面端首次登录（auto_config=true）时，若该账号还没有 API Key 就自动建一把，
    // 并把完整 sk- 返回给客户端自动填入；已有 key 时只回传前缀，无需用户单独去控制台配置。
    var apiKeyFull = "";
    var apiKeyPrefix = "";
    var apiKeyId = "";
    try {
      var anyKeys =
        $app.findRecordsByFilter("api_keys", "user={:u}", "-created", 1, 0, { u: uid }) || [];
      var wantProvision = String(body.auto_config || q.auto_config || "").toLowerCase() === "true";
      if (wantProvision && !anyKeys.length) {
        function __shaHex(s) {
          try {
            var b = $security.sha256(String(s || ""));
            var hx = "";
            for (var __i = 0; __i < b.length; __i++) {
              var __v = b[__i] & 0xff;
              var __h = __v.toString(16);
              if (__h.length < 2) __h = "0" + __h;
              hx += __h;
            }
            return hx;
          } catch (_) {
            return "";
          }
        }
        var __hex = String($security.randomStringWithAlphabet(32, "0123456789abcdef"));
        apiKeyFull = "sk-" + __hex;
        apiKeyPrefix = "sk-" + __hex.substring(0, 4) + "..." + __hex.substring(__hex.length - 4);
        var __ak = new Record($app.findCollectionByNameOrId("api_keys"));
        __ak.set("user", uid);
        __ak.set("display_name", "桌面端自动配置");
        __ak.set("key_prefix", apiKeyPrefix);
        __ak.set("key_hash", __shaHex(apiKeyFull));
        __ak.set("status", "enabled");
        __ak.set("total_quota", 0);
        __ak.set("used_quota", 0);
        __ak.set("group", "all");
        __ak.set("group_models", []);
        __ak.set("group_discount", 1.0);
        __ak.set("ip_whitelist", "");
        $app.save(__ak);
        apiKeyId = String(__ak.id || "");
      } else if (anyKeys.length) {
        apiKeyId = String(anyKeys[0].id || "");
        apiKeyPrefix = String(anyKeys[0].get("key_prefix") || "");
      }
    } catch (kerr) {
      var __kmsg = String((kerr && kerr.message) || kerr);
      return c.json(500, {
        ok: false,
        error: "api_key_provision_failed",
        message: __kmsg,
        fingerprint: __kmsg.slice(0, 80),
      });
    }

    var __bal = 0;
    try {
      var __w = null;
      try {
        __w = $app.findFirstRecordByData(
          $app.findCollectionByNameOrId("pocket_wallet_users"),
          "user",
          uid,
        );
      } catch (_) {}
      if (__w) __bal = Number(__w.get("balance")) || 0;
    } catch (_) {}
    var __mb = {
      tier: "free",
      tier_name: "普通用户",
      expires_at: "",
      is_active: false,
      concurrency_limit: 3,
    };
    try {
      var __now = new Date().getTime();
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
        if (!/^(gold|platinum|diamond)$/.test(__ot)) continue;
        var __oe = String(__orders[__oi].get("expires_at") || "");
        var __oem = __oe ? new Date(__oe).getTime() : 0;
        if (!__oem || __oem <= __now) {
          var __ob = new Date(
            String(__orders[__oi].get("activated_at") || __orders[__oi].get("created") || ""),
          ).getTime();
          if (__ob) __oem = __ob + 2592000000;
        }
        if (!__oem || __oem <= __now) continue;
        __mb = {
          tier: "gold",
          tier_name: String(
            __orders[__oi].get("tier_name") ||
              ("黄金会员"),
          ),
          expires_at: new Date(__oem).toISOString(),
          is_active: true,
          concurrency_limit: 20,
        };
        break;
      }
      if (!__mb.is_active) {
        var __lks =
          $app.findRecordsByFilter(
            "license_keys",
            "owner_user={:u} && status={:s}",
            "-expires_at",
            100,
            0,
            { u: uid, s: "active" },
          ) || [];
        for (var __li = 0; __li < __lks.length; __li++) {
          var __mn = String(__lks[__li].get("note") || "");
          var __mm = __mn.match(/^\[MEMBERSHIP:(gold|platinum|diamond)\]/);
          if (!__mm) continue;
          var __mlx = String(__lks[__li].get("expires_at") || "");
          var __mem = __mlx ? new Date(__mlx).getTime() : 0;
          if (!__mem || __mem <= __now) {
            var __mbase = new Date(
              String(
                __lks[__li].get("activated_at") ||
                  __lks[__li].get("generated_at") ||
                  __lks[__li].get("created") ||
                  "",
              ),
            ).getTime();
            if (__mbase) __mem = __mbase + 2592000000;
          }
          if (!__mem || __mem <= __now) continue;
          var __mt = String(__mm[1]);
          __mb = {
            tier: "gold",
            tier_name: "黄金会员",
            expires_at: new Date(__mem).toISOString(),
            is_active: true,
            concurrency_limit: 20,
          };
          break;
        }
      }
    } catch (_) {}
    // 签发登录 token
    var __tokenSec = (function () {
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
    })();
    var __tokenExp = Math.floor(new Date().getTime() / 1000) + 60 * 60 * 24 * 30;
    var __tokenNonce = String($security.randomStringWithAlphabet(24, "0123456789abcdef"));
    var __tokenSig = String(
      $security.hs256(uid + "." + __tokenExp + "." + __tokenNonce, __tokenSec),
    );
    var __token = uid + "." + __tokenExp + "." + __tokenSig + "." + __tokenNonce;
    c.json(200, {
      ok: true,
      token: __token,
      user: {
        id: uid,
        username: String(rec.get("username") || ""),
        email: String(rec.get("email") || ""),
        balance: __bal,
        email_verified: true,
        membership_tier: __mb.tier,
        membership_tier_name: __mb.tier_name,
        membership_expires_at: __mb.expires_at,
        membership_active: __mb.is_active,
        concurrency_limit: __mb.concurrency_limit,
      },
      // 桌面端自动配置所需信息：base_url + 完整 api_key（首次自动创建时返回）
      api_config: {
        base_url: "/v1",
        api_key: apiKeyFull,
        api_key_id: apiKeyId,
        api_key_prefix: apiKeyPrefix,
        auto_created: !!apiKeyFull,
      },
    });
  } catch (e) {
    var m = String((e && e.message) || e);
    c.json(500, { ok: false, error: "login_err", message: m, fingerprint: m.slice(0, 80) });
  }
});
// 安全说明：原 debug-headers / debug-token / debug-body 路由会泄露 token 签名细节，已移除。

// ---------- POST /api/douya/unbind-device ----------
// 焕影 APP 更换电脑时调用：校验注册码归属账号 → 扣该账号豆芽钱包 10 元 → 清除设备绑定。
// 解绑成功后客户端会用 new_device_id 重新走 account-login 完成新设备绑定。
routerAdd("POST", "/api/douya/unbind-device", (c) => {
  try {
    var body = (c.requestInfo && c.requestInfo().body) || {};
    var username = String(body.username || body.account || "").trim();
    var regCode = String(body.registration_code || body.code || "")
      .trim()
      .toUpperCase();
    var newDeviceId = String(body.new_device_id || body.device_id || "").trim();
    if (!username || !regCode)
      return c.json(400, { ok: false, error: "missing_params", message: "缺少账号或注册码" });

    // 查注册码
    var lic = null;
    try {
      lic = $app.findFirstRecordByData("license_keys", "code", regCode);
    } catch (_) {
      lic = null;
    }
    if (!lic)
      return c.json(404, { ok: false, error: "license_not_found", message: "注册码不存在" });
    if (String(lic.get("status") || "") === "revoked")
      return c.json(400, { ok: false, error: "license_revoked", message: "注册码已作废" });
    var ownerUser = String(lic.get("owner_user") || "");
    var ownerName = String(lic.get("owner_name") || "");

    // 校验账号归属：注册码必须已绑定到该 username 对应的账号
    var ucol = $app.findCollectionByNameOrId("douya_users");
    var urec = null;
    try {
      urec = $app.findFirstRecordByData(ucol, "username", username);
    } catch (_) {
      urec = null;
    }
    if (!urec) {
      try {
        urec = $app.findFirstRecordByData(ucol, "email", username);
      } catch (_) {
        urec = null;
      }
    }
    if (!urec)
      return c.json(404, { ok: false, error: "account_not_found", message: "豆芽账号不存在" });
    var uid = String(urec.id);
    if (ownerUser && ownerUser !== uid) {
      return c.json(403, {
        ok: false,
        error: "license_owner_mismatch",
        message: "该注册码不属于此账号",
      });
    }
    if (!ownerUser) {
      // 注册码还没归属账号，直接绑定到当前账号
      lic.set("owner_user", uid);
      lic.set("owner_name", String(urec.get("username") || username));
      ownerUser = uid;
    }

    // 扣钱包 10 元（原子事务）
    var newBalance = 0;
    $app.runInTransaction(function (txApp) {
      var wcol = txApp.findCollectionByNameOrId("pocket_wallet_users");
      var w = null;
      try {
        w = txApp.findFirstRecordByData(wcol, "user", ownerUser);
      } catch (_) {
        w = null;
      }
      if (!w) throw new Error("wallet_not_found");
      var cur = Math.round(Number(w.get("balance") || 0) * 100) / 100;
      if (cur < 10) throw new Error("insufficient_balance");
      newBalance = Math.round((cur - 10) * 100) / 100;
      w.set("balance", newBalance);
      txApp.save(w);
      var tcol = txApp.findCollectionByNameOrId("transactions");
      var t = new Record(tcol);
      t.set("user", ownerUser);
      t.set("type", "consume");
      t.set("amount", 10);
      t.set(
        "remark",
        "[换机解绑] 注册码 " + regCode + (newDeviceId ? " → " + newDeviceId.substring(0, 64) : ""),
      );
      txApp.save(t);
      // 清注册码设备绑定
      var txLic = txApp.findRecordById("license_keys", String(lic.id || ""));
      txLic.set("machine_id", "");
      if (String(txLic.get("activated_at") || "")) txLic.set("status", "active");
      else txLic.set("status", "unused");
      txLic.set("last_unbound_at", new Date().toISOString());
      txLic.set("unbind_count", Number(txLic.get("unbind_count") || 0) + 1);
      txApp.save(txLic);
      // 清账号设备绑定
      try {
        var txUser = txApp.findRecordById("douya_users", uid);
        txUser.set("app_machine_id", "");
        txApp.save(txUser);
      } catch (_) {}
    });

    return c.json(200, {
      ok: true,
      code: regCode,
      charged: 10,
      new_balance: newBalance,
      owner_name: String(urec.get("username") || ownerName || username),
      unbind_count: Number(lic.get("unbind_count") || 0) + 1,
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    if (m === "insufficient_balance")
      return c.json(402, {
        ok: false,
        error: "insufficient_balance",
        message: "豆芽AI余额不足10元，无法解绑",
      });
    if (m === "wallet_not_found")
      return c.json(402, {
        ok: false,
        error: "wallet_not_found",
        message: "账号钱包未初始化，请先登录一次",
      });
    return c.json(500, {
      ok: false,
      error: "unbind_failed",
      message: m,
      fingerprint: m.substring(0, 80),
    });
  }
});

// ---------- POST /api/douya/verify-registration-code ----------
// 焕影 APP 启动 / 会员过期时调用：校验注册码是否有效、是否绑定当前设备。
// 同一台机器（device_id 一致）退出后再次验证必须放行；绑定了别的机器才拒绝并提示解绑。
// 注册码尚未绑定任何机器时，自动绑定到当前设备（首次激活）。
routerAdd("POST", "/api/douya/verify-registration-code", (c) => {
  try {
    var body = (c.requestInfo && c.requestInfo().body) || {};
    var code = String(body.code || body.registration_code || "")
      .trim()
      .toUpperCase();
    var deviceId = String(body.device_id || body.machine_id || "").trim();
    if (!code || !deviceId) {
      return c.json(400, { ok: false, error: "missing_params", message: "缺少注册码或设备标识" });
    }
    var rec = null;
    try {
      rec = $app.findFirstRecordByData("license_keys", "code", code);
    } catch (_) {
      rec = null;
    }
    if (!rec)
      return c.json(404, { ok: false, error: "license_not_found", message: "注册码不存在" });

    var status = String(rec.get("status") || "unused");
    if (status === "revoked")
      return c.json(403, {
        ok: false,
        error: "license_revoked",
        message: "注册码已作废",
        status: status,
      });

    var nowMs = new Date().getTime();
    var expiresRaw = String(rec.get("expires_at") || "");
    var expiresMs = expiresRaw ? new Date(expiresRaw).getTime() : 0;
    if (expiresMs && expiresMs <= nowMs) {
      try {
        rec.set("status", "expired");
        $app.save(rec);
      } catch (_) {}
      return c.json(403, {
        ok: false,
        error: "license_expired",
        message: "注册码已到期，请续费或购买新注册码",
        status: "expired",
        expires_at: expiresRaw,
      });
    }

    var boundMachine = String(rec.get("machine_id") || "");
    // 已绑定其他设备 → 拒绝，提示换机解绑
    if (status === "active" && boundMachine && boundMachine !== deviceId) {
      return c.json(403, {
        ok: false,
        error: "license_bound_another_machine",
        message: "该注册码已绑定其他电脑，请先解绑",
        status: status,
        bound_machine: boundMachine,
        current_machine: deviceId,
        need_unbind: true,
      });
    }

    // 未绑定机器 → 首次激活，绑定到当前设备
    if (!boundMachine) {
      var activatedRaw = String(rec.get("activated_at") || "");
      if (!activatedRaw) {
        var dur = String(rec.get("duration") || "");
        var durMs = 0;
        if (dur === "1d") durMs = 86400000;
        else if (dur === "1w") durMs = 604800000;
        else if (dur === "1m") durMs = 2592000000;
        else if (dur === "1y") durMs = 31536000000;
        if (!durMs)
          return c.json(500, {
            ok: false,
            error: "invalid_license_duration",
            message: "注册码有效期配置错误",
            fingerprint: "invalid_license_duration",
          });
        rec.set("activated_at", new Date(nowMs).toISOString());
        rec.set("expires_at", new Date(nowMs + durMs).toISOString());
      }
      rec.set("machine_id", deviceId);
      rec.set("status", "active");
      $app.save(rec);
      status = "active";
      boundMachine = deviceId;
    }

    return c.json(200, {
      ok: true,
      valid: true,
      status: status,
      machine_id: boundMachine,
      current_machine: deviceId,
      expires_at: String(rec.get("expires_at") || expiresRaw),
      owner_name: String(rec.get("owner_name") || ""),
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, {
      ok: false,
      error: "verify_failed",
      message: m,
      fingerprint: m.substring(0, 80),
    });
  }
});
