<!-- eslint-disable vue/no-v-html -->
<template>
  <!--
    Live mode: every block of the note is shown rendered; the block you are writing in
    turns into raw markdown, so what you type renders as soon as you move on.
    Click a block to edit it. Other people's carets show as a colored bar and name.
  -->
  <div class="live-ed min-h-full p-4 text-sm text-zinc-200">
    <template v-if="!range">
      <div
        v-for="(b, i) in blocks"
        :key="`r${i}`"
        class="live-block notes-md"
        @click="activate(b.start, b.end)"
      >
        <i v-for="p in peersIn(b.start, b.end)" :key="p.key" class="live-mark" :style="{ '--c': p.color }"><b>{{ p.name }}</b></i>
        <div v-html="html(b.raw)" />
      </div>
    </template>
    <template v-else>
      <div
        v-for="(b, i) in before"
        :key="`b${i}`"
        class="live-block notes-md"
        @click="activate(b.start, b.end)"
      >
        <i v-for="p in peersIn(b.start, b.end)" :key="p.key" class="live-mark" :style="{ '--c': p.color }"><b>{{ p.name }}</b></i>
        <div v-html="html(b.raw)" />
      </div>
      <NotesNoteTextarea
        :key="`a${range.s}`"
        :model-value="mid"
        :offset="range.s"
        :peers="peers"
        auto
        focus-on-mount
        cls="live-raw font-mono text-[13px] leading-relaxed text-zinc-100"
        placeholder="Write markdown. It renders when you move to another block."
        @update:model-value="onInput"
        @caret="(s, e) => emit('caret', s, e)"
      />
      <div
        v-for="(b, i) in after"
        :key="`n${i}`"
        class="live-block notes-md"
        @click="activate(b.start, b.end)"
      >
        <i v-for="p in peersIn(b.start, b.end)" :key="p.key" class="live-mark" :style="{ '--c': p.color }"><b>{{ p.name }}</b></i>
        <div v-html="html(b.raw)" />
      </div>
    </template>
    <button type="button" class="mt-2 block w-full rounded border border-dashed border-[var(--eg-border)] py-2 text-[11px] text-zinc-500 transition hover:text-zinc-300" @click="addBlock">
      + paragraph
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { parseBlocks, type NoteBlock } from '~/lib/noteBlocks'
import { renderMarkdown } from '~/lib/markdown'
import type { NotePeer } from '~/composables/useNoteCursors'

const props = defineProps<{ modelValue: string, peers: NotePeer[] }>()
const emit = defineEmits<{ 'update:modelValue': [v: string], caret: [start: number, end: number] }>()

/** The block being edited, as an absolute range in the note text. null = nothing selected. */
const range = ref<{ s: number, e: number } | null>(null)

const blocks = computed(() => parseBlocks(props.modelValue))
const mid = computed(() => (range.value ? props.modelValue.slice(range.value.s, range.value.e) : ''))
const before = computed<NoteBlock[]>(() => (range.value ? parseBlocks(props.modelValue.slice(0, range.value.s)) : []))
const after = computed<NoteBlock[]>(() => {
  if (!range.value) return []
  const e = range.value.e
  return parseBlocks(props.modelValue.slice(e)).map((b) => ({ start: b.start + e, end: b.end + e, raw: b.raw }))
})

function html(raw: string): string {
  const t = raw.trim()
  return t ? renderMarkdown(t) : '<p class="text-zinc-600">&nbsp;</p>'
}
function activate(s: number, e: number) { range.value = { s, e } }
function onInput(v: string) {
  if (!range.value) return
  const { s, e } = range.value
  emit('update:modelValue', props.modelValue.slice(0, s) + v + props.modelValue.slice(e))
  range.value = { s, e: s + v.length }
}
function addBlock() {
  const t = props.modelValue
  const sep = !t || t.endsWith('\n\n') ? '' : t.endsWith('\n') ? '\n' : '\n\n'
  const s = t.length + sep.length
  emit('update:modelValue', t + sep)
  range.value = { s, e: s }
}
function peersIn(start: number, end: number): NotePeer[] {
  return props.peers.filter((p) => p.caret != null && p.caret >= start && (p.caret < end || (end === props.modelValue.length && p.caret <= end)))
}
onMounted(() => {
  // Entering Live to write: start in the last block.
  const b = blocks.value
  if (!b.length) range.value = { s: 0, e: 0 }
  else range.value = { s: b[b.length - 1]!.start, e: b[b.length - 1]!.end }
})
</script>

<style scoped>
.live-block { position: relative; border-radius: 6px; padding: 1px 6px; margin: 0 -6px; cursor: text; }
.live-block:hover { background: rgba(255, 255, 255, 0.04); }
.live-mark { position: absolute; left: -2px; top: 0; bottom: 0; width: 3px; background: var(--c); border-radius: 2px; }
.live-mark b { position: absolute; left: 6px; top: -2px; background: var(--c); color: #000; font: 600 9px/1 system-ui, sans-serif; padding: 2px 4px; border-radius: 3px; white-space: nowrap; }
:deep(.live-raw) { padding: 4px 6px; margin: 0 -6px; border-radius: 6px; background: rgba(255, 255, 255, 0.05); box-shadow: inset 2px 0 0 var(--eg-accent); }
</style>
