<template>
  <!--
    Live mode (CodeMirror 6): markdown renders while you type. Headings get their size, bold/italic/code/links
    are styled in place, bullets and task checkboxes are real widgets, tables render as tables.
    The markers (#, **, `, [](), >) hide and only show, dimmed, where the caret is.
    Other people's carets draw as a colored bar with their name.
  -->
  <div ref="host" class="live-cm min-h-full text-sm text-zinc-200" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { EditorState, StateEffect, StateField, type Range } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, keymap, placeholder, type DecorationSet } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { markdown, markdownLanguage, markdownKeymap } from '@codemirror/lang-markdown'
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { renderMarkdown } from '~/lib/markdown'
import type { NotePeer } from '~/composables/useNoteCursors'

const props = defineProps<{ modelValue: string, peers: NotePeer[] }>()
const emit = defineEmits<{ 'update:modelValue': [v: string], caret: [start: number, end: number] }>()

const host = ref<HTMLDivElement | null>(null)
let view: EditorView | null = null
let applyingExternal = false

class BulletWidget extends WidgetType {
  override toDOM() { const s = document.createElement('span'); s.className = 'cm-bullet'; s.textContent = '•'; return s }
  override eq() { return true }
}
class CheckWidget extends WidgetType {
  constructor(readonly checked: boolean, readonly pos: number) { super() }
  override eq(o: CheckWidget) { return o.checked === this.checked && o.pos === this.pos }
  override toDOM(v: EditorView) {
    const b = document.createElement('input')
    b.type = 'checkbox'; b.checked = this.checked; b.className = 'cm-task'
    b.addEventListener('mousedown', (e) => {
      e.preventDefault()
      v.dispatch({ changes: { from: this.pos + 1, to: this.pos + 2, insert: this.checked ? ' ' : 'x' } })
    })
    return b
  }
  override ignoreEvent() { return true }
}
class TableWidget extends WidgetType {
  constructor(readonly src: string) { super() }
  override eq(o: TableWidget) { return o.src === this.src }
  override toDOM() {
    const d = document.createElement('div'); d.className = 'cm-table-w'
    const rows = this.src.split('\n').map((l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()))
    const align = (rows[1] ?? []).map((c) => (/^:-+:$/.test(c) ? 'center' : /-+:$/.test(c) ? 'right' : 'left'))
    const t = document.createElement('table')
    rows.forEach((cells, ri) => {
      if (ri === 1) return
      const tr = document.createElement('tr')
      cells.forEach((c, ci) => {
        const td = document.createElement(ri === 0 ? 'th' : 'td')
        td.innerHTML = renderMarkdown(c).replace(/^<p>|<\/p>\s*$/g, '')
        td.style.textAlign = align[ci] ?? 'left'
        tr.appendChild(td)
      })
      t.appendChild(tr)
    })
    d.appendChild(t)
    return d
  }
}
class RuleWidget extends WidgetType {
  override toDOM() { const h = document.createElement('hr'); h.className = 'cm-hr'; return h }
  override eq() { return true }
}
class PeerWidget extends WidgetType {
  constructor(readonly name: string, readonly color: string) { super() }
  override eq(o: PeerWidget) { return o.name === this.name && o.color === this.color }
  override toDOM() {
    const s = document.createElement('span'); s.className = 'cm-peer'; s.style.setProperty('--c', this.color)
    const b = document.createElement('b'); b.textContent = this.name; s.appendChild(b); return s
  }
  override ignoreEvent() { return true }
}

const hide = Decoration.replace({})
const dim = Decoration.mark({ class: 'cm-dim' })

function build(state: EditorState): DecorationSet {
  const out: Range<Decoration>[] = []
  const doc = state.doc
  const sel = state.selection.main
  const activeLines = new Set<number>()
  for (const r of state.selection.ranges) {
    for (let l = doc.lineAt(r.from).number; l <= doc.lineAt(r.to).number; l++) activeLines.add(l)
  }
  const lineActive = (pos: number) => activeLines.has(doc.lineAt(pos).number)
  const touches = (from: number, to: number) => sel.from <= to && sel.to >= from
  const lineDeco = (from: number, to: number, cls: string) => {
    for (let p = from; p <= to;) {
      const line = doc.lineAt(p)
      out.push(Decoration.line({ class: cls }).range(line.from))
      p = line.to + 1
    }
  }
  const marker = (from: number, to: number, active: boolean, extra = 0) => {
    const end = Math.min(doc.length, to + extra)
    if (end <= from) return
    out.push((active ? dim : hide).range(from, end))
  }
  const tree = ensureSyntaxTree(state, state.doc.length, 100) ?? syntaxTree(state)
  tree.iterate({
    enter(n) {
      const name = n.name
      let m: RegExpExecArray | null
      if ((m = /^ATXHeading([1-6])$/.exec(name))) {
        lineDeco(n.from, n.to, `cm-h cm-h${m[1]}`)
      } else if (name === 'HeaderMark') {
        const parent = n.node.parent
        if (parent && /^ATXHeading/.test(parent.name)) marker(n.from, n.to, lineActive(n.from), doc.sliceString(n.to, n.to + 1) === ' ' ? 1 : 0)
        else marker(n.from, n.to, true)
      } else if (name === 'StrongEmphasis') {
        out.push(Decoration.mark({ class: 'cm-strong' }).range(n.from, n.to))
      } else if (name === 'Emphasis') {
        out.push(Decoration.mark({ class: 'cm-em' }).range(n.from, n.to))
      } else if (name === 'Strikethrough') {
        out.push(Decoration.mark({ class: 'cm-strike' }).range(n.from, n.to))
      } else if (name === 'InlineCode') {
        out.push(Decoration.mark({ class: 'cm-icode' }).range(n.from, n.to))
      } else if (name === 'EmphasisMark' || name === 'StrikethroughMark') {
        const p = n.node.parent!
        marker(n.from, n.to, touches(p.from, p.to))
      } else if (name === 'CodeMark') {
        const p = n.node.parent!
        if (p.name === 'InlineCode') marker(n.from, n.to, touches(p.from, p.to))
        else out.push(dim.range(n.from, n.to))
      } else if (name === 'Link' || name === 'Image') {
        out.push(Decoration.mark({ class: 'cm-link' }).range(n.from, n.to))
      } else if (name === 'LinkMark' || name === 'URL' || name === 'LinkTitle') {
        const p = n.node.parent!
        if (p.name === 'Link' || p.name === 'Image') {
          const act = touches(p.from, p.to)
          // keep the label's own brackets visible-dimmed only when active; hide url part always off-caret
          if (name === 'LinkMark' || name === 'URL' || name === 'LinkTitle') marker(n.from, n.to, act)
        }
      } else if (name === 'Blockquote') {
        lineDeco(n.from, n.to, 'cm-quote')
      } else if (name === 'QuoteMark') {
        marker(n.from, n.to, lineActive(n.from), doc.sliceString(n.to, n.to + 1) === ' ' ? 1 : 0)
      } else if (name === 'ListMark') {
        const t = doc.sliceString(n.from, n.to)
        const line = doc.lineAt(n.from)
        const depth = Math.floor((n.from - line.from) / 2)
        out.push(Decoration.line({ class: 'cm-li', attributes: { style: `--d:${depth}` } }).range(line.from))
        const after = doc.sliceString(n.to, n.to + 5)
        const isTask = /^ \[[ xX]\]/.test(after)
        if (/^[-*+]$/.test(t) && !lineActive(n.from)) {
          out.push(Decoration.replace(isTask ? {} : { widget: new BulletWidget() }).range(n.from, Math.min(n.to + 1, doc.length)))
        } else if (/^[-*+]$/.test(t)) out.push(dim.range(n.from, n.to))
        else out.push(Decoration.mark({ class: 'cm-olnum' }).range(n.from, n.to))
      } else if (name === 'TaskMarker') {
        const checked = /x/i.test(doc.sliceString(n.from, n.to))
        if (lineActive(n.from)) out.push(dim.range(n.from, n.to))
        out.push(Decoration.widget({ widget: new CheckWidget(checked, n.from), side: -1 }).range(n.from))
        if (!lineActive(n.from)) out.push(hide.range(n.from, n.to))
        if (checked) { const le = doc.lineAt(n.from).to; if (le > n.to + 1) out.push(Decoration.mark({ class: 'cm-done' }).range(n.to + 1, le)) }
      } else if (name === 'FencedCode') {
        lineDeco(n.from, n.to, 'cm-codeblock')
        const first = doc.lineAt(n.from), last = doc.lineAt(n.to)
        out.push(Decoration.line({ class: 'cm-fence' }).range(first.from))
        if (last.number !== first.number) out.push(Decoration.line({ class: 'cm-fence' }).range(last.from))
      } else if (name === 'HorizontalRule') {
        if (!lineActive(n.from)) out.push(Decoration.replace({ widget: new RuleWidget() }).range(n.from, n.to))
      } else if (name === 'Table') {
        if (!touches(n.from, n.to)) {
          out.push(Decoration.replace({ widget: new TableWidget(doc.sliceString(n.from, n.to)), block: true }).range(n.from, n.to))
          return false
        }
        lineDeco(n.from, n.to, 'cm-table-raw')
      } else if (name === 'TableDelimiter') {
        out.push(dim.range(n.from, n.to))
      }
      return undefined
    },
  })
  return Decoration.set(out, true)
}

const decoField = StateField.define<DecorationSet>({
  create: (s) => build(s),
  update(v, tr) { return tr.docChanged || tr.selection || syntaxTree(tr.state) !== syntaxTree(tr.startState) ? build(tr.state) : v },
  provide: (f) => [EditorView.decorations.from(f), EditorView.atomicRanges.of((v) => v.state.field(f))],
})

const setPeers = StateEffect.define<NotePeer[]>()
const peerField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(v, tr) {
    for (const e of tr.effects) {
      if (e.is(setPeers)) {
        const len = tr.state.doc.length
        const items = e.value.filter((p) => p.caret != null).map((p) =>
          Decoration.widget({ widget: new PeerWidget(p.name, p.color), side: 1 }).range(Math.min(Math.max(0, p.caret as number), len)))
        return Decoration.set(items, true)
      }
    }
    return v.map(tr.changes)
  },
  provide: (f) => EditorView.decorations.from(f),
})

const theme = EditorView.theme({
  '&': { color: '#e4e4e7', backgroundColor: 'transparent', fontSize: '14px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'inherit', lineHeight: '1.65', padding: '12px 16px' },
  '.cm-content': { caretColor: '#fff', padding: '0' },
  '.cm-cursor': { borderLeftColor: '#fff' },
  '.cm-h': { fontWeight: '700', lineHeight: '1.3' },
  '.cm-h1': { fontSize: '1.7em', marginTop: '.4em' },
  '.cm-h2': { fontSize: '1.4em', marginTop: '.35em' },
  '.cm-h3': { fontSize: '1.2em' },
  '.cm-h4': { fontSize: '1.05em' },
  '.cm-h5, .cm-h6': { fontSize: '1em', opacity: '.85' },
  '.cm-strong': { fontWeight: '700' },
  '.cm-em': { fontStyle: 'italic' },
  '.cm-strike': { textDecoration: 'line-through', opacity: '.7' },
  '.cm-icode': { fontFamily: 'ui-monospace, monospace', fontSize: '.9em', background: 'rgba(255,255,255,.1)', borderRadius: '4px', padding: '0 3px' },
  '.cm-link': { color: '#7cb7ff', textDecoration: 'underline' },
  '.cm-dim': { opacity: '.4', fontWeight: '400' },
  '.cm-quote': { borderLeft: '3px solid rgba(255,255,255,.3)', paddingLeft: '10px', color: '#a1a1aa' },
  '.cm-li': { paddingLeft: 'calc(1.1em * (var(--d, 0) + 1))', textIndent: '-1.1em' },
  '.cm-bullet': { display: 'inline-block', width: '1.1em', textIndent: '0', color: '#a1a1aa' },
  '.cm-olnum': { color: '#a1a1aa' },
  '.cm-task': { margin: '0 .5em 0 0', verticalAlign: 'middle', accentColor: '#f97316' },
  '.cm-done': { textDecoration: 'line-through', opacity: '.65' },
  '.cm-codeblock': { fontFamily: 'ui-monospace, monospace', fontSize: '13px', background: 'rgba(255,255,255,.07)', padding: '0 10px' },
  '.cm-fence': { opacity: '.5' },
  '.cm-table-raw': { fontFamily: 'ui-monospace, monospace', fontSize: '13px' },
  '.cm-table-w table': { borderCollapse: 'collapse', margin: '6px 0' },
  '.cm-table-w th': { fontWeight: '700', background: 'rgba(255,255,255,.06)' },
  '.cm-table-w th, .cm-table-w td': { border: '1px solid rgba(255,255,255,.2)', padding: '3px 8px' },
  '.cm-hr': { border: '0', borderTop: '1px solid rgba(255,255,255,.25)', margin: '8px 0' },
  '.cm-peer': { position: 'relative', display: 'inline-block', width: '0', height: '1.2em', borderLeft: '2px solid var(--c)', marginLeft: '-1px', verticalAlign: 'text-bottom' },
  '.cm-peer b': { position: 'absolute', left: '0', top: '-1.1em', background: 'var(--c)', color: '#000', font: '600 9px/1 system-ui, sans-serif', padding: '2px 4px', borderRadius: '3px', whiteSpace: 'nowrap' },
}, { dark: true })

function create() {
  if (!host.value) return
  view = new EditorView({
    parent: host.value,
    state: EditorState.create({
      doc: props.modelValue,
      extensions: [
        history(),
        keymap.of([...markdownKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
        markdown({ base: markdownLanguage }),
        EditorView.lineWrapping,
        placeholder('Write markdown. It renders as you type.'),
        decoField, peerField, theme,
        EditorView.updateListener.of((u) => {
          if (u.docChanged && !applyingExternal) emit('update:modelValue', u.state.doc.toString())
          if ((u.selectionSet || u.docChanged) && !applyingExternal) {
            const s = u.state.selection.main
            emit('caret', s.from, s.to)
          }
        }),
      ],
    }),
  })
  
  view.dispatch({ effects: setPeers.of(props.peers) })
  view.focus()
  view.dispatch({ selection: { anchor: view.state.doc.length } })
}

watch(() => props.modelValue, (v) => {
  if (!view) return
  const cur = view.state.doc.toString()
  if (v === cur) return
  let a = 0
  while (a < cur.length && a < v.length && cur[a] === v[a]) a++
  let b = 0
  while (b < cur.length - a && b < v.length - a && cur[cur.length - 1 - b] === v[v.length - 1 - b]) b++
  applyingExternal = true
  view.dispatch({ changes: { from: a, to: cur.length - b, insert: v.slice(a, v.length - b) } })
  applyingExternal = false
})
watch(() => props.peers, (p) => { view?.dispatch({ effects: setPeers.of(p) }) }, { deep: true })
onMounted(create)
onBeforeUnmount(() => { view?.destroy(); view = null })
</script>
