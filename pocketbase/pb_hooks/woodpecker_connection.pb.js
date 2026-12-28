/// <reference path="../pb_data/types.d.ts" />

routerAdd("GET", "/api/woodpecker/connection", function (e) {
  if (!e.auth || e.auth.collection().name !== "woodpecker_users")
    return e.json(401, { error: "unauthorized" });
  try {
    var rec = $app.findFirstRecordByFilter(
      "woodpecker_connections",
      "owner={:owner} && provider='douya'",
      { owner: e.auth.id },
    );
    return e.json(200, {
      connected: true,
      key_last4: rec.get("key_last4"),
      verified_at: rec.get("verified_at"),
      key_version: rec.get("key_version"),
    });
  } catch (_) {
    return e.json(200, { connected: false });
  }
});

routerAdd("PUT", "/api/woodpecker/connection", function (e) {
  if (!e.auth || e.auth.collection().name !== "woodpecker_users")
    return e.json(401, { error: "unauthorized" });
  var stage = "validate_key";
  try {
    var key = String((e.requestInfo().body || {}).key || "").trim();
    if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(key)) return e.json(400, { error: "invalid_key" });
    var hash = String($security.sha256(key));
    var keyRec = null;
    try {
      keyRec = $app.findFirstRecordByData("api_keys", "key_hash", hash);
    } catch (_) {}
    if (!keyRec) return e.json(400, { error: "invalid_key" });
    if (String(keyRec.get("status")) !== "enabled") return e.json(403, { error: "key_disabled" });
    stage = "load_encryption_key";
    var encryptionKey = $os.getenv("WOODPECKER_CONNECTION_KEY_V1") || "";
    if (encryptionKey.length !== 32)
      return e.json(503, { error: "connection_encryption_not_configured" });
    stage = "find_connection";
    var rec = null;
    try {
      rec = $app.findFirstRecordByFilter(
        "woodpecker_connections",
        "owner={:owner} && provider='douya'",
        { owner: e.auth.id },
      );
    } catch (_) {}
    stage = "create_connection";
    if (!rec) rec = new Record($app.findCollectionByNameOrId("woodpecker_connections"));
    rec.set("owner", e.auth.id);
    rec.set("provider", "douya");
    rec.set("ciphertext", $security.encrypt(key, encryptionKey));
    rec.set("key_version", 1);
    rec.set("key_last4", key.slice(-4));
    rec.set("verified_at", new Date().toISOString());
    stage = "save_connection";
    $app.save(rec);
    stage = "export_connection_status";
    return e.json(200, {
      connected: true,
      key_last4: key.slice(-4),
      verified_at: rec.get("verified_at"),
    });
  } catch (err) {
    return e.json(500, {
      error: "connection_save_failed",
      stage: stage,
      message: String((err && err.message) || err).substring(0, 160),
    });
  }
});

routerAdd("DELETE", "/api/woodpecker/connection", function (e) {
  if (!e.auth || e.auth.collection().name !== "woodpecker_users")
    return e.json(401, { error: "unauthorized" });
  try {
    var rec = $app.findFirstRecordByFilter(
      "woodpecker_connections",
      "owner={:owner} && provider='douya'",
      { owner: e.auth.id },
    );
    $app.delete(rec);
  } catch (_) {}
  return e.json(200, { ok: true });
});

// Server-only helper route used by the branded model proxy. It never returns the decrypted key.
routerAdd("POST", "/api/woodpecker/connection/verify", function (e) {
  if (!e.auth || e.auth.collection().name !== "woodpecker_users")
    return e.json(401, { error: "unauthorized" });
  try {
    var rec = $app.findFirstRecordByFilter(
      "woodpecker_connections",
      "owner={:owner} && provider='douya'",
      { owner: e.auth.id },
    );
    var encryptionKey = $os.getenv("WOODPECKER_CONNECTION_KEY_V1") || "";
    if (encryptionKey.length !== 32)
      return e.json(503, { error: "connection_encryption_not_configured" });
    var plain = String($security.decrypt(String(rec.get("ciphertext")), encryptionKey));
    return e.json(200, { connected: /^sk-/.test(plain), key_last4: rec.get("key_last4") });
  } catch (_) {
    return e.json(404, { error: "connection_required" });
  }
});
