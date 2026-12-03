import { watch, onScopeDispose, type Ref } from 'vue'

/** Number of modals currently holding the page scroll lock. */
let openModals = 0

/**
 * Escape-to-close + body scroll lock for full-screen modals.
 * Safe with nested modals and always releases the lock on unmount.
 */
export function useModalShell(open: Ref<boolean>, onClose: () => void) {
  let active = false

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && open.value) {
      e.stopPropagation()
      onClose()
    }
  }

  function lock() {
    if (active) return
    active = true
    openModals += 1
    window.addEventListener('keydown', onKeydown, true)
    document.body.style.overflow = 'hidden'
  }

  function unlock() {
    if (!active) return
    active = false
    openModals = Math.max(0, openModals - 1)
    window.removeEventListener('keydown', onKeydown, true)
    if (openModals === 0) document.body.style.overflow = ''
  }

  watch(open, (value) => (value ? lock() : unlock()), { immediate: true, flush: 'post' })
  onScopeDispose(unlock)
}
