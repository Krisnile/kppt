#!/usr/bin/env node
'use strict';

const path = require('path');
const pkg = require('../package.json');
const {
  isKpptProject,
  resolveProject,
  createProject,
  syncTemplates,
  checkProject,
  exportProject,
  startServer,
  smoke,
} = require('../lib');

const HELP = `KPPT ${pkg.version} · 轻量 Markdown 网页演示工具

用法：
  kppt                      启动本地演示服务（默认端口 8756）
  kppt serve [目录]         在指定目录或当前目录启动服务
  kppt init <目录>          创建一个新的演示项目
  kppt sync                 将 slides.md 同步进 HTML 内置示例
  kppt check                项目完整性检查
  kppt smoke                运行冒烟测试
  kppt export [--zip]       导出可部署目录（默认 dist/kppt）
  kppt --version            显示版本号

常用选项：
  --port <端口>             服务端口（默认 8756，0 为自动分配）
  --host <地址>             监听地址（默认 127.0.0.1）
  --no-browser              启动服务时不打开浏览器
  --cwd <目录>              指定项目目录
  --out <目录>              导出目录
  --zip                     导出时同时生成 zip 压缩包
  --force                   init 时允许写入非空目录

示例：
  npx @krisnile/kppt init my-deck
  cd my-deck && npx @krisnile/kppt serve --port 9000
  npx @krisnile/kppt export --zip
`;

function parseArgv(argv) {
  const options = { _: [] };
  const takesValue = new Set(['--port', '--host', '--cwd', '--out']);
  const flags = new Set(['--zip', '--force', '--no-browser', '--help', '--version']);

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') {
      options._.push(...argv.slice(i + 1));
      break;
    }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      const key = eq === -1 ? arg : arg.slice(0, eq);
      if (takesValue.has(key)) {
        if (eq !== -1) options[key.slice(2)] = arg.slice(eq + 1);
        else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
          options[key.slice(2)] = argv[++i];
        }
      } else if (flags.has(key)) {
        options[key.slice(2)] = eq === -1 || arg.slice(eq + 1) !== 'false';
      } else {
        throw new Error('未知选项：' + arg);
      }
    } else if (arg.startsWith('-') && arg.length > 1 && !/^-\d+$/.test(arg)) {
      throw new Error('未知选项：' + arg);
    } else {
      options._.push(arg);
    }
  }
  return options;
}

function projectContext(options) {
  const cwd = options.cwd ? path.resolve(options.cwd) : process.cwd();
  return {
    cwd,
    root: resolveProject(cwd),
    external: !isKpptProject(cwd),
  };
}

async function runCommand(command, options) {
  if (command === 'help' || options.help) {
    console.log(HELP);
    return 0;
  }
  if (options.version || command === 'version') {
    console.log(pkg.version);
    return 0;
  }
  if (command === 'init' || command === 'create' || command === 'new') {
    const target = options._[1] || 'kppt-deck';
    const created = createProject(target, { force: options.force });
    const relative = path.relative(process.cwd(), created);
    const displayPath = relative && !relative.startsWith('..') ? relative : created;
    console.log('已创建演示项目：' + created);
    console.log('');
    console.log('下一步：');
    console.log('  cd ' + displayPath);
    console.log('  npx @krisnile/kppt serve');
    console.log('  打开 editor.html 编辑内容，或直接修改 slides.md');
    return 0;
  }

  const context = projectContext(options);
  const root = context.root;

  if (command === 'sync') {
    if (context.external) {
      throw new Error('当前目录不是 KPPT 项目，请先运行：npx @krisnile/kppt init');
    }
    const files = syncTemplates(root);
    console.log('已同步 slides.md：' + files.join('、'));
    return 0;
  }

  if (command === 'check' || command === 'doctor') {
    const report = checkProject(root);
    return report.ok ? 0 : 1;
  }

  if (command === 'smoke' || command === 'test') {
    const ok = await smoke({ root });
    return ok ? 0 : 1;
  }

  if (command === 'export' || command === 'build') {
    const out = options.out || (context.external ? path.join(context.cwd, 'dist', 'kppt') : undefined);
    const result = exportProject(root, { zip: options.zip, out });
    console.log('导出目录：' + result.dest + '（' + result.files + ' 个文件）');
    if (result.zip) console.log('压缩包：  ' + result.zip);
    return 0;
  }

  // serve（默认命令）
  const explicitDir = options._[1];
  const serveRoot = explicitDir ? resolveProject(path.resolve(explicitDir)) : root;
  const instance = await startServer({
    root: serveRoot,
    port: options.port === undefined ? 8756 : Number(options.port),
    host: options.host || '127.0.0.1',
    open: !options.noBrowser,
  });

  const editorUrl = instance.url.replace(/\/$/, '') + '/editor.html';
  console.log('KPPT 已启动：');
  console.log('  演示播放器：' + instance.url);
  console.log('  Markdown 编辑器：' + editorUrl);
  console.log('  健康检查：  ' + instance.url.replace(/\/$/, '') + '/healthz');
  console.log('  按 Ctrl+C 停止');
  return new Promise((resolve) => {
    process.once('SIGINT', async () => {
      await instance.close();
      console.log('\nKPPT 已停止。');
      resolve(0);
    });
  });
}

async function main() {
  let options;
  try {
    options = parseArgv(process.argv.slice(2));
  } catch (error) {
    console.error('参数错误：' + error.message + '\n');
    console.log(HELP);
    return 1;
  }

  const command = options._[0] || 'serve';
  try {
    return await runCommand(command, options);
  } catch (error) {
    console.error('执行失败：' + error.message);
    return 1;
  }
}

main().then((code) => {
  process.exitCode = code;
});
