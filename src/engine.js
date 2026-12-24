/* ============================================================
 * 码上学 · 轻量 C / C++ / Java 教学解释器
 * 支持教学所需的语法子集：变量、运算、分支、循环、数组、函数/方法、递归、打印输出
 * ============================================================ */
(function (global) {
  'use strict';

  class LangError extends Error {
    constructor(message, line) {
      super(message);
      this.name = 'LangError';
      this.line = line || 0;
    }
  }

  const TYPE_KEYWORDS = new Set([
    'int', 'float', 'double', 'char', 'long', 'short', 'unsigned', 'signed',
    'void', 'bool', 'boolean', 'String', 'string', 'const', 'static', 'final',
    'auto', 'size_t', 'Scanner', 'FILE', 'vector', 'map', 'List', 'ArrayList',
    'Map', 'HashMap', 'LinkedHashMap', 'Integer', 'Double', 'Boolean', 'Object', 'Long',
    'Exception', 'RuntimeException', 'ArithmeticException', 'IllegalArgumentException',
    'ArrayIndexOutOfBoundsException', 'NullPointerException', 'NumberFormatException'
  ]);
  const QUALIFIERS = new Set([
    'const', 'static', 'final', 'unsigned', 'signed', 'public', 'private',
    'protected', 'abstract', 'volatile', 'inline'
  ]);

  function normalizeBase(t) {
    if (t === 'String' || t === 'string') return 'string';
    if (t === 'boolean' || t === 'bool' || t === 'Boolean') return 'bool';
    if (t === 'float' || t === 'double' || t === 'Double') return 'double';
    if (t === 'char') return 'char';
    if (t === 'void') return 'void';
    if (t === 'Integer' || t === 'Long') return 'int';
    if (t === 'ArrayList' || t === 'List') return 'vector';
    if (t === 'HashMap' || t === 'LinkedHashMap' || t === 'Map') return 'map';
    if (t === 'FILE') return 'FILE';
    if (t === 'Object') return 'Object';
    if (['int', 'long', 'short', 'unsigned', 'signed', 'size_t'].includes(t)) return 'int';
    return t;
  }

  /* ---------------- 词法分析 ---------------- */
  const MULTI_OPS = ['<<=', '>>=', '->', '==', '!=', '<=', '>=', '&&', '||', '++', '--',
    '+=', '-=', '*=', '/=', '%=', '<<', '>>', '::'];

  function tokenize(src) {
    const toks = [];
    let i = 0, line = 1, n = src.length;
    const isDigit = c => c >= '0' && c <= '9';
    const isIdStart = c => /[A-Za-z_$]/.test(c);
    const isIdPart = c => /[A-Za-z0-9_$]/.test(c);

    while (i < n) {
      let c = src[i];
      if (c === '\n') { line++; i++; continue; }
      if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
      if (c === '@') {
        i++;
        while (i < n && /[A-Za-z0-9_]/.test(src[i])) i++;
        if (src[i] === '(') { let d = 0; while (i < n) { if (src[i] === '(') d++; else if (src[i] === ')') { d--; if (d === 0) { i++; break; } } i++; } }
        continue;
      }
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') {
        i += 2;
        while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; }
        i += 2; continue;
      }
      // 预处理指令（#include / #define 等）整行跳过
      if (c === '#') {
        let j = i - 1, onlyWs = true;
        while (j >= 0 && src[j] !== '\n') { if (src[j] !== ' ' && src[j] !== '\t' && src[j] !== '\r') { onlyWs = false; break; } j--; }
        if (onlyWs) { while (i < n && src[i] !== '\n') i++; continue; }
      }
      if (isIdStart(c)) {
        let s = '';
        while (i < n && isIdPart(src[i])) { s += src[i]; i++; }
        toks.push({ k: 'id', v: s, line });
        continue;
      }
      if (isDigit(c) || (c === '.' && isDigit(src[i + 1]))) {
        let s = '', isFloat = false;
        while (i < n && isDigit(src[i])) { s += src[i]; i++; }
        if (src[i] === '.' && src[i + 1] !== '.') { isFloat = true; s += '.'; i++; while (i < n && isDigit(src[i])) { s += src[i]; i++; } }
        if (src[i] === 'e' || src[i] === 'E') {
          isFloat = true; s += src[i]; i++;
          if (src[i] === '+' || src[i] === '-') { s += src[i]; i++; }
          while (i < n && isDigit(src[i])) { s += src[i]; i++; }
        }
        // 后缀 f/F 表示浮点，其余整数后缀忽略
        if (src[i] === 'f' || src[i] === 'F') { isFloat = true; i++; }
        else { while (i < n && /[uUlL]/.test(src[i])) i++; }
        toks.push({ k: 'num', v: parseFloat(s), float: isFloat, line });
        continue;
      }
      if (c === '"') {
        i++; let s = '', closed = false;
        while (i < n) {
          const ch = src[i];
          if (ch === '\\') {
            const nx = src[i + 1];
            if (nx === 'n') s += '\n';
            else if (nx === 't') s += '\t';
            else if (nx === 'r') s += '\r';
            else if (nx === '\\') s += '\\';
            else if (nx === '"') s += '"';
            else if (nx === "'") s += "'";
            else if (nx === '0') s += '\0';
            else s += (nx || '');
            if (nx === '\n') line++;
            i += 2; continue;
          }
          if (ch === '"') { i++; closed = true; break; }
          if (ch === '\n') { line++; }
          s += ch; i++;
        }
        if (!closed) throw new LangError('字符串缺少结束的双引号', line);
        toks.push({ k: 'str', v: s, line });
        continue;
      }
      if (c === "'") {
        i++; let s = '';
        if (src[i] === '\\') {
          const nx = src[i + 1];
          if (nx === 'n') s = '\n';
          else if (nx === 't') s = '\t';
          else if (nx === '0') s = '\0';
          else if (nx === '\\') s = '\\';
          else if (nx === "'") s = "'";
          else s = nx || '';
          i += 2;
        } else { s = src[i] || ''; i++; }
        if (src[i] !== "'") throw new LangError('字符常量格式错误（应为单个字符，如 \'A\'）', line);
        i++;
        toks.push({ k: 'char', v: s, line });
        continue;
      }
      let matched = null;
      for (const op of MULTI_OPS) {
        if (src.startsWith(op, i)) { matched = op; break; }
      }
      if (matched) { toks.push({ k: 'op', v: matched, line }); i += matched.length; continue; }
      if ('+-*/%=<>!&|^~?:;,.(){}[]'.includes(c)) {
        toks.push({ k: 'op', v: c, line }); i++; continue;
      }
      throw new LangError(`无法识别的字符 “${c}”`, line);
    }
    toks.push({ k: 'eof', v: '<程序结束>', line });
    return toks;
  }

  /* ---------------- 语法分析 ---------------- */
  const BIN_PREC = {
    '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5,
    '==': 6, '!=': 6,
    '<': 7, '>': 7, '<=': 7, '>=': 7,
    '<<': 8, '>>': 8,
    '+': 9, '-': 9,
    '*': 10, '/': 10, '%': 10
  };
  const ASSIGN_OPS = new Set(['=', '+=', '-=', '*=', '/=', '%=']);

  class Parser {
    constructor(tokens, lang) {
      this.t = tokens;
      this.p = 0;
      this.lang = lang;
      this.typeNames = new Set();
      this.prog = null;
    }
    peek(o) { return this.t[this.p + (o || 0)] || this.t[this.t.length - 1]; }
    next() { return this.t[this.p++]; }
    at(v) { const tok = this.t[this.p]; return !!tok && tok.k !== 'eof' && tok.v === v; }
    isId(v) { const tok = this.t[this.p]; return !!tok && tok.k === 'id' && tok.v === v; }
    expect(v) {
      const tok = this.t[this.p];
      if (!tok || tok.k === 'eof' || tok.v !== v) {
        throw new LangError(`语法错误：此处应为 “${v}”，但遇到了 “${tok ? tok.v : '<结束>' }”`, tok ? tok.line : 0);
      }
      this.p++;
      return tok;
    }
    expectId() {
      const tok = this.t[this.p];
      if (!tok || tok.k !== 'id') throw new LangError(`语法错误：此处应为标识符，但遇到了 “${tok ? tok.v : '<结束>'}”`, tok ? tok.line : 0);
      this.p++;
      return tok;
    }
    isDeclStart(tok) {
      const tk = tok || this.peek();
      if (!tk || tk.k !== 'id') return false;
      if (this.lang === 'java' && (tk.v === 'map' || tk.v === 'vector')) return false;
      if (TYPE_KEYWORDS.has(tk.v) || tk.v === 'struct' || this.typeNames.has(tk.v)) return true;
      if (this.lang === 'java' && /^[A-Z]/.test(tk.v)) {
        const n1 = this.peek(1);
        return n1 && (n1.k === 'id' || n1.v === '[' || n1.v === '<');
      }
      return false;
    }
    isTypeName(v) {
      if (this.lang === 'java' && (v === 'map' || v === 'vector')) return false;
      if (TYPE_KEYWORDS.has(v) || this.typeNames.has(v) || (this.prog && this.prog.classes && !!this.prog.classes[v])) return true;
      if (this.lang === 'java' && /^[A-Z]/.test(v)) return true;
      return false;
    }
    skipGenerics() {
      if (!this.at('<')) return null;
      let depth = 0, first = null;
      while (this.peek().k !== 'eof') {
        const t = this.next();
        if (t.v === '<') depth++;
        else if (t.v === '>') depth--;
        else if (t.v === '>>') depth -= 2;
        else if (t.k === 'id' && !first) first = t.v;
        if (depth <= 0) break;
      }
      return first;
    }
    parseType() {
      while (this.peek().k === 'id' && QUALIFIERS.has(this.peek().v)) this.next();
      let tok = this.next();
      let base = null, line = tok ? tok.line : 0, orig = null;
      if (tok && tok.k === 'id' && tok.v === 'struct') {
        const nm = this.expectId();
        base = nm.v; orig = nm.v; this.typeNames.add(base); line = nm.line;
      } else {
        if (!tok || tok.k !== 'id' || !this.isTypeName(tok.v)) {
          throw new LangError(`语法错误：需要数据类型，但遇到了 “${tok ? tok.v : '<结束>'}”`, tok ? tok.line : 0);
        }
        orig = tok.v;
        base = normalizeBase(tok.v);
        if (this.prog && this.prog.aliases && this.prog.aliases[orig]) base = this.prog.aliases[orig];
        if (['vector', 'map'].includes(base)) this.skipGenerics();
        else if ((tok.v === 'ArrayList' || tok.v === 'HashMap' || tok.v === 'LinkedHashMap' || tok.v === 'List' || tok.v === 'Map') && this.at('<')) this.skipGenerics();
        while (this.peek().k === 'id' && ['long', 'int', 'double'].includes(this.peek().v) &&
          (tok.v === 'long' || tok.v === 'unsigned' || tok.v === 'signed' || tok.v === 'short')) this.next();
      }
      let isPtr = false, isRef = false;
      while (this.at('*') || this.at('&')) {
        if (this.at('*')) { this.next(); isPtr = true; } else { this.next(); isRef = true; }
      }
      let isArray = false;
      while (this.at('[') && this.peek(1).v === ']') { this.next(); this.next(); isArray = true; }
      return { type: base, raw: orig, isArray, isPtr, isRef, line };
    }

    parseParams() {
      this.expect('(');
      const params = [];
      if (!this.at(')')) {
        if (this.isId('void') && this.peek(1).v === ')') { this.next(); }
        else {
          while (true) {
            const base = this.parseType();
            const nameTok = this.expectId();
            let isArray = base.isArray, isPtr = base.isPtr, isRef = base.isRef;
            while (this.at('[')) { this.next(); if (!this.at(']')) this.next(); this.expect(']'); isArray = true; }
            params.push({ name: nameTok.v, type: base.type, isArray, isPtr, isRef });
            if (this.at(',')) { this.next(); continue; }
            break;
          }
        }
      }
      this.expect(')');
      return params;
    }

    parseBlock() {
      const tok = this.expect('{');
      const body = [];
      while (!this.at('}') && this.peek().k !== 'eof') body.push(this.parseStatement());
      this.expect('}');
      return { type: 'block', body, line: tok.line };
    }

    parseDeclarators(base, isArrayBase, firstTok, basePtr, baseRef) {
      const decls = [];
      let first = true;
      while (true) {
        let isPtr = !!basePtr, isRef = !!baseRef;
        while (this.at('*') || this.at('&')) {
          if (this.at('*')) { this.next(); isPtr = true; } else { this.next(); isRef = true; }
        }
        const nameTok = first && firstTok ? firstTok : this.expectId();
        first = false;
        let isArray = isArrayBase;
        const dims = [];
        while (this.at('[')) {
          this.next();
          isArray = true;
          if (!this.at(']')) dims.push(this.parseAssignment(true));
          else dims.push(null);
          this.expect(']');
        }
        let init = null, ctorArgs = null;
        if (this.at('=')) {
          this.next();
          init = this.parseInitializer();
        } else if (this.at('(')) {
          ctorArgs = this.parseArgs();
        }
        decls.push({ name: nameTok.v, isArray, isPtr, isRef, dims, init, ctorArgs, line: nameTok.line });
        if (this.at(',')) { this.next(); continue; }
        break;
      }
      return decls;
    }

    parseInitializer() {
      if (this.at('{')) return this.parseArrayLiteral();
      if (this.isId('new') && this.lang === 'java') {
        this.next();
        const base = this.parseType();
        if (this.at('[')) {
          this.next();
          if (this.at(']')) {
            this.next();
            let elems = null;
            if (this.at('{')) elems = this.parseArrayLiteral();
            return { type: 'newarray', base: base.type, size: null, elems, line: base.line };
          }
          const size = this.parseAssignment(true);
          this.expect(']');
          return { type: 'newarray', base: base.type, size, elems: null, line: base.line };
        }
        if (this.at('(')) {
          const args = this.parseArgs();
          if (this.prog.aliases && this.prog.aliases['raw:' + base.orig]) { /* noop */ }
          if (base.raw === 'Scanner') return { type: 'newscanner', args, line: base.line };
          return { type: 'newobj', cls: base.raw || base.type, args, line: base.line };
        }
        return { type: 'newobj', cls: base.raw || base.type, args: [], line: base.line };
      }
      return this.parseAssignment(true);
    }

    parseArrayLiteral() {
      const tok = this.expect('{');
      const elems = [];
      while (!this.at('}') && this.peek().k !== 'eof') {
        elems.push(this.parseInitializer());
        if (this.at(',')) { this.next(); if (this.at('}')) break; }
        else break;
      }
      this.expect('}');
      return { type: 'arraylit', elems, line: tok.line };
    }

    parseVarDecl(consumeSemi, baseOpt, firstTok) {
      const base = baseOpt || this.parseType();
      const decls = this.parseDeclarators(base.type, base.isArray, firstTok, base.isPtr, base.isRef);
      if (consumeSemi) this.expect(';');
      return { type: 'var', base: base.type, rawType: base.raw, decls, line: base.line };
    }

    parseProgram() {
      const prog = { funcs: {}, globals: [], entry: null, structs: {}, classes: {}, aliases: {} };
      this.prog = prog;
      while (this.peek().k !== 'eof') {
        if (this.lang === 'java') this.parseJavaTop(prog);
        else this.parseCTop(prog);
      }
      return prog;
    }

    parseJavaTop(prog) {
      while (this.peek().k !== 'eof') {
        if (this.isId('import') || this.isId('package')) {
          while (!this.at(';') && this.peek().k !== 'eof') this.next();
          if (this.at(';')) this.next();
          continue;
        }
        while (this.peek().k === 'id' && ['public', 'private', 'protected', 'final', 'abstract', 'static', 'strictfp'].includes(this.peek().v)) this.next();
        if (this.at(';')) { this.next(); continue; }
        if (this.isId('class') || this.isId('interface') || this.isId('enum')) {
          const kw = this.next();
          const nameTok = this.expectId();
          let parent = null;
          if (this.isId('extends') || this.isId('implements')) {
            this.next();
            if (this.peek().k === 'id') parent = this.next().v;
          }
          while (!this.at('{') && this.peek().k !== 'eof') this.next();
          this.expect('{');
          const cls = { name: nameTok.v, parent, fields: [], methods: {}, ctors: [], line: nameTok.line };
          prog.classes[nameTok.v] = cls;
          this.typeNames.add(nameTok.v);
          while (!this.at('}') && this.peek().k !== 'eof') this.parseJavaMember(prog, cls);
          this.expect('}');
          continue;
        }
        const tok = this.peek();
        throw new LangError(`语法错误：无法理解的内容 “${tok.v}”（Java 代码需要写在 class 中）`, tok.line);
      }
    }

    parseJavaMember(prog, cls) {
      let isStatic = false;
      while (this.peek().k === 'id' && ['public', 'private', 'protected', 'static', 'final', 'abstract', 'synchronized'].includes(this.peek().v)) {
        if (this.peek().v === 'static') isStatic = true;
        this.next();
      }
      if (this.at('{')) { this.parseBlock(); return; } // 初始化块：忽略执行
      if (this.at(';')) { this.next(); return; }
      if (this.peek().k === 'id' && this.peek().v === cls.name && this.peek(1).v === '(') {
        const nameTok = this.next();
        const params = this.parseParams();
        while (!this.at('{') && this.peek().k !== 'eof') this.next();
        const body = this.parseBlock();
        cls.ctors.push({ params, body, line: nameTok.line });
        return;
      }
      const base = this.parseType();
      const nameTok = this.expectId();
      if (this.at('(')) {
        const params = this.parseParams();
        while (!this.at('{') && this.peek().k !== 'eof') this.next(); // throws 等
        const body = this.parseBlock();
        const m = { name: nameTok.v, params, body, retType: base.type, line: nameTok.line };
        cls.methods[nameTok.v] = m;
        if (nameTok.v === 'main') prog.entry = m;
        if (isStatic || cls.name === 'Main') prog.funcs[nameTok.v] = m;
        return;
      }
      const decls = this.parseDeclarators(base.type, base.isArray, nameTok, base.isPtr, base.isRef);
      this.expect(';');
      for (const d of decls) cls.fields.push({ name: d.name, type: base.type, isArray: d.isArray, isPtr: d.isPtr, init: d.init });
    }

    parseStructFields(prog) {
      const fields = [];
      while (!this.at('}') && this.peek().k !== 'eof') {
        const base = this.parseType();
        while (true) {
          let isPtr = base.isPtr;
          while (this.at('*') || this.at('&')) { if (this.at('*')) { this.next(); isPtr = true; } else { this.next(); } }
          const nm = this.expectId();
          let isArray = base.isArray;
          while (this.at('[')) { this.next(); if (!this.at(']')) this.parseAssignment(true); this.expect(']'); isArray = true; }
          fields.push({ name: nm.v, type: base.type, isArray, isPtr, line: nm.line });
          if (this.at(',')) { this.next(); continue; }
          break;
        }
        this.expect(';');
      }
      return fields;
    }

    parseCppClass(prog) {
      const tok = this.next(); // class
      const nameTok = this.expectId();
      let parent = null;
      if (this.at(':')) {
        this.next();
        if (this.isId('public') || this.isId('private')) this.next();
        parent = this.expectId().v;
      }
      this.expect('{');
      const cls = { name: nameTok.v, parent, fields: [], methods: {}, ctors: [], line: nameTok.line };
      prog.classes[nameTok.v] = cls;
      this.typeNames.add(nameTok.v);
      while (!this.at('}') && this.peek().k !== 'eof') {
        if (this.isId('public') || this.isId('private') || this.isId('protected')) {
          this.next();
          if (this.at(':')) this.next();
          continue;
        }
        if (this.at(';')) { this.next(); continue; }
        if (this.isId('~')) { while (!this.at('{') && !this.at(';') && this.peek().k !== 'eof') this.next(); if (this.at('{')) this.parseBlock(); else this.next(); continue; }
        if (this.peek().k === 'id' && this.peek().v === nameTok.v && this.peek(1).v === '(') {
          const cname = this.next();
          const params = this.parseParams();
          while (!this.at('{') && this.peek().k !== 'eof') this.next();
          const body = this.parseBlock();
          cls.ctors.push({ params, body, line: cname.line });
          continue;
        }
        const base = this.parseType();
        const nm = this.expectId();
        if (this.at('(')) {
          const params = this.parseParams();
          while (!this.at('{') && this.peek().k !== 'eof') this.next();
          const body = this.parseBlock();
          cls.methods[nm.v] = { name: nm.v, params, body, retType: base.type, line: nm.line };
          continue;
        }
        const decls = this.parseDeclarators(base.type, base.isArray, nm, base.isPtr, base.isRef);
        this.expect(';');
        for (const d of decls) cls.fields.push({ name: d.name, type: base.type, isArray: d.isArray, isPtr: d.isPtr, init: d.init });
      }
      this.expect('}');
      if (this.at(';')) this.next();
    }

    parseCTop(prog) {
      if (this.isId('using')) {
        while (!this.at(';') && this.peek().k !== 'eof') this.next();
        if (this.at(';')) this.next();
        return;
      }
      if (this.isId('typedef')) {
        this.next();
        if (this.isId('struct')) {
          this.next();
          let nm = null;
          if (this.peek().k === 'id' && this.peek(1).v === '{') nm = this.next().v;
          this.expect('{');
          const fields = this.parseStructFields(prog);
          this.expect('}');
          let alias = null;
          if (this.peek().k === 'id') alias = this.next().v;
          this.expect(';');
          const finalName = nm || alias;
          if (!finalName) throw new LangError('typedef struct 需要一个名字', this.peek().line);
          prog.structs[finalName] = fields;
          this.typeNames.add(finalName);
          if (alias && alias !== finalName) { prog.aliases[alias] = finalName; this.typeNames.add(alias); }
          return;
        }
        while (!this.at(';') && this.peek().k !== 'eof') this.next();
        if (this.at(';')) this.next();
        return;
      }
      if (this.isId('struct')) {
        const save = this.p;
        this.next();
        const nm = this.expectId();
        this.typeNames.add(nm.v);
        if (this.at('{')) {
          this.next();
          prog.structs[nm.v] = this.parseStructFields(prog);
          this.expect('}');
          while (!this.at(';') && this.peek().k !== 'eof') this.next();
          if (this.at(';')) this.next();
          return;
        }
        // 例如 struct Node *createNode(...)：不是结构体定义，回到函数声明解析
        this.p = save;
      }
      if (this.isId('class') && this.lang !== 'java') { this.parseCppClass(prog); return; }
      if (this.at(';')) { this.next(); return; }
      const base = this.parseType();
      if (this.peek().k === 'id' && this.peek().v === 'operator') {
        while (!this.at('{') && this.peek().k !== 'eof') this.next();
        if (this.at('{')) this.parseBlock();
        return;
      }
      const nameTok = this.expectId();
      if (this.at('(')) {
        const params = this.parseParams();
        const body = this.parseBlock();
        prog.funcs[nameTok.v] = { name: nameTok.v, params, body, retType: base.type, line: nameTok.line };
        if (nameTok.v === 'main') prog.entry = prog.funcs[nameTok.v];
        return;
      }
      const decls = this.parseDeclarators(base.type, base.isArray, nameTok, base.isPtr, base.isRef);
      this.expect(';');
      prog.globals.push({ type: 'var', base: base.type, rawType: base.raw, decls, line: base.line });
    }

    parseStatement() {
      const tok = this.peek();
      if (this.at('{')) return this.parseBlock();
      if (this.at(';')) { this.next(); return { type: 'empty', line: tok.line }; }
      if (this.isId('if')) {
        this.next(); this.expect('(');
        const cond = this.parseExpr(true);
        this.expect(')');
        const thenB = this.parseStatement();
        let elseB = null;
        if (this.isId('else')) { this.next(); elseB = this.parseStatement(); }
        return { type: 'if', cond, thenB, elseB, line: tok.line };
      }
      if (this.isId('try') && this.lang === 'java') return this.parseJavaTry();
      if (this.isId('throw') && this.lang === 'java') {
        this.next();
        const exc = this.parseExpr(true);
        this.expect(';');
        return { type: 'throw', exc, line: tok.line };
      }
      if (this.isId('while')) {
        this.next(); this.expect('(');
        const cond = this.parseExpr(true);
        this.expect(')');
        const body = this.parseStatement();
        return { type: 'while', cond, body, line: tok.line };
      }
      if (this.isId('do')) {
        this.next();
        const body = this.parseStatement();
        if (!this.isId('while')) throw new LangError('语法错误：do 语句缺少 while', tok.line);
        this.next(); this.expect('(');
        const cond = this.parseExpr(true);
        this.expect(')'); this.expect(';');
        return { type: 'dowhile', cond, body, line: tok.line };
      }
      if (this.isId('for')) return this.parseFor();
      if (this.isId('switch')) return this.parseSwitch();
      if (this.isId('return')) {
        this.next();
        let val = null;
        if (!this.at(';')) val = this.parseExpr(true);
        this.expect(';');
        return { type: 'return', value: val, line: tok.line };
      }
      if (this.isId('break')) { this.next(); this.expect(';'); return { type: 'break', line: tok.line }; }
      if (this.isId('continue')) { this.next(); this.expect(';'); return { type: 'continue', line: tok.line }; }
      // C++ cout
      if (this.isId('cout') || (this.isId('std') && this.peek(1).v === '::' && this.peek(2).v === 'cout')) {
        if (this.isId('std')) { this.next(); this.next(); }
        this.next(); // cout
        const items = [];
        while (this.at('<<')) {
          this.next();
          if (this.isId('endl')) { this.next(); items.push({ type: 'endl', line: tok.line }); }
          else items.push(this.parseExpr(false));
        }
        this.expect(';');
        return { type: 'print', items, newline: false, line: tok.line };
      }
      // C++ cin >> a >> b;
      if (this.isId('cin') || (this.isId('std') && this.peek(1).v === '::' && this.peek(2).v === 'cin')) {
        if (this.isId('std')) { this.next(); this.next(); }
        this.next(); // cin
        const targets = [];
        while (this.at('>>')) {
          this.next();
          targets.push(this.parsePostfix());
        }
        if (!targets.length) throw new LangError('cin 后面需要用 >> 指定要读入的变量，例如 cin >> n;', tok.line);
        this.expect(';');
        return { type: 'cin', targets, line: tok.line };
      }
      // Java System.out.print / println
      if (this.isId('System') && this.peek(1).v === '.' && this.peek(2).v === 'out' && this.peek(3).v === '.' &&
        (this.peek(4).v === 'println' || this.peek(4).v === 'print')) {
        this.next(); this.next(); this.next(); this.next();
        const fn = this.next().v;
        const args = this.parseArgs();
        this.expect(';');
        return { type: 'print', items: args, newline: fn === 'println', line: tok.line };
      }
      if (this.isDeclStart(tok)) return this.parseVarDecl(true);
      const expr = this.parseExpr(true);
      this.expect(';');
      return { type: 'expr', expr, line: tok.line };
    }

    parseJavaTry() {
      const tok = this.next(); // try
      const body = this.parseBlock();
      const catches = [];
      let finalB = null;
      while (this.isId('catch')) {
        const ct = this.next();
        this.expect('(');
        const typeName = this.expectId().v;
        while (this.at('|')) { this.next(); this.expectId(); }
        const varName = this.expectId().v;
        this.expect(')');
        const cbody = this.parseBlock();
        catches.push({ typeName, varName, body: cbody, line: ct.line });
      }
      if (this.isId('finally')) { this.next(); finalB = this.parseBlock(); }
      if (!catches.length && !finalB) throw new LangError('try 语句至少需要 catch 或 finally', tok.line);
      return { type: 'try', body, catches, finalB, line: tok.line };
    }

    parseFor() {
      const tok = this.next(); // for
      this.expect('(');
      let init = null, cond = null, update = null, forEach = null;
      if (this.isDeclStart(this.peek())) {
        const save = this.p;
        const base = this.parseType();
        const nameTok = this.peek();
        if (nameTok.k === 'id' && this.peek(1).v === ':') {
          this.next(); this.next();
          const iterable = this.parseExpr(true);
          this.expect(')');
          const body = this.parseStatement();
          forEach = { varName: nameTok.v, varType: base.type, isArray: base.isArray, iterable, body };
          return { type: 'foreach', ...forEach, line: tok.line };
        }
        this.p = save;
        init = this.parseVarDecl(false);
        this.expect(';');
      } else {
        if (!this.at(';')) init = { type: 'expr', expr: this.parseExpr(true), line: tok.line };
        this.expect(';');
      }
      if (!this.at(';')) cond = this.parseExpr(true);
      this.expect(';');
      if (!this.at(')')) update = this.parseExpr(true);
      this.expect(')');
      const body = this.parseStatement();
      return { type: 'for', init, cond, update, body, line: tok.line };
    }

    parseSwitch() {
      const tok = this.next(); // switch
      this.expect('(');
      const disc = this.parseExpr(true);
      this.expect(')');
      this.expect('{');
      const cases = [];
      while (!this.at('}') && this.peek().k !== 'eof') {
        let test = null;
        if (this.isId('case')) {
          this.next();
          test = this.parseExpr(true);
          this.expect(':');
        } else if (this.isId('default')) {
          this.next();
          this.expect(':');
        } else {
          throw new LangError('语法错误：switch 中此处应为 case 或 default', this.peek().line);
        }
        const body = [];
        while (!this.at('}') && !this.isId('case') && !this.isId('default') && this.peek().k !== 'eof') {
          body.push(this.parseStatement());
        }
        cases.push({ test, body });
      }
      this.expect('}');
      return { type: 'switch', disc, cases, line: tok.line };
    }

    parseArgs() {
      this.expect('(');
      const args = [];
      if (!this.at(')')) {
        while (true) {
          args.push(this.parseExpr(true));
          if (this.at(',')) { this.next(); continue; }
          break;
        }
      }
      this.expect(')');
      return args;
    }

    // 表达式：赋值 → 三目 → 二元优先级爬升
    parseExpr(allowShift) {
      return this.parseAssignment(allowShift);
    }

    parseAssignment(allowShift) {
      const left = this.parseTernary(allowShift);
      const tok = this.peek();
      if (tok.k === 'op' && ASSIGN_OPS.has(tok.v)) {
        this.next();
        const right = this.parseAssignment(allowShift);
        return { type: 'assign', op: tok.v, left, right, line: tok.line };
      }
      return left;
    }

    parseTernary(allowShift) {
      const cond = this.parseBinary(allowShift === false ? 9 : 1);
      if (this.at('?')) {
        this.next();
        const a = this.parseAssignment(allowShift);
        this.expect(':');
        const b = this.parseAssignment(allowShift);
        return { type: 'ternary', cond, a, b, line: cond.line };
      }
      return cond;
    }

    parseBinary(minPrec) {
      let left = this.parseUnary();
      while (true) {
        const tok = this.peek();
        const prec = tok.k === 'op' ? BIN_PREC[tok.v] : undefined;
        if (prec === undefined || prec < minPrec) break;
        this.next();
        const right = this.parseBinary(prec + 1);
        left = { type: 'binary', op: tok.v, left, right, line: tok.line };
      }
      return left;
    }

    looksLikeCast() {
      if (!this.at('(')) return false;
      const a = this.peek(1);
      if (!a || a.k !== 'id') return false;
      if (!this.isTypeName(a.v) && !['unsigned', 'signed'].includes(a.v)) return false;
      let j = 2;
      while (this.peek(j).v === '*' || this.peek(j).v === '&') j++;
      return this.peek(j).v === ')';
    }

    parseUnary() {
      const tok = this.peek();
      if (tok.k === 'op' && ['-', '+', '!', '~', '&', '*'].includes(tok.v)) {
        this.next();
        return { type: 'unary', op: tok.v, expr: this.parseUnary(), line: tok.line };
      }
      if (tok.k === 'op' && (tok.v === '++' || tok.v === '--')) {
        this.next();
        return { type: 'update', op: tok.v, target: this.parseUnary(), prefix: true, line: tok.line };
      }
      if (this.looksLikeCast()) {
        this.next();
        const base = this.parseType();
        this.expect(')');
        return { type: 'cast', to: base.type, expr: this.parseUnary(), line: tok.line };
      }
      return this.parsePostfix();
    }

    parsePostfix() {
      let node = this.parsePrimary();
      while (true) {
        const tok = this.peek();
        if (this.at('(')) {
          const args = this.parseArgs();
          node = { type: 'call', callee: node, args, line: tok.line };
        } else if (this.at('[')) {
          this.next();
          const index = this.parseExpr(true);
          this.expect(']');
          node = { type: 'index', obj: node, index, line: tok.line };
        } else if (this.at('.') || this.at('->')) {
          const arrow = this.at('->');
          this.next();
          const prop = this.expectId();
          if (this.at('(')) {
            const args = this.parseArgs();
            node = { type: 'method', obj: node, name: prop.v, args, line: tok.line };
          } else {
            node = { type: 'member', obj: node, prop: prop.v, arrow, line: tok.line };
          }
        } else if (this.at('++') || this.at('--')) {
          this.next();
          node = { type: 'update', op: tok.v, target: node, prefix: false, line: tok.line };
        } else break;
      }
      return node;
    }

    parsePrimary() {
      const tok = this.next();
      if (tok.k === 'num') return { type: 'lit', value: tok.v, float: tok.float, line: tok.line };
      if (tok.k === 'str' || tok.k === 'char') return { type: 'lit', value: tok.v, line: tok.line };
      if (tok.k === 'id') {
        if (tok.v === 'true') return { type: 'lit', value: true, line: tok.line };
        if (tok.v === 'false') return { type: 'lit', value: false, line: tok.line };
        if (tok.v === 'null' || tok.v === 'NULL' || tok.v === 'nullptr') return { type: 'lit', value: null, line: tok.line };
        if (tok.v === 'new' && this.lang === 'java') {
          const base = this.parseType();
          if (this.at('[')) {
            this.next();
            if (this.at(']')) {
              this.next();
              let elems = null;
              if (this.at('{')) elems = this.parseArrayLiteral();
              return { type: 'newarray', base: base.type, size: null, elems, line: base.line };
            }
            const size = this.parseAssignment(true);
            this.expect(']');
            return { type: 'newarray', base: base.type, size, elems: null, line: base.line };
          }
          const args = this.at('(') ? this.parseArgs() : [];
          if (base.raw === 'Scanner') return { type: 'newscanner', args, line: base.line };
          return { type: 'newobj', cls: base.raw || base.type, args, line: base.line };
        }
        if (tok.v === 'struct' && this.peek().k === 'id') {
          const nm = this.next();
          return { type: 'id', name: 'struct ' + nm.v, line: tok.line };
        }
        if (tok.v === 'std' && this.at('::')) { this.next(); return this.parsePrimary(); }
        return { type: 'id', name: tok.v, line: tok.line };
      }
      if (tok.v === '(') {
        const e = this.parseExpr(true);
        this.expect(')');
        return e;
      }
      throw new LangError(`语法错误：意外的符号 “${tok.v}”`, tok.line);
    }
  }

  /* ---------------- 运行环境 ---------------- */
  const SIG_RETURN = 'return', SIG_BREAK = 'break', SIG_CONTINUE = 'continue';
  class Signal { constructor(type, value) { this.type = type; this.value = value; } }
  class LangException extends Error {
    constructor(jtype, message, line) { super(message); this.name = 'LangException'; this.jtype = jtype; this.jmessage = message; this.line = line || 0; }
  }
  function makePtr(get, set, extra) {
    const p = { __ptr: true, get, set };
    if (extra) Object.assign(p, extra);
    return p;
  }
  function derefPtr(v, line) {
    if (v === null || v === undefined) throw new LangError('空指针：这个指针目前指向 NULL，不能读取它指向的内容', line);
    if (v && v.__ptr) return v.get();
    return v;
  }
  function structInfoOf(node, env, rt) {
    if (!node || node.type !== 'id') return null;
    const holder = env.resolve(node.name);
    if (!holder) return null;
    const cell = holder.vars.get(node.name);
    if (cell && cell.type && rt.structs && rt.structs[cell.type]) return cell.type;
    return null;
  }
  function ensureStructPtr(ptr, hintType, rt, line) {
    if (ptr === null || ptr === undefined) throw new LangError('空指针：这个指针目前指向 NULL，不能通过它访问成员（请先 malloc 或指向一个变量）', line);
    if (!ptr.__ptr) return ptr;
    let v = null;
    if (ptr.__mptr) { v = ptr.target || null; }
    else { v = ptr.get(); }
    if (v === null || v === undefined) {
      const t = ptr.structType || hintType;
      if (t && rt.structs && rt.structs[t]) {
        v = makeStructVal(t, rt);
        if (ptr.__mptr) ptr.target = v; else ptr.set(v);
      } else {
        throw new LangError('空指针：这个指针目前指向 NULL，不能通过它访问成员（请先 malloc 或指向一个变量）', line);
      }
    }
    if (v && v.__ptr) return ensureStructPtr(v, hintType, rt, line);
    return v;
  }
  function defaultValue2(type, isArray, isPtr, rt) {
    if (isPtr) return null;
    return defaultValue(type, isArray, rt);
  }
  function coerceField(f, v, rt) {
    if (f.isPtr) return v;
    if (f.isArray) {
      if (typeof v === 'string') return Array.from(v);
      return Array.isArray(v) ? v : [];
    }
    if (f.type && rt.structs && rt.structs[f.type]) return v;
    return coerce(v, f.type, false);
  }
  function fillStruct(obj, initNode, env, rt, write) {
    if (!initNode || initNode.type !== 'arraylit') return obj;
    const fields = (rt.structs[obj.__struct]) || [];
    initNode.elems.forEach((el, i) => {
      const f = fields[i]; if (!f) return;
      let v;
      if (el.type === 'arraylit') v = el.elems.map(x => evalExpr(x, env, rt, write));
      else v = evalExpr(el, env, rt, write);
      obj.fields[f.name] = coerceField(f, v, rt);
    });
    return obj;
  }

  function findClass(rt, name) {
    if (rt.classes && rt.classes[name]) return rt.classes[name];
    return null;
  }
  function classFields(rt, clsName) {
    const out = [];
    let chain = [];
    let c = clsName;
    while (c && rt.classes[c]) { chain.push(rt.classes[c]); c = rt.classes[c].parent; }
    chain.reverse();
    for (const cls of chain) for (const f of cls.fields) out.push(f);
    return out;
  }
  function buildObjectEnv(obj, rt, ownerClsName) {
    const env = new Env(rt.globalEnv);
    const fields = classFields(rt, obj.cls || obj.__cls || ownerClsName);
    for (const f of fields) {
      if (!(f.name in obj.fields)) obj.fields[f.name] = defaultValue2(f.type, f.isArray, f.isPtr, rt);
      const cell = makeProxyCell(
        () => obj.fields[f.name],
        (v) => { obj.fields[f.name] = coerceField(f, v, rt); },
        f.type, f.isArray
      );
      env.vars.set(f.name, cell);
    }
    env.define('this', obj);
    return env;
  }
  function execMethodBody(params, body, args, baseEnv, rt, write, callLine, depthGuard) {
    if (++rt.depth > 400) throw new LangError('运行错误：递归调用层级过深', callLine);
    const env = new Env(baseEnv);
    params.forEach((p, i) => {
      if (p.isRef && args[i] && args[i].__cell) { env.vars.set(p.name, args[i].cell); return; }
      const rawV = i < args.length ? (args[i] && args[i].__cell ? args[i].cell.value : args[i]) : undefined;
      const v = rawV === undefined ? defaultValue2(p.type, p.isArray, p.isPtr, rt) : rawV;
      env.define(p.name, p.isPtr ? v : coerce(v, p.type, p.isArray), p.type, p.isArray, p.isPtr);
    });
    try {
      execStmt(body, env, rt, write);
      return defaultValue(body.__retType || 'int', false, rt);
    } catch (e) {
      if (e instanceof Signal && e.type === SIG_RETURN) return e.value === undefined ? null : e.value;
      throw e;
    } finally {
      rt.depth--;
    }
  }

  function coerce(value, type, isArray) {
    if (isArray) return value;
    switch (type) {
      case 'int': {
        if (typeof value === 'boolean') return value ? 1 : 0;
        if (typeof value === 'string') { const n = Number(value); return isNaN(n) ? (value.charCodeAt(0) || 0) : Math.trunc(n); }
        const num = Number(value);
        return isNaN(num) ? 0 : Math.trunc(num);
      }
      case 'double': { const num = Number(value); return isNaN(num) ? 0 : num; }
      case 'bool': return Boolean(value);
      case 'char': return typeof value === 'number' ? String.fromCharCode(value) : (String(value)[0] || '');
      case 'string': return value === null || value === undefined ? 'null' : String(value);
      default: return value;
    }
  }

  function makeMapVal() { return { __map: true, entries: new Map() }; }
  function makeStructVal(name, rt) {
    const fields = (rt.structs && rt.structs[name]) || [];
    const obj = { __struct: name, fields: {} };
    for (const f of fields) {
      obj.fields[f.name] = f.isArray ? [] : (f.isPtr ? null : (f.type === 'string' ? '' : defaultValue(f.type, false, rt)));
    }
    return obj;
  }
  function defaultValue(type, isArray, rt) {
    if (isArray) return [];
    if (type === 'string') return '';
    if (type === 'double' || type === 'int') return 0;
    if (type === 'bool') return false;
    if (type === 'char') return '\0';
    if (type === 'vector') return [];
    if (type === 'map') return makeMapVal();
    if (type === 'FILE' || type === 'Object') return null;
    if (rt && rt.structs && rt.structs[type]) return makeStructVal(type, rt);
    return 0;
  }

  class Env {
    constructor(parent) { this.parent = parent || null; this.vars = new Map(); }
    define(name, value, type, isArray, isPtr, isRef) { this.vars.set(name, { value, type, isArray: !!isArray, isPtr: !!isPtr, isRef: !!isRef }); }
    resolve(name) {
      let e = this;
      while (e) { if (e.vars.has(name)) return e; e = e.parent; }
      return null;
    }
    get(name, line) {
      const e = this.resolve(name);
      if (!e) {
        if (name === 'this' || name === 'super') throw new LangError(`“${name}” 只能在类的方法中使用`, line);
        throw new LangError(`使用了未定义的变量 “${name}”`, line);
      }
      const cell = e.vars.get(name);
      if (cell && cell.isRef && cell.refCell) return cell.refCell.value;
      return cell.value;
    }
    cell(name, line) {
      const e = this.resolve(name);
      if (!e) throw new LangError(`使用了未定义的变量 “${name}”`, line);
      return e.vars.get(name);
    }
  }
  function makeProxyCell(get, set, type, isArray) {
    const cell = { type: type || 'int', isArray: !!isArray };
    Object.defineProperty(cell, 'value', { get, set, enumerable: true, configurable: true });
    return cell;
  }

  function cFormat(fmt, args) {
    let out = '';
    let argIdx = 0;
    for (let p = 0; p < fmt.length; p++) {
      const ch = fmt[p];
      if (ch !== '%') { out += ch; continue; }
      if (fmt[p + 1] === '%') { out += '%'; p++; continue; }
      const m = /^%([-+ 0#]*)(\d+)?(?:\.(\d+))?([diuoxXfFeEgGcs])/.exec(fmt.slice(p));
      if (!m) { out += '%'; continue; }
      p += m[0].length - 1;
      const flags = m[1] || '';
      const width = m[2] ? parseInt(m[2], 10) : 0;
      const prec = m[3] !== undefined ? parseInt(m[3], 10) : null;
      const spec = m[4];
      let val = args[argIdx++];
      let s;
      if (spec === 'd' || spec === 'i' || spec === 'u') {
        s = String(Math.trunc(Number(val) || 0));
        if (prec !== null) s = s.padStart(prec, '0');
      } else if (spec === 'f' || spec === 'F') {
        s = (Number(val) || 0).toFixed(prec === null ? 6 : prec);
      } else if (spec === 'e' || spec === 'E') {
        s = (Number(val) || 0).toExponential(prec === null ? 6 : prec);
        if (spec === 'E') s = s.toUpperCase();
      } else if (spec === 'g' || spec === 'G') {
        s = String(Number(val));
      } else if (spec === 'x') {
        s = (Math.trunc(Number(val) || 0) >>> 0).toString(16);
      } else if (spec === 'X') {
        s = (Math.trunc(Number(val) || 0) >>> 0).toString(16).toUpperCase();
      } else if (spec === 'o') {
        s = (Math.trunc(Number(val) || 0) >>> 0).toString(8);
      } else if (spec === 'c') {
        s = typeof val === 'number' ? String.fromCharCode(val) : (String(val)[0] || '');
      } else if (spec === 's') {
        s = Array.isArray(val) ? val.join('') : (val === null || val === undefined ? '' : String(val));
        if (prec !== null) s = s.slice(0, prec);
      } else s = String(val);
      if (width > s.length) {
        if (flags.includes('-')) s = s.padEnd(width, ' ');
        else if (flags.includes('0') && 'fFeEgGdioxX'.includes(spec)) {
          const neg = s[0] === '-';
          s = (neg ? '-' : '') + s.replace('-', '').padStart(width - (neg ? 1 : 0), '0');
        } else s = s.padStart(width, ' ');
      }
      out += s;
    }
    return out;
  }

  function formatCppValue(v) {
    if (Array.isArray(v)) return v.join(' ');
    if (v === null || v === undefined) return '';
    if (typeof v === 'boolean') return v ? '1' : '0';
    return String(v);
  }

  /* ---------------- 标准输入（练习场 / 练习测试用） ---------------- */
  function readStdinToken(rt) {
    const s = rt.stdin || '';
    let p = rt.stdinPos || 0;
    while (p < s.length && /\s/.test(s[p])) p++;
    if (p >= s.length) { rt.stdinPos = p; return null; }
    const start = p;
    while (p < s.length && !/\s/.test(s[p])) p++;
    rt.stdinPos = p;
    return s.slice(start, p);
  }
  function readStdinLine(rt) {
    const s = rt.stdin || '';
    let p = rt.stdinPos || 0;
    if (p < s.length && s[p] === '\r') p++;
    if (p < s.length && s[p] === '\n') { rt.stdinPos = p + 1; return ''; }
    let end = s.indexOf('\n', p);
    if (end < 0) { const line = s.slice(p).replace(/\r$/, ''); rt.stdinPos = s.length; return line; }
    const line = s.slice(p, end).replace(/\r$/, '');
    rt.stdinPos = end + 1;
    return line;
  }
  function readStdinChar(rt) {
    const s = rt.stdin || '';
    const p = rt.stdinPos || 0;
    if (p >= s.length) return -1;
    rt.stdinPos = p + 1;
    return s.charCodeAt(p);
  }
  function scannerCall(name, line, rt) {
    switch (name) {
      case 'nextInt': {
        const tok = readStdinToken(rt);
        if (tok === null) throw new LangError('Scanner 需要读取一个整数，但标准输入已经读完（请在「自由练习场」下方补充标准输入）', line);
        const v = parseInt(tok, 10);
        if (isNaN(v)) throw new LangError(`Scanner.nextInt() 无法把 “${tok}” 读成整数`, line);
        return v;
      }
      case 'nextDouble': case 'nextFloat': {
        const tok = readStdinToken(rt);
        if (tok === null) throw new LangError('Scanner 需要读取一个数字，但标准输入已经读完（请在「自由练习场」下方补充标准输入）', line);
        const v = parseFloat(tok);
        if (isNaN(v)) throw new LangError(`Scanner.${name}() 无法把 “${tok}” 读成小数`, line);
        return v;
      }
      case 'next': {
        const tok = readStdinToken(rt);
        if (tok === null) throw new LangError('Scanner 需要读取一个字符串，但标准输入已经读完（请在「自由练习场」下方补充标准输入）', line);
        return tok;
      }
      case 'nextLine': return readStdinLine(rt);
      case 'hasNext': case 'hasNextInt': case 'hasNextDouble': {
        const save = rt.stdinPos || 0;
        const tok = readStdinToken(rt);
        rt.stdinPos = save;
        if (tok === null) return false;
        if (name === 'hasNextInt') return !isNaN(parseInt(tok, 10));
        if (name === 'hasNextDouble') return !isNaN(parseFloat(tok));
        return true;
      }
      default:
        throw new LangError(`Scanner 暂不支持方法 “${name}”，本教学环境支持 nextInt / nextDouble / next / nextLine / hasNext 系列`, line);
    }
  }
  function setScanTarget(argNode, value, env, rt, write, line) {
    let target = argNode;
    if (target.type === 'unary' && target.op === '&') target = target.expr;
    if (target.type === 'id') {
      const cell = env.cell(target.name, line);
      if (cell.isArray) {
        cell.value = Array.from(String(value));
        return;
      }
      cell.value = coerce(value, cell.type, false);
      return;
    }
    const lv = evalLValue(target, env, rt, write);
    lv.set(value);
  }
  function execScanf(node, env, rt, write, line) {
    if (!rt.stdin) throw new LangError('scanf 需要读取输入，但当前标准输入是空的：请到「自由练习场」下方填写标准输入，或在「动手练习」中按题目要求运行。', line);
    const fmtNode = node.args[0];
    if (!fmtNode) throw new LangError('scanf 至少需要格式字符串，例如 scanf("%d", &n);', line);
    const fmt = String(evalExpr(fmtNode, env, rt, write));
    let argIdx = 1, count = 0;
    for (let i = 0; i < fmt.length; i++) {
      if (fmt[i] !== '%') continue;
      if (fmt[i + 1] === '%') { i++; continue; }
      let j = i + 1;
      while (j < fmt.length && /[lh]/.test(fmt[j])) j++;
      const spec = fmt[j];
      if (!spec) break;
      i = j;
      if (spec === 'n') continue;
      const argNode = node.args[argIdx++];
      if (!argNode) throw new LangError('scanf 的格式符数量多于后面的变量数量', line);
      if (spec === 'd' || spec === 'i' || spec === 'u') {
        const tok = readStdinToken(rt);
        if (tok === null) break;
        const num = parseInt(tok, 10);
        if (isNaN(num)) break;
        setScanTarget(argNode, num, env, rt, write, line);
        count++;
      } else if (spec === 'f' || spec === 'e' || spec === 'g') {
        const tok = readStdinToken(rt);
        if (tok === null) break;
        const num = parseFloat(tok);
        if (isNaN(num)) break;
        setScanTarget(argNode, num, env, rt, write, line);
        count++;
      } else if (spec === 's') {
        const tok = readStdinToken(rt);
        if (tok === null) break;
        setScanTarget(argNode, tok, env, rt, write, line);
        count++;
      } else if (spec === 'c') {
        const code = readStdinChar(rt);
        if (code < 0) break;
        setScanTarget(argNode, String.fromCharCode(code), env, rt, write, line);
        count++;
      } else {
        throw new LangError(`scanf 暂不支持格式符 “%${spec}”，本教学环境支持 %d / %f / %lf / %s / %c。`, line);
      }
    }
    return count;
  }

  function runCLike(source, lang, opts) {
    const rt = {
      lang: lang || 'c',
      out: '',
      steps: 0,
      MAX_STEPS: 800000,
      MAX_OUT: 30000,
      globalEnv: null,
      funcs: {},
      depth: 0,
      stdin: opts && typeof opts.stdin === 'string' ? opts.stdin.replace(/\r\n?/g, '\n') : '',
      stdinPos: 0,
      files: new Map(),
      structs: {},
      classes: {},
      aliases: {}
    };
    const write = (s) => {
      rt.out += s;
      if (rt.out.length > rt.MAX_OUT) {
        rt.out = rt.out.slice(0, rt.MAX_OUT) + '\n…（输出内容过多，已截断）';
        throw new LangError('输出内容过多，程序已中止', 0);
      }
    };

    try {
      const tokens = tokenize(source);
      const parser = new Parser(tokens, rt.lang);
      const prog = parser.parseProgram();
      const globalEnv = new Env(null);
      rt.globalEnv = globalEnv;
      rt.funcs = prog.funcs;
      rt.structs = prog.structs || {};
      rt.classes = prog.classes || {};
      rt.aliases = prog.aliases || {};

      for (const g of prog.globals) execStmt(g, globalEnv, rt, write);

      if (!prog.entry) {
        if (rt.lang === 'java') throw new LangError('未找到 main 方法，请确认代码包含 public static void main(String[] args)', 0);
        throw new LangError('未找到 main 函数，程序需要一个 int main() 入口', 0);
      }
      callFunction(prog.entry, [], rt, write, prog.entry.line);
      return { output: rt.out, error: null };
    } catch (e) {
      if (e instanceof LangError) {
        return { output: rt.out, error: e.line ? `第 ${e.line} 行：${e.message}` : e.message };
      }
      if (e instanceof LangException) {
        return { output: rt.out, error: (e.line ? `第 ${e.line} 行：` : '') + `${e.jtype}: ${e.jmessage}` };
      }
      if (e instanceof Signal) {
        return { output: rt.out, error: '语法位置错误：return / break / continue 出现在了不允许的位置' };
      }
      if (e instanceof RangeError && /call stack/i.test(e.message)) {
        return { output: rt.out, error: '运行错误：递归层级过深（请检查递归是否有终止条件）' };
      }
      return { output: rt.out, error: '运行错误：' + ((e && e.message) || String(e)) };
    }
  }

  function callFunction(fn, args, rt, write, callLine) {
    if (++rt.depth > 400) throw new LangError('运行错误：递归调用层级过深', callLine);
    const env = new Env(rt.globalEnv);
    fn.params.forEach((p, i) => {
      const rawArg = i < args.length ? args[i] : undefined;
      if (p.isRef && rawArg && rawArg.__cell) { env.vars.set(p.name, rawArg.cell); return; }
      let v = rawArg === undefined ? defaultValue2(p.type, p.isArray, p.isPtr, rt) : (rawArg && rawArg.__cell ? rawArg.cell.value : rawArg);
      if (!p.isPtr) v = coerce(v, p.type, p.isArray);
      env.define(p.name, v, p.type, p.isArray, p.isPtr);
    });
    try {
      execStmt(fn.body, env, rt, write);
      return defaultValue(fn.retType, false);
    } catch (e) {
      if (e instanceof Signal && e.type === SIG_RETURN) {
        return e.value === undefined ? defaultValue(fn.retType, false) : e.value;
      }
      throw e;
    } finally {
      rt.depth--;
    }
  }

  function truthy(v) { return !!v; }

  function makeArrayFromInit(initNode, baseType, sizeNode, env, rt, write) {
    let arr = [];
    if (initNode && initNode.type === 'arraylit') {
      arr = initNode.elems.map(el => {
        let v;
        if (el.type === 'arraylit') v = el.elems.map(x => evalExpr(x, env, rt, write));
        else v = evalExpr(el, env, rt, write);
        if (rt && rt.structs && rt.structs[baseType]) return v;
        return coerce(v, baseType, false);
      });
      return arr;
    }
    if (initNode && initNode.type === 'newarray') {
      if (initNode.elems) return makeArrayFromInit(initNode.elems, baseType, null, env, rt, write);
      if (initNode.size) {
        const n = Math.max(0, Math.trunc(evalExpr(initNode.size, env, rt, write)));
        for (let i = 0; i < n; i++) arr.push(defaultValue(baseType, false, rt));
        return arr;
      }
      return [];
    }
    return arr;
  }

  function execStmt(node, env, rt, write) {
    if (++rt.steps > rt.MAX_STEPS) {
      throw new LangError('程序运行超时：可能是死循环（已执行超过 80 万步）', node.line);
    }
    switch (node.type) {
      case 'empty': return;
      case 'block': {
        const child = new Env(env);
        for (const st of node.body) execStmt(st, child, rt, write);
        return;
      }
      case 'var': {
        for (const d of node.decls) {
          const base = node.base;
          const isArr = d.isArray;
          const isPtr = d.isPtr;
          if (d.isRef) {
            if (!d.init) throw new LangError('引用变量必须先绑定到一个已存在的变量，例如 int &r = a;', d.line);
            const lv = evalLValue(d.init, env, rt, write);
            const cell = { type: base, isArray: isArr, isPtr: false };
            Object.defineProperty(cell, 'value', { get: () => lv.get(), set: (v) => lv.set(v), enumerable: true, configurable: true });
            env.vars.set(d.name, cell);
            continue;
          }
          if (isPtr) {
            let value = d.init ? evalExpr(d.init, env, rt, write) : null;
            if (value && value.__ptr && value.__mptr && rt.structs[base]) value.structType = base;
            env.define(d.name, value, base, false, true);
            continue;
          }
          let value;
          if (isArr) {
            if (d.init && d.init.type === 'lit' && typeof d.init.value === 'string') {
              value = Array.from(d.init.value);
            } else if (d.init) {
              value = makeArrayFromInit(d.init, base, d.dims[0], env, rt, write);
            } else if (d.dims.length && d.dims[0]) {
              const n = Math.max(0, Math.trunc(evalExpr(d.dims[0], env, rt, write)));
              value = [];
              for (let i = 0; i < n; i++) value.push(defaultValue(base, false, rt));
            } else if (base === 'char' && d.dims.length) {
              value = [];
            } else if (rt.structs[base] && d.dims.length && d.dims[0]) {
              const n = Math.max(0, Math.trunc(evalExpr(d.dims[0], env, rt, write)));
              value = [];
              for (let i = 0; i < n; i++) value.push(makeStructVal(base, rt));
            } else {
              value = [];
            }
          } else if (d.ctorArgs) {
            const args = d.ctorArgs.map(a => evalExpr(a, env, rt, write));
            value = instantiateCpp(base, args, rt, write, d.line);
          } else if (d.init) {
            if (d.init.type === 'arraylit' && rt.structs[base]) {
              value = makeStructVal(base, rt);
              fillStruct(value, d.init, env, rt, write);
            } else if (d.init.type === 'arraylit' || d.init.type === 'newarray') {
              value = makeArrayFromInit(d.init, base, null, env, rt, write);
            } else {
              const v = evalExpr(d.init, env, rt, write);
              value = (v === null) ? null : coerce(v, base, false);
            }
          } else {
            if (rt.classes[base] && rt.lang !== 'java') value = instantiateCpp(base, [], rt, write, d.line);
            else value = defaultValue(base, false, rt);
          }
          env.define(d.name, value, base, isArr, false);
        }
        return;
      }
      case 'expr': evalExpr(node.expr, env, rt, write); return;
      case 'print': {
        let s = '';
        for (const item of node.items) {
          if (item.type === 'endl') { s += '\n'; continue; }
          const v = evalExpr(item, env, rt, write);
          s += rt.lang === 'java' ? (v === null ? 'null' : String(v)) : formatCppValue(v);
        }
        if (node.newline) s += '\n';
        write(s);
        return;
      }
      case 'if': {
        if (truthy(evalExpr(node.cond, env, rt, write))) execStmt(node.thenB, env, rt, write);
        else if (node.elseB) execStmt(node.elseB, env, rt, write);
        return;
      }
      case 'while': {
        while (truthy(evalExpr(node.cond, env, rt, write))) {
          if (++rt.steps > rt.MAX_STEPS) throw new LangError('程序运行超时：可能是死循环（已执行超过 80 万步）', node.line);
          try { execStmt(node.body, env, rt, write); }
          catch (e) {
            if (e instanceof Signal && e.type === SIG_BREAK) break;
            if (e instanceof Signal && e.type === SIG_CONTINUE) continue;
            throw e;
          }
        }
        return;
      }
      case 'dowhile': {
        do {
          if (++rt.steps > rt.MAX_STEPS) throw new LangError('程序运行超时：可能是死循环（已执行超过 80 万步）', node.line);
          let brk = false;
          try { execStmt(node.body, env, rt, write); }
          catch (e) {
            if (e instanceof Signal && e.type === SIG_BREAK) brk = true;
            else if (e instanceof Signal && e.type === SIG_CONTINUE) { /* next cond */ }
            else throw e;
          }
          if (brk) break;
        } while (truthy(evalExpr(node.cond, env, rt, write)));
        return;
      }
      case 'for': {
        const loopEnv = new Env(env);
        if (node.init) execStmt(node.init, loopEnv, rt, write);
        while (true) {
          if (node.cond && !truthy(evalExpr(node.cond, loopEnv, rt, write))) break;
          if (++rt.steps > rt.MAX_STEPS) throw new LangError('程序运行超时：可能是死循环（已执行超过 80 万步）', node.line);
          let brk = false, cont = false;
          try { execStmt(node.body, loopEnv, rt, write); }
          catch (e) {
            if (e instanceof Signal && e.type === SIG_BREAK) brk = true;
            else if (e instanceof Signal && e.type === SIG_CONTINUE) cont = true;
            else throw e;
          }
          if (brk) break;
          if (!cont && node.update) { /* fallthrough to update */ }
          if (node.update) evalExpr(node.update, loopEnv, rt, write);
        }
        return;
      }
      case 'foreach': {
        const it = evalExpr(node.iterable, env, rt, write);
        const list = typeof it === 'string' ? Array.from(it) : (Array.isArray(it) ? it : []);
        for (const v of list) {
          if (++rt.steps > rt.MAX_STEPS) throw new LangError('程序运行超时：可能是死循环', node.line);
          const inner = new Env(env);
          inner.define(node.varName, coerce(v, node.varType, node.isArray), node.varType, node.isArray);
          let brk = false;
          try { execStmt(node.body, inner, rt, write); }
          catch (e) {
            if (e instanceof Signal && e.type === SIG_BREAK) brk = true;
            else if (e instanceof Signal && e.type === SIG_CONTINUE) { /* next */ }
            else throw e;
          }
          if (brk) break;
        }
        return;
      }
      case 'switch': {
        const dv = evalExpr(node.disc, env, rt, write);
        let matched = false, brk = false;
        for (const c of node.cases) {
          if (!matched) {
            if (c.test === null) { matched = true; }
            else if (evalExpr(c.test, env, rt, write) == dv) { matched = true; }
          }
          if (!matched) continue;
          try {
            for (const st of c.body) execStmt(st, env, rt, write);
          } catch (e) {
            if (e instanceof Signal && e.type === SIG_BREAK) { brk = true; }
            else throw e;
          }
          if (brk) break;
        }
        return;
      }
      case 'cin': {
        if (!rt.stdin) throw new LangError('cin 需要读取输入，但当前标准输入是空的：请到「自由练习场」下方填写标准输入，或在「动手练习」中按题目要求运行。', node.line);
        for (const target of node.targets) {
          const tok = readStdinToken(rt);
          if (tok === null) throw new LangError('cin 需要读入更多数据，但标准输入已经读完了（请在标准输入里补充内容）', node.line);
          if (target.type === 'id') {
            const cell = env.cell(target.name, node.line);
            if (cell.type === 'string') cell.value = tok;
            else if (cell.type === 'double') cell.value = Number(tok);
            else if (cell.type === 'char') cell.value = tok[0] || '';
            else if (cell.type === 'bool') cell.value = (tok === '1' || tok === 'true');
            else cell.value = parseInt(tok, 10) || 0;
          } else {
            const lv = evalLValue(target, env, rt, write);
            lv.set(Number(tok));
          }
        }
        return;
      }
      case 'try': {
        let pending = null;
        try { execStmt(node.body, env, rt, write); }
        catch (raw) {
          if (raw instanceof Signal) pending = raw;
          else if (raw instanceof LangException || raw instanceof LangError) {
            const jt = raw instanceof LangException ? raw.jtype : classifyJavaError(raw.message || '');
            const msg = raw instanceof LangException ? raw.jmessage : (raw.message || '');
            const h = (node.catches || []).find(c => matchesJavaCatch(c.typeName, jt));
            if (h) {
              const ce = new Env(env);
              ce.define(h.varName, { __jexc: true, jtype: jt, message: msg });
              try { execStmt(h.body, ce, rt, write); } catch (e2) { pending = e2; }
            } else pending = raw instanceof LangException ? raw : new LangException(jt, msg, raw.line || node.line);
          } else pending = raw;
        }
        if (node.finalB) { try { execStmt(node.finalB, env, rt, write); } catch (fe) { pending = fe; } }
        if (pending) throw pending;
        return;
      }
      case 'throw': {
        const v = evalExpr(node.exc, env, rt, write);
        if (v && v.__jexc) throw new LangException(v.jtype, v.message, node.line);
        if (v instanceof LangException) throw v;
        throw new LangException('RuntimeException', typeof v === 'string' ? v : String(v), node.line);
      }
      case 'return': throw new Signal(SIG_RETURN, node.value ? evalExpr(node.value, env, rt, write) : undefined);
      case 'break': throw new Signal(SIG_BREAK);
      case 'continue': throw new Signal(SIG_CONTINUE);
      default: throw new LangError('不支持的语言结构', node.line);
    }
  }

  function classifyJavaError(msg) {
    if (/除数不能为 0|除以零/.test(msg)) return 'ArithmeticException';
    if (/下标越界/.test(msg)) return 'ArrayIndexOutOfBoundsException';
    if (/空指针/.test(msg)) return 'NullPointerException';
    if (/转换成整数|无法解析/.test(msg)) return 'NumberFormatException';
    return 'RuntimeException';
  }
  function matchesJavaCatch(catchType, jtype) {
    if (!catchType) return false;
    if (catchType === jtype) return true;
    if (catchType === 'Exception') return true;
    if (catchType === 'RuntimeException' && !/^(IOException|SQLException)/.test(jtype)) return true;
    const parents = { NumberFormatException: 'IllegalArgumentException', IllegalArgumentException: 'RuntimeException', ArithmeticException: 'RuntimeException', ArrayIndexOutOfBoundsException: 'IndexOutOfBoundsException', IndexOutOfBoundsException: 'RuntimeException', NullPointerException: 'RuntimeException' };
    let cur = jtype;
    for (let i = 0; i < 6 && cur; i++) { cur = parents[cur]; if (cur === catchType) return true; }
    return false;
  }
  function containsSuperCall(node) {
    if (!node || typeof node !== 'object') return false;
    if (node.type === 'call' && node.callee && node.callee.type === 'id' && node.callee.name === 'super') return true;
    for (const k of Object.keys(node)) {
      if (k === 'line' || k === 'type') continue;
      const v = node[k];
      if (Array.isArray(v)) { for (const it of v) if (containsSuperCall(it)) return true; }
      else if (v && typeof v === 'object') { if (containsSuperCall(v)) return true; }
    }
    return false;
  }
  function instantiateCpp(clsName, args, rt, write, line) {
    const cls = findClass(rt, clsName);
    if (!cls) throw new LangError(`未定义的类 “${clsName}”`, line);
    const obj = { __obj: true, cls: clsName, fields: {} };
    for (const f of classFields(rt, clsName)) {
      obj.fields[f.name] = defaultValue2(f.type, f.isArray, f.isPtr, rt);
      if (f.init) {
        try {
          const v = evalExpr(f.init, rt.globalEnv, rt, write);
          obj.fields[f.name] = coerceField(f, v, rt);
        } catch (e) { /* 字段默认值保持 */ }
      }
    }
    const ctor = cls.ctors.find(c => c.params.length === args.length) || (cls.ctors.length ? cls.ctors[0] : null);
    if (args.length && !ctor) throw new LangError(`类 ${clsName} 没有接收 ${args.length} 个参数的构造函数`, line);
    if (ctor) {
      const env = buildObjectEnv(obj, rt, clsName);
      env.define('__cppThis', obj);
      execMethodBody(ctor.params, ctor.body, args, env, rt, write, ctor.line || line);
    }
    return obj;
  }
  function callCppMethod(obj, name, args, rt, write, line) {
    if (!obj) throw new LangError('不能对空对象调用方法', line);
    const ownerName = obj.__obj ? obj.cls : null;
    let clsName = ownerName, fn = null;
    while (clsName && rt.classes[clsName]) {
      const c = rt.classes[clsName];
      if (c.methods[name]) { fn = c.methods[name]; break; }
      clsName = c.parent;
    }
    if (!fn) throw new LangError(`类 ${obj.cls || ''} 没有方法 “${name}”`, line);
    const env = buildObjectEnv(obj, rt, clsName);
    env.define('__cppThis', obj);
    return execMethodBody(fn.params, fn.body, args, env, rt, write, line);
  }
  function callJavaCtor(clsName, obj, args, rt, write, line, fromSuper) {
    const cls = findClass(rt, clsName);
    if (!cls) throw new LangError(`未定义的类 “${clsName}”`, line || 0);
    if (!fromSuper && cls.parent && rt.classes[cls.parent]) {
      const childWillSuper = cls.ctors.some(c => containsSuperCall(c.body));
      if (!childWillSuper) {
        const pc = rt.classes[cls.parent];
        if (pc.ctors.some(c => c.params.length === 0)) callJavaCtor(cls.parent, obj, [], rt, write, line, true);
      }
    }
    let ctor = cls.ctors.find(c => c.params.length === args.length);
    if (!ctor && cls.ctors.length) {
      if (args.length === 0) ctor = cls.ctors.find(c => c.params.every(p => p.params ? false : false));
      if (!ctor) ctor = cls.ctors[0];
    }
    if (!ctor) {
      if (args.length) throw new LangError(`类 ${clsName} 没有接收 ${args.length} 个参数的构造函数`, line);
      return;
    }
    const env = buildObjectEnv(obj, rt, clsName);
    env.define('__ctorCls', cls);
    execMethodBody(ctor.params, ctor.body, args, env, rt, write, ctor.line || line);
  }
  function instantiateJava(clsName, args, rt, write, line) {
    if (clsName === 'ArrayList' || clsName === 'List' || clsName === 'vector') return [];
    if (clsName === 'HashMap' || clsName === 'LinkedHashMap' || clsName === 'Map' || clsName === 'map') return makeMapVal();
    if (/Exception$/.test(clsName) || clsName === 'Error') {
      return { __jexc: true, jtype: clsName, message: args.length ? (typeof args[0] === 'string' ? args[0] : formatCppValue(args[0])) : '' };
    }
    const cls = findClass(rt, clsName);
    if (!cls) throw new LangError(`未定义的类 “${clsName}”：本教学环境支持课程里用 class 定义的类，以及 ArrayList / HashMap / LinkedHashMap 集合`, line);
    const obj = { __jobj: true, cls: clsName, fields: {} };
    for (const f of classFields(rt, clsName)) {
      obj.fields[f.name] = defaultValue2(f.type, f.isArray, f.isPtr, rt);
      if (f.init) { try { const v = evalExpr(f.init, rt.globalEnv, rt, write); obj.fields[f.name] = coerceField(f, v, rt); } catch (e) { /* 保持默认值 */ } }
    }
    callJavaCtor(clsName, obj, args, rt, write, line, false);
    return obj;
  }
  function callJavaMethod(obj, name, args, rt, write, line, startCls) {
    if (!obj) throw new LangError('空指针：不能在 null 对象上调用方法', line);
    let clsName = (startCls && rt.classes[startCls] && startCls !== obj.cls) ? startCls : obj.cls;
    let fn = null, owner = clsName;
    while (clsName && rt.classes[clsName]) {
      const c = rt.classes[clsName];
      if (c.methods[name]) { fn = c.methods[name]; owner = clsName; break; }
      clsName = c.parent;
    }
    if (!fn) throw new LangError(`类 ${obj.cls} 没有方法 “${name}”`, line);
    const env = buildObjectEnv(obj, rt, owner);
    env.define('__javaThis', obj);
    env.define('__cls', rt.classes[owner]);
    return execMethodBody(fn.params, fn.body, args, env, rt, write, line);
  }

  function isFloatExpr(node, env) {
    if (!node) return false;
    switch (node.type) {
      case 'lit': return !!node.float;
      case 'id': {
        const c = env.resolve(node.name);
        return !!c && c.vars.get(node.name).type === 'double';
      }
      case 'binary': return isFloatExpr(node.left, env) || isFloatExpr(node.right, env);
      case 'unary': return isFloatExpr(node.expr, env);
      case 'cast': return node.to === 'double';
      case 'ternary': return isFloatExpr(node.a, env) || isFloatExpr(node.b, env);
      case 'assign': return isFloatExpr(node.left, env);
      case 'call': {
        if (node.callee.type === 'id' && node.callee.name === 'sqrt') return true;
        if (node.callee.type === 'method') return true;
        if (node.callee.type === 'id') {
          const f = node.callee._fn || null;
          return false;
        }
        return false;
      }
      case 'index': return false;
      default: return false;
    }
  }

  function isTypeNode(node) {
    return node && node.type === 'id' && (TYPE_KEYWORDS.has(node.name) || ['int', 'double', 'char', 'string', 'Node', 'Student'].includes(node.name));
  }
  function evalCallArgs(argNodes, fn, env, rt, write) {
    return argNodes.map((a, i) => {
      const p = fn.params[i];
      if (p && p.isRef && a.type === 'id') {
        return { __cell: true, cell: env.cell(a.name, a.line) };
      }
      return evalExpr(a, env, rt, write);
    });
  }
  function getJavaStatic(objName, prop) {
    if (objName === 'Integer') {
      if (prop === 'MAX_VALUE') return 2147483647;
      if (prop === 'MIN_VALUE') return -2147483648;
    }
    if (objName === 'Math' && prop === 'PI') return Math.PI;
    return undefined;
  }
  function evalExpr(node, env, rt, write) {
    switch (node.type) {
      case 'lit': return node.value;
      case 'id': {
        if (node.name === 'super') {
          let cls = null, inst = null;
          try { cls = env.get('__ctorCls', node.line); } catch (e) { /* next */ }
          if (!cls) { try { cls = env.get('__cls', node.line); } catch (e) { /* next */ } }
          try { inst = env.get('this', node.line); } catch (e) { /* next */ }
          if (!cls || !inst) throw new LangError('super 只能在子类的方法或构造方法中使用', node.line);
          return { __superObj: true, cls, inst };
        }
        return env.get(node.name, node.line);
      }
      case 'binary': {
        const op = node.op;
        if (op === '&&') return truthy(evalExpr(node.left, env, rt, write)) && truthy(evalExpr(node.right, env, rt, write));
        if (op === '||') return truthy(evalExpr(node.left, env, rt, write)) || truthy(evalExpr(node.right, env, rt, write));
        const l = evalExpr(node.left, env, rt, write);
        const r = evalExpr(node.right, env, rt, write);
        const lf = isFloatExpr(node.left, env), rf = isFloatExpr(node.right, env);
        switch (op) {
          case '+':
            if (typeof l === 'string' || typeof r === 'string') {
              return (l === null ? 'null' : String(l)) + (r === null ? 'null' : String(r));
            }
            return l + r;
          case '-': return l - r;
          case '*': return l * r;
          case '/': {
            if (r === 0) throw new LangError('除数不能为 0', node.line);
            if (rt.lang === 'python') return l / r;
            if (lf || rf || !Number.isInteger(l) || !Number.isInteger(r)) return l / r;
            return Math.trunc(l / r);
          }
          case '%': {
            if (r === 0) throw new LangError('除数不能为 0', node.line);
            return l % r;
          }
          case '==': return l == r; // eslint-disable-line eqeqeq
          case '!=': return l != r; // eslint-disable-line eqeqeq
          case '<': return l < r;
          case '>': return l > r;
          case '<=': return l <= r;
          case '>=': return l >= r;
          case '&': return l & r;
          case '|': return l | r;
          case '^': return l ^ r;
          case '<<': return l << r;
          case '>>': return l >> r;
          default: throw new LangError(`不支持的运算符 “${op}”`, node.line);
        }
      }
      case 'unary': {
        if (node.op === '&') {
          const lv = evalLValue(node.expr, env, rt, write);
          return makePtr(() => lv.get(), (v) => lv.set(v));
        }
        if (node.op === '*') {
          const p = evalExpr(node.expr, env, rt, write);
          return derefPtr(p, node.line);
        }
        const v = evalExpr(node.expr, env, rt, write);
        switch (node.op) {
          case '-': return -v;
          case '+': return +v;
          case '!': return !truthy(v);
          case '~': return ~v;
        }
        break;
      }
      case 'update': {
        const lv = evalLValue(node.target, env, rt, write);
        const old = Number(lv.get());
        const nv = node.op === '++' ? old + 1 : old - 1;
        const setv = lv.set(nv);
        return node.prefix ? setv : old;
      }
      case 'assign': {
        const lv = evalLValue(node.left, env, rt, write);
        let val;
        if (node.op === '=') val = evalExpr(node.right, env, rt, write);
        else {
          const cur = lv.get();
          const r = evalExpr(node.right, env, rt, write);
          if (node.op === '+=') val = (typeof cur === 'string' || typeof r === 'string') ? String(cur) + String(r) : cur + r;
          else if (node.op === '-=') val = cur - r;
          else if (node.op === '*=') val = cur * r;
          else if (node.op === '/=') {
            if (r === 0) throw new LangError('除数不能为 0', node.line);
            val = (isFloatExpr(node.left, env) || isFloatExpr(node.right, env)) ? cur / r : Math.trunc(cur / r);
          } else if (node.op === '%=') val = cur % r;
        }
        return lv.set(val);
      }
      case 'ternary': return truthy(evalExpr(node.cond, env, rt, write)) ? evalExpr(node.a, env, rt, write) : evalExpr(node.b, env, rt, write);
      case 'cast': {
        const v = evalExpr(node.expr, env, rt, write);
        if (node.to === 'int') return Math.trunc(Number(v));
        if (node.to === 'double') return Number(v);
        if (node.to === 'char') return typeof v === 'number' ? String.fromCharCode(v) : String(v)[0];
        if (node.to === 'string') return String(v);
        if (node.to === 'bool') return Boolean(v);
        return v;
      }
      case 'index': {
        const obj = evalExpr(node.obj, env, rt, write);
        const key = evalExpr(node.index, env, rt, write);
        if (obj && obj.__map) {
          return obj.entries.has(key) ? obj.entries.get(key) : 0;
        }
        if (obj && obj.__ptr) {
          if (!obj.arr) obj.arr = [];
          const idx = Math.trunc(key);
          if (idx < 0) throw new LangError(`数组下标越界：${idx}`, node.line);
          return obj.arr[idx] === undefined ? 0 : obj.arr[idx];
        }
        const idx = Math.trunc(key);
        if (typeof obj === 'string') {
          if (idx < 0 || idx >= obj.length) throw new LangError(`字符串下标越界：${idx}（长度为 ${obj.length}）`, node.line);
          return obj[idx];
        }
        if (Array.isArray(obj)) {
          if (idx < 0 || idx >= obj.length) throw new LangError(`数组下标越界：${idx}（长度为 ${obj.length}）`, node.line);
          return obj[idx];
        }
        throw new LangError('该值不支持用下标访问', node.line);
      }
      case 'member': {
        if (node.obj.type === 'id' && node.obj.name === 'System' && node.prop === 'in') return { __stdin: true };
        if (node.obj.type === 'id' && ['Integer', 'Math'].includes(node.obj.name)) {
          const st = getJavaStatic(node.obj.name, node.prop);
          if (st !== undefined) return st;
        }
        let obj = evalExpr(node.obj, env, rt, write);
        if (node.prop === 'length' && (Array.isArray(obj) || typeof obj === 'string')) return obj.length;
        if (node.arrow || (obj && obj.__ptr)) {
          const hint = structInfoOf(node.obj, env, rt);
          obj = ensureStructPtr(obj, hint, rt, node.line);
        }
        if (obj && (obj.__struct || obj.__obj || obj.__jobj)) {
          if (node.prop in obj.fields) return obj.fields[node.prop];
          if (obj.__jobj || obj.__obj) return null;
          if (obj.__struct && obj.fields[node.prop] === undefined) throw new LangError(`结构体 ${obj.__struct} 没有成员 “${node.prop}”`, node.line);
        }
        throw new LangError(`不支持读取属性 “${node.prop}”`, node.line);
      }
      case 'newscanner': {
        node.args.forEach(a => evalExpr(a, env, rt, write));
        return { __scanner: true };
      }
      case 'newobj': {
        const args = node.args.map(a => evalExpr(a, env, rt, write));
        if (rt.lang === 'java') return instantiateJava(node.cls, args, rt, write, node.line);
        return instantiateCpp(node.cls, args, rt, write, node.line);
      }
      case 'method': {
        // Java Math.xxx / Integer.parseInt
        if (node.obj.type === 'id' && node.obj.name === 'Math') {
          const args = node.args.map(a => evalExpr(a, env, rt, write));
          const nm = node.name;
          if (nm === 'sqrt') return Math.sqrt(args[0]);
          if (nm === 'abs') return Math.abs(args[0]);
          if (nm === 'pow') return Math.pow(args[0], args[1]);
          if (nm === 'max') return Math.max(args[0], args[1]);
          if (nm === 'min') return Math.min(args[0], args[1]);
          throw new LangError(`Math 不支持方法 “${nm}”`, node.line);
        }
        if (node.obj.type === 'id' && node.obj.name === 'Integer' && node.name === 'parseInt') {
          const s = String(evalExpr(node.args[0], env, rt, write)).trim();
          if (!/^[+-]?\d+$/.test(s)) throw new LangError(`Integer.parseInt 无法把 “${s}” 转换成整数`, node.line);
          return parseInt(s, 10);
        }
        if (node.obj.type === 'id' && node.obj.name === 'String' && node.name === 'valueOf') {
          const v = evalExpr(node.args[0], env, rt, write);
          return v === null ? 'null' : String(v);
        }
        // 静态方法：Main.add(...)
        if (node.obj.type === 'id' && rt.classes[node.obj.name]) {
          const cls = rt.classes[node.obj.name];
          const m = cls.methods[node.name] || rt.funcs[node.name];
          if (!m) throw new LangError(`类 ${node.obj.name} 没有方法 “${node.name}”`, node.line);
          const sargs = node.args.map(a => evalExpr(a, env, rt, write));
          return callFunction(m, sargs, rt, write, node.line);
        }
        const obj = evalExpr(node.obj, env, rt, write);
        if (obj && typeof obj === 'object' && obj.__scanner) return scannerCall(node.name, node.line, rt);
        const args = node.args.map(a => evalExpr(a, env, rt, write));
        const nm = node.name;
        if (obj && obj.__jexc) {
          if (nm === 'getMessage' || nm === 'toString') return obj.message;
          if (nm === 'printStackTrace') return null;
          throw new LangError(`异常对象不支持方法 “${nm}”`, node.line);
        }
        if (obj && obj.__superObj) {
          return callJavaMethod(obj.inst, nm, args, rt, write, node.line, obj.cls.parent);
        }
        if (obj && obj.__jobj) {
          return callJavaMethod(obj, nm, args, rt, write, node.line);
        }
        if (obj && obj.__obj) {
          return callCppMethod(obj, nm, args, rt, write, node.line);
        }
        if (obj && obj.__file) {
          throw new LangError('文件对象请使用 fprintf / fscanf / fgets / fputs / fclose 等函数操作', node.line);
        }
        if (obj && obj.__map) {
          switch (nm) {
            case 'put': case 'insert': case 'set': obj.entries.set(args[0], args[1]); return null;
            case 'get': return obj.entries.has(args[0]) ? obj.entries.get(args[0]) : null;
            case 'containsKey': return obj.entries.has(args[0]);
            case 'count': return obj.entries.has(args[0]) ? 1 : 0;
            case 'remove': case 'erase': {
              const has = obj.entries.has(args[0]);
              const old = obj.entries.get(args[0]);
              if (has) obj.entries.delete(args[0]);
              return nm === 'erase' ? (has ? 1 : 0) : (has ? old : null);
            }
            case 'size': return obj.entries.size;
            case 'isEmpty': case 'empty': return obj.entries.size === 0;
            case 'clear': obj.entries.clear(); return null;
            case 'keySet': return Array.from(obj.entries.keys());
            case 'values': return Array.from(obj.entries.values());
            default: throw new LangError(`map 不支持方法 “${nm}”`, node.line);
          }
        }
        if (typeof obj === 'string') {
          switch (nm) {
            case 'length': case 'size': return obj.length;
            case 'toUpperCase': return obj.toUpperCase();
            case 'toLowerCase': return obj.toLowerCase();
            case 'charAt': return obj[Math.trunc(args[0])] || '';
            case 'substring': return args.length > 1 ? obj.slice(Math.trunc(args[0]), Math.trunc(args[1])) : obj.slice(Math.trunc(args[0]));
            case 'substr': return args.length > 1 ? obj.substr(Math.trunc(args[0]), Math.trunc(args[1])) : obj.substr(Math.trunc(args[0]));
            case 'equals': return obj === String(args[0]);
            case 'contains': return obj.includes(String(args[0]));
            case 'indexOf': return obj.indexOf(String(args[0]));
            case 'find': return obj.indexOf(String(args[0]));
            case 'trim': return obj.trim();
            case 'isEmpty': return obj.length === 0;
            case 'split': return obj.split(String(args[0]));
            case 'replace': return obj.split(String(args[0])).join(String(args[1]));
            default: throw new LangError(`字符串不支持方法 “${nm}”`, node.line);
          }
        }
        if (Array.isArray(obj)) {
          switch (nm) {
            case 'push': case 'add':
              if (nm === 'add' && args.length === 2) { obj.splice(Math.trunc(args[0]), 0, args[1]); return null; }
              obj.push(...args); return nm === 'add' ? null : obj.length;
            case 'push_back': obj.push(args[0]); return null;
            case 'pop': case 'pop_back': return obj.pop();
            case 'size': return obj.length;
            case 'empty': case 'isEmpty': return obj.length === 0;
            case 'clear': obj.length = 0; return null;
            case 'front': return obj.length ? obj[0] : 0;
            case 'back': return obj.length ? obj[obj.length - 1] : 0;
            case 'at': case 'get': return obj[Math.trunc(args[0])];
            case 'set': { const i = Math.trunc(args[0]); const old = obj[i]; obj[i] = args[1]; return old; }
            case 'remove': {
              if (typeof args[0] === 'number') return obj.splice(Math.trunc(args[0]), 1)[0];
              const i = obj.indexOf(args[0]); if (i >= 0) obj.splice(i, 1); return i >= 0 ? args[0] : null;
            }
            case 'contains': return obj.some(x => x === args[0]);
            case 'indexOf': return obj.indexOf(args[0]);
            default: throw new LangError(`数组不支持方法 “${nm}”`, node.line);
          }
        }
        throw new LangError(`类型不支持方法 “${nm}”`, node.line);
      }
      case 'call': {
        if (node.callee.type === 'id') {
          const pre = node.callee.name;
          if (pre === 'scanf') return execScanf(node, env, rt, write, node.line);
          if (pre === 'getchar') return readStdinChar(rt);
          if (pre === 'sizeof') {
            const a0 = node.args[0];
            if (a0 && a0.type === 'id') {
              const nm = a0.name.replace(/^struct\s+/, '');
              if (['double', 'long', 'long long'].includes(nm)) return 8;
              if (nm === 'char') return 1;
              if (nm === 'int' || nm === 'float' || nm === 'FILE') return 4;
              if (rt.structs[nm]) return 16;
              const holder = env.resolve(nm);
              if (holder) return 8;
              return 4;
            }
            return 4;
          }
          if (pre === 'super') {
            let cls = null, inst = null;
            try { cls = env.get('__ctorCls', node.line); inst = env.get('this', node.line); } catch (e) { /* next */ }
            if (!cls || !inst) throw new LangError('super(...) 只能在子类构造方法中使用', node.line);
            const sargs = node.args.map(a => evalExpr(a, env, rt, write));
            callJavaCtor(cls.parent, inst, sargs, rt, write, node.line, true);
            return null;
          }
        }
        const args = node.args.map(a => evalExpr(a, env, rt, write));
        if (node.callee.type === 'id') {
          const name = node.callee.name;
          switch (name) {
            case 'printf': {
              const fmt = args[0] === undefined ? '' : String(args[0]);
              const rest = args.slice(1);
              const s = cFormat(fmt, rest);
              write(s);
              return s.length;
            }
            case 'puts': write((args[0] === undefined ? '' : String(args[0])) + '\n'); return 0;
            case 'strlen': {
              const v = args[0];
              return Array.isArray(v) ? v.length : String(v || '').length;
            }
            case 'strcpy': {
              const dst = args[0], src = args[1];
              const chars = Array.from(src === null || src === undefined ? '' : String(src));
              if (Array.isArray(dst)) { dst.length = 0; dst.push(...chars); return dst; }
              return src;
            }
            case 'strcat': {
              const dst = args[0], src = args[1];
              const chars = Array.from(src === null || src === undefined ? '' : String(src));
              if (Array.isArray(dst)) { dst.push(...chars); return dst; }
              return String(dst) + String(src);
            }
            case 'strcmp': {
              const a = Array.isArray(args[0]) ? args[0].join('') : String(args[0]);
              const b = Array.isArray(args[1]) ? args[1].join('') : String(args[1]);
              return a < b ? -1 : a > b ? 1 : 0;
            }
            case 'malloc': case 'calloc': {
              const p = { __ptr: true, __mptr: true, target: null, arr: [], get() { return this.target; }, set(v) { this.target = v; } };
              return p;
            }
            case 'free': return null;
            case 'fopen': {
              const fname = String(args[0]);
              let mode = args.length > 1 ? String(args[1]) : 'r';
              let data = rt.files.has(fname) ? rt.files.get(fname) : '';
              if (mode[0] === 'r' && !rt.files.has(fname)) return null;
              if (mode[0] === 'w') { data = ''; rt.files.set(fname, ''); }
              if (mode[0] === 'a' && !rt.files.has(fname)) rt.files.set(fname, data);
              return { __file: true, name: fname, mode, data, pos: mode[0] === 'a' ? data.length : 0 };
            }
            case 'fprintf': {
              const fp = args[0];
              if (!fp || !fp.__file) throw new LangError('fprintf 的第一个参数必须是 fopen 打开的文件指针', node.line);
              const fmt = args[1] === undefined ? '' : String(args[1]);
              const s = cFormat(fmt, args.slice(2));
              fp.data = fp.data.slice(0, fp.pos) + s + fp.data.slice(fp.pos);
              fp.pos += s.length;
              rt.files.set(fp.name, fp.data);
              return s.length;
            }
            case 'fputs': {
              const fp = args[1];
              if (!fp || !fp.__file) throw new LangError('fputs 的第二个参数必须是 fopen 打开的文件指针', node.line);
              const s = String(args[0]);
              fp.data = fp.data.slice(0, fp.pos) + s + fp.data.slice(fp.pos);
              fp.pos += s.length;
              rt.files.set(fp.name, fp.data);
              return 0;
            }
            case 'fgets': {
              const fp = args[2];
              if (!fp || !fp.__file) throw new LangError('fgets 的第三个参数必须是 fopen 打开的文件指针', node.line);
              const maxN = Math.max(1, Math.trunc(Number(args[1]) || 100));
              if (fp.pos >= fp.data.length) return null;
              let end = fp.data.indexOf('\n', fp.pos);
              let chunk;
              if (end < 0) { chunk = fp.data.slice(fp.pos); fp.pos = fp.data.length; }
              else { chunk = fp.data.slice(fp.pos, end + 1); fp.pos = end + 1; }
              chunk = chunk.slice(0, maxN - 1);
              try {
                const lv = evalLValue(node.args[0], env, rt, write);
                lv.set(Array.from(chunk));
              } catch (e) { /* ignore */ }
              return Array.from(chunk);
            }
            case 'fscanf': {
              const fp = args[0];
              if (!fp || !fp.__file) throw new LangError('fscanf 的第一个参数必须是 fopen 打开的文件指针', node.line);
              const fmt = String(args[1] || '');
              const data = fp.data;
              let count = 0, argIdx = 2;
              const skipWs = () => { while (fp.pos < data.length && /\s/.test(data[fp.pos])) fp.pos++; };
              for (let i = 0; i < fmt.length; i++) {
                if (fmt[i] !== '%') continue;
                if (fmt[i + 1] === '%') { i++; continue; }
                let j = i + 1; while (j < fmt.length && /[lh]/.test(fmt[j])) j++;
                const spec = fmt[j]; i = j;
                const argNode = node.args[argIdx++];
                if (!argNode) break;
                skipWs();
                if (fp.pos >= data.length) break;
                if (spec === 'd' || spec === 'i') {
                  let m = /^[+-]?\d+/.exec(data.slice(fp.pos));
                  if (!m) break;
                  fp.pos += m[0].length;
                  setScanTarget(argNode, parseInt(m[0], 10), env, rt, write, node.line); count++;
                } else if (spec === 'f' || spec === 'g' || spec === 'e') {
                  let m = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(data.slice(fp.pos));
                  if (!m) break;
                  fp.pos += m[0].length;
                  setScanTarget(argNode, parseFloat(m[0]), env, rt, write, node.line); count++;
                } else if (spec === 's') {
                  let m = /^\S+/.exec(data.slice(fp.pos));
                  if (!m) break;
                  fp.pos += m[0].length;
                  setScanTarget(argNode, m[0], env, rt, write, node.line); count++;
                } else if (spec === 'c') {
                  const ch = data[fp.pos++];
                  setScanTarget(argNode, ch, env, rt, write, node.line); count++;
                }
              }
              return count;
            }
            case 'fclose': {
              const fp = args[0];
              if (fp && fp.__file) rt.files.set(fp.name, fp.data);
              return 0;
            }
            case 'abs': case 'fabs': return Math.abs(args[0]);
            case 'sqrt': return Math.sqrt(args[0]);
            case 'pow': return Math.pow(args[0], args[1]);
            case 'floor': return Math.floor(args[0]);
            case 'ceil': return Math.ceil(args[0]);
            case 'round': return Math.round(args[0]);
            case 'max': return Math.max(args[0], args[1]);
            case 'min': return Math.min(args[0], args[1]);
            case 'toupper': return String.fromCharCode(String(args[0]).toUpperCase().charCodeAt(0));
            case 'tolower': return String.fromCharCode(String(args[0]).toLowerCase().charCodeAt(0));
            case 'cin':
              throw new LangError('cin 需要写成语句，例如 cin >> n;，并且要在「自由练习场」下方填写标准输入', node.line);
            case 'getline':
              throw new LangError('暂不支持 getline，可以改用 cin >> 变量 读取一个不含空格的单词或字符串', node.line);
            default: break;
          }
          // C++ 成员方法内部直接调用同类方法
          if (!rt.funcs[name]) {
            let cppThis = null, javaThis = null;
            try { cppThis = env.get('__cppThis', node.line); } catch (e) { /* next */ }
            if (cppThis) return callCppMethod(cppThis, name, args, rt, write, node.line);
            try { javaThis = env.get('__javaThis', node.line); } catch (e) { /* next */ }
            if (javaThis) return callJavaMethod(javaThis, name, args, rt, write, node.line);
          }
          const fn = rt.funcs[name];
          if (!fn) throw new LangError(`调用了未定义的函数 “${name}”`, node.line);
          if (fn.params.some(p => p.isRef)) {
            const refArgs = evalCallArgs(node.args, fn, env, rt, write);
            return callFunction(fn, refArgs, rt, write, node.line);
          }
          return callFunction(fn, args, rt, write, node.line);
        }
        throw new LangError('无法调用该表达式', node.line);
      }
      default:
        throw new LangError('不支持的表达式', node.line);
    }
    throw new LangError('不支持的表达式', node.line);
  }

  function evalLValue(node, env, rt, write) {
    if (node.type === 'id') {
      const cell = env.cell(node.name, node.line);
      return {
        get: () => cell.value,
        set: (v) => {
          if (cell.isPtr) { cell.value = v; return v; }
          cell.value = coerce(v, cell.type, cell.isArray);
          return cell.value;
        }
      };
    }
    if (node.type === 'unary' && node.op === '*') {
      const p = evalExpr(node.expr, env, rt, write);
      if (!p || !p.__ptr) throw new LangError('“*” 只能用于指针，例如 int *p = &a; *p = 10;', node.line);
      return { get: () => p.get(), set: (v) => p.set(v) };
    }
    if (node.type === 'index') {
      const rootCell = node.obj.type === 'id' ? env.resolve(node.obj.name) : null;
      const cell = rootCell ? rootCell.vars.get(node.obj.name) : null;
      const obj = evalExpr(node.obj, env, rt, write);
      const key = evalExpr(node.index, env, rt, write);
      if (obj && obj.__map) {
        return { get: () => (obj.entries.has(key) ? obj.entries.get(key) : 0), set: (v) => { obj.entries.set(key, v); return v; } };
      }
      if (obj && obj.__ptr) {
        if (!obj.arr) obj.arr = [];
        const idx = Math.trunc(key);
        if (idx < 0) throw new LangError(`数组下标越界：${idx}`, node.line);
        return {
          get: () => (obj.arr[idx] === undefined ? 0 : obj.arr[idx]),
          set: (v) => { const nv = cell && cell.type && !rt.structs[cell.type] ? coerce(v, cell.type, false) : v; obj.arr[idx] = nv; return nv; }
        };
      }
      const idx = Math.trunc(key);
      if (!Array.isArray(obj)) throw new LangError('只有数组元素可以被赋值', node.line);
      if (idx < 0 || idx >= obj.length) throw new LangError(`数组下标越界：${idx}（长度为 ${obj.length}）`, node.line);
      return {
        get: () => obj[idx],
        set: (v) => {
          const nv = (cell && cell.type && !rt.structs[cell.type] && !rt.classes[cell.type]) ? coerce(v, cell.type, false) : v;
          obj[idx] = nv;
          return nv;
        }
      };
    }
    if (node.type === 'member') {
      let obj;
      if (node.arrow) {
        const raw = evalExpr(node.obj, env, rt, write);
        const hint = structInfoOf(node.obj, env, rt);
        obj = ensureStructPtr(raw, hint, rt, node.line);
      } else {
        obj = evalExpr(node.obj, env, rt, write);
        if (obj && obj.__ptr) obj = ensureStructPtr(obj, structInfoOf(node.obj, env, rt), rt, node.line);
      }
      if (obj && (obj.__struct || obj.__obj || obj.__jobj)) {
        let meta = null;
        if (obj.__struct) meta = (rt.structs[obj.__struct] || []).find(f => f.name === node.prop);
        else meta = classFields(rt, obj.cls || '').find(f => f.name === node.prop);
        return {
          get: () => obj.fields[node.prop],
          set: (v) => {
            let nv = v;
            if (meta) nv = coerceField(meta, v, rt);
            else if (typeof obj.fields[node.prop] === 'number') nv = Number(v);
            obj.fields[node.prop] = nv;
            return nv;
          }
        };
      }
      throw new LangError(`无法给属性 “${node.prop}” 赋值`, node.line);
    }
    throw new LangError('赋值号左边必须是变量、数组元素或对象属性', node.line);
  }

  global.TinyRunner = { runCLike };

  if (typeof module !== 'undefined' && module.exports) module.exports = { runCLike };
})(typeof window !== 'undefined' ? window : globalThis);