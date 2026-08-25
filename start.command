#!/bin/bash
# 双击启动 KPPT（macOS）
cd "$(dirname "$0")"
if command -v kppt >/dev/null 2>&1; then
  exec kppt serve
elif command -v python3 >/dev/null 2>&1; then
  exec python3 server.py
elif command -v python >/dev/null 2>&1; then
  exec python server.py
else
  echo "未找到 Node.js / Python，请安装其一后重试，或直接用浏览器打开 index.html / editor.html。"
  read -r -p "按回车键退出..."
fi
