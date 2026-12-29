// 标记页界面：扩展内标记页和 Firebase 在线标记页共用（改完要复制到 web/public/）。
// t(key, ...args) 由调用方传入，取当前语言的文案；数据的读写也由调用方负责。
export const COLORS = { yellow: '#ffe066', green: '#b2f2bb', blue: '#a5d8ff', pink: '#fcc2d7', orange: '#ffc078' };
const SIZES = [10, 20, 50, 100];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const day = (ts, locale) => new Date(ts).toLocaleString(locale, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
const readable = (url) => { try { return decodeURI(url); } catch { return url; } }; // 网址里有不合法的 % 时原样显示
const svg = (d, size = 18) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
export const ICONS = {
  sync: svg('M20 11a8 8 0 0 0-14-4.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.5L20 15M20 20v-5h-5'),
  signOut: svg('M14 4h5v16h-5M4 12h10M10 8l4 4-4 4'),
};
const SEARCH = svg('M4.5 11a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M16 16l4.5 4.5');
const TRASH = svg('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5');
const CLOSE = svg('M7 7l10 10M17 7L7 17', 16);
const NOTE = svg('M4 5h16v11H11l-4 4v-4H4z', 16);
const OUT = svg('M8 16L17 7M9 7h8v8', 16);
const PREV = svg('M14.5 6l-6 6 6 6');
const NEXT = svg('M9.5 6l6 6-6 6');
const CHECK = svg('M5 12.5l5 5L19 7.5', 14);

// 7 页以内全列出；更多时固定 7 格（翻页时按钮不挪位）：首页、末页、当前页附近，0 表示省略号
function pageNumbers(at, count) {
  const run = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (count <= 7) return run(1, count);
  if (at <= 4) return [...run(1, 5), 0, count];
  if (at >= count - 3) return [1, 0, ...run(count - 4, count)];
  return [1, 0, ...run(at - 1, at + 1), 0, count];
}

// action：右上角按钮 { icon, label, run }；onOpen(url, id)；onDelete(ids, deleted)：deleted 为 false 是撤销
export function mountMarks(root, { t, icon, action, onOpen, onDelete }) {
  const names = { yellow: t('yellow'), green: t('green'), blue: t('blue'), pink: t('pink'), orange: t('orange') };
  const saved = JSON.parse(localStorage.getItem('whView') || '{}'); // 记住展开方式和每页个数
  let marks = [], q = '', color = '', at = 1, timer = 0;
  let all = !!saved.all, size = SIZES.includes(saved.size) ? saved.size : SIZES[0];
  let open; // 手风琴里展开的网址；undefined 表示还没点过，默认展开第一个
  let shut = new Set(); // 全部展开时，单独收起的网址

  root.className = 'wrap';
  root.innerHTML = `
    <header class="top"><h1><img src="${icon}" width="40" height="40" alt="">${esc(t('myMarks'))}</h1>
      <label class="search">${SEARCH}<input id="q" type="text" aria-label="${esc(t('searchPlaceholder'))}" placeholder="${esc(t('searchPlaceholder'))}"></label>
      <button class="icon" id="action" title="${esc(action.label)}" aria-label="${esc(action.label)}">${action.icon}</button></header>
    <div class="bar"><div class="colors" role="group" aria-label="${esc(t('filterColor'))}">${Object.entries(COLORS).map(([c, v]) =>
      `<button data-c="${c}" title="${esc(names[c])}" aria-label="${esc(names[c])}"><span style="background:${v}">${CHECK}</span></button>`).join('')}</div>
      <div class="tabs" role="group" aria-label="${esc(t('viewMode'))}"><button data-all="">${esc(t('oneAtATime'))}</button><button data-all="1">${esc(t('expandAll'))}</button></div></div>
    <main id="list"></main><div class="toast" id="toast" role="status" hidden></div>`;
  const $ = (s) => root.querySelector(s);
  const list = $('#list'), toast = $('#toast');

  function say(text, undo) {
    clearTimeout(timer);
    toast.textContent = text;
    toast.hidden = false;
    if (undo) {
      const b = document.createElement('button');
      b.textContent = t('undo');
      b.addEventListener('click', () => { toast.hidden = true; undo(); });
      toast.append(b);
    }
    timer = setTimeout(() => (toast.hidden = true), 10000);
  }
  async function remove(ids) {
    try {
      await onDelete(ids, true);
      say(t('deletedCount', ids.length), () => onDelete(ids, false).catch((e) => say(e.message)));
    } catch (e) { say(e.message); }
  }

  function draw() {
    const live = marks.filter((m) => !m.deleted), k = q.trim().toLowerCase(), finding = !!(k || color);
    const pages = new Map();
    for (const m of live) {
      if ((color && m.color !== color) || (k && !(m.text + (m.note || '') + m.title + m.url).toLowerCase().includes(k))) continue;
      if (!pages.has(m.url)) pages.set(m.url, { url: m.url, title: m.title, items: [], last: 0 });
      const p = pages.get(m.url); p.items.push(m); p.last = Math.max(p.last, m.createdAt);
    }
    const sorted = [...pages.values()].sort((a, b) => b.last - a.last);
    const count = Math.max(1, Math.ceil(sorted.length / size));
    at = Math.min(at, count);
    const wide = all || finding; // 搜索或筛选时直接展开结果
    const shown = sorted.slice((at - 1) * size, at * size);
    const isOpen = (p) => (wide ? !shut.has(p.url) : p.url === (open === undefined ? sorted[0].url : open));
    const focus = list.contains(document.activeElement) && document.activeElement.dataset.f; // 重画后把键盘焦点放回原处

    root.querySelectorAll('[data-c]').forEach((b) => { b.classList.toggle('on', b.dataset.c === color); b.setAttribute('aria-pressed', b.dataset.c === color); });
    root.querySelectorAll('[data-all]').forEach((b) => { b.classList.toggle('on', !!b.dataset.all === all); b.setAttribute('aria-pressed', !!b.dataset.all === all); });
    list.innerHTML = `<div class="list">${shown.map((p) => `
      <section class="page"><div class="head">
        <h2><button class="fold" data-f="fold ${esc(p.url)}" data-fold="${esc(p.url)}" aria-expanded="${isOpen(p)}">${NEXT}<span class="title">${esc(p.title)}</span>
          <span class="dots">${p.items.slice(0, 8).map((m) => `<i style="background:${COLORS[m.color]}"></i>`).join('')}</span>
          <span class="meta">${p.url.startsWith('file:') ? esc(t('localFile')) + ' · ' : ''}${day(p.last, t('dateLocale'))}</span></button></h2>
        <button class="icon" data-del-page="${esc(p.url)}" title="${esc(t('deletePage'))}" aria-label="${esc(t('deletePage'))}">${TRASH}</button></div>
      ${isOpen(p) ? `<div class="items"><a href="#" class="url" data-f="open ${esc(p.url)}" data-open="${esc(p.url)}" title="${esc(t('openPage'))}">${esc(readable(p.url))}${OUT}</a>
        ${p.items.sort((a, b) => a.pos - b.pos).map((m) => `<div class="item"><div class="body"><a href="#" class="text" style="background:${COLORS[m.color]}" data-f="${esc(m.id)}" data-open="${esc(p.url)}" data-id="${esc(m.id)}">${esc(m.text)}</a>${m.note ? `<div class="note">${NOTE}<span>${esc(m.note)}</span></div>` : ''}</div>
          <button class="icon" data-del="${esc(m.id)}" title="${esc(t('delete'))}" aria-label="${esc(t('delete'))}">${CLOSE}</button></div>`).join('')}</div>` : ''}
      </section>`).join('') || `<p class="empty">${esc(live.length ? t('noMatch') : t('empty'))}</p>`}</div>` + (sorted.length ? `
      <nav class="pager" aria-label="${esc(t('pager'))}"><span class="total">${esc(t('stats', (at - 1) * size + 1, Math.min(at * size, sorted.length), sorted.length))}</span>
        <div class="nums"><button data-f="prev" data-go="${at - 1}" title="${esc(t('prevPage'))}" aria-label="${esc(t('prevPage'))}"${at === 1 ? ' disabled' : ''}>${PREV}</button>
          ${pageNumbers(at, count).map((n) => (n ? `<button class="num" data-f="n${n}" data-go="${n}"${n === at ? ' aria-current="page"' : ''}>${n}</button>` : '<span class="gap">…</span>')).join('')}
          <button data-f="next" data-go="${at + 1}" title="${esc(t('nextPage'))}" aria-label="${esc(t('nextPage'))}"${at === count ? ' disabled' : ''}>${NEXT}</button>
          <span class="size"><select data-f="size" aria-label="${esc(t('perPage'))}">${SIZES.map((n) => `<option value="${n}"${n === size ? ' selected' : ''}>${esc(t('sizeOption', n))}</option>`).join('')}</select>${NEXT}</span></div></nav>` : '');
    if (focus) [...list.querySelectorAll('[data-f]')].find((el) => el.dataset.f === focus)?.focus();
  }
  const save = () => localStorage.setItem('whView', JSON.stringify({ all, size }));

  root.addEventListener('click', (e) => {
    const el = e.target.closest('button, a');
    if (!el) return;
    const d = el.dataset;
    if (el.id === 'action') return action.run(el, say);
    if ('open' in d) { e.preventDefault(); return onOpen(d.open, d.id); }
    if ('del' in d) return remove([d.del]);
    if ('delPage' in d) return remove(marks.filter((m) => !m.deleted && m.url === d.delPage).map((m) => m.id));
    if ('c' in d) { color = color === d.c ? '' : d.c; at = 1; shut.clear(); }
    else if ('all' in d) { all = !!d.all; shut.clear(); save(); }
    else if ('go' in d) { at = Number(d.go); root.scrollIntoView(); }
    else if ('fold' in d) {
      const was = el.getAttribute('aria-expanded') === 'true';
      if (all || q.trim() || color) shut[was ? 'add' : 'delete'](d.fold);
      else open = was ? '' : d.fold;
    } else return;
    draw();
  });
  $('#q').addEventListener('input', (e) => { q = e.target.value; at = 1; shut.clear(); draw(); });
  list.addEventListener('change', (e) => { if (e.target.matches('select')) { size = Number(e.target.value); at = 1; save(); draw(); } });

  return { update(next) { marks = next; draw(); } };
}
