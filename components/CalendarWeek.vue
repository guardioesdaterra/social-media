<template>
  <section class="eg-card overflow-hidden rounded-2xl eg-card-hover" aria-label="Week calendar">
    <!-- Week grid: phones swipe horizontally between days instead of
         squeezing 7 columns into ~31px of content each -->
    <div class="flex overflow-x-auto border-t border-[var(--eg-border)] sm:grid sm:grid-cols-7 sm:overflow-x-visible">
        <div
          v-for="(day, i) in week"
          :key="day"
          class="w-[62vw] shrink-0 snap-start border-r border-[var(--eg-border)] last:border-r-0 p-2 cursor-pointer eg-glow eg-glow--day overflow-hidden sm:w-auto"
          :class="{ 'bg-white/[0.03]': isSelected(day) }"
          @click="$emit('select', day)"
          @contextmenu.prevent="onDayContext($event, day)"
          @dragover.prevent="onColDragOver($event, day)"
          @drop="onColDrop($event, day)"
          @mousemove="trackGlow"
          @mouseleave="clearGlow"
          :style="{
            '--accent': calAccent,
            '--tw-ring-shadow': dragOverCol === day ? '0 0 0 2px var(--eg-accent)' : '0 0 #0000',
            boxShadow: focusStyle(day),
          }"
          :title="focusTitle(day)"
>
          <div class="eg-glow__circle" aria-hidden="true" />
        <!-- Day header -->
        <div class="flex items-center justify-between mb-2">
          <div>
            <div class="text-[10px] font-semibold uppercase tracking-wider" :class="dowClass(day)">{{ dowShort(day) }}</div>
            <div class="text-xs font-medium" :class="dayClasses(day)">{{ parseIsoDay(day).day }}</div>
          </div>
          <button
            v-if="isToday(day)"
            class="h-5 w-5 rounded-full bg-[var(--eg-accent)] text-black text-[10px] font-bold"
            aria-label="Today"
            @click.stop="$emit('select', day)"
          />
        </div>

        <!-- Items -->
        <div class="space-y-1.5 min-h-[120px]">
          <div
            v-for="item in itemsFor(day)"
            :key="item.id"
            class="border flex items-start gap-1.5 rounded px-2 py-1.5 text-[11px] sm:text-[10px] cursor-move group"
            :style="{ background: itemColor(item) + '12', borderColor: itemColor(item) + '33', opacity: dragSource?.id === item.id ? 0.4 : 1 }"
            draggable="true"
            @dragstart.stop="onItemDragStart($event, item)"
            @dragend.stop="onItemDragEnd"
            @contextmenu.stop.prevent="onItemContext($event, item)"
            @dragover.prevent
            @drop.stop="onItemDrop($event, item, day)"
            :class="{ 'ring-1 ring-[var(--eg-accent)]': dragOver === item.id }"
          >
            <span class="shrink-0 h-3 w-3 rounded-full" :style="{ background: itemColor(item) }" />
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-1 mb-0.5">
                <span class="inline-flex items-center rounded px-1 py-0 text-[10px] leading-tight sm:text-[8px] sm:leading-none font-medium" :style="{ background: itemColor(item) + '20', color: itemColor(item) }">{{ itemKindLabel(item.kind) }}</span>
                <span v-if="item.status" class="inline-flex items-center rounded px-1 py-0 text-[10px] leading-tight sm:text-[8px] sm:leading-none font-medium" :style="{ background: statusColor(item.status) + '20', color: statusColor(item.status) }">{{ statusShort(item.status) }}</span>
              </div>
              <div class="truncate text-zinc-200 leading-tight">{{ item.title || '(no title)' }}</div>
              <span v-if="item.time" class="block mt-0.5 text-[9px] opacity-70">{{ item.time.slice(11, 16) }}</span>
            </div>
            <button
              class="ml-auto shrink-0 eg-btn-ghost !px-2 !py-1 text-[10px] text-zinc-400 hover:text-white opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-opacity"
              aria-label="Edit post"
              @click.stop="$emit('edit-item', item)"
            >
              Edit
            </button>
          </div>

          <div v-if="itemsFor(day).length === 0" class="h-full flex items-center justify-center">
            <span class="text-[9px] text-zinc-600">—</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { CalendarItem, Topic } from '~/lib/types'
import type { ContextMenuEntry } from '~/composables/useContextMenu'
import type { PresenceUser } from '~/composables/usePresence'
import {
  parseIsoDay,
  addDays,
  dayLabel,
  todayIso,
} from '~/lib/calendar'
import { computed, ref } from 'vue'
import { itemKindColor, itemKindLabel } from '~/lib/types'
import { avatarColor } from '~/lib/colors'
import { useGlow } from '~/composables/useGlow'

const props = defineProps<{
  week: string[]
  itemsByDay: Map<string, CalendarItem[]>
  topics: readonly Topic[]
  selected: string
  /** Remote users currently focusing each day (keyed by ISO day). */
  focusedByDay?: Map<string, PresenceUser[]>
}>()

const emit = defineEmits<{
  select: [day: string]
  'edit-item': [item: CalendarItem]
  'new-post': [day: string]
  'new-newsletter': [day: string]
  'new-site-update': [day: string]
  'view-month': [day: string]
  'move-item': [id: string, kind: string, day: string]
}>()

const auth = useSupabaseAuth()
const ctx = useContextMenu()
const { copyText } = useCopyText()
const isManager = computed(() => auth.phase.value === 'manager')

const dragSource = ref<{ id: string; kind: string; day: string } | null>(null)
const dragOver = ref<string | null>(null)
const dragOverCol = ref<string | null>(null)

const { trackGlow, clearGlow } = useGlow()
const calAccent = 'var(--eg-cal-accent)'

const topicMap = computed(() => {
  const m = new Map<string, Topic>()
  for (const t of props.topics) m.set(t.key, t)
  return m
})

function topicColor(key: string): string {
  return topicMap.value.get(key)?.color || '#71717a'
}

function itemColor(item: CalendarItem): string {
  if (item.kind === 'post') return topicColor(item.post.topic_key)
  return itemKindColor(item.kind)
}

const statusColors: Record<string, string> = {
  planned: '#71717a',
  production: '#eab308',
  approved: '#3b82f6',
  published: '#22c55e',
  draft: '#71717a',
  scheduled: '#eab308',
  sent: '#22c55e',
  archived: '#71717a',
}

function statusColor(status: string): string {
  return statusColors[status] ?? '#71717a'
}

function statusShort(status: string): string {
  const map: Record<string, string> = { planned: 'Planned', production: 'Prod.', approved: 'Approved', published: 'Live', draft: 'Draft', scheduled: 'Scheduled', sent: 'Sent', archived: 'Archived' }
  return map[status] ?? status
}

function itemsFor(day: string): CalendarItem[] {
  const list = props.itemsByDay.get(day) || []
  return [...list].sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title))
}

function dowShort(iso: string): string {
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][parseIsoDay(iso).weekday] ?? 'Sun'
}

function dowClass(iso: string): string {
  const wd = parseIsoDay(iso).weekday
  return wd === 0 ? 'text-red-400/70' : 'text-zinc-500'
}

function dayClasses(iso: string): string {
  const classes = ['text-sm font-medium']
  if (iso === props.selected) classes.push('text-white')
  else classes.push('text-zinc-300')
  return classes.join(' ')
}

function isSelected(iso: string): boolean {
  return iso === props.selected
}

function isToday(iso: string): boolean {
  return iso === todayIso()
}

function focusStyle(iso: string) {
  const focusers = props.focusedByDay?.get(iso)
  if (!focusers?.length) return ''
  return focusers
    .map((u, i) => `inset ${i}px ${i}px 0 2px ${avatarColor(u.email || u.name || 'u')}`)
    .join(', ')
}

function focusTitle(iso: string): string {
  const focusers = props.focusedByDay?.get(iso)
  if (!focusers?.length) return ''
  return `${focusers.map((u) => u.name).join(', ')} is viewing this day`
}

/** Drag: item picked up. */
function onItemDragStart(e: DragEvent, item: CalendarItem) {
  dragSource.value = { id: item.id, kind: item.kind, day: item.day }
  e.dataTransfer?.setData('application/json', JSON.stringify({ id: item.id, kind: item.kind, day: item.day }))
  e.dataTransfer!.effectAllowed = 'move'
}

/** Drag: item released. */
function onItemDragEnd() {
  dragSource.value = null
  dragOver.value = null
}

/** Drag: item dropped onto another item → move to that item's day. */
function onItemDrop(e: DragEvent, targetItem: CalendarItem, targetDay: string) {
  e.preventDefault()
  dragOver.value = null
  if (!dragSource.value || dragSource.value.id === targetItem.id) return
  emit('move-item', dragSource.value.id, dragSource.value.kind, targetDay)
  dragSource.value = null
}

/** Drag: over a day column. */
function onColDragOver(e: DragEvent, day: string) {
  e.preventDefault()
  e.dataTransfer!.dropEffect = 'move'
  dragOverCol.value = day
}

/** Drag: dropped onto a day column → move item to that day. */
function onColDrop(_e: DragEvent, day: string) {
  if (!dragSource.value) return
  dragOverCol.value = null
  if (dragSource.value.day === day) return
  emit('move-item', dragSource.value.id, dragSource.value.kind, day)
  dragSource.value = null
}

/** Right-click on a week column → day-level actions. */
function onDayContext(e: MouseEvent, day: string) {
  const items: ContextMenuEntry[] = [{ label: 'Open day', onSelect: () => emit('select', day) }]
  if (isManager.value) {
    items.push(
      { label: 'New post on this day', onSelect: () => emit('new-post', day) },
      { label: 'New newsletter on this day', onSelect: () => emit('new-newsletter', day) },
      { label: 'New site update on this day', onSelect: () => emit('new-site-update', day) },
    )
  }
  items.push(
    { type: 'separator' },
    { label: 'View month', onSelect: () => emit('view-month', day) },
    { label: 'Go to today', onSelect: () => emit('select', todayIso()) },
    { type: 'separator' },
    { label: 'Copy date', onSelect: () => void copyText(dayLabel(day), 'Date copied.') },
    { label: 'Copy ISO date', hint: day, onSelect: () => void copyText(day, 'Date copied.') },
  )
  ctx.openFromEvent(e, items)
}

/** Right-click on a calendar item → item-level actions. */
function onItemContext(e: MouseEvent, item: CalendarItem) {
  const items: ContextMenuEntry[] = [
    { label: `Edit ${itemKindLabel(item.kind)}`, onSelect: () => emit('edit-item', item) },
    { label: 'Copy title', onSelect: () => void copyText(item.title || 'Untitled', 'Title copied.') },
  ]
  items.push(
    { type: 'separator' },
    { label: 'Open day', onSelect: () => emit('select', item.day) },
    { label: 'Copy post date', hint: item.day, onSelect: () => void copyText(item.day, 'Date copied.') },
  )
  ctx.openFromEvent(e, items)
}
</script>