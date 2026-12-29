# Web Highlighter (划线标注)

[中文](README.md) | English

A Chrome extension for highlighting text on any web page or local HTML file. Pick from 5 colors and attach comments. Highlights are restored when you reopen the page, and a marks page lists everything you have highlighted. Sign in to sync through Firebase and see your highlights on another computer.

- **Install: [Chrome Web Store](https://chromewebstore.google.com/detail/ocpgbcnplmeebolmboaiipfidipbdffc)**
- Online marks page: https://web-highlighter-7afa.web.app
- Works on: web pages and local `.html` files
- Does not work on: local PDFs (Chrome's built-in PDF viewer does not let extensions annotate them)
- Interface languages: English and Chinese, following your browser language (from version 0.3.0)

## Choose how to use it

| | Use the extension (recommended) | Deploy it yourself |
|---|---|---|
| For | Everyone, no technical knowledge needed | People who want to manage their own cloud data |
| Start | Install from the Chrome Web Store, see [Install](#install) | Create your own Firebase project, see [Deploy it yourself](#deploy-it-yourself) |
| Cloud data lives in | A Firebase project run by the author | Your own Firebase project |
| Cost | Free | Your own Firebase usage, which has a [free quota](#cloud-storage-and-free-quota) |

## Install

1. Open the [Chrome Web Store page](https://chromewebstore.google.com/detail/ocpgbcnplmeebolmboaiipfidipbdffc) and click "Add to Chrome".
2. To use it on local HTML files, open `chrome://extensions`, click "Details" on the extension's card, and turn on "Allow access to file URLs".
3. Click the extension icon in the toolbar and sign in with Google or email. It also works without signing in, but your data then stays on this computer only.

## Usage

| To | Do this |
|---|---|
| Highlight | Select text, then click one of the 5 color dots that appear |
| Comment | A comment box opens right after you pick a color. Press Enter to save (Shift+Enter for a new line), or press Esc or click elsewhere to skip |
| Change color, edit comment, delete | Click an existing highlight. The same panel lets you change the color, edit the comment, or click the trash icon to delete |
| Read comments | Highlights with comments have an underline. Hover to see the comment. On the marks page, comments appear below the highlight |
| See all highlights | Extension icon → "Open my highlights", or press `Alt+Shift+M` |
| Jump back to the source | Click any entry on the marks page. The original page opens, scrolls to the highlight and flashes it |
| Expand / collapse | The marks page groups highlights by web page and opens one at a time. Click "Expand all" to see everything |
| Search / filter | Use the search box (text, comments, title, URL) and color filter at the top of the marks page. Results expand automatically |
| Turn pages | The bottom of the marks page shows the current range and total, with page numbers and arrows. Pick 10 / 20 / 50 / 100 web pages per page |
| Delete all highlights on a web page | Click the trash icon to the right of that page on the marks page. You can undo within 10 seconds |
| Use another computer | Open the online marks page and sign in with the same account |
| Keep data local | Don't sign in, or sign in and turn off "Sync to cloud" in the popup. New data then stays on this computer |
| Sync manually | Click the sync icon in the popup or at the top right of the marks page. It also syncs when you open the marks page and when Chrome starts |

Highlights are located by the original text plus 32 characters on each side, so the right occurrence is found even when a word appears several times. If the page's content has changed, the highlight may no longer show on the page, but it stays on the marks page.

## Data and privacy

- Local: `chrome.storage.local`, one key per highlight (`m:<id>`). Deleting sets a marker so that the deletion can sync across devices.
- The Chrome Web Store version keeps cloud data in a Firebase project run by the author. To manage it entirely yourself, [deploy it yourself](#deploy-it-yourself).
- Cloud: Firestore `users/{uid}/marks/{id}`. Security rules allow only the owner to read and write.
- What is uploaded: highlighted text, comments, 32 characters on each side, page title and URL (the file path for local files). To upload nothing, don't sign in, or turn off "Sync to cloud" in the popup.

## Cloud storage and free quota

Cloud data is stored in Cloud Firestore, a document database in Google Firebase. All users of one Firebase project [share a single free quota](https://firebase.google.com/docs/firestore/quotas): 50,000 reads, 20,000 writes and 20,000 deletes per day, 1 GiB of storage, and 10 GiB of traffic per month.

Reads usually run out first, because every sync reads all of that user's highlights. Starting Chrome and opening the marks page both trigger a sync. **Estimate**, assuming 2 syncs per user per day:

| Highlights per user | Active users per day within the free quota |
|---|---|
| 50 | about 500 |
| 100 | about 250 |
| 250 | about 100 |

- Only users who are signed in with sync on and active that day count. Users who are signed out or have sync off use no quota, so there is no limit on them.
- Formula: 50,000 ÷ (syncs per day × highlights per user). This is an estimate, not a measurement. More frequent syncs or heavy use of the online marks page lower the number.
- Quota figures checked on 2026-12-29. Firebase's website has the current ones.

## Deploy it yourself

Skip this section if you use the extension from the Chrome Web Store.

1. Download this repository (Code → Download ZIP) and unzip it somewhere permanent. The extension runs from that folder and stops working if you delete it.
2. Create a Firebase project and enable Firestore, Authentication (email/password and Google) and Hosting.
3. Copy `ext/config.example.js` to `ext/config.js` and fill in your config (`firebase apps:sdkconfig WEB` prints it). Change `web/.firebaserc` to your project ID, and the `externally_connectable` domain in `ext/manifest.json` to your Hosting domain. The online marks page reads its config from Hosting's built-in `/__/firebase/init.json`, so it needs no change.
4. Run `cd web && firebase deploy --only firestore:rules,hosting`.
5. Open `chrome://extensions`, turn on "Developer mode" at the top right, click "Load unpacked" and select the `ext` folder.
6. For local HTML access and signing in, follow steps 2 and 3 of [Install](#install).

After changing `ext/render.js`, `ext/marks.css` or `ext/icons/icon128.png`, copy them to `web/public/`.

> The repository contains no keys or tokens. A Firebase web `apiKey` is sent to the browser by design; data is protected by `firestore.rules`.

## Development

### Layout

```
ext/                 Chrome extension (Manifest V3, plain JS, no build step)
  content.js         Highlighting, restoring, color palette
  background.js      Firebase sign-in and two-way Firestore sync (REST)
  marks.html/js      Marks page inside the extension
  render.js          Marks page interface (shared with the online page)
  popup.html/js      Toolbar popup: sign-in, sync
  _locales/          English and Chinese interface text (i18n.js fills it into the popup and marks page)
  config.example.js  Firebase config template (copy to config.js, which is not in git)
web/                 Firebase deployment
  public/            Online marks page (Firebase Hosting), with its text in i18n.js
  firestore.rules    Each account can only read and write its own highlights
e2e/test_e2e.py      End-to-end test (loads the real extension)
e2e/test_i18n.py     Interface language and marks page test (no Firebase needed)
assets/              Icon sources (icon-small.svg is for 16 and 32 px)
```

### Tests

```bash
pip install playwright && playwright install chromium
python e2e/test_e2e.py        # about 40 seconds, 17 checks; creates a temporary email account and deletes it afterwards
python e2e/test_i18n.py       # interface languages and marks page, 78 checks; no Firebase config needed
```

Covered: register / sign in / sign out in the popup, handing an online-page sign-in to the extension (the same code path as Google sign-in), token refresh, syncing highlights and comments, repeated comment edits not being overwritten by older versions, restoring on reopen, visibility on the online page, and no upload when sync is off. The Google account popup itself needs a real account and is tested by hand.

## License

[MIT](LICENSE)
