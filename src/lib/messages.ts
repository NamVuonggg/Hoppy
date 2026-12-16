import type { Box, CaptureError, CaptureMode, Viewport } from './capture'
import { CAPTURE_ERRORS } from './capture'

/**
 * The messages between Hoppy's parts. The panel asks the worker to capture; the area picker on the page (an injected script)
 * says what was picked or that it was cancelled. A message is trusted only when it comes from this extension (and, for the picker, from a tab).
 */
export const NOTICE_KEY = 'hoppy.notice' // chrome.storage.session: the worker leaves a failure here for the panel to say

type PanelMessage = { type: 'hoppy:capture'; mode: CaptureMode }
export type PickerMessage = { type: 'hoppy:region'; area: Box; viewport: Viewport } | { type: 'hoppy:cancel' }
export type CaptureReply = { ok: true } | { ok: false; error: CaptureError }

export interface Notice { code: CaptureError; at: number }

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export function parsePanel(message: unknown): PanelMessage | null {
  if (!isRecord(message) || message.type !== 'hoppy:capture') return null
  return message.mode === 'area' || message.mode === 'visible' ? { type: 'hoppy:capture', mode: message.mode } : null
}

export function parsePicker(message: unknown): PickerMessage | null {
  if (!isRecord(message)) return null
  if (message.type === 'hoppy:cancel') return { type: 'hoppy:cancel' }
  if (message.type !== 'hoppy:region' || !isRecord(message.area) || !isRecord(message.viewport)) return null
  const { x, y, w, h } = message.area
  const { w: vw, h: vh } = message.viewport
  if (![x, y, w, h, vw, vh].every(finite)) return null
  return { type: 'hoppy:region', area: { x: x as number, y: y as number, w: w as number, h: h as number }, viewport: { w: vw as number, h: vh as number } }
}

export function parseNotice(value: unknown): Notice | null {
  if (!isRecord(value) || !finite(value.at)) return null
  return CAPTURE_ERRORS.includes(value.code as CaptureError) ? { code: value.code as CaptureError, at: value.at } : null
}

/** Who may send what: the panel's message only from an extension page, the picker's only from a tab of this extension's script */
export function fromOwnPage(sender: { id?: string; url?: string }, extensionId: string, extensionOrigin: string): boolean {
  return sender.id === extensionId && !!sender.url?.startsWith(extensionOrigin)
}
export function fromOwnScript(sender: { id?: string; tab?: { id?: number } }, extensionId: string): boolean {
  return sender.id === extensionId && typeof sender.tab?.id === 'number'
}
