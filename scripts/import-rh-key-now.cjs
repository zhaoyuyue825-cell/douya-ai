// 把用户截图提供的 RH 正式 Key 装进豆芽渠道池（2026-10-28，急用版）。
// 步骤：① 先验 Key 是否有效（不发起真实生成）② 有效则入池 ③ 打印池数量。不回显 Key 明文。
const { DatabaseSync } = require("node:sqlite");

const KEY = process.env.__RH_KEY;
if (!KEY) { console.log("NO_KEY_ENV"); process.exit(1); }

async function main() {
  // ① 有效性：拿一个不存在的 taskId 查询，Key 无效会报 APIKEY 类错误；Key 有效则报"任务不存在"类
  const q = await fetch("https://www.runninghub.ai/openapi/v2/query", {
    method: "POST",
    headers: { "Authorization": "Bearer " + KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ taskId: "1" }),
  });
  const qj = await q.json().catch(() => ({}));
  const code = qj && qj.code;
  const msg = String((qj && qj.msg) || "");
  console.log("probe:", q.status, "code=" + code, "msg=" + msg.slice(0, 80));
  const keyDead = code === 806 || code === 1602 || /api.?key/i.test(msg);
  if (keyDead) { console.log("RESULT=KEY_INVALID"); process.exit(2); }
  console.log("RESULT=KEY_VALID（进入池导入）");

  // ② 管理端入池
  const db = new DatabaseSync("/workspace/pocketbase-bin/pb_data/data.db", { readOnly: true });
  const pw = String(db.prepare("SELECT value FROM site_settings WHERE key='ADMIN_PASSWORD'").get().value);
  const before = db.prepare("SELECT COUNT(*) AS n FROM rh_key_pool").get().n;
  db.close();
  const r = await fetch("http://127.0.0.1:7000/api/admin/rh-pool/import", {
    method: "POST",
    headers: { "x-admin-password": pw, "Content-Type": "application/json" },
    body: JSON.stringify({ keys: [KEY] }),
  });
  const rj = await r.json().catch(() => ({}));
  console.log("import:", r.status, JSON.stringify(rj).slice(0, 200));

  const db2 = new DatabaseSync("/workspace/pocketbase-bin/pb_data/data.db", { readOnly: true });
  const after = db2.prepare("SELECT COUNT(*) AS n FROM rh_key_pool").get().n;
  const free = db2.prepare("SELECT COUNT(*) AS n FROM rh_key_pool WHERE status='free'").get().n;
  db2.close();
  console.log("POOL before=" + before + " after=" + after + " free=" + free);
}

main().catch((e) => { console.error("FATAL", e.message); process.exit(1); });
