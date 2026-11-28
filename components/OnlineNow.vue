<template>
  <Teleport to="body">
    <div
      v-if="onlineCount > 0"
      class="fixed top-4 left-4 z-[120] flex flex-col gap-2 pointer-events-none"
    >
      <div
        v-for="[_, u] in users"
        :key="u.id"
        class="pointer-events-auto flex items-center gap-2.5 rounded-lg border border-[var(--eg-border)] bg-black/70 backdrop-blur-md px-2.5 py-1.5 text-xs shadow-lg transition hover:bg-black/80"
        :class="{ 'ring-1 ring-[var(--eg-accent)]': u.activity !== 'idle' }"
      >
        <span
          class="flex h-6 w-6 items-center justify-center rounded-full border border-white/10 text-[10px] font-bold shrink-0"
          :style="{ background: avatarColor(u.email || u.name || 'u'), color: '#fff' }"
        >
          {{ initials(u.name) }}
        </span>
        <span class="shrink-0 truncate max-w-[150px] text-white">{{ u.name }}</span>
        <span
          v-if="u.activity !== 'idle'"
          class="ml-auto shrink-0 rounded bg-[var(--eg-accent)]/20 px-1.5 py-0.5 text-[10px] font-medium text-[var(--eg-accent)] whitespace-nowrap animate-pulse"
        >
          {{ activityLabel(u.activity) }}
        </span>
        <span v-else class="ml-auto shrink-0 text-[10px] text-zinc-500 whitespace-nowrap">online</span>
      </div>
      <div class="ml-auto flex items-center gap-2 px-2.5 py-1.5 text-[10px] text-zinc-500 shrink-0">
        <span class="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
        {{ onlineCount }} online
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { usePresence } from '~/composables/usePresence'

const { users, onlineCount } = usePresence()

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

function activityLabel(a: string): string {
  const map: Record<string, string> = {
    writing: 'writing…',
    selecting: 'selecting…',
    clicking: 'clicking…',
  }
  return map[a] ?? 'online'
}
</script>
