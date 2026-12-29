const $ = (id) => document.getElementById(id);
const send = (m) => chrome.runtime.sendMessage(m);
async function refresh() {
  const s = await send({ type: 'status' });
  $('syncbox').checked = s.syncEnabled;
  $('in').hidden = !s.syncEnabled || !s.email; $('out-box').hidden = !s.syncEnabled || !!s.email;
  $('who').textContent = s.email || '';
  $('last').textContent = s.lastSync ? t('lastSync', new Date(s.lastSync).toLocaleString(t('dateLocale'))) : '';
  $('web').onclick = () => chrome.tabs.create({ url: s.webUrl });
}
async function auth(type) {
  $('msg').textContent = '';
  const r = await send({ type, email: $('email').value.trim(), password: $('pw').value });
  if (!r.ok) $('msg').textContent = r.error; $('syncbox').onchange = async () => { const r = await send({ type: 'setSync', on: $('syncbox').checked }); $('msg').textContent = r.ok ? '' : r.error; refresh(); };
refresh();
}
$('open').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('marks.html') });
$('google').onclick = async () => { const s = await send({ type: 'status' }); chrome.tabs.create({ url: `${s.webUrl}/?ext=${chrome.runtime.id}` }); window.close(); };
$('signin').onclick = () => auth('signin');
$('signup').onclick = () => auth('signup');
$('out').onclick = async () => { await send({ type: 'signout' }); refresh(); };
$('sync').onclick = async () => { const r = await send({ type: 'sync' }); $('msg').textContent = r.ok ? t('synced', r.pulled, r.pushed) : r.error; refresh(); };
$('syncbox').onchange = async () => { const r = await send({ type: 'setSync', on: $('syncbox').checked }); $('msg').textContent = r.ok ? '' : r.error; refresh(); };
refresh();
