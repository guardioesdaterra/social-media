/**
 * composables/useAppClock.ts
 * @why App-wide clock shown in the header. Displays the current UTC time by
 * default; right-click the header to pick a timezone that applies to the whole
 * app (persisted in localStorage). Ticks every second.
 * @notes ignore [near: }]
 * @notes ignore [near: }]
 */
import { ref, computed, onMounted, onUnmounted } from 'vue'

const TZ_KEY = 'eg-app-timezone'

const DEFAULT_TZ = 'UTC'

/** Curated list of IANA timezones for the header clock picker (all valid). */
export const WORLD_TIMEZONES: string[] = [
  'UTC',
  'America/Anchorage',
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'America/Toronto',
  'America/Halifax',
  'America/Sao_Paulo',
  'America/Argentina/Buenos_Aires',
  'Atlantic/Azores',
  'Atlantic/Reykjavik',
  'Europe/Dublin',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Rome',
  'Europe/Istanbul',
  'Europe/Moscow',
  'Africa/Lagos',
  'Africa/Nairobi',
  'Asia/Dubai',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Dhaka',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Shanghai',
  'Asia/Seoul',
  'Asia/Tokyo',
  'Australia/Perth',
  'Australia/Sydney',
  'Pacific/Auckland',
  'Pacific/Honolulu',
]

function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

function readTimezone(): string {
  if (!import.meta.client) return DEFAULT_TZ
  try {
    const stored = localStorage.getItem(TZ_KEY)
    if (stored && isValidTimezone(stored)) return stored
  } catch {
    /* intentionally empty, see header @notes */
  }
  return DEFAULT_TZ
}

function writeTimezone(tz: string): void {
  if (!import.meta.client) return
  try {
    localStorage.setItem(TZ_KEY, tz)
  } catch {
    /* intentionally empty, see header @notes */
  }
}

// Shared across every `useAppClock()` caller so all consumers tick together.
const timezone = ref<string>(DEFAULT_TZ)
const now = ref<Date>(new Date())
let timer: ReturnType<typeof setInterval> | null = null
let consumers = 0
let tzHydrated = false

export function useAppClock() {
  if (import.meta.client && !tzHydrated) {
    tzHydrated = true
    timezone.value = readTimezone()
  }

  const isUtc = computed(() => timezone.value === 'UTC')

  const formatted = computed(() =>
    new Intl.DateTimeFormat('en-GB', {
      weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
      timeZone: timezone.value,
    }).format(now.value),
  )

  const timeOnly = computed(() =>
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
      timeZone: timezone.value,
    }).format(now.value),
  )

  const tzLabel = computed(() => {
    try {
      return new Intl.DateTimeFormat('en-US', { timeZone: timezone.value, timeZoneName: 'longOffset' })
        .formatToParts(now.value)
        .find((p) => p.type === 'timeZoneName')?.value ?? timezone.value
    } catch {
      return timezone.value
    }
  })

  function setTimezone(tz: string): void {
    if (!isValidTimezone(tz)) return
    timezone.value = tz
    writeTimezone(tz)
  }

  /** Format the current time in another timezone. */
  function convertTime(tz: string): string {
    try {
      return new Intl.DateTimeFormat('en-GB', {
        weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
        timeZone: tz,
      }).format(now.value)
    } catch {
      return 'Error'
    }
  }

  function start(): void {
    now.value = new Date()
    if (!timer) timer = setInterval(() => { now.value = new Date() }, 1000)
  }

  function stop(): void {
    if (consumers === 0 && timer) {
      clearInterval(timer)
      timer = null
    }
  }

  onMounted(() => {
    if (!import.meta.client) return
    consumers += 1
    start()
  })

  onUnmounted(() => {
    consumers = Math.max(0, consumers - 1)
    stop()
  })

  return {
    now: computed(() => now.value),
    timezone,
    isUtc,
    formatted,
    timeOnly,
    tzLabel,
    setTimezone,
    start,
    stop,
    convertTime,
    WORLD_TIMEZONES,
  }
}
