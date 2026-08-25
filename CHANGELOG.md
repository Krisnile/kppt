# Changelog

本文件记录 KPPT 的重要变更。版本号遵循 `主版本.次版本.修订号`。

## 1.3.1

- 修正 scoped npm 包名及 `npx` 命令提示
- 简化项目简介与相关文案
- 增加发布前的 npm 命令一致性检查

## 1.3.0

- 新增 npm CLI 与 Node API：`kppt init / serve / sync / check / smoke / export`
- 新增 TypeScript 类型定义 `index.d.ts`
- 新增零依赖 ZIP 构建器，`npx @krisnile/kppt export --zip` 可生成可部署压缩包
- 服务端新增路径穿越防护与 `/healthz` 探活
- 新增 `assets/app/config.js` 全局配置：应用名称、版本、默认主题、功能开关、保密脚注等
- 新增 `tools/build.py`：`sync` / `check` / `export` 三条轻量构建命令
- 新增 `tests/smoke.py` 冒烟测试，覆盖静态结构与 HTTP 路由
- 新增 `docs/DEVELOPMENT.md` 二次开发文档、`CHANGELOG.md`、`LICENSE`
- `server.py` 新增 `/healthz` 健康检查接口
- 新增 GitHub Actions CI 工作流
- 界面调整为学术 / 办公汇报风格：浅色主题、衬线标题、去 Emoji、低饱和配色
- 完善窄屏编辑体验：顶栏操作不再遮挡，播放器工具栏支持横向滚动
- 补充弹窗焦点恢复、工具状态与菜单展开状态等无障碍信息
- 示例文稿调整为《项目季度进展汇报》
- 代码高亮切换为 GitHub 浅色主题

## 1.2.0

- 播放器：画笔 / 激光笔 / 会议计时器 / 演讲者视图 / PDF 导出
- 编辑器：实时预览、自动保存、导入导出、演示链接分享
- 全部第三方依赖本地化，支持完全离线使用
- 支持 file:// 双击运行与本地服务器两种模式
