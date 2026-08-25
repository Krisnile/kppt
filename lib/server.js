'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
};

const NO_CACHE_EXTENSIONS = new Set(['.html', '.css', '.js', '.mjs', '.md', '.json']);

function openBrowser(url) {
  const platform = process.platform;
  const command = platform === 'darwin' ? 'open' : platform === 'win32' ? 'start' : 'xdg-open';
  const args = platform === 'win32' ? ['', url] : [url];
  try {
    spawn(command, args, { detached: true, stdio: 'ignore' }).unref();
  } catch (_) {
    // 打开浏览器失败不影响服务器运行
  }
}

function createRequestHandler(root) {
  return function handler(req, res) {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch (_) {
      res.writeHead(400).end('Bad Request');
      return;
    }

    if (pathname === '/healthz') {
      const body = Buffer.from('{"status":"ok","app":"kppt"}\n');
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': body.length,
        'Cache-Control': 'no-store',
      });
      res.end(body);
      return;
    }

    const safeRoot = path.resolve(root);
    let filePath = path.resolve(root, '.' + pathname.replace(/(^|\/)\.\.(?=(\/|$))/g, '$1'));
    // 额外兜底：路径穿越检测
    if (filePath !== safeRoot && !filePath.startsWith(safeRoot + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    let stat;
    try {
      stat = fs.statSync(filePath);
    } catch (_) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    if (stat.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
      try {
        stat = fs.statSync(filePath);
      } catch (_) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
    }

    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': NO_CACHE_EXTENSIONS.has(ext)
        ? 'no-cache, no-store, must-revalidate'
        : 'public, max-age=86400',
    };

    res.writeHead(200, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  };
}

function startServer(options) {
  const opts = options || {};
  const root = path.resolve(opts.root || '.');
  const host = opts.host || '127.0.0.1';
  const preferredPort = opts.port === undefined ? 8756 : Number(opts.port);

  const server = http.createServer(createRequestHandler(root));

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(preferredPort, host, () => {
      server.removeListener('error', reject);
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : preferredPort;
      const displayHost = host === '0.0.0.0' ? '127.0.0.1' : host;
      const url = 'http://' + displayHost + ':' + port + '/';
      if (opts.open !== false) openBrowser(url);
      resolve({
        server,
        port,
        host,
        url,
        close() {
          return new Promise((closeResolve) => server.close(() => closeResolve()));
        },
      });
    });
  });
}

module.exports = { startServer, openBrowser };
