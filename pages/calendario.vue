<template>
  <AuthGate>
    <div class="flex min-h-0 flex-1 flex-col">
      <!-- Toolbar -->
      <header class="flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 sm:gap-3 sm:p-4 border border-[var(--eg-border)] bg-black/60 backdrop-blur-lg backdrop-saturate-120 sticky top-0 z-20 shadow-lg eg-card-hover">
        <div class="flex items-center gap-2 shrink-0">
          <button
            class="eg-header-btn !px-2.5 !py-1.5"
            :aria-label="view === 'week' ? 'Previous week' : 'Previous month'"
            :disabled="navDisabled(-1)"
            @click="shift(-1)"
          >
            ‹
          </button>
          <button
            class="eg-header-btn !px-2.5 !py-1.5"
            :aria-label="view === 'week' ? 'Next week' : 'Next month'"
            :disabled="navDisabled(1)"
            @click="shift(1)"
          >
            ›
          </button>
          <button class="eg-header-btn !px-2.5 !py-1.5 text-xs font-medium" @click="goToday">
            Today
          </button>
        </div>

        <h1 class="min-w-0 flex-1 truncate text-center text-sm font-semibold text-white sm:text-base">
          {{ pageTitle }}
        </h1>

        <div class="flex min-w-0 flex-wrap items-center gap-2 md:flex-nowrap">
          <div class="flex min-w-0 flex-col items-start gap-1">
            <span id="view-label" class="text-[11px] text-zinc-500 shrink-0">View</span>
            <div role="group" aria-labelledby="view-label" class="eg-segmented eg-segmented-header w-full flex-nowrap whitespace-nowrap overflow-x-auto min-w-0">
              <button
                class="eg-segmented-item shrink-0 whitespace-nowrap"
                :class="{ 'is-active': view === 'month' }"
                :aria-pressed="view === 'month'"
                @click="view = 'month'"
              >
                Month
              </button>
              <button
                class="eg-segmented-item shrink-0 whitespace-nowrap"
                :class="{ 'is-active': view === 'week' }"
                :aria-pressed="view === 'week'"
                @click="view = 'week'"
              >
                Week
              </button>
              <button
                class="eg-segmented-item shrink-0 whitespace-nowrap"
                :class="{ 'is-active': view === 'list' }"
                :aria-pressed="view === 'list'"
                @click="view = 'list'"
              >
                List
              </button>
            </div>
          </div>

          <div class="flex min-w-0 flex-col items-start gap-1">
            <span id="filter-label" class="text-[11px] text-zinc-500 shrink-0">Filter</span>
            <div role="group" aria-labelledby="filter-label" class="eg-segmented eg-segmented-header w-full flex-nowrap whitespace-nowrap overflow-x-auto min-w-0">
              <button
                class="eg-segmented-item shrink-0 whitespace-nowrap"
                :class="{ 'is-active': filter === 'all' }"
                :aria-pressed="filter === 'all'"
                @click="filter = 'all'"
              >
                All
              </button>
              <button
                class="eg-segmented-item shrink-0 whitespace-nowrap"
                :class="{ 'is-active': filter === 'posts' }"
                :aria-pressed="filter === 'posts'"
                @click="filter = 'posts'"
              >
                Posts
              </button>
              <button
                class="eg-segmented-item shrink-0 whitespace-nowrap"
                :class="{ 'is-active': filter === 'newsletters' }"
                :aria-pressed="filter === 'newsletters'"
                @click="filter = 'newsletters'"
              >
                Newsletters
              </button>
              <button
                class="eg-segmented-item shrink-0 whitespace-nowrap"
                :class="{ 'is-active': filter === 'site_updates' }"
                :aria-pressed="filter === 'site_updates'"
                @click="filter = 'site_updates'"
              >
                Site updates
              </button>
            </div>
          </div>

          <button
            class="eg-header-btn !px-2.5 !py-1.5 text-xs shrink-0 whitespace-nowrap"
            :class="{ 'bg-white/10': panelMode === 'topics' }"
            :aria-pressed="panelMode === 'topics'"
            @click="toggleTopics"
          >
            Topics
          </button>

          <button
            class="eg-header-btn !px-2.5 !py-1.5 text-xs shrink-0 whitespace-nowrap"
            :class="{ 'bg-white/10': pendingPostsOpen }"
            aria-label="Open pending posts review panel"
            @click="pendingPostsOpen = true"
          >
            Review {{ pendingPosts.length }}
          </button>

          <button
            class="eg-header-btn !px-2.5 !py-1.5 text-xs shrink-0 whitespace-nowrap"
            :class="{ 'bg-white/10': historyOpen }"
            aria-label="Open edit history"
            @click="historyOpen = !historyOpen"
          >
            History {{ editions.count }}
          </button>
        </div>
      </header>

      <!-- Body -->
      <div class="flex flex-1 overflow-hidden relative">
        <div
          class="min-w-0 flex-1 overflow-y-auto p-3 sm:p-4"
          :class="{ 'px-6': isDesktop }"
        >
          <div
            v-if="loadError"
            class="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2"
          >
            <p class="text-sm text-red-300">Could not load the calendar: {{ loadError }}</p>
            <button class="eg-btn-ghost !px-2.5 !py-1 text-xs text-red-200" @click="loadAll(true)">
              Retry
            </button>
          </div>
          <div
            v-else-if="loading"
            class="mb-3 flex items-center gap-2 text-xs text-zinc-500"
            role="status"
          >
            <span
              class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--eg-accent)] border-t-transparent"
              aria-hidden="true"
            />
            Syncing calendar…
          </div>

          <CalendarMonth
            v-if="view === 'month'"
            :cursor="cursor"
            :selected="cursor"
            :items-by-day="filteredItemsByDay"
            :topics="topics"
            :focused-by-day="focusedByDay"
            @select="setCursor"
            @cursor="onChildCursor"
            @new-post="onNewPost"
            @new-newsletter="onNewNewsletter"
            @new-site-update="onNewSiteUpdate"
            @edit-item="openItemEditor"
            @view-week="onViewWeek"
            @move-item="moveCalendarItem"
          />
          <CalendarWeek
            v-else-if="view === 'week'"
            :week="weekDays"
            :items-by-day="filteredItemsByDay"
            :topics="topics"
            :selected="cursor"
            :focused-by-day="focusedByDay"
            @select="setCursor"
            @edit-item="openItemEditor"
            @new-post="onNewPost"
            @new-newsletter="onNewNewsletter"
            @new-site-update="onNewSiteUpdate"
            @view-month="onViewMonth"
            @move-item="moveCalendarItem"
          />
          <CalendarList
            v-else
            :items-by-day="filteredItemsByDay"
            :topics="topics"
            :selected="cursor"
            :focused-by-day="focusedByDay"
            :empty-text="listEmptyText"
            @select="setCursor"
            @edit-item="openItemEditor"
            @move-item="moveCalendarItem"
          />
        </div>

        <!-- Desktop side panel -->
        <aside v-if="isDesktop" class="hidden lg:flex lg:w-[360px] shrink-0 flex-col border-l border-[var(--eg-border)]">
          <div class="flex-1 overflow-y-auto p-4">
            <TopicsPanel
              v-if="panelMode === 'topics'"
              :topics="topics"
              :post-counts="topicPostCounts"
              @save="saveTopic"
              @delete="deleteTopic"
              @reorder="reorderTopics"
            />
            <DayPanel
              v-else
              :day="cursor"
              :items="dayItems"
              :topics="topics"
              @create="onCreate"
              @edit-item="openItemEditor"
              @delete="deletePost"
              @save="savePost"
              @move-item="moveCalendarItem"
            />
          </div>
          <div class="border-t border-[var(--eg-border)] p-3 text-center">
            <p class="text-[11px] text-zinc-500">
              {{ itemStats.total }} items · {{ itemStats.days }} days · v{{ version }}
            </p>
          </div>
        </aside>

        <!-- Mobile bottom sheet -->
        <div
          v-show="!isDesktop && showSheet"
          role="dialog"
          aria-modal="true"
          :aria-label="panelMode === 'topics' ? 'Topics' : dayTitle"
          class="fixed inset-0 z-[60] flex flex-col justify-end pointer-events-none transition-opacity duration-300 ease-out"
          :class="{ 'opacity-100 pointer-events-auto': showSheet, 'opacity-0': !showSheet }"
          @click.self="closeSheet"
        >
          <div
            class="absolute inset-0 bg-black/60 transition-opacity duration-300 ease-out"
            :class="{ 'opacity-100': showSheet, 'opacity-0': !showSheet }"
          />
          <div
            class="relative z-10 flex w-full flex-col bg-[var(--eg-panel)] border-t border-[var(--eg-border)] shadow-2xl rounded-t-2xl pb-[env(safe-area-inset-bottom)] max-h-[calc(100dvh-4.5rem)] transition-transform duration-300 ease-out"
            :class="{
              'translate-y-0': showSheet,
              'translate-y-full': !showSheet,
            }"
          >
            <!-- Sheet grab handle -->
            <div class="flex justify-center px-4 py-2 shrink-0">
              <div class="w-8 h-1 rounded-full bg-zinc-700" />
            </div>
            <div class="flex items-center justify-between gap-2 px-4 py-2 border-b border-[var(--eg-border)] shrink-0">
              <button
                class="eg-btn-ghost !px-2 !py-1.5 text-xs shrink-0"
                aria-label="Close"
                @click="closeSheet"
              >
                ✕
              </button>
              <h2 class="min-w-0 flex-1 truncate text-sm font-semibold text-white">
                <template v-if="panelMode === 'topics'">
                  Topics <span class="ml-1 text-[11px] font-normal text-zinc-500">{{ topics.length }} topic{{ topics.length === 1 ? '' : 's' }}</span>
                </template>
                <template v-else>
                  {{ dayTitle }} <span class="ml-1 text-[11px] font-normal text-zinc-500">{{ dayItems.length }} item{{ dayItems.length === 1 ? '' : 's' }}</span>
                </template>
              </h2>
              <CreateMenu v-if="panelMode !== 'topics'" :day="cursor" class="shrink-0" @create="onCreate($event)" />
            </div>
            <div
              class="min-h-0 flex-1 overflow-y-auto p-3"
              style="-webkit-overflow-scrolling: touch; overscroll-behavior: contain;"
            >
              <TopicsPanel
                v-if="panelMode === 'topics'"
                :topics="topics"
                :post-counts="topicPostCounts"
                @save="saveTopic"
                @delete="deleteTopic"
                @reorder="reorderTopics"
              />
              <DayPanel
                v-else
                :day="cursor"
                :items="dayItems"
                :topics="topics"
                hide-header
                @create="onCreate($event)"
                @edit-item="openItemEditor"
                @delete="deletePost"
                @save="savePost"
                @move-item="moveCalendarItem"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- Post editor modal -->
      <PostEditor
        v-model:open="editorOpen"
        :post="editorPost"
        :topics="topics"
        :day="cursor"
        :review-mode="editorReviewMode"
        :saving="calendar.saving.value"
        @save="savePost"
        @delete="deletePost"
        @cancel="editorOpen = false"
      />

      <!-- Newsletter editor modal -->
      <NewsletterEditor
        v-model:open="newsletterEditorOpen"
        :newsletter="editorNewsletter"
        :saving="newsletters.saving.value"
        @save="saveNewsletter"
        @delete="deleteNewsletter"
        @cancel="newsletterEditorOpen = false"
      />

      <!-- Site update editor modal -->
      <SiteUpdateEditor
        v-model:open="siteUpdateEditorOpen"
        :site-update="editorSiteUpdate"
        :saving="siteUpdates.saving.value"
        @save="saveSiteUpdate"
        @delete="deleteSiteUpdate"
        @cancel="siteUpdateEditorOpen = false"
      />

      <!-- Pending posts bottom bar (approve / decline / comment + undo/redo) -->
      <PendingPostsBottom
        :posts="pendingPosts"
        :open="pendingPostsOpen"
        :can-undo="!!history.canUndo.value"
        :can-redo="!!history.canRedo.value"
        @close="pendingPostsOpen = false"
        @approve="approvePost"
        @decline="declinePost"
        @comment="commentOnPost"
        @view-edit="viewEditPost"
        @undo="history.undo"
        @redo="history.redo"
      />

      <!-- Edit history panel -->
      <HistoryPanel :open="historyOpen" :can-undo="!!history.canUndo.value" :can-redo="!!history.canRedo.value" :undo-label="history.current.value?.label ?? ''" @undo="history.undo" @redo="history.redo" @close="historyOpen = false" />
    </div>
  </AuthGate>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useWindowSize, useDocumentVisibility, onKeyStroke } from '@vueuse/core'
import { parseIsoDay, todayIso, weekOf, monthLabel, weekLabel, daysInMonth, dayLabel, toIsoDay, addDays } from '~/lib/calendar'
import type { CalendarItem, CalendarPost, CalendarItemKind, PostDraft } from '~/lib/types'
import { makeCalendarItem } from '~/lib/types'

import AuthGate from '~/components/AuthGate.vue'
import CalendarMonth from '~/components/CalendarMonth.vue'
import CalendarWeek from '~/components/CalendarWeek.vue'
import CalendarList from '~/components/CalendarList.vue'
import DayPanel from '~/components/DayPanel.vue'
import TopicsPanel from '~/components/TopicsPanel.vue'
import CreateMenu from '~/components/CreateMenu.vue'
import PostEditor from '~/components/PostEditor.vue'
import NewsletterEditor from '~/components/NewsletterEditor.vue'
import SiteUpdateEditor from '~/components/SiteUpdateEditor.vue'
import PendingPostsBottom from '~/components/PendingPostsBottom.vue'
import HistoryPanel from '~/components/HistoryPanel.vue'
import { useHistory } from '~/composables/useHistory'
import { usePresence } from '~/composables/usePresence'
import { useEditionsHistory } from '~/composables/useEditionsHistory'
import type { EditionAction, EditionKind } from '~/composables/useEditionsHistory'
import { useComments } from '~/composables/useComments'
import { avatarColor } from '~/lib/colors'

const { width } = useWindowSize()
const isDesktop = computed(() => width.value >= 1024)

const calendar = useCalendar()
const presence = usePresence()
const focusedByDay = computed(() => presence.remoteFocus.value)
const newsletters = useNewsletters()
const siteUpdates = useSiteUpdates()
const auth = useSupabaseAuth()
const toast = useToast()
const history = useHistory()
const editions = useEditionsHistory()
const { openDrawer } = useComments()

const pendingPostsOpen = ref(false)
const historyOpen = ref(false)

const pendingPosts = computed(() =>
  posts.value.filter((p) => p.status === 'planned' || p.status === 'production'),
)

/** topic key → how many posts are linked to it (topics in use can't be deleted). */
const topicPostCounts = computed<Record<string, number>>(() => {
  const counts: Record<string, number> = {}
  for (const p of posts.value) {
    if (!p.topic_key) continue
    counts[p.topic_key] = (counts[p.topic_key] ?? 0) + 1
  }
  return counts
})

const {
  topics,
  posts,
  settings,
  version,
  loadError: calendarLoadError,
  load: loadCalendar,
  save,
  ensureRealtime: ensureCalendarRealtime,
  init: initCalendar,
} = calendar

const {
  newsletters: newslettersList,
  loading: nlLoading,
  loadError: nlLoadError,
  save: saveNewsletterStore,
  deleteNewsletter: deleteNewsletterStore,
  ensureRealtime: ensureNlRealtime,
  init: initNewsletters,
} = newsletters

const {
  siteUpdates: siteUpdatesList,
  loading: suLoading,
  loadError: suLoadError,
  save: saveSiteUpdateStore,
  deleteSiteUpdate: deleteSiteUpdateStore,
  ensureRealtime: ensureSuRealtime,
  init: initSiteUpdates,
} = siteUpdates

const { manager } = auth
const isManager = computed(() => auth.phase.value === 'manager')

// ---- cursor / view state ----
//
// Persisted in sessionStorage so a tab switch that makes the browser discard
// (or reload) this tab restores exactly where the user left it — same view,
// same filter, same selected day — instead of snapping back to an empty
// "today".
const UI_STATE_KEY = 'eg:calendar-ui'
const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/

interface CalendarUiState {
  cursor?: unknown
  view?: unknown
  filter?: unknown
  panelMode?: unknown
}

function readUiState(): CalendarUiState {
  if (!import.meta.client) return {}
  try {
    const raw = sessionStorage.getItem(UI_STATE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed === 'object' ? (parsed as CalendarUiState) : {}
  } catch {
    return {}
  }
}

function writeUiState() {
  if (!import.meta.client) return
  try {
    sessionStorage.setItem(
      UI_STATE_KEY,
      JSON.stringify({
        cursor: cursor.value,
        view: view.value,
        filter: filter.value,
        panelMode: panelMode.value,
      }),
    )
  } catch {
    // storage unavailable — state simply won't survive a reload
  }
}

const uiState = readUiState()

const cursor = ref(
  typeof uiState.cursor === 'string' && ISO_DAY_RE.test(uiState.cursor) ? uiState.cursor : todayIso(),
)
const view = ref<'month' | 'week' | 'list'>(
  uiState.view === 'week' || uiState.view === 'list' ? uiState.view : 'month',
)
const showSheet = ref(false)

watch(showSheet, (open) => {
  document.documentElement.style.overflow = open ? 'hidden' : ''
  document.body.style.overflow = open ? 'hidden' : ''
})
onBeforeUnmount(() => {
  document.documentElement.style.overflow = ''
  document.body.style.overflow = ''
})
onKeyStroke('Escape', () => {
  if (showSheet.value) showSheet.value = false
})
const panelMode = ref<'day' | 'topics'>(uiState.panelMode === 'topics' ? 'topics' : 'day')
const filter = ref<'all' | 'posts' | 'newsletters' | 'site_updates'>(
  uiState.filter === 'posts' || uiState.filter === 'newsletters' || uiState.filter === 'site_updates'
    ? uiState.filter
    : 'all',
)

// Keep the persisted view in sync with every navigation/filter change.
watch([cursor, view, filter, panelMode], writeUiState)

// editors
const editorOpen = ref(false)
const editorPost = ref<CalendarPost | null>(null)
const editorReviewMode = ref(false)
const newsletterEditorOpen = ref(false)
const editorNewsletter = ref<import('~/lib/types').Newsletter | null>(null)
const siteUpdateEditorOpen = ref(false)
const editorSiteUpdate = ref<import('~/lib/types').SiteUpdate | null>(null)

const createKind = ref<CalendarItemKind>('post')
const createOpen = ref(false)

const cursorYear = computed(() => parseIsoDay(cursor.value).year)
const cursorMonth = computed(() => parseIsoDay(cursor.value).month)

const dayTitle = computed(() => dayLabel(cursor.value))

const weekDays = computed(() => weekOf(cursor.value))

/** Page title that includes item count per view. */
const pageTitle = computed(() => {
  const base = view.value === 'month'
    ? monthLabel(cursorYear.value, cursorMonth.value)
    : view.value === 'week'
      ? weekLabel(weekDays.value)
      : monthLabel(cursorYear.value, cursorMonth.value)
  const count = filteredItemsByDay.value.size
  return count > 0 ? `${base} · ${count} item${count === 1 ? '' : 's'}` : base
})

/** Filter-aware empty message for the list view. */
const listEmptyText = computed(() => {
  if (filter.value === 'all') return 'No items scheduled.'
  if (filter.value === 'posts') return 'No posts scheduled.'
  if (filter.value === 'newsletters') return 'No newsletters scheduled.'
  if (filter.value === 'site_updates') return 'No site updates scheduled.'
  return 'No items scheduled.'
})

const dayItems = computed(() => filteredItemsByDay.value.get(cursor.value) || [])

const loading = computed(() => calendar.loading.value || nlLoading.value || suLoading.value)
const loadError = computed(() => calendarLoadError.value || nlLoadError.value || suLoadError.value)

/** Unified map: day -> CalendarItem[] (posts + newsletters + site updates). */
const itemsByDay = computed(() => {
  const map = new Map<string, CalendarItem[]>()
  const add = (item: CalendarItem) => {
    const list = map.get(item.day) || []
    list.push(item)
    map.set(item.day, list)
  }
  for (const p of posts.value) add(makeCalendarItem(p, 'post'))
  for (const n of newslettersList.value) {
    const day = n.scheduled_at ? String(n.scheduled_at).slice(0, 10) : String(n.created_at ?? '').slice(0, 10)
    add(makeCalendarItem({ ...n, day } as any, 'newsletter'))
  }
  for (const u of siteUpdatesList.value) {
    const day = u.published_at ? String(u.published_at).slice(0, 10) : String(u.created_at ?? '').slice(0, 10)
    add(makeCalendarItem({ ...u, day } as any, 'site_update'))
  }
  for (const list of map.values()) {
    list.sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title))
  }
  return map
})

/** Filtered view of itemsByDay according to the active filter chip. */
const filteredItemsByDay = computed(() => {
  if (filter.value === 'all') return itemsByDay.value
  const map = new Map<string, CalendarItem[]>()
  for (const [day, items] of itemsByDay.value.entries()) {
    const filtered = items.filter((i) => {
      if (filter.value === 'posts') return i.kind === 'post'
      if (filter.value === 'newsletters') return i.kind === 'newsletter'
      if (filter.value === 'site_updates') return i.kind === 'site_update'
      return true
    })
    if (filtered.length) map.set(day, filtered)
  }
  return map
})

const itemStats = computed(() => {
  const all = [...posts.value, ...newslettersList.value, ...siteUpdatesList.value]
  const days = new Set(all.map((x) => 'day' in x ? x.day : (x as any).scheduled_at ?? (x as any).published_at ?? x.created_at).map((d: any) => String(d).slice(0, 10))).size
  return { total: all.length, days }
})

function setCursor(day: string) {
  cursor.value = day
  presence.setFocusDay(day)
  if (!isDesktop.value) showSheet.value = true
}

function onChildCursor(iso: string) {
  cursor.value = iso
  presence.setFocusDay(iso)
}

function onNewPost(day: string) {
  cursor.value = day
  createKind.value = 'post'
  editorPost.value = null
  editorReviewMode.value = false
  editorOpen.value = true
}

function onNewNewsletter(day: string) {
  cursor.value = day
  editorNewsletter.value = null
  newsletterEditorOpen.value = true
}

function onNewSiteUpdate(day: string) {
  cursor.value = day
  editorSiteUpdate.value = null
  siteUpdateEditorOpen.value = true
}

function onViewWeek(day: string) {
  cursor.value = day
  presence.setFocusDay(day)
  view.value = 'week'
}

function onViewMonth(day: string) {
  cursor.value = day
  presence.setFocusDay(day)
  view.value = 'month'
}

/** Open the matching editor for a calendar item kind. */
function openItemEditor(item: CalendarItem) {
  presence.setFocusDay(item.day)
  if (item.kind === 'post') {
    editorPost.value = item.post
    editorReviewMode.value = false
    editorOpen.value = true
    return
  }
  if (item.kind === 'newsletter') {
    editorNewsletter.value = item.newsletter
    newsletterEditorOpen.value = true
    return
  }
  editorSiteUpdate.value = item.site_update
  siteUpdateEditorOpen.value = true
}

/** Move a calendar item to a new day (drag & drop). */
async function moveCalendarItem(id: string, kind: string, day: string) {
  try {
    let before: unknown = null
    if (kind === 'post') before = posts.value.find((p) => p.id === id) ?? null
    else if (kind === 'newsletter') before = newslettersList.value.find((n) => n.id === id) ?? null
    else before = siteUpdatesList.value.find((u) => u.id === id) ?? null
    await calendar.moveItem(id, kind as CalendarItemKind, day)
    if (kind === 'newsletter') await newsletters.load(true)
    else if (kind === 'site_update') await siteUpdates.load(true)
    toast.success('Item moved.')
    const item = before as { title?: string } | null
    recordEdition({
      action: 'moved',
      kind: kind as EditionKind,
      itemId: id,
      title: item?.title || '(no title)',
      day,
      before,
      after: before ? { ...(before as Record<string, unknown>), day } : null,
    })
  } catch (err: any) {
    toast.error(err?.message || 'Could not move item.')
  }
}

function recordEdition(input: {
  action: EditionAction
  kind: EditionKind
  itemId: string
  title: string
  day: string | null
  before: unknown
  after: unknown
}): void {
  const m = auth.manager.value
  const email = m?.email || auth.session.value?.user.email || ''
  const name = m?.name || auth.session.value?.user.user_metadata?.full_name || email || 'You'
  editions.record({
    userId: email || crypto.randomUUID(),
    userName: name,
    userEmail: email,
    userColor: avatarColor(email || name || 'u'),
    ...input,
    at: Date.now(),
  })
  pushUndo(input)
}

/**
 * Undo / redo for your own edits (Ctrl+Z / Ctrl+Y). The stack lives in this tab,
 * so it only ever holds what YOU did; other people's edits are never touched.
 * Every edition carries before/after, so each one can be reversed by writing the
 * other side back. Failed writes never reach here (recordEdition runs on success).
 */
let replaying = false
function dayOf(kind: EditionKind, row: any): string | null {
  if (!row) return null
  if (kind === 'post') return row.day ?? null
  const v = kind === 'newsletter' ? row.scheduled_at : row.published_at
  return v ? String(v).slice(0, 10) : null
}
/** When a deleted item is restored the server may hand back a new id; later undo/redo steps follow it. */
const idRemap = new Map<string, string>()
const live = (id: string) => idRemap.get(id) ?? id
function remember(oldId: string, row: any) {
  const nid = row?.id
  if (nid && nid !== live(oldId)) idRemap.set(oldId, nid)
}
async function applyState(kind: EditionKind, id: string, state: any, current: any, moved = false) {
  void current
  const rid = live(id)
  if (moved) {
    const day = dayOf(kind, state)
    if (day) {
      await calendar.moveItem(rid, kind as CalendarItemKind, day)
      if (kind === 'newsletter') await newsletters.load(true)
      else if (kind === 'site_update') await siteUpdates.load(true)
    }
    return
  }
  if (kind === 'post') {
    if (state) remember(id, (await calendar.save({ action: 'upsert_post', post: { ...state, id: rid } as PostDraft })).post)
    else await calendar.deletePost(rid)
  } else if (kind === 'topic') {
    if (id === 'topics') await calendar.save({ action: 'reorder_topics', items: state })
    else if (state) await calendar.save({ action: 'upsert_topic', topic: state })
    else await calendar.save({ action: 'delete_topic', key: id })
  } else if (kind === 'newsletter') {
    if (state) remember(id, (await saveNewsletterStore({ action: 'upsert_newsletter', newsletter: { ...state, id: rid } }))?.newsletter)
    else await deleteNewsletterStore(rid)
    await newsletters.load(true)
  } else if (kind === 'site_update') {
    if (state) remember(id, (await saveSiteUpdateStore({ action: 'upsert_site_update', site_update: { ...state, id: rid } }))?.site_update)
    else await deleteSiteUpdateStore(rid)
    await siteUpdates.load(true)
  }
}
function pushUndo(input: { action: EditionAction, kind: EditionKind, itemId: string, title: string, before: unknown, after: unknown }) {
  if (replaying || input.kind === 'setting') return
  const { kind, itemId: id, before, after } = input
  const label = `${input.action} ${kind.replace('_', ' ')} "${input.title}"`
  const run = (state: unknown, other: unknown) => async () => {
    replaying = true
    try { await applyState(kind, id, state, other, input.action === 'moved'); toast.info(`${state === before ? 'Undid' : 'Redid'}: ${label}`) }
    catch (err: any) { toast.error(err?.message || 'Could not undo/redo that change.') }
    finally { replaying = false }
  }
  history.push({
    id: `${id}_${Date.now()}`,
    label,
    undo: run(before, after),
    redo: run(after, before),
  })
}

function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  if (!el || !el.tagName) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || !!el.closest?.('.cm-editor')
}
function onUndoKey(e: KeyboardEvent) {
  if (!isManager.value || !(e.ctrlKey || e.metaKey) || e.altKey || isTypingTarget(e.target)) return
  const k = e.key.toLowerCase()
  if (k === 'z' && !e.shiftKey) { if (history.canUndo.value) { e.preventDefault(); history.undo() } }
  else if (k === 'y' || (k === 'z' && e.shiftKey)) { if (history.canRedo.value) { e.preventDefault(); history.redo() } }
}
onMounted(() => window.addEventListener('keydown', onUndoKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onUndoKey))

function closeSheet() {
  showSheet.value = false
}

function toggleTopics() {
  if (isDesktop.value) {
    panelMode.value = panelMode.value === 'topics' ? 'day' : 'topics'
    return
  }
  panelMode.value = 'topics'
  showSheet.value = true
}

/** Target day for the prev/next buttons: ±7 days in week view, ±1 month otherwise. */
function shiftedDay(delta: number): string {
  if (view.value === 'week') return addDays(cursor.value, delta * 7)
  const p = parseIsoDay(cursor.value)
  let m = p.month + delta
  let y = p.year
  while (m < 1) { m += 12; y -= 1 }
  while (m > 12) { m -= 12; y += 1 }
  return toIsoDay(y, m, Math.min(p.day, daysInMonth(y, m)))
}

function shift(delta: number) {
  const next = shiftedDay(delta)
  cursor.value = next
  presence.setFocusDay(next)
}

function goToday() {
  cursor.value = todayIso()
  presence.setFocusDay(todayIso())
}

function navDisabled(delta: number): boolean {
  const y = parseIsoDay(shiftedDay(delta)).year
  const lo = new Date().getFullYear() - 2
  return y < lo || y > lo + 8
}

/** Open the right editor for creating a new event of the given kind on the cursor day. */
function onCreate(kind: CalendarItemKind) {
  createKind.value = kind
  if (kind === 'post') {
    editorPost.value = null
    editorReviewMode.value = false
    editorOpen.value = true
  } else if (kind === 'newsletter') {
    editorNewsletter.value = null
    newsletterEditorOpen.value = true
  } else {
    editorSiteUpdate.value = null
    siteUpdateEditorOpen.value = true
  }
}

async function savePost(draft: any) {
  try {
    const before = draft.id ? posts.value.find((p) => p.id === draft.id) ?? null : null
    const result = await calendar.save({ action: 'upsert_post', post: draft })
    toast.success('Post saved.')
    editorOpen.value = false
    editorReviewMode.value = false
    recordEdition({
      action: (draft.id ? 'updated' : 'created') as EditionAction,
      kind: 'post',
      itemId: result.post?.id ?? draft.id,
      title: result.post?.title ?? draft.title ?? '(no title)',
      day: draft.day,
      before,
      after: result.post ?? null,
    })
  } catch (err: any) {
    toast.error(err?.message || 'Could not save post.')
  }
}

async function deletePost(id: string) {
  const post = posts.value.find((p) => p.id === id)
  try {
    await calendar.deletePost(id)
  } catch (err: any) {
    toast.error(err?.message || 'Could not delete the post.')
    return
  }
  toast.success('Post deleted.')
  recordEdition({
    action: 'deleted',
    kind: 'post',
    itemId: id,
    title: post?.title || '(no title)',
    day: post?.day ?? null,
    before: post ?? null,
    after: null,
  })
}

async function saveTopic(topic: any) {
  try {
    const before = topics.value.find((t) => t.key === topic.key) ?? null
    const result = await calendar.save({ action: 'upsert_topic', topic })
    toast.success('Topic saved.')
    recordEdition({
      action: before ? 'updated' : 'created',
      kind: 'topic',
      itemId: result.topic?.key ?? topic.key,
      title: result.topic?.label ?? topic.label,
      day: null,
      before,
      after: result.topic ?? null,
    })
  } catch (err: any) {
    toast.error(err?.message || 'Could not save topic.')
  }
}

async function deleteTopic(key: string) {
  const topic = topics.value.find((t) => t.key === key)
  try {
    await calendar.save({ action: 'delete_topic', key })
    toast.success('Topic deleted.')
    recordEdition({
      action: 'deleted',
      kind: 'topic',
      itemId: key,
      title: topic?.label || key,
      day: null,
      before: topic ?? null,
      after: null,
    })
  } catch (err: any) {
    toast.error(err?.message || 'Could not delete topic.')
  }
}

async function reorderTopics(items: any[]) {
  try {
    await calendar.save({ action: 'reorder_topics', items })
    toast.success('Topics reordered.')
    recordEdition({
      action: 'updated',
      kind: 'topic',
      itemId: 'topics',
      title: 'Topics',
      day: null,
      before: [...topics.value].map((t) => ({ key: t.key, sort: t.sort })),
      after: items,
    })
  } catch (err: any) {
    toast.error(err?.message || 'Could not reorder topics.')
  }
}

async function saveNewsletter(draft: any) {
  try {
    const before = newslettersList.value.find((n) => n.id === draft.id) ?? null
    const result = await saveNewsletterStore({ action: 'upsert_newsletter', newsletter: draft })
    const newsletterRow = result?.newsletter ?? null
    toast.success('Newsletter saved.')
    newsletterEditorOpen.value = false
    recordEdition({
      action: (draft.id ? 'updated' : 'created') as EditionAction,
      kind: 'newsletter',
      itemId: newsletterRow?.id ?? draft.id,
      title: newsletterRow?.title || draft.title || '(no title)',
      day: draft.scheduled_at ? String(draft.scheduled_at).slice(0, 10) : null,
      before,
      after: newsletterRow,
    })
  } catch (err: any) {
    toast.error(err?.message || 'Could not save newsletter.')
  }
}

async function deleteNewsletter(id: string) {
  const newsletter = newslettersList.value.find((n) => n.id === id)
  try {
    await deleteNewsletterStore(id)
    toast.success('Newsletter deleted.')
    recordEdition({
      action: 'deleted',
      kind: 'newsletter',
      itemId: id,
      title: newsletter?.title || '(no title)',
      day: newsletter?.scheduled_at ? String(newsletter.scheduled_at).slice(0, 10) : null,
      before: newsletter ?? null,
      after: null,
    })
  } catch (err: any) {
    toast.error(err?.message || 'Could not delete newsletter.')
  }
}

async function saveSiteUpdate(draft: any) {
  try {
    const before = siteUpdatesList.value.find((u) => u.id === draft.id) ?? null
    const result = await saveSiteUpdateStore({ action: 'upsert_site_update', site_update: draft })
    const siteRow = result?.site_update ?? null
    toast.success('Site update saved.')
    siteUpdateEditorOpen.value = false
    recordEdition({
      action: (draft.id ? 'updated' : 'created') as EditionAction,
      kind: 'site_update',
      itemId: siteRow?.id ?? draft.id,
      title: siteRow?.title || draft.title || '(no title)',
      day: draft.published_at ? String(draft.published_at).slice(0, 10) : null,
      before,
      after: siteRow,
    })
  } catch (err: any) {
    toast.error(err?.message || 'Could not save site update.')
  }
}

async function deleteSiteUpdate(id: string) {
  const update = siteUpdatesList.value.find((u) => u.id === id)
  try {
    await deleteSiteUpdateStore(id)
    toast.success('Site update deleted.')
    recordEdition({
      action: 'deleted',
      kind: 'site_update',
      itemId: id,
      title: update?.title || '(no title)',
      day: update?.published_at ? String(update.published_at).slice(0, 10) : null,
      before: update ?? null,
      after: null,
    })
  } catch (err: any) {
    toast.error(err?.message || 'Could not delete site update.')
  }
}

/** Atomic approve/decline commands for pending posts (undo/redo safe).
 *  The save is awaited first; the command is only pushed to history on success,
 *  so a failed server write never enters the undo stack. */
async function approvePost(post: CalendarPost) {
  if (post.status === 'approved') return
  const next = 'approved' as const
  const draft = { ...post, status: next } as PostDraft
  try {
    await calendar.save({ action: 'upsert_post', post: draft })
    recordEdition({
      action: 'approved',
      kind: 'post',
      itemId: post.id,
      title: post.title || post.id,
      day: post.day,
      before: post,
      after: draft,
    })
    toast.success(`Approved "${post.title || post.id}".`)
  } catch (err: any) {
    toast.error(err?.message || `Could not approve "${post.title || post.id}".`)
  }
}

async function declinePost(post: CalendarPost) {
  if (post.status === 'planned') return
  const next = 'planned' as const
  const draft = { ...post, status: next } as PostDraft
  try {
    await calendar.save({ action: 'upsert_post', post: draft })
    recordEdition({
      action: 'declined',
      kind: 'post',
      itemId: post.id,
      title: post.title || post.id,
      day: post.day,
      before: post,
      after: draft,
    })
    toast.info(`Returned "${post.title || post.id}" to planned.`)
  } catch (err: any) {
    toast.error(err?.message || `Could not return "${post.title || post.id}" to planned.`)
  }
}

function commentOnPost(post: CalendarPost) {
  pendingPostsOpen.value = false
  openDrawer({
    type: 'post',
    id: post.id,
    path: 'caption',
    label: `Comments · ${post.title || '(no title)'}`,
  })
}

function viewEditPost(post: CalendarPost) {
  pendingPostsOpen.value = false
  editorPost.value = post
  editorReviewMode.value = true
  editorOpen.value = true
}

async function loadAll(force = false) {
  await loadCalendar(force)
  await newsletters.load(force)
  await siteUpdates.load(force)
}

async function initApp() {
  await Promise.all([initCalendar(), initNewsletters(), initSiteUpdates()])
}

onMounted(initApp)

watch(
  () => auth.phase.value,
  (phase) => {
    if (phase === 'manager') void initApp()
  },
)

// ---- returning to the tab: resync + keep the realtime feed alive ----
const visibility = useDocumentVisibility()
let lastResyncAt = 0

/**
 * Runs when the user comes back to this tab: force-refreshes the three
 * snapshots (anything that changed while the tab was hidden / frozen) and
 * re-attaches realtime channels that dropped in the meantime. The selected
 * day and view are untouched — they live in `cursor`/`view` and are persisted
 * above, so the panel still shows the day the user had selected.
 */
async function resyncOnVisible() {
  if (!import.meta.client || visibility.value !== 'visible' || !isManager.value) return
  const now = Date.now()
  if (now - lastResyncAt < 4000) return // debounce rapid visibility flips
  lastResyncAt = now

  await loadAll(true)
  ensureCalendarRealtime()
  ensureNlRealtime()
  ensureSuRealtime()
}

watch(visibility, (state) => {
  if (state === 'visible') void resyncOnVisible()
})
</script>
