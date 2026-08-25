'use strict';

const { checkProject } = require('./build');
const { startServer } = require('./server');

async function smoke(options) {
  const opts = options || {};
  const root = opts.root;
  let ok = true;

  console.log('KPPT 冒烟测试');
  const report = checkProject(root, { verbose: false });
  if (!report.ok) {
    console.log('  [!!] 静态检查未通过');
    for (const error of report.errors) console.log('       ' + error);
    return false;
  }
  console.log('  [OK] 静态结构检查通过');

  const instance = await startServer({ root, port: 0, host: '127.0.0.1', open: false });
  try {
    const checks = [
      ['/healthz', '"status":"ok"'],
      ['/', '演示文稿'],
      ['/editor.html', 'Markdown 编辑器'],
      ['/slides.md', '项目季度进展汇报'],
      ['/assets/app/config.js', 'KPPT_CONFIG'],
      ['/assets/vendor/reveal/dist/reveal.js', 'Reveal'],
      ['/assets/vendor/katex/dist/katex.min.js', 'katex'],
    ];
    for (const [pathname, marker] of checks) {
      const response = await fetch(instance.url.replace(/\/$/, '') + pathname);
      const text = await response.text();
      if (response.status !== 200 || (marker && !text.includes(marker))) {
        ok = false;
        console.log('  [!!] ' + pathname + ' 状态 ' + response.status + ' 或内容标记缺失');
      }
    }

    const notFound = await fetch(instance.url.replace(/\/$/, '') + '/__kppt_missing__');
    if (notFound.status !== 404) {
      ok = false;
      console.log('  [!!] 404 路由返回状态 ' + notFound.status);
    }

    const traversal = await fetch(instance.url.replace(/\/$/, '') + '/..%2f..%2f..%2fetc%2fpasswd');
    const traversalText = await traversal.text();
    if (traversal.status === 200 || traversalText.includes('root:')) {
      ok = false;
      console.log('  [!!] 路径穿越检查未通过，状态 ' + traversal.status);
    }

    if (ok) console.log('  [OK] HTTP 路由检查通过');
    return ok;
  } catch (error) {
    console.log('  [!!] HTTP 测试异常：' + error.message);
    return false;
  } finally {
    await instance.close();
  }
}

module.exports = { smoke };
