/**
 * composables/useEditionsHistory.ts
 * @why App-wide audit log of every edition: who edited what, when, and what
 * changed. Entries are recorded from local saves and from Supabase realtime
 * payloads so every open tab sees the same history.
 */

import { ref, computed, readonly } from 'vue'
import { avatarColor } from '~/lib/colors'

export type EditionAction = 'created' | 'updated' | 'deleted' | 'moved' | 'approved' | 'declined'
export type EditionKind = 'post' | 'newsletter' | 'site_update' | 'topic' | 'setting'

export interface EditionEntry {
  id: string
  userId: string
  userName: string
  userEmail: string
  userColor: string
  action: EditionAction
  kind: EditionKind
  itemId: string
  title: string
  day: string | null
  before: unknown
  after: unknown
  at: number
}

const MAX_ENTRIES = 500
const entries = ref<EditionEntry[]>([])

function record(input: Omit<EditionEntry, 'id' | 'at'> & { at?: number }): void {
  const entry: EditionEntry = {
    ...input,
    id: `${input.at ?? Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    at: input.at ?? Date.now(),
  }
  entries.value = [entry, ...entries.value].slice(0, MAX_ENTRIES)
}

function userInfo(userName: string, userEmail: string) {
  return {
    userId: userEmail || crypto.randomUUID(),
    userName,
    userEmail,
    userColor: avatarColor(userEmail || userName || 'u'),
  }
}

export function useEditionsHistory() {
  return {
    entries: readonly(entries),
    count: computed(() => entries.value.length),
    record,
    userInfo,
    clear: () => {
      entries.value = []
    },
  }
}
