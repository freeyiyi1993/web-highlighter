# Web Highlighter (划线标注)

[中文](README.md) | English

A Chrome extension for highlighting text on any web page or local HTML file. Pick from 5 colors and attach comments. Highlights are restored when you reopen the page, and a marks page lists everything you have highlighted. Sign in to sync through Firebase and see your highlights on another computer.

- **Install: [Chrome Web Store](https://chromewebstore.google.com/detail/ocpgbcnplmeebolmboaiipfidipbdffc)**
- Online marks page: https://web-highlighter-7afa.web.app
- Works on: web pages and local `.html` files
- Does not work on: local PDFs (Chrome's built-in PDF viewer does not let extensions annotate them)
- Interface language: Chinese only for now. This guide gives the Chinese label next to each translation.

## Install

1. Open the [Chrome Web Store page](https://chromewebstore.google.com/detail/ocpgbcnplmeebolmboaiipfidipbdffc) and click "Add to Chrome".
2. To use it on local HTML files, open `chrome://extensions`, click "Details" on the extension's card, and turn on "Allow access to file URLs".
3. Click the extension icon in the toolbar, then 「用 Google 登录」 (Sign in with Google), or register / sign in with email. It also works without signing in, but your data then stays on this computer only.

### Install from source (developers)

1. Download this repository (Code → Download ZIP) and unzip it somewhere permanent. The extension runs from that folder and stops working if you delete it.
   Copy `ext/config.example.js` to `ext/config.js` and fill in your own Firebase config (see [Deploy your own Firebase](#deploy-your-own-firebase)). The repository contains no keys.
2. Open `chrome://extensions` and turn on "Developer mode" at the top right.
3. Drag the `ext` folder onto the page, or click "Load unpacked" and select `ext`.
4. Continue with steps 2 and 3 above.

## Usage

| To | Do this |
|---|---|
| Highlight | Select text, then click one of the 5 color dots that appear |
| Comment | A comment box opens right after you pick a color. Press Enter to save (Shift+Enter for a new line), or press Esc or click elsewhere to skip |
| Change color, edit comment, delete | Click an existing highlight. The same panel lets you change the color, edit the comment, or click 「删除」 (Delete) |
| Read comments | Highlights with comments have a dashed underline. Hover to see the comment. On the marks page, comments appear below the highlight |
| See all highlights | Extension icon → 「打开标记页」 (Open marks page), or press `Alt+Shift+M` |
| Jump back to the source | Click any entry on the marks page. The original page opens, scrolls to the highlight and flashes it |
| Search / filter | Use the search box (text, title, URL) and color filter at the top of the marks page |
| Use another computer | Open the online marks page and sign in with the same account |
| Keep data local | Extension icon → uncheck 「同步到云端」 (Sync to cloud). New data then stays on this computer |
| Sync manually | Extension icon → 「立即同步」 (Sync now). It also syncs when you open the marks page and when Chrome starts |

Highlights are located by the original text plus 32 characters on each side, so the right occurrence is found even when a word appears several times. If the page's content has changed, the highlight may no longer show on the page, but it stays on the marks page.

## Layout

```
ext/                 Chrome extension (Manifest V3, plain JS, no build step)
  content.js         Highlighting, restoring, color palette
  background.js      Firebase sign-in and two-way Firestore sync (REST)
  marks.html/js      Marks page inside the extension
  render.js          Marks page rendering (shared with the online page)
  popup.html/js      Toolbar popup: sign-in, sync
  config.example.js  Firebase config template (copy to config.js, which is not in git)
web/                 Firebase deployment
  public/            Online marks page (Firebase Hosting)
  firestore.rules    Each account can only read and write its own highlights
e2e/test_e2e.py      End-to-end test (loads the real extension)
```

## Tests

```bash
pip install playwright && playwright install chromium
python e2e/test_e2e.py        # about 40 seconds, 17 checks; creates a temporary email account and deletes it afterwards
```

Covered: register / sign in / sign out in the popup, handing an online-page sign-in to the extension (the same code path as Google sign-in), token refresh, syncing highlights and comments, repeated comment edits not being overwritten by older versions, restoring on reopen, visibility on the online page, and no upload when sync is off. The Google account popup itself needs a real account and is tested by hand.

## Data and privacy

- Local: `chrome.storage.local`, one key per highlight (`m:<id>`). Deleting sets a marker so that the deletion can sync across devices.
- Cloud: Firestore `users/{uid}/marks/{id}`. Security rules allow only the owner to read and write.
- What is uploaded: highlighted text, comments, 32 characters on each side, page title and URL (the file path for local files). To upload nothing, don't sign in, or turn off 「同步到云端」 (Sync to cloud) in the popup.

## Deploy your own Firebase

1. Create a Firebase project and enable Firestore and Authentication (email/password and Google).
2. Run `cp ext/config.example.js ext/config.js` and fill in the config (`firebase apps:sdkconfig WEB` prints it). Change `web/.firebaserc` to your project ID, and the `externally_connectable` domain in `ext/manifest.json` to your Hosting domain. The online marks page reads its config from Hosting's built-in `/__/firebase/init.json`, so it needs no change.
3. Run `cd web && firebase deploy --only firestore:rules,hosting`.
4. After changing `ext/render.js` or `ext/marks.css`, copy them to `web/public/`.

> The repository contains no keys or tokens. A Firebase web `apiKey` is sent to the browser by design; data is protected by `firestore.rules`.

## License

[MIT](LICENSE)
