#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""全能香蕉生图 · 方案A 成本校准工具（发布后使用）

三步走：
  1) 用一把真实会员 Key（已绑定全能渠道上游）把 11 个待校准档位各生成一张：
       python3 scripts/tier_cost_calibration.py run --key sk-xxx
     产物 .rh/calib-run.json。注意：每档是一张真实生成，按模型页当前展示价扣费。
  2) 打开全能渠道控制台，把每次调用「真实扣费(元)」填进产物文件里对应条目的
     yf_cost 字段（0.0 也要如实填）。
  3) 按目标毛利生成起步价修订表，可整段贴回后台「生图分档售价表」：
       python3 scripts/tier_cost_calibration.py suggest --in .rh/calib-run.json --margin 0.4

--only 可按模型过滤（sunburst / flash / pro，逗号分隔）；--base 默认线上站点。
"""
import argparse, json, sys, time, urllib.request, urllib.error

DEFAULT_BASE = "https://douyaai.apps.vibex.cn/v1"
PROMPT = "一只戴棒球帽的柴犬，棚拍纯色背景"

TIERS = [
    ("omni-gtimg25-sunburst", "medium|1k", {"quality": "medium", "resolution": "1K"}),
    ("omni-gtimg25-sunburst", "high|1k", {"quality": "high", "resolution": "1K"}),
    ("omni-gtimg25-sunburst", "xhigh|1k", {"quality": "xhigh", "resolution": "1K"}),
    ("omni-gtimg25-sunburst", "max|1k", {"quality": "max", "resolution": "1K"}),
    ("omni-gm31-flash", "low|0.5k", {"resolution": "0.5K"}),
    ("omni-gm31-flash", "low|1k", {"resolution": "1K"}),
    ("omni-gm31-flash", "low|2k", {"resolution": "2K"}),
    ("omni-gm31-flash", "low|4k", {"resolution": "4K"}),
    ("omni-gm3-pro", "low|1k", {"resolution": "1K"}),
    ("omni-gm3-pro", "low|2k", {"resolution": "2K"}),
    ("omni-gm3-pro", "low|4k", {"resolution": "4K"}),
]


def _req(url, key, payload=None, method=None, timeout=120):
    data = json.dumps(payload).encode() if payload is not None else None
    rq = urllib.request.Request(url, data=data, method=method or ("POST" if data else "GET"),
                                headers={"Authorization": "Bearer " + key,
                                         "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(rq, timeout=timeout) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode())
        except Exception:
            return e.code, {}
    except Exception as e:
        return 0, {"error": {"message": type(e).__name__ + ": " + str(e)}}


def cmd_run(args):
    alias = {}
    if args.only:
        for a in args.only.split(","):
            alias[a.strip().lower()] = True
    rows = []
    for model, tier, extra in TIERS:
        short = ("sunburst" if "sunburst" in model else
                 "flash" if "flash" in model else "pro")
        if alias and short not in alias:
            continue
        base = args.base.rstrip("/")
        t0 = time.time()
        st, body = _req(base + "/images/generations", args.key,
                        {"model": model, "prompt": PROMPT, **extra})
        task_id = (body.get("pending") and body.get("task_id")) or ""
        final = "fail" if st not in (200, 201) else "ok"
        # pending 轮询
        while task_id and final == "ok" and body.get("pending"):
            time.sleep(args.poll)
            if time.time() - t0 > args.poll_timeout:
                final = "timeout"
                break
            st, body = _req(base + "/tasks/" + task_id, args.key)
            if st != 200:
                final = "fail"
            elif body.get("status") == "completed" or (body.get("data") or [{}])[0].get("url"):
                final = "ok"
            elif body.get("status") in ("failed", "error"):
                final = "fail"
            else:
                final = "ok"  # 仍在处理，继续轮询
        row = {"model": model, "tier": tier, "http": st, "status": final,
               "elapsed_s": round(time.time() - t0, 1),
               "error": "" if final == "ok" else json.dumps(body.get("error") or body, ensure_ascii=False)[:200],
               "yf_cost": None}
        rows.append(row)
        print("%-24s %-12s -> %-7s %5.1fs %s" % (model, tier, final, row["elapsed_s"], row["error"][:60]))
    with open(args.out, "w") as f:
        json.dump(rows, f, ensure_ascii=False, indent=1)
    ok = sum(1 for r in rows if r["status"] == "ok")
    print("\n共 %d 档，成功 %d。下一步：打开全能渠道控制台，把每次真实扣费(元)填进 %s 的 yf_cost，再跑 suggest。"
          % (len(rows), ok, args.out))


def cmd_suggest(args):
    rows = json.load(open(args.in_file))
    table = {}
    missing = []
    for r in rows:
        c = r.get("yf_cost")
        if c is None:
            missing.append(r["model"] + " " + r["tier"])
            continue
        price = max(0.01, round(float(c) * (1 + args.margin) + 0.005, 2))
        table.setdefault(r["model"], {})[r["tier"]] = price
    if missing:
        print("以下档位还没填 yf_cost，不会出现在结果里（保持现价或关闭）：")
        for m in missing:
            print("  -", m)
    print("\n可整段贴回「生图分档售价表」的 JSON（仅含已校准档位，请手动合并保留其余档）：")
    print(json.dumps(table, ensure_ascii=False, indent=2))


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("--key", required=True)
    r.add_argument("--base", default=DEFAULT_BASE)
    r.add_argument("--out", default=".rh/calib-run.json")
    r.add_argument("--only", default="")
    r.add_argument("--poll", type=int, default=10)
    r.add_argument("--poll-timeout", type=int, default=900, dest="poll_timeout")
    r.set_defaults(fn=cmd_run)
    s = sub.add_parser("suggest")
    s.add_argument("--in", dest="in_file", default=".rh/calib-run.json")
    s.add_argument("--margin", type=float, default=0.4)
    s.set_defaults(fn=cmd_suggest)
    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
