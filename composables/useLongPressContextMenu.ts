import { onBeforeUnmount, onMounted } from 'vue'

const LONG_PRESS_MS = 500
/** Finger travel (px) that turns a press into a scroll instead. */
const SLOP_PX = 10

/**
 * Makes every `@contextmenu` handler in the app reachable on touch.
 *
 * iOS Safari (and most Android browsers) never fire `contextmenu` from a long
 * press on a plain element, so day actions, item actions and card actions were
 * desktop-only. Rather than rewire every caller, this listens for a stationary
 * 500ms touch and dispatches a real `contextmenu` event at the finger — the
 * existing `@contextmenu.prevent` bindings then fire exactly as they do with a
 * mouse right-click.
 *
 * Text fields keep their native long-press (copy / paste / select).
 */
export function useLongPressContextMenu() {
  let timer: ReturnType<typeof setTimeout> | null = null
  let startX = 0
  let startY = 0
  let target: HTMLElement | null = null
  /** Set once a long-press fired, so the synthetic click iOS follows with is dropped. */
  let fired = false

  function cancel() {
    if (timer) clearTimeout(timer)
    timer = null
    target = null
  }

  function onPointerDown(e: PointerEvent) {
    fired = false
    if (e.pointerType !== 'touch') return

    const el = e.target as HTMLElement | null
    if (!el || !el.isConnected) return
    // The platform already owns the long-press gesture inside form controls.
    if (el.closest('input, textarea, select, [contenteditable="true"]')) return

    startX = e.clientX
    startY = e.clientY
    target = el
    cancel()
    timer = setTimeout(() => {
      const node = target
      timer = null
      if (!node || !node.isConnected) return
      fired = true
      node.dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          view: window,
          clientX: startX,
          clientY: startY,
        }),
      )
    }, LONG_PRESS_MS)
  }

  function onPointerMove(e: PointerEvent) {
    if (!timer) return
    if (Math.abs(e.clientX - startX) > SLOP_PX || Math.abs(e.clientY - startY) > SLOP_PX) cancel()
  }

  function onPointerEnd() {
    cancel()
  }

  /** Drop the stray click iOS emits right after a long press, so it can't
   *  immediately dismiss the menu it just opened. */
  function onClickCapture(e: MouseEvent) {
    if (!fired) return
    fired = false
    e.stopPropagation()
    e.preventDefault()
  }

  onMounted(() => {
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('pointermove', onPointerMove, true)
    window.addEventListener('pointerup', onPointerEnd, true)
    window.addEventListener('pointercancel', onPointerEnd, true)
    window.addEventListener('click', onClickCapture, true)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('pointerdown', onPointerDown, true)
    window.removeEventListener('pointermove', onPointerMove, true)
    window.removeEventListener('pointerup', onPointerEnd, true)
    window.removeEventListener('pointercancel', onPointerEnd, true)
    window.removeEventListener('click', onClickCapture, true)
    cancel()
  })
}
