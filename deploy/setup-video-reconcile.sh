#!/bin/bash
# 在线上服务器执行：启动视频/图片长任务后台对账服务
set -e
SVCCONF="/workspace/supervisord.conf"
# 1. 确保脚本有执行权限
chmod +x /workspace/pocketbase-bin/video_reconcile_svc.py
mkdir -p /workspace/logs
# 2. 追加 supervisor 配置（若尚未存在）
if ! grep -q "program:video-reconcile" "$SVCCONF"; then
cat >> "$SVCCONF" <<'CFG'

[program:video-reconcile]
command=/usr/bin/python3 /workspace/pocketbase-bin/video_reconcile_svc.py
autostart=true
autorestart=true
startsecs=3
stopsignal=TERM
stopasgroup=true
killasgroup=true
stdout_logfile=/workspace/logs/video_reconcile_svc.out.log
stderr_logfile=/workspace/logs/video_reconcile_svc.err.log
CFG
fi
# 3. 加载并启动
supervisorctl -c "$SVCCONF" reread
supervisorctl -c "$SVCCONF" update
sleep 3
supervisorctl -c "$SVCCONF" status video-reconcile
