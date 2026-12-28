#!/usr/bin/env node
/* 用法: node scripts/query-douya-task.cjs <任务号>
 * 依次尝试 YFAI(omni 渠道) 与贰春 两个上游的任务查询接口，输出原始回执。
 * 密钥只从服务端 project/vibex-capability-keys.json 读取，不回显。 */
const fs = require("fs");
const https = require("https");

const taskId = process.argv[2];
if (!taskId || !/^[0-9A-Za-z_-]{4,64}$/.test(taskId)) {
  console.error("用法: node scripts/query-douya-task.cjs <任务号>");
  process.exit(1);
}

const keys = JSON.parse(
  fs.readFileSync(__dirname + "/../project/vibex-capability-keys.json", "utf8")
).keys;

const probes = [
  {
    name: "YFAI(omni渠道)",
    url: "https://yf.token6688.com/v1/tasks/" + encodeURIComponent(taskId),
    key: keys["yf-omni-upstream"] && keys["yf-omni-upstream"].key,
  },
  {
    name: "YFAI(omni渠道·videos别名)",
    url: "https://yf.token6688.com/v1/videos/" + encodeURIComponent(taskId),
    key: keys["yf-omni-upstream"] && keys["yf-omni-upstream"].key,
  },
  {
    name: "贰春",
    url: "https://api.youkou.cc/v1/tasks/" + encodeURIComponent(taskId),
    key: keys["youkou-openai-v1"] && keys["youkou-openai-v1"].key,
  },
];

function get(probe) {
  return new Promise((resolve) => {
    if (!probe.key) return resolve({ probe: probe.name, skip: "无密钥" });
    const t = setTimeout(() => resolve({ probe: probe.name, error: "超时" }), 30000);
    https
      .get(
        probe.url,
        { headers: { Authorization: "Bearer " + probe.key, Accept: "application/json" } },
        (res) => {
          let raw = "";
          res.on("data", (d) => (raw += d));
          res.on("end", () => {
            clearTimeout(t);
            let body;
            try {
              body = JSON.parse(raw);
            } catch (_) {
              body = raw.slice(0, 400);
            }
            resolve({ probe: probe.name, http: res.statusCode, body });
          });
        }
      )
      .on("error", (e) => {
        clearTimeout(t);
        resolve({ probe: probe.name, error: String(e.message || e) });
      });
  });
}

(async () => {
  console.log("任务号:", taskId);
  for (const p of probes) {
    const r = await get(p);
    console.log("\n=== " + r.probe + " ===");
    console.log(JSON.stringify(r, null, 2).slice(0, 3000));
  }
})();
