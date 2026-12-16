---
name: hoppy-test
description: How to test and verify Hoppy changes — Node unit tests (annotate, capture, messages, shots, drag, settings, i18n, mascot, manifest) and the real-Chromium browser tests (a fake page captured with the area picker, the side panel with its editor, drag out, paste / drop / clipboard, settings). Use before reporting any change as done, when adding a test, or when a test misbehaves.
---

# Testing Hoppy

Verify, don't assume. Reproduce a bug with a test that fails first, then fix it. Report real numbers, and say plainly
what was skipped or not verified (a real shortcut press, Chrome's own permission prompt, a real drop into a site's upload box).

## The layers

| Layer | Command | What it covers |
|---|---|---|
| Types | `npx vue-tsc -b` | the whole app, worker and picker |
| Node | `node --test tests/*.test.cjs` (~1 s) | `image` (size guard: PNG header size, 50 MB / 100 MP), `annotate` (rectangles, tiny marks, arrow head, undo / redo), `capture` (capturable pages, crop box for zoom / retina, error names), `messages` (who may send what), `shots` (cap of 30, file names), `drag` (what a drag carries), `settings`, `i18n` (4 locales parity, every key used exists), `mascot` (clip lengths read from the WebP files, icon sizes), `manifest` (permissions pinned, no content script, optional `<all_urls>`) |
| Browser | `npm run build`, then the same `node --test` with the Playwright variables | `capture.browser.test.cjs`: the real area picker on a fake page (drag, Esc, click-twitch, up-left drag), visible capture, restricted pages, the 30 cap, the panel showing a capture live, checked on the real pixels stored; `panel.browser.test.cjs`: list, paste / drop / clipboard pick-up, drag out, copy, delete, the editor on real pixels (box, highlight, blur, arrow, pen, text, colours, undo, cancel, back to original), permission flow of the panel's buttons, settings |

`tests/load.cjs` transpiles `src/lib/*.ts` for Node, so `src/lib` imports stay relative (no `@/`).

## Running the browser tests

They skip unless Playwright and a **full** Chromium are reachable (the headless shell cannot load extensions, and recent branded Chrome
136+ ignores `--load-extension`: use Chrome for Testing / Playwright's Chromium):

```bash
npm run build
PLAYWRIGHT_MODULE=<path to the playwright package> \
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=<Chromium / Chrome for Testing binary> \
PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS=1 \
HOPPY_SCREENSHOTS=<folder outside the repo> \
npm test
```

Playwright is not a dependency of the repo: install it somewhere else (a temp folder) and point `PLAYWRIGHT_MODULE` at it. If its
bundled Chromium revision is not downloaded, point `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` at one that is (e.g. under
`~/Library/Caches/ms-playwright/chromium-*/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/`).
A skipped test is not a passed test: check the summary says `skipped 0`.

## Rules

- **Never touch a real site or the user's profile**: tests launch a persistent context in a temp folder and remove it; the
  page being captured is `https://shots.test/` answered by `context.route`.
- **The capture tests load a COPY of `dist/` whose manifest adds `host_permissions: ["<all_urls>"]`** (`tests/helpers/browser.cjs`,
  `launch({ hosts: true })`): a shortcut press, which would grant `activeTab`, cannot be sent from outside, and `captureVisibleTab`
  wants `<all_urls>` or `activeTab`. Everything else is the shipped build. `chrome.sidePanel.open` is stubbed in the worker and the
  CALL asserted (it needs a real gesture); `globalThis.hoppyStart(mode, tabId)` runs the shortcut / menu path.
- **Check pixels, not just that something happened**: `pixels(worker, id, [[x, y]])` reads the stored PNG (and `'original'`).
  A crop that is off by a few pixels or a mark that was not baked in would pass a "a file exists" test.
- **Look at the screen** for any UI change: with `HOPPY_SCREENSHOTS` set, open the pictures (picker, panel, editor, settings in
  vi / ja / zh and dark) and look at them. The tests do not see ugliness.
- **Every new setting or string** lands in all four locales; a new permission changes `manifest.test.cjs`, README and PRIVACY together.

## Gotchas learned

- **Chrome allows 2 `captureVisibleTab` calls a second**: tests `sleep(700)` before each capture (a person never hits it; the
  worker would say "Try once more").
- `captureVisibleTab` needs `<all_urls>` or `activeTab`: `http://*/*` is not enough.
- `tab.url` is hidden without the `tabs` permission (even for the extension's own pages), so "restricted" is told from Chrome's
  error text (`errorCode`), with a no-op `executeScript` probe for the call that words it vaguely.
- **Extension pages have a strict CSP**: `eval` / `new Function` inside `page.evaluate` fails there. Pass data, not code
  (the `seed` helper takes `kind: 'stripes' | 'solid'`).
- A constructed `DataTransfer` has no drag data store: `effectAllowed` cannot be read back (the unit test covers `fillDrag`);
  `items.add(file)`, `getData` and `types` can.
- Clipboard: reading needs focus (and `clipboardRead` in the manifest); WRITING needs a user gesture: click something in the page
  just before `navigator.clipboard.write`. `context.grantPermissions` cannot be used for an extension origin.
- The panel is a `Transition mode="out-in"`: after going back to the list, wait for `[data-shot-list]` before counting rows.
- A picture left on the clipboard while pick-up was off is taken in when it is switched back on (by design): count relative to a
  "before", not an absolute number, in tests that follow one that used the clipboard.
- The popup-less toolbar button and `chrome.sidePanel.open` cannot be driven headlessly; the real shortcut / menu click and a real
  drop into another site's upload box were not tried by the tests.
