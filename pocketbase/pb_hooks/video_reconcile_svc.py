#!/usr/bin/env python3
# 视频长任务待结算对账服务（supervisor 托管，每 25 秒一轮）。
# 直接读 PocketBase SQLite，回查 RunningHub 上游任务状态：
#   SUCCESS -> 按上游实际费用补扣/退差 + 写成功日志
#   FAILED/CANCEL -> 退回预扣 + 写失败日志
#   RUNNING / 瞬态错误 -> 保持 pending 下轮再查（不退款）。
# 2026年12月资损防控：取消 retry_count 上限截断，改为 24 小时生命周期 + 阶梯退避：
#   <10min 每轮查(最小15s) / 10-60min 每60s / 1-6h 每300s / 6-24h 每900s；
#   创建超过 24 小时仍未终态 -> 仅标 status='timeout' 停止轮询，绝不自动退款。
# 只有上游明确终态 FAILED/CANCEL 才退款。
# 注意：python 裸 SQL 不触发 PocketBase autodate，所有 UPDATE 需手动写 updated。
# 只依赖标准库，不引用任何内部凭证（RH Key 从数据库读）。

import calendar
import json
import os
import re
import sqlite3
import time
import urllib.request

DB_PATH = "/workspace/pocketbase-bin/pb_data/data.db"
INTERVAL = 25  # 25 秒一轮（到期判定在 fetch_pending 里按阶梯退避过滤）
POLL_TIMEOUT = 30


def pb_now():
    # PocketBase 时间列格式 "YYYY-MM-DD HH:MM:SS.mmmZ"（UTC）
    return time.strftime("%Y-%m-%d %H:%M:%S", time.gmtime()) + ".000Z"


def parse_pb(raw):
    s = str(raw or "")
    try:
        return calendar.timegm(time.strptime(s[0:19], "%Y-%m-%d %H:%M:%S"))
    except Exception:
        return 0


def backoff_gap(age_s):
    # 阶梯退避间隔（秒）：任务越老查得越稀
    if age_s < 600:
        return 15
    if age_s < 3600:
        return 60
    if age_s < 21600:
        return 300
    return 900

LOG = "/workspace/logs/video_reconcile_svc.log"


def log(msg):
    try:
        with open(LOG, "a") as f:
            f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + msg + "\n")
    except Exception:
        pass


def http_post_json(url, body, headers):
    data = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=POLL_TIMEOUT) as resp:
        return resp.status, resp.read().decode("utf-8", "replace")


def norm_url(u0):
    if not u0:
        return u0
    u = str(u0)
    idx = u.find("myqcloud.com/")
    if idx >= 0:
        u = "https://rh-images.xiaoyaoyou.com/" + u[idx + len("myqcloud.com/"):]
    return u


URL_KEYS = ["url", "fileUrl", "imageUrl", "image_url", "downloadUrl", "download_url",
            "cdnUrl", "cdn_url", "fullUrl", "previewUrl", "resultUrl", "result_url",
            "outputUrl", "output_url", "videoUrl", "audioUrl", "path", "filePath"]


def collect_url(v, out):
    if not v:
        return
    if isinstance(v, str):
        t = v.strip()
        if re.match(r"^https?://", t, re.I):
            out.append(norm_url(t))
    elif isinstance(v, list):
        for x in v:
            collect_url(x, out)
    elif isinstance(v, dict):
        for k in URL_KEYS:
            vv = v.get(k)
            if isinstance(vv, str) and vv:
                out.append(norm_url(vv))


def get_setting(conn, key):
    try:
        row = conn.execute("SELECT value FROM site_settings WHERE key=?", (key,)).fetchone()
        if row and row[0]:
            return str(row[0])
    except Exception:
        pass
    return os.environ.get(key, "") or ""


def get_rh_key(conn, rh_key_id):
    k = ""
    if rh_key_id:
        try:
            row = conn.execute("SELECT key_value FROM rh_key_pool WHERE id=?", (rh_key_id,)).fetchone()
            if row and row[0]:
                k = str(row[0])
        except Exception:
            pass
    if not k:
        k = get_setting(conn, "RH_API_KEY")
    return k


def ensure_user(conn, uid):
    try:
        row = conn.execute("SELECT id, balance FROM pocket_wallet_users WHERE user=?", (uid,)).fetchone()
        if row:
            return row
        conn.execute("INSERT INTO pocket_wallet_users (user, balance) VALUES (?,0)", (uid,))
        conn.commit()
        return conn.execute("SELECT id, balance FROM pocket_wallet_users WHERE user=?", (uid,)).fetchone()
    except Exception as e:
        log("ensure_user err: %s" % e)
        return None


def insert_log(conn, uid, key_id, key_prefix, model, cost, status, error=None, result_url=None, upstream_cost=0, raw=""):
    try:
        conn.execute(
            "INSERT INTO api_logs (user,key_id,key_prefix,model,prompt_preview,cost,job_status,error_message,result_url,upstream_cost,upstream_raw,duration_ms) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,0)",
            (uid, (key_id or "")[:40], key_prefix or "", model, "", cost or 0, status,
             (error or "")[:1000] if error else None,
             (result_url or "")[:2048] if result_url else None,
             upstream_cost or 0, (raw or "")[:2000]))
        conn.commit()
    except Exception as e:
        log("insert_log err: %s" % e)


def insert_txn(conn, uid, ttype, amount, model, job_id, remark, result_url=None):
    try:
        conn.execute(
            "INSERT INTO transactions (user,type,amount,model_slug,job_id,result_url,remark) VALUES (?,?,?,?,?,?,?)",
            (uid, ttype, amount, model, job_id, result_url, remark[:500]))
        conn.commit()
    except Exception as e:
        log("insert_txn err: %s" % e)


def settle_success(conn, job, qj):
    uid = job["user"]
    key_id = job["key_id"]
    model = job["model"]
    min_cost = job["min_cost"] or 0
    discount = job["discount"] or 1.0
    tid = job["rh_task_id"]
    media_kind = job.get("media_kind") or "video"
    thing = "图片" if media_kind == "image" else "视频"
    ms = (model or "").lower()
    markup = 1.5 if ("xai-grok-imagine" in ms and "v1-5" in ms) else 1.3

    outs = []
    collect_url(qj.get("results") or [], outs)
    if not outs:
        collect_url(qj.get("fileList") or qj.get("file_list") or [], outs)
    if not outs:
        collect_url(qj.get("outputs"), outs)
    if not outs and qj.get("data"):
        collect_url(qj.get("data"), outs)
    if not outs and qj.get("result"):
        collect_url(qj.get("result"), outs)
    seen = set()
    uniq = []
    for u in outs:
        if u not in seen:
            seen.add(u)
            uniq.append(u)
    img_url = uniq[0] if uniq else ""

    up_cost = 0.0
    usage = qj.get("usage") or {}
    if float(usage.get("thirdPartyConsumeMoney") or 0) > 0:
        up_cost = float(usage.get("thirdPartyConsumeMoney"))
    elif float(usage.get("consumeMoney") or 0) > 0:
        up_cost = float(usage.get("consumeMoney"))

    if up_cost > 0:
        final_cost = round(up_cost * markup * discount, 2)
    else:
        final_cost = round(min_cost, 2)
    diff = round(final_cost - min_cost, 2)

    # 新版计费：统一从钱包结算差价，并同步密钥已用量
    try:
        ur = ensure_user(conn, uid)
        if ur:
            bal = float(ur[1] or 0)
            conn.execute("UPDATE pocket_wallet_users SET balance=? WHERE id=?", (round(bal - diff, 2), ur[0]))
            conn.commit()
        try:
            row = conn.execute("SELECT used_quota FROM api_keys WHERE id=?", (key_id,)).fetchone()
            if row:
                qp = float(row[0] or 0)
                conn.execute("UPDATE api_keys SET used_quota=? WHERE id=?", (max(0, round(qp + diff, 2)), key_id))
                conn.commit()
        except Exception:
            pass
        if abs(diff) > 0.0001:
            insert_txn(conn, uid, "consume" if diff > 0 else "refund", abs(diff), model, tid,
                       thing + "任务超时后补扣差价" if diff > 0 else thing + "任务按实际费用退差", img_url)
    except Exception as e:
        log("settle diff err: %s" % e)

    insert_log(conn, uid, key_id, job["key_prefix"], model, final_cost, "success",
               result_url=img_url, upstream_cost=up_cost, raw=json.dumps(qj, ensure_ascii=False)[:2000])

    conn.execute(
        "UPDATE video_pending_jobs SET status='settled',result_url=?,final_cost=?,upstream_cost=?,last_error='',updated=? WHERE id=?",
        (img_url, final_cost, up_cost, pb_now(), job["id"]))
    conn.commit()
    log("SETTLED tid=%s kind=%s model=%s cost=%.2f url=%s" % (tid, media_kind, model, final_cost, img_url[:80]))
    return "settled"


def settle_failed(conn, job, qj):
    uid = job["user"]
    key_id = job["key_id"]
    model = job["model"]
    min_cost = job["min_cost"] or 0
    tid = job["rh_task_id"]
    media_kind = job.get("media_kind") or "video"
    thing = "图片" if media_kind == "image" else "视频"
    em = str(qj.get("errorMessage") or qj.get("errorCode") or "上游生成失败")[:500]

    try:
        ur = ensure_user(conn, uid)
        if ur:
            bal = float(ur[1] or 0)
            conn.execute("UPDATE pocket_wallet_users SET balance=? WHERE id=?", (round(bal + min_cost, 2), ur[0]))
            conn.commit()
        try:
            row = conn.execute("SELECT used_quota FROM api_keys WHERE id=?", (key_id,)).fetchone()
            if row:
                qp = float(row[0] or 0)
                conn.execute("UPDATE api_keys SET used_quota=? WHERE id=?", (max(0, round(qp - min_cost, 2)), key_id))
                conn.commit()
        except Exception:
            pass
        insert_txn(conn, uid, "refund", min_cost, model, tid, thing + "任务上游失败退款")
    except Exception as e:
        log("refund err: %s" % e)

    insert_log(conn, uid, key_id, job["key_prefix"], model, 0, "failed", error=em)
    conn.execute("UPDATE video_pending_jobs SET status='failed',last_error=?,updated=? WHERE id=?", (em[:200], pb_now(), job["id"]))
    conn.commit()
    log("FAILED tid=%s kind=%s model=%s msg=%s" % (tid, media_kind, model, em[:80]))
    return "failed"


def reconcile_one(conn, job, upstream_base):
    tid = job["rh_task_id"]
    rh_key = get_rh_key(conn, job["rh_key_id"])
    if not rh_key:
        conn.execute("UPDATE video_pending_jobs SET last_error=?,retry_count=retry_count+1,updated=? WHERE id=?",
                     ("无可用上游 Key", pb_now(), job["id"]))
        conn.commit()
        return "pending"
    try:
        status, raw = http_post_json(
            upstream_base + "/openapi/v2/query",
            {"taskId": tid},
            {"Authorization": "Bearer " + rh_key, "Content-Type": "application/json"})
    except Exception as e:
        conn.execute("UPDATE video_pending_jobs SET last_error=?,retry_count=retry_count+1,updated=? WHERE id=?",
                     (str(e)[:200], pb_now(), job["id"]))
        conn.commit()
        return "pending"
    try:
        qj = json.loads(raw)
    except Exception:
        conn.execute("UPDATE video_pending_jobs SET last_error=?,retry_count=retry_count+1,updated=? WHERE id=?",
                     ("上游返回非 JSON", pb_now(), job["id"]))
        conn.commit()
        return "pending"

    st = str(qj.get("status") or "RUNNING").upper()
    if st == "SUCCESS":
        return settle_success(conn, job, qj)
    if st in ("FAILED", "CANCEL"):
        return settle_failed(conn, job, qj)
    conn.execute("UPDATE video_pending_jobs SET retry_count=retry_count+1,last_error=?,updated=? WHERE id=?",
                 (str(qj.get("errorMessage") or st)[:200], pb_now(), job["id"]))
    conn.commit()
    return "pending"


def fetch_pending(conn):
    now = time.time()
    cutoff2min = time.strftime("%Y-%m-%d %H:%M:%S", time.gmtime(now - 120))
    cutoff24h = time.strftime("%Y-%m-%d %H:%M:%S", time.gmtime(now - 24 * 3600))
    # 24 小时生命周期：超 24h 仍未终态 -> 仅标 timeout 停止轮询，绝不退款、绝不写流水
    try:
        cur = conn.execute(
            "UPDATE video_pending_jobs SET status='timeout',last_error=?,updated=? "
            "WHERE status='pending' AND created<?",
            ("生成任务超过24小时仍未终态，已停止自动轮询；未自动退款，需人工核对",
             pb_now(), cutoff24h))
        if cur.rowcount:
            conn.commit()
            log("timeout-marked %d jobs (>24h, no refund)" % cur.rowcount)
    except Exception as e:
        log("timeout mark err: %s" % e)
    # 兼容老表可能没有 media_kind 列
    have_media = True
    try:
        conn.execute("SELECT media_kind FROM video_pending_jobs LIMIT 1")
    except Exception:
        have_media = False
    sel = ("id,rh_task_id,user,key_id,key_prefix,model,rh_key_id,min_cost,discount"
           + (",media_kind" if have_media else ""))
    # 先按 updated 最旧取最多 200 条，再按阶梯退避过滤出到期的，取前 100 条发请求；
    # 未到间隔的任务直接跳过，不递增 retry_count。
    rows = conn.execute(
        "SELECT " + sel + ",retry_count,created,updated FROM video_pending_jobs "
        "WHERE status='pending' AND created<? ORDER BY updated LIMIT 200",
        (cutoff2min,)).fetchall()
    cols = ["id", "rh_task_id", "user", "key_id", "key_prefix", "model", "rh_key_id", "min_cost", "discount"]
    if have_media:
        cols.append("media_kind")
    cols += ["retry_count", "created", "updated"]
    out = []
    for r in rows:
        j = dict(zip(cols, r))
        if not have_media:
            j["media_kind"] = "video"
        age_s = now - parse_pb(j.get("created"))
        if j["retry_count"] and j["retry_count"] > 0:
            last = parse_pb(j.get("updated"))
            if last and now - last < backoff_gap(age_s):
                continue
        out.append(j)
        if len(out) >= 100:
            break
    return out


def main():
    log("reconcile service started (interval=%ds)" % INTERVAL)
    while True:
        try:
            conn = sqlite3.connect(DB_PATH, timeout=30)
            conn.row_factory = None
            upstream_base = (get_setting(conn, "DOUYAAI_MEDIA_UPSTREAM_BASE_URL") or "https://www.runninghub.ai").rstrip("/")
            pending = fetch_pending(conn)
            if pending:
                log("scanning %d pending jobs" % len(pending))
            counts = {"settled": 0, "failed": 0, "pending": 0}
            for job in pending:
                try:
                    r = reconcile_one(conn, job, upstream_base)
                    counts[r] = counts.get(r, 0) + 1
                except Exception as e:
                    log("job %s err: %s" % (job.get("rh_task_id"), e))
                    counts["pending"] += 1
            if pending:
                log("round done: %s" % counts)
            conn.close()
        except Exception as e:
            log("main loop err: %s" % e)
        time.sleep(INTERVAL)


if __name__ == "__main__":
    main()
