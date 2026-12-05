<template>
  <div class="relative min-h-0 w-full" :class="auto ? '' : 'h-full'">
    <!-- Mirror: same text and wrapping as the textarea, invisible, only draws other people's carets. -->
    <div ref="mirror" class="note-mirror pointer-events-none absolute inset-0 overflow-hidden" :class="cls" aria-hidden="true">
      <template v-for="(s, i) in segments" :key="i">
        <span>{{ s.text }}</span><span v-if="s.peer" class="peer-caret" :style="{ '--c': s.peer.color }"><b>{{ s.peer.name }}</b></span>
      </template>
      <span>&#8203;</span>
    </div>
    <textarea
      ref="ta"
      :value="modelValue"
      class="relative block w-full resize-none bg-transparent outline-none placeholder:text-zinc-600"
      :class="[cls, auto ? 'overflow-hidden' : 'h-full']"
      :placeholder="placeholder"
      :readonly="readonly"
      spellcheck="false"
      aria-label="Note text"
      @input="onInput"
      @keyup="emitCaret"
      @click="emitCaret"
      @select="emitCaret"
      @focus="emitCaret"
      @scroll="syncScroll"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { NotePeer } from '~/composables/useNoteCursors'

const props = defineProps<{
  modelValue: string
  /** absolute offset of this text inside the whole note (Live mode edits one block) */
  offset?: number
  peers?: NotePeer[]
  cls?: string
  placeholder?: string
  auto?: boolean
  readonly?: boolean
  focusOnMount?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [v: string], caret: [start: number, end: number], blur: [] }>()

const ta = ref<HTMLTextAreaElement | null>(null)
const mirror = ref<HTMLElement | null>(null)

const segments = computed(() => {
  const base = props.offset ?? 0
  const text = props.modelValue
  const marks = (props.peers ?? [])
    .filter((p) => p.caret != null && p.caret >= base && p.caret <= base + text.length)
    .map((p) => ({ at: p.caret! - base, peer: p }))
    .sort((a, b) => a.at - b.at)
  const out: { text: string, peer?: NotePeer }[] = []
  let cur = 0
  for (const m of marks) {
    out.push({ text: text.slice(cur, m.at), peer: m.peer })
    cur = m.at
  }
  out.push({ text: text.slice(cur) })
  return out
})

function fit() {
  const el = ta.value
  if (!el || !props.auto) return
  el.style.height = '0px'
  el.style.height = `${el.scrollHeight}px`
}
function onInput(e: Event) {
  emit('update:modelValue', (e.target as HTMLTextAreaElement).value)
  fit()
  emitCaret()
}
function emitCaret() {
  const el = ta.value
  if (!el) return
  const base = props.offset ?? 0
  emit('caret', base + el.selectionStart, base + el.selectionEnd)
}
function syncScroll() {
  if (mirror.value && ta.value) mirror.value.scrollTop = ta.value.scrollTop
}
watch(() => props.modelValue, () => nextTick(fit))
onMounted(() => {
  fit()
  if (props.focusOnMount && ta.value) {
    ta.value.focus()
    const n = ta.value.value.replace(/\n+$/, '').length
    ta.value.setSelectionRange(n, n)
    emitCaret()
  }
})
defineExpose({ focus: () => ta.value?.focus() })
</script>

<style scoped>
.note-mirror { color: transparent; white-space: pre-wrap; overflow-wrap: anywhere; }
.peer-caret { position: relative; display: inline-block; width: 0; height: 1.15em; vertical-align: text-bottom; }
.peer-caret::before { content: ''; position: absolute; left: -1px; top: 0; bottom: 0; width: 2px; background: var(--c); border-radius: 1px; }
.peer-caret b { position: absolute; left: -1px; bottom: 100%; transform: translateY(2px); background: var(--c); color: #000; font: 600 9px/1 system-ui, sans-serif; padding: 2px 4px; border-radius: 3px 3px 3px 0; white-space: nowrap; }
</style>
