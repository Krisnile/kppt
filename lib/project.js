'use strict';

const fs = require('fs');
const path = require('path');

const PACKAGE_ROOT = path.resolve(__dirname, '..');

const RUNTIME_FILES = [
  'index.html',
  'editor.html',
  'slides.md',
  'server.py',
  'start.command',
  'start.bat',
  'assets/app',
  'assets/vendor',
];

const TEMPLATES = {
  'index.html': 'kppt-default-slides',
  'editor.html': 'kppt-editor-sample',
};

function isKpptProject(dir) {
  try {
    return (
      fs.existsSync(path.join(dir, 'index.html')) &&
      fs.existsSync(path.join(dir, 'slides.md')) &&
      fs.existsSync(path.join(dir, 'editor.html')) &&
      fs.existsSync(path.join(dir, 'assets', 'app')) &&
      fs.existsSync(path.join(dir, 'assets', 'vendor'))
    );
  } catch (_) {
    return false;
  }
}

function resolveProject(cwd) {
  const start = path.resolve(cwd || process.cwd());
  return isKpptProject(start) ? start : PACKAGE_ROOT;
}

function readText(file) {
  return fs.readFileSync(file, 'utf8');
}

function writeText(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = {
  PACKAGE_ROOT,
  RUNTIME_FILES,
  TEMPLATES,
  isKpptProject,
  resolveProject,
  readText,
  writeText,
  escapeRegExp,
};
