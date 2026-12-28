// 冒烟：专属渠道切到 1a2.cn 后三个受影响货号端到端（真实上游各一次）。
// 临时建会员密钥 → ag-gtimg26-flare / ag-gtimg26-sunburst / omni-gtimg25-sunburst
// → 校验成品直链与扣费 → 删密钥。
const PB = "http://127.0.0.1:7000";
const USER = "08orwaap5xf8r5r";
// 已单独验证过的货号可从列表移除（每次真实调用都会产生上游扣费）。
// 支持命令行按货号过滤：node scripts/test-1a2.cjs ag-gtimg26-sunburst
const ALL_MODELS = [
  { model: "ag-gtimg26-sunburst", body: { model: "ag-gtimg26-sunburst", prompt: "一杯冒着热气的咖啡放在木桌上，特写", resolution: "1K", quality: "low" } },
  { model: "omni-gtimg25-sunburst", body: { model: "omni-gtimg25-sunburst", prompt: "雨后城市街道的倒影，电影感" } },
];
const only = process.argv[2];
const MODELS = only ? ALL_MODELS.filter((m) => m.model === only) : ALL_MODELS;

async function main() {
  let r = await fetch(PB + "/api/admin/keys", {
    method: "POST",
    headers: { "x-admin-password": "douya2026admin", "Content-Type": "application/json" },
    body: JSON.stringify({ user: USER, total_quota: 3 }),
  });
  const kj = await r.json();
  const apiKey = kj.api_key, keyId = kj.item && kj.item.id;
  console.log("createKey:", r.status, apiKey ? "ok" : JSON.stringify(kj).slice(0, 200));
  if (!apiKey) process.exit(1);
  const H = { "Authorization": "Bearer " + apiKey, "Content-Type": "application/json" };

  try {
    for (const m of MODELS) {
      const t0 = Date.now();
      try {
        const r1 = await fetch(PB + "/v1/images/generations", { method: "POST", headers: H, body: JSON.stringify(m.body) });
        let j1 = null; try { j1 = await r1.json(); } catch (_) {}
        const outUrl = (j1 && j1.data && j1.data[0] && (j1.data[0].url || (j1.data[0].result && j1.data[0].result.url))) || (j1 && j1.url) || "";
        console.log(m.model + ":", r1.status, ((Date.now() - t0) / 1000).toFixed(1) + "s",
          "billing=" + JSON.stringify(j1 && j1.billing),
          "err=" + (r1.status !== 200 ? JSON.stringify(j1).slice(0, 260) : ""));
        if (outUrl) {
          const local = String(outUrl).replace(/^https?:\/\/douyaai\.apps\.vibex\.cn\/__pb/, PB);
          const f = await fetch(local);
          const buf = Buffer.from(await f.arrayBuffer());
          console.log("  imgCheck:", f.status, "bytes=" + buf.length, buf.slice(0, 4).toString("hex") === "89504e47" ? "PNG魔数OK" : "magic=" + buf.slice(0, 4).toString("hex"));
        }
      } catch (e) {
        console.log(m.model + ": EXC", String(e).slice(0, 120), "ms=" + (Date.now() - t0));
      }
    }
  } finally {
    const kr = await fetch(PB + "/api/admin/keys/" + keyId, { headers: { "x-admin-password": "douya2026admin" } });
    const kj2 = await kr.json();
    console.log("keyUsed:", kj2.item ? kj2.item.used_quota : "?");
    const del = await fetch(PB + "/api/admin/keys/" + keyId, {
      method: "DELETE", headers: { "x-admin-password": "douya2026admin" },
    });
    console.log("deleteKey:", del.status);
  }
}
main().catch((e) => { console.error("FAIL", e); process.exit(1); });
