import { cropBox, errorCode, hostOf, isCapturable, type CaptureError, type CaptureMode } from './lib/capture'
import { crop, dataUrlToBlob, decode, asPng, thumbnail } from './lib/image'
import { NOTICE_KEY, fromOwnPage, fromOwnScript, parsePanel, parsePicker, type CaptureReply, type Notice, type PickerMessage } from './lib/messages'
import { STORAGE_KEY, loadSettings, uiLanguage } from './lib/settings'
import { addShot, type Source } from './lib/shots'
import { tr } from './lib/tr'

/**
 * The service worker: takes the screenshots and keeps them (IndexedDB), then the panel shows them. Three ways in, all of them a
 * click or a key from the person (Chrome grants `activeTab` for the page and lets the panel open only then): the keyboard
 * shortcut, the right-click menu and the panel's own buttons. "Area" puts a picker on the page and captures when the person
 * lets go of the mouse; "visible" captures the page as it is.
 */

// The toolbar button opens the side panel (Chrome remembers the choice; set again on every start in case it was not kept)
void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {})

/** A failure is left for the panel to say (it may be closed right now: it reads this when it opens) */
async function notify(code: CaptureError): Promise<void> {
  const notice: Notice = { code, at: Date.now() }
  await chrome.storage.session.set({ [NOTICE_KEY]: notice }).catch(() => {})
}

/** Keep a picture: a PNG, its small copy and where it came from */
async function keep(png: Blob, width: number, height: number, source: Source, url: string | undefined): Promise<void> {
  await addShot({ image: png, thumb: await thumbnail(png), width, height, source, host: hostOf(url) })
}

async function takeVisible(windowId: number): Promise<Blob> {
  return dataUrlToBlob(await chrome.tabs.captureVisibleTab(windowId, { format: 'png' }))
}

const errorOf = (e: unknown): CaptureError => errorCode(e instanceof Error ? e.message : String(e))

/** Chrome words a refusal for its own pages differently for each call; injecting a no-op is the one probe that says "chrome:// URL" plainly */
async function name(error: CaptureError, tabId: number): Promise<CaptureError> {
  if (error !== 'permission') return error
  try {
    await chrome.scripting.executeScript({ target: { tabId }, func: () => 0 })
    return error
  } catch (e) {
    return errorOf(e)
  }
}

/** Start a capture of `tab`. "visible" is done when this returns; "area" has put the picker on the page and the rest happens in `onPicker`. Null: fine. */
async function capture(mode: CaptureMode, tab: chrome.tabs.Tab): Promise<CaptureError | null> {
  if (tab.id === undefined) return 'failed'
  if (tab.url !== undefined && !isCapturable(tab.url)) return 'restricted' // (without access to the page its address is not even known)
  try {
    if (mode === 'visible') {
      const full = await takeVisible(tab.windowId)
      const { png, width, height } = await asPng(full)
      await keep(png, width, height, 'visible', tab.url)
    } else {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['select.js'] })
    }
    return null
  } catch (e) {
    return name(errorOf(e), tab.id)
  }
}

/** The person let go of the mouse: capture, cut the picked area out of the picture, keep it */
async function onPicker(message: PickerMessage, tab: chrome.tabs.Tab): Promise<void> {
  if (message.type === 'hoppy:cancel') return
  try {
    if (!(await chrome.tabs.get(tab.id!)).active) throw new Error('the tab is no longer in front')
    const full = await takeVisible(tab.windowId)
    const { width, height } = await decode(full).then((d) => { d.bitmap.close(); return d })
    const box = cropBox(message.area, message.viewport, { width, height })
    if (!box) throw new Error('nothing was picked')
    const cut = await crop(full, box)
    await keep(cut.png, cut.width, cut.height, 'area', tab.url)
  } catch (e) {
    await notify(errorOf(e))
  }
}

/** Open the panel for this tab. Called first thing in a click / key handler: Chrome only opens it inside that gesture. If it refuses, the screenshot is still kept and shows when the toolbar button is pressed. */
function openPanel(tabId: number | undefined): Promise<void> {
  return tabId === undefined ? Promise.resolve() : chrome.sidePanel.open({ tabId }).catch(() => {})
}

/** The shortcut and the menu: open the panel, then capture */
async function start(mode: CaptureMode, tab: chrome.tabs.Tab): Promise<void> {
  const opening = openPanel(tab.id) // before any await
  const error = await capture(mode, tab)
  await opening
  if (error) await notify(error)
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (!tab) return
  if (command === 'capture-area') void start('area', tab)
  else if (command === 'capture-visible') void start('visible', tab)
})

// ---- the right-click menu, in the person's language -------------------------------------------------------------------

/** One rebuild at a time: the install and a language change can arrive together, and a second `create` of the same id would throw */
let building: Promise<unknown> = Promise.resolve()
function buildMenu(): void {
  building = building.then(async () => {
    const lang = uiLanguage(await loadSettings(), chrome.i18n.getUILanguage())
    await chrome.contextMenus.removeAll()
    chrome.contextMenus.create({ id: 'capture-area', title: tr(lang, 'menu.area'), contexts: ['all'] })
    chrome.contextMenus.create({ id: 'capture-visible', title: tr(lang, 'menu.visible'), contexts: ['all'] })
  }).catch(() => {})
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab) return
  if (info.menuItemId === 'capture-area') void start('area', tab)
  else if (info.menuItemId === 'capture-visible') void start('visible', tab)
})

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[STORAGE_KEY]) buildMenu()
})

chrome.runtime.onInstalled.addListener(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {})
  buildMenu()
})

// ---- messages -------------------------------------------------------------------------------------------------------------

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse: (reply: CaptureReply | null) => void) => {
  const origin = chrome.runtime.getURL('')
  const asked = parsePanel(message)
  if (asked && fromOwnPage(sender, chrome.runtime.id, origin)) {
    // The panel's own buttons: the page in front of the window the panel belongs to (the panel is not a tab)
    chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(async ([tab]) => {
      const error = tab ? await capture(asked.mode, tab) : 'failed'
      sendResponse(error ? { ok: false, error } : { ok: true })
    }, () => sendResponse({ ok: false, error: 'failed' }))
    return true
  }
  const picked = parsePicker(message)
  if (picked && fromOwnScript(sender, chrome.runtime.id)) {
    void onPicker(picked, sender.tab!)
    sendResponse(null)
    return false
  }
  sendResponse(null)
  return false
})

/** For the browser tests only: a shortcut press cannot be sent to Chrome from outside, and a stub for `sidePanel.open` is not a gesture */
;(globalThis as { hoppyStart?: (mode: CaptureMode, tabId: number) => Promise<void> }).hoppyStart = async (mode, tabId) => start(mode, await chrome.tabs.get(tabId))
