/* ============================================================
 * 码上学 CodeLab · 应用逻辑
 * ============================================================ */
(function () {
  'use strict';

  const { courses: COURSES } = window.COURSE_DATA;
  const EXERCISES = window.EXERCISES || {};
  const PROJECT_GUIDE = window.PROJECT_GUIDE || {};
  const LS_KEY = 'msxue_state_v1';
  const SITE_URL = 'https://warmawa.github.io/codelab/';
  const GITHUB_REPO = 'warmawa/codelab';

  /* ---------------- 匿名访问统计（配置在根目录 analytics.js，默认关闭） ---------------- */
  // 只上报页面与操作事件，不包含代码内容、输入文本或任何个人身份信息；未配置时为空操作。
  function cxTrack(event, props) {
    try {
      if (typeof window.cxTrack === 'function') window.cxTrack(event, props);
    } catch (e) { /* 统计失败不影响学习 */ }
  }
  function analyticsEnabled() {
    return !!window.CX_ANALYTICS_ON;
  }

  // 代码块工具栏的「全屏」按钮（课程示例 / 练习 / 练习场共用）
  const FS_BTN_HTML = '<button type="button" class="code-btn fullscreen" title="全屏编辑" aria-label="全屏编辑" aria-pressed="false"><svg class="fs-ico-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M16 3h3a2 2 0 0 1 2 2v3"/><path d="M8 21H5a2 2 0 0 1-2-2v-3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg><svg class="fs-ico-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h3a2 2 0 0 0 2-2V3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/></svg><span class="fs-label">全屏</span></button>';
  // 分享链接：线上访问时用当前地址，本地双击打开（file://）时回退到正式站点地址
  function siteShareBase() {
    try {
      if (location.protocol === 'http:' || location.protocol === 'https:') return location.origin + location.pathname;
    } catch (e) { /* ignore */ }
    return SITE_URL;
  }
  const RUN_TIMEOUT = 8000;
  const PYODIDE_TIMEOUT = 75000;
  const EX_TIMEOUT = 6000;
  const REVIEW_STEPS = [1, 3, 7, 15, 30];
  const DIFFICULTY_OPTIONS = ['all', '入门', '进阶', '挑战'];
  const TOPIC_OPTIONS = ['all', '基础语法', '数据结构', '算法', '面向对象', '异常处理', '文件操作', '前端开发'];
  const TOPIC_RULES = [
    ['基础语法', /变量|数据类型|运算符|条件|循环|函数|输入输出|字符串/],
    ['数据结构', /数组|链表|栈|队列|复杂度/],
    ['算法', /排序|二分|递归|算法/],
    ['面向对象', /类与对象|继承|多态|引用|类与对象|STL/],
    ['异常处理', /异常/],
    ['文件操作', /文件/],
    ['前端开发', /HTML|CSS|Flex|Grid|响应式|DOM|事件|JavaScript|盒模型/]
  ];
  const MODE_MAP = {
    python: 'python',
    c: 'text/x-csrc',
    cpp: 'text/x-c++src',
    java: 'text/x-java',
    javascript: 'javascript',
    html: 'htmlmixed',
    dsa: 'python'
  };
  const FILE_MAP = {
    python: 'main.py', c: 'main.c', cpp: 'main.cpp', java: 'Main.java', javascript: 'main.js', html: 'index.html', dsa: 'solution.py'
  };

  /* ---------------- 状态 ---------------- */
  function loadStore() {
    const def = {
      done: {}, quiz: {}, ex: {}, lessonCode: {}, exCode: {}, pgCode: {}, pgStdin: {},
      last: null, theme: 'light', pgLang: 'python',
      pgTimeout: 8, pgPyMode: 'lite',
      wrong: {}, review: {}, activity: {}, fixed: 0,
      mastery: {}, projects: {}, career: {},
      history: {}, studyTime: {}, stats: { runs: 0, exAttempts: 0, exPasses: 0, quizAttempts: 0, quizCorrect: 0, byDay: {} }
    };
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object') Object.assign(def, obj);
      }
    } catch (e) { /* ignore */ }
    ['done', 'quiz', 'ex', 'lessonCode', 'exCode', 'pgCode', 'pgStdin', 'wrong', 'review', 'activity', 'mastery', 'projects', 'career', 'history', 'studyTime', 'stats'].forEach(k => {
      if (!def[k] || typeof def[k] !== 'object' || Array.isArray(def[k])) def[k] = {};
    });
    if (!def.stats.byDay || typeof def.stats.byDay !== 'object' || Array.isArray(def.stats.byDay)) def.stats.byDay = {};
    ['runs', 'exAttempts', 'exPasses', 'quizAttempts', 'quizCorrect'].forEach(k => { if (!Number.isFinite(def.stats[k])) def.stats[k] = 0; });
    if (!['5', '8', '10'].includes(String(def.pgTimeout))) def.pgTimeout = 8;
    def.pgTimeout = Number(def.pgTimeout);
    if (def.pgPyMode !== 'pyodide') def.pgPyMode = 'lite';
    if (!Number.isFinite(def.fixed)) def.fixed = 0;
    return def;
  }
  const store = loadStore();
  let saveFailNotified = false;
  let lastSaveOk = true;
  function save() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(store));
      lastSaveOk = true;
      saveFailNotified = false;
      const bar = document.getElementById('saveFailBar');
      if (bar) bar.hidden = true;
      return true;
    } catch (e) {
      lastSaveOk = false;
      showSaveFailBar(e);
      return false;
    }
  }
  function showSaveFailBar(err) {
    const bar = document.getElementById('saveFailBar');
    if (bar) bar.hidden = false;
    document.documentElement.classList.add('save-failed');
    if (!saveFailNotified) {
      saveFailNotified = true;
      try { toast('⚠ 自动保存失败：浏览器存储不可用或空间不足，请立即导出备份！'); } catch (e2) { /* ignore */ }
    }
  }
  function ensureSaveFailBar() {
    if (document.getElementById('saveFailBar')) return;
    const bar = document.createElement('div');
    bar.id = 'saveFailBar';
    bar.className = 'save-fail-bar';
    bar.setAttribute('role', 'alert');
    bar.hidden = true;
    bar.innerHTML = '<span>⚠ 自动保存失败：浏览器存储已满或被禁用，刚才的修改可能无法保留。</span><button type="button" class="btn btn-primary btn-sm" id="saveFailExport">立即导出备份</button><button type="button" class="btn btn-ghost btn-sm" id="saveFailClose">知道了</button>';
    document.body.appendChild(bar);
    const exp = bar.querySelector('#saveFailExport');
    const close = bar.querySelector('#saveFailClose');
    if (exp) exp.addEventListener('click', exportProgress);
    if (close) close.addEventListener('click', () => { bar.hidden = true; });
  }
  function masteryOf(chId) {
    if (!store.mastery[chId] || typeof store.mastery[chId] !== 'object') store.mastery[chId] = {};
    const m = store.mastery[chId];
    if (!m.quiz || typeof m.quiz !== 'object') m.quiz = {};
    if (!m.ex || typeof m.ex !== 'object') m.ex = {};
    return m;
  }
  function quizMastery(chId) {
    const m = masteryOf(chId).quiz;
    const passed = !!store.quiz[chId];
    const firstCorrect = m.firstCorrect === true;
    const corrected = passed && m.firstCorrect === false;
    const reviewOk = (m.reviewCorrect || 0) > 0;
    return { passed, firstCorrect, corrected, reviewOk, attempts: m.attempts || 0, independent: passed && firstCorrect, mastered: passed && (firstCorrect || reviewOk) };
  }
  function exMastery(chId) {
    const m = masteryOf(chId).ex;
    const passed = !!store.ex[chId];
    const usedAnswer = !!m.usedAnswer;
    const independent = passed && !usedAnswer;
    const reference = passed && usedAnswer;
    return { passed, usedAnswer, independent, reference, attempts: m.attempts || 0, firstPass: m.firstPass === true };
  }
  function chapterMastery(chId) {
    const read = !!store.done[chId];
    const q = quizMastery(chId);
    const e = exMastery(chId);
    return { read, quiz: q, ex: e, mastered: read && q.mastered && e.independent };
  }
  function courseMasteryPct(course) {
    const total = course.chapters.length;
    if (!total) return 0;
    const mastered = course.chapters.filter(ch => chapterMastery(ch.id).mastered).length;
    return Math.round(mastered / total * 100);
  }
  function runTimeoutMs() {
    const t = Number(store.pgTimeout);
    return (t >= 5 && t <= 10) ? Math.round(t * 1000) : RUN_TIMEOUT;
  }

  /* ---------------- 日期 / 打卡 / 错题 / 复习 ---------------- */
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function dateKey(d) {
    const x = d || new Date();
    return x.getFullYear() + '-' + pad2(x.getMonth() + 1) + '-' + pad2(x.getDate());
  }
  function todayKey() { return dateKey(new Date()); }
  function recordActivity(type) {
    const k = todayKey();
    const a = store.activity[k] || (store.activity[k] = {});
    a[type] = (a[type] || 0) + 1;
  }
  function bumpStat(kind, ok) {
    if (!store.stats) store.stats = { runs: 0, exAttempts: 0, exPasses: 0, quizAttempts: 0, quizCorrect: 0, byDay: {} };
    const s = store.stats;
    const k = todayKey();
    const day = s.byDay[k] || (s.byDay[k] = { runs: 0, exAttempts: 0, exPasses: 0, quizAttempts: 0, quizCorrect: 0, seconds: 0 });
    day.runs = day.runs || 0; day.exAttempts = day.exAttempts || 0; day.exPasses = day.exPasses || 0;
    day.quizAttempts = day.quizAttempts || 0; day.quizCorrect = day.quizCorrect || 0; day.seconds = day.seconds || 0;
    if (kind === 'run') { s.runs = (s.runs || 0) + 1; day.runs++; }
    else if (kind === 'ex') { s.exAttempts = (s.exAttempts || 0) + 1; day.exAttempts++; if (ok) { s.exPasses = (s.exPasses || 0) + 1; day.exPasses++; } }
    else if (kind === 'quiz') { s.quizAttempts = (s.quizAttempts || 0) + 1; day.quizAttempts++; if (ok) { s.quizCorrect = (s.quizCorrect || 0) + 1; day.quizCorrect++; } }
  }
  function recordStudyTime(sec) {
    if (!sec || sec <= 0) return;
    if (!store.studyTime) store.studyTime = {};
    const k = todayKey();
    store.studyTime[k] = (store.studyTime[k] || 0) + sec;
    if (store.stats) {
      if (!store.stats.byDay) store.stats.byDay = {};
      const day = store.stats.byDay[k] || (store.stats.byDay[k] = { runs: 0, exAttempts: 0, exPasses: 0, quizAttempts: 0, quizCorrect: 0, seconds: 0 });
      day.seconds = (day.seconds || 0) + sec;
    }
  }
  function studyTimeForWeek() {
    const start = weekStart().getTime();
    const end = start + 7 * 86400000;
    let sec = 0;
    Object.keys(store.studyTime || {}).forEach(k => {
      const t = new Date(k + 'T00:00:00').getTime();
      if (t >= start && t < end) sec += Number(store.studyTime[k]) || 0;
    });
    return sec;
  }
  /* 代码历史快照：每个编辑器 key 最多保留 12 份，自动去重 */
  function pushHistory(key, code) {
    if (!key || code == null) return;
    if (!store.history) store.history = {};
    const arr = Array.isArray(store.history[key]) ? store.history[key] : (store.history[key] = []);
    const txt = String(code);
    if (!txt.trim()) return;
    if (arr.length && arr[arr.length - 1].code === txt) return;
    arr.push({ t: Date.now(), code: txt });
    while (arr.length > 12) arr.shift();
  }
  function openHistoryModal(key, onRestore) {
    const modal = $('#historyModal');
    const list = $('#historyList');
    if (!modal || !list) return;
    const arr = (store.history && Array.isArray(store.history[key])) ? store.history[key].slice().reverse() : [];
    if (!arr.length) {
      list.innerHTML = '<div class="history-empty">还没有历史快照。修改代码并自动保存后，这里会记录之前的版本。</div>';
    } else {
      list.innerHTML = arr.map((h, i) => {
        const d = new Date(h.t);
        const time = `${d.getMonth() + 1}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
        const lines = h.code.split('\n');
        const preview = lines.slice(0, 4).join('\n') + (lines.length > 4 ? '\n… 共 ' + lines.length + ' 行' : '');
        return `<div class="history-item"><div class="history-meta"><b>${i === 0 ? '最新快照' : '快照 ' + (arr.length - i)}</b><span>${time} · ${lines.length} 行 · ${h.code.length} 字符</span></div><pre class="history-preview">${esc(preview)}</pre><button type="button" class="btn btn-ghost btn-sm history-restore" data-i="${i}">↺ 恢复这一版</button></div>`;
      }).join('');
      $$('.history-restore', list).forEach(btn => {
        btn.addEventListener('click', () => {
          const item = arr[Number(btn.dataset.i)];
          if (!item) return;
          modal.hidden = true;
          if (onRestore) onRestore(item.code);
        });
      });
    }
    modal.hidden = false;
  }
  function activityTotal(a) {
    if (!a) return 0;
    return Object.keys(a).reduce((n, k) => n + (Number(a[k]) || 0), 0);
  }
  function hasCheckedInToday() { return activityTotal(store.activity[todayKey()]) > 0; }
  function calcStreak() {
    let streak = 0;
    const d = new Date();
    if (!activityTotal(store.activity[dateKey(d)])) d.setDate(d.getDate() - 1);
    while (activityTotal(store.activity[dateKey(d)])) {
      streak++;
      d.setDate(d.getDate() - 1);
    }
    return streak;
  }
  function weekStart() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    const day = (d.getDay() + 6) % 7; // 周一为一周开始
    d.setDate(d.getDate() - day);
    return d;
  }
  function weeklyStats() {
    const start = weekStart().getTime();
    const end = start + 7 * 86400000;
    const out = { read: 0, quiz: 0, ex: 0, run: 0, activeDays: 0 };
    Object.keys(store.activity).forEach(k => {
      const t = new Date(k + 'T00:00:00').getTime();
      if (t >= start && t < end) {
        const a = store.activity[k] || {};
        out.read += a.read || 0;
        out.quiz += a.quiz || 0;
        out.ex += a.ex || 0;
        out.run += a.run || 0;
        if (activityTotal(a) > 0) out.activeDays++;
      }
    });
    return out;
  }
  function addWrong(chId, type) {
    if (!store.wrong[chId]) store.wrong[chId] = {};
    const cur = store.wrong[chId][type] || { count: 0, at: 0 };
    cur.count += 1;
    cur.at = Date.now();
    store.wrong[chId][type] = cur;
    scheduleReview(chId, true);
  }
  function clearWrong(chId, type) {
    const w = store.wrong[chId];
    if (!w || !w[type]) return false;
    delete w[type];
    if (!Object.keys(w).length) delete store.wrong[chId];
    store.fixed = (store.fixed || 0) + 1;
    return true;
  }
  function scheduleReview(chId, wasWrong) {
    const now = Date.now();
    const prev = store.review[chId] || { stage: 0, due: 0, last: 0, times: 0 };
    if (wasWrong) {
      prev.stage = 0;
      prev.due = now;
      prev.last = now;
      prev.times = (prev.times || 0) + 1;
    } else {
      const idx = Math.min(prev.stage || 0, REVIEW_STEPS.length - 1);
      prev.stage = Math.min((prev.stage || 0) + 1, REVIEW_STEPS.length);
      prev.last = now;
      prev.due = now + REVIEW_STEPS[idx] * 86400000;
      prev.times = (prev.times || 0) + 1;
    }
    store.review[chId] = prev;
  }
  function reviewItemIds() {
    const set = new Set();
    Object.keys(store.wrong).forEach(id => set.add(id));
    Object.keys(store.review).forEach(id => set.add(id));
    return Array.from(set).filter(id => {
      const c = COURSES.find(co => co.chapters.some(ch => ch.id === id));
      return !!c;
    });
  }
  function isReviewDue(id) {
    if (store.wrong[id] && Object.keys(store.wrong[id]).length) return true;
    const r = store.review[id];
    return !!(r && r.due && r.due <= Date.now());
  }
  function reviewDueIds() { return reviewItemIds().filter(isReviewDue); }
  function findChapterById(id) {
    for (const c of COURSES) {
      for (let i = 0; i < c.chapters.length; i++) {
        if (c.chapters[i].id === id) return { course: c, ch: c.chapters[i], idx: i };
      }
    }
    return null;
  }
  function badgesData() {
    const totalDone = Object.values(store.done).filter(Boolean).length;
    const totalEx = Object.values(store.ex).filter(Boolean).length;
    const totalQuiz = Object.values(store.quiz).filter(Boolean).length;
    const saved = Object.keys(store.lessonCode).length + Object.keys(store.exCode).length + Object.keys(store.pgCode).length;
    const finishedCourse = COURSES.some(c => c.chapters.every(ch => store.done[ch.id]));
    const dsaFinished = (() => { const c = findCourse('dsa'); return !!c && c.chapters.every(ch => store.done[ch.id]); })();
    const streak = calcStreak();
    const list = [
      { id: 'first', icon: '🌱', name: '初来乍到', desc: '完成第一节阅读', got: totalDone >= 1 },
      { id: 'firstEx', icon: '✅', name: '第一次满分', desc: '通过第一道动手练习', got: totalEx >= 1 },
      { id: 'quiz10', icon: '📝', name: '小测达人', desc: '通过 10 次随堂小测', got: totalQuiz >= 10 },
      { id: 'code10', icon: '💾', name: '代码收藏家', desc: '保存 10 段自己的代码', got: saved >= 10 },
      { id: 'streak3', icon: '🔥', name: '连续打卡 3 天', desc: '连续 3 天有学习记录', got: streak >= 3 },
      { id: 'streak7', icon: '🏅', name: '连续打卡 7 天', desc: '连续 7 天有学习记录', got: streak >= 7 },
      { id: 'course1', icon: '🎓', name: '课程毕业', desc: '完整学完任意一门课程', got: finishedCourse },
      { id: 'ex20', icon: '💪', name: '百炼成钢', desc: '累计通过 20 道练习', got: totalEx >= 20 },
      { id: 'fix1', icon: '🛠', name: '错题克星', desc: '订正 1 道错题', got: (store.fixed || 0) >= 1 },
      { id: 'dsa', icon: '🧠', name: '算法新星', desc: '完整学完《数据结构与算法》', got: dsaFinished }
    ];
    return list;
  }
  function downloadBlob(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function exportProgress() {
    const d = new Date();
    const name = `码上学-学习进度-${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}.json`;
    downloadBlob(name, JSON.stringify(store, null, 2));
    toast('已导出学习进度：' + name);
  }
  function importProgressFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      let obj;
      try { obj = JSON.parse(String(reader.result || '')); }
      catch (e) { toast('导入失败：这不是有效的 JSON 文件'); return; }
      if (!obj || typeof obj !== 'object' || Array.isArray(obj) ||
        !(obj.done || obj.quiz || obj.ex || obj.lessonCode || obj.activity || obj.wrong)) {
        toast('导入失败：文件中没有可识别的学习进度'); return;
      }
      if (!window.confirm('导入后会覆盖当前浏览器里的学习进度、错题本和设置，确定继续吗？')) return;
      const fresh = {
        done: {}, quiz: {}, ex: {}, lessonCode: {}, exCode: {}, pgCode: {}, pgStdin: {},
        last: null, theme: store.theme, pgLang: 'python', pgTimeout: 8, pgPyMode: 'lite',
        wrong: {}, review: {}, activity: {}, fixed: 0, mastery: {}, projects: {}, career: {},
        history: {}, studyTime: {}, stats: { runs: 0, exAttempts: 0, exPasses: 0, quizAttempts: 0, quizCorrect: 0, byDay: {} }
      };
      Object.keys(fresh).forEach(k => { if (obj[k] !== undefined) fresh[k] = obj[k]; });
      ['done', 'quiz', 'ex', 'lessonCode', 'exCode', 'pgCode', 'pgStdin', 'wrong', 'review', 'activity', 'mastery', 'projects', 'career', 'history', 'studyTime', 'stats'].forEach(k => {
        if (!fresh[k] || typeof fresh[k] !== 'object' || Array.isArray(fresh[k])) fresh[k] = {};
      });
      if (!fresh.stats.byDay || typeof fresh.stats.byDay !== 'object' || Array.isArray(fresh.stats.byDay)) fresh.stats.byDay = {};
      ['runs', 'exAttempts', 'exPasses', 'quizAttempts', 'quizCorrect'].forEach(k => { if (!Number.isFinite(fresh.stats[k])) fresh.stats[k] = 0; });
      if (!['5', '8', '10'].includes(String(fresh.pgTimeout))) fresh.pgTimeout = 8;
      fresh.pgTimeout = Number(fresh.pgTimeout);
      if (fresh.pgPyMode !== 'pyodide') fresh.pgPyMode = 'lite';
      if (!Number.isFinite(fresh.fixed)) fresh.fixed = 0;
      Object.keys(store).forEach(k => { delete store[k]; });
      Object.assign(store, fresh);
      save();
      applyTheme(store.theme === 'dark' ? 'dark' : 'light');
      toast('✓ 进度已导入并覆盖当前记录');
      handleRoute();
    };
    reader.onerror = () => toast('导入失败：无法读取文件');
    reader.readAsText(file);
  }

  /* ---------------- 工具函数 ---------------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function truncate(s, n) {
    const t = String(s == null ? '' : s);
    return t.length > n ? t.slice(0, n) + '…' : t;
  }
  function normalizeOut(s) {
    return String(s == null ? '' : s).replace(/\r\n?/g, '\n').split('\n')
      .map(l => l.replace(/[ \t]+$/, '')).join('\n').replace(/\n+$/, '');
  }
  function findCourse(id) { return COURSES.find(c => c.id === id) || null; }
  function totalMinutes(course) { return course.chapters.reduce((a, ch) => a + (ch.minutes || 0), 0); }
  function doneCount(course) { return course.chapters.filter(ch => store.done[ch.id]).length; }
  function quizCount(course) { return course.chapters.filter(ch => store.quiz[ch.id]).length; }
  function exCount(course) { return course.chapters.filter(ch => store.ex[ch.id]).length; }
  function coursePct(course) {
    const total = course.chapters.length * 3;
    const got = doneCount(course) + quizCount(course) + exCount(course);
    return Math.round(got / total * 100);
  }
  function savedCodeCount(course) {
    const ids = course.chapters.map(ch => ch.id);
    let n = 0;
    ids.forEach(id => {
      Object.keys(store.lessonCode).forEach(k => { if (k.startsWith(id + ':')) n++; });
      if (store.exCode[id] !== undefined) n++;
    });
    return n;
  }
  function resumeIdx(course) {
    if (store.last && store.last.courseId === course.id && Number.isInteger(store.last.idx)) {
      const i = Math.max(0, Math.min(store.last.idx, course.chapters.length - 1));
      if (!store.done[course.chapters[i].id]) return i;
      const nextUndone = course.chapters.findIndex(ch => !store.done[ch.id]);
      return nextUndone >= 0 ? nextUndone : i;
    }
    const firstUndone = course.chapters.findIndex(ch => !store.done[ch.id]);
    return firstUndone >= 0 ? firstUndone : 0;
  }
  function lastLesson() {
    if (store.last) {
      const c = findCourse(store.last.courseId);
      if (c) return { course: c, idx: Math.max(0, Math.min(store.last.idx || 0, c.chapters.length - 1)) };
    }
    return null;
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(() => true, () => fallbackCopy(text));
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }
  const REDUCED_MOTION = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function stripHtml(s) {
    return String(s || '').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function setPageMeta(title, desc) {
    document.title = title;
    if (desc) {
      const meta = document.querySelector('meta[name="description"]');
      if (meta) meta.setAttribute('content', desc);
    }
    const ogT = document.querySelector('meta[property="og:title"]');
    if (ogT) ogT.setAttribute('content', title);
    if (desc) {
      const ogD = document.querySelector('meta[property="og:description"]');
      if (ogD) ogD.setAttribute('content', desc);
      const twD = document.querySelector('meta[name="twitter:description"]');
      if (twD) twD.setAttribute('content', desc);
    }
    const twT = document.querySelector('meta[name="twitter:title"]');
    if (twT) twT.setAttribute('content', title);
  }
  function ensureCodeMirror() {
    if (window.CodeMirror) return Promise.resolve(true);
    if (typeof window.loadCodeMirror === 'function') {
      if (!window.__cmPromise) {
        window.__cmPromise = window.loadCodeMirror().then(ok => {
          if (!ok) window.__cmFailed = true;
          return ok;
        }, () => { window.__cmFailed = true; return false; });
      }
      return window.__cmPromise;
    }
    return Promise.resolve(false);
  }
  function safeClone(obj) {
    try { return JSON.parse(JSON.stringify(obj)); } catch (e) { return {}; }
  }

  /* ---------------- 主题 ---------------- */
  const SUN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>';
  const MOON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  function applyTheme(t) {
    store.theme = t;
    document.documentElement.setAttribute('data-theme', t);
    const btn = $('#themeBtn');
    if (btn) btn.innerHTML = t === 'dark' ? SUN_SVG : MOON_SVG;
    save();
  }

  /* ---------------- 最近一次运行上下文（用于反馈） ---------------- */
  let lastRun = null;
  function setLastRun(info) {
    lastRun = info;
    try { sessionStorage.setItem(LS_KEY + '_last_run', JSON.stringify(info)); } catch (e) { /* ignore */ }
  }
  function restoreLastRun() {
    try {
      const raw = sessionStorage.getItem(LS_KEY + '_last_run');
      if (raw) { const obj = JSON.parse(raw); if (obj && typeof obj === 'object') lastRun = obj; }
    } catch (e) { /* ignore */ }
  }

  /* ---------------- 隔离运行器（Web Worker） ---------------- */
  const Runner = (() => {
    let blobUrl = null;
    let seq = 0;
    let pyWorker = null;
    let pyActive = null;
    function workerUrl() {
      if (blobUrl) return blobUrl;
      const el = document.getElementById('runnerSrc');
      const src = el ? el.textContent : '';
      blobUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      return blobUrl;
    }
    function pack(d) {
      const res = {
        output: d.output || '', error: d.error || null, hint: d.hint || '',
        line: d.line || extractErrLine(d.error), value: d.value, hasValue: !!d.hasValue, pyodide: !!d.pyodide
      };
      return res;
    }
    function run(payload, opts) {
      opts = opts || {};
      const timeout = opts.timeout || RUN_TIMEOUT;
      let worker = null, settled = false, timer = null, finishFn = null;
      const start = performance.now();
      const promise = new Promise((resolve) => {
        const finish = (res) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          try { if (worker) worker.terminate(); } catch (e) { /* ignore */ }
          if (res.ms == null) res.ms = Math.max(1, Math.round(performance.now() - start));
          resolve(res);
        };
        finishFn = finish;
        try { worker = new Worker(workerUrl()); }
        catch (e) {
          finish({ output: '', error: '无法启动隔离运行环境（Web Worker）：' + ((e && e.message) || e) + '。请换用新版浏览器后重试。', hint: '', line: 0 });
          return;
        }
        timer = setTimeout(() => {
          finish({
            output: '',
            error: `运行超时（超过 ${(timeout / 1000).toFixed(0)} 秒），已自动停止。可能是死循环，请检查循环条件。`,
            hint: '检查循环条件是否永远为真、循环变量有没有更新，或者递归有没有终止条件。',
            line: 0, timeout: true
          });
        }, timeout);
        worker.onmessage = (ev) => { finish(pack(ev.data || {})); };
        worker.onerror = (ev) => {
          finish({ output: '', error: '运行环境出错：' + ((ev && ev.message) || '未知错误'), hint: '', line: 0 });
        };
        worker.postMessage({ id: ++seq, lang: payload.lang, code: payload.code, stdin: payload.stdin || '', expr: payload.expr || null, runtime: payload.runtime || '' });
      });
      return {
        promise,
        cancel() {
          if (settled) return;
          if (finishFn) finishFn({ output: '', error: '已手动停止运行。', hint: '', line: 0, stopped: true });
        }
      };
    }
    function dropPyWorker() {
      if (pyWorker) { try { pyWorker.terminate(); } catch (e) { /* ignore */ } }
      pyWorker = null;
    }
    function ensurePyWorker() {
      if (pyWorker) return pyWorker;
      const w = new Worker(workerUrl());
      w.onmessage = (ev) => {
        const active = pyActive;
        if (!active) return;
        pyActive = null;
        clearTimeout(active.timer);
        active.finish(pack(ev.data || {}));
      };
      w.onerror = (ev) => {
        const active = pyActive;
        if (!active) return;
        pyActive = null;
        clearTimeout(active.timer);
        dropPyWorker();
        active.finish({ output: '', error: '真实 Python 运行环境出错：' + ((ev && ev.message) || '未知错误'), hint: '', line: 0 });
      };
      pyWorker = w;
      return w;
    }
    // 真实 Python（Pyodide）复用常驻 Worker：首次加载后不再重复下载与初始化
    function runPyodide(payload, opts) {
      opts = opts || {};
      const timeout = opts.timeout || PYODIDE_TIMEOUT;
      let settled = false, timer = null;
      const start = performance.now();
      const promise = new Promise((resolve) => {
        const finish = (res) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (res.ms == null) res.ms = Math.max(1, Math.round(performance.now() - start));
          resolve(res);
        };
        try {
          if (pyActive) {
            finish({ output: '', error: '真实 Python 正在运行中，请等待上次运行结束或先停止。', hint: '', line: 0 });
            return;
          }
          const w = ensurePyWorker();
          pyActive = { finish };
          timer = setTimeout(() => {
            pyActive = null;
            dropPyWorker();
            finish({
              output: '',
              error: `真实 Python 运行超时（超过 ${(timeout / 1000).toFixed(0)} 秒），已自动终止并重置运行环境。`,
              hint: '检查循环条件、递归终止条件或是否在等待输入；超时后常驻环境已重置，下次运行会重新加载。',
              line: 0, timeout: true
            });
          }, timeout);
          w.postMessage({ id: ++seq, lang: 'python', code: payload.code, stdin: payload.stdin || '', expr: null, runtime: 'pyodide' });
        } catch (e) {
          finish({ output: '', error: '无法启动真实 Python 运行环境：' + ((e && e.message) || e), hint: '', line: 0 });
        }
      });
      return {
        promise,
        cancel() {
          if (settled) return;
          const active = pyActive;
          pyActive = null;
          if (active) clearTimeout(active.timer);
          dropPyWorker();
          const finish = active && active.finish;
          if (finish) finish({ output: '', error: '已手动停止运行。', hint: '', line: 0, stopped: true });
          else if (!settled) { settled = true; }
        }
      };
    }
    return {
      run(payload, opts) {
        if (payload && payload.runtime === 'pyodide') return runPyodide(payload, opts);
        return run(payload, opts);
      }
    };
  })();

  function extractErrLine(error) {
    const m = /第\s*(\d+)\s*行/.exec(error || '');
    return m ? parseInt(m[1], 10) : 0;
  }

  function friendlyHint(error) {
    const msg = error || '';
    if (!msg) return '';
    if (/使用了未定义的变量/.test(msg)) return '变量要先赋值才能使用：检查名字有没有拼错，字符串要加引号。';
    if (/下标越界|索引越界/.test(msg)) return '下标从 0 开始，最后一个元素的下标是「长度 - 1」。';
    if (/除数不能为 0|除以 0/.test(msg)) return '除数不能是 0：检查除法或取余运算里的分母。';
    if (/空指针|NULL 指针|段错误/.test(msg)) return '指针可能没有指向有效内存：检查 malloc 是否成功、指针是否为 NULL，以及 free 之后不要再访问。';
    if (/未定义的函数|未找到 main/.test(msg)) return '检查函数名拼写；C / C++ / Java 程序需要 main 入口。';
    if (/语法错误/.test(msg)) return '检查这一行附近的括号、引号、分号是否成对完整，注意不要混入中文标点。';
    if (/缩进/.test(msg)) return 'Python 用缩进表示代码块：冒号后的下一行要缩进 4 个空格，同一层代码缩进要一致。';
    if (/标准输入|标准输入已经|需要读取输入|请求输入/.test(msg)) return '到「自由练习场」下方的标准输入框填写输入内容（每行一组），或直接给变量赋值再练习。';
    if (/PYODIDE|Pyodide/.test(msg)) return '真实 Python 环境加载失败或超时，可以稍后重试，或在练习场切回「极速教学引擎（离线可用）」。';
    if (/不支持/.test(msg)) return '本教学环境只支持课程涉及的语法子集，可以在「自由练习场」的「支持哪些语法？」里查看替代写法。';
    return '';
  }

  /* ---------------- 常见报错词典 ---------------- */
  const ERROR_DICT = [
    { lang: 'Python', name: 'IndentationError（缩进错误）', match: /IndentationError|缩进错误|expected an indented block|unindent does not match/i, cause: 'Python 用缩进表示代码块：冒号后的下一行要缩进 4 个空格，同一层代码缩进必须一致。', fix: ['检查 if / for / while / def / class / try 行尾是否漏了冒号。', '把冒号下一行开始的内容整体缩进 4 个空格，不要混用 Tab 和空格。', '点编辑器工具栏的「⌘ 整理」可以自动理顺常见缩进。'], example: 'if score >= 60:\n    print("及格")   # 冒号后要有 4 个空格缩进' },
    { lang: 'Python', name: 'NameError（变量名未定义）', match: /NameError|使用了未定义的变量|is not defined/i, cause: '使用了还没赋值的变量，或者变量名拼写不一致（大小写敏感）。', fix: ['检查变量是否在使用前赋值。', '检查拼写和大小写：name 和 Name 是两个变量。', '字符串要加引号，函数名要加括号；拼错内置函数也会报 NameError。'], example: 'score = 90\nprint(score)   # 不要写成 print(scroe)' },
    { lang: 'Python', name: 'SyntaxError（语法错误）', match: /SyntaxError|语法错误|invalid syntax/i, cause: '这一行不符合 Python 语法：常见原因是漏冒号、括号 / 引号没成对、混用了中文标点。', fix: ['检查这一行及上一行末尾是否漏了冒号 : 或括号 )。', '把中文括号（）、中文引号“”换成英文 () 和 ""。', '赋值用 =，判断相等用 ==；if / for / while 条件后面加冒号。'], example: 'if age >= 18:      # 条件后要加英文冒号\n    print("成年")' },
    { lang: 'Python', name: 'TypeError（类型不匹配）', match: /TypeError|can only concatenate|unsupported operand|not supported between/i, cause: '把不同类型直接混在一起运算，例如 "年龄" + 18，或对字符串做减法。', fix: ['用 int() / float() / str() 先转换类型。', '字符串拼接前用 str(数字) 转成字符串，或改用 f-string。', 'input() 读到的是字符串，做数学运算前要先 int() 或 float()。'], example: 'age = 18\nprint("年龄：" + str(age))   # 或 print(f"年龄：{age}")' },
    { lang: 'Python', name: 'IndexError（下标越界）', match: /IndexError|list index out of range|下标越界|索引越界/i, cause: '访问了不存在的下标：下标从 0 开始，最后一个元素是 len(列表) - 1。', fix: ['打印 len(arr) 检查长度。', '循环访问时用 range(len(arr)) 或直接 for x in arr，避免多走一次。', '用 while 时确认下标小于长度。'], example: 'arr = [10, 20, 30]\nprint(arr[2])   # 最后一个下标是 2，不是 3' },
    { lang: 'Python', name: 'KeyError（字典键不存在）', match: /KeyError/i, cause: '用 d["键"] 读取了字典里不存在的键。', fix: ['先用 if key in d 判断，或使用 d.get(key, 默认值)。', '检查键名拼写和大小写。', '遍历时用 for k in d 或 d.items()。'], example: 'd = {"name": "小明"}\nprint(d.get("age", 0))   # 不存在时返回默认值 0' },
    { lang: 'Python', name: 'ValueError（值无法转换）', match: /ValueError|invalid literal|不是合法整数/i, cause: '值的内容不合法，例如 int("abc") 或解包数量不匹配。', fix: ['把 input() 得到的字符串先 strip() 再去掉空白。', '转换前用 isdigit() 判断，或写 try / except ValueError 处理非法输入。', '解包时确认左右两边数量一致。'], example: 's = "abc"\ntry:\n    n = int(s)\nexcept ValueError:\n    print("不是合法数字")' },
    { lang: 'Python', name: 'ZeroDivisionError（除以 0）', match: /ZeroDivisionError|除数不能为 0|除以 0|division by zero/i, cause: '除号 / 取模 % 或整除 // 右边的分母是 0。', fix: ['除法前用 if b != 0 判断。', '检查循环里累加 / 递减的分母变量是否变成了 0。'], example: 'a, b = 10, 0\nif b != 0:\n    print(a / b)\nelse:\n    print("除数不能为 0")' },
    { lang: 'Python', name: 'AttributeError（对象没有这个属性 / 方法）', match: /AttributeError|has no attribute/i, cause: '调用了该类型没有的属性或方法，或变量是 None。', fix: ['确认变量的类型是否正确，例如列表用 append，字符串用 split。', '检查是否把方法名拼错。', '如果变量可能是 None，先判断再调用。'], example: 'nums = [1, 2]\nnums.append(3)   # 列表用 append，不是 push' },
    { lang: 'C', name: "expected ';' before ...（缺少分号）", match: /expected\s+['"]?;|缺少分号|expected.*before/i, cause: 'C / C++ / Java 语句末尾必须用英文分号 ; 结束。', fix: ['检查报错行以及上一行末尾是否漏了分号。', '结构体、类定义结束的 } 后面也要加 ;（C / C++）。', '确认用的是英文分号，不是中文；。'], example: 'int a = 10;   // 末尾要有分号\nprintf("%d", a);' },
    { lang: 'C', name: 'implicit declaration of function（函数未声明）', match: /implicit declaration|未定义的函数|undefined reference|undefined symbol/i, cause: '调用了还没声明 / 定义的函数，或函数名拼错；也可能是缺少头文件。', fix: ['把函数定义写在 main 之前，或在 main 前加函数原型声明。', '检查函数名拼写和参数个数、类型是否一致。', 'printf / scanf 要 #include <stdio.h>，strlen 要 #include <string.h>。'], example: '#include <stdio.h>\nint add(int a, int b);   // 先声明\nint main() { printf("%d", add(1, 2)); return 0; }\nint add(int a, int b) { return a + b; }' },
    { lang: 'C', name: '格式符不匹配 / printf 输出异常', match: /format .* expects|格式符|conversion.*%d/i, cause: 'printf / scanf 的占位符和变量类型不一致，例如用 %d 输出 double，或 scanf 漏了 &。', fix: ['int 用 %d，double 用 %lf（scanf）或 %f / %.2f（printf），char 用 %c，字符串用 %s。', 'scanf("%d", &n) 里变量前要加取地址符 &（字符串数组名除外）。', '检查参数个数是否和占位符一一对应。'], example: 'int n; double x;\nscanf("%d %lf", &n, &x);\nprintf("n=%d x=%.2f\\n", n, x);' },
    { lang: 'C', name: 'Segmentation fault / 空指针 / 段错误', match: /segmentation fault|段错误|空指针|NULL pointer|invalid memory/i, cause: '访问了没有权限或没有指向有效内存的地址：常见于未初始化指针、malloc 返回 NULL 还继续用、free 之后再次访问。', fix: ['指针使用前先赋值，或 malloc 后检查 if (p == NULL)。', 'free(p) 后把 p 置为 NULL，不要再次访问已释放内存。', '数组下标不要越界；scanf 写指针时不要漏 &。'], example: 'int *p = (int *)malloc(sizeof(int));\nif (p != NULL) { *p = 10; printf("%d", *p); free(p); p = NULL; }' },
    { lang: 'C++', name: "was not declared in this scope（标识符未定义）", match: /was not declared|not declared in this scope|未声明|未定义/i, cause: '使用了未声明的变量、函数或类型，或忘了 using namespace std / 头文件。', fix: ['检查拼写和大小写。', '用 vector、string、map 要 #include <vector> 等，并写 std:: 或 using namespace std;。', '变量要先定义再使用。'], example: '#include <iostream>\n#include <vector>\nusing namespace std;\nint main() { vector<int> v; v.push_back(1); return 0; }' },
    { lang: 'C++', name: 'vector 下标越界 / 空容器访问', match: /vector.*(range|subscript|out of range)|vector.*越界/i, cause: '用 v[i] 访问了不存在的元素，或对空 vector 调用 front() / back() / pop_back()。', fix: ['访问前检查 !v.empty() 且 i < v.size()。', '循环条件用 i < v.size()，不要写成 i <= v.size()。', 'push_back 后才能访问 back()。'], example: 'vector<int> v;\nv.push_back(10);\nif (!v.empty()) cout << v.back();' },
    { lang: 'Java', name: 'cannot find symbol（找不到符号）', match: /cannot find symbol|找不到符号/i, cause: 'Java 编译器不认识这个变量、方法或类：多半是拼写错误、作用域不对或缺少导入。', fix: ['检查大小写和拼写；变量要先声明再使用。', '在大括号内部声明的变量，外面不能直接用。', '使用 ArrayList / HashMap 要 import java.util.*;，或在代码里写完整包名。'], example: 'int score = 90;\nSystem.out.println(score);   // 不要写成 Score' },
    { lang: 'Java', name: 'NullPointerException（空指针异常）', match: /NullPointerException|空指针/i, cause: '对一个值为 null 的对象调用方法或访问属性，常见于数组未初始化、字符串为 null、找不到对象。', fix: ['使用对象前判断 if (obj != null)。', 'String 比较内容用 "abc".equals(s)，不要用 s.equals("abc")（s 可能为 null）。', '数组元素和对象要 new 出来后才能使用。'], example: 'String s = null;\nif ("abc".equals(s)) System.out.println("相等");' },
    { lang: 'Java', name: 'ArrayIndexOutOfBoundsException（数组越界）', match: /ArrayIndexOutOfBounds|数组越界/i, cause: '访问了数组 / 列表范围之外的下标：合法下标是 0 到 length - 1。', fix: ['用 arr.length（数组）或 list.size()（集合）检查边界。', '循环条件用 i < arr.length，不要用 <=。'], example: 'int[] arr = {1, 2, 3};\nfor (int i = 0; i < arr.length; i++) System.out.println(arr[i]);' },
    { lang: 'Java', name: 'NumberFormatException（数字格式异常）', match: /NumberFormatException|无法转换/i, cause: 'Integer.parseInt() 收到了空字符串、字母或带空格的文本。', fix: ['先 trim() 去掉首尾空格。', '用 try / catch 捕获 NumberFormatException 并提示用户重新输入。'], example: 'try {\n    int n = Integer.parseInt("90");\n} catch (NumberFormatException e) {\n    System.out.println("请输入整数");\n}' },
    { lang: 'Java', name: 'missing return statement（缺少返回值）', match: /missing return|缺少 return/i, cause: '有返回值的方法在某个分支（例如 if 外或 else 分支）没有 return。', fix: ['确保所有执行路径都有 return。', 'void 方法不返回值；有返回值的方法最后补一条兜底 return。'], example: 'static int max(int a, int b) {\n    if (a > b) return a;\n    return b;\n}' },
    { lang: 'JavaScript', name: 'ReferenceError（变量未定义）', match: /ReferenceError|is not defined/i, cause: '使用了未声明的变量，或变量拼写错误 / 作用域不对。', fix: ['用 let / const 先声明再使用。', '检查大小写和作用域：函数里声明的变量外面不能用。', '注意 document / window 在纯 Worker 运行模式不可用。'], example: 'let name = "小码";\nconsole.log(name);' },
    { lang: 'JavaScript', name: 'TypeError: Cannot read properties of undefined / null', match: /Cannot read propert|Cannot read properties|undefined is not an object/i, cause: '对 undefined 或 null 读取属性 / 调用方法，常见于查不到 DOM 元素、对象字段不存在或异步数据没回来。', fix: ['先判断对象是否存在，或用可选链 obj?.name。', '操作 DOM 前确认元素已存在，脚本放在 </body> 前或延迟执行。', '检查 querySelector 的选择器是否写对。'], example: 'const el = document.querySelector("#title");\nif (el) el.textContent = "你好";' },
    { lang: 'JavaScript', name: 'NaN（不是有效数字）', match: /NaN|not a number/i, cause: '把非数字字符串参与了数学运算，或从 undefined 读取了数字。', fix: ['用 Number(x) 或 parseInt(x, 10) 明确转换。', '用 Number.isNaN(n) 判断结果是否合法。'], example: 'const n = Number("12");\nif (!Number.isNaN(n)) console.log(n + 1);' },
    { lang: 'HTML / CSS', name: '标签未闭合 / 样式选择器没生效', match: /标签|样式未生效|选择器|DOCTYPE|布局/i, cause: 'HTML 标签嵌套错误、缺少闭合标签，或 CSS 选择器写错（id 用 #，class 用 .）。', fix: ['检查开始标签和结束标签是否成对，li 要放在 ul / ol 里面。', '类选择器写 .card，id 选择器写 #app，标签选择器直接写 h1。', '样式属性名用英文冒号、英文分号结尾，例如 display: flex;。'], example: '<ul>\n  <li>第一项</li>\n</ul>\n<style>.card { padding: 16px; }</style>' },
    { lang: '通用', name: '运行超时 / 标准输入等待', match: /运行超时|超时|标准输入|需要读取输入|请求输入|timeout/i, cause: '程序可能陷入死循环、递归没有终止条件，或在等待标准输入但输入框是空的。', fix: ['检查 while / for 循环变量是否更新、递归是否收敛。', '练习场和练习区的「标准输入」要按题目要求填好（每行一组）。', '可在练习场把超时限制调到 10 秒，或点击「停止」后修改。'], example: 'i = 0\nwhile i < 5:\n    print(i)\n    i += 1   # 不要忘了更新循环变量' },
    { lang: '通用', name: '教学引擎不支持该语法', match: /不支持|教学引擎|无法解析|not supported/i, cause: 'Python / C / C++ / Java 教学版只实现了课程涉及的语法子集，不是完整语言环境。', fix: ['查看练习场「支持哪些语法？」里给出的替代写法。', 'Python 可在练习场切换到「真实 Python（Pyodide，需联网）」运行完整 CPython。', '如果确认是课程范围内写法，点右上角「反馈问题」把代码和报错发给我们。'], example: 'Python 教学引擎不支持 lambda：\n# 用 def 小函数替代\n# square = lambda x: x * x\ndef square(x):\n    return x * x' }
  ];
  function matchErrorDict(msg) {
    const text = String(msg || '');
    if (!text) return null;
    return ERROR_DICT.find(e => { try { return e.match.test(text); } catch (err) { return false; } }) || null;
  }
  function errDictLinkHTML(msg) {
    const e = matchErrorDict(msg);
    return `<button type="button" class="err-dict-link" data-err="${esc(String(msg || '').slice(0, 180))}">${e ? '📖 查看「' + esc(e.name) + '」怎么修 →' : '📖 打开常见报错词典 →'}</button>`;
  }
  function bindErrDictLinks(root) {
    $$('.err-dict-link', root || document).forEach(btn => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', () => { pendingErrorQuery = btn.dataset.err || ''; go('#/errors'); });
    });
  }
  let pendingErrorQuery = '';

  /* ---------------- 习题输出逐用例 diff ---------------- */
  function splitDiffLines(s) {
    const t = String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/\n+$/, '');
    return t === '' ? [''] : t.split('\n');
  }
  function inlineDiffHTML(a, b) {
    const x = String(a), y = String(b);
    let pre = 0;
    while (pre < x.length && pre < y.length && x[pre] === y[pre]) pre++;
    let sx = x.length, sy = y.length;
    while (sx > pre && sy > pre && x[sx - 1] === y[sy - 1]) { sx--; sy--; }
    const sameA = esc(x.slice(0, pre)), sameB = esc(y.slice(sy));
    const midA = esc(x.slice(pre, sx)), midB = esc(y.slice(pre, sy));
    return {
      exp: sameA + (midA ? `<mark class="diff-hl">${midA}</mark>` : '') + sameB,
      act: sameA + (midB ? `<mark class="diff-hl">${midB}</mark>` : '') + sameB
    };
  }
  function lineDiffRows(expected, actual) {
    const A = splitDiffLines(expected), B = splitDiffLines(actual);
    const n = A.length, m = B.length;
    if (n * m > 40000) {
      const rows = [];
      const len = Math.max(n, m);
      for (let i = 0; i < len; i++) rows.push({ a: i < n ? A[i] : null, b: i < m ? B[i] : null, aNo: i < n ? i + 1 : null, bNo: i < m ? i + 1 : null });
      return rows;
    }
    const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
    const rows = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) { rows.push({ same: true, a: A[i], b: B[j], aNo: i + 1, bNo: j + 1 }); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { rows.push({ del: true, a: A[i], b: null, aNo: i + 1, bNo: null }); i++; }
      else { rows.push({ add: true, a: null, b: B[j], aNo: null, bNo: j + 1 }); j++; }
    }
    while (i < n) { rows.push({ del: true, a: A[i], b: null, aNo: i + 1, bNo: null }); i++; }
    while (j < m) { rows.push({ add: true, a: null, b: B[j], aNo: null, bNo: j + 1 }); j++; }
    return rows;
  }
  function diffHTML(expected, actual) {
    const rows = lineDiffRows(expected, actual);
    const limited = rows.slice(0, 80);
    let html = '<div class="diff-view" role="group" aria-label="期望与实际输出差异"><div class="diff-title">期望 vs 实际（差异高亮）</div><div class="diff-table"><div class="diff-col-head"><span>期望输出</span><span>实际输出</span></div>';
    for (let k = 0; k < limited.length; k++) {
      const r = limited[k];
      let expCell = '', actCell = '';
      if (r.same) {
        expCell = esc(r.a); actCell = esc(r.b);
      } else if (r.del) {
        expCell = `<span class="diff-del">${esc(r.a)}</span>`; actCell = '<span class="diff-empty">（缺少这一行）</span>';
      } else {
        expCell = '<span class="diff-empty">（多出这一行）</span>'; actCell = `<span class="diff-add">${esc(r.b)}</span>`;
      }
      // 相邻的删除 + 新增配对做行内字符级高亮
      if (r.del && limited[k + 1] && limited[k + 1].add) {
        const cell = inlineDiffHTML(r.a, limited[k + 1].b);
        expCell = `<span class="diff-del">${cell.exp}</span>`;
        actCell = `<span class="diff-add">${cell.act}</span>`;
        k++;
      } else if (r.add && k > 0 && limited[k - 1].del) {
        continue; // 已与上一行删除配对展示
      }
      const ln = r.aNo || '';
      const rn = r.bNo || '';
      html += `<div class="diff-row${r.same ? ' same' : r.del ? ' del' : r.add ? ' add' : ''}"><div class="diff-cell"><i>${ln}</i><code>${expCell}</code></div><div class="diff-cell"><i>${rn}</i><code>${actCell}</code></div></div>`;
    }
    if (rows.length > limited.length) html += `<div class="diff-more">… 还有 ${rows.length - limited.length} 行差异未显示</div>`;
    html += '</div></div>';
    return html;
  }

  /* ---------------- 代码自动补全与格式化 ---------------- */
  const HINT_WORDS = {
    python: 'def class return if elif else for while in break continue pass import from as try except finally raise with open lambda None True False and or not print input range len list dict set tuple str int float bool sorted enumerate zip any all reversed random math json abs min max sum isinstance super self'.split(' '),
    c: 'int double float char void long short unsigned signed struct typedef enum sizeof return if else for while do switch case break continue const static malloc calloc free printf scanf puts getchar fopen fclose fprintf fscanf fgets fputs FILE NULL include define'.split(' '),
    cpp: 'int double float char void bool long short unsigned signed string vector map class struct public private protected return if else for while do switch case break continue const static new delete this using namespace std cin cout endl push_back pop_back size empty front back begin end printf include define'.split(' '),
    java: 'public private protected class interface extends implements static final void int double float char boolean long short String System out println print return if else for while do switch case break continue new this super try catch finally throw throws ArrayList List HashMap LinkedHashMap Map Scanner nextInt nextLine size add get set remove containsKey put keySet values import package'.split(' '),
    javascript: 'const let var function return if else for while do switch case break continue new this class extends super try catch finally throw console log typeof instanceof Array Object String Number Boolean JSON localStorage document querySelector addEventListener map filter reduce push forEach length true false null undefined async await fetch Promise'.split(' '),
    html: 'div span p h1 h2 h3 a ul ol li table tr td th form input button label select option textarea img section header footer main nav article style script link meta charset class id href src type value placeholder onclick'.split(' '),
    css: 'display flex grid justify-content align-items margin padding border border-radius background background-color color font-size font-weight width height max-width min-height position absolute relative fixed transition animation transform box-shadow gap'.split(' ')
  };
  function hintModeKey(mode) {
    if (!mode) return 'python';
    if (/python/i.test(mode)) return 'python';
    if (/css/i.test(mode)) return 'css';
    if (/html/i.test(mode)) return 'html';
    if (/javascript/i.test(mode)) return 'javascript';
    if (/c\+\+/i.test(mode)) return 'cpp';
    if (/java/i.test(mode)) return 'java';
    if (/c/i.test(mode)) return 'c';
    return 'python';
  }
  let hintInstalled = false;
  function installHint() {
    if (hintInstalled || !window.CodeMirror) return;
    hintInstalled = true;
    CodeMirror.registerHelper('hint', 'codelab', function (cm) {
      const cur = cm.getCursor();
      const line = cm.getLine(cur.line).slice(0, cur.ch);
      const m = /([A-Za-z_$][\w$]*)$/.exec(line);
      if (!m) return null;
      const prefix = m[1];
      const key = hintModeKey(cm.getOption('mode'));
      const words = new Set(HINT_WORDS[key] || HINT_WORDS.python);
      const doc = cm.getValue();
      const re = /[A-Za-z_$][\w$]*/g;
      let mm;
      while ((mm = re.exec(doc))) { if (mm[0].length > 1 && mm[0].length < 40) words.add(mm[0]); }
      const lower = prefix.toLowerCase();
      const list = Array.from(words).filter(w => w !== prefix && w.toLowerCase().startsWith(lower))
        .sort((a, b) => a.length - b.length || a.localeCompare(b)).slice(0, 40);
      if (!list.length) return null;
      return { list, from: CodeMirror.Pos(cur.line, cur.ch - prefix.length), to: cur };
    });
  }
  function formatCLike(code, lang) {
    const lines = String(code || '').replace(/\r\n?/g, '\n').split('\n');
    let depth = 0;
    const out = [];
    for (let raw of lines) {
      let line = raw.trim();
      if (!line) { out.push(''); continue; }
      const pre = /^#/.test(line);
      if (pre) { out.push(line); continue; }
      const startsClose = /^[}\])]/.test(line);
      const showDepth = Math.max(0, depth - (startsClose ? 1 : 0));
      out.push('    '.repeat(showDepth) + line);
      // 去除字符串和注释中的括号，避免误计数
      const clean = line.replace(/"(?:\\.|[^"\\])*"/g, '""').replace(/'(?:\\.|[^'\\])*'/g, "''").replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
      const opens = (clean.match(/[{([]/g) || []).length;
      const closes = (clean.match(/[})\]]/g) || []).length;
      depth = Math.max(0, depth + opens - closes);
    }
    return out.join('\n');
  }
  function formatPython(code) {
    const lines = String(code || '').replace(/\r\n?/g, '\n').split('\n');
    let indent = 0;
    const out = [];
    let inTriple = null;
    for (let raw of lines) {
      const trimmed = raw.trim();
      if (inTriple) {
        out.push(raw.replace(/^\s+/, '    '.repeat(indent)));
        if (raw.includes(inTriple)) inTriple = null;
        continue;
      }
      if (!trimmed) { out.push(''); continue; }
      if (/^(elif\b|else\s*:|except\b|finally\s*:|case\b)/.test(trimmed) || /^(\)|\]|\})/.test(trimmed)) indent = Math.max(0, indent - 1);
      out.push('    '.repeat(indent) + trimmed);
      const codePart = trimmed.replace(/#.*$/, '').replace(/'(?:\\.|[^'\\])*'/g, "''").replace(/"(?:\\.|[^"\\])*"/g, '""').replace(/\s+$/, '');
      const opens = (codePart.match(/[({[]/g) || []).length;
      const closes = (codePart.match(/[)}\]]/g) || []).length;
      if (opens > closes) { indent += 1; continue; }
      if (closes > opens) { indent = Math.max(0, indent - (closes - opens)); }
      if (codePart.endsWith(':')) indent += 1;
      const t = /("""|''')/.exec(trimmed);
      if (t && (trimmed.split(t[1]).length % 2 === 0)) inTriple = t[1];
    }
    return out.join('\n');
  }
  function formatHTML(code) {
    const lines = String(code || '').replace(/\r\n?/g, '\n').split('\n');
    let depth = 0;
    const out = [];
    for (let raw of lines) {
      let line = raw.trim();
      if (!line) { out.push(''); continue; }
      const isClose = /^<\//.test(line);
      out.push('  '.repeat(Math.max(0, depth - (isClose ? 1 : 0))) + line);
      const clean = line.replace(/<!--.*?-->/g, '');
      const opens = (clean.match(/<([a-zA-Z][\w-]*)[^<>]*>/g) || []).filter(t => !/^<(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)\b/i.test(t) && !/\/>\s*$/.test(t));
      const closes = (clean.match(/<\/[a-zA-Z][\w-]*\s*>/g) || []).length;
      depth = Math.max(0, depth + opens.length - closes);
    }
    return out.join('\n');
  }
  function formatCode(code, lang) {
    const key = lang === 'dsa' ? 'python' : lang;
    if (key === 'python') return formatPython(code);
    if (key === 'html') return formatHTML(code);
    return formatCLike(code, key);
  }

  function errorDisplay(res) {
    if (!res || !res.error) return '';
    let msg = res.error;
    if (res.line && !/第\s*\d+\s*行/.test(msg)) msg = `第 ${res.line} 行：${msg}`;
    return msg;
  }

  function makeJob(payload, opts) {
    opts = opts || {};
    const job = Runner.run(payload, { timeout: opts.timeout || runTimeoutMs() });
    job.promise = job.promise.then(res => {
      if (!res.hint && res.error) res.hint = friendlyHint(res.error);
      if (res.error === 'PYODIDE_LOAD_FAILED') {
        res.hint = '真实 Python 环境（Pyodide）加载失败，已为你自动改用极速教学引擎。请检查网络后重试，或继续使用教学引擎。';
      }
      return res;
    });
    return job;
  }

  /* ---------------- HTML 沙箱工具与浏览器内评测探针 ---------------- */
  // 预览与评测统一注入：内存版 localStorage + 本地模拟接口（不读写用户真实存储）
  function sandboxKitScript(seedStorage) {
    const seed = safeClone(seedStorage || {});
    const json = JSON.stringify(seed).replace(/<\//g, '<\\/');
    return `(function(){
  var seed = ${json};
  var data = {};
  for (var sk in seed) { if (Object.prototype.hasOwnProperty.call(seed, sk)) data[sk] = typeof seed[sk] === 'string' ? seed[sk] : JSON.stringify(seed[sk]); }
  var shim = {
    getItem: function(k){ k = String(k); return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function(k, v){ data[String(k)] = String(v); },
    removeItem: function(k){ delete data[String(k)]; },
    clear: function(){ for (var k in data) delete data[k]; },
    key: function(i){ var ks = Object.keys(data); return i >= 0 && i < ks.length ? ks[i] : null; }
  };
  Object.defineProperty(shim, 'length', { get: function(){ return Object.keys(data).length; } });
  try { Object.defineProperty(window, 'localStorage', { value: shim, configurable: true }); }
  catch (e) { try { window.localStorage = shim; } catch (e2) {} }
  var mocks = {
    '/api/greeting': { message: '你好，异步世界' },
    '/api/user': { name: '小明' },
    '/api/todos': [{ id: 1, text: '示例待办', done: false }]
  };
  var origFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function(url, opts){
    var key = typeof url === 'string' ? url.split('?')[0] : '';
    if (Object.prototype.hasOwnProperty.call(mocks, key)) {
      var body = JSON.stringify(mocks[key]);
      return Promise.resolve({
        ok: true, status: 200, statusText: 'OK',
        json: function(){ return Promise.resolve(JSON.parse(body)); },
        text: function(){ return Promise.resolve(body); }
      });
    }
    if (origFetch) return origFetch(url, opts);
    return Promise.reject(new Error('预览沙箱未配置该接口：' + key));
  };
})();`;
  }
  function injectAtHead(html, snippet) {
    const s = String(html || '');
    if (/<head[^>]*>/i.test(s)) return s.replace(/<head[^>]*>/i, m => m + '\n' + snippet);
    if (/<html[^>]*>/i.test(s)) return s.replace(/<html[^>]*>/i, m => m + '\n<head>' + snippet + '</head>');
    if (/^\s*<!doctype[^>]*>/i.test(s)) return s.replace(/^\s*(<!doctype[^>]*>)/i, (m, d) => d + '\n' + snippet);
    return snippet + '\n' + s;
  }
  function injectAtEnd(html, snippet) {
    const s = String(html || '');
    if (/<\/body>/i.test(s)) return s.replace(/<\/body>/i, snippet + '\n</body>');
    return s + '\n' + snippet;
  }
  function buildPreviewDoc(code, seedStorage) {
    return injectAtHead(code, '<script>' + sandboxKitScript(seedStorage).replace(/<\/script/gi, '<\\/script') + '</script>');
  }

  function htmlProbeScript(tests) {
    const json = JSON.stringify(tests).replace(/<\//g, '<\\/');
    return `<script>(function(){
  var tests = ${json};
  // 沙箱 iframe 内不允许跳转：拦截表单默认提交，保证测试流程不中断（用户自己的 submit 监听仍会执行）
  document.addEventListener('submit', function(e){ e.preventDefault(); }, true);
  window.addEventListener('error', function(e){
    try { parent.postMessage({ __codelabEval: true, token: ${JSON.stringify('__TOKEN__')}, results: [{ ok: false, msg: '页面脚本出错：' + (e.message || e.type || '未知错误') }] }, '*'); } catch (err) {}
  });
  function qsa(sel){ return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function norm(s){ return String(s == null ? '' : s).replace(/\\s+/g, ' ').trim(); }
  function normCss(s){ return String(s == null ? '' : s).replace(/\\s+/g, '').toLowerCase(); }
  function textOf(el){ return norm(el.textContent); }
  function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function runAction(a){
    if (a.action === 'input') {
      var el = qsa(a.selector)[0];
      if (!el) throw new Error('找不到输入框：' + a.selector);
      el.focus();
      el.value = a.value == null ? '' : String(a.value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if (a.action === 'click') {
      var c = qsa(a.selector)[0];
      if (!c) throw new Error('找不到可点击元素：' + a.selector);
      c.click();
      return;
    }
    if (a.action === 'submit') {
      var f = qsa(a.selector)[0];
      if (!f) throw new Error('找不到表单：' + a.selector);
      f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    }
  }
  function checkRule(c){
    var target = norm(c.selector).replace(/\\s*,\\s*/g, ',');
    var props = c.prop === 'background' ? ['background', 'background-color'] : [c.prop];
    var sheets = Array.prototype.slice.call(document.styleSheets);
    function inspect(rules){
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i];
        if (r.selectorText) {
          var sels = r.selectorText.split(',').map(function(x){ return norm(x); });
          if (sels.indexOf(norm(c.selector)) >= 0) {
            for (var p = 0; p < props.length; p++) {
              var prop = props[p];
              var camel = prop.replace(/-([a-z])/g, function(_, ch){ return ch.toUpperCase(); });
              var val = (r.style && (r.style.getPropertyValue(prop) || r.style[camel])) || '';
              if (val && norm(val)) return true;
            }
          }
        }
        // 继续检查嵌套规则（例如 @media 内的样式）；CSSStyleRule 现在也可能带空 cssRules，不能因此跳过自身
        if (r.cssRules && r.cssRules.length && inspect(r.cssRules)) return true;
      }
      return false;
    }
    for (var s = 0; s < sheets.length; s++) {
      var rules = null;
      try { rules = sheets[s].cssRules; } catch (e) { rules = null; }
      if (rules && inspect(rules)) return true;
    }
    return false;
  }
  function checkKeyframes(){
    var sheets = Array.prototype.slice.call(document.styleSheets);
    function inspect(rules){
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i];
        if (r.type === 7 || (r.constructor && /Keyframes/i.test(r.constructor.name)) || /@keyframes/i.test(r.cssText || '')) return true;
        if (r.cssRules && inspect(r.cssRules)) return true;
      }
      return false;
    }
    for (var s = 0; s < sheets.length; s++) {
      var rules = null;
      try { rules = sheets[s].cssRules; } catch (e) { rules = null; }
      if (rules && inspect(rules)) return true;
    }
    return false;
  }
  function checkOne(c){
    if (c.type === 'doctype') {
      var want = String(c.expect || 'html').toLowerCase();
      return { ok: !!(document.doctype && String(document.doctype.name || '').toLowerCase() === want), msg: document.doctype ? '当前 DOCTYPE 为 ' + document.doctype.name : '缺少 <!DOCTYPE html> 声明' };
    }
    if (c.type === 'dom') {
      var els = qsa(c.selector);
      if (c.exact != null && els.length !== c.exact) return { ok: false, msg: c.selector + ' 数量应为 ' + c.exact + '，实际为 ' + els.length };
      if (c.min != null && els.length < c.min) return { ok: false, msg: c.selector + ' 至少需要 ' + c.min + ' 个，实际为 ' + els.length };
      if (c.max != null && els.length > c.max) return { ok: false, msg: c.selector + ' 最多 ' + c.max + ' 个，实际为 ' + els.length };
      if (c.text != null) {
        var wantText = norm(c.text);
        if (!els.some(function(el){ return textOf(el) === wantText; })) return { ok: false, msg: c.selector + ' 的文字应为“' + wantText + '”，实际为“' + (els[0] ? textOf(els[0]).slice(0, 80) : '（元素不存在）') + '”' };
      }
      if (c.containsText != null) {
        var sub = norm(c.containsText);
        if (!els.some(function(el){ return textOf(el).indexOf(sub) >= 0; })) return { ok: false, msg: c.selector + ' 中没有找到文字“' + sub + '”' };
      }
      if (c.nonEmptyText) {
        if (!els.some(function(el){ return textOf(el).length > 0; })) return { ok: false, msg: c.selector + ' 的文字内容为空' };
      }
      if (c.hasClass) {
        if (!els.some(function(el){ return el.classList && el.classList.contains(c.hasClass); })) return { ok: false, msg: c.selector + ' 缺少类名 ' + c.hasClass };
      }
      if (c.attr) {
        if (!els.some(function(el){ return el.hasAttribute(c.attr); })) return { ok: false, msg: c.selector + ' 缺少属性 ' + c.attr };
        if (c.nonEmptyAttr && !els.some(function(el){ return norm(el.getAttribute(c.attr)).length > 0; })) return { ok: false, msg: c.selector + ' 的 ' + c.attr + ' 属性为空' };
      }
      return { ok: true };
    }
    if (c.type === 'computed') {
      var cel = qsa(c.selector)[0];
      if (!cel) return { ok: false, msg: '找不到元素 ' + c.selector };
      var cs = getComputedStyle(cel);
      var camel = c.prop.replace(/-([a-z])/g, function(_, ch){ return ch.toUpperCase(); });
      var val = cs[camel] || cs.getPropertyValue(c.prop);
      var v = normCss(val);
      if (c.expect != null && v !== normCss(c.expect)) return { ok: false, msg: c.selector + ' 的 ' + c.prop + ' 应为 ' + c.expect + '，实际为 ' + val };
      if (c.not != null && v === normCss(c.not)) return { ok: false, msg: c.selector + ' 的 ' + c.prop + ' 仍是默认值 ' + val + '，样式未生效' };
      return { ok: true };
    }
    if (c.type === 'rule') {
      return checkRule(c) ? { ok: true } : { ok: false, msg: '样式表中没有找到选择器 ' + c.selector + ' 上的 ' + c.prop + ' 属性（注释里的文字不算）' };
    }
    if (c.type === 'keyframes') {
      return checkKeyframes() ? { ok: true } : { ok: false, msg: '样式表中没有定义 @keyframes 动画' };
    }
    if (c.type === 'storage') {
      var raw = null;
      try { raw = localStorage.getItem(c.key); } catch (e) { return { ok: false, msg: '读取 localStorage 失败' }; }
      if (c.equals != null) return raw === String(c.equals) ? { ok: true } : { ok: false, msg: 'localStorage["' + c.key + '"] 应为“' + c.equals + '”，实际为“' + (raw == null ? 'null' : raw) + '”' };
      if (c.jsonLength != null) {
        try {
          var arr = JSON.parse(raw || '[]');
          var len = Array.isArray(arr) ? arr.length : -1;
          return len === c.jsonLength ? { ok: true } : { ok: false, msg: 'localStorage["' + c.key + '"] 解析后的条目数应为 ' + c.jsonLength + '，实际为 ' + len };
        } catch (e) { return { ok: false, msg: 'localStorage["' + c.key + '"] 不是合法 JSON' }; }
      }
      return { ok: raw != null };
    }
    return { ok: false, msg: '未知的测试类型：' + c.type };
  }
  async function runTest(t){
    if (t.type === 'flow') {
      var acts = t.actions || [];
      for (var a = 0; a < acts.length; a++) {
        try { runAction(acts[a]); } catch (e) { return { ok: false, msg: e.message || String(e) }; }
        await sleep(25);
      }
      var wait = t.wait != null ? t.wait : (acts.length ? 80 : 260);
      await sleep(wait);
      var checks = t.checks || [];
      for (var i = 0; i < checks.length; i++) {
        var r = checkOne(checks[i]);
        if (!r.ok) {
          var label = checks[i].label ? checks[i].label + '：' : '';
          return { ok: false, msg: label + (r.msg || '检查未通过') };
        }
      }
      return { ok: true };
    }
    return checkOne(t);
  }
  async function boot(){
    var out = [];
    for (var i = 0; i < tests.length; i++) {
      try { out.push(await runTest(tests[i])); }
      catch (e) { out.push({ ok: false, msg: (e && e.message) || String(e) }); }
    }
    parent.postMessage({ __codelabEval: true, token: ${JSON.stringify('__TOKEN__')}, results: out }, '*');
  }
  var started = false;
  function startProbe(){ if (started) return; started = true; setTimeout(boot, 15); }
  if (document.readyState === 'complete') startProbe();
  else window.addEventListener('load', startProbe);
  // 兜底：某些浏览器环境下沙箱 iframe 的 load 事件可能延迟或不触发，确保探针一定会执行
  setTimeout(startProbe, 80);
})();</script>`;
  }

  // 在隔离 iframe 中真实加载用户 HTML，并用 DOM / 计算样式 / CSS 规则探针评估一条测试
  function evalHtmlTestInFrame(test, code, timeout) {
    timeout = timeout || 3200;
    return new Promise((resolve) => {
      const token = 't' + Math.random().toString(36).slice(2) + Date.now();
      const iframe = document.createElement('iframe');
      iframe.setAttribute('sandbox', 'allow-scripts allow-forms allow-modals allow-popups');
      iframe.setAttribute('aria-hidden', 'true');
      iframe.style.cssText = 'position:fixed;left:-9999px;top:0;width:' + (test.atWidth || 960) + 'px;height:640px;border:0;visibility:hidden;';
      let done = false;
      const finish = (res) => {
        if (done) return;
        done = true;
        window.removeEventListener('message', onMsg);
        clearTimeout(timer);
        try { iframe.remove(); } catch (e) { /* ignore */ }
        resolve(res);
      };
      const onMsg = (ev) => {
        // 只校验随机 token，不依赖 ev.source（不同 Chromium 版本下沙箱 iframe 的 source 可能不稳定）
        const d = ev.data || {};
        if (!d.__codelabEval || d.token !== token || !Array.isArray(d.results)) return;
        const r = d.results[0] || { ok: false, msg: '探针没有返回结果' };
        finish({ ok: !!r.ok, msg: r.msg || '' });
      };
      const timer = setTimeout(() => finish({ ok: false, msg: '页面加载或执行超时（超过 ' + (timeout / 1000).toFixed(1) + ' 秒）' }), timeout);
      window.addEventListener('message', onMsg);
      const kit = '<script>' + sandboxKitScript(test.seedStorage || null).replace(/<\/script/gi, '<\\/script') + '</script>';
      var probe = htmlProbeScript([test]).replace(/__TOKEN__/g, token);
      let doc = injectAtHead(code, kit);
      doc = injectAtEnd(doc, probe);
      // 先挂载再设置 srcdoc：避免极少数情况下 srcdoc 导航与挂载竞态导致 load 事件丢失
      document.body.appendChild(iframe);
      iframe.srcdoc = doc;
    });
  }

  /* ---------------- 编辑器封装 ---------------- */
  function makeEditor(textarea, lang, onRun) {
    if (window.CodeMirror) {
      installHint();
      const smallScreen = function () { return window.innerWidth <= 640; };
      const extraKeys = {
        'Ctrl-Enter': onRun,
        'Cmd-Enter': onRun
      };
      if (CodeMirror.showHint && CodeMirror.hint && CodeMirror.hint.codelab) {
        extraKeys['Ctrl-Space'] = (cm) => { try { cm.showHint({ hint: CodeMirror.hint.codelab, completeSingle: false }); } catch (e) { /* ignore */ } };
      }
      const cm = CodeMirror.fromTextArea(textarea, {
        mode: MODE_MAP[lang] || 'text/plain',
        theme: 'dracula',
        lineNumbers: true,
        lineWrapping: smallScreen(),
        tabSize: 4,
        indentUnit: 4,
        matchBrackets: true,
        autoCloseBrackets: true,
        extraKeys
      });
      let suppress = false;
      let changeCb = null;
      let markedLine = -1;
      let hintTimer = null;
      const fit = () => {
        const lines = cm.lineCount();
        const maxH = smallScreen() ? 340 : 420;
        const h = Math.min(Math.max(lines * 21.6 + 18, 76), maxH);
        cm.setSize(null, h + 'px');
        cm.setOption('lineWrapping', smallScreen());
      };
      const clearError = () => {
        if (markedLine >= 0) {
          try { cm.removeLineClass(markedLine, 'background', 'cm-error-line'); } catch (e) { /* ignore */ }
          markedLine = -1;
        }
      };
      fit();
      cm.on('changes', (instance, changes) => {
        fit();
        if (!suppress && changeCb) changeCb();
        // 关键字自动补全：仅在用户直接输入字母 / 下划线时轻量触发
        if (!suppress && CodeMirror.showHint && CodeMirror.hint && CodeMirror.hint.codelab && changes && changes.length === 1 && changes[0].origin === '+input') {
          const txt = changes[0].text ? changes[0].text.join('') : '';
          if (/[A-Za-z_$]$/.test(txt)) {
            clearTimeout(hintTimer);
            hintTimer = setTimeout(() => {
              try {
                const cur = cm.getCursor();
                const line = cm.getLine(cur.line).slice(0, cur.ch);
                if (/[A-Za-z_$][\w$]{1,}$/.test(line) && !(cm.state && cm.state.completionActive)) {
                  cm.showHint({ hint: CodeMirror.hint.codelab, completeSingle: false });
                }
              } catch (e) { /* ignore */ }
            }, 160);
          }
        }
      });
      return {
        getValue: () => cm.getValue(),
        setValue: (v) => { suppress = true; clearError(); cm.setValue(v); suppress = false; fit(); },
        focus: () => cm.focus(),
        refresh: () => { try { cm.refresh(); } catch (e) { /* ignore */ } },
        setMode: (m) => { cm.setOption('mode', m); },
        onChange: (cb) => { changeCb = cb; },
        markError: (line) => {
          clearError();
          if (!line || line < 1 || line > cm.lineCount()) return;
          markedLine = line - 1;
          cm.addLineClass(markedLine, 'background', 'cm-error-line');
        },
        clearError,
        fit
      };
    }
    // 降级：普通文本域
    const ta = textarea;
    let changeCb = null;
    ta.classList.add('fallback-editor');
    ta.style.height = Math.min(Math.max(ta.value.split('\n').length * 22 + 28, 76), 420) + 'px';
    ta.addEventListener('input', () => {
      ta.style.height = Math.min(Math.max(ta.value.split('\n').length * 22 + 28, 76), 420) + 'px';
      if (changeCb) changeCb();
    });
    ta.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); onRun(); }
    });
    return {
      getValue: () => ta.value,
      setValue: (v) => { ta.value = v; ta.style.height = Math.min(Math.max(v.split('\n').length * 22 + 28, 76), 420) + 'px'; },
      focus: () => ta.focus(),
      refresh: () => {},
      setMode: () => {},
      onChange: (cb) => { changeCb = cb; },
      markError: () => {},
      clearError: () => {},
      fit: () => {}
    };
  }

  /* ---------------- 代码块全屏编辑 ---------------- */
  // 给按钮与目标容器（.code-block 或 .pg-grid）绑定全屏开关；按 Esc 或再次点击退出
  function bindFullscreenToggle(btn, target, getEditor) {
    if (!btn || !target) return;
    const label = $('.fs-label', btn);
    let on = false;
    const apply = (next) => {
      if (next === on) return;
      on = next;
      target.classList.toggle('cx-fs', on);
      document.body.classList.toggle('cx-fs-lock', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.title = on ? '退出全屏（Esc）' : '全屏编辑';
      if (label) label.textContent = on ? '退出' : '全屏';
      const ed = getEditor && getEditor();
      if (!ed) return;
      cxTrack('fullscreen_edit', { on: on ? 1 : 0 });
      requestAnimationFrame(() => {
        ed.refresh();
        if (on) { try { ed.focus(); } catch (e) { /* ignore */ } }
      });
      // 布局稳定后再刷新一次，避免 CodeMirror 尺寸测量滞后导致光标错位
      setTimeout(() => ed.refresh(), 140);
    };
    btn.addEventListener('click', () => apply(!on));
    target.__cxExitFs = () => apply(false);
  }
  function exitAnyFullscreen() {
    let closed = false;
    $$('.cx-fs').forEach(el => {
      if (typeof el.__cxExitFs === 'function') { el.__cxExitFs(); closed = true; }
    });
    if (document.body.classList.contains('cx-fs-lock') && !document.querySelector('.cx-fs')) {
      document.body.classList.remove('cx-fs-lock');
    }
    return closed;
  }

  /* ---------------- 概念可视化（递归 / 作用域 / 赋值与比较 / 指针与引用） ---------------- */
  const CONCEPT_MAP = {
    'python-2': ['assign'], 'python-3': ['assign'], 'python-6': ['scope', 'recursion'],
    'python-12': ['recursion'], 'c-7': ['recursion'], 'c-8': ['pointer'],
    'cpp-6': ['recursion'], 'cpp-7': ['reference'], 'java-6': ['recursion'], 'dsa-7': ['recursion']
  };
  function conceptHTML(chId) {
    const list = CONCEPT_MAP[chId];
    if (!list || !list.length) return '';
    const cards = list.map(kind => {
      if (kind === 'assign') return `
        <div class="viz-card" data-viz="assign">
          <div class="viz-head"><b>赋值 = 与比较 == 有什么区别？</b><span>点「下一步」，看变量盒子和比较结果怎样变化</span></div>
          <div class="viz-body">
            <div class="viz-code" data-viz-code></div>
            <div class="viz-stage">
              <div class="viz-var"><span class="viz-var-name">score</span><div class="viz-box" data-val>?</div></div>
              <div class="viz-cmp-wrap"><span>比较表达式的结果</span><div class="viz-compare" data-cmp>—</div></div>
              <div class="viz-note" data-note></div>
            </div>
          </div>
          <div class="viz-controls"><button type="button" class="btn btn-ghost btn-sm" data-viz-prev>← 上一步</button><button type="button" class="btn btn-primary btn-sm" data-viz-next>下一步 →</button><button type="button" class="btn btn-ghost btn-sm" data-viz-reset>重置</button><span class="viz-step" data-step></span></div>
        </div>`;
      if (kind === 'scope') return `
        <div class="viz-card" data-viz="scope">
          <div class="viz-head"><b>变量作用域：函数里的 x 和外面的 x 是同一个吗？</b><span>看全局作用域与局部栈帧如何分开保存变量</span></div>
          <div class="viz-body">
            <div class="viz-code" data-viz-code></div>
            <div class="viz-stage">
              <div class="viz-scope-row"><div class="viz-scope-card global"><div class="viz-scope-title">全局作用域 Global</div><div class="viz-scope-vars" data-global></div></div><div class="viz-scope-card local" data-localcard><div class="viz-scope-title">局部栈帧 show()</div><div class="viz-scope-vars" data-local></div></div></div>
              <div class="viz-console">输出：<span data-out>（尚未运行）</span></div>
              <div class="viz-note" data-note></div>
            </div>
          </div>
          <div class="viz-controls"><button type="button" class="btn btn-ghost btn-sm" data-viz-prev>← 上一步</button><button type="button" class="btn btn-primary btn-sm" data-viz-next>下一步 →</button><button type="button" class="btn btn-ghost btn-sm" data-viz-reset>重置</button><span class="viz-step" data-step></span></div>
        </div>`;
      if (kind === 'recursion') return `
        <div class="viz-card" data-viz="recursion">
          <div class="viz-head"><b>递归调用：栈帧是怎么一层层压入、又一层层返回的？</b><span>以 fact(4) 为例，点「下一步」或「自动播放」</span></div>
          <div class="viz-body">
            <div class="viz-code" data-viz-code></div>
            <div class="viz-stage">
              <div class="viz-stack-label">调用栈（栈顶在上）</div>
              <div class="viz-stack" data-stack></div>
              <div class="viz-console">输出：<span data-out>（尚未运行）</span></div>
              <div class="viz-note" data-note></div>
            </div>
          </div>
          <div class="viz-controls"><button type="button" class="btn btn-ghost btn-sm" data-viz-prev>← 上一步</button><button type="button" class="btn btn-primary btn-sm" data-viz-next>下一步 →</button><button type="button" class="btn btn-ghost btn-sm" data-viz-play>▶ 自动播放</button><button type="button" class="btn btn-ghost btn-sm" data-viz-reset>重置</button><span class="viz-step" data-step></span></div>
        </div>`;
      if (kind === 'pointer') return `
        <div class="viz-card" data-viz="pointer">
          <div class="viz-head"><b>指针：p 里存的到底是什么？</b><span>指针保存的是别的变量的内存地址，通过 *p 可以顺着地址修改它</span></div>
          <div class="viz-body">
            <div class="viz-code" data-viz-code></div>
            <div class="viz-stage">
              <div class="viz-mem-row"><div class="viz-mem-box"><div class="viz-mem-name">a</div><div class="viz-mem-val" data-a>?</div><div class="viz-mem-addr">地址 0x100</div></div><div class="viz-mem-box ptr"><div class="viz-mem-name">p</div><div class="viz-mem-val" data-p>?</div><div class="viz-mem-addr">地址 0x200</div></div></div>
              <div class="viz-arrow" data-arrow>p 还没有指向 a</div>
              <div class="viz-console">输出：<span data-out>（尚未运行）</span></div>
              <div class="viz-note" data-note></div>
            </div>
          </div>
          <div class="viz-controls"><button type="button" class="btn btn-ghost btn-sm" data-viz-prev>← 上一步</button><button type="button" class="btn btn-primary btn-sm" data-viz-next>下一步 →</button><button type="button" class="btn btn-ghost btn-sm" data-viz-reset>重置</button><span class="viz-step" data-step></span></div>
        </div>`;
      return `
        <div class="viz-card" data-viz="reference">
          <div class="viz-head"><b>引用：r 是 a 的「别名」，不是副本</b><span>引用和原变量共用同一块内存，改 r 就是改 a</span></div>
          <div class="viz-body">
            <div class="viz-code" data-viz-code></div>
            <div class="viz-stage">
              <div class="viz-mem-row"><div class="viz-mem-box ref"><div class="viz-mem-name">a / r</div><div class="viz-mem-val" data-a>?</div><div class="viz-mem-addr">同一地址 0x100</div></div></div>
              <div class="viz-console">输出：<span data-out>（尚未运行）</span></div>
              <div class="viz-note" data-note></div>
            </div>
          </div>
          <div class="viz-controls"><button type="button" class="btn btn-ghost btn-sm" data-viz-prev>← 上一步</button><button type="button" class="btn btn-primary btn-sm" data-viz-next>下一步 →</button><button type="button" class="btn btn-ghost btn-sm" data-viz-reset>重置</button><span class="viz-step" data-step></span></div>
        </div>`;
    }).join('');
    return `<section class="viz-section" aria-label="概念图解">
      <div class="viz-section-head"><span class="section-kicker">Visual Concept</span><h2>🧩 概念图解 · 动手点一点</h2><p>抽象概念光看文字容易绕晕，跟着步骤看一遍内存和调用栈的变化。</p></div>
      ${cards}
    </section>`;
  }
  let vizPlayTimers = [];
  function clearVizTimers() { vizPlayTimers.forEach(t => clearInterval(t)); vizPlayTimers = []; }
  function bindConceptVisuals() {
    clearVizTimers();
    $$('.viz-card', app).forEach(card => {
      const kind = card.dataset.viz;
      const codeEl = $('[data-viz-code]', card);
      const noteEl = $('[data-note]', card);
      const stepEl = $('[data-step]', card);
      const prevBtn = $('[data-viz-prev]', card);
      const nextBtn = $('[data-viz-next]', card);
      const resetBtn = $('[data-viz-reset]', card);
      const playBtn = $('[data-viz-play]', card);
      let i = 0;
      let steps = [];
      let code = '';
      if (kind === 'assign') {
        code = 'score = 60\nscore == 60\nscore = 100\nscore == 60';
        steps = [
          { line: -1, val: '?', cmp: '—', note: '程序还没开始：变量 score 里还没有值。点「下一步」开始执行。' },
          { line: 0, val: '60', cmp: '—', note: '`=` 是赋值：把右边的 60 放进名为 score 的变量盒子里。' },
          { line: 1, val: '60', cmp: 'True', note: '`==` 是比较：在问“score 和 60 相等吗？”得到布尔值 True，score 的值保持不变。' },
          { line: 2, val: '100', cmp: 'True', note: '再次赋值：盒子里的旧值 60 被新值 100 覆盖。' },
          { line: 3, val: '100', cmp: 'False', note: '再比较：现在 100 == 60 是 False。记住：一个等号改值，两个等号只提问。' }
        ];
        codeEl.textContent = code;
        const render = () => {
          const st = steps[i];
          const lines = code.split('\n');
          codeEl.innerHTML = lines.map((l, n) => `<div class="viz-code-line${n === st.line ? ' on' : ''}"><i>${n + 1}</i>${esc(l)}</div>`).join('');
          $('[data-val]', card).textContent = st.val;
          $('[data-cmp]', card).textContent = st.cmp;
          $('[data-cmp]', card).className = 'viz-compare' + (st.cmp === 'True' ? ' true' : st.cmp === 'False' ? ' false' : '');
          noteEl.innerHTML = st.note.replace(/`([^`]+)`/g, '<code>$1</code>');
          stepEl.textContent = `${i} / ${steps.length - 1}`;
          prevBtn.disabled = i === 0; nextBtn.disabled = i === steps.length - 1;
        };
        prevBtn.onclick = () => { if (i > 0) { i--; render(); } };
        nextBtn.onclick = () => { if (i < steps.length - 1) { i++; render(); } };
        resetBtn.onclick = () => { i = 0; render(); };
        render();
      } else if (kind === 'scope') {
        code = 'x = 1\ndef show():\n    x = 2\n    print(x)\nshow()\nprint(x)';
        const steps2 = [
          { line: 0, g: 'x = 1', l: null, out: '（尚未运行）', showLocal: false, note: '执行全局代码：在全局作用域里创建一个变量 x，值为 1。' },
          { line: 1, g: 'x = 1', l: '（空）', out: '（尚未运行）', showLocal: true, note: 'def 只是定义函数；真正调用 show() 时才会新建一个局部作用域（栈帧）。' },
          { line: 2, g: 'x = 1', l: 'x = 2', out: '（尚未运行）', showLocal: true, note: '在函数内部执行 x = 2：这会创建一个新的局部变量 x，并不会修改全局的 x。' },
          { line: 3, g: 'x = 1', l: 'x = 2', out: '2', showLocal: true, note: '函数里 print(x) 查找变量时先看局部作用域 → 找到局部 x = 2，所以输出 2。' },
          { line: 4, g: 'x = 1', l: '（已销毁）', out: '2', showLocal: false, note: '函数返回后，它的局部栈帧被销毁，局部变量 x 也随之消失。' },
          { line: 5, g: 'x = 1', l: null, out: '2\\n1', showLocal: false, note: '回到全局作用域执行 print(x)：这里的 x 仍然是 1。查找顺序是 LEGB：局部 → 外层 → 全局 → 内置。' }
        ];
        codeEl.textContent = code;
        const render = () => {
          const st = steps2[i];
          codeEl.innerHTML = code.split('\n').map((l, n) => `<div class="viz-code-line${n === st.line ? ' on' : ''}"><i>${n + 1}</i>${esc(l)}</div>`).join('');
          $('[data-global]', card).innerHTML = st.g ? `<span class="viz-chip">${esc(st.g)}</span>` : '<span class="viz-dim">（空）</span>';
          $('[data-local]', card).innerHTML = st.l ? `<span class="viz-chip${st.l.includes('销毁') ? ' dim' : ''}">${esc(st.l)}</span>` : '<span class="viz-dim">（空）</span>';
          const lc = $('[data-localcard]', card); lc.classList.toggle('inactive', !st.showLocal); lc.classList.toggle('active', st.showLocal);
          $('[data-out]', card).textContent = st.out.replace(/\\n/g, ' ⏎ ');
          noteEl.textContent = st.note;
          stepEl.textContent = `${i} / ${steps2.length - 1}`;
          prevBtn.disabled = i === 0; nextBtn.disabled = i === steps2.length - 1;
        };
        prevBtn.onclick = () => { if (i > 0) { i--; render(); } };
        nextBtn.onclick = () => { if (i < steps2.length - 1) { i++; render(); } };
        resetBtn.onclick = () => { i = 0; render(); };
        render();
      } else if (kind === 'recursion') {
        code = 'def fact(n):\n    if n == 1:\n        return 1\n    return n * fact(n - 1)\n\nprint(fact(4))';
        steps = [
          { frames: [], line: 5, out: '（尚未运行）', note: '准备调用 fact(4)：调用栈还是空的。' },
          { frames: [{ n: 4, st: '等待 fact(3)' }], line: 0, out: '（尚未运行）', note: '调用 fact(4)：把参数 n=4 压入调用栈；4 != 1，需要先算 fact(3)。' },
          { frames: [{ n: 4, st: '等待 fact(3)' }, { n: 3, st: '等待 fact(2)' }], line: 0, out: '（尚未运行）', note: '调用 fact(3)：再压入一层栈帧 n=3，等待 fact(2)。' },
          { frames: [{ n: 4, st: '等待 fact(3)' }, { n: 3, st: '等待 fact(2)' }, { n: 2, st: '等待 fact(1)' }], line: 0, out: '（尚未运行）', note: '调用 fact(2)：再压入一层栈帧 n=2，等待 fact(1)。' },
          { frames: [{ n: 4, st: '等待 fact(3)' }, { n: 3, st: '等待 fact(2)' }, { n: 2, st: '等待 fact(1)' }, { n: 1, st: '基准情况 → 1', done: 1 }], line: 2, out: '（尚未运行）', note: '调用 fact(1)：遇到基准情况 n == 1，直接返回 1，不再继续递归。' },
          { frames: [{ n: 4, st: '等待 fact(3)' }, { n: 3, st: '等待 fact(2)' }, { n: 2, st: '2 × 1 = 2', done: 2 }], line: 3, out: '（尚未运行）', note: 'fact(1) 返回 1，fact(2) 得到 2 × 1 = 2，这层栈帧弹栈返回。' },
          { frames: [{ n: 4, st: '等待 fact(3)' }, { n: 3, st: '3 × 2 = 6', done: 6 }], line: 3, out: '（尚未运行）', note: 'fact(2) 返回 2，fact(3) 得到 3 × 2 = 6，继续返回上一层。' },
          { frames: [{ n: 4, st: '4 × 6 = 24', done: 24 }], line: 3, out: '（尚未运行）', note: 'fact(3) 返回 6，fact(4) 得到 4 × 6 = 24。' },
          { frames: [], line: 5, out: '24', note: '最外层调用结束，调用栈清空，print 输出 24。递归 = 先一层层压栈，再一层层返回。' }
        ];
        codeEl.textContent = code;
        const render = () => {
          const st = steps[i];
          codeEl.innerHTML = code.split('\n').map((l, n) => `<div class="viz-code-line${n === st.line ? ' on' : ''}"><i>${n + 1}</i>${esc(l)}</div>`).join('');
          const stackEl = $('[data-stack]', card);
          stackEl.innerHTML = st.frames.length ? st.frames.map(f => `<div class="viz-frame${f.done ? ' done' : ''}"><b>fact(${f.n})</b><span>${esc(f.st)}</span></div>`).join('') : '<div class="viz-dim">（调用栈为空）</div>';
          $('[data-out]', card).textContent = st.out;
          noteEl.textContent = st.note;
          stepEl.textContent = `${i} / ${steps.length - 1}`;
          prevBtn.disabled = i === 0; nextBtn.disabled = i === steps.length - 1;
        };
        prevBtn.onclick = () => { if (i > 0) { i--; render(); } };
        nextBtn.onclick = () => { if (i < steps.length - 1) { i++; render(); } };
        resetBtn.onclick = () => { stopPlay(); i = 0; render(); };
        const stopPlay = () => { clearInterval(card._vizTimer); card._vizTimer = null; if (playBtn) playBtn.textContent = '▶ 自动播放'; };
        if (playBtn) playBtn.onclick = () => {
          if (card._vizTimer) { stopPlay(); return; }
          if (i === steps.length - 1) { i = 0; render(); }
          playBtn.textContent = '⏸ 暂停';
          card._vizTimer = setInterval(() => {
            if (i >= steps.length - 1) { stopPlay(); return; }
            i++; render();
          }, 1400);
          vizPlayTimers.push(card._vizTimer);
        };
        render();
      } else if (kind === 'pointer') {
        code = 'int a = 10;\nint *p = &a;\n*p = 20;\nprintf("%d", a);';
        steps = [
          { line: -1, a: '?', p: '?', arrow: 'p 还没有指向 a', out: '（尚未运行）', note: '程序还没开始：内存里还没有 a 和 p。' },
          { line: 0, a: '10', p: '?', arrow: 'p 还没有指向 a', out: '（尚未运行）', note: 'int a = 10; 在地址 0x100 处开辟一个整型变量 a，里面存 10。' },
          { line: 1, a: '10', p: '0x100', arrow: 'p 里存的是 a 的地址 0x100 → 顺着地址就能找到 a', out: '（尚未运行）', note: '&a 表示“取 a 的地址”；指针 p 保存的正是这个地址 0x100，所以 p 指向 a。' },
          { line: 2, a: '20', p: '0x100', arrow: 'p → 0x100（a 的地址）', out: '（尚未运行）', note: '*p 是“解引用”：顺着 p 里存的地址找到 a，把 20 写进去，于是 a 从 10 变成了 20。' },
          { line: 3, a: '20', p: '0x100', arrow: 'p → 0x100（a 的地址）', out: '20', note: 'printf 输出 a 的值 20。指针 p 没有变，变的是它指向的那块内存。' }
        ];
        codeEl.textContent = code;
        const render = () => {
          const st = steps[i];
          codeEl.innerHTML = code.split('\n').map((l, n) => `<div class="viz-code-line${n === st.line ? ' on' : ''}"><i>${n + 1}</i>${esc(l)}</div>`).join('');
          $('[data-a]', card).textContent = st.a;
          $('[data-p]', card).textContent = st.p;
          $('[data-arrow]', card).textContent = '↳ ' + st.arrow;
          $('[data-arrow]', card).className = 'viz-arrow' + (st.p === '0x100' ? ' linked' : '');
          $('[data-out]', card).textContent = st.out;
          noteEl.textContent = st.note;
          stepEl.textContent = `${i} / ${steps.length - 1}`;
          prevBtn.disabled = i === 0; nextBtn.disabled = i === steps.length - 1;
        };
        prevBtn.onclick = () => { if (i > 0) { i--; render(); } };
        nextBtn.onclick = () => { if (i < steps.length - 1) { i++; render(); } };
        resetBtn.onclick = () => { i = 0; render(); };
        render();
      } else if (kind === 'reference') {
        code = 'int a = 10;\nint &r = a;\nr = 20;\ncout << a;';
        steps = [
          { line: -1, a: '?', out: '（尚未运行）', note: '程序还没开始。' },
          { line: 0, a: '10', out: '（尚未运行）', note: 'int a = 10; 在地址 0x100 创建变量 a，值为 10。' },
          { line: 1, a: '10（a 和 r 指向同一块内存）', out: '（尚未运行）', note: 'int &r = a; 声明引用 r 并绑定到 a：r 不是新盒子，只是 a 的另一个名字（同一地址 0x100）。' },
          { line: 2, a: '20（通过 r 修改的）', out: '（尚未运行）', note: 'r = 20; 写的是同一块内存，所以 a 也变成 20。引用必须初始化，且绑定后不能改绑到别的变量。' },
          { line: 3, a: '20', out: '20', note: '输出 a 得到 20。引用常用于函数参数（如 swap(int &x, int &y)），让函数直接修改调用者的变量。' }
        ];
        codeEl.textContent = code;
        const render = () => {
          const st = steps[i];
          codeEl.innerHTML = code.split('\n').map((l, n) => `<div class="viz-code-line${n === st.line ? ' on' : ''}"><i>${n + 1}</i>${esc(l)}</div>`).join('');
          $('[data-a]', card).textContent = st.a;
          $('[data-out]', card).textContent = st.out;
          noteEl.textContent = st.note;
          stepEl.textContent = `${i} / ${steps.length - 1}`;
          prevBtn.disabled = i === 0; nextBtn.disabled = i === steps.length - 1;
        };
        prevBtn.onclick = () => { if (i > 0) { i--; render(); } };
        nextBtn.onclick = () => { if (i < steps.length - 1) { i++; render(); } };
        resetBtn.onclick = () => { i = 0; render(); };
        render();
      }
    });
  }

  /* ---------------- 首页 ---------------- */
  let heroTimers = [];
  function clearHero() {
    heroTimers.forEach(t => { clearTimeout(t); clearInterval(t); });
    heroTimers = [];
  }

  const HERO_SAMPLES = [
    {
      lang: 'Python', file: 'hello.py',
      code: 'def greet(name):\n    return f"你好，{name}！"\n\nfor i in range(3):\n    print(greet("编程"))',
      out: '你好，编程！\n你好，编程！\n你好，编程！'
    },
    {
      lang: 'C', file: 'hello.c',
      code: '#include <stdio.h>\n\nint main() {\n    printf("Hello, World!\\n");\n    return 0;\n}',
      out: 'Hello, World!'
    },
    {
      lang: 'JavaScript', file: 'hello.js',
      code: 'const langs = ["Python", "C", "Java"];\nlangs.forEach(lang => console.log("一起学 " + lang));',
      out: '一起学 Python\n一起学 C\n一起学 Java'
    }
  ];

  function initHeroTyping() {
    const typedEl = $('#heroTyped');
    const fileEl = $('#heroFile');
    const langEl = $('#heroLang');
    const outEl = $('#heroOut');
    if (!typedEl) return;
    if (REDUCED_MOTION) {
      const s = HERO_SAMPLES[0];
      fileEl.textContent = s.file;
      langEl.textContent = s.lang;
      typedEl.textContent = s.code;
      outEl.textContent = s.out;
      return;
    }
    let si = 0;
    const runSample = () => {
      const s = HERO_SAMPLES[si % HERO_SAMPLES.length];
      fileEl.textContent = s.file;
      langEl.textContent = s.lang;
      outEl.textContent = '';
      typedEl.textContent = '';
      let i = 0;
      const typeNext = () => {
        i++;
        typedEl.textContent = s.code.slice(0, i);
        if (i < s.code.length) {
          heroTimers.push(setTimeout(typeNext, 26));
        } else {
          heroTimers.push(setTimeout(() => {
            outEl.textContent = s.out;
            heroTimers.push(setTimeout(() => { si++; runSample(); }, 2600));
          }, 420));
        }
      };
      heroTimers.push(setTimeout(typeNext, 300));
    };
    runSample();
  }

  const GOALS = [
    {
      icon: '🚀', tag: '零基础入门', title: '想先轻松入门编程',
      desc: '从最易上手的 Python 学起，先学会输入输出、变量和条件循环，再到练习场和小程序练习写几个能用的小脚本，最后用《数据结构与算法》把算法思维补上。',
      steps: [{ label: 'Python 基础', hash: '#/course/python' }, { label: '小程序练习', hash: '#/playground' }, { label: '算法入门', hash: '#/course/dsa' }],
      ctaText: '从 Python 第一课开始', ctaHash: '#/course/python'
    },
    {
      icon: '🎓', tag: '计算机专业课', title: '打牢基础，衔接数据结构',
      desc: 'C 语言覆盖指针、结构体、动态内存、链表与文件操作；接着学 C++ 掌握引用、类和 STL；最后进入独立的《数据结构与算法》课，用算法思路衔接考研与专业课。',
      steps: [{ label: 'C 语言（12 节）', hash: '#/course/c' }, { label: 'C++（含 STL）', hash: '#/course/cpp' }, { label: '数据结构与算法', hash: '#/course/dsa' }],
      ctaText: '从 C 语言开始', ctaHash: '#/course/c'
    },
    {
      icon: '🎨', tag: '前端开发', title: '做出看得见的网页',
      desc: '先学 HTML / CSS 把页面搭出来，再学 JavaScript 的 DOM、事件、localStorage 与 fetch 异步，最后在项目课里完成一个可保存数据的待办清单。',
      steps: [{ label: 'HTML / CSS', hash: '#/course/html' }, { label: 'JavaScript（DOM / 异步）', hash: '#/course/javascript' }, { label: '交互项目：待办清单', hash: '#/project/javascript' }],
      ctaText: '从 HTML / CSS 开始', ctaHash: '#/course/html'
    },
    {
      icon: '🏆', tag: '竞赛路线', title: '竞赛 / 刷题入门：输入输出 + 算法基本功',
      desc: '用 C / C++ 掌握循环、数组、函数、指针与 STL，熟悉标准输入与边界测试，再通过《数据结构与算法》题库把链表、栈、队列、排序、二分和递归练熟。',
      steps: [{ label: 'C 语言', hash: '#/course/c' }, { label: 'C++ 与 STL', hash: '#/course/cpp' }, { label: 'DSA 算法练习', hash: '#/course/dsa' }],
      ctaText: '从 C 语言开始', ctaHash: '#/course/c'
    },
    {
      icon: '📜', tag: '考级路线', title: '计算机二级 / 等级考试：抓基础与真题题型',
      desc: '围绕考试常考的语法、读程序写结果和简单编程题：Python 基础语法、异常与文件，C 语言数组、函数、结构体和指针，配合自动评测与错题复习逐题过关。',
      steps: [{ label: 'Python 基础（12 节）', hash: '#/course/python' }, { label: 'C 语言（12 节）', hash: '#/course/c' }, { label: '错题复习', hash: '#/review' }],
      ctaText: '从 Python 开始备考', ctaHash: '#/course/python'
    },
    {
      icon: '💼', tag: '就业基础路线', title: '就业基础：语言 + 前端交互 + 工程习惯',
      desc: '先选一门主力语言（Java / C++）补上面向对象、异常与集合，再学 JavaScript 的 DOM、事件与异步交互，并用《数据结构与算法》准备笔试；项目课额外提供 Git、调试器、测试、数据库、HTTP 接口与部署上线的工程基础清单。',
      steps: [{ label: 'Java / C++ 面向对象', hash: '#/course/java' }, { label: 'JavaScript 交互', hash: '#/course/javascript' }, { label: '项目课与工程清单', hash: '#/project/javascript' }],
      ctaText: '从 Java 开始', ctaHash: '#/course/java'
    }
  ];

  function courseCardHTML(c) {
    const total = c.chapters.length;
    const done = doneCount(c);
    const quizN = quizCount(c);
    const exN = exCount(c);
    const started = done > 0 || quizN > 0 || exN > 0 || (store.last && store.last.courseId === c.id);
    const pct = coursePct(c);
    const allDone = done === total;
    const summary = started ? `已学 ${done}/${total} 节 · 掌握 ${pct}%` : `约 ${totalMinutes(c)} 分钟`;
    return `
      <article class="course-card" data-course="${c.id}" style="--c1:${c.color};--c2:${c.color2}" tabindex="0" role="button" aria-label="开始学习 ${c.name}">
        <div class="course-card-top">
          <div class="course-badge" style="--c1:${c.color};--c2:${c.color2}">${c.badge}</div>
          <span class="course-level">${c.level}</span>
        </div>
        <h3>${c.name}</h3>
        <p class="tagline">${c.tagline}</p>
        <div class="course-tags">${c.tags.map(t => `<span>${t}</span>`).join('')}</div>
        <div class="course-progress"><i style="width:${pct}%;--c1:${c.color};--c2:${c.color2}"></i></div>
        <div class="course-card-foot">
          <span>${total} 节 · ${summary}</span>
          <span class="go">${started ? (allDone && pct === 100 ? '复习课程' : '继续学习') : '开始学习'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </span>
        </div>
      </article>`;
  }

  function renderHome() {
    const totalLessons = COURSES.reduce((a, c) => a + c.chapters.length, 0);
    const totalCode = COURSES.reduce((a, c) => a + c.chapters.reduce((x, ch) => x + ch.blocks.filter(b => b.t === 'code').length, 0), 0);
    const totalEx = Object.keys(EXERCISES).length;
    const last = lastLesson();
    const ctaText = last ? '继续上次学习' : '从第一课开始';
    const ctaHash = last ? `#/learn/${last.course.id}/${last.idx}` : '#/course/python';
    const featIcon = {
      run: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5v14l11-7z"/></svg>',
      quiz: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
      save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/></svg>',
      lab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3h8M9 3v6l-5 9a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-5-9V3"/><path d="M7 15h10"/></svg>'
    };
    const streak = calcStreak();
    const wk = weeklyStats();
    const todayChecked = hasCheckedInToday();
    const badges = badgesData();
    const earnedBadges = badges.filter(b => b.got).length;
    const wrongCount = Object.keys(store.wrong).length;
    const dueCount = reviewDueIds().length;
    const weekMsg = wk.activeDays >= 5 ? '这周状态很稳，继续保持！' : wk.activeDays >= 2 ? '已经学了好几天，再坚持一下就能养成习惯。' : '本周才刚开始，今天读一节或做一道题就算打卡。';
    const startedCount = Object.keys(store.done).length + Object.keys(store.quiz).length + Object.keys(store.ex).length + Object.keys(store.activity).length;
    const returning = startedCount > 0 || !!store.last;
    // 最近错题
    let recentWrongId = null, recentWrongAt = 0;
    Object.keys(store.wrong).forEach(id => {
      const w = store.wrong[id] || {};
      Object.keys(w).forEach(k => { if ((w[k].at || 0) > recentWrongAt) { recentWrongAt = w[k].at || 0; recentWrongId = id; } });
    });
    const recentWrongInfo = recentWrongId ? findChapterById(recentWrongId) : null;
    const weekUnits = wk.read + wk.quiz + wk.ex;
    const weekGoal = 3;
    const weekGoalPct = Math.min(100, Math.round(weekUnits / weekGoal * 100));
    const resumeCourse = last ? last.course : null;
    const resumeCh = last ? last.course.chapters[last.idx] : null;
    const resumeHTML = returning ? `
      <section class="resume-band" id="resumeBand" aria-label="继续学习面板">
        <div class="container">
          <div class="resume-head">
            <div><span class="section-kicker">Welcome back</span><h2>欢迎回来，继续今天的学习</h2></div>
            <span class="resume-streak">🔥 连续打卡 ${streak} 天${todayChecked ? ' · 今日已打卡' : ' · 今日待打卡'}</span>
          </div>
          <div class="resume-grid">
            <a class="resume-card primary" href="${ctaHash}" id="resumeContinue">
              <span class="resume-ico">▶</span>
              <div><small>继续学习</small><strong>${last ? esc(resumeCourse.name) + ' · 第 ' + (last.idx + 1) + ' 节 ' + esc(resumeCh.title) : '从第一课开始'}</strong><span>${last ? '已学 ' + doneCount(resumeCourse) + ' / ' + resumeCourse.chapters.length + ' 节' : '零基础推荐 Python'}</span></div>
            </a>
            <a class="resume-card" href="#/review" id="resumeReview">
              <span class="resume-ico">🔔</span>
              <div><small>今日待复习</small><strong>${dueCount} 项待复习</strong><span>${dueCount ? '错题与到期复习优先处理' : '暂时没有到期内容'}</span></div>
            </a>
            <a class="resume-card" href="${recentWrongInfo ? `#/learn/${recentWrongInfo.course.id}/${recentWrongInfo.idx}` : '#/review'}" id="resumeWrong">
              <span class="resume-ico">📕</span>
              <div><small>最近错题</small><strong>${recentWrongInfo ? esc(truncate(recentWrongInfo.ch.title, 14)) : (wrongCount ? wrongCount + ' 项待订正' : '暂无错题')}</strong><span>${recentWrongInfo ? esc(recentWrongInfo.course.name) + ' · 第 ' + (recentWrongInfo.idx + 1) + ' 节' : '错题会自动收进错题本'}</span></div>
            </a>
            <div class="resume-card goal" id="resumeGoal">
              <span class="resume-ico">🎯</span>
              <div><small>本周目标</small><strong>${weekUnits} / ${weekGoal} 学习单元</strong><div class="resume-goal-bar"><i style="width:${weekGoalPct}%"></i></div><span>阅读 ${wk.read} · 小测 ${wk.quiz} · 练习 ${wk.ex}</span></div>
            </div>
          </div>
        </div>
      </section>` : '';

    app.innerHTML = `
      <div class="fade-in">
        ${resumeHTML}
        <section class="hero${returning ? ' hero-compact' : ''}">
          <div class="container hero-inner">
            <div>
              <div class="hero-badge"><span class="dot"></span>${COURSES.length} 门课程 · ${totalLessons} 节互动课 · ${totalEx} 道动手练习 · 浏览器直接运行</div>
              <h1>学编程，不如<br><em>马上敲一遍</em></h1>
              <p class="hero-sub">码上学是一个为初学者打造的交互式编程学习站。像读教程一样轻松，却能手写代码、实时运行、边学边测、动手做题——不用装任何软件，打开就能学。</p>
              <div class="hero-trust">
                <span>学习进度只存本机</span>
                <span>免注册</span>
                <span>免费使用</span>
                <a href="https://github.com/${GITHUB_REPO}" target="_blank" rel="noopener">开源代码 · GitHub ↗</a>
              </div>
              <div class="hero-actions">
                <a class="btn btn-primary" href="${ctaHash}" id="heroCta">
                  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>${ctaText}
                </a>
                <a class="btn btn-ghost" href="#/playground">进入自由练习场 →</a>
              </div>
              <div class="hero-stats">
                <div><div class="stat-num">${COURSES.length}<span> 门</span></div><div class="stat-label">编程课程（含 DSA）</div></div>
                <div><div class="stat-num">${totalLessons}<span> 节</span></div><div class="stat-label">可交互课程</div></div>
                <div><div class="stat-num">${totalCode}<span> 段</span></div><div class="stat-label">在线可运行示例</div></div>
                <div><div class="stat-num">${totalEx}<span> 题</span></div><div class="stat-label">自动评测动手练习</div></div>
              </div>
            </div>
            <div class="hero-code" aria-hidden="true">
              <div class="hero-code-bar">
                <i></i><i></i><i></i>
                <span class="hero-code-file" id="heroFile">hello.py</span>
                <span class="hero-code-lang" id="heroLang">Python</span>
              </div>
              <div class="hero-code-body"><pre><span id="heroTyped"></span><span class="caret"></span></pre></div>
              <div class="hero-out">
                <div class="hero-out-label">运行输出</div>
                <pre id="heroOut"></pre>
              </div>
            </div>
          </div>
        </section>

        ${!returning ? `<section class="newbie-guide" id="newbieGuide" aria-label="新手指引">
          <div class="container">
            <div class="newbie-card">
              <div>
                <span class="section-kicker">Start here</span>
                <h2>第一次来？按这 3 步开始</h2>
                <p>不用注册、不用安装：先选一个目标，从零基础 Python 第一课读起，边看边改代码，最后做一道带自动评测的小练习。</p>
              </div>
              <ol class="newbie-steps">
                <li><b>1</b><span>选一个学习目标<br><a href="#roadmap">查看 6 条学习路线 →</a></span></li>
                <li><b>2</b><span>读完第一课<br><a href="#/learn/python/0">进入 Python 第一课 →</a></span></li>
                <li><b>3</b><span>动手写并运行<br><a href="#/playground">先去练习场试试 →</a></span></li>
              </ol>
            </div>
          </div>
        </section>` : ''}

        <section class="section" id="courses">
          <div class="container">
            <div class="section-head">
              <div>
                <span class="section-kicker">Courses</span>
                <h2>选择你的学习课程</h2>
                <p>每门课都从最基础的概念讲起，配有可运行示例、随堂小测和自动评测的动手练习；从语言基础到数据结构与算法，按目标自由选择。</p>
              </div>
              <a class="btn btn-ghost" href="#/playground">先去练习场试试手 →</a>
            </div>
            <div class="course-grid">${COURSES.map(courseCardHTML).join('')}</div>
          </div>
        </section>

        <section class="section" style="padding-top:12px">
          <div class="container">
            <div class="section-head">
              <div>
                <span class="section-kicker">Why CodeLab</span>
                <h2>为什么用码上学？</h2>
                <p>把“看教程”变成“动手写”，学一道、练一道、过一道。</p>
              </div>
            </div>
            <div class="feature-grid">
              <div class="feature-card">
                <div class="feature-icon">${featIcon.run}</div>
                <h3>在线交互运行，隔离更安心</h3>
                <p>Python / C / C++ / Java 由内置教学版解释器在 Web Worker 中执行，JavaScript 同样在隔离 Worker 中运行，HTML/CSS 在沙箱 iframe 中实时预览；死循环会被自动终止（默认 8 秒，可在 5 / 8 / 10 秒间调整），输出超过 30000 字符自动中止，也可随时点「停止」。Python 还可切换到真实 CPython（Pyodide）模式并复用常驻 Worker。</p>
              </div>
              <div class="feature-card">
                <div class="feature-icon">${featIcon.quiz}</div>
                <h3>边学边测，还能动手练</h3>
                <p>每节课配有随堂小测与诊断式误解解释，加上一道带公开 / 隐藏测试的编程任务：逐项展示输入、期望与实际输出，卡住时有分阶段提示与项目课；答错或未通过会自动进入错题本并安排间隔复习。</p>
              </div>
              <div class="feature-card">
                <div class="feature-icon">${featIcon.save}</div>
                <h3>代码和进度自动保存</h3>
                <p>修改过的示例代码、练习代码和练习场代码按语言 / 课程分别保存，输入停止后约 0.4 秒自动落盘并显示「保存中 / 已保存 / 保存失败」；阅读、小测与练习状态分开记录，支持一键导出 / 导入进度 JSON 备份。</p>
              </div>
              <div class="feature-card">
                <div class="feature-icon">${featIcon.lab}</div>
                <h3>自由练习场随便写</h3>
                <p>Python / C / C++ / Java / JavaScript / HTML 与算法练习随时切换，支持标准输入（input / scanf / cin / Scanner）、自定义输入自测、下载代码和复制分享，并在顶部常驻标注每种教学版运行环境的语法边界与替代写法。</p>
              </div>
            </div>
          </div>
        </section>

        <section class="section" id="roadmap" style="padding-top:12px">
          <div class="container">
            <div class="section-head">
              <div>
                <span class="section-kicker">Roadmap</span>
                <h2>按目标选路线</h2>
                <p>不知道从哪里开始？先想清楚你想用编程做什么，再沿着对应路线一步步学。</p>
              </div>
            </div>
            <div class="goal-grid">
              ${GOALS.map(g => `
                <div class="goal-card">
                  <div class="goal-top"><span class="goal-ico">${g.icon}</span><span class="goal-tag">${g.tag}</span></div>
                  <h3>${g.title}</h3>
                  <p>${g.desc}</p>
                  <div class="goal-steps">${g.steps.map((s, i) => `<span class="goal-step"><i>${i + 1}</i>${s.hash ? `<a href="${s.hash}">${s.label}</a>` : s.label}</span>`).join('<span class="goal-arrow">→</span>')}</div>
                  <a class="goal-cta" href="${g.ctaHash}">${g.ctaText} →</a>
                </div>`).join('')}
            </div>
          </div>
        </section>

        <section class="section${returning ? ' dash-compact' : ''}" id="dashboard" style="padding-top:12px">
          <div class="container">
            <div class="section-head">
              <div>
                <span class="section-kicker">My Progress</span>
                <h2>学习周报、打卡与成就</h2>
                <p>进度、错题和打卡记录保存在当前浏览器，可以随时导出备份。</p>
              </div>
              <a class="btn btn-ghost" href="#/review">打开错题本与复习 →</a>
            </div>
            <div class="dash-grid">
              <div class="dash-card">
                <div class="dash-ico">🔥</div>
                <div class="dash-num">${streak}<small> 天</small></div>
                <div class="dash-label">连续打卡</div>
                <div class="dash-sub">${todayChecked ? '✓ 今日已打卡' : '今天读一节 / 做一题即可打卡'} · 本周活跃 ${wk.activeDays} / 7 天</div>
              </div>
              <div class="dash-card">
                <div class="dash-ico">📊</div>
                <div class="dash-num">${wk.read}<small> 节</small></div>
                <div class="dash-label">本周学习节数</div>
                <div class="dash-sub">小测通过 ${wk.quiz} 题 · 练习通过 ${wk.ex} 题 · 运行代码 ${wk.run} 次</div>
              </div>
              <div class="dash-card">
                <div class="dash-ico">📕</div>
                <div class="dash-num">${wrongCount}<small> 项</small></div>
                <div class="dash-label">错题本待订正</div>
                <div class="dash-sub">今日待复习 ${dueCount} 项 · 已订正 ${store.fixed || 0} 道</div>
              </div>
            </div>
            <div class="weekly-report">
              <div>
                <strong>本周学习周报</strong>
                <span>${weekMsg}</span>
              </div>
              <div class="weekly-bar"><i style="width:${Math.min(100, Math.round(wk.activeDays / 7 * 100))}%"></i></div>
            </div>
            <details class="badge-panel badge-details"${returning ? '' : ' open'}>
              <summary class="badge-panel-head"><strong>成就徽章</strong><span>已解锁 ${earnedBadges} / ${badges.length}（点击${returning ? '展开' : '收起'}）</span></summary>
              <div class="badge-list">
                ${badges.map(b => `<div class="badge-item${b.got ? ' got' : ''}" title="${esc(b.desc)}"><span class="badge-ico">${b.icon}</span><span class="badge-name">${b.name}</span><span class="badge-desc">${b.desc}</span></div>`).join('')}
              </div>
            </details>
            <div class="data-tools">
              <span>进度只保存在当前浏览器，换设备或清缓存前建议先导出：</span>
              <button type="button" class="btn btn-ghost btn-sm" id="exportProgress">⬇ 导出进度 JSON</button>
              <button type="button" class="btn btn-ghost btn-sm" id="importProgress">⬆ 导入进度 JSON</button>
              <button type="button" class="btn btn-ghost btn-sm" id="homeStats">📊 查看学习统计</button>
              <button type="button" class="btn btn-ghost btn-sm" id="homePoster">🖼 生成学习海报</button>
              <input type="file" id="importFile" accept=".json,application/json" hidden>
            </div>
          </div>
        </section>

        <footer class="site-footer">
          <div class="container footer-inner">
            <div class="footer-brand">
              <span class="logo-mark" style="width:30px;height:30px;border-radius:8px;font-size:12px;">&gt;_</span>
              码上学 CodeLab · 边学边练的交互式编程学习站
            </div>
            <div class="footer-meta">
              <div>课程体系参考 runoob.com，所有示例均可直接运行（Python / C / C++ / Java 为教学版解释器，Python 可切换真实 Pyodide 模式，JS 在隔离 Worker 中运行）</div>
              <div class="footer-links">
                <a href="https://github.com/${GITHUB_REPO}" target="_blank" rel="noopener">开源仓库 GitHub ↗</a>
                <span>学习进度只保存在本机浏览器，无需注册</span>
                ${analyticsEnabled() ? '<span>站点仅做匿名访问统计（不记录代码内容与个人信息）</span>' : ''}
              </div>
            </div>
          </div>
        </footer>
      </div>`;

    initHeroTyping();
    $$('.course-card', app).forEach(card => {
      const goCard = () => go(`#/course/${card.dataset.course}`);
      card.addEventListener('click', goCard);
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goCard(); } });
    });
    const expBtn = $('#exportProgress');
    if (expBtn) expBtn.addEventListener('click', exportProgress);
    const homeStats = $('#homeStats');
    if (homeStats) homeStats.addEventListener('click', () => go('#/stats'));
    const homePoster = $('#homePoster');
    if (homePoster) homePoster.addEventListener('click', () => openPoster(null));
    const impBtn = $('#importProgress');
    const impFile = $('#importFile');
    if (impBtn && impFile) {
      impBtn.addEventListener('click', () => impFile.click());
      impFile.addEventListener('change', () => {
        if (impFile.files && impFile.files[0]) importProgressFile(impFile.files[0]);
        impFile.value = '';
      });
    }
  }

  /* ---------------- 课程页 ---------------- */
  function codeBlockHTML(b, i, chId) {
    const isHtml = b.lang === 'html';
    const key = chId + ':' + i;
    const saved = store.lessonCode[key];
    const initialCode = saved !== undefined ? saved : b.code;
    const preview = isHtml
      ? `<div class="out-preview"><iframe sandbox="allow-scripts allow-forms allow-modals allow-popups" title="实时预览" style="height:${b.h || 230}px"></iframe></div>`
      : `<pre class="out-body"></pre><pre class="out-error"></pre><pre class="out-hint"></pre>`;
    return `
      <div class="code-block" data-code-idx="${i}">
        <div class="code-head">
          <div class="code-title"><span>${esc(b.title || '示例代码')}</span></div>
          <div class="code-actions">
            <span class="autosave${saved !== undefined ? ' show' : ''}">✓ 已自动保存</span>
            <button type="button" class="code-btn fmt" title="整理缩进（不改变逻辑）">⌘ 整理</button>
            <button type="button" class="code-btn history" title="查看历史快照并恢复">🕘 历史</button>
            <button type="button" class="code-btn copy" title="复制当前代码">⧉ 复制</button>
            <button type="button" class="code-btn reset" title="恢复为示例代码">↺ 重置</button>
            ${FS_BTN_HTML}
            <button type="button" class="code-btn run"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>运行<kbd>Ctrl ⏎</kbd></button>
          </div>
        </div>
        <div class="editor-wrap"><textarea class="code-src" spellcheck="false" aria-label="代码编辑器">${esc(initialCode)}</textarea></div>
        <div class="run-output" hidden>
          <div class="out-head"><span>${isHtml ? '实时预览' : '运行输出'}</span><span class="out-status"></span></div>
          ${preview}
        </div>
        ${b.note ? `<div class="code-note">${b.note}</div>` : ''}
      </div>`;
  }

  function renderBlocks(blocks, chId) {
    return blocks.map((b, i) => {
      switch (b.t) {
        case 'p': return `<p class="lp">${b.h}</p>`;
        case 'h': return `<h2 class="lh">${b.v}</h2>`;
        case 'list': return `<ul class="llist">${b.items.map(it => `<li>${it}</li>`).join('')}</ul>`;
        case 'tip': {
          const icon = b.kind === 'warn' ? '!' : b.kind === 'key' ? '★' : 'i';
          return `<div class="tip tip-${b.kind}"><div class="tip-icon">${icon}</div><div><div class="tip-title">${b.title || ''}</div><div class="tip-body">${b.h}</div></div></div>`;
        }
        case 'table': return `<div class="table-wrap"><table class="ltable"><thead><tr>${b.head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
        case 'code': return codeBlockHTML(b, i, chId);
        default: return '';
      }
    }).join('');
  }

  function quizHTML(ch) {
    const q = ch.quiz;
    const solved = !!store.quiz[ch.id];
    const qm = quizMastery(ch.id);
    const wasWrong = !!(store.wrong[ch.id] && store.wrong[ch.id].quiz);
    const statusTxt = solved ? (qm.firstCorrect ? '已通过 · 独立答对' : '已通过 · 订正后答对') : '';
    return `
      <div class="quiz-card" data-quiz="${ch.id}">
        <div class="quiz-head">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
          随堂小测${solved ? ' · ' + statusTxt : ''}
        </div>
        <div class="quiz-q">${q.q}</div>
        ${wasWrong ? '<div class="quiz-wrong-note">⚠ 这道题你曾经答错，已加入错题本；答对后自动安排间隔复习。</div>' : ''}
        <div class="quiz-opts">
          ${q.options.map((o, i) => `<button type="button" class="quiz-opt${solved && i === q.answer ? ' correct' : ''}" data-opt="${i}" ${solved ? 'disabled' : ''}><span class="opt-key">${'ABCD'[i]}</span><span>${o}</span></button>`).join('')}
        </div>
        <div class="quiz-explain${solved ? ' show' : ''}">${solved ? `<strong>✓ ${qm.firstCorrect ? '回答正确！' : '订正后回答正确！'}</strong> ${q.explain}${qm.firstCorrect ? '' : ' <span class="mastery-note">首次作答有误，本次标记为「订正通过」；建议在复习中再做一次确认。</span>'}` : ''}</div>
        <div class="quiz-foot"><button type="button" class="btn btn-ghost btn-sm quiz-redo" ${solved ? '' : 'hidden'}>↻ 重新作答</button><span class="quiz-redo-tip">重做不会清除首次作答与错题记录，可用来检验自己是否真的记住</span></div>
      </div>`;
  }

  function exerciseHTML(ch, course) {
    const ex = EXERCISES[ch.id];
    if (!ex) return '';
    const savedCode = store.exCode[ch.id] !== undefined ? store.exCode[ch.id] : ex.starter;
    const hasSaved = store.exCode[ch.id] !== undefined && store.exCode[ch.id] !== ex.starter;
    const passed = !!store.ex[ch.id];
    const em = exMastery(ch.id);
    const exWrong = !!(store.wrong[ch.id] && store.wrong[ch.id].ex);
    const isHtml = course.id === 'html' || ex.kind === 'html';
    const fileLabel = isHtml ? 'index.html' : (FILE_MAP[course.id] || 'main');
    const passLabel = passed ? (em.reference ? '✓ 已通过（参考完成）' : '✓ 已独立通过') : '✓ 已通过';
    return `
      <div class="ex-card" data-ex="${ch.id}">
        <div class="ex-head">
          <span class="ex-badge">${isHtml ? '💻 前端动手练习 · 浏览器内自动评测' : '💻 动手练习 · 自动评测'}</span>
          <span class="ex-passmark${em.reference ? ' ref' : ''}" id="exPassMark" ${passed ? '' : 'hidden'}>${passLabel}</span>
        </div>
        <h3 class="ex-title">${esc(ex.title)}</h3>
        <div class="ex-prompt">${esc(ex.prompt)}</div>
        ${exWrong ? '<div class="ex-wrong-note">⚠ 这道练习之前没有全部通过，已加入错题本；全部测试通过后自动移出并安排间隔复习。</div>' : ''}
        <div class="code-block ex-editor-block">
          <div class="code-head">
            <div class="code-title"><span>${fileLabel} · 练习</span></div>
            <div class="code-actions">
              <span class="autosave${hasSaved ? ' show' : ''}" id="exSaveFlag">✓ 已自动保存</span>
              <button type="button" class="code-btn fmt ex-fmt" title="整理缩进（不改变逻辑）">⌘ 整理</button>
              <button type="button" class="code-btn history ex-history" title="查看历史快照并恢复">🕘 历史</button>
              <button type="button" class="code-btn reset ex-reset" title="恢复为起始代码">↺ 重置</button>
              ${FS_BTN_HTML}
              <button type="button" class="code-btn run ex-run"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>运行并测试</button>
            </div>
          </div>
          <div class="editor-wrap"><textarea class="ex-src" spellcheck="false" aria-label="练习代码编辑器">${esc(savedCode)}</textarea></div>
          ${isHtml ? '' : `<details class="ex-selftest">
            <summary>🧪 自定义输入自测（不改练习题也能试其他数据）</summary>
            <div class="ex-selftest-body">
              <textarea class="ex-stdin" spellcheck="false" placeholder="每行一组输入，例如：&#10;3&#10;80 90 70"></textarea>
              <div class="ex-selftest-actions"><button type="button" class="btn btn-ghost btn-sm ex-selftest-run">用这组输入运行</button><span class="ex-selftest-tip">仅运行当前代码并显示输出，不计入测试成绩</span></div>
              <pre class="ex-selftest-out" hidden></pre>
              <pre class="ex-selftest-err" hidden></pre>
            </div>
          </details>`}
          <div class="run-output ex-output" hidden>
            <div class="out-head"><span>测试结果</span><span class="out-status ex-status"></span></div>
            <div class="ex-results"></div>
            <div class="ex-result-actions" id="exResultActions"></div>
          </div>
        </div>
        <div class="ex-hints">
          <button type="button" class="ex-hint-btn" data-hint="0">💡 思路提示</button>
          <button type="button" class="ex-hint-btn" data-hint="1" disabled>🔑 关键代码</button>
          <button type="button" class="ex-hint-btn" data-hint="2" disabled>👀 查看答案</button>
        </div>
        <div class="ex-hint-box" id="exHintBox" hidden></div>
      </div>`;
  }

  function bindCodeBlocks(blocks, chId) {
    $$('.code-block[data-code-idx]', app).forEach(el => {
      if (el.classList.contains('ex-editor-block')) return;
      const block = blocks[Number(el.dataset.codeIdx)];
      if (!block) return;
      const key = chId + ':' + Number(el.dataset.codeIdx);
      const textarea = $('.code-src', el);
      const runBtn = $('.code-btn.run', el);
      const resetBtn = $('.code-btn.reset', el);
      const copyBtn = $('.code-btn.copy', el);
      const fmtBtn = $('.code-btn.fmt', el);
      const histBtn = $('.code-btn.history', el);
      const saveFlag = $('.autosave', el);
      const outputEl = $('.run-output', el);
      const statusEl = $('.out-status', el);
      const outBody = $('.out-body', el);
      const outErr = $('.out-error', el);
      const outHint = $('.out-hint', el);
      const iframe = $('.out-preview iframe', el);
      if (!textarea || !runBtn) return;
      const runHTML = runBtn.innerHTML;

      let running = false;
      let currentJob = null;
      let editor = null;

      const setRunning = (on) => {
        running = on;
        runBtn.innerHTML = on ? '■ 停止' : runHTML;
        runBtn.classList.toggle('stopping', on);
      };
      const clearErr = () => {
        if (outErr) outErr.textContent = '';
        if (outHint) outHint.textContent = '';
        if (editor) editor.clearError();
      };

      const doRun = async () => {
        if (running) { if (currentJob) currentJob.cancel(); return; }
        const code = editor.getValue();
        outputEl.hidden = false;
        clearErr();
        if (block.lang === 'html') {
          statusEl.className = 'out-status ok';
          statusEl.textContent = '已渲染';
          if (iframe) { iframe.srcdoc = ''; setTimeout(() => { iframe.srcdoc = buildPreviewDoc(code); }, 30); }
          cxTrack('code_run', { where: 'lesson', lang: 'html', ok: 1 });
          return;
        }
        if (outBody) outBody.textContent = '';
        statusEl.className = 'out-status loading';
        statusEl.textContent = `运行中…（超过 ${Math.round(runTimeoutMs() / 1000)} 秒自动停止）`;
        setRunning(true);
        try {
          currentJob = makeJob({ lang: block.lang, code });
          const res = await currentJob.promise;
          currentJob = null;
          if (outBody) outBody.textContent = res.output || '';
          if (outErr) outErr.textContent = errorDisplay(res);
          if (outHint) {
            if (res.error) outHint.innerHTML = (res.hint ? '💡 ' + esc(res.hint) + ' ' : '') + errDictLinkHTML(res.error);
            else outHint.textContent = res.hint ? '💡 ' + res.hint : '';
            bindErrDictLinks(outHint);
          }
          setLastRun({ where: '课程示例 · ' + chId, lang: block.lang, code, stdin: '', res });
          if (res.error) {
            statusEl.className = 'out-status err';
            statusEl.textContent = res.timeout ? '已超时停止' : res.stopped ? '已停止运行' : '运行出错 · ' + res.ms + ' ms';
            if (editor) editor.markError(res.line);
            cxTrack('code_run', { where: 'lesson', lang: block.lang, ok: 0 });
          } else {
            statusEl.className = 'out-status ok';
            statusEl.textContent = '运行成功 · ' + res.ms + ' ms';
            recordActivity('run');
            bumpStat('run');
            save();
            cxTrack('code_run', { where: 'lesson', lang: block.lang, ok: 1 });
          }
        } catch (e) {
          if (outBody) outBody.textContent = '';
          if (outErr) outErr.textContent = (e && e.message) || String(e);
          statusEl.className = 'out-status err';
          statusEl.textContent = '运行失败';
          cxTrack('code_run', { where: 'lesson', lang: block.lang, ok: 0 });
        } finally {
          currentJob = null;
          setRunning(false);
        }
      };

      editor = makeEditor(textarea, block.lang, doRun);
      bindFullscreenToggle($('.code-btn.fullscreen', el), el, () => editor);
      runBtn.addEventListener('click', doRun);

      let saveTimer = null;
      const histKey = 'lesson:' + key;
      pushHistory(histKey, editor.getValue());
      const setSaveState = (state) => {
        if (!saveFlag) return;
        if (state === 'hidden') { saveFlag.classList.remove('show', 'saving', 'fail'); return; }
        saveFlag.classList.add('show');
        saveFlag.classList.toggle('saving', state === 'saving');
        saveFlag.classList.toggle('fail', state === 'fail');
        saveFlag.textContent = state === 'saving' ? '保存中…' : state === 'fail' ? '⚠ 保存失败' : '✓ 已自动保存';
      };
      editor.onChange(() => {
        if (editor) editor.clearError();
        const val = editor.getValue();
        const modified = val !== block.code;
        if (modified) store.lessonCode[key] = val;
        else delete store.lessonCode[key];
        setSaveState('saving');
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
          pushHistory(histKey, val);
          const ok = save();
          setSaveState(modified ? (ok ? 'ok' : 'fail') : 'hidden');
        }, 380);
      });
      if (fmtBtn) {
        fmtBtn.addEventListener('click', () => {
          const old = editor.getValue();
          const next = formatCode(old, block.lang);
          if (next === old) { toast('缩进已经很整齐了'); return; }
          pushHistory(histKey, old);
          editor.setValue(next);
          store.lessonCode[key] = next === block.code ? undefined : next;
          if (next === block.code) delete store.lessonCode[key];
          pushHistory(histKey, next);
          const ok = save();
          setSaveState(ok ? 'ok' : 'fail');
          toast('✓ 已整理缩进（可用「🕘 历史」找回整理前的版本）');
        });
      }
      if (histBtn) {
        histBtn.addEventListener('click', () => {
          openHistoryModal(histKey, (code) => {
            editor.setValue(code);
            const cur = editor.getValue();
            if (cur === block.code) delete store.lessonCode[key]; else store.lessonCode[key] = cur;
            pushHistory(histKey, cur);
            const ok = save();
            setSaveState(ok ? 'ok' : 'fail');
            toast('已恢复历史快照');
          });
        });
      }

      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          const modified = editor.getValue() !== block.code || store.lessonCode[key] !== undefined;
          if (modified && !window.confirm('确定要把这段代码恢复为示例代码吗？你修改的内容会丢失。')) return;
          clearTimeout(saveTimer);
          editor.setValue(block.code);
          delete store.lessonCode[key];
          save();
          setSaveState('hidden');
          outputEl.hidden = true;
          clearErr();
          if (outBody) outBody.textContent = '';
          statusEl.textContent = '';
          statusEl.className = 'out-status';
          if (iframe) iframe.srcdoc = '';
        });
      }
      if (copyBtn) {
        copyBtn.addEventListener('click', () => {
          copyText(editor.getValue()).then(ok => toast(ok ? '已复制当前代码' : '复制失败，请手动选择代码复制'));
        });
      }
      // 首次打开页面时，HTML 示例默认展示实时预览
      if (block.lang === 'html' && block.autoPreview !== false) {
        outputEl.hidden = false;
        statusEl.className = 'out-status ok';
        statusEl.textContent = '实时预览';
        iframe.srcdoc = buildPreviewDoc(editor.getValue());
      }
    });
  }

  function bindExercise(ch, course, refreshProgress) {
      const ex = EXERCISES[ch.id];
      const card = $('.ex-card', app);
      if (!ex || !card) return;
      const textarea = $('.ex-src', card);
      const isHtml = course.id === 'html' || ex.kind === 'html';
      const editorLang = isHtml ? 'html' : (course.id === 'dsa' ? 'python' : course.id);
      const editor = makeEditor(textarea, editorLang, () => doRunEx());
      bindFullscreenToggle($('.code-btn.fullscreen', card), $('.ex-editor-block', card), () => editor);
      const runBtn = $('.ex-run', card);
      const resetBtn = $('.ex-reset', card);
      const fmtBtn = $('.ex-fmt', card);
      const histBtn = $('.ex-history', card);
      const saveFlag = $('#exSaveFlag', card);
      const outputEl = $('.ex-output', card);
      const resultsEl = $('.ex-results', card);
      const actionsEl = $('#exResultActions', card);
      const statusEl = $('.ex-status', card);
      const passMark = $('#exPassMark', card);
      const hintBtns = $$('.ex-hint-btn', card);
      const hintBox = $('#exHintBox', card);
      const runHTML = runBtn.innerHTML;
      const m = masteryOf(ch.id).ex;
      let exRunning = false, exCanceled = false, exJob = null;
      let lastOutcomes = null;
      let saveTimer = null;
      const histKey = 'ex:' + ch.id;
      pushHistory(histKey, editor.getValue());
  
      const setSaveState = (state) => {
        if (!saveFlag) return;
        if (state === 'hidden') { saveFlag.classList.remove('show', 'saving', 'fail'); return; }
        saveFlag.classList.add('show');
        saveFlag.classList.toggle('saving', state === 'saving');
        saveFlag.classList.toggle('fail', state === 'fail');
        saveFlag.textContent = state === 'saving' ? '保存中…' : state === 'fail' ? '⚠ 保存失败' : '✓ 已自动保存';
      };
      const persistEx = () => {
        editor.clearError();
        const val = editor.getValue();
        const modified = val !== ex.starter;
        if (modified) store.exCode[ch.id] = val;
        else delete store.exCode[ch.id];
        setSaveState('saving');
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
          pushHistory(histKey, val);
          const ok = save();
          setSaveState(modified ? (ok ? 'ok' : 'fail') : 'hidden');
        }, 380);
      };
      editor.onChange(persistEx);
  
      resetBtn.addEventListener('click', () => {
        const modified = editor.getValue() !== ex.starter || store.exCode[ch.id] !== undefined;
        if (modified && !window.confirm('确定要把练习代码恢复为起始代码吗？你写的内容会丢失。')) return;
        clearTimeout(saveTimer);
        editor.setValue(ex.starter);
        delete store.exCode[ch.id];
        save();
        setSaveState('hidden');
        outputEl.hidden = true;
        resultsEl.innerHTML = '';
        if (actionsEl) actionsEl.innerHTML = '';
        statusEl.textContent = '';
        statusEl.className = 'out-status ex-status';
        lastOutcomes = null;
      });
      if (fmtBtn) {
        fmtBtn.addEventListener('click', () => {
          const old = editor.getValue();
          const next = formatCode(old, editorLang);
          if (next === old) { toast('缩进已经很整齐了'); return; }
          pushHistory(histKey, old);
          editor.setValue(next);
          if (next === ex.starter) delete store.exCode[ch.id]; else store.exCode[ch.id] = next;
          pushHistory(histKey, next);
          const ok = save();
          setSaveState(ok ? 'ok' : 'fail');
          toast('✓ 已整理缩进（可用「🕘 历史」找回整理前的版本）');
        });
      }
      if (histBtn) {
        histBtn.addEventListener('click', () => {
          openHistoryModal(histKey, (code) => {
            editor.setValue(code);
            const cur = editor.getValue();
            if (cur === ex.starter) delete store.exCode[ch.id]; else store.exCode[ch.id] = cur;
            pushHistory(histKey, cur);
            const ok = save();
            setSaveState(ok ? 'ok' : 'fail');
            toast('已恢复历史快照');
          });
        });
      }
  
      const testLabel = (t) => {
        if (isHtml) return (t.hidden ? '隐藏测试 · ' : '') + (t.label || ('浏览器内检查：' + (t.type || 'dom')));
        if (course.id === 'javascript' && !isHtml) return (t.hidden ? '[隐藏] ' : '') + (t.expr ? t.expr + ' === ' + t.expected : '输出为 ' + String(t.expected).replace(/\n/g, '⏎'));
        return (t.hidden ? '[隐藏] ' : '') + (t.stdin ? '输入 ' + t.stdin.replace(/\n/g, '⏎') : '无输入') + ' → 输出 ' + String(t.expected).replace(/\n/g, '⏎');
      };
  
      const testResultHTML = (o, idx) => {
        const t = o.t;
        const kind = t.hidden ? '隐藏测试' : '测试';
        let body = '';
        const expText = isHtml ? '' : String(t.expected == null ? '' : t.expected);
        const actText = isHtml ? '' : String(o.actual == null ? '' : o.actual);
        if (isHtml) {
          body += `<div class="ex-test-row"><span>检查</span><code>${esc(testLabel(t))}</code></div>`;
          if (!o.ok && o.msg) body += `<div class="ex-test-row err"><span>实际</span><code>${esc(o.msg)}</code></div>`;
          if (!o.ok && !o.msg) body += `<div class="ex-test-row err"><span>实际</span><code>浏览器内检查未通过（DOM、CSS 规则或计算样式不满足要求）</code></div>`;
        } else if (!isHtml && course.id === 'javascript' && !isHtml) {
          if (t.expr) body += `<div class="ex-test-row"><span>表达式</span><code>${esc(t.expr)}</code></div>`;
          body += `<div class="ex-test-row row-exp"><span>期望</span><code>${esc(expText)}</code></div>`;
          if (o.res && o.res.error) body += `<div class="ex-test-row err"><span>报错</span><code>${esc(errorDisplay(o.res))}</code></div>`;
          else if (!o.ok) body += `<div class="ex-test-row row-act err"><span>实际</span><code>${esc(actText === '' ? '（空）' : truncate(actText, 260))}</code></div>`;
          if (!o.ok && o.res && o.res.error) body += `<div class="ex-test-row err"><span>实际</span><code>${esc(errorDisplay(o.res))}</code></div>`;
          if (!o.ok && o.res && o.res.hint) body += `<div class="ex-test-hint">💡 ${esc(o.res.hint)} ${o.res.error ? errDictLinkHTML(o.res.error) : ''}</div>`;
          if (!o.ok && !(o.res && o.res.error)) body += diffHTML(expText, actText === '' ? '（空）' : actText);
        } else {
          if (t.stdin) body += `<div class="ex-test-row row-in"><span>输入</span><code>${esc(truncate(t.stdin, 180))}</code></div>`;
          body += `<div class="ex-test-row row-exp"><span>期望</span><code>${esc(truncate(expText, 240))}</code></div>`;
          if (o.res && o.res.error) body += `<div class="ex-test-row err"><span>报错</span><code>${esc(errorDisplay(o.res))}</code></div>`;
          else if (!o.ok) body += `<div class="ex-test-row row-act err"><span>实际</span><code>${esc(truncate(actText === '' ? '（无输出）' : actText, 260))}</code></div>`;
          if (!o.ok && o.res && o.res.hint) body += `<div class="ex-test-hint">💡 ${esc(o.res.hint)} ${o.res.error ? errDictLinkHTML(o.res.error) : ''}</div>`;
          if (!o.ok && !(o.res && o.res.error)) body += diffHTML(expText, actText === '' ? '（无输出）' : actText);
        }
        return `<div class="ex-test${o.ok ? ' ok' : ' fail'}">
          <div class="ex-test-head">${o.ok ? '✓' : '✗'} ${kind} ${idx + 1} ${o.ok ? '通过' : '未通过'}</div>${body}
        </div>`;
      };
  
      const updatePassMark = () => {
        if (!passMark) return;
        const passed = !!store.ex[ch.id];
        const cur = exMastery(ch.id);
        passMark.hidden = !passed;
        passMark.classList.toggle('ref', passed && cur.reference);
        passMark.textContent = passed ? (cur.reference ? '✓ 已通过（参考完成）' : '✓ 已独立通过') : '✓ 已通过';
      };
  
      async function doRunEx(onlyIndices) {
        if (exRunning) {
          exCanceled = true;
          if (exJob) exJob.cancel();
          return;
        }
        const code = editor.getValue();
        const total = ex.tests.length;
        const isRetry = Array.isArray(onlyIndices) && onlyIndices.length > 0;
        const indices = isRetry ? onlyIndices : ex.tests.map((_, i) => i);
        const outcomes = new Array(total);
        if (isRetry && lastOutcomes) {
          lastOutcomes.forEach((o, i) => { if (o && indices.indexOf(i) < 0) outcomes[i] = o; });
        }
        outputEl.hidden = false;
        if (!isRetry) {
          resultsEl.innerHTML = '';
          if (actionsEl) actionsEl.innerHTML = '';
        }
        editor.clearError();
        exRunning = true;
        exCanceled = false;
        exJob = null;
        runBtn.innerHTML = '■ 停止测试';
        runBtn.classList.add('stopping');
        statusEl.className = 'out-status ex-status loading';
        statusEl.textContent = isRetry ? `正在重跑 ${indices.length} 个失败用例…` : '正在评测…';
        try {
          for (let k = 0; k < indices.length; k++) {
            if (exCanceled) break;
            const i = indices[k];
            const t = ex.tests[i];
            if (isHtml) {
              const r = await evalHtmlTestInFrame(t, code, 6000);
              if (exCanceled) break;
              outcomes[i] = { ok: !!r.ok, t, msg: r.msg || '' };
            } else {
              const payload = course.id === 'javascript'
                ? { lang: 'javascript', code, expr: t.expr || null, stdin: t.stdin || '' }
                : { lang: course.id === 'dsa' ? 'python' : course.id, code, stdin: t.stdin || '' };
              const job = makeJob(payload, { timeout: EX_TIMEOUT });
              exJob = job;
              const res = await job.promise;
              exJob = null;
              if (exCanceled) break;
              let actual = '';
              let ok = false;
              if (!res.error) {
                if (course.id === 'javascript') actual = t.expr ? String(res.value) : res.output;
                else actual = res.output;
                ok = normalizeOut(actual) === normalizeOut(t.expected);
              }
              outcomes[i] = { ok, t, res, actual };
            }
          }
          const valid = outcomes.filter(Boolean);
          const passed = valid.filter(o => o.ok).length;
          const failedIdx = [];
          outcomes.forEach((o, i) => { if (o && !o.ok) failedIdx.push(i); });
          let summaryHTML = '';
          if (failedIdx.length) {
            const fi = failedIdx[0];
            const fo = outcomes[fi];
            const ft = fo.t;
            if (isHtml) {
              summaryHTML = `<div class="ex-fail-summary"><b>✗ 第 ${fi + 1} 个用例（${ft.hidden ? '隐藏测试' : '测试'}）没通过</b><span>${esc(fo.msg || '浏览器内检查未通过：请对照下方检查项修改 DOM / CSS')}</span></div>`;
            } else {
              const eTxt = String(ft.expected == null ? '' : ft.expected).replace(/\n/g, '⏎');
              const aTxt = fo.res && fo.res.error ? errorDisplay(fo.res) : String(fo.actual == null ? '' : fo.actual).replace(/\n/g, '⏎');
              summaryHTML = `<div class="ex-fail-summary"><b>✗ 第 ${fi + 1} 个用例${ft.hidden ? '（隐藏测试）' : ''}没通过</b><span>期望：<code>${esc(truncate(eTxt === '' ? '（空）' : eTxt, 100))}</code> · 实际：<code>${esc(truncate(aTxt === '' ? '（空）' : aTxt, 100))}</code></span></div>`;
            }
          }
          resultsEl.innerHTML = summaryHTML + valid.map((o, n) => testResultHTML(o, outcomes.indexOf(o))).join('');
          bindErrDictLinks(resultsEl);
          const firstErr = valid.find(o => !o.ok && o.res && o.res.line);
          if (firstErr) editor.markError(firstErr.res.line);
          lastOutcomes = outcomes;
          if (exCanceled) {
            statusEl.className = 'out-status ex-status err';
            statusEl.textContent = '已停止运行';
            return;
          }
          m.attempts = (m.attempts || 0) + 1;
          if (!isRetry) {
            bumpStat('ex', passed === total);
            cxTrack('exercise_run', { course: course.id, lesson: ch.id, ok: passed === total ? 1 : 0, tests: total });
          }
          const failRes = valid.find(o => !o.ok && o.res);
          setLastRun({ where: '练习 · ' + ex.title, lang: editorLang, code, stdin: ex.tests && ex.tests[0] ? (ex.tests[0].stdin || '') : '', res: failRes ? failRes.res : { output: '', error: null, hint: '' } });
          if (passed === total) {
            statusEl.className = 'out-status ex-status ok';
            statusEl.textContent = `通过 ${passed} / ${total} 项测试`;
            const wasWrong = !!(store.wrong[ch.id] && store.wrong[ch.id].ex);
            const wasSolved = !!store.ex[ch.id];
            const usedAnswer = !!m.usedAnswer;
            if (m.firstPass === undefined) m.firstPass = !usedAnswer && m.attempts === 1;
            m.passed = true;
            if (usedAnswer) m.reference = true; else m.independent = true;
            m.corrected = wasWrong;
            if (wasWrong) clearWrong(ch.id, 'ex');
            if (wasWrong || store.review[ch.id]) scheduleReview(ch.id, false);
            if (!wasSolved) {
              store.ex[ch.id] = true;
              recordActivity('ex');
              cxTrack('exercise_pass', { course: course.id, lesson: ch.id, independent: usedAnswer ? 0 : 1 });
            }
            if (wasWrong) toast('🎉 错题订正成功，已安排下次间隔复习！');
            else if (usedAnswer) toast('✓ 测试通过（参考完成）：建议重置后独立再写一遍');
            else toast('🎉 全部测试通过，独立完成练习！');
            updatePassMark();
            save();
            refreshProgress();
          } else {
            if (m.firstPass === undefined) m.firstPass = false;
            m.lastFailed = true;
            statusEl.className = 'out-status ex-status partial';
            statusEl.textContent = `通过 ${passed} / ${total} 项测试，继续加油`;
            if (actionsEl) {
              actionsEl.innerHTML = `<button type="button" class="btn btn-ghost btn-sm" id="exRetryFailed">↻ 只重跑失败用例（${failedIdx.length}/${total}）</button><span class="ex-retry-tip">已通过的用例会保留结果</span>`;
              const rb = $('#exRetryFailed', actionsEl);
              if (rb) rb.addEventListener('click', () => doRunEx(failedIdx));
            }
            if (!isRetry) {
              addWrong(ch.id, 'ex');
              save();
              toast(`通过 ${passed} / ${total} 项测试，未通过项已记入错题本`);
            } else {
              save();
              toast(`还有 ${failedIdx.length} 项未通过，继续检查输入 / 期望 / 实际差异`);
            }
          }
        } catch (e) {
          resultsEl.innerHTML = `<div class="ex-test fail"><div class="ex-test-head">✗ 评测出错</div><div class="ex-test-row err"><code>${esc((e && e.message) || String(e))}</code></div></div>`;
          statusEl.className = 'out-status ex-status err';
          statusEl.textContent = '评测出错';
        } finally {
          exRunning = false;
          exJob = null;
          runBtn.innerHTML = runHTML;
          runBtn.classList.remove('stopping');
        }
      }
      runBtn.addEventListener('click', () => doRunEx());
  
      // 自定义输入自测：不改练习题，用任意 stdin 试跑当前代码
      const selfRun = $('.ex-selftest-run', card);
      if (selfRun && !isHtml) {
        selfRun.addEventListener('click', async () => {
          const out = $('.ex-selftest-out', card);
          const err = $('.ex-selftest-err', card);
          const sinEl = $('.ex-stdin', card);
          if (out) { out.hidden = false; out.textContent = '运行中…'; }
          if (err) { err.hidden = true; err.textContent = ''; }
          const payload = course.id === 'javascript'
            ? { lang: 'javascript', code: editor.getValue(), stdin: sinEl ? sinEl.value : '' }
            : { lang: course.id === 'dsa' ? 'python' : course.id, code: editor.getValue(), stdin: sinEl ? sinEl.value : '' };
          try {
            const res = await makeJob(payload, { timeout: runTimeoutMs() }).promise;
            setLastRun({ where: '练习自测 · ' + ex.title, lang: editorLang, code: editor.getValue(), stdin: sinEl ? sinEl.value : '', res });
            if (out) out.textContent = res.output || '（无输出）';
            if (err) {
              const msg = errorDisplay(res);
              if (msg || res.hint) {
                err.hidden = false;
                err.innerHTML = esc((msg || '') + (res.hint ? '\n💡 ' + res.hint : '')) + (res.error ? ' ' + errDictLinkHTML(res.error) : '');
                bindErrDictLinks(err);
              }
            }
          } catch (e) {
            if (out) out.hidden = true;
            if (err) { err.hidden = false; err.textContent = (e && e.message) || String(e); }
          }
        });
      }
  
      // 分阶段提示：先思路 → 再关键代码 → 最后答案
      let revealed = 0;
      const renderHint = (i) => {
        hintBox.hidden = false;
        if (i === 0) {
          hintBox.innerHTML = `<div class="ex-hint-title">💡 思路提示</div><div class="ex-hint-text">${esc(ex.hints[0])}</div>`;
        } else if (i === 1) {
          hintBox.innerHTML = `<div class="ex-hint-title">🔑 关键代码</div><div class="ex-hint-text">${esc(ex.hints[1])}</div>`;
        } else {
          if (!m.usedAnswer) { m.usedAnswer = true; save(); }
          hintBox.innerHTML = `<div class="ex-hint-title">👀 参考答案</div><div class="ex-answer-note">查看答案后通过会标记为「参考完成」，不等同于独立掌握；建议看懂后自己重写一遍。</div><pre class="ex-answer">${esc(ex.answer)}</pre><button type="button" class="btn btn-ghost btn-sm" id="exFillAnswer">把参考答案填入编辑器</button>`;
          const fillBtn = $('#exFillAnswer', hintBox);
          if (fillBtn) {
            fillBtn.addEventListener('click', () => {
              m.usedAnswer = true;
              save();
              editor.setValue(ex.answer);
              persistEx();
              toast('已填入参考答案（将标记为参考完成），点击「运行并测试」验证');
            });
          }
        }
      };
      hintBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.hint);
          if (i > revealed) return;
          if (i === revealed) revealed++;
          hintBtns[1].disabled = revealed < 1;
          hintBtns[2].disabled = revealed < 2;
          renderHint(i);
        });
      });
    }

  function lessonCapHTML(course) {
    const map = {
      python: {
        label: 'Python 教学引擎（教学版运行环境）',
        text: '支持本课程涉及的 class / 继承 / 异常 / 文件 / random 等语法子集，不是完整 CPython；需要完整标准库时可在自由练习场切换「真实 Python（Pyodide，需联网）」。',
        more: '不支持 lambda（用 def 小函数替代）、global / nonlocal（用列表或字典保存状态）、yield / 生成器（用列表收集）、async / await、del（用 pop 或重新赋值）。'
      },
      c: {
        label: 'C 教学子集（教学版运行环境）',
        text: '支持本课程涉及的指针、struct / typedef、malloc / calloc / free、链表、文件操作等语法，不是完整 C 编译器。',
        more: '不支持宏展开与复杂预处理、函数指针、union / 位域、多文件工程；可用数组、结构体 + switch 或普通函数替代。'
      },
      cpp: {
        label: 'C++ 教学子集（教学版运行环境）',
        text: '支持本课程涉及的引用、类、构造函数与重载、vector、map 等语法，不是完整 C++ 编译器。',
        more: '不支持 set / queue / stack / priority_queue、algorithm 库（用 vector + 手写排序替代）、自定义模板、异常 try/catch、多继承与智能指针。'
      },
      java: {
        label: 'Java 教学子集（教学版运行环境）',
        text: '支持多类、继承、super、多态、ArrayList、HashMap、LinkedHashMap、内建异常 try / catch / finally / throw 等本课程语法，不是完整 JDK。',
        more: '暂不支持自定义异常类（请使用 IllegalArgumentException 等内建异常）、接口与抽象类、自定义泛型类、多线程、文件 IO 与网络；可用集合与数组模拟。真实 JDK 中 HashMap 不保证顺序，需要按插入顺序输出时请使用 LinkedHashMap。'
      },
      javascript: {
        label: 'JavaScript 原生引擎（隔离 Worker）',
        text: '支持完整现代 JavaScript 语法、console.log、readLine() / input() 标准输入；代码不接触页面 DOM 与本地存储，不能使用 window / document / alert。',
        more: '需要操作 DOM、事件、localStorage 或 fetch 时，请使用「前端动手练习」或自由练习场选择 HTML 模式：它们在沙箱 iframe 中运行，localStorage 使用内存副本，fetch 提供 /api/user、/api/greeting、/api/todos 模拟接口。'
      },
      html: {
        label: 'HTML / CSS（沙箱 iframe 真实渲染）',
        text: '支持完整 HTML / CSS / 页内 JavaScript、:hover、@keyframes 与 @media 响应式布局；练习评测会用 DOM 解析、CSS 规则和浏览器计算样式真实检查，注释里的文字不算通过。',
        more: '沙箱内不能读取本站数据，localStorage 只在本次预览内有效；fetch 仅模拟 /api/user、/api/greeting、/api/todos，其他网络请求请在自己的浏览器项目里测试。'
      }
    };
    const c = course.id === 'dsa' ? map.python : map[course.id];
    if (!c) return '';
    return `<div class="lesson-cap" role="note">
      <span class="lesson-cap-ico">⚙️</span>
      <div>
        <strong>${c.label}</strong>：${c.text}
        <details class="lesson-cap-details"><summary>支持哪些语法？</summary><p>${c.more} <a href="#/playground">到练习场查看完整语法说明 →</a></p></details>
      </div>
    </div>`;
  }

  function renderLesson(course, idx) {
    const ch = course.chapters[idx];
    const total = course.chapters.length;
    const isDone = !!store.done[ch.id];
    const quizOk = !!store.quiz[ch.id];
    const exOk = !!store.ex[ch.id];
    store.last = { courseId: course.id, idx };
    save();

    const sideItems = course.chapters.map((item, i) => {
      const done = !!store.done[item.id];
      const qOk = !!store.quiz[item.id];
      const eOk = !!store.ex[item.id];
      const qm = quizMastery(item.id);
      const em = exMastery(item.id);
      const active = i === idx;
      const statusBits = [];
      if (done) statusBits.push('已阅读');
      if (qOk) statusBits.push(qm.firstCorrect ? '小测独立答对' : '小测订正通过');
      if (eOk) statusBits.push(em.reference ? '练习参考完成' : '练习独立通过');
      return `<button type="button" class="side-item${active ? ' active' : ''}${done ? ' done' : ''}" data-idx="${i}" aria-current="${active ? 'page' : 'false'}" title="${esc(item.title + '：' + (statusBits.join('，') || '尚未开始'))}">
        <span class="side-num">${done ? '✓' : i + 1}</span>
        <span class="side-item-txt">${item.title}</span>
        <span class="side-marks" aria-label="阅读 / 小测 / 练习"><i class="sm-read${done ? ' on' : ''}" title="已阅读"></i><i class="sm-quiz${qOk ? (qm.firstCorrect ? ' on' : ' on ref') : ''}" title="${qOk ? (qm.firstCorrect ? '小测独立答对' : '小测订正通过') : '小测未通过'}"></i><i class="sm-ex${eOk ? (em.reference ? ' on ref' : ' on') : ''}" title="${eOk ? (em.reference ? '练习参考完成' : '练习独立通过') : '练习未通过'}"></i></span>
        <span class="side-item-min">${item.minutes}′</span>
      </button>`;
    }).join('');

    const doneN = doneCount(course);
    const pct = coursePct(course);
    const masteredN = course.chapters.filter(item => chapterMastery(item.id).mastered).length;
    const allDone = course.chapters.every(item => store.done[item.id]);

    let nextLabel;
    if (idx < total - 1) nextLabel = isDone ? '下一节 →' : '完成本节，下一节 →';
    else nextLabel = allDone ? '查看结课报告 🎉' : '完成本课程 🎉';

    app.innerHTML = `
      <div class="course-layout fade-in" style="--c1:${course.color};--c2:${course.color2}">
        <aside class="sidebar" id="sidebar">
          <div class="side-head">
            <div class="side-course">
              <div class="course-badge" style="--c1:${course.color};--c2:${course.color2}">${course.badge}</div>
              <div><h2>${course.name}</h2><p>${course.level} · 共 ${total} 节</p></div>
            </div>
            <div class="side-progress-row"><span>学习完成度</span><span><strong id="sidePct">${pct}</strong>% · 已学 <span id="sideDoneCount">${doneN}</span> / ${total} 节</span></div>
            <div class="side-bar"><i id="sideBarFill" style="width:${pct}%"></i></div>
            <div class="side-legend"><span><i class="sm-read on"></i>阅读</span><span><i class="sm-quiz on"></i>小测</span><span><i class="sm-ex on"></i>练习</span><span class="side-mastery">独立掌握 <b id="sideMasteryCount">${masteredN}</b> / ${total} 节</span></div>
          </div>
          <div class="side-list">${sideItems}</div>
          <div class="side-foot">
            <button type="button" class="switch" id="sideHome">← 全部课程</button>
            <button type="button" id="sideReset">重置进度</button>
          </div>
        </aside>
        <div class="side-backdrop" id="sideBackdrop"></div>
        <div class="lesson-main">
          <div class="lesson-topbar">
            <div style="display:flex;align-items:center;gap:12px;min-width:0;flex-wrap:wrap">
              <button type="button" class="side-toggle" id="sideToggle" aria-controls="sidebar" aria-expanded="false">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>目录
              </button>
              <div class="breadcrumb">
                <a href="#/">首页</a><span class="sep">/</span>
                <a href="#/course/${course.id}">${course.name}</a><span class="sep">/</span>
                <span class="cur">第 ${idx + 1} 节 · ${ch.title}</span>
              </div>
            </div>
            <div class="top-dur" style="font-size:12.5px;color:var(--text-3)">约 ${ch.minutes} 分钟</div>
          </div>
          <article class="lesson-article">
            <div class="lesson-meta">
              <span class="chip brand">第 ${idx + 1} 节</span>
              <span class="chip course-chip">${course.name}</span>
              <span class="chip dur-chip">约 ${ch.minutes} 分钟</span>
            </div>
            <h1 class="lesson-title">${ch.title}</h1>
            <div class="lesson-checks" id="lessonChecks">
              <span class="lcheck${isDone ? ' on' : ''}" id="lcRead"><i></i>已阅读</span>
              <span class="lcheck${quizOk ? ' on' : ''}" id="lcQuiz"><i></i>小测通过<span class="lcheck-tag" id="lcQuizTag">${quizOk ? (quizMastery(ch.id).firstCorrect ? '独立' : '订正') : ''}</span></span>
              <span class="lcheck${exOk ? ' on' : ''}" id="lcEx"><i></i>练习通过<span class="lcheck-tag" id="lcExTag">${exOk ? (exMastery(ch.id).reference ? '参考' : '独立') : ''}</span></span>
            </div>
            ${lessonCapHTML(course)}
            ${renderBlocks(ch.blocks, ch.id)}
            ${conceptHTML(ch.id)}
            ${quizHTML(ch)}
            ${exerciseHTML(ch, course)}
            <div class="lesson-project-cta">
              <div><b>🎯 结课项目课：${esc((PROJECT_GUIDE[course.id] || {}).title || '综合小项目')}</b><span>学完本课后，用分阶段项目把知识串起来：需求清单 → 阶段验收 → 起始代码 → 最终参考代码与 README。</span></div>
              <a class="btn btn-ghost btn-sm" href="#/project/${course.id}">查看本课项目课 →</a>
            </div>
            <div class="lesson-nav">
              <button type="button" class="btn btn-ghost" id="prevBtn" ${idx === 0 ? 'disabled' : ''}>← 上一节</button>
              <span style="font-size:13px;color:var(--text-3)">第 ${idx + 1} / ${total} 节</span>
              <button type="button" class="btn btn-primary" id="nextBtn">${nextLabel}</button>
            </div>
          </article>
        </div>
      </div>`;

// 概念图解不依赖 CodeMirror，正文渲染后立即可交互
    bindConceptVisuals();

// 侧边栏交互（手机端目录：Esc 关闭、焦点管理、aria-expanded）
    const sidebar = $('#sidebar');
    const backdrop = $('#sideBackdrop');
    const sideToggle = $('#sideToggle');
    const closeSide = (returnFocus) => {
      if (!sidebar.classList.contains('open')) return;
      sidebar.classList.remove('open');
      backdrop.classList.remove('show');
      sideToggle.setAttribute('aria-expanded', 'false');
      if (returnFocus) { try { sideToggle.focus(); } catch (e) { /* ignore */ } }
    };
    const openSide = () => {
      sidebar.classList.add('open');
      backdrop.classList.add('show');
      sideToggle.setAttribute('aria-expanded', 'true');
      const active = $('.side-item.active', sidebar) || $('.side-item', sidebar);
      if (active) setTimeout(() => { try { active.focus(); } catch (e) { /* ignore */ } }, 30);
    };
    sideToggle.addEventListener('click', () => {
      if (sidebar.classList.contains('open')) closeSide(true); else openSide();
    });
    backdrop.addEventListener('click', () => closeSide(false));
    [sidebar, sideToggle, document].forEach(el => {
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && sidebar.classList.contains('open')) {
          e.preventDefault();
          closeSide(true);
        }
      });
    });
    $$('.side-item', sidebar).forEach(btn => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.idx);
        closeSide(false);
        if (i !== idx) go(`#/learn/${course.id}/${i}`);
      });
    });
    $('#sideHome').addEventListener('click', () => go('#/'));
    $('#sideReset').addEventListener('click', () => {
      if (!window.confirm(`确定要重置《${course.name}》的学习进度吗？小测、练习与掌握度记录会清空，已保存的代码会保留。`)) return;
      course.chapters.forEach(item => {
        delete store.done[item.id]; delete store.quiz[item.id]; delete store.ex[item.id];
        delete store.wrong[item.id]; delete store.review[item.id]; delete store.mastery[item.id];
      });
      save();
      toast('已重置本课程进度');
      renderLesson(course, idx);
    });

    // 标记完成 + 原位刷新进度 UI
    const refreshProgress = () => {
      const doneNow = !!store.done[ch.id];
      const quizNow = !!store.quiz[ch.id];
      const exNow = !!store.ex[ch.id];
      const qm = quizMastery(ch.id);
      const em = exMastery(ch.id);
      const n = doneCount(course);
      const p = coursePct(course);
      const masteredN = course.chapters.filter(x => chapterMastery(x.id).mastered).length;
      const item = $(`.side-item[data-idx="${idx}"]`, sidebar);
      if (item) {
        item.classList.toggle('done', doneNow);
        const num = $('.side-num', item);
        if (num) num.textContent = doneNow ? '✓' : String(idx + 1);
        const r = $('.sm-read', item); if (r) r.classList.toggle('on', doneNow);
        const q = $('.sm-quiz', item); if (q) { q.classList.toggle('on', quizNow); q.classList.toggle('ref', quizNow && !qm.firstCorrect); q.title = quizNow ? (qm.firstCorrect ? '小测独立答对' : '小测订正通过') : '小测未通过'; }
        const e = $('.sm-ex', item); if (e) { e.classList.toggle('on', exNow); e.classList.toggle('ref', exNow && em.reference); e.title = exNow ? (em.reference ? '练习参考完成' : '练习独立通过') : '练习未通过'; }
      }
      const cnt = $('#sideDoneCount'); if (cnt) cnt.textContent = String(n);
      const pctEl = $('#sidePct'); if (pctEl) pctEl.textContent = String(p);
      const fill = $('#sideBarFill'); if (fill) fill.style.width = p + '%';
      const mcnt = $('#sideMasteryCount'); if (mcnt) mcnt.textContent = String(masteredN);
      const lcR = $('#lcRead'); if (lcR) lcR.classList.toggle('on', doneNow);
      const lcQ = $('#lcQuiz'); if (lcQ) lcQ.classList.toggle('on', quizNow);
      const lcE = $('#lcEx'); if (lcE) lcE.classList.toggle('on', exNow);
      const qt = $('#lcQuizTag'); if (qt) qt.textContent = quizNow ? (qm.firstCorrect ? '独立' : '订正') : '';
      const et = $('#lcExTag'); if (et) et.textContent = exNow ? (em.reference ? '参考' : '独立') : '';
      const nb = $('#nextBtn');
      if (nb) {
        if (idx < total - 1) nb.textContent = doneNow ? '下一节 →' : '完成本节，下一节 →';
        else {
          const all = course.chapters.every(x => store.done[x.id]);
          nb.textContent = all ? '查看结课报告 🎉' : '完成本课程 🎉';
        }
      }
    };

    // 测验（记录首次作答 / 尝试次数 / 错误选项误解诊断 / 重新作答）
    const quizCard = $('.quiz-card', app);
    if (quizCard) {
      const q = ch.quiz;
      const explain = $('.quiz-explain', quizCard);
      const qm = masteryOf(ch.id).quiz;
      const redoBtn = $('.quiz-redo', quizCard);
      let redoMode = false;
      if (redoBtn) {
        redoBtn.addEventListener('click', () => {
          redoMode = true;
          $$('.quiz-opt', quizCard).forEach(b => { b.disabled = false; b.classList.remove('correct', 'wrong'); });
          explain.className = 'quiz-explain';
          explain.innerHTML = '';
          redoBtn.hidden = true;
          toast('已进入重新作答：不影响首次作答记录，放心检验自己');
        });
      }
      $$('.quiz-opt', quizCard).forEach(btn => {
        btn.addEventListener('click', () => {
          const pick = Number(btn.dataset.opt);
          const isRedo = redoMode || !!store.quiz[ch.id];
          qm.attempts = (qm.attempts || 0) + 1;
          if (pick === q.answer) {
            if (qm.firstCorrect === undefined) qm.firstCorrect = true;
            qm.correct = true; qm.lastCorrect = true;
            if (!qm.firstCorrect) qm.corrected = true;
            btn.classList.add('correct');
            $$('.quiz-opt', quizCard).forEach(b => { b.disabled = true; });
            const wasWrong = !!(store.wrong[ch.id] && store.wrong[ch.id].quiz);
            if (wasWrong) clearWrong(ch.id, 'quiz');
            if (wasWrong || store.review[ch.id]) scheduleReview(ch.id, false);
            if (!store.quiz[ch.id]) recordActivity('quiz');
            store.quiz[ch.id] = true;
            if (isRedo) { qm.reviewCorrect = (qm.reviewCorrect || 0) + 1; qm.redoPass = true; }
            bumpStat('quiz', true);
            cxTrack('quiz_answer', { course: course.id, lesson: ch.id, ok: 1, redo: isRedo ? 1 : 0 });
            save();
            explain.className = 'quiz-explain show';
            if (isRedo) {
              explain.innerHTML = `<strong>✓ 重新作答正确！</strong> ${q.explain}<div class="mastery-note">这次重做正确，说明你已经记住了；首次作答记录保持不变。</div>`;
              if (redoBtn) redoBtn.hidden = false;
              toast('✓ 重做正确！');
            } else if (qm.firstCorrect) {
              explain.innerHTML = `<strong>✓ 回答正确！</strong> ${q.explain}${wasWrong ? ' <span class="review-scheduled">已订正并安排间隔复习 ✓</span>' : ''}<div class="mastery-note">首次作答即正确，已独立掌握。</div>`;
              if (redoBtn) redoBtn.hidden = false;
            } else {
              explain.innerHTML = `<strong>✓ 订正后回答正确！</strong> ${q.explain} <span class="review-scheduled">已安排间隔复习 ✓</span><div class="mastery-note">首次作答有误，本次标记为「订正通过」；复习时再做对一次即可升级为已掌握。</div>`;
              if (redoBtn) redoBtn.hidden = false;
            }
            if (!isRedo) {
              if (wasWrong) toast('✓ 错题订正成功，已安排下次复习');
              else if (qm.firstCorrect) toast('✓ 回答正确，已独立掌握！');
            }
            refreshProgress();
          } else {
            if (qm.firstCorrect === undefined) qm.firstCorrect = false;
            qm.lastCorrect = false;
            qm.wrongPicks = (qm.wrongPicks || []).concat(pick);
            btn.classList.add('wrong');
            btn.disabled = true;
            addWrong(ch.id, 'quiz');
            bumpStat('quiz', false);
            cxTrack('quiz_answer', { course: course.id, lesson: ch.id, ok: 0, redo: isRedo ? 1 : 0 });
            save();
            const mis = (q.misconceptions && (q.misconceptions[pick] || q.misconceptions[String(pick)])) ||
              ('“' + q.options[pick] + '”不符合题意。' + (q.explain || '再对照知识点想一想正确选项。'));
            explain.className = 'quiz-explain show bad';
            explain.innerHTML = `<strong>✗ 你选了「${esc(q.options[pick])}」</strong><div class="mis-title">诊断：这个选项可能带来的误解</div><div class="mis-body">${esc(mis)}</div><div class="quiz-mis-tip">已记入错题本，再仔细想想，换一个选项试试～</div>`;
          }
        });
      });
    }

    // 编辑器依赖按需加载：课程正文先渲染，CodeMirror 就绪后再绑定代码运行与练习（失败则降级文本域）
    let interactiveReady = false;
    const lessonToken = (window.__lessonSeq = (window.__lessonSeq || 0) + 1);
    const initInteractive = () => {
      if (interactiveReady) return;
      if (window.__lessonSeq !== lessonToken) return;
      interactiveReady = true;
      bindCodeBlocks(ch.blocks, ch.id);
      bindExercise(ch, course, refreshProgress);
      app.dataset.editorReady = '1';
    };
    if (window.CodeMirror) initInteractive();
    else {
      app.dataset.editorReady = '0';
      ensureCodeMirror().then(initInteractive);
    }

    const markDone = () => {
      if (!store.done[ch.id]) {
        store.done[ch.id] = true;
        recordActivity('read');
        cxTrack('lesson_done', { course: course.id, lesson: ch.id });
        save();
        refreshProgress();
        if (idx < total - 1) toast('🎉 已完成本节，继续加油！');
        return true;
      }
      return false;
    };

    $('#prevBtn').addEventListener('click', () => {
      if (idx > 0) go(`#/learn/${course.id}/${idx - 1}`);
    });
    $('#nextBtn').addEventListener('click', () => {
      if (idx < total - 1) {
        markDone();
        go(`#/learn/${course.id}/${idx + 1}`);
      } else {
        markDone();
        go(`#/done/${course.id}`);
      }
    });
  }

/* ---------------- 结课页 ---------------- */
  const NEXT_STEP = {
    python: {
      next: 'javascript',
      reason: 'Python 让你掌握了编程的基本思维；接着学 JavaScript 可以把程序带到网页里，做出别人打开浏览器就能用的小工具。也可以先去《数据结构与算法》用 Python 练链表、栈队列、排序与二分。',
      project: { lang: 'python', title: '成绩统计器' }
    },
    c: {
      next: 'cpp',
      reason: 'C 语言已经覆盖指针、结构体、动态内存、链表与文件操作；下一步学 C++ 的引用、类和 STL，写代码更高效，再进入《数据结构与算法》系统练排序、二分、栈队列与递归。',
      project: { lang: 'c', title: '学生成绩管理系统' }
    },
    cpp: {
      next: 'dsa',
      reason: 'C++ 的引用、类和 STL 让你写代码更高效；下一步进入《数据结构与算法》学习通用算法思路（课程示例使用 Python 演示），建议课后用 C++ 的 vector / map 自己复现一遍。',
      project: { lang: 'cpp', title: '带历史记录的简易计算器' }
    },
    java: {
      next: 'dsa',
      reason: 'Java 的继承多态、集合框架和异常处理已经掌握，接着学《数据结构与算法》补上排序、二分与递归；课程示例用 Python 演示思路，建议用 Java 的 ArrayList / LinkedHashMap 对照实现。',
      project: { lang: 'java', title: '成绩统计小工具' }
    },
    javascript: {
      next: 'html',
      reason: 'JavaScript 已经覆盖 DOM、事件、localStorage、fetch 与待办清单项目；再补 HTML / CSS 的布局与响应式设计，把作品做得更好看、更适配手机。',
      project: { lang: 'html', title: '待办清单网页' }
    },
    html: {
      next: 'javascript',
      reason: '你已经能搭出漂亮的页面，接下来学 JavaScript 的 DOM、事件、localStorage 与异步交互，最后在项目课里完成一个真正能用的待办清单网页。',
      project: { lang: 'html', title: '个人主页' }
    },
    dsa: {
      next: 'javascript',
      reason: '数据结构与算法是编程能力的底座。下一步推荐 JavaScript：把算法能力用到 DOM 交互、异步和完整项目里；如果更想系统练 STL，也可以去《C++ 面向对象与 STL》。',
      project: { lang: 'python', title: '排序与查找综合练习' }
    }
  };

  const CAREER_SKILLS = [
    { id: 'git', name: 'Git 版本管理', desc: '初始化仓库、提交记录、分支切换与版本回退，养成小步提交的习惯。' },
    { id: 'debug', name: '调试器', desc: '会打断点、单步执行、查看变量与调用栈，不靠到处写 print 排查问题。' },
    { id: 'test', name: '自动化测试', desc: '为函数写单元测试，覆盖正常输入、边界值与异常输入，改代码后能快速回归。' },
    { id: 'sql', name: '数据库基础', desc: '理解表、主键、增删改查 SQL 与简单索引，能把页面数据落到数据库。' },
    { id: 'api', name: 'HTTP 接口', desc: '看懂请求方法、状态码与 JSON，会用 fetch 调接口并处理加载与失败状态。' },
    { id: 'deploy', name: '部署上线', desc: '知道静态站点托管、环境变量、构建打包与上线后的日志排查流程。' }
  ];

  function renderDone(course) {
    const total = course.chapters.length;
    const doneN = doneCount(course);
    const pct = coursePct(course);
    const qN = quizCount(course);
    const eN = exCount(course);
    const codeN = savedCodeCount(course);
    const step = NEXT_STEP[course.id] || NEXT_STEP.python;
    const nextCourse = findCourse(step.next) || COURSES[0];
    const proj = PROJECT_GUIDE[course.id] || null;
    const projTitle = proj ? proj.title : step.project.title;
    const qIndependent = course.chapters.filter(ch => { const q = quizMastery(ch.id); return q.passed && q.firstCorrect; }).length;
    const qCorrected = course.chapters.filter(ch => { const q = quizMastery(ch.id); return q.passed && !q.firstCorrect; }).length;
    const exIndependent = course.chapters.filter(ch => exMastery(ch.id).independent).length;
    const exReference = course.chapters.filter(ch => exMastery(ch.id).reference).length;
    const masteredN = course.chapters.filter(ch => chapterMastery(ch.id).mastered).length;
    const masteryPct = Math.round(masteredN / total * 100);
    const allRead = doneN === total;
    const allCoreDone = qN === total && eN === total;
    const weak = [];
    course.chapters.forEach((ch, i) => {
      const cm = chapterMastery(ch.id);
      const reasons = [];
      if (!cm.read) reasons.push('尚未阅读');
      if (!cm.quiz.passed) reasons.push('小测未通过');
      else if (!cm.quiz.firstCorrect) reasons.push(cm.quiz.reviewOk ? '小测在复习中已答对' : '小测为订正通过');
      if (!cm.ex.passed) reasons.push('练习未通过');
      else if (cm.ex.reference) reasons.push('练习为参考完成');
      if (reasons.length) weak.push({ ch, idx: i, reasons });
    });
    const independentAll = weak.length === 0;
    let heading, sub;
    if (independentAll) {
      heading = `恭喜掌握《${course.name}》！`;
      sub = `全部 ${total} 节都已独立完成阅读、小测与练习，首次作答正确且没有参考完成记录，掌握度 100%。`;
    } else if (allRead && allCoreDone) {
      heading = `已完成《${course.name}》全部课程与核心练习`;
      sub = `你已阅读全部 ${total} 节，小测通过 ${qN} / ${total} 道，练习通过 ${eN} / ${total} 道；其中独立答对小测 ${qIndependent} 道、独立通过练习 ${exIndependent} 道，仍有 ${weak.length} 个章节建议巩固。`;
    } else if (allRead) {
      heading = `已阅读完《${course.name}》全部课程`;
      sub = `你已读完 ${doneN} / ${total} 节；核心练习完成 ${eN} / ${total} 道、小测通过 ${qN} / ${total} 道，下面列出了尚未完成或需要巩固的章节。`;
    } else {
      heading = `《${course.name}》学习进度报告`;
      sub = `当前已阅读 ${doneN} / ${total} 节，小测通过 ${qN} / ${total} 道，练习通过 ${eN} / ${total} 道；还有 ${weak.length} 个章节可以继续完成或巩固。`;
    }
    const weakHTML = weak.length ? weak.map(w => `
      <div class="weak-item">
        <div class="weak-main"><b>第 ${w.idx + 1} 节 · ${esc(w.ch.title)}</b><div class="weak-tags">${w.reasons.map(r => `<span>${esc(r)}</span>`).join('')}</div></div>
        <a class="btn btn-ghost btn-sm" href="#/learn/${course.id}/${w.idx}">去巩固 →</a>
      </div>`).join('') : `<div class="weak-empty">✓ 所有章节均已独立完成阅读、小测与练习，没有需要额外巩固的章节。</div>`;

    app.innerHTML = `
      <div class="done-wrap fade-in">
        <div class="done-card">
          <div class="done-hero">
            <div class="done-badge">${independentAll ? '🏆 已独立掌握' : allRead ? '📘 阅读完成' : '📊 学习报告'}</div>
            <h1>${heading}</h1>
            <p>${sub} 下面是你的学习成果明细：</p>
          </div>
          <div class="done-stats done-stats-5">
            <div class="done-stat"><b>${doneN} / ${total}</b><span>已阅读节数（${Math.round(doneN / total * 100)}%）</span></div>
            <div class="done-stat"><b>${qIndependent} / ${total}</b><span>小测独立答对（共通过 ${qN}${qCorrected ? '，订正 ' + qCorrected : ''}）</span></div>
            <div class="done-stat"><b>${exIndependent} / ${total}</b><span>练习独立通过（参考完成 ${exReference}）</span></div>
            <div class="done-stat"><b>${masteryPct}%</b><span>独立掌握度（${masteredN} / ${total} 节）</span></div>
            <div class="done-stat"><b>${codeN}</b><span>保存过的代码段</span></div>
          </div>
          <div class="done-actions">
            <button type="button" class="btn btn-primary" id="doneNext">${nextCourse ? '推荐下一门：' + nextCourse.name + ' →' : '返回全部课程'}</button>
            ${proj ? `<button type="button" class="btn btn-ghost" id="doneProject2">进入项目课：${esc(projTitle)} →</button>` : ''}
            <button type="button" class="btn btn-ghost" id="donePoster">🖼 生成进度海报 / 分享</button>
            <button type="button" class="btn btn-ghost" id="doneHome">返回全部课程</button>
            <button type="button" class="btn btn-ghost" id="doneRestart">重新开始本课程</button>
          </div>
          <div class="done-grid">
            <section class="done-panel">
              <h3>下一步推荐</h3>
              <div class="done-reco">
                <span class="course-badge" style="--c1:${nextCourse.color};--c2:${nextCourse.color2}">${nextCourse.badge}</span>
                <div><strong>${nextCourse.name}</strong><div style="font-size:12.5px;color:var(--text-3)">${nextCourse.level} · 共 ${nextCourse.chapters.length} 节</div></div>
              </div>
              <p>${step.reason}</p>
              <button type="button" class="btn btn-ghost btn-sm" id="doneNext2">查看《${nextCourse.name}》→</button>
            </section>
            <section class="done-panel">
              <h3>结课项目课：${esc(projTitle)}</h3>
              <p>${proj ? `包含最终效果与需求清单、${proj.stages.length} 个可单独验收的开发阶段、起始代码与最终参考代码下载、README 模板、常见错误与调试指导。` : ''}</p>
              <button type="button" class="btn btn-primary btn-sm" id="doneProject">进入项目课动手做 →</button>
            </section>
          </div>
          <section class="done-panel done-weak">
            <h3>仍需巩固的章节 <small>（按独立掌握标准：首次小测答对 + 未看答案独立通过练习）</small></h3>
            <div class="weak-list">${weakHTML}</div>
          </section>
        </div>
      </div>`;
    const gotoNext = () => go(`#/course/${nextCourse.id}`);
    $('#doneNext').addEventListener('click', gotoNext);
    $('#doneNext2').addEventListener('click', gotoNext);
    $('#doneHome').addEventListener('click', () => go('#/'));
    const goProj = () => go(`#/project/${course.id}`);
    $('#doneProject').addEventListener('click', goProj);
    const p2 = $('#doneProject2'); if (p2) p2.addEventListener('click', goProj);
    const donePoster = $('#donePoster'); if (donePoster) donePoster.addEventListener('click', () => openPoster(course.id));
    $('#doneRestart').addEventListener('click', () => {
      if (!window.confirm(`确定要重新开始《${course.name}》吗？阅读进度、小测、练习记录、掌握度和保存的代码都会清空。`)) return;
      course.chapters.forEach(item => {
        delete store.done[item.id]; delete store.quiz[item.id]; delete store.ex[item.id];
        delete store.exCode[item.id]; delete store.mastery[item.id];
        delete store.wrong[item.id]; delete store.review[item.id];
        Object.keys(store.lessonCode).forEach(k => { if (k.startsWith(item.id + ':')) delete store.lessonCode[k]; });
      });
      save();
      toast('已重置本课程，从头再来！');
      go(`#/learn/${course.id}/0`);
    });
  }

  /* ---------------- 项目课 ---------------- */
  function renderProject(courseId) {
    const course = findCourse(courseId);
    const proj = PROJECT_GUIDE[courseId];
    if (!course || !proj) { location.hash = '#/'; return; }
    const doneMap = store.projects[courseId] || {};
    const stageDone = (i) => !!doneMap[String(i)];
    const doneStages = proj.stages.filter((_, i) => stageDone(i)).length;
    const stagePct = Math.round(doneStages / proj.stages.length * 100);
    const careerDone = CAREER_SKILLS.filter(c => store.career[c.id]).length;
    const previewable = proj.lang === 'html';
    app.innerHTML = `
      <div class="project-wrap fade-in">
        <div class="project-head">
          <div class="project-head-main">
            <div class="course-badge" style="--c1:${course.color};--c2:${course.color2}">${proj.badge}</div>
            <div>
              <span class="section-kicker">Project Course · ${course.name}</span>
              <h1>结课项目课：${esc(proj.title)}</h1>
              <p>${esc(proj.intro)}</p>
            </div>
          </div>
          <div class="project-head-actions">
            <button type="button" class="btn btn-ghost btn-sm" id="projBack">← 返回结课页</button>
            <button type="button" class="btn btn-ghost btn-sm" id="projHome">全部课程</button>
          </div>
        </div>

        <div class="proj-layout">
          <div class="proj-main">
            <section class="proj-card">
              <h2>最终效果与需求清单</h2>
              <p class="proj-lead">完成后你将得到：<b>${esc(proj.file)}</b>，一个可以直接运行、演示并放进作品集的小作品。</p>
              <div class="proj-outcomes">${proj.outcomes.map(o => `<span>${esc(o)}</span>`).join('')}</div>
              <ul class="proj-req-list">${proj.requirements.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
            </section>

            <section class="proj-card">
              <div class="proj-stage-head">
                <h2>分阶段开发与验收</h2>
                <div class="proj-stage-progress"><span id="projStagePct">${stagePct}%</span><div class="proj-bar"><i id="projStageBar" style="width:${stagePct}%"></i></div><small id="projStageCount">${doneStages} / ${proj.stages.length} 阶段完成</small></div>
              </div>
              <div class="proj-stages">
                ${proj.stages.map((s, i) => `
                  <div class="proj-stage${stageDone(i) ? ' done' : ''}" data-stage="${i}">
                    <div class="proj-stage-top">
                      <label class="proj-check"><input type="checkbox" class="proj-stage-check" data-stage="${i}" ${stageDone(i) ? 'checked' : ''}><span></span></label>
                      <div><h3>${esc(s.title)}</h3><p>${esc(s.goal)}</p></div>
                    </div>
                    <div class="proj-stage-grid">
                      <div><h4>本阶段任务</h4><ul>${s.tasks.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
                      <div><h4>验收标准</h4><ul>${s.acceptance.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
                    </div>
                  </div>`).join('')}
              </div>
            </section>

            <section class="proj-card">
              <h2>起始代码与最终参考</h2>
              <div class="proj-code-actions">
                <button type="button" class="btn btn-primary btn-sm" id="projOpenPG">在练习场打开起始代码 →</button>
                <button type="button" class="btn btn-ghost btn-sm" id="projDlStarter">⬇ 下载起始代码</button>
                <button type="button" class="btn btn-ghost btn-sm" id="projDlFinal">⬇ 下载最终参考代码</button>
                <button type="button" class="btn btn-ghost btn-sm" id="projDlReadme">⬇ 下载 README 模板</button>
              </div>
              <details class="proj-details"><summary>查看起始代码（${esc(proj.file)}）</summary><pre class="proj-code">${esc(proj.starterCode)}</pre></details>
              <details class="proj-details"><summary>查看最终参考代码（建议自己做完再对照）</summary><pre class="proj-code">${esc(proj.finalCode)}</pre></details>
              <details class="proj-details"><summary>查看 README 模板</summary><pre class="proj-code">${esc(proj.readme)}</pre></details>
            </section>

            <section class="proj-card">
              <h2>常见错误与调试指导</h2>
              <div class="proj-errors">
                ${proj.commonErrors.map((e, i) => `<div class="proj-error"><b>${i + 1}. ${esc(e.issue)}</b><p>${esc(e.fix)}</p></div>`).join('')}
              </div>
            </section>
          </div>

          <aside class="proj-side">
            <section class="proj-card proj-showcase">
              <h2>作品展示</h2>
              <div class="showcase-card">
                <div class="showcase-badge">${esc(proj.badge)}</div>
                <strong>${esc(proj.title)}</strong>
                <p>${esc(proj.outcomes[0])}</p>
                <div class="showcase-meta">${esc(course.name)} · ${proj.stages.length} 个开发阶段</div>
                ${previewable ? `<button type="button" class="btn btn-primary btn-sm" id="projPreviewBtn">▶ 预览最终效果</button><iframe class="proj-preview" id="projPreview" sandbox="allow-scripts allow-forms allow-modals allow-popups" title="最终效果预览" hidden></iframe>` : `<div class="showcase-note">下载最终参考代码后，在本地运行即可展示作品。</div>`}
              </div>
              <p class="showcase-tip">建议把作品截图、运行方式和你学到的东西写进 README，再放进个人作品集。</p>
            </section>

            <section class="proj-card proj-career">
              <h2>就业基础延伸清单 <small>${careerDone} / ${CAREER_SKILLS.length}</small></h2>
              <p class="showcase-tip">做完项目后，按清单逐项补工程习惯，写进简历会更完整。</p>
              <div class="career-list">
                ${CAREER_SKILLS.map(c => `<label class="career-item${store.career[c.id] ? ' got' : ''}"><input type="checkbox" class="career-check" data-id="${c.id}" ${store.career[c.id] ? 'checked' : ''}><div><b>${esc(c.name)}</b><span>${esc(c.desc)}</span></div></label>`).join('')}
              </div>
            </section>
          </aside>
        </div>
      </div>`;

    $('#projBack').addEventListener('click', () => go(`#/done/${course.id}`));
    $('#projHome').addEventListener('click', () => go('#/'));
    $$('.proj-stage-check', app).forEach(cb => {
      cb.addEventListener('change', () => {
        const i = String(cb.dataset.stage);
        if (!store.projects[course.id]) store.projects[course.id] = {};
        if (cb.checked) store.projects[course.id][i] = true; else delete store.projects[course.id][i];
        save();
        const y = window.pageYOffset;
        renderProject(course.id);
        window.scrollTo(0, y);
      });
    });
    $$('.career-check', app).forEach(cb => {
      cb.addEventListener('change', () => {
        if (cb.checked) store.career[cb.dataset.id] = true; else delete store.career[cb.dataset.id];
        save();
        cb.closest('.career-item').classList.toggle('got', cb.checked);
        const small = $('.proj-career h2 small', app);
        if (small) small.textContent = CAREER_SKILLS.filter(c => store.career[c.id]).length + ' / ' + CAREER_SKILLS.length;
      });
    });
    $('#projOpenPG').addEventListener('click', () => {
      store.pgLang = proj.lang;
      store.pgCode[proj.lang] = proj.starterCode;
      store.pgStdin[proj.lang] = '';
      save();
      go('#/playground');
    });
    $('#projDlStarter').addEventListener('click', () => {
      downloadBlob('starter-' + proj.file, proj.starterCode, 'text/plain;charset=utf-8');
      toast('已下载起始代码 starter-' + proj.file);
    });
    $('#projDlFinal').addEventListener('click', () => {
      downloadBlob('final-' + proj.file, proj.finalCode, 'text/plain;charset=utf-8');
      toast('已下载最终参考代码 final-' + proj.file);
    });
    $('#projDlReadme').addEventListener('click', () => {
      downloadBlob('README.md', proj.readme, 'text/markdown;charset=utf-8');
      toast('已下载 README.md 模板');
    });
    const pvBtn = $('#projPreviewBtn');
    if (pvBtn) {
      pvBtn.addEventListener('click', () => {
        const frame = $('#projPreview');
        if (!frame) return;
        const show = frame.hidden || !frame.srcdoc;
        frame.hidden = !show;
        if (show) { frame.srcdoc = ''; setTimeout(() => { frame.srcdoc = buildPreviewDoc(proj.finalCode); }, 30); }
        pvBtn.textContent = show ? '■ 收起预览' : '▶ 预览最终效果';
      });
    }
  }

  /* ---------------- 自由练习场 ---------------- */
  const PG_TEMPLATES = {
    python: {
      file: 'main.py',
      code: '# 自由练习：可以随意修改下面的代码\nfor i in range(1, 6):\n    print("Hello", i)\n'
    },
    c: {
      file: 'main.c',
      code: '#include <stdio.h>\n\nint main() {\n    int sum = 0;\n    for (int i = 1; i <= 10; i++) {\n        sum += i;\n    }\n    printf("1 到 10 的和 = %d\\n", sum);\n    return 0;\n}\n'
    },
    cpp: {
      file: 'main.cpp',
      code: '#include <iostream>\nusing namespace std;\n\nint main() {\n    for (int i = 1; i <= 3; i++) {\n        cout << "Hello C++ " << i << endl;\n    }\n    return 0;\n}\n'
    },
    java: {
      file: 'Main.java',
      code: 'public class Main {\n    public static void main(String[] args) {\n        for (int i = 1; i <= 3; i++) {\n            System.out.println("Hello Java " + i);\n        }\n    }\n}\n'
    },
    javascript: {
      file: 'main.js',
      code: '// 自由练习：写入你的 JavaScript 代码\nconst nums = [1, 2, 3, 4, 5];\nconst total = nums.reduce((a, b) => a + b, 0);\nconsole.log("总和:", total);\n'
    },
    html: {
      file: 'index.html',
      code: '<!DOCTYPE html>\n<html>\n<head>\n<meta charset="UTF-8">\n<style>\n  body { font-family: system-ui, sans-serif; padding: 24px; }\n  h1 { color: #0d9f74; }\n</style>\n</head>\n<body>\n  <h1>你好，网页！</h1>\n  <p>试着修改这里的文字和样式，然后点击运行。</p>\n</body>\n</html>\n'
    },
    dsa: {
      file: 'solution.py',
      code: '# 数据结构与算法：自由练习（Python 语法）\ndef binary_search(arr, target):\n    left, right = 0, len(arr) - 1\n    while left <= right:\n        mid = (left + right) // 2\n        if arr[mid] == target:\n            return mid\n        if arr[mid] < target:\n            left = mid + 1\n        else:\n            right = mid - 1\n    return -1\n\nprint(binary_search([1, 3, 5, 7, 9], 7))\nprint(binary_search([1, 3, 5, 7, 9], 4))\n'
    }
  };

  const CAP_DETAIL_HTML = `
    <div class="cap-grid">
      <div class="cap-item">
        <h4>Python · 两种运行模式</h4>
        <p><b>极速教学引擎（默认，离线可用）：</b>变量与 int / float / str / bool、f-string、算术 / 比较 / 逻辑运算、if / elif / else、for / while、列表 / 字典 / 元组、def 函数（默认参数、关键字参数、递归）、class 与继承、super()、try / except / else / finally、raise、自定义异常类、with open(...) 与 r / w / a 文件读写（每次运行独立的虚拟内存文件系统）、import math、from ... import、random 模块、sorted(key=, reverse=)、enumerate(start=)、zip / any / all / reversed、input() 以及常用字符串 / 列表 / 字典方法。</p>
        <p><b>暂不支持与替代：</b>lambda → 用 def 写小函数；global / nonlocal → 用列表或字典保存状态；yield / 生成器 → 用列表收集结果；async / await → 用普通函数；del → 用 pop 或重新赋值；assert → 用 if not ...: raise；第三方库与真实磁盘文件 → 使用「真实 Python（Pyodide）」或在本地环境运行。</p>
        <p><b>真实 Python（Pyodide，可选）：</b>练习场可切换到基于 WebAssembly 的 CPython，支持完整标准库、class、异常与文件：首次使用需联网下载约 12MB，优先使用国内镜像并自动切换备用源，通常 10~25 秒；超时上限 75 秒；加载失败或超时会提示并自动回退到极速教学引擎。</p>
      </div>
      <div class="cap-item">
        <h4>C · 教学子集</h4>
        <p><b>支持：</b>int / double / char、数组、char[] 字符串、算术 / 比较 / 逻辑 / 位运算、if / else、switch、for / while / do-while、函数与递归、指针（取地址 &amp;、解引用 *、指针参数、指针数组）、struct / typedef、自引用结构体与链表、malloc / calloc / free、sizeof、字符串函数 strcpy / strcat / strcmp / strlen、printf / puts / scanf / getchar、常用数学函数，以及文件操作 FILE *、fopen / fclose / fprintf / fscanf / fgets / fputs（内存虚拟文件，每次运行独立）。</p>
        <p><b>暂不支持与替代：</b>宏展开与复杂预处理 → 用 const 变量或普通函数；函数指针 → 用 switch 分派；union / 位域 → 用结构体字段表示；多文件工程 → 合并在一个文件里；真实磁盘文件 → 练习场文件操作仅保存在本次运行的内存中。</p>
      </div>
      <div class="cap-item">
        <h4>C++ · 教学子集</h4>
        <p><b>支持：</b>C 的基础语法、string、cin / cout / endl、函数与递归、引用（int &amp;、引用参数、const 引用）、类（public 成员、构造函数重载、成员函数、this）、vector（push_back / pop_back / size / empty / front / back / 下标访问 / 范围 for）、map（按键读写、count / erase / size / empty）、多参数输入。</p>
        <p><b>暂不支持与替代：</b>set / queue / stack / priority_queue → 用 vector 模拟或手写；algorithm 库的 sort → 用 vector + 手写冒泡 / 选择排序；自定义模板、异常 try / catch、多继承、智能指针、复杂运算符重载 → 用普通函数和类成员替代。</p>
      </div>
      <div class="cap-item">
        <h4>Java · 教学子集</h4>
        <p><b>支持：</b>多类文件、class Main 与 main 方法、基本类型、String、数组、if / else、switch、for / while、static 方法与递归、继承 extends、super(...) / super.方法()、@Override、方法重写与多态、构造器重载、ArrayList / List（add / get / set / remove / size / contains / isEmpty / clear 与增强 for）、HashMap / LinkedHashMap / Map（put / get / containsKey / remove / size / isEmpty / clear / keySet / values）、try / catch / finally、throw、内建异常（ArithmeticException / NumberFormatException / ArrayIndexOutOfBoundsException / NullPointerException / IllegalArgumentException 等，支持按父类 Exception 捕获）、Scanner、System.out.print(ln)、Math 方法。</p>
        <p><b>暂不支持与替代：</b>自定义异常类 → 用内建 IllegalArgumentException 等代替；接口 / 抽象类 → 用普通父类 + 方法重写；自定义泛型类 → 用具体类型；多线程 / 文件 IO / 网络 → 暂不支持，可在本地 JDK 运行。真实 JDK 中 HashMap 不保证插入顺序，需要按首次出现顺序输出时请改用 LinkedHashMap，或用 ArrayList 记录首次出现顺序。</p>
      </div>
      <div class="cap-item">
        <h4>JavaScript · 原生引擎（隔离运行）</h4>
        <p><b>支持：</b>完整的现代 JavaScript 语法、console.log、用 readLine()（或 input()）读取一行标准输入。需要 DOM、事件、localStorage 与 fetch 时，请使用 HTML 模式或前端动手练习：它们在沙箱 iframe 中运行，并提供内存版 localStorage 与 /api/user、/api/greeting、/api/todos 模拟接口。</p>
        <p><b>说明：</b>代码运行在独立 Web Worker 中，没有 window / document / alert（请用 console.log 代替弹窗）；超时时间默认 8 秒，可在练习场设置中调整为 5 / 8 / 10 秒；输出超过 30000 字符会中止。</p>
      </div>
      <div class="cap-item">
        <h4>HTML / CSS · 真实浏览器渲染</h4>
        <p><b>支持：</b>完整的 HTML / CSS / 页内 JavaScript，实时预览，支持 :hover、@keyframes 动画和 @media 响应式布局。预览与评测运行在沙箱 iframe 中，不能访问本站数据；localStorage 是每次预览独立的内存副本，fetch 模拟 /api/greeting、/api/user、/api/todos 三个本地接口。</p>
        <p><b>说明：</b>练习场中算法课程（DSA）使用 Python 语法与运行环境；前端课程与 JavaScript 第 7~11 章练习使用浏览器内 DOM / CSS / 交互探针真实评测。</p>
      </div>
    </div>`;

  function renderPlayground() {
    if (!window.CodeMirror && !window.__cmFailed) {
      app.dataset.editorReady = '0';
      app.innerHTML = '<div class="boot-loading">正在加载代码编辑器…<br><small>首页与课程正文不受影响；弱网或 CDN 不可用时会自动降级为普通文本域。</small></div>';
      ensureCodeMirror().then(() => { if (currentView === 'playground') renderPlayground(); });
      return;
    }
    if (!PG_TEMPLATES[store.pgLang]) store.pgLang = 'python';
    const lang = store.pgLang;
    const tpl = PG_TEMPLATES[lang];
    const savedCode = store.pgCode[lang] !== undefined ? store.pgCode[lang] : tpl.code;
    const savedStdin = store.pgStdin[lang] || '';
    const hasSaved = store.pgCode[lang] !== undefined || store.pgStdin[lang] !== undefined;
    const pyCapable = lang === 'python' || lang === 'dsa';
    const timeoutSec = Math.round(runTimeoutMs() / 1000);
    const engineLabel = pyCapable && store.pgPyMode === 'pyodide' ? '真实 Python（Pyodide，需联网）' : '极速教学引擎';

    app.innerHTML = `
      <div class="pg-wrap fade-in">
        <div class="pg-head">
          <div>
            <h1>自由练习场</h1>
            <p>选一门语言或算法课程，随便写点什么，点击运行立即看到结果。支持 Python、C、C++、Java、JavaScript、HTML/CSS 与数据结构算法。</p>
          </div>
          <div class="pg-head-actions">
            <button type="button" class="btn btn-ghost" id="pgDownload">⬇ 下载代码</button>
            <button type="button" class="btn btn-ghost" id="pgReset">↺ 重置为示例代码</button>
          </div>
        </div>
        <div class="pg-langs" id="pgLangs">
          ${COURSES.map(c => `<button type="button" class="pg-lang${c.id === lang ? ' active' : ''}" data-lang="${c.id}">
            <span class="mini-badge" style="background:linear-gradient(135deg,${c.color},${c.color2})">${c.badge}</span>${c.name}
          </button>`).join('')}
        </div>
        <div class="pg-settings">
          <label class="pg-setting">超时限制
            <select id="pgTimeoutSel" aria-label="运行超时限制">
              <option value="5"${store.pgTimeout === 5 ? ' selected' : ''}>5 秒</option>
              <option value="8"${store.pgTimeout === 8 ? ' selected' : ''}>8 秒（推荐）</option>
              <option value="10"${store.pgTimeout === 10 ? ' selected' : ''}>10 秒</option>
            </select>
          </label>
          <label class="pg-setting" id="pgPyModeWrap"${pyCapable ? '' : ' hidden'}>Python 运行引擎
            <select id="pgPyModeSel" aria-label="Python 运行引擎">
              <option value="lite"${store.pgPyMode !== 'pyodide' ? ' selected' : ''}>极速教学引擎（默认，离线可用）</option>
              <option value="pyodide"${store.pgPyMode === 'pyodide' ? ' selected' : ''}>真实 Python · Pyodide（需联网）</option>
            </select>
          </label>
          <span class="pg-mode-note" id="pgModeNote">${pyCapable && store.pgPyMode === 'pyodide' ? '首次运行需从国内镜像加载约 12MB 的 Pyodide（CPython WebAssembly），通常 10~25 秒；主源不可用时自动切换备用 CDN，最长等待 75 秒，失败会自动回退教学引擎。' : '代码在独立 Web Worker 中运行，不会卡住页面；超时后自动停止。'}</span>
        </div>
        <div class="pg-capability pg-cap-strong" role="note">
          <div class="pg-cap-main">
            <span class="pg-cap-ico">⚠️</span>
            <div>
              <strong>教学版运行环境（支持本课程涉及的语法）：</strong>Python / C / C++ / Java 不是完整语言环境，而是按课程语法子集实现的教学解释器（如 Java 已支持 ArrayList / HashMap / LinkedHashMap，但不支持多线程与自定义泛型类）；JavaScript 在隔离 Worker 中运行，不能访问 DOM；HTML/CSS 在沙箱 iframe 中真实渲染，localStorage 使用内存副本，fetch 提供本地模拟接口。遇到不支持的写法会给出替代建议。
              <button type="button" class="pg-cap-toggle" id="pgCapToggle" aria-expanded="false">支持哪些语法？</button>
            </div>
          </div>
          <div class="pg-cap-detail" id="pgCapDetail" hidden>${CAP_DETAIL_HTML}</div>
        </div>
        <div class="pg-grid">
          <div class="pg-panel">
            <div class="code-head">
              <div class="code-title"><span id="pgFile">${tpl.file}</span></div>
              <div class="code-actions">
                <span class="autosave${hasSaved ? ' show' : ''}" id="pgSaveFlag">✓ 已自动保存</span>
                <button type="button" class="code-btn" id="pgFmt" title="整理缩进（不改变逻辑）">⌘ 整理</button>
                <button type="button" class="code-btn history" id="pgHistory" title="查看历史快照并恢复">🕘 历史</button>
                <button type="button" class="code-btn copy" id="pgCopy" title="复制当前代码">⧉ 复制</button>
                <button type="button" class="code-btn fullscreen" id="pgFs" title="全屏编辑" aria-label="全屏编辑" aria-pressed="false"><svg class="fs-ico-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M16 3h3a2 2 0 0 1 2 2v3"/><path d="M8 21H5a2 2 0 0 1-2-2v-3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg><svg class="fs-ico-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h3a2 2 0 0 0 2-2V3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/></svg><span class="fs-label">全屏</span></button>
                <button type="button" class="code-btn run" id="pgRun"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>运行<kbd>Ctrl ⏎</kbd></button>
              </div>
            </div>
            <div class="editor-wrap"><textarea id="pgEditor" spellcheck="false" aria-label="代码编辑器">${esc(savedCode)}</textarea></div>
            <div class="pg-stdin" id="pgStdinWrap"${lang === 'html' ? ' hidden' : ''}>
              <div class="pg-stdin-head"><span>标准输入（stdin）</span><small id="pgStdinTip">每行一组输入，供 input() / scanf / cin / Scanner 读取</small></div>
              <textarea id="pgStdin" spellcheck="false" placeholder="例如：&#10;3&#10;1 2 3">${esc(savedStdin)}</textarea>
            </div>
          </div>
          <div class="pg-output">
            <div class="out-head"><span id="pgOutLabel">运行输出</span><span class="out-status" id="pgStatus"></span></div>
            <pre class="out-body" id="pgOut"></pre>
            <pre class="out-error" id="pgErr"></pre>
            <pre class="out-hint" id="pgHint"></pre>
            <div class="out-preview" id="pgPreview" hidden style="flex:1"><iframe sandbox="allow-scripts allow-forms allow-modals allow-popups" title="实时预览" style="height:420px"></iframe></div>
            <div class="pg-empty" id="pgEmpty">// 点击「运行」按钮（或按 Ctrl + Enter），结果会显示在这里。<br>// 运行环境：${engineLabel} · 超时 ${timeoutSec} 秒自动停止 · 报错会提示行号与修改建议</div>
          </div>
        </div>
        <div class="pg-tip">上机指南：修改左侧代码 → 需要时在「标准输入」里填写数据 → 点击运行 → 观察右侧输出。写错了没关系，报错信息会告诉你问题出在哪一行。</div>
      </div>`;

    const textarea = $('#pgEditor');
    const stdinEl = $('#pgStdin');
    const stdinWrap = $('#pgStdinWrap');
    const stdinTip = $('#pgStdinTip');
    const outEl = $('#pgOut');
    const errEl = $('#pgErr');
    const hintEl = $('#pgHint');
    const statusEl = $('#pgStatus');
    const previewEl = $('#pgPreview');
    const emptyEl = $('#pgEmpty');
    const iframe = $('#pgPreview iframe');
    const saveFlag = $('#pgSaveFlag');
    const runBtn = $('#pgRun');
    const runHTML = runBtn.innerHTML;
    let running = false;
    let currentJob = null;
    let editor = null;
    let saveTimer = null;
    const setSaveState = (state) => {
      if (!saveFlag) return;
      if (state === 'hidden') { saveFlag.classList.remove('show', 'saving', 'fail'); return; }
      saveFlag.classList.add('show');
      saveFlag.classList.toggle('saving', state === 'saving');
      saveFlag.classList.toggle('fail', state === 'fail');
      saveFlag.textContent = state === 'saving' ? '保存中…' : state === 'fail' ? '⚠ 保存失败' : '✓ 已自动保存';
    };

    const tplOf = (l) => PG_TEMPLATES[l];
    const clearOutput = () => {
      outEl.textContent = '';
      errEl.textContent = '';
      hintEl.textContent = '';
      statusEl.textContent = '';
      statusEl.className = 'out-status';
      previewEl.hidden = true;
      outEl.hidden = false;
      emptyEl.hidden = false;
      if (iframe) iframe.srcdoc = '';
      if (editor) editor.clearError();
    };
    const persist = () => {
      const cur = store.pgLang;
      const t = tplOf(cur);
      const code = editor.getValue();
      if (code === t.code) delete store.pgCode[cur];
      else store.pgCode[cur] = code;
      const sin = stdinEl.value;
      if (sin === '') delete store.pgStdin[cur];
      else store.pgStdin[cur] = sin;
      const modified = code !== t.code || sin !== '';
      setSaveState('saving');
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        pushHistory('pg:' + cur, code);
        const ok = save();
        setSaveState(modified ? (ok ? 'ok' : 'fail') : 'hidden');
      }, 380);
    };
    const setRunning = (on) => {
      running = on;
      runBtn.innerHTML = on ? '■ 停止' : runHTML;
      runBtn.classList.toggle('stopping', on);
    };

    const doRun = async () => {
      if (running) { if (currentJob) currentJob.cancel(); return; }
      const code = editor.getValue();
      const curLang = store.pgLang;
      const runLang = curLang === 'dsa' ? 'python' : curLang;
      const timeoutSec = Math.round(runTimeoutMs() / 1000);
      emptyEl.hidden = true;
      errEl.textContent = '';
      hintEl.textContent = '';
      if (editor) editor.clearError();
      if (runLang === 'html') {
        outEl.hidden = true;
        previewEl.hidden = false;
        statusEl.className = 'out-status ok';
        statusEl.textContent = '实时预览';
        iframe.srcdoc = '';
        setTimeout(() => { iframe.srcdoc = buildPreviewDoc(code); }, 30);
        cxTrack('code_run', { where: 'playground', lang: 'html', ok: 1 });
        return;
      }
      previewEl.hidden = true;
      outEl.hidden = false;
      outEl.textContent = '';
      const usePyodide = runLang === 'python' && store.pgPyMode === 'pyodide';
      const stdinVal = stdinEl.value;
      statusEl.className = 'out-status loading';
      statusEl.textContent = usePyodide
        ? '正在加载真实 Python（Pyodide，首次约 12MB，优先国内镜像、自动切换备用源）…最长等待 75 秒'
        : `运行中…（超过 ${timeoutSec} 秒自动停止）`;
      setRunning(true);
      try {
        let res;
        if (usePyodide) {
          currentJob = makeJob({ lang: 'python', code, stdin: stdinVal, runtime: 'pyodide' }, { timeout: PYODIDE_TIMEOUT });
          res = await currentJob.promise;
          currentJob = null;
          if (!res.stopped && (res.error === 'PYODIDE_LOAD_FAILED' || res.timeout)) {
            const why = res.timeout ? '真实 Python（Pyodide）加载或运行超时' : '真实 Python（Pyodide）加载失败';
            statusEl.className = 'out-status loading';
            statusEl.textContent = '已回退到极速教学引擎，正在重新运行…';
            currentJob = makeJob({ lang: 'python', code, stdin: stdinVal }, { timeout: runTimeoutMs() });
            res = await currentJob.promise;
            currentJob = null;
            res.hint = (res.hint ? res.hint + ' ' : '') + why + '，已自动改用极速教学引擎运行。';
            res.fallback = true;
          }
        } else {
          currentJob = makeJob({ lang: runLang, code, stdin: stdinVal }, { timeout: runTimeoutMs() });
          res = await currentJob.promise;
          currentJob = null;
        }
        outEl.textContent = res.output || '';
        errEl.textContent = errorDisplay(res);
        if (hintEl) {
          if (res.error) hintEl.innerHTML = (res.hint ? '💡 ' + esc(res.hint) + ' ' : '') + errDictLinkHTML(res.error);
          else hintEl.textContent = res.hint ? '💡 ' + res.hint : '';
          bindErrDictLinks(hintEl);
        }
        setLastRun({ where: '自由练习场 · ' + runLang, lang: runLang, code, stdin: stdinVal, res });
        if (res.error) {
          statusEl.className = 'out-status err';
          statusEl.textContent = res.timeout ? '已超时停止' : res.stopped ? '已停止运行' : '运行出错 · ' + res.ms + ' ms';
          editor.markError(res.line);
          cxTrack('code_run', { where: 'playground', lang: runLang, ok: 0 });
        } else {
          statusEl.className = 'out-status ok';
          const modeTag = res.pyodide ? '真实 Python' : (usePyodide && res.fallback ? '教学引擎' : (runLang === 'python' ? '教学引擎' : ''));
          statusEl.textContent = '运行成功' + (modeTag ? '（' + modeTag + '）' : '') + ' · ' + res.ms + ' ms';
          recordActivity('run');
          bumpStat('run');
          save();
          cxTrack('code_run', { where: 'playground', lang: runLang, ok: 1 });
        }
      } catch (e) {
        outEl.textContent = '';
        errEl.textContent = (e && e.message) || String(e);
        statusEl.className = 'out-status err';
        statusEl.textContent = '运行失败';
        cxTrack('code_run', { where: 'playground', lang: runLang, ok: 0 });
      } finally {
        currentJob = null;
        setRunning(false);
      }
    };

    editor = makeEditor(textarea, lang, doRun);
    bindFullscreenToggle($('#pgFs'), $('.pg-grid', app), () => editor);
    pushHistory('pg:' + lang, editor.getValue());
    runBtn.addEventListener('click', doRun);
    editor.onChange(() => { editor.clearError(); persist(); });
    stdinEl.addEventListener('input', persist);

    const updateEnvUI = () => {
      const cur = store.pgLang;
      const pyCap = cur === 'python' || cur === 'dsa';
      const sec = Math.round(runTimeoutMs() / 1000);
      const pyMode = pyCap && store.pgPyMode === 'pyodide';
      emptyEl.innerHTML = `// 点击「运行」按钮（或按 Ctrl + Enter），结果会显示在这里。<br>// 运行环境：${pyMode ? '真实 Python（Pyodide，需联网）' : '教学引擎'} · 超时 ${sec} 秒自动停止 · 报错会提示行号与修改建议`;
      const wrap = $('#pgPyModeWrap');
      if (wrap) wrap.hidden = !pyCap;
      const note = $('#pgModeNote');
      if (note) note.textContent = pyMode
        ? '首次运行需从国内镜像加载约 12MB 的 Pyodide（CPython WebAssembly），通常 10~25 秒；主源不可用时自动切换备用 CDN，最长等待 75 秒；之后复用同一个常驻 Worker，不再重复加载。失败或超时会自动回退教学引擎。'
        : '代码在独立 Web Worker 中运行，不会卡住页面；超时后自动停止，也可随时点「停止」。';
    };

    const timeoutSel = $('#pgTimeoutSel');
    if (timeoutSel) {
      timeoutSel.addEventListener('change', () => {
        const v = Number(timeoutSel.value);
        store.pgTimeout = (v === 5 || v === 8 || v === 10) ? v : 8;
        save();
        updateEnvUI();
        toast(`超时限制已设为 ${store.pgTimeout} 秒`);
      });
    }
    const pyModeSel = $('#pgPyModeSel');
    if (pyModeSel) {
      pyModeSel.addEventListener('change', () => {
        store.pgPyMode = pyModeSel.value === 'pyodide' ? 'pyodide' : 'lite';
        save();
        updateEnvUI();
        toast(store.pgPyMode === 'pyodide' ? '已切换为真实 Python（Pyodide），首次运行需联网加载' : '已切换回极速教学引擎（离线可用）');
      });
    }

    $('#pgDownload').addEventListener('click', () => {
      const t = tplOf(store.pgLang);
      const blob = new Blob([editor.getValue()], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = t.file;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('已开始下载 ' + t.file);
    });

    $('#pgCopy').addEventListener('click', () => {
      copyText(editor.getValue()).then(ok => toast(ok ? '已复制当前代码' : '复制失败，请手动选择代码复制'));
    });

    const pgFmt = $('#pgFmt');
    if (pgFmt) pgFmt.addEventListener('click', () => {
      const cur = store.pgLang;
      const old = editor.getValue();
      const next = formatCode(old, cur);
      if (next === old) { toast('缩进已经很整齐了'); return; }
      pushHistory('pg:' + cur, old);
      editor.setValue(next);
      const t = tplOf(cur);
      if (next === t.code) delete store.pgCode[cur]; else store.pgCode[cur] = next;
      pushHistory('pg:' + cur, next);
      const ok = save();
      setSaveState(ok ? 'ok' : 'fail');
      toast('✓ 已整理缩进（可用「🕘 历史」找回整理前的版本）');
    });
    const pgHist = $('#pgHistory');
    if (pgHist) pgHist.addEventListener('click', () => {
      const cur = store.pgLang;
      openHistoryModal('pg:' + cur, (code) => {
        editor.setValue(code);
        const t = tplOf(cur);
        if (code === t.code) delete store.pgCode[cur]; else store.pgCode[cur] = code;
        pushHistory('pg:' + cur, code);
        const ok = save();
        setSaveState(ok ? 'ok' : 'fail');
        toast('已恢复历史快照');
      });
    });

    $('#pgReset').addEventListener('click', () => {
      const cur = store.pgLang;
      const t = tplOf(cur);
      const modified = editor.getValue() !== t.code || stdinEl.value !== '';
      if (modified && !window.confirm('确定要恢复为示例代码吗？你修改的代码和标准输入会丢失。')) return;
      clearTimeout(saveTimer);
      editor.setValue(t.code);
      stdinEl.value = '';
      delete store.pgCode[cur];
      delete store.pgStdin[cur];
      save();
      setSaveState('hidden');
      clearOutput();
      toast('已恢复为示例代码');
    });

    $('#pgCapToggle').addEventListener('click', () => {
      const detail = $('#pgCapDetail');
      detail.hidden = !detail.hidden;
      const btn = $('#pgCapToggle');
      btn.textContent = detail.hidden ? '支持哪些语法？' : '收起语法说明';
      btn.setAttribute('aria-expanded', detail.hidden ? 'false' : 'true');
    });

    const loadLang = (newLang) => {
      if (!PG_TEMPLATES[newLang] || newLang === store.pgLang) return;
      clearTimeout(saveTimer);
      const prev = store.pgLang;
      // 先保存当前语言（立即落盘，切换语言不会丢代码）
      const prevTpl = tplOf(prev);
      const curCode = editor.getValue();
      if (curCode === prevTpl.code) delete store.pgCode[prev]; else store.pgCode[prev] = curCode;
      if (stdinEl.value === '') delete store.pgStdin[prev]; else store.pgStdin[prev] = stdinEl.value;
      store.pgLang = newLang;
      save();
      $$('.pg-lang', app).forEach(b => b.classList.toggle('active', b.dataset.lang === newLang));
      const t = tplOf(newLang);
      $('#pgFile').textContent = t.file;
      editor.setMode(MODE_MAP[newLang] || 'text/plain');
      editor.setValue(store.pgCode[newLang] !== undefined ? store.pgCode[newLang] : t.code);
      pushHistory('pg:' + newLang, editor.getValue());
      stdinEl.value = store.pgStdin[newLang] || '';
      stdinWrap.hidden = newLang === 'html';
      stdinTip.textContent = newLang === 'javascript'
        ? '每行一组输入，供 readLine() / input() 读取'
        : (newLang === 'python' || newLang === 'dsa')
          ? '每行一组输入，供 input() 读取'
          : '每行一组输入，供 scanf / cin / Scanner 读取';
      const has = store.pgCode[newLang] !== undefined || store.pgStdin[newLang] !== undefined;
      if (has) setSaveState('ok'); else setSaveState('hidden');
      clearOutput();
      updateEnvUI();
      editor.focus();
    };

    $$('.pg-lang', app).forEach(btn => {
      btn.addEventListener('click', () => loadLang(btn.dataset.lang));
    });
    app.dataset.editorReady = '1';
  }

  /* ---------------- 错题本与间隔复习 ---------------- */
  function dueText(id) {
    if (store.wrong[id] && Object.keys(store.wrong[id]).length) return '立即复习（有错题待订正）';
    const r = store.review[id];
    if (!r || !r.due) return '';
    const now = Date.now();
    if (r.due <= now) return '今天到期';
    const days = Math.ceil((r.due - now) / 86400000);
    return `${days} 天后复习`;
  }

  function renderReview() {
    let onlyWrong = false;
    let current = null; // 当前随机抽到的章节 id
    let answeredWrong = false;

    const appEl = app;
    const quizPool = () => {
      let ids = onlyWrong ? Object.keys(store.wrong).filter(id => store.wrong[id] && (store.wrong[id].quiz || store.wrong[id].ex)) : reviewDueIds();
      if (!ids.length && onlyWrong) ids = Object.keys(store.wrong).filter(id => store.wrong[id]);
      if (!ids.length) ids = reviewItemIds();
      if (!ids.length) ids = COURSES.flatMap(c => c.chapters.map(ch => ch.id));
      return ids.map(id => ({ id, info: findChapterById(id) })).filter(x => x.info);
    };

    let currentOrder = null;
    const shuffleOptions = (q) => {
      const order = q.options.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = order[i]; order[i] = order[j]; order[j] = t;
      }
      return order;
    };
    const pickRandom = () => {
      const pool = quizPool();
      if (!pool.length) { toast('暂无题目可抽'); return; }
      let pick = pool[Math.floor(Math.random() * pool.length)];
      if (pool.length > 1 && current && pick.id === current) pick = pool[(pool.indexOf(pick) + 1) % pool.length];
      current = pick.id;
      const info = findChapterById(current);
      currentOrder = info ? shuffleOptions(info.ch.quiz) : null;
      answeredWrong = false;
      drawQuiz();
    };

    const drawStats = () => {
      const el = $('#revStats');
      if (!el) return;
      const wrongN = Object.keys(store.wrong).length;
      const dueN = reviewDueIds().length;
      const scheduled = Object.keys(store.review).length;
      el.innerHTML = `
        <div class="rev-stat"><b>${wrongN}</b><span>错题本待订正</span></div>
        <div class="rev-stat"><b>${dueN}</b><span>今日待复习</span></div>
        <div class="rev-stat"><b>${store.fixed || 0}</b><span>已订正错题</span></div>
        <div class="rev-stat"><b>${scheduled}</b><span>已排期间隔复习</span></div>`;
    };

    const drawList = () => {
      const box = $('#revList');
      if (!box) return;
      let ids = reviewItemIds();
      if (onlyWrong) ids = ids.filter(id => store.wrong[id] && Object.keys(store.wrong[id]).length);
      // 待复习的排在前面
      ids.sort((a, b) => {
        const da = isReviewDue(a) ? 0 : 1, db = isReviewDue(b) ? 0 : 1;
        if (da !== db) return da - db;
        const wa = store.wrong[a] ? 1 : 0, wb = store.wrong[b] ? 1 : 0;
        return wb - wa;
      });
      if (!ids.length) {
        box.innerHTML = `<div class="rev-empty">${onlyWrong ? '错题本里暂时没有待订正的题目，继续保持！' : '还没有错题或复习计划。去课程里做小测和练习，答错或未通过会自动收进错题本，并按 1 / 3 / 7 / 15 / 30 天的间隔安排复习。'}</div>`;
        return;
      }
      box.innerHTML = ids.map(id => {
        const info = findChapterById(id);
        if (!info) return '';
        const w = store.wrong[id] || {};
        const r = store.review[id];
        const parts = [];
        if (w.quiz) parts.push(`<div class="rev-item-note bad">小测答错 ${w.quiz.count} 次 · 题目：${esc(truncate(info.ch.quiz.q, 60))}</div>`);
        if (w.ex) parts.push(`<div class="rev-item-note bad">练习未通过 ${w.ex.count} 次${EXERCISES[id] ? ' · ' + esc(EXERCISES[id].title) : ''}</div>`);
        if (!w.quiz && !w.ex && r) parts.push(`<div class="rev-item-note ok">已订正，按间隔复习计划巩固</div>`);
        const stageTxt = r ? `复习阶段 ${Math.min(r.stage || 0, REVIEW_STEPS.length)}/${REVIEW_STEPS.length}` : '';
        return `<div class="rev-item${isReviewDue(id) ? ' due' : ''}">
          <span class="course-badge" style="--c1:${info.course.color};--c2:${info.course.color2}">${info.course.badge}</span>
          <div class="rev-item-main">
            <div class="rev-item-title">${esc(info.course.name)} · 第 ${info.idx + 1} 节 ${esc(info.ch.title)}</div>
            ${parts.join('')}
            <div class="rev-item-meta"><span>${isReviewDue(id) ? '🔔 待复习' : '🕒 已排期'}：${esc(dueText(id))}</span>${stageTxt ? `<span>${stageTxt}</span>` : ''}${r && r.last ? `<span>上次复习：${new Date(r.last).toLocaleDateString('zh-CN')}</span>` : ''}</div>
          </div>
          <a class="btn btn-ghost btn-sm" href="#/learn/${info.course.id}/${info.idx}">去订正 →</a>
        </div>`;
      }).join('');
    };

    const drawQuiz = () => {
      const box = $('#revQuizBox');
      if (!box) return;
      if (!current) { box.innerHTML = `<div class="rev-quiz-empty">点击上方「🎲 随机抽题」开始：从错题或待复习章节里随机抽一道随堂小测，答对会自动按间隔安排下次复习，答错则立即重新计数。</div>`; return; }
      const info = findChapterById(current);
      if (!info) { current = null; drawQuiz(); return; }
      const q = info.ch.quiz;
      if (!currentOrder || currentOrder.length !== q.options.length) currentOrder = shuffleOptions(q);
      const solvedNow = !!store.quiz[current] && !(store.wrong[current] && store.wrong[current].quiz);
      const qm = masteryOf(current).quiz;
      box.innerHTML = `
        <div class="rev-quiz-head">
          <span class="chip brand">随机抽题</span>
          <span class="chip">${esc(info.course.name)} · 第 ${info.idx + 1} 节 ${esc(info.ch.title)}</span>
        </div>
        <div class="quiz-q">${q.q}</div>
        <div class="quiz-opts">
          ${currentOrder.map((orig, disp) => `<button type="button" class="quiz-opt" data-ropt="${orig}" data-disp="${disp}"><span class="opt-key">${'ABCD'[disp]}</span><span>${q.options[orig]}</span></button>`).join('')}
        </div>
        <div class="quiz-explain" id="revExplain"></div>
        <div class="rev-quiz-actions">
          <button type="button" class="btn btn-primary btn-sm" id="revNextQ">🎲 再抽一题</button>
          <a class="btn btn-ghost btn-sm" href="#/learn/${info.course.id}/${info.idx}">去本课复习完整内容 →</a>
        </div>`;
      drawStats();
      $$('.quiz-opt', box).forEach(btn => {
        btn.addEventListener('click', () => {
          const pick = Number(btn.dataset.ropt);
          const explain = $('#revExplain');
          if (pick === q.answer) {
            btn.classList.add('correct');
            $$('.quiz-opt', box).forEach(b => { b.disabled = true; });
            qm.reviewCorrect = (qm.reviewCorrect || 0) + 1;
            qm.lastCorrect = true;
            qm.reviewLastCorrect = true;
            const hadWrong = !!(store.wrong[current] && store.wrong[current].quiz);
            if (hadWrong) clearWrong(current, 'quiz');
            scheduleReview(current, false);
            if (!store.quiz[current]) { store.quiz[current] = true; recordActivity('quiz'); }
            bumpStat('quiz', true);
            save();
            const r = store.review[current];
            const days = r ? Math.max(1, Math.round((r.due - Date.now()) / 86400000)) : 1;
            const upgradeTxt = qm.firstCorrect ? '' : ' 这次复习答对，已升级为「已掌握」；';
            explain.className = 'quiz-explain show';
            explain.innerHTML = `<strong>✓ 回答正确！</strong> ${q.explain} <span class="review-scheduled">${upgradeTxt}已安排 ${days} 天后再次复习 ✓</span>`;
            drawStats(); drawList();
            toast('✓ 回答正确，已安排间隔复习');
          } else {
            btn.classList.add('wrong');
            btn.disabled = true;
            qm.reviewWrong = (qm.reviewWrong || 0) + 1;
            qm.lastCorrect = false;
            addWrong(current, 'quiz');
            bumpStat('quiz', false);
            save();
            const mis = (q.misconceptions && (q.misconceptions[pick] || q.misconceptions[String(pick)])) ||
              ('“' + q.options[pick] + '”不符合题意。');
            explain.className = 'quiz-explain show bad';
            explain.innerHTML = `<strong>✗ 你选了「${esc(q.options[pick])}」</strong><div class="mis-title">诊断：这个选项可能带来的误解</div><div class="mis-body">${esc(mis)}</div><div class="quiz-mis-tip">已重新记入错题本，下次复习会立即出现。</div>`;
            drawStats(); drawList();
          }
        });
      });
      const nextBtn = $('#revNextQ', box);
      if (nextBtn) nextBtn.addEventListener('click', pickRandom);
    };

    appEl.innerHTML = `
      <div class="review-wrap fade-in">
        <div class="review-head">
          <div>
            <h1>错题本与间隔复习</h1>
            <p>答错的小测和未通过的练习会自动收进错题本；订正后按 1 / 3 / 7 / 15 / 30 天的节奏安排复习。随机抽题会打乱选项顺序，避免记住位置；答错时会给出对应选项的误解诊断。</p>
          </div>
          <div class="review-actions">
            <button type="button" class="btn btn-primary" id="revRandom">🎲 随机抽题</button>
            <button type="button" class="btn btn-ghost" id="revOnlyWrong">只做错题</button>
            <a class="btn btn-ghost" href="#/">返回首页</a>
          </div>
        </div>
        <div class="rev-stats" id="revStats"></div>
        <div class="rev-grid">
          <section class="rev-panel">
            <h2>错题列表 <small id="revListTip">（点击右侧「去订正」回到原课程重做）</small></h2>
            <div class="rev-list" id="revList"></div>
          </section>
          <section class="rev-panel">
            <h2>随机抽题 / 错题回顾</h2>
            <div class="rev-quiz" id="revQuizBox"></div>
          </section>
        </div>
      </div>`;

    drawStats(); drawList(); drawQuiz();
    $('#revRandom').addEventListener('click', pickRandom);
    $('#revOnlyWrong').addEventListener('click', () => {
      onlyWrong = !onlyWrong;
      const btn = $('#revOnlyWrong');
      btn.classList.toggle('active-filter', onlyWrong);
      btn.textContent = onlyWrong ? '✓ 只做错题（已开启）' : '只做错题';
      const tip = $('#revListTip');
      if (tip) tip.textContent = onlyWrong ? '（当前只显示错题本中待订正的条目）' : '（点击右侧「去订正」回到原课程重做）';
      drawList();
    });
  }

  /* ---------------- 搜索 ---------------- */
  const DIFF_MAP = { python: '入门', c: '入门', cpp: '进阶', java: '进阶', javascript: '入门', html: '入门', dsa: '进阶' };
  const SEARCH_INDEX = [];
  COURSES.forEach((course, ci) => {
    course.chapters.forEach((ch, idx) => {
      const parts = [course.name, ch.title];
      ch.blocks.forEach(b => {
        if (b.t === 'p') parts.push(b.h);
        else if (b.t === 'h') parts.push(b.v);
        else if (b.t === 'list') parts.push(b.items.join(' '));
        else if (b.t === 'tip') parts.push((b.title || '') + ' ' + b.h);
        else if (b.t === 'table') parts.push(b.head.join(' ') + ' ' + b.rows.map(r => r.join(' ')).join(' '));
        else if (b.t === 'code') parts.push((b.title || '') + ' ' + b.code);
      });
      if (ch.quiz) parts.push(ch.quiz.q + ' ' + ch.quiz.options.join(' '));
      if (EXERCISES[ch.id]) parts.push(EXERCISES[ch.id].title + ' ' + EXERCISES[ch.id].prompt);
      const plain = parts.join(' · ').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
      const topics = new Set(course.tags || []);
      TOPIC_RULES.forEach(([name, re]) => {
        if (re.test(ch.title) || re.test(plain) || re.test(course.name)) topics.add(name);
      });
      const diff = course.difficulty || DIFF_MAP[course.id] || (/零基础|入门|基础/.test(course.level || '') ? '入门' : '进阶');
      SEARCH_INDEX.push({ course, ci, idx, ch, plain, plainLower: plain.toLowerCase(), titleLower: ch.title.toLowerCase(), diff, topics: Array.from(topics) });
    });
  });

  let searchItems = [];
  let searchSel = 0;
  let searchFilter = 'all';
  let searchDiff = 'all';
  let searchTopic = 'all';
  let searchPrevFocus = null;

  /* 中英同义词组 + 拼音映射 + 输入纠错，降低搜索时的“词不达意” */
  const SEARCH_SYNONYMS = [
    ['循环', 'for', 'while', 'loop', '遍历', '重复'],
    ['函数', 'function', 'def', '方法', 'method'],
    ['变量', 'variable', '赋值', '类型'],
    ['数组', 'array', '列表', 'list', 'vector'],
    ['字典', 'dict', 'dictionary', 'map', 'hashmap', '键值'],
    ['字符串', 'string', 'str', '文本'],
    ['条件', '判断', 'if', 'else', '分支', 'switch'],
    ['指针', 'pointer', '地址', '引用', 'reference'],
    ['类', '对象', 'class', 'object', '面向对象'],
    ['继承', '多态', 'inheritance', 'extends', 'override'],
    ['结构体', 'struct', 'typedef'],
    ['异常', 'exception', 'error', 'try', 'catch', '报错'],
    ['文件', 'file', '读写', 'open'],
    ['排序', 'sort', '冒泡', '选择排序', '插入排序'],
    ['查找', 'search', '二分', 'binary'],
    ['递归', 'recursion', 'factorial', '阶乘', '栈帧'],
    ['输入', 'input', 'scanf', 'cin', 'scanner'],
    ['输出', 'output', 'print', 'printf', 'cout', 'println'],
    ['内存', 'memory', 'malloc', '动态内存', 'free'],
    ['链表', 'linked', 'node', '结点'],
    ['栈', 'stack', '后进先出'],
    ['队列', 'queue', '先进先出'],
    ['前端', 'html', 'css', 'dom', '网页', '浏览器'],
    ['事件', 'event', '点击', 'click', '表单'],
    ['异步', 'async', 'await', 'promise', 'fetch', '接口'],
    ['本地存储', 'localstorage', 'storage', '保存'],
    ['弹性布局', 'flex', '布局', '盒子'],
    ['动画', 'animation', 'transition', '过渡', '响应式'],
    ['算法', 'algorithm', '复杂度', '复杂度'],
    ['类', 'class', '构造', '对象']
  ];
  const PINYIN_MAP = {
    xunhuan: '循环', hanshu: '函数', shuzu: '数组', zidian: '字典', liebiao: '列表', zhizhen: '指针',
    jicheng: '继承', yichang: '异常', paixu: '排序', chazhao: '查找', digui: '递归', bianliang: '变量',
    zifuchuan: '字符串', tiaojian: '条件', shuchu: '输出', shuru: '输入', wenjian: '文件', duixiang: '对象',
    jiegou: '结构体', jiegouti: '结构体', lianbiao: '链表', duilie: '队列', erfen: '二分', suanfa: '算法',
    qianduan: '前端', shijian: '事件', yibu: '异步', donghua: '动画', xiangying: '响应式',
    liangshi: '弹性布局', huoqu: '获取', baocun: '保存', sousuo: '搜索', neicun: '内存', dongtai: '动态',
    leibie: '类', leijicheng: '继承', duotai: '多态', shuzu2: '数组', biaodashi: '表达式', yunsuan: '运算符',
    // 常见声母缩写
    xh: '循环', hs: '函数', sz: '数组', zd: '字典', lb: '列表', zz: '指针', jc: '继承', yc: '异常',
    px: '排序', cz: '查找', dg: '递归', bl: '变量', zf: '字符串', tj: '条件', sr: '输入', sc: '输出', wj: '文件'
  };
  const SEARCH_ALIAS_MAP = new Map();
  SEARCH_SYNONYMS.forEach(group => group.forEach(alias => {
    const k = alias.toLowerCase();
    if (!SEARCH_ALIAS_MAP.has(k)) SEARCH_ALIAS_MAP.set(k, []);
    group.forEach(a => { if (!SEARCH_ALIAS_MAP.get(k).includes(a.toLowerCase())) SEARCH_ALIAS_MAP.get(k).push(a.toLowerCase()); });
  }));
  const SEARCH_VOCAB = new Set();
  SEARCH_INDEX.forEach(item => {
    const re = /[a-z]{3,}/g; let m;
    while ((m = re.exec(item.plainLower))) if (m[0].length >= 3 && m[0].length <= 18) SEARCH_VOCAB.add(m[0]);
  });
  Object.keys(PINYIN_MAP).forEach(k => SEARCH_VOCAB.add(k));
  function levenshtein(a, b) {
    a = String(a); b = String(b);
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    if (Math.abs(a.length - b.length) > 2) return 3;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }
  function correctSearchToken(tok) {
    const maxD = tok.length >= 7 ? 2 : 1;
    let best = null, bestD = 99;
    SEARCH_VOCAB.forEach(w => {
      if (Math.abs(w.length - tok.length) > maxD) return;
      const d = levenshtein(tok, w);
      if (d > 0 && d <= maxD && (d < bestD || (d === bestD && w.length < (best ? best.length : 99)))) { best = w; bestD = d; }
    });
    return best;
  }
  function analyzeSearch(raw) {
    const q = String(raw || '').trim().toLowerCase();
    if (!q) return { query: '', groups: [], notice: '', hasFuzzy: false };
    let notice = '', hasFuzzy = false;
    const groups = [];
    const combined = q.replace(/\s+/g, '');
    if (PINYIN_MAP[combined]) {
      const term = PINYIN_MAP[combined];
      const syn = SEARCH_ALIAS_MAP.get(term) || [term];
      groups.push({ original: q, label: term, terms: Array.from(new Set([term, ...syn])) });
      notice = `已按拼音匹配：${q} → ${term}`;
      hasFuzzy = true;
      return { query: q, groups, notice, hasFuzzy };
    }
    q.split(/\s+/).filter(Boolean).forEach(tok => {
      let term = tok;
      let fuzzy = false;
      if (PINYIN_MAP[tok]) { term = PINYIN_MAP[tok]; notice = `已按拼音匹配：${tok} → ${term}`; fuzzy = true; }
      else if (/^[a-z]+$/.test(tok) && !SEARCH_ALIAS_MAP.has(tok) && !SEARCH_VOCAB.has(tok)) {
        const corr = correctSearchToken(tok);
        if (corr) { term = corr; notice = `已自动纠正输入：${tok} → ${corr}`; fuzzy = true; }
      }
      const syn = SEARCH_ALIAS_MAP.get(tok) || SEARCH_ALIAS_MAP.get(term) || [term];
      const terms = Array.from(new Set([tok, term, ...syn].map(s => String(s).toLowerCase())));
      if (fuzzy) hasFuzzy = true;
      groups.push({ original: tok, label: term, terms });
    });
    return { query: q, groups, notice, hasFuzzy };
  }
  function itemMatchesGroups(item, groups) {
    return groups.every(g => g.terms.some(t => item.titleLower.includes(t) || item.plainLower.includes(t)));
  }
  function groupMatchedTerms(item, groups) {
    const set = new Set();
    groups.forEach(g => g.terms.forEach(t => { if (item.titleLower.includes(t) || item.plainLower.includes(t)) set.add(t); }));
    return Array.from(set).sort((a, b) => b.length - a.length);
  }
  function scoreItem(item, query, groups) {
    let score = 0;
    if (item.titleLower === query) score += 1000;
    else if (item.titleLower.startsWith(query)) score += 600;
    else if (item.titleLower.includes(query)) score += 400;
    let titleHits = 0, contentHits = 0;
    groups.forEach(g => {
      let hitTitle = false, hitContent = false;
      // 原始搜索词（或拼音/纠错后的中文词）直接命中标题时优先级更高，同义词次之
      const exactTitle = g.label && g.label.length >= 2 && item.titleLower.includes(g.label);
      g.terms.forEach(t => {
        if (item.titleLower.includes(t)) hitTitle = true;
        if (item.plainLower.includes(t)) hitContent = true;
      });
      if (exactTitle) score += 220;
      if (hitTitle) { titleHits++; score += 130; }
      if (hitContent) {
        contentHits++;
        const t = g.terms.find(x => item.plainLower.includes(x)) || g.terms[0];
        score += 60 + Math.min(40, (item.plainLower.split(t).length - 1) * 4);
      }
    });
    if (contentHits === groups.length) score += 50;
    return score;
  }

  function escapeReg(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function hlTokens(text, tokens) {
    const raw = String(text || '');
    if (!tokens.length) return esc(raw);
    const lower = raw.toLowerCase();
    const ranges = [];
    tokens.forEach(t => {
      const re = new RegExp(escapeReg(t), 'g');
      let m;
      while ((m = re.exec(lower))) {
        ranges.push([m.index, m.index + t.length]);
        if (m.index === re.lastIndex) re.lastIndex++;
      }
    });
    if (!ranges.length) return esc(raw);
    ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let out = '', pos = 0;
    for (const [s, e] of ranges) {
      if (s < pos) continue;
      out += esc(raw.slice(pos, s)) + '<mark>' + esc(raw.slice(s, e)) + '</mark>';
      pos = e;
    }
    out += esc(raw.slice(pos));
    return out;
  }

  function makeSnippet(item, tokens) {
    const plain = item.plain;
    const lower = item.plainLower;
    let first = -1;
    tokens.forEach(t => {
      const i = lower.indexOf(t);
      if (i >= 0 && (first < 0 || i < first)) first = i;
    });
    if (first < 0) return plain.slice(0, 96) + (plain.length > 96 ? '…' : '');
    const start = Math.max(0, first - 32);
    const end = Math.min(plain.length, first + 80);
    return (start > 0 ? '…' : '') + plain.slice(start, end) + (end < plain.length ? '…' : '');
  }

  function renderSearchFilters() {
    const box = $('#searchFilters');
    if (!box) return;
    box.innerHTML = `<button type="button" class="search-filter${searchFilter === 'all' ? ' active' : ''}" data-course="all">全部语言</button>` +
      COURSES.map(c => `<button type="button" class="search-filter${searchFilter === c.id ? ' active' : ''}" data-course="${c.id}">${c.name}</button>`).join('');
    $$('.search-filter', box).forEach(btn => {
      btn.addEventListener('click', () => {
        searchFilter = btn.dataset.course;
        renderSearchFilters();
        renderSearch($('#searchInput').value);
      });
    });
    const meta = $('#searchMetaFilters');
    if (meta) {
      meta.innerHTML = `<div class="search-meta-row"><span class="search-meta-label">难度</span>${DIFFICULTY_OPTIONS.map(d => `<button type="button" class="search-filter${searchDiff === d ? ' active' : ''}" data-diff="${d}">${d === 'all' ? '全部' : d}</button>`).join('')}</div>
        <div class="search-meta-row"><span class="search-meta-label">主题</span>${TOPIC_OPTIONS.map(t => `<button type="button" class="search-filter${searchTopic === t ? ' active' : ''}" data-topic="${t}">${t === 'all' ? '全部' : t}</button>`).join('')}</div>`;
      $$('[data-diff]', meta).forEach(btn => {
        btn.addEventListener('click', () => {
          searchDiff = btn.dataset.diff;
          renderSearchFilters();
          renderSearch($('#searchInput').value);
        });
      });
      $$('[data-topic]', meta).forEach(btn => {
        btn.addEventListener('click', () => {
          searchTopic = btn.dataset.topic;
          renderSearchFilters();
          renderSearch($('#searchInput').value);
        });
      });
    }
  }

  function renderSearch(q) {
    const box = $('#searchResults');
    const info = analyzeSearch(q);
    const query = info.query;
    const groups = info.groups;
    if (!query) {
      searchItems = [];
      box.innerHTML = `<div class="search-hint">支持中英文混合、同义词与拼音搜索：搜“循环”或“for”、搜“xunhuan”“hanshu”都能找到对应内容。
        <div class="search-chips">
          ${['循环', 'for', '函数', '数组', 'xunhuan', 'Flex', '字典', 'zhizhen'].map(k => `<button type="button" class="search-chip" data-q="${k}">${k}</button>`).join('')}
        </div>
      </div>`;
      $$('.search-chip', box).forEach(ch => ch.addEventListener('click', () => {
        const inp = $('#searchInput');
        inp.value = ch.dataset.q;
        renderSearch(ch.dataset.q);
        inp.focus();
      }));
      return;
    }
    const found = SEARCH_INDEX.filter(item => {
      if (searchFilter !== 'all' && item.course.id !== searchFilter) return false;
      if (searchDiff !== 'all' && item.diff !== searchDiff) return false;
      if (searchTopic !== 'all' && !item.topics.includes(searchTopic)) return false;
      return itemMatchesGroups(item, groups);
    });
    found.forEach(item => { item._score = scoreItem(item, query, groups); });
    found.sort((a, b) => (b._score - a._score) || (a.ci - b.ci) || (a.idx - b.idx));
    searchItems = found.slice(0, 20);
    searchSel = 0;
    if (!searchItems.length) {
      const activeFilters = [];
      if (searchFilter !== 'all') activeFilters.push('语言');
      if (searchDiff !== 'all') activeFilters.push('难度');
      if (searchTopic !== 'all') activeFilters.push('主题');
      // 找几个相近词作为“你是不是要找”
      const opts = [];
      const lastTok = query.split(/\s+/).pop();
      if (/^[a-z]+$/.test(lastTok) && !SEARCH_ALIAS_MAP.has(lastTok)) {
        SEARCH_VOCAB.forEach(w => { if (Math.abs(w.length - lastTok.length) <= 2 && levenshtein(lastTok, w) <= 2) opts.push(w); });
      }
      const uniq = Array.from(new Set(opts)).slice(0, 5);
      box.innerHTML = `<div class="search-empty">${activeFilters.length ? `在当前${activeFilters.join(' / ')}筛选下，` : ''}没有找到与“${esc(q)}”相关的内容，换个关键词${activeFilters.length ? '，或者放开筛选条件' : '或试试其他筛选'}。${uniq.length ? `<div class="search-suggest">你是不是要找：${uniq.map(w => `<button type="button" class="search-chip" data-q="${esc(w)}">${esc(w)}</button>`).join('')}</div>` : ''}</div>`;
      $$('.search-chip', box).forEach(ch => ch.addEventListener('click', () => {
        const inp = $('#searchInput');
        inp.value = ch.dataset.q;
        renderSearch(ch.dataset.q);
        inp.focus();
      }));
      return;
    }
    const noticeHTML = info.notice ? `<div class="search-notice" id="searchNotice">✨ ${esc(info.notice)}</div>` : '';
    box.innerHTML = noticeHTML + searchItems.map((item, i) => {
      const topicTxt = item.topics.filter(t => TOPIC_OPTIONS.includes(t) && t !== 'all').slice(0, 3).join(' · ');
      const terms = groupMatchedTerms(item, groups);
      let reasonTxt = '正文匹配';
      if (item.titleLower === query) reasonTxt = '标题完全匹配';
      else if (item.titleLower.includes(query)) reasonTxt = '标题匹配';
      else if (info.hasFuzzy) reasonTxt = /[\u4e00-\u9fa5]/.test(info.notice && info.notice.split('→')[1] || '') ? '拼音 / 纠错匹配' : '同义词 / 纠错匹配';
      else if (groups.some(g => g.terms.length > 1 && g.terms.some(t => t !== query && (item.titleLower.includes(t) || item.plainLower.includes(t))))) reasonTxt = '同义词匹配';
      if (item.titleLower.includes(query)) reasonTxt = '标题匹配';
      const hlTerms = terms.length ? terms : groups.flatMap(g => g.terms);
      return `
      <button type="button" class="search-item${i === 0 ? ' sel' : ''}" data-i="${i}">
        <span class="course-badge" style="--c1:${item.course.color};--c2:${item.course.color2}">${item.course.badge}</span>
        <span class="search-item-txt">
          <div class="search-item-title">${hlTokens(item.ch.title, hlTerms)}</div>
          <div class="search-item-sub">${item.course.name} · 第 ${item.idx + 1} 节 · 约 ${item.ch.minutes} 分钟 · <span class="match-reason">${reasonTxt}</span> · <span class="sdiff">${item.diff}</span>${topicTxt ? ' · ' + topicTxt : ''}</div>
          <div class="search-item-snippet">${hlTokens(makeSnippet(item, hlTerms), hlTerms)}</div>
        </span>
        <span class="search-item-arrow">↵</span>
      </button>`;
    }).join('');
    $$('.search-item', box).forEach(el => {
      el.addEventListener('click', () => pickSearch(Number(el.dataset.i)));
      el.addEventListener('mousemove', () => {
        if (searchSel !== Number(el.dataset.i)) {
          searchSel = Number(el.dataset.i);
          $$('.search-item', box).forEach(x => x.classList.toggle('sel', x === el));
        }
      });
    });
  }

  function pickSearch(i) {
    const item = searchItems[i];
    if (!item) return;
    closeSearch();
    go(`#/learn/${item.course.id}/${item.idx}`);
  }

  function openSearch() {
    const modal = $('#searchModal');
    modal.hidden = false;
    const inp = $('#searchInput');
    inp.value = '';
    renderSearchFilters();
    renderSearch('');
    setTimeout(() => inp.focus(), 30);
  }
  function closeSearch() {
    const modal = $('#searchModal');
    if (modal.hidden) return;
    modal.hidden = true;
    const back = $('#searchBtn');
    if (back && back.focus) { try { back.focus(); } catch (e) { /* ignore */ } }
  }

  function bindGlobal() {
    // 主题
    $('#themeBtn').addEventListener('click', () => {
      applyTheme(store.theme === 'dark' ? 'light' : 'dark');
    });
    // 反馈与通用弹窗
    const fbBtn = $('#feedbackBtn');
    if (fbBtn) fbBtn.addEventListener('click', openFeedback);
    $$('[data-close]').forEach(btn => btn.addEventListener('click', () => closeModalById(btn.dataset.close)));
    $$('.modal-mask').forEach(mask => mask.addEventListener('mousedown', (e) => { if (e.target === mask) mask.hidden = true; }));
    const fbRefresh = $('#feedbackRefresh');
    if (fbRefresh) fbRefresh.addEventListener('click', () => { refreshFeedbackDiag(); toast('已刷新最近一次运行的代码与报错'); });
    const fbCopy = $('#feedbackCopy');
    if (fbCopy) fbCopy.addEventListener('click', () => {
      const desc = ($('#feedbackDesc') && $('#feedbackDesc').value || '').trim();
      const diag = ($('#feedbackDiag') && $('#feedbackDiag').value || '').trim();
      const text = (desc ? desc + '\n\n' : '') + diag;
      cxTrack('feedback_copy');
      copyText(text).then(ok => toast(ok ? '✓ 已复制反馈内容，可直接粘贴发送' : '复制失败，请手动全选文本框复制'));
    });
    const fbDownload = $('#feedbackDownload');
    if (fbDownload) fbDownload.addEventListener('click', () => {
      const desc = ($('#feedbackDesc') && $('#feedbackDesc').value || '').trim();
      const diag = ($('#feedbackDiag') && $('#feedbackDiag').value || '').trim();
      const d = new Date();
      const name = `码上学-反馈-${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}.txt`;
      downloadBlob(name, (desc ? desc + '\n\n' : '') + diag, 'text/plain;charset=utf-8');
      cxTrack('feedback_download');
      toast('已下载反馈文件 ' + name);
    });
    const fbIssue = $('#feedbackIssue');
    if (fbIssue) fbIssue.addEventListener('click', () => {
      const desc = ($('#feedbackDesc') && $('#feedbackDesc').value || '').trim();
      const diag = ($('#feedbackDiag') && $('#feedbackDiag').value || '').trim();
      const body = (desc ? desc + '\n\n' : '') + diag;
      const title = '问题反馈：' + (desc ? desc.split('\n')[0].slice(0, 40) : '请简单描述你遇到的问题');
      const newIssue = 'https://github.com/' + GITHUB_REPO + '/issues/new';
      const url = newIssue + '?title=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body);
      cxTrack('feedback_issue');
      if (url.length > 7000) {
        copyText(body).then(ok => toast(ok ? '反馈内容较长，已复制，请在新打开的页面粘贴到正文' : '反馈内容较长，请先手动复制文本框内容'));
        window.open(newIssue, '_blank', 'noopener');
        return;
      }
      window.open(url, '_blank', 'noopener');
      toast('已在新标签页打开 GitHub Issue 表单，确认内容后点 Submit 即可');
    });
    const posterDl = $('#posterDownload');
    if (posterDl) posterDl.addEventListener('click', downloadPoster);
    const posterSh = $('#posterShare');
    if (posterSh) posterSh.addEventListener('click', () => {
      cxTrack('poster_share');
      copyText(posterShareText || ('我在「码上学 CodeLab」学编程，一起来学：' + siteShareBase())).then(ok => toast(ok ? '✓ 已复制分享文案，可以发给好友了' : '复制失败，请手动复制海报或文本'));
    });
    // 点击任何 GitHub 链接（开源仓库 / 提交 Issue）时记一次外链点击，不区分具体链接内容
    document.addEventListener('click', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[href*="github.com/"]') : null;
      if (a) cxTrack('github_click', { view: currentView });
    }, true);
    // 搜索
    $('#searchBtn').addEventListener('click', openSearch);
    $('#searchModal').addEventListener('mousedown', (e) => {
      if (e.target === $('#searchModal')) closeSearch();
    });
    // 焦点锁定在搜索弹窗内
    $('#searchModal').addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const panel = $('.search-panel', $('#searchModal'));
      const focusables = $$('button:not([disabled]), input, [href]', panel).filter(el => el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    $('#searchInput').addEventListener('input', (e) => renderSearch(e.target.value));
    $('#searchInput').addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { closeSearch(); return; }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!searchItems.length) return;
        searchSel = (searchSel + 1) % searchItems.length;
        $$('.search-item').forEach(x => x.classList.toggle('sel', Number(x.dataset.i) === searchSel));
        const el = $(`.search-item[data-i="${searchSel}"]`);
        if (el) el.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!searchItems.length) return;
        searchSel = (searchSel - 1 + searchItems.length) % searchItems.length;
        $$('.search-item').forEach(x => x.classList.toggle('sel', Number(x.dataset.i) === searchSel));
        const el = $(`.search-item[data-i="${searchSel}"]`);
        if (el) el.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        pickSearch(searchSel);
      }
    });
    document.addEventListener('keydown', (e) => {
      const modalOpen = !$('#searchModal').hidden;
      if (e.key === 'Escape') {
        if (modalOpen) { closeSearch(); return; }
        const openModal = ['feedbackModal', 'historyModal', 'posterModal'].find(id => { const m = document.getElementById(id); return m && !m.hidden; });
        if (openModal) { closeModalById(openModal); return; }
        if (exitAnyFullscreen()) return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (modalOpen) closeSearch(); else openSearch();
        return;
      }
      if (e.key === '/' && !modalOpen) {
        const t = e.target;
        const tag = t && t.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || (t && t.closest && t.closest('.CodeMirror'))) return;
        e.preventDefault();
        openSearch();
      }
    });

    // 导航
    const navGo = (key) => {
      if (key === 'home') go('#/');
      else if (key === 'playground') go('#/playground');
      else if (key === 'courses') navToSection('courses');
      else if (key === 'roadmap') navToSection('roadmap');
      else if (key === 'review') go('#/review');
      else if (key === 'errors') go('#/errors');
      else if (key === 'compare') go('#/compare');
      else if (key === 'stats') go('#/stats');
    };
    $$('[data-nav]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        $('#mobileMenu').hidden = true;
        navGo(el.dataset.nav);
      });
    });
    $('#navLogo').addEventListener('click', (e) => { e.preventDefault(); go('#/'); });
    $('#menuBtn').addEventListener('click', () => {
      const m = $('#mobileMenu');
      m.hidden = !m.hidden;
    });
  }

  function navToSection(id) {
    if (currentView !== 'home') {
      location.hash = '#/';
      setTimeout(() => scrollToSection(id), 90);
    } else {
      scrollToSection(id);
    }
  }
  function scrollToSection(id) {
    const el = document.getElementById(id);
    if (el) {
      const y = el.getBoundingClientRect().top + window.pageYOffset - 74;
      window.scrollTo({ top: y, behavior: REDUCED_MOTION ? 'auto' : 'smooth' });
    }
  }
  function setActiveNav(key) {
    $$('[data-nav]').forEach(el => el.classList.toggle('active', el.dataset.nav === key));
  }

  /* ---------------- 报错词典页 ---------------- */
  function renderErrorDict() {
    const initial = pendingErrorQuery || '';
    pendingErrorQuery = '';
    app.innerHTML = `
      <div class="tools-wrap fade-in">
        <div class="tools-head">
          <div>
            <span class="section-kicker">Error Dictionary</span>
            <h1>📖 常见报错词典</h1>
            <p>新手最怕满屏红字。把报错信息粘贴进来，或按语言 / 关键词查找：每条都告诉你「为什么错」和「怎么改」。</p>
          </div>
          <div class="tools-head-actions">
            <button type="button" class="btn btn-ghost btn-sm" id="errGoFeedback">💬 反馈没收录的报错</button>
            <a class="btn btn-ghost btn-sm" href="#/">← 返回首页</a>
          </div>
        </div>
        <div class="err-search-box">
          <input id="errSearch" type="search" placeholder="输入或粘贴报错信息，例如：IndentationError、expected ';'、空指针、下标越界…" spellcheck="false" autocomplete="off">
          <div class="err-chips" id="errChips">${['全部', 'Python', 'C', 'C++', 'Java', 'JavaScript', 'HTML / CSS', '通用'].map(x => `<button type="button" class="search-chip${x === '全部' ? ' active' : ''}" data-lang="${x}">${x}</button>`).join('')}</div>
        </div>
        <div class="err-matched" id="errMatched" hidden></div>
        <div class="err-list" id="errList"></div>
      </div>`;
    const input = $('#errSearch');
    const list = $('#errList');
    const matchedBox = $('#errMatched');
    let langFilter = '全部';
    const draw = (raw) => {
      const q = String(raw || '').trim();
      const ql = q.toLowerCase();
      const auto = q ? matchErrorDict(q) : null;
      if (auto) {
        matchedBox.hidden = false;
        matchedBox.innerHTML = `<b>🎯 根据你的报错，最可能是：</b><a href="#err-${ERROR_DICT.indexOf(auto)}">${esc(auto.name)}</a><span>${esc(auto.cause)}</span>`;
      } else { matchedBox.hidden = true; matchedBox.innerHTML = ''; }
      const rows = ERROR_DICT.filter((e, idx) => {
        if (langFilter !== '全部' && e.lang !== langFilter) return false;
        if (!q) return true;
        if (e === auto) return true;
        const hay = (e.lang + ' ' + e.name + ' ' + e.cause + ' ' + e.fix.join(' ') + ' ' + e.example).toLowerCase();
        if (hay.includes(ql)) return true;
        // 多关键词任意命中
        const toks = ql.split(/\s+/).filter(t => t.length >= 2);
        return toks.length > 1 && toks.some(t => hay.includes(t));
      }).sort((a, b) => (b === auto ? 1 : 0) - (a === auto ? 1 : 0));
      if (!rows.length) {
        list.innerHTML = `<div class="search-empty">没有找到与“${esc(q)}”匹配的条目。可以换个关键词（如“缩进”“空指针”“下标”），或点右上角「反馈没收录的报错」把完整报错发给我们可以补充。</div>`;
        return;
      }
      list.innerHTML = rows.map(e => {
        const idx = ERROR_DICT.indexOf(e);
        return `<article class="err-card${e === auto ? ' hit' : ''}" id="err-${idx}">
          <div class="err-card-head"><span class="err-lang">${esc(e.lang)}</span><h2>${esc(e.name)}</h2>${e === auto ? '<span class="err-hit-tag">🎯 匹配你的报错</span>' : ''}</div>
          <div class="err-card-grid">
            <div><h3>为什么错</h3><p>${esc(e.cause)}</p><h3>怎么改</h3><ul>${e.fix.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>
            <div><h3>正确示例</h3><pre class="err-example">${esc(e.example)}</pre></div>
          </div>
        </article>`;
      }).join('');
    };
    input.addEventListener('input', () => draw(input.value));
    $$('#errChips .search-chip', app).forEach(btn => {
      btn.addEventListener('click', () => {
        langFilter = btn.dataset.lang;
        $$('#errChips .search-chip', app).forEach(b => b.classList.toggle('active', b === btn));
        draw(input.value);
      });
    });
    $('#errGoFeedback').addEventListener('click', openFeedback);
    draw(initial);
    if (initial) setTimeout(() => { try { input.focus(); } catch (e) { /* ignore */ } }, 30);
  }

  /* ---------------- 语言对比表 ---------------- */
  const COMPARE_ROWS = [
    { key: 'print', icon: '🖨️', title: '输出一句话', python: 'print("Hello")', c: 'printf("Hello\\n");', cpp: 'cout << "Hello" << endl;', java: 'System.out.println("Hello");', javascript: 'console.log("Hello");' },
    { key: 'var', icon: '📦', title: '变量声明', python: 'age = 18          # 动态类型\nname = "小明"', c: 'int age = 18;\nchar name[] = "小明";', cpp: 'int age = 18;\nstring name = "小明";', java: 'int age = 18;\nString name = "小明";', javascript: 'let age = 18;\nconst name = "小明";' },
    { key: 'if', icon: '🔀', title: '条件判断', python: 'if score >= 60:\n    print("及格")\nelse:\n    print("补考")', c: 'if (score >= 60) {\n    printf("及格");\n} else {\n    printf("补考");\n}', cpp: 'if (score >= 60) {\n    cout << "及格";\n} else {\n    cout << "补考";\n}', java: 'if (score >= 60) {\n    System.out.println("及格");\n} else {\n    System.out.println("补考");\n}', javascript: 'if (score >= 60) {\n    console.log("及格");\n} else {\n    console.log("补考");\n}' },
    { key: 'loop', icon: '🔁', title: '循环', python: 'for i in range(5):\n    print(i)', c: 'for (int i = 0; i < 5; i++) {\n    printf("%d\\n", i);\n}', cpp: 'for (int i = 0; i < 5; i++) {\n    cout << i << endl;\n}', java: 'for (int i = 0; i < 5; i++) {\n    System.out.println(i);\n}', javascript: 'for (let i = 0; i < 5; i++) {\n    console.log(i);\n}' },
    { key: 'array', icon: '🗃️', title: '数组 / 列表', python: 'nums = [1, 2, 3]\nnums.append(4)\nprint(nums[0])', c: 'int nums[3] = {1, 2, 3};\nprintf("%d", nums[0]);', cpp: 'vector<int> nums = {1, 2, 3};\nnums.push_back(4);\ncout << nums[0];', java: 'int[] nums = {1, 2, 3};\nSystem.out.println(nums[0]);\nArrayList<Integer> list = new ArrayList<>();', javascript: 'const nums = [1, 2, 3];\nnums.push(4);\nconsole.log(nums[0]);' },
    { key: 'string', icon: '🔤', title: '字符串拼接', python: 'name = "小明"\nprint(f"你好，{name}")', c: 'char name[] = "小明";\nprintf("你好，%s", name);', cpp: 'string name = "小明";\ncout << "你好，" << name;', java: 'String name = "小明";\nSystem.out.println("你好，" + name);', javascript: 'const name = "小明";\nconsole.log(`你好，${name}`);' },
    { key: 'func', icon: '🧩', title: '函数 / 方法', python: 'def add(a, b):\n    return a + b', c: 'int add(int a, int b) {\n    return a + b;\n}', cpp: 'int add(int a, int b) {\n    return a + b;\n}', java: 'static int add(int a, int b) {\n    return a + b;\n}', javascript: 'function add(a, b) {\n    return a + b;\n}' },
    { key: 'oop', icon: '🏗️', title: '类 / 结构体', python: 'class Dog:\n    def __init__(self, name):\n        self.name = name', c: 'struct Dog {\n    char name[20];\n};', cpp: 'class Dog {\npublic:\n    string name;\n    Dog(string n) : name(n) {}\n};', java: 'class Dog {\n    String name;\n    Dog(String n) { name = n; }\n}', javascript: 'class Dog {\n  constructor(name) {\n    this.name = name;\n  }\n}' },
    { key: 'comment', icon: '💬', title: '注释', python: '# 单行注释', c: '// 单行注释\n/* 多行注释 */', cpp: '// 单行注释\n/* 多行注释 */', java: '// 单行注释\n/* 多行注释 */', javascript: '// 单行注释\n/* 多行注释 */' },
    { key: 'error', icon: '⚠️', title: '异常 / 错误处理', python: 'try:\n    n = int(s)\nexcept ValueError:\n    print("不是数字")', c: 'if (p == NULL) {\n    printf("内存不足");\n    return 1;\n}', cpp: 'vector<int> v;\nif (!v.empty()) cout << v.back();', java: 'try {\n    int n = Integer.parseInt(s);\n} catch (NumberFormatException e) {\n    System.out.println("不是数字");\n}', javascript: 'try {\n    risky();\n} catch (e) {\n    console.log(e.message);\n}' },
    { key: 'input', icon: '⌨️', title: '读取输入', python: 'name = input()\nn = int(input())', c: 'int n;\nscanf("%d", &n);', cpp: 'int n;\ncin >> n;', java: 'Scanner sc = new Scanner(System.in);\nint n = sc.nextInt();', javascript: 'const name = readLine();' },
    { key: 'assign', icon: '🟰', title: '赋值 vs 比较', python: 'a = 5      # 赋值\na == 5     # 比较 → True/False', c: 'a = 5;     /* 赋值 */\nif (a == 5) { /* 比较 */ }', cpp: 'int a = 5;\nif (a == 5) { }', java: 'int a = 5;\nif (a == 5) { }\nString s = "hi"; s.equals("hi");', javascript: 'let a = 5;\nif (a === 5) { }' }
  ];
  function renderCompare() {
    const langs = [
      { id: 'python', name: 'Python', color: '#3776ab' },
      { id: 'c', name: 'C', color: '#5c6bc0' },
      { id: 'cpp', name: 'C++', color: '#0288d1' },
      { id: 'java', name: 'Java', color: '#e76f00' },
      { id: 'javascript', name: 'JavaScript', color: '#c9a800' }
    ];
    app.innerHTML = `
      <div class="tools-wrap fade-in">
        <div class="tools-head">
          <div>
            <span class="section-kicker">Language Compare</span>
            <h1>🔁 语言对比表：同一概念，不同写法</h1>
            <p>学完 Python 再学 C / C++ / Java / JavaScript，最怕“知道思路但写不出语法”。把同一件事在 5 门语言里的写法并排放在一起，切换语言时对照看，认知成本会低很多。</p>
          </div>
          <div class="tools-head-actions"><a class="btn btn-ghost btn-sm" href="#/playground">去练习场试试 →</a></div>
        </div>
        <div class="compare-note">💡 提示：Python 用缩进表示代码块，C / C++ / Java / JavaScript 用花括号 <code>{ }</code>；C / C++ / Java 语句末尾要写分号 <code>;</code>。</div>
        <div class="compare-legend">${langs.map(l => `<span class="compare-legend-item"><i style="background:${l.color}"></i>${l.name}</span>`).join('')}</div>
        <div class="compare-list">
          ${COMPARE_ROWS.map((r, i) => `
            <section class="compare-card" data-compare="${r.key}">
              <div class="compare-card-head"><span class="compare-ico">${r.icon}</span><h2>${esc(r.title)}</h2><span class="compare-num">${String(i + 1).padStart(2, '0')}</span></div>
              <div class="compare-grid">
                ${langs.map(l => `<div class="compare-cell" data-lang="${l.id}"><div class="compare-lang"><i style="background:${l.color}"></i>${l.name}</div><pre><code>${esc(r[l.id])}</code></pre></div>`).join('')}
              </div>
            </section>`).join('')}
        </div>
      </div>`;
  }

  /* ---------------- 学习统计页 ---------------- */
  function renderStats() {
    const wk = weeklyStats();
    const st = store.stats || { runs: 0, exAttempts: 0, exPasses: 0, quizAttempts: 0, quizCorrect: 0, byDay: {} };
    const weekSec = studyTimeForWeek();
    const totalMin = Math.round(weekSec / 60);
    const weekMinTxt = totalMin >= 60 ? `${Math.floor(totalMin / 60)} 小时 ${totalMin % 60} 分钟` : `${totalMin} 分钟`;
    const exRate = st.exAttempts ? Math.round(st.exPasses / st.exAttempts * 100) : 0;
    const quizRate = st.quizAttempts ? Math.round(st.quizCorrect / st.quizAttempts * 100) : 0;
    const days = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const k = dateKey(d);
      const day = (st.byDay && st.byDay[k]) || {};
      const sec = (store.studyTime && store.studyTime[k]) || day.seconds || 0;
      days.push({
        key: k, label: ['日', '一', '二', '三', '四', '五', '六'][d.getDay()],
        date: `${d.getMonth() + 1}/${d.getDate()}`, sec, runs: day.runs || 0,
        exA: day.exAttempts || 0, exP: day.exPasses || 0, quizA: day.quizAttempts || 0, quizC: day.quizCorrect || 0
      });
    }
    const maxSec = Math.max(60, ...days.map(d => d.sec));
    const maxRuns = Math.max(1, ...days.map(d => d.runs));
    const totalRuns = st.runs || 0;
    const weekRuns = days.reduce((n, d) => n + d.runs, 0);
    app.innerHTML = `
      <div class="tools-wrap fade-in">
        <div class="tools-head">
          <div>
            <span class="section-kicker">Learning Stats</span>
            <h1>📊 学习统计</h1>
            <p>本周学了多久、运行了多少次代码、练习通过率趋势如何——比单纯的「掌握度百分比」更能看到自己的投入和进步。</p>
          </div>
          <div class="tools-head-actions"><a class="btn btn-ghost btn-sm" href="#/review">打开错题本 →</a><a class="btn btn-ghost btn-sm" href="#/">← 返回首页</a></div>
        </div>
        <div class="stats-cards">
          <div class="stats-card"><span class="stats-ico">⏱️</span><div class="stats-num">${weekMinTxt}</div><div class="stats-label">本周学习时长</div><div class="stats-sub">页面可见且活跃时每 15 秒累计一次；本周活跃 ${wk.activeDays} / 7 天</div></div>
          <div class="stats-card"><span class="stats-ico">▶️</span><div class="stats-num">${weekRuns}<small> 次</small></div><div class="stats-label">本周运行代码</div><div class="stats-sub">累计运行 ${totalRuns} 次 · 本周阅读 ${wk.read} 节 · 小测 ${wk.quiz} 题 · 练习 ${wk.ex} 题</div></div>
          <div class="stats-card"><span class="stats-ico">✅</span><div class="stats-num">${exRate}<small>%</small></div><div class="stats-label">练习通过率</div><div class="stats-sub">${st.exPasses || 0} / ${st.exAttempts || 0} 次提交通过 · 通过率 = 通过次数 ÷ 提交次数</div></div>
          <div class="stats-card"><span class="stats-ico">📝</span><div class="stats-num">${quizRate}<small>%</small></div><div class="stats-label">小测正确率</div><div class="stats-sub">${st.quizCorrect || 0} / ${st.quizAttempts || 0} 次作答正确（含订正与重做）</div></div>
        </div>
        <section class="stats-panel">
          <h2>最近 7 天趋势</h2>
          <div class="trend-bars" aria-label="最近 7 天学习时长与运行次数柱状图">
            ${days.map(d => `<div class="trend-col" title="${d.date}：学习 ${Math.round(d.sec / 60)} 分钟，运行 ${d.runs} 次"><div class="trend-bars-wrap"><div class="trend-bar time" style="height:${Math.max(4, Math.round(d.sec / maxSec * 110))}px"><span>${Math.round(d.sec / 60)}′</span></div><div class="trend-bar runs" style="height:${Math.max(4, Math.round(d.runs / maxRuns * 110))}px"><span>${d.runs}</span></div></div><div class="trend-day">${d.label}<small>${d.date}</small></div></div>`).join('')}
          </div>
          <div class="trend-legend"><span><i class="time"></i>学习时长（分钟）</span><span><i class="runs"></i>运行次数</span></div>
          <div class="table-wrap"><table class="ltable stats-table"><thead><tr><th>日期</th><th>学习时长</th><th>运行代码</th><th>练习通过率</th><th>小测正确率</th></tr></thead><tbody>
            ${days.slice().reverse().map(d => `<tr><td>${d.date}（周${d.label}）</td><td>${Math.round(d.sec / 60)} 分钟</td><td>${d.runs} 次</td><td>${d.exA ? Math.round(d.exP / d.exA * 100) + '%（' + d.exP + '/' + d.exA + '）' : '—'}</td><td>${d.quizA ? Math.round(d.quizC / d.quizA * 100) + '%（' + d.quizC + '/' + d.quizA + '）' : '—'}</td></tr>`).join('')}
          </tbody></table></div>
        </section>
        <section class="stats-panel">
          <h2>各课程独立掌握度</h2>
          <div class="stats-course-list">
            ${COURSES.map(c => { const pct = courseMasteryPct(c); const learned = doneCount(c); return `<div class="stats-course"><div class="stats-course-head"><span class="course-badge" style="--c1:${c.color};--c2:${c.color2}">${c.badge}</span><b>${c.name}</b><span>已阅读 ${learned}/${c.chapters.length} 节 · 独立掌握 ${pct}%</span><a href="#/course/${c.id}">继续学习 →</a></div><div class="stats-course-bar"><i style="width:${pct}%;background:linear-gradient(90deg,${c.color},${c.color2})"></i></div></div>`; }).join('')}
          </div>
        </section>
        <div class="stats-note">📌 学习时长与运行次数从当前版本开始累计；旧版本保存的进度仍保留阅读、小测与练习记录。进度只存在当前浏览器，记得在首页导出 JSON 备份。</div>
      </div>`;
  }

  /* ---------------- 反馈与进度海报 ---------------- */
  function buildFeedbackText() {
    const lines = [];
    lines.push('【码上学 CodeLab · 问题反馈】');
    lines.push('页面：' + location.href);
    lines.push('时间：' + new Date().toLocaleString('zh-CN'));
    lines.push('浏览器：' + navigator.userAgent);
    const desc = ($('#feedbackDesc') && $('#feedbackDesc').value || '').trim();
    if (desc) { lines.push(''); lines.push('【问题描述】'); lines.push(desc); }
    lines.push('');
    if (lastRun) {
      lines.push('【最近一次运行】');
      lines.push('位置：' + (lastRun.where || '未知'));
      lines.push('语言：' + (lastRun.lang || '未知'));
      lines.push('--- 代码 ---');
      lines.push(lastRun.code || '（空）');
      lines.push('--- 标准输入 ---');
      lines.push(lastRun.stdin || '（空）');
      const r = lastRun.res || {};
      lines.push('--- 输出 ---');
      lines.push(r.output || '（无输出）');
      lines.push('--- 报错 ---');
      lines.push(errorDisplay(r) || '（无报错）');
      if (r.hint) { lines.push('--- 提示 ---'); lines.push(r.hint); }
    } else {
      lines.push('【最近一次运行】（本次打开页面后还没有运行过代码）');
    }
    lines.push('');
    lines.push('【环境】Pyodide 模式：' + (store.pgPyMode || 'lite') + '；当前语言：' + (store.pgLang || 'python'));
    return lines.join('\n');
  }
  function refreshFeedbackDiag() {
    const ta = $('#feedbackDiag');
    if (ta) ta.value = buildFeedbackText();
  }
  function openFeedback() {
    const modal = $('#feedbackModal');
    if (!modal) return;
    refreshFeedbackDiag();
    modal.hidden = false;
    cxTrack('feedback_open', { view: currentView });
    setTimeout(() => { const d = $('#feedbackDesc'); if (d) { try { d.focus(); } catch (e) { /* ignore */ } } }, 30);
  }
  function closeModalById(id) {
    const m = document.getElementById(id);
    if (m) m.hidden = true;
  }
  let posterShareText = '';
  let posterCourseId = null;
  function openPoster(courseId) {
    const modal = $('#posterModal');
    const canvas = $('#posterCanvas');
    if (!modal || !canvas || !canvas.getContext) return;
    const course = courseId ? findCourse(courseId) : null;
    posterCourseId = course ? course.id : null;
    cxTrack('poster_open', { course: posterCourseId || 'all' });
    const W = 720, H = 960, S = 2;
    canvas.width = W * S; canvas.height = H * S;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(S, 0, 0, S, 0, 0);
    const c1 = course ? course.color : '#5468ff';
    const c2 = course ? course.color2 : '#8b5cf6';
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#0f172a'); grad.addColorStop(0.55, '#1e293b'); grad.addColorStop(1, c1);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    // 装饰圆
    ctx.globalAlpha = 0.16; ctx.fillStyle = c2;
    ctx.beginPath(); ctx.arc(620, 130, 190, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(80, 880, 170, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    const roundRect = (x, y, w, h, r) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
    };
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.font = '700 22px "Noto Sans SC", system-ui, sans-serif';
    ctx.fillText('>_ 码上学 CodeLab', 48, 66);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '500 18px "Noto Sans SC", system-ui, sans-serif';
    ctx.fillText(course ? '结课学习报告' : '我的编程学习进度', 48, 100);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 48px "Noto Sans SC", system-ui, sans-serif';
    ctx.fillText(course ? `《${course.name}》` : '边学边练 · 持续成长', 48, 186);
    let bigPct = 0, bigLabel = '', stats = [];
    if (course) {
      const total = course.chapters.length;
      const mastered = course.chapters.filter(ch => chapterMastery(ch.id).mastered).length;
      bigPct = Math.round(mastered / total * 100); bigLabel = '独立掌握度';
      stats = [
        ['已阅读', doneCount(course) + ' / ' + total + ' 节'],
        ['独立掌握', mastered + ' / ' + total + ' 节'],
        ['练习通过', exCount(course) + ' / ' + total + ' 道'],
        ['连续打卡', calcStreak() + ' 天']
      ];
    } else {
      const totalLessons = COURSES.reduce((a, c) => a + c.chapters.length, 0);
      const doneLessons = Object.values(store.done).filter(Boolean).length;
      const totalEx = Object.keys(EXERCISES).length;
      bigPct = Math.round(doneLessons / totalLessons * 100); bigLabel = '课程阅读进度';
      stats = [
        ['已阅读课程', doneLessons + ' / ' + totalLessons + ' 节'],
        ['已通过练习', Object.values(store.ex).filter(Boolean).length + ' / ' + totalEx + ' 道'],
        ['累计运行代码', ((store.stats && store.stats.runs) || 0) + ' 次'],
        ['连续打卡', calcStreak() + ' 天']
      ];
    }
    // 中央大卡片
    ctx.fillStyle = 'rgba(255,255,255,0.10)'; roundRect(48, 236, 624, 210, 24); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 118px "Noto Sans SC", system-ui, sans-serif';
    ctx.fillText(bigPct + '%', 70, 370);
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = '700 24px "Noto Sans SC", system-ui, sans-serif';
    ctx.fillText(bigLabel, 420, 316);
    ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.font = '500 18px "Noto Sans SC", system-ui, sans-serif';
    ctx.fillText(course ? `共 ${course.chapters.length} 节互动课` : `已加入 ${COURSES.length} 门课程`, 420, 352);
    // 进度条
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; roundRect(420, 382, 210, 14, 7); ctx.fill();
    ctx.fillStyle = '#ffffff'; roundRect(420, 382, Math.max(10, 210 * bigPct / 100), 14, 7); ctx.fill();
    // 四格统计
    ctx.font = '700 21px "Noto Sans SC", system-ui, sans-serif';
    stats.forEach((s, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = 48 + col * 320, y = 490 + row * 132;
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; roundRect(x, y, 304, 112, 18); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.68)'; ctx.font = '500 18px "Noto Sans SC", system-ui, sans-serif';
      ctx.fillText(s[0], x + 22, y + 38);
      ctx.fillStyle = '#ffffff'; ctx.font = '800 28px "Noto Sans SC", system-ui, sans-serif';
      ctx.fillText(s[1], x + 22, y + 80);
    });
    // 底部
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '500 19px "Noto Sans SC", system-ui, sans-serif';
    const d = new Date();
    ctx.fillText(`${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 · 码上学 CodeLab`, 48, 862);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '400 16px "Noto Sans SC", system-ui, sans-serif';
    ctx.fillText('浏览器打开就能学编程 · 边看边练 · 自动评测', 48, 894);
    const shareUrl = siteShareBase().replace(/\/?$/, '/') + (course ? '#/course/' + course.id : '#/');
    posterShareText = course
      ? `我在「码上学 CodeLab」完成了《${course.name}》的学习：独立掌握度 ${bigPct}%，连续打卡 ${calcStreak()} 天！\n一起来学编程：${shareUrl}`
      : `我正在「码上学 CodeLab」学编程：已阅读 ${bigPct}% 的课程，连续打卡 ${calcStreak()} 天！\n一起来学：${shareUrl}`;
    modal.hidden = false;
  }
  function downloadPoster() {
    const canvas = $('#posterCanvas');
    if (!canvas) return;
    const d = new Date();
    const name = `码上学-学习海报-${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}.png`;
    try {
      if (canvas.toBlob) {
        canvas.toBlob(blob => {
          if (!blob) { toast('海报生成失败，请换用新版浏览器'); return; }
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          cxTrack('poster_download', { course: posterCourseId || 'all' });
          toast('已下载进度海报 ' + name);
        }, 'image/png');
      } else {
        const a = document.createElement('a'); a.href = canvas.toDataURL('image/png'); a.download = name; a.click();
        cxTrack('poster_download', { course: posterCourseId || 'all' });
        toast('已下载进度海报');
      }
    } catch (e) { toast('海报下载失败：' + ((e && e.message) || e)); }
  }

  /* ---------------- 路由 ---------------- */
  let currentView = 'home';

  function parseHash() {
    const raw = location.hash.replace(/^#\/?/, '');
    const parts = raw.split('/').filter(Boolean).map(decodeURIComponent);
    if (!parts.length) return { view: 'home' };
    if (parts[0] === 'playground') return { view: 'playground' };
    if (parts[0] === 'review') return { view: 'review' };
    if (parts[0] === 'errors') return { view: 'errors' };
    if (parts[0] === 'compare') return { view: 'compare' };
    if (parts[0] === 'stats') return { view: 'stats' };
    if (parts[0] === 'learn' && parts[1]) {
      return { view: 'lesson', courseId: parts[1], idx: parseInt(parts[2] || '0', 10) || 0 };
    }
    if (parts[0] === 'course' && parts[1]) {
      const c = findCourse(parts[1]);
      if (!c) return { view: 'home' };
      const i = resumeIdx(c);
      try { history.replaceState(null, '', `#/learn/${c.id}/${i}`); } catch (e) { /* ignore */ }
      return { view: 'lesson', courseId: c.id, idx: i };
    }
    if (parts[0] === 'done' && parts[1]) {
      const c = findCourse(parts[1]);
      if (!c) return { view: 'home' };
      return { view: 'done', courseId: c.id };
    }
    if (parts[0] === 'project' && parts[1]) {
      const c = findCourse(parts[1]);
      if (!c || !PROJECT_GUIDE[c.id]) return { view: 'home' };
      return { view: 'project', courseId: c.id };
    }
    return { view: 'home' };
  }

  function handleRoute() {
    clearHero();
    clearVizTimers();
    document.body.classList.remove('cx-fs-lock');
    const modal = $('#searchModal'); if (modal) modal.hidden = true;
    ['feedbackModal', 'historyModal', 'posterModal'].forEach(id => { const m = document.getElementById(id); if (m) m.hidden = true; });
    const mm = $('#mobileMenu'); if (mm) mm.hidden = true;
    const route = parseHash();
    if (route.view === 'lesson') {
      const c = findCourse(route.courseId);
      if (!c) { location.hash = '#/'; return; }
      const idx = Math.max(0, Math.min(route.idx, c.chapters.length - 1));
      currentView = 'lesson';
      const ch = c.chapters[idx];
      const firstP = ch.blocks.find(b => b.t === 'p' || b.t === 'h');
      const desc = stripHtml(firstP ? (firstP.h || firstP.v) : (EXERCISES[ch.id] ? EXERCISES[ch.id].prompt : c.tagline));
      setPageMeta(`第 ${idx + 1} 节 ${ch.title} · ${c.name} | 码上学 CodeLab`, truncate(desc, 118));
      renderLesson(c, idx);
      setActiveNav('home');
    } else if (route.view === 'playground') {
      currentView = 'playground';
      setPageMeta('自由练习场 · 码上学 CodeLab', '在线编写并运行 Python、C、C++、Java、JavaScript、HTML/CSS 与算法练习，支持标准输入、报错行号提示与教学版运行环境说明。');
      renderPlayground();
      setActiveNav('playground');
    } else if (route.view === 'review') {
      currentView = 'review';
      setPageMeta('错题本与间隔复习 · 码上学 CodeLab', '自动收集答错的小测和未通过的练习，按 1 / 3 / 7 / 15 / 30 天间隔安排复习，随机抽题打乱选项并给出误解诊断。');
      renderReview();
      setActiveNav('review');
    } else if (route.view === 'errors') {
      currentView = 'errors';
      setPageMeta('常见报错词典 · 码上学 CodeLab', 'Python / C / C++ / Java / JavaScript / HTML 常见报错速查：IndentationError、NameError、空指针、数组越界等报错的原因与修改方法。');
      renderErrorDict();
      setActiveNav('errors');
    } else if (route.view === 'compare') {
      currentView = 'compare';
      setPageMeta('语言对比表：同一概念不同写法 · 码上学 CodeLab', 'Python、C、C++、Java、JavaScript 五种语言的输出、变量、条件、循环、数组、函数、类、异常处理写法并排对比。');
      renderCompare();
      setActiveNav('compare');
    } else if (route.view === 'stats') {
      currentView = 'stats';
      setPageMeta('学习统计 · 码上学 CodeLab', '查看本周学习时长、运行代码次数、练习通过率趋势与各课程独立掌握度。');
      renderStats();
      setActiveNav('stats');
    } else if (route.view === 'done') {
      const c = findCourse(route.courseId);
      if (!c) { location.hash = '#/'; return; }
      currentView = 'done';
      setPageMeta(`${c.name} 结课报告 | 码上学 CodeLab`, `${c.name} 学习完成情况、独立掌握度、仍需巩固的章节、下一门课程推荐与结课项目课入口。`);
      renderDone(c);
      setActiveNav('home');
    } else if (route.view === 'project') {
      const c = findCourse(route.courseId);
      if (!c || !PROJECT_GUIDE[c.id]) { location.hash = '#/'; return; }
      currentView = 'project';
      const p = PROJECT_GUIDE[c.id];
      setPageMeta(`项目课：${p.title} · ${c.name} | 码上学 CodeLab`, truncate(p.intro, 118));
      renderProject(c.id);
      setActiveNav('home');
    } else {
      currentView = 'home';
      setPageMeta('码上学 CodeLab · 交互式编程语言学习站', '码上学 CodeLab：免费、免注册的边学边练交互式编程学习站，支持 Python、C、C++、Java、JavaScript、HTML/CSS 与数据结构算法在线交互运行。');
      renderHome();
      setActiveNav('');
    }
    cxTrack('screen', route.view === 'lesson'
      ? { view: 'lesson', course: route.courseId, idx: route.idx }
      : { view: currentView });
    window.scrollTo(0, 0);
  }

  function go(hash) {
    if (location.hash === hash) handleRoute();
    else location.hash = hash;
  }

  /* ---------------- 启动 ---------------- */
  const app = document.getElementById('app');
  function boot() {
    ensureSaveFailBar();
    restoreLastRun();
    applyTheme(store.theme === 'dark' ? 'dark' : 'light');
    bindGlobal();
    window.addEventListener('hashchange', handleRoute);
    // 学习时长：页面可见且最近 60 秒有交互时，每 15 秒累计一次
    let lastActiveAt = Date.now();
    ['pointerdown', 'keydown', 'scroll', 'touchstart', 'mousemove'].forEach(ev => {
      window.addEventListener(ev, () => { lastActiveAt = Date.now(); }, { passive: true });
    });
    let timeTicks = 0;
    setInterval(() => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      if (Date.now() - lastActiveAt > 60000) return;
      recordStudyTime(15);
      timeTicks++;
      save();
    }, 15000);
    handleRoute();
  }
  boot();
})();