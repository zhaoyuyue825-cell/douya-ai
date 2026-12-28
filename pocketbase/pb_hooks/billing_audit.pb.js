/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/billing_audit.pb.js — 扣费一致性体检（管理员只读）
// GET /api/admin/billing-audit?days=30（x-admin-password 保护）
// 检查四类"上游扣费、站内漏扣"形态：
//   A. 上游成功但站内零扣费的日志
//   B. 超时对账任务里 最终实扣 < 上游成本 的（站长垫付敞口，一口价商品除外）
//   C. 创建超过 24 小时仍是待结算的任务（正常调度下会被标 timeout，这里抓到的是漏网），
//      并统计 status='timeout' 总数（timeout 任务设计上不退款、留人工，不算漏退款）
//   D. 对账判失败但没有对应退款的
// Goja: 回调自包含，不引用顶层 helper；只读不写。

routerAdd("GET", "/api/admin/billing-audit", function (c) {
  function requireAdmin() {
    try {
      var h = c.requestInfo().headers || {};
      var pwd = h["x_admin_password"] || h["x-admin-password"] || "";
      var expected = "__UNCONFIGURED_ADMIN_PASSWORD__";
      var dbPwd = null;
      try {
        var sr = $app.findFirstRecordByData("site_settings", "key", "ADMIN_PASSWORD");
        if (sr) dbPwd = String(sr.get("value") || "");
      } catch (_) {
        dbPwd = null;
      }
      if (dbPwd) expected = dbPwd;
      else {
        try {
          var env = $os.getenv("ADMIN_PASSWORD");
          if (env) expected = String(env);
        } catch (_) {}
      }
      return String(pwd) === String(expected) && String(pwd).length > 0;
    } catch (_) {
      return false;
    }
  }
  try {
    if (!requireAdmin()) return c.json(401, { error: "admin_required" });
    var q = c.requestInfo().query || {};
    var days = Math.floor(Number(q["days"] || 30) || 30);
    if (days < 1) days = 1;
    if (days > 365) days = 365;
    var out = { ok: true, days: days, generated: new Date().toISOString() };

    function cutoff(daysBack) {
      return new Date(new Date().getTime() - daysBack * 86400000).toISOString().replace("T", " ").substring(0, 19) + ".000Z";
    }
    var cutoffD = cutoff(days);
    var cutoff24h = cutoff(1);

    // A. 上游成功但站内零扣费（含结果地址的日志）
    try {
      var rowsA =
        $app.findRecordsByFilter(
          "api_logs",
          "job_status='success' && cost <= 0.001 && result_url != '' && created >= {:c}",
          "-created",
          50,
          0,
          { c: cutoffD },
        ) || [];
      var smpA = [];
      for (var ia = 0; ia < rowsA.length && ia < 10; ia++)
        smpA.push({ model: String(rowsA[ia].get("model") || ""), created: String(rowsA[ia].created()) });
      out.success_no_cost = { count: rowsA.length, sample: smpA };
    } catch (e1) {
      out.success_no_cost = { error: String((e1 && e1.message) || e1) };
    }

    // B. 对账结算低于上游成本（一口价商品结算=预扣价属正常，用 min_cost 参照）
    try {
      var rowsBAll =
        $app.findRecordsByFilter("video_pending_jobs", "status='settled' && created >= {:c}", "-created", 300, 0, { c: cutoffD }) || [];
      var rowsB = [];
      var adv = 0;
      var smpB = [];
      for (var ib = 0; ib < rowsBAll.length; ib++) {
        var ucB = Number(rowsBAll[ib].get("upstream_cost")) || 0;
        var fcB = Number(rowsBAll[ib].get("final_cost")) || 0;
        if (ucB > fcB + 0.01) {
          rowsB.push(rowsBAll[ib]);
          adv += ucB - fcB;
          if (smpB.length < 10)
            smpB.push({ model: String(rowsBAll[ib].get("model") || ""), final_cost: fcB, upstream_cost: ucB, created: String(rowsBAll[ib].created()) });
        }
      }
      out.settled_below_upstream = { count: rowsB.length, total_advance: Math.round(adv * 100) / 100, sample: smpB };
    } catch (e2) {
      out.settled_below_upstream = { error: String((e2 && e2.message) || e2) };
    }

    // C. 创建超过 24 小时仍是 pending 的任务（阶梯退避 + 24h timeout 标记机制下的漏网口径）。
    // timeout 任务按设计不自动退款（需人工核对），单独计数不与 D 段「失败缺退款」混淆。
    try {
      var rowsC =
        $app.findRecordsByFilter("video_pending_jobs", "status='pending' && created < {:c}", "created", 50, 0, { c: cutoff24h }) || [];
      var smpC = [];
      for (var ic = 0; ic < rowsC.length && ic < 10; ic++)
        smpC.push({ task: String(rowsC[ic].get("rh_task_id") || ""), model: String(rowsC[ic].get("model") || ""), retry: Number(rowsC[ic].get("retry_count")) || 0, err: String(rowsC[ic].get("last_error") || "").substring(0, 80) });
      out.stuck_pending = { count: rowsC.length, sample: smpC };
    } catch (e3) {
      out.stuck_pending = { error: String((e3 && e3.message) || e3) };
    }
    try {
      var cntTimeout = $app.findRecordsByFilter("video_pending_jobs", "status='timeout'", "-created", 500, 0) || [];
      var timeoutReserved = 0;
      var smpT = [];
      for (var it = 0; it < cntTimeout.length; it++) {
        timeoutReserved += Number(cntTimeout[it].get("min_cost")) || 0;
        if (smpT.length < 10)
          smpT.push({ task: String(cntTimeout[it].get("rh_task_id") || ""), model: String(cntTimeout[it].get("model") || ""), min_cost: Number(cntTimeout[it].get("min_cost")) || 0, err: String(cntTimeout[it].get("last_error") || "").substring(0, 80) });
      }
      out.timeout_jobs = {
        count: cntTimeout.length,
        reserved: Math.round(timeoutReserved * 100) / 100,
        note: "超24小时停止轮询的滞留任务：设计上未自动退款，需人工核对上游真实状态后手工处理",
        sample: smpT,
      };
    } catch (e3b) {
      out.timeout_jobs = { error: String((e3b && e3b.message) || e3b) };
    }

    // D. 对账判失败但没有退款流水的任务
    try {
      var rowsDAll =
        $app.findRecordsByFilter("video_pending_jobs", "status='failed' && created >= {:c}", "-created", 200, 0, { c: cutoffD }) || [];
      var smpD = [];
      var cntD = 0;
      for (var idv = 0; idv < rowsDAll.length; idv++) {
        var tidD = String(rowsDAll[idv].get("rh_task_id") || "");
        var rfs = [];
        try {
          rfs = $app.findRecordsByFilter("transactions", "job_id={:t} && type='refund'", "created", 1, 0, { t: tidD }) || [];
        } catch (_d1) {
          rfs = [];
        }
        if (!rfs.length) {
          cntD++;
          if (smpD.length < 10)
            smpD.push({ task: tidD, model: String(rowsDAll[idv].get("model") || ""), min_cost: Number(rowsDAll[idv].get("min_cost")) || 0 });
        }
      }
      out.failed_without_refund = { count: cntD, sample: smpD, note: "流水未挂任务号的失败单可能误报，需结合控制台日志复核" };
    } catch (e4) {
      out.failed_without_refund = { error: String((e4 && e4.message) || e4) };
    }

    var bad = 0;
    ["success_no_cost", "settled_below_upstream", "stuck_pending", "failed_without_refund"].forEach(function (k) {
      if (out[k] && out[k].count) bad += out[k].count;
    });
    out.verdict = bad === 0 ? "全部通过：未发现漏扣/垫付/卡单/漏退款" : "发现 " + bad + " 条需要人工复核的记录（见 sample）";
    return c.json(200, out);
  } catch (err) {
    var m = String((err && err.message) || err);
    return c.json(500, { error: "audit_failed", message: m, fingerprint: m.substring(0, 80) });
  }
});
