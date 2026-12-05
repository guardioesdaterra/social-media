/**
 * components/LoginScreen.vue
 * @notes Popup mode for embedded contexts [near: const result = await signInWithPopup()]
 * @notes Redirect mode for direct access [near: const err = await signInWithGoogle()]
 * @notes Navigation happens via OAuth redirect. [near: }]
 */
<template>
  <div class="mx-auto flex max-w-md flex-col items-center py-16 text-center">
    <img
      :src="logoSrc"
      alt="Earth Guardians"
      class="h-12 w-12 sm:h-16 sm:w-16 shrink-0 rounded-2xl object-contain"
    />
    <h1 class="mt-5 text-2xl font-semibold text-white">Social Media</h1>
    <p class="mt-1.5 text-sm text-zinc-400">Editorial calendar for @earthguardians</p>

    <div class="eg-card mt-8 w-full p-6 text-left">
      <p class="text-sm text-zinc-300">
        Sign in with your Earth Guardians account to open the calendar.
      </p>
      <p class="mt-1 text-xs text-zinc-500">
        Access is limited to <span class="text-zinc-300">{{ MANAGER_DOMAIN }}</span> addresses.
      </p>

      <button
        class="eg-btn-primary mt-5 w-full !py-2.5"
        :disabled="busy"
        :aria-busy="busy"
        @click="onSignIn"
      >
        <svg viewBox="0 0 24 24" class="h-4 w-4" aria-hidden="true">
          <path
            fill="currentColor"
            d="M21.35 11.1h-9.17v2.98h5.27c-.23 1.4-1.63 4.12-5.27 4.12-3.17 0-5.76-2.62-5.76-5.85s2.59-5.85 5.76-5.85c1.8 0 3.01.77 3.7 1.43l2.52-2.43C16.79 3.9 14.68 3 12.18 3 7.03 3 2.86 7.17 2.86 12.35S7.03 21.7 12.18 21.7c5.3 0 8.8-3.72 8.8-8.96 0-.6-.07-1.06-.16-1.52z"
          />
        </svg>
        Continue with Google
      </button>

      <p v-if="authError" class="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200" role="alert">
        {{ authError }}
      </p>
      <p v-if="loginError && loginError !== authError" class="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
        {{ loginError }}
      </p>
      <p v-if="status" class="mt-4 text-xs text-zinc-500" role="status">{{ status }}</p>
    </div>

  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { MANAGER_DOMAIN } from '~/lib/constants'
import { useSupabaseAuth } from '~/composables/useSupabaseAuth'
import { usePopupAuth } from '~/composables/usePopupAuth'
import { publicAsset } from '~/lib/assets'

const logoSrc = publicAsset('EG-Logo.webp')
const { authError, signInWithGoogle, bootstrap, phase } = useSupabaseAuth()
const { signInWithPopup } = usePopupAuth()
const router = useRouter()

const busy = ref(false)
const status = ref('')
const loginError = ref('')

// Detect if we're embedded in an iframe (SquareSpace or similar)
const isEmbedded = computed(() => {
  try {
    return window.self !== window.top
  } catch {
    return true // Cross-origin iframe access -> embedded
  }
})

onMounted(async () => {
  await bootstrap()
  if (phase.value === 'manager') await router.replace('/calendario')
})

async function onSignIn() {
  busy.value = true
  status.value = 'Starting authentication…'
  loginError.value = ''
  
  try {
    if (isEmbedded.value) {
      const result = await signInWithPopup()
      if (result.success) {
        status.value = 'Authentication successful! Closing…'
        await router.replace('/calendario')
      } else {
        status.value = ''
        if (result.error) {
          loginError.value = result.error
        }
      }
    } else {
      const err = await signInWithGoogle()
      if (err) {
        status.value = ''
        loginError.value = err
      }
    }
  } finally {
    busy.value = false
  }
}
</script>
