<template>
  <header
    class="sticky top-0 z-50 border-b border-[var(--eg-border)] bg-black/80 backdrop-blur-xl"
    @contextmenu.prevent="onHeaderContext"
  >
    <div class="mx-auto flex h-12 max-w-[1680px] items-center justify-between gap-2 px-3 sm:h-14 sm:gap-3 sm:px-5">
      <!-- Left: Minimal icon link -->
      <NuxtLink to="/calendario" class="flex shrink-0 items-center gap-2" aria-label="Home">
        <img
          src="/EG-Logo.webp"
          alt="EG"
          class="h-7 w-7 shrink-0 object-contain sm:h-8 sm:w-8 md:h-9 md:w-9"
          aria-hidden="true"
        />
      </NuxtLink>

      <!-- Center: Clock — fluid size, never wraps, shrinks before anything else -->
      <div class="flex min-w-0 flex-1 items-center justify-center gap-1.5 overflow-hidden whitespace-nowrap sm:gap-2.5">
        <span class="eg-clock hidden shrink-0 font-mono text-zinc-400 sm:inline" aria-label="Clock" @click="onHeaderContext">
          {{ formatted }}
        </span>
        <span class="eg-clock shrink-0 font-mono text-zinc-400 sm:hidden" aria-label="Clock" @click="onHeaderContext">
          {{ timeOnly }}
        </span>
        <span v-if="!isUtc" class="eg-clock-meta hidden max-w-[11ch] shrink truncate text-zinc-500 sm:inline" :title="tzLabel">
          {{ tzLabel }}
        </span>
        <span v-if="onlineCount > 0" class="eg-clock-meta hidden shrink-0 text-emerald-400/80 sm:inline" aria-label="Online users">
          · {{ onlineCount }} online
        </span>
      </div>

      <!-- Right: User actions -->
      <div class="flex shrink-0 items-center gap-2 sm:gap-3">
        <SyncStatus v-if="isManager" class="flex" />

        <div v-if="isManager && manager" class="flex items-center gap-2">
          <img
            v-if="manager.avatar"
            :src="manager.avatar"
            alt=""
            class="h-7 w-7 shrink-0 rounded-full border border-[var(--eg-border)] object-cover"
          />
          <span
            class="hidden max-w-[140px] truncate text-xs text-zinc-400 lg:inline xl:max-w-[190px]"
            :title="manager.email"
          >
            {{ manager.email }}
          </span>
          <button
            class="eg-btn-ghost !px-2.5 !py-1.5 text-xs whitespace-nowrap sm:!px-3 eg-glow"
            :style="{ '--accent': headerAccent }"
            @click="onSignOut"
            @mousemove="trackGlow"
            @mouseleave="clearGlow"
          >
            <div class="eg-glow__circle" aria-hidden="true" />
            Sign out
          </button>
        </div>

        <NuxtLink
          v-else-if="phase === 'anonymous' || phase === 'denied'"
          to="/login"
          class="eg-btn-primary !px-2.5 !py-1.5 text-xs whitespace-nowrap sm:!px-3.5 eg-glow"
          :style="{ '--accent': headerAccent }"
          @mousemove="trackGlow"
          @mouseleave="clearGlow"
        >
          <div class="eg-glow__circle" aria-hidden="true" />
          Sign in
        </NuxtLink>
      </div>
    </div>

    <!-- Mobile nav: the header row is full, and right-click menus are not
         discoverable on touch — so the three sections get their own row. -->
    <nav
      class="mx-auto flex w-full max-w-[1680px] gap-1 overflow-x-auto px-3 py-1 sm:hidden"
      aria-label="Sections"
    >
      <NuxtLink
        v-for="link in navLinks"
        :key="link.to"
        :to="link.to"
        class="eg-segmented-item shrink-0 whitespace-nowrap"
        :class="{ 'is-active': route.path === link.to }"
        :aria-current="route.path === link.to ? 'page' : undefined"
      >
        {{ link.label }}
      </NuxtLink>
    </nav>
  </header>
</template>

<script setup lang="ts">
import type { ContextMenuEntry } from '~/composables/useContextMenu'
import { WORLD_TIMEZONES } from '~/composables/useAppClock'
import { useGlow } from '~/composables/useGlow'

const { phase, manager, isManager, signOut } = useSupabaseAuth()
const { now, timezone, isUtc, formatted, timeOnly, tzLabel, setTimezone } = useAppClock()
const { onlineCount } = usePresence()
const router = useRouter()
const route = useRoute()
const toast = useToast()
const ctx = useContextMenu()
const { copyText } = useCopyText()

const { trackGlow, clearGlow } = useGlow()
const headerAccent = 'var(--eg-header-accent)'

/** Timezone options offered in the header clock/right-click menu. */
const TIMEZONES: string[] = WORLD_TIMEZONES

/** Sections reachable from the header — mirrored by the mobile nav row. */
const navLinks = [
  { to: '/calendario', label: 'Calendar' },
  { to: '/newsletters', label: 'Newsletters' },
  { to: '/site-updates', label: 'Site updates' },
] as const

async function onSignOut() {
  await signOut()
  toast.info('Signed out.')
  await router.push('/login')
}

/** Right-click on the header → app-wide shortcuts. */
function onHeaderContext(e: MouseEvent) {
  const items: ContextMenuEntry[] = [
    { label: 'Open calendar', hint: '/calendario', onSelect: () => void router.push('/calendario') },
    { label: 'Newsletters', hint: '/newsletters', onSelect: () => void router.push('/newsletters') },
    { label: 'Site updates', hint: '/site-updates', onSelect: () => void router.push('/site-updates') },
    { type: 'separator' },
    { label: 'Copy page URL', onSelect: () => void copyText(window.location.href, 'URL copied.') },
    { type: 'separator' },
    { label: 'Clock / Timezone', hint: tzLabel.value, disabled: true },
  ]

  for (const tz of TIMEZONES) {
    items.push({
      label: tz,
      hint: tz === 'UTC' ? 'Coordinated Universal Time' : '',
      disabled: tz === timezone.value,
      onSelect: () => setTimezone(tz),
    })
  }

  items.push({ type: 'separator' })

  if (isManager.value) {
    items.push({ label: 'Refresh data', hint: 'Supabase', onSelect: refreshData })
    items.push({ type: 'separator' }, { label: 'Sign out', danger: true, onSelect: onSignOut })
  } else {
    items.push({ type: 'separator' }, { label: 'Sign in', onSelect: () => void router.push('/login') })
  }

  ctx.openFromEvent(e, items)
}

/** Reloads the snapshot of whatever page is open. */
async function refreshData() {
  try {
    if (route.path.startsWith('/newsletters')) {
      const store = useNewsletters()
      await store.load(true)
      if (!store.loadError.value) toast.success('Newsletters refreshed.')
    } else if (route.path.startsWith('/site-updates')) {
      const store = useSiteUpdates()
      await store.load(true)
      if (!store.loadError.value) toast.success('Site updates refreshed.')
    } else {
      const store = useCalendar()
      await store.load(true)
      if (!store.loadError.value) toast.success('Calendar refreshed.')
    }
  } catch (err: any) {
    toast.error(err?.message || 'Could not refresh the data.')
  }
}
</script>
