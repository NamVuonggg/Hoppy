import { ref } from 'vue'
import { setDisplay, display } from './display'
import { DEFAULT_SETTINGS, STORAGE_KEY, loadSettings, normalize, saveSettings, type Language, type Settings } from './settings'

/** The settings, shared by every view of the panel and kept in step with other open copies of it (the `storage` event) */
export const settings = ref<Settings>(normalize(DEFAULT_SETTINGS))
export const settingsLoaded = ref(false)

/** The panel's language is the saved choice, else the browser's (mirrored into `display`, which the i18n locale follows) */
function follow(next: Settings): void {
  if (display.value.language !== next.language) setDisplay({ language: next.language as Language })
}

export async function change(patch: (s: Settings) => void): Promise<void> {
  const next = normalize(settings.value) // a fresh plain copy (a Vue proxy cannot be structured-cloned)
  patch(next)
  settings.value = normalize(next)
  await saveSettings(settings.value)
}

export async function initSettings(): Promise<void> {
  settings.value = await loadSettings()
  follow(settings.value)
  settingsLoaded.value = true
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[STORAGE_KEY]) return
    const next = normalize(changes[STORAGE_KEY].newValue)
    if (JSON.stringify(next) === JSON.stringify(settings.value)) return
    settings.value = next
    follow(next)
  })
}
