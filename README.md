# Web Highlighter 划线标注

中文 | [English](README.en.md)

Chrome 插件：在任意网页或本地 HTML 上选中文字、用 5 种颜色划线、给划线写评论，重开页面自动恢复，标记页统一查看所有划过的内容；登录后同步到 Firebase，换电脑也能看。

- **安装：[Chrome 应用商店](https://chromewebstore.google.com/detail/ocpgbcnplmeebolmboaiipfidipbdffc)**
- 在线标记页：https://web-highlighter-7afa.web.app
- 支持：在线网页、本地 `.html` 文件
- 不支持：本地 PDF（Chrome 自带的 PDF 阅读器不允许任何插件在上面标注）
- 界面语言：中文和英文，跟随浏览器语言自动切换（0.3.0 版起）

## 选择适合你的方式

| | 直接用插件（推荐） | 自己部署 |
|---|---|---|
| 适合谁 | 所有人，不需要懂技术 | 想自己掌管云端数据的人 |
| 怎么开始 | 从 Chrome 应用商店安装，见下方「安装」 | 按「自己部署」一节，建自己的 Firebase 项目 |
| 云端数据放在哪 | 作者维护的 Firebase | 你自己的 Firebase |
| 费用 | 免费 | 按你自己的 Firebase 用量计，有[免费额度](#云端存储与免费额度) |

## 安装

1. 打开 [Chrome 应用商店页面](https://chromewebstore.google.com/detail/ocpgbcnplmeebolmboaiipfidipbdffc)，点「添加至 Chrome」。
2. 要在本地 HTML 上使用：打开 `chrome://extensions`，在插件卡片上点「详细信息」，打开「允许访问文件网址」。
3. 点工具栏的插件图标，选 Google 或邮箱登录。不登录也能用，只是数据只存在本机。

## 使用

| 想做什么 | 怎么做 |
|---|---|
| 划线 | 选中文字 → 弹出 5 个色点 → 点一个颜色 |
| 写评论 | 选完颜色会紧接着弹出评论框：写了按 Enter 保存（Shift+Enter 换行），不写直接 Esc 或点别处 |
| 改颜色 / 改评论 / 删除 | 点已经划过的地方 → 同一个面板里改颜色、改评论，或点垃圾桶删除 |
| 看评论 | 有评论的划线底下带下划线，鼠标悬停显示评论；标记页里评论显示在划线下面 |
| 看所有划线 | 插件图标 →「打开我的划线」，或快捷键 `Alt+Shift+M` |
| 跳回原文 | 在标记页点任意一条，会打开原网页并滚到那一处、闪一下 |
| 展开 / 收起 | 标记页按网页分组，默认一次只展开一个；点「全部展开」可同时看所有 |
| 搜索 / 筛选 | 标记页顶部搜索框（搜文字、评论、标题、网址）和颜色筛选，结果自动展开 |
| 翻页 | 标记页底部显示当前范围和总数，可点页码或左右箭头翻页，每页可选 10 / 20 / 50 / 100 个网页 |
| 删除整个网页的划线 | 点标记页里该网页右侧的垃圾桶，10 秒内可撤销 |
| 换电脑查看 | 打开在线标记页，用同一个账号登录 |
| 不想上传 | 不登录，或登录后在插件图标里关掉「同步到云端」，之后只存本机 |
| 手动同步 | 点插件弹窗或标记页右上角的同步图标；打开标记页、Chrome 启动时也会自动同步 |

划线靠「原文 + 前后各 32 个字」定位，所以同一个词在页面里出现多次也能找回正确的那一处；如果网页内容被改掉了，对应的划线在页面上找不回，但仍会留在标记页里。

## 数据与隐私

- 本机：`chrome.storage.local`，每条划线一个 key（`m:<id>`），删除是打标记（便于多设备同步）。
- 商店版插件的云端数据放在作者维护的 Firebase 项目里；想完全自己掌管，可以[自己部署](#自己部署)。
- 云端：Firestore `users/{uid}/marks/{id}`，安全规则限定只有本人能读写。
- 会上传的内容：划线文字、评论、前后各 32 字、页面标题和网址（本地文件是文件路径）。不想上传：不登录，或在插件弹窗里关掉「同步到云端」。

## 云端存储与免费额度

云端数据存在 Google Firebase 的 Cloud Firestore（文档数据库）。整个 Firebase 项目的所有用户[共用一份免费额度](https://firebase.google.com/docs/firestore/quotas)：每天 5 万次读、2 万次写、2 万次删，存储 1 GiB，流量每月 10 GiB。

最先用完的通常是读取次数，因为每次同步都会读一遍该用户的全部划线。启动 Chrome、打开标记页都会触发同步。按每人每天同步 2 次**估算**：

| 人均划线数 | 免费额度内每天可支持的活跃用户 |
|---|---|
| 50 条 | 约 500 人 |
| 100 条 | 约 250 人 |
| 250 条 | 约 100 人 |

- 只算当天使用且登录了云同步的用户。不登录或关闭同步的用户不占额度，人数不限。
- 算法：50,000 ÷（每天同步次数 × 人均划线数）。这是估算，不是实测；同步更频繁或常开在线标记页，人数会更少。
- 额度数据查于 2026-12-29，以 Firebase 官网为准。

## 自己部署

直接用商店版插件的话，不需要看这一节。

1. 下载本仓库（Code → Download ZIP）并解压到一个会长期保留的位置（插件从这个文件夹运行，删了就失效）。
2. 新建 Firebase 项目，开 Firestore、Authentication（邮箱/密码 + Google）和 Hosting。
3. 把 `ext/config.example.js` 复制成 `ext/config.js`，填上你的配置（`firebase apps:sdkconfig WEB` 可以拿到）；`web/.firebaserc` 改成你的项目 ID；`ext/manifest.json` 里 `externally_connectable` 的域名改成你的 Hosting 域名。在线标记页从 Hosting 自带的 `/__/firebase/init.json` 读配置，不用改。
4. `cd web && firebase deploy --only firestore:rules,hosting`
5. Chrome 打开 `chrome://extensions`，右上角打开「开发者模式」，点「加载已解压的扩展程序」，选 `ext` 文件夹。
6. 本地 HTML 权限和登录，同「安装」的第 2、3 步。

改动 `ext/render.js`、`ext/marks.css`、`ext/icons/icon128.png` 后，要同步复制到 `web/public/`。

> 仓库里不放任何 key / token。Firebase 的 Web `apiKey` 本身会下发到浏览器，数据安全靠 `firestore.rules`。

## 开发

### 目录

```
ext/                 Chrome 插件（Manifest V3，纯 JS，无需构建）
  content.js         划线、恢复、色板
  background.js      Firebase 登录与 Firestore 双向同步（REST）
  marks.html/js      插件内的标记页
  render.js          标记页界面（插件和在线页共用）
  popup.html/js      工具栏弹窗：登录、同步
  _locales/          中英文界面文字（i18n.js 负责填进弹窗和标记页）
  config.example.js  Firebase 配置模板（复制成 config.js 再填，config.js 不进 git）
web/                 Firebase 部署内容
  public/            在线标记页（Firebase Hosting），中英文文字在 i18n.js
  firestore.rules    每个账号只能读写自己的划线
e2e/test_e2e.py      端到端自测（真实加载插件）
e2e/test_i18n.py     中英文界面和标记页操作自测（不需要 Firebase）
assets/              图标源文件（icon-small.svg 用于 16 和 32 像素）
```

### 自测

```bash
pip install playwright && playwright install chromium
python e2e/test_e2e.py        # 约 40 秒，17 项；会建一个临时邮箱账号，跑完删掉
python e2e/test_i18n.py       # 中英文界面和标记页操作，78 项；不需要 Firebase 配置
```

覆盖：弹窗注册 / 登录 / 退出、在线页登录交给插件（和 Google 登录同一段代码）、令牌过期续期、划线 + 评论上云、连续改评论不被旧版本覆盖、重开页面恢复、在线页可见、关闭同步不上传。Google 账号弹窗本身需要真账号，手动验。

## 许可

[MIT](LICENSE)
