/// <reference path="../pb_data/types.d.ts" />

onBootstrap(function (e) {
  e.next();
  try {
    var users = null;
    try {
      users = $app.findCollectionByNameOrId("woodpecker_users");
    } catch (_) {}
    if (!users) {
      users = new Collection({
        type: "auth",
        name: "woodpecker_users",
        listRule: "id = @request.auth.id",
        viewRule: "id = @request.auth.id",
        updateRule: "id = @request.auth.id",
        deleteRule: null,
        authRule: "status = 'active' && verified = true",
        passwordAuth: { enabled: true, identityFields: ["username", "email"] },
        fields: [
          {
            name: "username",
            type: "text",
            required: true,
            min: 3,
            max: 40,
            pattern: "^[A-Za-z0-9_\\-]+$",
          },
          {
            name: "status",
            type: "select",
            required: true,
            maxSelect: 1,
            values: ["active", "suspended"],
          },
          { name: "last_login_at", type: "date" },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
        indexes: ["CREATE UNIQUE INDEX idx_woodpecker_username ON woodpecker_users (username)"],
      });
      $app.save(users);
    }
    var usersChanged = false;
    try {
      users.fields.getByName("created");
    } catch (_) {
      try {
        users.fields.add(new Field({ name: "created", type: "autodate", onCreate: true }));
        usersChanged = true;
      } catch (_) {}
    }
    try {
      users.fields.getByName("updated");
    } catch (_) {
      try {
        users.fields.add(
          new Field({ name: "updated", type: "autodate", onCreate: true, onUpdate: true }),
        );
        usersChanged = true;
      } catch (_) {}
    }
    if (usersChanged) $app.save(users);

    var connections = null;
    try {
      connections = $app.findCollectionByNameOrId("woodpecker_connections");
    } catch (_) {}
    if (!connections) {
      connections = new Collection({
        type: "base",
        name: "woodpecker_connections",
        listRule: "owner = @request.auth.id",
        viewRule: "owner = @request.auth.id",
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          {
            name: "owner",
            type: "relation",
            required: true,
            maxSelect: 1,
            collectionId: users.id,
            cascadeDelete: true,
          },
          { name: "provider", type: "text", required: true, max: 32 },
          { name: "ciphertext", type: "text", required: true },
          { name: "key_version", type: "number", required: true, min: 1 },
          { name: "key_last4", type: "text", required: true, min: 4, max: 4 },
          { name: "verified_at", type: "date" },
        ],
        indexes: [
          "CREATE UNIQUE INDEX idx_woodpecker_connection_owner_provider ON woodpecker_connections (owner, provider)",
        ],
      });
      $app.save(connections);
    }

    var audit = null;
    try {
      audit = $app.findCollectionByNameOrId("woodpecker_admin_audit");
    } catch (_) {}
    if (!audit) {
      audit = new Collection({
        type: "base",
        name: "woodpecker_admin_audit",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "admin", type: "text", required: true, max: 120 },
          { name: "target", type: "text", required: true, max: 64 },
          { name: "action", type: "text", required: true, max: 64 },
          { name: "source", type: "text", max: 120 },
          { name: "result", type: "text", max: 500 },
        ],
      });
      $app.save(audit);
    }
  } catch (err) {
    try {
      $app.logger().error("woodpecker auth bootstrap: " + String(err));
    } catch (_) {}
  }
});

routerAdd("POST", "/api/woodpecker/auth/register", function (e) {
  try {
    var body = e.requestInfo().body || {};
    var username = String(body.username || "").trim();
    var email = String(body.email || "")
      .trim()
      .toLowerCase();
    var password = String(body.password || "");
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(username)) return e.json(400, { error: "invalid_username" });
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return e.json(400, { error: "invalid_email" });
    if (password.length < 8) return e.json(400, { error: "weak_password" });
    try {
      if ($app.findFirstRecordByData("woodpecker_users", "username", username))
        return e.json(409, { error: "username_taken" });
    } catch (_) {}
    try {
      if ($app.findAuthRecordByEmail("woodpecker_users", email))
        return e.json(409, { error: "email_taken" });
    } catch (_) {}

    var col = $app.findCollectionByNameOrId("woodpecker_users");
    var rec = new Record(col);
    rec.set("username", username);
    rec.set("email", email);
    rec.set("emailVisibility", false);
    rec.set("verified", false);
    rec.set("status", "active");
    rec.setPassword(password);
    $app.save(rec);

    var mailSent = false;
    try {
      var token = rec.newVerificationToken();
      var base = $os.getenv("WOODPECKER_APP_URL") || "https://douyaai.apps.vibex.cn";
      var message = new MailerMessage({
        from: { address: $app.settings().meta.senderAddress, name: "啄木鸟漫剧" },
        to: [{ address: email }],
        subject: "验证啄木鸟漫剧邮箱",
        html:
          '<p>请在30分钟内完成邮箱验证：</p><p><a href="' +
          base +
          "/woodpecker/verify-email?token=" +
          encodeURIComponent(token) +
          '">验证邮箱</a></p>',
      });
      $app.newMailClient().send(message);
      mailSent = true;
    } catch (_) {}
    return e.json(201, {
      id: rec.id,
      username: username,
      email: email,
      verified: false,
      mail_sent: mailSent,
      error: mailSent ? "" : "mail_not_configured",
    });
  } catch (err) {
    return e.json(500, {
      error: "register_failed",
      message: String((err && err.message) || err).substring(0, 200),
    });
  }
});

routerAdd("POST", "/api/woodpecker/auth/login", function (e) {
  try {
    var body = e.requestInfo().body || {};
    var identity = String(body.identity || body.username || body.email || "").trim();
    var password = String(body.password || "");
    var rec = null;
    try {
      rec = $app.findAuthRecordByEmail("woodpecker_users", identity.toLowerCase());
    } catch (_) {}
    if (!rec) {
      try {
        rec = $app.findFirstRecordByData("woodpecker_users", "username", identity);
      } catch (_) {}
    }
    if (!rec || !rec.validatePassword(password))
      return e.json(401, { error: "invalid_credentials" });
    if (String(rec.get("status")) !== "active") return e.json(403, { error: "account_suspended" });
    if (!rec.getBool("verified")) return e.json(403, { error: "email_unverified" });
    rec.set("last_login_at", new Date().toISOString());
    $app.save(rec);
    return e.json(200, {
      token: rec.newAuthToken(),
      record: {
        id: rec.id,
        username: rec.get("username"),
        email: rec.get("email"),
        verified: true,
      },
    });
  } catch (_) {
    return e.json(401, { error: "invalid_credentials" });
  }
});

routerAdd("POST", "/api/woodpecker/auth/refresh", function (e) {
  if (!e.auth || e.auth.collection().name !== "woodpecker_users")
    return e.json(401, { error: "unauthorized" });
  if (String(e.auth.get("status")) !== "active") return e.json(403, { error: "account_suspended" });
  return e.json(200, {
    token: e.auth.newAuthToken(),
    record: {
      id: e.auth.id,
      username: e.auth.get("username"),
      email: e.auth.get("email"),
      verified: e.auth.getBool("verified"),
    },
  });
});

routerAdd("POST", "/api/woodpecker/auth/logout", function (e) {
  if (e.auth && e.auth.collection().name === "woodpecker_users") {
    e.auth.refreshTokenKey();
    $app.save(e.auth);
  }
  return e.json(200, { ok: true });
});

routerAdd("POST", "/api/woodpecker/auth/request-verification", function (e) {
  try {
    var email = String((e.requestInfo().body || {}).email || "")
      .trim()
      .toLowerCase();
    var rec = $app.findAuthRecordByEmail("woodpecker_users", email);
    var token = rec.newVerificationToken();
    var base = $os.getenv("WOODPECKER_APP_URL") || "https://douyaai.apps.vibex.cn";
    $app
      .newMailClient()
      .send(
        new MailerMessage({
          from: { address: $app.settings().meta.senderAddress, name: "啄木鸟漫剧" },
          to: [{ address: email }],
          subject: "验证啄木鸟漫剧邮箱",
          html:
            '<a href="' +
            base +
            "/woodpecker/verify-email?token=" +
            encodeURIComponent(token) +
            '">验证邮箱</a>',
        }),
      );
    return e.json(200, { ok: true });
  } catch (_) {
    return e.json(200, { ok: true });
  }
});

routerAdd("POST", "/api/woodpecker/auth/request-reset", function (e) {
  try {
    var email = String((e.requestInfo().body || {}).email || "")
      .trim()
      .toLowerCase();
    var rec = $app.findAuthRecordByEmail("woodpecker_users", email);
    var token = rec.newPasswordResetToken();
    var base = $os.getenv("WOODPECKER_APP_URL") || "https://douyaai.apps.vibex.cn";
    $app
      .newMailClient()
      .send(
        new MailerMessage({
          from: { address: $app.settings().meta.senderAddress, name: "啄木鸟漫剧" },
          to: [{ address: email }],
          subject: "重置啄木鸟漫剧密码",
          html:
            '<p>链接30分钟内有效且只能使用一次：</p><a href="' +
            base +
            "/woodpecker/reset-password?token=" +
            encodeURIComponent(token) +
            '">重置密码</a>',
        }),
      );
  } catch (_) {}
  return e.json(200, { ok: true });
});

routerAdd("POST", "/api/woodpecker/auth/confirm-reset", function (e) {
  try {
    var body = e.requestInfo().body || {};
    var password = String(body.password || "");
    if (password.length < 8) return e.json(400, { error: "weak_password" });
    var rec = $app.findAuthRecordByToken(String(body.token || ""), "passwordReset");
    rec.setPassword(password);
    rec.refreshTokenKey();
    $app.save(rec);
    return e.json(200, { ok: true });
  } catch (_) {
    return e.json(400, { error: "reset_expired" });
  }
});
