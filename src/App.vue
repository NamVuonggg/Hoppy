<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ConfigProvider } from 'reka-ui'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import EditorView from '@/components/EditorView.vue'
import GalleryView from '@/components/GalleryView.vue'
import HoppyMascot from '@/components/HoppyMascot.vue'
import IconButton from '@/components/IconButton.vue'
import SettingsView from '@/components/SettingsView.vue'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { dark } from '@/lib/display'
import { NOTICE_KEY, parseNotice } from '@/lib/messages'
import { initSettings } from '@/lib/use-settings'
import { shots, startShots } from '@/lib/use-shots'

/** Hoppy's side panel. The header stays at the top; only `main` scrolls: the page itself never does (main.css). Three views: the screenshots, the editor for one of them, the settings. */
const { t } = useI18n()
type View = { name: 'gallery' } | { name: 'settings' } | { name: 'edit'; id: string }
const view = ref<View>({ name: 'gallery' })
const editing = computed(() => {
  const v = view.value
  return v.name === 'edit' ? shots.value.find((s) => s.id === v.id) : undefined
})
const main = ref<HTMLElement | null>(null)

// A capture the worker could not finish leaves its reason in session storage (the panel may not have been open): say it once
let said = 0
function say(raw: unknown): void {
  const notice = parseNotice(raw)
  if (!notice || notice.at <= said || Date.now() - notice.at > 15000) return
  said = notice.at
  toast.error(t(`err.${notice.code}`))
}
function onSession(changes: Record<string, chrome.storage.StorageChange>, area: string): void {
  if (area === 'session' && changes[NOTICE_KEY]) say(changes[NOTICE_KEY].newValue)
}

// A screenshot that just arrived is at the top: bring the list back there
let count = -1
function onShots(): void {
  if (count >= 0 && shots.value.length > count && view.value.name === 'gallery') main.value?.scrollTo({ top: 0, behavior: 'smooth' })
  count = shots.value.length
}

function go(next: View): void {
  view.value = next
  main.value?.scrollTo({ top: 0 })
}

// A file dropped anywhere the panel does not take it (the editor, the settings, the header) would make Chrome open it IN the panel,
// replacing Hoppy: refuse it. The list's own handler takes images before this runs.
function refuseStrayFiles(event: DragEvent): void {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
}

onMounted(async () => {
  window.addEventListener('dragover', refuseStrayFiles)
  window.addEventListener('drop', refuseStrayFiles)
  await initSettings()
  startShots()
  say((await chrome.storage.session.get(NOTICE_KEY))[NOTICE_KEY])
  chrome.storage.onChanged.addListener(onSession)
  chrome.storage.onChanged.addListener(onShots)
})
onBeforeUnmount(() => {
  window.removeEventListener('dragover', refuseStrayFiles)
  window.removeEventListener('drop', refuseStrayFiles)
  chrome.storage.onChanged.removeListener(onSession)
  chrome.storage.onChanged.removeListener(onShots)
})
</script>

<template>
  <!-- scroll-body=false: the page never scrolls (main.css), so there is nothing for reka-ui to lock or pad -->
  <ConfigProvider :scroll-body="false">
    <TooltipProvider :delay-duration="300">
      <div class="flex h-dvh flex-col">
        <header class="panel-fade shrink-0 border-b">
          <div class="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 py-3">
            <HoppyMascot class="-my-1 size-10 shrink-0" />
            <!-- Icon and name only, as Pomorio's: the wordmark in the brand face, the full stop in the text colour -->
            <h1 class="min-w-0 flex-1 font-brand text-2xl leading-tight font-semibold tracking-wide" data-wordmark>Hoppy.</h1>
            <span v-if="view.name === 'settings'" class="text-sm text-muted-foreground">{{ t('settings.title') }}</span>
            <span v-else-if="view.name === 'edit'" class="text-sm text-muted-foreground">{{ t('editor.title') }}</span>
            <IconButton v-if="view.name === 'gallery'" icon="gear" :label="t('settings.title')" data-open-settings @click="go({ name: 'settings' })" />
            <IconButton v-else-if="view.name === 'settings'" icon="arrow-left" :label="t('settings.back')" data-back @click="go({ name: 'gallery' })" />
          </div>
        </header>
        <main ref="main" class="panel-in min-h-0 flex-1 overflow-y-scroll [scrollbar-gutter:stable]" data-scroll>
          <div class="mx-auto w-full max-w-2xl p-4">
            <Transition name="view" mode="out-in">
              <SettingsView v-if="view.name === 'settings'" key="settings" />
              <EditorView v-else-if="editing" :key="`edit-${editing.id}`" :shot="editing" @close="go({ name: 'gallery' })" />
              <GalleryView v-else key="gallery" @edit="(id) => go({ name: 'edit', id })" />
            </Transition>
          </div>
        </main>
      </div>
      <Toaster :theme="dark ? 'dark' : 'light'" position="bottom-center" close-button />
    </TooltipProvider>
  </ConfigProvider>
</template>
