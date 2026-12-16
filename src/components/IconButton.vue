<script setup lang="ts">
import type { ButtonVariants } from '@/components/ui/button'
import BIcon from '@/components/BIcon.vue'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/** An icon-only button: always with a tooltip and an accessible name; attributes and listeners go on the button (the tooltip draws nothing of its own) */
defineOptions({ inheritAttrs: false })
withDefaults(defineProps<{ icon: string; label: string; variant?: ButtonVariants['variant']; size?: ButtonVariants['size']; pressed?: boolean; disabled?: boolean }>(), { variant: 'ghost', size: 'icon-sm' })
</script>

<template>
  <Tooltip>
    <TooltipTrigger as-child>
      <Button v-bind="$attrs" :variant="pressed ? 'secondary' : variant" :size="size" :aria-label="label" :aria-pressed="pressed" :disabled="disabled" :class="pressed ? 'ring-1 ring-primary/60' : ''">
        <BIcon :name="icon" class="text-base" />
      </Button>
    </TooltipTrigger>
    <TooltipContent>{{ label }}</TooltipContent>
  </Tooltip>
</template>
