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
used = set(re.findall(r"\bt\('(\w+)'", src)) | set(re.findall(r'data-i18n(?:-\w+)?="(\w+)"', src)) | set(re.findall(r'__MSG_(\w+)__', src))
check('用到的 key 都有文案，也没有多余的', used == msgs['en'].keys(), used ^ msgs['en'].keys())
for a, b in (('render.js', 'render.js'), ('marks.css', 'marks.css'), ('icons/icon128.png', 'icon128.png')):
    check(f'{b} 两份一致', (ROOT / 'ext' / a).read_bytes() == (ROOT / 'web/public' / b).read_bytes())
web_src = (ROOT / 'web/public/render.js').read_text() + (ROOT / 'web/public/index.html').read_text()
web_used = set(re.findall(r"\bt\('(\w+)'", web_src)) | set(re.findall(r'data-i18n(?:-\w+)?="(\w+)"', web_src))
zh_part, en_part = (ROOT / 'web/public/i18n.js').read_text().split('\n  en: {')
for l, part in (('中文', zh_part), ('英文', en_part)):
    keys = set(re.findall(r'^    (\w+): "', part, re.M))
    check(f'在线页{l}文案齐全，也没有多余的', keys == web_used | {'dateLocale'}, keys ^ (web_used | {'dateLocale'}))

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
TEXT = """() => [document.title, ...[...document.body.querySelectorAll('*:not(script):not(style)')].flatMap(e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data)), document.querySelector('#__wh_bar')?.textContent, ...[...document.querySelectorAll('[placeholder],[title],[aria-label]')].flatMap(e => [e.placeholder, e.title, e.getAttribute('aria-label')])].join('\\n')"""

def marks_page(ctx, base, go, lang):
    """标记页操作：手风琴 / 全部展开、筛选、翻页、按网页删除和撤销。造 24 个网页，第 n 个有 1~3 条划线。"""
    pg = go(f'{base}/marks.html')
    pg.evaluate("""() => { const all = {}, colors = ['yellow', 'green', 'blue', 'pink', 'orange'];
        for (let i = 0; i < 24; i++) for (let j = 0; j <= i % 3; j++) { const id = `t${i}-${j}`; all['m:' + id] = { id, url: `https://web.test/p${i}`, title: `Page ${i} <b>`, text: `text ${i}-${j}`, prefix: '', suffix: '', pos: j, color: colors[(i + j) % 5], note: j ? 'n' : '', createdAt: 1e12 + i, updatedAt: 1 }; }
        return chrome.storage.local.clear().then(() => chrome.storage.local.set({ ...all, 'm:bad': { ...all['m:t0-0'], id: 'bad', url: 'https://web.test/100%', createdAt: 1 } })); }""")
    pg.wait_for_timeout(300)
    rows, opened, page = (lambda: pg.locator('.page').count()), (lambda: pg.locator('.fold[aria-expanded=true]').count()), (lambda: pg.locator('.num[aria-current]').inner_text())
    ok = lambda name, cond, detail='': check(f'[{lang}] 标记页：{name}', cond, detail)
    ok('第一页 10 个网页，默认展开第一个', (rows(), opened()) == (10, 1), (rows(), opened()))
    pg.locator('.fold').nth(3).click()
    ok('手风琴：点开另一个会收起前一个', opened() == 1 and pg.locator('.fold').nth(3).get_attribute('aria-expanded') == 'true')
    pg.locator('.fold').nth(3).click(); ok('手风琴：再点一次收起', opened() == 0)
    if SHOTS: pg.locator('.fold').nth(0).click(); pg.set_viewport_size({'width': 390, 'height': 800}); pg.screenshot(path=SHOTS / f'{lang}-标记页（手机宽）.png'); pg.set_viewport_size({'width': 1280, 'height': 1000}); pg.screenshot(path=SHOTS / f'{lang}-标记页（列表）.png')
    pg.click('[data-all="1"]'); ok('全部展开', opened() == 10)
    pg.reload(); pg.wait_for_timeout(300); ok('刷新后记住全部展开', opened() == 10)
    pg.click('[data-f=next]'); ok('下一页', page() == '2')
    pg.click('[data-f=next]'); ok('最后一页显示剩下 5 个，不能再往后', (page(), rows(), pg.locator('[data-f=next]').is_disabled()) == ('3', 5, True), (page(), rows()))
    ok('网址带不合法的 % 也能显示', 'https://web.test/100%' in pg.inner_text('#list'))
    pg.click('[data-f=prev]'); ok('上一页', page() == '2')
    ok('显示当前范围和总数', pg.inner_text('.pager .total') in ('显示第 11–20 个网页，共 25 个', 'Showing web pages 11–20 of 25'), pg.inner_text('.pager .total'))
    pg.select_option('.pager select', '50'); ok('每页 50 个：一页显示全部', (page(), rows()) == ('1', 25), (page(), rows()))
    pg.click('[data-all=""]')
    pg.fill('#q', 'text 23-'); ok('搜索后自动展开结果', (rows(), opened()) == (1, 1))
    count = lambda: pg.evaluate("chrome.storage.local.get(null).then(a => Object.values(a).filter(m => m.url === 'https://web.test/p23' && !m.deleted).length)")
    pg.fill('#q', 'text 23-1'); pg.click('[data-del-page]'); pg.wait_for_timeout(300)
    ok('一键删除网页的全部划线，包括被筛掉的', count() == 0, count())
    if SHOTS: pg.fill('#q', ''); pg.screenshot(path=SHOTS / f'{lang}-标记页（删除后）.png')
    pg.click('#toast button'); pg.wait_for_timeout(300); ok('撤销后全部恢复', count() == 3, count())
    pg.fill('#q', ''); pg.click('[data-c=pink]'); ok('按颜色筛选', 0 < rows() < 25 and opened() == rows())
    pg.click('[data-c=pink]'); ok('再点一次取消筛选', rows() == 25)
    pg.evaluate("() => chrome.storage.local.set(Object.fromEntries([...Array(425).keys()].map((i) => ['m:x' + i, { id: 'x' + i, url: `https://web.test/x${i}`, title: `More ${i}`, text: 'more', prefix: '', suffix: '', pos: 0, color: 'green', note: '', createdAt: 2, updatedAt: 1 }])))")
    pg.wait_for_timeout(300); pg.select_option('.pager select', '10')
    nums = lambda: ' '.join(pg.locator('.num, .gap').all_inner_texts())
    ok('页码多时用省略号，第一页不能往前', (nums(), pg.locator('[data-f=prev]').is_disabled()) == ('1 2 3 4 5 … 45', True), nums())
    if SHOTS: pg.locator('.pager').screenshot(path=SHOTS / f'{lang}-翻页器.png')
    for n, want in ((5, '1 … 4 5 6 … 45'), (45, '1 … 41 42 43 44 45')): pg.click(f'[data-f=n{n}]'); ok(f'跳到第 {n} 页', (page(), nums()) == (str(n), want), nums())
    if SHOTS: pg.set_viewport_size({'width': 390, 'height': 800}); pg.locator('.pager').screenshot(path=SHOTS / f'{lang}-翻页器（手机宽）.png')
    pg.close()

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

        pop = go(f'{base}/popup.html'); pop.set_viewport_size({'width': 320, 'height': 440})
        verify(pop, '弹窗', ('用 Google 登录', 'Sign in with Google'))
        pop.click('#tab-email')
        check(f'[{lang}] 弹窗：切到邮箱登录', pop.locator('#email').is_visible() and not pop.locator('#google').is_visible())
        verify(pop, '弹窗（邮箱）', ('还没有账号', 'No account?'))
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
        verify(go(f'{base}/marks.html'), '标记页', ('显示第 1–1 个网页，共 1 个', 'Showing web pages 1–1 of 1'))
        if lang != 'ja': marks_page(ctx, base, go, lang)

        verify(go('https://web.test/'), '在线页（登录）', ('用 Google 登录', 'Sign in with Google'))
        verify(go('https://web.test/#in'), '在线页（划线）', ('显示第 1–1 个网页，共 1 个', 'Showing web pages 1–1 of 1'))
        check(f'[{lang}] 没有页面 JS 异常', not errors, errors)
        ctx.close(); shutil.rmtree(tmp, ignore_errors=True)

print(f'\n{sum(results)}/{len(results)} passed')
sys.exit(0 if all(results) else 1)
