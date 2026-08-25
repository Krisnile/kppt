'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const project = require('./project');
const { createZipFile } = require('./zip');

const REQUIRED_FILES = [
  'index.html',
  'editor.html',
  'slides.md',
  'server.py',
  'start.command',
  'start.bat',
  'README.md',
  'assets/app/config.js',
  'assets/app/player.js',
  'assets/app/editor.js',
  'assets/app/app.css',
  'assets/app/editor.css',
  'assets/app/pdf.css',
];

const EXPORT_EXCLUDES = new Set([
  '.git',
  '.github',
  '.DS_Store',
  'node_modules',
  '__pycache__',
  'chromedriver',
  'dist',
  'bin',
  'lib',
  'tools',
  'tests',
  'package.json',
  'package-lock.json',
  'npm-debug.log',
]);

function localRefs(html) {
  const refs = new Set();
  const pattern = /(?:src|href)\s*=\s*["']([^"']+)["']/g;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    const value = match[1];
    if (/^(?:https?:|\/\/|#|mailto:|data:)/.test(value)) continue;
    refs.add(value.split('?')[0].split('#')[0]);
  }
  return Array.from(refs);
}

function syncTemplates(root) {
  const md = project.readText(path.join(root, 'slides.md'));
  const result = [];
  for (const [filename, templateId] of Object.entries(project.TEMPLATES)) {
    const file = path.join(root, filename);
    const text = project.readText(file);
    const pattern = new RegExp(
      '(<script type="text/template" id="' + project.escapeRegExp(templateId) + '">)([\\s\\S]*?)(</script>)'
    );
    const match = pattern.exec(text);
    if (!match) throw new Error('未找到模板 ' + filename + ' / ' + templateId);
    project.writeText(file, text.slice(0, match.index + match[1].length) + md + text.slice(match.index + match[1].length + match[2].length));
    result.push(filename);
  }
  return result;
}

function checkProject(root, options) {
  const verbose = !options || options.verbose !== false;
  const report = { ok: true, errors: [], warnings: [], notes: [] };

  for (const rel of REQUIRED_FILES) {
    if (!fs.existsSync(path.join(root, rel))) {
      report.ok = false;
      report.errors.push('缺少文件：' + rel);
    }
  }

  for (const filename of ['index.html', 'editor.html']) {
    const file = path.join(root, filename);
    if (!fs.existsSync(file)) continue;
    const html = project.readText(file);
    for (const ref of localRefs(html)) {
      if (!fs.existsSync(path.join(root, ref))) {
        report.ok = false;
        report.errors.push(filename + ' 引用的资源不存在：' + ref);
      }
    }
  }
  report.notes.push('HTML 资源引用检查完成');

  const slidesFile = path.join(root, 'slides.md');
  if (fs.existsSync(slidesFile)) {
    const md = project.readText(slidesFile);
    if (!md.trim()) {
      report.ok = false;
      report.errors.push('slides.md 内容为空');
    }

    for (const [filename, templateId] of Object.entries(project.TEMPLATES)) {
      const html = project.readText(path.join(root, filename));
      const pattern = new RegExp(
        '<script type="text/template" id="' + project.escapeRegExp(templateId) + '">([\\s\\S]*?)</script>'
      );
      const match = pattern.exec(html);
      if (!match) {
        report.ok = false;
        report.errors.push(filename + ' 缺少内置模板 ' + templateId);
      } else if (match[1] !== md) {
        report.ok = false;
        report.errors.push(filename + ' 内置模板与 slides.md 不同步，请运行 sync');
      }
    }

    const horizontal = md.split(/^\r?\n---\r?\n$/m).length;
    let vertical = 0;
    for (const chunk of md.split(/^\r?\n---\r?\n$/m)) {
      vertical += Math.max(0, chunk.split(/^\r?\n--\r?\n$/m).length - 1);
    }
    report.notes.push('slides.md：' + horizontal + ' 个横向页，' + vertical + ' 个纵向子页');

    const imagePattern = /!\[[^\]]*\]\(([^)]+)\)/g;
    let imageMatch;
    while ((imageMatch = imagePattern.exec(md)) !== null) {
      const ref = imageMatch[1].trim();
      if (/^(?:https?:|\/\/|data:)/.test(ref)) continue;
      if (!fs.existsSync(path.join(root, ref))) {
        report.ok = false;
        report.errors.push('Markdown 图片不存在：' + ref);
      }
    }
  }

  for (const rel of ['assets/app/config.js', 'assets/app/player.js', 'assets/app/editor.js']) {
    const file = path.join(root, rel);
    if (!fs.existsSync(file)) continue;
    try {
      new vm.Script(project.readText(file), { filename: rel });
    } catch (error) {
      report.ok = false;
      report.errors.push(rel + ' JavaScript 语法错误：' + error.message);
    }
  }

  if (fs.existsSync(path.join(root, 'package.json'))) {
    try {
      const packageJson = JSON.parse(project.readText(path.join(root, 'package.json')));
      report.notes.push('package.json 语法检查通过');

      if (packageJson.name && packageJson.name.startsWith('@') && packageJson.bin) {
        const binName = Object.keys(packageJson.bin)[0];
        const invalidNpx = new RegExp('\\bnpx\\s+' + project.escapeRegExp(binName) + '(?=\\s|$)');
        const commandFiles = ['README.md', 'docs/DEVELOPMENT.md', 'bin/kppt.js'];
        const mismatches = commandFiles.filter((rel) => {
          const file = path.join(root, rel);
          return fs.existsSync(file) && invalidNpx.test(project.readText(file));
        });
        if (mismatches.length) {
          report.ok = false;
          report.errors.push('scoped npm 包的 npx 命令未同步：' + mismatches.join('、'));
        } else {
          report.notes.push('npm 包名与 npx 命令一致');
        }
      }
    } catch (error) {
      report.ok = false;
      report.errors.push('package.json 语法错误：' + error.message);
    }
  }

  if (verbose) printReport(report);
  return report;
}

function printReport(report) {
  const all = [].concat(
    report.errors.map((item) => '  [!!] ' + item),
    report.warnings.map((item) => '  [--] ' + item),
    report.notes.map((item) => '  [OK] ' + item)
  );
  console.log('KPPT 检查：' + (report.ok ? '全部通过' : '存在问题'));
  if (all.length) console.log(all.join('\n'));
  else console.log('  [OK] 未发现问题');
}

function readVersion(root) {
  try {
    const pkg = JSON.parse(project.readText(path.join(root, 'package.json')));
    if (pkg.version) return pkg.version;
  } catch (_) {
    // ignore
  }
  const config = project.readText(path.join(root, 'assets/app/config.js'));
  const match = /version:\s*['"]([^'"]+)['"]/.exec(config);
  return match ? match[1] : 'unknown';
}

function exportProject(root, options) {
  const opts = options || {};
  const defaultDist = path.join(root, 'dist');
  const dest = path.resolve(opts.out || path.join(defaultDist, 'kppt'));
  const zipPath = opts.zip
    ? path.resolve(opts.zipPath || (opts.out ? dest + '.zip' : path.join(defaultDist, 'kppt.zip')))
    : null;

  if (dest === path.resolve(root) || path.resolve(root).startsWith(dest + path.sep)) {
    throw new Error('导出目录不能是项目根目录或项目父目录');
  }
  if (dest.startsWith(path.resolve(root) + path.sep)) {
    fs.rmSync(dest, { recursive: true, force: true });
  }
  fs.mkdirSync(dest, { recursive: true });

  copyProject(root, dest);

  syncTemplates(dest);

  const buildInfo = {
    name: 'kppt',
    version: readVersion(root),
    builtAt: new Date().toISOString(),
    entry: 'index.html',
    editor: 'editor.html',
    server: 'python3 server.py',
  };
  project.writeText(path.join(dest, 'BUILD.json'), JSON.stringify(buildInfo, null, 2) + '\n');

  let zipped = null;
  if (zipPath) {
    const files = [];
    collectFiles(dest, files);
    const prefix = path.basename(dest) + '/';
    createZipFile(zipPath, files.map((file) => ({ name: prefix + file.name, data: file.data })));
    zipped = zipPath;
  }

  return { dest, zip: zipped, files: countFiles(dest) };
}

function copyProject(source, dest, isTopLevel) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    // 只在项目根目录排除开发文件；vendor 内部名为 dist 的目录必须保留。
    if (isTopLevel !== false && EXPORT_EXCLUDES.has(entry.name)) continue;
    if (/\.(?:pyc|log|tgz)$/.test(entry.name)) continue;
    const srcPath = path.join(source, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyProject(srcPath, destPath, false);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function collectFiles(dir, out, base) {
  base = base || dir;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, out, base);
    } else if (entry.isFile()) {
      out.push({
        name: path.relative(base, full).split(path.sep).join('/'),
        data: fs.readFileSync(full),
      });
    }
  }
}

function countFiles(dir) {
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countFiles(full);
    else count += 1;
  }
  return count;
}

function createProject(targetDir, options) {
  const target = path.resolve(targetDir || 'kppt-deck');
  const force = options && options.force;
  if (fs.existsSync(target) && fs.readdirSync(target).length > 0 && !force) {
    throw new Error('目标目录不为空：' + target + '（使用 --force 可强制写入）');
  }
  fs.mkdirSync(target, { recursive: true });

  for (const rel of project.RUNTIME_FILES) {
    const source = path.join(project.PACKAGE_ROOT, rel);
    if (!fs.existsSync(source)) continue;
    fs.cpSync(source, path.join(target, rel), { recursive: true });
  }
  for (const rel of ['README.md', 'LICENSE', 'CHANGELOG.md', 'docs/DEVELOPMENT.md', '.gitignore']) {
    const source = path.join(project.PACKAGE_ROOT, rel);
    if (fs.existsSync(source)) fs.cpSync(source, path.join(target, rel), { recursive: true });
  }
  return target;
}

module.exports = {
  REQUIRED_FILES,
  syncTemplates,
  checkProject,
  printReport,
  exportProject,
  createProject,
};
