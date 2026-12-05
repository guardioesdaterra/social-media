/**
 * composables/useNotes.ts
 * @why Shared CRDT notes for the left Notes panel. One Yjs document
 *  ("notes:main") holds a Y.Array of Y.Map notes. Live edits travel as Yjs
 *  updates over a Supabase Realtime broadcast channel; the merged doc is
 *  persisted (debounced) as a JSON byte array in public.eg_notes
 *  (migration 0003). Late joiners load the stored snapshot and then rebroadcast
 *  their full state so everyone converges (CRDT merge). Falls back to a
 *  localStorage mirror while offline/anonymous so no note is ever lost.
 */
import { computed, ref, watch, type Ref } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import * as Y from 'yjs'
import { useSupabase } from '~/lib/supabase'
import { useSupabaseAuth } from '~/composables/useSupabaseAuth'

export interface SharedNote {
  id: string
  createdAt: number
  /** set when the note sits in "Deleted notes" (soft delete); null when active */
  deletedAt: number | null
  deletedBy: string
}

const DOC_NAME = 'notes:main'
const TABLE = 'eg_notes'
const SAVE_DEBOUNCE_MS = 1500

const allNotes = ref<SharedNote[]>([])
const activeId = useLocalStorage('eg-notes-active', '')
const ready = ref(false)
const live = ref(false)

let doc: Y.Doc | null = null
let yarr: Y.Array<Y.Map<unknown>> | null = null
let undoManager: Y.UndoManager | null = null
const undoState = ref({ canUndo: false, canRedo: false })
let saveTimer: ReturnType<typeof setTimeout> | null = null

// localStorage mirror so the panel works before connect / offline
const localCache = useLocalStorage<Record<string, string>>('eg-notes-cache', {})

const textRefs = new Map<string, Ref<string>>()
const applying = new Set<string>()

function readArray() {
  if (!yarr) return
  const seen = new Set<string>()
  allNotes.value = yarr.toArray().map((m) => ({
    id: String(m.get('id') ?? ''),
    createdAt: Number(m.get('createdAt') ?? 0),
    deletedAt: m.get('deletedAt') ? Number(m.get('deletedAt')) : null,
    deletedBy: String(m.get('deletedBy') ?? ''),
  })).filter((n) => {
    if (!n.id || seen.has(n.id)) return false // dedupe concurrent seeds
    seen.add(n.id)
    return true
  })
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    if (!doc) return
    const supabase = useSupabase()
    void supabase
      .from(TABLE)
      .upsert({
        name: DOC_NAME,
        data: Array.from(Y.encodeStateAsUpdate(doc)),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'name' })
      .then(({ error }) => { if (error) console.warn('[notes] save failed', error.message) })
  }, SAVE_DEBOUNCE_MS)
}

function init() {
  if (doc) return
  const supabase = useSupabase()
  doc = new Y.Doc({ guid: DOC_NAME })
  yarr = doc.getArray<Y.Map<unknown>>('notes')
  const myId = doc.clientID

  const channel = supabase.channel('eg-notes')
  channel.on('broadcast', { event: 'update' }, ({ payload }: { payload?: { o?: number, u?: number[] } }) => {
    if (!doc || !payload?.u || payload.o === myId) return
    Y.applyUpdate(doc, Uint8Array.from(payload.u), 'remote')
  })
  channel.subscribe((status: string) => {
    if (status !== 'SUBSCRIBED' || !doc) return
    live.value = true
    void (async () => {
      const { data, error } = await supabase.from(TABLE).select('data').eq('name', DOC_NAME).maybeSingle()
      if (error) console.warn('[notes] snapshot load failed', error.message)
      const stored = data?.data as number[] | null | undefined
      if (doc && stored?.length) Y.applyUpdate(doc, Uint8Array.from(stored), 'remote')
      seedFromCache()
      undoManager?.clear() // the seeding itself must never be undoable
      ready.value = true
      // Share our full state so every connected peer converges.
      channel.send({ type: 'broadcast', event: 'update', payload: { o: myId, u: Array.from(Y.encodeStateAsUpdate(doc!)) } })
    })()
  })

  doc.on('update', (update: Uint8Array, origin: unknown) => {
    if (origin === 'remote') return
    channel.send({ type: 'broadcast', event: 'update', payload: { o: myId, u: Array.from(update) } })
    scheduleSave()
  })

  yarr.observeDeep(() => readArray())
  // Per-user undo: the manager only tracks local transactions (origin null).
  // Remote updates are applied with origin 'remote' and are never undone by you.
  // `deep` on the array also covers each note's text and its deleted flag.
  undoManager = new Y.UndoManager(yarr, { captureTimeout: 600 })
  const syncUndo = () => {
    undoState.value = { canUndo: !!undoManager && undoManager.undoStack.length > 0, canRedo: !!undoManager && undoManager.redoStack.length > 0 }
  }
  undoManager.on('stack-item-added', syncUndo)
  undoManager.on('stack-item-popped', syncUndo)
  undoManager.on('stack-cleared', syncUndo)
  readArray()
  // Never seed before the shared snapshot is loaded (each new session used to
  // append its own default note). Offline fallback only if realtime never connects.
  setTimeout(() => {
    if (!live.value && doc) { seedFromCache(); undoManager?.clear(); ready.value = true }
  }, 5000)
}

/** First run after notes existed only locally: migrate localStorage notes in. */
function seedFromCache() {
  if (!doc || !yarr || yarr.length > 0) return
  const legacy = useLocalStorage<{ id: string, text: string }[]>('eg-notes-v1', [])
  const seeds: [string, string][] = []
  for (const n of legacy.value) seeds.push([n.id, n.text])
  for (const [id, text] of Object.entries(localCache.value)) {
    if (!seeds.some(([sid]) => sid === id)) seeds.push([id, text])
  }
  if (!seeds.length) seeds.push(['n-welcome', '# Notes\nWrite **markdown** here.'])
  doc.transact(() => {
    for (const [id, text] of seeds) {
      const m = new Y.Map<unknown>()
      m.set('id', id)
      m.set('createdAt', Date.now())
      const t = new Y.Text()
      t.insert(0, text)
      m.set('text', t)
      yarr!.push([m])
    }
  })
}

function findMap(id: string): Y.Map<unknown> | null {
  if (!yarr) return null
  for (const m of yarr.toArray()) if (m.get('id') === id) return m
  return null
}

/** Replace Y.Text content with the minimal prefix/suffix diff (keeps cursors). */
function applyDiff(t: Y.Text, next: string) {
  const cur = t.toString()
  if (cur === next) return
  let pre = 0
  const max = Math.min(cur.length, next.length)
  while (pre < max && cur[pre] === next[pre]) pre++
  let suf = 0
  while (suf < max - pre && cur[cur.length - 1 - suf] === next[next.length - 1 - suf]) suf++
  t.doc?.transact(() => {
    if (cur.length - pre - suf > 0) t.delete(pre, cur.length - pre - suf)
    if (next.length - pre - suf > 0) t.insert(pre, next.slice(pre, next.length - suf))
  })
}

export function useNotes() {
  const { phase } = useSupabaseAuth()
  watch(phase, (p) => { if (p === 'manager') init() }, { immediate: true })

  function noteText(id: string): Ref<string> {
    let r = textRefs.get(id)
    if (r) return r
    r = ref(localCache.value[id] ?? '')
    textRefs.set(id, r)
    const wire = () => {
      const m = findMap(id)
      const t = m?.get('text') as Y.Text | undefined
      if (!t) return
      r!.value = t.toString()
      t.observe(() => {
        if (applying.has(id)) return
        r!.value = t.toString()
      })
    }
    if (doc) wire()
    watch(ready, (v) => { if (v) wire() })
    watch(r, (v) => {
      localCache.value = { ...localCache.value, [id]: v }
      const t = findMap(id)?.get('text') as Y.Text | undefined
      if (!t) return
      applying.add(id)
      applyDiff(t, v)
      applying.delete(id)
    })
    return r
  }

  function addNote(): string {
    const id = `n${Date.now()}`
    if (doc && yarr) {
      doc.transact(() => {
        const m = new Y.Map<unknown>()
        m.set('id', id)
        m.set('createdAt', Date.now())
        m.set('text', new Y.Text())
        yarr!.push([m])
      })
    }
    localCache.value = { ...localCache.value, [id]: '# New note\n' }
    activeId.value = id
    return id
  }

  /** Soft delete: the note moves to "Deleted notes" for everyone and can be restored. */
  function removeNote(id: string, by = '') {
    const m = findMap(id)
    if (!doc || !m) return
    doc.transact(() => { m.set('deletedAt', Date.now()); m.set('deletedBy', by) })
  }

  function restoreNote(id: string) {
    const m = findMap(id)
    if (!doc || !m) return
    doc.transact(() => { m.delete('deletedAt'); m.delete('deletedBy') })
    activeId.value = id
  }

  /** Permanent delete from the shared document (cannot be undone by anyone). */
  function purgeNote(id: string) {
    if (doc && yarr) {
      const idx = yarr.toArray().findIndex((m) => m.get('id') === id)
      if (idx >= 0) doc.transact(() => { yarr!.delete(idx, 1) }, 'purge')
    }
    const cache = { ...localCache.value }
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
    delete cache[id]
    localCache.value = cache
    textRefs.delete(id)
  }

  function undo() { undoManager?.undo() }
  function redo() { undoManager?.redo() }

  return {
    notes: computed(() => allNotes.value.filter((n) => !n.deletedAt)),
    deletedNotes: computed(() => allNotes.value.filter((n) => n.deletedAt).sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0))),
    undoState: computed(() => undoState.value),
    undo,
    redo,
    restoreNote,
    purgeNote,
    activeId,
    live,
    ready: computed(() => ready.value),
    noteText,
    addNote,
    removeNote,
  }
}
