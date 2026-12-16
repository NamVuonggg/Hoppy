import { fingerprint } from './image'

/** The clipboard, for pictures. The panel is an extension page with `clipboardRead`, so reading needs no prompt (it does need focus). */

const CLIP_KEY = 'hoppy.clip' // chrome.storage.local: the fingerprint of the last picture seen on / put on the clipboard

/** The kinds of picture the panel takes in (what Chrome puts on the clipboard for a copied picture is PNG) */
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']

/** Clipboard calls can hang in a window that is not focused: give up after a moment rather than wait forever */
function within<T>(promise: Promise<T>, ms = 2500): Promise<T> {
  return Promise.race([promise, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))])
}

/** The picture on the clipboard, if there is one (null: none, or the page was not allowed to look) */
export async function readClipboardImage(): Promise<Blob | null> {
  try {
    for (const item of await within(navigator.clipboard.read())) {
      const type = item.types.find((t) => IMAGE_TYPES.includes(t)) // an image and nothing else: the text on the clipboard is never read
      if (type) return await within(item.getType(type))
    }
  } catch { /* not focused, no permission, or nothing there */ }
  return null
}

/** Remember a picture as "already seen", so picking up from the clipboard does not add it again */
export async function markSeen(blob: Blob): Promise<void> {
  await chrome.storage.local.set({ [CLIP_KEY]: await fingerprint(blob) })
}

/** Put a PNG on the clipboard, and remember it as seen (the clipboard may re-encode it, the fingerprint survives that) */
export async function copyImage(png: Blob): Promise<void> {
  await within(navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]))
  await markSeen(png)
}

/** The picture on the clipboard unless it is the one seen last; null otherwise */
export async function newClipboardImage(): Promise<Blob | null> {
  const blob = await readClipboardImage()
  if (!blob) return null
  const print = await fingerprint(blob)
  const last = (await chrome.storage.local.get(CLIP_KEY))[CLIP_KEY]
  if (print === last) return null
  await chrome.storage.local.set({ [CLIP_KEY]: print })
  return blob
}
