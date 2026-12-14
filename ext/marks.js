import { render, COLORS } from './render.js';
const $ = (id) => document.getElementById(id);
let color = '';
async function draw() {
  const all = Object.entries(await chrome.storage.local.get(null)).filter(([k]) => k.startsWith('m:')).map(([, v]) => v);
  const r = render($('list'), all, {
    q: $('q').value, color,
    onOpen: (url, id) => chrome.runtime.sendMessage({ type: 'open', url, id }),
    onDelete: async (id) => { const k = 'm:' + id; const m = (await chrome.storage.local.get(k))[k]; await chrome.storage.local.set({ [k]: { ...m, deleted: true, updatedAt: Date.now() } }); },
  });
  $('stat').textContent = `${r.pages} 个页面 · ${r.marks} 条划线`;
}
$('colors').innerHTML = `<button class="all on" data-c="">全部</button>` + Object.entries(COLORS).map(([c, v]) => `<button data-c="${c}" style="background:${v}" title="${c}"></button>`).join('');
$('colors').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; color = b.dataset.c; $('colors').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); draw(); });
$('q').addEventListener('input', draw);
$('sync').addEventListener('click', async () => { $('sync').textContent = '同步中…'; const r = await chrome.runtime.sendMessage({ type: 'sync' }); $('sync').textContent = r.ok ? '同步' : '同步（' + r.error + '）'; });
chrome.storage.onChanged.addListener(draw);
chrome.runtime.sendMessage({ type: 'sync' }).catch(() => {});
draw();
