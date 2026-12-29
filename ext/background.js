// 后台：打开标记页 / 跳转到某条划线 / 登录后与 Firestore 双向同步（REST，无需打包 SDK）。
import { firebaseConfig as C, webUrl } from './config.js';

const FS = `https://firestore.googleapis.com/v1/projects/${C.projectId}/databases/(default)/documents`;
const t = (key) => chrome.i18n.getMessage(key); // 文案在 _locales/
const pulling = new Set(); // 正在从云端写回本地的 id，避免回推

// ---------- 登录 ----------
async function authCall(path, body) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/${path}?key=${C.apiKey}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || r.status);
  return j;
}
async function saveSession(j) {
  const auth = { uid: j.localId || j.user_id, email: j.email, idToken: j.idToken || j.id_token,
    refreshToken: j.refreshToken || j.refresh_token, expiresAt: Date.now() + (Number(j.expiresIn ?? j.expires_in) - 60) * 1000 };
  await chrome.storage.local.set({ auth });
  return auth;
}
const syncOn = async () => (await chrome.storage.local.get('syncEnabled')).syncEnabled !== false;

async function token() {
  let { auth } = await chrome.storage.local.get('auth');
  if (!auth) return null;
  if (!auth.idToken || !(Date.now() < auth.expiresAt)) { // 没有 idToken 或过期时间异常（NaN / null）也当过期，去换新
    const r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${C.apiKey}`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(auth.refreshToken)}`,
    });
    const j = await r.json();
    if (!r.ok) { await chrome.storage.local.remove('auth'); return null; }
    auth = await saveSession({ ...j, email: auth.email });
  }
  return auth;
}

// ---------- Firestore 编解码 ----------
const enc = (m) => ({ fields: Object.fromEntries(Object.entries(m).map(([k, v]) => [k,
  typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) }])) });
const dec = (doc) => Object.fromEntries(Object.entries(doc.fields || {}).map(([k, v]) => [k,
  'integerValue' in v ? Number(v.integerValue) : 'booleanValue' in v ? v.booleanValue : v.stringValue]));

// 同一条划线的上传排队执行：新建 + 立刻写评论会连发两次，并发时旧版本可能后到，把评论覆盖掉
const queue = new Map(); // id -> 该条最后一次上传的 promise
function push(m) {
  const p = (queue.get(m.id) || Promise.resolve()).then(() => pushNow(m));
  const tail = p.catch(() => {});
  queue.set(m.id, tail);
  tail.then(() => queue.get(m.id) === tail && queue.delete(m.id));
  return p;
}

async function pushNow(m) {
  if (!(await syncOn())) return;
  const a = await token();
  if (!a) return;
  await fetch(`${FS}/users/${a.uid}/marks/${m.id}`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${a.idToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify(enc(m)),
  });
}

async function sync() {
  if (!(await syncOn())) return { ok: false, error: t('errSyncOff') };
  const a = await token();
  if (!a) return { ok: false, error: t('errSignedOut') };
  const remote = new Map();
  let pageToken = '';
  do {
    const r = await fetch(`${FS}/users/${a.uid}/marks?pageSize=300${pageToken ? '&pageToken=' + pageToken : ''}`, { headers: { Authorization: `Bearer ${a.idToken}` } });
    const j = await r.json();
    if (!r.ok) return { ok: false, error: j.error?.message || r.status };
    for (const d of j.documents || []) { const m = dec(d); remote.set(m.id, m); }
    pageToken = j.nextPageToken || '';
  } while (pageToken);

  const local = Object.fromEntries(Object.entries(await chrome.storage.local.get(null)).filter(([k]) => k.startsWith('m:')).map(([, v]) => [v.id, v]));
  const toLocal = {}, toRemote = [];
  for (const [id, r] of remote) if (!local[id] || r.updatedAt > local[id].updatedAt) { toLocal['m:' + id] = r; pulling.add(id); }
  for (const [id, l] of Object.entries(local)) if (!remote.has(id) || l.updatedAt > remote.get(id).updatedAt) toRemote.push(l);
  await chrome.storage.local.set(toLocal);
  await Promise.all(toRemote.map(push));
  await chrome.storage.local.set({ lastSync: Date.now() });
  return { ok: true, pulled: Object.keys(toLocal).length, pushed: toRemote.length };
}

// 本地有改动 → 推上去
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  for (const [k, { newValue }] of Object.entries(changes)) {
    if (!k.startsWith('m:') || !newValue) continue;
    if (pulling.delete(newValue.id)) continue;
    push(newValue).catch(() => {});
  }
});

// ---------- 打开 ----------
async function openMark(url, id) {
  const [existing] = await chrome.tabs.query({ url: url.replace(/#.*/, '') }).catch(() => []);
  const tab = existing ? await chrome.tabs.update(existing.id, { active: true }) : await chrome.tabs.create({ url });
  const send = () => chrome.tabs.sendMessage(tab.id, { type: 'scrollTo', id }).catch(() => {});
  if (existing && existing.status === 'complete') return send();
  const l = (tabId, info) => { if (tabId === tab.id && info.status === 'complete') { chrome.tabs.onUpdated.removeListener(l); setTimeout(send, 300); } };
  chrome.tabs.onUpdated.addListener(l);
}

chrome.runtime.onMessage.addListener((msg, _s, reply) => {
  (async () => {
    try {
      if (msg.type === 'open') return openMark(msg.url, msg.id);
      if (msg.type === 'signin' || msg.type === 'signup') {
        const j = await authCall(msg.type === 'signup' ? 'accounts:signUp' : 'accounts:signInWithPassword',
          { email: msg.email, password: msg.password, returnSecureToken: true });
        await saveSession(j);
        await chrome.storage.local.set({ syncEnabled: true }); // 登录就是为了同步；要只存本机，登录后再关
        return { ok: true, ...(await sync()) };
      }
      if (msg.type === 'signout') { await chrome.storage.local.remove('auth'); return { ok: true }; }
      if (msg.type === 'sync') return await sync();
      if (msg.type === 'status') { const a = await token(); const { lastSync } = await chrome.storage.local.get('lastSync'); return { email: a?.email, lastSync, webUrl, syncEnabled: await syncOn() }; }
      if (msg.type === 'setSync') { await chrome.storage.local.set({ syncEnabled: msg.on }); return msg.on ? await sync() : { ok: true }; }
    } catch (e) { return { ok: false, error: String(e.message || e) }; }
  })().then(reply);
  return true;
});

// 在线页面用 Google 登录后，把会话交给插件（只认我们自己的域名）
chrome.runtime.onMessageExternal.addListener((msg, sender, reply) => {
  if (sender.origin !== webUrl || msg.type !== 'session') return;
  (async () => {
    await saveSession({ localId: msg.uid, email: msg.email, refreshToken: msg.refreshToken, expiresIn: 0 });
    await chrome.storage.local.set({ syncEnabled: true });
    if (!(await token())) return { ok: false, error: t('errSession') };
    return { ok: true, ...(await sync()) };
  })().catch((e) => ({ ok: false, error: String(e.message || e) })).then(reply);
  return true;
});

const openMarksPage = () => chrome.tabs.create({ url: chrome.runtime.getURL('marks.html') });
chrome.commands.onCommand.addListener((c) => c === 'open-marks' && openMarksPage());
chrome.runtime.onStartup.addListener(() => sync().catch(() => {}));
