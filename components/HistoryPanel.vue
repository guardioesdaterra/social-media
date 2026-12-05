<template>
  <Teleport to="body">
    <div
      v-show="modelOpen"
      class="fixed inset-0 z-[100] flex pointer-events-none"
      :class="{ 'items-end pb-4 sm:pb-6': isMobile, 'items-center justify-center p-4 sm:p-6': !isMobile }"
      @click.self="close"
    >
      <!-- Backdrop -->
      <div
        class="backdrop absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-300"
        :class="{ 'opacity-100': modelOpen, 'opacity-0': !modelOpen }"
      />

      <!-- Sheet -->
      <div
        class="sheet pointer-events-auto w-full bg-[var(--eg-panel)] border border-[var(--eg-border)] shadow-2xl overflow-hidden flex flex-col"
        :class="{
          'fixed bottom-0 left-0 right-0 rounded-t-3xl mx-0 mb-0 max-w-none': isMobile,
          'fixed top-[50%] left-[50%] max-w-2xl max-h-[84vh] rounded-2xl mx-auto': !isMobile,
        }"
      >
        <div class="flex justify-center px-4 py-2 shrink-0">
          <div class="w-10 h-1 rounded-full bg-zinc-700" />
        </div>

        <!-- Header -->
        <div class="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--eg-border)] shrink-0 bg-black/40 backdrop-blur-sm">
          <div class="flex items-center gap-2">
            <div class="h-6 w-6 rounded-xl bg-[var(--eg-accent)] flex items-center justify-center text-[10px] font-bold text-black shadow-lg">
              ✎
            </div>
            <div class="min-w-0">
              <h3 class="text-sm font-semibold text-white truncate">Edit history</h3>
              <p class="text-[10px] text-zinc-500 truncate">
                {{ count }} edition{{ count === 1 ? '' : 's' }} recorded
              </p>
            </div>
          </div>
          <div class="ml-auto flex items-center gap-1">
            <button type="button" class="rounded border border-[var(--eg-border)] px-2 py-1 text-[11px] text-zinc-300 transition hover:text-white disabled:opacity-30" :disabled="!canUndo" :title="undoLabel ? `Undo: ${undoLabel}` : 'Nothing to undo'" @click="emit('undo')">↶ Undo <span class="text-zinc-500">Ctrl+Z</span></button>
            <button type="button" class="rounded border border-[var(--eg-border)] px-2 py-1 text-[11px] text-zinc-300 transition hover:text-white disabled:opacity-30" :disabled="!canRedo" @click="emit('redo')">↷ Redo <span class="text-zinc-500">Ctrl+Y</span></button>
          </div>
          <button
            type="button"
            class="eg-icon-btn shrink-0 text-zinc-400 hover:text-white"
            aria-label="Close edit history"
            @click="close"
          >
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- List -->
        <div class="flex-1 overflow-y-auto p-3 sm:p-4">
          <div v-if="entries.length === 0" class="py-12 text-center">
            <div class="inline-flex flex-col items-center gap-2 text-zinc-500">
              <svg class="h-12 w-12 text-zinc-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p class="text-xs">No editions recorded yet.</p>
            </div>
          </div>

          <div
            v-for="e in entries"
            :key="e.id"
            class="eg-card p-3 mb-2 last:mb-0 border-l-2 border-transparent"
            :style="{ borderLeftColor: e.userColor }"
          >
            <div class="flex items-start gap-2">
              <span class="shrink-0 h-2 w-2 mt-1 rounded-full" :style="{ background: e.userColor }" />
              <div class="flex-1 min-w-0">
                <div class="flex flex-wrap items-center gap-2 mb-1">
                  <span class="text-[10px] font-medium text-white truncate max-w-[40%]">{{ e.userName }}</span>
                  <span
                    class="inline-flex items-center rounded px-1.5 py-0 text-[9px] font-medium leading-none"
                    :style="{ background: actionColor(e.action) + '15', color: actionColor(e.action) }"
                  >
                    {{ actionLabel(e.action) }}
                  </span>
                  <span
                    v-if="e.day"
                    class="inline-flex items-center rounded px-1.5 py-0 text-[9px] font-medium leading-none"
                    :style="{ background: kindColor(e.kind) + '15', color: kindColor(e.kind) }"
                  >
                    {{ e.kind }}
                  </span>
                  <span class="ml-auto text-[10px] text-zinc-500 whitespace-nowrap">{{ timeAgo(e.at) }}</span>
                </div>
                <p class="text-sm font-semibold text-white truncate" :title="e.title">
                  {{ e.title }}
                </p>
              </div>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="border-t border-[var(--eg-border)] px-5 py-3 shrink-0 bg-black/40 backdrop-blur-sm">
          <p class="text-[10px] text-zinc-600 text-center">
            Every post, topic, newsletter and site update edit is recorded here, across all open tabs. Ctrl+Z / Ctrl+Y undo and redo only your own changes.
          </p>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useWindowSize } from '@vueuse/core'
import { useEditionsHistory } from '~/composables/useEditionsHistory'
import { timeAgo } from '~/lib/colors'
import { dayLabel } from '~/lib/calendar'

const props = defineProps<{
  open?: boolean
  canUndo?: boolean
  canRedo?: boolean
  undoLabel?: string
}>()

const emit = defineEmits<{
  undo: []
  redo: []
  close: []
}>()

const modelOpen = computed({
  get: () => props.open ?? false,
  set: (v) => { if (!v) emit('close') },
})

function close() {
  emit('close')
}

const { width } = useWindowSize()
const isDesktop = computed(() => width.value >= 640)
const isMobile = computed(() => !isDesktop.value)

const { entries, count } = useEditionsHistory()

const actionColors: Record<string, string> = {
  created: '#22c55e',
  updated: '#3b82f6',
  deleted: '#ef4444',
  moved: '#f59e0b',
  approved: '#22c55e',
  declined: '#ef4444',
}

const kindColors: Record<string, string> = {
  post: '#71717a',
  newsletter: '#3b82f6',
  site_update: '#a855f7',
  topic: '#a855f7',
  setting: '#71717a',
}

function actionColor(action: string): string {
  return actionColors[action] ?? '#71717a'
}

function kindColor(kind: string): string {
  return kindColors[kind] ?? '#71717a'
}

function actionLabel(action: string): string {
  const map: Record<string, string> = {
    created: 'Created',
    updated: 'Updated',
    deleted: 'Deleted',
    moved: 'Moved',
    approved: 'Approved',
    declined: 'Declined',
  }
  return map[action] ?? action
}

// Escape key closes the panel
watch(modelOpen, (value) => {
  if (!value) return
  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
    }
  }
  window.addEventListener('keydown', onKeydown, true)
  return () => window.removeEventListener('keydown', onKeydown, true)
})
</script>
