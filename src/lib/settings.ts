/**
 * What the user chose, kept in chrome.storage.local of this browser profile only (never synced). `normalize` is the one place
 * that reads storage's untrusted shape, so a missing or damaged value is a default.
 */

export type UiLanguage = 'vi' | 'en' | 'ja' | 'zh'
export type Language = 'auto' | UiLanguage
export const UI_LANGUAGES: UiLanguage[] = ['vi', 'en', 'ja', 'zh']
export const LANGUAGES: Language[] = ['auto', ...UI_LANGUAGES]

export interface Settings {
  /** The language of the panel, the context menu and the area picker */
  language: Language
  /** Pick up an image from the clipboard (an OS screenshot copied with ⌃⌘⇧4, say) when the panel is opened or focused */
  clipboard: boolean
}

export const STORAGE_KEY = 'settings'

export const DEFAULT_SETTINGS: Settings = { language: 'auto', clipboard: true }

const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {})

export function normalize(raw: unknown): Settings {
  const r = record(raw)
  return {
    language: LANGUAGES.includes(r.language as Language) ? r.language as Language : DEFAULT_SETTINGS.language,
    clipboard: typeof r.clipboard === 'boolean' ? r.clipboard : DEFAULT_SETTINGS.clipboard,
  }
}

/** The browser's language as one of ours (English when it is none of them) */
export function browserUiLanguage(browserLanguage: string): UiLanguage {
  const code = browserLanguage.toLowerCase().split(/[-_]/)[0]
  return UI_LANGUAGES.find((l) => l === code) ?? 'en'
}

/** The language in use: the user's choice, else the browser's */
export function uiLanguage(settings: Settings, browserLanguage: string): UiLanguage {
  return settings.language !== 'auto' ? settings.language : browserUiLanguage(browserLanguage)
}

export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(STORAGE_KEY)
  return normalize(stored[STORAGE_KEY])
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: normalize(settings) })
}
