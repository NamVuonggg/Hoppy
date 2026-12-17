<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import BIcon from '@/components/BIcon.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import IconButton from '@/components/IconButton.vue'
import { Button } from '@/components/ui/button'
import { copyImage } from '@/lib/clipboard'
import { fillDrag } from '@/lib/drag'
import { deleteShot, fileName, type Shot } from '@/lib/shots'
import { fresh, useObjectUrl } from '@/lib/use-shots'

/** One screenshot in the list: the picture (drag it anywhere), when and from where, and what you can do with it */
const props = defineProps<{ shot: Shot }>()
defineEmits<{ edit: [] }>()
const { t, locale } = useI18n()
const thumb = useObjectUrl(() => props.shot.thumb)
const confirming = ref(false)
const dpr = window.devicePixelRatio || 1 // a small screenshot is not blown up past its own size
const taken = computed(() => new Intl.DateTimeFormat(locale.value === 'zh' ? 'zh-CN' : locale.value, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }).format(props.shot.createdAt))

/** The whole picture goes with the drag, as a file: what an upload box or a chat reads when something is dropped on it */
function onDragStart(event: DragEvent): void {
  if (!event.dataTransfer) return
  const file = new File([props.shot.image], fileName(props.shot.createdAt), { type: 'image/png' })
  const url = URL.createObjectURL(props.shot.image)
  fillDrag(event.dataTransfer, file, url)
  event.dataTransfer.setDragImage(event.currentTarget as HTMLImageElement, 24, 24)
  ;(event.currentTarget as HTMLElement).addEventListener('dragend', () => setTimeout(() => URL.revokeObjectURL(url), 30000), { once: true })
}

async function copy(): Promise<void> {
  try {
    await copyImage(props.shot.image)
    toast.success(t('shot.copied'))
  } catch {
    toast.error(t('shot.copyFailed'))
  }
}

function save(): void {
  const url = URL.createObjectURL(props.shot.image)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName(props.shot.createdAt)
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
</script>

<template>
  <li class="grid gap-3.5 p-4 transition-colors duration-700" :class="fresh === shot.id ? 'bg-primary/10' : ''" :data-shot="shot.id">
    <img
      v-if="thumb"
      :src="thumb"
      :alt="t('shot.drag')"
      :title="t('shot.drag')"
      draggable="true"
      class="mx-auto max-h-72 w-full cursor-grab rounded-md border bg-muted/40 object-contain active:cursor-grabbing"
      :style="{ maxWidth: `${shot.width / dpr}px` }"
      :width="shot.width"
      :height="shot.height"
      data-shot-image
      @dragstart="onDragStart"
      @dblclick="$emit('edit')"
    />
    <div class="grid gap-1">
      <p class="flex items-center gap-2 text-xs text-muted-foreground">
        <span>{{ taken }}</span>
        <span v-if="shot.original" class="rounded-full bg-primary/10 px-2 py-px text-[0.6875rem] font-medium text-primary" data-edited>{{ t('shot.edited') }}</span>
      </p>
      <p class="truncate text-xs text-muted-foreground">
        {{ shot.width }} × {{ shot.height }} · {{ shot.host ? t('shot.from', { host: shot.host }) : t(`shot.sources.${shot.source}`) }}
      </p>
    </div>
    <div class="flex items-center gap-2">
      <Button variant="secondary" class="flex-1" data-act="edit" @click="$emit('edit')"><BIcon name="pencil-square" />{{ t('shot.edit') }}</Button>
      <div class="flex items-center gap-1">
        <IconButton icon="copy" size="icon" :label="t('shot.copy')" data-act="copy" @click="copy" />
        <IconButton icon="download" size="icon" :label="t('shot.save')" data-act="save" @click="save" />
        <IconButton icon="trash3" size="icon" :label="t('shot.delete')" variant="destructive-ghost" data-act="delete" @click="confirming = true" />
      </div>
    </div>
    <ConfirmDialog v-model:open="confirming" :title="t('shot.deleteTitle')" :body="t('shot.deleteBody')" :confirm="t('shot.delete')" :cancel="t('shot.cancel')" @confirm="deleteShot(shot.id)" />
  </li>
</template>
