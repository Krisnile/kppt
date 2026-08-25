#!/usr/bin/env python3
"""KPPT 轻量级构建与检查工具（仅依赖 Python 标准库）。

用法：
    python3 tools/build.py sync          # 把 slides.md 同步进 index.html / editor.html 内置示例
    python3 tools/build.py check         # 检查项目结构、资源引用、Markdown 与 JS 语法
    python3 tools/build.py export        # 导出可部署的完整目录到 dist/kppt
    python3 tools/build.py export --zip  # 同时生成 dist/kppt.zip

建议在发布或提交代码前执行：python3 tools/build.py check
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
PORTABLE_DIR = DIST / "kppt"
PORTABLE_ZIP = DIST / "kppt.zip"

TEMPLATES = {
    "index.html": "kppt-default-slides",
    "editor.html": "kppt-editor-sample",
}

LOCAL_FILE_EXTS = {".html", ".css", ".js", ".md", ".png", ".jpg", ".jpeg", ".gif", ".svg", ".woff", ".woff2", ".ttf"}


def read(path):
    return path.read_text(encoding="utf-8")


def write(path, text):
    path.write_text(text, encoding="utf-8")
    return path


def status(ok, message):
    print("  [%s] %s" % ("OK" if ok else "!!", message))
    return ok


# ---------------------------------------------------------------- sync
def sync_templates(base=ROOT):
    md = (base / "slides.md").read_text(encoding="utf-8")
    for filename, template_id in TEMPLATES.items():
        path = base / filename
        text = read(path)
        pattern = re.compile(
            r'(<script type="text/template" id="' + re.escape(template_id) + r'">)(.*?)(</script>)',
            re.S,
        )
        match = pattern.search(text)
        if not match:
            raise RuntimeError("未找到模板 %s 中的 %s" % (filename, template_id))
        text = text[: match.start(2)] + md + text[match.end(2) :]
        write(path, text)
        print("  synced  %s -> %s" % ("slides.md", filename))


# ---------------------------------------------------------------- check
def iter_local_refs(text):
    """提取 HTML 中的本地 src/href 资源引用。"""
    for attr in ("src", "href"):
        for match in re.finditer(attr + r'\s*=\s*"([^"]+)"', text):
            value = match.group(1)
            if value.startswith(("http://", "https://", "//", "#", "mailto:", "data:")):
                continue
            yield value.split("?")[0].split("#")[0]


def check_project(base=ROOT):
    all_ok = True
    print("KPPT 项目检查：%s" % base)

    required = [
        "index.html",
        "editor.html",
        "slides.md",
        "server.py",
        "start.command",
        "start.bat",
        "README.md",
        "package.json",
        "index.d.ts",
        "assets/app/config.js",
        "assets/app/player.js",
        "assets/app/editor.js",
        "assets/app/app.css",
        "assets/app/editor.css",
        "assets/app/pdf.css",
        "bin/kppt.js",
        "lib/index.js",
        "lib/build.js",
        "lib/server.js",
        "lib/smoke.js",
        "lib/zip.js",
    ]
    for rel in required:
        all_ok &= status((base / rel).is_file(), "文件存在  " + rel)

    try:
        json.loads(read(base / "package.json"))
        print("  [OK] package.json 语法")
    except Exception as exc:
        all_ok &= status(False, "package.json 语法错误：%s" % exc)

    # HTML 本地资源引用
    for filename in ("index.html", "editor.html"):
        text = read(base / filename)
        for ref in sorted(set(iter_local_refs(text))):
            if ref and not (base / ref).exists():
                all_ok &= status(False, "资源缺失  %s -> %s" % (filename, ref))
        if not (base / filename).stat().st_size > 0:
            all_ok &= status(False, "文件为空  " + filename)
    print("  [OK] HTML 资源引用检查完成")

    # 内置模板与 slides.md 同步
    md = read(base / "slides.md")
    for filename, template_id in TEMPLATES.items():
        text = read(base / filename)
        match = re.search(
            r'<script type="text/template" id="' + re.escape(template_id) + r'">(.*?)</script>',
            text,
            re.S,
        )
        if not match:
            all_ok &= status(False, "缺少内置模板  %s / %s" % (filename, template_id))
        elif match.group(1) != md:
            all_ok &= status(False, "内置模板与 slides.md 不同步  %s（请运行 sync）" % filename)

    # Markdown 检查
    horizontal = re.split(r"^\r?\n---\r?\n$", md, flags=re.M)
    vertical = sum(len(re.split(r"^\r?\n--\r?\n$", part, flags=re.M)) - 1 for part in horizontal)
    all_ok &= status(bool(md.strip()), "slides.md 内容非空")
    all_ok &= status(len(horizontal) >= 1, "slides.md 横向分页数 %d" % len(horizontal))
    print("  [OK] slides.md：%d 个横向页，%d 个纵向子页" % (len(horizontal), vertical))

    for ref in re.findall(r"!\[[^\]]*\]\(([^)]+)\)", md):
        if ref.startswith(("http://", "https://", "//", "data:")):
            continue
        if not (base / ref).exists():
            all_ok &= status(False, "Markdown 图片缺失  %s" % ref)

    # Python 语法（使用 compile() 避免写入用户缓存目录）
    try:
        compile((base / "server.py").read_text(encoding="utf-8"), str(base / "server.py"), "exec")
        compile((base / "tools/build.py").read_text(encoding="utf-8"), str(base / "tools/build.py"), "exec")
        print("  [OK] Python 文件语法")
    except Exception as exc:
        all_ok &= status(False, "Python 语法错误：%s" % exc)

    # JavaScript 语法（Node 可选）
    node = shutil.which("node")
    if node:
        js_files = (
            "assets/app/config.js",
            "assets/app/player.js",
            "assets/app/editor.js",
            "bin/kppt.js",
            "lib/index.js",
            "lib/build.js",
            "lib/server.js",
            "lib/smoke.js",
            "lib/zip.js",
        )
        for rel in js_files:
            proc = subprocess.run(
                [node, "--check", str(base / rel)],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
            )
            all_ok &= status(proc.returncode == 0, "JS 语法    %s" % rel)
            if proc.returncode != 0:
                print("    " + proc.stderr.strip().splitlines()[-1] if proc.stderr.strip() else "")
    else:
        print("  [--] 未找到 node，跳过 JS 语法检查")

    return all_ok


# ---------------------------------------------------------------- export
def export(do_zip=False, out_dir=None):
    dest = Path(out_dir) if out_dir else PORTABLE_DIR
    if dest.exists():
        shutil.rmtree(dest)

    top_excludes = {
        ".git", ".github", ".DS_Store", "dist", "node_modules", "chromedriver",
        "tests", "tools", "bin", "lib", "package.json", "package-lock.json",
    }
    nested_excludes = {".DS_Store", "__pycache__"}

    def ignore_items(directory, names):
        # 只在项目根目录排除开发目录；vendor 内部的 dist 目录必须保留。
        if Path(directory).resolve() == ROOT.resolve():
            return [n for n in names if n in top_excludes]
        ignored = [n for n in names if n in nested_excludes]
        ignored += [n for n in names if n.endswith((".pyc", ".log", ".tgz"))]
        return ignored

    shutil.copytree(ROOT, dest, ignore=ignore_items)

    # 确保导出包中的内置示例与 slides.md 一致
    cwd = ROOT
    sync_templates(base=dest)

    version_match = re.search(r"version:\s*'([^']+)'", read(ROOT / "assets/app/config.js"))
    build_info = {
        "name": "kppt",
        "version": version_match.group(1) if version_match else "unknown",
        "built_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "entry": "index.html",
        "editor": "editor.html",
        "server": "python3 server.py",
    }
    write(dest / "BUILD.json", json.dumps(build_info, ensure_ascii=False, indent=2) + "\n")
    print("  exported %s" % dest)

    if do_zip:
        zip_path = PORTABLE_ZIP if not out_dir else dest.with_suffix(".zip")
        if zip_path.exists():
            zip_path.unlink()
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
            for path in sorted(dest.rglob("*")):
                if path.is_file():
                    zf.write(path, path.relative_to(dest.parent))
        print("  zipped   %s" % zip_path)


# ---------------------------------------------------------------- main
def main():
    parser = argparse.ArgumentParser(description="KPPT 构建与检查工具")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("sync", help="把 slides.md 同步进 HTML 内置示例")
    p_check = sub.add_parser("check", help="检查项目完整性与语法")
    p_export = sub.add_parser("export", help="导出可部署目录")
    p_export.add_argument("--zip", action="store_true", help="同时生成 zip 压缩包")
    p_export.add_argument("--out", help="导出目录（默认 dist/kppt）")

    args = parser.parse_args()

    if args.command == "sync":
        sync_templates()
    elif args.command == "check":
        ok = check_project()
        print("\n检查完成：%s" % ("全部通过" if ok else "存在需处理的问题"))
        return 0 if ok else 1
    elif args.command == "export":
        export(do_zip=args.zip, out_dir=args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
