<template>
  <!--
    Left-side Notes panel. Collapsed: a slim tab centered vertically on the left
    edge with only ~20% of it peeking in (full on hover/focus). Click expands the
    panel. Markdown renders live while typing. Notes live in this browser only
    (localStorage), nothing is sent to the server.
  -->
  <Teleport to="body">
    <button
      v-if="!open"
      type="button"
      class="notes-tab fixed left-0 top-1/2 z-[60] -translate-y-1/2 rounded-r-xl border border-l-0 border-[var(--eg-border)] bg-[var(--eg-panel)] px-2 py-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-300 shadow-lg transition-transform duration-200 hover:translate-x-0 focus-visible:translate-x-0"
      aria-label="Open notes"
      :aria-expanded="open"
      @click="open = true"
    >
      <span class="[writing-mode:vertical-rl]">Notes</span>
    </button>

    <Transition name="notes">
      <aside
        v-if="open"
        class="fixed left-0 top-0 z-[185] flex h-full w-[min(94vw,30rem)] flex-col border-r border-[var(--eg-border)] bg-[var(--eg-panel)]/98 shadow-2xl backdrop-blur-xl"
        role="complementary"
        aria-label="Notes"
      >
        <header class="flex shrink-0 items-center gap-2 border-b border-[var(--eg-border)] px-3 py-2.5">
          <h2 class="text-sm font-semibold text-white">Notes</h2>
          <div class="ml-2 flex rounded-md border border-[var(--eg-border)] text-[11px]">
            <button
              v-for="m in modes"
              :key="m"
              type="button"
              class="px-2 py-1 capitalize transition"
              :class="mode === m ? 'bg-[var(--eg-accent-soft)] text-white' : 'text-zinc-400 hover:text-white'"
              @click="mode = m"
            >
              {{ m }}
            </button>
          </div>
          <button type="button" class="ml-auto rounded p-1 text-zinc-400 transition hover:text-white" aria-label="Close notes" @click="open = false">
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </header>

        <nav class="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[var(--eg-border)] px-2 py-1.5" aria-label="Notes list">
          <button
            v-for="n in notes"
            :key="n.id"
            type="button"
            class="max-w-[9rem] shrink-0 truncate rounded px-2 py-1 text-[11px] transition"
            :class="n.id === activeId ? 'bg-[var(--eg-accent-soft)] text-white' : 'text-zinc-400 hover:text-white'"
            @click="activeId = n.id"
          >
            {{ titleOf(n.id) }}
          </button>
          <button type="button" class="shrink-0 rounded px-2 py-1 text-[11px] text-[var(--eg-accent)] hover:text-white" @click="addNote">+ New</button>
        </nav>

        <div class="flex min-h-0 flex-1" :class="mode === 'split' ? 'flex-col' : ''">
          <textarea
            v-if="mode !== 'preview'"
            v-model="draft"
            class="min-h-0 w-full flex-1 resize-none bg-transparent p-4 font-mono text-[13px] leading-relaxed text-zinc-200 outline-none placeholder:text-zinc-600"
            :class="mode === 'split' ? 'border-b border-[var(--eg-border)]' : ''"
            placeholder="# Title&#10;Write in markdown. **bold**, *italic*, - lists, `code`"
            spellcheck="false"
            aria-label="Note text"
          />
          <!-- eslint-disable-next-line vue/no-v-html -->
          <div
            v-if="mode !== 'edit'"
            class="notes-md min-h-0 w-full flex-1 overflow-y-auto p-4 text-sm text-zinc-200"
            v-html="html"
          />
        </div>

        <footer class="flex shrink-0 items-center justify-between border-t border-[var(--eg-border)] px-3 py-1.5 text-[10px] text-zinc-500">
          <span v-if="live">Shared live with everyone connected</span>
          <span v-else>Local copy, syncs when connected</span>
          <button type="button" class="text-zinc-500 transition hover:text-red-400" @click="removeNote">Delete note</button>
        </footer>
      </aside>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { renderMarkdown } from '~/lib/markdown'
import { useNotes } from '~/composables/useNotes'

const modes = ['edit', 'split', 'preview'] as const
const open = ref(false)
const mode = useLocalStorage<(typeof modes)[number]>('eg-notes-mode', 'split')

const { notes, activeId, live, ready, noteText, addNote: addSharedNote, removeNote: removeSharedNote } = useNotes()

const active = computed(() => notes.value.find((n) => n.id === activeId.value) ?? notes.value[0])
watch(notes, (list) => {
  if (!list.length) { if (ready.value) addSharedNote() } // wait for the shared snapshot before creating
  else if (!list.some((n) => n.id === activeId.value)) activeId.value = list[0]!.id
}, { immediate: true, deep: true })

const activeText = computed(() => (active.value ? noteText(active.value.id).value : ''))
const html = computed(() => renderMarkdown(activeText.value))

const draft = computed<string>({
  get: () => activeText.value,
  set: (v) => { if (active.value) noteText(active.value.id).value = v },
})

function titleOf(id: string): string {
  const text = noteText(id).value
  const first = text.split('\n').find((l) => l.trim()) ?? ''
  return first.replace(/^#+\s*/, '').trim() || 'Untitled'
}
function addNote() {
  addSharedNote()
  if (mode.value === 'preview') mode.value = 'split'
}
function removeNote() {
  if (!active.value || !window.confirm('Delete this note for everyone?')) return
  removeSharedNote(active.value.id)
}
</script>

<style scoped>
.notes-tab { transform: translate(-80%, -50%); }
.notes-tab:hover, .notes-tab:focus-visible { transform: translate(0, -50%); }
.notes-enter-active, .notes-leave-active { transition: transform 0.2s ease, opacity 0.2s ease; }
.notes-enter-from, .notes-leave-to { transform: translateX(-100%); opacity: 0; }
.notes-md :deep(h1) { font-size: 1.5rem; font-weight: 700; margin: 0 0 .6rem; color: #fff; }
.notes-md :deep(h2) { font-size: 1.25rem; font-weight: 700; margin: 1rem 0 .5rem; color: #fff; }
.notes-md :deep(h3), .notes-md :deep(h4), .notes-md :deep(h5), .notes-md :deep(h6) { font-size: 1.05rem; font-weight: 600; margin: .9rem 0 .4rem; color: #fff; }
.notes-md :deep(p) { margin: 0 0 .7rem; line-height: 1.55; }
.notes-md :deep(ul), .notes-md :deep(ol) { margin: 0 0 .7rem 1.2rem; }
.notes-md :deep(ul) { list-style: disc; }
.notes-md :deep(ol) { list-style: decimal; }
.notes-md :deep(li.task) { list-style: none; margin-left: -1.1rem; }
.notes-md :deep(blockquote) { border-left: 3px solid var(--eg-accent); padding-left: .75rem; color: #a1a1aa; margin: 0 0 .7rem; }
.notes-md :deep(code) { background: #1f1f1f; padding: 0 .3rem; border-radius: 4px; font-size: .85em; }
.notes-md :deep(pre) { background: #141414; padding: .7rem; border-radius: 8px; overflow-x: auto; margin: 0 0 .7rem; }
.notes-md :deep(pre code) { background: none; padding: 0; }
.notes-md :deep(a) { color: var(--eg-accent); text-decoration: underline; }
.notes-md :deep(hr) { border-color: var(--eg-border); margin: 1rem 0; }
</style>
