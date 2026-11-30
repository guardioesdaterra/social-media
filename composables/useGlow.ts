export function useGlow() {
  function trackGlow(event: MouseEvent) {
    const target = event.currentTarget as HTMLElement
    const rect = target.getBoundingClientRect()
    target.style.setProperty(
      '--mx',
      `${((event.clientX - rect.left) / rect.width) * 100}%`
    )
    target.style.setProperty(
      '--my',
      `${((event.clientY - rect.top) / rect.height) * 100}%`
    )
  }

  function clearGlow(event: MouseEvent) {
    const target = event.currentTarget as HTMLElement
    target.style.setProperty('--mx', '50%')
    target.style.setProperty('--my', '50%')
  }

  return { trackGlow, clearGlow }
}
