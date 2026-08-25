#!/usr/bin/env python3
"""KPPT 本地演示服务器

用法：
    python3 server.py              # 启动并自动打开浏览器
    python3 server.py --port 9000  # 指定端口
    python3 server.py --no-browser # 只启动，不打开浏览器

只依赖 Python 标准库。所有文件都在本地，可完全离线使用。
"""

import argparse
import os
import sys
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

DEFAULT_PORT = 8756
ROOT = os.path.dirname(os.path.abspath(__file__))


class KpptHandler(SimpleHTTPRequestHandler):
    """静态文件服务，对会变化的文稿禁用缓存。"""

    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".md": "text/markdown; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".js": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".svg": "image/svg+xml",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_GET(self):
        """为部署探活提供 /healthz。"""
        if self.path.split("?", 1)[0] == "/healthz":
            body = b'{"status":"ok","app":"kppt"}\n'
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def end_headers(self):
        path = getattr(self, "path", "") or ""
        if path.endswith((".md", ".html", ".css", ".js")):
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
        else:
            self.send_header("Cache-Control", "public, max-age=86400")
        super().end_headers()

    def log_message(self, format, *args):
        # 保持安静：只在出错或请求主页时打印少量信息
        if args and (str(args[0]).startswith(("4", "5")) or args[0] == "200" and self.path in ("/", "/index.html", "/editor.html", "/slides.md")):
            sys.stderr.write("[kppt] %s - %s\n" % (self.address_string(), format % args))


def main():
    parser = argparse.ArgumentParser(description="KPPT 本地演示服务器")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help="端口号（默认 8756）")
    parser.add_argument("--host", default="127.0.0.1", help="监听地址（默认仅本机）")
    parser.add_argument("--no-browser", action="store_true", help="不自动打开浏览器")
    args = parser.parse_args()

    os.chdir(ROOT)

    try:
        httpd = ThreadingHTTPServer((args.host, args.port), KpptHandler)
    except OSError as exc:
        print("❌ 端口 %s 启动失败：%s" % (args.port, exc), file=sys.stderr)
        print("   可尝试：python3 server.py --port 9000", file=sys.stderr)
        return 1

    browser_host = args.host.replace("0.0.0.0", "127.0.0.1")
    url = "http://%s:%s/" % (browser_host, args.port)

    print("=" * 52)
    print("  KPPT 已启动")
    print("  演示播放器：  %s" % url)
    print("  在线编辑器：  http://%s:%s/editor.html" % (browser_host, args.port))
    print("  按 Ctrl+C 停止服务")
    print("=" * 52)

    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nKPPT 已停止。")
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
