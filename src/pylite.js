/* ============================================================
 * 码上学 · PyLite 轻量 Python 教学解释器
 * 支持教程所需的 Python 核心语法子集：
 * 变量、数字/字符串/列表/字典/布尔、f-string、运算符、
 * if/elif/else、for/while、break/continue、函数/默认参数/关键字参数/递归、
 * import math、常用内置函数与字符串/列表/字典方法
 * ============================================================ */
(function (global) {
  'use strict';

  class PyError extends Error {
    constructor(message, line) { super(message); this.name = 'PyError'; this.line = line || 0; }
  }
  const SIG_RETURN = 'return', SIG_BREAK = 'break', SIG_CONTINUE = 'continue';
  class Signal { constructor(type, value) { this.type = type; this.value = value; } }

  const isFloat = v => v instanceof Number;
  const un = v => (v instanceof Number ? v.valueOf() : v);
  const isNum = v => typeof v === 'number' || v instanceof Number;
  const mkFloat = x => new Number(x);

  class PyDict { constructor() { this.map = new Map(); } }
  class PyRange {
    constructor(start, stop, step) { this.start = start; this.stop = stop; this.step = step; }
    toArray() {
      const out = [];
      const { start, stop, step } = this;
      if (step === 0) throw new PyError('range() 的步长不能为 0', 0);
      if ((step > 0 && start >= stop) || (step < 0 && start <= stop)) return out;
      const count = Math.floor((stop - start - (step > 0 ? 1 : -1)) / step) + 1;
      if (count > 200000) throw new PyError('range() 生成的数字过多，已中止', 0);
      for (let i = 0, x = start; i < count; i++, x += step) out.push(x);
      return out;
    }
  }
  class PyType { constructor(name) { this.name = name; } }
  class PyFunc { constructor(name, params, body, closure, line) { this.name = name; this.params = params; this.body = body; this.closure = closure; this.line = line; } }
  class PyModule { constructor(name, attrs) { this.name = name; this.attrs = attrs; } }
  class PyBoundMethod { constructor(obj, name) { this.obj = obj; this.name = name; } }
  class PyClass {
    constructor(name, parent, methods, line) { this.name = name; this.parent = parent || null; this.methods = methods || new Map(); this.line = line || 0; }
    findMethod(name) {
      let c = this;
      while (c) { if (c.methods.has(name)) return c.methods.get(name); c = c.parent; }
      return null;
    }
    toString() { return `<class '${this.name}'>`; }
  }
  class PyInstance {
    constructor(cls) { this.cls = cls; this.dict = new Map(); }
    toString() { return `<${this.cls.name} object>`; }
  }
  class PySuper {
    constructor(cls, inst) { this.cls = cls; this.inst = inst; }
  }
  class PyExcClass { constructor(name, parent) { this.name = name; this.parent = parent || null; } }
  class PyRaised extends Error {
    constructor(etype, message, line) { super(message); this.name = 'PyRaised'; this.etype = etype; this.line = line || 0; }
  }
  class PyFile {
    constructor(rt, name, mode) {
      this.__file = true; this.rt = rt; this.name = name; this.mode = mode || 'r';
      this.data = rt.files.has(name) ? rt.files.get(name) : '';
      this.pos = 0; this.closed = false;
      if (this.mode === 'w') { this.data = ''; this.pos = 0; rt.files.set(name, ''); }
      if (this.mode === 'a') { this.pos = this.data.length; rt.files.set(name, this.data); }
      if (this.mode === 'r' && !rt.files.has(name)) throw new PyRaised('FileNotFoundError', `没有找到文件 “${name}”（当前运行环境是内存虚拟文件系统，需要先用 "w" 模式写入）`, 0);
    }
    flush() { if (this.mode !== 'r') this.rt.files.set(this.name, this.data); }
    close() { if (!this.closed) { this.flush(); this.closed = true; } }
  }
  const EXC_PARENTS = {
    ZeroDivisionError: 'ArithmeticError', OverflowError: 'ArithmeticError', ArithmeticError: 'Exception',
    IndexError: 'LookupError', KeyError: 'LookupError', LookupError: 'Exception',
    FileNotFoundError: 'OSError', OSError: 'Exception',
    ValueError: 'Exception', TypeError: 'Exception', NameError: 'Exception', AttributeError: 'Exception',
    RuntimeError: 'Exception', StopIteration: 'Exception', ImportError: 'Exception', Exception: null
  };
  const EXC_CLASSES = {};
  Object.keys(EXC_PARENTS).forEach(n => { EXC_CLASSES[n] = new PyExcClass(n, EXC_PARENTS[n]); });
  function excMatches(etype, target) {
    if (!target) return true;
    let cur = etype;
    for (let i = 0; i < 12 && cur; i++) {
      if (cur === target) return true;
      cur = EXC_PARENTS[cur] || null;
    }
    return false;
  }
  const RANDOM_MODULE = (function () {
    let seedState = null;
    const rnd = () => {
      if (seedState !== null) { seedState = (seedState * 1103515245 + 12345) & 0x7fffffff; return seedState / 0x80000000; }
      return Math.random();
    };
    const toInt = (v, line) => {
      if (!isNum(v)) throw new PyError('random 的参数必须是整数', line);
      return Math.trunc(un(v));
    };
    const wrap = (fn) => ({ __native: fn });
    return new PyModule('random', {
      random: wrap(() => mkFloat(rnd())),
      randint: wrap((args) => { const a = toInt(args[0]), b = toInt(args[1]); return a + Math.floor(rnd() * (b - a + 1)); }),
      randrange: wrap((args) => {
        let start = 0, stop, step = 1;
        if (args.length === 1) stop = toInt(args[0]);
        else if (args.length === 2) { start = toInt(args[0]); stop = toInt(args[1]); }
        else { start = toInt(args[0]); stop = toInt(args[1]); step = toInt(args[2]); }
        const count = Math.ceil((stop - start) / step);
        if (count <= 0) throw new PyError('randrange() 的范围为空', 0);
        return start + Math.floor(rnd() * count) * step;
      }),
      choice: wrap((args) => { const arr = resolveIterable(args[0], 0); if (!arr.length) throw new PyError('choice() 不能用于空列表', 0); return arr[Math.floor(rnd() * arr.length)]; }),
      shuffle: wrap((args) => {
        const arr = args[0];
        if (!Array.isArray(arr)) throw new PyError('shuffle() 的参数必须是列表', 0);
        for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
        return null;
      }),
      uniform: wrap((args) => { const a = un(args[0]), b = un(args[1]); return mkFloat(a + rnd() * (b - a)); }),
      seed: wrap((args) => { seedState = args.length ? (toInt(args[0]) >>> 0) : null; return null; })
    });
  })();

  const MATH_MODULE = new PyModule('math', {
    sqrt: { __modFn: 'sqrt' }, floor: { __modFn: 'floor' }, ceil: { __modFn: 'ceil' },
    pow: { __modFn: 'pow' }, fabs: { __modFn: 'fabs' }, sin: { __modFn: 'sin' }, cos: { __modFn: 'cos' },
    pi: mkFloat(Math.PI), e: mkFloat(Math.E)
  });

  /* ---------------- 词法分析（缩进感知） ---------------- */
  const MULTI_OPS = ['**=', '//=', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', '**', '//'];

  function tokenizeLine(s, line, toks) {
    let i = 0;
    const n = s.length;
    const readString = (quote, isF) => {
      i++; // skip quote
      let out = '';
      while (i < n) {
        const ch = s[i];
        if (ch === '\\') {
          const nx = s[i + 1];
          if (nx === 'n') out += '\n';
          else if (nx === 't') out += '\t';
          else if (nx === 'r') out += '\r';
          else if (nx === '\\') out += '\\';
          else if (nx === '"') out += '"';
          else if (nx === "'") out += "'";
          else out += (nx || '');
          i += 2; continue;
        }
        if (ch === quote) { i++; return out; }
        out += ch; i++;
      }
      throw new PyError('字符串缺少结束引号', line);
    };
    while (i < n) {
      const c = s[i];
      if (c === ' ' || c === '\t') { i++; continue; }
      if (c === '#') break;
      if ((c === 'f' || c === 'F') && (s[i + 1] === '"' || s[i + 1] === "'")) {
        i++;
        const val = readString(s[i], true);
        toks.push({ k: 'fstr', v: val, line });
        continue;
      }
      if (c === '"' || c === "'") {
        const val = readString(c, false);
        toks.push({ k: 'str', v: val, line });
        continue;
      }
      if ((c >= '0' && c <= '9') || (c === '.' && s[i + 1] >= '0' && s[i + 1] <= '9')) {
        let j = i, isF = false;
        while (j < n && s[j] >= '0' && s[j] <= '9') j++;
        if (s[j] === '.' && !(s[j + 1] === '.')) { isF = true; j++; while (j < n && s[j] >= '0' && s[j] <= '9') j++; }
        if (s[j] === 'e' || s[j] === 'E') {
          isF = true; j++;
          if (s[j] === '+' || s[j] === '-') j++;
          while (j < n && s[j] >= '0' && s[j] <= '9') j++;
        }
        const raw = s.slice(i, j);
        i = j;
        toks.push({ k: 'num', v: isF ? parseFloat(raw) : parseInt(raw, 10), float: isF, line });
        continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        let j = i;
        while (j < n && /[A-Za-z0-9_]/.test(s[j])) j++;
        toks.push({ k: 'id', v: s.slice(i, j), line });
        i = j;
        continue;
      }
      let matched = null;
      for (const op of MULTI_OPS) if (s.startsWith(op, i)) { matched = op; break; }
      if (matched) { toks.push({ k: 'op', v: matched, line }); i += matched.length; continue; }
      if ('+-*/%<>=()[]{},:.;'.includes(c)) { toks.push({ k: 'op', v: c, line }); i++; continue; }
      throw new PyError(`无法识别的字符 “${c}”`, line);
    }
  }

  function tokenizePython(src) {
    const lines = String(src).replace(/\r\n?/g, '\n').split('\n');
    const toks = [];
    const indentStack = [0];
    let lineNo = 0;
    for (const raw of lines) {
      lineNo++;
      const expanded = raw.replace(/\t/g, '    ');
      const trimmed = expanded.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const indent = expanded.length - expanded.replace(/^ +/, '').length;
      const cur = indentStack[indentStack.length - 1];
      if (indent > cur) {
        indentStack.push(indent);
        toks.push({ k: 'indent', line: lineNo });
      } else if (indent < cur) {
        while (indent < indentStack[indentStack.length - 1]) {
          indentStack.pop();
          toks.push({ k: 'dedent', line: lineNo });
        }
        if (indent !== indentStack[indentStack.length - 1]) {
          throw new PyError('缩进不一致：请检查每行开头的空格数量', lineNo);
        }
      }
      tokenizeLine(trimmed, lineNo, toks);
      toks.push({ k: 'nl', line: lineNo });
    }
    while (indentStack.length > 1) { indentStack.pop(); toks.push({ k: 'dedent', line: lineNo }); }
    toks.push({ k: 'eof', line: lineNo });
    return toks;
  }

  function tokenizeExpr(src, line) {
    const toks = [];
    tokenizeLine(src.trim(), line, toks);
    toks.push({ k: 'eof', line });
    return toks;
  }

  /* ---------------- 语法分析 ---------------- */
  const COMP_OPS = new Set(['==', '!=', '<', '>', '<=', '>=']);
  const UNSUPPORTED_HINTS = {
    lambda: '教学解释器暂不支持 lambda，请改用 def 定义一个小函数，例如 def add(a, b): return a + b。',
    global: '函数里需要修改外部数据时，可以把变量作为参数传入，并用 return 返回结果，代替 global。',
    nonlocal: '可以把变量作为参数传入并 return 结果，代替 nonlocal。',
    assert: '可以改用 if 判断来检查，例如 if x != 1: print("检查失败")。',
    del: '可以用列表的 remove() 删除元素，或者重新赋值 / 用切片生成新列表。',
    yield: '教学解释器暂不支持生成器 yield，可以先用列表保存所有结果再 return。',
    async: '暂不支持 async / await 异步语法，按普通顺序执行的代码来写即可。',
    await: '暂不支持 async / await 异步语法，按普通顺序执行的代码来写即可。'
  };

  class PyParser {
    constructor(toks) { this.t = toks; this.p = 0; }
    peek(o) { return this.t[this.p + (o || 0)] || this.t[this.t.length - 1]; }
    next() { return this.t[this.p++]; }
    at(v) { const t = this.t[this.p]; return t && t.k === 'op' && t.v === v; }
    atKw(v) { const t = this.t[this.p]; return t && t.k === 'id' && t.v === v; }
    tokText(t) {
      if (!t) return '结尾';
      if (t.k === 'nl') return '换行';
      if (t.k === 'eof') return '结尾';
      return t.v;
    }
    expect(v) {
      const t = this.t[this.p];
      if (!t || t.k !== 'op' || t.v !== v) throw new PyError(`语法错误：此处应为 “${v}”，但遇到了 “${this.tokText(t)}”`, t ? t.line : 0);
      this.p++;
      return t;
    }
    expectId() {
      const t = this.t[this.p];
      if (!t || t.k !== 'id') throw new PyError(`语法错误：此处应为标识符，但遇到了 “${t ? t.v : '结尾'}”`, t ? t.line : 0);
      this.p++;
      return t;
    }
    skipNewlines() { while (this.peek().k === 'nl') this.next(); }

    parseProgram() {
      const body = [];
      this.skipNewlines();
      while (this.peek().k !== 'eof') {
        body.push(this.parseStatement());
        this.skipNewlines();
      }
      return { type: 'module', body };
    }

    parseBlock() {
      // 冒号后：换行缩进块，或同一行简单语句
      if (this.peek().k !== 'nl') {
        const st = this.parseSimpleStatement();
        if (this.peek().k === 'nl') this.next();
        return [st];
      }
      this.skipNewlines();
      if (this.peek().k !== 'indent') {
        const t = this.peek();
        throw new PyError('缩进错误：冒号后的代码块需要缩进 4 个空格', t.line);
      }
      this.next();
      const body = [];
      while (this.peek().k !== 'dedent' && this.peek().k !== 'eof') {
        body.push(this.parseStatement());
        this.skipNewlines();
      }
      if (this.peek().k === 'dedent') this.next();
      return body;
    }

    parseStatement() {
      const t = this.peek();
      if (t.k === 'id') {
        if (t.v === 'if') return this.parseIf();
        if (t.v === 'while') return this.parseWhile();
        if (t.v === 'for') return this.parseFor();
        if (t.v === 'def') return this.parseDef();
        if (t.v === 'return') {
          this.next();
          let value = null;
          if (this.peek().k !== 'nl' && this.peek().k !== 'dedent' && this.peek().k !== 'eof') value = this.parseExpr();
          if (this.peek().k === 'nl') this.next();
          return { type: 'return', value, line: t.line };
        }
        if (t.v === 'break') { this.next(); if (this.peek().k === 'nl') this.next(); return { type: 'break', line: t.line }; }
        if (t.v === 'continue') { this.next(); if (this.peek().k === 'nl') this.next(); return { type: 'continue', line: t.line }; }
        if (t.v === 'pass') { this.next(); if (this.peek().k === 'nl') this.next(); return { type: 'pass', line: t.line }; }
        if (t.v === 'import') return this.parseImport();
        if (t.v === 'from') return this.parseFromImport();
        if (t.v === 'class') return this.parseClass();
        if (t.v === 'try') return this.parseTry();
        if (t.v === 'with') return this.parseWith();
        if (t.v === 'raise') {
          this.next();
          let exc = null;
          if (this.peek().k !== 'nl' && this.peek().k !== 'dedent' && this.peek().k !== 'eof') exc = this.parseExpr();
          this.finishLine();
          return { type: 'raise', exc, line: t.line };
        }
        if (UNSUPPORTED_HINTS[t.v]) {
          throw new PyError(UNSUPPORTED_HINTS[t.v], t.line);
        }
      }
      return this.parseSimpleStatement();
    }

    finishLine() {
      const t = this.peek();
      if (t.k === 'nl') { this.next(); return; }
      if (t.k === 'eof' || t.k === 'dedent') return;
      throw new PyError(`语法错误：意外的内容 “${t.v}”`, t.line);
    }

    parseIf() {
      const t = this.next(); // if / elif
      const cond = this.parseExpr();
      this.expect(':');
      const body = this.parseBlock();
      let orelse = null;
      if (this.atKw('elif')) {
        orelse = [this.parseIf()];
      } else if (this.atKw('else')) {
        this.next();
        this.expect(':');
        orelse = this.parseBlock();
      }
      return { type: 'if', cond, body, orelse, line: t.line };
    }

    parseWhile() {
      const t = this.next();
      const cond = this.parseExpr();
      this.expect(':');
      const body = this.parseBlock();
      return { type: 'while', cond, body, line: t.line };
    }

    parseFor() {
      const t = this.next();
      const targets = [this.expectId().v];
      while (this.at(',')) {
        this.next();
        if (this.atKw('in')) break;
        targets.push(this.expectId().v);
      }
      if (!this.atKw('in')) throw new PyError('语法错误：for 语句缺少 in', t.line);
      this.next();
      const iter = this.parseExpr();
      this.expect(':');
      const body = this.parseBlock();
      return { type: 'for', targets, iter, body, line: t.line };
    }

    parseDef() {
      const t = this.next();
      const name = this.expectId().v;
      this.expect('(');
      const params = [];
      if (!this.at(')')) {
        while (true) {
          const pn = this.expectId();
          let def = null;
          if (this.at('=')) { this.next(); def = this.parseExpr(); }
          params.push({ name: pn.v, def });
          if (this.at(',')) { this.next(); if (this.at(')')) break; continue; }
          break;
        }
      }
      this.expect(')');
      this.expect(':');
      const body = this.parseBlock();
      return { type: 'def', name, params, body, line: t.line };
    }

    parseImport() {
      const t = this.next();
      const names = [];
      while (true) {
        const name = this.expectId().v;
        let alias = null;
        if (this.atKw('as')) { this.next(); alias = this.expectId().v; }
        names.push({ name, alias });
        if (this.at(',')) { this.next(); continue; }
        break;
      }
      this.finishLine();
      return { type: 'import', names, line: t.line };
    }

    parseFromImport() {
      const t = this.next();
      const module = this.expectId().v;
      if (!this.atKw('import')) throw new PyError('语法错误：from 后面缺少 import', t.line);
      this.next();
      const names = [];
      while (true) {
        const name = this.expectId().v;
        let alias = null;
        if (this.atKw('as')) { this.next(); alias = this.expectId().v; }
        names.push({ name, alias });
        if (this.at(',')) { this.next(); continue; }
        break;
      }
      this.finishLine();
      return { type: 'fromimport', module, names, line: t.line };
    }

    parseClass() {
      const t = this.next();
      const name = this.expectId().v;
      let parent = null;
      if (this.at('(')) {
        this.next();
        if (!this.at(')')) parent = this.expectId().v;
        this.expect(')');
      }
      this.expect(':');
      const body = this.parseBlock();
      return { type: 'class', name, parent, body, line: t.line };
    }

    parseTry() {
      const t = this.next();
      this.expect(':');
      const body = this.parseBlock();
      const handlers = [];
      let orelse = null, finalbody = null;
      while (this.atKw('except')) {
        const et = this.next();
        let names = null, varName = null;
        if (this.peek().k !== ':' && !this.atKw('as')) {
          if (this.at('(')) {
            this.next(); names = [];
            while (!this.at(')')) { names.push(this.expectId().v); if (this.at(',')) this.next(); else break; }
            this.expect(')');
          } else names = [this.expectId().v];
        }
        if (this.atKw('as')) { this.next(); varName = this.expectId().v; }
        this.expect(':');
        const hbody = this.parseBlock();
        handlers.push({ names, varName, body: hbody, line: et.line });
      }
      if (this.atKw('else')) { this.next(); this.expect(':'); orelse = this.parseBlock(); }
      if (this.atKw('finally')) { this.next(); this.expect(':'); finalbody = this.parseBlock(); }
      if (!handlers.length && !finalbody) throw new PyError('try 语句至少需要 except 或 finally', t.line);
      return { type: 'try', body, handlers, orelse, finalbody, line: t.line };
    }

    parseWith() {
      const t = this.next();
      const item = this.parseExpr();
      let varName = null;
      if (this.atKw('as')) { this.next(); varName = this.expectId().v; }
      this.expect(':');
      const body = this.parseBlock();
      return { type: 'with', item, varName, body, line: t.line };
    }

    parseSimpleStatement() {
      const t = this.peek();
      // 元组目标赋值：a, b = ...
      const targets = [this.parseExpr()];
      let isTuple = false;
      while (this.at(',')) {
        isTuple = true;
        this.next();
        if (this.at('=') || this.peek().k === 'nl') break;
        targets.push(this.parseExpr());
      }
      const opTok = this.peek();
      if (isTuple || (opTok.k === 'op' && ['=', '+=', '-=', '*=', '/=', '%=', '//=', '**='].includes(opTok.v))) {
        if (!opTok || opTok.k !== 'op' || !['=', '+=', '-=', '*=', '/=', '%=', '//=', '**='].includes(opTok.v)) {
          throw new PyError('语法错误：此处应为赋值符号 “=”', opTok ? opTok.line : t.line);
        }
        this.next();
        const value = this.parseTupleValue();
        this.finishLine();
        if (isTuple) return { type: 'multiassign', targets, value, line: t.line };
        return { type: 'assign', op: opTok.v, target: targets[0], value, line: t.line };
      }
      this.finishLine();
      return { type: 'exprstmt', expr: targets[0], line: t.line };
    }

    /* -------- 表达式 -------- */
    parseTupleValue() {
      const first = this.parseExpr();
      if (!this.at(',')) return first;
      const items = [first];
      while (this.at(',')) {
        this.next();
        const t = this.peek();
        if (t.k === 'nl' || t.k === 'eof' || t.k === 'dedent' || (t.k === 'op' && t.v === '=')) break;
        items.push(this.parseExpr());
      }
      return { type: 'list', items, line: first.line };
    }

    parseExpr() { return this.parseConditional(); }

    parseConditional() {
      const body = this.parseOr();
      if (this.atKw('if')) {
        this.next();
        const test = this.parseOr();
        if (!this.atKw('else')) throw new PyError('语法错误：条件表达式缺少 else', this.peek().line);
        this.next();
        const orelse = this.parseConditional();
        return { type: 'ifexpr', body, test, orelse, line: body.line };
      }
      return body;
    }

    parseOr() {
      let left = this.parseAnd();
      if (this.atKw('or')) {
        const values = [left];
        while (this.atKw('or')) { this.next(); values.push(this.parseAnd()); }
        return { type: 'boolop', op: 'or', values, line: left.line };
      }
      return left;
    }

    parseAnd() {
      let left = this.parseNot();
      if (this.atKw('and')) {
        const values = [left];
        while (this.atKw('and')) { this.next(); values.push(this.parseNot()); }
        return { type: 'boolop', op: 'and', values, line: left.line };
      }
      return left;
    }

    parseNot() {
      if (this.atKw('not')) {
        const t = this.next();
        return { type: 'not', expr: this.parseNot(), line: t.line };
      }
      return this.parseComparison();
    }

    parseComparison() {
      const left = this.parseArith();
      const ops = [];
      const comps = [];
      while (true) {
        const t = this.peek();
        let op = null;
        if (t.k === 'op' && COMP_OPS.has(t.v)) { op = t.v; this.next(); }
        else if (t.k === 'id' && t.v === 'in') { op = 'in'; this.next(); }
        else if (t.k === 'id' && t.v === 'not' && this.peek(1).k === 'id' && this.peek(1).v === 'in') { op = 'not in'; this.next(); this.next(); }
        else if (t.k === 'id' && t.v === 'is') { op = 'is'; this.next(); if (this.atKw('not')) { op = 'is not'; this.next(); } }
        else break;
        ops.push(op);
        comps.push(this.parseArith());
      }
      if (!ops.length) return left;
      return { type: 'compare', left, ops, comps, line: left.line };
    }

    parseArith() {
      let left = this.parseTerm();
      while (this.at('+') || this.at('-')) {
        const op = this.next().v;
        const right = this.parseTerm();
        left = { type: 'binop', op, left, right, line: left.line };
      }
      return left;
    }

    parseTerm() {
      let left = this.parseFactor();
      while (this.at('*') || this.at('/') || this.at('//') || this.at('%')) {
        const op = this.next().v;
        const right = this.parseFactor();
        left = { type: 'binop', op, left, right, line: left.line };
      }
      return left;
    }

    parseFactor() {
      if (this.at('-') || this.at('+')) {
        const t = this.next();
        return { type: 'unary', op: t.v, expr: this.parseFactor(), line: t.line };
      }
      return this.parsePower();
    }

    parsePower() {
      const base = this.parsePostfix();
      if (this.at('**')) {
        const t = this.next();
        const exp = this.parseFactor();
        return { type: 'binop', op: '**', left: base, right: exp, line: t.line };
      }
      return base;
    }

    parseArgs() {
      this.expect('(');
      const args = [];
      const kwargs = [];
      if (!this.at(')')) {
        while (true) {
          const t = this.peek();
          if (t.k === 'id' && this.peek(1).k === 'op' && this.peek(1).v === '=') {
            this.next(); this.next();
            kwargs.push({ name: t.v, expr: this.parseExpr() });
          } else {
            args.push(this.parseExpr());
          }
          if (this.at(',')) { this.next(); if (this.at(')')) break; continue; }
          break;
        }
      }
      this.expect(')');
      return { args, kwargs };
    }

    parsePostfix() {
      let node = this.parsePrimary();
      while (true) {
        if (this.at('(')) {
          const { args, kwargs } = this.parseArgs();
          node = { type: 'call', func: node, args, kwargs, line: node.line };
        } else if (this.at('[')) {
          const t = this.next();
          let start = null, stop = null, isSlice = false;
          if (this.at(':')) {
            isSlice = true;
          } else if (!this.at(']')) {
            start = this.parseExpr();
          }
          if (this.at(':')) {
            isSlice = true;
            this.next();
            if (!this.at(']') && !this.at(':')) stop = this.parseExpr();
            if (this.at(':')) { // 忽略步长，简单跳过
              this.next();
              if (!this.at(']')) this.parseExpr();
            }
          }
          this.expect(']');
          node = isSlice
            ? { type: 'slice', obj: node, start, stop, line: t.line }
            : { type: 'subscript', obj: node, index: start, line: t.line };
        } else if (this.at('.')) {
          this.next();
          const prop = this.expectId();
          node = { type: 'attr', obj: node, name: prop.v, line: prop.line };
        } else break;
      }
      return node;
    }

    parseFStringContent(tok) {
      const s = tok.v;
      const parts = [];
      let buf = '', i = 0;
      while (i < s.length) {
        const ch = s[i];
        if (ch === '{') {
          if (s[i + 1] === '{') { buf += '{'; i += 2; continue; }
          if (buf) { parts.push({ str: buf }); buf = ''; }
          let j = i + 1, depth = 1, quote = null;
          while (j < s.length && depth > 0) {
            const cj = s[j];
            if (quote) { if (cj === '\\') { j += 2; continue; } if (cj === quote) quote = null; }
            else if (cj === '"' || cj === "'") quote = cj;
            else if (cj === '{') depth++;
            else if (cj === '}') { depth--; if (depth === 0) break; }
            j++;
          }
          if (depth !== 0) throw new PyError('f-string 中的花括号没有正确闭合', tok.line);
          let inner = s.slice(i + 1, j).trim();
          let spec = null;
          const colonIdx = inner.indexOf(':');
          if (colonIdx >= 0) { spec = inner.slice(colonIdx + 1).trim(); inner = inner.slice(0, colonIdx).trim(); }
          if (!inner) throw new PyError('f-string 的花括号内不能为空', tok.line);
          const sub = new PyParser(tokenizeExpr(inner, tok.line));
          const exprNode = sub.parseExpr();
          if (sub.peek().k !== 'eof') throw new PyError('f-string 表达式语法错误', tok.line);
          parts.push({ expr: exprNode, spec });
          i = j + 1;
        } else if (ch === '}') {
          if (s[i + 1] === '}') { buf += '}'; i += 2; continue; }
          buf += ch; i++;
        } else { buf += ch; i++; }
      }
      if (buf) parts.push({ str: buf });
      return { type: 'fstr', parts, line: tok.line };
    }

    parsePrimary() {
      const tok = this.next();
      if (tok.k === 'num') return { type: 'lit', value: tok.float ? mkFloat(tok.v) : tok.v, line: tok.line };
      if (tok.k === 'str') return { type: 'lit', value: tok.v, line: tok.line };
      if (tok.k === 'fstr') return this.parseFStringContent(tok);
      if (tok.k === 'id') {
        if (tok.v === 'True') return { type: 'lit', value: true, line: tok.line };
        if (tok.v === 'False') return { type: 'lit', value: false, line: tok.line };
        if (tok.v === 'None') return { type: 'lit', value: null, line: tok.line };
        if (UNSUPPORTED_HINTS[tok.v]) throw new PyError(UNSUPPORTED_HINTS[tok.v], tok.line);
        return { type: 'name', name: tok.v, line: tok.line };
      }
      if (tok.k === 'op' && tok.v === '(') {
        if (this.at(')')) { this.next(); return { type: 'list', items: [], line: tok.line }; }
        const e = this.parseExpr();
        if (this.at(',')) {
          const items = [e];
          while (this.at(',')) { this.next(); if (this.at(')')) break; items.push(this.parseExpr()); }
          this.expect(')');
          return { type: 'list', items, line: tok.line };
        }
        this.expect(')');
        return e;
      }
      if (tok.k === 'op' && tok.v === '[') {
        const items = [];
        while (!this.at(']')) {
          items.push(this.parseExpr());
          if (this.at(',')) { this.next(); if (this.at(']')) break; continue; }
          break;
        }
        this.expect(']');
        return { type: 'list', items, line: tok.line };
      }
      if (tok.k === 'op' && tok.v === '{') {
        const pairs = [];
        while (!this.at('}')) {
          const key = this.parseExpr();
          this.expect(':');
          const val = this.parseExpr();
          pairs.push({ key, val });
          if (this.at(',')) { this.next(); if (this.at('}')) break; continue; }
          break;
        }
        this.expect('}');
        return { type: 'dict', pairs, line: tok.line };
      }
      throw new PyError(`语法错误：无法理解的符号 “${tok.v}”`, tok.line);
    }
  }

  /* ---------------- 求值 ---------------- */
  class PyEnv {
    constructor(parent, isFuncScope) {
      this.parent = parent || null;
      this.vars = new Map();
      this.isFuncScope = !!isFuncScope;
    }
    lookup(name) {
      let e = this;
      while (e) { if (e.vars.has(name)) return e; e = e.parent; }
      return null;
    }
    get(name, line) {
      const e = this.lookup(name);
      if (!e) {
        if (BUILTINS[name]) return BUILTINS[name];
        throw new PyError(`使用了未定义的变量 “${name}”`, line);
      }
      return e.vars.get(name);
    }
    assign(name, value) {
      let e = this;
      while (e) {
        if (e.vars.has(name)) { e.vars.set(name, value); return; }
        if (e.isFuncScope) break;
        e = e.parent;
      }
      this.vars.set(name, value);
    }
    define(name, value) { this.vars.set(name, value); }
  }

  function pyTruthy(v) {
    if (v === null || v === undefined || v === false) return false;
    if (v === true) return true;
    if (isNum(v)) return un(v) !== 0;
    if (typeof v === 'string') return v.length > 0;
    if (Array.isArray(v)) return v.length > 0;
    if (v instanceof PyDict) return v.map.size > 0;
    if (v instanceof PyRange) return v.toArray().length > 0;
    return true;
  }

  function formatFloat(x) {
    if (!isFinite(x)) return String(x);
    if (Number.isInteger(x)) return x.toFixed(1);
    return String(x);
  }

  function typeName(v) {
    if (v === null || v === undefined) return 'NoneType';
    if (typeof v === 'boolean') return 'bool';
    if (v instanceof Number) return 'float';
    if (typeof v === 'number') return 'int';
    if (typeof v === 'string') return 'str';
    if (Array.isArray(v)) return 'list';
    if (v instanceof PyDict) return 'dict';
    if (v instanceof PyRange) return 'range';
    if (v instanceof PyFunc) return 'function';
    if (v instanceof PyModule) return 'module';
    if (v instanceof PyType) return 'type';
    if (v instanceof PyInstance) return v.cls.name;
    if (v instanceof PyClass) return 'type';
    if (v && v.__pyExc) return v.etype;
    return 'object';
  }

  function formatRepr(v) {
    if (v === null || v === undefined) return 'None';
    if (typeof v === 'boolean') return v ? 'True' : 'False';
    if (v instanceof Number) return formatFloat(v.valueOf());
    if (typeof v === 'number') return String(v);
    if (typeof v === 'string') return "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'";
    if (Array.isArray(v)) return '[' + v.map(formatRepr).join(', ') + ']';
    if (v instanceof PyDict) return '{' + Array.from(v.map.entries()).map(([k, val]) => formatRepr(k) + ': ' + formatRepr(val)).join(', ') + '}';
    if (v instanceof PyType) return `<class '${v.name}'>`;
    if (v instanceof PyRange) return `range(${v.start}, ${v.stop}${v.step !== 1 ? ', ' + v.step : ''})`;
    if (v && v.__pyExc) return `${v.etype}(${formatRepr(v.message)})`;
    if (v instanceof PyClass) return `<class '${v.name}'>`;
    if (v instanceof PyInstance) return `<${v.cls.name} object>`;
    return String(v);
  }

  function formatStr(v) {
    if (typeof v === 'string') return v;
    if (v && v.__pyExc) return v.message ? v.message : v.etype;
    return formatRepr(v);
  }

  function resolveIterable(v, line) {
    if (Array.isArray(v)) return v.slice();
    if (typeof v === 'string') return Array.from(v);
    if (v instanceof PyRange) return v.toArray();
    if (v instanceof PyDict) return Array.from(v.map.keys());
    if (v instanceof PyFile) {
      if (v.closed) throw new PyError('这个文件已经关闭，不能继续读取', line);
      const rest = v.data.slice(v.pos);
      v.pos = v.data.length;
      return rest.match(/[^\n]*\n|[^\n]+$/g) || [];
    }
    throw new PyError('该对象不可遍历（不支持用于 for 循环）', line);
  }

  function pyEq(a, b) {
    if (isNum(a) && isNum(b)) return un(a) === un(b);
    if (typeof a === 'string' && typeof b === 'string') return a === b;
    if (typeof a === 'boolean' && typeof b === 'boolean') return a === b;
    if (a === null || b === null) return a === b;
    if (Array.isArray(a) && Array.isArray(b)) {
      return a.length === b.length && a.every((x, i) => pyEq(x, b[i]));
    }
    if (a instanceof PyDict && b instanceof PyDict) {
      if (a.map.size !== b.map.size) return false;
      for (const [k, v] of a.map) { if (!b.map.has(k) || !pyEq(v, b.map.get(k))) return false; }
      return true;
    }
    return a === b;
  }

  function applyBinOp(op, a, b, line) {
    switch (op) {
      case '+':
        if (typeof a === 'string' && typeof b === 'string') return a + b;
        if (Array.isArray(a) && Array.isArray(b)) return a.concat(b);
        if (isNum(a) && isNum(b)) {
          const r = un(a) + un(b);
          return (isFloat(a) || isFloat(b)) ? mkFloat(r) : r;
        }
        throw new PyError(`不支持的类型相加：${typeName(a)} + ${typeName(b)}`, line);
      case '-': case '*': {
        if (op === '*' && typeof a === 'string' && isNum(b)) {
          return a.repeat(Math.max(0, Math.trunc(un(b))));
        }
        if (op === '*' && isNum(a) && typeof b === 'string') {
          return b.repeat(Math.max(0, Math.trunc(un(a))));
        }
        if (!isNum(a) || !isNum(b)) throw new PyError(`不支持的类型运算：${typeName(a)} ${op} ${typeName(b)}`, line);
        const r = op === '-' ? un(a) - un(b) : un(a) * un(b);
        return (isFloat(a) || isFloat(b)) ? mkFloat(r) : r;
      }
      case '/': {
        if (un(b) === 0) throw new PyError('除数不能为 0', line);
        return mkFloat(un(a) / un(b));
      }
      case '//': {
        if (un(b) === 0) throw new PyError('除数不能为 0', line);
        const r = Math.floor(un(a) / un(b));
        return (isFloat(a) || isFloat(b)) ? mkFloat(r) : r;
      }
      case '%': {
        if (un(b) === 0) throw new PyError('除数不能为 0', line);
        const x = un(a), y = un(b);
        const r = x - Math.floor(x / y) * y;
        return (isFloat(a) || isFloat(b)) ? mkFloat(r) : r;
      }
      case '**': {
        const r = Math.pow(un(a), un(b));
        if (isFloat(a) || isFloat(b) || un(b) < 0 || !Number.isFinite(r)) return mkFloat(r);
        return r;
      }
      default: throw new PyError(`不支持的运算符 “${op}”`, line);
    }
  }

  function compareValues(op, a, b, line) {
    if (op === 'in' || op === 'not in') {
      let res;
      if (typeof b === 'string') {
        if (typeof a !== 'string') throw new PyError("'in <string>' 需要左侧是字符串", line);
        res = b.includes(a);
      } else if (Array.isArray(b)) res = b.some(x => pyEq(x, a));
      else if (b instanceof PyDict) res = b.map.has(a);
      else if (b instanceof PyRange) res = b.toArray().some(x => pyEq(x, a));
      else throw new PyError(`类型 ${typeName(b)} 不支持 in 运算`, line);
      return op === 'in' ? res : !res;
    }
    if (op === 'is' || op === 'is not') {
      const res = (a === null && b === null) || (typeof a === 'boolean' && typeof b === 'boolean' && a === b);
      return op === 'is' ? res : !res;
    }
    if (op === '==') return pyEq(a, b);
    if (op === '!=') return !pyEq(a, b);
    let x, y;
    if (isNum(a) && isNum(b)) { x = un(a); y = un(b); }
    else if (typeof a === 'string' && typeof b === 'string') { x = a; y = b; }
    else throw new PyError(`无法比较 ${typeName(a)} 和 ${typeName(b)}`, line);
    switch (op) {
      case '<': return x < y;
      case '>': return x > y;
      case '<=': return x <= y;
      case '>=': return x >= y;
    }
    return false;
  }

  /* ---------------- 内置函数 ---------------- */
  function outWrite(rt, s) {
    rt.out += s;
    if (rt.out.length > rt.MAX_OUT) {
      rt.out = rt.out.slice(0, rt.MAX_OUT) + '\n…（输出内容过多，已截断）';
      throw new PyError('输出内容过多，程序已中止', 0);
    }
  }

  function callBuiltin(name, args, kwargs, rt, line) {
    switch (name) {
      case 'print': {
        let sep = ' ', end = '\n';
        kwargs.forEach(k => { if (k.name === 'sep') sep = formatStr(k.value); if (k.name === 'end') end = formatStr(k.value); });
        const fmtArg = (a) => {
          if (a instanceof PyInstance) {
            let c = a.cls, fn = null;
            while (c) { if (c.methods.has('__str__')) { fn = c.methods.get('__str__'); break; } c = c.parent; }
            if (fn) return formatStr(callUserFunc(fn, [a], [], rt, line));
          }
          return formatStr(a);
        };
        outWrite(rt, args.map(fmtArg).join(sep) + end);
        return null;
      }
      case 'len': {
        const v = args[0];
        if (typeof v === 'string' || Array.isArray(v)) return v.length;
        if (v instanceof PyDict) return v.map.size;
        if (v instanceof PyRange) return v.toArray().length;
        throw new PyError('len() 不支持该类型', line);
      }
      case 'range': {
        const nums = args.map(a => { if (!isNum(a) || isFloat(a)) throw new PyError('range() 的参数必须是整数', line); return un(a); });
        if (nums.length === 1) return new PyRange(0, nums[0], 1);
        if (nums.length === 2) return new PyRange(nums[0], nums[1], 1);
        if (nums.length === 3) return new PyRange(nums[0], nums[1], nums[2]);
        throw new PyError('range() 需要 1 到 3 个参数', line);
      }
      case 'type': return new PyType(typeName(args[0]));
      case 'int': {
        const v = args[0];
        if (typeof v === 'string') {
          const n = parseInt(v.trim(), 10);
          if (isNaN(n)) throw new PyError(`int() 无法把 ${formatRepr(v)} 转换成整数`, line);
          return n;
        }
        if (typeof v === 'boolean') return v ? 1 : 0;
        if (isNum(v)) return Math.trunc(un(v));
        throw new PyError('int() 不支持该类型', line);
      }
      case 'float': {
        const v = args[0];
        if (typeof v === 'string') {
          const n = parseFloat(v.trim());
          if (isNaN(n)) throw new PyError(`float() 无法把 ${formatRepr(v)} 转换成小数`, line);
          return mkFloat(n);
        }
        if (typeof v === 'boolean') return mkFloat(v ? 1 : 0);
        if (isNum(v)) return mkFloat(un(v));
        throw new PyError('float() 不支持该类型', line);
      }
      case 'str': return args.length ? formatStr(args[0]) : '';
      case 'bool': return pyTruthy(args[0]);
      case 'list': return args.length ? resolveIterable(args[0], line) : [];
      case 'max': case 'min': {
        let items = args.length === 1 ? resolveIterable(args[0], line) : args.slice();
        if (!items.length) throw new PyError(`${name}() 的参数不能为空`, line);
        let best = items[0];
        for (let i = 1; i < items.length; i++) {
          const cmp = compareValues(name === 'max' ? '>' : '<', items[i], best, line);
          if (cmp) best = items[i];
        }
        return best;
      }
      case 'sum': {
        const items = resolveIterable(args[0], line);
        let total = args.length > 1 ? args[1] : 0;
        for (const x of items) total = applyBinOp('+', total, x, line);
        return total;
      }
      case 'abs': {
        const v = args[0];
        if (!isNum(v)) throw new PyError('abs() 的参数必须是数字', line);
        const r = Math.abs(un(v));
        return isFloat(v) ? mkFloat(r) : r;
      }
      case 'round': {
        const v = un(args[0]);
        if (args.length === 1) return Math.round(v);
        const nd = Math.trunc(un(args[1]));
        return mkFloat(Number(v.toFixed(nd)));
      }
      case 'divmod': {
        const a = un(args[0]), b = un(args[1]);
        if (b === 0) throw new PyError('除数不能为 0', line);
        return [Math.floor(a / b), a - Math.floor(a / b) * b];
      }
      case 'input': {
        const prompt = args.length ? formatStr(args[0]) : '';
        if (prompt) outWrite(rt, prompt);
        if (!rt.stdinLines || rt.stdinPos >= rt.stdinLines.length) {
          throw new PyError('程序想用 input() 读取输入，但没有可用的标准输入：请在「自由练习场」下方的标准输入框里填写内容（每行一组输入），或在「动手练习」中按题目要求编写。', line);
        }
        return rt.stdinLines[rt.stdinPos++];
      }
      case 'chr': return String.fromCharCode(un(args[0]));
      case 'ord': return String(args[0]).charCodeAt(0);
      case 'sorted': return pySortList(resolveIterable(args[0], line), kwargs, rt, line);
      case 'enumerate': {
        const items = resolveIterable(args[0], line);
        let start = 0;
        if (args.length > 1) start = Math.trunc(un(args[1]));
        const sk = kwargs.find(k => k.name === 'start');
        if (sk) start = Math.trunc(un(sk.value));
        return items.map((x, i) => [start + i, x]);
      }
      case 'reversed': return resolveIterable(args[0], line).slice().reverse();
      case 'any': return resolveIterable(args[0], line).some(x => pyTruthy(x));
      case 'all': return resolveIterable(args[0], line).every(x => pyTruthy(x));
      case 'dict': {
        const d = new PyDict();
        if (args.length && args[0] instanceof PyDict) for (const [k, v] of args[0].map) d.map.set(k, v);
        for (const k of kwargs) d.map.set(k.name, k.value);
        return d;
      }
      case 'zip': {
        const lists = args.map(a => resolveIterable(a, line));
        const n = lists.length ? Math.min(...lists.map(l => l.length)) : 0;
        const out = [];
        for (let i = 0; i < n; i++) out.push(lists.map(l => l[i]));
        return out;
      }
      case 'isinstance': {
        const v = args[0], cls = args[1];
        if (cls instanceof PyExcClass) return v && v.__pyExc && excMatches(v.etype, cls.name);
        if (cls instanceof PyClass) {
          if (!(v instanceof PyInstance)) return false;
          let c = v.cls;
          while (c) { if (c === cls) return true; c = c.parent; }
          return false;
        }
        if (cls instanceof PyType) {
          const t = typeName(v);
          const map = { int: 'int', float: 'float', str: 'str', bool: 'bool', list: 'list', dict: 'dict' };
          if (cls.name === 'int') return typeof v === 'number' && Number.isInteger(v);
          if (cls.name === 'float') return isFloat(v);
          if (cls.name === 'bool') return typeof v === 'boolean';
          if (cls.name === 'str') return typeof v === 'string';
          if (cls.name === 'list') return Array.isArray(v);
          if (cls.name === 'dict') return v instanceof PyDict;
          return map[cls.name] === t;
        }
        return false;
      }
      case 'open': {
        if (!args.length) throw new PyError('open() 需要文件路径，例如 open("data.txt", "w")', line);
        const path = formatStr(args[0]);
        let mode = args.length > 1 ? formatStr(args[1]) : 'r';
        const mk = kwargs.find(k => k.name === 'mode');
        if (mk) mode = formatStr(mk.value);
        return new PyFile(rt, path, mode);
      }
      default: throw new PyError(`调用了未定义的函数 “${name}”`, line);
    }
  }
  function pySortList(items, kwargs, rt, line) {
    const km = kwargs.find(k => k.name === 'key');
    const rm = kwargs.find(k => k.name === 'reverse');
    const rev = rm ? pyTruthy(rm.value) : false;
    const keyFn = km ? km.value : null;
    const keyCache = new Map();
    const getKey = (x) => {
      if (!keyFn) return x;
      if (keyCache.has(x)) return keyCache.get(x);
      const k = pyCallValue(keyFn, [x], [], rt, line);
      keyCache.set(x, k);
      return k;
    };
    items.sort((a, b) => {
      const ka = getKey(a), kb = getKey(b);
      const c = compareValues('<', ka, kb, line) ? -1 : compareValues('>', ka, kb, line) ? 1 : 0;
      return rev ? -c : c;
    });
    return items;
  }
  const BUILTINS = {};
  ['print', 'len', 'range', 'type', 'int', 'float', 'str', 'bool', 'list', 'max', 'min', 'sum', 'abs', 'round', 'divmod', 'input', 'chr', 'ord', 'sorted', 'enumerate', 'reversed', 'any', 'all', 'dict', 'zip', 'isinstance', 'open']
    .forEach(n => { BUILTINS[n] = { __builtin: n }; });
  ['int', 'float', 'str', 'bool', 'list', 'dict'].forEach(n => { BUILTINS[n] = Object.assign({ __builtin: n }, BUILTINS[n] || {}); });
  Object.keys(EXC_CLASSES).forEach(n => { BUILTINS[n] = EXC_CLASSES[n]; });

  /* ---------------- 方法调用 ---------------- */
  function callMethod(obj, name, args, kwargs, rt, line) {
    if (obj instanceof PyModule) {
      if (!(name in obj.attrs)) throw new PyError(`模块 ${obj.name} 没有 “${name}”`, line);
      const attr = obj.attrs[name];
      if (attr && attr.__native) return attr.__native(args, kwargs, rt, line);
      if (attr && attr.__modFn) {
        const fn = attr.__modFn;
        const a = args.map(un);
        const map = {
          sqrt: () => mkFloat(Math.sqrt(a[0])),
          floor: () => Math.floor(a[0]),
          ceil: () => Math.ceil(a[0]),
          pow: () => mkFloat(Math.pow(a[0], a[1])),
          fabs: () => mkFloat(Math.abs(a[0])),
          sin: () => mkFloat(Math.sin(a[0])),
          cos: () => mkFloat(Math.cos(a[0]))
        };
        if (map[fn]) return map[fn]();
        throw new PyError(`math.${fn} 暂不支持`, line);
      }
      return attr;
    }
    if (obj instanceof PyInstance) {
      if (obj.dict.has(name)) {
        const v = obj.dict.get(name);
        if (v && (v.__builtin || v.__native || v instanceof PyFunc || v instanceof PyBoundMethod || v instanceof PyClass)) return pyCallValue(v, args, kwargs, rt, line);
        throw new PyError(`属性 “${name}” 不是函数，不能调用`, line);
      }
      let c = obj.cls, fn = null;
      while (c) { if (c.methods.has(name)) { fn = c.methods.get(name); break; } c = c.parent; }
      if (!fn) throw new PyError(`${obj.cls.name} 没有方法 “${name}”`, line);
      return callUserFunc(fn, [obj].concat(args), kwargs, rt, line, c);
    }
    if (obj instanceof PySuper) {
      let c = obj.cls, fn = null;
      while (c) { if (c.methods.has(name)) { fn = c.methods.get(name); break; } c = c.parent; }
      if (!fn) throw new PyError(`父类没有方法 “${name}”`, line);
      return callUserFunc(fn, [obj.inst].concat(args), kwargs, rt, line, c);
    }
    if (obj && obj.__pyExc) {
      if (name === 'getMessage') return obj.message;
      if (name === 'toString') return `${obj.etype}: ${obj.message}`;
      throw new PyError(`异常对象没有方法 “${name}”`, line);
    }
    if (obj instanceof PyFile) {
      if (obj.closed) throw new PyError('这个文件已经关闭，不能继续读写', line);
      switch (name) {
        case 'read': {
          const rest = obj.data.slice(obj.pos);
          obj.pos = obj.data.length;
          if (!args.length) return rest;
          const n = Math.trunc(un(args[0])); const part = rest.slice(0, Math.max(0, n));
          obj.pos = obj.data.length - rest.length + part.length;
          return part;
        }
        case 'readline': {
          if (obj.pos >= obj.data.length) return '';
          let idx = obj.data.indexOf('\n', obj.pos);
          let lineStr;
          if (idx < 0) { lineStr = obj.data.slice(obj.pos); obj.pos = obj.data.length; }
          else { lineStr = obj.data.slice(obj.pos, idx + 1); obj.pos = idx + 1; }
          return lineStr;
        }
        case 'readlines': {
          const rest = obj.data.slice(obj.pos); obj.pos = obj.data.length;
          const lines = rest.match(/[^\n]*\n|[^\n]+$/g) || [];
          return lines;
        }
        case 'write': {
          const text = formatStr(args[0]);
          if (obj.mode === 'r') throw new PyError('以只读模式 "r" 打开的文件不能写入，请用 "w" 或 "a" 模式', line);
          if (obj.mode === 'a') { obj.data = obj.data.slice(0, obj.pos) + text + obj.data.slice(obj.pos); obj.pos += text.length; }
          else { obj.data = obj.data.slice(0, obj.pos) + text + obj.data.slice(obj.pos); obj.pos += text.length; }
          obj.flush();
          return text.length;
        }
        case 'writelines': {
          const items = resolveIterable(args[0], line);
          for (const it of items) callMethod(obj, 'write', [it], [], rt, line);
          return null;
        }
        case 'close': obj.close(); return null;
        case 'flush': obj.flush(); return null;
        case '__enter__': return obj;
        case '__exit__': obj.close(); return null;
        default: throw new PyError(`文件对象没有方法 “${name}”`, line);
      }
    }
    if (obj instanceof PyClass) {
      const fn = obj.findMethod(name);
      if (fn) return callUserFunc(fn, args, kwargs, rt, line, obj);
      throw new PyError(`类 ${obj.name} 没有静态方法 “${name}”`, line);
    }
    if (typeof obj === 'string') {
      const s = obj;
      switch (name) {
        case 'upper': return s.toUpperCase();
        case 'lower': return s.toLowerCase();
        case 'capitalize': return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
        case 'title': return s.replace(/\w\S*/g, w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
        case 'strip': return args.length && typeof args[0] === 'string' ? s.replace(new RegExp(`^[${args[0]}]+|[${args[0]}]+$`, 'g'), '') : s.trim();
        case 'lstrip': return s.replace(/^\s+/, '');
        case 'rstrip': return s.replace(/\s+$/, '');
        case 'split': {
          if (!args.length || args[0] === null) { const t = s.trim(); return t ? t.split(/\s+/) : []; }
          const sep = formatStr(args[0]);
          if (sep === '') throw new PyError('split() 的分隔符不能是空字符串', line);
          return s.split(sep);
        }
        case 'replace': {
          const oldS = formatStr(args[0]), newS = formatStr(args[1]);
          return s.split(oldS).join(newS);
        }
        case 'join': {
          const items = resolveIterable(args[0], line);
          return items.map(x => { if (typeof x !== 'string') throw new PyError('join() 只能连接字符串', line); return x; }).join(s);
        }
        case 'startswith': return s.startsWith(formatStr(args[0]));
        case 'endswith': return s.endsWith(formatStr(args[0]));
        case 'find': return s.indexOf(formatStr(args[0]));
        case 'count': {
          const sub = formatStr(args[0]);
          if (!sub) return s.length + 1;
          return s.split(sub).length - 1;
        }
        case 'isdigit': return /^\d+$/.test(s);
        case 'isalpha': return /^[A-Za-z]+$/.test(s);
        case 'format': return s; // 简易支持：不处理占位
        default: throw new PyError(`字符串没有方法 “${name}”`, line);
      }
    }
    if (Array.isArray(obj)) {
      switch (name) {
        case 'append': obj.push(args.length > 1 ? args : args[0]); return null;
        case 'extend': obj.push(...resolveIterable(args[0], line)); return null;
        case 'insert': obj.splice(Math.trunc(un(args[0])), 0, args[1]); return null;
        case 'pop': {
          if (!obj.length) throw new PyError('pop() 不能用于空列表', line);
          if (!args.length) return obj.pop();
          const i = Math.trunc(un(args[0]));
          return obj.splice(i < 0 ? obj.length + i : i, 1)[0];
        }
        case 'remove': {
          const i = obj.findIndex(x => pyEq(x, args[0]));
          if (i < 0) throw new PyError('remove()：列表中没有该元素', line);
          obj.splice(i, 1); return null;
        }
        case 'index': {
          const i = obj.findIndex(x => pyEq(x, args[0]));
          if (i < 0) throw new PyError('index()：列表中没有该元素', line);
          return i;
        }
        case 'sort': { pySortList(obj, kwargs, rt, line); return null; }
        case 'reverse': obj.reverse(); return null;
        case 'clear': obj.length = 0; return null;
        case 'copy': return obj.slice();
        case 'count': return obj.filter(x => pyEq(x, args[0])).length;
        default: throw new PyError(`列表没有方法 “${name}”`, line);
      }
    }
    if (obj instanceof PyDict) {
      switch (name) {
        case 'keys': return Array.from(obj.map.keys());
        case 'values': return Array.from(obj.map.values());
        case 'items': return Array.from(obj.map.entries()).map(([k, v]) => [k, v]);
        case 'get': return obj.map.has(args[0]) ? obj.map.get(args[0]) : (args.length > 1 ? args[1] : null);
        case 'pop': {
          if (!obj.map.has(args[0])) { if (args.length > 1) return args[1]; throw new PyError(`KeyError: ${formatRepr(args[0])}`, line); }
          const v = obj.map.get(args[0]); obj.map.delete(args[0]); return v;
        }
        case 'update': {
          if (args[0] instanceof PyDict) for (const [k, v] of args[0].map) obj.map.set(k, v);
          return null;
        }
        case 'clear': obj.map.clear(); return null;
        case 'setdefault': { if (obj.map.has(args[0])) return obj.map.get(args[0]); const dv = args.length > 1 ? args[1] : null; obj.map.set(args[0], dv); return dv; }
        case 'copy': { const d = new PyDict(); for (const [k, v] of obj.map) d.map.set(k, v); return d; }
        default: throw new PyError(`字典没有方法 “${name}”`, line);
      }
    }
    if (obj instanceof PyRange) {
      if (name === 'index') { const arr = obj.toArray(); const i = arr.indexOf(un(args[0])); if (i < 0) throw new PyError('该数字不在 range 中', line); return i; }
    }
    throw new PyError(`类型 ${typeName(obj)} 没有方法 “${name}”`, line);
  }

  /* ---------------- 执行 ---------------- */
  function callUserFunc(fn, args, kwargs, rt, line, selfClass) {
    if (++rt.depth > 300) { rt.depth--; throw new PyError('递归层级过深：请检查递归是否缺少终止条件', line || fn.line); }
    const env = new PyEnv(fn.closure, true);
    if (selfClass) env.define('__class__', selfClass);
    const used = new Set();
    fn.params.forEach((p, i) => {
      if (i < args.length) {
        if (kwargs.some(k => k.name === p.name)) throw new PyError(`参数 “${p.name}” 被重复传值`, line);
        env.define(p.name, args[i]);
        used.add(p.name);
      }
    });
    kwargs.forEach(k => {
      if (!fn.params.some(p => p.name === k.name)) throw new PyError(`${fn.name}() 没有名为 “${k.name}” 的参数`, line);
      if (used.has(k.name)) throw new PyError(`参数 “${k.name}” 被重复传值`, line);
      env.define(k.name, k.value);
      used.add(k.name);
    });
    for (const p of fn.params) {
      if (!used.has(p.name)) {
        if (p.def !== null) env.define(p.name, evalExpr(p.def, fn.closure, rt));
        else throw new PyError(`函数 ${fn.name}() 缺少参数 “${p.name}”`, line || fn.line);
      }
    }
    try {
      execBlock(fn.body, env, rt);
      return null;
    } catch (e) {
      if (e instanceof Signal && e.type === SIG_RETURN) return e.value === undefined ? null : e.value;
      throw e;
    } finally {
      rt.depth--;
    }
  }

  function instantiateClass(cls, args, kwargs, rt, line) {
    const inst = new PyInstance(cls);
    let c = cls, init = null, owner = null;
    while (c) { if (c instanceof PyClass && c.methods.has('__init__')) { init = c.methods.get('__init__'); owner = c; break; } c = c instanceof PyClass ? c.parent : null; }
    if (init) callUserFunc(init, [inst].concat(args), kwargs, rt, line, owner);
    else if (args.length || kwargs.length) throw new PyError(`${cls.name} 没有定义 __init__，创建对象时不能传参数`, line);
    return inst;
  }
  function pyCallValue(callable, args, kwargs, rt, line) {
    if (callable && callable.__builtin) return callBuiltin(callable.__builtin, args, kwargs, rt, line);
    if (callable && callable.__native) return callable.__native(args, kwargs, rt, line);
    if (callable instanceof PyBoundMethod) return callMethod(callable.obj, callable.name, args, kwargs, rt, line);
    if (callable instanceof PyFunc) return callUserFunc(callable, args, kwargs, rt, line);
    if (callable instanceof PyClass) return instantiateClass(callable, args, kwargs, rt, line);
    throw new PyError('该对象不可调用', line);
  }
  function classifyPyError(e) {
    if (e instanceof PyRaised) return e;
    if (e instanceof PyError) {
      const m = e.message || '';
      let et = 'RuntimeError';
      if (/除数不能为 0|除以零|modulo|division/i.test(m)) et = 'ZeroDivisionError';
      else if (/KeyError/.test(m)) et = 'KeyError';
      else if (/下标越界|Index out of range/i.test(m)) et = 'IndexError';
      else if (/无法把|无法转换|invalid literal|could not convert|无法解析/i.test(m)) et = 'ValueError';
      else if (/没有找到文件/.test(m)) et = 'FileNotFoundError';
      else if (/递归层级/.test(m)) et = 'RecursionError';
      return new PyRaised(et, m, e.line || 0);
    }
    return e;
  }

  function execBlock(stmts, env, rt) {
    for (const st of stmts) execStmt(st, env, rt);
  }

  function assignTarget(target, value, env, rt) {
    if (target.type === 'name') { env.assign(target.name, value); return; }
    if (target.type === 'attr') {
      const obj = evalExpr(target.obj, env, rt);
      if (obj instanceof PyInstance) { obj.dict.set(target.name, value); return; }
      if (obj instanceof PyClass) { obj[target.name] = value; return; }
      throw new PyError('只有对象属性可以这样赋值', target.line);
    }
    if (target.type === 'subscript') {
      const obj = evalExpr(target.obj, env, rt);
      const key = evalExpr(target.index, env, rt);
      if (obj instanceof PyDict) { obj.map.set(key, value); return; }
      if (Array.isArray(obj)) {
        let i = un(key);
        if (!Number.isInteger(i)) throw new PyError('列表下标必须是整数', target.line);
        if (i < 0) i += obj.length;
        if (i < 0 || i >= obj.length) throw new PyError(`列表下标越界：${un(key)}（长度为 ${obj.length}）`, target.line);
        obj[i] = value; return;
      }
      throw new PyError('该对象不支持下标赋值', target.line);
    }
    throw new PyError('赋值号左边必须是变量、列表元素或字典键', target.line);
  }

  function readTarget(target, env, rt) {
    if (target.type === 'name') return env.get(target.name, target.line);
    return evalExpr(target, env, rt);
  }

  function execStmt(node, env, rt) {
    if (++rt.steps > rt.MAX_STEPS) throw new PyError('程序运行超时：可能是死循环（已执行超过 80 万步）', node.line);
    switch (node.type) {
      case 'pass': return;
      case 'exprstmt': evalExpr(node.expr, env, rt); return;
      case 'assign': {
        let value;
        if (node.op === '=') value = evalExpr(node.value, env, rt);
        else {
          const cur = readTarget(node.target, env, rt);
          const rhs = evalExpr(node.value, env, rt);
          const realOp = node.op.slice(0, -1);
          value = applyBinOp(realOp, cur, rhs, node.line);
        }
        assignTarget(node.target, value, env, rt);
        return;
      }
      case 'multiassign': {
        const v = evalExpr(node.value, env, rt);
        const list = resolveIterable(v, node.line);
        if (list.length !== node.targets.length) throw new PyError(`解包赋值数量不匹配：左边有 ${node.targets.length} 个变量，右边有 ${list.length} 个值`, node.line);
        node.targets.forEach((t, i) => assignTarget(t, list[i], env, rt));
        return;
      }
      case 'if': {
        if (pyTruthy(evalExpr(node.cond, env, rt))) execBlock(node.body, env, rt);
        else if (node.orelse) execBlock(node.orelse, env, rt);
        return;
      }
      case 'while': {
        while (pyTruthy(evalExpr(node.cond, env, rt))) {
          if (++rt.steps > rt.MAX_STEPS) throw new PyError('程序运行超时：可能是死循环（已执行超过 80 万步）', node.line);
          try { execBlock(node.body, env, rt); }
          catch (e) {
            if (e instanceof Signal && e.type === SIG_BREAK) break;
            if (e instanceof Signal && e.type === SIG_CONTINUE) continue;
            throw e;
          }
        }
        return;
      }
      case 'for': {
        const items = resolveIterable(evalExpr(node.iter, env, rt), node.line);
        for (const item of items) {
          if (++rt.steps > rt.MAX_STEPS) throw new PyError('程序运行超时：可能是死循环（已执行超过 80 万步）', node.line);
          if (node.targets.length === 1) env.assign(node.targets[0], item);
          else {
            if (!Array.isArray(item) || item.length !== node.targets.length) throw new PyError('for 循环解包的变量数量与元素不匹配', node.line);
            node.targets.forEach((name, i) => env.assign(name, item[i]));
          }
          try { execBlock(node.body, env, rt); }
          catch (e) {
            if (e instanceof Signal && e.type === SIG_BREAK) break;
            if (e instanceof Signal && e.type === SIG_CONTINUE) continue;
            throw e;
          }
        }
        return;
      }
      case 'def': {
        env.assign(node.name, new PyFunc(node.name, node.params, node.body, env, node.line));
        return;
      }
      case 'class': {
        let parent = null;
        if (node.parent) {
          const foundP = env.lookup(node.parent);
          parent = foundP ? foundP.vars.get(node.parent) : BUILTINS[node.parent];
          if (!parent) throw new PyError(`父类 “${node.parent}” 未定义`, node.line);
          if (!(parent instanceof PyClass) && !(parent instanceof PyExcClass)) throw new PyError(`父类 “${node.parent}” 不是一个类`, node.line);
        }
        const cls = new PyClass(node.name, parent, new Map(), node.line);
        cls.isException = !!(parent && ((parent instanceof PyExcClass) || parent.isException));
        if (cls.isException) EXC_PARENTS[node.name] = parent.name || null;
        for (const st of node.body) {
          if (st.type === 'def') cls.methods.set(st.name, new PyFunc(st.name, st.params, st.body, env, st.line));
          else if (st.type === 'assign' && st.target.type === 'name') cls[st.target.name] = evalExpr(st.value, env, rt);
        }
        env.assign(node.name, cls);
        return;
      }
      case 'try': {
        let pending = null;
        let ok = false;
        try { execBlock(node.body, env, rt); ok = true; }
        catch (raw) {
          if (raw instanceof Signal) pending = raw;
          else { const e = classifyPyError(raw); if (!(e instanceof PyRaised)) throw raw; pending = e; }
        }
        if (ok) {
          if (node.orelse) { try { execBlock(node.orelse, env, rt); } catch (e2) { pending = e2; } }
        } else if (pending instanceof PyRaised) {
          const err0 = pending;
          for (const h of node.handlers) {
            const match = !h.names || h.names.some(nm => excMatches(err0.etype, nm));
            if (!match) continue;
            pending = null;
            const catchEnv = new PyEnv(env, false);
            if (h.varName) catchEnv.define(h.varName, { __pyExc: true, etype: err0.etype, message: err0.message });
            try { execBlock(h.body, catchEnv, rt); } catch (e3) { pending = e3; }
            break;
          }
        }
        if (node.finalbody) { try { execBlock(node.finalbody, env, rt); } catch (e4) { pending = e4; } }
        if (pending) throw pending;
        return;
      }
      case 'with': {
        const mgr = evalExpr(node.item, env, rt);
        if (!(mgr instanceof PyFile)) throw new PyError('with 语句目前支持 open() 打开的文件对象', node.line);
        if (node.varName) env.assign(node.varName, mgr);
        try { execBlock(node.body, env, rt); }
        finally { try { mgr.close(); } catch (e) { /* ignore close error */ } }
        return;
      }
      case 'raise': {
        if (!node.exc) throw new PyRaised('RuntimeError', '', node.line);
        const v = evalExpr(node.exc, env, rt);
        if (v && v.__pyExc) throw new PyRaised(v.etype, v.message, node.line);
        if (v instanceof PyExcClass) throw new PyRaised(v.name, '', node.line);
        if (typeof v === 'string') throw new PyRaised('Exception', v, node.line);
        throw new PyRaised('RuntimeError', formatStr(v), node.line);
      }
      case 'return': throw new Signal(SIG_RETURN, node.value ? evalExpr(node.value, env, rt) : null);
      case 'break': throw new Signal(SIG_BREAK);
      case 'continue': throw new Signal(SIG_CONTINUE);
      case 'import': {
        for (const item of node.names) {
          const name = typeof item === 'string' ? item : item.name;
          const alias = typeof item === 'string' ? name : (item.alias || name);
          if (name === 'math') env.assign(alias, MATH_MODULE);
          else if (name === 'random') env.assign(alias, RANDOM_MODULE);
          else throw new PyError(`暂不支持导入模块 “${name}”：本教学环境内置了 math、random 两个模块，其他功能可以先用基础语法实现。`, node.line);
        }
        return;
      }
      case 'fromimport': {
        let mod = null;
        if (node.module === 'math') mod = MATH_MODULE;
        else if (node.module === 'random') mod = RANDOM_MODULE;
        else throw new PyError(`暂不支持从模块 “${node.module}” 导入：本教学环境内置了 math、random 两个模块。`, node.line);
        for (const item of node.names) {
          if (!(item.name in mod.attrs)) throw new PyError(`模块 ${node.module} 没有 “${item.name}”`, node.line);
          const raw = mod.attrs[item.name];
          if (raw && raw.__native) env.assign(item.alias || item.name, raw);
          else if (raw && raw.__modFn) {
            env.assign(item.alias || item.name, { __native: (args, kwargs, rt2, ln) => callMethod(mod, item.name, args, kwargs, rt2, ln) });
          } else {
            env.assign(item.alias || item.name, raw);
          }
        }
        return;
      }
      default: throw new PyError('不支持的语法结构', node.line);
    }
  }

  function evalExpr(node, env, rt) {
    switch (node.type) {
      case 'lit': return node.value;
      case 'name': return env.get(node.name, node.line);
      case 'fstr': {
        let out = '';
        for (const p of node.parts) {
          if (p.str !== undefined) { out += p.str; continue; }
          const v = evalExpr(p.expr, env, rt);
          if (p.spec) {
            const m = /^\.(\d+)f$/.exec(p.spec);
            if (m) out += un(v).toFixed(parseInt(m[1], 10));
            else out += formatStr(v);
          } else out += formatStr(v);
        }
        return out;
      }
      case 'list': return node.items.map(it => evalExpr(it, env, rt));
      case 'dict': {
        const d = new PyDict();
        for (const p of node.pairs) d.map.set(evalExpr(p.key, env, rt), evalExpr(p.val, env, rt));
        return d;
      }
      case 'unary': {
        const v = evalExpr(node.expr, env, rt);
        if (node.op === '+') return v;
        if (!isNum(v)) throw new PyError('一元负号只能用于数字', node.line);
        const r = -un(v);
        return isFloat(v) ? mkFloat(r) : r;
      }
      case 'not': return !pyTruthy(evalExpr(node.expr, env, rt));
      case 'boolop': {
        const isAnd = node.op === 'and';
        let val = null;
        for (const sub of node.values) {
          val = evalExpr(sub, env, rt);
          if (isAnd && !pyTruthy(val)) return val;
          if (!isAnd && pyTruthy(val)) return val;
        }
        return val;
      }
      case 'compare': {
        let left = evalExpr(node.left, env, rt);
        for (let i = 0; i < node.ops.length; i++) {
          const right = evalExpr(node.comps[i], env, rt);
          if (!compareValues(node.ops[i], left, right, node.line)) return false;
          left = right;
        }
        return true;
      }
      case 'binop': {
        const a = evalExpr(node.left, env, rt);
        const b = evalExpr(node.right, env, rt);
        return applyBinOp(node.op, a, b, node.line);
      }
      case 'ifexpr': return pyTruthy(evalExpr(node.test, env, rt)) ? evalExpr(node.body, env, rt) : evalExpr(node.orelse, env, rt);
      case 'subscript': {
        const obj = evalExpr(node.obj, env, rt);
        const key = evalExpr(node.index, env, rt);
        if (obj instanceof PyDict) {
          if (!obj.map.has(key)) throw new PyError(`KeyError: ${formatRepr(key)}（字典中没有这个键）`, node.line);
          return obj.map.get(key);
        }
        if (typeof obj === 'string' || Array.isArray(obj)) {
          let i = un(key);
          if (!Number.isInteger(i)) throw new PyError('下标必须是整数', node.line);
          if (i < 0) i += obj.length;
          if (i < 0 || i >= obj.length) throw new PyError(`${typeof obj === 'string' ? '字符串' : '列表'}下标越界：${un(key)}（长度为 ${obj.length}）`, node.line);
          return obj[i];
        }
        throw new PyError(`类型 ${typeName(obj)} 不支持下标访问`, node.line);
      }
      case 'slice': {
        const obj = evalExpr(node.obj, env, rt);
        if (typeof obj !== 'string' && !Array.isArray(obj)) throw new PyError('只有字符串和列表支持切片', node.line);
        const len = obj.length;
        let start = node.start === null ? 0 : Math.trunc(un(evalExpr(node.start, env, rt)));
        let stop = node.stop === null ? len : Math.trunc(un(evalExpr(node.stop, env, rt)));
        if (start < 0) start = Math.max(0, len + start);
        if (stop < 0) stop = Math.max(0, len + stop);
        start = Math.min(start, len); stop = Math.min(stop, len);
        if (stop < start) stop = start;
        return typeof obj === 'string' ? obj.slice(start, stop) : obj.slice(start, stop);
      }
      case 'attr': {
        const obj = evalExpr(node.obj, env, rt);
        if (obj instanceof PyModule) {
          if (!(node.name in obj.attrs)) throw new PyError(`模块 ${obj.name} 没有 “${node.name}”`, node.line);
          return obj.attrs[node.name];
        }
        if (obj instanceof PyInstance) {
          if (obj.dict.has(node.name)) return obj.dict.get(node.name);
          let c = obj.cls;
          while (c) { if (c.methods.has(node.name)) return new PyBoundMethod(obj, node.name); c = c.parent; }
          throw new PyError(`AttributeError: ${obj.cls.name} 对象没有属性 “${node.name}”`, node.line);
        }
        if (obj instanceof PySuper) return new PyBoundMethod(obj, node.name);
        if (obj instanceof PyClass) {
          const c = obj.findMethod(node.name);
          if (c) return new PyBoundMethod(obj, node.name);
          throw new PyError(`类 ${obj.name} 没有属性 “${node.name}”`, node.line);
        }
        if (obj instanceof PyFile) return new PyBoundMethod(obj, node.name);
        return new PyBoundMethod(obj, node.name);
      }
      case 'call': {
        const args = node.args.map(a => evalExpr(a, env, rt));
        const kwargs = node.kwargs.map(k => ({ name: k.name, value: evalExpr(k.expr, env, rt) }));
        const fnNode = node.func;
        if (fnNode.type === 'attr') {
          const obj = evalExpr(fnNode.obj, env, rt);
          return callMethod(obj, fnNode.name, args, kwargs, rt, node.line);
        }
        if (fnNode.type === 'name' && fnNode.name === 'super') {
          let selfV, clsV;
          try { selfV = env.get('self', node.line); clsV = env.get('__class__', node.line); }
          catch (e) { throw new PyError('super() 只能在类的方法中使用', node.line); }
          if (!(selfV instanceof PyInstance)) throw new PyError('super() 只能在实例方法中使用', node.line);
          if (!(clsV instanceof PyClass) || !clsV.parent) throw new PyError('当前类没有父类，不能使用 super()', node.line);
          return new PySuper(clsV.parent, selfV);
        }
        let callee;
        if (fnNode.type === 'name') {
          const found = env.lookup(fnNode.name);
          callee = found ? found.vars.get(fnNode.name) : BUILTINS[fnNode.name];
          if (!callee) throw new PyError(`调用了未定义的函数 “${fnNode.name}”`, node.line);
        } else callee = evalExpr(fnNode, env, rt);
        if (callee instanceof PyExcClass) return { __pyExc: true, etype: callee.name, message: args.length ? formatStr(args[0]) : '' };
        if (callee instanceof PyClass && callee.isException) return { __pyExc: true, etype: callee.name, message: args.length ? formatStr(args[0]) : '' };
        if (callee instanceof PyClass) return instantiateClass(callee, args, kwargs, rt, node.line);
        if (callee instanceof PyBoundMethod) return callMethod(callee.obj, callee.name, args, kwargs, rt, node.line);
        if (callee && callee.__native) return callee.__native(args, kwargs, rt, node.line);
        if (callee && callee.__builtin) return callBuiltin(callee.__builtin, args, kwargs, rt, node.line);
        if (callee instanceof PyFunc) return callUserFunc(callee, args, kwargs, rt, node.line);
        if (callee instanceof PyType) {
          const map = { int: 'int', float: 'float', str: 'str', bool: 'bool', list: 'list', type: 'type' };
          if (map[callee.name]) return callBuiltin(map[callee.name], args, kwargs, rt, node.line);
        }
        throw new PyError('该对象不可调用', node.line);
      }
      default: throw new PyError('不支持的表达式', node.line);
    }
  }

  /* ---------------- 入口 ---------------- */
  function runPythonLite(source, opts) {
    const stdin = opts && typeof opts.stdin === 'string' ? opts.stdin.replace(/\r\n?/g, '\n') : '';
    let stdinLines = stdin === '' ? [] : stdin.split('\n');
    if (stdinLines.length && stdinLines[stdinLines.length - 1] === '' && stdin.endsWith('\n')) stdinLines.pop();
    const rt = { out: '', steps: 0, MAX_STEPS: 800000, MAX_OUT: 30000, depth: 0, stdinLines, stdinPos: 0, files: new Map() };
    try {
      const tokens = tokenizePython(source);
      const parser = new PyParser(tokens);
      const program = parser.parseProgram();
      const globalEnv = new PyEnv(null, true);
      // 内置函数按需通过 env.get 兜底，模块 import math 时写入全局
      execBlock(program.body, globalEnv, rt);
      return { output: rt.out, error: null };
    } catch (e) {
      if (e instanceof PyRaised) return { output: rt.out, error: e.line ? `第 ${e.line} 行：${e.etype}: ${e.message}` : `${e.etype}: ${e.message}` };
      if (e instanceof PyError) return { output: rt.out, error: e.line ? `第 ${e.line} 行：${e.message}` : e.message };
      if (e instanceof Signal) return { output: rt.out, error: '语法位置错误：return / break / continue 出现在了循环或函数之外' };
      if (e instanceof RangeError) return { output: rt.out, error: '运行错误：递归层级过深（请检查递归是否有终止条件）' };
      return { output: rt.out, error: '运行错误：' + ((e && e.message) || String(e)) };
    }
  }

  global.TinyRunner = global.TinyRunner || {};
  global.TinyRunner.runPythonLite = runPythonLite;
  if (typeof module !== 'undefined' && module.exports) module.exports = { runPythonLite };
})(typeof window !== 'undefined' ? window : globalThis);