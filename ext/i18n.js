// 弹窗和标记页的界面语言：文案在 _locales/，由 Chrome 按浏览器语言选（中文 → zh_CN，其它 → en）。
globalThis.t = (key, ...args) => chrome.i18n.getMessage(key, args.map(String));
document.documentElement.lang = t('dateLocale');
document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => (el.placeholder = t(el.dataset.i18nPlaceholder)));
document.querySelectorAll('[data-i18n-label]').forEach((el) => { el.title = t(el.dataset.i18nLabel); el.setAttribute('aria-label', el.title); });
