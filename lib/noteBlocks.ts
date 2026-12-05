/**
 * lib/noteBlocks.ts
 * @why Splits note markdown into blocks (paragraph, list, heading, fenced code...)
 *  so the Live mode can show every block rendered except the one being edited.
 *  A block's range runs from its first character to the start of the next block, so
 *  it includes the blank lines that follow it. Fenced code never splits on blank lines.
 */
export interface NoteBlock {
  start: number
  end: number
  raw: string
}

export function parseBlocks(text: string): NoteBlock[] {
  if (!text) return []
  const blocks: NoteBlock[] = []
  let pos = 0
  let blockStart = 0
  let inFence = false
  let sawContent = false
  let inGap = false
  for (const line of text.split('\n')) {
    const lineEnd = pos + line.length + 1
    const blank = line.trim() === ''
    if (!inFence && blank) {
      if (sawContent) inGap = true
    } else {
      if (inGap) {
        blocks.push({ start: blockStart, end: pos, raw: text.slice(blockStart, pos) })
        blockStart = pos
        inGap = false
      }
      sawContent = true
      if (/^\s*(```|~~~)/.test(line)) inFence = !inFence
    }
    pos = lineEnd
  }
  blocks.push({ start: blockStart, end: text.length, raw: text.slice(blockStart) })
  return blocks
}

/** Index of the block that holds `offset` (the last one when past the end). */
export function blockIndexAt(blocks: NoteBlock[], offset: number): number {
  for (let i = 0; i < blocks.length; i++) if (offset < blocks[i]!.end) return i
  return Math.max(0, blocks.length - 1)
}
