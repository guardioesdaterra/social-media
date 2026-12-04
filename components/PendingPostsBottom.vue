<template>
  <Teleport to="body">
    <Transition name="review">
      <div
        v-if="modelOpen"
        class="review-root fixed inset-0 z-[100] sm:flex sm:items-center sm:justify-center sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-title"
      >
        <!-- Backdrop: only visible on larger screens (phones show a full-screen page). -->
        <div class="review-backdrop absolute inset-0 hidden bg-black/70 sm:block" aria-hidden="true" @click="close" />

        <section
          class="review-page relative flex h-full w-full flex-col bg-[var(--eg-bg)] sm:h-auto sm:max-h-[min(86dvh,760px)] sm:max-w-xl sm:overflow-hidden sm:rounded-2xl sm:border sm:border-[var(--eg-border)] sm:bg-[var(--eg-panel)] sm:shadow-2xl"
        >
          <!-- App bar -->
          <header
            class="shrink-0 border-b border-[var(--eg-border)] bg-[var(--eg-panel)] px-2 pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)] sm:pt-2"
          >
            <div class="flex items-center gap-1">
              <button type="button" class="review-icon-btn" aria-label="Close review" @click="close">
                <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <div class="min-w-0 flex-1 px-1">
                <h2 id="review-title" class="truncate text-base font-semibold leading-tight text-white">Review</h2>
                <p class="truncate text-xs text-zinc-500">
                  {{ pending.length }} post{{ pending.length === 1 ? '' : 's' }} waiting for a decision
                </p>
              </div>
              <button
                type="button"
                class="review-icon-btn"
                aria-label="Undo"
                :disabled="!canUndo"
                @click="emit('undo')"
              >
                <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                </svg>
              </button>
              <button
                type="button"
                class="review-icon-btn"
                aria-label="Redo"
                :disabled="!canRedo"
                @click="emit('redo')"
              >
                <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M21 10H11a8 8 0 00-8 8v2m18-10l-6 6m6-6l-6-6" />
                </svg>
              </button>
            </div>

            <!-- Filter tabs -->
            <div class="mt-2 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="tablist" aria-label="Filter by status">
              <button
                v-for="tab in tabs"
                :key="tab.key"
                type="button"
                role="tab"
                :aria-selected="filter === tab.key"
                class="review-tab"
                :class="{ 'is-active': filter === tab.key }"
                @click="filter = tab.key"
              >
                {{ tab.label }}
                <span class="review-tab-count">{{ tab.count }}</span>
              </button>
            </div>
          </header>

          <!-- Cards -->
          <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
            <div v-if="visible.length === 0" class="flex flex-col items-center gap-2 py-16 text-center text-zinc-500">
              <svg class="h-12 w-12 text-zinc-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
              <p class="text-sm">{{ pending.length === 0 ? 'All caught up. Nothing to review.' : 'Nothing in this filter.' }}</p>
            </div>

            <ul v-else class="space-y-3">
              <li
                v-for="post in visible"
                :key="post.id"
                class="review-card overflow-hidden rounded-2xl border border-[var(--eg-border)] bg-[var(--eg-panel)]"
              >
                <!-- Tap the body to open the post -->
                <button
                  type="button"
                  class="flex w-full items-start gap-3 p-3 text-left active:bg-white/[0.04]"
                  :aria-label="`Open ${post.title || 'post'}`"
                  @click="emit('view-edit', post)"
                >
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span
                        class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                        :style="{ background: topicColor(post.topic_key) + '22', color: topicColor(post.topic_key) }"
                      >
                        <span aria-hidden="true">{{ topicEmoji(post.topic_key) }}</span>
                        {{ post.format }}
                      </span>
                      <span
                        class="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium"
                        :style="{ background: statusColor(post.status) + '22', color: statusColor(post.status) }"
                      >
                        {{ statusLabel(post.status) }}
                      </span>
                    </div>
                    <h3 class="mt-2 line-clamp-2 text-[15px] font-semibold leading-snug text-white">
                      {{ post.title || '(no title)' }}
                    </h3>
                    <p v-if="post.caption" class="mt-1 line-clamp-2 text-[13px] leading-snug text-zinc-400">{{ post.caption }}</p>
                    <p class="mt-2 text-xs text-zinc-500">
                      {{ dayLabel(post.day) }}<template v-if="timeLabel(post.scheduled_at)"> · {{ timeLabel(post.scheduled_at) }}</template>
                    </p>
                    <p v-if="tagsOf(post).length" class="mt-1 line-clamp-1 text-xs text-sky-400/80">
                      {{ tagsOf(post).join(' ') }}
                    </p>
                  </div>
                  <div
                    v-if="thumbOf(post)"
                    class="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-zinc-900 ring-1 ring-white/10"
                  >
                    <img :src="thumbOf(post)!" alt="" class="h-full w-full object-cover" loading="lazy" decoding="async" />
                    <span
                      v-if="slideCount(post) > 1"
                      class="absolute bottom-1 right-1 rounded-md bg-black/70 px-1.5 text-[10px] font-semibold text-white"
                    >{{ slideCount(post) }}</span>
                  </div>
                  <div
                    v-else-if="post.video_base64"
                    class="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-zinc-500 ring-1 ring-white/10"
                    aria-label="Video"
                  >
                    <svg class="h-7 w-7" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
                  </div>
                </button>

                <!-- Actions: 44px touch targets -->
                <div class="grid grid-cols-[1fr_1fr_auto] gap-2 border-t border-[var(--eg-border)] p-2.5">
                  <button
                    type="button"
                    class="review-action review-action-approve"
                    :disabled="post.status === 'approved'"
                    @click="emit('approve', post)"
                  >
                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="m5 13 4 4L19 7" /></svg>
                    Approve
                  </button>
                  <button
                    type="button"
                    class="review-action review-action-decline"
                    :disabled="post.status === 'planned'"
                    :title="post.status === 'planned' ? 'Already planned' : 'Return to planned'"
                    @click="emit('decline', post)"
                  >
                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                    Decline
                  </button>
                  <button
                    type="button"
                    class="review-action review-action-icon"
                    aria-label="Add comment"
                    @click="emit('comment', post)"
                  >
                    <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z" /></svg>
                  </button>
                </div>
              </li>
            </ul>
          </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import { dayLabel, timeLabel } from '~/lib/calendar'
import type { CalendarPost } from '~/lib/types'
import { statusLabel } from '~/lib/types'
import { useModalShell } from '~/composables/useModalShell'

const props = defineProps<{
  posts: readonly CalendarPost[]
  open?: boolean
  canUndo?: boolean
  canRedo?: boolean
}>()

const emit = defineEmits<{
  close: []
  approve: [post: CalendarPost]
  decline: [post: CalendarPost]
  comment: [post: CalendarPost]
  'view-edit': [post: CalendarPost]
  undo: []
  redo: []
}>()

const modelOpen = computed(() => props.open ?? false)

function close() {
  emit('close')
}

// Escape to close + page scroll lock (listeners are always released).
useModalShell(toRef(() => modelOpen.value), close)

type FilterKey = 'all' | 'planned' | 'production'
const filter = ref<FilterKey>('all')

const pending = computed(() => props.posts.filter((p) => p.status === 'planned' || p.status === 'production'))
const tabs = computed(() => [
  { key: 'all' as const, label: 'All', count: pending.value.length },
  { key: 'planned' as const, label: 'Planned', count: pending.value.filter((p) => p.status === 'planned').length },
  { key: 'production' as const, label: 'In production', count: pending.value.filter((p) => p.status === 'production').length },
])
const visible = computed(() =>
  filter.value === 'all' ? pending.value : pending.value.filter((p) => p.status === filter.value),
)

const statusColors: Record<string, string> = {
  planned: '#a1a1aa',
  production: '#eab308',
  approved: '#3b82f6',
  published: '#22c55e',
  draft: '#a1a1aa',
}
const topicColors: Record<string, string> = {
  'climate-action': '#E8492B',
  'fundraising-mobilizing': '#F97316',
  'impact-restoration': '#14B8A6',
  'awareness-days': '#EAB308',
  'crews-community': '#22C55E',
}
const topicEmojis: Record<string, string> = {
  'climate-action': '🌍',
  'fundraising-mobilizing': '💖',
  'impact-restoration': '🌳',
  'awareness-days': '📅',
  'crews-community': '👥',
}

const statusColor = (s: string) => statusColors[s] ?? '#a1a1aa'
const topicColor = (k: string) => topicColors[k] ?? '#a1a1aa'
const topicEmoji = (k: string) => topicEmojis[k] ?? '•'

/** Hashtags are stored with or without "#"; always show exactly one. */
function tagsOf(post: CalendarPost): string[] {
  return (post.hashtags || '')
    .split(/\s+/)
    .map((t) => t.replace(/^#+/, ''))
    .filter(Boolean)
    .map((t) => `#${t}`)
}

function slidesOf(post: CalendarPost): string[] {
  const slides = (post.image_slides ?? []).filter((s): s is string => !!s)
  if (slides.length) return slides
  return post.image_base64 ? [post.image_base64] : []
}
const thumbOf = (post: CalendarPost): string | null => slidesOf(post)[0] ?? null
const slideCount = (post: CalendarPost): number => slidesOf(post).length
</script>

<style scoped>
.review-icon-btn {
  display: inline-flex;
  height: 44px;
  width: 44px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  color: #d4d4d8;
}
.review-icon-btn:active:not(:disabled) {
  background: rgba(255, 255, 255, 0.08);
}
.review-icon-btn:disabled {
  opacity: 0.3;
}
.review-tab {
  display: inline-flex;
  min-height: 36px;
  flex-shrink: 0;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  border-radius: 9999px;
  border: 1px solid var(--eg-border);
  padding: 0 14px;
  font-size: 13px;
  font-weight: 500;
  color: #a1a1aa;
}
.review-tab.is-active {
  background: #fff;
  border-color: #fff;
  color: #000;
}
.review-tab-count {
  font-size: 11px;
  opacity: 0.7;
}
.review-action {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 600;
}
.review-action:disabled {
  opacity: 0.35;
}
.review-action-approve {
  background: rgba(34, 197, 94, 0.16);
  color: #4ade80;
}
.review-action-decline {
  background: rgba(239, 68, 68, 0.14);
  color: #f87171;
}
.review-action-icon {
  width: 44px;
  background: rgba(255, 255, 255, 0.06);
  color: #d4d4d8;
}
.review-action:active:not(:disabled) {
  filter: brightness(1.25);
}

/* Phones: slide up like a native page. Larger screens: fade the dialog in. */
.review-enter-active,
.review-leave-active {
  transition: opacity 0.2s ease;
}
.review-enter-active .review-page,
.review-leave-active .review-page {
  transition: transform 0.28s cubic-bezier(0.32, 0.72, 0, 1);
}
.review-enter-from,
.review-leave-to {
  opacity: 0;
}
.review-enter-from .review-page,
.review-leave-to .review-page {
  transform: translateY(24px);
}
@media (prefers-reduced-motion: reduce) {
  .review-enter-active,
  .review-leave-active,
  .review-enter-active .review-page,
  .review-leave-active .review-page {
    transition: none;
  }
}
</style>
