/**
 * Resolves a file from `/public` against the app base URL.
 * GitHub Pages serves the app from `/social-media/`, so a bare `/EG-Logo.webp`
 * would 404 in production.
 */
export function publicAsset(path: string): string {
  const base = useRuntimeConfig().app.baseURL || '/'
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`
}

/**
 * Only allow in-app relative redirects (`/calendario`, `/newsletters?x=1`).
 * Blocks `//evil.com`, `https://…` and `javascript:` style values.
 */
export function safeRedirect(value: string | null | undefined, fallback = '/calendario'): string {
  if (!value) return fallback
  try {
    const url = new URL(value, window.location.origin)
    if (url.origin !== window.location.origin) return fallback
    const base = (useRuntimeConfig().app.baseURL || '/').replace(/\/+$/, '')
    let path = url.pathname
    if (base && path.startsWith(base)) path = path.slice(base.length) || '/'
    if (!path.startsWith('/') || path.startsWith('//')) return fallback
    return `${path}${url.search}${url.hash}`
  } catch {
    return fallback
  }
}
