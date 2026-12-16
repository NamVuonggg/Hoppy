import { onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import { REV_KEY, listShots, type Shot } from './shots'

/** The screenshots, newest first, redrawn whenever anything (the worker, another copy of the panel) changes them */
export const shots = shallowRef<Shot[]>([])
export const loadedShots = ref(false)
/** The id of the screenshot that just arrived (for a brief highlight); cleared after a moment */
export const fresh = ref<string | null>(null)
let started = false

/** The same screenshot as before (same id and sizes): keep the old object, so its small copy is not reloaded (and the picture does not flicker) on every change elsewhere in the list */
function unchanged(a: Shot, b: Shot): boolean {
  return a.id === b.id && a.createdAt === b.createdAt && a.image.size === b.image.size && a.thumb.size === b.thumb.size && !!a.original === !!b.original
}

let latest = 0
async function refresh(): Promise<void> {
  const mine = ++latest
  const before = new Map(shots.value.map((s) => [s.id, s]))
  const read = await listShots()
  if (mine !== latest) return // a newer read is on its way: its answer is the one to show
  const next = read.map((s) => { const old = before.get(s.id); return old && unchanged(old, s) ? old : s })
  const added = next.find((s) => !before.has(s.id))
  shots.value = next
  if (loadedShots.value && added) {
    fresh.value = added.id
    setTimeout(() => { if (fresh.value === added.id) fresh.value = null }, 1800)
  }
  loadedShots.value = true
}

export function startShots(): void {
  if (started) return
  started = true
  void refresh()
  chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && changes[REV_KEY]) void refresh() })
}

/** An object URL for a blob, revoked when the blob changes or the component goes */
export function useObjectUrl(blob: () => Blob | undefined): Ref<string | undefined> {
  const url = ref<string>()
  watch(blob, (b) => {
    if (url.value) URL.revokeObjectURL(url.value)
    url.value = b ? URL.createObjectURL(b) : undefined
  }, { immediate: true })
  onBeforeUnmount(() => { if (url.value) URL.revokeObjectURL(url.value) })
  return url
}
