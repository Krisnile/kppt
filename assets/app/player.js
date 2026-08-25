/* ============================================================
   KPPT 播放器
   - 数据源优先级：URL hash 中的 md（分享链接） > slides.md > 内置示例
   - 基于 reveal.js 4.6.1（MIT），全部依赖本地化，可离线使用
   ============================================================ */
(function () {
  'use strict';

  var APP = window.KPPT_CONFIG || {};
  var FEATURES = APP.features || {};
  var CONFIG_KEY = (APP.storagePrefix || 'kppt') + '.config.v1';

  document.title = (APP.appName || 'KPPT') + ' · 演示文稿';
  var THEMES = [
    'black', 'white', 'league', 'beige', 'sky', 'night',
    'serif', 'simple', 'solarized', 'moon', 'blood', 'dracula'
  ];
  var TRANSITIONS = ['none', 'fade', 'slide', 'convex', 'concave', 'zoom'];

  var toolbar = document.getElementById('kppt-toolbar');
  var loading = document.getElementById('kppt-loading');
  var themeCss = document.getElementById('kppt-theme-css');
  var themeSelect = document.getElementById('kppt-theme-select');
  var defaultSlidesEl = document.getElementById('kppt-default-slides');
  var printMode = /print-pdf/gi.test(window.location.search);
  var autoPrint = false;

  try {
    autoPrint = sessionStorage.getItem('kppt.autoPrint') === '1';
    if (autoPrint) sessionStorage.removeItem('kppt.autoPrint');
  } catch (e) { /* file:// 下 sessionStorage 可能不可用 */ }

  /* ---------------- 工具函数 ---------------- */

  function base64UrlToUtf8(str) {
    str = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    var bin = atob(str);
    if (window.TextDecoder && window.Uint8Array) {
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder('utf-8').decode(bytes);
    }
    // 兼容旧浏览器
    return decodeURIComponent(escape(bin));
  }

  function parseHashParams() {
    var raw = window.location.hash.replace(/^#/, '');
    var out = {};
    if (!raw) return out;
    raw.split('&').forEach(function (pair) {
      if (!pair) return;
      var idx = pair.indexOf('=');
      var key = idx === -1 ? pair : pair.slice(0, idx);
      var val = idx === -1 ? '' : pair.slice(idx + 1);
      try {
        out[decodeURIComponent(key)] = decodeURIComponent(val);
      } catch (e) {
        out[key] = val;
      }
    });
    return out;
  }

  function loadStoredConfig() {
    var cfg = { theme: APP.defaultTheme || 'white', transition: APP.defaultTransition || 'slide' };
    try {
      var raw = localStorage.getItem(CONFIG_KEY);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && typeof saved === 'object') {
          if (THEMES.indexOf(saved.theme) !== -1) cfg.theme = saved.theme;
          if (TRANSITIONS.indexOf(saved.transition) !== -1) cfg.transition = saved.transition;
        }
      }
    } catch (e) { /* 忽略 */ }

    var hash = parseHashParams();
    if (hash.theme && THEMES.indexOf(hash.theme) !== -1) cfg.theme = hash.theme;
    if (hash.transition && TRANSITIONS.indexOf(hash.transition) !== -1) cfg.transition = hash.transition;
    return cfg;
  }

  function saveConfig(cfg) {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
    } catch (e) { /* 忽略 */ }
  }

  function applyTheme(theme) {
    if (THEMES.indexOf(theme) === -1) theme = APP.defaultTheme || 'white';
    themeCss.href = 'assets/vendor/reveal/dist/theme/' + theme + '.css';
    if (themeSelect) themeSelect.value = theme;
  }

  /* ---------------- 加载 Markdown ---------------- */

  function getDeckMarkdown(callback) {
    var hash = parseHashParams();

    if (hash.md) {
      try {
        callback(base64UrlToUtf8(hash.md), '分享链接');
        return;
      } catch (e) {
        console.warn('KPPT: 分享链接解码失败，使用默认文稿。', e);
      }
    }

    // file:// 协议下浏览器禁止读取同目录文件，直接使用内置示例，避免控制台报错。
    if (/^file:/i.test(window.location.protocol)) {
      callback(defaultSlidesEl ? defaultSlidesEl.textContent : '', '内置示例');
      return;
    }

    // 服务器环境下优先读取配置指定的 Markdown 文稿。
    fetch(APP.deckFile || 'slides.md', { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (text) {
        callback(text, 'slides.md');
      })
      .catch(function () {
        var fallback = defaultSlidesEl ? defaultSlidesEl.textContent : '';
        if (!fallback || !fallback.trim()) {
          fallback = '# KPPT\n\n按 O 查看总览。\n\n---\n\n## 开始使用\n\n打开 editor.html 编辑内容。';
        }
        callback(fallback, '内置示例');
      });
  }

  /* ---------------- 搭建幻灯片 DOM ---------------- */

  function mountMarkdown(markdown) {
    var slides = document.getElementById('kppt-slides');
    slides.innerHTML = '';

    var section = document.createElement('section');
    section.setAttribute('data-markdown', '');

    var template = document.createElement('textarea');
    template.setAttribute('data-template', '');
    template.textContent = markdown || '# 空白演示\n\n---\n\n在 editor.html 中编辑内容';
    section.appendChild(template);
    slides.appendChild(section);
  }

  /* ---------------- 初始化 Reveal ---------------- */

  function initDeck(cfg) {
    applyTheme(cfg.theme);

    var katexDelimiters = [
      { left: '$$', right: '$$', display: true },
      { left: '$', right: '$', display: false },
      { left: '\\(', right: '\\)', display: false },
      { left: '\\[', right: '\\]', display: true }
    ];

    var notesInPdf = false;
    try {
      notesInPdf = sessionStorage.getItem('kppt.printNotes') === '1';
      if (notesInPdf) sessionStorage.removeItem('kppt.printNotes');
    } catch (e) { /* 忽略 */ }

    var init = Reveal.initialize({
      width: 1280,
      height: 720,
      margin: 0.06,
      minScale: 0.2,
      maxScale: 2.0,

      hash: false,          // hash 用于传递 Markdown 分享链接
      history: false,
      controls: true,
      controlsTutorial: false,
      progress: true,
      slideNumber: 'c/t',
      center: true,
      touch: true,
      loop: false,
      fragments: true,
      help: true,
      overview: true,
      transition: cfg.transition || 'slide',
      transitionSpeed: 'default',
      backgroundTransition: 'fade',
      mouseWheel: false,
      hideInactiveCursor: true,
      hideCursorTime: 2500,
      autoSlide: 0,
      autoSlideStoppable: true,
      showNotes: printMode && notesInPdf,
      pdfMaxPagesPerSlide: 1,
      pdfSeparateFragments: false,

      markdown: {
        gfm: true,
        smartypants: true,
        verticalSeparator: '^\\r?\\n--\\r?\\n$'
      },

      katex: {
        local: 'assets/vendor/katex',
        delimiters: katexDelimiters,
        throwOnError: false,
        strict: false,
        output: 'html'
      },

      plugins: buildPluginList()
    });

    if (init && typeof init.then === 'function') {
      init.then(onDeckReady).catch(function (err) {
        console.error('KPPT: 初始化失败', err);
        loading.classList.add('kppt-done');
      });
    } else {
      onDeckReady();
    }
  }

  function buildPluginList() {
    var plugins = [RevealMarkdown];
    if (FEATURES.highlight !== false) plugins.push(RevealHighlight);
    if (FEATURES.notes !== false) plugins.push(RevealNotes);
    if (FEATURES.search !== false) plugins.push(RevealSearch);
    if (FEATURES.zoom !== false) plugins.push(RevealZoom);
    if (FEATURES.math !== false) plugins.push(RevealMath.KaTeX);
    return plugins;
  }

  function applyFeatureFlags() {
    var nodes = document.querySelectorAll('[data-feature]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-feature');
      if (FEATURES[key] === false) nodes[i].style.display = 'none';
    }
    if (FEATURES.pen === false && FEATURES.laser === false) {
      var ink = document.getElementById('kppt-ink');
      if (ink) ink.style.display = 'none';
    }
  }

  function applyFooterAndVersion() {
    var ver = document.getElementById('kppt-version');
    if (ver) ver.textContent = 'v' + (APP.version || '1.3.1');

    var footer = document.getElementById('kppt-footnote');
    if (footer && APP.footerText) {
      footer.textContent = APP.footerText;
      footer.hidden = false;
    }
  }

  function onDeckReady() {
    loading.classList.add('kppt-done');
    applyFeatureFlags();
    applyFooterAndVersion();
    bindToolbar();
    bindInk();
    bindTimer();
    bindHelp();
    bindIdleUi();
    showHint();
    setupPrint();
  }

  /* ---------------- 工具栏 ---------------- */

  function bindToolbar() {
    toolbar.addEventListener('click', function (event) {
      var btn = event.target.closest('[data-action]');
      if (!btn || !toolbar.contains(btn)) return;
      var action = btn.getAttribute('data-action');

      switch (action) {
        case 'overview':
          Reveal.toggleOverview();
          break;
        case 'jump':
          if (typeof Reveal.toggleJumpToSlide === 'function') Reveal.toggleJumpToSlide();
          break;
        case 'search':
          try {
            var search = Reveal.getPlugin('search');
            if (search && typeof search.open === 'function') search.open();
          } catch (e) { /* 忽略 */ }
          break;
        case 'pen':
          setTool(toolMode === 'pen' ? 'none' : 'pen');
          break;
        case 'laser':
          setTool(toolMode === 'laser' ? 'none' : 'laser');
          break;
        case 'clear-ink':
          clearInk();
          break;
        case 'timer':
          toggleTimerPanel();
          break;
        case 'notes':
          try {
            var notes = Reveal.getPlugin('notes');
            if (notes && typeof notes.open === 'function') notes.open();
          } catch (e) { /* 忽略 */ }
          break;
        case 'pause':
          Reveal.togglePause();
          break;
        case 'fullscreen':
          toggleFullscreen();
          break;
        case 'print':
          togglePrintMenu();
          break;
        case 'help':
          toggleHelp(true);
          break;
        case 'close-help':
          toggleHelp(false);
          break;
        default:
          break;
      }
    });

    // 画笔颜色
    document.getElementById('kppt-pen-colors').addEventListener('click', function (event) {
      var dot = event.target.closest('[data-color]');
      if (!dot) return;
      penColor = dot.getAttribute('data-color');
      var dots = document.querySelectorAll('#kppt-pen-colors .kppt-color-dot');
      for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('kppt-active', dots[i] === dot);
      event.stopPropagation();
    });

    // 打印菜单
    var printMenu = document.getElementById('kppt-print-menu');
    printMenu.addEventListener('click', function (event) {
      var item = event.target.closest('[data-print]');
      if (!item) return;
      startPdfExport(item.getAttribute('data-print') === 'notes');
    });

    themeSelect.addEventListener('change', function () {
      applyTheme(themeSelect.value);
      saveConfig({ theme: themeSelect.value, transition: currentTransition() });
    });

    // 点击其他区域关闭打印菜单
    document.addEventListener('click', function (event) {
      if (!printMenu.hidden && !printMenu.contains(event.target) && !event.target.closest('[data-action="print"]')) {
        setPrintMenu(false);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        if (toolMode !== 'none') {
          setTool('none');
          event.preventDefault();
          event.stopImmediatePropagation();
        } else if (!printMenu.hidden) {
          setPrintMenu(false);
        } else if (!helpModal.hidden) {
          toggleHelp(false);
          event.stopImmediatePropagation();
        }
        return;
      }

      var typing = /INPUT|TEXTAREA|SELECT/.test(event.target.tagName || '');
      if (typing) return;

      if (event.key === '?' || (event.shiftKey && event.key === '/')) {
        event.preventDefault();
        toggleHelp(!helpModal.hidden ? false : true);
      }
    }, true);
  }

  var toolMode = 'none';
  var penColor = '#b91c1c';

  function setTool(mode) {
    if (mode !== 'none' && mode !== 'pen' && mode !== 'laser') mode = 'none';
    toolMode = mode;
    var penBtn = document.getElementById('kppt-pen-btn');
    var laserBtn = document.getElementById('kppt-laser-btn');
    document.body.classList.remove('kppt-mode-pen', 'kppt-mode-laser', 'kppt-tool-active');
    penBtn.classList.remove('kppt-active');
    laserBtn.classList.remove('kppt-active');
    penBtn.setAttribute('aria-pressed', mode === 'pen' ? 'true' : 'false');
    laserBtn.setAttribute('aria-pressed', mode === 'laser' ? 'true' : 'false');
    document.getElementById('kppt-pen-colors').hidden = true;

    if (mode === 'pen') {
      document.body.classList.add('kppt-mode-pen', 'kppt-tool-active');
      penBtn.classList.add('kppt-active');
      document.getElementById('kppt-pen-colors').hidden = false;
    } else if (mode === 'laser') {
      document.body.classList.add('kppt-mode-laser', 'kppt-tool-active');
      laserBtn.classList.add('kppt-active');
    }
    pokeUi();
  }

  function currentTransition() {
    try {
      var t = Reveal.getConfig().transition;
      return TRANSITIONS.indexOf(t) !== -1 ? t : 'slide';
    } catch (e) {
      return 'slide';
    }
  }

  function toggleFullscreen() {
    var doc = document;
    var el = document.documentElement;
    var request = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
    var exit = doc.exitFullscreen || doc.webkitExitFullscreen || doc.msExitFullscreen;

    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
      if (request) {
        var p = request.call(el);
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
    } else if (exit) {
      var p2 = exit.call(doc);
      if (p2 && typeof p2.catch === 'function') p2.catch(function () {});
    }
  }

  /* ---------------- 工具栏自动隐藏 ---------------- */

  var uiHideTimer = null;

  function pokeUi() {
    toolbar.classList.add('kppt-visible');
    clearTimeout(uiHideTimer);
    if (toolMode === 'none') {
      uiHideTimer = setTimeout(function () {
        toolbar.classList.remove('kppt-visible');
      }, 3200);
    }
  }

  function bindIdleUi() {
    var last = 0;
    function onMove() {
      var now = Date.now();
      if (now - last < 250) return;
      last = now;
      pokeUi();
    }
    document.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('touchstart', onMove, { passive: true });
    pokeUi();
  }

  /* ---------------- 底部提示 ---------------- */

  var hintTimer = null;

  function showHint() {
    if (printMode) return;
    var hint = document.getElementById('kppt-hint');
    var text = '方向键翻页 · O 总览 · G 跳页 · S 演讲者视图 · F 全屏 · 右上角可调出工具栏';
    hint.textContent = text;
    hint.classList.add('kppt-visible');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () {
      hint.classList.remove('kppt-visible');
    }, 7000);
  }

  /* ---------------- 画笔 & 激光 ---------------- */

  var canvas = document.getElementById('kppt-ink');
  var ctx = canvas.getContext('2d');
  var inkBySlide = {};
  var inkKey = '0:0';
  var currentStroke = null;
  var laserPoints = [];
  var laserRaf = 0;
  var dpr = Math.max(1, window.devicePixelRatio || 1);

  function resizeCanvas() {
    dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redrawInk();
  }

  function pointerPos(event) {
    return {
      x: event.clientX / Math.max(1, window.innerWidth),
      y: event.clientY / Math.max(1, window.innerHeight)
    };
  }

  function currentInkKey() {
    try {
      var idx = Reveal.getIndices();
      return (idx && idx.h + ':' + idx.v) || '0:0';
    } catch (e) {
      return '0:0';
    }
  }

  function strokesForCurrentSlide() {
    if (!inkBySlide[inkKey]) inkBySlide[inkKey] = [];
    return inkBySlide[inkKey];
  }

  function drawStroke(ctx2, stroke) {
    if (!stroke || stroke.points.length < 2) {
      if (stroke && stroke.points.length === 1) {
        var p = stroke.points[0];
        ctx2.fillStyle = stroke.color;
        ctx2.beginPath();
        ctx2.arc(p.x * window.innerWidth, p.y * window.innerHeight, stroke.size / 2, 0, Math.PI * 2);
        ctx2.fill();
      }
      return;
    }
    ctx2.strokeStyle = stroke.color;
    ctx2.lineWidth = stroke.size;
    ctx2.lineCap = 'round';
    ctx2.lineJoin = 'round';
    ctx2.beginPath();
    for (var i = 0; i < stroke.points.length; i++) {
      var pt = stroke.points[i];
      var x = pt.x * window.innerWidth;
      var y = pt.y * window.innerHeight;
      if (i === 0) ctx2.moveTo(x, y);
      else ctx2.lineTo(x, y);
    }
    ctx2.stroke();
  }

  function redrawInk() {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    var strokes = strokesForCurrentSlide();
    for (var i = 0; i < strokes.length; i++) drawStroke(ctx, strokes[i]);
    if (currentStroke) drawStroke(ctx, currentStroke);
  }

  function clearInk() {
    inkBySlide[inkKey] = [];
    currentStroke = null;
    redrawInk();
    showMiniMessage('已清除本页墨迹');
  }

  function showMiniMessage(text) {
    var hint = document.getElementById('kppt-hint');
    hint.textContent = text;
    hint.classList.add('kppt-visible');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () {
      hint.classList.remove('kppt-visible');
    }, 1800);
  }

  function drawLaserFrame() {
    redrawInk();

    if (laserPoints.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < laserPoints.length; i++) {
        var p = laserPoints[i];
        var age = Date.now() - p.t;
        if (age > 700) continue;
        var alpha = Math.max(0, 1 - age / 700);
        var r = (i === laserPoints.length - 1 ? 9 : 5) * alpha + 1;
        var x = p.x * window.innerWidth;
        var y = p.y * window.innerHeight;
        var grad = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
        grad.addColorStop(0, 'rgba(255,60,60,' + (0.95 * alpha) + ')');
        grad.addColorStop(0.35, 'rgba(255,30,30,' + (0.5 * alpha) + ')');
        grad.addColorStop(1, 'rgba(255,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (toolMode === 'laser' || laserPoints.some(function (p) { return Date.now() - p.t < 700; })) {
      laserRaf = requestAnimationFrame(drawLaserFrame);
    } else {
      laserRaf = 0;
      laserPoints = [];
      redrawInk();
    }
  }

  function bindInk() {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    Reveal.addEventListener('slidechanged', function () {
      inkKey = currentInkKey();
      currentStroke = null;
      redrawInk();
    });

    canvas.addEventListener('pointerdown', function (event) {
      if (toolMode === 'none') return;
      event.preventDefault();
      event.stopPropagation();
      canvas.setPointerCapture(event.pointerId);

      if (toolMode === 'pen') {
        currentStroke = {
          color: penColor,
          size: Math.max(2.5, Math.min(6, 5 / dpr)),
          points: [pointerPos(event)]
        };
        redrawInk();
      } else if (toolMode === 'laser') {
        laserPoints.push({ x: pointerPos(event).x, y: pointerPos(event).y, t: Date.now() });
        if (!laserRaf) laserRaf = requestAnimationFrame(drawLaserFrame);
      }
    });

    canvas.addEventListener('pointermove', function (event) {
      if (toolMode === 'none') return;
      event.preventDefault();
      var pos = pointerPos(event);

      if (toolMode === 'pen' && currentStroke) {
        currentStroke.points.push(pos);
        redrawInk();
      } else if (toolMode === 'laser') {
        laserPoints.push({ x: pos.x, y: pos.y, t: Date.now() });
        if (laserPoints.length > 60) laserPoints.shift();
        if (!laserRaf) laserRaf = requestAnimationFrame(drawLaserFrame);
      }
    });

    function endPointer(event) {
      if (toolMode === 'none') return;
      event.preventDefault();
      if (toolMode === 'pen' && currentStroke) {
        strokesForCurrentSlide().push(currentStroke);
        currentStroke = null;
      }
    }

    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
  }

  /* ---------------- 会议计时器 ---------------- */

  var timer = {
    mode: 'up',            // 'up' 正计时 | 'down' 倒计时
    running: false,
    baseMs: 0,             // 已累计 / 剩余毫秒
    startedAt: 0,
    overtime: false,
    beeped: false
  };
  var timerInterval = null;

  function timerState() {
    if (!timer.running) return timer.baseMs;
    var delta = Date.now() - timer.startedAt;
    return timer.mode === 'up' ? timer.baseMs + delta : timer.baseMs - delta;
  }

  function formatTimer(ms) {
    var total = Math.max(0, Math.floor(Math.abs(ms) / 1000));
    var sign = ms < 0 ? '-' : '';
    var m = Math.floor(total / 60);
    var s = total % 60;
    return sign + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function renderTimer() {
    var panel = document.getElementById('kppt-timer-panel');
    var display = document.getElementById('kppt-timer-display');
    var ms = timerState();
    if (timer.mode === 'down' && ms <= 0 && (timer.running || timer.overtime)) {
      display.textContent = '+' + formatTimer(Math.abs(ms));
      panel.classList.add('kppt-overtime');
      if (!timer.beeped) {
        timer.beeped = true;
        beep();
      }
    } else {
      display.textContent = formatTimer(ms);
      panel.classList.remove('kppt-overtime');
    }
  }

  function bindTimer() {
    var panel = document.getElementById('kppt-timer-panel');
    var toggleBtn = document.getElementById('kppt-timer-toggle');

    panel.querySelector('.kppt-timer-presets').addEventListener('click', function (event) {
      var btn = event.target.closest('[data-minutes]');
      if (!btn) return;
      ensureAudio();
      var minutes = parseInt(btn.getAttribute('data-minutes'), 10) || 0;
      timer.mode = 'down';
      timer.baseMs = minutes * 60 * 1000;
      timer.running = false;
      timer.overtime = false;
      timer.beeped = false;
      clearInterval(timerInterval);
      renderTimer();
    });

    toggleBtn.addEventListener('click', function () {
      ensureAudio();
      if (timer.running) {
        timer.baseMs = timerState();
        timer.running = false;
        clearInterval(timerInterval);
        toggleBtn.textContent = timer.mode === 'down' && timer.baseMs <= 0 ? '继续' : '继续';
      } else {
        timer.startedAt = Date.now();
        timer.running = true;
        timer.beeped = false;
        clearInterval(timerInterval);
        timerInterval = setInterval(renderTimer, 250);
        toggleBtn.textContent = '暂停';
      }
      renderTimer();
    });

    document.getElementById('kppt-timer-reset').addEventListener('click', function () {
      timer.mode = 'up';
      timer.baseMs = 0;
      timer.running = false;
      timer.overtime = false;
      timer.beeped = false;
      clearInterval(timerInterval);
      toggleBtn.textContent = '开始';
      renderTimer();
    });
  }

  function toggleTimerPanel() {
    var panel = document.getElementById('kppt-timer-panel');
    var open = panel.hidden;
    panel.hidden = !open;
    var trigger = toolbar.querySelector('[data-action="timer"]');
    if (trigger) trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) renderTimer();
  }

  var audioCtx = null;

  function ensureAudio() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = audioCtx || new Ctx();
      if (audioCtx.state === 'suspended' && audioCtx.resume) audioCtx.resume();
    } catch (e) { /* 忽略音频失败 */ }
  }

  function beep() {
    try {
      ensureAudio();
      if (!audioCtx) return;
      var count = 0;
      var id = setInterval(function () {
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.frequency.value = 880;
        osc.type = 'sine';
        gain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.2, audioCtx.currentTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.22);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.25);
        count += 1;
        if (count >= 3) clearInterval(id);
      }, 350);
    } catch (e) { /* 忽略音频失败 */ }
  }

  /* ---------------- 帮助 ---------------- */

  var helpModal = document.getElementById('kppt-help');
  var helpTrigger = null;

  function toggleHelp(open) {
    var trigger = toolbar.querySelector('[data-action="help"]');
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

  function bindHelp() {
    helpModal.addEventListener('click', function (event) {
      if (event.target === helpModal || event.target.closest('[data-action="close-help"]')) {
        toggleHelp(false);
      }
    });
  }

  /* ---------------- PDF 导出 ---------------- */

  var printMenu = document.getElementById('kppt-print-menu');

  function setPrintMenu(open) {
    printMenu.hidden = !open;
    var trigger = toolbar.querySelector('[data-action="print"]');
    if (trigger) trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      var firstItem = printMenu.querySelector('[role="menuitem"]');
      if (firstItem) firstItem.focus();
    } else if (trigger && printMenu.contains(document.activeElement)) {
      trigger.focus();
    }
  }

  function togglePrintMenu() {
    setPrintMenu(printMenu.hidden);
  }

  function startPdfExport(withNotes) {
    try {
      sessionStorage.setItem('kppt.autoPrint', '1');
      if (withNotes) sessionStorage.setItem('kppt.printNotes', '1');
    } catch (e) { /* 忽略 */ }

    var url = new URL(window.location.href);
    url.searchParams.set('print-pdf', '');
    if (withNotes) url.searchParams.set('showNotes', 'true');
    else url.searchParams.delete('showNotes');
    window.location.href = url.toString();
  }

  function setupPrint() {
    if (!printMode) return;

    var printStarted = false;
    function maybePrint() {
      if (printStarted) return;
      printStarted = true;
      setTimeout(function () {
        window.print();
      }, 1500);
    }

    if (autoPrint) {
      Reveal.addEventListener('pdf-ready', maybePrint);
      // 兜底：部分插件（如 KaTeX）异步加载较慢
      setTimeout(maybePrint, 6000);
    }
  }

  /* ---------------- 启动 ---------------- */

  var cfg = loadStoredConfig();

  getDeckMarkdown(function (markdown) {
    mountMarkdown(markdown);
    initDeck(cfg);
  });
})();
