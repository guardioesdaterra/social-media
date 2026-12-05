/**
 * composables/usePresence.ts
 * @why Real "online now" presence via Supabase Realtime Presence.
 *
 * Every open tab of a signed-in manager joins the `eg-presence` channel and
 * tracks its own state (identity, real activity, focused day). Tabs of the
 * same user are grouped into one row ("Name 2x").
 *
 * Activity is derived from real input events (typing, clicking, selecting) and
 * falls back to `idle` after a short pause — nothing here is simulated.
 * @notes Toast only when someone *else* starts writing (rate limited per tab). [near: if (key !== myKey && u.activity === 'writing' &&]
 */
import { ref, computed, readonly } from 'vue'
import { useSupabase } from '~/lib/supabase'
import { session, manager } from '~/composables/useSupabaseAuth'
import { useToast } from '~/composables/useToast'
import { isMock } from '~/lib/mock'
import { avatarColor } from '~/lib/colors'

export type PresenceActivity = 'idle' | 'writing' | 'selecting' | 'clicking'

export interface PresenceUser {
  id: string
  name: string
  email: string
  avatar: string
  activity: PresenceActivity
  target: string
  focusDay: string | null
  updatedAt: number
  instances: number
  tabs: string[]
}

const ACTIVITY_LABELS: Record<PresenceActivity, string> = {
  idle: '',
  writing: 'writing…',
  selecting: 'selecting…',
  clicking: 'clicking…',
}

const FOCUS_TTL = 30_000
const IDLE_AFTER_MS = 2_500
const TRACK_MIN_INTERVAL_MS = 800
const TOAST_COOLDOWN_MS = 15_000

const tabs = ref<Map<string, PresenceUser>>(new Map())
let presenceChannel: ReturnType<ReturnType<typeof useSupabase>['channel']> | null = null
let myKey: string | null = null
let started = false
let idleTimer: ReturnType<typeof setTimeout> | null = null
let trackTimer: ReturnType<typeof setTimeout> | null = null
let lastTrackAt = 0
let focusDayValue: string | null = null
let activityValue: PresenceActivity = 'idle'
let targetValue = 'page'
const lastToastAt = new Map<string, number>()
const prevActivities = new Map<string, PresenceActivity>()

function myPresence(): PresenceUser {
  const m = manager.value
  const email = m?.email || session.value?.user.email || ''
  return {
    id: session.value?.user.id || 'local',
    name: m?.name || email || 'You',
    email,
    avatar: m?.avatar || (session.value?.user.user_metadata?.avatar_url as string | undefined) || '',
    activity: activityValue,
    target: targetValue,
    focusDay: focusDayValue,
    updatedAt: Date.now(),
    instances: 1,
    tabs: [],
  }
}

function meTab(): PresenceUser | null {
  return myKey ? tabs.value.get(myKey) ?? null : null
}

/** Publishes my state, at most once per TRACK_MIN_INTERVAL_MS (trailing edge kept). */
function publish(force = false) {
  const send = () => {
    trackTimer = null
    lastTrackAt = Date.now()
    const state = myPresence()
    if (myKey) tabs.value = new Map(tabs.value).set(myKey, state)
    void presenceChannel?.track(state as unknown as Record<string, unknown>)
  }
  const wait = TRACK_MIN_INTERVAL_MS - (Date.now() - lastTrackAt)
  if (force || wait <= 0) {
    if (trackTimer) clearTimeout(trackTimer)
    send()
  } else if (!trackTimer) {
    trackTimer = setTimeout(send, wait)
  }
}

function describeTarget(el: EventTarget | null): string {
  if (!(el instanceof HTMLElement)) return 'page'
  const label =
    el.getAttribute('aria-label') ||
    el.getAttribute('placeholder') ||
    (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent) ||
    ''
  return label.trim().slice(0, 40) || 'page'
}

function setActivity(next: PresenceActivity, target: EventTarget | null) {
  const label = describeTarget(target)
  const changed = next !== activityValue || label !== targetValue
  activityValue = next
  targetValue = label
  if (idleTimer) clearTimeout(idleTimer)
  if (next !== 'idle') {
    idleTimer = setTimeout(() => setActivity('idle', null), IDLE_AFTER_MS)
  }
  if (changed) publish()
}

const onInput = (e: Event) => setActivity('writing', e.target)
const onPointerDown = (e: Event) => setActivity('clicking', e.target)
const onSelect = () => {
  const sel = window.getSelection()
  if (sel && !sel.isCollapsed) setActivity('selecting', sel.anchorNode?.parentElement ?? null)
}

function groupByIdentity(tabMap: Map<string, PresenceUser>): Map<string, PresenceUser> {
  const out = new Map<string, PresenceUser>()
  for (const [key, u] of tabMap) {
    const identity = u.email || u.name || 'Unknown'
    const existing = out.get(identity)
    if (existing) {
      existing.instances += 1
      existing.tabs.push(key)
      if (u.updatedAt >= existing.updatedAt) {
        existing.activity = u.activity
        existing.target = u.target
        existing.focusDay = u.focusDay
        existing.updatedAt = u.updatedAt
      }
    } else {
      out.set(identity, { ...u, instances: 1, tabs: [key] })
    }
  }
  return out
}

const users = computed(() => groupByIdentity(tabs.value))

export function setFocusDay(day: string | null) {
  if (focusDayValue === day) return
  focusDayValue = day
  publish()
}

export function focusStyle(day: string | null): string {
  if (!day) return ''
  const now = Date.now()
  const shadows: string[] = []
  let i = 0
  for (const [key, u] of tabs.value) {
    if (key === myKey || u.focusDay !== day || now - u.updatedAt > FOCUS_TTL) continue
    shadows.push(`inset ${i}px ${i}px 0 2px ${avatarColor(u.email || u.name || 'u')}`)
    i += 1
  }
  return shadows.join(', ')
}

const remoteFocus = computed(() => {
  const out = new Map<string, PresenceUser[]>()
  const now = Date.now()
  for (const [key, u] of tabs.value) {
    if (key === myKey || !u.focusDay || now - u.updatedAt > FOCUS_TTL) continue
    const list = out.get(u.focusDay) ?? []
    list.push(u)
    out.set(u.focusDay, list)
  }
  return out
})

function syncPresence() {
  if (!presenceChannel) return
  const state = presenceChannel.presenceState()
  const now = Date.now()
  const toast = useToast()
  const next = new Map<string, PresenceUser>()

  for (const [key, presences] of Object.entries(state)) {
    for (const p of presences as any[]) {
      const u: PresenceUser = {
        id: p.id || key,
        name: p.name || 'Unknown',
        email: p.email || '',
        avatar: p.avatar || '',
        activity: p.activity || 'idle',
        target: p.target || 'page',
        focusDay: p.focusDay ?? null,
        updatedAt: p.updatedAt ?? now,
        instances: 1,
        tabs: [key],
      }
      next.set(key, u)

      if (key !== myKey && u.activity === 'writing' && prevActivities.get(key) !== 'writing') {
        if (now - (lastToastAt.get(key) ?? 0) > TOAST_COOLDOWN_MS) {
          lastToastAt.set(key, now)
          toast.push(`${u.name} is ${ACTIVITY_LABELS.writing} (${u.target})`, 'info', 2500)
        }
      }
      prevActivities.set(key, u.activity)
    }
  }
  for (const key of [...prevActivities.keys()]) {
    if (!next.has(key)) {
      prevActivities.delete(key)
      lastToastAt.delete(key)
    }
  }
  tabs.value = next
}

export function initPresence() {
  if (!import.meta.client || started) return
  started = true

  if (isMock()) {
    myKey = 'local_user'
    tabs.value = new Map([[myKey, myPresence()]])
    return
  }

  const supabase = useSupabase()
  myKey = `${session.value?.user.id ?? 'anon'}:${crypto.randomUUID()}`

  presenceChannel = supabase.channel('eg-presence', { config: { presence: { key: myKey } } })
  presenceChannel
    .on('presence', { event: 'sync' }, syncPresence)
    .subscribe(async (status) => {
      if (status !== 'SUBSCRIBED') return
      lastTrackAt = 0
      publish(true)
    })

  document.addEventListener('input', onInput, true)
  document.addEventListener('pointerdown', onPointerDown, true)
  document.addEventListener('selectionchange', onSelect)
}

export function stopPresence() {
  if (idleTimer) clearTimeout(idleTimer)
  if (trackTimer) clearTimeout(trackTimer)
  idleTimer = trackTimer = null
  if (import.meta.client) {
    document.removeEventListener('input', onInput, true)
    document.removeEventListener('pointerdown', onPointerDown, true)
    document.removeEventListener('selectionchange', onSelect)
    if (presenceChannel) {
      void presenceChannel.untrack()
      void useSupabase().removeChannel(presenceChannel)
    }
  }
  presenceChannel = null
  myKey = null
  started = false
  activityValue = 'idle'
  targetValue = 'page'
  tabs.value = new Map()
  prevActivities.clear()
  lastToastAt.clear()
}

export function usePresence() {
  return {
    users: readonly(users),
    onlineCount: computed(() => users.value.size),
    me: computed(() => meTab()),
    activeUsers: computed(() => [...users.value.values()].filter((u) => u.activity !== 'idle')),
    focusDay: computed(() => meTab()?.focusDay ?? null),
    setFocusDay,
    focusStyle,
    remoteFocus,
    initPresence,
    stopPresence,
  }
}
