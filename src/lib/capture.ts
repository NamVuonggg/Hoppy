/**
 * The pure parts of taking a screenshot (the worker does the calling): which pages can be captured, where the picked area sits
 * in the picture Chrome returns, and what a failed capture is called.
 */

export type CaptureMode = 'area' | 'visible'
export type CaptureError = 'restricted' | 'permission' | 'failed'
export const CAPTURE_ERRORS: CaptureError[] = ['restricted', 'permission', 'failed']

export interface Box { x: number; y: number; w: number; h: number }
export interface Viewport { w: number; h: number }

/** Chrome's own pages, its web store, extension pages and the like: no extension may capture or inject into them */
export function isCapturable(url: string | undefined): boolean {
  if (!url) return false
  let parsed: URL
  try { parsed = new URL(url) } catch { return false }
  if (!['http:', 'https:', 'file:', 'ftp:'].includes(parsed.protocol)) return false
  if (parsed.hostname === 'chromewebstore.google.com') return false
  if (parsed.hostname === 'chrome.google.com' && parsed.pathname.startsWith('/webstore')) return false
  if (parsed.hostname === 'microsoftedge.microsoft.com' && parsed.pathname.startsWith('/addons')) return false
  return true
}

/** The part of the address worth showing next to a screenshot: the host, or nothing */
export function hostOf(url: string | undefined): string | undefined {
  try { return new URL(url ?? '').host || undefined } catch { return undefined }
}

/**
 * The area picked on the page (CSS pixels of the viewport) in the pixels of the picture `captureVisibleTab` returned. The two
 * axes are scaled on their own, so browser zoom and device pixel ratio need no special case; the result is rounded and kept
 * inside the picture. Null when nothing is left.
 */
export function cropBox(area: Box, viewport: Viewport, image: { width: number; height: number }): Box | null {
  if (![area.x, area.y, area.w, area.h, viewport.w, viewport.h, image.width, image.height].every(Number.isFinite)) return null
  if (viewport.w <= 0 || viewport.h <= 0) return null
  const kx = image.width / viewport.w
  const ky = image.height / viewport.h
  const x0 = Math.max(0, Math.round(area.x * kx))
  const y0 = Math.max(0, Math.round(area.y * ky))
  const x1 = Math.min(image.width, Math.round((area.x + area.w) * kx))
  const y1 = Math.min(image.height, Math.round((area.y + area.h) * ky))
  return x1 - x0 >= 1 && y1 - y0 >= 1 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null
}

/** Chrome's refusal for one of its own pages (it names them: "Cannot access a chrome:// URL", "The extensions gallery cannot be scripted") */
export function isRestrictedError(message: string): boolean {
  return /chrome:\/\/|chrome-extension:\/\/|chrome-untrusted:\/\/|devtools:\/\/|edge:\/\/|extensions gallery|web ?store/i.test(message)
}

/** Chrome's messages for a page the extension has no right to: a missing permission, as opposed to a broken capture */
export function isPermissionError(message: string): boolean {
  return /permission|cannot access|activeTab|<all_urls>/i.test(message)
}

/** What a failed call to Chrome's capture / injection is called: a page nobody may capture, a permission still to be given, or a plain failure */
export function errorCode(message: string): CaptureError {
  return isRestrictedError(message) ? 'restricted' : isPermissionError(message) ? 'permission' : 'failed'
}
