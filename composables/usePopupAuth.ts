/**
 * composables/usePopupAuth.ts
 * @why Popup-based OAuth for embedding (e.g. Squarespace iframe) — Google
 *       refuses to render inside frames, so the sign-in runs in a popup that
 *       relays the session back with postMessage and closes itself.
 */
import { ref, onBeforeUnmount, readonly } from 'vue'
import { useSupabase } from '~/lib/supabase'
import type { Session } from '@supabase/supabase-js'

export interface PopupAuthResult {
  success: boolean
  session?: Session | null
  error?: string
}

export interface UsePopupAuthOptions {
  /** Extra origins allowed to relay a session (own origin is always allowed). */
  trustedOrigins?: string[]
  popupWidth?: number
  popupHeight?: number
}

const AUTH_TIMEOUT_MS = 120_000

export function usePopupAuth(opts: UsePopupAuthOptions = {}) {
  const supabase = useSupabase()
  const cfg = useRuntimeConfig()
  const appBase = cfg.app.baseURL || import.meta.env.BASE_URL || '/'
  const popupWidth = opts.popupWidth ?? 600
  const popupHeight = opts.popupHeight ?? 700

  const isBusy = ref(false)
  const authResult = ref<PopupAuthResult | null>(null)

  let teardown: (() => void) | null = null

  function callbackUrl(): string {
    return `${window.location.origin}${appBase.replace(/\/$/, '')}/auth/callback`
  }

  function signInWithPopup(): Promise<PopupAuthResult> {
    if (isBusy.value) {
      return Promise.resolve({ success: false, error: 'Authentication is already in progress' })
    }

    const next = encodeURIComponent(window.location.origin + window.location.pathname)
    const left = Math.max(0, (window.screen.width - popupWidth) / 2)
    const top = Math.max(0, (window.screen.height - popupHeight) / 2)
    const popup = window.open(
      `${callbackUrl()}?popup=1&next=${next}`,
      'eg-social-auth',
      `width=${popupWidth},height=${popupHeight},left=${left},top=${top},scrollbars=yes,resizable=yes`,
    )
    if (!popup) {
      return Promise.resolve({ success: false, error: 'Popup blocked. Please allow popups for this site.' })
    }

    isBusy.value = true
    authResult.value = null
    try { popup.focus() } catch { /* cross-origin focus is best-effort */ }

    return new Promise<PopupAuthResult>((resolve) => {
      let settled = false
      const trusted = new Set([window.location.origin, ...(opts.trustedOrigins ?? [])])

      const finish = (result: PopupAuthResult) => {
        if (settled) return
        settled = true
        teardown?.()
        teardown = null
        authResult.value = result
        isBusy.value = false
        resolve(result)
      }

      const onMessage = async (event: MessageEvent) => {
        if (!trusted.has(event.origin) || event.source !== popup) return
        const data = event.data as { source?: string; type?: string; payload?: { access_token?: string; refresh_token?: string } } | null
        if (data?.source !== 'eg-auth' || data.type !== 'auth:session') return
        const { access_token, refresh_token } = data.payload ?? {}
        if (!access_token || !refresh_token) {
          finish({ success: false, error: 'Incomplete session received from the popup.' })
          return
        }
        try {
          const { data: res, error } = await supabase.auth.setSession({ access_token, refresh_token })
          if (error) throw error
          finish({ success: true, session: res.session ?? null })
        } catch (err) {
          finish({ success: false, error: err instanceof Error ? err.message : 'Failed to set session' })
        }
      }

      const closedPoll = window.setInterval(() => {
        if (popup.closed) finish({ success: false, error: 'Authentication popup closed' })
      }, 500)
      const timeout = window.setTimeout(() => {
        if (!popup.closed) popup.close()
        finish({ success: false, error: 'Authentication timed out' })
      }, AUTH_TIMEOUT_MS)

      window.addEventListener('message', onMessage)
      teardown = () => {
        window.removeEventListener('message', onMessage)
        window.clearInterval(closedPoll)
        window.clearTimeout(timeout)
      }
    })
  }

  onBeforeUnmount(() => {
    teardown?.()
    teardown = null
  })

  return {
    isBusy: readonly(isBusy),
    authResult: readonly(authResult),
    signInWithPopup,
  }
}
