// 冒烟：MiniMax 官方直连三入口端到端（真实上游各一次）。
// 全程：临时建会员密钥 → 对话(/v1/chat/completions) → 对话(/v1/messages) → 语音(/v1/audio/speech)
// → 校验扣费与语音直链可取 → 删密钥。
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
  const H = { "Authorization": "Bearer " + apiKey, "Content-Type": "application/json" };

  // 1) OpenAI 兼容入口 · M3.1 Flash
  const t1 = Date.now();
  const r1 = await fetch(PB + "/v1/chat/completions", {
    method: "POST", headers: H,
    body: JSON.stringify({ model: "mmx-m31-flash", messages: [{ role: "user", content: "说「闪连成功」四个字，不要别的" }], max_tokens: 100 }),
  });
  let j1 = null; try { j1 = await r1.json(); } catch (_) {}
  console.log("chat:", r1.status, ((Date.now() - t1) / 1000).toFixed(1) + "s",
    "content=" + JSON.stringify(((j1.choices || [])[0] || {}).message && (j1.choices[0].message.content || "").slice(0, 30)),
    "billing=" + JSON.stringify(j1.billing), "usage=" + JSON.stringify(j1.usage));

  // 2) Anthropic 兼容入口 · M3
  const t2 = Date.now();
  const r2 = await fetch(PB + "/v1/messages", {
    method: "POST", headers: H,
    body: JSON.stringify({ model: "mmx-m3", max_tokens: 64, messages: [{ role: "user", content: "说「旗连成功」四个字，不要别的" }] }),
  });
  let j2 = null; try { j2 = await r2.json(); } catch (_) {}
  const txt2 = (j2 && Array.isArray(j2.content) ? j2.content.map((c) => c.text || "").join("") : JSON.stringify(j2)).slice(0, 60);
  console.log("messages:", r2.status, ((Date.now() - t2) / 1000).toFixed(1) + "s",
    "text=" + JSON.stringify(txt2), "billing=" + JSON.stringify(j2 && j2.billing));

  // 3) 语音合成 · TTS Turbo
  const t3 = Date.now();
  const r3 = await fetch(PB + "/v1/audio/speech", {
    method: "POST", headers: H,
    body: JSON.stringify({ model: "mmx-tts-turbo", input: "豆芽语音合成，连通测试。", voice: "female-shaonv", speed: 1.1 }),
  });
  let j3 = null; try { j3 = await r3.json(); } catch (_) {}
  console.log("tts:", r3.status, ((Date.now() - t3) / 1000).toFixed(1) + "s", JSON.stringify(j3).slice(0, 300));
  if (j3 && j3.url) {
    const local = String(j3.url).replace(/^https?:\/\/douyaai\.apps\.vibex\.cn\/__pb/, PB);
    const f = await fetch(local);
    const buf = Buffer.from(await f.arrayBuffer());
    const magic = buf.slice(0, 3).toString("hex");
    const mp3 = magic === "494433" || buf[0] === 0xff;
    console.log("audioCheck:", f.status, "bytes=" + buf.length, mp3 ? "MP3魔数OK" : "magic=" + magic);
  }

  // 4) 扣费核对
  const kr = await fetch(PB + "/api/admin/keys/" + keyId, { headers: { "x-admin-password": "douya2026admin" } });
  const kj2 = await kr.json();
  console.log("keyUsed:", kj2.item ? kj2.item.used_quota : "?");

  const del = await fetch(PB + "/api/admin/keys/" + keyId, {
    method: "DELETE", headers: { "x-admin-password": "douya2026admin" },
  });
  console.log("deleteKey:", del.status);
}
main().catch((e) => { console.error("FAIL", e); process.exit(1); });
