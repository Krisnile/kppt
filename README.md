# KPPT · 轻量网页演示系统

KPPT 是一个开箱即用、可完全离线运行、面向企业汇报场景的网页演示文稿项目。
底层基于成熟开源项目 **reveal.js 4.6.1**，采用 Markdown 编写、网页放映的方式，
适合项目周会、季度汇报、技术评审与培训分享。

**特点**

- 零依赖运行：Node CLI 与 Python 服务器均只使用标准库，可发布到 npm 并离线部署
- 完全离线：reveal.js / KaTeX / highlight.js 均已本地化打包
- 开箱即用：双击 `index.html` 即可放映内置示例
- 双端协作：`editor.html` 编辑 + `index.html` 放映，内容通过链接传递
- 演示功能：演讲者视图、画笔、激光笔、会议计时、全文搜索、PDF 导出
- 可二次开发与发布：全局配置、构建检查、冒烟测试、npm 打包发布、导出部署包

---

## 1. 快速开始

### 方式 A：双击使用

| 文件 | 用途 |
| --- | --- |
| `index.html` | 演示播放器，双击即放映内置示例 |
| `editor.html` | Markdown 编辑器，双击即可编写并一键播放 |

### 方式 B：npm / npx（推荐，支持发布部署）

```bash
# 一键创建新项目
npx kppt init my-deck
cd my-deck

# 启动演示服务
npx kppt serve

# 全局安装
npm install -g kppt
kppt serve --port 9000
```

CLI 命令：

| 命令 | 说明 |
| --- | --- |
| `kppt serve` | 启动本地演示服务 |
| `kppt init <目录>` | 创建新的演示项目 |
| `kppt sync` | 将 slides.md 同步进 HTML 内置示例 |
| `kppt check` | 项目完整性检查 |
| `kppt smoke` | 运行冒烟测试 |
| `kppt export --zip` | 导出可部署目录与压缩包 |

### 方式 C：Python 本地服务（无需 Node.js）

```bash
# macOS / Linux
./start.command
# 或
python3 server.py

# Windows
start.bat
# 或
python server.py
```

浏览器自动打开：

- 演示播放器：<http://127.0.0.1:8756/>
- Markdown 编辑器：<http://127.0.0.1:8756/editor.html>

端口被占用时：`python3 server.py --port 9000`

---

## 2. 编辑与放映

### Markdown 语法

| 写法 | 效果 |
| --- | --- |
| `---`（前后各空一行） | 横向分页 |
| `--`（前后各空一行） | 纵向子页 |
| `# 标题` / `## 副标题` | 标题层级 |
| `- 列表项` | 列表 |
| `| 列 | 列 |` | 表格 |
| ` ```js ` 代码 ` ``` ` | 代码高亮 |
| `$E=mc^2$` / `$$公式$$` | KaTeX 数学公式 |
| `![说明](图片.png)` | 插入图片 |
| `Notes:` 后接内容 | 演讲者备注 |
| `- 内容 <!-- .element: class="fragment" -->` | 逐条动画显示 |
| `<!-- .slide: data-background="#123456" -->` | 设置本页背景 |

### 放映快捷键

- `→` / 空格：下一页
- `←`：上一页
- `O` / `Esc`：总览
- `G`：跳转到指定页
- `S`：演讲者视图
- `F`：全屏
- `B` / `.`：暂停（黑屏）
- `Ctrl/Cmd + Shift + F`：全文搜索
- `Alt + 点击`：局部放大

### 会议工具

- 画笔：在幻灯片上直接圈画，支持 5 种颜色，墨迹按页保存
- 激光笔：红色光点，便于投屏指重点
- 计时器：正计时或 3/5/10/15/30 分钟倒计时
- 主题切换：12 套内置主题
- 演讲者视图：备注、下一页预览、计时
- 导出 PDF：可导出「仅幻灯片」或「幻灯片 + 备注」

---

## 3. 二次开发

### 全局配置

修改 `assets/app/config.js`，可配置应用名称、默认主题、功能开关、保密脚注等：

```js
window.KPPT_CONFIG = {
  appName: '公司汇报系统',
  footerText: '内部资料 · 请勿外传',
  features: {
    pen: true,
    laser: true,
    timer: true,
    print: true
  }
};
```

详见 `docs/DEVELOPMENT.md`。

### 构建与测试

Node CLI（推荐）与 Python 工具均可使用：

```bash
# npm 方式
npm run sync
npm run check
npm test
npm run build

# 或直接使用 CLI
npx kppt sync
npx kppt check
npx kppt smoke
npx kppt export --zip

# Python 备用方式
python3 tools/build.py sync
python3 tools/build.py check
python3 tests/smoke.py
python3 tools/build.py export --zip
```

导出的 `dist/kppt.zip` 可直接部署到任意静态服务器；`server.py` 与 Node CLI 均提供 `/healthz` 健康检查接口。

### 发布到 npm

```bash
npm login
npm publish
```

发布前会自动执行 `check` 与 `smoke`（见 `package.json` 的 `prepublishOnly`）。
发布前可用 `npm view kppt` 确认包名与线上版本；如包名已被占用，请先修改
`package.json` 中的 `name`，并同步更新文档里的安装命令。

---

## 4. 目录结构

```text
kppt/
├── index.html              # 演示播放器
├── editor.html             # Markdown 编辑器
├── slides.md               # 默认汇报文稿（数据源）
├── package.json            # npm 包配置
├── bin/kppt.js             # npm CLI 入口
├── lib/                    # Node 库：服务器 / 构建 / 检查 / 导出
├── server.py               # Python 备用本地服务器
├── start.command / start.bat
├── assets/
│   ├── app/                # 业务逻辑、样式、全局配置
│   └── vendor/             # 本地化第三方库
├── tools/
│   └── build.py            # Python 同步 / 检查 / 导出
├── tests/
│   └── smoke.py            # Python 冒烟测试
├── docs/
│   └── DEVELOPMENT.md      # 二次开发指南
├── .github/workflows/      # CI 工作流
├── CHANGELOG.md
└── LICENSE
```

---

## 5. 常见问题

**Q：双击 `index.html` 后没有读取我修改的 `slides.md`？**
A：浏览器出于安全限制，`file://` 协议下不能读取同目录文件。请使用本地服务器，
或在 `editor.html` 中编辑并点击「播放演示」。

**Q：编辑器显示的不是最新的 `slides.md`？**
A：编辑器优先打开浏览器中保存的草稿；点击「示例」可重新读取 `slides.md`。

**Q：如何备份 / 分享？**
A：编辑器点击「下载」导出 `.md`；点击「复制链接」可分享包含完整内容的演示链接。

**Q：可以插入图片吗？**
A：把图片放进项目目录，例如 `assets/example.png`，然后写 `![说明](assets/example.png)`。

**Q：需要联网吗？**
A：不需要。所有运行依赖均已本地化。

**Q：能直接导入 PowerPoint 吗？**
A：本项目专注 Markdown → 网页演示。PowerPoint 可先导出为图片，
再通过 Markdown 图片语法排版。

---

## 6. 技术栈与致谢

- 演示引擎：[reveal.js](https://revealjs.com/) 4.6.1（MIT License）
- 公式渲染：[KaTeX](https://katex.org/) 0.16.11（MIT License）
- 代码高亮：[highlight.js](https://highlightjs.org/) 11.9.0（BSD-3-Clause License）

第三方库许可证见 `assets/vendor/*/LICENSE`。本项目代码采用 MIT License。
