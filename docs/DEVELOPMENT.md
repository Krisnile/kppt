# KPPT 二次开发指南

KPPT 是一个零构建依赖的网页演示系统：静态 HTML + 原生 JavaScript + 本地化的 reveal.js 4.6.1。
项目同时提供 Node.js CLI（可发布到 npm）与 Python 备用脚本，二者均不依赖第三方运行时包。
本文档面向需要在企业环境中进行二次开发的维护者。

---

## 1. 架构总览

```text
浏览器
├── index.html                 # 演示播放器（展示层）
│   ├── assets/vendor/reveal   # reveal.js 及其插件（不修改）
│   ├── assets/vendor/katex    # KaTeX（不修改）
│   ├── assets/vendor/highlight# highlight.js（不修改）
│   └── assets/app/player.js   # 播放器业务逻辑（可修改）
├── editor.html                # Markdown 编辑器（编辑层）
│   └── assets/app/editor.js   # 编辑器业务逻辑（可修改）
├── bin/kppt.js                # npm CLI 入口
├── lib/                       # Node API：server / build / smoke / zip
└── 数据流
    ├── slides.md              # 服务器模式下的主数据源
    ├── localStorage           # 编辑器草稿与用户偏好
    └── URL hash               # 分享链接：index.html#md=<base64url>
```

核心原则：

- **数据优先 Markdown**：内容和样式分离，`slides.md` 是唯一事实来源。
- **无构建依赖**：不依赖 npm/webpack，任何静态文件服务器均可运行。
- **插件可替换**：第三方库集中在 `assets/vendor/`，升级时只替换目录即可。
- **逻辑轻量**：播放器与编辑器均为单文件 IIFE，不引入框架。

---

## 2. 常用命令

```bash
# npm CLI（推荐）
npx @krisnile/kppt init my-deck       # 创建新项目
npx @krisnile/kppt serve              # 启动服务
npx @krisnile/kppt sync               # 同步 slides.md
npx @krisnile/kppt check              # 完整性检查
npx @krisnile/kppt smoke              # 冒烟测试
npx @krisnile/kppt export --zip       # 导出部署包

# Python 备用方式
python3 server.py
python3 tools/build.py sync
python3 tools/build.py check
python3 tests/smoke.py
python3 tools/build.py export --zip
```

发布前建议依次执行：

```bash
npx @krisnile/kppt sync
npx @krisnile/kppt check
npx @krisnile/kppt smoke
npx @krisnile/kppt export --zip
```

---

## 3. 全局配置

修改 `assets/app/config.js` 即可完成大部分品牌与功能定制：

| 配置项 | 说明 |
| --- | --- |
| `appName` | 应用名称，显示在浏览器标题和编辑器页头 |
| `deckFile` | 服务器模式下默认读取的 Markdown 文件 |
| `defaultTheme` | 默认主题：`white` / `black` / `serif` 等 12 种 |
| `defaultTransition` | 默认切换动画 |
| `storagePrefix` | localStorage 前缀，可用于隔离不同环境草稿 |
| `footerText` | 播放器左下角保密 / 版权脚注，留空不显示 |
| `features` | 各功能开关，如 `pen`、`laser`、`timer`、`print` |

也可以在任意页面加载 `config.js` 之前声明覆盖：

```html
<script>
  window.KPPT_CONFIG = { appName: '公司汇报', footerText: '内部资料 · 请勿外传' };
</script>
<script src="assets/app/config.js"></script>
```

---

## 4. 修改样式

- 播放器样式：`assets/app/app.css`
- 编辑器样式：`assets/app/editor.css`
- PDF 导出样式：`assets/app/pdf.css`

设计变量集中在两套 CSS 顶部 `:root` 中，修改主色时优先调整：

```css
--kppt-navy: #1f3a5f;   /* 主色 */
--kppt-accent: #2f5d8a; /* 强调色 */
--kppt-line: #d8dee6;   /* 边框 */
```

---

## 5. 升级第三方库

当前锁定版本：

| 库 | 版本 | 许可证 | 目录 |
| --- | --- | --- | --- |
| reveal.js | 4.6.1 | MIT | `assets/vendor/reveal/` |
| KaTeX | 0.16.11 | MIT | `assets/vendor/katex/` |
| highlight.js | 11.9.0 | BSD-3-Clause | `assets/vendor/highlight/` |

升级步骤：

1. 下载对应版本并替换 `assets/vendor/` 下目录。
2. 检查 reveal.js 插件文件名与全局变量是否一致。
3. 运行 `python3 tools/build.py check` 与 `python3 tests/smoke.py`。
4. 更新 `CHANGELOG.md` 和本表格。

---

## 6. 增加新功能

### 播放器新按钮

1. 在 `index.html` 工具栏添加 `<button data-action="yourAction" data-feature="yourFeature">`。
2. 在 `assets/app/player.js` 的 `bindToolbar()` 中增加分支。
3. 如需开关，在 `assets/app/config.js` 的 `features` 中注册默认值。

### 新主题

1. 将 reveal.js 主题 CSS 复制到 `assets/vendor/reveal/dist/theme/`。
2. 在 `index.html` 和 `editor.html` 的主题下拉框中添加 `<option>`。
3. 在 `player.js` 的 `THEMES` 数组中补充主题名。

### 新 Markdown 能力

- reveal.js Markdown 插件支持 `data-background`、`data-state`、fragment 等属性，详见 `index.html` 帮助弹窗。
- 自定义 CSS 类可写入 `app.css`，并在 Markdown 中通过 `<!-- .element: class="xxx" -->` 使用。

---

## 7. Node.js API

除 CLI 外，核心能力以 CommonJS 模块导出，可在企业 Node 服务中集成：

```js
const kppt = require('@krisnile/kppt');

// 启动服务器
const instance = await kppt.startServer({ root: '/path/to/project', port: 0, open: false });

// 完整性检查
const report = kppt.checkProject('/path/to/project');
if (!report.ok) process.exit(1);

// 同步模板 / 导出部署包
kppt.syncTemplates('/path/to/project');
const result = kppt.exportProject('/path/to/project', { zip: true });

// 创建新项目
kppt.createProject('/srv/decks/q3-report', { force: true });
```

导出的模块见 `lib/index.js`：`startServer`、`checkProject`、`syncTemplates`、
`exportProject`、`createProject`、`smoke`、`createZipFile` 等。

---

## 8. 部署建议

- 单机演示：双击 `start.command` / `start.bat`，或 `npx @krisnile/kppt serve`。
- 团队内网：执行 `npx @krisnile/kppt export --zip`，把 `dist/kppt.zip` 部署到任意静态服务器（Nginx / IIS / Apache）。
- 健康检查：Node CLI 与 `server.py` 均提供 `/healthz`，可用于负载均衡或监控探活。
- 无服务器场景：直接分发整个项目目录，用户双击 `index.html` 即可放映；编辑内容使用 `editor.html`。
- 安全提示：编辑器与播放器允许 Markdown 内嵌 HTML，适合可信内网使用；若部署到公网，应增加登录鉴权并避免加载不可信文稿。

---

## 9. 代码风格约定

- 原生 JavaScript，ES5 兼容写法优先，保证旧浏览器可用。
- 播放器 / 编辑器使用 IIFE 隔离全局作用域。
- 新增用户可见文案使用中文，代码注释与提交信息建议使用中文。
- 修改 `slides.md` 后必须运行 `python3 tools/build.py sync`，保持三个内置示例同步。
