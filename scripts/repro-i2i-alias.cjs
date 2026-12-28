// 复现：焕影端图生图报「不支持字段 imageUrl, image_url, init_image」
// 三种字段发法对比，全程不真实提交（Key 池空会 503 收尾，零消耗）。
const { DatabaseSync } = require("node:sqlite");

const DB = "/workspace/pocketbase-bin/pb_data/data.db";
const PB = "http://127.0.0.1:7000";
const USER = "08orwaap5xf8r5r";
const U = "https://example.com/a.jpg";

async function main() {
  const db = new DatabaseSync(DB, { readOnly: true });
  const pw = String(db.prepare("SELECT value FROM site_settings WHERE key='ADMIN_PASSWORD'").get().value);
  db.close();
  const H = { "x-admin-password": pw, "Content-Type": "application/json" };

  let r = await fetch(PB + "/api/admin/keys", {
    method: "POST", headers: H,
    body: JSON.stringify({ user: USER, total_quota: 1 }),
  });
  const kj = await r.json();
  const apiKey = kj.api_key, keyId = kj.item && kj.item.id;
  console.log("createKey:", r.status, apiKey ? "ok" : JSON.stringify(kj));

  const submit = async (label, body) => {
    const res = await fetch(PB + "/v1/images/generations", {
      method: "POST",
      headers: { "Authorization": "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    let j = null; try { j = await res.json(); } catch (_) {}
    const m = j && j.error ? (j.error.message || JSON.stringify(j.error)) : JSON.stringify(j);
    console.log(label + ":", res.status, String(m).slice(0, 220));
  };

  const base = { model: "gpt-image-2-image-to-image-official-stable", prompt: "改图验证" };
  await submit("D1 仅imageUrl", { ...base, imageUrl: U });
  await submit("D2 三别名齐发", { ...base, imageUrl: U, image_url: U, init_image: U });
  await submit("D3 标准imageUrls", { ...base, imageUrls: [U] });

  if (keyId) {
    r = await fetch(PB + "/api/admin/keys/" + keyId, { method: "DELETE", headers: H });
    console.log("deleteKey:", r.status);
  }
  const db2 = new DatabaseSync(DB, { readOnly: true });
  const bal = db2.prepare("SELECT balance FROM pocket_wallet_users WHERE user=?").get(USER).balance;
  const quota = db2.prepare("SELECT COALESCE(SUM(total_quota-used_quota),0) q FROM api_keys").get().q;
  db2.close();
  console.log("BALANCE=" + bal, "RESERVED=" + quota);
}
main().catch((e) => { console.error("FATAL", e.message); process.exit(1); });
