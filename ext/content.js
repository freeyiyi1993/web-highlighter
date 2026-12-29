// 划线标注：选中文字 → 选颜色 → 包成 <mark>，存到 chrome.storage.local（key = "m:<id>"）。
// 重开页面时按「原文 + 前后文」重新定位并恢复。
(() => {
  if (window.__whLoaded) return;
  window.__whLoaded = true;

  const t = (key, ...args) => chrome.i18n.getMessage(key, args.map(String)); // 文案在 _locales/
  const COLORS = { yellow: '#ffe066', green: '#b2f2bb', blue: '#a5d8ff', pink: '#fcc2d7', orange: '#ffc078' };
  const NAMES = { yellow: t('yellow'), green: t('green'), blue: t('blue'), pink: t('pink'), orange: t('orange') };
  const CHECK = ['M5 12.5l5 5L19 7.5', 14, 3], TRASH = ['M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', 18, 1.8];
  // 不用 innerHTML：有些网站（如 Google 系）的 Trusted Types 策略会拦
  function svg([d, size, width]) {
    const make = (name, attrs) => { const el = document.createElementNS('http://www.w3.org/2000/svg', name); for (const k in attrs) el.setAttribute(k, attrs[k]); return el; };
    const el = make('svg', { 'aria-hidden': 'true', width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    el.append(make('path', { d }));
    return el;
  }
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'TEMPLATE', 'svg']);
  const CTX = 32;
  const pageUrl = () => location.href.split('#')[0];
  const applied = new Set(); // 已经画到页面上的 id

  // ---------- 文本节点索引 ----------
  function index() {
    const nodes = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        for (let p = n.parentNode; p && p !== document.body; p = p.parentNode) {
          if (SKIP.has(p.nodeName)) return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let pos = 0, n;
    while ((n = walker.nextNode())) { nodes.push({ node: n, start: pos }); pos += n.data.length; }
    return { nodes, text: nodes.map((x) => x.node.data).join('') };
  }

  function rangeToOffsets(range, idx) {
    let s = -1, e = -1;
    for (const { node, start } of idx.nodes) {
      if (!range.intersectsNode(node)) continue;
      if (s < 0) s = node === range.startContainer ? start + range.startOffset : start;
      e = node === range.endContainer ? start + range.endOffset : start + node.data.length;
    }
    return s >= 0 && e > s ? [s, e] : null;
  }

  function wrap(s, e, id, color) {
    const idx = index();
    const targets = [];
    for (const { node, start } of idx.nodes) {
      const a = Math.max(s - start, 0), b = Math.min(e - start, node.data.length);
      if (a < b && node.data.slice(a, b).trim()) targets.push({ node, a, b });
    }
    for (const { node, a, b } of targets) {
      const mid = a > 0 ? node.splitText(a) : node;
      if (b - a < mid.data.length) mid.splitText(b - a);
      const m = document.createElement('mark');
      m.className = '__wh_mark';
      m.dataset.whId = id;
      m.style.background = COLORS[color] || color;
      mid.parentNode.insertBefore(m, mid);
      m.appendChild(mid);
    }
    if (targets.length) applied.add(id);
    return targets.length > 0;
  }

  function setNote(id, note) {
    document.querySelectorAll(`mark.__wh_mark[data-wh-id="${id}"]`).forEach((x) => {
      x.title = note || ''; x.classList.toggle('__wh_noted', !!note);
    });
  }

  function unwrap(id) {
    document.querySelectorAll(`mark.__wh_mark[data-wh-id="${id}"]`).forEach((m) => {
      const p = m.parentNode;
      while (m.firstChild) p.insertBefore(m.firstChild, m);
      p.removeChild(m);
      p.normalize();
    });
    applied.delete(id);
  }

  // 在全文里找原文，用前后文打分选最像的那处
  function locate(mark, idx) {
    const { text } = idx;
    let best = null;
    for (let i = text.indexOf(mark.text), n = 0; i >= 0 && n < 500; i = text.indexOf(mark.text, i + 1), n++) {
      const before = text.slice(Math.max(0, i - CTX), i);
      const after = text.slice(i + mark.text.length, i + mark.text.length + CTX);
      let score = 0;
      for (let k = 1; k <= Math.min(before.length, mark.prefix.length) && before.at(-k) === mark.prefix.at(-k); k++) score++;
      for (let k = 0; k < Math.min(after.length, mark.suffix.length) && after[k] === mark.suffix[k]; k++) score++;
      const dist = Math.abs(i - (mark.pos || 0));
      if (!best || score > best.score || (score === best.score && dist < best.dist)) best = { i, score, dist };
    }
    return best && [best.i, best.i + mark.text.length];
  }

  // ---------- 存取 ----------
  async function pageMarks() {
    const all = await chrome.storage.local.get(null);
    const url = pageUrl();
    return Object.entries(all)
      .filter(([k, v]) => k.startsWith('m:') && v.url === url && !v.deleted)
      .map(([, v]) => v);
  }
  const put = (m) => chrome.storage.local.set({ ['m:' + m.id]: m });
  async function patch(id, change) {
    const k = 'm:' + id;
    const cur = (await chrome.storage.local.get(k))[k];
    if (cur) await put({ ...cur, ...change, updatedAt: Date.now() });
  }

  async function restore() {
    const marks = await pageMarks();
    let missing = 0;
    for (const m of marks.sort((a, b) => a.createdAt - b.createdAt)) {
      if (applied.has(m.id)) continue;
      const r = locate(m, index());
      if (!r || !wrap(r[0], r[1], m.id, m.color)) missing++;
      else setNote(m.id, m.note);
    }
    return missing;
  }

  // ---------- 浮动面板：先选颜色，再写评论 ----------
  let bar = null, barClose = null;
  async function hideBar(save = true) {
    const f = barClose; barClose = null; bar?.remove(); bar = null;
    if (save && f) await f();
  }
  function place(rect) {
    document.documentElement.appendChild(bar);
    const top = rect.top + window.scrollY - bar.offsetHeight - 8;
    bar.style.top = (top < window.scrollY ? rect.bottom + window.scrollY + 8 : top) + 'px';
    bar.style.left = Math.max(8, Math.min(rect.left + window.scrollX + rect.width / 2 - bar.offsetWidth / 2,
      window.scrollX + document.documentElement.clientWidth - bar.offsetWidth - 8)) + 'px';
  }
  function btn(parent, { color, icon, label, cls, active, run }) {
    const el = document.createElement('button');
    el.type = 'button';
    if (color) {
      el.dataset.c = color; el.classList.toggle('__wh_on', !!active);
      const dot = document.createElement('span');
      dot.style.background = COLORS[color]; dot.append(svg(CHECK)); el.append(dot);
    } else { el.className = cls; el.append(icon ? svg(icon) : label); }
    if (color || icon) { el.title = color ? NAMES[color] : label; el.setAttribute('aria-label', el.title); }
    el.addEventListener('mousedown', (ev) => { ev.preventDefault(); ev.stopPropagation(); run(); });
    el.addEventListener('click', (ev) => { if (ev.detail === 0) run(); }); // 键盘触发的点击没有 mousedown
    parent.appendChild(el);
    return el;
  }

  async function colorPicker(range) {
    await hideBar();
    bar = document.createElement('div');
    bar.id = '__wh_bar';
    for (const c of Object.keys(COLORS)) btn(bar, { color: c, run: async () => {
      await hideBar(false);
      const id = await highlight(range, c);
      if (id) openEditor(id);
    } });
    place(range.getBoundingClientRect());
  }

  async function openEditor(id) {
    await hideBar();
    const k = 'm:' + id, cur = (await chrome.storage.local.get(k))[k];
    const marks = document.querySelectorAll(`mark.__wh_mark[data-wh-id="${id}"]`);
    if (!cur || !marks.length) return;
    bar = document.createElement('div');
    bar.id = '__wh_bar';
    bar.className = '__wh_editor';
    const row = document.createElement('div');
    row.className = '__wh_row';
    for (const c of Object.keys(COLORS)) btn(row, { color: c, active: c === cur.color, run: () => {
      marks.forEach((x) => (x.style.background = COLORS[c]));
      row.querySelectorAll('button[data-c]').forEach((b) => b.classList.toggle('__wh_on', b.dataset.c === c));
      patch(id, { color: c });
    } });
    btn(row, { icon: TRASH, label: t('deleteTitle'), cls: '__wh_del', run: () => { hideBar(false); unwrap(id); patch(id, { deleted: true }); } });
    const ta = document.createElement('textarea');
    ta.placeholder = t('notePlaceholder');
    ta.setAttribute('aria-label', ta.placeholder);
    ta.value = cur.note || '';
    const foot = document.createElement('div');
    foot.className = '__wh_row __wh_foot';
    for (const [key, text] of [['↵', t('save')], ['⇧↵', t('newLine')], ['Esc', t('cancel')]]) {
      const hint = document.createElement('span'), b = document.createElement('b');
      b.textContent = key; hint.append(b, ' ' + text); foot.append(hint);
    }
    btn(foot, { label: t('save'), cls: '__wh_save', run: () => hideBar(true) });
    barClose = async () => {
      const note = ta.value.trim();
      if (note !== (cur.note || '')) { setNote(id, note); await patch(id, { note }); }
    };
    ta.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); hideBar(true); }
      else if (e.key === 'Escape') hideBar(false);
    });
    ['keyup', 'keypress', 'mouseup'].forEach((t) => ta.addEventListener(t, (e) => e.stopPropagation()));
    bar.append(row, ta, foot);
    place(marks[0].getBoundingClientRect());
    ta.focus();
  }

  async function highlight(range, color) {
    const idx = index();
    const off = rangeToOffsets(range, idx);
    if (!off) return null;
    const [s, e] = off;
    const now = Date.now();
    const m = {
      id: now.toString(36) + Math.random().toString(36).slice(2, 7),
      url: pageUrl(), title: document.title || pageUrl(),
      text: idx.text.slice(s, e),
      prefix: idx.text.slice(Math.max(0, s - CTX), s),
      suffix: idx.text.slice(e, e + CTX),
      pos: s, color, note: '', createdAt: now, updatedAt: now,
    };
    window.getSelection().removeAllRanges();
    if (!wrap(s, e, m.id, color)) return null;
    await put(m);
    return m.id;
  }

  document.addEventListener('mouseup', (ev) => {
    if (bar && bar.contains(ev.target)) return;
    setTimeout(() => {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.toString().trim()) return colorPicker(sel.getRangeAt(0));
      const mk = ev.target.closest?.('mark.__wh_mark');
      if (mk) return openEditor(mk.dataset.whId);
      hideBar(true);
    }, 10);
  });
  document.addEventListener('keydown', (e) => e.key === 'Escape' && hideBar(false));

  // 标记页 / 其它设备同步过来的改动
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    let needRestore = false;
    for (const [k, { newValue: v }] of Object.entries(changes)) {
      if (!k.startsWith('m:') || !v || v.url !== pageUrl()) continue;
      if (v.deleted) unwrap(v.id);
      else if (applied.has(v.id)) { document.querySelectorAll(`mark[data-wh-id="${v.id}"]`).forEach((x) => (x.style.background = COLORS[v.color])); setNote(v.id, v.note); }
      else needRestore = true;
    }
    if (needRestore) restore();
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type !== 'scrollTo') return;
    const go = () => {
      const el = document.querySelector(`mark[data-wh-id="${msg.id}"]`);
      if (!el) return false;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const all = document.querySelectorAll(`mark[data-wh-id="${msg.id}"]`);
      all.forEach((x) => x.classList.add('__wh_flash'));
      setTimeout(() => all.forEach((x) => x.classList.remove('__wh_flash')), 2000);
      return true;
    };
    if (!go()) restore().then(go);
  });

  // 动态页面内容可能晚到，没恢复上的再试两次
  restore().then((missing) => {
    if (missing) setTimeout(() => restore().then((m) => m && setTimeout(restore, 3000)), 1500);
  });
})();
