// 管理员后台 API

routerAdd("GET", "/api/admin/ping", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
    if (String(pwd) !== String(expected)) return c.json(401, { error: "wrong_password" });
    return c.json(200, { ok: true });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

routerAdd("POST", "/api/admin/login", function (c) {
  try {
    var body = c.requestInfo().body || {};
    var account = String(body.account || body.username || "").trim();
    var pwd = String(body.password || "");
    // 防爆破：按 IP 记录失败次数，5 次失败锁定 15 分钟
    var remote = String(c.request.remoteAddr || "");
    var clientIp = remote.split(":")[0] || "unknown";
    var now = Math.floor(new Date().getTime() / 1000);
    var LOCK_WINDOW = 15 * 60;
    var MAX_FAILS = 5;
    var st = $app.store();
    var failKey = "admin_fail:" + clientIp;
    var failRec = st.has(failKey) ? st.get(failKey) : null;
    if (failRec && failRec.lockedUntil && now < failRec.lockedUntil) {
      var wait = failRec.lockedUntil - now;
      return c.json(429, {
        ok: false,
        error: "locked",
        message: "登录失败次数过多，请 " + wait + " 秒后再试",
      });
    }
    function recordFail() {
      try {
        var fr = st.has(failKey) ? st.get(failKey) : { count: 0, firstAt: now };
        fr.count = (fr.count || 0) + 1;
        if (fr.count >= MAX_FAILS) {
          fr.lockedUntil = now + LOCK_WINDOW;
          fr.count = 0;
        }
        st.set(failKey, fr);
      } catch (_) {}
    }
    function clearFail() {
      try {
        st.remove(failKey);
      } catch (_) {}
    }
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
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
      recordFail();
      return c.json(400, { ok: false, error: "captcha_expired", message: "验证码已失效，请点击图片刷新后重试" });
    }
    var capAge = -1;
    try {
      var capCts = String(capRec.get("created") || "").replace(" ", "T");
      capAge = Math.floor(new Date().getTime() / 1000) - Math.floor(new Date(capCts).getTime() / 1000);
    } catch (_) {}
    if (!(capAge >= 0 && capAge < 300)) {
      capConsume();
      recordFail();
      return c.json(400, { ok: false, error: "captcha_expired", message: "验证码已过期，请点击图片刷新后重试" });
    }
    if (String($security.equal(capAns, String(capRec.get("answer") || ""))) !== "true") {
      capConsume();
      recordFail();
      return c.json(400, { ok: false, error: "captcha_wrong", message: "验证码错误，请重新输入" });
    }
    capConsume();
    var expectedAccount = String($os.getenv("ADMIN_ACCOUNT") || "admin").trim().toLowerCase();
    if (account.toLowerCase() !== expectedAccount) {
      recordFail();
      return c.json(401, { ok: false, error: "wrong_account", message: "账号或密码错误" });
    }
    if (!pwd || !$security.equal(pwd, expected)) {
      recordFail();
      return c.json(401, { ok: false, error: "wrong_password", message: "账号或密码错误" });
    }
    clearFail();
    return c.json(200, { ok: true, account: expectedAccount });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, {
      ok: false,
      error: "internal",
      message: msg,
      fingerprint: msg.substring(0, 80),
    });
  }
});

routerAdd("GET", "/api/admin/stats", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
    if (String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var users =
      $app.findRecordsByFilter("pocket_wallet_users", "1=1", "-created", 0, 0, null) || [];
    var totalBalance = 0;
    for (var wi = 0; wi < users.length; wi++) totalBalance += Number(users[wi].get("balance")) || 0;
    var charges = $app.findRecordsByFilter("transactions", "type = {:t}", "-created", 0, 0, {
      t: "charge",
    });
    var totalCharge = 0;
    for (var i = 0; i < charges.length; i++) totalCharge += Number(charges[i].get("amount")) || 0;
    var consumes = $app.findRecordsByFilter("transactions", "type = {:t}", "-created", 0, 0, {
      t: "consume",
    });
    var grossConsume = 0;
    for (var i = 0; i < consumes.length; i++)
      grossConsume += Number(consumes[i].get("amount")) || 0;
    var refunds = $app.findRecordsByFilter("transactions", "type = {:t}", "-created", 0, 0, {
      t: "refund",
    });
    var totalRefund = 0;
    for (var i = 0; i < refunds.length; i++) totalRefund += Number(refunds[i].get("amount")) || 0;
    var totalConsume = Math.max(0, grossConsume - totalRefund);
    var pending = $app.findRecordsByFilter(
      "payment_requests",
      "job_status = {:s}",
      "-created",
      0,
      0,
      { s: "pending" },
    );
    var ts = new Date().getTime() - 86400000;
    var td = new Date(ts).toISOString();
    var todayCalls = $app.findRecordsByFilter("api_logs", "created >= {:d}", "-created", 0, 0, {
      d: td,
    });
    // 滞留任务告警（2026年12月口径改版）：自动对账已改为 24 小时生命周期，超过即标
    // status='timeout' 停止轮询（不退款、留人工）。这里统计「已标 timeout」+「仍 pending
    // 但创建超 24 小时」（调度异常漏网）两类滞留，只读（条数 + 占用金额 + 样本）；
    // 后台「滞留任务排查」（zombie-sweep）已改为只读报告/仅标 timeout，不再退款。统计失败不阻断看板。
    var stuckJobs = { count: 0, reserved: 0, sample: [] };
    try {
      var __sCut = new Date(new Date().getTime() - 86400000).toISOString();
      var __sjobs = $app.findRecordsByFilter(
        "video_pending_jobs",
        "status = 'timeout' || (status = 'pending' && created < {:c})",
        "created",
        200,
        0,
        { c: __sCut },
      ) || [];
      stuckJobs.count = __sjobs.length;
      for (var si = 0; si < __sjobs.length; si++) {
        stuckJobs.reserved += Number(__sjobs[si].get("min_cost")) || 0;
        if (stuckJobs.sample.length < 5) {
          stuckJobs.sample.push({
            task: String(__sjobs[si].get("rh_task_id") || "").substring(0, 24),
            model: String(__sjobs[si].get("model") || ""),
            retry: Number(__sjobs[si].get("retry_count")) || 0,
            job_status: String(__sjobs[si].get("status") || ""),
            created: String(__sjobs[si].get("created") || ""),
          });
        }
      }
      stuckJobs.reserved = Math.round(stuckJobs.reserved * 100) / 100;
    } catch (__se) {}
    return c.json(200, {
      totalUsers: $app.countRecords("douya_users"),
      totalBalance: Math.round(totalBalance * 100) / 100,
      totalCharge: Math.round(totalCharge * 100) / 100,
      grossConsume: Math.round(grossConsume * 100) / 100,
      totalRefund: Math.round(totalRefund * 100) / 100,
      totalConsume: Math.round(totalConsume * 100) / 100,
      pendingCharge: pending.length,
      totalKeys: $app.countRecords("api_keys"),
      totalLogs: $app.countRecords("api_logs"),
      todayCalls: todayCalls.length,
      stuckJobs: stuckJobs,
    });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

routerAdd("GET", "/api/admin/users", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
    if (String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var q = c.requestInfo().query;
    var limit = Math.min(Number(q.limit) || 50, 200);
    var offset = Number(q.offset) || 0;
    var kw = String(q.q || "").trim();
    var dcol = $app.findCollectionByNameOrId("douya_users");
    var allRecords = $app.findRecordsByFilter(dcol, "1=1", "-id", 0, 0, null) || [];
    var filtered = [];
    var kl = kw ? kw.toLowerCase() : "";
    for (var ri = 0; ri < allRecords.length; ri++) {
      var u0 = allRecords[ri];
      var uid0 = String(u0.id || "");
      var username0 = String(u0.get("username") || "");
      var email0 = String(u0.get("email") || "");
      if (
        kl &&
        uid0.toLowerCase().indexOf(kl) < 0 &&
        username0.toLowerCase().indexOf(kl) < 0 &&
        email0.toLowerCase().indexOf(kl) < 0
      )
        continue;
      filtered.push(u0);
    }
    var total = filtered.length;
    var page = filtered.slice(offset, offset + limit);
    var items = [];
    for (var i = 0; i < page.length; i++) {
      var u = page[i];
      var uid = String(u.id || "");
      var wallet = null;
      try {
        wallet = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
      } catch (_) {
        wallet = null;
      }
      if (!wallet) {
        try {
          var wcol = $app.findCollectionByNameOrId("pocket_wallet_users");
          wallet = new Record(wcol);
          wallet.set("user", uid);
          wallet.set("balance", 0);
          $app.save(wallet);
        } catch (_) {
          wallet = null;
        }
      }
      var ch = $app.findRecordsByFilter(
        "transactions",
        "user = {:u} && type = {:t}",
        "-created",
        0,
        0,
        { u: uid, t: "charge" },
      );
      var cs = 0;
      for (var j = 0; j < ch.length; j++) cs += Number(ch[j].get("amount")) || 0;
      var co = $app.findRecordsByFilter(
        "transactions",
        "user = {:u} && type = {:t}",
        "-created",
        0,
        0,
        { u: uid, t: "consume" },
      );
      var cos = 0;
      for (var j = 0; j < co.length; j++) cos += Number(co[j].get("amount")) || 0;
      var rf = $app.findRecordsByFilter(
        "transactions",
        "user = {:u} && type = {:t}",
        "-created",
        0,
        0,
        { u: uid, t: "refund" },
      );
      var rfs = 0;
      for (var j = 0; j < rf.length; j++) rfs += Number(rf[j].get("amount")) || 0;
      var created = "";
      try {
        created = String(u.get("created") || (wallet ? wallet.get("created") : "") || "");
      } catch (_) {}
      if (!created) {
        // 兜底：老库可能还没迁移完，按钱包创建时间兜底
        try {
          if (wallet) created = String(wallet.get("created") || "");
        } catch (_) {}
      }
      items.push({
        id: uid,
        user: uid,
        username: String(u.get("username") || ""),
        useremail: String(u.get("email") || ""),
        balance: Math.round((wallet ? Number(wallet.get("balance")) : 0) * 100) / 100,
        total_charge: Math.round(cs * 100) / 100,
        gross_consume: Math.round(cos * 100) / 100,
        refund_total: Math.round(rfs * 100) / 100,
        total_consume: Math.round(Math.max(0, cos - rfs) * 100) / 100,
        created: created,
      });
    }
    return c.json(200, { ok: true, items: items, total: total });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

routerAdd("GET", "/api/admin/users/lookup", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
    if (String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var kw = String(c.requestInfo().query.kw || "").trim();
    if (!kw) return c.json(200, { ok: true, items: [] });
    var dcol = $app.findCollectionByNameOrId("douya_users");
    var found =
      $app.findRecordsByFilter(dcol, "username ~ {:kw} || email ~ {:kw}", null, 20, 0, {
        kw: kw,
      }) || [];
    var items = [];
    for (var i = 0; i < found.length; i++) {
      var u = found[i];
      var uid = u.id;
      var bal = 0;
      try {
        var w = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
        if (w) bal = Number(w.get("balance")) || 0;
      } catch (_) {}
      items.push({
        id: uid,
        username: String(u.get("username") || ""),
        email: String(u.get("email") || ""),
        balance: Math.round(bal * 100) / 100,
        created: u.get("created"),
      });
    }
    return c.json(200, { ok: true, items: items });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

routerAdd("POST", "/api/admin/users/adjust", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
    if (String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var body = c.requestInfo().body || {};
    var uid = String(body.user || "");
    var delta = Number(body.delta);
    var reason = String(body.reason || "管理员调整");
    if (!uid || isNaN(delta)) return c.json(400, { error: "invalid_args" });
    var col = $app.findCollectionByNameOrId("pocket_wallet_users");
    var rec = null;
    try {
      rec = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
    } catch (_) {
      rec = null;
    }
    if (!rec) {
      // 钱包记录尚不存在，按需创建
      rec = new Record(col);
      rec.set("user", uid);
      rec.set("balance", 0);
    }
    var bal = Math.round((Number(rec.get("balance")) || 0) * 100) / 100;
    var newBal = Math.round((bal + delta) * 100) / 100;
    if (newBal < 0) newBal = 0;
    var appliedDelta = Math.round((newBal - bal) * 100) / 100;
    rec.set("balance", newBal);
    $app.save(rec);
    if (Math.abs(appliedDelta) > 0.0001) {
      var tc = $app.findCollectionByNameOrId("transactions");
      var tr = new Record(tc);
      tr.set("user", uid);
      tr.set("type", appliedDelta > 0 ? "charge" : "consume");
      tr.set("amount", Math.abs(appliedDelta));
      tr.set("remark", "[管理员] " + reason);
      $app.save(tr);
    }
    return c.json(200, {
      ok: true,
      old_balance: bal,
      applied_delta: appliedDelta,
      new_balance: newBal,
    });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

routerAdd("POST", "/api/admin/users/set-password", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
    if (String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var body = c.requestInfo().body || {};
    var uid = String(body.user || "");
    var np = String(body.password || "");
    if (!uid || np.length < 6)
      return c.json(400, { error: "invalid_args", message: "密码至少6位" });
    var col = $app.findCollectionByNameOrId("douya_users");
    var rec = null;
    try {
      rec = $app.findRecordById(col, uid);
    } catch (_) {
      return c.json(404, { error: "user_not_found" });
    }
    rec.set("password_hash", String($security.sha256(np)));
    $app.save(rec);
    return c.json(200, { ok: true, username: String(rec.get("username")), message: "密码已重置" });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

// 管理员一键重置密码：未指定新密码则自动生成 8 位临时密码，返回给管理员由其转告用户。
routerAdd("POST", "/api/admin/users/reset-password", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
    if (String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var body = c.requestInfo().body || {};
    var uid = String(body.user || "");
    if (!uid) return c.json(400, { error: "user_required" });
    var col = $app.findCollectionByNameOrId("douya_users");
    var rec = null;
    try {
      rec = $app.findRecordById(col, uid);
    } catch (_) {
      return c.json(404, { error: "user_not_found" });
    }
    var np = String(body.password || "");
    if (!np) {
      var cs = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789abcdefghijkmnpqrstuvwxyz";
      for (var i = 0; i < 8; i++) np += cs.charAt(Math.floor(Math.random() * cs.length));
    }
    if (np.length < 6) return c.json(400, { error: "invalid_args", message: "密码至少6位" });
    rec.set("password_hash", String($security.sha256(np)));
    $app.save(rec);
    return c.json(200, {
      ok: true,
      username: String(rec.get("username")),
      email: String(rec.get("email") || ""),
      new_password: np,
      message: "密码已重置，请把新密码转告用户",
    });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

routerAdd("POST", "/api/admin/users/delete", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
    if (String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var body = c.requestInfo().body || {};
    var uid = String(body.user || "");
    if (!uid) return c.json(400, { error: "user_required" });
    // 删钱包记录
    try {
      var w = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
      if (w) $app.delete(w);
    } catch (_) {}
    // 删账号记录
    try {
      var ucol = $app.findCollectionByNameOrId("douya_users");
      var u = $app.findRecordById(ucol, uid);
      if (u) $app.delete(u);
    } catch (_) {}
    // 删相关交易流水
    try {
      var txns =
        $app.findRecordsByFilter("transactions", "user={:u}", "-created", 5000, 0, { u: uid }) ||
        [];
      for (var i = 0; i < txns.length; i++) $app.delete(txns[i]);
    } catch (_) {}
    // 删相关充值申请
    try {
      var pays =
        $app.findRecordsByFilter("payment_requests", "user={:u}", "-created", 5000, 0, {
          u: uid,
        }) || [];
      for (var i = 0; i < pays.length; i++) $app.delete(pays[i]);
    } catch (_) {}
    // 删相关 API key
    try {
      var keys =
        $app.findRecordsByFilter("api_keys", "user={:u}", "-created", 5000, 0, { u: uid }) || [];
      for (var i = 0; i < keys.length; i++) $app.delete(keys[i]);
    } catch (_) {}
    // 账号删除后，已分配的 RH Key 必须立即解绑并回到空闲池。
    try {
      var rhKeys =
        $app.findRecordsByFilter("rh_key_pool", "assigned_to={:u}", "-created", 5000, 0, {
          u: uid,
        }) || [];
      for (var i = 0; i < rhKeys.length; i++) {
        rhKeys[i].set("status", "free");
        rhKeys[i].set("assigned_to", "");
        rhKeys[i].set("assigned_user", "");
        rhKeys[i].set("assigned_at", "");
        $app.save(rhKeys[i]);
      }
    } catch (_) {}
    // 账号不存在后无法再扣除解绑费，归属该账号的注册码同步作废。
    try {
      var licenses =
        $app.findRecordsByFilter("license_keys", "owner_user={:u}", "-generated_at", 5000, 0, {
          u: uid,
        }) || [];
      for (var j = 0; j < licenses.length; j++) {
        licenses[j].set("status", "revoked");
        licenses[j].set("revoked_at", new Date().toISOString());
        $app.save(licenses[j]);
      }
    } catch (_) {}
    return c.json(200, { ok: true, deleted: uid });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

routerAdd("POST", "/api/admin/users/clear", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
    if (String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var body = c.requestInfo().body || {};
    var uid = String(body.user || "");
    if (!uid) return c.json(400, { error: "user_required" });
    var rec = null;
    try {
      rec = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
    } catch (_) {
      rec = null;
    }
    if (!rec) {
      // 钱包记录不存在，视为已清零
      return c.json(200, { ok: true, new_balance: 0 });
    }
    var oldBalance = Math.round((Number(rec.get("balance")) || 0) * 100) / 100;
    rec.set("balance", 0);
    $app.save(rec);
    if (oldBalance > 0.0001) {
      var tc = $app.findCollectionByNameOrId("transactions");
      var tr = new Record(tc);
      tr.set("user", uid);
      tr.set("type", "consume");
      tr.set("amount", oldBalance);
      tr.set("remark", "[管理员] 余额清零");
      $app.save(tr);
    }
    return c.json(200, { ok: true, cleared_amount: oldBalance, new_balance: 0 });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

routerAdd("POST", "/api/admin/users/purge-all", function (c) {
  return c.json(410, {
    error: "legacy_purge_disabled",
    message: "旧清理入口已停用，请逐个删除账号",
  });
});

routerAdd("GET", "/api/admin/payments", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
    if (String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var q = c.requestInfo().query;
    var status = String(q.status || "pending");
    var limit = Math.min(Number(q.limit) || 50, 200);
    var offset = Number(q.offset) || 0;
    var filter = "1=1",
      params = {};
    if (status && status !== "all") {
      filter = "job_status = {:s}";
      params = { s: status };
    }
    var records = $app.findRecordsByFilter(
      "payment_requests",
      filter,
      "-created",
      limit,
      offset,
      params,
    );
    var total = $app.findRecordsByFilter(
      "payment_requests",
      filter,
      "-created",
      0,
      0,
      params,
    ).length;
    var items = [];
    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      var uid = String(r.get("user") || "");
      var username = uid,
        useremail = "";
      try {
        var urec = $app.findRecordById($app.findCollectionByNameOrId("douya_users"), uid);
        if (urec) {
          username = String(urec.get("username") || uid);
          useremail = String(urec.get("email") || "");
        }
      } catch (_) {}
      items.push({
        id: r.id,
        user: uid,
        username: username,
        useremail: useremail,
        amount: r.get("amount"),
        method: r.get("method"),
        transaction_no: r.get("transaction_no"),
        screenshot_url: r.get("screenshot_url"),
        contact: r.get("contact"),
        remark: r.get("remark"),
        review_note: r.get("review_note"),
        status: r.get("job_status"),
        created: r.get("created"),
        reviewed_at: r.get("reviewed_at"),
      });
    }
    return c.json(200, { ok: true, items: items, total: total });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

routerAdd("POST", "/api/admin/payments/review", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
    if (String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var body = c.requestInfo().body || {};
    var id = String(body.id || "");
    var action = String(body.action || "");
    if (!id || (action !== "approve" && action !== "reject"))
      return c.json(400, { error: "invalid_args" });
    var newStatus = action === "approve" ? "approved" : "rejected";
    var pr = null;
    try {
      pr = $app.findFirstRecordByData("payment_requests", "id", id);
    } catch (ex) {}
    if (!pr) return c.json(404, { error: "not_found" });
    var old = String(pr.get("job_status") || "");
    if (old !== "pending") return c.json(400, { error: "already_reviewed" });
    var reviewNote = String(body.review_note || body.note || "").trim();
    var uid = String(pr.get("user") || "");
    var amount = Number(pr.get("amount")) || 0;
    var payMethod = String(pr.get("method") || "wechat");
    var resultingBalance = 0;
    $app.runInTransaction(function (txApp) {
      var txPr = txApp.findRecordById("payment_requests", id);
      if (String(txPr.get("job_status") || "") !== "pending") throw new Error("already_reviewed");
      var txUid = String(txPr.get("user") || "");
      var txAmount = Number(txPr.get("amount")) || 0;
      if (!txUid || !(txAmount > 0)) throw new Error("invalid_payment_record");
      txPr.set("job_status", newStatus);
      try {
        txPr.set("reviewed_at", new Date().toISOString());
      } catch (_) {}
      if (reviewNote) {
        try {
          txPr.set("review_note", reviewNote.slice(0, 500));
        } catch (_) {}
      }
      if (action === "approve") {
        var wcol = txApp.findCollectionByNameOrId("pocket_wallet_users");
        var wrec = null;
        try {
          wrec = txApp.findFirstRecordByData("pocket_wallet_users", "user", txUid);
        } catch (_) {
          wrec = null;
        }
        if (!wrec) {
          wrec = new Record(wcol);
          wrec.set("user", txUid);
          wrec.set("balance", 0);
        }
        var bal = Number(wrec.get("balance")) || 0;
        resultingBalance = Math.round((bal + txAmount) * 100) / 100;
        wrec.set("balance", resultingBalance);
        txApp.save(wrec);
        var methodCn = payMethod === "alipay" ? "支付宝" : "微信";
        var tcol = txApp.findCollectionByNameOrId("transactions");
        var trec = new Record(tcol);
        trec.set("user", txUid);
        trec.set("type", "charge");
        trec.set("amount", txAmount);
        trec.set("model_slug", "manual-payment");
        trec.set("remark", "扫码充值(" + methodCn + ") " + id);
        txApp.save(trec);
      }
      txApp.save(txPr);
    });
    return c.json(200, { ok: true, status: newStatus, balance: resultingBalance });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

routerAdd("GET", "/api/admin/transactions", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
    if (String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var q = c.requestInfo().query;
    var limit = Math.min(Number(q.limit) || 50, 200);
    var offset = Number(q.offset) || 0;
    var kw = String(q.user || "").trim();
    var records = $app.findRecordsByFilter("transactions", "1=1", "-created", 0, 0, null);
    var tcol = null;
    try {
      tcol = $app.findCollectionByNameOrId("douya_users");
    } catch (_) {}
    var items = [];
    var kl = kw ? kw.toLowerCase() : "";
    function lookupTxUser(tuid) {
      var info = { username: tuid, useremail: "" };
      if (!tcol) return info;
      try {
        var tur = $app.findRecordById(tcol, tuid);
        if (tur) {
          info.username = String(tur.get("username") || tuid);
          info.useremail = String(tur.get("email") || "");
        }
      } catch (_) {}
      return info;
    }
    for (var i = 0; i < records.length; i++) {
      var rr = records[i];
      var tuid = String(rr.get("user") || "");
      var info = lookupTxUser(tuid);
      if (
        kl &&
        tuid.toLowerCase().indexOf(kl) < 0 &&
        info.username.toLowerCase().indexOf(kl) < 0 &&
        info.useremail.toLowerCase().indexOf(kl) < 0
      )
        continue;
      items.push({
        id: rr.id,
        user: tuid,
        username: info.username,
        useremail: info.useremail,
        type: rr.get("type"),
        amount: rr.get("amount"),
        model_slug: rr.get("model_slug"),
        job_id: rr.get("job_id"),
        remark: rr.get("remark"),
        result_url: rr.get("result_url"),
        created: rr.get("created"),
      });
    }
    var total = items.length;
    var paged = items.slice(offset, offset + limit);
    return c.json(200, { ok: true, items: paged, total: total });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

// 滞留清理记录（2026-11-25）：后台「一键清理退款」每清一个任务都会写一条固定
// 备注的退款流水（历史任务清理退款（上游密钥已失效）），这里按该备注只读派生，
// 不建新表——历史清理同样可查。返回最新分页 + 全量笔数与退款合计（概览页汇总条用）。
routerAdd("GET", "/api/admin/sweep-records", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
    if (String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var q = c.requestInfo().query;
    var limit = Math.min(Number(q.limit) || 50, 200);
    var offset = Number(q.offset) || 0;
    var __rmk = "历史任务清理退款（上游密钥已失效）";
    var records =
      $app.findRecordsByFilter("transactions", "type = 'refund' && remark = {:rm}", "-created", 0, 0, { rm: __rmk }) || [];
    var tcol = null;
    try {
      tcol = $app.findCollectionByNameOrId("douya_users");
    } catch (_) {}
    var refundTotal = 0;
    var items = [];
    for (var i = 0; i < records.length; i++) {
      var rr = records[i];
      var amt = Number(rr.get("amount")) || 0;
      refundTotal = Math.round((refundTotal + amt) * 100) / 100;
      var tuid = String(rr.get("user") || "");
      var username = tuid;
      if (tcol) {
        try {
          var tur = $app.findRecordById(tcol, tuid);
          if (tur) username = String(tur.get("username") || tuid);
        } catch (_) {}
      }
      items.push({
        id: rr.id,
        user: tuid,
        username: username,
        amount: amt,
        model_slug: String(rr.get("model_slug") || ""),
        job_id: String(rr.get("job_id") || ""),
        created: rr.get("created"),
      });
    }
    return c.json(200, {
      ok: true,
      items: items.slice(offset, offset + limit),
      total: items.length,
      refund_total: refundTotal,
    });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

routerAdd("GET", "/api/admin/keys", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
    if (String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var q = c.requestInfo().query;
    var limit = Math.min(Number(q.limit) || 50, 200);
    var offset = Number(q.offset) || 0;
    var records = $app.findRecordsByFilter("api_keys", "1=1", "-created", 0, 0, null);
    var kcol = null;
    try {
      kcol = $app.findCollectionByNameOrId("douya_users");
    } catch (_) {}
    function lookupKeyUser(uid) {
      var info = { username: uid, useremail: "" };
      if (!kcol) return info;
      try {
        var kur = $app.findRecordById(kcol, uid);
        if (kur) {
          info.username = String(kur.get("username") || uid);
          info.useremail = String(kur.get("email") || "");
        }
      } catch (_) {}
      return info;
    }
    var items = [];
    for (var i = 0; i < records.length; i++) {
      var rr = records[i];
      var kuid = String(rr.get("user") || "");
      var kinfo = lookupKeyUser(kuid);
      items.push({
        id: rr.id,
        user: kuid,
        username: kinfo.username,
        useremail: kinfo.useremail,
        display_name: rr.get("display_name"),
        key_prefix: rr.get("key_prefix"),
        status: rr.get("status"),
        total_quota: rr.get("total_quota"),
        used_quota: rr.get("used_quota"),
        group: rr.get("group"),
        ip_whitelist: rr.get("ip_whitelist"),
        last_used_at: rr.get("last_used_at"),
        created: rr.get("created"),
      });
    }
    var total = items.length;
    var paged = items.slice(offset, offset + limit);
    return c.json(200, { ok: true, items: paged, total: total });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

routerAdd("POST", "/api/admin/keys", function (c) {
  function adminOk(ev) {
    var h = ev.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var sr = null;
      try {
        sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
      } catch (_) {}
      if (sr) expected = String(sr.get("value") || "");
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (_) {}
    return String(pwd) === String(expected);
  }
  function randomHex(n) {
    var out = "",
      chars = "0123456789abcdef";
    for (var i = 0; i < n; i++) out += chars[Math.floor(Math.random() * 16)];
    return out;
  }
  function shaHex(s) {
    try {
      var bytes = $security.sha256(String(s || ""));
      var hex = "";
      for (var i = 0; i < bytes.length; i++) {
        var v = bytes[i] & 255;
        var h = v.toString(16);
        if (h.length < 2) h = "0" + h;
        hex += h;
      }
      return hex;
    } catch (_) {
      return String($security.sha256(String(s || "")));
    }
  }
  try {
    if (!adminOk(c)) return c.json(401, { error: "admin_required" });
    var body = c.requestInfo().body || {};
    var displayName = String(body.display_name || "未命名").trim() || "未命名";
    var totalQuota = Number(body.total_quota);
    var group = String(body.group || "all").trim() || "all";
    if (!(totalQuota > 0))
      return c.json(400, { error: "quota_required", message: "令牌额度必须大于 0" });
    var uid = String(body.user || "").trim();
    if (!uid) {
      var users = $app.findRecordsByFilter("douya_users", "id != ''", "", 2, 0, null);
      if (users.length !== 1)
        return c.json(400, { error: "user_required", message: "存在多个账号时必须指定所属用户" });
      uid = String(users[0].id);
    }
    var userRec = null;
    try {
      userRec = $app.findRecordById("douya_users", uid);
    } catch (_) {}
    if (!userRec) return c.json(404, { error: "user_not_found", message: "所属账号不存在" });
    var wallet = null;
    try {
      wallet = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
    } catch (_) {}
    var balance = wallet ? Number(wallet.get("balance") || 0) : 0;
    var existing = $app.findRecordsByFilter("api_keys", "user={:u}", "-created", 0, 0, { u: uid });
    var reserved = 0;
    for (var j = 0; j < existing.length; j++)
      reserved += Math.max(0, Number(existing[j].get("total_quota") || 0));
    if (reserved + totalQuota > balance + 0.0000001)
      return c.json(402, { error: "quota_exceeded", message: "令牌额度总和不能超过账号余额" });
    var hex = randomHex(32),
      full = "sk-" + hex;
    var rec = new Record($app.findCollectionByNameOrId("api_keys"));
    rec.set("user", uid);
    rec.set("display_name", displayName);
    rec.set("key_hash", shaHex(full));
    rec.set("key_prefix", "sk-" + hex.substring(0, 4) + "..." + hex.substring(28));
    rec.set("status", "enabled");
    rec.set("total_quota", totalQuota);
    rec.set("used_quota", 0);
    rec.set("group", group);
    rec.set("group_models", []);
    rec.set("group_discount", 1);
    rec.set("ip_whitelist", "");
    $app.save(rec);
    return c.json(200, { ok: true, api_key: full, item: rec.publicExport() });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, {
      error: "key_create_failed",
      message: msg,
      fingerprint: msg.substring(0, 80),
    });
  }
});

routerAdd("PATCH", "/api/admin/keys/{id}", function (c) {
  function adminOk(ev) {
    var h = ev.requestInfo().headers || {},
      pwd = h["x_admin_password"] || "",
      expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var sr = null;
      try {
        sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
      } catch (_) {}
      if (sr) expected = String(sr.get("value") || "");
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (_) {}
    return String(pwd) === String(expected);
  }
  try {
    if (!adminOk(c)) return c.json(401, { error: "admin_required" });
    var id = c.request.pathValue("id"),
      rec = null;
    try {
      rec = $app.findRecordById("api_keys", id);
    } catch (_) {}
    if (!rec) return c.json(404, { error: "not_found" });
    var body = c.requestInfo().body || {};
    if ("display_name" in body) {
      var dn = String(body.display_name || "").trim();
      if (!dn) return c.json(400, { error: "name_required" });
      rec.set("display_name", dn);
    }
    if ("status" in body) {
      var st = String(body.status || "");
      if (st !== "enabled" && st !== "disabled") return c.json(400, { error: "invalid_status" });
      rec.set("status", st);
    }
    if ("group" in body) rec.set("group", String(body.group || "all"));
    if ("total_quota" in body) {
      var nq = Number(body.total_quota);
      if (!(nq > 0)) return c.json(400, { error: "quota_required", message: "令牌额度必须大于 0" });
      var uid = String(rec.get("user") || ""),
        wallet = null;
      try {
        wallet = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
      } catch (_) {}
      var balance = wallet ? Number(wallet.get("balance") || 0) : 0,
        others = $app.findRecordsByFilter("api_keys", "user={:u} && id!={:id}", "-created", 0, 0, {
          u: uid,
          id: id,
        }),
        reserved = 0;
      for (var i = 0; i < others.length; i++)
        reserved += Math.max(0, Number(others[i].get("total_quota") || 0));
      if (reserved + nq > balance + 0.0000001)
        return c.json(402, { error: "quota_exceeded", message: "令牌额度总和不能超过账号余额" });
      rec.set("total_quota", nq);
    }
    $app.save(rec);
    return c.json(200, { ok: true, item: rec.publicExport() });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, {
      error: "key_update_failed",
      message: msg,
      fingerprint: msg.substring(0, 80),
    });
  }
});

routerAdd("DELETE", "/api/admin/keys/{id}", function (c) {
  function adminOk(ev) {
    var h = ev.requestInfo().headers || {},
      pwd = h["x_admin_password"] || "",
      expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var sr = null;
      try {
        sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
      } catch (_) {}
      if (sr) expected = String(sr.get("value") || "");
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (_) {}
    return String(pwd) === String(expected);
  }
  try {
    if (!adminOk(c)) return c.json(401, { error: "admin_required" });
    var id = c.request.pathValue("id"),
      rec = null;
    try {
      rec = $app.findRecordById("api_keys", id);
    } catch (_) {}
    if (!rec) return c.json(404, { error: "not_found" });
    $app.delete(rec);
    return c.json(200, { ok: true });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, {
      error: "key_delete_failed",
      message: msg,
      fingerprint: msg.substring(0, 80),
    });
  }
});

routerAdd("POST", "/api/admin/keys/toggle", function (c) {
  try {
    var h = c.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) {
        __dbPwd = null;
      }
      if (__dbPwd) expected = __dbPwd;
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (e) {}
    if (String(pwd) !== String(expected)) return c.json(401, { error: "admin_required" });
    var body = c.requestInfo().body || {};
    var id = String(body.id || "");
    var status = String(body.status || "");
    if (!id || (status !== "enabled" && status !== "disabled"))
      return c.json(400, { error: "invalid_args" });
    var col = $app.findCollectionByNameOrId("api_keys");
    var rec = $app.findRecordById(col, id);
    if (!rec) return c.json(404, { error: "not_found" });
    rec.set("status", status);
    $app.save(rec);
    return c.json(200, { ok: true, status: status });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

routerAdd("GET", "/api/admin/logs", function (c) {
  function adminOk(ev) {
    var h = ev.requestInfo().headers || {},
      pwd = h["x_admin_password"] || "",
      expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var sr = null;
      try {
        sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
      } catch (_) {}
      if (sr) expected = String(sr.get("value") || "");
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (_) {}
    return String(pwd) === String(expected);
  }
  try {
    if (!adminOk(c)) return c.json(401, { error: "admin_required" });
    var q = c.requestInfo().query || {},
      page = Math.max(1, Number(q.page) || 1),
      perPage = Math.min(200, Math.max(1, Number(q.perPage || q.limit) || 20)),
      offset = q.offset !== undefined ? Math.max(0, Number(q.offset) || 0) : (page - 1) * perPage;
    var filters = [],
      params = {};
    if (q.user) {
      filters.push("user={:u}");
      params.u = String(q.user);
    }
    if (q.model) {
      filters.push("model={:m}");
      params.m = String(q.model);
    }
    if (q.job_status) {
      filters.push("job_status={:s}");
      params.s = String(q.job_status);
    }
    var filter = filters.length ? filters.join(" && ") : "1=1",
      all = $app.findRecordsByFilter("api_logs", filter, "-created", 0, 0, params),
      records = all.slice(offset, offset + perPage),
      items = [];
    var users = null;
    try {
      users = $app.findCollectionByNameOrId("douya_users");
    } catch (_) {}
    for (var i = 0; i < records.length; i++) {
      var r = records[i],
        uid = String(r.get("user") || ""),
        username = uid,
        email = "";
      if (users) {
        try {
          var u = $app.findRecordById(users, uid);
          username = String(u.get("username") || uid);
          email = String(u.get("email") || "");
        } catch (_) {}
      }
      items.push({
        id: r.id,
        user: uid,
        username: username,
        useremail: email,
        key_id: r.get("key_id"),
        key_prefix: r.get("key_prefix"),
        model: r.get("model"),
        prompt_preview: r.get("prompt_preview"),
        cost: r.get("cost"),
        job_status: r.get("job_status"),
        error_message: r.get("error_message"),
        result_url: r.get("result_url"),
        ip: r.get("ip"),
        duration_ms: r.get("duration_ms"),
        created: r.get("created"),
      });
    }
    return c.json(200, { ok: true, items: items, total: all.length, page: page, perPage: perPage });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { error: "logs_failed", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

// 修改账号资料。密码只写入摘要，任何响应都不返回密码或摘要。
routerAdd("PATCH", "/api/admin/users/{id}", function (c) {
  function adminOk(ev) {
    var h = ev.requestInfo().headers || {},
      pwd = h["x_admin_password"] || "",
      expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var sr = null;
      try {
        sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
      } catch (_) {}
      if (sr) expected = String(sr.get("value") || "");
      else expected = $os.getenv("ADMIN_PASSWORD") || expected;
    } catch (_) {}
    return String(pwd) === String(expected);
  }
  try {
    if (!adminOk(c)) return c.json(401, { error: "admin_required" });
    var id = c.request.pathValue("id"),
      rec = null;
    try {
      rec = $app.findRecordById("douya_users", id);
    } catch (_) {}
    if (!rec) return c.json(404, { error: "user_not_found" });
    var body = c.requestInfo().body || {};
    if ("username" in body) {
      var un = String(body.username || "").trim();
      if (!un) return c.json(400, { error: "username_required" });
      var exists = null;
      try {
        exists = $app.findFirstRecordByData("douya_users", "username", un);
      } catch (_) {}
      if (exists && exists.id !== id)
        return c.json(409, { error: "username_exists", message: "用户名已存在" });
      rec.set("username", un);
    }
    if ("email" in body) {
      var em = String(body.email || "")
        .trim()
        .toLowerCase();
      if (!em || em.indexOf("@") < 1)
        return c.json(400, { error: "invalid_email", message: "邮箱格式不正确" });
      var ee = null;
      try {
        ee = $app.findFirstRecordByData("douya_users", "email", em);
      } catch (_) {}
      if (ee && ee.id !== id) return c.json(409, { error: "email_exists", message: "邮箱已存在" });
      rec.set("email", em);
    }
    if ("password" in body) {
      var np = String(body.password || "");
      if (np.length < 6) return c.json(400, { error: "invalid_password", message: "密码至少6位" });
      rec.set("password_hash", String($security.sha256(np)));
    }
    $app.save(rec);
    var wallet = null;
    try {
      wallet = $app.findFirstRecordByData("pocket_wallet_users", "user", id);
    } catch (_) {}
    return c.json(200, {
      ok: true,
      user: {
        id: rec.id,
        username: String(rec.get("username") || ""),
        email: String(rec.get("email") || ""),
        balance: wallet ? Number(wallet.get("balance") || 0) : 0,
      },
    });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, {
      error: "user_update_failed",
      message: msg,
      fingerprint: msg.substring(0, 80),
    });
  }
});

// ============ 登录安全日志（2026-11-22） ============
// 记录 4 个登录/注册入口的每次尝试（账号、IP、结果），供后台「登录日志」页查撞库攻击。
// 通过 routerUse 中间件在响应完成后写记录：不改任何登录路由本体，写日志失败绝不影响登录。
onBootstrap(function (e) {
  e.next();
  try {
    $app.findCollectionByNameOrId("douya_login_logs");
  } catch (_) {
    try {
      $app.save(new Collection({
        type: "base",
        name: "douya_login_logs",
        listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        fields: [
          { name: "kind", type: "text", required: false, max: 20 },
          { name: "role", type: "text", required: false, max: 20 },
          { name: "account", type: "text", required: false, max: 120 },
          { name: "path", type: "text", required: false, max: 60 },
          { name: "status", type: "number", required: false },
          { name: "ok", type: "bool", required: false },
          { name: "ip", type: "text", required: false, max: 64 },
          { name: "ua", type: "text", required: false, max: 200 },
          { name: "created", type: "autodate", onCreate: true },
        ],
        indexes: ["CREATE INDEX idx_login_logs_created ON douya_login_logs (created)"],
      }));
    } catch (err) {
      try { $app.logger().error("admin login-logs bootstrap: " + String((err && err.message) || err)); } catch (_) {}
    }
  }
});

routerUse(function (c) {
  var watch = null;
  var pth = "";
  try {
    var m = String(c.request.method || "");
    pth = String((c.request.url && c.request.url.path) || "");
    if (m === "POST") {
      if (pth === "/api/auth/login") watch = { kind: "login", role: "member" };
      else if (pth === "/api/auth/register") watch = { kind: "register", role: "member" };
      else if (pth === "/api/douya/account-login") watch = { kind: "login", role: "app" };
      else if (pth === "/api/admin/login") watch = { kind: "login", role: "admin" };
    }
  } catch (_) {}
  var acct = "";
  if (watch) {
    try {
      var ri = c.requestInfo();
      var b = (ri && ri.body) || {};
      acct = String(b.account || b.email || b.username || "").slice(0, 100);
    } catch (_) {}
  }
  c.next();
  if (!watch) return;
  try {
    var st = 0;
    try { st = Number(c.response.status()) || 0; } catch (_a) {}
    var ip = String(c.request.remoteAddr || "").split(":")[0] || "";
    var ua = "";
    try {
      ua = String(((c.requestInfo() || {}).headers || {})["user_agent"] || "");
      if (!ua) ua = String(c.request.userAgent());
      ua = ua.slice(0, 180);
    } catch (_c) {}
    var col = $app.findCollectionByNameOrId("douya_login_logs");
    var rec = new Record(col);
    rec.set("kind", watch.kind);
    rec.set("role", watch.role);
    rec.set("account", acct);
    rec.set("path", pth);
    rec.set("status", st);
    rec.set("ok", st === 200);
    rec.set("ip", ip);
    rec.set("ua", ua);
    $app.save(rec);
    if (Math.floor(Math.random() * 100) === 0) {
      try {
        $app.db().newQuery("DELETE FROM douya_login_logs WHERE created < strftime('%Y-%m-%d %H:%M:%fZ','now','-90 days')").execute();
      } catch (_) {}
    }
  } catch (_) { /* 日志写入失败绝不影响登录 */ }
});

routerAdd("GET", "/api/admin/login-logs", function (c) {
  try {
    var __h = c.requestInfo().headers || {};
    var __pwd = __h["x_admin_password"] || "";
    var __expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) { __dbPwd = null; }
      if (__dbPwd) __expected = __dbPwd;
      else __expected = $os.getenv("ADMIN_PASSWORD") || __expected;
    } catch (e) {}
    if (String(__pwd) !== String(__expected)) return c.json(401, { ok: false, error: "admin_required" });

    var q = (c.requestInfo() && c.requestInfo().query) || {};
    var page = parseInt(q.page, 10) || 1;
    if (page < 1) page = 1;
    var per = parseInt(q.per_page, 10) || 20;
    if (per < 1 || per > 100) per = 20;
    var failed = String(q.failed || "") === "1";
    var role = String(q.role || "");
    var items = [];
    var total = 0;
    function pushRec(r) {
      items.push({
        id: String(r.id),
        kind: String(r.get("kind") || ""),
        role: String(r.get("role") || ""),
        account: String(r.get("account") || ""),
        path: String(r.get("path") || ""),
        status: Number(r.get("status")) || 0,
        ok: Boolean(r.get("ok")),
        ip: String(r.get("ip") || ""),
        ua: String(r.get("ua") || ""),
        created: String(r.get("created") || ""),
      });
    }
    var conds = [];
    if (failed) conds.push("ok = false");
    if (role === "member" || role === "admin" || role === "app") conds.push("role = {:role}");
    var filter = conds.length ? conds.join(" && ") : "1=1";
    if (!failed && !role) {
      total = $app.countRecords("douya_login_logs");
      var recs = $app.findRecordsByFilter("douya_login_logs", "1=1", "-created", per, (page - 1) * per, null) || [];
      for (var i = 0; i < recs.length; i++) pushRec(recs[i]);
    } else {
      // 本分支 db().all() 不可用，筛选态用 JS 截取（量级上限 5000 足够 90 天日志）
      var all = $app.findRecordsByFilter("douya_login_logs", filter, "-created", 5000, 0, role ? { role: role } : null) || [];
      total = all.length;
      for (var j = (page - 1) * per; j < Math.min(all.length, page * per); j++) pushRec(all[j]);
    }
    return c.json(200, { ok: true, items: items, total: total });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { ok: false, error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});

routerAdd("POST", "/api/admin/login-logs/clear", function (c) {
  try {
    var __h = c.requestInfo().headers || {};
    var __pwd = __h["x_admin_password"] || "";
    var __expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var __dbPwd = null;
      try {
        var __sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (__sr) __dbPwd = String(__sr.get("value") || "");
      } catch (__e0) { __dbPwd = null; }
      if (__dbPwd) __expected = __dbPwd;
      else __expected = $os.getenv("ADMIN_PASSWORD") || __expected;
    } catch (e) {}
    if (String(__pwd) !== String(__expected)) return c.json(401, { ok: false, error: "admin_required" });

    $app.db().newQuery("DELETE FROM douya_login_logs").execute();
    return c.json(200, { ok: true, cleared: true });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return c.json(500, { ok: false, error: "internal", message: msg, fingerprint: msg.substring(0, 80) });
  }
});
