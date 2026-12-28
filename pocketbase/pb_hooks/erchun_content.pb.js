/// <reference path="../pb_data/types.d.ts" />
// pb_hooks/erchun_content.pb.js
// 贰春上游成品长期入口：
//   上游签名地址几十分钟即失效，且其任务号是连续数字、直接暴露会被枚举。
//   这里为每个成品生成一串随机令牌（erchun_content_tokens），客户端拿到的是
//   /v1/erchun/content/<令牌>；访问时实时向上游换取新签名并 302 跳转。
// Goja: 每个回调完全自包含。

onBootstrap(function (e) {
  e.next();
  try {
    var col = null;
    try {
      col = $app.findCollectionByNameOrId("erchun_content_tokens");
    } catch (_) {
      col = null;
    }
    if (!col) {
      col = new Collection({
        type: "base",
        name: "erchun_content_tokens",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: "token", type: "text", required: true, max: 80 },
          { name: "task_id", type: "text", required: true, max: 40 },
          { name: "model", type: "text", max: 80 },
          { name: "created", type: "autodate", onCreate: true },
        ],
        indexes: [
          "CREATE UNIQUE INDEX idx_ect_token ON erchun_content_tokens (token)",
          "CREATE INDEX idx_ect_task ON erchun_content_tokens (task_id)",
        ],
      });
      $app.save(col);
    }
  } catch (err) {
    try {
      $app.logger().error("erchun_content_tokens bootstrap: " + String((err && err.message) || err));
    } catch (_) {}
  }
});

// ---------- GET /v1/erchun/content/{token} ----------
routerAdd("GET", "/v1/erchun/content/{token}", function (ev) {
  function fp(m) {
    return String(m || "").substring(0, 80);
  }
  try {
    var token = String(ev.request.pathValue("token") || "").trim();
    if (!token)
      return ev.json(400, { error: { type: "invalid_request_error", message: "缺少令牌" } });

    var rec = null;
    try {
      rec = $app.findFirstRecordByData("erchun_content_tokens", "token", token);
    } catch (_) {
      rec = null;
    }
    if (!rec)
      return ev.json(404, { error: { type: "not_found", message: "资源不存在或已失效" } });

    var taskId = String(rec.get("task_id") || "");
    var upKey = "";
    // 站点统一贰春 Key（配置文件）优先，兼容旧环境变量兜底
    try {
      var siteBsC = $os.readFile("/workspace/app/project/vibex-capability-keys.json");
      var siteChC = [];
      for (var siteIc = 0; siteIc < siteBsC.length; siteIc++) siteChC.push(String.fromCharCode(siteBsC[siteIc] & 255));
      var siteJC = JSON.parse(siteChC.join(""));
      var siteKC = siteJC && siteJC.keys && siteJC.keys["youkou-openai-v1"];
      if (siteKC && String(siteKC.key || "")) upKey = String(siteKC.key);
    } catch (_) {}
    try {
      if (!upKey) upKey = String($os.getenv("ERCHUN_API_KEY") || "");
    } catch (_) {}
    if (!upKey)
      return ev.json(503, {
        error: { type: "upstream_not_configured", message: "服务暂不可用", fingerprint: fp("upstream_not_configured") },
        message: "服务暂不可用",
        fingerprint: fp("upstream_not_configured"),
      });

    // 实时向上游拉取成品（请求会自动跟到媒体存储、拿到完整字节），再原样透传。
    // 客户端凭长期令牌即可取件，不暴露会过期的短链，也不会因任务号连续被枚举。
    var up = null;
    try {
      up = $http.send({
        url: "https://api.youkou.cc/v1/tasks/" + encodeURIComponent(taskId) + "/content",
        method: "GET",
        headers: { Authorization: "Bearer " + upKey },
        timeout: 60,
      });
    } catch (netE) {
      return ev.json(502, {
        error: { type: "upstream_error", message: "取件失败，请稍后重试", fingerprint: fp(netE) },
        message: "取件失败，请稍后重试",
      });
    }
    if (!up || up.statusCode !== 200 || !up.body || !up.body.length)
      return ev.json(502, {
        error: { type: "upstream_error", message: "暂无可取的成品" },
        message: "暂无可取的成品",
        fingerprint: "emptycontent",
      });
    var ct = "application/octet-stream";
    try {
      ct = String(up.headers["Content-Type"] || up.headers["content-type"] || ct);
    } catch (_) {}
    if (ct.indexOf("application/octet") >= 0) {
      // 上游没给明确类型时按模型兜底：slug 含 image/banana 的按图片，其余是视频
      var __m = String(rec.get("model") || "").toLowerCase();
      if (/image|banana/.test(__m)) ct = "image/png";
      else ct = "video/mp4";
    }
    return ev.blob(200, ct, up.body);
  } catch (err) {
    var m = String((err && err.message) || err);
    return ev.json(500, {
      error: { type: "server_error", message: m.substring(0, 200), fingerprint: fp(m) },
    });
  }
});
