// 在线标记页的界面语言：浏览器首选语言是中文就用中文，其它用英文。
const STRINGS = {
  zh: {
    dateLocale: "zh-CN",
    delete: "删除",
    myMarks: "我的划线",
    searchPlaceholder: "搜索文字 / 评论 / 标题 / 网址",
    all: "全部",
    stats: "$1 个页面 · $2 条划线",
    localFile: "本地文件",
    markCount: "$1 条",
    empty: "还没有划线。到任意网页选中文字，点颜色就能标。",
    googleSignIn: "用 Google 登录",
    email: "邮箱",
    signIn: "登录",
    title: "我的划线 · 在线",
    orEmail: "或用邮箱登录",
    password: "密码",
    signOut: "退出",
    extOk: "✅ 插件已登录",
    extOkHint: "可以关掉这个页面了，划线会自动同步。",
    localFileAlert: "本地文件网页里打不开，路径已复制，粘贴到 Chrome 地址栏即可（插件会自动跳到划线处）。",
    noResponse: "插件没有响应",
    handoffFailed: "交给插件失败：$1",
  },
  en: {
    dateLocale: "en-US",
    delete: "Delete",
    myMarks: "My highlights",
    searchPlaceholder: "Search text / comments / titles / URLs",
    all: "All",
    stats: "Pages: $1 · Highlights: $2",
    localFile: "Local file",
    markCount: "Highlights: $1",
    empty: "No highlights yet. Select text on any web page and click a color.",
    googleSignIn: "Sign in with Google",
    email: "Email",
    signIn: "Sign in",
    title: "My highlights · Online",
    orEmail: "or sign in with email",
    password: "Password",
    signOut: "Sign out",
    extOk: "✅ Extension signed in",
    extOkHint: "You can close this page. Your highlights will sync automatically.",
    localFileAlert: "A web page cannot open local files. The path has been copied: paste it into the Chrome address bar (the extension will jump to the highlight).",
    noResponse: "The extension did not respond",
    handoffFailed: "Could not hand over to the extension: $1",
  },
};
const dict = /^zh\b/i.test(navigator.language) ? STRINGS.zh : STRINGS.en;
export const t = (key, ...args) => dict[key].replace(/\$(\d)/g, (_, n) => args[n - 1]);
document.documentElement.lang = t('dateLocale');
document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => (el.placeholder = t(el.dataset.i18nPlaceholder)));
