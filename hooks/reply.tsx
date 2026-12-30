// How a reply of Claude is drawn: frame, headings, lists, tables, code cards, links.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'

import type { CodeEntry } from '../types'
import { counted } from './meter'
import { COPY_ICON, type Piece, pieces, units } from './offers'
import { type Block, type Inline, cellWidth, codeBlocks, gradient, hashOf, isCompact, parse, plainText, spans } from './parse'
import { currentLook } from './state'

// Each file names the state it uses: the engine reads the references in the file itself.
const codesAtom = atom({ plugin: 'cockpit', key: 'codes' } as const, [] as CodeEntry[])
const linksAtom = atom({ plugin: 'cockpit', key: 'links' } as const, 0)
const expandedAtom = atom({ plugin: 'cockpit', key: 'expanded' } as const, [] as string[])

const FOLD_AT = 30
const PREVIEW_LINES = 12
// Where a file path link opens: 'vscode' opens VS Code (in WSL, through its WSL remote);
// 'file' gives the terminal a file:// link.
const LINK_TARGET: 'vscode' | 'file' = 'vscode'

// Bar drawn before a heading, by level (index 0 is level 1).
export const HEADING_BARS = ['█ ', '▌ ', '▎ ', '▏ ', '▏ ', '▏ ']

const CALLOUTS = {
  note: { icon: 'i', label: 'Note' },
  tip: { icon: '✓', label: 'Tip' },
  important: { icon: '!', label: 'Important' },
  warning: { icon: '▲', label: 'Warning' },
  caution: { icon: '✖', label: 'Caution' },
} as const

export const lines = (n: number): string => counted(n, 'line')

// Joins a path onto a directory and folds "." and "..".
export const resolvePath = (cwd: string, path: string): string => {
  const parts = (path.startsWith('/') ? path : `${cwd}/${path}`).split('/')
  const out: string[] = []

  for (const p of parts) {
    if (p === '' || p === '.') {
      continue
    }

    if (p === '..') {
      out.pop()
    } else {
      out.push(p)
    }
  }

  return '/' + out.join('/')
}

// Adds the closed code blocks of the session's replies to the numbered list.
export async function collectCodes($: EngineInterface): Promise<void> {
  const messages = await $.session.messages()
  const found: CodeEntry[] = []

  for (const m of messages) {
    if (m.role !== 'assistant' || typeof m.text !== 'string') {
      continue
    }

    for (const b of codeBlocks(m.text)) {
      found.push({ hash: hashOf(b.source), language: b.language, source: b.source })
    }
  }

  await update($, codesAtom, list => {
    const seen = new Set(list.map(c => c.hash))
    const added = found.filter(c => !seen.has(c.hash) && (seen.add(c.hash), true))
    return added.length === 0 ? list : [...list, ...added].slice(-500)
  })
}

// Which paths exist. One that did not is asked again as a turn ends: a reply may name a
// file before it is made.
const existing = new Map<string, boolean>()
let cwdCache: string | undefined
let distroCache: string | null | undefined

export async function refreshLinks($: EngineInterface): Promise<void> {
  const missing = [...existing].filter(([, isThere]) => !isThere).map(([path]) => path).slice(-200)
  const found = await Promise.all(missing.map(path => $.fs.exists(path).catch(() => false)))
  missing.forEach((path, i) => { if (found[i]) existing.set(path, true) })
  if (found.includes(true)) await update($, linksAtom, n => n + 1)
}

// The link that opens a file; `at` is its line, as ":12".
export async function hrefOf($: EngineInterface, path: string, at = ''): Promise<string> {
  if (distroCache === undefined) {
    distroCache = (await $.env.get('WSL_DISTRO_NAME').catch(() => undefined)) ?? null
  }

  if (LINK_TARGET !== 'vscode') return `file://${path}`
  return distroCache ? `vscode://vscode-remote/wsl+${distroCache}${path}${at}` : `vscode://file${path}${at}`
}

async function linkTargets($: EngineInterface, nodes: Inline[]): Promise<Map<string, string>> {
  const paths: (Inline & { kind: 'path' })[] = []
  const walk = (list: Inline[]) => {
    for (const n of list) {
      if (n.kind === 'path') {
        paths.push(n)
      } else if ('children' in n) {
        walk(n.children)
      }
    }
  }
  walk(nodes)

  const hrefs = new Map<string, string>()

  if (paths.length === 0) {
    return hrefs
  }

  cwdCache ??= await $.session.cwd()

  for (const p of paths) {
    const abs = resolvePath(cwdCache, p.path)

    if (!existing.has(abs)) {
      existing.set(abs, await $.fs.exists(abs).catch(() => false))
    }

    if (!existing.get(abs)) {
      continue
    }

    const at = p.line === undefined ? '' : `:${p.line}`
    hrefs.set(p.text, await hrefOf($, abs, at))
  }

  return hrefs
}

// How many pieces of inline code the nodes hold, code paths too.
const codeCount = (nodes: Inline[]): number =>
  nodes.reduce((n, x) => n + (x.kind === 'code' || (x.kind === 'path' && x.isCode) ? 1 : 'children' in x ? codeCount(x.children) : 0), 0)

// The links whose URL their own text does not show, each URL once.
export const hiddenLinks = (nodes: Inline[]): { label: string; href: string }[] => {
  const found = new Map<string, string>()
  const walk = (list: Inline[]) => {
    for (const n of list) {
      if (n.kind === 'link') {
        const label = plainText(n.children)
        if (label !== '' && label !== n.href && !found.has(n.href)) found.set(n.href, label)
      } else if ('children' in n) {
        walk(n.children)
      }
    }
  }
  walk(nodes)
  return [...found].map(([href, label]) => ({ label, href }))
}

// Every piece of inline text a block list holds.
const inlineOf = (blocks: Block[]): Inline[] =>
  blocks.flatMap(b => {
    switch (b.kind) {
      case 'heading':
      case 'item':
      case 'para':
      case 'text':
        return spans(b.text)
      case 'quote':
      case 'callout':
        return b.lines.flatMap(spans)
      case 'table':
        return [b.header, ...b.rows].flat().flatMap(spans)
      default:
        return []
    }
  })

export function registerReply(on: On): void {
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.isSummary) {
      return next(e)
    }

    const { Box, Text, Link, Code, Button, Markdown } = $.ui.resolve(e)

    const look = await currentLook($)
    const codes = await read($, codesAtom)
    const expanded = await read($, expandedAtom)
    // Read to be drawn anew when a file named here has appeared.
    await read($, linksAtom)
    const columns = e.viewport?.columns ?? 100
    const isFullscreen = e.viewport?.isFullscreen === true

    const blocks = parse(e.props.text)
    const hrefs = await linkTargets($, inlineOf(blocks))

    // Without links, a link draws as its underlined text alone.
    const draw = (nodes: Inline[], hasLinks = true): (string | JSX.Element)[] =>
      nodes.map(n => {
        switch (n.kind) {
          case 'plain':
            return n.text
          case 'code':
            return look.chip ? (
              <Text color={look.code} backgroundColor={look.chip}>{` ${n.text} `}</Text>
            ) : (
              <Text color={look.code}>{n.text}</Text>
            )
          case 'path': {
            const shown = n.isCode ? draw([{ kind: 'code', text: n.text }]) : [n.text]
            const href = hasLinks ? hrefs.get(n.text) : undefined
            return href ? <Link href={href}>{shown}</Link> : <Text>{shown}</Text>
          }
          case 'bold':
            return (
              <Text color={look.bold} weight="bold">
                {draw(n.children, hasLinks)}
              </Text>
            )
          case 'italic':
            return <Text italic>{draw(n.children, hasLinks)}</Text>
          case 'strike':
            return <Text strikethrough>{draw(n.children, hasLinks)}</Text>
          case 'link':
            if (!hasLinks) {
              return <Text underline>{n.children.length > 0 ? draw(n.children, false) : n.href}</Text>
            }
            return n.children.length > 0 ? (
              <Link href={n.href}>{draw(n.children, hasLinks)}</Link>
            ) : (
              <Link href={n.href} />
            )
        }
      })

    type Base = { color?: string; weight?: 'bold'; underline?: boolean; italic?: boolean; dimColor?: boolean }

    // Numbers the copy icons of this message: the same words may be offered twice.
    let copies = 0
    const copyIcon = (text: string, bg?: string, lead = ' ') => (
      <Button
        key={`say:${copies++}:${hashOf(text)}`}
        plain
        onPress={async () => {
          const copied = await $.ui.copy({ text, surface: e.surface })
          $.ui.toast(copied.isCopied ? 'Copied' : `Could not copy: ${copied.reason}`)
        }}
      >
        <Text color={look.marker} backgroundColor={bg}>{lead + COPY_ICON}</Text>
      </Button>
    )

    // On a chip the icon goes inside, after the chip's own space; elsewhere it brings one.
    const isChip = ({ node }: Piece) => look.chip !== undefined && (node.kind === 'code' || (node.kind === 'path' && node.isCode))
    const pieceIcon = (p: Piece & { copy: string }, bg?: string) => (isChip(p) ? copyIcon(p.copy, look.chip, '') : copyIcon(p.copy, bg))
    const iconWidth = (p: Piece) => (p.copy === undefined ? 0 : COPY_ICON.length + (isChip(p) ? 0 : 1))
    const isOffer = (p: Piece): p is Piece & { copy: string } => p.copy !== undefined

    const drawPiece = ({ node, styles }: Piece, hasLinks = true) =>
      draw([styles.reduceRight<Inline>((child, kind) => ({ kind, children: [child] }), node)], hasLinks)

    const inline = (text: string, base?: Base) => {
      const styled = (children: (string | JSX.Element)[]) => (
        <Text
          color={base?.color}
          weight={base?.weight}
          underline={base?.underline}
          italic={base?.italic}
          dimColor={base?.dimColor}
        >
          {children}
        </Text>
      )
      const nodes = spans(text)
      const list = isFullscreen ? pieces(nodes) : []
      if (!list.some(p => p.copy !== undefined)) return styled(draw(nodes))

      // A Text holds no Button, so a line with something to copy is a row of words that wraps.
      return (
        <Box flexDirection="row" flexWrap="wrap">
          {units(list).map(unit => (
            <Box flexDirection="row">
              {unit.flatMap(p => [
                styled(drawPiece(p)),
                ...(isOffer(p) ? [<Box flexShrink={0}>{pieceIcon(p)}</Box>] : []),
              ])}
            </Box>
          ))}
        </Box>
      )
    }

    const heading = (b: Block & { kind: 'heading' }) => {
      const bar = HEADING_BARS[b.level - 1] ?? '▏ '

      if (b.level === 1 && look.headingGradient) {
        const chars = [...plainText(spans(b.text))]
        const colors = gradient(chars.length, look.headingGradient)
        return (
          <Box>
            <Text color={colors[0]} weight="bold">{bar}</Text>
            <Text weight="bold">
              {chars.map((ch, k) => (
                <Text color={colors[k]}>{ch}</Text>
              ))}
            </Text>
          </Box>
        )
      }

      return (
        <Box>
          <Text color={look.heading} weight="bold">{bar}</Text>
          {inline(b.text, { color: look.heading, weight: 'bold', underline: b.level === 1 })}
        </Box>
      )
    }

    const item = (b: Block & { kind: 'item' }) => {
      const marker =
        b.check === 'done' ? (
          <Text color={look.done} weight="bold">☑ </Text>
        ) : b.check === 'open' ? (
          <Text color={look.marker} weight="bold">☐ </Text>
        ) : (
          <Text color={look.marker} weight="bold">{b.marker} </Text>
        )

      return (
        <Box flexDirection="row" paddingLeft={b.indent}>
          <Box flexShrink={0}>{marker}</Box>
          <Box flexGrow={1} flexShrink={1}>
            {b.check === 'done' ? inline(b.text, { dimColor: true }) : inline(b.text)}
          </Box>
        </Box>
      )
    }

    const codeCard = (b: Block & { kind: 'code' }) => {
      const hash = hashOf(b.source)
      const n = codes.findIndex(c => c.hash === hash) + 1
      const all = b.source.split('\n')
      const isLong = b.isClosed && all.length > FOLD_AT
      const isOpen = expanded.includes(hash)
      const shown = isLong && !isOpen ? all.slice(0, PREVIEW_LINES).join('\n') : b.source
      const isDiff = (b.language === 'diff' || b.language === 'patch') && /^@@ /m.test(b.source)

      const copy = async () => {
        const copied = await $.ui.copy({ text: b.source, surface: e.surface })
        $.ui.toast(copied.isCopied ? `Copied: ${lines(all.length)}` : `Could not copy: ${copied.reason}`)
      }

      const toggle = () =>
        update($, expandedAtom, open => (open.includes(hash) ? open.filter(h => h !== hash) : [...open, hash]))

      return (
        <Box flexDirection="column" borderStyle="round" borderColor={look.frame} paddingX={1} marginLeft={b.indent}>
          <Box flexDirection="row">
            {n > 0 ? <Text color={look.marker} weight="bold">[{n}] </Text> : <Text> </Text>}
            <Text color={look.code} weight="bold">{b.language || 'code'}</Text>
            <Box flexGrow={1} />
            <Text dimColor>
              {lines(all.length)}
              {!isFullscreen && n > 0 ? ` · /cc ${n}` : ''}
            </Text>
            {isFullscreen && b.isClosed ? (
              // A click works where the terminal reports clicks: the fullscreen layout.
              <Button key={`copy:${hash}`} plain onPress={copy}>
                <Text color={look.marker}>{' ' + COPY_ICON}</Text>
              </Button>
            ) : null}
          </Box>
          {isDiff ? (
            <Code source={shown || ' '} format="diff" />
          ) : (
            <Code source={shown || ' '} language={b.language || undefined} startLine={all.length >= 4 ? 1 : undefined} />
          )}
          {isLong && isFullscreen ? (
            <Button key={`fold:${hash}`} plain onPress={toggle}>
              <Text dimColor>{isOpen ? '▴ fold' : `▾ show all ${lines(all.length)}`}</Text>
            </Button>
          ) : isLong ? (
            <Text dimColor>
              {isOpen
                ? `/cc open ${n} to fold`
                : `… ${lines(all.length - PREVIEW_LINES)} more${n > 0 ? ` · /cc open ${n} to show all` : ''}`}
            </Text>
          ) : null}
        </Box>
      )
    }

    const table = (b: Block & { kind: 'table' }) => {
      const grid = [b.header, ...b.rows].map(r => r.map(c => spans(c)))
      // A chip draws a space on each side of its code.
      const drawnWidth = (nodes: Inline[]) => cellWidth(plainText(nodes)) + (look.chip ? 2 * codeCount(nodes) : 0)
      const iconsWidth = (nodes: Inline[]) => pieces(nodes).reduce((n, p) => n + iconWidth(p), 0)
      const room = columns - (look.isFramed ? 4 : 4) - 2
      const widthWith = (icons: (nodes: Inline[]) => number) =>
        b.header.reduce((sum, _, c) => sum + 3 + Math.max(1, ...grid.map((r, k) => drawnWidth(r[c] ?? []) + (k === 0 ? 0 : icons(r[c] ?? [])))), 1)
      // The borders matter more than the icons: a table that fits only without them has none.
      const hasIcons = isFullscreen && widthWith(iconsWidth) <= room
      const offers = (nodes: Inline[]) => (hasIcons ? iconsWidth(nodes) : 0)
      const fullWidth = (nodes: Inline[], isHeader: boolean) => drawnWidth(nodes) + (isHeader ? 0 : offers(nodes))
      const widths = b.header.map((_, c) => Math.max(1, ...grid.map((r, k) => fullWidth(r[c] ?? [], k === 0))))
      const total = widths.reduce((s, w) => s + w + 3, 1)

      if (total > room) {
        // Too wide to draw with borders: the built-in renderer wraps it.
        const row = (r: string[]) => `| ${r.join(' | ')} |`
        const sep = `|${b.align.map(a => (a === 'center' ? ':---:' : a === 'right' ? '---:' : '---')).join('|')}|`
        return <Markdown text={[row(b.header), sep, ...b.rows.map(row)].join('\n')} />
      }

      const border = (l: string, m: string, r: string) => (
        <Text color={look.frame}>{l + widths.map(w => '─'.repeat(w + 2)).join(m) + r}</Text>
      )

      const cell = (nodes: Inline[], c: number, isHeader: boolean, bg?: string) => {
        const gap = (widths[c] ?? 0) - fullWidth(nodes, isHeader)
        const align = b.align[c] ?? 'left'
        const left = align === 'right' ? gap : align === 'center' ? Math.floor(gap / 2) : 0
        // No Link in a cell: where the terminal is not known to support hyperlinks, it
        // prints its URL after its text, past the measured width.
        const body = isHeader ? (
          <Text color={look.tableHeader} weight="bold">{draw(nodes, false)}</Text>
        ) : (
          <Text>{draw(nodes, false)}</Text>
        )
        if (!isHeader && offers(nodes) > 0) {
          return [
            <Text backgroundColor={bg}>{' ' + ' '.repeat(left)}</Text>,
            ...pieces(nodes).flatMap(p => [
              <Text backgroundColor={bg}>{drawPiece(p, false)}</Text>,
              ...(isOffer(p) ? [pieceIcon(p, bg)] : []),
            ]),
            <Text backgroundColor={bg}>{' '.repeat(gap - left) + ' '}</Text>,
            <Text color={look.frame}>│</Text>,
          ]
        }
        // The background stays inside the cell, between its borders.
        return [
          <Text backgroundColor={bg}>
            {' ' + ' '.repeat(left)}
            {body}
            {' '.repeat(gap - left) + ' '}
          </Text>,
          <Text color={look.frame}>│</Text>,
        ]
      }

      const row = (r: Inline[][], isHeader: boolean, bg?: string) => {
        const drawn = [<Text color={look.frame}>│</Text>, ...r.flatMap((nodes, c) => cell(nodes, c, isHeader, bg))]
        // Only a Box may hold the copy icons.
        return !isHeader && r.some(nodes => offers(nodes) > 0) ? <Box flexDirection="row">{drawn}</Box> : <Text>{drawn}</Text>
      }

      // Rows as wide as the table, not the frame: a row background ends at the last border.
      return (
        <Box flexDirection="column" alignItems="flex-start">
          {border('╭', '┬', '╮')}
          {row(grid[0] ?? [], true)}
          {border('├', '┼', '┤')}
          {grid.slice(1).map((r, k) => row(r, false, k % 2 === 1 ? look.zebra : undefined))}
          {border('╰', '┴', '╯')}
          {hiddenLinks(grid.flat(2)).map(({ label, href }) => (
            <Text dimColor>{label} <Link href={href} /></Text>
          ))}
        </Box>
      )
    }

    const callout = (b: Block & { kind: 'callout' }) => {
      const color = look.callout[b.type]
      const { icon, label } = CALLOUTS[b.type]
      return (
        <Box flexDirection="column" borderStyle="round" borderColor={color} paddingX={1}>
          <Text color={color} weight="bold">
            {icon} {label}
          </Text>
          {b.lines.map(l => (l.trim() === '' ? <Text> </Text> : inline(l)))}
        </Box>
      )
    }

    const quote = (b: Block & { kind: 'quote' }) => (
      <Box flexDirection="column">
        {b.lines.map(l => (
          <Box flexDirection="row">
            <Box flexShrink={0}>
              <Text color={look.frame}>▎ </Text>
            </Box>
            <Box flexGrow={1} flexShrink={1}>{inline(l, { italic: true })}</Box>
          </Box>
        ))}
      </Box>
    )

    const rows = blocks.map(b => {
      switch (b.kind) {
        case 'heading':
          return heading(b)
        case 'item':
          return item(b)
        case 'para':
          return <Box paddingLeft={b.indent}>{inline(b.text)}</Box>
        case 'code':
          return codeCard(b)
        case 'table':
          return table(b)
        case 'callout':
          return callout(b)
        case 'quote':
          return quote(b)
        case 'rule':
          return <Text color={look.frame}>{'─'.repeat(Math.max(10, Math.min(columns - 8, 80)))}</Text>
        case 'markdown':
          return <Markdown text={b.text} />
        case 'blank':
          return <Text> </Text>
        case 'text':
          return inline(b.text)
      }
    })

    // One frame per reply: only the block that opens it draws the border.
    // Later blocks (after tool calls) and short plain replies keep the same text column without one.
    const isFramed = look.isFramed && e.props.isFirstOfReply && !isCompact(blocks)

    return isFramed ? (
      <Box key="reply" flexDirection="column" borderStyle="round" borderColor={look.frame} paddingX={1}>
        {rows}
      </Box>
    ) : (
      <Box key="reply" flexDirection="column" paddingX={2}>
        {rows}
      </Box>
    )
  })
}
