/* ============================================================
   KPPT 编辑器
   - Markdown 编写 + 实时预览 + 自动保存
   - 一键播放：把内容编码进 URL hash，无需后端、离线可用
   ============================================================ */
(function () {
  'use strict';

  var APP = window.KPPT_CONFIG || {};
  var MD_KEY = (APP.storagePrefix || 'kppt') + '.editor.md.v1';
  var CFG_KEY = (APP.storagePrefix || 'kppt') + '.config.v1';

  document.title = (APP.appName || 'KPPT') + ' · Markdown 编辑器';

  var input = document.getElementById('kppt-md-input');
  var preview = document.getElementById('kppt-preview');
  var previewCount = document.getElementById('kppt-preview-count');
  var stats = document.getElementById('kppt-editor-stats');
  var saveStatus = document.getElementById('kppt-save-status');
  var playLink = document.getElementById('kppt-play-link');
  var importFile = document.getElementById('kppt-import-file');
  var themeSelect = document.getElementById('kppt-theme-select');
  var transitionSelect = document.getElementById('kppt-transition-select');
  var helpModal = document.getElementById('kppt-help-modal');
  var helpTrigger = null;

  var THEMES = [
    'black', 'white', 'league', 'beige', 'sky', 'night',
    'serif', 'simple', 'solarized', 'moon', 'blood', 'dracula'
  ];
  var TRANSITIONS = ['slide', 'fade', 'convex', 'concave', 'zoom', 'none'];

  var FALLBACK_MD = [
    '# KPPT 使用说明',
    '',
    '在左侧编辑 Markdown，右侧实时预览；点击「播放演示」开始放映。',
    '',
    '---',
    '',
    '## 放映方式',
    '',
    '1. 方向键或空格键翻页',
    '2. 按 `S` 查看演讲者备注',
    '3. 按 `O` 进入总览，按 `F` 全屏',
    '',
    '---',
    '',
    '## 备注',
    '',
    '内容自动保存在本浏览器，可通过「下载」备份为 .md 文件。'
  ].join('\n');

  var markdownEngine = null;
  var saveTimer = null;
  var renderTimer = null;
  var lastSavedAt = null;

  /* ---------------- 基础工具 ---------------- */

  function utf8ToBase64Url(str) {
    var bin;
    if (window.TextEncoder && window.Uint8Array) {
      var bytes = new TextEncoder().encode(str);
      bin = '';
      for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    } else {
      // 兼容旧浏览器
      bin = unescape(encodeURIComponent(str));
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function loadConfig() {
    var cfg = { theme: APP.defaultTheme || 'white', transition: APP.defaultTransition || 'slide' };
    try {
      var raw = localStorage.getItem(CFG_KEY);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && typeof saved === 'object') {
          if (THEMES.indexOf(saved.theme) !== -1) cfg.theme = saved.theme;
          if (TRANSITIONS.indexOf(saved.transition) !== -1) cfg.transition = saved.transition;
        }
      }
    } catch (e) { /* 忽略 */ }
    return cfg;
  }

  function saveConfig() {
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify({
        theme: themeSelect.value,
        transition: transitionSelect.value
      }));
    } catch (e) { /* 忽略 */ }
  }

  function setStatus(text, temporary) {
    saveStatus.textContent = text;
    if (temporary) {
      clearTimeout(setStatus._timer);
      setStatus._timer = setTimeout(function () {
        var time = lastSavedAt ? '已保存 ' + formatTime(lastSavedAt) : '自动保存中…';
        saveStatus.textContent = time;
      }, 2200);
    }
  }

  function formatTime(date) {
    if (!date) return '--:--';
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return p(date.getHours()) + ':' + p(date.getMinutes()) + ':' + p(date.getSeconds());
  }

  /* ---------------- Markdown 引擎 ---------------- */

  function setupMarkdown() {
    if (typeof RevealMarkdown !== 'function') return false;
    markdownEngine = RevealMarkdown().marked;

    markdownEngine.setOptions({
      gfm: true,
      breaks: false,
      highlight: function (code, lang) {
        try {
          if (lang && window.hljs && hljs.getLanguage(lang)) {
            return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
          }
          if (window.hljs) return hljs.highlightAuto(code).value;
        } catch (e) { /* 忽略 */ }
        return code;
      }
    });
    return true;
  }

  /* ---------------- 幻灯片拆分 ---------------- */

  function splitBy(md, regex) {
    if (!md) return [''];
    return md.split(regex).map(function (part) {
      return part.replace(/^\s+|\s+$/g, '');
    });
  }

  function splitDeck(md) {
    var horizontal = splitBy(md, /^\r?\n---\r?\n$/gm);
    return horizontal.map(function (chunk) {
      return splitBy(chunk, /^\r?\n--\r?\n$/gm);
    });
  }

  function extractNotes(segment) {
    var match = /^[ \t]*Notes?:[ \t]*$/m.exec(segment);
    if (!match) return { body: segment, notes: '' };
    var idx = match.index;
    return {
      body: segment.slice(0, idx).replace(/^\s+|\s+$/g, ''),
      notes: segment.slice(idx + match[0].length).replace(/^\s+|\s+$/g, '')
    };
  }

  /* ---------------- 渲染预览 ---------------- */

  function renderSegment(segment) {
    if (!segment) return '';
    var parts = extractNotes(segment);
    var html = markdownEngine.parse(parts.body || '');
    if (parts.notes) {
      html += '<div class="kppt-notes-box"><strong>演讲者备注</strong>' +
        markdownEngine.parse(parts.notes) + '</div>';
    }
    return html;
  }

  function renderPreview() {
    if (!markdownEngine) {
      preview.innerHTML = '<div class="kppt-preview-empty">Markdown 引擎加载失败，请通过本地服务器打开本页面。</div>';
      return;
    }

    var md = input.value;
    var deck = splitDeck(md);
    var horizontalCount = deck.length;
    var verticalCount = deck.reduce(function (sum, group) {
      return sum + Math.max(0, group.length - 1);
    }, 0);

    if (!md.trim()) {
      preview.innerHTML = '<div class="kppt-preview-empty">左侧输入 Markdown，这里会实时生成页面预览。<br>用 <code>---</code> 分页，<code>--</code> 做纵向子页。</div>';
      previewCount.textContent = '';
      stats.textContent = '0 页';
      return;
    }

    var html = '';
    deck.forEach(function (group, hIndex) {
      var pageNo = hIndex + 1;
      html += '<article class="kppt-slide-card">';
      html += '<div class="kppt-slide-badge"><em>第 ' + pageNo + ' 页</em>';
      html += '<span>' + (group.length > 1 ? '含 ' + group.length + ' 个纵向子页' : '横向页面') + '</span></div>';
      html += '<div class="kppt-slide-body">';

      group.forEach(function (segment, vIndex) {
        if (vIndex > 0) {
          html += '<div class="kppt-vertical-divider"><span>纵向子页 ' + (vIndex + 1) + '</span></div>';
        }
        html += renderSegment(segment);
      });

      html += '</div></article>';
    });

    preview.innerHTML = html;
    previewCount.textContent = '共 ' + horizontalCount + ' 页' +
      (verticalCount ? ' · ' + verticalCount + ' 个纵向子页' : '');
    stats.textContent = horizontalCount + ' 页 · 约 ' + Math.max(1, horizontalCount * 2) + ' 分钟';

    // KaTeX 公式渲染
    if (window.renderMathInElement) {
      var cards = preview.querySelectorAll('.kppt-slide-body');
      for (var i = 0; i < cards.length; i++) {
        try {
          renderMathInElement(cards[i], {
            delimiters: [
              { left: '$$', right: '$$', display: true },
              { left: '$', right: '$', display: false },
              { left: '\\(', right: '\\)', display: false },
              { left: '\\[', right: '\\]', display: true }
            ],
            throwOnError: false,
            strict: false
          });
        } catch (e) { /* 单个卡片公式错误不阻断整体 */ }
      }
    }
  }

  function scheduleRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(renderPreview, 180);
  }

  /* ---------------- 自动保存 ---------------- */

  function saveNow(quiet) {
    try {
      localStorage.setItem(MD_KEY, input.value);
      lastSavedAt = new Date();
      if (!quiet) {
        saveStatus.textContent = '已保存 ' + formatTime(lastSavedAt);
      }
    } catch (e) {
      saveStatus.textContent = '保存失败：浏览器存储不可用';
    }
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveNow(false); }, 500);
  }

  /* ---------------- 初始化内容 ---------------- */

  function embeddedSample() {
    var el = document.getElementById('kppt-editor-sample');
    if (el && el.textContent && el.textContent.trim()) return el.textContent;
    return FALLBACK_MD;
  }

  function loadInitial() {
    var cfg = loadConfig();
    themeSelect.value = cfg.theme;
    transitionSelect.value = cfg.transition;

    var saved = null;
    try {
      saved = localStorage.getItem(MD_KEY);
    } catch (e) { /* 忽略 */ }

    if (saved !== null) {
      input.value = saved;
      scheduleRender();
      saveNow(true);
      return;
    }

    // file:// 下直接使用内置示例
    if (/^file:/i.test(window.location.protocol)) {
      input.value = embeddedSample();
      scheduleRender();
      saveNow(true);
      return;
    }

    // 首次打开：服务器环境下自动载入配置指定的 Markdown 文稿
    fetch(APP.deckFile || 'slides.md', { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (text) {
        input.value = text;
        scheduleRender();
        saveNow(true);
      })
      .catch(function () {
        input.value = embeddedSample();
        scheduleRender();
        saveNow(true);
      });
  }

  /* ---------------- 播放 / 分享链接 ---------------- */

  function buildPlayerHash(md) {
    var params = 'md=' + utf8ToBase64Url(md);
    params += '&theme=' + encodeURIComponent(themeSelect.value);
    params += '&transition=' + encodeURIComponent(transitionSelect.value);
    return 'index.html#' + params;
  }

  function updatePlayLink() {
    var hash = buildPlayerHash(input.value);
    playLink.href = hash;
    playLink.setAttribute('target', '_blank');
    playLink.setAttribute('rel', 'noopener');
  }

  function copyShareLink() {
    var url;
    try {
      url = new URL(buildPlayerHash(input.value), window.location.href).href;
    } catch (e) {
      url = buildPlayerHash(input.value);
    }

    function done() {
      setStatus('演示链接已复制，可直接发给同事', true);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(function () {
        fallbackCopy(url);
        done();
      });
    } else {
      fallbackCopy(url);
      done();
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch (e) { /* 忽略 */ }
    document.body.removeChild(ta);
  }

  /* ---------------- 导入 / 下载 ---------------- */

  function downloadMarkdown() {
    var blob = new Blob([input.value], { type: 'text/markdown;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'slides.md';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      document.body.removeChild(a);
    }, 200);
    setStatus('已下载 slides.md', true);
  }

  function importFileChange() {
    var file = importFile.files && importFile.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      input.value = String(reader.result || '');
      scheduleRender();
      scheduleSave();
      setStatus('已导入 ' + file.name, true);
    };
    reader.onerror = function () {
      setStatus('导入失败，请重试', true);
    };
    reader.readAsText(file, 'utf-8');
    importFile.value = '';
  }

  /* ---------------- 快速插入 ---------------- */

  var SNIPPETS = {
    slide: '\n\n---\n\n',
    subslide: '\n\n--\n\n',
    h2: '\n## 新标题\n',
    list: '\n- 列表项\n',
    table: '\n\n| 列 1 | 列 2 |\n| --- | --- |\n| 内容 | 内容 |\n',
    code: '\n\n```js\n// 你的代码\n```\n',
    formula: '\n\n$$\nE = mc^2\n$$\n',
    notes: '\n\nNotes:\n- 演讲备注\n',
    image: '\n![图片说明](assets/example.png)\n'
  };

  function insertSnippet(key) {
    var text = SNIPPETS[key] || '';
    if (!text) return;
    var start = input.selectionStart;
    var end = input.selectionEnd;
    var before = input.value.slice(0, start);
    var after = input.value.slice(end);
    var lead = (text.charAt(0) === '\n' && before && !/\n$/.test(before)) ? '\n' : '';
    var trail = (text.charAt(text.length - 1) === '\n' && after && !/^\n/.test(after)) ? '\n' : '';

    input.value = before + lead + text + trail + after;
    var cursor = before.length + lead.length + text.length;
    input.focus();
    input.setSelectionRange(cursor, cursor);
    scheduleRender();
    scheduleSave();
  }

  /* ---------------- 事件绑定 ---------------- */

  function toggleHelp(open) {
    var trigger = document.querySelector('[data-action="help"]');
    if (open) helpTrigger = document.activeElement;
    helpModal.hidden = !open;
    if (trigger) trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      var close = helpModal.querySelector('.kppt-modal-close');
      if (close) close.focus();
    } else if (helpTrigger && typeof helpTrigger.focus === 'function') {
      helpTrigger.focus();
      helpTrigger = null;
    }
  }

  function bindEvents() {
    input.addEventListener('input', function () {
      scheduleRender();
      scheduleSave();
      updatePlayLink();
    });

    input.addEventListener('keydown', function (event) {
      // Tab 插入两个空格
      if (event.key === 'Tab') {
        event.preventDefault();
        var start = input.selectionStart;
        var end = input.selectionEnd;
        input.value = input.value.slice(0, start) + '  ' + input.value.slice(end);
        input.setSelectionRange(start + 2, start + 2);
        scheduleRender();
        scheduleSave();
        return;
      }

      // Ctrl/Cmd+S：下载备份
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        saveNow(false);
        downloadMarkdown();
        return;
      }

      // Ctrl/Cmd+Enter：立即播放
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        saveNow(true);
        updatePlayLink();
        window.open(playLink.href, '_blank');
      }
    });

    // 顶栏动作
    document.querySelector('.kppt-editor-actions').addEventListener('click', function (event) {
      var btn = event.target.closest('[data-action]');
      if (!btn) return;
      var action = btn.getAttribute('data-action');

      switch (action) {
        case 'new':
          if (!input.value.trim() || window.confirm('确定清空当前内容？建议先下载备份。')) {
            input.value = '';
            scheduleRender();
            scheduleSave();
            updatePlayLink();
            input.focus();
          }
          break;
        case 'example':
          if (/^file:/i.test(window.location.protocol)) {
            input.value = embeddedSample();
            scheduleRender();
            scheduleSave();
            updatePlayLink();
            setStatus('已载入内置示例', true);
            break;
          }
          fetch(APP.deckFile || 'slides.md', { cache: 'no-store' })
            .then(function (res) { return res.ok ? res.text() : Promise.reject(new Error('HTTP ' + res.status)); })
            .then(function (text) {
              input.value = text;
              scheduleRender();
              scheduleSave();
              updatePlayLink();
              setStatus('已载入 slides.md 示例', true);
            })
            .catch(function () {
              input.value = embeddedSample();
              scheduleRender();
              scheduleSave();
              updatePlayLink();
              setStatus('已载入内置示例', true);
            });
          break;
        case 'import':
          importFile.click();
          break;
        case 'download':
          saveNow(true);
          downloadMarkdown();
          break;
        case 'copy-link':
          saveNow(true);
          copyShareLink();
          break;
        case 'play':
          saveNow(true);
          updatePlayLink();
          break;
        case 'help':
          toggleHelp(true);
          break;
        default:
          break;
      }
    });

    // 第二行工具栏：快速插入
    document.querySelector('.kppt-editor-toolbar').addEventListener('click', function (event) {
      var btn = event.target.closest('[data-insert]');
      if (btn) insertSnippet(btn.getAttribute('data-insert'));
      if (event.target.closest('[data-action="help"]')) toggleHelp(true);
    });

    importFile.addEventListener('change', importFileChange);

    themeSelect.addEventListener('change', saveConfig);
    transitionSelect.addEventListener('change', saveConfig);

    helpModal.addEventListener('click', function (event) {
      if (event.target === helpModal || event.target.closest('[data-action="close-help"]')) {
        toggleHelp(false);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !helpModal.hidden) {
        event.preventDefault();
        toggleHelp(false);
      }
    });

    window.addEventListener('beforeunload', function () {
      saveNow(true);
    });
  }

  /* ---------------- 品牌信息 ---------------- */

  function applyBranding() {
    var brand = document.getElementById('kppt-brand-name');
    if (brand) brand.textContent = (APP.appName || 'KPPT') + ' 编辑器';

    var version = document.getElementById('kppt-version');
    if (version) version.textContent = 'v' + (APP.version || '1.3.0');
  }

  /* ---------------- 启动 ---------------- */

  applyBranding();
  if (!setupMarkdown()) {
    stats.textContent = 'Markdown 引擎加载失败';
  }
  bindEvents();
  loadInitial();
  updatePlayLink();
})();
