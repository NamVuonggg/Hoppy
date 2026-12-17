<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowReactive, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import BIcon from '@/components/BIcon.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import IconButton from '@/components/IconButton.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { COLORS, DEFAULT_COLOR, LEVELS, TOOLS, Marks, displayScale, fontSize, isTiny, lineWidth, rectBetween, render, type Level, type Point, type Shape, type Tool } from '@/lib/annotate'
import { decode, thumbnail } from '@/lib/image'
import { updateShot, type Shot } from '@/lib/shots'

/**
 * Marking up one screenshot: a red box, a highlight, an arrow, the pen, some text, a blur over what must not be read. The marks live
 * in the picture's pixels (annotate.ts); "Done" bakes them into the PNG and keeps the untouched picture as `original`, so
 * "Back to original" always works. Nothing is saved until Done.
 */
const props = defineProps<{ shot: Shot }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()

const ICONS: Record<Tool, string> = { rect: 'square', highlight: 'highlighter', arrow: 'arrow-up-right', pen: 'pencil', text: 'fonts', blur: 'grid-3x3' }
const COLOR_NAMES: Record<string, string> = { '#e5322d': 'red', '#ffd60a': 'yellow', '#16a34a': 'green', '#2563eb': 'blue', '#111111': 'black', '#ffffff': 'white' }

const canvas = ref<HTMLCanvasElement | null>(null)
const stage = ref<HTMLElement | null>(null)
const bitmap = shallowRef<ImageBitmap | null>(null)
const tool = ref<Tool>('rect')
const colors = ref<Record<Tool, string>>({ ...DEFAULT_COLOR })
const level = ref<Level>(2)
const marks = shallowReactive(new Marks())
const draft = shallowRef<Shape | null>(null)
const confirmDiscard = ref(false)
const confirmReset = ref(false)
const saving = ref(false)
const writing = ref<{ at: Point; left: number; top: number; text: string } | null>(null)
const textInput = ref<{ $el?: HTMLInputElement } | null>(null)

const color = computed({ get: () => colors.value[tool.value], set: (c: string) => { colors.value[tool.value] = c } })
const dirty = computed(() => marks.shapes.length > 0)

let origin: Point | null = null
let frame = 0

function redraw(): void {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    const el = canvas.value
    const base = bitmap.value
    if (!el || !base) return
    const ctx = el.getContext('2d')!
    ctx.clearRect(0, 0, el.width, el.height)
    render(ctx, base, draft.value ? [...marks.shapes, draft.value] : marks.shapes)
  })
}
watch([() => marks.shapes, draft], redraw)

onMounted(async () => {
  const decoded = await decode(props.shot.image)
  bitmap.value = decoded.bitmap
  await nextTick()
  redraw()
})
onBeforeUnmount(() => { cancelAnimationFrame(frame); bitmap.value?.close() })

/** Where the pointer is, in the picture's pixels */
function at(event: PointerEvent): Point {
  const box = canvas.value!.getBoundingClientRect()
  return { x: ((event.clientX - box.left) * canvas.value!.width) / box.width, y: ((event.clientY - box.top) * canvas.value!.height) / box.height }
}
const scale = (): number => displayScale(canvas.value!.width, canvas.value!.getBoundingClientRect().width)
const bounds = () => ({ width: canvas.value!.width, height: canvas.value!.height })

function onDown(event: PointerEvent): void {
  if (event.button !== 0 || !bitmap.value) return
  const p = at(event)
  if (tool.value === 'text') {
    commitText()
    const box = stage.value!.getBoundingClientRect()
    writing.value = { at: p, left: event.clientX - box.left, top: event.clientY - box.top, text: '' }
    event.preventDefault()
    void nextTick(() => textInput.value?.$el?.focus())
    return
  }
  canvas.value!.setPointerCapture(event.pointerId)
  origin = p
  const c = color.value
  const k = scale()
  const size = lineWidth(level.value, k)
  switch (tool.value) {
    case 'rect': draft.value = { kind: 'rect', color: c, size, x: p.x, y: p.y, w: 0, h: 0 }; break
    case 'highlight': draft.value = { kind: 'highlight', color: c, x: p.x, y: p.y, w: 0, h: 0 }; break
    case 'blur': draft.value = { kind: 'blur', x: p.x, y: p.y, w: 0, h: 0 }; break
    case 'arrow': draft.value = { kind: 'arrow', color: c, size, from: p, to: p }; break
    case 'pen': draft.value = { kind: 'pen', color: c, size, points: [p] }; break
  }
}

function onMove(event: PointerEvent): void {
  const d = draft.value
  if (!d || !origin) return
  const p = at(event)
  if (d.kind === 'rect' || d.kind === 'highlight' || d.kind === 'blur') draft.value = { ...d, ...rectBetween(origin, p, bounds()) }
  else if (d.kind === 'arrow') draft.value = { ...d, to: p }
  else if (d.kind === 'pen') draft.value = { ...d, points: [...d.points, p] }
}

function onUp(): void {
  const d = draft.value
  draft.value = null
  origin = null
  if (d && !isTiny(d, 4 * scale())) marks.add(d)
}

/** The typed text becomes a mark (Enter, or clicking away); Esc drops it */
function commitText(): void {
  const w = writing.value
  writing.value = null
  if (!w) return
  const shape: Shape = { kind: 'text', color: color.value, size: fontSize(level.value, scale()), at: w.at, text: w.text }
  if (!isTiny(shape, 0)) marks.add(shape)
}

async function done(): Promise<void> {
  commitText()
  if (!dirty.value || !bitmap.value || saving.value) return emit('close')
  saving.value = true
  try {
    const out = new OffscreenCanvas(bitmap.value.width, bitmap.value.height)
    render(out.getContext('2d')!, bitmap.value, marks.shapes)
    const png = await out.convertToBlob({ type: 'image/png' })
    // false: the screenshot was deleted while it was being edited (from another panel, or pushed out by the cap): say so, do not bring it back
    if (!(await updateShot({ ...props.shot, image: png, thumb: await thumbnail(png), original: props.shot.original ?? props.shot.image }))) throw new Error('gone')
    toast.success(t('editor.saved'))
    emit('close')
  } catch {
    toast.error(t('editor.failed'))
  } finally {
    saving.value = false
  }
}

function cancel(): void {
  if (dirty.value || writing.value?.text) confirmDiscard.value = true
  else emit('close')
}

async function backToOriginal(): Promise<void> {
  const original = props.shot.original
  if (!original) return
  try {
    const { original: _drop, ...rest } = props.shot
    if (!(await updateShot({ ...rest, image: original, thumb: await thumbnail(original) }))) throw new Error('gone')
    emit('close')
  } catch {
    toast.error(t('editor.failed'))
  }
}

function onKey(event: KeyboardEvent): void {
  if (event.target instanceof HTMLInputElement) return
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    if (event.shiftKey) marks.redo()
    else marks.undo()
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="grid gap-3" data-editor>
    <div class="sticky top-0 z-10 -mx-4 -mt-4 grid gap-2 border-b bg-background/95 px-4 py-3 backdrop-blur">
      <div class="flex flex-wrap items-center gap-1" role="toolbar" :aria-label="t('editor.title')">
        <IconButton v-for="tl in TOOLS" :key="tl" :icon="ICONS[tl]" :label="t(`editor.tools.${tl}`)" :pressed="tool === tl" :data-tool="tl" @click="commitText(); tool = tl" />
        <span class="mx-auto" />
        <IconButton icon="arrow-counterclockwise" :label="t('editor.undo')" :disabled="!marks.canUndo" data-act="undo" @click="marks.undo()" />
        <IconButton icon="arrow-clockwise" :label="t('editor.redo')" :disabled="!marks.canRedo" data-act="redo" @click="marks.redo()" />
      </div>
      <div v-if="tool !== 'blur'" class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div class="flex items-center gap-1.5" role="radiogroup" :aria-label="t('editor.title')">
          <Tooltip v-for="c in COLORS" :key="c">
            <TooltipTrigger as-child>
              <button
                type="button"
                role="radio"
                :aria-checked="color === c"
                :aria-label="t(`editor.colors.${COLOR_NAMES[c]}`)"
                class="grid size-6 place-items-center rounded-full border outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                :class="color === c ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : ''"
                :style="{ backgroundColor: c }"
                :data-color="c"
                @click="color = c"
              />
            </TooltipTrigger>
            <TooltipContent>{{ t(`editor.colors.${COLOR_NAMES[c]}`) }}</TooltipContent>
          </Tooltip>
        </div>
        <div v-if="tool !== 'highlight'" class="flex items-center gap-1" role="radiogroup" :aria-label="t('editor.size')">
          <Button v-for="l in LEVELS" :key="l" size="xs" :variant="level === l ? 'secondary' : 'ghost'" role="radio" :aria-checked="level === l" :class="level === l ? 'ring-1 ring-primary/60' : ''" :data-level="l" @click="level = l">{{ t(`editor.sizes.${l}`) }}</Button>
        </div>
      </div>
      <p v-else class="flex items-center gap-1.5 text-xs text-muted-foreground"><BIcon name="info-circle" />{{ t('editor.blurHint') }}</p>
    </div>

    <div ref="stage" class="relative">
      <canvas
        ref="canvas"
        :width="shot.width"
        :height="shot.height"
        class="block h-auto w-full touch-none rounded-md border bg-muted/40"
        :class="tool === 'text' ? 'cursor-text' : 'cursor-crosshair'"
        data-canvas
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
      />
      <Input
        v-if="writing"
        ref="textInput"
        v-model="writing.text"
        class="absolute h-7 w-48 max-w-[calc(100%-1rem)] bg-background px-2 text-sm"
        :style="{ left: `${writing.left}px`, top: `${writing.top}px` }"
        :placeholder="t('editor.textPlaceholder')"
        data-text-input
        @keydown.enter.prevent="commitText"
        @keydown.esc.prevent="writing = null"
        @blur="commitText"
      />
    </div>

    <div class="sticky bottom-0 z-10 -mx-4 -mb-4 flex items-center gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur">
      <Button v-if="shot.original" variant="ghost" size="sm" data-act="reset" @click="confirmReset = true">{{ t('editor.reset') }}</Button>
      <span class="mx-auto" />
      <Button variant="outline" data-act="cancel" @click="cancel">{{ t('editor.cancel') }}</Button>
      <Button :disabled="saving" data-act="done" @click="done"><BIcon name="check-lg" />{{ t('editor.done') }}</Button>
    </div>

    <ConfirmDialog v-model:open="confirmDiscard" :title="t('editor.discardTitle')" :body="t('editor.discardBody')" :confirm="t('editor.discard')" :cancel="t('editor.keep')" @confirm="emit('close')" />
    <ConfirmDialog v-model:open="confirmReset" :title="t('editor.resetTitle')" :body="t('editor.resetBody')" :confirm="t('editor.reset')" :cancel="t('shot.cancel')" @confirm="backToOriginal" />
  </div>
</template>
