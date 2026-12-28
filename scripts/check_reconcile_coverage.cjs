// 上架一致性自检：api_v1 的 OMNI_META 里每个模型，都必须登记进 video_reconcile 的对账表 META。
// 漏登记的后果：超时/恢复任务进对账队列会被标「Omni 上游未配置」挂起，预扣不按上游实付多退少补。
// 用法：node scripts/check_reconcile_coverage.cjs —— 全部覆盖退出 0，有缺失退出 1 并列出缺谁。
// 上架新 omni 模型后跑一次即可（2026-11-20 因 H3 + 四款生图连续漏挂而加）。
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");

function keys(file) {
  const txt = fs.readFileSync(path.join(root, "pb_hooks", file), "utf8");
  const out = new Set();
  const re = /"([a-z0-9-]+)":\s*\{\s*up:/g;
  let m;
  while ((m = re.exec(txt))) out.add(m[1]);
  return out;
}

const upstream = keys("api_v1.pb.js");
const reconcile = keys("video_reconcile.pb.js");
const missing = [...upstream].filter((k) => !reconcile.has(k)).sort();

console.log("OMNI_META 模型数: " + upstream.size + "，对账表登记数: " + reconcile.size);
if (missing.length) {
  console.log("缺失（需补挂对账表 META）:\n  " + missing.join("\n  "));
  process.exit(1);
}
console.log("OK: 全部 omni 模型已登记对账表");
