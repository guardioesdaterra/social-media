/**
 * Minimal allow-list HTML sanitizer for the newsletter / site-update previews.
 * Content is authored by managers but rendered with `v-html` in a page that
 * holds the Supabase session, so scripts, event handlers and javascript: URLs
 * must never survive.
 * @notes Drop dangerous containers entirely, unwrap harmless unknown ones. [near: if (['script', 'style', 'iframe', 'object', 'emb]
 */
const ALLOWED_TAGS = new Set([
  'a', 'b', 'blockquote', 'br', 'code', 'div', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr',
  'i', 'img', 'li', 'ol', 'p', 'pre', 'small', 'span', 'strong', 'sub', 'sup', 'table', 'tbody',
  'td', 'tfoot', 'th', 'thead', 'tr', 'u', 'ul',
])
const ALLOWED_ATTRS = new Set(['href', 'src', 'alt', 'title', 'colspan', 'rowspan', 'target', 'rel', 'width', 'height'])
const SAFE_URL = /^(https?:|mailto:|tel:|#|\/(?!\/)|data:image\/(png|jpe?g|gif|webp);base64,)/i

export function sanitizeHtml(html: string): string {
  if (!html) return ''
  if (typeof DOMParser === 'undefined') return ''
  const doc = new DOMParser().parseFromString(html, 'text/html')

  const walk = (node: Element) => {
    for (const child of Array.from(node.children)) {
      const tag = child.tagName.toLowerCase()
      if (!ALLOWED_TAGS.has(tag)) {
        if (['script', 'style', 'iframe', 'object', 'embed', 'link', 'meta', 'form', 'svg', 'math'].includes(tag)) {
          child.remove()
        } else {
          walk(child)
          child.replaceWith(...Array.from(child.childNodes))
        }
        continue
      }
      for (const attr of Array.from(child.attributes)) {
        const name = attr.name.toLowerCase()
        if (!ALLOWED_ATTRS.has(name) || ((name === 'href' || name === 'src') && !SAFE_URL.test(attr.value.trim()))) {
          child.removeAttribute(attr.name)
        }
      }
      if (tag === 'a') {
        child.setAttribute('rel', 'noopener noreferrer')
        child.setAttribute('target', '_blank')
      }
      walk(child)
    }
  }
  walk(doc.body)
  return doc.body.innerHTML
}
