/**
 * lib/markdown.ts
 * @why Tiny dependency-free, XSS-safe markdown renderer for the Notes panel.
 *  All input is HTML-escaped first; only a fixed set of tags is ever emitted.
 *  Supports: # to ###### headings, **bold**, *italic*, ~~strike~~, `code`,
 *  fenced code blocks, > quotes, -, * and 1. lists, - [ ] / - [x] tasks,
 *  --- rules, [text](http/https link) and paragraphs.
 */
function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function inline(raw: string): string {
  let s = esc(raw)
  const codes: string[] = []
  s = s.replace(/`([^`]+)`/g, (_m, c: string) => {
    codes.push(`<code>${c}</code>`)
    return `\uE000${codes.length - 1}\uE000`
  })
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>')
  return s.replace(/\uE000(\d+)\uE000/g, (_m, i: string) => codes[Number(i)] ?? '')
}

export function renderMarkdown(src: string): string {
  const lines = src.replace(/\r\n?/g, '\n').split('\n')
  const out: string[] = []
  let i = 0
  let para: string[] = []
  const flush = () => {
    if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`)
    para = []
  }
  while (i < lines.length) {
    const line = lines[i] ?? ''
    if (/^```/.test(line)) {
      flush()
      const buf: string[] = []
      i++
      while (i < lines.length && !/^```/.test(lines[i] ?? '')) buf.push(lines[i++] ?? '')
      i++
      out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`)
      continue
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line)
    if (h) {
      flush()
      const n = h[1]!.length
      out.push(`<h${n}>${inline(h[2] ?? '')}</h${n}>`)
      i++
      continue
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flush()
      out.push('<hr>')
      i++
      continue
    }
    if (/^>\s?/.test(line)) {
      flush()
      const buf: string[] = []
      while (i < lines.length && /^>\s?/.test(lines[i] ?? '')) buf.push((lines[i++] ?? '').replace(/^>\s?/, ''))
      out.push(`<blockquote>${buf.map(inline).join('<br>')}</blockquote>`)
      continue
    }
    const ul = /^\s*[-*+]\s+(.*)$/.exec(line)
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line)
    if (ul || ol) {
      flush()
      const tag = ul ? 'ul' : 'ol'
      const re = ul ? /^\s*[-*+]\s+(.*)$/ : /^\s*\d+[.)]\s+(.*)$/
      const items: string[] = []
      while (i < lines.length) {
        const m = re.exec(lines[i] ?? '')
        if (!m) break
        const t = /^\[( |x|X)\]\s+(.*)$/.exec(m[1] ?? '')
        items.push(
          t
            ? `<li class="task"><input type="checkbox" disabled${t[1] !== ' ' ? ' checked' : ''}> ${inline(t[2] ?? '')}</li>`
            : `<li>${inline(m[1] ?? '')}</li>`,
        )
        i++
      }
      out.push(`<${tag}>${items.join('')}</${tag}>`)
      continue
    }
    if (line.trim() === '') {
      flush()
      i++
      continue
    }
    para.push(line)
    i++
  }
  flush()
  return out.join('\n')
}
