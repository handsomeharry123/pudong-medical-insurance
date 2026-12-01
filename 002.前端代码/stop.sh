#!/bin/bash
set -euo pipefail
LABEL="local.pudong-medical-insurance.vite"
DOMAIN="gui/$(id -u)"
if launchctl print "$DOMAIN/$LABEL" >/dev/null 2>&1; then
  launchctl bootout "$DOMAIN/$LABEL"
  echo "✓ 项目服务已停止"
else
  echo "项目服务未运行"
fi
rm -f "$HOME/Library/LaunchAgents/$LABEL.plist"
