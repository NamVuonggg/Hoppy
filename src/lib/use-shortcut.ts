import { onMounted, ref } from 'vue'

/** The capture-area shortcut as Chrome shows it (⌥⇧S on a Mac, Alt+Shift+S elsewhere), or '' while none is set */
export function useShortcut() {
  const keys = ref('')
  onMounted(async () => {
    const commands = await chrome.commands.getAll().catch(() => [])
    keys.value = commands.find((c) => c.name === 'capture-area')?.shortcut ?? ''
  })
  /** Chrome's own page for changing it: only an extension page can open it */
  const openShortcuts = () => void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })
  return { keys, openShortcuts }
}
