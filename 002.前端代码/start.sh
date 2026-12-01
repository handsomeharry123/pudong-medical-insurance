#!/bin/bash
# 使用 macOS launchd 托管，服务不依赖启动终端的生命周期。
set -euo pipefail
cd "$(dirname "$0")"
PROJECT_DIR="$PWD"
LABEL="local.pudong-medical-insurance.vite"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG_FILE=/tmp/pudong-medical-insurance-vite.log
NODE_BIN="$(command -v node)"
if [ ! -f node_modules/vite/bin/vite.js ]; then
  npm ci
fi
mkdir -p "$HOME/Library/LaunchAgents"
export PROJECT_DIR LABEL PLIST LOG_FILE NODE_BIN
python3 - <<'PYTHON'
import os, plistlib
v = os.environ
with open(v['PLIST'], 'wb') as f:
    plistlib.dump({
        'Label': v['LABEL'],
        'ProgramArguments': [v['NODE_BIN'], v['PROJECT_DIR'] + '/node_modules/vite/bin/vite.js', '--port', '3001', '--strictPort'],
        'WorkingDirectory': v['PROJECT_DIR'],
        'RunAtLoad': True,
        'KeepAlive': {'SuccessfulExit': False},
        'StandardOutPath': v['LOG_FILE'],
        'StandardErrorPath': v['LOG_FILE'],
        'EnvironmentVariables': {'PATH': os.environ['PATH']},
    }, f)
PYTHON
DOMAIN="gui/$(id -u)"
if ! launchctl print "$DOMAIN/$LABEL" >/dev/null 2>&1; then
  if lsof -iTCP:3001 -sTCP:LISTEN -n -P >/dev/null 2>&1; then
    echo "3001 端口已被占用，请先停止占用服务。"
    exit 1
  fi
  launchctl bootstrap "$DOMAIN" "$PLIST"
else
  launchctl kickstart "$DOMAIN/$LABEL"
fi
for i in $(seq 1 15); do
  if curl -fsS --max-time 2 http://localhost:3001/ | grep -q '<title>浦东新区医保数据治理与一体化应用平台</title>'; then
    echo "✓ 项目已在 http://localhost:3001/ 运行（launchd 托管）"
    echo "日志: $LOG_FILE"
    exit 0
  fi
  sleep 1
done
echo "启动失败，最近日志："
tail -50 "$LOG_FILE"
exit 1
