<div align="center">

<img src="public/mascot/hoppy.svg" alt="Hoppy, the mascot: a green toad with a dark-green headband" width="128">

# Hoppy

**Screenshots that stay in the side panel: mark them up, then drag them anywhere.**

</div>

Hoppy is a Chrome extension (Manifest V3). Press a shortcut, drag over the part of the page you want, and the side panel opens
with the screenshot already in it. Draw a red box, highlight a line, point an arrow, blur a secret, then **drag the picture
into a chat or an upload box**: it is a real image file. Everything stays in your browser.

## Features

- **Capture an area** (default **Alt+Shift+S**, ⌥⇧S on a Mac): the page dims, you drag a rectangle, you let go, and the
  screenshot is in the panel. Esc cancels. Or right-click → *Hoppy: capture an area*, or press the panel's button.
- **Capture the visible page** from the right-click menu or the panel (give it a shortcut of its own on
  `chrome://extensions/shortcuts` if you want one).
- **Mark it up:** box (red), highlight (yellow, text stays readable), arrow, pen, text, blur (pixelates what must not be
  read). Six colours, three thicknesses, undo / redo (also Ctrl/⌘+Z). The marks are baked into the picture when you press
  *Done*; **Back to original** always brings the untouched one back.
- **Drag and drop:** drag the picture out of the panel into ChatGPT, Claude, Gmail, a Slack message, an upload box, the
  desktop. If a place does not take a dragged image, *Copy* puts it on the clipboard (paste with Ctrl/⌘+V) and *Save* writes a PNG.
- **Other ways in:** paste an image into the panel (Ctrl/⌘+V), drop an image file on it, or take a screenshot with the
  computer's own tool, copy it, and click into the panel: Hoppy picks it up (once; switchable).
- **Four languages** (Vietnamese, English, Japanese, Simplified Chinese, or the browser's), light / dark, the latest 30
  screenshots kept.

## Why Hoppy takes its own screenshots

A browser extension **cannot see the computer's own screenshots** (⌘⇧3 / ⌘⇧4 on a Mac, Win+Shift+S on Windows): they are made
by the operating system, outside the browser, and Chrome gives extensions no event for them. The options were:

| Way | What it gives | Cost |
|---|---|---|
| **Hoppy's own capture** (shortcut / menu / button → `captureVisibleTab` + a drag-to-select picker) | Exactly "take a screenshot → the panel opens → it is already there". Works the same everywhere. | Captures the *page* only (not the browser's address bar, other windows or the desktop), and uses Hoppy's shortcut instead of ⌘⇧4. |
| **Pick up the clipboard** (Hoppy reads an image you copied with ⌃⌘⇧4 / Win+Shift+S when you open or click into the panel) | Works with any screenshot tool, including whole windows and the desktop. | Needs one extra step (copy to the clipboard), and Chrome lets a page read the clipboard only while it is focused, so it happens when you click into the panel, not the instant you press the keys. |
| Watching the Downloads or Desktop folder | Fully automatic | Needs a native helper or broad file permissions: too heavy and too invasive for an extension. |

**Default:** Hoppy's own capture (it is the one that really "triggers and opens the panel"), with clipboard pick-up on as the
second way in for everything else.

## Privacy

No account, no server, no analytics, no network requests at all. Screenshots are stored in this browser's IndexedDB for this
extension only. See [PRIVACY.md](PRIVACY.md).

## Install

Hoppy is not on the Chrome Web Store yet: build it and load it unpacked.

**Requirements:** Google Chrome (or another Chromium browser: Edge, Brave, Arc) version 116 or newer, Node.js 20+ and npm.

```bash
git clone https://github.com/NamVuonggg/Hoppy.git
cd Hoppy
npm install
npm run build        # writes the extension to dist/
```

Then open `chrome://extensions`, switch on **Developer mode**, press **Load unpacked** and choose the `dist` folder. Click
Hoppy's toolbar button to open the side panel.

**The first capture from the panel's own buttons** asks Chrome once for permission to capture any page (the shortcut and the
right-click menu need none: pressing them is the permission, for that page).

## Development

```bash
npm run dev          # vite build --watch (reload the extension in chrome://extensions after a change)
npm run typecheck
npm test             # Node tests (~1 s); the browser tests run too when Playwright and a full Chromium are set up
npm run icons        # rebuild public/icons/*.png from public/mascot/hoppy.png (or hoppy.svg)
```

The browser tests drive a real Chromium with the extension loaded, a fake page, and check the pixels of the screenshots
that end up in the store. They skip (loudly) unless `PLAYWRIGHT_MODULE` and `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` are set;
see `.claude/skills/hoppy-test/SKILL.md`.

## How it is built

- **Service worker** (`src/background.ts`): shortcut, right-click menu, capture, cut-out, storage. The first line of a handler
  opens the side panel (Chrome allows it only inside the click / key press).
- **Area picker** (`src/select.ts`, built to `dist/select.js`, injected on demand): a dim layer in a closed shadow root. It
  leaves the page before the screenshot is taken, so it is not in the picture.
- **Side panel** (`src/App.vue`): the list (`GalleryView`), the editor (`EditorView`, canvas; `src/lib/annotate.ts` draws
  the marks) and the settings.
- **Store** (`src/lib/shots.ts`): PNG blobs plus a small WebP copy per screenshot in IndexedDB, shared by the worker and the panel.

## License

[MIT](LICENSE)
