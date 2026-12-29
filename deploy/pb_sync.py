#!/usr/bin/env python3
"""
Lightweight SQLite persistence for Render Free / ephemeral containers.
Syncs /workspace/pocketbase-bin/pb_data/data.db to a private GitHub repo
using only Python 3 standard library (no external dependencies).

Env vars:
  PB_BACKUP_GITHUB_REPO   e.g. "owner/douya-ai-data" (recommended: Private repo)
  PB_BACKUP_GITHUB_TOKEN  GitHub Fine-grained PAT with Contents: Read & Write
  PB_BACKUP_PATH          default: "pb_data/data.db.gz"
  PB_BACKUP_INTERVAL      default: "30" (seconds)
"""
import base64
import gzip
import hashlib
import json
import os
import shutil
import sqlite3
import sys
import tempfile
import time
import urllib.error
import urllib.request

DB_PATH = os.environ.get("PB_DB_PATH", "/workspace/pocketbase-bin/pb_data/data.db")
REPO = os.environ.get("PB_BACKUP_GITHUB_REPO", "").strip()
TOKEN = os.environ.get("PB_BACKUP_GITHUB_TOKEN", "").strip()
REMOTE_PATH = os.environ.get("PB_BACKUP_PATH", "pb_data/data.db.gz").strip("/")
INTERVAL = max(15, int(os.environ.get("PB_BACKUP_INTERVAL", "30") or "30"))
API_URL = f"https://api.github.com/repos/{REPO}/contents/{REMOTE_PATH}" if REPO else ""


def log(msg: str) -> None:
    print(f"[pb_sync] {msg}", flush=True)


def enabled() -> bool:
    return bool(REPO and TOKEN)


def gh_request(method: str, url: str, payload: dict | None = None):
    headers = {
        "Authorization": f"Bearer {TOKEN}",
        "Accept": "application/vnd.github+json",
        "User-Agent": "douya-ai-pb-sync",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def restore() -> None:
    if not enabled():
        log("PB_BACKUP_GITHUB_REPO / PB_BACKUP_GITHUB_TOKEN not set; skipping restore.")
        return
    try:
        meta = gh_request("GET", API_URL)
        content_b64 = meta.get("content", "")
        if not content_b64 and meta.get("download_url"):
            req = urllib.request.Request(
                meta["download_url"],
                headers={"Authorization": f"Bearer {TOKEN}", "User-Agent": "douya-ai-pb-sync"},
            )
            with urllib.request.urlopen(req, timeout=30) as resp:
                gz_bytes = resp.read()
        else:
            gz_bytes = base64.b64decode(content_b64)
        raw_db = gzip.decompress(gz_bytes)
        os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
        tmp = DB_PATH + ".restore.tmp"
        with open(tmp, "wb") as f:
            f.write(raw_db)
        shutil.move(tmp, DB_PATH)
        log(f"Restored {len(raw_db)} bytes from {REPO}/{REMOTE_PATH} -> {DB_PATH}")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            log(f"No existing backup at {REPO}/{REMOTE_PATH} yet (fresh DB).")
        else:
            log(f"Restore HTTP error {e.code}: {e.reason}")
    except Exception as e:
        log(f"Restore warning: {e}")


def snapshot_bytes() -> bytes | None:
    if not os.path.exists(DB_PATH):
        return None
    fd, tmp_db = tempfile.mkstemp(prefix="pb_snap_", suffix=".db")
    os.close(fd)
    try:
        src = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True, timeout=10)
        dst = sqlite3.connect(tmp_db)
        with dst:
            src.backup(dst)
        dst.close()
        src.close()
        with open(tmp_db, "rb") as f:
            return f.read()
    finally:
        try:
            os.remove(tmp_db)
        except OSError:
            pass


def upload(raw_db: bytes, last_sha: str | None = None) -> str | None:
    gz = gzip.compress(raw_db, compresslevel=6)
    b64 = base64.b64encode(gz).decode("ascii")
    remote_sha = last_sha
    if not remote_sha:
        try:
            meta = gh_request("GET", API_URL)
            remote_sha = meta.get("sha")
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
    payload = {
        "message": f"chore(pb_sync): backup data.db ({len(raw_db)} bytes)",
        "content": b64,
    }
    if remote_sha:
        payload["sha"] = remote_sha
    res = gh_request("PUT", API_URL, payload)
    new_sha = (res.get("content") or {}).get("sha")
    log(f"Backed up {len(raw_db)}B ({len(gz)}B gz) -> {REPO}/{REMOTE_PATH}")
    return new_sha


def backup_once() -> None:
    if not enabled():
        return
    try:
        raw = snapshot_bytes()
        if raw:
            upload(raw)
    except Exception as e:
        log(f"Backup warning: {e}")


def watch() -> None:
    if not enabled():
        log("Backup env vars not configured; watcher idle.")
        return
    last_hash = ""
    remote_sha = None
    try:
        init_raw = snapshot_bytes()
        if init_raw:
            last_hash = hashlib.sha256(init_raw).hexdigest()
    except Exception:
        pass
    log(f"Watching {DB_PATH} every {INTERVAL}s -> {REPO}/{REMOTE_PATH}")
    while True:
        time.sleep(INTERVAL)
        try:
            raw = snapshot_bytes()
            if not raw:
                continue
            h = hashlib.sha256(raw).hexdigest()
            if h != last_hash:
                remote_sha = upload(raw, remote_sha)
                last_hash = h
        except urllib.error.HTTPError as e:
            if e.code == 409:
                remote_sha = None
            log(f"Watch HTTP error {e.code}: {e.reason}")
        except Exception as e:
            log(f"Watch warning: {e}")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "backup"
    if cmd == "restore":
        restore()
    elif cmd == "watch":
        watch()
    else:
        backup_once()
