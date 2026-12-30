// The window of `/cockpit`: themes and switches.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'

import { type Cell, capsuleColors, usageRow } from './capsules'
import { gradient } from './parse'
import { latinOf } from './settings'
import { PARTS } from './state'
import { DEFAULT_STYLE, MAIN_STYLES, STYLE_NAMES, type StyleName, STYLE_NOTES, isStyleName, lookOf, schemeOf } from './styles'
import { HEADING_BARS } from './reply'

// Each file names the state it uses: the engine reads the references in the file itself.
const styleAtom = atom({ plugin: 'cockpit', key: 'style' } as const, DEFAULT_STYLE as string)
const schemeAtom = atom({ plugin: 'cockpit', key: 'scheme' } as const, 'dark')
const isAllStylesAtom = atom({ plugin: 'cockpit', key: 'isAllStyles' } as const, false)
const offAtom = atom({ plugin: 'cockpit', key: 'off' } as const, [] as string[])

const STYLE_PANE = 'cockpit'
// The keys that pick the styles there, in the order they are listed.
const STYLE_KEYS = '123456789abcdefghilmnoprstuvwxyz0-=[];\',./\\`!@#$%^&*()_+{}|:"<'
// The button under the styles that lists them all.
const MORE = 'more'
// The whole list in one column is taller than the pane: three, or four where they fit.
const columnsOf = (names: readonly StyleName[], count: number) => {
  const height = Math.ceil(names.length / count)
  return Array.from({ length: count }, (_, i) => names.slice(i * height, (i + 1) * height))
}
// The style in use as the window opened: it stays listed while others are tried.
let openedWith: StyleName | undefined
// The short list, or every style.
export const listedOf = (isAll: boolean, ...kept: (StyleName | undefined)[]): readonly StyleName[] =>
  isAll ? STYLE_NAMES : [...new Set([...MAIN_STYLES, ...kept.filter(name => name !== undefined)])]
// A column's names, with the bar, the key and the spaces around them.
const isFourWide = (names: readonly StyleName[], room: number) =>
  columnsOf(names, 4).reduce((sum, names) => sum + Math.max(...names.map(n => n.length)) + 6, 0) <= room
// The styles of the window as last drawn, and how many are in a column.
let listed: readonly StyleName[] = MAIN_STYLES
let columnHeight = Math.ceil(MAIN_STYLES.length / 3)
// The style in use, known at once: a held arrow comes faster than the state is written.
let selected: string | undefined
// The switch of the window that has the keyboard; undefined while it is among the styles.
let focusedPart: string | undefined

export async function applyStyle($: EngineInterface, name: string): Promise<void> {
  selected = name
  await update($, styleAtom, () => name)
  await $.store.set('style', name)
}

// Takes the keyboard to an element; a style is put on by that alone, so what is
// highlighted, what is in use and where the arrows start are always one.
async function moveTo($: EngineInterface, key: string): Promise<void> {
  focusedPart = isStyleName(key) ? undefined : key
  if (isStyleName(key)) await applyStyle($, key)
  await $.ui.focus({ requestId: STYLE_PANE, key })
  // The line above the list names the style: bring it back with the first row.
  if ((listed as readonly string[]).indexOf(key) % columnHeight === 0) await $.ui.scroll({ in: STYLE_PANE, to: 'start' })
}

// Where ← and → lead: the same line of the next column, or the next switch; undefined at an edge.
export const besideOf = (key: string, step: 1 | -1, names = listed, height = columnHeight): string | undefined => {
  const parts = Object.keys(PARTS).map(part => `part:${part}`)
  if (parts.includes(key)) return parts[parts.indexOf(key) + step]
  const at = (names as readonly string[]).indexOf(key)
  if (at < 0) return undefined
  const column = Math.floor(at / height) + step
  if (column < 0 || column * height >= names.length) return undefined
  // The last column may be shorter.
  return names[Math.min(column * height + (at % height), names.length - 1)]
}

// Where ↑ and ↓ lead: down the columns one after another, then `more` and the switches; undefined at an edge.
export const nextOf = (key: string, step: 1 | -1, names = listed): string | undefined => {
  const ring = [...names, MORE, ...Object.keys(PARTS).map(part => `part:${part}`)]
  const at = ring.indexOf(key)
  return at < 0 ? ring[0] : ring[at + step]
}

// The style a letter of the person's layout picks, by the key it is typed with.
export const styleOfLetter = (letter: string, names = listed): string | undefined => {
  const latin = latinOf(letter)
  return latin === undefined ? undefined : names[STYLE_KEYS.indexOf(latin)]
}

// `[Image #1]`, `[Pasted text #2 +10 lines]`: a draft put back as text could lose what they stand for.
const ATTACHED = /\[[^\]\n]*#\d+[^\]\n]*\]/
const FOCUS_TRIES = 20
const DRAFT_EVERY_MS = 150
// The prompt's text while the window has the keyboard.
let asideDraft: string | null = null

async function hasKeyboard($: EngineInterface): Promise<boolean> {
  return (await $.ui.panes()).some(pane => pane.id === STYLE_PANE && pane.isFocused)
}

async function waitForKeyboard($: EngineInterface): Promise<boolean> {
  for (let i = 0; i < FOCUS_TRIES; i++) {
    if (await hasKeyboard($)) return true
    await $.clock.sleep(25)
  }
  return false
}

// Any write to the prompt takes the keyboard back to it, so the draft returns only once
// the window is closed or left. A dialog refuses the write: it is tried again.
async function returnDraft($: EngineInterface): Promise<void> {
  while (asideDraft !== null) {
    if (!(await hasKeyboard($))) {
      // What was typed meanwhile goes after it.
      const typed = (await $.prompt.read()).text
      if ((await $.prompt.fill({ text: asideDraft + typed })).isFilled) asideDraft = null
    }
    if (asideDraft !== null) await $.clock.sleep(DRAFT_EVERY_MS)
  }
}

export async function openWindow($: EngineInterface): Promise<boolean> {
  focusedPart = undefined
  const current = await read($, styleAtom)
  openedWith = isStyleName(current) ? current : undefined
  // The engine gives a pane the keyboard over an empty prompt alone: the draft steps aside.
  const { text } = await $.prompt.read()
  if (text !== '' && asideDraft === null && !ATTACHED.test(text) && (await $.prompt.fill({ text: '' })).isFilled) asideDraft = text
  const opened = await $.ui
    .open({ id: STYLE_PANE, title: 'Cockpit', focus: true, closeOnEscape: true, rows: 24 })
    .catch(() => ({ isPlaced: false }))
  if (text !== '') {
    if (opened.isPlaced && !(await waitForKeyboard($))) $.ui.toast('Click the Cockpit window to use the keyboard there')
    void returnDraft($).catch(() => {})
  }
  return opened.isPlaced
}

export async function togglePart($: EngineInterface, part: string): Promise<boolean> {
  const list = await read($, offAtom)
  const off = list.includes(part) ? list.filter(p => p !== part) : [...list, part]
  await update($, offAtom, () => off)
  await $.store.set('off', off)
  return !off.includes(part)
}

export function registerWindow(on: On): void {
  // Tab and a click move the keyboard past `moveTo`. A move of its own is not heard here:
  // under a held arrow it comes late and would bring an earlier style back.
  on('ui.focus', { component: 'Pane', requestId: STYLE_PANE }, async ($, e, next) => {
    const moved = await next(e)
    if (moved.deny === undefined && e.origin.kind === 'person' && e.element !== undefined) {
      focusedPart = isStyleName(e.element) ? undefined : e.element
      if (isStyleName(e.element) && e.element !== selected) await applyStyle($, e.element)
    }
    return moved
  })

  // In a window taller than its place the engine scrolls by ↑↓ instead of moving; ← it
  // takes for the list of agents, a letter of another layout for text of the prompt. The key waits 50 ms at most, so nothing here is awaited.
  on('ui.key', { component: 'Pane', requestId: STYLE_PANE }, ($, e, next) => {
    if (e.ctrl || e.meta) return next(e)
    const isAcross = e.key === 'left' || e.key === 'right'
    if (isAcross || e.key === 'up' || e.key === 'down') {
      const key = (isAcross ? besideOf : nextOf)(focusedPart ?? selected ?? DEFAULT_STYLE, e.key === 'left' || e.key === 'up' ? -1 : 1)
      if (key !== undefined) void moveTo($, key).catch(() => {})
      return {}
    }
    const name = styleOfLetter(e.key)
    if (name === undefined) return next(e)
    void moveTo($, name).catch(() => {})
    return {}
  })

  on('ui.render', { component: 'Pane', requestId: STYLE_PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const current = await read($, styleAtom)
    const off = await read($, offAtom)
    const shown = isStyleName(current) ? current : DEFAULT_STYLE
    selected ??= shown
    const scheme = schemeOf(await read($, schemeAtom))
    const look = lookOf(shown, scheme)
    const capsule = capsuleColors(scheme)
    // The fill of the style in use: light on dark, dark on light.
    const palette = { chosen: capsule.chosen, ink: scheme === 'dark' ? capsule.ink : capsule.light }
    const isAll = await read($, isAllStylesAtom)
    openedWith ??= shown
    listed = listedOf(isAll, openedWith, shown)
    const columns = columnsOf(listed, isFourWide(listed, e.props.bodyColumns) ? 4 : 3)
    const toggleAll = async () => {
      openedWith = shown
      await update($, isAllStylesAtom, now => !now)
    }
    columnHeight = columns[0]?.length ?? columnHeight
    // One meter of each state: lasts, close, runs out.
    const now = await $.clock.now()
    const meters: Cell[] = [[40, 1], [72, 1], [90, 3]].flatMap(([percent = 0, left = 0], i) => [
      ...(i > 0 ? [{ text: '  ' }] : []),
      ...usageRow({ context: null, tokens: null, window: 0, limits: [{ kind: 'five_hour', percent, resetsAt: now + left * 3_600_000 }] }, now, 12, capsuleColors(scheme)),
    ])
    const title = [...'Sample reply']
    const colors = look.headingGradient ? gradient(title.length, look.headingGradient) : title.map(() => look.heading)
    const cells = [['State', 'Count'], ['Done', '12   '], ['Queued', '58   ']]

    const sample = (
      <Box flexDirection="column" borderStyle={look.isFramed ? 'round' : undefined} borderColor={look.frame} paddingX={1}>
        <Box>
          <Text color={colors[0]} weight="bold">{HEADING_BARS[0]}</Text>
          <Text weight="bold">{title.map((ch, i) => <Text color={colors[i]}>{ch}</Text>)}</Text>
        </Box>
        <Text>
          Text, <Text color={look.bold} weight="bold">important</Text> and{' '}
          <Text color={look.code} backgroundColor={look.chip}>{look.chip ? ' npm test ' : 'npm test'}</Text>
        </Text>
        <Text><Text color={look.marker} weight="bold">• </Text>list item</Text>
        <Text><Text color={look.done} weight="bold">☑ </Text><Text dimColor>finished item</Text></Text>
        {cells.map(([a = '', b = ''], row) => (
          <Text>
            <Text color={look.frame}>│</Text>
            <Text color={row === 0 ? look.tableHeader : undefined} weight={row === 0 ? 'bold' : undefined} backgroundColor={row === 2 ? look.zebra : undefined}>
              {` ${a.padEnd(8)}`}
            </Text>
            <Text color={look.frame}>│</Text>
            <Text color={row === 0 ? look.tableHeader : undefined} weight={row === 0 ? 'bold' : undefined} backgroundColor={row === 2 ? look.zebra : undefined}>
              {` ${b} `}
            </Text>
            <Text color={look.frame}>│</Text>
          </Text>
        ))}
        <Text>
          <Text color={look.callout.note}>i Note  </Text>
          <Text color={look.callout.tip}>✓ Tip  </Text>
          <Text color={look.callout.warning}>▲ Warning  </Text>
          <Text color={look.callout.caution}>✖ Caution</Text>
        </Text>
        <Text>
          {meters.map(c => <Text color={c.color} backgroundColor={c.background} weight={c.isBold ? 'bold' : undefined}>{c.text}</Text>)}
        </Text>
      </Box>
    )

    return (
      <Box flexDirection="column">
        <Text><Text weight="bold">{shown}</Text><Text dimColor> — {STYLE_NOTES[shown]}</Text></Text>
        <Box flexDirection="row" flexWrap="wrap" columnGap={3}>
          {/* Tight enough for the columns to fit a pane docked beside the chat. */}
          <Box flexDirection="column" flexShrink={0}>
          <Box flexDirection="row">
          {columns.map(names => (
            <Box flexDirection="column" flexShrink={0}>
              {names.map(name => (
                // A card: the pointer draws a thin bar at its left instead of inverting it, so
                // that only the style in use looks chosen.
                <Button
                  key={name}
                  plain
                  hotkey={STYLE_KEYS[listed.indexOf(name)]}
                  label={name}
                  autoFocus={name === shown ? true : undefined}
                  onPress={() => moveTo($, name)}
                >
                  <Box>
                    <Text
                      color={name === shown ? palette.ink : undefined}
                      backgroundColor={name === shown ? palette.chosen : undefined}
                      weight={name === shown ? 'bold' : undefined}
                    >
                      {` ${name.padEnd(Math.max(...names.map(n => n.length)))} `}
                    </Text>
                  </Box>
                </Button>
              ))}
            </Box>
          ))}
          </Box>
          <Button key={MORE} plain dimColor onPress={toggleAll}>{isAll ? '▴ fewer themes' : `▾ all ${STYLE_NAMES.length} themes`}</Button>
          </Box>
          <Box flexDirection="column" flexShrink={0}>
            {sample}
          </Box>
        </Box>
        <Box flexDirection="row" flexWrap="wrap">
          <Text dimColor>{'show:  '}</Text>
          {Object.keys(PARTS).map(part => (
            <Button key={`part:${part}`} plain dimColor={off.includes(part)} onPress={() => togglePart($, part)}>
              {`${off.includes(part) ? '○' : '●'} ${part}  `}
            </Button>
          ))}
        </Box>
        <Text dimColor>↑↓←→, the key shown or a click picks · Enter flips a switch · Esc to close</Text>
        {asideDraft === null ? null : <Text dimColor>your draft comes back when you leave this window</Text>}
      </Box>
    )
  })
}
