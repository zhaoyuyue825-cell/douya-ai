/// <reference path="../pb_data/types.d.ts" />

// 口令口径与后台其他接口一致：站内设置 ADMIN_PASSWORD 优先，其次环境变量，最后占位。
// Goja 约束：helper 不跨回调共享，取口令逻辑内联在每个 routerAdd 回调内部。

routerAdd("GET", "/api/admin/woodpecker/users", function (e) {
  try {
    if (e.auth && e.auth.collection().name === "woodpecker_users")
      return e.json(403, { error: "admin_forbidden" });
    var headers = e.requestInfo().headers || {};
    var supplied = String(headers.x_admin_password || headers["x-admin-password"] || "");
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var srWp = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
      if (srWp && String(srWp.get("value") || "")) expected = String(srWp.get("value"));
      else expected = String($os.getenv("ADMIN_PASSWORD") || expected);
    } catch (_pw) {
      expected = String($os.getenv("ADMIN_PASSWORD") || expected);
    }
    if (!supplied || supplied !== expected) return e.json(401, { error: "admin_required" });
    var stage = "read_query";
    try {
      var query = e.requestInfo().query || {};
      var limit = Math.min(Math.max(Number(query.limit) || 50, 1), 200);
      var offset = Math.max(Number(query.offset) || 0, 0);
      var search = String(query.q || "").trim();
      stage = "find_users";
      var records = search
        ? $app.findRecordsByFilter(
            "woodpecker_users",
            "username ~ {:q} || email ~ {:q}",
            "-created",
            limit,
            offset,
            { q: search },
          )
        : $app.findRecordsByFilter("woodpecker_users", "1=1", "-created", limit, offset);
      stage = "export_users";
      var items = [];
      for (var i = 0; i < records.length; i++) {
        var record = records[i];
        items.push({
          id: record.id,
          username: record.get("username"),
          email: record.get("email"),
          verified: record.getBool("verified"),
          status: record.get("status"),
          last_login_at: record.get("last_login_at"),
          created: record.get("created"),
        });
      }
      stage = "count_users";
      return e.json(200, { items: items, total: $app.countRecords("woodpecker_users") });
    } catch (err) {
      var msg0 = String((err && err.message) || err);
      return e.json(500, {
        error: "woodpecker_users_list_failed",
        stage: stage,
        message: msg0.substring(0, 160),
        fingerprint: msg0.substring(0, 80),
      });
    }
  } catch (err0) {
    var msgA = String((err0 && err0.message) || err0);
    return e.json(500, {
      error: "woodpecker_users_list_failed",
      message: msgA.substring(0, 160),
      fingerprint: msgA.substring(0, 80),
    });
  }
});

routerAdd("POST", "/api/admin/woodpecker/status", function (e) {
  try {
    if (e.auth && e.auth.collection().name === "woodpecker_users")
      return e.json(403, { error: "admin_forbidden" });
    var headers = e.requestInfo().headers || {};
    var supplied = String(headers.x_admin_password || headers["x-admin-password"] || "");
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var srWp = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
      if (srWp && String(srWp.get("value") || "")) expected = String(srWp.get("value"));
      else expected = String($os.getenv("ADMIN_PASSWORD") || expected);
    } catch (_pw) {
      expected = String($os.getenv("ADMIN_PASSWORD") || expected);
    }
    if (!supplied || supplied !== expected) return e.json(401, { error: "admin_required" });
    try {
      var body = e.requestInfo().body || {};
      var id = String(body.id || "");
      var status = String(body.status || "");
      if (!id || (status !== "active" && status !== "suspended"))
        return e.json(400, { error: "invalid_args" });
      var target = $app.findRecordById("woodpecker_users", id);
      target.set("status", status);
      if (status === "suspended") target.refreshTokenKey();
      $app.save(target);
      var audit = new Record($app.findCollectionByNameOrId("woodpecker_admin_audit"));
      audit.set("admin", "password-admin");
      audit.set("target", id);
      audit.set("action", "set_status");
      audit.set("source", String(e.request.remoteAddr || ""));
      audit.set("result", status);
      $app.save(audit);
      return e.json(200, { ok: true, status: status });
    } catch (_) {
      return e.json(404, { error: "woodpecker_user_not_found" });
    }
  } catch (err1) {
    var msgB = String((err1 && err1.message) || err1);
    return e.json(500, {
      error: "woodpecker_status_failed",
      message: msgB.substring(0, 160),
      fingerprint: msgB.substring(0, 80),
    });
  }
});

routerAdd("POST", "/api/admin/woodpecker/email", function (e) {
  try {
    if (e.auth && e.auth.collection().name === "woodpecker_users")
      return e.json(403, { error: "admin_forbidden" });
    var headers = e.requestInfo().headers || {};
    var supplied = String(headers.x_admin_password || headers["x-admin-password"] || "");
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var srWp = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
      if (srWp && String(srWp.get("value") || "")) expected = String(srWp.get("value"));
      else expected = String($os.getenv("ADMIN_PASSWORD") || expected);
    } catch (_pw) {
      expected = String($os.getenv("ADMIN_PASSWORD") || expected);
    }
    if (!supplied || supplied !== expected) return e.json(401, { error: "admin_required" });
    try {
      var body = e.requestInfo().body || {};
      var id = String(body.id || "");
      var email = String(body.email || "")
        .trim()
        .toLowerCase();
      if (!id || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
        return e.json(400, { error: "invalid_email" });
      var existing = null;
      try {
        existing = $app.findAuthRecordByEmail("woodpecker_users", email);
      } catch (_) {}
      if (existing && existing.id !== id) return e.json(409, { error: "email_taken" });
      var target = $app.findRecordById("woodpecker_users", id);
      target.set("email", email);
      target.set("verified", false);
      target.refreshTokenKey();
      $app.save(target);
      var audit = new Record($app.findCollectionByNameOrId("woodpecker_admin_audit"));
      audit.set("admin", "password-admin");
      audit.set("target", id);
      audit.set("action", "change_email");
      audit.set("source", String(e.request.remoteAddr || ""));
      audit.set("result", "verification_required");
      $app.save(audit);
      return e.json(200, { ok: true, email: email, verified: false });
    } catch (_) {
      return e.json(404, { error: "woodpecker_user_not_found" });
    }
  } catch (err2) {
    var msgC = String((err2 && err2.message) || err2);
    return e.json(500, {
      error: "woodpecker_email_failed",
      message: msgC.substring(0, 160),
      fingerprint: msgC.substring(0, 80),
    });
  }
});

routerAdd("POST", "/api/admin/woodpecker/reset", function (e) {
  try {
    if (e.auth && e.auth.collection().name === "woodpecker_users")
      return e.json(403, { error: "admin_forbidden" });
    var headers = e.requestInfo().headers || {};
    var supplied = String(headers.x_admin_password || headers["x-admin-password"] || "");
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var srWp = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
      if (srWp && String(srWp.get("value") || "")) expected = String(srWp.get("value"));
      else expected = String($os.getenv("ADMIN_PASSWORD") || expected);
    } catch (_pw) {
      expected = String($os.getenv("ADMIN_PASSWORD") || expected);
    }
    if (!supplied || supplied !== expected) return e.json(401, { error: "admin_required" });
    try {
      var id = String((e.requestInfo().body || {}).id || "");
      if (!id) return e.json(400, { error: "id_required" });
      var target = $app.findRecordById("woodpecker_users", id);
      var mailSent = false;
      try {
        var token = target.newPasswordResetToken();
        var base = $os.getenv("WOODPECKER_APP_URL") || "https://douyaai.apps.vibex.cn";
        $app.newMailClient().send(
          new MailerMessage({
            from: { address: $app.settings().meta.senderAddress, name: "啄木鸟漫剧" },
            to: [{ address: target.get("email") }],
            subject: "重置啄木鸟漫剧密码",
            html:
              "<p>管理员已为你补发一次性密码重置链接，30分钟内有效：</p><a href=\"" +
              base +
              "/woodpecker/reset-password?token=" +
              encodeURIComponent(token) +
              "\">重置密码</a>",
          }),
        );
        mailSent = true;
      } catch (_) {}
      var audit = new Record($app.findCollectionByNameOrId("woodpecker_admin_audit"));
      audit.set("admin", "password-admin");
      audit.set("target", id);
      audit.set("action", "send_password_reset");
      audit.set("source", String(e.request.remoteAddr || ""));
      audit.set("result", mailSent ? "sent" : "mail_not_configured");
      $app.save(audit);
      return e.json(200, {
        ok: true,
        mail_sent: mailSent,
        error: mailSent ? "" : "mail_not_configured",
      });
    } catch (_) {
      return e.json(404, { error: "woodpecker_user_not_found" });
    }
  } catch (err3) {
    var msgD = String((err3 && err3.message) || err3);
    return e.json(500, {
      error: "woodpecker_reset_failed",
      message: msgD.substring(0, 160),
      fingerprint: msgD.substring(0, 80),
    });
  }
});
