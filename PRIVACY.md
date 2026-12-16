# Hoppy — privacy policy

*Last updated: 2026-12-15*

Hoppy is a browser extension that takes screenshots of the page you ask it to, keeps them in the side panel, and lets you
mark them up and drag them elsewhere. It has no server and makes **no network requests**: everything below happens in your browser.

## What Hoppy reads

- **A screenshot of the page in front of you, only when you ask for it** (the keyboard shortcut, the right-click menu, or one
  of Hoppy's capture buttons). Hoppy does not run on pages by itself and does not watch what you browse; the area picker is put
  on a page only at the moment you start a capture there.
- **An image on your clipboard**, when you open or click into Hoppy's side panel and the setting *Pick up images from the
  clipboard* is on (it is on by default; switch it off in Settings). Hoppy looks only for an image, adds it once, and ignores
  text and everything else on the clipboard.
- **Images you paste or drop** into the panel.
- It also reads the address (host name) of a page you capture, to show "From example.com" next to the screenshot.

## What Hoppy stores

In your browser only, for this extension only (never synced to any account):

- **The screenshots** (the picture, a small preview, its size, when it was taken, how it got in and the host of the page), in
  the extension's IndexedDB. Hoppy keeps the latest 30; older ones are deleted when new ones arrive. An edited screenshot also
  keeps the untouched original so *Back to original* works.
- **Your settings** (language, whether to pick up the clipboard) in `chrome.storage.local`; the panel's language and theme also
  in the panel's `localStorage`, so it can paint correctly before it loads.
- **A short fingerprint** (a hash) of the last image seen on the clipboard, so the same picture is not added twice. It cannot
  be turned back into the picture.
- In session storage (gone when the browser closes): a one-line note when a capture failed, so the panel can tell you.

*Delete all screenshots* in Settings, or deleting a screenshot, removes it at once. Removing the extension deletes everything.

## What Hoppy sends, and to whom

**Nothing.** Hoppy has no server, no account, no analytics, no tracking, no advertising and no telemetry, and shares no data
with anyone. A screenshot leaves the panel only when **you** drag it somewhere, copy it, or save it.

## Permissions

| Permission | Why |
| --- | --- |
| `sidePanel` | Hoppy lives in Chrome's side panel. |
| `activeTab` and `scripting` | To capture the page in front of you and put the area picker on it, only when you press the shortcut, use the right-click menu or the toolbar button. |
| `contextMenus` | The right-click entries *Capture an area* and *Capture the visible page*. |
| `clipboardRead` | To pick up an image you copied (and to read the *Paste* button), without a prompt. |
| `storage` | To keep your settings and the screenshots' index. |
| All sites (optional, asked once) | Only if you use Hoppy's own capture buttons in the panel: Chrome needs it to let the panel capture the page in front of you without a shortcut. You can decline and use the shortcut or right-click menu, or revoke it any time on `chrome://extensions`. |

## Contact

Questions: open an issue at https://github.com/NamVuonggg/Hoppy/issues.
