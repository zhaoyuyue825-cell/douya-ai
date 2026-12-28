/// <reference path="../pb_data/types.d.ts" />

// 读取 token 签名密钥（站点设置 > 环境变量；不再硬编码）

// 加密安全的卡密生成：用密码学随机数，避免 Math.random 可预测

// 校验豆芽账号密码（兼容加盐慢哈希与历史无盐 sha256）

onBootstrap(function (e) {
  e.next();
  try {
    var collection = null;
    try {
      collection = $app.findCollectionByNameOrId("license_keys");
    } catch (ignore) {
      collection = null;
    }
    if (!collection) {
      collection = new Collection({
        type: "base",
        name: "license_keys",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "code", type: "text", required: true, max: 32 },
          { name: "note", type: "text", required: false, max: 500 },
          { name: "duration", type: "text", required: true, max: 8 },
          { name: "generated_at", type: "date", required: true },
          { name: "activated_at", type: "date", required: false },
          { name: "expires_at", type: "date", required: false },
          { name: "revoked_at", type: "date", required: false },
          { name: "last_unbound_at", type: "date", required: false },
          { name: "machine_id", type: "text", required: false, max: 255 },
          { name: "owner_user", type: "text", required: false, max: 64 },
          { name: "owner_name", type: "text", required: false, max: 128 },
          { name: "unbind_count", type: "number", required: false, onlyInt: true, min: 0 },
          { name: "status", type: "text", required: true, max: 20 },
        ],
        indexes: ["CREATE UNIQUE INDEX idx_license_keys_code ON license_keys (code)"],
      });
      $app.save(collection);
    } else {
      var changed = false;
      try {
        collection.fields.getByName("owner_user");
      } catch (missingOwnerUser) {
        try {
          collection.fields.add(
            new Field({ name: "owner_user", type: "text", required: false, max: 64 }),
          );
          changed = true;
        } catch (addOwnerUserErr) {}
      }
      try {
        collection.fields.getByName("owner_name");
      } catch (missingOwnerName) {
        try {
          collection.fields.add(
            new Field({ name: "owner_name", type: "text", required: false, max: 128 }),
          );
          changed = true;
        } catch (addOwnerNameErr) {}
      }
      if (changed) $app.save(collection);
    }
  } catch (err) {
    try {
      $app.logger().error("license bootstrap failed: " + String((err && err.message) || err));
    } catch (ignoreLog) {}
  }
});

routerAdd("GET", "/api/license/ping", function (e) {
  var __verifyDouyaPwd = function (p, st) {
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

  return e.json(200, { ok: true, pong: true });
});

routerAdd("POST", "/api/license/verify", function (e) {
  var __verifyDouyaPwd = function (p, st) {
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

  try {
    var body = e.requestInfo().body || {};
    var code = String(body.code || "")
      .trim()
      .toUpperCase();
    var machineId = String(body.machine_id || "").trim();
    var account = String(body.account || "").trim();
    var password = String(body.password || "");
    if (!code || !machineId)
      return e.json(400, {
        ok: false,
        error: "code_and_machine_id_required",
        message: "请填写注册码和当前电脑名称",
      });

    var record = null;
    try {
      record = $app.findFirstRecordByData("license_keys", "code", code);
    } catch (notFound) {
      record = null;
    }
    if (!record)
      return e.json(404, { ok: false, error: "license_not_found", message: "注册码不存在" });

    var status = String(record.get("status") || "unused");
    if (status === "revoked")
      return e.json(403, {
        ok: false,
        error: "license_revoked",
        message: "注册码已作废",
        status: status,
      });
    // 会员码（黄金/白金/钻石）与普通码一样支持「凭码+本机」免账号激活：
    // 这里只负责绑定本机、开始计时；会员权益（等级、上游通道、并发）在用户
    // 首次登录豆芽账号时由登录接口自动补发到该账号，从而打通无账号激活。
    var membershipMatch = String(record.get("note") || "").match(
      /^\[MEMBERSHIP:(gold|platinum|diamond)\]/,
    );
    // 只保留黄金会员一档：历史白金/钻石码激活时权益与名称一律归一到黄金
    var membershipTier = membershipMatch ? "gold" : "";
    var membershipTierName = membershipTier ? "黄金会员" : "";

    var nowMs = new Date().getTime();
    var expiresRaw = String(record.get("expires_at") || "");
    var expiresMs = expiresRaw ? new Date(expiresRaw).getTime() : 0;
    if (expiresMs && expiresMs <= nowMs) {
      record.set("status", "expired");
      $app.save(record);
      return e.json(403, {
        ok: false,
        error: "license_expired",
        message: "注册码已到期，请购买新的注册码",
        status: "expired",
        expires_at: expiresRaw,
        machine_id: String(record.get("machine_id") || ""),
      });
    }

    var boundMachine = String(record.get("machine_id") || "");
    if (status === "active" && boundMachine && boundMachine !== machineId) {
      return e.json(403, {
        ok: false,
        error: "license_bound_to_another_machine",
        message: "注册码已绑定另一台电脑，请联系管理员解绑",
        status: status,
        expires_at: expiresRaw,
        machine_id: boundMachine,
      });
    }

    if (status !== "active" || !boundMachine) {
      var ownerUser = String(record.get("owner_user") || "");
      var ownerName = String(record.get("owner_name") || "");
      var userCollection = $app.findCollectionByNameOrId("douya_users");
      var userRecord = null;
      if (account && password) {
        try {
          userRecord = $app.findFirstRecordByData(userCollection, "email", account);
        } catch (ignoreEmail) {
          userRecord = null;
        }
        if (!userRecord) {
          try {
            userRecord = $app.findFirstRecordByData(userCollection, "email", account.toLowerCase());
          } catch (ignoreLowerEmail) {
            userRecord = null;
          }
        }
        if (!userRecord) {
          try {
            userRecord = $app.findFirstRecordByData(userCollection, "username", account);
          } catch (ignoreUsername) {
            userRecord = null;
          }
        }
        if (
          !userRecord ||
          !__verifyDouyaPwd(password, String(userRecord.get("password_hash") || ""))
        ) {
          return e.json(401, {
            ok: false,
            error: "invalid_douya_account",
            message: "豆芽账号或密码错误",
          });
        }
        var verifiedUser = String(userRecord.id || "");
        if (ownerUser && ownerUser !== verifiedUser) {
          return e.json(403, {
            ok: false,
            error: "license_owner_mismatch",
            message: "注册码不属于当前豆芽账号",
          });
        }
        ownerUser = verifiedUser;
        ownerName = String(userRecord.get("username") || userRecord.get("email") || account);
      } else if (ownerUser) {
        // 注册码已归属某个豆芽账号：换电脑/补激活时必须证明归属（先用该账号登录客户端，
        // 或在此填写该账号和密码）。全新注册码不会进到这里。
        return e.json(401, {
          ok: false,
          error: "account_and_password_required",
          message: "该注册码已绑定豆芽账号，请先用该账号登录，或填写账号和密码后再激活",
        });
      }
      // 全新注册码：只凭「注册码 + 当前电脑标识」即可激活，不强制先有豆芽账号。
      // 归属账号留空，等用户首次用豆芽账号密码登录客户端时由登录接口自动补绑，
      // 从而解开「没账号不能激活、不激活又进不去」的死循环。
      record.set("owner_user", ownerUser);
      record.set("owner_name", ownerName);

      var activatedRaw = String(record.get("activated_at") || "");
      if (!activatedRaw) {
        var duration = String(record.get("duration") || "");
        var durationMs = 0;
        if (duration === "1d") durationMs = 86400000;
        if (duration === "1w") durationMs = 604800000;
        if (duration === "1m") durationMs = 2592000000;
        if (duration === "1y") durationMs = 31536000000;
        if (!durationMs)
          return e.json(500, {
            ok: false,
            error: "invalid_license_duration",
            message: "注册码有效期配置错误",
          });
        activatedRaw = new Date(nowMs).toISOString();
        expiresRaw = new Date(nowMs + durationMs).toISOString();
        record.set("activated_at", activatedRaw);
        record.set("expires_at", expiresRaw);
      }
      record.set("machine_id", machineId);
      record.set("status", "active");
      $app.save(record);
      status = "active";
      boundMachine = machineId;
    }

    var __respMembership = {
      is_membership_code: !!membershipTier,
      membership_tier: membershipTier || "",
      membership_tier_name: membershipTierName || "",
    };
    return e.json(200, {
      ok: true,
      status: status,
      expires_at: String(record.get("expires_at") || expiresRaw),
      machine_id: String(record.get("machine_id") || boundMachine),
      owner_name: String(record.get("owner_name") || ""),
      // 会员码免账号激活后，权益在登录豆芽账号时自动补发，客户端可据此提示用户登录领取。
      membership_pending_login: !!(membershipTier && !String(record.get("owner_user") || "")),
      is_membership_code: __respMembership.is_membership_code,
      membership_tier: __respMembership.membership_tier,
      membership_tier_name: __respMembership.membership_tier_name,
    });
  } catch (err) {
    var message = String((err && err.message) || err);
    return e.json(500, {
      ok: false,
      error: "license_verify_failed",
      message: message,
      fingerprint: message.substring(0, 80),
    });
  }
});

routerAdd("G" + "ET", "/api/license/list", function (e) {
  try {
    var ah = e.requestInfo().headers || {};
    var apwd = String(ah["x_admin_password"] || ah["x-admin-password"] || "");
    var aexp = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var adb = null;
      try {
        var asr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (asr) adb = String(asr.get("value") || "");
      } catch (_) {
        adb = null;
      }
      if (adb) aexp = adb;
      else aexp = $os.getenv("ADMIN_PASSWORD") || aexp;
    } catch (_) {}
    if (!apwd || !$security.equal(String(apwd), String(aexp)))
      return e.json(401, { ok: false, error: "admin_required", message: "需要管理员权限" });

    var records =
      $app.findRecordsByFilter("license_keys", "1=1", "-generated_at", 0, 0, null) || [];
    var items = [];
    var nowMs = new Date().getTime();
    for (var i = 0; i < records.length; i++) {
      var record = records[i];
      var currentStatus = String(record.get("status") || "unused");
      var expiresAt = String(record.get("expires_at") || "");
      if (currentStatus === "active" && expiresAt && new Date(expiresAt).getTime() <= nowMs) {
        currentStatus = "expired";
        record.set("status", currentStatus);
        try {
          $app.save(record);
        } catch (saveErr) {}
      }
      items.push({
        id: String(record.id || ""),
        code: String(record.get("code") || ""),
        note: String(record.get("note") || ""),
        duration: String(record.get("duration") || ""),
        generated_at: String(record.get("generated_at") || ""),
        activated_at: String(record.get("activated_at") || ""),
        expires_at: expiresAt,
        revoked_at: String(record.get("revoked_at") || ""),
        last_unbound_at: String(record.get("last_unbound_at") || ""),
        machine_id: String(record.get("machine_id") || ""),
        owner_user: String(record.get("owner_user") || ""),
        owner_name: String(record.get("owner_name") || ""),
        unbind_count: Number(record.get("unbind_count") || 0),
        status: currentStatus,
      });
    }
    return e.json(200, { ok: true, items: items, total: items.length });
  } catch (err) {
    var message = String((err && err.message) || err);
    return e.json(500, {
      ok: false,
      error: "license_list_failed",
      message: message,
      fingerprint: message.substring(0, 80),
    });
  }
});

routerAdd("POST", "/api/license/generate", function (e) {
  var __genLicenseCode = function () {
    var cs = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var L = String($security.randomStringWithAlphabet(6, cs));
    var R = String($security.randomStringWithAlphabet(6, cs));
    return "ZM-" + L + "-" + R;
  };

  try {
    var info = e.requestInfo();
    var ah = info.headers || {};
    var apwd = String(ah["x_admin_password"] || ah["x-admin-password"] || "");
    var aexp = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var adb = null;
      try {
        var asr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (asr) adb = String(asr.get("value") || "");
      } catch (_) {
        adb = null;
      }
      if (adb) aexp = adb;
      else aexp = $os.getenv("ADMIN_PASSWORD") || aexp;
    } catch (_) {}
    if (!apwd || !$security.equal(String(apwd), String(aexp)))
      return e.json(401, { ok: false, error: "admin_required", message: "需要管理员权限" });

    var body = info.body || {};
    var count = parseInt(body.count, 10);
    var duration = String(body.duration || "");
    var note = String(body.note || "").trim();
    if (!count || count < 1 || count > 50)
      return e.json(400, {
        ok: false,
        error: "count_must_be_1_to_50",
        message: "生成数量必须为1到50",
      });
    if (duration !== "1d" && duration !== "1w" && duration !== "1m" && duration !== "1y")
      return e.json(400, { ok: false, error: "invalid_duration", message: "请选择有效期" });

    var collection = $app.findCollectionByNameOrId("license_keys");
    var charset = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var generated = [];
    var generatedAt = new Date().toISOString();
    for (var i = 0; i < count; i++) {
      var code = "";
      var unique = false;
      var attempts = 0;
      while (!unique && attempts < 100) {
        code = __genLicenseCode();
        var existing = null;
        try {
          existing = $app.findFirstRecordByData("license_keys", "code", code);
        } catch (notFound) {
          existing = null;
        }
        if (!existing) unique = true;
        attempts += 1;
      }
      if (!unique)
        return e.json(500, {
          ok: false,
          error: "license_code_generation_failed",
          message: "注册码生成失败，请重试",
        });
      var record = new Record(collection);
      record.set("code", code);
      record.set("note", note);
      record.set("duration", duration);
      record.set("generated_at", generatedAt);
      record.set("unbind_count", 0);
      record.set("status", "unused");
      $app.save(record);
      generated.push(code);
    }
    return e.json(200, {
      ok: true,
      codes: generated,
      count: generated.length,
      duration: duration,
      note: note,
    });
  } catch (err) {
    var message = String((err && err.message) || err);
    return e.json(500, {
      ok: false,
      error: "license_generate_failed",
      message: message,
      fingerprint: message.substring(0, 80),
    });
  }
});

routerAdd("POST", "/api/license/revoke", function (e) {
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
    var info = e.requestInfo();
    var ah = info.headers || {};
    var apwd = String(ah["x_admin_password"] || ah["x-admin-password"] || "");
    var aexp = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var adb = null;
      try {
        var asr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (asr) adb = String(asr.get("value") || "");
      } catch (_) {
        adb = null;
      }
      if (adb) aexp = adb;
      else aexp = $os.getenv("ADMIN_PASSWORD") || aexp;
    } catch (_) {}
    if (!apwd || !$security.equal(String(apwd), String(aexp)))
      return e.json(401, { ok: false, error: "admin_required", message: "需要管理员权限" });

    var body = info.body || {};
    var code = String(body.code || "")
      .trim()
      .toUpperCase();
    if (!code) return e.json(400, { ok: false, error: "code_required", message: "缺少注册码" });
    var record = null;
    try {
      record = $app.findFirstRecordByData("license_keys", "code", code);
    } catch (notFound) {
      record = null;
    }
    if (!record)
      return e.json(404, { ok: false, error: "license_not_found", message: "注册码不存在" });
    record.set("status", "revoked");
    record.set("revoked_at", new Date().toISOString());
    $app.save(record);
    return e.json(200, { ok: true, code: code, status: "revoked" });
  } catch (err) {
    var message = String((err && err.message) || err);
    return e.json(500, {
      ok: false,
      error: "license_revoke_failed",
      message: message,
      fingerprint: message.substring(0, 80),
    });
  }
});

routerAdd("POST", "/api/license/unbind", function (e) {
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
    var info = e.requestInfo();
    var headers = info.headers || info.header || {};
    var token = String(
      headers["x_douya_token"] ||
        headers["x-douya-token"] ||
        headers["X-Douya-Token"] ||
        headers["authorization"] ||
        headers["Authorization"] ||
        "",
    );
    token = token.replace(new RegExp("^Bearer\\s+", "i"), "");
    var parts = token.split(".");
    var authorized = false;
    if (parts.length === 4) {
      var uid = String(parts[0] || "");
      var exp = parseInt(parts[1], 10);
      var signature = String(parts[2] || "");
      var nonce = String(parts[3] || "");
      var now = Math.floor(new Date().getTime() / 1000);
      if (uid && exp >= now) {
        var expected = String(
          $security.hs256(String(uid) + "." + String(exp) + "." + String(nonce), __douyaTokSec()),
        );
        if (expected === signature) {
          try {
            if ($app.findRecordById("douya_users", uid)) authorized = true;
          } catch (ignoreUser) {
            authorized = false;
          }
        }
      }
    }
    if (!authorized)
      return e.json(401, { ok: false, error: "unauthorized", message: "登录已失效，请重新登录" });

    var body = info.body || {};
    var code = String(body.code || "")
      .trim()
      .toUpperCase();
    if (!code) return e.json(400, { ok: false, error: "code_required", message: "缺少注册码" });
    var record = null;
    try {
      record = $app.findFirstRecordByData("license_keys", "code", code);
    } catch (notFound) {
      record = null;
    }
    if (!record)
      return e.json(404, { ok: false, error: "license_not_found", message: "注册码不存在" });
    if (String(record.get("status") || "") === "revoked")
      return e.json(400, {
        ok: false,
        error: "license_revoked",
        message: "已作废的注册码不能解绑",
      });
    if (!String(record.get("machine_id") || ""))
      return e.json(400, {
        ok: false,
        error: "license_not_bound",
        message: "该注册码当前未绑定电脑",
      });

    var ownerUser = String(record.get("owner_user") || "");
    if (!ownerUser)
      return e.json(400, {
        ok: false,
        error: "license_owner_missing",
        message: "注册码没有归属账号，无法扣除解绑费用",
      });
    var wallet = null;
    try {
      wallet = $app.findFirstRecordByData("pocket_wallet_users", "user", ownerUser);
    } catch (ignoreWallet) {
      wallet = null;
    }
    var balance = wallet ? Math.round(Number(wallet.get("balance") || 0) * 100) / 100 : 0;
    if (!wallet || balance < 10)
      return e.json(402, {
        ok: false,
        error: "insufficient_balance",
        message: "归属账号豆芽AI余额不足10元，无法解绑",
        balance: balance,
        required: 10,
        owner_name: String(record.get("owner_name") || ""),
      });

    var newBalance = balance;
    $app.runInTransaction(function (txApp) {
      var txWallet = txApp.findRecordById("pocket_wallet_users", String(wallet.id || ""));
      var txLicense = txApp.findRecordById("license_keys", String(record.id || ""));
      var currentBalance = Math.round(Number(txWallet.get("balance") || 0) * 100) / 100;
      if (currentBalance < 10) throw new Error("insufficient_balance");
      newBalance = Math.round((currentBalance - 10) * 100) / 100;
      txWallet.set("balance", newBalance);
      txApp.save(txWallet);
      var transactionCollection = txApp.findCollectionByNameOrId("transactions");
      var transaction = new Record(transactionCollection);
      transaction.set("user", ownerUser);
      transaction.set("type", "consume");
      transaction.set("amount", 10);
      transaction.set("remark", "[注册码解绑] " + code);
      txApp.save(transaction);
      txLicense.set("machine_id", "");
      txLicense.set("status", "unused");
      txLicense.set("last_unbound_at", new Date().toISOString());
      txLicense.set("unbind_count", Number(txLicense.get("unbind_count") || 0) + 1);
      txApp.save(txLicense);
    });

    return e.json(200, {
      ok: true,
      code: code,
      status: "unused",
      unbind_count: Number(record.get("unbind_count") || 0) + 1,
      charged: 10,
      new_balance: newBalance,
      owner_name: String(record.get("owner_name") || ""),
    });
  } catch (err) {
    var message = String((err && err.message) || err);
    if (message.indexOf("insufficient_balance") >= 0)
      return e.json(402, {
        ok: false,
        error: "insufficient_balance",
        message: "归属账号豆芽AI余额不足10元，无法解绑",
        required: 10,
      });
    return e.json(500, {
      ok: false,
      error: "license_unbind_failed",
      message: message,
      fingerprint: message.substring(0, 80),
    });
  }
});

// ==================== 管理后台接口（x-admin-password 鉴权，全部自包含） ====================

routerAdd("GET", "/api/admin/licenses", function (e) {
  var __genLicenseCode = function () {
    var cs = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var L = String($security.randomStringWithAlphabet(6, cs));
    var R = String($security.randomStringWithAlphabet(6, cs));
    return "ZM-" + L + "-" + R;
  };

  try {
    var ah = e.requestInfo().headers || {};
    var apwd = String(ah["x_admin_password"] || ah["x-admin-password"] || "");
    var aexp = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var adb = null;
      try {
        var asr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (asr) adb = String(asr.get("value") || "");
      } catch (_) {
        adb = null;
      }
      if (adb) aexp = adb;
      else aexp = $os.getenv("ADMIN_PASSWORD") || aexp;
    } catch (_) {}
    if (!apwd || !$security.equal(String(apwd), String(aexp)))
      return e.json(401, { ok: false, error: "admin_required", message: "管理员密码错误" });

    var statusFilter = String((e.requestInfo().query || {}).status || "").trim();
    var filter = "1=1";
    var params = null;
    if (statusFilter && statusFilter !== "all") {
      filter = "status={:s}";
      params = { s: statusFilter };
    }
    var records =
      $app.findRecordsByFilter("license_keys", filter, "-generated_at", 0, 0, params) || [];
    var nowMs = new Date().getTime();
    var items = [];
    for (var i = 0; i < records.length; i++) {
      var rec = records[i];
      var st = String(rec.get("status") || "unused");
      var exp = String(rec.get("expires_at") || "");
      if (st === "active" && exp && new Date(exp).getTime() <= nowMs) {
        st = "expired";
        rec.set("status", st);
        try {
          $app.save(rec);
        } catch (_) {}
      }
      items.push({
        id: String(rec.id || ""),
        code: String(rec.get("code") || ""),
        note: String(rec.get("note") || ""),
        duration: String(rec.get("duration") || ""),
        generated_at: String(rec.get("generated_at") || ""),
        activated_at: String(rec.get("activated_at") || ""),
        expires_at: exp,
        revoked_at: String(rec.get("revoked_at") || ""),
        last_unbound_at: String(rec.get("last_unbound_at") || ""),
        machine_id: String(rec.get("machine_id") || ""),
        owner_user: String(rec.get("owner_user") || ""),
        owner_name: String(rec.get("owner_name") || ""),
        unbind_count: Number(rec.get("unbind_count") || 0),
        status: st,
      });
    }
    var counts = { unused: 0, active: 0, expired: 0, revoked: 0 };
    for (var j = 0; j < items.length; j++) {
      if (counts[items[j].status] !== undefined) counts[items[j].status] += 1;
    }
    return e.json(200, { ok: true, items: items, total: items.length, counts: counts });
  } catch (err) {
    var message = String((err && err.message) || err);
    return e.json(500, {
      ok: false,
      error: "license_list_failed",
      message: message,
      fingerprint: message.substring(0, 80),
    });
  }
});

routerAdd("POST", "/api/admin/licenses/generate", function (e) {
  var __genLicenseCode = function () {
    var cs = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var L = String($security.randomStringWithAlphabet(6, cs));
    var R = String($security.randomStringWithAlphabet(6, cs));
    return "ZM-" + L + "-" + R;
  };

  try {
    var ah = e.requestInfo().headers || {};
    var apwd = String(ah["x_admin_password"] || ah["x-admin-password"] || "");
    var aexp = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var adb = null;
      try {
        var asr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (asr) adb = String(asr.get("value") || "");
      } catch (_) {
        adb = null;
      }
      if (adb) aexp = adb;
      else aexp = $os.getenv("ADMIN_PASSWORD") || aexp;
    } catch (_) {}
    if (!apwd || !$security.equal(String(apwd), String(aexp)))
      return e.json(401, { ok: false, error: "admin_required", message: "管理员密码错误" });

    var body = e.requestInfo().body || {};
    var count = parseInt(body.count, 10);
    var duration = String(body.duration || "1m");
    var note = String(body.note || "").trim();
    var tierReq = String(body.tier || "gold")
      .trim()
      .toLowerCase();
    var tier = "gold";
    // 只保留黄金会员一档：20 线并发、4 个上游通道；历史客户端传 platinum/diamond 也归一到本档
    var tierMap = {
      gold: { name: "黄金会员", concurrency: 20, apiCount: 4 },
      platinum: { name: "黄金会员", concurrency: 20, apiCount: 4 },
      diamond: { name: "黄金会员", concurrency: 20, apiCount: 4 },
    };
    var plan = tierMap[tier];
    if (!count || count < 1 || count > 100)
      return e.json(400, {
        ok: false,
        error: "count_must_be_1_to_100",
        message: "生成数量必须为 1 到 100",
      });
    if (!plan)
      return e.json(400, { ok: false, error: "invalid_tier", message: "请选择有效的会员等级" });
    if (duration !== "1d" && duration !== "1w" && duration !== "1m" && duration !== "1y")
      return e.json(400, { ok: false, error: "invalid_duration", message: "请选择有效期" });

    var collection = $app.findCollectionByNameOrId("license_keys");
    var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var generated = [];
    var generatedAt = new Date().toISOString();
    var membershipNote =
      "[MEMBERSHIP:" +
      tier +
      "] " +
      plan.name +
      "｜并发" +
      plan.concurrency +
      "线｜上游映射" +
      plan.apiCount +
      "个" +
      (note ? "｜" + note : "");
    for (var i = 0; i < count; i++) {
      var code = "",
        unique = false,
        attempts = 0;
      while (!unique && attempts < 100) {
        code =
          "VIP-" +
          String($security.randomStringWithAlphabet(6, alphabet)) +
          "-" +
          String($security.randomStringWithAlphabet(6, alphabet));
        var existing = null;
        try {
          existing = $app.findFirstRecordByData("license_keys", "code", code);
        } catch (nf) {
          existing = null;
        }
        if (!existing) unique = true;
        attempts++;
      }
      if (!unique)
        return e.json(500, {
          ok: false,
          error: "license_code_generation_failed",
          message: "会员注册码生成失败，请重试",
          fingerprint: "membership_code_collision",
        });
      var record = new Record(collection);
      record.set("code", code);
      record.set("note", membershipNote);
      record.set("duration", duration);
      record.set("generated_at", generatedAt);
      record.set("unbind_count", 0);
      record.set("status", "unused");
      $app.save(record);
      generated.push(code);
    }
    return e.json(200, {
      ok: true,
      codes: generated,
      count: generated.length,
      duration: duration,
      tier: tier,
      tier_name: plan.name,
      concurrency_limit: plan.concurrency,
      api_mapping_count: plan.apiCount,
      note: membershipNote,
    });
  } catch (err) {
    var message = String((err && err.message) || err);
    return e.json(500, {
      ok: false,
      error: "license_generate_failed",
      message: message,
      fingerprint: message.substring(0, 80),
    });
  }
});

routerAdd("POST", "/api/admin/licenses/revoke", function (e) {
  try {
    var ah = e.requestInfo().headers || {};
    var apwd = String(ah["x_admin_password"] || ah["x-admin-password"] || "");
    var aexp = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var adb = null;
      try {
        var asr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (asr) adb = String(asr.get("value") || "");
      } catch (_) {
        adb = null;
      }
      if (adb) aexp = adb;
      else aexp = $os.getenv("ADMIN_PASSWORD") || aexp;
    } catch (_) {}
    if (!apwd || !$security.equal(String(apwd), String(aexp)))
      return e.json(401, { ok: false, error: "admin_required", message: "管理员密码错误" });

    var body = e.requestInfo().body || {};
    var code = String(body.code || body.id || "")
      .trim()
      .toUpperCase();
    if (!code) return e.json(400, { ok: false, error: "code_required", message: "缺少注册码" });
    var record = null;
    try {
      record = $app.findFirstRecordByData("license_keys", "code", code);
    } catch (nf) {
      record = null;
    }
    if (!record) {
      try {
        record = $app.findRecordById("license_keys", code);
      } catch (nf2) {
        record = null;
      }
    }
    if (!record)
      return e.json(404, { ok: false, error: "license_not_found", message: "注册码不存在" });
    record.set("status", "revoked");
    record.set("revoked_at", new Date().toISOString());
    $app.save(record);
    return e.json(200, { ok: true, code: String(record.get("code") || ""), status: "revoked" });
  } catch (err) {
    var message = String((err && err.message) || err);
    return e.json(500, {
      ok: false,
      error: "license_revoke_failed",
      message: message,
      fingerprint: message.substring(0, 80),
    });
  }
});

routerAdd("POST", "/api/admin/licenses/unbind", function (e) {
  try {
    var ah = e.requestInfo().headers || {};
    var apwd = String(ah["x_admin_password"] || ah["x-admin-password"] || "");
    var aexp = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var adb = null;
      try {
        var asr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (asr) adb = String(asr.get("value") || "");
      } catch (_) {
        adb = null;
      }
      if (adb) aexp = adb;
      else aexp = $os.getenv("ADMIN_PASSWORD") || aexp;
    } catch (_) {}
    if (!apwd || !$security.equal(String(apwd), String(aexp)))
      return e.json(401, { ok: false, error: "admin_required", message: "管理员密码错误" });

    var body = e.requestInfo().body || {};
    var code = String(body.code || body.id || "")
      .trim()
      .toUpperCase();
    if (!code) return e.json(400, { ok: false, error: "code_required", message: "缺少注册码" });
    var record = null;
    try {
      record = $app.findFirstRecordByData("license_keys", "code", code);
    } catch (nf) {
      record = null;
    }
    if (!record) {
      try {
        record = $app.findRecordById("license_keys", code);
      } catch (nf2) {
        record = null;
      }
    }
    if (!record)
      return e.json(404, { ok: false, error: "license_not_found", message: "注册码不存在" });
    if (String(record.get("status") || "") === "revoked")
      return e.json(400, {
        ok: false,
        error: "license_revoked",
        message: "已作废的注册码不能解绑",
      });
    record.set("machine_id", "");
    if (String(record.get("activated_at") || "")) record.set("status", "active");
    else record.set("status", "unused");
    record.set("last_unbound_at", new Date().toISOString());
    record.set("unbind_count", Number(record.get("unbind_count") || 0) + 1);
    $app.save(record);
    return e.json(200, {
      ok: true,
      code: String(record.get("code") || ""),
      status: String(record.get("status") || ""),
      unbind_count: Number(record.get("unbind_count") || 0),
    });
  } catch (err) {
    var message = String((err && err.message) || err);
    return e.json(500, {
      ok: false,
      error: "license_unbind_failed",
      message: message,
      fingerprint: message.substring(0, 80),
    });
  }
});

// 永久删除注册码（从库中物理删除，不可恢复；用于清理录错/作废的码）
routerAdd("POST", "/api/admin/licenses/delete", function (e) {
  try {
    var ah = e.requestInfo().headers || {};
    var apwd = String(ah["x_admin_password"] || ah["x-admin-password"] || "");
    var aexp = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var adb = null;
      try {
        var asr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (asr) adb = String(asr.get("value") || "");
      } catch (_) {
        adb = null;
      }
      if (adb) aexp = adb;
      else aexp = $os.getenv("ADMIN_PASSWORD") || aexp;
    } catch (_) {}
    if (!apwd || !$security.equal(String(apwd), String(aexp)))
      return e.json(401, { ok: false, error: "admin_required", message: "管理员密码错误" });

    var body = e.requestInfo().body || {};
    var code = String(body.code || body.id || "")
      .trim()
      .toUpperCase();
    if (!code) return e.json(400, { ok: false, error: "code_required", message: "缺少注册码" });
    var record = null;
    try {
      record = $app.findFirstRecordByData("license_keys", "code", code);
    } catch (nf) {
      record = null;
    }
    if (!record) {
      try {
        record = $app.findRecordById("license_keys", code);
      } catch (nf2) {
        record = null;
      }
    }
    if (!record)
      return e.json(404, { ok: false, error: "license_not_found", message: "注册码不存在" });

    // 已被用户激活使用中的注册码不允许直接删除，避免破坏已开通的会员绑定关系
    if (String(record.get("status") || "") === "active" && String(record.get("owner_user") || "")) {
      return e.json(400, {
        ok: false,
        error: "license_in_use",
        message: "该注册码正在使用中，请先作废或解绑后再删除",
      });
    }

    var deletedCode = String(record.get("code") || "");
    $app.delete(record);
    return e.json(200, { ok: true, code: deletedCode, deleted: true });
  } catch (err) {
    var message = String((err && err.message) || err);
    return e.json(500, {
      ok: false,
      error: "license_delete_failed",
      message: message,
      fingerprint: message.substring(0, 80),
    });
  }
});

// 批量永久删除指定状态的注册码（目前用于一键清空所有已作废的码）
routerAdd("POST", "/api/admin/licenses/batch-delete", function (e) {
  try {
    var ah = e.requestInfo().headers || {};
    var apwd = String(ah["x_admin_password"] || ah["x-admin-password"] || "");
    var aexp = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var adb = null;
      try {
        var asr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (asr) adb = String(asr.get("value") || "");
      } catch (_) {
        adb = null;
      }
      if (adb) aexp = adb;
      else aexp = $os.getenv("ADMIN_PASSWORD") || aexp;
    } catch (_) {}
    if (!apwd || !$security.equal(String(apwd), String(aexp)))
      return e.json(401, { ok: false, error: "admin_required", message: "管理员密码错误" });

    var body = e.requestInfo().body || {};
    // 只允许删除非使用中的状态，默认清理已作废
    var status = String(body.status || "revoked").trim();
    var allowed = { revoked: true, expired: true, unused: true };
    if (!allowed[status]) {
      return e.json(400, {
        ok: false,
        error: "invalid_status",
        message: "只允许批量删除已作废、已到期或未使用的注册码",
      });
    }

    var records =
      $app.findRecordsByFilter("license_keys", "status={:s}", "-generated_at", 0, 0, {
        s: status,
      }) || [];

    var deleted = 0;
    var skipped = 0;
    for (var i = 0; i < records.length; i++) {
      var rec = records[i];
      // 二次防护：只有仍在使用中的码跳过；已作废/已到期/未使用一律可清理
      if (String(rec.get("status") || "") === "active") {
        skipped++;
        continue;
      }
      $app.delete(rec);
      deleted++;
    }

    return e.json(200, { ok: true, status: status, deleted: deleted, skipped: skipped });
  } catch (err) {
    var message = String((err && err.message) || err);
    return e.json(500, {
      ok: false,
      error: "license_batch_delete_failed",
      message: message,
      fingerprint: message.substring(0, 80),
    });
  }
});
