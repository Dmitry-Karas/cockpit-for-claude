import { expect, mock, test } from 'claude-code/testing'

import {
  type Block,
  type Inline,
  cellWidth,
  codeBlocks,
  gradient,
  hashOf,
  isCompact,
  parse,
  spans,
  splitRow,
} from './parse'
import { withoutMeters } from './register'
import { resolvePath } from './paths'
import { lines } from './reply'
import { MAIN_STYLES, STYLE_NAMES, lookOf, schemeOf } from './styles'
import { besideOf, listedOf, nextOf } from './window'

const kinds = (blocks: Block[]) => blocks.map(b => b.kind)

// Inline nodes as a short string: plain text as is, styles as tags.
const show = (nodes: Inline[]): string =>
  nodes
    .map(n => {
      switch (n.kind) {
        case 'plain':
          return n.text
        case 'code':
          return `<code>${n.text}</code>`
        case 'path':
          return `<path ${n.path}${n.line === undefined ? '' : ':' + n.line}${n.isCode ? ' code' : ''}>`
        case 'link':
          return `<link ${n.href}>${show(n.children)}</link>`
        default:
          return `<${n.kind}>${show(n.children)}</${n.kind}>`
      }
    })
    .join('')

const BASE = { component: 'AssistantMessage', plugin: 'cockpit', surface: 'terminal' } as const

// --- blocks ---

test('parse sorts lines into blocks', () => {
  const blocks = parse('## Title\n\n- one **bold**\n2. two\n\n```js\nx\n```\nsee [a](https://a.b)')
  expect(kinds(blocks)).toEqual(['heading', 'blank', 'item', 'item', 'blank', 'code', 'text'])
})

test('headings keep their level', () => {
  expect(parse('# One\n### Three\n###### Six #')).toEqual([
    { kind: 'heading', level: 1, text: 'One' },
    { kind: 'heading', level: 3, text: 'Three' },
    { kind: 'heading', level: 6, text: 'Six' },
  ])
})

test('blank lines collapse and are trimmed at both ends', () => {
  expect(kinds(parse('\n\na\n\n\n\nb\n\n'))).toEqual(['text', 'blank', 'text'])
})

test('a code block keeps its language and source', () => {
  expect(parse('```TS\nconst a = 1\n```')).toEqual([
    { kind: 'code', indent: 0, language: 'ts', source: 'const a = 1', isClosed: true },
  ])
})

test('a longer fence is not closed by a shorter one inside it', () => {
  const blocks = parse('````md\n```js\nx\n```\n````\nafter')
  expect(kinds(blocks)).toEqual(['code', 'text'])
  expect(blocks[0]).toMatchObject({ source: '```js\nx\n```', isClosed: true })
})

test('a tilde fence is not closed by backticks', () => {
  expect(kinds(parse('~~~\n```\n~~~\nafter'))).toEqual(['code', 'text'])
})

test('an unclosed fence while streaming takes the rest', () => {
  const blocks = parse('a\n```\n# not a heading')
  expect(kinds(blocks)).toEqual(['text', 'code'])
  expect(blocks[1]).toMatchObject({ isClosed: false, source: '# not a heading' })
})

test('a fence inside a list item is dedented', () => {
  const blocks = parse('1. step\n   ```sh\n   ls -la\n   ```')
  expect(blocks[1]).toMatchObject({ kind: 'code', indent: 3, source: 'ls -la' })
})

test('a table reads its cells and alignment', () => {
  const blocks = parse('| Name | Price | Note |\n|:---|---|:---:|\n| a | 10 | `x|y` |\n| b | 2,5 | \\| |')
  expect(blocks).toEqual([
    {
      kind: 'table',
      header: ['Name', 'Price', 'Note'],
      align: ['left', 'right', 'center'],
      rows: [
        ['a', '10', '`x|y`'],
        ['b', '2,5', '|'],
      ],
    },
  ])
})

test('a pipe row without its separator yet goes to the built-in renderer', () => {
  expect(kinds(parse('| a | b |'))).toEqual(['markdown'])
})

test('a text line with a pipe before a rule is no table', () => {
  expect(kinds(parse('a | b\n---'))).toEqual(['text', 'rule'])
})

test('quotes and callouts', () => {
  const blocks = parse('> just a quote\n> two\n\n> [!WARNING]\n> Careful **now**')
  expect(blocks).toEqual([
    { kind: 'quote', lines: ['just a quote', 'two'] },
    { kind: 'blank' },
    { kind: 'callout', type: 'warning', lines: ['Careful **now**'] },
  ])
})

test('checklist items', () => {
  const blocks = parse('- [ ] todo\n- [x] done\n- plain')
  expect(blocks).toEqual([
    { kind: 'item', indent: 0, marker: '•', text: 'todo', check: 'open' },
    { kind: 'item', indent: 0, marker: '•', text: 'done', check: 'done' },
    { kind: 'item', indent: 0, marker: '•', text: 'plain' },
  ])
})

test('a line right under an item continues its text', () => {
  expect(parse('- first part\n  second part\nlazy part')).toEqual([
    { kind: 'item', indent: 0, marker: '•', text: 'first part second part lazy part' },
  ])
})

test('an indented paragraph after a blank line stays under the item', () => {
  const blocks = parse('1. item\n\n   more text\n\nplain')
  expect(kinds(blocks)).toEqual(['item', 'blank', 'para', 'blank', 'text'])
  expect(blocks[2]).toEqual({ kind: 'para', indent: 3, text: 'more text' })
})

test('tabs indent nested items by four columns', () => {
  expect(parse('- a\n\t- b')[1]).toMatchObject({ kind: 'item', indent: 4 })
})

test('numbered markers of one list share a width, across code blocks in it', () => {
  const text = Array.from({ length: 10 }, (_, n) => `${n + 1}. x`).join('\n')
  const markers = parse(text).map(b => (b.kind === 'item' ? b.marker : ''))
  expect(markers[0]).toBe(' 1.')
  expect(markers[9]).toBe('10.')

  const withCode = parse('9. a\n   ```\n   x\n   ```\n10. b')
  expect(withCode[0]).toMatchObject({ marker: ' 9.' })
})

test('separate lists are aligned separately', () => {
  const blocks = parse('9. a\n10. b\n\ntext\n\n1. c')
  expect(blocks[blocks.length - 1]).toMatchObject({ marker: '1.' })
})

test('codeBlocks lists only closed blocks', () => {
  expect(codeBlocks('```js\na\n```\ntext\n```py\nb')).toEqual([{ language: 'js', source: 'a' }])
})

test('hashOf is stable and tells contents apart', () => {
  expect(hashOf('abc')).toBe(hashOf('abc'))
  expect(hashOf('abc')).not.toBe(hashOf('abd'))
})

test('splitRow keeps pipes in code and escapes', () => {
  expect(splitRow('| `a|b` | c \\| d |')).toEqual(['`a|b`', 'c | d'])
})

test('isCompact: only short plain replies', () => {
  expect(isCompact(parse('Done.'))).toBe(true)
  expect(isCompact(parse('- item'))).toBe(false)
  expect(isCompact(parse('x'.repeat(200)))).toBe(false)
})

// --- inline ---

test('bold, italic, strike and code', () => {
  expect(show(spans('a **b** *c* _d_ ~~e~~ `f`'))).toBe(
    'a <bold>b</bold> <italic>c</italic> <italic>d</italic> <strike>e</strike> <code>f</code>',
  )
})

test('code inside bold is styled, not shown with backticks', () => {
  expect(show(spans('**see `x` here**'))).toBe('<bold>see <code>x</code> here</bold>')
})

test('italic inside bold and bold inside italic', () => {
  expect(show(spans('**a *b* c**'))).toBe('<bold>a <italic>b</italic> c</bold>')
  expect(show(spans('*a **b** c*'))).toBe('<italic>a <bold>b</bold> c</italic>')
})

test('code keeps its contents literal', () => {
  expect(show(spans('`**not bold**`'))).toBe('<code>**not bold**</code>')
  expect(show(spans('`` a ` b ``'))).toBe('<code>a ` b</code>')
})

test('escapes print the character itself', () => {
  expect(show(spans('\\*not italic\\* and \\`tick'))).toBe('*not italic* and `tick')
})

test('snake_case, 2*3*4 and lone stars stay as written', () => {
  expect(show(spans('my_var_name'))).toBe('my_var_name')
  expect(show(spans('2*3*4'))).toBe('2*3*4')
  expect(show(spans('a * b * c'))).toBe('a * b * c')
  expect(show(spans('**unclosed'))).toBe('**unclosed')
})

test('links, autolinks and bare URLs', () => {
  expect(show(spans('see [the **docs**](https://a.b/c)'))).toBe('see <link https://a.b/c>the <bold>docs</bold></link>')
  expect(show(spans('<https://a.b>'))).toBe('<link https://a.b></link>')
  expect(show(spans('go to https://a.b/c.'))).toBe('go to <link https://a.b/c></link>.')
  expect(show(spans('(https://en.wikipedia.org/wiki/A_(b))'))).toBe('(<link https://en.wikipedia.org/wiki/A_(b)></link>)')
})

test('file paths, bare and in code, with a line', () => {
  expect(show(spans('see src/app.ts:42.'))).toBe('see <path src/app.ts:42>.')
  expect(show(spans('open `hooks/register.tsx`'))).toBe('open <path hooks/register.tsx code>')
  expect(show(spans('/home/u/a.md and ./b.json'))).toBe('<path /home/u/a.md> and <path ./b.json>')
})

test('words with slashes but no extension are no paths', () => {
  expect(show(spans('and/or, 1/2, `a/b`'))).toBe('and/or, 1/2, <code>a/b</code>')
})

// --- helpers ---

test('cellWidth counts wide letters and emoji as two', () => {
  expect(cellWidth('abc')).toBe(3)
  expect(cellWidth('café')).toBe(4)
  expect(cellWidth('漢字')).toBe(4)
  expect(cellWidth('🚀')).toBe(2)
})

test('gradient spreads colors from stop to stop', () => {
  expect(gradient(3, ['#000000', '#ffffff'])).toEqual(['#000000', '#808080', '#ffffff'])
  expect(gradient(1, ['#123456', '#ffffff'])).toEqual(['#123456'])
})

test('lines counts in English', () => {
  expect([1, 2, 21].map(lines)).toEqual(['1 line', '2 lines', '21 lines'])
})

test('resolvePath joins and folds dots', () => {
  expect(resolvePath('/home/u/p', 'src/../a.ts')).toBe('/home/u/p/a.ts')
  expect(resolvePath('/home/u/p', '/etc/x.conf')).toBe('/etc/x.conf')
})

test('looks: light themes and mono', () => {
  expect(schemeOf('light-daltonized')).toBe('light')
  expect(schemeOf('dark')).toBe('dark')
  expect(lookOf('mono', 'dark').bold).toBeUndefined()
  expect(lookOf('minimal', 'dark').isFramed).toBe(false)
  expect(lookOf('vivid', 'light').chip).not.toBe(lookOf('vivid', 'dark').chip)
})

// --- drawing ---

test('the first block of a reply draws in a frame', async $ => {
  const ui = await $.ui.mount({ ...BASE, props: { text: '## Hi\n- item', isFirstOfReply: true } })
  expect((await ui.find({ key: 'reply' }))?.props.borderStyle).toBe('round')
  await ui.unmount()
})

test('a later block of the same reply has no frame', async $ => {
  const ui = await $.ui.mount({ ...BASE, props: { text: '## after a tool call', isFirstOfReply: false } })
  const root = await ui.find({ key: 'reply' })
  expect(root).toBeDefined()
  expect(root?.props.borderStyle).toBeUndefined()
  await ui.unmount()
})

test('a short plain reply has no frame', async $ => {
  const ui = await $.ui.mount({ ...BASE, props: { text: 'Done.', isFirstOfReply: true } })
  expect((await ui.find({ key: 'reply' }))?.props.borderStyle).toBeUndefined()
  await ui.unmount()
})

test('a link draws as a Link element', async $ => {
  const ui = await $.ui.mount({ ...BASE, props: { text: '- see [docs](https://a.b)', isFirstOfReply: true } })
  const link = await ui.find({ type: 'Link' })
  expect(link?.props.href).toBe('https://a.b')
  // The kit's `text` of a Link holds its href and its label.
  expect(link?.text).toContain('docs')
  await ui.unmount()
})

test('a code block draws as a card with Code inside', async $ => {
  const ui = await $.ui.mount({ ...BASE, props: { text: '## Code\n```ts\nconst a = 1\n```', isFirstOfReply: true } })
  const code = await ui.find({ type: 'Code' })
  expect(code?.props.source).toBe('const a = 1')
  expect(code?.props.language).toBe('ts')
  expect(await ui.find({ type: 'Text', text: 'ts' })).toBeDefined()
  await ui.unmount()
})

test('a long code block is folded with a hint', async $ => {
  const source = Array.from({ length: 40 }, (_, n) => `line ${n}`).join('\n')
  const ui = await $.ui.mount({ ...BASE, props: { text: '```\n' + source + '\n```', isFirstOfReply: true } })
  const code = await ui.find({ type: 'Code' })
  expect(String(code?.props.source).split('\n')).toHaveLength(12)
  expect(await ui.find({ type: 'Text', text: /28 lines more/ })).toBeDefined()
  await ui.unmount()
})

test('a code card has a copy button in fullscreen only', async ($, on) => {
  const text = '```ts\nconst a = 1\n```'
  const copied: string[] = []
  on('ui.copy', async (_$, e) => {
    copied.push(e.text)
    return { value: { isCopied: true as const } }
  })

  const full = await $.ui.mount({ ...BASE, viewport: { columns: 100, rows: 40, isFullscreen: true }, props: { text, isFirstOfReply: true } })
  const button = (await full.findAll({ type: 'Button' })).find(b => b.key?.startsWith('copy:'))
  expect(button).toBeDefined()
  await full.press({ key: button?.key ?? '' })
  expect(copied).toEqual(['const a = 1'])
  await full.unmount()

  const main = await $.ui.mount({ ...BASE, viewport: { columns: 100, rows: 40, isFullscreen: false }, props: { text, isFirstOfReply: true } })
  expect((await main.findAll({ type: 'Button' })).filter(b => b.key?.startsWith('copy:'))).toHaveLength(0)
  await main.unmount()
})

test('a code block still streaming has no copy button', async $ => {
  const ui = await $.ui.mount({
    ...BASE,
    viewport: { columns: 100, rows: 40, isFullscreen: true },
    props: { text: '```ts\nconst a', isFirstOfReply: true },
  })
  expect((await ui.findAll({ type: 'Button' })).filter(b => b.key?.startsWith('copy:'))).toHaveLength(0)
  await ui.unmount()
})

test('a diff block draws in diff format', async $ => {
  const ui = await $.ui.mount({
    ...BASE,
    props: { text: '```diff\n@@ -1,1 +1,1 @@\n-a\n+b\n```', isFirstOfReply: true },
  })
  expect((await ui.find({ type: 'Code' }))?.props.format).toBe('diff')
  await ui.unmount()
})

test('a table draws with box borders', async $ => {
  const ui = await $.ui.mount({
    ...BASE,
    viewport: { columns: 100, rows: 40 },
    props: { text: '| a | b |\n|---|---|\n| 1 | 2 |', isFirstOfReply: true },
  })
  expect(await ui.find({ type: 'Text', text: /╭───┬───╮/ })).toBeDefined()
  await ui.unmount()
})

test('a striped row keeps its background between the table borders', async $ => {
  const ui = await $.ui.mount({
    ...BASE,
    viewport: { columns: 100, rows: 40 },
    props: { text: '| a | b |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |', isFirstOfReply: true },
  })
  const painted = (await ui.findAll({ type: 'Text' })).filter(t => t.props.backgroundColor !== undefined)
  expect(painted.length).toBeGreaterThan(0)
  // A background on a Text holding a border would fill the row to the frame's edge.
  expect(painted.filter(t => t.text.includes('│'))).toHaveLength(0)
  const table = (await ui.findAll({ type: 'Box' })).find(b => b.props.alignItems === 'flex-start')
  expect(table).toBeDefined()
  await ui.unmount()
})

test('table cells hold no Link, whose URL could break the row; URLs go below', async $ => {
  const text = '| N | Task |\n|---|---|\n| 1 | [#234](https://a.b/issues/234) Phone |\n| 2 | **[#235](https://a.b/issues/235)** |'
  const ui = await $.ui.mount({ ...BASE, viewport: { columns: 100, rows: 40 }, props: { text, isFirstOfReply: true } })
  const links = await ui.findAll({ type: 'Link' })
  expect(links.map(l => l.props.href)).toEqual(['https://a.b/issues/234', 'https://a.b/issues/235'])
  expect(links.filter(l => l.text.includes('#'))).toHaveLength(0)
  const rows = (await ui.findAll({ type: 'Text' })).filter(t => t.text.startsWith('│'))
  expect(rows.some(t => t.text.includes('#234 Phone'))).toBe(true)
  expect(rows.filter(t => t.text.includes('https://'))).toHaveLength(0)
  await ui.unmount()
})

test('code in table cells keeps the borders in line', async ($, on) => {
  on('session.cwd', async () => ({ value: '/p' }))
  const text = '| Part `x` | Can |\n|---|---|\n| Wait (`Sauteing 12s`) | yes |\n| **`a` and `src/app.ts`** | no |\n| plain | `z` |'
  const ui = await $.ui.mount({ ...BASE, viewport: { columns: 100, rows: 40 }, props: { text, isFirstOfReply: true } })
  const rows = (await ui.findAll({ type: 'Text' })).map(t => t.text).filter(t => /^[│╭├╰].*[│╮┤╯]$/.test(t) && t.length > 3)
  expect(rows).toHaveLength(7)
  expect(new Set(rows.map(cellWidth)).size).toBe(1)
  await ui.unmount()
})

test('a callout draws its label', async $ => {
  const ui = await $.ui.mount({ ...BASE, props: { text: '> [!TIP]\n> Use /cc', isFirstOfReply: true } })
  expect(await ui.find({ type: 'Text', text: /Tip/ })).toBeDefined()
  await ui.unmount()
})

test('other surfaces keep the built-in drawing', async $ => {
  const ui = await $.ui.mount({ ...BASE, surface: 'desktop', props: { text: 'hi', isFirstOfReply: true } })
  expect(await ui.find({ key: 'reply' })).toBeUndefined()
  await ui.unmount()
})

// --- rows and the band ---

const TOOL = { plugin: 'cockpit', surface: 'terminal', component: 'ToolUse' } as const
const toolProps = { tool_use_id: 't1', tool: 'Bash', input: {}, isRunning: false, isErrored: false, isInterrupted: false }

test('a tool row names its kind in the color of its outcome, with no rail', async ($, on) => {
  mock.clock(on)
  const label = async (over: object) => {
    const ui = await $.ui.mount({ ...TOOL, props: { ...toolProps, ...over } })
    const boxes = await ui.findAll({ type: 'Box' })
    const text = (await ui.findAll({ type: 'Text' })).find(t => t.props.color !== undefined)
    await ui.unmount()
    expect(boxes.some(b => (b.props as { backgroundColor?: string }).backgroundColor !== undefined)).toBe(false)
    return text?.props.color
  }
  expect(await label({})).toBe('success')
  expect(await label({ isRunning: true })).toBe('warning')
  expect(await label({ isErrored: true })).toBe('error')
})

test('only the person’s own message is labelled', async $ => {
  const label = async (kind: 'composer' | 'task-notification') => {
    const ui = await $.ui.mount({
      plugin: 'cockpit', surface: 'terminal', component: 'UserMessage',
      props: { text: 'hello', origin: { kind }, isExpanded: false } as never,
    })
    const found = await ui.find({ type: 'Text', text: /^you$/ })
    await ui.unmount()
    return found !== undefined
  }
  expect(await label('composer')).toBe(true)
  expect(await label('task-notification')).toBe(false)
})

test('new palettes differ by theme', () => {
  for (const name of STYLE_NAMES.slice(STYLE_NAMES.indexOf('nord'))) {
    expect(lookOf(name, 'dark').heading).not.toBe(lookOf(name, 'light').heading)
  }
})

test('every palette is readable on its background', () => {
  const luminance = (hex: string) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map(i => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (a: string, b: string) => {
    const [hi = 0, lo = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }
  const weak: string[] = []
  for (const name of STYLE_NAMES.slice(STYLE_NAMES.indexOf('tokyo'))) {
    for (const scheme of ['dark', 'light'] as const) {
      const look = lookOf(name, scheme)
      const page = scheme === 'dark' ? '#1e1e1e' : '#ffffff'
      const inks = [look.heading, look.marker, look.bold, look.code, look.done, ...(look.headingGradient ?? []), ...Object.values(look.callout)]
      for (const ink of inks) if (contrast(ink!, page) < 4) weak.push(`${name} ${scheme} ${ink}`)
      if (contrast(look.code!, look.chip!) < 4) weak.push(`${name} ${scheme} code on chip`)
    }
  }
  expect(weak).toEqual([])
})

test('every style has its own key in the pane', async ($, on) => {
  mock.clock(on)
  const ui = await $.ui.mount({
    plugin: 'cockpit', surface: 'terminal', component: 'Pane', requestId: 'cockpit',
    props: { title: 'Style', isFocused: true, bodyColumns: 100, placement: 'inline' } as never,
  })
  const keysOf = async (names: readonly string[]) => {
    const keys = await Promise.all(names.map(async key => (await ui.find({ key }))?.props.hotkey))
    expect(keys.every(k => typeof k === 'string' && k.length === 1)).toBe(true)
    expect(new Set(keys).size).toBe(names.length)
  }
  await keysOf(MAIN_STYLES)
  expect(await ui.find({ key: 'casino' })).toBeUndefined()
  await ui.press({ key: 'more' })
  await keysOf(STYLE_NAMES)
  await ui.press({ key: 'more' })
  expect(await ui.find({ key: 'casino' })).toBeUndefined()
  await ui.unmount()
})

test('a style off the short list stays listed while it is in use', () => {
  expect(listedOf(false, 'casino', 'casino')).toEqual([...MAIN_STYLES, 'casino'])
  expect(listedOf(false, 'nord', undefined)).toEqual([...MAIN_STYLES])
  expect(listedOf(true, 'casino')).toBe(STYLE_NAMES)
})

test('a draft steps aside for the window and comes back when it is left', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  let box = 'half a thought'
  let isFocused = false
  let textAtOpen: string | undefined
  on('prompt.read', async () => ({ value: { text: box, cursor: 0 } }) as never)
  on('prompt.fill', async (_$, e) => { box = e.text; return { isFilled: true, text: box } as never })
  on('ui.open', async () => { textAtOpen = box; isFocused = box === ''; return { value: { isPlaced: true } } as never })
  on('ui.panes', async () => ({ value: [{ id: 'cockpit', title: '', isShown: true, isPlaced: true, isFocused }] }) as never)
  await $.command.run({ command: 'cockpit', args: '' } as never)
  expect(textAtOpen).toBe('')
  expect(box).toBe('')
  isFocused = false
  box = 'x'
  await clock.advance(400)
  expect(box).toBe('half a thoughtx')
})

test('← and → lead to the next column and the next switch, and stop at the edge', () => {
  const height = Math.ceil(STYLE_NAMES.length / 3)
  const beside = (key: string, step: 1 | -1) => besideOf(key, step, STYLE_NAMES, height)
  const [first, second, third] = [2, 2 + height, 2 + 2 * height].map(i => STYLE_NAMES[i]!) as [string, string, string]
  expect(beside(first, 1)).toBe(second)
  expect(beside(second, 1)).toBe(third)
  expect(beside(second, -1)).toBe(first)
  expect(beside(first, -1)).toBeUndefined()
  expect(beside(third, 1)).toBeUndefined()
  // The last column may be shorter.
  expect(beside(STYLE_NAMES[2 * height - 1]!, 1)).toBe(STYLE_NAMES.at(-1))
  expect(beside('part:tools', 1)).toBe('part:messages')
  expect(beside('part:asks', 1)).toBeUndefined()
})

test('↑ and ↓ run through the columns and on to the switches', () => {
  const next = (key: string, step: 1 | -1) => nextOf(key, step, STYLE_NAMES)
  expect(next('calm', 1)).toBe('neon')
  expect(next('calm', -1)).toBe('vivid')
  expect(next('vivid', -1)).toBeUndefined()
  expect(next(STYLE_NAMES.at(-1)!, 1)).toBe('more')
  expect(next('more', 1)).toBe('part:tools')
  expect(next('part:tools', -1)).toBe('more')
  expect(next('part:asks', 1)).toBeUndefined()
})

test('a pressed style is on at once, the only one marked, and takes the keyboard', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  const focused: (string | undefined)[] = []
  on('ui.focus', { plugin: '*' }, async (_$, e) => { focused.push(e.element); return {} })
  const ui = await $.ui.mount({
    plugin: 'cockpit', surface: 'terminal', component: 'Pane', requestId: 'cockpit',
    props: { title: 'Style', isFocused: true, bodyColumns: 50, placement: 'inline' } as never,
  })
  const marked = async () => (await ui.findAll({ type: 'Text' })).filter(t => t.props.backgroundColor === '#14d14a').map(t => t.text.trim())
    .filter(name => (STYLE_NAMES as readonly string[]).includes(name))
  expect(await marked()).toEqual(['vivid'])
  await ui.press({ key: 'nord' })
  expect(await marked()).toEqual(['nord'])
  expect(focused).toEqual(['nord'])
  expect(await ui.find({ type: 'Text', text: /^nord$/ })).toBeDefined()
  await ui.unmount()
})

test('the status line drops only the figures the meters show', () => {
  expect(withoutMeters('dir | Opus | effort high | ctx 24% (94k/1.0M) | 5h 66% | 7d --')).toBe('dir | Opus | effort high')
  expect(withoutMeters('something else')).toBe('something else')
  expect(withoutMeters('dir | ctx 24% | 5h -- | 7d --', true)).toBe('dir | ctx 24%')
})

test('the meters draw under the status line, and give way when no row is spare', async ($, on) => {
  mock.clock(on)
  on('session.usage', async () => ({
    value: { context: { percent: 24, tokens: 240000, window: 1000000 }, rateLimits: [{ kind: 'five_hour', percentUsed: 66 }], cost: { usd: 0 } } as never,
  }))
  await $.command.run({ command: 'limits', args: '' } as never)
  const draw = async (maxRows: number) => {
    const ui = await $.ui.mount({
      plugin: 'cockpit', surface: 'terminal', component: 'StatusLine',
      props: { text: 'dir | Opus | ctx 24% | 5h 66%', isManaged: false, isWorking: false, maxRows, columns: 150 },
    })
    const found = (await ui.findAll({ type: 'Text' })).map(t => t.text).join('\n')
    await ui.unmount()
    return found
  }
  const roomy = await draw(5)
  expect(roomy).toMatch(/ctx .*24%[^]*5h .*66%/)
  expect(roomy).not.toContain('ctx 24% |')
  // The engine draws its own line then, which the kit shows as nothing.
  expect(await draw(1)).not.toContain('5h')
})

test('the buttons lie over the status line, run /model and /effort and mark the choice', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  on('config.list', async () => ({ value: [] }))
  on('command.register', async (_$, e) => ({ value: { command: e.name } }) as never)
  on('session.usage', async () => ({ deny: 'none' }) as never)
  on('session.messages', async () => ({ value: [] }) as never)
  on('session.start', async () => ({ cwd: '/p' }) as never)
  const ran: string[] = []
  for (const command of ['model', 'effort']) {
    on('command.run', { command }, async (_$, e) => {
      ran.push(`${e.command} ${e.args}`)
      return { text: '' }
    })
  }
  await $.session.start({ cwd: '/p', source: 'startup' } as never)
  const viewport = { columns: 120, rows: 40, isFullscreen: true }
  const line = await $.ui.mount({
    plugin: 'cockpit', surface: 'terminal', component: 'StatusLine', viewport,
    props: { text: 'dir | Opus 5.6 | effort medium', isManaged: false, isWorking: false, maxRows: 5, columns: 116 },
  })
  await clock.advance(500)
  const ui = await $.ui.mount({
    plugin: 'cockpit', surface: 'terminal', component: 'PromptHint', viewport,
    props: { isDraft: false, isWorking: false, hint: '' },
  })
  const buttons = await ui.findAll({ type: 'Button' })
  // The model, the effort, the window; no meters here.
  expect(buttons).toHaveLength(3)
  expect(buttons.filter(b => b.props.hotkey !== undefined)).toHaveLength(0)
  const current = async () => (await ui.findAll({ type: 'Text' })).filter(t => t.props.weight === 'bold').map(t => t.text.trim())
  expect(await current()).toEqual(['opus 5.6 ▾', 'medium ▾'])
  // The list opens once the status line has made room for it.
  await ui.press({ key: 'menu:effort' })
  await clock.advance(500)
  await ui.press({ key: 'effort:high' })
  await clock.advance(500)
  await ui.press({ key: 'menu:model' })
  await ui.press({ key: 'close' })
  expect(await ui.find({ key: 'model:sonnet' })).toBeUndefined()
  await ui.press({ key: 'menu:model' })
  await clock.advance(500)
  await ui.press({ key: 'model:sonnet:5.5' })
  expect(ran).toEqual(['effort high', 'model claude-sonnet-5-5'])
  // Closed again, the choice marked before the status line names it.
  await clock.advance(300)
  expect(await current()).toEqual(['sonnet 5.5 ▾', 'high ▾'])
  // Turned down: the status line still names Opus, so the mark goes back.
  await clock.advance(2000)
  expect(await current()).toEqual(['opus 5.6 ▾', 'medium ▾'])
  await ui.unmount()
  await line.unmount()
})

test('a tool row shows the icon of its kind, and an error stands out', async ($, on) => {
  mock.clock(on)
  const label = async (over: object) => {
    const ui = await $.ui.mount({ ...TOOL, props: { ...toolProps, ...over } })
    const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text)
    await ui.unmount()
    return texts
  }
  expect(await label({})).toContain('▶')
  expect(await label({ tool: 'Read' })).toContain('◇')
  expect(await label({ isErrored: true })).toContain('✖ error')
})

test('outside a turn, and for its own messages, the waiting line stays as built in', async ($, on) => {
  mock.clock(on)
  on('ui.render', { component: 'Spinner' }, async (_$, e) => ({ type: 'Text', props: {}, children: ['BUILT-IN'] }) as never)
  const ui = await $.ui.mount({
    plugin: 'cockpit', surface: 'terminal', component: 'Spinner',
    props: { word: 'Baking', message: null, suffix: '…', mode: 'thinking' },
  })
  expect(await ui.find({ type: 'Text', text: /BUILT-IN/ })).toBeDefined()
  await ui.unmount()
})

test('the window switches a part off and on', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  const ui = await $.ui.mount({
    plugin: 'cockpit', surface: 'terminal', component: 'Pane', requestId: 'cockpit',
    props: { title: 'Cockpit', isFocused: true, bodyColumns: 46, placement: 'dock' } as never,
  })
  await ui.press({ key: 'part:live' })
  expect((await ui.find({ key: 'part:live' }))?.text).toContain('○')
  await ui.press({ key: 'part:live' })
  expect((await ui.find({ key: 'part:live' }))?.text).toContain('●')
  await ui.unmount()
})

test('the session start reads the list of models and keeps it', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  on('command.register', () => ({ value: undefined }) as never)
  const asked: string[] = []
  on('http.fetch', (_, e) => {
    asked.push(e.url)
    return { value: { status: 200, ok: true, headers: {}, text: '| claude-opus-7 | Active |\n| claude-sonnet-6-1 | Active |' } }
  })
  await $.session.start({ source: 'startup', cwd: '/tmp' } as never).catch(() => undefined)
  expect(asked).toEqual(['https://platform.claude.com/docs/en/about-claude/model-deprecations.md'])
})

for (const [name, isReplied, want, asked] of [
  ['counted once more a little later', false, '~15%', ['summary', 'full']],
  ['replaced by the figure of the first reply, and not counted again', true, '20%', ['summary']],
] as const) {
  test(`a cold session shows an estimate of the context, ${name}`, async ($, on) => {
    const clock = mock.clock(on)
    mock.store(on)
    on('config.list', async () => ({ value: [] }))
    on('command.register', async (_$, e) => ({ value: { command: e.name } }) as never)
    on('session.messages', async () => ({ value: [] }) as never)
    on('session.start', async () => ({ cwd: '/p' }) as never)
    on('session.measure', async (_$, e) => ({ changed: e.changed }) as never)
    const details: string[] = []
    on('session.usage', async (_$, e) => {
      const detail = (e as { breakdown?: string }).breakdown
      if (detail) details.push(detail)
      const breakdown = detail && { totalTokens: detail === 'full' ? 30_000 : 24_000, rawMaxTokens: 200_000, categories: [] }
      return { value: { context: { window: 200_000, breakdown }, rateLimits: [], cost: { usd: 0 } } as never }
    })
    const row = async () => {
      const ui = await $.ui.mount({
        plugin: 'cockpit', surface: 'terminal', component: 'StatusLine',
        props: { text: 'dir | ctx --', isManaged: false, isWorking: false, maxRows: 5, columns: 100 },
      })
      const found = (await ui.findAll({ type: 'Text' })).map(t => t.text).join('')
      await ui.unmount()
      return found
    }
    await $.session.start({ cwd: '/p', source: 'startup' } as never)
    await clock.advance(100)
    expect(await row()).toContain('~12%')
    if (isReplied) {
      await $.session.measure({ context: { tokens: 40_000, percent: 20, window: 200_000 }, rateLimits: [], changed: ['context'] } as never)
    }
    await clock.advance(6000)
    expect(await row()).toContain(want)
    if (isReplied) expect(await row()).not.toContain('~')
    expect(details).toEqual([...asked])
  })
}

// --- what a turn did ---

const PANE = { plugin: 'cockpit', surface: 'terminal' } as const

// A session whose surroundings answer; what a test changes in `world` they answer next.
const start = async ($: any, on: any) => {
  const clock = mock.clock(on)
  mock.store(on)
  const world = {
    tokens: 20_000, capacity: 200_000, theme: 'dark', diff: '', untracked: '', uses: [] as object[], agents: [] as object[], files: [] as string[], limits: [] as object[],
    notified: [] as string[], ran: [] as string[], repo: true,
  }
  on('config.list', async () => ({ value: [{ key: 'theme', value: world.theme }] }))
  on('command.register', async (_$: unknown, e: any) => ({ value: { command: e.name } }))
  on('session.messages', async () => ({ value: [{ role: 'assistant', text: '', toolUses: world.uses, uuid: 'u' }] }))
  on('session.start', async () => ({ cwd: '/p' }))
  on('session.cwd', async () => ({ value: '/p' }))
  on('session.info', async () => ({ value: { transcriptPath: '', platform: 'wsl' } }))
  on('session.model', async () => ({ value: 'claude-opus-5-6' }))
  on('session.usage', async (_$: unknown, e: any) => {
    const breakdown = e.breakdown && { totalTokens: world.tokens, rawMaxTokens: world.capacity, categories: [] }
    return { value: { context: { tokens: world.tokens, percent: 10, window: 200_000, breakdown }, rateLimits: world.limits, cost: { usd: 0 } } }
  })
  on('agent.list', async () => ({ value: world.agents }))
  on('fs.exists', async (_$: unknown, e: any) => ({ value: world.files.includes(e.path) }))
  on('http.fetch', async () => ({ value: { status: 500, ok: false, headers: {}, text: '' } }))
  on('ui.notify', async (_$: unknown, e: any) => { world.notified.push(e.text); return { value: { isSent: false, reason: 'no-channel' } } })
  on('process.run', async (_$: unknown, e: any) => {
    const argv: string[] = e.argv
    world.ran.push(argv[0]!)
    const say = (stdout: string, exitCode = 0) => ({ value: { exitCode, stdout, stderr: '' } })
    if (argv.includes('rev-parse')) return world.repo ? say('/p\nabc\nmain\n') : say('', 128)
    if (argv.includes('--no-index')) return say('7\t0\tnew.ts\n', 1)
    if (argv.includes('diff')) return say(world.diff)
    if (argv.includes('ls-files')) return say(world.untracked)
    return say('')
  })
  on('turn.start', async (_$: unknown, e: any) => ({ turnId: e.turnId }))
  on('turn.complete', async () => ({ text: '' }))
  on('session.state', async (_$: unknown, e: any) => ({ status: e.status }))
  await $.session.start({ cwd: '/p', source: 'startup' })
  // The model takes longer to change a file than git to answer.
  const begin = async () => { await $.turn.start({ turnId: 't', text: 'x' }); await clock.advance(20) }
  const end = (durationMs: number) => $.turn.complete({ turnId: 't', durationMs, answer: '', isAborted: false, reason: 'answer' })
  const texts = async (component: string, props: object) => {
    const ui = await $.ui.mount({ ...PANE, component, viewport: { columns: 120, rows: 40, isFullscreen: true }, props })
    const found = (await ui.findAll({ type: 'Text' })).map((t: any) => t.text).join('')
    await ui.unmount()
    return found
  }
  const status = () => texts('StatusLine', { text: 'dir | ctx --', isManaged: false, isWorking: true, maxRows: 5, columns: 100 })
  return { clock, world, end, texts, status, begin }
}

test('the tokens move within a turn, not only at its end', async ($, on) => {
  const { clock, world, status, begin } = await start($, on)
  await begin()
  await clock.advance(2100)
  expect(await status()).toContain('20k')
  world.tokens = 50_000
  // The size of compaction became known meanwhile: the share follows at once.
  world.capacity = 100_000
  await clock.advance(2100)
  expect(await status()).toMatch(/ctx .*50% +50k/)
})

test('the running subagents are named while a turn runs', async ($, on) => {
  const { clock, world, texts, begin } = await start($, on)
  await begin()
  world.agents = [{ status: 'running', description: 'fix tests' }, { status: 'completed', description: 'old' }]
  await clock.advance(2100)
  expect(await texts('Spinner', { word: 'Baking', message: null, suffix: '…', mode: 'thinking' })).toContain('1 agent: fix tests')
})

test('the files a turn changed show above the prompt, those changed before it do not', async ($, on) => {
  const { world, texts, begin, end } = await start($, on)
  const band = () => texts('AbovePrompt', { hasSurvey: false, maxRows: 15 })
  world.diff = '5\t1\told.ts\0'
  await begin()
  await end(1000)
  expect(await band()).not.toContain('file')
  await begin()
  world.diff = '5\t1\told.ts\x0012\t3\ta.ts\0'
  world.untracked = 'new.ts\0'
  await end(1000)
  expect(await band()).toContain('+19 −3  /diff')
})

test('outside a repository the files come from the edits themselves', async ($, on) => {
  const { world, texts, begin, end } = await start($, on)
  world.repo = false
  await begin()
  world.uses = [{ tool: 'Edit', input: { file_path: '/q/a.ts' }, result: { structuredPatch: [{ lines: [' x', '-a', '+b', '+c'] }] } }]
  await end(1000)
  const band = await texts('AbovePrompt', { hasSurvey: false, maxRows: 15 })
  expect(band).toContain('+2 −1')
  expect(band).not.toContain('/diff')
})

test('the line of the turn’s length tells what the turn did', async ($, on) => {
  const { world, texts, begin, end } = await start($, on)
  await begin()
  world.uses = [{ tool: 'Bash', input: {} }, { tool: 'Bash', input: {}, isError: true }]
  await end(45_000)
  expect(await texts('TurnDuration', { word: 'Baked', durationMs: 45_000 })).toContain('✓ done · 45s · 2 tools · 1 error')
  expect(await texts('TurnDuration', { word: 'Baked', durationMs: 46_000 })).not.toContain('done')
})

test('a long turn and a question left waiting notify, a short turn and a quick answer do not', async ($, on) => {
  const { clock, world, begin, end } = await start($, on)
  await begin()
  await end(20_000)
  await $.session.state({ status: 'waiting', waitingFor: 'permission prompt' })
  await clock.advance(1000)
  await $.session.state({ status: 'busy' })
  await clock.advance(6000)
  expect(world.notified).toEqual([])
  await $.session.state({ status: 'waiting', waitingFor: 'permission prompt' })
  await clock.advance(6000)
  await begin()
  await end(90_000)
  await clock.advance(100)
  expect(world.notified).toEqual(['? waiting for you: permission prompt', '✓ done · 1m 30s'])
  // The terminal has no channel, so Windows is asked; once before, for the time zone.
  expect(world.ran.filter(name => name === 'powershell.exe')).toHaveLength(3)
})

test('a file made after it was named gets its link when the turn ends', async ($, on) => {
  const { world, begin, end } = await start($, on)
  await begin()
  const ui = await $.ui.mount({ ...BASE, props: { text: 'See src/later.ts for it', isFirstOfReply: true } })
  expect(await ui.find({ type: 'Link' })).toBeUndefined()
  world.files = ['/p/src/later.ts']
  await end(1000)
  expect(String((await ui.find({ type: 'Link' }))?.props.href)).toContain('/p/src/later.ts')
  await ui.unmount()
})

test('a theme changed in the middle of a session changes the colors', async ($, on) => {
  const { clock, world, status, begin } = await start($, on)
  // Full enough to have a color, which follows the theme.
  world.tokens = 130_000
  await begin()
  await clock.advance(2100)
  const track = async () => {
    const ui = await $.ui.mount({ ...PANE, component: 'StatusLine', props: { text: 'dir', isManaged: false, isWorking: false, maxRows: 5, columns: 100 } })
    const found = (await ui.findAll({ type: 'Text' })).some(t => t.props.color === '#7d5a00')
    await ui.unmount()
    return found
  }
  expect(await status()).toContain('ctx')
  expect(await track()).toBe(false)
  world.theme = 'light'
  await begin()
  expect(await track()).toBe(true)
})

test('/cc open unfolds a block, /cc copies it', async ($, on) => {
  mock.clock(on)
  const source = Array.from({ length: 40 }, (_, n) => `line ${n}`).join('\n')
  on('session.messages', async () => ({ value: [{ role: 'assistant', text: '```\n' + source + '\n```', toolUses: [] }] }) as never)
  const copied: string[] = []
  on('ui.copy', async (_$, e) => { copied.push(e.text); return { value: { isCopied: true as const } } })
  const run = async (args: string) => (await $.command.run({ command: 'cc', args } as never) as { text: string }).text
  expect(await run('open 1')).toBe('Block [1] unfolded.')
  expect(await run('open 1')).toBe('Block [1] folded.')
  expect(copied).toEqual([])
  expect(await run('1')).toContain('Copied block [1]')
  expect(copied).toEqual([source])
})

test('the changed files open into a list with links, and the next steps go into the prompt', async ($, on) => {
  let box = ''
  on('prompt.read', async () => ({ value: { text: box, cursor: 0 } }) as never)
  on('prompt.fill', async (_$, e) => { box = e.text; return { isFilled: true, text: box } as never })
  const { world, begin, end } = await start($, on)
  await begin()
  world.diff = '1\t9\tgone.ts\x0012\t3\tsrc/a.ts\0'
  world.files = ['/p/src/a.ts']
  await end(1000)
  const ui = await $.ui.mount({ ...PANE, component: 'AbovePrompt', viewport: { columns: 120, rows: 40, isFullscreen: true }, props: { hasSurvey: false, maxRows: 15 } as never })
  expect((await ui.find({ key: 'files' }))?.text).toContain('✎ 2 files ▸')
  expect(await ui.find({ type: 'Link' })).toBeUndefined()
  await ui.press({ key: 'files' })
  const links = await ui.findAll({ type: 'Link' })
  // A deleted file has nothing to open.
  expect(links).toHaveLength(1)
  expect(String(links[0]?.props.href)).toContain('/p/src/a.ts')
  expect(await ui.find({ type: 'Text', text: /gone\.ts/ })).toBeDefined()

  await ui.press({ key: 'next:review' })
  expect(box).toBe('/code-review')
  await ui.press({ key: 'next:clear' })
  expect(box).toBe('/clear')
  box = 'my own words'
  await ui.press({ key: 'next:commit' })
  expect(box).toBe('my own words')
  await ui.unmount()
})

test('a permission request tells what the command risks, an ordinary one stays as it is', async ($, on) => {
  const { texts } = await start($, on)
  const ask = (command: string) => texts('Ask', { tool: 'Bash', input: { command }, tool_use_id: 't' })
  expect(await ask('git push')).toContain('▲ sends commits to the server')
  expect(await ask('git reset --hard')).toContain('✖ discards uncommitted changes')
  expect(await ask('npm test')).not.toMatch(/[▲✖]/)
})

test('a click on the meters opens the limits in a pane, another closes it', async ($, on) => {
  let panes: object[] = []
  on('ui.panes', async () => ({ value: panes }) as never)
  on('ui.open', async (_$, e) => { panes = [{ id: e.id }]; return { value: { isPlaced: true } } as never })
  on('ui.close', async () => { panes = []; return { value: undefined } as never })
  const { clock } = await start($, on)
  const viewport = { columns: 120, rows: 40, isFullscreen: true }
  const line = await $.ui.mount({ ...PANE, component: 'StatusLine', viewport, props: { text: 'dir | Opus 5.6 | effort medium', isManaged: false, isWorking: false, maxRows: 5, columns: 116 } })
  await clock.advance(6000)
  const ui = await $.ui.mount({ ...PANE, component: 'PromptHint', viewport, props: { isDraft: false, isWorking: false, hint: '' } })
  expect((await ui.find({ key: 'limits' }))?.text).toMatch(/10% +20k/)
  await ui.press({ key: 'limits' })
  expect(panes).toEqual([{ id: 'cockpit-limits' }])
  const pane = await $.ui.mount({ ...PANE, component: 'Pane', requestId: 'cockpit-limits', props: { title: '', isFocused: false, bodyColumns: 60, placement: 'dock' } as never })
  expect((await pane.findAll({ type: 'Text' })).map(t => t.text).join('\n')).toContain('20k of 200k')
  await pane.unmount()
  await ui.press({ key: 'limits' })
  expect(panes).toEqual([])
  await ui.unmount()
  await line.unmount()
})

test('a column of meters gives way to the pane of the limits, and comes back however it goes', async ($, on) => {
  let panes: object[] = []
  on('ui.panes', async () => ({ value: panes }) as never)
  on('ui.open', async (_$, e) => { panes = [{ id: e.id }]; return { value: { isPlaced: true } } as never })
  on('ui.close', async () => { panes = []; return { value: undefined } as never })
  const { clock, world, begin, status } = await start($, on)
  world.limits = [{ kind: 'five_hour', percentUsed: 30 }]
  await begin()
  await clock.advance(2100)
  expect(await status()).toContain('30%')
  const viewport = { columns: 104, rows: 40, isFullscreen: true }
  const line = await $.ui.mount({ ...PANE, component: 'StatusLine', viewport, props: { text: 'dir | Opus 5.6 | effort medium', isManaged: false, isWorking: false, maxRows: 5, columns: 100 } })
  await clock.advance(200)
  const ui = await $.ui.mount({ ...PANE, component: 'PromptHint', viewport, props: { isDraft: false, isWorking: false, hint: '' } })
  await ui.press({ key: 'limits' })
  await ui.unmount()
  await line.unmount()
  expect(panes).toHaveLength(1)
  expect(await status()).not.toContain('30%')
  // Gone without a word: noticed within a minute.
  panes = []
  await clock.advance(61_000)
  expect(await status()).toContain('30%')
})
