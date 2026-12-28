// 冒烟：GT 2.6 FLARE 走 apigoto 专属渠道端到端（真实上游一次，low|1k 档）。
// 全程：临时建会员密钥 → 真实调用 → 校验返回直链可取 → 删密钥。余额与流水由外层脚本核对。
const PB = "http://127.0.0.1:7000";
const USER = "08orwaap5xf8r5r";

async function main() {
  let r = await fetch(PB + "/api/admin/keys", {
    method: "POST",
    headers: { "x-admin-password": "douya2026admin", "Content-Type": "application/json" },
    body: JSON.stringify({ user: USER, total_quota: 1 }),
  });
  const kj = await r.json();
  const apiKey = kj.api_key, keyId = kj.item && kj.item.id;
  console.log("createKey:", r.status, apiKey ? "ok" : JSON.stringify(kj).slice(0, 200));
  if (!apiKey) process.exit(1);

  const t0 = Date.now();
  const res = await fetch(PB + "/v1/images/generations", {
    method: "POST",
    headers: { "Authorization": "Bearer " + apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.argv[2] || "omni-gtimg26-flare",
      prompt: "雨后的森林小径，晨光穿过树叶，水彩风格",
      aspect_ratio: "1:1",
    }),
  });
  let j = null; try { j = await res.json(); } catch (_) {}
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const cand = j && j.data && j.data[0] ? j.data[0] : null;
  const hasUrl = !!(cand && cand.url);
  console.log("submit:", res.status, "耗时" + secs + "s");
  console.log("resp:", JSON.stringify(j).slice(0, 400));
  if (hasUrl) {
    const u = String(j.data[0].url || "");
    const local = u.replace(/^https?:\/\/douyaai\.apps\.vibex\.cn\/__pb/, PB);
    const f = await fetch(local);
    const buf = Buffer.from(await f.arrayBuffer());
    const png = buf.slice(0, 8).toString("hex") === "89504e470d0a1a0a";
    let dim = "";
    if (png) dim = buf.readUInt32BE(16) + "x" + buf.readUInt32BE(20);
    console.log("fileCheck:", f.status, "bytes=" + buf.length, png ? "PNG " + dim : "非PNG");
    console.log("OUTFILE_URL=" + u);
    console.log("OUTFILE_LOCAL=" + local);
  }

  const del = await fetch(PB + "/api/admin/keys/" + keyId, {
    method: "DELETE",
    headers: { "x-admin-password": "douya2026admin" },
  });
  console.log("deleteKey:", del.status);
}
main().catch((e) => { console.error("FAIL", e); process.exit(1); });
