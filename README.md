# KPPT

KPPT 是一个轻量、可完全离线运行的 Markdown 网页演示工具，基于 reveal.js，下载后即可编辑和放映。

## 特性

- Markdown 编写与实时预览
- 完全离线，无运行时依赖
- 演讲者视图、画笔、激光笔、会议计时
- 全文搜索、数学公式、代码高亮
- PDF 导出与 12 套内置主题
- Node.js CLI 与 Python 本地服务器

## 快速开始

```bash
npx @krisnile/kppt init my-deck
cd my-deck
npx @krisnile/kppt serve
```

使用 `npx` 时需写完整包名；全局安装后可直接使用 `kppt`。

也可以直接克隆：

```bash
git clone https://github.com/Krisnile/kppt.git
cd kppt
npm start
```

打开 <http://127.0.0.1:8756/> 播放，或访问
<http://127.0.0.1:8756/editor.html> 编辑。也可直接双击 `index.html`
和 `editor.html` 离线使用。

## 幻灯片语法

默认文稿保存在 `slides.md`：

| 写法 | 用途 |
| --- | --- |
| `---` | 新建横向页面 |
| `--` | 新建纵向子页 |
| `Notes:` | 演讲者备注 |
| `$E=mc^2$` | 数学公式 |
| `![说明](图片.png)` | 插入图片 |

## CLI

| 命令 | 用途 |
| --- | --- |
| `kppt serve` | 启动本地服务 |
| `kppt init my-deck` | 创建演示项目 |
| `kppt sync` | 同步离线模板 |
| `kppt check` | 检查项目 |
| `kppt smoke` | 运行冒烟测试 |
| `kppt export --zip` | 导出部署包 |

没有 Node.js 时可运行 `python3 server.py`。

## 配置与开发

应用名称、默认主题和功能开关位于 `assets/app/config.js`。更多说明见
[`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md)。

```bash
npm run sync
npm run check
npm test
npm run build
```

## 许可证

[MIT](LICENSE)。内置 reveal.js、KaTeX 和 highlight.js，第三方许可证位于
`assets/vendor/*/LICENSE`。
