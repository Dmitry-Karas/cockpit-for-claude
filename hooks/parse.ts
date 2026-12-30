// Turns a reply's markdown into blocks and inline spans the renderer draws.
// Pure functions only: no `$`, so the tests call them directly.

export type Align = 'left' | 'right' | 'center'
export type CalloutType = 'note' | 'tip' | 'important' | 'warning' | 'caution'

export type Block =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'item'; indent: number; marker: string; text: string; check?: 'open' | 'done' }
  | { kind: 'para'; indent: number; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'code'; indent: number; language: string; source: string; isClosed: boolean }
  | { kind: 'table'; header: string[]; align: Align[]; rows: string[][] }
  | { kind: 'quote'; lines: string[] }
  | { kind: 'callout'; type: CalloutType; lines: string[] }
  | { kind: 'rule' }
  | { kind: 'markdown'; text: string }
  | { kind: 'blank' }

// Columns a tab takes in list indentation.
const TAB_WIDTH = 4

const HEADING_RE = /^ {0,3}(#{1,6})\s+(.*?)(\s+#+\s*)?$/
const ITEM_RE = /^([ \t]*)([-*+]|\d{1,9}[.)])\s+(.*)$/
const CHECK_RE = /^\[([ xX])\]\s+(.*)$/
const FENCE_RE = /^([ \t]*)(`{3,}|~{3,})\s*([^\s`]*)/
const RULE_RE = /^\s*([-*_])(\s*\1){2,}\s*$/
const TABLE_SEP_RE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/
const CALLOUT_RE = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i

// Visual width of leading whitespace, a tab counting TAB_WIDTH columns.
const indentWidth = (ws: string): number =>
  [...ws].reduce((n, c) => n + (c === '\t' ? TAB_WIDTH : 1), 0)

const leading = (line: string): string => /^[ \t]*/.exec(line)?.[0] ?? ''

// A fence closes on a line of the same character, at least as long, and nothing else.
const closesFence = (line: string, fence: string): boolean => {
  const t = line.trim()
  const ch = fence[0] ?? '`'
  return t.length >= fence.length && [...t].every(c => c === ch)
}

// Removes up to `n` columns of leading whitespace.
const dedent = (line: string, n: number): string => {
  let i = 0
  let col = 0

  while (i < line.length && col < n && (line[i] === ' ' || line[i] === '\t')) {
    col += line[i] === '\t' ? TAB_WIDTH : 1
    i += 1
  }

  return line.slice(i)
}

// The cells of one table row: outer pipes dropped, `\|` kept as a pipe,
// a pipe inside `code` not splitting.
export const splitRow = (line: string): string[] => {
  let t = line.trim()

  if (t.startsWith('|')) {
    t = t.slice(1)
  }

  if (t.endsWith('|') && !t.endsWith('\\|')) {
    t = t.slice(0, -1)
  }

  const cells: string[] = []
  let cell = ''
  let inCode = false

  for (let i = 0; i < t.length; i += 1) {
    const c = t[i] ?? ''

    if (c === '\\' && t[i + 1] === '|') {
      cell += '|'
      i += 1
    } else if (c === '`') {
      inCode = !inCode
      cell += c
    } else if (c === '|' && !inCode) {
      cells.push(cell.trim())
      cell = ''
    } else {
      cell += c
    }
  }

  cells.push(cell.trim())
  return cells
}

const alignOf = (sep: string): Align => {
  const t = sep.trim()
  const left = t.startsWith(':')
  const right = t.endsWith(':')
  return left && right ? 'center' : right ? 'right' : 'left'
}

const NUMERIC_RE = /^[-+−]?[\d\s.,]*\d[\d\s.,]*\s?[%$€₴£]?$/

// Columns whose every body cell is a number are right-aligned unless the separator says otherwise.
const tableAlign = (sepCells: string[], rows: string[][], width: number): Align[] =>
  Array.from({ length: width }, (_, c) => {
    const sep = sepCells[c] ?? '---'
    const explicit = sep.trim().startsWith(':') || sep.trim().endsWith(':')

    if (explicit) {
      return alignOf(sep)
    }

    const body = rows.map(r => r[c] ?? '').filter(v => v !== '')
    return body.length > 0 && body.every(v => NUMERIC_RE.test(v)) ? 'right' : 'left'
  })

export const parse = (source: string): Block[] => {
  const blocks: Block[] = []
  const lines = source.split('\n')
  let i = 0

  // The list item the next lines may continue, and the column its text starts at.
  let openItem: { block: Block & { kind: 'item' | 'para' }; contentCol: number } | null = null
  let sawBlank = false

  while (i < lines.length) {
    const line = lines[i] ?? ''
    const fence = FENCE_RE.exec(line)

    if (fence) {
      const indent = indentWidth(fence[1] ?? '')
      const open = fence[2] ?? '```'
      const body: string[] = []
      let isClosed = false
      i += 1

      while (i < lines.length) {
        const next = lines[i] ?? ''
        i += 1

        if (closesFence(next, open)) {
          isClosed = true
          break
        }

        body.push(dedent(next, indent))
      }

      blocks.push({ kind: 'code', indent, language: (fence[3] ?? '').toLowerCase(), source: body.join('\n'), isClosed })
      openItem = null
      sawBlank = false
      continue
    }

    i += 1

    if (line.trim() === '') {
      blocks.push({ kind: 'blank' })
      sawBlank = true
      continue
    }

    const blankBefore = sawBlank
    sawBlank = false

    // A table needs its separator row; until it has one it is plain text.
    const sepLine = lines[i] ?? ''

    if (line.includes('|') && sepLine.includes('|') && sepLine.includes('-') && TABLE_SEP_RE.test(sepLine)) {
      const header = splitRow(line)
      const sepCells = splitRow(lines[i] ?? '')
      const rows: string[][] = []
      i += 1

      while (i < lines.length && (lines[i] ?? '').includes('|') && (lines[i] ?? '').trim() !== '') {
        rows.push(splitRow(lines[i] ?? ''))
        i += 1
      }

      const width = Math.max(header.length, ...rows.map(r => r.length))
      const pad = (r: string[]) => Array.from({ length: width }, (_, c) => r[c] ?? '')
      blocks.push({ kind: 'table', header: pad(header), align: tableAlign(sepCells, rows, width), rows: rows.map(pad) })
      openItem = null
      continue
    }

    if (line.trimStart().startsWith('>')) {
      const quoted = [line]

      while (i < lines.length && (lines[i] ?? '').trimStart().startsWith('>')) {
        quoted.push(lines[i] ?? '')
        i += 1
      }

      const body = quoted.map(q => q.trimStart().replace(/^>\s?/, ''))
      const callout = CALLOUT_RE.exec((body[0] ?? '').trim())

      if (callout) {
        blocks.push({ kind: 'callout', type: (callout[1] ?? 'note').toLowerCase() as CalloutType, lines: body.slice(1) })
      } else {
        blocks.push({ kind: 'quote', lines: body })
      }

      openItem = null
      continue
    }

    if (RULE_RE.test(line)) {
      blocks.push({ kind: 'rule' })
      openItem = null
      continue
    }

    // Leftover pipe rows (a table still streaming its separator) go to the built-in renderer.
    if (line.trimStart().startsWith('|')) {
      const prev = blocks[blocks.length - 1]

      if (prev && prev.kind === 'markdown') {
        prev.text += '\n' + line
      } else {
        blocks.push({ kind: 'markdown', text: line })
      }

      openItem = null
      continue
    }

    const heading = HEADING_RE.exec(line)

    if (heading) {
      blocks.push({ kind: 'heading', level: (heading[1] ?? '#').length, text: heading[2] ?? '' })
      openItem = null
      continue
    }

    const item = ITEM_RE.exec(line)

    if (item) {
      const indent = indentWidth(item[1] ?? '')
      const raw = item[2] ?? ''
      const marker = /^\d/.test(raw) ? raw : '•'
      let text = item[3] ?? ''
      const check = CHECK_RE.exec(text)
      const block: Block & { kind: 'item' } = { kind: 'item', indent, marker, text }

      if (check) {
        block.check = check[1] === ' ' ? 'open' : 'done'
        text = check[2] ?? ''
        block.text = text
      }

      blocks.push(block)
      openItem = { block, contentCol: indent + raw.length + 1 }
      continue
    }

    const ws = indentWidth(leading(line))

    if (openItem && !blankBefore) {
      // A line right under an item, indented or not, continues its text.
      openItem.block.text += ' ' + line.trim()
      continue
    }

    if (openItem && blankBefore && ws >= openItem.contentCol) {
      // An indented paragraph after a blank line still belongs to the item.
      const block: Block & { kind: 'para' } = { kind: 'para', indent: openItem.contentCol, text: line.trim() }
      blocks.push(block)
      openItem = { block, contentCol: openItem.contentCol }
      continue
    }

    blocks.push({ kind: 'text', text: line })
    openItem = null
  }

  alignMarkers(blocks)

  // Drop blank lines at both ends and collapse repeated ones.
  const kept = blocks.filter((b, n, all) => b.kind !== 'blank' || all[n - 1]?.kind !== 'blank')

  while (kept[0]?.kind === 'blank') {
    kept.shift()
  }

  while (kept[kept.length - 1]?.kind === 'blank') {
    kept.pop()
  }

  return kept
}

// Pads numbered markers of one list level to the same width ("9." -> " 9."),
// so the text of every item starts in the same column.
const alignMarkers = (blocks: Block[]): void => {
  let groups = new Map<number, (Block & { kind: 'item' })[]>()

  const flush = () => {
    for (const items of groups.values()) {
      const width = Math.max(...items.map(b => b.marker.length))

      for (const b of items) {
        b.marker = b.marker.padStart(width)
      }
    }

    groups = new Map()
  }

  for (const b of blocks) {
    if (b.kind === 'item') {
      if (b.marker === '•') {
        continue
      }

      const list = groups.get(b.indent) ?? []
      list.push(b)
      groups.set(b.indent, list)
    } else if (b.kind !== 'blank' && b.kind !== 'para' && b.kind !== 'code') {
      flush()
    }
  }

  flush()
}

// The closed code blocks of a text, in order: what `/cc N` numbers.
export const codeBlocks = (text: string): { language: string; source: string }[] =>
  parse(text).flatMap(b => (b.kind === 'code' && b.isClosed ? [{ language: b.language, source: b.source }] : []))

// A short stable id of a code block's contents (FNV-1a, 32 bit).
export const hashOf = (text: string): string => {
  let h = 0x811c9dc5

  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }

  return (h >>> 0).toString(36)
}

export type Inline =
  | { kind: 'plain'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'path'; text: string; path: string; line?: number; isCode: boolean }
  | { kind: 'bold' | 'italic' | 'strike'; children: Inline[] }
  | { kind: 'link'; href: string; children: Inline[] }

const PUNCT = /[!-/:-@[-`{-~]/
const WORD = /[\p{L}\p{N}]/u
const URL_RE = /^https?:\/\/[^\s<>]+/
// A file path with at least one slash and an extension, optionally :line or :line:col; on
// Windows with a drive and backslashes.
const PATH_RE = /^(?:(?:\/|\.{1,2}\/)?(?:[\w.@-]+\/)+|[A-Za-z]:[\\/](?:[\w.@-]+[\\/])*)[\w.@-]*\.[A-Za-z0-9]{1,10}(?::(\d+)(?::\d+)?)?/
const PATH_FULL_RE = new RegExp(PATH_RE.source + '$')
// In code a path may have spaces after its drive, and backslashes with no drive before them.
const WINDOWS_PATH_RE = /^(?:[A-Za-z]:\\(?:[\w.@ -]+\\)*|(?:[\w.@-]+\\)+)[\w.@ -]*\.[A-Za-z0-9]{1,10}(?::\d+){0,2}$/

// Splits "src/a.ts:12:3" into its path and line.
const pathParts = (text: string): { path: string; line?: number } => {
  const m = /^(.*?)(?::(\d+)(?::\d+)?)?$/.exec(text)
  const line = m?.[2] ? Number(m[2]) : undefined
  return line === undefined ? { path: m?.[1] ?? text } : { path: m?.[1] ?? text, line }
}

// Trailing punctuation after a bare URL belongs to the sentence, not the URL.
const trimUrl = (url: string): string => {
  let u = url

  while (/[.,;:!?'")\]]$/.test(u)) {
    const last = u[u.length - 1]

    if (last === ')' && (u.match(/\(/g)?.length ?? 0) >= (u.match(/\)/g)?.length ?? 0)) {
      break
    }

    u = u.slice(0, -1)
  }

  return u
}

// Index of the closing delimiter for one opened at `from`, or -1.
// Skips escapes and code spans; for a single `*` or `_` skips doubled ones.
const findClose = (text: string, from: number, delim: string): number => {
  let j = from

  while (j < text.length) {
    const c = text[j]

    if (c === '\\') {
      j += 2
      continue
    }

    if (c === '`') {
      const run = /^`+/.exec(text.slice(j))?.[0] ?? '`'
      const end = text.indexOf(run, j + run.length)
      j = end === -1 ? j + run.length : end + run.length
      continue
    }

    if (text.startsWith(delim, j)) {
      const single = delim.length === 1
      const doubled = single && text[j + 1] === delim

      if (doubled) {
        j += 2
        continue
      }

      const before = text[j - 1] ?? ''
      const after = text[j + delim.length] ?? ''
      const flanking = before !== '' && !/\s/.test(before)
      const intraword = delim[0] === '_' && WORD.test(after)

      if (flanking && !intraword && j > from) {
        return j
      }
    }

    j += 1
  }

  return -1
}

export const spans = (text: string): Inline[] => {
  const out: Inline[] = []
  let plain = ''
  let i = 0

  const flush = () => {
    if (plain) {
      out.push({ kind: 'plain', text: plain })
      plain = ''
    }
  }

  const push = (node: Inline, next: number) => {
    flush()
    out.push(node)
    i = next
  }

  while (i < text.length) {
    const c = text[i] ?? ''
    const rest = text.slice(i)
    const prev = text[i - 1] ?? ''

    // \* and friends: the character itself.
    if (c === '\\' && PUNCT.test(text[i + 1] ?? '')) {
      plain += text[i + 1]
      i += 2
      continue
    }

    // `code`, or ``code with ` inside``: nothing inside is styled.
    if (c === '`') {
      const run = /^`+/.exec(rest)?.[0] ?? '`'
      const end = text.indexOf(run, i + run.length)

      if (end !== -1 && text[end + run.length] !== '`') {
        let body = text.slice(i + run.length, end)

        if (body.length > 2 && body.startsWith(' ') && body.endsWith(' ')) {
          body = body.slice(1, -1)
        }

        const node: Inline = PATH_FULL_RE.test(body) || WINDOWS_PATH_RE.test(body)
          ? { kind: 'path', text: body, isCode: true, ...pathParts(body) }
          : { kind: 'code', text: body }
        push(node, end + run.length)
        continue
      }

      plain += run
      i += run.length
      continue
    }

    // [label](url) and ![alt](url).
    const link = /^!?\[([^\]]*)\]\(\s*<?([^\s)>]+)>?(?:\s+"[^"]*")?\s*\)/.exec(rest)

    if (link) {
      const label = link[1] ?? ''
      const href = link[2] ?? ''
      push({ kind: 'link', href, children: label ? spans(label) : [] }, i + link[0].length)
      continue
    }

    // <https://...>
    const auto = /^<(https?:\/\/[^\s>]+)>/.exec(rest)

    if (auto) {
      push({ kind: 'link', href: auto[1] ?? '', children: [] }, i + auto[0].length)
      continue
    }

    const startsWord = !WORD.test(prev) && prev !== '/' && prev !== '.'

    // A bare URL, not inside a word.
    const bare = startsWord ? URL_RE.exec(rest) : null

    if (bare) {
      const href = trimUrl(bare[0])
      push({ kind: 'link', href, children: [] }, i + href.length)
      continue
    }

    // A bare file path, as src/app.ts:42.
    const path = startsWord && !rest.startsWith('//') ? PATH_RE.exec(rest) : null

    if (path) {
      const found = path[0].replace(/[.:]$/, '')
      push({ kind: 'path', text: found, isCode: false, ...pathParts(found) }, i + found.length)
      continue
    }

    const delim = rest.startsWith('**')
      ? '**'
      : rest.startsWith('__')
        ? '__'
        : rest.startsWith('~~')
          ? '~~'
          : c === '*' || c === '_'
            ? c
            : ''

    const opensOk =
      delim !== '' &&
      !/\s/.test(text[i + delim.length] ?? ' ') &&
      // snake_case and 2*3*4 stay as written.
      !(delim[0] === '_' && WORD.test(prev)) &&
      !(delim === '*' && WORD.test(prev) && WORD.test(text[i + 1] ?? ''))

    if (opensOk) {
      const end = findClose(text, i + delim.length, delim)

      if (end !== -1) {
        const kind = delim === '~~' ? 'strike' : delim.length === 2 ? 'bold' : 'italic'
        push({ kind, children: spans(text.slice(i + delim.length, end)) }, end + delim.length)
        continue
      }
    }

    plain += delim || c
    i += delim.length || 1
  }

  flush()
  return out
}

// The text the spans show, without markup: what a table cell's width is measured on.
export const plainText = (nodes: Inline[]): string =>
  nodes
    .map(n =>
      n.kind === 'plain' || n.kind === 'code' || n.kind === 'path'
        ? n.text
        : n.kind === 'link' && n.children.length === 0
          ? n.href
          : 'children' in n
            ? plainText(n.children)
            : '',
    )
    .join('')

// Terminal cells a string takes: wide East Asian letters and emoji take two, combining marks none.
export const cellWidth = (text: string): number => {
  let w = 0

  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0

    if (/\p{Mn}|\p{Me}|‍|️/u.test(ch)) {
      continue
    }

    const wide =
      (cp >= 0x1100 && cp <= 0x115f) ||
      (cp >= 0x2e80 && cp <= 0xa4cf) ||
      (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xfe30 && cp <= 0xfe4f) ||
      (cp >= 0xff00 && cp <= 0xff60) ||
      (cp >= 0xffe0 && cp <= 0xffe6) ||
      (cp >= 0x1f300 && cp <= 0x1faff) ||
      (cp >= 0x20000 && cp <= 0x3fffd)

    w += wide ? 2 : 1
  }

  return w
}

// Colors spread evenly between stops, one per character: `#rrggbb` strings.
export const gradient = (count: number, stops: readonly string[]): string[] => {
  const rgb = stops.map(s => [1, 3, 5].map(k => parseInt(s.slice(k, k + 2), 16)))

  if (count <= 0 || rgb.length === 0) {
    return []
  }

  return Array.from({ length: count }, (_, n) => {
    const t = count === 1 ? 0 : n / (count - 1)
    const pos = t * (rgb.length - 1)
    const k = Math.min(Math.floor(pos), rgb.length - 2)
    const f = rgb.length === 1 ? 0 : pos - k
    const a = rgb[Math.max(k, 0)] ?? [0, 0, 0]
    const b = rgb[Math.min(k + 1, rgb.length - 1)] ?? a
    return '#' + a.map((v, j) => Math.round(v + ((b[j] ?? v) - v) * f).toString(16).padStart(2, '0')).join('')
  })
}

// A reply short and plain enough to draw without a frame.
export const isCompact = (blocks: Block[]): boolean =>
  blocks.length > 0 &&
  blocks.length <= 2 &&
  blocks.every(b => b.kind === 'text') &&
  blocks.reduce((n, b) => n + (b.kind === 'text' ? b.text.length : 0), 0) <= 160
