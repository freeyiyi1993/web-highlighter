// 标记页渲染：扩展内标记页和 Firebase 在线标记页共用。t(key, ...args) 由调用方传入，取当前语言的文案。
export const COLORS = { yellow: '#ffe066', green: '#b2f2bb', blue: '#a5d8ff', pink: '#fcc2d7', orange: '#ffc078' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const day = (ts, locale) => new Date(ts).toLocaleString(locale, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

export function render(root, marks, { t, q = '', color = '', onOpen, onDelete }) {
  const list = marks.filter((m) => !m.deleted && (!color || m.color === color) &&
    (!q || (m.text + (m.note || '') + m.title + m.url).toLowerCase().includes(q.toLowerCase())));
  const pages = new Map();
  for (const m of list) {
    if (!pages.has(m.url)) pages.set(m.url, { url: m.url, title: m.title, items: [], last: 0 });
    const p = pages.get(m.url); p.items.push(m); p.last = Math.max(p.last, m.createdAt);
  }
  const sorted = [...pages.values()].sort((a, b) => b.last - a.last);
  root.innerHTML = sorted.length ? sorted.map((p) => `
    <section class="page">
      <header><a href="#" data-open="${esc(p.url)}">${esc(p.title)}</a>
        <span class="meta">${p.url.startsWith('file:') ? t('localFile') + ' · ' : ''}${t('markCount', p.items.length)} · ${day(p.last, t('dateLocale'))}</span>
        <div class="url">${esc(decodeURI(p.url))}</div></header>
      ${p.items.sort((a, b) => a.pos - b.pos).map((m) => `
        <div class="item"><span class="chip" style="background:${COLORS[m.color]}"></span>
          <div class="body"><a href="#" class="text" data-open="${esc(p.url)}" data-id="${m.id}">${esc(m.text)}</a>${m.note ? `<div class="note">💬 ${esc(m.note)}</div>` : ''}</div>
          <button data-del="${m.id}" title="${t('delete')}">×</button></div>`).join('')}
    </section>`).join('') : `<p class="empty">${t('empty')}</p>`;
  root.querySelectorAll('[data-open]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); onOpen(a.dataset.open, a.dataset.id); }));
  root.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => onDelete(b.dataset.del)));
  return { pages: sorted.length, marks: list.length };
}
