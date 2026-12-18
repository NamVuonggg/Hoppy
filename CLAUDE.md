# Hoppy

Chrome extension (Manifest V3): you take a screenshot of the page, it is kept in the side panel, you mark it up (red box,
highlight, arrow, pen, text, blur) and drag it into a chat or an upload box. Nothing leaves the browser. Reply to the user in
Vietnamese; code, comments, docs and commits in English. Commit / push only when asked (`/commit-push`).

See README.md for the design (how a screenshot gets in, why, privacy). Same stack and look as Frizz / Clank / Bluey /
Pomorio: Vite + Vue 3 `<script setup>` + Tailwind v4 + shadcn-vue (`components/ui/*` copied, never plain HTML controls),
Bootstrap Icons (subset at build), vue-i18n, vue-sonner toasts, Fredoka `font-brand` wordmark "Hoppy." (no tagline), rem units
in the panel; the area picker built alone as an IIFE (`vite.content.config.ts` → `dist/select.js`); `tests/load.cjs`
transpiles `src/lib` for Node tests (so `src/lib` imports are relative, no `@/`).

## UI conventions

- The page never scrolls (`html {overflow:hidden}`): the content scrolls in `main[data-scroll]`. Settings are
  `SettingsGroup`s; lists are ONE bordered card with `divide-y` (Pomorio's Flat look (light and dark): `main.css` takes the edge off a `border bg-card` panel and the dividers right inside it); results are toasts (`vue-sonner`), destructive actions
  ask with an `AlertDialog` (`ConfirmDialog.vue`), icon-only buttons are `IconButton.vue` (tooltip + aria-label).
  Accent: Pomorio's green (`--primary: #16833f`).
- Four languages: Vietnamese is the source (`src/i18n/vi.ts`), `en` / `ja` / `zh` are typed `satisfies typeof vi`. The panel
  reads them through vue-i18n; the worker (right-click menu) and the area picker through `src/lib/tr.ts`. Settings → Display
  picks language and theme; `src/lib/display.ts` keeps them in localStorage `hoppy.display` for `public/theme.js` (before
  first paint), the language also in `settings.language`. A new string goes into all four, `tests/i18n.test.cjs` checks.
- Mascot: a green toad with a dark-green headband. The artist's 512 px GIFs are converted to 160 px lossy WebP clips in
  `public/mascot/` (`img2webp -lossy -q 85 -d 40`, first frame = last frame = the resting face; `still.webp` is that face);
  `HoppyMascot.vue` chains them at random (still under reduced motion), `src/lib/mascot.ts` holds the lengths that
  `tests/mascot.test.cjs` checks against the files. Toolbar icons `public/icons/*.png` come from the artist's small icon via
  `npm run icons -- "<path>"`. The originals (`../Hoppy images/`) are never modified or copied whole into the repo.

## Rules

- Everything lives in the side panel (`sidepanel.html`, `side_panel` + `sidePanel`, `setPanelBehavior({openPanelOnActionClick:true})`
  in the worker); no options page, no popup, no content script that runs by itself. The picker (`src/select.ts`) is injected
  on demand into the page being captured; `tests/manifest.test.cjs` keeps the permissions to exactly what is used
  (`activeTab`, `scripting`, `contextMenus`, `clipboardRead`, `sidePanel`, `storage`; `<all_urls>` only as an OPTIONAL host
  permission, asked once when the panel's own buttons need it).
- Three ways in, all started by a click or key: the shortcut (`capture-area`, default Alt+Shift+S, and `capture-visible`
  with no default), the right-click menu, the panel's buttons; plus paste / drop / clipboard pick-up. `chrome.sidePanel.open`
  must be the first call in the handler (it only works inside the gesture); an area capture asks for the picture AFTER the
  mouse is released (the panel has finished opening and the picker has left the page by then).
- Screenshots are PNG blobs in IndexedDB (`src/lib/shots.ts`, the worker and the panel share it; `hoppy.rev` in
  `chrome.storage.local` tells open panels to redraw); at most `MAX_SHOTS` (30), the oldest go. An edit bakes the marks into
  the PNG and keeps the untouched picture as `original` ("Back to original"). Marks are in the picture's own pixels
  (`src/lib/annotate.ts`, one `render` for the live canvas and the file).
- A picture somebody else made (paste, drop, clipboard) is size-checked before it is decoded (`MAX_IMAGE_BYTES` 50 MB,
  `MAX_IMAGE_PIXELS` 100 MP, a PNG's announced size read from its header): a tiny file can claim billions of pixels. Saving an edit uses
  `updateShot` (never brings back a screenshot deleted meanwhile). Stray file drops outside the list are refused in `App.vue`
  (Chrome would open the file in the panel). The picker ignores synthetic (`!isTrusted`) events from the page.
- A drag out carries the picture as a File plus `DownloadURL` plus a private mark (`src/lib/drag.ts`), so the panel does not
  take its own picture back in. A clipboard picture is picked up once: the fingerprint is a SHA-256 of ALL its pixels (a downscaled
  sample missed screenshots that differ by a word), `src/lib/clipboard.ts`; only PNG / JPEG / WebP are read, never text.
- Nothing fails silently: a capture the worker cannot finish leaves a `hoppy.notice` in session storage that the panel says
  as a toast (`err.*` in 4 locales); the panel's own buttons say it from the reply. Add an `err.*` code to `CAPTURE_ERRORS` + 4 locales for a new outcome.
- Chrome allows 2 `captureVisibleTab` calls a second: browser tests wait between captures.
- `globalThis.hoppyStart` (background) exists only for the browser tests (a key press cannot be sent to Chrome).
- Tests never touch the user's profile or a real site (fake pages at `https://shots.test` via `context.route`).

## Skills (`.claude/skills/`)

- `hoppy-test`: how to test and verify (layers, Playwright setup, rules, gotchas): use it before calling anything done.
- `commit-push`: secret scan, build, tests, one commit, push to origin/main; same flow as Frizz / Clank / Bluey.
