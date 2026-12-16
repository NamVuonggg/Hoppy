import type { Box } from './capture'

/** Picture work shared by the worker and the panel: both have `createImageBitmap` and `OffscreenCanvas`. */

/** The most a pasted / dropped / copied picture may weigh and measure: far above any screen (a 8K capture is 33 MP), far below what could exhaust memory when decoded */
export const MAX_IMAGE_BYTES = 50 * 1024 * 1024
export const MAX_IMAGE_PIXELS = 100_000_000

/** The width and height a PNG announces in its header (the first 24 bytes), without decoding it; null when it is not one */
export function pngSize(head: Uint8Array): { width: number; height: number } | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (head.length < 24 || !signature.every((b, i) => head[i] === b)) return null
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength)
  return { width: view.getUint32(16), height: view.getUint32(20) }
}

export const withinLimits = (bytes: number, width: number, height: number): boolean =>
  bytes <= MAX_IMAGE_BYTES && width > 0 && height > 0 && width * height <= MAX_IMAGE_PIXELS

/**
 * Refuses a picture that is too big BEFORE it is decoded where that can be told (the size of the file, a PNG's announced size:
 * a tiny file can claim billions of pixels), and after for the formats whose header is not read here.
 */
async function assertReasonable(blob: Blob): Promise<void> {
  const announced = pngSize(new Uint8Array(await blob.slice(0, 24).arrayBuffer()))
  if (blob.size > MAX_IMAGE_BYTES || (announced && !withinLimits(blob.size, announced.width, announced.height))) throw new Error('the picture is too big')
}

export interface Decoded { bitmap: ImageBitmap; width: number; height: number }

export async function decode(blob: Blob): Promise<Decoded> {
  const bitmap = await createImageBitmap(blob)
  return { bitmap, width: bitmap.width, height: bitmap.height }
}

/** `decode` for a picture somebody else made (pasted, dropped, on the clipboard): size-checked, never trusted */
async function decodeUntrusted(blob: Blob): Promise<Decoded> {
  await assertReasonable(blob)
  const decoded = await decode(blob)
  if (!withinLimits(blob.size, decoded.width, decoded.height)) { decoded.bitmap.close(); throw new Error('the picture is too big') }
  return decoded
}

const toPng = (canvas: OffscreenCanvas): Promise<Blob> => canvas.convertToBlob({ type: 'image/png' })

/** `captureVisibleTab` hands back a data URL */
export async function dataUrlToBlob(url: string): Promise<Blob> {
  return (await fetch(url)).blob()
}

/** Any picture the browser can read, as a PNG (a paste may be a JPEG or a WebP) */
export async function asPng(blob: Blob): Promise<{ png: Blob; width: number; height: number }> {
  const { bitmap, width, height } = await decodeUntrusted(blob)
  if (blob.type === 'image/png') { bitmap.close(); return { png: blob, width, height } }
  const canvas = new OffscreenCanvas(width, height)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
  bitmap.close()
  return { png: await toPng(canvas), width, height }
}

export async function crop(blob: Blob, box: Box): Promise<{ png: Blob; width: number; height: number }> {
  const { bitmap } = await decode(blob)
  const canvas = new OffscreenCanvas(box.w, box.h)
  canvas.getContext('2d')!.drawImage(bitmap, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h)
  bitmap.close()
  return { png: await toPng(canvas), width: box.w, height: box.h }
}

/** A small copy for the list (at most `maxWidth` wide; WebP keeps it light) */
export async function thumbnail(blob: Blob, maxWidth = 720): Promise<Blob> {
  const { bitmap, width, height } = await decode(blob)
  const scale = Math.min(1, maxWidth / width)
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.convertToBlob({ type: 'image/webp', quality: 0.85 })
}

/**
 * What a picture is, as a short text: its size and a SHA-256 of ALL its pixels. Re-encoding (the clipboard turns a PNG into another
 * PNG) keeps the pixels, so the same picture has the same fingerprint however it was written: that is how a screenshot already
 * taken in is not taken in again. (A downscaled sample would be cheaper, but two screenshots of the same page that differ in one
 * word would then look alike, and the second would be missed.)
 */
export async function fingerprint(blob: Blob): Promise<string> {
  const { bitmap, width, height } = await decodeUntrusted(blob)
  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  const digest = await crypto.subtle.digest('SHA-256', ctx.getImageData(0, 0, width, height).data)
  return `${width}x${height}:${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')}`
}
