/* ============================================================
 * KPPT 全局配置
 * ------------------------------------------------------------
 * 二次开发时优先修改本文件，所有页面会自动读取。
 * 也可以通过 HTML 中的 <script> 提前设置 window.KPPT_CONFIG
 * 覆盖这里定义的默认值。
 * ============================================================ */
(function (global) {
  'use strict';

  var defaults = {
    /** 项目版本号 */
    version: '1.3.1',

    /** 应用名称，会显示在标题和页脚中 */
    appName: 'KPPT',

    /** 默认读取的 Markdown 文稿（相对于项目根目录） */
    deckFile: 'slides.md',

    /** 默认主题 / 切换动画 */
    defaultTheme: 'white',
    defaultTransition: 'slide',

    /** 本地存储前缀；修改后旧草稿不会被读取 */
    storagePrefix: 'kppt',

    /** 播放器底部可选的保密 / 版权脚注；留空则不显示 */
    footerText: '',

    /** 功能开关 */
    features: {
      editorLink: true,
      overview: true,
      jump: true,
      search: true,
      pen: true,
      laser: true,
      clearInk: true,
      timer: true,
      theme: true,
      notes: true,
      pause: true,
      fullscreen: true,
      print: true,
      help: true,
      highlight: true,
      math: true,
      zoom: true
    }
  };

  var user = global.KPPT_CONFIG || {};
  var features = {};
  var key;
  for (key in defaults.features) {
    if (Object.prototype.hasOwnProperty.call(defaults.features, key)) {
      features[key] = (user.features && user.features[key] !== undefined)
        ? user.features[key]
        : defaults.features[key];
    }
  }

  global.KPPT_CONFIG = {
    version: user.version !== undefined ? user.version : defaults.version,
    appName: user.appName !== undefined ? user.appName : defaults.appName,
    deckFile: user.deckFile !== undefined ? user.deckFile : defaults.deckFile,
    defaultTheme: user.defaultTheme !== undefined ? user.defaultTheme : defaults.defaultTheme,
    defaultTransition: user.defaultTransition !== undefined ? user.defaultTransition : defaults.defaultTransition,
    storagePrefix: user.storagePrefix !== undefined ? user.storagePrefix : defaults.storagePrefix,
    footerText: user.footerText !== undefined ? user.footerText : defaults.footerText,
    features: features
  };
})(window);
