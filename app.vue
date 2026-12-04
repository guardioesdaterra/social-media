<template>
  <div id="app" class="flex min-h-full flex-col">
    <a
      href="#main"
      class="sr-only z-[200] rounded-md bg-[var(--eg-accent)] px-3 py-2 text-sm font-medium text-black focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
    >
      Skip to content
    </a>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <ContextMenuHost />
    <ToastHost />
    <OnlineNow />
    <CommentaryDrawer />
    <NotesPanel v-if="phase === 'manager'" />
  </div>
</template>

<script setup lang="ts">
import { watch, onUnmounted } from 'vue'
import { usePresence } from '~/composables/usePresence'

useHead({ htmlAttrs: { lang: 'en' } })

const { initPresence, stopPresence } = usePresence()
const { phase } = useSupabaseAuth()

// Presence only makes sense for signed-in managers (never on the login screen).
watch(
  () => phase.value,
  (value) => {
    if (value === 'manager') initPresence()
    else stopPresence()
  },
  { immediate: true },
)

onUnmounted(stopPresence)
</script>
