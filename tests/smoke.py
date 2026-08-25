#!/usr/bin/env python3
"""KPPT 冒烟测试（仅依赖 Python 标准库）。

用法：
    python3 tests/smoke.py
    python3 tests/smoke.py --port 8765

测试内容：
    1. 静态资源与 HTML 结构完整性
    2. 本地 HTTP 服务的主要路由
    3. slides.md 与两个内置模板同步
"""

import argparse
import re
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def wait_for_server(url, timeout=8.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(0.15)
    return False


def get(url):
    with urllib.request.urlopen(url, timeout=3) as resp:
        return resp.status, resp.read().decode("utf-8", errors="replace")


def free_port(preferred):
    if preferred:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            try:
                sock.bind(("127.0.0.1", preferred))
                return preferred
            except OSError:
                pass
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def check_static():
    print("[static] 检查项目文件")
    required = [
        "index.html",
        "editor.html",
        "slides.md",
        "server.py",
        "package.json",
        "index.d.ts",
        "bin/kppt.js",
        "assets/app/config.js",
        "assets/app/player.js",
        "assets/app/editor.js",
        "lib/index.js",
        "lib/build.js",
        "lib/server.js",
        "lib/smoke.js",
        "lib/zip.js",
        "tools/build.py",
    ]
    for rel in required:
        if not (ROOT / rel).is_file():
            print("  missing:", rel)
            return False

    index = (ROOT / "index.html").read_text(encoding="utf-8")
    editor = (ROOT / "editor.html").read_text(encoding="utf-8")
    for name, text, marker in (
        ("index.html", index, 'id="kppt-slides"'),
        ("editor.html", editor, 'id="kppt-md-input"'),
    ):
        if marker not in text:
            print("  marker missing in", name, ":", marker)
            return False

    slides = (ROOT / "slides.md").read_text(encoding="utf-8")
    for name, template_id in (
        ("index.html", "kppt-default-slides"),
        ("editor.html", "kppt-editor-sample"),
    ):
        text = (ROOT / name).read_text(encoding="utf-8")
        match = re.search(
            r'<script type="text/template" id="' + re.escape(template_id) + r'">(.*?)</script>',
            text,
            re.S,
        )
        if not match or match.group(1) != slides:
            print("  模板未同步:", name)
            return False

    if "项目季度进展汇报" not in slides:
        print("  slides.md 示例标题异常")
        return False

    print("[static] 通过")
    return True


def check_http(base_url):
    print("[http] 检查主要路由")
    checks = [
        ("/healthz", '"status":"ok"'),
        ("/", "演示文稿"),
        ("/editor.html", "Markdown 编辑器"),
        ("/slides.md", "项目季度进展汇报"),
        ("/assets/app/config.js", "KPPT_CONFIG"),
        ("/assets/vendor/reveal/dist/reveal.js", "Reveal"),
        ("/assets/vendor/katex/dist/katex.min.js", "katex"),
    ]
    for path, marker in checks:
        status, body = get(base_url + path)
        if status != 200:
            print("  status %s for %s" % (status, path))
            return False
        if marker and marker not in body:
            print("  marker missing in %s: %s" % (path, marker))
            return False

    try:
        get(base_url + "/does-not-exist-kppt")
        print("  404 路由未按预期返回")
        return False
    except urllib.error.HTTPError as exc:
        if exc.code != 404:
            print("  非 404 状态:", exc.code)
            return False

    print("[http] 通过")
    return True


def main():
    parser = argparse.ArgumentParser(description="KPPT 冒烟测试")
    parser.add_argument("--port", type=int, default=None, help="HTTP 测试端口")
    args = parser.parse_args()

    if not check_static():
        return 1

    port = free_port(args.port)
    base_url = "http://127.0.0.1:%d" % port
    proc = subprocess.Popen(
        [sys.executable, str(ROOT / "server.py"), "--no-browser", "--port", str(port)],
        cwd=str(ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        if not wait_for_server(base_url):
            print("  HTTP 服务启动失败")
            return 1
        if not check_http(base_url):
            return 1
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            proc.kill()

    print("KPPT smoke test 通过")
    return 0


if __name__ == "__main__":
    sys.exit(main())
