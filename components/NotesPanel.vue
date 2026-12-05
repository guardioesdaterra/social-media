<template>
  <!--
    Left-side Notes panel. Collapsed: a slim tab centered vertically on the left
    edge with only ~20% of it peeking in (full on hover/focus). Click expands the
    panel. Opens read only. Live mode renders markdown as you write. Modes and cursor
    positions of everyone online travel over a realtime broadcast (client only).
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
        class="notes-aside fixed left-0 top-0 z-[185] flex flex-col border-r border-[var(--eg-border)] bg-[var(--eg-panel)]/98 shadow-2xl backdrop-blur-xl"
        :class="resizing ? 'select-none' : ''"
        :style="asideStyle"
        role="complementary"
        aria-label="Notes"
        @keydown.capture="onPanelKey"
      >
        <!-- Drag the right edge (width), the bottom edge (height) or the corner (both). Double click resets. -->
        <div class="notes-resize notes-resize-e" role="separator" aria-orientation="vertical" aria-label="Resize notes width" title="Drag to resize" @pointerdown="startResize($event, 'e')" @dblclick="resetSize" />
        <div class="notes-resize notes-resize-s" role="separator" aria-orientation="horizontal" aria-label="Resize notes height" title="Drag to resize" @pointerdown="startResize($event, 's')" @dblclick="resetSize" />
        <div class="notes-resize notes-resize-se" aria-label="Resize notes" title="Drag to resize" @pointerdown="startResize($event, 'se')" @dblclick="resetSize" />
        <header class="flex shrink-0 items-center gap-2 border-b border-[var(--eg-border)] px-3 py-2.5">
          <h2 class="text-sm font-semibold text-white">Notes</h2>
          <div class="ml-2 flex rounded-md border border-[var(--eg-border)] text-[11px]" role="group" aria-label="Notes mode">
            <button
              v-for="m in mainModes"
              :key="m.id"
              type="button"
              class="px-2 py-1 transition"
              :class="mode === m.id ? 'bg-[var(--eg-accent-soft)] text-white' : 'text-zinc-400 hover:text-white'"
              :aria-pressed="mode === m.id"
              @click="setMode(m.id)"
            >
              {{ m.label }}
            </button>
          </div>
          <div class="relative">
            <button
              type="button"
              class="rounded border border-[var(--eg-border)] px-1.5 py-1 text-[11px] transition"
              :class="mode === 'edit' || mode === 'split' ? 'bg-[var(--eg-accent-soft)] text-white' : 'text-zinc-400 hover:text-white'"
              aria-label="More modes"
              :aria-expanded="menuOpen"
              @click="menuOpen = !menuOpen"
            >
              {{ mode === 'edit' ? 'Raw' : mode === 'split' ? 'Split' : '⋯' }}
            </button>
            <div v-if="menuOpen" class="absolute left-0 top-full z-10 mt-1 w-44 rounded-md border border-[var(--eg-border)] bg-[var(--eg-panel)] p-1 text-[11px] shadow-xl">
              <button
                v-for="m in moreModes"
                :key="m.id"
                type="button"
                class="block w-full rounded px-2 py-1.5 text-left transition hover:bg-white/5"
                :class="mode === m.id ? 'text-white' : 'text-zinc-400'"
                @click="setMode(m.id); menuOpen = false"
              >
                {{ m.label }}<span class="block text-[10px] text-zinc-500">{{ m.hint }}</span>
              </button>
              <div class="mt-1 border-t border-[var(--eg-border)] px-2 pt-1.5 pb-1">
                <span class="mb-1 block text-[10px] text-zinc-500">My cursor color</span>
                <div class="flex flex-wrap items-center gap-1">
                  <button
                    v-for="c in AVATAR_COLORS"
                    :key="c"
                    type="button"
                    class="h-4 w-4 rounded-full ring-1 ring-white/20"
                    :style="{ background: c, outline: myColor === c ? '2px solid #fff' : 'none' }"
                    :aria-label="`Cursor color ${c}`"
                    @click="setMyColor(c)"
                  />
                  <input type="color" :value="myColor" class="h-5 w-5 cursor-pointer border-0 bg-transparent p-0" aria-label="Pick any cursor color" @input="setMyColor(($event.target as HTMLInputElement).value)">
                </div>
              </div>
            </div>
          </div>
          <div class="ml-auto flex items-center gap-0.5">
            <button type="button" class="rounded px-1.5 py-1 text-[13px] text-zinc-400 transition hover:text-white disabled:opacity-30" :disabled="!undoState.canUndo" aria-label="Undo (Ctrl+Z)" title="Undo (Ctrl+Z). Only your own changes." @click="undo">↶</button>
            <button type="button" class="rounded px-1.5 py-1 text-[13px] text-zinc-400 transition hover:text-white disabled:opacity-30" :disabled="!undoState.canRedo" aria-label="Redo (Ctrl+Y)" title="Redo (Ctrl+Y)" @click="redo">↷</button>
          </div>
          <button type="button" class="rounded p-1 text-zinc-400 transition hover:text-white" aria-label="Close notes" @click="open = false">
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </header>

        <div v-if="confirmDelete" class="flex shrink-0 items-center gap-2 border-b border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-100" role="alertdialog" aria-label="Confirm delete">
          <span class="min-w-0 flex-1 truncate">Move "{{ titleOf(confirmDelete) }}" to Deleted notes?</span>
          <button type="button" class="rounded px-2 py-1 text-zinc-300 hover:text-white" @click="confirmDelete = null">Cancel</button>
          <button type="button" class="rounded bg-red-500 px-2.5 py-1 font-semibold text-white hover:bg-red-400" @click="removeNote">Delete</button>
        </div>
        <div v-if="confirmPurge" class="flex shrink-0 items-center gap-2 border-b border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-100" role="alertdialog" aria-label="Confirm permanent delete">
          <span class="min-w-0 flex-1 truncate">Permanently delete "{{ titleOf(confirmPurge) }}" for everyone? This cannot be undone.</span>
          <button type="button" class="rounded px-2 py-1 text-zinc-300 hover:text-white" @click="confirmPurge = null">Cancel</button>
          <button type="button" class="rounded bg-red-500 px-2.5 py-1 font-semibold text-white hover:bg-red-400" @click="purge">Delete forever</button>
        </div>

        <nav class="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[var(--eg-border)] px-2 py-1.5" aria-label="Notes list">
          <div
            v-for="n in notes"
            :key="n.id"
            class="note-tab group flex max-w-[11rem] shrink-0 items-center rounded transition"
            :class="n.id === activeId ? 'bg-[var(--eg-accent-soft)] text-white' : 'text-zinc-400 hover:bg-white/5 hover:text-white'"
          >
            <button
              type="button"
              class="note-del ml-1 flex h-5 w-5 shrink-0 items-center justify-center rounded text-red-300 transition hover:bg-red-500/20 hover:text-red-200 focus-visible:opacity-100"
              :class="n.id === activeId ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'"
              :aria-label="`Delete note ${titleOf(n.id)}`"
              title="Delete note"
              @click="confirmDelete = n.id"
            >
              <svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3" /></svg>
            </button>
            <button type="button" class="min-w-0 truncate py-1 pl-1 pr-2 text-[11px]" @click="activeId = n.id">{{ titleOf(n.id) }}</button>
          </div>
          <button type="button" class="shrink-0 rounded px-2 py-1 text-[11px] text-[var(--eg-accent)] hover:text-white" @click="addNote">+ New</button>
          <button
            type="button"
            class="ml-auto shrink-0 rounded px-2 py-1 text-[11px] transition"
            :class="showDeleted ? 'bg-[var(--eg-accent-soft)] text-white' : 'text-zinc-400 hover:text-white'"
            :aria-pressed="showDeleted"
            @click="showDeleted = !showDeleted"
          >
            Deleted ({{ deletedNotes.length }})
          </button>
        </nav>

        <div v-if="here.length" class="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[var(--eg-border)] px-3 py-1.5 text-[10px]" aria-label="People in notes">
          <span class="text-zinc-500">Here now:</span>
          <span
            v-for="p in here"
            :key="p.key"
            class="inline-flex items-center gap-1 rounded-full bg-white/5 px-2 py-0.5 text-zinc-300"
            :title="p.noteId === activeId ? 'Same note' : 'Another note'"
          >
            <i class="h-2 w-2 rounded-full" :style="{ background: p.color }" />
            {{ p.name }}
            <span class="text-zinc-500">{{ MODE_LABEL[p.mode] }}{{ p.noteId === activeId ? '' : ' · other note' }}</span>
          </span>
        </div>

        <!-- Deleted notes: restore or delete forever. -->
        <section v-if="showDeleted" class="min-h-0 flex-1 overflow-y-auto p-3" aria-label="Deleted notes">
          <p v-if="!deletedNotes.length" class="py-8 text-center text-xs text-zinc-600">No deleted notes.</p>
          <div v-for="n in deletedNotes" :key="n.id" class="eg-card mb-2 flex items-center gap-2 rounded-lg border border-[var(--eg-border)] p-2.5">
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-semibold text-white">{{ titleOf(n.id) }}</p>
              <p class="truncate text-[10px] text-zinc-500">Deleted {{ timeAgo(n.deletedAt ?? 0) }}{{ n.deletedBy ? ` by ${n.deletedBy}` : '' }}</p>
            </div>
            <button type="button" class="rounded border border-[var(--eg-border)] px-2 py-1 text-[11px] text-zinc-200 hover:text-white" @click="restore(n.id)">Restore</button>
            <button type="button" class="rounded px-2 py-1 text-[11px] text-red-300 hover:bg-red-500/10 hover:text-red-200" @click="confirmPurge = n.id">Delete forever</button>
          </div>
        </section>

        <div v-else class="min-h-0 flex-1" :class="mode === 'split' ? 'flex flex-col' : 'flex'">
          <!-- Read only (default on open). Hover shows the pen that enters Live mode. -->
          <div v-if="mode === 'readonly'" class="group relative min-h-0 w-full flex-1 overflow-y-auto">
            <button
              type="button"
              class="notes-pen absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--eg-border)] bg-[var(--eg-panel)] text-zinc-300 opacity-0 shadow-lg transition hover:text-white focus-visible:opacity-100 group-hover:opacity-100"
              aria-label="Edit note (Live mode)"
              title="Edit"
              @click="setMode('live')"
            >
              <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M16.86 4.49a2.1 2.1 0 013 3L8.5 18.86 4 20l1.14-4.5L16.86 4.49z" /></svg>
            </button>
            <div class="p-4 text-sm text-zinc-200">
              <div v-for="(b, i) in readBlocks" :key="i" class="live-read notes-md relative">
                <i v-for="p in caretsIn(b.start, b.end)" :key="p.key" class="read-mark" :style="{ '--c': p.color }"><b>{{ p.name }}</b></i>
                <!-- eslint-disable-next-line vue/no-v-html -->
                <div v-html="renderMarkdown(b.raw.trim())" />
              </div>
              <p v-if="!readBlocks.length" class="text-zinc-600">Empty note. Hover and click the pen to write.</p>
            </div>
          </div>

          <!-- Live: blocks render, the block you write in is raw. -->
          <div v-else-if="mode === 'live'" class="min-h-0 w-full flex-1 overflow-y-auto">
            <NotesLiveEditor v-model="draft" :peers="notePeers" @caret="onCaret" />
          </div>

          <!-- Raw / Split: unrendered markdown (and a rendered pane below in Split). -->
          <template v-else>
            <div class="min-h-0 w-full flex-1" :class="mode === 'split' ? 'border-b border-[var(--eg-border)]' : ''">
              <NotesNoteTextarea
                v-model="draft"
                :peers="notePeers"
                cls="p-4 font-mono text-[13px] leading-relaxed text-zinc-200"
                placeholder="# Title&#10;Write in markdown. **bold**, *italic*, - lists, `code`"
                @caret="onCaret"
              />
            </div>
            <!-- eslint-disable-next-line vue/no-v-html -->
            <div v-if="mode === 'split'" class="notes-md min-h-0 w-full flex-1 overflow-y-auto p-4 text-sm text-zinc-200" v-html="html" />
          </template>
        </div>

        <footer class="flex shrink-0 items-center justify-between border-t border-[var(--eg-border)] px-3 py-1.5 text-[10px] text-zinc-500">
          <span v-if="live">Shared live with everyone connected</span>
          <span v-else>Local copy, syncs when connected</span>
        </footer>
      </aside>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { manager } from '~/composables/useSupabaseAuth'
import { renderMarkdown } from '~/lib/markdown'
import { useNotes } from '~/composables/useNotes'
import { useNoteCursors, type NotesMode } from '~/composables/useNoteCursors'
import { AVATAR_COLORS, timeAgo } from '~/lib/colors'
import { parseBlocks } from '~/lib/noteBlocks'

const mainModes: { id: NotesMode, label: string }[] = [
  { id: 'readonly', label: 'Read' },
  { id: 'live', label: 'Live' },
]
const moreModes: { id: NotesMode, label: string, hint: string }[] = [
  { id: 'edit', label: 'Raw markdown', hint: 'Unrendered text, edit only' },
  { id: 'split', label: 'Split', hint: 'Raw text and rendered side by side' },
]
const MODE_LABEL: Record<NotesMode, string> = { readonly: 'reading', live: 'live', edit: 'raw', split: 'split' }
const open = ref(false)
const menuOpen = ref(false)
const confirmDelete = ref<string | null>(null)
// Always starts read only when the page loads. Nothing is stored: opening Notes never lands in edit mode.
const mode = ref<NotesMode>('readonly')
const { peers, join, leave, report, myColor, setMyColor } = useNoteCursors()
const caret = ref<{ s: number, e: number } | null>(null)

const { notes, deletedNotes, activeId, live, ready, noteText, addNote: addSharedNote, removeNote: removeSharedNote, restoreNote, purgeNote, undoState, undo, redo } = useNotes()
const showDeleted = ref(false)
const confirmPurge = ref<string | null>(null)

// ---- resizable window (drag the edges). Size is kept in this browser. ----
const DEFAULT_W = 480
const MIN_W = 280
const MIN_H = 260
const size = useLocalStorage<{ w: number, h: number | null }>('eg-notes-size', { w: DEFAULT_W, h: null })
const resizing = ref(false)
const asideStyle = computed(() => ({
  width: `min(96vw, ${Math.max(MIN_W, size.value.w)}px)`,
  height: size.value.h ? `min(100vh, ${Math.max(MIN_H, size.value.h)}px)` : '100%',
}))
function startResize(ev: PointerEvent, edge: 'e' | 's' | 'se') {
  const el = (ev.currentTarget as HTMLElement).parentElement
  if (!el) return
  ev.preventDefault()
  const target = ev.currentTarget as HTMLElement
  target.setPointerCapture(ev.pointerId)
  const sx = ev.clientX
  const sy = ev.clientY
  const w0 = el.getBoundingClientRect().width
  const h0 = el.getBoundingClientRect().height
  resizing.value = true
  const move = (e: PointerEvent) => {
    const w = edge === 's' ? size.value.w : Math.min(window.innerWidth * 0.96, Math.max(MIN_W, w0 + e.clientX - sx))
    const h = edge === 'e' ? size.value.h : Math.min(window.innerHeight, Math.max(MIN_H, h0 + e.clientY - sy))
    size.value = { w: Math.round(w), h: h == null ? null : Math.round(h) }
  }
  const up = () => {
    resizing.value = false
    target.removeEventListener('pointermove', move)
    target.removeEventListener('pointerup', up)
    target.removeEventListener('pointercancel', up)
  }
  target.addEventListener('pointermove', move)
  target.addEventListener('pointerup', up)
  target.addEventListener('pointercancel', up)
}
function resetSize() { size.value = { w: DEFAULT_W, h: null } }

// ---- Ctrl+Z / Ctrl+Y: your own changes in the shared notes only ----
function onPanelKey(e: KeyboardEvent) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return
  const k = e.key.toLowerCase()
  const isUndo = k === 'z' && !e.shiftKey
  const isRedo = k === 'y' || (k === 'z' && e.shiftKey)
  if (!isUndo && !isRedo) return
  e.preventDefault()
  e.stopPropagation()
  if (isUndo) undo(); else redo()
}
function restore(id: string) { restoreNote(id); showDeleted.value = false }
function purge() {
  if (!confirmPurge.value) return
  purgeNote(confirmPurge.value)
  confirmPurge.value = null
}

const active = computed(() => notes.value.find((n) => n.id === activeId.value) ?? notes.value[0])
watch(notes, (list) => {
  if (!list.length) { if (ready.value) addSharedNote() } // wait for the shared snapshot before creating
  else if (!list.some((n) => n.id === activeId.value)) activeId.value = list[0]!.id
}, { immediate: true, deep: true })

const activeText = computed(() => (active.value ? noteText(active.value.id).value : ''))
const html = computed(() => renderMarkdown(activeText.value))
const readBlocks = computed(() => parseBlocks(activeText.value))

/** People who have Notes open, and the ones whose caret is in this note. */
const here = computed(() => peers.value.filter((p) => p.noteId))
const notePeers = computed(() => peers.value.filter((p) => p.noteId === activeId.value && p.caret != null && p.mode !== 'readonly'))
function caretsIn(start: number, end: number) {
  const len = activeText.value.length
  return notePeers.value.filter((p) => p.caret! >= start && (p.caret! < end || (end === len && p.caret! <= end)))
}

function setMode(m: NotesMode) {
  mode.value = m
  if (m === 'readonly') caret.value = null
  report({ mode: m, note: activeId.value, o: m === 'readonly' ? null : caret.value?.s ?? null, e: m === 'readonly' ? null : caret.value?.e ?? null })
}
function onCaret(s: number, e: number) {
  caret.value = { s, e }
  report({ mode: mode.value, note: activeId.value, o: s, e })
}
watch(open, (o) => {
  if (o) { join(); report({ mode: mode.value, note: activeId.value, o: null, e: null }) }
  else { leave() }
})
watch(activeId, (id) => { caret.value = null; confirmDelete.value = null; if (open.value) report({ note: id, o: null, e: null }) })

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
  if (mode.value === 'readonly') setMode('live')
}
function removeNote() {
  if (!confirmDelete.value) return
  removeSharedNote(confirmDelete.value, manager.value?.name || manager.value?.email || '')
  confirmDelete.value = null
}
</script>

<style scoped>
.notes-aside { max-height: 100vh; }
.notes-resize { position: absolute; z-index: 5; touch-action: none; }
.notes-resize-e { top: 0; bottom: 0; right: -4px; width: 9px; cursor: ew-resize; }
.notes-resize-s { left: 0; right: 0; bottom: -4px; height: 9px; cursor: ns-resize; }
.notes-resize-se { right: -5px; bottom: -5px; width: 14px; height: 14px; cursor: nwse-resize; z-index: 6; }
.notes-resize:hover, .notes-resize:active { background: var(--eg-accent); opacity: .55; }
.live-read { border-radius: 6px; padding: 1px 6px; margin: 0 -6px; }
.read-mark { position: absolute; left: -2px; top: 0; bottom: 0; width: 3px; background: var(--c); border-radius: 2px; }
.read-mark b { position: absolute; left: 6px; top: -2px; background: var(--c); color: #000; font: 600 9px/1 system-ui, sans-serif; padding: 2px 4px; border-radius: 3px; white-space: nowrap; }
.notes-tab { transform: translate(-80%, -50%); }
.notes-tab:hover, .notes-tab:focus-visible { transform: translate(0, -50%); }
.notes-enter-active, .notes-leave-active { transition: transform 0.2s ease, opacity 0.2s ease; }
.notes-enter-from, .notes-leave-to { transform: translateX(-100%); opacity: 0; }
</style>

<style>
/* Markdown look shared by Read, Split and Live (rendered blocks live in child components). */
.notes-md h1 { font-size: 1.5rem; font-weight: 700; margin: 0 0 .6rem; color: #fff; }
.notes-md h2 { font-size: 1.25rem; font-weight: 700; margin: 1rem 0 .5rem; color: #fff; }
.notes-md h3, .notes-md h4, .notes-md h5, .notes-md h6 { font-size: 1.05rem; font-weight: 600; margin: .9rem 0 .4rem; color: #fff; }
.notes-md p { margin: 0 0 .7rem; line-height: 1.55; }
.notes-md ul, .notes-md ol { margin: 0 0 .7rem 1.2rem; }
.notes-md ul { list-style: disc; }
.notes-md ol { list-style: decimal; }
.notes-md li.task { list-style: none; margin-left: -1.1rem; }
.notes-md blockquote { border-left: 3px solid var(--eg-accent); padding-left: .75rem; color: #a1a1aa; margin: 0 0 .7rem; }
.notes-md code { background: #1f1f1f; padding: 0 .3rem; border-radius: 4px; font-size: .85em; }
.notes-md pre { background: #141414; padding: .7rem; border-radius: 8px; overflow-x: auto; margin: 0 0 .7rem; }
.notes-md pre code { background: none; padding: 0; }
.notes-md a { color: var(--eg-accent); text-decoration: underline; }
.notes-md hr { border-color: var(--eg-border); margin: 1rem 0; }
</style>
