<template>
  <div
    :class="[
      'flex gap-3 mb-2',
      { 'pl-6': comment.parent_id },
      { 'opacity-60': comment.resolved },
    ]"
  >
    <div class="shrink-0 relative mt-0.5">
      <span
        class="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 text-[11px] font-bold shrink-0"
        :style="{ background: avatarColor(comment.author_email || comment.author_name || 'u'), color: '#fff' }"
      >
        {{ initials(comment.author_name) }}
      </span>
    </div>

    <div class="flex-1 min-w-0">
      <div class="flex items-center gap-2 mb-0.5">
        <span class="text-xs font-semibold text-white truncate max-w-[200px]">{{ comment.author_name }}</span>
        <span v-if="comment.resolved" class="flex-shrink-0 inline-flex items-center rounded bg-green-500/10 px-1.5 py-0.5 text-[9px] text-green-400">
          Resolved
        </span>
        <span class="ml-auto text-[10px] text-zinc-500 truncate max-w-[30%]">{{ formatDate(comment.created_at) }}</span>
      </div>
      <p class="text-sm text-zinc-200 leading-relaxed whitespace-pre-line break-words">
        {{ comment.body }}
      </p>

      <div class="mt-2 flex flex-wrap items-center gap-1 text-[11px] sm:gap-2 sm:text-[10px]">
        <button
          type="button"
          class="shrink-0 inline-flex min-h-11 items-center gap-1 rounded px-2 text-zinc-400 hover:text-white transition"
          @click="$emit('reply', comment)"
        >
          <span class="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true">↳</span>
          Reply
        </button>
        <button
          v-if="canManage(comment)"
          type="button"
          class="shrink-0 inline-flex min-h-11 items-center gap-1 rounded px-2 text-red-400 hover:text-red-300 transition"
          @click="$emit('resolve', comment.id, !comment.resolved)"
        >
          <span class="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true">
            {{ comment.resolved ? '↻' : '✓' }}
          </span>
          {{ comment.resolved ? 'Reopen' : 'Resolve' }}
        </button>
        <button
          v-if="canDelete(comment)"
          type="button"
          class="ml-auto inline-flex min-h-11 shrink-0 items-center gap-1 rounded px-2 text-red-400 hover:text-red-300 transition"
          @click="$emit('delete', comment.id)"
        >
          ✕ Delete
        </button>
      </div>

      <div
        v-if="comment.replies?.length"
        class="mt-3 pl-4 border-l border-zinc-800/40 space-y-2"
      >
        <CommentThread
          v-for="reply in comment.replies"
          :key="reply.id"
          :comment="reply"
          :target="target"
          @resolve="(id: string, resolved: boolean) => $emit('resolve', id, resolved)"
          @delete="$emit('delete', $event)"
          @reply="$emit('reply', $event)"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Commentary } from '~/composables/useComments'
import type { CommentTarget } from '~/composables/useComments'
import { manager, session } from '~/composables/useSupabaseAuth'

const props = defineProps<{
  comment: Commentary
  target?: CommentTarget | null
}>()

const emit = defineEmits<{
  resolve: [id: string, resolved: boolean]
  delete: [id: string]
  reply: [comment: Commentary]
}>()

function initials(name: string): string {
  return (name || 'You')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || '?'
}

function avatarColor(seed: string): string {
  const colors = [
    '#ff6b6b', '#4ade80', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6', '#fb923c',
  ]
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0
  }
  return colors[Math.abs(hash) % colors.length] ?? colors[0]!
}

function canManage(comment: Commentary): boolean {
  const m = manager.value
  const me = session.value?.user
  const email = m?.email || me?.email
  return Boolean(email && email === comment.author_email)
}

function canDelete(comment: Commentary): boolean {
  return canManage(comment)
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso)
    const now = new Date()
    const diffMs = now.getTime() - d.getTime()
    const diffMin = Math.floor(diffMs / 60000)
    if (diffMin < 1) return 'just now'
    if (diffMin < 60) return `${diffMin}m ago`
    const diffHours = Math.floor(diffMin / 60)
    if (diffHours < 24) return `${diffHours}h ago`
    const diffDays = Math.floor(diffHours / 24)
    if (diffDays < 7) return `${diffDays}d ago`
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  } catch {
    return iso
  }
}
</script>
