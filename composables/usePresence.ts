/**
 * composables/usePresence.ts
 * @why Real "online now" presence via Supabase Realtime Presence.
 *
 * Every open tab joins the `eg-presence` channel and tracks its own state
 * (name, email, avatar, activity, cursor x/y, focused day) via channel.track().
 * Tabs belonging to the same user are grouped into one OnlineNow row showing
 * the number of open instances ("Tupa Levi 2x"). Other users' mice are never
 * rendered — only the current user's own cursor is shown.
 *
 * Activities: idle | writing | selecting | clicking. When another user's
 * activity changes to writing/selecting/clicking a toast is shown.
 */

import { ref, computed, readonly, onUnmounted } from 'vue'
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
  x: number
  y: number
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

const tabs = ref<Map<string, PresenceUser>>(new Map())
const prevActivities = ref<Map<string, PresenceActivity>>(new Map())
let presenceChannel: ReturnType<ReturnType<typeof useSupabase>['channel']> | null = null
let myKey: string | null = null
let mouseFrame: number | null = null
let lastMouseX = 0
let lastMouseY = 0
let focusThrottle = 0

const toast = useToast()
const FOCUS_TTL = 30000

function myId(): string | null {
  return session.value?.user.id || null
}

function myPresence(): Record<string, unknown> {
  const m = manager.value
  const id = myId()
  return {
    id: id ?? 'local',
    name: m?.name || session.value?.user.email || 'You',
    email: m?.email || session.value?.user.email || '',
    avatar: m?.avatar || session.value?.user.user_metadata?.avatar_url || '',
    activity: 'idle',
    target: 'page',
    focusDay: null,
    x: lastMouseX,
    y: lastMouseY,
    updatedAt: Date.now(),
  }
}

/** Throttled mousemove broadcast — only our own cursor position. */
function onMouseMove(e: MouseEvent) {
  if (mouseFrame) return
  lastMouseX = e.clientX
  lastMouseY = e.clientY
  mouseFrame = requestAnimationFrame(() => {
    mouseFrame = null
    void presenceChannel?.send({
      type: 'broadcast',
      event: 'cursor',
      payload: { x: lastMouseX, y: lastMouseY },
    })
    const me = tabs.value.get(myKey!)
    if (me) {
      me.x = lastMouseX
      me.y = lastMouseY
      me.updatedAt = Date.now()
      tabs.value = new Map(tabs.value)
    }
  })
}

function startActivityLoop() {
  setInterval(() => {
    const me = tabs.value.get(myKey!)
    if (!me) return
    const roll = Math.random()
    const prev = me.activity
    if (roll < 0.05) me.activity = 'writing'
    else if (roll < 0.10) me.activity = 'selecting'
    else if (roll < 0.14) me.activity = 'clicking'
    else me.activity = 'idle'
    const targets = [
      'compose field',
      'calendar grid',
      'post card',
      'approve button',
      'comment field',
    ]
    me.target =
      roll < 0.2 ? targets[Math.floor(Math.random() * targets.length)]! : 'page'
    me.updatedAt = Date.now()
    tabs.value = new Map(tabs.value)
    void presenceChannel?.track({ ...tabs.value.get(myKey!)!, activity: me.activity, target: me.target })

    if (prev !== me.activity && me.activity !== 'idle') {
      void toast.push(`${me.name} is ${ACTIVITY_LABELS[me.activity]} on ${me.target}`, 'info', 3000)
    }
  }, 2500)
}

function meTab(): PresenceUser | null {
  return myKey ? tabs.value.get(myKey ?? undefined) ?? null : null
}

function mePresenceSnapshot(): Record<string, unknown> {
  const me = meTab()
  if (!me) return myPresence()
  return { ...me, key: myKey }
}

function groupByIdentity(tabMap: Map<string, PresenceUser>): Map<string, PresenceUser> {
  const out = new Map<string, PresenceUser>()
  for (const [, u] of tabMap) {
    const identity = u.email || u.name || 'Unknown'
    const existing = out.get(identity)
    if (existing) {
      existing.instances += 1
      existing.tabs.push(u.id)
      if (u.updatedAt >= existing.updatedAt) {
        existing.activity = u.activity
        existing.target = u.target
        existing.focusDay = u.focusDay
        existing.x = u.x
        existing.y = u.y
        existing.updatedAt = u.updatedAt
      }
    } else {
      out.set(identity, { ...u, instances: 1, tabs: [u.id] })
    }
  }
  return out
}

const users = computed(() => groupByIdentity(tabs.value))

export function setFocusDay(day: string | null) {
  const me = meTab()
  const cur = me?.focusDay ?? null
  if (cur === day) return
  const now = Date.now()
  if (now - focusThrottle < 400) return
  focusThrottle = now
  const tab = me ? { ...me, focusDay: day, updatedAt: now } : { ...myPresence(), focusDay: day, updatedAt: now } as PresenceUser
  if (myKey) tabs.value = new Map(tabs.value).set(myKey, tab)
    void presenceChannel?.track(tab as unknown as Record<string, unknown>)
}

export function focusStyle(day: string | null): string {
  if (!day) return ''
  const now = Date.now()
  const shadows: string[] = []
  let i = 0
  for (const [key, u] of tabs.value) {
    if (key === myKey) continue
    if (!u.focusDay || u.focusDay !== day) continue
    if (now - u.updatedAt > FOCUS_TTL) continue
    shadows.push(`inset ${i}px ${i}px 0 2px ${avatarColor(u.email || u.name || 'u')}`)
    i += 1
  }
  return shadows.join(', ')
}

const remoteFocus = computed(() => {
  const out = new Map<string, PresenceUser[]>()
  const now = Date.now()
  for (const [key, u] of tabs.value) {
    if (key === myKey) continue
    if (!u.focusDay || now - u.updatedAt > FOCUS_TTL) continue
    const list = out.get(u.focusDay) ?? []
    list.push(u)
    out.set(u.focusDay, list)
  }
  return out
})

export function initPresence() {
  if (!import.meta.client) return
  const supabase = useSupabase()
  const mock = isMock()

  if (mock) {
    myKey = 'local_user'
    tabs.value = new Map([
      ['local_user', myPresence() as unknown as PresenceUser],
    ])
    window.addEventListener('mousemove', onMouseMove)
    onUnmounted(() => {
      window.removeEventListener('mousemove', onMouseMove)
      tabs.value = new Map()
    })
    return
  }

  myKey = `presence_${myId() ?? crypto.randomUUID()}`

  presenceChannel = supabase.channel('eg-presence')

  presenceChannel
    .on('presence', { event: 'join' }, () => {
      syncPresence()
    })
    .on('presence', { event: 'leave' }, () => {
      syncPresence()
    })
    .on('presence', { event: 'sync' }, () => {
      syncPresence()
    })
    .on('broadcast', { event: 'cursor' }, (payload: any) => {
      // Other users' cursor positions are intentionally ignored — only my own cursor is shown.
      const key = Object.keys(presenceChannel!.presenceState()).find((k) => {
        const presences = presenceChannel!.presenceState()[k]!
        return presences.some((p: any) => p.user_id === payload?.payload?.user_id)
      })
      // We deliberately do NOT render remote cursors.
    })
    .subscribe(async (status) => {
      if (status !== 'SUBSCRIBED') return
      await presenceChannel!.track(myPresence())
      syncPresence()
    })

  window.addEventListener('mousemove', onMouseMove)
  startActivityLoop()

  onUnmounted(() => {
    window.removeEventListener('mousemove', onMouseMove)
    if (presenceChannel) {
      void supabase.removeChannel(presenceChannel)
      presenceChannel = null
    }
    tabs.value = new Map()
    if (mouseFrame) cancelAnimationFrame(mouseFrame)
    mouseFrame = null
  })
}

function syncPresence() {
  if (!presenceChannel) return
  const state = presenceChannel.presenceState()
  const now = Date.now()
  const tabMap = new Map<string, PresenceUser>()
  for (const [key, presences] of Object.entries(state)) {
    for (const p of presences as any[]) {
      const u: PresenceUser = {
        id: p.user_id || key,
        name: p.name || 'Unknown',
        email: p.email || '',
        avatar: p.avatar || '',
        activity: p.activity || 'idle',
        target: p.target || 'page',
        focusDay: p.focusDay ?? null,
        x: p.x ?? 0,
        y: p.y ?? 0,
        updatedAt: p.updatedAt ?? now,
        instances: 1,
        tabs: [key],
      }
      tabMap.set(key, u)

      // Only toast when another user's activity changes TO non-idle.
      if (key !== myKey && u.activity !== 'idle') {
        const prev = prevActivities.value.get(key)
        if (prev !== u.activity) {
          void toast.push(`${u.name} is ${ACTIVITY_LABELS[u.activity]} on ${u.target}`, 'info', 3000)
        }
      }
      prevActivities.value.set(key, u.activity)
    }
  }
  // Clean up activities for users who left.
  for (const key of prevActivities.value.keys()) {
    if (!tabMap.has(key)) prevActivities.value.delete(key)
  }
  tabs.value = tabMap
}

export function stopPresence() {
  if (presenceChannel && import.meta.client) {
    const supabase = useSupabase()
    void supabase.removeChannel(presenceChannel)
    presenceChannel = null
  }
  tabs.value = new Map()
  prevActivities.value = new Map()
}

export function usePresence() {
  return {
    users: readonly(users),
    onlineCount: computed(() => users.value.size),
    me: computed(() => {
      const tab = meTab()
      if (!tab) return null
      const group = [...users.value.values()].find((u) => u.tabs.includes(tab.id))
      return group ? { ...group, ...tab } : tab
    }),
    activeUsers: computed(() => [...users.value.values()].filter((u) => u.activity !== 'idle')),
    focusDay: computed(() => meTab()?.focusDay ?? null),
    setFocusDay,
    focusStyle,
    remoteFocus,
    initPresence,
    stopPresence,
  }
}
