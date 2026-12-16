<script setup lang="ts">
import { MASCOT } from '@/lib/mascot'

/** Hoppy, still: the picture lives in public/mascot (src/lib/mascot.ts names it) */
</script>

<template>
  <img :src="MASCOT" alt="" draggable="false" decoding="async" />
</template>
