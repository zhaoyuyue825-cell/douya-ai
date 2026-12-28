/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/douya_workflow.pb.js
// 自定义工作流（ComfyUI 工作流）视频生成代理：
//   POST /api/douya/workflows/{workflowId}/run   （sk- 豆芽密钥鉴权）
//   GET  /v1/tasks/{rhTaskId}                    （复用 api_v1.pb.js 已有任务查询）
//
// 提交后把任务登记到 video_pending_jobs（status=pending），后续由
// video_reconcile.pb.js 的定时对账服务轮询上游、按上游实际扣费（×1.3）
// 多退少补、失败退款。本文件只负责「鉴权 + 钱包预扣 + 提交 + 登记」。
// Goja: 回调完全自包含，所有 helper 写在回调内部（顶层函数在事件回调里取不到）。

routerAdd("POST", "/api/douya/workflows/{workflowId}/run", function (e) {
  // 2026-11-18 新规则：无 Key 且名下有「余额不足自动退回」的通道时的提示。
  // 当前余额已高于退回时记录的余额 → 已充值，提示联系管理员重新配置；未充值 → 提示先充值。
  function __balReleaseHint(u0) {
    try {
      if (!u0) return "";
      var du0 = $app.findRecordById("douya_users", String(u0));
      if (!du0) return "";
      var un0 = String(du0.get("username") || du0.get("email") || u0);
      var rel0 = [];
      var tag0 = "｜原" + un0 + "｜";
      var cand0 = $app.findRecordsByFilter("rh_key_pool", "status='free' && remark~'余额不足自动退回'", "-updated", 50, 0) || [];
      for (var ci0 = 0; ci0 < cand0.length; ci0++) { if (String(cand0[ci0].get("remark") || "").indexOf(tag0) >= 0) { rel0 = [cand0[ci0]]; break; } }
      if (!rel0.length) return "";
      var recUp0 = "";
      var candE0 = $app.findRecordsByFilter("rh_key_pool", "status='free' && remark~'会员到期/降级自动回收'", "-updated", 50, 0) || [];
      for (var cj0 = 0; cj0 < candE0.length; cj0++) { if (String(candE0[cj0].get("remark") || "").indexOf("｜原" + un0) >= 0) { recUp0 = String(candE0[cj0].get("updated") || ""); break; } }
      if (recUp0 && recUp0 > String(rel0[0].get("updated") || "")) return "";
      var bal0 = 0;
      try {
        var __wb0 = $app.findFirstRecordByData("pocket_wallet_users", "user", String(u0));
        bal0 = Number(__wb0.get("balance")) || 0;
      } catch (_) {
        bal0 = Number(du0.get("balance") || 0);
      }
      var mm0 = String(rel0[0].get("remark") || "").match(/余额([0-9.]+)/);
      var relBal0 = mm0 ? Number(mm0[1]) : -1;
      if (relBal0 >= 0 ? bal0 > relBal0 : bal0 > 0)
        return "原APIkey因余额不足被退回，请联系管理员重新配置";
      return "豆芽余额不足，请充值后联系管理员重新配置APIKEY";
    } catch (_) {
      return "";
    }
  }
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  function shaHex(s) {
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
      var str = String(s || "");
      var h1 = 0x811c9dc5 >>> 0,
        h2 = 0x1000193 >>> 0;
      for (var j = 0; j < str.length; j++) {
        var c = str.charCodeAt(j);
        h1 = (((h1 ^ c) >>> 0) * 16777619) >>> 0;
        h2 = (((h2 + c) >>> 0) * 2246822519) >>> 0;
      }
      function hx(n) {
        var x = (n >>> 0).toString(16);
        while (x.length < 8) x = "0" + x;
        return x;
      }
      return hx(h1) + hx(h2);
    }
  }
  function readSetting(key) {
    try {
      var rec = $app.findFirstRecordByData("site_settings", "key", key);
      if (rec) return String(rec.get("value") == null ? "" : rec.get("value"));
    } catch (_) {}
    return "";
  }
  function upstreamBase() {
    var b = readSetting("DOUYAAI_MEDIA_UPSTREAM_BASE_URL");
    if (!b) {
      try {
        b = $os.getenv("DOUYAAI_MEDIA_UPSTREAM_BASE_URL") || "";
      } catch (_) {}
    }
    return String(b || "https://www.runninghub.ai").replace(/\/+$/, "");
  }
  function holdCost() {
    var v = Number(readSetting("WORKFLOW_HOLD_COST"));
    if (!isNaN(v) && v > 0) return Math.round(v * 100) / 100;
    return 2.0;
  }
  function isAllowed(id) {
    var allow = readSetting("WORKFLOW_ALLOWED_IDS");
    if (!allow || !allow.trim()) return true;
    var list = allow.split(/[\s,]+/);
    for (var i = 0; i < list.length; i++) {
      if (list[i] && String(list[i]).trim() === String(id)) return true;
    }
    return false;
  }
  function ensureUser(uid) {
    try {
      var r0 = $app.findFirstRecordByData("pocket_wallet_users", "user", uid);
      if (r0) return r0;
    } catch (_) {}
    var col = $app.findCollectionByNameOrId("pocket_wallet_users");
    var nr = new Record(col);
    nr.set("user", uid);
    nr.set("balance", 0);
    $app.save(nr);
    return nr;
  }
  function writeTxn(d) {
    try {
      var col = $app.findCollectionByNameOrId("transactions");
      var r = new Record(col);
      r.set("user", String(d.user || ""));
      r.set("type", String(d.type || ""));
      r.set("amount", Number(d.amount) || 0);
      if (d.model_slug) r.set("model_slug", String(d.model_slug));
      if (d.job_id) r.set("job_id", String(d.job_id));
      if (d.result_url) r.set("result_url", String(d.result_url));
      if (d.remark) r.set("remark", String(d.remark).substring(0, 500));
      $app.save(r);
      return r;
    } catch (_) {
      return null;
    }
  }
  function writeLog(d) {
    try {
      var col = $app.findCollectionByNameOrId("api_logs");
      var r = new Record(col);
      r.set("user", String(d.user || ""));
      r.set("key_id", String(d.key_id || ""));
      r.set("key_prefix", String(d.key_prefix || ""));
      r.set("model", String(d.model || ""));
      if (d.prompt_preview) r.set("prompt_preview", String(d.prompt_preview).substring(0, 200));
      r.set("cost", Number(d.cost) || 0);
      r.set("job_status", String(d.job_status || ""));
      if (d.error_message) r.set("error_message", String(d.error_message).substring(0, 1000));
      if (d.result_url) r.set("result_url", String(d.result_url).substring(0, 2048));
      $app.save(r);
    } catch (_) {}
  }
  // 返回 { key, id }：id 为 rh_key_pool 记录 ID（站点默认 Key 时为空），
  // 写入待结算任务的 rh_key_id，保证查询/对账用同一个上游 Key。
  function pickRhKey(uid) {
    var pool = [];
    try {
      if (uid)
        pool =
          $app.findRecordsByFilter(
            "rh_key_pool",
            "assigned_to={:u} && status={:s}",
            "assigned_at",
            200,
            0,
            { u: String(uid), s: "assigned" },
          ) || [];
    } catch (_) {
      pool = [];
    }
    var store = $app.store();
    // 任务映射与媒体链路一致：名下通道按绑定顺序填满第一把（在跑 5 个）再溢出到下一把。
    // 计数在提交成功后由待结算任务保留，后台对账出终态时递减；提交失败由调用方立即递减。
    var __wfCap = 5;
    var wfPick = null,
      wfCount = 0;
    var wfFb = null,
      wfFbCount = 1e12;
    for (var i = 0; i < pool.length; i++) {
      var kv = String(pool[i].get("key_value") || "");
      var kid = String(pool[i].id || (pool[i].get && pool[i].get("id")) || "");
      if (!kv || !kid) continue;
      var __wkB = "";
      try { __wkB = String(pool[i].get("upstream_base") || ""); } catch (_) {}
      if (__wkB === "erchun" || __wkB === "omni") continue; // 渠道隔离：工作流只取 RH Key（2026-10-28）
      var cnt = 0;
      try {
        var ck = "rh_upstream_inflight:" + kid;
        cnt = Number(store.has(ck) ? store.get(ck) : 0) || 0;
      } catch (_) {
        cnt = 0;
      }
      if (cnt < __wfCap && !wfPick) {
        wfPick = { kv: kv, kid: kid, bs: String(pool[i].get("upstream_base") || "") };
        wfCount = cnt;
      }
      if (cnt < wfFbCount) {
        wfFbCount = cnt;
        wfFb = { kv: kv, kid: kid, bs: String(pool[i].get("upstream_base") || "") };
      }
    }
    if (!wfPick && wfFb) {
      wfPick = wfFb;
      wfCount = wfFbCount;
    }
    if (wfPick) {
      var wfCk = "rh_upstream_inflight:" + wfPick.kid;
      try {
        store.set(wfCk, wfCount + 1);
      } catch (_) {}
      return { key: wfPick.kv, id: wfPick.kid, base: wfPick.bs || "" };
    }
    // 兜底单钥已废除：名下没有可用钥就返回空，由调用方明确报「未绑定上游 Key」。
    return { key: "", id: "", base: "" };
  }
  function authKey() {
    var info = e.requestInfo();
    var h = info.headers || {};
    var authRaw =
      h["x-api-key"] ||
      h["X-Api-Key"] ||
      h["x_api_key"] ||
      h["authorization"] ||
      h["Authorization"] ||
      "";
    if (!authRaw)
      return {
        err: {
          status: 401,
          body: {
            error: {
              type: "invalid_request_error",
              message: "缺少 API Key，请在客户端配置控制台创建的 sk- 豆芽密钥",
            },
          },
        },
      };
    var mm = String(authRaw).match(/^Bearer\s+(.+)$/i);
    var sk = (mm ? mm[1] : String(authRaw)).trim();
    if (/^sk_[A-Za-z0-9_-]{8,}$/.test(sk)) sk = "sk-" + sk.substring(3);
    if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(sk)) {
      return {
        err: {
          status: 401,
          body: {
            error: {
              type: "invalid_api_key",
              message: "API Key 格式非法，请填控制台创建的 sk- 豆芽密钥",
            },
          },
        },
      };
    }
    var kh = shaHex(sk);
    var rec = null;
    try {
      var found =
        $app.findRecordsByFilter("api_keys", "key_hash={:kh}", "-created", 1, 0, { kh: kh }) || [];
      if (found.length) rec = found[0];
    } catch (_) {}
    if (!rec)
      return {
        err: {
          status: 401,
          body: { error: { type: "invalid_api_key", message: "API key 不存在或已撤销" } },
        },
      };
    if (String(rec.get("status")) !== "enabled")
      return {
        err: {
          status: 403,
          body: { error: { type: "api_key_disabled", message: "API key 已禁用" } },
        },
      };
    var wl = String(rec.get("ip_whitelist") || "").trim();
    if (wl) {
      var remote = String(e.request.remoteAddr || "");
      var clientIp = remote.split(":")[0];
      var list = wl.split(/[\n,]+/);
      var ok = false;
      for (var ii = 0; ii < list.length; ii++) {
        if (list[ii].trim() === clientIp) {
          ok = true;
          break;
        }
      }
      if (!ok)
        return {
          err: {
            status: 403,
            body: { error: { type: "ip_not_allowed", message: "IP 不在白名单内" } },
          },
        };
    }
    return { rec: rec };
  }

  var keyRec = null;
  var uid = "";
  var minCost = 0;
  var modelSlug = "";
  var txn = null;
  var refund;

  try {
    var au = authKey();
    if (au.err) return e.json(au.err.status, au.err.body);
    keyRec = au.rec;

    var workflowId = String(e.request.pathValue("workflowId") || "").trim();
    if (!/^[0-9]{6,}$/.test(workflowId))
      return e.json(400, {
        error: { type: "invalid_request_error", message: "工作流 ID 非法（应为纯数字）" },
      });
    if (!isAllowed(workflowId))
      return e.json(403, {
        error: { type: "workflow_not_allowed", message: "该工作流未在白名单内，请联系管理员" },
      });

    var body = e.requestInfo().body || {};
    uid = String(keyRec.get("user") || "");
    var discount = Number(keyRec.get("group_discount")) || 1.0;
    minCost = holdCost();
    modelSlug = "workflow:" + workflowId;

    // refund 必须在任何可能调用它的逻辑之前赋值（块级 function 声明在闭包里不可见）
    refund = function (reason) {
      try {
        var u2 = ensureUser(uid);
        var b2 = Number(u2.get("balance")) || 0;
        u2.set("balance", Math.round((b2 + minCost) * 100) / 100);
        $app.save(u2);
        if (keyRec) {
          var qr = Number(keyRec.get("used_quota")) || 0;
          keyRec.set("used_quota", Math.max(0, Math.round((qr - minCost) * 100) / 100));
          $app.save(keyRec);
        }
        try {
          if (txn) {
            txn.set("remark", (reason || "失败退款") + "（已退款）");
            $app.save(txn);
          }
        } catch (_) {}
        writeTxn({
          user: uid,
          type: "refund",
          amount: minCost,
          model_slug: modelSlug,
          remark: reason || "失败退款",
        });
      } catch (_) {}
    };

    var totalQuota = Number(keyRec.get("total_quota")) || 0;
    var usedQuota = Number(keyRec.get("used_quota")) || 0;
    if (totalQuota > 0 && usedQuota + minCost > totalQuota) {
      var qmsg =
        "该密钥消费已达上限（已用 ¥" +
        usedQuota.toFixed(2) +
        " / 上限 ¥" +
        totalQuota.toFixed(2) +
        "）";
      writeLog({
        user: uid,
        key_id: keyRec.id,
        key_prefix: keyRec.get("key_prefix"),
        model: modelSlug,
        cost: 0,
        job_status: "quota_exceeded",
        error_message: qmsg,
      });
      return e.json(402, {
        type: "insufficient_quota",
        code: "quota_exceeded",
        message: qmsg,
        error: { type: "insufficient_quota", message: qmsg },
      });
    }

    // 原子预扣
    var holdOk = false;
    try {
      $app.runInTransaction(function (txApp) {
        var txUser = txApp.findFirstRecordByData("pocket_wallet_users", "user", uid);
        if (!txUser) {
          var wcol = txApp.findCollectionByNameOrId("pocket_wallet_users");
          txUser = new Record(wcol);
          txUser.set("user", uid);
          txUser.set("balance", 0);
          txApp.save(txUser);
        }
        var txBal = Number(txUser.get("balance")) || 0;
        // 2026-11-19 新规则：任务消费必须严格低于当前余额才允许转发。
        if (txBal - 0.0000001 <= minCost) throw new Error("insufficient_balance");
        txUser.set("balance", Math.round((txBal - minCost) * 100) / 100);
        txApp.save(txUser);
        if (totalQuota > 0) {
          var txKey = txApp.findRecordById("api_keys", String(keyRec.id || ""));
          var txUsed = Number(txKey.get("used_quota")) || 0;
          if (txUsed + minCost > totalQuota + 0.0000001) throw new Error("key_quota_exceeded");
          txKey.set("used_quota", Math.round((txUsed + minCost) * 100) / 100);
          txApp.save(txKey);
        }
        holdOk = true;
      });
    } catch (he) {
      holdOk = false;
    }
    if (!holdOk) {
      var balNow = Number(ensureUser(uid).get("balance")) || 0;
      var bmsg =
        "钱包余额不足，本次需预扣 ¥" +
        minCost.toFixed(2) +
        "，当前余额 ¥" +
        balNow.toFixed(2) + "。请充值后再试。";
      writeLog({
        user: uid,
        key_id: keyRec.id,
        key_prefix: keyRec.get("key_prefix"),
        model: modelSlug,
        cost: 0,
        job_status: "insufficient_balance",
        error_message: bmsg,
      });
      return e.json(402, {
        type: "insufficient_quota",
        code: "insufficient_balance",
        message: bmsg,
        need: minCost,
        balance: balNow,
        error: { type: "insufficient_quota", message: bmsg },
      });
    }

    if (!(totalQuota > 0)) {
      try {
        keyRec.set(
          "last_used_at",
          new Date().toISOString().replace("T", " ").substring(0, 19) + ".000Z",
        );
        $app.save(keyRec);
      } catch (_) {}
    }

    txn = writeTxn({
      user: uid,
      type: "consume",
      amount: minCost,
      model_slug: modelSlug,
      remark: "工作流 " + workflowId + " 预扣",
    });

    // 组装上游请求体：自定义工作流接口只认原生字段，不能带 appCode/vibexAppId
    // （那是标准 VibeX 模型计费链路用的，带上会被上游当成企业应用找用户，返回"未找到对应用户"）。
    var payload = {};
    if (body.nodeInfoList !== undefined) payload.nodeInfoList = body.nodeInfoList;
    else payload.nodeInfoList = [];
    if (
      body.instanceType !== undefined &&
      body.instanceType !== null &&
      body.instanceType !== ""
    )
      payload.instanceType = String(body.instanceType);
    else payload.instanceType = "default";
    // usePersonalQueue 上游要求字符串 "true"/"false"
    if (body.usePersonalQueue !== undefined && body.usePersonalQueue !== null && body.usePersonalQueue !== "")
      payload.usePersonalQueue = String(body.usePersonalQueue);
    else payload.usePersonalQueue = "false";
    if (body.addMetadata !== undefined) payload.addMetadata = !!body.addMetadata;
    else payload.addMetadata = true;

    var rhKeyObj = pickRhKey(uid);
    if (!rhKeyObj || !rhKeyObj.key) {
      refund("无可用上游 Key");
      var kem = __balReleaseHint(uid) || "上游密钥未配置，请联系管理员";
      return e.json(503, {
        error: { type: "key_pool_exhausted", message: kem, fingerprint: fp(kem) },
        message: kem,
      });
    }
    var rhKey = rhKeyObj.key;
    var rhKeyId = rhKeyObj.id;
    // 选 key 时已把该通道在途计数 +1：提交失败立即减回；提交成功由待结算任务保留、后台对账终态时释放。
    var __wfCountReleased = false;
    function releaseWfCount() {
      if (__wfCountReleased || !rhKeyId) return;
      try {
        var __ws = $app.store(),
          __wck = "rh_upstream_inflight:" + rhKeyId;
        var __wn = Number(__ws.has(__wck) ? __ws.get(__wck) : 0) || 0;
        __ws.set(__wck, Math.max(0, __wn - 1));
      } catch (_) {}
      __wfCountReleased = true;
    }

    var submitUrl =
      (rhKeyObj.base && rhKeyObj.base !== "omni"
        ? String(rhKeyObj.base).replace(/\/+$/, "")
        : upstreamBase()) + "/openapi/v2/run/workflow/" + workflowId;
    var sr = null,
      sraw = "",
      sp = null,
      em0 = "";
    for (var attempt = 0; attempt < 2; attempt++) {
      try {
        sr = $http.send({
          url: submitUrl,
          method: "POST",
          headers: { Authorization: "Bearer " + rhKey, "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          timeout: 30,
        });
        sraw = sr && typeof sr.raw === "string" ? sr.raw : "";
        try {
          sp = JSON.parse(sraw);
        } catch (_) {
          sp = null;
        }
      } catch (se) {
        sr = null;
        em0 = String((se && se.message) || se);
      }
      if (sr && sr.statusCode >= 200 && sr.statusCode < 300 && sp && sp.taskId) break;
      em0 =
        (sp &&
          (sp.errorMsg || sp.errorMessage || sp.message || (sp.error && sp.error.message))) ||
        em0 ||
        sraw ||
        "上游提交失败";
      var low = String(em0).toLowerCase();
      if (
        attempt === 0 &&
        (low.indexOf("busy") >= 0 || low.indexOf("稍后") >= 0 || low.indexOf("congestion") >= 0)
      ) {
        try {
          sleep(1500);
        } catch (_) {}
        continue;
      }
      break;
    }

    if (!sr || sr.statusCode < 200 || sr.statusCode >= 300) {
      refund("上游 HTTP 错误");
      releaseWfCount();
      var m1 = String(em0 || sraw || "上游提交失败").substring(0, 500);
      writeLog({
        user: uid,
        key_id: keyRec.id,
        key_prefix: keyRec.get("key_prefix"),
        model: modelSlug,
        cost: 0,
        job_status: "submit_failed",
        error_message: m1,
      });
      return e.json(502, {
        error: { type: "upstream_error", message: m1, fingerprint: fp(m1) },
        message: m1,
      });
    }
    if (!sp || !sp.taskId) {
      refund("上游未返回 taskId");
      releaseWfCount();
      var m2 = String(em0 || sraw || "上游未返回任务 ID").substring(0, 500);
      writeLog({
        user: uid,
        key_id: keyRec.id,
        key_prefix: keyRec.get("key_prefix"),
        model: modelSlug,
        cost: 0,
        job_status: "submit_bad_response",
        error_message: m2,
      });
      return e.json(502, {
        error: { type: "upstream_error", message: m2, fingerprint: fp(m2) },
        message: m2,
      });
    }

    var rhTaskId = String(sp.taskId);

    // 登记待结算任务：video_reconcile 定时任务轮询并按实际扣费结算
    var pcol = null;
    try {
      pcol = $app.findCollectionByNameOrId("video_pending_jobs");
    } catch (_) {
      pcol = null;
    }
    if (pcol) {
      var exist = null;
      try {
        exist = $app.findFirstRecordByData("video_pending_jobs", "rh_task_id", rhTaskId);
      } catch (_) {}
      if (!exist) {
        var pr = new Record(pcol);
        pr.set("rh_task_id", rhTaskId);
        pr.set("user", uid);
        pr.set("key_id", String(keyRec.id || ""));
        try {
          pr.set("key_prefix", String(keyRec.get("key_prefix") || ""));
        } catch (_) {}
        pr.set("model", modelSlug);
        pr.set("rh_key_id", rhKeyId);
        pr.set("status", "pending");
        pr.set("min_cost", minCost);
        pr.set("discount", discount);
        pr.set("media_kind", "video");
        pr.set("billing_unit", "call");
        pr.set("prompt_preview", "工作流 " + workflowId);
        pr.set("retry_count", 0);
        try {
          $app.save(pr);
        } catch (perr) {
          try {
            $app.logger().error(
              "workflow pending save: " + String((perr && perr.message) || perr),
            );
          } catch (_) {}
        }
      }
    }

    try {
      if (txn) {
        txn.set("job_id", rhTaskId);
        $app.save(txn);
      }
    } catch (_) {}

    writeLog({
      user: uid,
      key_id: keyRec.id,
      key_prefix: keyRec.get("key_prefix"),
      model: modelSlug,
      cost: minCost,
      job_status: "submitted",
    });

    return e.json(200, {
      pending: true,
      task_id: rhTaskId,
      status: "running",
      workflow_id: workflowId,
      hold_cost: minCost,
      message: "任务已提交，用 GET /v1/tasks/" + rhTaskId + " 查询结果",
    });
  } catch (err) {
    var m = String((err && err.message) || err);
    try {
      if (minCost > 0 && typeof refund === "function") refund("异常自动退款");
    } catch (_) {}
    return e.json(500, {
      error: { type: "server_error", message: m.substring(0, 200) },
      fingerprint: fp(m),
    });
  }
});

// 工作流专用媒体上传：走 www.runninghub.cn（本套 Key 在 .cn 主站有效，
// .ai 的上传端点会返回 "API Key 不存在"）。需要 sk- 鉴权，与工作流提交一致。
routerAdd("POST", "/api/douya/workflows/media/upload", function (e) {
  // 2026-11-18 新规则：余额不足退回场景的无 Key 提示（详见 run 回调内同名函数）。
  function __balReleaseHint(u0) {
    try {
      if (!u0) return "";
      var du0 = $app.findRecordById("douya_users", String(u0));
      if (!du0) return "";
      var un0 = String(du0.get("username") || du0.get("email") || u0);
      var rel0 = [];
      var tag0 = "｜原" + un0 + "｜";
      var cand0 = $app.findRecordsByFilter("rh_key_pool", "status='free' && remark~'余额不足自动退回'", "-updated", 50, 0) || [];
      for (var ci0 = 0; ci0 < cand0.length; ci0++) { if (String(cand0[ci0].get("remark") || "").indexOf(tag0) >= 0) { rel0 = [cand0[ci0]]; break; } }
      if (!rel0.length) return "";
      var recUp0 = "";
      var candE0 = $app.findRecordsByFilter("rh_key_pool", "status='free' && remark~'会员到期/降级自动回收'", "-updated", 50, 0) || [];
      for (var cj0 = 0; cj0 < candE0.length; cj0++) { if (String(candE0[cj0].get("remark") || "").indexOf("｜原" + un0) >= 0) { recUp0 = String(candE0[cj0].get("updated") || ""); break; } }
      if (recUp0 && recUp0 > String(rel0[0].get("updated") || "")) return "";
      var bal0 = 0;
      try {
        var __wb0 = $app.findFirstRecordByData("pocket_wallet_users", "user", String(u0));
        bal0 = Number(__wb0.get("balance")) || 0;
      } catch (_) {
        bal0 = Number(du0.get("balance") || 0);
      }
      var mm0 = String(rel0[0].get("remark") || "").match(/余额([0-9.]+)/);
      var relBal0 = mm0 ? Number(mm0[1]) : -1;
      if (relBal0 >= 0 ? bal0 > relBal0 : bal0 > 0)
        return "原APIkey因余额不足被退回，请联系管理员重新配置";
      return "豆芽余额不足，请充值后联系管理员重新配置APIKEY";
    } catch (_) {
      return "";
    }
  }
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  function shaHex(s) {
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
  // 鉴权：sk- 豆芽密钥
  var info = e.requestInfo();
  var h = info.headers || {};
  var authRaw =
    h["x-api-key"] || h["X-Api-Key"] || h["authorization"] || h["Authorization"] || "";
  if (!authRaw)
    return e.json(401, {
      error: { type: "invalid_request_error", message: "缺少 API Key" },
    });
  var mm = String(authRaw).match(/^Bearer\s+(.+)$/i);
  var sk = (mm ? mm[1] : String(authRaw)).trim();
  if (/^sk_[A-Za-z0-9_-]{8,}$/.test(sk)) sk = "sk-" + sk.substring(3);
  if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(sk))
    return e.json(401, { error: { type: "invalid_api_key", message: "API Key 格式非法" } });
  var rec = null;
  try {
    var found =
      $app.findRecordsByFilter(
        "api_keys",
        "key_hash={:kh}",
        "-created",
        1,
        0,
        { kh: shaHex(sk) },
      ) || [];
    if (found.length) rec = found[0];
  } catch (_) {}
  if (!rec)
    return e.json(401, { error: { type: "invalid_api_key", message: "API key 不存在或已撤销" } });
  if (String(rec.get("status")) !== "enabled")
    return e.json(403, { error: { type: "api_key_disabled", message: "API key 已禁用" } });

  // 取上游 Key：优先分配给该用户的，再站点默认
  var uid = String(rec.get("user") || "");
  var upKey = "";
  var upPinW = "";
  try {
    if (uid) {
      var asg =
        $app.findRecordsByFilter(
          "rh_key_pool",
          "assigned_to={:u} && status={:s}",
          "assigned_at",
          50,
          0,
          { u: uid, s: "assigned" },
        ) || [];
      for (var __waI = 0; __waI < asg.length; __waI++) {
        var __waB = "";
        try { __waB = String(asg[__waI].get("upstream_base") || ""); } catch (_) {}
        if (__waB === "erchun" || __waB === "omni") continue; // 渠道隔离（2026-10-28）
        upKey = String(asg[__waI].get("key_value") || "");
        try {
          upPinW = String(asg[__waI].get("upstream_base") || "");
        } catch (_) {}
        if (upKey) break;
      }
    }
  } catch (_) {}
  // 2026-11-19 新规则：废除自动认领——无绑定 Key 一律明确报错，由管理员统一配置。
  if (!upKey) {
    try {
      if (false && uid) {
        var __wfFree =
          $app.findRecordsByFilter("rh_key_pool", "status={:s}", "created", 50, 0, {
            s: "free",
          }) || [];
        var __wfk = null;
        for (var __wfI = 0; __wfI < __wfFree.length; __wfI++) {
          var __wfb0 = "";
          try { __wfb0 = String(__wfFree[__wfI].get("upstream_base") || ""); } catch (_) {}
          if (__wfb0 === "erchun" || __wfb0 === "omni") continue; // 渠道隔离（2026-10-28）
          __wfk = __wfFree[__wfI];
          break;
        }
        if (__wfk) {
          var __wfUname = uid;
          try {
            var __wfDu = $app.findRecordById("douya_users", uid);
            if (__wfDu) __wfUname = String(__wfDu.get("username") || uid);
          } catch (_) {}
          __wfk.set("status", "assigned");
          __wfk.set("assigned_to", uid);
          __wfk.set("assigned_user", __wfUname);
          __wfk.set("assigned_at", new Date().toISOString());
          $app.save(__wfk);
          upKey = String(__wfk.get("key_value") || "");
          try {
            upPinW = String(__wfk.get("upstream_base") || "");
          } catch (_) {}
        }
      }
    } catch (_) {}
  }
  if (!upKey) {
    var __wfNoKeyMsg =
      __balReleaseHint(uid) || "该账号未绑定上游 Key，且 Key 池暂无空闲 Key，请联系管理员绑定后重试";
    return e.json(503, {
      error: {
        type: "key_pool_exhausted",
        message: __wfNoKeyMsg,
        fingerprint: "no_bound_upstream_key",
      },
      message: __wfNoKeyMsg,
      fingerprint: "no_bound_upstream_key",
    });
  }

  var rhFile = null;
  var fileType = "image";
  try {
    try {
      e.request.parseMultipartForm(64 << 20);
    } catch (_) {}
    var mf = e.request.multipartForm;
    if (mf && mf.value && mf.value["fileType"] && mf.value["fileType"].length)
      fileType = String(mf.value["fileType"][0] || "image");
    if (mf && mf.file && mf.file["file"] && mf.file["file"].length)
      rhFile = $filesystem.fileFromMultipart(mf.file["file"][0]);
  } catch (_) {
    rhFile = null;
  }
  if (!rhFile)
    return e.json(400, { error: { type: "invalid_upload", message: "请上传 file 字段" } });

  fileType = String(fileType || "image").toLowerCase();
  if (["image", "audio", "video", "zip"].indexOf(fileType) < 0) fileType = "image";

  var form = new FormData();
  form.append("file", rhFile);
  form.append("apiKey", upKey);
  var upUrl =
    (upPinW && upPinW !== "omni" && upPinW !== "erchun"
      ? String(upPinW).replace(/\/+$/, "")
      : "https://www.runninghub.cn") + "/openapi/v2/media/upload/binary";
  var res = null;
  try {
    res = $http.send({
      url: upUrl,
      method: "POST",
      headers: { Authorization: "Bearer " + upKey },
      body: form,
      timeout: 60,
    });
  } catch (se) {
    var em0 = String((se && se.message) || se);
    return e.json(502, {
      error: { type: "upstream_error", message: em0, fingerprint: fp(em0) },
      message: em0,
    });
  }
  var raw = res && typeof res.raw === "string" ? res.raw : "";
  var j = null;
  try {
    j = JSON.parse(raw);
  } catch (_) {
    j = null;
  }
  if (!res || res.statusCode < 200 || res.statusCode >= 300 || !j || j.code !== 0 || !j.data) {
    var em = (j && (j.msg || j.message)) || raw || "上传失败";
    return e.json(502, {
      error: { type: "rh_upload_failed", message: String(em).substring(0, 500), fingerprint: fp(em) },
      message: String(em).substring(0, 500),
    });
  }
  var d = j.data || {};
  return e.json(200, {
    ok: true,
    download_url: d.download_url || d.downloadUrl || "",
    downloadUrl: d.download_url || d.downloadUrl || "",
    fileName: d.fileName || "",
    size: d.size || 0,
  });
});
