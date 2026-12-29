import { mountMarks, ICONS } from './render.js';
const view = mountMarks(document.getElementById('app'), {
  t, icon: 'icons/icon128.png',
  action: { icon: ICONS.sync, label: t('syncNow'), run: async (btn, say) => {
    btn.classList.add('busy');
    const r = await chrome.runtime.sendMessage({ type: 'sync' }).catch((e) => ({ ok: false, error: e.message }));
    btn.classList.remove('busy');
    say(r.ok ? t('syncDone') : t('syncFailed', r.error));
  } },
  onOpen: (url, id) => chrome.runtime.sendMessage({ type: 'open', url, id }),
  onDelete: async (ids, deleted) => {
    const cur = await chrome.storage.local.get(ids.map((id) => 'm:' + id)), now = Date.now();
    await chrome.storage.local.set(Object.fromEntries(Object.entries(cur).map(([k, m]) => [k, { ...m, deleted, updatedAt: now }])));
  },
});
async function draw() {
  view.update(Object.entries(await chrome.storage.local.get(null)).filter(([k]) => k.startsWith('m:')).map(([, v]) => v));
}
chrome.storage.onChanged.addListener(draw);
chrome.runtime.sendMessage({ type: 'sync' }).catch(() => {});
draw();
