/**
 * composables/useNoteCursors.ts
 * @why Shows where everyone is writing in the shared notes, and which mode each
 *  person is using. Client only: positions travel over a Supabase Realtime
 *  broadcast channel (`eg-notes-cursors`), never touch the database, and expire
 *  a few seconds after the last update. In mock mode the same messages use a
 *  BroadcastChannel, so two tabs of the same browser see each other.
 *  Each person picks their own cursor color (kept in this browser).
 */
import { computed, ref } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { useSupabase } from '~/lib/supabase'
import { session, manager } from '~/composables/useSupabaseAuth'
import { isMock } from '~/lib/mock'
import { avatarColor } from '~/lib/colors'

export type NotesMode = 'readonly' | 'live' | 'edit' | 'split'

export interface NotePeer {
  key: string
  name: string
  color: string
  noteId: string
  mode: NotesMode
  /** caret offset in the note text (null while only reading) */
  caret: number | null
  selEnd: number | null
  at: number
}

interface Wire {
  t: 'c' | 'bye'
  k: string
  n: string
  c: string
  note: string
  mode: NotesMode
  o: number | null
  e: number | null
}

const PEER_TTL_MS = 9_000
const HEARTBEAT_MS = 3_000
const SEND_MIN_MS = 100

const peerMap = ref<Map<string, NotePeer>>(new Map())
const now = ref(Date.now())
const colorPref = useLocalStorage('eg-notes-cursor-color', '')

let myKey = ''
let send: ((w: Wire) => void) | null = null
let closer: (() => void) | null = null
let beat: ReturnType<typeof setInterval> | null = null
let pending: ReturnType<typeof setTimeout> | null = null
let lastSent = 0
let mine = { note: '', mode: 'readonly' as NotesMode, o: null as number | null, e: null as number | null }

function myName(): string {
  const m = manager.value
  return m?.name || m?.email || session.value?.user.email || 'Someone'
}
export function myCursorColor(): string {
  return colorPref.value || avatarColor(manager.value?.email || session.value?.user.email || myName())
}

function receive(w: Wire) {
  if (!w || w.k === myKey) return
  const next = new Map(peerMap.value)
  if (w.t === 'bye') next.delete(w.k)
  else next.set(w.k, { key: w.k, name: w.n, color: w.c, noteId: w.note, mode: w.mode, caret: w.o, selEnd: w.e, at: Date.now() })
  peerMap.value = next
}

function wire(t: Wire['t']): Wire {
  return { t, k: myKey, n: myName(), c: myCursorColor(), note: mine.note, mode: mine.mode, o: mine.o, e: mine.e }
}

function flush() {
  pending = null
  lastSent = Date.now()
  send?.(wire('c'))
}

function join() {
  if (!import.meta.client || send) return
  myKey = `${session.value?.user.id ?? 'anon'}:${crypto.randomUUID()}`
  if (isMock()) {
    const bc = new BroadcastChannel('eg-notes-cursors')
    bc.onmessage = (ev: MessageEvent<Wire>) => receive(ev.data)
    send = (w) => bc.postMessage(w)
    closer = () => bc.close()
  } else {
    const supabase = useSupabase()
    const ch = supabase.channel('eg-notes-cursors', { config: { broadcast: { self: false } } })
    ch.on('broadcast', { event: 'c' }, ({ payload }: { payload?: Record<string, unknown> }) => { if (payload) receive(payload as unknown as Wire) })
    ch.subscribe((status: string) => { if (status === 'SUBSCRIBED') flush() })
    send = (w) => { void ch.send({ type: 'broadcast', event: 'c', payload: w }) }
    closer = () => { void supabase.removeChannel(ch) }
  }
  beat = setInterval(() => { now.value = Date.now(); flush() }, HEARTBEAT_MS)
  flush()
}

function leave() {
  if (!send) return
  send(wire('bye'))
  if (beat) clearInterval(beat)
  if (pending) clearTimeout(pending)
  beat = pending = null
  closer?.()
  send = closer = null
  peerMap.value = new Map()
}

/** Publishes my mode and caret, at most every SEND_MIN_MS (trailing edge kept). */
function report(patch: Partial<typeof mine>) {
  mine = { ...mine, ...patch }
  if (!send) return
  const wait = SEND_MIN_MS - (Date.now() - lastSent)
  if (wait <= 0) flush()
  else if (!pending) pending = setTimeout(flush, wait)
}

const peers = computed<NotePeer[]>(() => {
  void now.value
  const t = Date.now()
  return [...peerMap.value.values()].filter((p) => t - p.at < PEER_TTL_MS)
})

export function useNoteCursors() {
  return {
    peers,
    join,
    leave,
    report,
    myColor: computed(() => colorPref.value || myCursorColor()),
    setMyColor: (c: string) => { colorPref.value = c; report({}) },
  }
}
