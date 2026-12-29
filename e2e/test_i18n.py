"""界面语言自测：分别用中文、英文、日文 Chromium 加载插件，检查弹窗、划线面板、标记页、在线页的文字。

用法：python e2e/test_i18n.py [截图目录]
可用环境变量 CHROMIUM 指定浏览器路径。
不需要 Firebase 配置，也不联网：用的是临时的假 config.js，在线页的 Firebase SDK 用空壳代替。
"""
import json, os, re, shutil, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
HAN = re.compile(r'[\u4e00-\u9fff]')
results = []
def check(name, ok, detail=''):
    results.append(bool(ok))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  — {detail}' if detail and not ok else ''))

# 1. 两种语言的文案一一对应，代码里用到的 key 都存在
msgs = {l: json.loads((ROOT / f'ext/_locales/{l}/messages.json').read_text()) for l in ('zh_CN', 'en')}
check('插件中英文文案 key 一致', msgs['zh_CN'].keys() == msgs['en'].keys(), msgs['zh_CN'].keys() ^ msgs['en'].keys())
src = '\n'.join(p.read_text() for p in (ROOT / 'ext').glob('*') if p.suffix in ('.js', '.html', '.json') and p.name != 'config.js')
used = set(re.findall(r"\bt\('(\w+)'", src)) | set(re.findall(r'data-i18n(?:-placeholder)?="(\w+)"', src)) | set(re.findall(r'__MSG_(\w+)__', src))
check('用到的 key 都有文案，也没有多余的', used == msgs['en'].keys(), used ^ msgs['en'].keys())
check('render.js 两份一致', (ROOT / 'ext/render.js').read_text() == (ROOT / 'web/public/render.js').read_text())

SDK = {
    'app': 'export const initializeApp = () => ({});',
    'auth': 'export const getAuth=()=>({}),onAuthStateChanged=(a,cb)=>cb(location.hash==="#in"?{uid:"u"}:null),signInWithEmailAndPassword=0,signInWithPopup=0,signOut=0;export class GoogleAuthProvider{}',
    'firestore': 'const m={id:"1",url:"file:///a.html",title:"Page",text:"hello",note:"",color:"blue",pos:0,createdAt:1,updatedAt:1};export const getFirestore=0,collection=()=>0,doc=0,updateDoc=0,onSnapshot=(c,cb)=>{cb({docs:[{data:()=>m}]});return()=>{}};'.replace('getFirestore=0', 'getFirestore=()=>0'),
}
def web_route(r):
    u = r.request.url
    if 'gstatic' in u: return r.fulfill(content_type='text/javascript', body=SDK[re.search(r'firebase-(\w+)\.js', u).group(1)])
    if 'init.json' in u: return r.fulfill(json={})
    if u.startswith('https://web.test/article'): return r.fulfill(content_type='text/html', body='<title>Page</title><body style="padding:120px"><p id="p">An important sentence.</p>')
    f = ROOT / 'web/public' / (u.split('web.test/')[1].split('#')[0] or 'index.html')
    return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)

# 页面上所有可见或待显示的文字，包括占位符、悬停提示和标题
TEXT = """() => [document.title, ...[...document.body.querySelectorAll('*:not(script):not(style)')].flatMap(e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data)), document.querySelector('#__wh_bar')?.textContent, ...[...document.querySelectorAll('[placeholder],[title]')].flatMap(e => [e.placeholder, e.title])].join('\\n')"""

with sync_playwright() as pw:
    for lang, zh in (('zh-CN', True), ('en-US', False), ('ja', False)):
        tmp = Path(tempfile.mkdtemp())
        shutil.copytree(ROOT / 'ext', tmp / 'ext')
        shutil.copy(ROOT / 'ext/config.example.js', tmp / 'ext/config.js')
        ctx = pw.chromium.launch_persistent_context(tmp / 'ud', headless=True, locale=lang,
            **({'executable_path': os.environ['CHROMIUM']} if os.environ.get('CHROMIUM') else {'channel': 'chromium'}), device_scale_factor=2,
            env={**os.environ, 'LANGUAGE': lang.replace('-', '_')},
            args=[f'--lang={lang}', f'--disable-extensions-except={tmp / "ext"}', f'--load-extension={tmp / "ext"}'])
        ctx.route(re.compile(r'https://(web\.test|www\.gstatic\.com)/'), web_route)
        sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker', timeout=15000)
        base, errors = sw.url.rsplit('/', 1)[0], []
        def go(url):
            pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.goto(url); pg.wait_for_timeout(500); return pg
        def verify(pg, name, sample):
            text = pg.evaluate(TEXT)
            check(f'[{lang}] {name}', sample[0 if zh else 1] in text and (zh or not HAN.search(text)), text)
            if SHOTS: pg.screenshot(path=SHOTS / f'{lang}-{name}.png')

        pop = go(f'{base}/popup.html'); pop.set_viewport_size({'width': 288, 'height': 420})
        verify(pop, '弹窗', ('用 Google 登录', 'Sign in with Google'))
        name = pop.evaluate('chrome.runtime.getManifest().name')
        check(f'[{lang}] 插件名称', name == ('划线标注 Web Highlighter' if zh else 'Web Highlighter'), name)
        r = pop.evaluate("chrome.runtime.sendMessage({type:'sync'})")
        check(f'[{lang}] 后台报错文字', r['error'] == ('未登录' if zh else 'Not signed in'), r)
        verify(go(f'{base}/marks.html'), '标记页（空）', ('还没有划线', 'No highlights yet'))

        art = go('https://web.test/article')
        art.evaluate("getSelection().selectAllChildren(document.getElementById('p'))")
        art.dispatch_event('#p', 'mouseup')
        art.dispatch_event('#__wh_bar button[data-c="yellow"]', 'mousedown')
        art.wait_for_selector('#__wh_bar textarea')
        verify(art, '划线面板', ('写点评论', 'Add a comment'))
        art.fill('#__wh_bar textarea', 'note'); art.press('#__wh_bar textarea', 'Enter'); art.wait_for_timeout(300)
        verify(go(f'{base}/marks.html'), '标记页', ('1 个页面 · 1 条划线', 'Pages: 1 · Highlights: 1'))

        verify(go('https://web.test/'), '在线页（登录）', ('或用邮箱登录', 'or sign in with email'))
        verify(go('https://web.test/#in'), '在线页（划线）', ('本地文件 · 1 条', 'Local file · Highlights: 1'))
        check(f'[{lang}] 没有页面 JS 异常', not errors, errors)
        ctx.close(); shutil.rmtree(tmp, ignore_errors=True)

print(f'\n{sum(results)}/{len(results)} passed')
sys.exit(0 if all(results) else 1)
