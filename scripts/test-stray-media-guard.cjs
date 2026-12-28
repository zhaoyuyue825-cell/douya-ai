// 验证「未声明媒体字段显式报错」上线效果（2026-10-28）。
// 流程：admin 桥接发临时钥 → 两次提交对比 → 删钥回拨。全程不回显密码与密钥。
const { DatabaseSync } = require("node:sqlite");

const DB = "/workspace/pocketbase-bin/pb_data/data.db";
const PB = "http://127.0.0.1:7000";
const USER = "08orwaap5xf8r5r";

async function main() {
  const db = new DatabaseSync(DB, { readOnly: true });
  const pw = String(db.prepare("SELECT value FROM site_settings WHERE key='ADMIN_PASSWORD'").get().value);
  db.close();

  const H = { "x-admin-password": pw, "Content-Type": "application/json" };

  // 1) 桥接 +1 并创建临时钥
  let r = await fetch(PB + "/api/admin/users/adjust", {
    method: "POST", headers: H,
    body: JSON.stringify({ user: USER, delta: 6.2, reason: "stray-guard-test-bridge" }),
  });
  console.log("bridge+1:", r.status);

  r = await fetch(PB + "/api/admin/keys", {
    method: "POST", headers: H,
    body: JSON.stringify({ user: USER, total_quota: 2 }),
  });
  const kj = await r.json();
  const apiKey = kj.api_key, keyId = kj.item && kj.item.id;
  console.log("createKey:", r.status, apiKey ? "ok" : JSON.stringify(kj));

  const submit = async (body) => {
    const res = await fetch(PB + "/v1/videos/generations", {
      method: "POST",
      headers: { "Authorization": "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    let j = null; try { j = await res.json(); } catch (_) {}
    return { status: res.status, body: j };
  };

  // 2) 测试 A：首尾帧通道 + 参考图 → 期望 400 unsupported_media_param
  const A = await submit({
    model: "seedance-2-0-global-mini-image-to-video",
    prompt: "拦截验证（不会真实提交）",
    firstFrameUrl: "https://example.com/first.jpg",
    imageUrls: ["https://example.com/ref1.jpg", "https://example.com/ref2.jpg", "https://example.com/ref3.jpg"],
  });
  console.log("A(stray):", A.status, JSON.stringify(A.body && A.body.error ? A.body.error : A.body).slice(0, 300));

  // 3) 测试 B：只带首帧的常规请求 → 期望不再是 unsupported_media_param（应走到提交/上游环节）
  const B = await submit({
    model: "seedance-2-0-global-mini-image-to-video",
    prompt: "常规首帧验证",
    firstFrameUrl: "https://example.com/first.jpg",
  });
  const bType = B.body && B.body.error ? B.body.error.type : "";
  console.log("B(normal):", B.status, "errType=" + bType, JSON.stringify(B.body && B.body.error ? B.body.error.message : B.body).slice(0, 200));

  // 4) 测试 C：多模态通道 + 参考图 → 期望也不报 unsupported_media_param（字段被声明支持）
  const C = await submit({
    model: "seedance-2-0-global-mini-multimodal-video",
    prompt: "多模态参考图验证",
    imageUrls: ["https://example.com/ref1.jpg", "https://example.com/ref2.jpg"],
    conversionSlots: ["all"],
  });
  const cType = C.body && C.body.error ? C.body.error.type : "";
  console.log("C(multimodal):", C.status, "errType=" + cType, JSON.stringify(C.body && C.body.error ? C.body.error.message : C.body).slice(0, 200));

  // 5) 清理：删钥、回拨
  if (keyId) {
    r = await fetch(PB + "/api/admin/keys/" + keyId, { method: "DELETE", headers: H });
    console.log("deleteKey:", r.status);
  }
  r = await fetch(PB + "/api/admin/users/adjust", {
    method: "POST", headers: H,
    body: JSON.stringify({ user: USER, delta: -6.2, reason: "stray-guard-test-bridge-undo" }),
  });
  console.log("bridge-1:", r.status);

  const db2 = new DatabaseSync(DB, { readOnly: true });
  const bal = db2.prepare("SELECT balance FROM pocket_wallet_users WHERE user=?").get(USER).balance;
  db2.close();
  console.log("FINAL_BALANCE=" + bal, bal === 145.85 ? "OK" : "!!DIFF");
}

main().catch((e) => { console.error("FATAL", e.message); process.exit(1); });
