/**
 * pages/auth/callback.vue
 * @notes Non-fatal – fallback email via Resend will still work [near: console.warn('[callback] Failed to store provide]
 * @notes Use window.location for client-side URL parsing (more reliable after OAuth redirect) [near: const urlParams = new URL(window.location.href).]
 * @notes Handle error from OAuth provider [near: const error = urlParams.get('error_description')]
 * @notes Check for authorization code [near: const code = urlParams.get('code')]
 * @notes If popup mode, exchange code and relay session [near: if (isPopupRelay.value) {]
 * @notes Already have session (e.g., restored from storage after redirect) [near: showSuccessAndClose('Authentication successful! ]
 * @notes No code yet: start Google OAuth inside this popup so the user actually reaches the Google login page. signInWithOAuth navigates the popup to Google; after login Google redirects back to this same callback URL (?popup=1 is preserved so the relay logic above runs on the way back). [near: const next = urlParams.get('next')]
 * @notes signInWithOAuth redirects the popup to Google OAuth; nothing more to do here until Google redirects back with ?code. [near: return]
 * @notes Regular (non-popup) mode - redirect-based flow [near: const redirectTo = safeRedirect(urlParams.get('n]
 */
<template>
  <div class="mx-auto max-w-md py-20 text-center">
    <span
      class="mx-auto mb-4 block h-8 w-8 animate-spin rounded-full border-2 border-[var(--eg-accent)] border-t-transparent"
    />
    <h1 class="text-base font-medium text-white">Completing sign-in…</h1>
    <p class="mt-2 text-sm text-zinc-500">Exchanging the authorization code for your session.</p>

    <div v-if="message" class="mt-6">
      <p class="text-sm" :class="ok ? 'text-emerald-400' : 'text-red-400'">{{ message }}</p>
      <NuxtLink to="/login" class="eg-btn-ghost mt-4 inline-flex">Back to sign in</NuxtLink>
    </div>
  </div>
</template>

<script setup lang="ts">
import { edgeFunctionUrl } from '~/lib/supabase'
import { safeRedirect } from '~/lib/assets'

const { exchangeCode, bootstrap, isManager, phase, session, signInWithGoogle, callbackUrl } = useSupabaseAuth()
const router = useRouter()
const route = useRoute()

const message = ref('')
const ok = ref(false)

// Check if this is a popup relay flow
const isPopupRelay = computed(() => {
  const params = new URLSearchParams(window.location.search)
  return params.has('popup')
})

// Show success message in popup before closing
function showSuccessAndClose(messageText: string) {
  message.value = messageText
  ok.value = true
}

// Relay session back to opener popup and close
async function relaySessionToOpener(session: any) {
  if (!window.opener) return

  try {
    window.opener.postMessage(
      {
        source: 'eg-auth',
        type: 'auth:session',
        payload: {
          access_token: session.access_token,
          refresh_token: session.refresh_token,
        },
      },
      window.location.origin,
    )
  } catch (err) {
    console.error('[callback] Failed to postMessage to opener', err)
  }
}

// Close popup after relay (2 seconds to ensure opener receives message)
async function closePopup() {
  await new Promise((resolve) => setTimeout(resolve, 800))
  if (window.opener && !window.opener.closed) {
    window.close()
  }
}

/**
 * After a successful PKCE code exchange, Supabase embeds the Google
 * provider_token and provider_refresh_token in the session object.
 * We persist them to the edge function so tag-notify can send emails
 * via the Gmail API as the signed-in manager's real Google account.
 */
async function storeProviderToken() {
  const s = session.value
  if (!s) return
  const pt = (s as unknown as Record<string, unknown>).provider_token as string | undefined
  const prt = (s as unknown as Record<string, unknown>).provider_refresh_token as string | undefined
  if (!pt && !prt) return

  try {
    await fetch(edgeFunctionUrl('store-provider-token'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${s.access_token}`,
      },
      body: JSON.stringify({
        provider_token: pt ?? null,
        provider_refresh_token: prt ?? null,
        expires_in: 3600,
      }),
    })
  } catch (err) {
    console.warn('[callback] Failed to store provider token', err)
  }
}

onMounted(async () => {
  await bootstrap()

  const urlParams = new URL(window.location.href).searchParams

  const error = urlParams.get('error_description') || urlParams.get('error')
  if (error) {
    message.value = error
    return
  }

  const code = urlParams.get('code')
  const hasCode = !!code

  if (isPopupRelay.value) {
    if (hasCode) {
      const passed = await exchangeCode()
      if (passed && session.value) {
        showSuccessAndClose('Authentication successful! Closing…')
        await storeProviderToken()
        await relaySessionToOpener(session.value)
        await closePopup()
        return
      } else {
        message.value = 'Sign-in could not be completed.'
        return
      }
    } else if (session.value) {
      showSuccessAndClose('Authentication successful! Closing…')
      await storeProviderToken()
      await relaySessionToOpener(session.value)
      await closePopup()
      return
    }
    const next = urlParams.get('next')
    const authRedirect = `${callbackUrl()}?popup=1${next ? `&next=${encodeURIComponent(next)}` : ''}`
    const err = await signInWithGoogle({ redirectTo: authRedirect })
    if (err) {
      message.value = err
      return
    }
    return
  }

  const redirectTo = safeRedirect(urlParams.get('next'))
  if (isManager.value) {
    await storeProviderToken()
    await router.replace(redirectTo)
    return
  }

  if (hasCode) {
    const passed = await exchangeCode()
    if (passed) {
      ok.value = true
      message.value = 'Welcome! Opening the calendar…'
      await storeProviderToken()
      await router.replace(redirectTo)
    } else {
      message.value = 'Sign-in could not be completed.'
    }
    return
  }

  if (phase.value !== 'anonymous') return
  message.value = 'No authorization code found. Please sign in again.'
})
</script>
