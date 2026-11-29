export const AVATAR_COLORS = [
  '#ff6b6b', '#4ade80', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6', '#fb923c',
]

export function avatarColor(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length] ?? AVATAR_COLORS[0]!
}

export function initials(name: string): string {
  return (name || 'You')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || '?'
}

export function timeAgo(ts: number): string {
  const delta = Math.floor((Date.now() - ts) / 1000)
  if (delta < 30) return 'just now'
  if (delta < 60) return `${delta}s ago`
  const min = Math.floor(delta / 60)
  if (min < 60) return `${min}m ago`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  return `${d}d ago`
}
