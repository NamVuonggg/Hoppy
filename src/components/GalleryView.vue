<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import BIcon from '@/components/BIcon.vue'
import HoppyMascot from '@/components/HoppyMascot.vue'
import IconButton from '@/components/IconButton.vue'
import ShotCard from '@/components/ShotCard.vue'
import { Button } from '@/components/ui/button'
import { markSeen, newClipboardImage, readClipboardImage } from '@/lib/clipboard'
import { isForeignImageDrag } from '@/lib/drag'
import { asPng, thumbnail } from '@/lib/image'
import type { CaptureReply } from '@/lib/messages'
import type { CaptureMode } from '@/lib/capture'
import { addShot, type Source } from '@/lib/shots'
import { settings } from '@/lib/use-settings'
import { useShortcut } from '@/lib/use-shortcut'
import { loadedShots, shots } from '@/lib/use-shots'

/** The list of screenshots, newest first, with the ways to get one in: capture (area / visible page), paste, drop, and the clipboard */
defineEmits<{ edit: [id: string] }>()
const { t } = useI18n()
const { keys, openShortcuts } = useShortcut()
const dragging = ref(false)
const busy = ref<CaptureMode | null>(null)

/** Keep a picture the person gave us (not one we captured: the worker does that). False when it is not a readable image. */
async function ingest(blob: Blob, source: Source, said: string): Promise<boolean> {
  try {
    const { png, width, height } = await asPng(blob)
    await addShot({ image: png, thumb: await thumbnail(png), width, height, source })
    await markSeen(png) // so the clipboard pick-up does not add the same picture again
    if (said) toast.success(said)
    return true
  } catch {
    toast.error(t('gallery.cannotRead'))
    return false
  }
}

async function capture(mode: CaptureMode): Promise<void> {
  busy.value = mode
  try {
    const ask = () => chrome.runtime.sendMessage({ type: 'hoppy:capture', mode }) as Promise<CaptureReply | null>
    let reply = await ask()
    // The toolbar click that opened the panel only allows the page that was in front then: ask once for the right to capture any page
    if (reply && !reply.ok && reply.error === 'permission') {
      if (await chrome.permissions.request({ origins: ['<all_urls>'] }).catch(() => false)) reply = await ask()
    }
    if (!reply?.ok) toast.error(t(`err.${reply?.error ?? 'failed'}`))
  } finally {
    busy.value = null
  }
}

/** A screenshot taken with the computer's own tool and copied to the clipboard: taken in when the panel is opened or clicked into, once */
let picking = false
async function pickUp(): Promise<void> {
  if (picking || !settings.value.clipboard || !document.hasFocus()) return
  picking = true
  try {
    const blob = await newClipboardImage()
    if (blob) await ingest(blob, 'clipboard', t('gallery.addedClipboard'))
  } catch {
    // Nothing the person asked for: a clipboard picture that cannot be read or is too big is simply not taken in (pasting it says why)
  } finally {
    picking = false
  }
}

async function pasteButton(): Promise<void> {
  const blob = await readClipboardImage()
  if (!blob) return void toast.info(t('gallery.nothingToPaste'))
  await ingest(blob, 'paste', t('gallery.addedPaste'))
}

function onPaste(event: ClipboardEvent): void {
  const file = [...(event.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
  if (!file) return
  event.preventDefault()
  void ingest(file, 'paste', t('gallery.addedPaste'))
}

function onDragLeave(event: DragEvent): void {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) dragging.value = false
}
function onDragOver(event: DragEvent): void {
  if (!isForeignImageDrag(event.dataTransfer)) return
  event.preventDefault()
  dragging.value = true
}
async function onDrop(event: DragEvent): Promise<void> {
  dragging.value = false
  if (!isForeignImageDrag(event.dataTransfer)) return
  event.preventDefault()
  for (const file of [...event.dataTransfer!.files].filter((f) => f.type.startsWith('image/'))) await ingest(file, 'drop', t('gallery.addedDrop'))
}

onMounted(() => {
  document.addEventListener('paste', onPaste)
  window.addEventListener('focus', pickUp)
  setTimeout(pickUp, 300) // the panel has just opened: a screenshot taken a moment ago is waiting on the clipboard
})
onBeforeUnmount(() => {
  document.removeEventListener('paste', onPaste)
  window.removeEventListener('focus', pickUp)
})
</script>

<template>
  <div class="relative grid gap-4" data-gallery @dragover="onDragOver" @dragleave="onDragLeave" @drop="onDrop">
    <div class="grid gap-2">
      <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
        <Button class="h-auto min-h-8 py-1.5 leading-tight whitespace-normal" :disabled="busy !== null" data-capture="area" @click="capture('area')"><BIcon name="crop" />{{ t('gallery.area') }}</Button>
        <Button variant="secondary" class="h-auto min-h-8 py-1.5 leading-tight whitespace-normal" :disabled="busy !== null" data-capture="visible" @click="capture('visible')"><BIcon name="window" />{{ t('gallery.visible') }}</Button>
        <IconButton icon="clipboard" variant="outline" size="icon" class="h-auto min-h-8" :label="t('gallery.paste')" data-paste @click="pasteButton" />
      </div>
      <p class="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground" data-shortcut>
        <template v-if="keys">
          <BIcon name="keyboard" /><span>{{ t('gallery.shortcut', { keys: '' }).trim() }}</span><kbd class="rounded border bg-muted px-1.5 py-px font-sans text-[0.6875rem] font-medium text-foreground" data-keys>{{ keys }}</kbd>
        </template>
        <span v-else>{{ t('gallery.noShortcut') }}</span>
        <Button variant="link" size="xs" class="h-auto p-0 text-xs" @click="openShortcuts">{{ t('gallery.changeShortcut') }}</Button>
      </p>
    </div>

    <ul v-if="shots.length" class="divide-y overflow-hidden rounded-lg border bg-card" data-shot-list>
      <ShotCard v-for="shot in shots" :key="shot.id" :shot="shot" @edit="$emit('edit', shot.id)" />
    </ul>
    <div v-else-if="loadedShots" class="grid justify-items-center gap-3 rounded-lg border border-dashed px-6 py-10 text-center" data-empty>
      <HoppyMascot class="size-24" />
      <div class="grid gap-1">
        <h2 class="text-sm font-medium">{{ t('gallery.emptyTitle') }}</h2>
        <p class="text-xs text-muted-foreground">{{ t('gallery.emptyBody') }}</p>
      </div>
    </div>
    <p v-if="shots.length" class="flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><BIcon name="hand-index" />{{ t('gallery.dragHint') }}</p>

    <div v-if="dragging" class="pointer-events-none absolute -inset-2 z-10 grid place-items-center rounded-xl border-2 border-dashed border-primary bg-background/85 text-sm font-medium text-primary" data-drop-overlay>{{ t('gallery.dropHere') }}</div>
  </div>
</template>
