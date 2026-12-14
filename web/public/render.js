// 标记页渲染：扩展内标记页和 Firebase 在线标记页共用。
export const COLORS = { yellow: '#ffe066', green: '#b2f2bb', blue: '#a5d8ff', pink: '#fcc2d7', orange: '#ffc078' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const day = (t) => new Date(t).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

export function render(root, marks, { q = '', color = '', onOpen, onDelete }) {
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
        <span class="meta">${p.url.startsWith('file:') ? '本地文件 · ' : ''}${p.items.length} 条 · ${day(p.last)}</span>
        <div class="url">${esc(decodeURI(p.url))}</div></header>
      ${p.items.sort((a, b) => a.pos - b.pos).map((m) => `
        <div class="item"><span class="chip" style="background:${COLORS[m.color]}"></span>
          <div class="body"><a href="#" class="text" data-open="${esc(p.url)}" data-id="${m.id}">${esc(m.text)}</a>${m.note ? `<div class="note">💬 ${esc(m.note)}</div>` : ''}</div>
          <button data-del="${m.id}" title="删除">×</button></div>`).join('')}
    </section>`).join('') : '<p class="empty">还没有划线。到任意网页选中文字，点颜色就能标。</p>';
  root.querySelectorAll('[data-open]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); onOpen(a.dataset.open, a.dataset.id); }));
  root.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => onDelete(b.dataset.del)));
  return { pages: sorted.length, marks: list.length };
}
