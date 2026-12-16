<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useDocumentVisibility, usePreferredReducedMotion } from '@vueuse/core'
import { CLIPS, STILL, clipUrl, nextClip, type ClipName } from '@/lib/mascot'

/**
 * Hoppy, playing one clip after another at random. The swap happens when a clip's length is up, on the shared resting
 * face, so it cannot be seen; the next clip is fetched while the current plays. Still under reduced motion; while the
 * panel is hidden the clock stops. One timer at a time.
 */
const reducedMotion = usePreferredReducedMotion()
const visibility = useDocumentVisibility()
const moving = computed<boolean>(() => reducedMotion.value !== 'reduce' && visibility.value !== 'hidden')
const current = ref<ClipName>('blink')
let timer: number | undefined

function queue() {
  window.clearTimeout(timer)
  if (!moving.value) return
  const upcoming = nextClip(current.value)
  new Image().src = clipUrl(upcoming) // into the cache, so it starts at once
  timer = window.setTimeout(() => {
    current.value = upcoming
    queue()
  }, CLIPS[current.value])
}

onMounted(queue)
onBeforeUnmount(() => window.clearTimeout(timer))
watch(moving, queue)
</script>

<template>
  <img :src="moving ? clipUrl(current) : STILL" alt="" draggable="false" decoding="async" :data-clip="moving ? current : 'still'" />
</template>
