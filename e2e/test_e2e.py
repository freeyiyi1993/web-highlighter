"""端到端自测：真实加载插件（无头 Chromium），走一遍登录、交接、划线、同步、开关。

用法：python e2e/test_e2e.py [ext 目录]
需要 playwright（pip install playwright && playwright install chromium）和 ext/config.js。
会在 Firebase 里建一个临时邮箱账号，跑完删掉它的划线和账号本身。
Google 账号弹窗在无头浏览器里登不了；Google 登录和邮箱登录交给插件走的是同一段代码（onMessageExternal），这里用邮箱登录覆盖。
"""
import json, re, shutil, sys, tempfile, time, urllib.request, uuid
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
EXT = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'ext').resolve()
cfg = (EXT / 'config.js').read_text()
API_KEY = re.search(r"apiKey:\s*'([^']+)'", cfg).group(1)
PROJECT = re.search(r"projectId:\s*'([^']+)'", cfg).group(1)
WEB = re.search(r"webUrl\s*=\s*'([^']+)'", cfg).group(1)
FS = f'https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents'
EMAIL, PW = f'e2e-{int(time.time())}-{uuid.uuid4().hex[:6]}@example.com', 'e2e-pass-123456'

results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  — {detail}' if detail and not ok else ''))

def rest(url, body=None, token=None, method=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, method=method)
    req.add_header('Content-Type', 'application/json')
    if token: req.add_header('Authorization', f'Bearer {token}')
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')

def signin_rest():
    return rest(f'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={API_KEY}',
                {'email': EMAIL, 'password': PW, 'returnSecureToken': True})[1]

def remote_marks(tok, uid):
    return rest(f'{FS}/users/{uid}/marks?pageSize=300', token=tok)[1].get('documents', [])

ART_URL = 'https://e2e.test/article.html'  # 路由拦截出来的假网页（file:// 需要手动开「允许访问文件网址」，测不了）
ARTICLE = '<!doctype html><html><head><meta charset="utf-8"><title>E2E 文章</title></head><body><p id="p">第一句是普通内容。这是要划线的关键句子。最后一句。</p></body></html>'

ud = tempfile.mkdtemp()
uid = tok = None
try:
    with sync_playwright() as pw:
        ctx = pw.chromium.launch_persistent_context(ud, channel='chromium', headless=True,
            args=[f'--disable-extensions-except={EXT}', f'--load-extension={EXT}'])
        ctx.route(ART_URL, lambda r: r.fulfill(status=200, content_type='text/html; charset=utf-8', body=ARTICLE))
        sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker', timeout=15000)
        ext_id = sw.url.split('/')[2]
        errors = []
        def watch(pg, tag): pg.on('pageerror', lambda e: errors.append(f'{tag}: {e}'))
        status = lambda pg: pg.evaluate("chrome.runtime.sendMessage({type:'status'})")

        # 1. 弹窗：未登录时能看到登录按钮
        pop = ctx.new_page(); watch(pop, 'popup')
        pop.goto(f'chrome-extension://{ext_id}/popup.html'); pop.wait_for_timeout(800)
        google = pop.locator('#google').is_visible()
        pop.click('#tab-email')
        check('弹窗未登录：Google 和邮箱两种登录可切换', google and pop.locator('#email').is_visible())

        # 2. 弹窗邮箱注册 → 插件拿到有效令牌并同步成功
        pop.fill('#email', EMAIL); pop.fill('#pw', PW); pop.click('#signup'); pop.wait_for_timeout(3000)
        s = status(pop)
        check('弹窗注册后插件显示已登录', s.get('email') == EMAIL, json.dumps(s, ensure_ascii=False))
        check('弹窗注册后无报错', pop.locator('#msg').inner_text().strip() == '', pop.locator('#msg').inner_text())
        r = pop.evaluate("chrome.runtime.sendMessage({type:'sync'})")
        check('邮箱登录后立即同步成功', r.get('ok'), json.dumps(r, ensure_ascii=False))
        j = signin_rest(); uid, tok = j['localId'], j['idToken']

        # 3. 退出 → 回到未登录
        pop.evaluate("chrome.runtime.sendMessage({type:'signout'})")
        check('退出后插件为未登录', not status(pop).get('email'))

        # 4. 在线页 ?ext= 登录 → 交给插件（Google 登录走同一段交接代码）
        web = ctx.new_page(); watch(web, 'web')
        web.goto(f'{WEB}/?ext={ext_id}'); web.wait_for_selector('#login:not([hidden])', timeout=15000)
        web.click('#tab-email'); web.fill('#email', EMAIL); web.fill('#pw', PW); web.click('#go')
        try: web.wait_for_selector('#extok:not([hidden])', timeout=15000); ok = True
        except Exception: ok = False
        check('在线页登录后显示「插件已登录」', ok, web.evaluate("document.getElementById('err').textContent"))
        s = status(pop)
        check('交接后插件显示已登录', s.get('email') == EMAIL, json.dumps(s, ensure_ascii=False))
        r = pop.evaluate("chrome.runtime.sendMessage({type:'sync'})")
        check('交接后同步成功（令牌有效）', r.get('ok'), json.dumps(r, ensure_ascii=False))
        # 模拟令牌过期：插件应自动换新而不是报 401
        pop.evaluate("(async()=>{const {auth}=await chrome.storage.local.get('auth');await chrome.storage.local.set({auth:{...auth,expiresAt:0}})})()")
        r = pop.evaluate("chrome.runtime.sendMessage({type:'sync'})")
        check('令牌过期后自动续期并同步成功', r.get('ok'), json.dumps(r, ensure_ascii=False))

        # 5. 在网页上划线 → 自动推到云端
        art = ctx.new_page(); watch(art, 'article')
        art.goto(ART_URL); art.wait_for_timeout(800)
        art.evaluate("""() => { const t = document.getElementById('p').firstChild, s = t.data.indexOf('这是要划线的关键句子');
            const r = document.createRange(); r.setStart(t, s); r.setEnd(t, s + 10);
            const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }""")
        art.dispatch_event('#p', 'mouseup'); art.wait_for_timeout(500)
        art.wait_for_selector('#__wh_bar button[data-c="yellow"]', timeout=3000)
        art.dispatch_event('#__wh_bar button[data-c="yellow"]', 'mousedown')
        art.wait_for_selector('#__wh_bar textarea', timeout=3000)  # 划完紧接着弹评论框
        art.fill('#__wh_bar textarea', 'E2E 评论'); art.press('#__wh_bar textarea', 'Enter'); art.wait_for_timeout(5000)
        check('页面上出现划线', art.locator('mark').count() >= 1)
        docs = remote_marks(tok, uid)
        hit = [d['fields'] for d in docs if d['fields'].get('text', {}).get('stringValue') == '这是要划线的关键句子']
        check('划线已推到云端', hit, f'{len(docs)} docs')
        check('评论已推到云端', hit and hit[0].get('note', {}).get('stringValue') == 'E2E 评论', json.dumps(hit, ensure_ascii=False)[:200])

        # 5b. 竞态压测：10 条划线各自「新建 → 马上改评论」，云端必须都是最新评论
        pop.evaluate("""async () => { for (let i = 0; i < 10; i++) { const t = Date.now(), m = {id:'race'+i,url:'https://e2e.test/race',title:'race',text:'r'+i,prefix:'',suffix:'',pos:i,color:'blue',note:'',createdAt:t,updatedAt:t};
            await chrome.storage.local.set({['m:race'+i]: m}); await chrome.storage.local.set({['m:race'+i]: {...m, note:'n'+i, updatedAt:t+1}}); } }""")
        pop.wait_for_timeout(6000)
        notes = {d['fields']['id']['stringValue']: d['fields'].get('note', {}).get('stringValue') for d in remote_marks(tok, uid) if d['fields']['id']['stringValue'].startswith('race')}
        bad = {k: v for k, v in notes.items() if v != 'n' + k[4:]}
        check('连续改评论：云端 10/10 是最新版本', len(notes) == 10 and not bad, f'{len(notes)} 条, 旧版本覆盖: {bad}')

        # 6. 重新打开页面 → 划线恢复
        art.reload(); art.wait_for_timeout(1500)
        check('重开页面划线自动恢复', art.locator('mark').count() >= 1)

        # 7. 在线页能看到这条划线
        web2 = ctx.new_page(); watch(web2, 'web2')
        web2.goto(WEB); web2.wait_for_timeout(5000)
        if web2.locator('#login').is_visible():
            web2.click('#tab-email'); web2.fill('#email', EMAIL); web2.fill('#pw', PW); web2.click('#go'); web2.wait_for_timeout(5000)
        web2.click('[data-all="1"]')  # 默认只展开最近划线的网页，先全部展开
        check('在线标记页显示云端划线', '这是要划线的关键句子' in web2.evaluate('document.body.innerText'))

        # 8. 关掉同步 → 新划线不再上传
        pop.reload(); pop.wait_for_timeout(800)
        pop.evaluate("chrome.runtime.sendMessage({type:'setSync', on:false})")
        before = len(remote_marks(tok, uid))
        pop.evaluate("chrome.storage.local.set({'m:offline1':{id:'offline1',url:'https://example.com/',title:'x',text:'离线',prefix:'',suffix:'',pos:0,color:'yellow',note:'',createdAt:Date.now(),updatedAt:Date.now()}})")
        pop.wait_for_timeout(2500)
        check('关闭同步后不上传', len(remote_marks(tok, uid)) == before)

        check('全程没有页面 JS 异常', not errors, '; '.join(errors[:3]))
        ctx.close()
finally:
    if not tok:
        j = signin_rest(); uid, tok = j.get('localId'), j.get('idToken')
    if tok:
        for d in remote_marks(tok, uid): rest(f"https://firestore.googleapis.com/v1/{d['name']}", token=tok, method='DELETE')
        rest(f'https://identitytoolkit.googleapis.com/v1/accounts:delete?key={API_KEY}', {'idToken': tok})
        print(f'cleanup: 已删除测试账号 {EMAIL} 及其划线')
    shutil.rmtree(ud, ignore_errors=True)

failed = [n for n, ok in results if not ok]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
