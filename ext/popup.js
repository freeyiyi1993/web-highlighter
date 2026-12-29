const $ = (id) => document.getElementById(id);
const send = (m) => chrome.runtime.sendMessage(m);
const show = (r) => ($('msg').textContent = r.ok ? '' : r.error);
function when(ts) { // 今天只显示时间，更早的带上日期
  const d = new Date(ts), time = { hour: 'numeric', minute: '2-digit' };
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString(t('dateLocale'), time) : d.toLocaleString(t('dateLocale'), { month: '2-digit', day: '2-digit', ...time });
}
async function refresh() {
  const s = await send({ type: 'status' });
  $('in').hidden = !s.email; $('out-box').hidden = !!s.email;
  $('syncbox').checked = s.syncEnabled; $('sync').hidden = !s.syncEnabled;
  $('who').textContent = s.email || '';
  $('last').textContent = !s.syncEnabled ? t('localOnly') : s.lastSync ? t('lastSync', when(s.lastSync)) : '';
  $('web').onclick = () => chrome.tabs.create({ url: s.webUrl });
}
function tab(name) {
  for (const n of ['google', 'email']) {
    $('tab-' + n).classList.toggle('on', n === name);
    $('tab-' + n).setAttribute('aria-selected', n === name);
    $('pane-' + n).hidden = n !== name;
  }
  $('msg').textContent = '';
}
async function auth(type) {
  $('msg').textContent = '';
  show(await send({ type, email: $('email').value.trim(), password: $('pw').value }));
  refresh();
}
$('tab-google').onclick = () => tab('google');
$('tab-email').onclick = () => { tab('email'); $('email').focus(); };
$('open').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('marks.html') });
$('google').onclick = async () => { const s = await send({ type: 'status' }); chrome.tabs.create({ url: `${s.webUrl}/?ext=${chrome.runtime.id}` }); window.close(); };
$('pane-email').onsubmit = (e) => { e.preventDefault(); auth('signin'); };
$('signup').onclick = () => auth('signup');
$('out').onclick = async () => { await send({ type: 'signout' }); $('msg').textContent = ''; refresh(); };
$('sync').onclick = async () => { $('sync').classList.add('busy'); show(await send({ type: 'sync' })); $('sync').classList.remove('busy'); refresh(); };
$('syncbox').onchange = async () => { show(await send({ type: 'setSync', on: $('syncbox').checked })); refresh(); };
tab('google');
refresh();
