<template>
  <div
    class="sheet-handle relative shrink-0 touch-none select-none"
    :class="dragging ? 'cursor-grabbing' : 'cursor-grab'"
    :style="handleStyle"
    role="separator"
    aria-orientation="horizontal"
    :aria-label="ariaLabel"
    @pointerdown="onPointerDown"
    @dblclick="emit('maximize')"
  >
    <div
      class="flex items-center justify-center px-4"
      :style="{ paddingTop: padding, paddingBottom: padding }"
    >
      <span
        class="block h-1 rounded-full transition-[width,background-color] duration-150"
        :class="barClass"
        :style="{ width: barWidth }"
      />
    </div>
    <span class="sr-only">{{ ariaLabel }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    /** Pixels of travel needed before a drag commits to close / maximize. */
    threshold?: number
    ariaLabel?: string
    /** Vertical padding of the touch target (keeps the pill easy to grab). */
    padding?: string
  }>(),
  {
    threshold: 80,
    ariaLabel: 'Arraste para baixo para fechar, para cima para maximizar',
    padding: '0.75rem',
  },
)

const emit = defineEmits<{
  /** Live vertical offset while dragging — lets the sheet follow the finger. */
  drag: [y: number]
  close: []
  maximize: []
}>()

const dragging = ref(false)
const offsetY = ref(0)
let startY = 0

const handleStyle = computed(() => ({
  transform: `translateY(${offsetY.value}px)`,
  transition: dragging.value ? 'none' : 'transform 250ms cubic-bezier(0.32, 0.72, 0, 1)',
}))

/** The pill stretches as the drag approaches its threshold. */
const barWidth = computed(() => {
  if (!dragging.value) return '2.5rem'
  const progress = Math.min(Math.abs(offsetY.value) / props.threshold, 1)
  return `${2.5 + progress * 1.5}rem`
})

/** Red = releasing now closes, green = releasing now maximizes. */
const barClass = computed(() => {
  if (!dragging.value) return 'bg-zinc-700'
  if (offsetY.value > 0) return offsetY.value >= props.threshold ? 'bg-red-400' : 'bg-zinc-500'
  return offsetY.value <= -props.threshold ? 'bg-emerald-400' : 'bg-zinc-500'
})

function onPointerDown(event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  dragging.value = true
  startY = event.clientY
  offsetY.value = 0
  emit('drag', 0)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp, { once: true })
  window.addEventListener('pointercancel', onPointerUp, { once: true })
}

function onPointerMove(event: PointerEvent) {
  if (!dragging.value) return
  offsetY.value = event.clientY - startY
  emit('drag', offsetY.value)
}

function onPointerUp() {
  if (!dragging.value) return
  const travelled = offsetY.value
  dragging.value = false
  offsetY.value = 0
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)

  if (travelled >= props.threshold) emit('close')
  else if (travelled <= -props.threshold) emit('maximize')
  else emit('drag', 0)
}

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
})
</script>
