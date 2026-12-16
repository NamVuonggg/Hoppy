<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import BIcon from '@/components/BIcon.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import SettingsGroup from '@/components/SettingsGroup.vue'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { THEMES, display, setDisplay, type Theme } from '@/lib/display'
import { LANGUAGES, uiLanguage, type Language } from '@/lib/settings'
import { MAX_SHOTS, clearShots } from '@/lib/shots'
import { change, settings, settingsLoaded } from '@/lib/use-settings'
import { useShortcut } from '@/lib/use-shortcut'
import { shots } from '@/lib/use-shots'

/** Hoppy's settings: display (language, theme), how screenshots get in, the saved ones, and how it works. Every change is saved at once. */
const { t } = useI18n()
const { keys, openShortcuts } = useShortcut()
const confirming = ref(false)

function setLanguage(value: unknown): void {
  if (!LANGUAGES.includes(value as Language)) return
  setDisplay({ language: value as Language })
  void change((s) => { s.language = value as Language })
}

async function clearAll(): Promise<void> {
  await clearShots()
  toast.success(t('settings.cleared'))
}
</script>

<template>
  <div v-if="settingsLoaded" class="grid gap-5" data-settings>
    <p class="text-sm text-muted-foreground">{{ t('settings.intro') }}</p>

    <div class="divide-y">
      <SettingsGroup :title="t('settings.display')" :hint="t('settings.displayHint')">
        <div class="grid grid-cols-2 gap-3">
          <div class="grid min-w-0 gap-1.5">
            <Label for="hoppy-ui-language">{{ t('settings.uiLanguage') }}</Label>
            <Select :model-value="settings.language" @update:model-value="setLanguage">
              <SelectTrigger id="hoppy-ui-language" class="w-full min-w-0" data-ui-language><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem v-for="l in LANGUAGES" :key="l" :value="l">{{ t(`settings.languages.${l}`) }}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div class="grid min-w-0 gap-1.5">
            <Label for="hoppy-theme">{{ t('settings.theme') }}</Label>
            <!-- keyed by the language: the trigger keeps the chosen item's text, so it is drawn again in the new language -->
            <Select :key="uiLanguage(settings, 'en')" :model-value="display.theme" @update:model-value="(v) => setDisplay({ theme: v as Theme })">
              <SelectTrigger id="hoppy-theme" class="w-full min-w-0" data-ui-theme><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem v-for="th in THEMES" :key="th" :value="th">
                  <BIcon :name="th === 'dark' ? 'moon-stars' : th === 'light' ? 'sun' : 'circle-half'" />{{ t(`settings.themes.${th}`) }}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </SettingsGroup>

      <SettingsGroup :title="t('settings.capture')" :hint="t('settings.captureHint')">
        <div class="flex items-center justify-between gap-4 rounded-lg border bg-card px-4 py-3">
          <Label for="hoppy-clipboard" class="flex min-w-0 flex-col items-start gap-0.5">
            <span class="text-sm font-medium">{{ t('settings.clipboard') }}</span>
            <span class="text-xs font-normal text-muted-foreground">{{ t('settings.clipboardHint') }}</span>
          </Label>
          <Switch id="hoppy-clipboard" :model-value="settings.clipboard" :aria-label="t('settings.clipboard')" data-clipboard @update:model-value="(on: boolean) => change((s) => { s.clipboard = on })" />
        </div>
      </SettingsGroup>

      <SettingsGroup :title="t('settings.shortcut')" :hint="keys ? t('settings.shortcutHint', { keys }) : t('settings.noShortcut')">
        <div><Button variant="outline" size="sm" @click="openShortcuts"><BIcon name="keyboard" />{{ t('settings.changeShortcut') }}</Button></div>
      </SettingsGroup>

      <SettingsGroup :title="t('settings.storage')" :hint="t('settings.storageHint', { max: MAX_SHOTS, count: shots.length })">
        <div><Button variant="destructive-ghost" size="sm" :disabled="!shots.length" data-clear-all @click="confirming = true"><BIcon name="trash3" />{{ t('settings.clearAll') }}</Button></div>
      </SettingsGroup>

      <SettingsGroup :title="t('settings.how')">
        <ul class="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
          <li>{{ t('settings.howLocal') }}</li>
          <li>{{ t('settings.howAsk') }}</li>
          <li>{{ t('settings.howDrag') }}</li>
        </ul>
      </SettingsGroup>
    </div>

    <ConfirmDialog v-model:open="confirming" :title="t('settings.clearTitle')" :body="t('settings.clearBody')" :confirm="t('settings.clearAll')" :cancel="t('settings.cancel')" @confirm="clearAll" />
  </div>
</template>
