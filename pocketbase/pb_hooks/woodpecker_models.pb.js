/// <reference path="../pb_data/types.d.ts" />

routerAdd("GET", "/api/woodpecker/models/catalog", function (e) {
  if (!e.auth || e.auth.collection().name !== "woodpecker_users") {
    return e.json(401, { error: { type: "unauthorized", message: "请先登录啄木鸟账户" } });
  }
  if (String(e.auth.get("status")) !== "active") {
    return e.json(403, { error: { type: "account_suspended", message: "账户已停用" } });
  }
  try {
    var connection = $app.findFirstRecordByFilter(
      "woodpecker_connections",
      "owner={:owner} && provider='douya'",
      { owner: e.auth.id },
    );
    var encryptionKey = $os.getenv("WOODPECKER_CONNECTION_KEY_V1") || "";
    if (encryptionKey.length !== 32) {
      return e.json(503, {
        error: { type: "service_not_configured", message: "连接服务尚未配置" },
      });
    }
    var decryptedKey = String(
      $security.decrypt(String(connection.get("ciphertext")), encryptionKey),
    );
    if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(decryptedKey)) {
      return e.json(401, { error: { type: "connection_invalid", message: "豆芽AI连接已失效" } });
    }
    var models = [
      "doubao-seed-evolving",
      "qwen3.7-max",
      "gemini-3.5-flash",
      "gpt-5.5",
      "claude-sonnet-5",
      "qwen3.7-plus",
      "deepseek-v4-pro",
    ];
    var data = [];
    for (var i = 0; i < models.length; i++)
      data.push({ id: models[i], object: "model", owned_by: "douya-ai", kind: "text" });
    // 资产生成使用的低价 GPT Image 2 文生图模型。
    // 本站展示与扣费统一按 ¥0.15。
    data.push({
      id: "gpt-image-2-0-text-to-image-channel-low-price",
      object: "model",
      owned_by: "douya-ai",
      kind: "image",
      cn_name: "GPT Image 2.0 低价版",
      price: 0.15,
      endpoint: "/api/woodpecker/models/images/generations",
    });
    return e.json(200, { object: "list", data: data });
  } catch (_) {
    return e.json(404, { error: { type: "connection_required", message: "请先连接豆芽AI" } });
  }
});
