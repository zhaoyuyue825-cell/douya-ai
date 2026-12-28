/// <reference path="../pb_data/types.d.ts" />

// 豆芽会员：状态查询、余额购买与单月注册码发放。

// 按当前有效会员等级，把用户的上游 API 通道对账到应配额度（既补不足，也收超额）。
// 等级以已激活且未过期的会员订单为准；没有订单时回退到有效会员注册码。
// 免费用户保留 1 把（3 线）；超额通道从最早绑定的开始回收，
// 正有在途任务的通道跳过本次回收；空闲池耗尽时只记录缺口不强占。
// 返回 { tier, tier_name, desired, assigned, shortage, reclaimed, busySkipped }。
routerAdd("POST", "/api/douya/membership/sync-keys", function (e) {
  var __douyaTokSec = function () {
    var secret = "";
    try {
      var setting = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (setting) secret = String(setting.get("value") || "");
    } catch (_) {}
    if (!secret) {
      try {
        secret = String($os.getenv("TOKEN_SECRET") || "");
      } catch (_) {}
    }
    return secret;
  };
  var __userId = function (event) {
    var info = event.requestInfo();
    var headers = info.headers || info.header || {};
    var token = String(
      headers["x_douya_token"] ||
        headers["x-douya-token"] ||
        headers["X-Douya-Token"] ||
        headers["authorization"] ||
        headers["Authorization"] ||
        "",
    ).replace(/^Bearer\s+/i, "");
    var parts = token.split(".");
    if (parts.length !== 4) return "";
    var uid = String(parts[0] || "");
    var expiry = parseInt(parts[1], 10) || 0;
    var signature = String(parts[2] || "");
    var nonce = String(parts[3] || "");
    if (!uid || expiry < Math.floor(new Date().getTime() / 1000)) return "";
    var secret = __douyaTokSec();
    if (!secret) return "";
    var expected = String($security.hs256(uid + "." + expiry + "." + nonce, secret));
    if (!$security.equal(expected, signature)) return "";
    try {
      if (!$app.findRecordById("douya_users", uid)) return "";
    } catch (_) {
      return "";
    }
    return uid;
  };
  try {
    var uid = __userId(e);
    if (!uid)
      return e.json(401, { ok: false, error: "unauthorized", message: "登录已失效，请重新登录" });
    var __reconcileUserRhKeys = function (uid) {
      var plan = null;
      var nowMs = new Date().getTime();
      try {
        var orders =
          $app.findRecordsByFilter(
            "douya_membership_orders",
            "rh_user_id={:u} && status={:s}",
            "-expires_at",
            50,
            0,
            { u: uid, s: "activated" },
          ) || [];
        for (var oi = 0; oi < orders.length; oi++) {
          var orderTier = String(orders[oi].get("tier") || "");
          var orderExpires = new Date(String(orders[oi].get("expires_at") || "")).getTime();
          if (!/^(gold|platinum|diamond)$/.test(orderTier) || !orderExpires || orderExpires <= nowMs)
            continue;
          plan = { tier: "gold", tier_name: "黄金会员", count: 4 };
          break;
        }
      } catch (_) {}
      if (!plan) {
        try {
          var licenses =
            $app.findRecordsByFilter(
              "license_keys",
              "owner_user={:u} && status={:s}",
              "-activated_at",
              50,
              0,
              { u: uid, s: "active" },
            ) || [];
          for (var li = 0; li < licenses.length; li++) {
            var note = String(licenses[li].get("note") || "");
            var match = note.match(/^\[MEMBERSHIP:(gold|platinum|diamond)\]/);
            var licExpires = new Date(String(licenses[li].get("expires_at") || "")).getTime();
            if (!match || !licExpires || licExpires <= nowMs) continue;
            plan = { tier: "gold", tier_name: "黄金会员", count: 4 };
            break;
          }
        } catch (_) {}
      }
      // 免费档：保留 1 把（对应免费 3 线）
      var activePlan = plan || { tier: "free", tier_name: "普通用户", count: 1 };

      var assigned =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "assigned_to={:u} && status={:s}",
          "assigned_at",
          20,
          0,
          { u: uid, s: "assigned" },
        ) || [];
      var assignedCount = assigned.length;
      var userName = uid;
      try {
        var user = $app.findRecordById("douya_users", uid);
        if (user) userName = String(user.get("username") || user.get("email") || uid);
      } catch (_) {}

      // 先回收超额通道（按绑定时间从早到晚），在途任务 >0 的跳过
      var reclaimed = 0;
      var busySkipped = 0;
      if (assigned.length > activePlan.count) {
        var store = $app.store();
        for (var ai = 0; ai < assigned.length && assigned.length - reclaimed > activePlan.count; ai++) {
          var oldKey = assigned[ai];
          var inflight = 0;
          try {
            inflight = Number(
              store.has("rh_upstream_inflight:" + oldKey.id)
                ? store.get("rh_upstream_inflight:" + oldKey.id)
                : 0,
            ) || 0;
          } catch (_) {
            inflight = 0;
          }
          if (inflight > 0) {
            busySkipped += 1;
            continue;
          }
          oldKey.set("status", "free");
          oldKey.set("assigned_to", "");
          oldKey.set("assigned_user", "");
          oldKey.set("assigned_at", "");
          try {
            oldKey.set("api_key_id", "");
          } catch (_) {}
          var reclaimNote =
            "会员到期/降级自动回收｜原" +
            userName +
            "（" +
            activePlan.tier_name +
            "应配 " +
            activePlan.count +
            " 把）";
          try {
            oldKey.set("remark", reclaimNote);
            oldKey.set("note", reclaimNote);
          } catch (_) {}
          $app.save(oldKey);
          reclaimed += 1;
        }
        assignedCount = assigned.length - reclaimed;
      }

      // 2026-11-18：按会员等级自动补 key 方案已删除；余额不足退回后由管理员重新配置。
      return {
        tier: activePlan.tier,
        tier_name: activePlan.tier_name,
        desired: activePlan.count,
        assigned: assignedCount,
        shortage: Math.max(0, activePlan.count - assignedCount),
        reclaimed: reclaimed,
        busy_skipped: busySkipped,
      };
    };
    var result = __reconcileUserRhKeys(uid);
    return e.json(200, {
      ok: true,
      shortage: result.shortage > 0,
      assigned: result.assigned,
      desired: result.desired,
      tier: result.tier,
      tier_name: result.tier_name,
    });
  } catch (err) {
    var message = String((err && err.message) || err);
    return e.json(500, {
      ok: false,
      error: "sync_keys_failed",
      message: message,
      fingerprint: message.substring(0, 80),
    });
  }
});

// GET /api/douya/account/info — 用 sk 密钥查询会员等级、并发、剩余天数、余额。
// 兼容 OpenAI 客户端：Authorization: Bearer sk-xxx 或 x-api-key。
routerAdd("GET", "/api/douya/account/info", function (e) {
  function __fp(m) {
    return String(m || "").substring(0, 80);
  }
  function __shaHex(s) {
    // 必须与 console.pb.js 创建密钥时的 shaHex 完全一致：$security.sha256 返回 hex 字符串，
    // 再逐字符 charCode 转 2 位 hex（历史双重编码），否则查不到 key_hash。
    try {
      var bytes = $security.sha256(String(s || ""));
      var hex = "";
      for (var i = 0; i < bytes.length; i++) {
        var v = bytes[i] & 0xff;
        var hh = v.toString(16);
        if (hh.length < 2) hh = "0" + hh;
        hex += hh;
      }
      return hex;
    } catch (_) {
      return "";
    }
  }
  try {
    var info = e.requestInfo();
    var hh = info.headers || info.header || {};
    var raw = String(
      hh["x_api_key"] ||
        hh["X-Api-Key"] ||
        hh["x-api-key"] ||
        hh["authorization"] ||
        hh["Authorization"] ||
        "",
    ).replace(/^Bearer\s+/i, "");
    if (/^sk_[A-Za-z0-9_-]{8,}$/.test(raw)) raw = "sk-" + raw.substring(3);
    if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(raw))
      return e.json(401, { error: "unauthorized", message: "请使用有效的 API 密钥（sk-xxx）" });
    var kh = __shaHex(raw);
    var keyRec = null;
    try {
      var f =
        $app.findRecordsByFilter("api_keys", "key_hash={:kh}", "-created", 1, 0, { kh: kh }) || [];
      if (f.length) keyRec = f[0];
    } catch (_) {}
    if (!keyRec)
      return e.json(401, { error: "invalid_api_key", message: "API 密钥不存在或已撤销" });
    if (String(keyRec.get("status")) !== "enabled")
      return e.json(403, { error: "api_key_disabled", message: "API 密钥已禁用" });

    var uid = String(keyRec.get("user") || "");
    if (!uid) return e.json(400, { error: "no_owner", message: "该密钥未绑定用户" });

    // 解析会员等级（先查订单，再回退注册码）
    var nowMs = new Date().getTime();
    var tier = "free",
      tierName = "普通用户",
      expiresAt = "",
      isActive = false,
      concurrency = 3,
      daysLeft = 0;
    function __tierPlan() {
      // 只保留黄金会员一档：20 线并发、4 个上游通道；历史白金/钻石订单权益统一归一到本档
      return { tier: "gold", tier_name: "黄金会员", concurrency: 20, count: 4 };
    }
    try {
      var orders =
        $app.findRecordsByFilter(
          "douya_membership_orders",
          "rh_user_id={:u} && status={:s}",
          "-expires_at",
          50,
          0,
          { u: uid, s: "activated" },
        ) || [];
      for (var oi = 0; oi < orders.length; oi++) {
        var ot = String(orders[oi].get("tier") || "");
        if (!/^(gold|platinum|diamond)$/.test(ot)) continue;
        // 到期时间缺失/异常时，按激活时间(或购买时间)+30天兜底推算，避免已激活订单被误判为非会员
        var ox = new Date(String(orders[oi].get("expires_at") || "")).getTime();
        if (!ox || ox <= nowMs) {
          var oBase = new Date(
            String(orders[oi].get("activated_at") || orders[oi].get("created") || ""),
          ).getTime();
          if (oBase) ox = oBase + 2592000000;
        }
        if (!ox || ox <= nowMs) continue;
        var p1 = __tierPlan();
        tier = p1.tier;
        tierName = p1.tier_name;
        concurrency = p1.concurrency;
        expiresAt = new Date(ox).toISOString();
        isActive = true;
        daysLeft = Math.max(0, Math.ceil((ox - nowMs) / 86400000));
        break;
      }
    } catch (_) {}
    if (!isActive) {
      try {
        var licenses =
          $app.findRecordsByFilter(
            "license_keys",
            "owner_user={:u} && status={:s}",
            "-activated_at",
            50,
            0,
            { u: uid, s: "active" },
          ) || [];
        for (var li = 0; li < licenses.length; li++) {
          var note = String(licenses[li].get("note") || "");
          var m = note.match(/^\[MEMBERSHIP:(gold|platinum|diamond)\]/);
          if (!m) continue;
          var lx = new Date(String(licenses[li].get("expires_at") || "")).getTime();
          if (!lx || lx <= nowMs) {
            var lBase = new Date(
              String(
                licenses[li].get("activated_at") ||
                  licenses[li].get("generated_at") ||
                  licenses[li].get("created") ||
                  "",
              ),
            ).getTime();
            if (lBase) lx = lBase + 2592000000;
          }
          if (!lx || lx <= nowMs) continue;
          var p2 = __tierPlan();
          tier = p2.tier;
          tierName = p2.tier_name;
          concurrency = p2.concurrency;
          expiresAt = new Date(lx).toISOString();
          isActive = true;
          daysLeft = Math.max(0, Math.ceil((lx - nowMs) / 86400000));
          break;
        }
      } catch (_) {}
    }

    // 余额
    var balance = 0;
    try {
      var w = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
      if (w) balance = Math.round(Number(w.get("balance") || 0) * 100) / 100;
    } catch (_) {}

    // 密钥额度
    var totalQuota = Math.round(Number(keyRec.get("total_quota") || 0) * 100) / 100;
    var usedQuota = Math.round(Number(keyRec.get("used_quota") || 0) * 100) / 100;

    return e.json(200, {
      ok: true,
      membership: {
        tier: tier,
        tier_name: tierName,
        is_active: isActive,
        expires_at: expiresAt,
        days_left: daysLeft,
        concurrency_limit: concurrency,
      },
      balance: balance,
      api_key: {
        display_name: String(keyRec.get("display_name") || ""),
        key_prefix: String(keyRec.get("key_prefix") || ""),
        total_quota: totalQuota,
        used_quota: usedQuota,
        remaining_quota: Math.max(0, Math.round((totalQuota - usedQuota) * 100) / 100),
      },
    });
  } catch (err) {
    var msg = String((err && err.message) || err);
    return e.json(500, { error: "account_info_failed", message: msg, fingerprint: __fp(msg) });
  }
});

routerAdd("GET", "/api/douya/membership/status", function (e) {
  var __douyaTokSec = function () {
    var secret = "";
    try {
      var setting = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (setting) secret = String(setting.get("value") || "");
    } catch (_) {}
    if (!secret) {
      try {
        secret = String($os.getenv("TOKEN_SECRET") || "");
      } catch (_) {}
    }
    return secret;
  };
  function __shaHex(s) {
    // 与 console.pb.js 创建密钥的 shaHex 保持一致（$security.sha256 返回 hex 串，逐字符 charCode 双重转 hex）
    try {
      var bytes = $security.sha256(String(s || ""));
      var hex = "";
      for (var i = 0; i < bytes.length; i++) {
        var v = bytes[i] & 0xff;
        var hh = v.toString(16);
        if (hh.length < 2) hh = "0" + hh;
        hex += hh;
      }
      return hex;
    } catch (_) {
      return "";
    }
  }
  function __skUid(event) {
    try {
      var info0 = event.requestInfo();
      var h0 = info0.headers || info0.header || {};
      var raw0 = String(
        h0["x_api_key"] ||
          h0["X-Api-Key"] ||
          h0["x-api-key"] ||
          h0["authorization"] ||
          h0["Authorization"] ||
          "",
      ).replace(/^Bearer\s+/i, "");
      if (/^sk_[A-Za-z0-9_-]{8,}$/.test(raw0)) raw0 = "sk-" + raw0.substring(3);
      if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(raw0)) return "";
      var f0 =
        $app.findRecordsByFilter("api_keys", "key_hash={:kh}", "-created", 1, 0, {
          kh: __shaHex(raw0),
        }) || [];
      if (!f0.length) return "";
      if (String(f0[0].get("status") || "") !== "enabled") return "";
      return String(f0[0].get("user") || "");
    } catch (_) {
      return "";
    }
  }
  var __userId = function (event) {
    var info = event.requestInfo();
    var headers = info.headers || info.header || {};
    var token = String(
      headers["x_douya_token"] ||
        headers["x-douya-token"] ||
        headers["X-Douya-Token"] ||
        headers["authorization"] ||
        headers["Authorization"] ||
        "",
    ).replace(/^Bearer\s+/i, "");
    // 登录 token (4 段) 与 sk 密钥（sk- 开头）两种鉴权都支持
    if (/^sk[-_][A-Za-z0-9_-]{6,}/.test(token)) return __skUid(event);
    var parts = token.split(".");
    if (parts.length !== 4) return "";
    var uid = String(parts[0] || "");
    var expiry = parseInt(parts[1], 10) || 0;
    var signature = String(parts[2] || "");
    var nonce = String(parts[3] || "");
    if (!uid || expiry < Math.floor(new Date().getTime() / 1000)) return "";
    var secret = __douyaTokSec();
    if (!secret) return "";
    var expected = String($security.hs256(uid + "." + expiry + "." + nonce, secret));
    if (!$security.equal(expected, signature)) return "";
    try {
      if (!$app.findRecordById("douya_users", uid)) return "";
    } catch (_) {
      return "";
    }
    return uid;
  };
  var __plan = function () {
    // 只保留黄金会员一档：20 线并发、4 个上游通道
    return { tier: "gold", tier_name: "黄金会员", concurrency_limit: 20, api_mapping_count: 4 };
  };

  try {
    var uid = __userId(e);
    if (!uid)
      return e.json(401, {
        ok: false,
        error: "unauthorized",
        message: "登录已失效或 API 密钥无效",
      });

    var nowMs = new Date().getTime();
    var selected = null;
    var selectedTier = "";
    var selectedExpiresAt = "";
    try {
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
        selected = orders[oi];
        selectedTier = orderTier;
        selectedExpiresAt = new Date(orderExpiresMs).toISOString();
        break;
      }
    } catch (_) {}
    var records = [];
    if (!selected)
      try {
        records =
          $app.findRecordsByFilter(
            "license_keys",
            "owner_user={:u} && status={:s}",
            "-activated_at",
            100,
            0,
            { u: uid, s: "active" },
          ) || [];
      } catch (_) {
        records = [];
      }
    for (var i = 0; !selected && i < records.length; i++) {
      var record = records[i];
      var note = String(record.get("note") || "");
      var match = note.match(/^\[MEMBERSHIP:(gold|platinum|diamond)\]/);
      if (!match) continue;
      var expiresAt = String(record.get("expires_at") || "");
      var expiresMs = expiresAt ? new Date(expiresAt).getTime() : 0;
      if (!expiresMs || expiresMs <= nowMs) {
        var licBase = new Date(
          String(
            record.get("activated_at") || record.get("generated_at") || record.get("created") || "",
          ),
        ).getTime();
        if (licBase) expiresMs = licBase + 2592000000;
      }
      if (!expiresMs || expiresMs <= nowMs) {
        try {
          record.set("status", "expired");
          $app.save(record);
        } catch (_) {}
        continue;
      }
      selected = record;
      selectedTier = String(match[1]);
      selectedExpiresAt = new Date(expiresMs).toISOString();
      break;
    }

    // 静默对账：按当前有效等级把名下通道调整到应配数量（免费档保留 1 把）。
    // 只补不收的历史行为在此收口；在途通道跳过本次回收。任何异常都不影响状态返回。
    try {
      var desiredCount = selected ? 4 : 1;
      var tierNameNow = selected ? "黄金会员" : "普通用户";
      var ownedKeys =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "assigned_to={:u} && status={:s}",
          "assigned_at",
          20,
          0,
          { u: uid, s: "assigned" },
        ) || [];
      var storeNow = $app.store();
      var unameNow = uid;
      try {
        var duNow = $app.findRecordById("douya_users", uid);
        if (duNow) unameNow = String(duNow.get("username") || duNow.get("email") || uid);
      } catch (_) {}
      var reclaimedNow = 0;
      for (var ki = 0; ki < ownedKeys.length && ownedKeys.length - reclaimedNow > desiredCount; ki++) {
        var oldK = ownedKeys[ki];
        var inflightNow = 0;
        try {
          inflightNow = Number(
            storeNow.has("rh_upstream_inflight:" + oldK.id)
              ? storeNow.get("rh_upstream_inflight:" + oldK.id)
              : 0,
          ) || 0;
        } catch (_) {
          inflightNow = 0;
        }
        if (inflightNow > 0) continue;
        oldK.set("status", "free");
        oldK.set("assigned_to", "");
        oldK.set("assigned_user", "");
        oldK.set("assigned_at", "");
        try {
          oldK.set("api_key_id", "");
        } catch (_) {}
        var noteReclaim =
          "会员到期/降级自动回收｜原" + unameNow + "（" + tierNameNow + "应配 " + desiredCount + " 把）";
        try {
          oldK.set("remark", noteReclaim);
          oldK.set("note", noteReclaim);
        } catch (_) {}
        $app.save(oldK);
        reclaimedNow += 1;
      }
      // 2026-11-18：按会员等级自动补 key 方案已删除；余额不足退回后由管理员重新配置。
    } catch (_) {}

    if (!selected) {
      var freePlan = __plan("free");
      return e.json(200, {
        tier: freePlan.tier,
        tier_name: freePlan.tier_name,
        expires_at: "",
        is_active: false,
        concurrency_limit: freePlan.concurrency_limit,
        api_mapping_count: freePlan.api_mapping_count,
      });
    }

    var plan = __plan();
    return e.json(200, {
      tier: plan.tier,
      tier_name: plan.tier_name,
      expires_at: selectedExpiresAt || String(selected.get("expires_at") || ""),
      is_active: true,
      concurrency_limit: plan.concurrency_limit,
      api_mapping_count: plan.api_mapping_count,
    });
  } catch (err) {
    var message = String((err && err.message) || err);
    return e.json(500, {
      ok: false,
      error: "membership_status_failed",
      message: message,
      fingerprint: message.substring(0, 80),
    });
  }
});

routerAdd("GET", "/api/douya/membership/records", function (e) {
  var __douyaTokSec = function () {
    var secret = "";
    try {
      var setting = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (setting) secret = String(setting.get("value") || "");
    } catch (_) {}
    if (!secret) {
      try {
        secret = String($os.getenv("TOKEN_SECRET") || "");
      } catch (_) {}
    }
    return secret;
  };
  var __userId = function (event) {
    var info = event.requestInfo();
    var headers = info.headers || info.header || {};
    var token = String(
      headers["x_douya_token"] ||
        headers["x-douya-token"] ||
        headers["X-Douya-Token"] ||
        headers["authorization"] ||
        headers["Authorization"] ||
        "",
    ).replace(/^Bearer\s+/i, "");
    var parts = token.split(".");
    if (parts.length !== 4) return "";
    var uid = String(parts[0] || ""),
      expiry = parseInt(parts[1], 10) || 0,
      signature = String(parts[2] || ""),
      nonce = String(parts[3] || "");
    if (!uid || expiry < Math.floor(new Date().getTime() / 1000)) return "";
    var secret = __douyaTokSec();
    if (!secret) return "";
    var expected = String($security.hs256(uid + "." + expiry + "." + nonce, secret));
    if (!$security.equal(expected, signature)) return "";
    try {
      if (!$app.findRecordById("douya_users", uid)) return "";
    } catch (_) {
      return "";
    }
    return uid;
  };
  var __plan = function (tier) {
    if (tier === "gold") return { tier: "gold", tier_name: "黄金会员", amount: 99 };
    if (tier === "platinum") return { tier: "platinum", tier_name: "白金会员", amount: 199 };
    if (tier === "diamond") return { tier: "diamond", tier_name: "钻石会员", amount: 299 };
    return null;
  };
  var __mask = function (code) {
    code = String(code || "");
    if (code.length <= 10) return code;
    return code.substring(0, 6) + "****" + code.substring(code.length - 4);
  };
  try {
    var uid = __userId(e);
    if (!uid)
      return e.json(401, { ok: false, error: "unauthorized", message: "登录已失效，请重新登录" });
    var records = [];
    try {
      var orders =
        $app.findRecordsByFilter("douya_membership_orders", "rh_user_id={:u}", "-created", 200, 0, {
          u: uid,
        }) || [];
      for (var oi = 0; oi < orders.length; oi++) {
        var orderTier = String(orders[oi].get("tier") || "");
        var orderPlan = __plan(orderTier);
        if (!orderPlan) continue;
        var orderCode = String(orders[oi].get("registration_code") || "");
        var orderStatus =
          String(orders[oi].get("status") || "") === "activated" ? "activated" : "pending";
        records.push({
          id: String(orders[oi].id || ""),
          tier: orderPlan.tier,
          plan_name: String(orders[oi].get("tier_name") || orderPlan.tier_name),
          price: Number(orders[oi].get("amount") || orderPlan.amount),
          code_masked: __mask(orderCode),
          registration_code: orderStatus === "pending" ? orderCode : "",
          purchased_at: String(orders[oi].get("created") || ""),
          activated_at: String(orders[oi].get("activated_at") || ""),
          expires_at: String(orders[oi].get("expires_at") || ""),
          status: orderStatus,
        });
      }
    } catch (_) {
      records = [];
    }
    if (records.length) return e.json(200, { ok: true, records: records });
    var licenses = [];
    try {
      licenses =
        $app.findRecordsByFilter("license_keys", "owner_user={:u}", "-generated_at", 200, 0, {
          u: uid,
        }) || [];
    } catch (_) {
      licenses = [];
    }
    for (var i = 0; i < licenses.length; i++) {
      var license = licenses[i];
      var note = String(license.get("note") || "");
      var match = note.match(/^\[MEMBERSHIP:(gold|platinum|diamond)\]/);
      if (!match) continue;
      var plan = __plan();
      if (!plan) continue;
      var code = String(license.get("code") || "");
      var activatedAt = String(license.get("activated_at") || "");
      var generatedAt = String(license.get("generated_at") || license.get("created") || "");
      records.push({
        id: String(license.id || ""),
        tier: plan.tier,
        plan_name: plan.tier_name,
        price: plan.amount,
        code_masked: __mask(code),
        registration_code: String(license.get("status") || "") === "unused" ? code : "",
        purchased_at: generatedAt,
        activated_at: activatedAt,
        expires_at: String(license.get("expires_at") || ""),
        status: activatedAt ? "activated" : "pending",
      });
    }
    return e.json(200, { ok: true, records: records });
  } catch (err) {
    var message = String((err && err.message) || err);
    return e.json(500, {
      ok: false,
      error: "membership_records_failed",
      message: message,
      fingerprint: message.substring(0, 80),
    });
  }
});

routerAdd("POST", "/api/douya/membership/activate", function (e) {
  var __douyaTokSec = function () {
    var secret = "";
    try {
      var setting = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (setting) secret = String(setting.get("value") || "");
    } catch (_) {}
    if (!secret) {
      try {
        secret = String($os.getenv("TOKEN_SECRET") || "");
      } catch (_) {}
    }
    return secret;
  };
  var __userId = function (event) {
    var info = event.requestInfo();
    var headers = info.headers || info.header || {};
    var token = String(
      headers["x_douya_token"] ||
        headers["x-douya-token"] ||
        headers["X-Douya-Token"] ||
        headers["authorization"] ||
        headers["Authorization"] ||
        "",
    ).replace(/^Bearer\s+/i, "");
    var parts = token.split(".");
    if (parts.length !== 4) return "";
    var uid = String(parts[0] || ""),
      expiry = parseInt(parts[1], 10) || 0,
      signature = String(parts[2] || ""),
      nonce = String(parts[3] || "");
    if (!uid || expiry < Math.floor(new Date().getTime() / 1000)) return "";
    var secret = __douyaTokSec();
    if (!secret) return "";
    var expected = String($security.hs256(uid + "." + expiry + "." + nonce, secret));
    if (!$security.equal(expected, signature)) return "";
    try {
      if (!$app.findRecordById("douya_users", uid)) return "";
    } catch (_) {
      return "";
    }
    return uid;
  };
  var __plan = function () {
    // 只保留黄金会员一档：20 线并发、4 个上游通道
    return { tier: "gold", tier_name: "黄金会员", concurrency_limit: 20, api_mapping_count: 4 };
  };
  try {
    var uid = __userId(e);
    if (!uid)
      return e.json(401, { ok: false, error: "unauthorized", message: "登录已失效，请重新登录" });
    var body = e.requestInfo().body || {};
    var code = String(body.code || body.registration_code || "")
      .trim()
      .toUpperCase();
    if (!code) return e.json(400, { ok: false, error: "code_required", message: "请填写注册码" });
    var license = null;
    try {
      license = $app.findFirstRecordByData("license_keys", "code", code);
    } catch (_) {
      license = null;
    }
    if (!license)
      return e.json(404, {
        ok: false,
        error: "registration_code_not_found",
        message: "注册码不存在",
      });
    var licenseOwner = String(license.get("owner_user") || "");
    if (licenseOwner && licenseOwner !== uid)
      return e.json(403, {
        ok: false,
        error: "registration_code_owner_mismatch",
        message: "该注册码不属于当前账号",
      });
    if (String(license.get("status") || "") !== "unused")
      return e.json(400, {
        ok: false,
        error: "registration_code_unavailable",
        message: "注册码已使用或已失效",
      });
    var note = String(license.get("note") || "");
    var match = note.match(/^\[MEMBERSHIP:(gold|platinum|diamond)\]/);
    if (!match)
      return e.json(400, {
        ok: false,
        error: "not_membership_code",
        message: "该注册码不是会员注册码",
      });
    var plan = __plan();
    var nowMs = new Date().getTime();
    var baseMs = nowMs;
    try {
      var currentMemberships =
        $app.findRecordsByFilter(
          "license_keys",
          "owner_user={:u} && status={:s}",
          "-expires_at",
          100,
          0,
          { u: uid, s: "active" },
        ) || [];
      for (var ci = 0; ci < currentMemberships.length; ci++) {
        var currentNote = String(currentMemberships[ci].get("note") || "");
        if (!/^\[MEMBERSHIP:(gold|platinum|diamond)\]/.test(currentNote)) continue;
        var currentExpires = new Date(
          String(currentMemberships[ci].get("expires_at") || ""),
        ).getTime();
        if (currentExpires > baseMs) baseMs = currentExpires;
      }
    } catch (_) {}
    var expiresAt = new Date(baseMs + 2592000000).toISOString();
    var activatedAt = new Date(nowMs).toISOString();
    var ownerName = uid;
    try {
      var owner = $app.findRecordById("douya_users", uid);
      if (owner) ownerName = String(owner.get("username") || owner.get("email") || uid);
    } catch (_) {}
    var codeForOrder = String(license.get("code") || code || "");
    var amountForOrder = 99;
    // 数据库写锁冲突时自动重试，最多 3 次；runInTransaction 失败会整体回滚，重试不会重复生效
    var __actTxTry = 0;
    for (;;) {
      __actTxTry += 1;
      try {
        $app.runInTransaction(function (txApp) {
      var txLicense = txApp.findRecordById("license_keys", String(license.id || ""));
      if (String(txLicense.get("status") || "") !== "unused")
        throw new Error("registration_code_unavailable");
      var txOwner = String(txLicense.get("owner_user") || "");
      if (txOwner && txOwner !== uid) throw new Error("registration_code_owner_mismatch");
      txLicense.set("owner_user", uid);
      txLicense.set("owner_name", ownerName);
      txLicense.set("activated_at", activatedAt);
      txLicense.set("expires_at", expiresAt);
      txLicense.set("machine_id", "membership:" + uid);
      txLicense.set("status", "active");
      txApp.save(txLicense);

      // 同步写一条已激活的会员订单，保证状态/记录/统计都能查到。
      var orderCol = txApp.findCollectionByNameOrId("douya_membership_orders");
      var order = new Record(orderCol);
      order.set("rh_user_id", uid);
      order.set("tier", plan.tier);
      order.set("tier_name", plan.tier_name);
      order.set("amount", amountForOrder);
      order.set("status", "activated");
      order.set("registration_code", codeForOrder);
      order.set("license_id", String(txLicense.id || ""));
      order.set("activated_at", activatedAt);
      order.set("expires_at", expiresAt);
      try {
        order.set("transaction_id", "membership:" + String(txLicense.id || ""));
      } catch (_) {}
      txApp.save(order);
        });
        break;
      } catch (__actTxErr) {
        var __actTxMsg = String((__actTxErr && __actTxErr.message) || __actTxErr);
        var __actLocky = /database is locked|SQLITE_BUSY|database table is locked|cannot start a transaction/i.test(
          __actTxMsg,
        );
        if (!__actLocky || __actTxMsg.indexOf("registration_code") >= 0 || __actTxTry >= 3)
          throw __actTxErr;
        try {
          var __actT0 = new Date().getTime();
          while (new Date().getTime() - __actT0 < 200 * __actTxTry) {}
        } catch (_) {}
      }
    }

    var reconcile = {
      desired: plan.api_mapping_count,
      assigned: 0,
      shortage: plan.api_mapping_count,
    };
    try {
      var __reconcileUserRhKeys = function (uid) {
        var plan = null;
        var nowMs = new Date().getTime();
        try {
          var orders =
            $app.findRecordsByFilter(
              "douya_membership_orders",
              "rh_user_id={:u} && status={:s}",
              "-expires_at",
              50,
              0,
              { u: uid, s: "activated" },
            ) || [];
          for (var oi = 0; oi < orders.length; oi++) {
            var orderTier = String(orders[oi].get("tier") || "");
            var orderExpires = new Date(String(orders[oi].get("expires_at") || "")).getTime();
            if (!/^(gold|platinum|diamond)$/.test(orderTier) || !orderExpires || orderExpires <= nowMs)
              continue;
            plan = { tier: "gold", tier_name: "黄金会员", count: 4 };
            break;
          }
        } catch (_) {}
        if (!plan) {
          try {
            var licenses =
              $app.findRecordsByFilter(
                "license_keys",
                "owner_user={:u} && status={:s}",
                "-activated_at",
                50,
                0,
                { u: uid, s: "active" },
              ) || [];
            for (var li = 0; li < licenses.length; li++) {
              var note = String(licenses[li].get("note") || "");
              var match = note.match(/^\[MEMBERSHIP:(gold|platinum|diamond)\]/);
              var licExpires = new Date(String(licenses[li].get("expires_at") || "")).getTime();
              if (!match || !licExpires || licExpires <= nowMs) continue;
              plan = { tier: "gold", tier_name: "黄金会员", count: 4 };
              break;
            }
          } catch (_) {}
        }
        if (!plan) return { tier: "free", tier_name: "普通用户", desired: 0, assigned: 0, shortage: 0 };

        var assigned =
          $app.findRecordsByFilter(
            "rh_key_pool",
            "assigned_to={:u} && status={:s}",
            "assigned_at",
            20,
            0,
            { u: uid, s: "assigned" },
          ) || [];
        var assignedCount = assigned.length;
        // 2026-11-18：按会员等级自动补 key 方案已删除；余额不足退回后由管理员重新配置。
        return {
          tier: plan.tier,
          tier_name: plan.tier_name,
          desired: plan.count,
          assigned: assignedCount,
          shortage: plan.count - assignedCount,
        };
      };
      reconcile = __reconcileUserRhKeys(uid);
    } catch (assignmentErr) {
      var assignmentError = String(
        (assignmentErr && assignmentErr.message) || assignmentErr || "key_assignment_failed",
      );
      try {
        $app.logger().error("membership key assignment failed: " + assignmentError);
      } catch (_) {}
      return e.json(503, {
        ok: false,
        error: "key_assignment_failed",
        message: "会员已激活，但上游 API 分配失败，请稍后联系管理员",
        fingerprint: "key_assignment_failed",
        tier: plan.tier,
        tier_name: plan.tier_name,
        expires_at: expiresAt,
        is_active: true,
        assigned_api_count: 0,
        api_mapping_count: plan.api_mapping_count,
      });
    }
    return e.json(200, {
      ok: true,
      message: plan.tier_name + "已激活，有效期一个月",
      tier: plan.tier,
      tier_name: plan.tier_name,
      expires_at: expiresAt,
      is_active: true,
      concurrency_limit: plan.concurrency_limit,
      api_mapping_count: reconcile.desired,
      assigned_api_count: reconcile.assigned,
      api_pool_shortage: reconcile.shortage > 0,
    });
  } catch (err) {
    var message = String((err && err.message) || err);
    if (message.indexOf("registration_code_unavailable") >= 0)
      return e.json(400, {
        ok: false,
        error: "registration_code_unavailable",
        message: "注册码已使用或已失效",
      });
    try {
      $app
        .logger()
        .error("membership activation failed: " + message);
    } catch (_) {}
    // 兜底：把真实错误落盘，避免日志通道不生效时排查无线索
    try {
      var __actFailLine =
        new Date().toISOString() + " ACTIVATE uid=" + String(uid || "") + " err=" + message + "\n";
      var __actFailPrev = "";
      try {
        __actFailPrev = String($filesystem.readFileString("logs/membership_fail.log") || "");
      } catch (_af1) {}
      if (__actFailPrev.length > 60000) __actFailPrev = "";
      $filesystem.writeFileString("logs/membership_fail.log", __actFailPrev + __actFailLine);
    } catch (_af2) {}
    var __actFriendly = /sql:|no rows|result set|database|constraint|not defined/i.test(message)
      ? "激活处理出现异常，请稍后重试；若仍失败请联系客服"
      : message;
    return e.json(500, {
      ok: false,
      error: "membership_activation_failed",
      message: __actFriendly,
      fingerprint: message.substring(0, 80),
    });
  }
});

routerAdd("POST", "/api/douya/membership/purchase", function (e) {
  var __douyaTokSec = function () {
    var secret = "";
    try {
      var setting = $app.findFirstRecordByData("site_settings", "key", "TOKEN_SECRET");
      if (setting) secret = String(setting.get("value") || "");
    } catch (_) {}
    if (!secret) {
      try {
        secret = String($os.getenv("TOKEN_SECRET") || "");
      } catch (_) {}
    }
    return secret;
  };
  var __userId = function (event) {
    var info = event.requestInfo();
    var headers = info.headers || info.header || {};
    var token = String(
      headers["x_douya_token"] ||
        headers["x-douya-token"] ||
        headers["X-Douya-Token"] ||
        headers["authorization"] ||
        headers["Authorization"] ||
        "",
    ).replace(/^Bearer\s+/i, "");
    var parts = token.split(".");
    if (parts.length !== 4) return "";
    var uid = String(parts[0] || "");
    var expiry = parseInt(parts[1], 10) || 0;
    var signature = String(parts[2] || "");
    var nonce = String(parts[3] || "");
    if (!uid || expiry < Math.floor(new Date().getTime() / 1000)) return "";
    var secret = __douyaTokSec();
    if (!secret) return "";
    var expected = String($security.hs256(uid + "." + expiry + "." + nonce, secret));
    if (!$security.equal(expected, signature)) return "";
    try {
      if (!$app.findRecordById("douya_users", uid)) return "";
    } catch (_) {
      return "";
    }
    return uid;
  };
  var __plan = function () {
    // 只保留黄金会员一档：99 元/月、20 线并发、4 个上游通道
    return {
      tier: "gold",
      tier_name: "黄金会员",
      amount: 99,
      concurrency_limit: 20,
      api_mapping_count: 4,
    };
  };
  var __code = function () {
    var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    return (
      "VIP-" +
      String($security.randomStringWithAlphabet(6, alphabet)) +
      "-" +
      String($security.randomStringWithAlphabet(6, alphabet))
    );
  };

  try {
    var uid = __userId(e);
    if (!uid)
      return e.json(401, { ok: false, error: "unauthorized", message: "登录已失效，请重新登录" });
    var body = e.requestInfo().body || {};
    var tier = String(body.tier || "")
      .trim()
      .toLowerCase();
    var plan = __plan();
    if (!plan)
      return e.json(400, { ok: false, error: "invalid_tier", message: "请选择有效的会员等级" });

    var wallet = null;
    try {
      wallet = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
    } catch (_) {
      wallet = null;
    }
    var balance = wallet ? Math.round(Number(wallet.get("balance") || 0) * 100) / 100 : 0;
    if (!wallet || balance < plan.amount) {
      return e.json(402, {
        ok: false,
        error: "insufficient_balance",
        message: "账户余额不足，请先充值",
        balance: balance,
        required: plan.amount,
      });
    }

    var user = $app.findRecordById("douya_users", uid);
    var ownerName = String(user.get("username") || user.get("email") || "");
    var code = "";
    var unique = false;
    for (var attempt = 0; attempt < 100 && !unique; attempt++) {
      code = __code();
      var existed = null;
      try {
        existed = $app.findFirstRecordByData("license_keys", "code", code);
      } catch (_) {
        existed = null;
      }
      unique = !existed;
    }
    if (!unique)
      return e.json(500, {
        ok: false,
        error: "registration_code_failed",
        message: "注册码生成失败，请重试",
        fingerprint: "membership_code_collision",
      });

    var newBalance = balance;
    // 自动激活：同档未过期则顺延一个月，否则从现在起算一个月
    var baseMs = new Date().getTime();
    try {
      var currentActives =
        $app.findRecordsByFilter(
          "license_keys",
          "owner_user={:u} && status={:s}",
          "-expires_at",
          100,
          0,
          { u: uid, s: "active" },
        ) || [];
      for (var ci = 0; ci < currentActives.length; ci++) {
        var cNote = String(currentActives[ci].get("note") || "");
        var cMatch = cNote.match(/^\[MEMBERSHIP:(gold|platinum|diamond)\]/);
        if (!cMatch || cMatch[1] !== plan.tier) continue;
        var cExp = new Date(String(currentActives[ci].get("expires_at") || "")).getTime();
        if (cExp > baseMs) baseMs = cExp;
      }
    } catch (_) {}
    var expiresAt = new Date(baseMs + 2592000000).toISOString();
    var activatedAt = new Date().toISOString();
    var savedLicenseId = "";
    // 数据库写锁冲突（database is locked / SQLITE_BUSY）时自动重试，最多 3 次；
    // runInTransaction 失败会整体回滚，重试不会重复扣款。
    var __txTry = 0;
    for (;;) {
      __txTry += 1;
      savedLicenseId = "";
      try {
        $app.runInTransaction(function (txApp) {
      var txWallet = txApp.findRecordById("pocket_wallet_users", String(wallet.id || ""));
      var currentBalance = Math.round(Number(txWallet.get("balance") || 0) * 100) / 100;
      if (currentBalance < plan.amount) throw new Error("insufficient_balance");
      newBalance = Math.round((currentBalance - plan.amount) * 100) / 100;
      txWallet.set("balance", newBalance);
      txApp.save(txWallet);

      var transaction = new Record(txApp.findCollectionByNameOrId("transactions"));
      transaction.set("user", uid);
      transaction.set("type", "consume");
      transaction.set("amount", plan.amount);
      transaction.set("model_slug", "membership-" + plan.tier);
      transaction.set("remark", "[会员购买] " + plan.tier_name + " 1个月");
      txApp.save(transaction);

      // 直接生成已激活的注册码（不再需要用户手动激活）
      var license = new Record(txApp.findCollectionByNameOrId("license_keys"));
      license.set("code", code);
      license.set(
        "note",
        "[MEMBERSHIP:" +
          plan.tier +
          "] " +
          plan.tier_name +
          "｜并发" +
          plan.concurrency_limit +
          "线｜上游映射" +
          plan.api_mapping_count +
          "个",
      );
      license.set("duration", "1m");
      license.set("generated_at", activatedAt);
      license.set("owner_user", uid);
      license.set("owner_name", ownerName);
      license.set("unbind_count", 0);
      license.set("activated_at", activatedAt);
      license.set("expires_at", expiresAt);
      license.set("machine_id", "membership:" + uid);
      license.set("status", "active");
      txApp.save(license);
      savedLicenseId = String(license.id || "");

      // 同步写一条已激活订单，保证状态/记录/统计都能查到
      var orderCol = txApp.findCollectionByNameOrId("douya_membership_orders");
      var order = new Record(orderCol);
      order.set("rh_user_id", uid);
      order.set("tier", plan.tier);
      order.set("tier_name", plan.tier_name);
      order.set("amount", plan.amount);
      order.set("status", "activated");
      order.set("registration_code", code);
      order.set("license_id", savedLicenseId);
      order.set("activated_at", activatedAt);
      order.set("expires_at", expiresAt);
      try {
        order.set("transaction_id", "membership:" + savedLicenseId);
      } catch (_) {}
      txApp.save(order);
        });
        break;
      } catch (__txErr) {
        var __txMsg = String((__txErr && __txErr.message) || __txErr);
        var __txLocky = /database is locked|SQLITE_BUSY|database table is locked|cannot start a transaction/i.test(
          __txMsg,
        );
        if (!__txLocky || __txMsg.indexOf("insufficient_balance") >= 0 || __txTry >= 3) throw __txErr;
        try {
          var __t0 = new Date().getTime();
          while (new Date().getTime() - __t0 < 200 * __txTry) {}
        } catch (_) {}
      }
    }

    // 按会员等级补齐上游 RH Key（白金=2 个）
    var assignedApi = 0,
      desiredApi = plan.api_mapping_count,
      shortageApi = 0;
    try {
      var __reconcileUserRhKeys = function (uid) {
        var plan = null;
        var nowMs = new Date().getTime();
        try {
          var orders =
            $app.findRecordsByFilter(
              "douya_membership_orders",
              "rh_user_id={:u} && status={:s}",
              "-expires_at",
              50,
              0,
              { u: uid, s: "activated" },
            ) || [];
          for (var oi = 0; oi < orders.length; oi++) {
            var orderTier = String(orders[oi].get("tier") || "");
            var orderExpires = new Date(String(orders[oi].get("expires_at") || "")).getTime();
            if (!/^(gold|platinum|diamond)$/.test(orderTier) || !orderExpires || orderExpires <= nowMs)
              continue;
            plan = { tier: "gold", tier_name: "黄金会员", count: 4 };
            break;
          }
        } catch (_) {}
        if (!plan) {
          try {
            var licenses =
              $app.findRecordsByFilter(
                "license_keys",
                "owner_user={:u} && status={:s}",
                "-activated_at",
                50,
                0,
                { u: uid, s: "active" },
              ) || [];
            for (var li = 0; li < licenses.length; li++) {
              var note = String(licenses[li].get("note") || "");
              var match = note.match(/^\[MEMBERSHIP:(gold|platinum|diamond)\]/);
              var licExpires = new Date(String(licenses[li].get("expires_at") || "")).getTime();
              if (!match || !licExpires || licExpires <= nowMs) continue;
              plan = { tier: "gold", tier_name: "黄金会员", count: 4 };
              break;
            }
          } catch (_) {}
        }
        if (!plan) return { tier: "free", tier_name: "普通用户", desired: 0, assigned: 0, shortage: 0 };

        var assigned =
          $app.findRecordsByFilter(
            "rh_key_pool",
            "assigned_to={:u} && status={:s}",
            "assigned_at",
            20,
            0,
            { u: uid, s: "assigned" },
          ) || [];
        var assignedCount = assigned.length;
        // 2026-11-18：按会员等级自动补 key 方案已删除；余额不足退回后由管理员重新配置。
        return {
          tier: plan.tier,
          tier_name: plan.tier_name,
          desired: plan.count,
          assigned: assignedCount,
          shortage: plan.count - assignedCount,
        };
      };
      var rec = __reconcileUserRhKeys(uid);
      assignedApi = rec.assigned;
      desiredApi = rec.desired;
      shortageApi = rec.shortage;
    } catch (_) {}

    return e.json(200, {
      ok: true,
      payment_url: null,
      message: plan.tier_name + "已开通，有效期至 " + expiresAt.replace("T", " ").substring(0, 16),
      tier: plan.tier,
      tier_name: plan.tier_name,
      registration_code: code,
      duration: "1m",
      expires_at: expiresAt,
      is_active: true,
      concurrency_limit: plan.concurrency_limit,
      api_mapping_count: desiredApi,
      assigned_api_count: assignedApi,
      api_pool_shortage: shortageApi > 0,
      charged: plan.amount,
      balance: newBalance,
    });
  } catch (err) {
    var message = String((err && err.message) || err);
    if (message.indexOf("insufficient_balance") >= 0)
      return e.json(402, {
        ok: false,
        error: "insufficient_balance",
        message: "账户余额不足，请先充值",
      });
    // 数据库等内部错误写服务端日志，对用户只给友好提示，避免把原始报错直接抛出
    try {
      $app
        .logger()
        .error("membership purchase failed uid=" + String(uid || "") + ": " + message);
    } catch (_) {}
    // 兜底：把真实错误落盘，避免日志通道不生效时排查无线索
    try {
      var __failLine =
        new Date().toISOString() + " uid=" + String(uid || "") + " err=" + message + "\n";
      var __failPrev = "";
      try {
        __failPrev = String($filesystem.readFileString("logs/membership_fail.log") || "");
      } catch (_f1) {}
      if (__failPrev.length > 60000) __failPrev = "";
      $filesystem.writeFileString("logs/membership_fail.log", __failPrev + __failLine);
    } catch (_f2) {}
    var __friendly = /sql:|no rows|result set|database|constraint|not defined/i.test(message)
      ? "开通处理出现异常，请稍后重试；若仍失败请联系客服"
      : message;
    return e.json(500, {
      ok: false,
      error: "membership_purchase_failed",
      message: __friendly,
      fingerprint: message.substring(0, 80),
    });
  }
});
