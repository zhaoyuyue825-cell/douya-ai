// app-97b9c39d5cc44f92868206b9027e648c — 一次性成片地址回填（维护工具）
// 历史缺口：部分消费流水写行时没带成片地址（定速结算差额为 0 时不补写新行，
// 且早期路径不写 job_id），导致流水页「结果」列空白。保守两级回填：
// ① transactions.job_id == video_pending_jobs.rh_task_id 且任务有 result_url；
// ② 无 job_id 时兜底：api_logs 成功带链接、同用户同模型、成功时刻落在
//   [流水时间, 流水时间+60分钟] 内，且必须「流水→日志唯一 且 日志→流水唯一」
//   双向唯一才写，任何歧义一律跳过。默认 dry（只统计），?apply=1 才落库。
// 鉴权与 video_reconcile 同款：管理员密码 或 内部标记头（跨文件不能共享 helper，全部内联）。
// ---------- 滞留任务排查（2026年12月资损防控改版：只读为主，绝不退款） ----------
// 旧版按 retry_count>=20 直接退款关单，属于「未确认上游终态就退款」的资损敞口，已废止。
// 新版语义：
// ① 默认（dry）：只读报告——列出 pending 且创建超过 24 小时的滞留任务，不写任何数据。
// ② ?apply=1：仅把「status=pending 且创建超过 24 小时」的任务标记为 status='timeout'
//    并写明 last_error——绝不退款、绝不写退款流水、绝不退钱包，钱的处置全部留人工。
// 阈值可用 ?older_hours=N 覆盖（默认 24）。
routerAdd("POST", "/api/admin/video-reconcile/zombie-sweep", function (e) {
  function readDbZ(key) {
    try {
      var rec = $app.findFirstRecordByData("site_settings", "key", key);
      if (!rec) return null;
      return String(rec.get("value") == null ? "" : rec.get("value"));
    } catch (_) {
      return null;
    }
  }
  function requireAdminZ() {
    var h = e.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var db = readDbZ("ADMIN_PASSWORD");
      if (db !== null && String(db).length > 0) expected = String(db);
      else {
        var env = $os.getenv("ADMIN_PASSWORD");
        if (env !== null && String(env).length > 0) expected = String(env);
      }
    } catch (_) {}
    if (String(pwd) === String(expected)) return true;
    try {
      var tick = h["x_internal_tick"] || h["x-internal-tick"] || "";
      if (String(tick) === "dyc-tick-2026") return true;
    } catch (_) {}
    return false;
  }
  try {
    if (!requireAdminZ()) return e.json(401, { error: "admin_required" });
    var q = e.requestInfo().query || {};
    var applyZ = String(q.apply || "") === "1";
    var olderHours = 24;
    try {
      if (Number(q.older_hours) > 0) olderHours = Number(q.older_hours);
    } catch (_) {}
    var cutoff = new Date(new Date().getTime() - olderHours * 60 * 60 * 1000).toISOString();
    // 滞留 = 仍 pending 且创建超阈值（正常调度下 24h 内会被对账标记 timeout，这里
    // 兜住 python 服务未运行等异常场景）；另外单独统计已标 timeout 的任务数量供人工核对。
    var zjobs =
      $app.findRecordsByFilter(
        "video_pending_jobs",
        "status = 'pending' && created < {:c}",
        "created",
        200,
        0,
        { c: cutoff }
      ) || [];
    var timeoutTotal = 0;
    try {
      timeoutTotal =
        $app.findFullRecordsTotalByFilter("video_pending_jobs", "status = 'timeout'") || 0;
    } catch (_) {}
    var marked = 0;
    var details = [];
    for (var zi = 0; zi < zjobs.length; zi++) {
      var zj = zjobs[zi];
      if (details.length < 20) {
        details.push({
          task: String(zj.get("rh_task_id") || "").substring(0, 24),
          model: String(zj.get("model") || ""),
          retry: Number(zj.get("retry_count")) || 0,
          hold_cost: Number(zj.get("min_cost")) || 0,
          created: String(zj.get("created") || ""),
          last_error: String(zj.get("last_error") || "").substring(0, 120),
        });
      }
      if (!applyZ) {
        marked++;
        continue;
      }
      // 只标 timeout：不退款、不写流水、不动钱包
      zj.set("status", "timeout");
      zj.set(
        "last_error",
        "滞留排查标记：任务创建超过" + olderHours + "小时仍未终态，已停止自动轮询；未自动退款，需人工核对上游真实状态",
      );
      $app.save(zj);
      marked++;
    }
    return e.json(200, {
      ok: true,
      apply: applyZ,
      mode: applyZ ? "mark_timeout_only" : "read_only_report",
      stale_pending: marked,
      timeout_total: timeoutTotal,
      older_hours: olderHours,
      sample: details,
    });
  } catch (err) {
    var mz = String((err && err.message) || err);
    return e.json(500, { error: "zombie_sweep_failed", message: mz, fingerprint: mz.substring(0, 80) });
  }
});

routerAdd("POST", "/api/admin/transactions/backfill-result-url", function (e) {
  function readDb(key) {
    try {
      var rec = $app.findFirstRecordByData("site_settings", "key", key);
      if (!rec) return null;
      return String(rec.get("value") == null ? "" : rec.get("value"));
    } catch (_) {
      return null;
    }
  }
  function requireAdmin2() {
    var h = e.requestInfo().headers || {};
    var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
    var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
    try {
      var db = readDb("ADMIN_PASSWORD");
      if (db !== null && String(db).length > 0) expected = String(db);
      else {
        var env = $os.getenv("ADMIN_PASSWORD");
        if (env !== null && String(env).length > 0) expected = String(env);
      }
    } catch (_) {}
    if (String(pwd) === String(expected)) return true;
    try {
      var tick = h["x_internal_tick"] || h["x-internal-tick"] || "";
      if (String(tick) === "dyc-tick-2026") return true;
    } catch (_) {}
    return false;
  }
  function isoShift(raw, deltaMs) {
    // created 存的是 "YYYY-MM-DD HH:MM:SS.mmmZ"，Goja 需先把空格换成 T
    var s = String(raw || "").replace(" ", "T");
    var ms = new Date(s).getTime();
    if (!ms) return "";
    return new Date(ms + deltaMs).toISOString();
  }
  try {
    if (!requireAdmin2()) return e.json(401, { error: "admin_required" });
    var q = e.requestInfo().query || {};
    var apply = String(q.apply || "") === "1";
    // 任务表：job_id → 成片地址
    var jobMap = {};
    var jobs =
      $app.findRecordsByFilter("video_pending_jobs", "result_url != ''", "-created", 1000, 0) || [];
    function isHttp(u) {
      return /^https?:\/\/\S+$/i.test(String(u || ""));
    }
    for (var j = 0; j < jobs.length; j++) {
      var tid = String(jobs[j].get("rh_task_id") || "");
      var ju = String(jobs[j].get("result_url") || "");
      // 相对路径（如 erchun 内容路由）不是合法绝对链接，流水 url 字段会拒收，跳过
      if (tid && ju && isHttp(ju)) jobMap[tid] = ju;
    }
    var txns =
      $app.findRecordsByFilter(
        "transactions",
        "type = 'consume' && result_url = ''",
        "created",
        500,
        0
      ) || [];
    var scanned = txns.length;
    var filledJob = 0;
    var filledLog = 0;
    var ambiguous = 0;
    var candidates = []; // {i, ids[], logs[]} 第一遍未命中 job 的行
    var logOwners = {}; // logId → 命中它的流水条数
    for (var i = 0; i < txns.length; i++) {
      var t = txns[i];
      var jid = String(t.get("job_id") || "");
      if (jid && jobMap[jid]) {
        if (apply) {
          t.set("result_url", jobMap[jid]);
          $app.save(t);
        }
        filledJob++;
        continue;
      }
      var u = String(t.get("user") || "");
      var m = String(t.get("model_slug") || "");
      if (!u || !m) continue;
      var t1 = isoShift(t.get("created"), 0);
      var t2 = isoShift(t.get("created"), 60 * 60 * 1000);
      if (!t1 || !t2) continue;
      var logs =
        $app.findRecordsByFilter(
          "api_logs",
          "job_status = 'success' && result_url != '' && user = {:u} && model = {:m} && created >= '" +
            t1 +
            "' && created <= '" +
            t2 +
            "'",
          "-created",
          5,
          0,
          { u: u, m: m }
        ) || [];
      var ids = [];
      for (var k = 0; k < logs.length; k++) {
        ids.push(logs[k].id);
        logOwners[logs[k].id] = (logOwners[logs[k].id] || 0) + 1;
      }
      candidates.push({ i: i, ids: ids, logs: logs });
    }
    // 第二遍：流水→日志唯一 且 日志→流水唯一 才写，歧义跳过
    for (var ci = 0; ci < candidates.length; ci++) {
      var cand = candidates[ci];
      if (cand.ids.length !== 1 || logOwners[cand.ids[0]] !== 1) {
        if (cand.ids.length > 1) ambiguous++;
        continue;
      }
      var url = String(cand.logs[0].get("result_url") || "");
      if (!isHttp(url)) continue;
      if (apply) {
        txns[cand.i].set("result_url", url);
        $app.save(txns[cand.i]);
      }
      filledLog++;
    }
    return e.json(200, {
      ok: true,
      apply: apply,
      scanned: scanned,
      filled_job: filledJob,
      filled_log: filledLog,
      ambiguous: ambiguous,
      untouched: scanned - filledJob - filledLog - ambiguous,
    });
  } catch (err) {
    var m2 = String((err && err.message) || err);
    return e.json(500, {
      error: "backfill_failed",
      message: m2,
      fingerprint: m2.substring(0, 80),
    });
  }
});
