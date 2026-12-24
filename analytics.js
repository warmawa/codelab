/* ============================================================
 * 码上学 CodeLab · 匿名访问统计配置（默认关闭）
 * ------------------------------------------------------------
 * 一个都不填 = 不加载任何第三方脚本、不发任何统计请求。
 * 想开启时，任选下面一种，把对应的 ID 填进去，保存并刷新页面即可生效：
 *
 * ① Umami Cloud（推荐：隐私友好、界面简洁，免费额度 10 万事件/月）
 *    1. 打开 https://cloud.umami.is 注册并登录
 *    2. Add website：Name 随意，Domain 填 warmawa.github.io
 *    3. 复制 Website ID（形如 1f2e3d4c-5a6b-7c8d-9e0f-1a2b3c4d5e6f），填到 umamiId
 *
 * ② Microsoft Clarity（免费，带录屏与热力图，用微软账号登录即可）
 *    1. 打开 https://clarity.microsoft.com → Add new project
 *    2. 复制 Project ID（形如 abcdefghij），填到 clarityId
 *
 * ③ 百度统计（国内访问快，无需备案）
 *    1. 打开 https://tongji.baidu.com 添加网站，复制代码里 hm.js? 后面那串 ID
 *    2. 填到 baiduId
 *
 * 只会上报页面与操作事件（如进入某节课、运行代码、练习首次通过、生成海报），
 * 不采集代码内容、输入文本、账号或其他个人信息。学习进度始终只存在本机浏览器。
 * ============================================================ */
window.CX_ANALYTICS = {
  umamiId: '',    // 例：'a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d'
  umamiSrc: 'https://cloud.umami.is/script.js', // 自建 Umami 时改成自己的 script.js 地址
  clarityId: '',  // 例：'abcdefghij'
  baiduId: '',    // 例：'0123456789abcdef0123456789abcdef'
  debug: false    // true 时在控制台打印每条事件，并把最近 200 条存到 window.__cxEvents 方便自查
};

(function () {
  'use strict';
  var C = window.CX_ANALYTICS || {};
  var umamiId = String(C.umamiId || '').trim();
  var clarityId = String(C.clarityId || '').trim();
  var baiduId = String(C.baiduId || '').trim();
  var enabled = !!(umamiId || clarityId || baiduId);
  window.CX_ANALYTICS_ON = enabled;

  var pending = [];   // Umami 脚本加载完成前缓存的事件
  var debugLog = [];
  var umamiReady = false;

  function flat(props) {
    var out = {};
    if (!props) return out;
    for (var k in props) {
      if (Object.prototype.hasOwnProperty.call(props, k)) {
        var v = props[k];
        out[k] = (v === null || v === undefined) ? '' : String(v);
      }
    }
    return out;
  }

  function pairs(props) {
    return Object.keys(props).map(function (k) { return k + '=' + props[k]; }).join('&');
  }

  function sendUmami(name, props) {
    try {
      if (window.umami && typeof window.umami.track === 'function') {
        if (Object.keys(props).length) window.umami.track(name, props);
        else window.umami.track(name);
        return true;
      }
    } catch (e) { /* ignore */ }
    return false;
  }

  // 统一事件入口：window.cxTrack(name, { k: v })
  function track(name, props) {
    props = flat(props);
    if (C.debug) {
      debugLog.push({ t: Date.now(), name: name, props: props });
      if (debugLog.length > 200) debugLog.shift();
      try { console.log('[analytics]', name, props); } catch (e) { /* ignore */ }
    }
    if (!enabled) return;

    if (umamiId) {
      if ((umamiReady || window.umami) && sendUmami(name, props)) {
        // 已直接发出
      } else if (pending.length < 60) {
        pending.push([name, props]);
      }
    }
    if (clarityId) {
      try {
        if (typeof window.clarity === 'function') {
          var label = name + (Object.keys(props).length ? ':' + pairs(props) : '');
          window.clarity('event', label.slice(0, 120));
        }
      } catch (e) { /* ignore */ }
    }
    if (baiduId) {
      try {
        if (window._hmt && typeof window._hmt.push === 'function') {
          window._hmt.push(['_trackEvent', 'codelab', name, pairs(props).slice(0, 120)]);
        }
      } catch (e) { /* ignore */ }
    }
  }
  window.cxTrack = track;
  if (C.debug) window.__cxEvents = debugLog;

  // 浏览器「后退」命中缓存（bfcache）恢复页面时补记一次访问
  window.addEventListener('pageshow', function (ev) {
    if (ev.persisted) track('screen', { view: 'restore' });
  });

  if (!enabled) return;

  function injectScript(src, attrs, onload) {
    var s = document.createElement('script');
    s.async = true;
    s.src = src;
    if (onload) s.onload = onload;
    if (attrs) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) s.setAttribute(k, attrs[k]);
      }
    }
    (document.head || document.documentElement).appendChild(s);
  }

  // ① Umami
  if (umamiId) {
    injectScript(C.umamiSrc || 'https://cloud.umami.is/script.js', { 'data-website-id': umamiId, 'data-auto-track': 'true' }, function () {
      umamiReady = true;
      var q = pending.splice(0, pending.length);
      for (var i = 0; i < q.length; i++) {
        if (!sendUmami(q[i][0], q[i][1])) pending.push(q[i]);
      }
    });
  }

  // ② Microsoft Clarity：先放标准队列桩，再异步加载脚本
  if (clarityId) {
    window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    injectScript('https://www.clarity.ms/tag/' + encodeURIComponent(clarityId));
  }

  // ③ 百度统计
  if (baiduId) {
    window._hmt = window._hmt || [];
    injectScript('https://hm.baidu.com/hm.js?' + encodeURIComponent(baiduId));
  }
})();
