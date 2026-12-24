/* ============================================================
 * 码上学 · 隔离运行器（Web Worker）
 * 在独立线程中执行 Python / C / C++ / Java / JavaScript 代码：
 *   - 不接触页面 DOM 和 localStorage
 *   - 主线程负责超时终止（默认 8 秒，练习场可配置 5/8/10 秒）、手动停止
 *   - Python 可选真实 CPython（Pyodide）模式，默认使用扩展后的教学引擎
 *   - 统一输出长度限制与新手向错误解释
 * ============================================================ */
(function () {
  'use strict';

  const MAX_OUT = 30000;

  function jsFormat(v) {
    if (typeof v === 'string') return v;
    if (v === undefined) return 'undefined';
    if (v === null) return 'null';
    if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'bigint') return String(v);
    if (typeof v === 'function') return '[Function ' + (v.name || 'anonymous') + ']';
    if (v instanceof Error) return v.name + ': ' + v.message;
    try { return JSON.stringify(v); } catch (e) { return String(v); }
  }

  function jsHint(name, message) {
    const m = message || '';
    if (name === 'ReferenceError') {
      const mm = /^(.+?) is not defined/.exec(m);
      if (mm) {
        const id = mm[1];
        if (['window', 'document', 'alert', 'prompt', 'localStorage'].includes(id)) {
          return `这里是在隔离的 Web Worker 中运行，没有浏览器的 ${id}；可以用 console.log 输出结果，用 readLine() 读取标准输入。`;
        }
        return `变量或函数 “${id}” 还没有声明：检查拼写是否正确，或者先用 let / const / function 定义它。`;
      }
      return '引用了不存在的变量或函数：检查名字拼写，并确认它已经声明。';
    }
    if (name === 'SyntaxError') return '语法写错了：检查括号、引号是否成对，逗号是否遗漏，注意不要混入中文标点。';
    if (name === 'TypeError') {
      if (/Cannot read propert|of (undefined|null)|Cannot set propert/.test(m)) {
        return '你在 undefined 或 null 上读取/设置属性：先确认这个对象或数组真的存在，再访问它的属性或下标。';
      }
      if (/is not a function/.test(m)) return '这个值不是函数，不能加括号调用：检查函数名拼写，或确认它确实是一个函数。';
      if (/Assignment to constant/.test(m)) return 'const 声明的变量不能再重新赋值，需要修改的话请改用 let。';
      return '类型不匹配：检查参与运算的值是不是你期望的类型。';
    }
    if (name === 'RangeError') {
      if (/call stack/i.test(m)) return '递归太深或没有终止条件：检查递归函数里是否有结束递归的分支。';
      return '数值或数组长度超出了 JavaScript 允许的范围。';
    }
    return '';
  }

  function extractLine(stack) {
    if (!stack) return 0;
    const re = /<anonymous>:(\d+):(\d+)/g;
    let m, last = null;
    while ((m = re.exec(stack))) last = m;
    if (!last) return 0;
    // new Function 包装占 2 行，with 语句占 1 行
    const bodyLine = parseInt(last[1], 10) - 3;
    return bodyLine > 0 ? bodyLine : 0;
  }

  function runJavaScript(code, stdin, expr) {
    let out = '';
    const write = (...a) => {
      out += a.map(jsFormat).join(' ') + '\n';
      if (out.length > MAX_OUT) throw new Error('__OUTPUT_LIMIT__');
    };
    const fakeConsole = { log: write, info: write, warn: write, error: write, debug: write, table: write };

    const rawStdin = String(stdin || '').replace(/\r\n?/g, '\n');
    let lines = rawStdin === '' ? [] : rawStdin.split('\n');
    if (lines.length && lines[lines.length - 1] === '' && rawStdin.endsWith('\n')) lines.pop();
    let li = 0;
    const readLine = () => {
      if (li >= lines.length) throw new Error('标准输入已经读完，程序还在请求输入（请检查 readLine() 的调用次数，或在标准输入里补充内容）');
      return lines[li++];
    };

    const scope = {};
    scope.console = fakeConsole;
    scope.readLine = readLine;
    scope.input = readLine;
    // 屏蔽 Worker 全局能力，避免用户代码干扰运行器或访问网络
    ['self', 'globalThis', 'postMessage', 'importScripts', 'fetch', 'close', 'Worker', 'SharedWorker',
      'XMLHttpRequest', 'indexedDB', 'caches', 'navigator', 'location', 'setTimeout', 'setInterval',
      'clearTimeout', 'clearInterval', 'WebSocket', 'EventSource', 'window', 'document', 'alert'].forEach(k => { scope[k] = undefined; });

    let body = 'with (__scope) {\n' + code + '\n';
    if (expr) body += ';return (' + expr + ');\n';
    body += '}';

    let fn;
    try {
      fn = new Function('__scope', body);
    } catch (e) {
      const name = e && e.name ? e.name : 'SyntaxError';
      const msg = e && e.message ? e.message : String(e);
      return { output: out, error: name + ': ' + msg, hint: jsHint(name, msg), line: 0 };
    }
    try {
      const val = fn(scope);
      const res = { output: out, error: null, hint: '', line: 0 };
      if (expr) { res.value = jsFormat(val); res.hasValue = true; }
      return res;
    } catch (e) {
      if (e && e.message === '__OUTPUT_LIMIT__') {
        return {
          output: out.slice(0, MAX_OUT),
          error: '输出内容过多，程序已中止（超过 30000 个字符）',
          hint: '检查循环里是否在不停地打印，每次循环都应该向结束条件靠近。',
          line: 0
        };
      }
      const name = e && e.name ? e.name : 'Error';
      const msg = e && e.message ? e.message : String(e);
      const line = extractLine(e && e.stack);
      return { output: out.slice(0, MAX_OUT), error: name + ': ' + msg, hint: jsHint(name, msg), line };
    }
  }

  let pyodidePromise = null;
  let pyodideOut = '';
  const PY_VERSION = '0.26.4';
  // 主源：国内 npm 镜像（下载 wasm 最快）；备用源：jsDelivr 各节点与 unpkg
  const PY_PRIMARY = 'https://registry.npmmirror.com/pyodide/' + PY_VERSION + '/files/';
  const PY_MIRRORS = [
    'https://testingcf.jsdelivr.net/pyodide/v' + PY_VERSION + '/full/',
    'https://gcore.jsdelivr.net/pyodide/v' + PY_VERSION + '/full/',
    'https://fastly.jsdelivr.net/pyodide/v' + PY_VERSION + '/full/',
    'https://unpkg.com/pyodide@' + PY_VERSION + '/'
  ];
  function fetchWithTimeout(fetcher, url, ms) {
    return new Promise((resolve, reject) => {
      const ctrl = new AbortController();
      const tm = setTimeout(() => { try { ctrl.abort(); } catch (e) { /* ignore */ } }, ms);
      Promise.resolve().then(() => fetcher(url, { signal: ctrl.signal })).then(
        res => { clearTimeout(tm); resolve(res); },
        err => { clearTimeout(tm); reject(err); }
      );
    });
  }
  async function canReachMirror(base, ms) {
    try {
      const r = await fetchWithTimeout(self.fetch.bind(self), base + 'pyodide.js', ms);
      try { if (r.body && r.body.cancel) r.body.cancel(); } catch (e) { /* ignore */ }
      return !!(r && r.ok);
    } catch (e) { return false; }
  }
  // 多个镜像并行下载同一文件，谁先完整返回就用谁（避免单个节点慢或挂起拖满整个超时）
  function firstSuccess(promises) {
    return new Promise((resolve, reject) => {
      let left = promises.length;
      if (!left) { reject(new Error('没有可用的镜像')); return; }
      promises.forEach(p => Promise.resolve(p).then(
        val => resolve(val),
        () => { left--; if (left === 0) reject(new Error('所有备用镜像都下载失败')); }
      ));
    });
  }
  async function fetchFileFromMirrors(fetcher, file, timeoutMs) {
    const tasks = PY_MIRRORS.map(async base => {
      const ctrl = new AbortController();
      const tm = setTimeout(() => { try { ctrl.abort(); } catch (e) { /* ignore */ } }, timeoutMs);
      try {
        const r = await fetcher(base + file, { signal: ctrl.signal });
        if (!r || !r.ok) throw new Error('HTTP ' + (r && r.status));
        const buf = await r.arrayBuffer();
        if (!buf || !buf.byteLength) throw new Error('空文件');
        return buf;
      } finally { clearTimeout(tm); }
    });
    return await firstSuccess(tasks);
  }
  async function loadPyFromPrimaryHybrid() {
    const origFetch = self.fetch.bind(self);
    const primary = PY_PRIMARY;
    // 国内 npm 镜像速度很快，但 python_stdlib.zip 会被镜像站拦截（451）；这里只把该文件改由备用 CDN 并行竞速下载
    self.fetch = async function (u, o) {
      const raw = (u && (u.url || u.href)) || String(u);
      const url = String(raw);
      if (url.indexOf(primary) === 0) {
        const file = url.slice(primary.length).split('?')[0];
        if (file === 'python_stdlib.zip') {
          try {
            const buf = await fetchFileFromMirrors(origFetch, file, 45000);
            return new Response(buf, { status: 200, headers: { 'Content-Type': 'application/zip', 'Content-Length': String(buf.byteLength) } });
          } catch (e) { /* 继续尝试普通 fetch */ }
        }
        try { return await origFetch(u, o); }
        catch (e) {
          // 主源某个文件失败时，自动改用备用 CDN 的同名文件
          let last = e;
          for (const b of PY_MIRRORS) {
            try { return await origFetch(b + file, o); } catch (e2) { last = e2; }
          }
          throw last;
        }
      }
      return origFetch(u, o);
    };
    try {
      if (typeof self.loadPyodide !== 'function') self.importScripts(primary + 'pyodide.js');
      return await self.loadPyodide({ indexURL: primary });
    } finally {
      self.fetch = origFetch;
    }
  }
  async function loadPyFromMirror(base) {
    if (typeof self.loadPyodide !== 'function') self.importScripts(base + 'pyodide.js');
    return await self.loadPyodide({ indexURL: base });
  }
  function pyodideLoad() {
    if (pyodidePromise) return pyodidePromise;
    pyodidePromise = (async () => {
      let lastErr = null;
      // 1) 优先国内 npm 镜像 + 备用 CDN 补文件（通常 10~25 秒完成）
      try {
        if (await canReachMirror(PY_PRIMARY, 4500)) return await loadPyFromPrimaryHybrid();
      } catch (e) { lastErr = e; }
      // 2) 主源不可用时，逐个探测并切换备用 CDN
      for (const base of PY_MIRRORS) {
        try {
          if (!(await canReachMirror(base, 4500))) continue;
          return await loadPyFromMirror(base);
        } catch (e) { lastErr = e; }
      }
      throw lastErr || new Error('Pyodide 加载失败：所有镜像均不可用');
    })().catch(err => {
      // 失败后清空 Promise，用户再次点击运行时可以重新尝试，不会一直复用失败结果
      pyodidePromise = null;
      throw err;
    });
    return pyodidePromise;
  }
  async function runPyodide(code, stdin) {
    let py;
    try { py = await pyodideLoad(); }
    catch (e) {
      return { output: '', error: 'PYODIDE_LOAD_FAILED', hint: '真实 Python 环境（Pyodide）加载失败，请检查网络后重试，或切换回极速教学引擎。', line: 0 };
    }
    pyodideOut = '';
    py.setStdout({ batched: (s) => { if (pyodideOut.length < MAX_OUT) pyodideOut += s + '\n'; } });
    py.setStderr({ batched: (s) => { if (pyodideOut.length < MAX_OUT) pyodideOut += s + '\n'; } });
    const raw = String(stdin || '').replace(/\r\n?/g, '\n');
    let lines = raw === '' ? [] : raw.split('\n');
    if (lines.length && lines[lines.length - 1] === '' && raw.endsWith('\n')) lines.pop();
    let li = 0;
    try {
      py.setStdin({ stdin: () => (li < lines.length ? lines[li++] : '') });
      await py.runPythonAsync(code);
      const out = pyodideOut;
      return { output: out.length > MAX_OUT ? out.slice(0, MAX_OUT) + '\n…（输出内容过多，已截断）' : out, error: null, line: 0, __pyodide: true };
    } catch (e) {
      const rawMsg = (e && e.message) ? String(e.message) : String(e);
      const linesMsg = rawMsg.trim().split('\n');
      let short = linesMsg[linesMsg.length - 1] || rawMsg;
      let line = 0;
      const m = /File "<exec>", line (\d+)/.exec(rawMsg) || /line (\d+)/.exec(rawMsg);
      if (m) line = parseInt(m[1], 10);
      const detail = linesMsg.filter(l => /Error|Exception|File "<exec>"/.test(l)).slice(-3).join('\n');
      return { output: pyodideOut, error: (line ? `第 ${line} 行：` : '') + short, hint: detail || rawMsg, line: line || 0, __pyodide: true };
    }
  }

  async function runTask(d) {
    if (d.lang === 'python') {
      if (d.runtime === 'pyodide') return await runPyodide(d.code, d.stdin || '');
      return self.TinyRunner.runPythonLite(d.code, { stdin: d.stdin || '' });
    }
    if (d.lang === 'javascript') return runJavaScript(d.code, d.stdin || '', d.expr || null);
    return self.TinyRunner.runCLike(d.code, d.lang, { stdin: d.stdin || '' });
  }

  self.onmessage = async function (ev) {
    const d = ev.data || {};
    let res;
    try {
      res = (await runTask(d)) || {};
    } catch (e) {
      res = { output: '', error: '运行环境内部错误：' + ((e && e.message) || String(e)) };
    }
    const out = typeof res.output === 'string' ? res.output : '';
    let line = typeof res.line === 'number' ? res.line : 0;
    if (!line && res.error) {
      const m = /第\s*(\d+)\s*行/.exec(res.error);
      if (m) line = parseInt(m[1], 10);
    }
    self.postMessage({
      id: d.id,
      output: out.length > MAX_OUT ? out.slice(0, MAX_OUT) + '\n…（输出内容过多，已截断）' : out,
      error: res.error || null,
      hint: res.hint || '',
      line,
      value: res.value === undefined ? '' : res.value,
      hasValue: !!res.hasValue,
      pyodide: !!res.__pyodide
    });
  };
})();