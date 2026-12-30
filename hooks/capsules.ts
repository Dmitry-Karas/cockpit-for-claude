// The meters of the status line: bars with their words beside them, colored by state.

import { cellWidth } from './parse'
import type { Scheme } from './styles'
import { COMPACT_AT, type Limit, type Usage, clock, counted, labelOf, liveLimits, projectedOf, runsOutAt, timeLeft, turnsLeft } from './meter'

export type Cell = { text: string; color?: string; background?: string; isBold?: boolean; isDim?: boolean }

// Green, yellow and red mean a state, so they are the same in every style, and each is
// picked to stay itself when a terminal rounds it to 256 colours. `ahead` is the part of a
// bar still to be used by the reset at this pace, `aheadText` its figure (darker on a light page, to be read), `track` is the free part of
// a bar; `text` is a figure that needs a look, `chosen` the model and effort in use, `light`
// and `ink` the text on a fill. `hover` lies under a word the pointer is on: another shade of
// the color of that word.
const PALETTES = {
  dark: {
    light: '#f0f3f6', ink: '#0d1117', chosen: '#14d14a',
    ok: '#14d14a', warn: '#facc15', bad: '#ff4040',
    ahead: { ok: '#4a7c4a', warn: '#7c7c4a', bad: '#b24c4c' },
    aheadText: { ok: '#4a7c4a', warn: '#7c7c4a', bad: '#b24c4c' },
    track: '#303030', hover: { chosen: '#0a3d16', bad: '#4a1212', idle: '#3a3a3a' },
    text: { ok: undefined, warn: '#facc15', bad: '#ff4040' },
  },
  light: {
    light: '#ffffff', ink: '#1f2328', chosen: '#1a7f37',
    ok: '#2da44e', warn: '#d4a017', bad: '#e5484d',
    ahead: { ok: '#addec1', warn: '#ecd88f', bad: '#eeb5b5' },
    aheadText: { ok: '#3f8f56', warn: '#94711a', bad: '#c4524a' },
    track: '#d8dee4', hover: { chosen: '#cdeed6', bad: '#fadcdc', idle: '#e3e7eb' },
    text: { ok: undefined, warn: '#7d5a00', bad: '#b42318' },
  },
}
export type State = 'ok' | 'warn' | 'bad'
export type Palette = (typeof PALETTES)[Scheme]

export const capsuleColors = (scheme: Scheme): Palette => PALETTES[scheme]

// The fill at the reset from which a limit is close.
const CLOSE_AT = 85
// Spent less than this, a limit that would run out is no alarm yet: the pace may still drop.
const ALARM_FROM = 50

// Green lasts, yellow is close, red runs out before the reset.
export const limitState = (limit: Limit, now: number): State => {
  const { percent } = limit
  const atReset = projectedOf(limit, now) ?? percent
  if (percent >= 100 || (atReset > 100 && percent >= ALARM_FROM)) return 'bad'
  return atReset > CLOSE_AT ? 'warn' : 'ok'
}

// Red is where /compact is suggested.
export const contextState = (percent: number): State =>
  percent >= COMPACT_AT ? 'bad' : percent >= COMPACT_AT - 15 ? 'warn' : 'ok'

type Capsule = { label: string; percent: number; projected: number | null; outAt?: string; resetAt?: string; note: string; state: State; isEstimate?: boolean }
const figureOf = (c: Capsule) => `${c.isEstimate ? '~' : ''}${Math.round(c.percent)}%`

// Where the pace so far leads, "→ 34%" of a limit that lasts and "→ 100% at 16:30" of one that
// runs out before its reset. It has the color of its part of the bar.
const drawForecast = (c: Capsule, p: Palette): Cell[] => {
  const lead = c.outAt ? `→ 100% at ${c.outAt}` : c.projected !== null ? `→ ${c.projected}%` : ''
  return lead ? [{ text: ` ${lead}`, color: p.aheadText[c.state] }] : []
}

// What follows the figure, each a fact of its own. A dot parts them: lines one under another
// run into one.
const drawFacts = (c: Capsule, p: Palette, hasReset: boolean): Cell[] => [
  ...drawForecast(c, p),
  ...(c.note ? [{ text: ` ${c.note}`, isDim: true }] : []),
  ...(hasReset && c.resetAt ? [DOT, { text: `resets ${c.resetAt}`, isDim: true }] : []),
]

// The least difference, in percent, that a bar shows whatever its length.
const AHEAD_FROM = 5

// Vivid is what is used, in the color of the state, and faded of the same color what will
// be by the reset at this pace. Rows of a terminal touch: the bar is lower than its row, so
// that bars one under another stand apart. A letter takes a cell of full height, which is
// why the words are beside the bar.
const drawBar = (c: Capsule, width: number, p: Palette): Cell[] => {
  const share = (percent: number) => Math.round((Math.min(percent, 100) / 100) * width)
  const used = c.percent >= 100 ? width : c.percent > 0 ? Math.min(width - 1, Math.max(1, share(c.percent))) : 0
  // A forecast that differs is seen in a short bar too.
  const isAhead = (c.projected ?? 0) - c.percent >= AHEAD_FROM
  const ahead = Math.min(width, Math.max(used + (isAhead ? 1 : 0), share(c.projected ?? 0)))
  return [
    { text: '▆'.repeat(used), color: p[c.state] },
    { text: '▆'.repeat(ahead - used), color: p.ahead[c.state] },
    { text: '▆'.repeat(width - ahead), color: p.track },
  ].filter(cell => cell.text !== '')
}

// The figure in use has the color of its part of the bar.
const drawFigure = (c: Capsule, p: Palette, room = 0): Cell => ({ text: figureOf(c).padStart(room), color: p.text[c.state] ?? p.chosen, isBold: true })

// Near its end the cache stands out: a prompt sent now is still the cheaper one.
const CACHE_NEAR = 10 * 60_000

// What the bars do not tell: the turns left to /compact and the life of the prompt cache.
const sideOf = (usage: Usage, now: number, history: readonly number[], p: Palette): { turns: Cell | null; cache: Cell | null } => {
  const count = usage.context === null ? null : turnsLeft(history, usage.context)
  const turns: Cell | null = count === null ? null : { text: `~${counted(count, 'turn')} to /compact`, isDim: true }
  if (typeof usage.cacheUntil !== 'number') return { turns, cache: null }
  const left = usage.cacheUntil - now
  const cache: Cell =
    left <= 0 ? { text: 'cache expired', isDim: true }
    : left <= CACHE_NEAR ? { text: `cache ${timeLeft(left)}`, color: p.text.warn }
    : { text: `cache ${timeLeft(left)}`, isDim: true }
  return { turns, cache }
}

const shortTokens = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : `${Math.round(n / 1000)}k`)
const widthOf = (cells: Cell[]) => cells.reduce((sum, c) => sum + cellWidth(c.text), 0)

const capsulesOf = (usage: Usage, now: number): Capsule[] => {
  const capsules: Capsule[] = liveLimits(usage, now).map(limit => {
    const state = limitState(limit, now)
    const outAt = runsOutAt(limit, now)
    return {
      label: labelOf(limit), percent: limit.percent, projected: projectedOf(limit, now), state, note: '',
      ...(limit.resetsAt === null ? {} : { resetAt: clock(limit.resetsAt, now) }),
      ...(outAt === null ? {} : { outAt: clock(outAt, now) }),
    }
  })
  if (usage.context !== null) {
    const note = usage.tokens === null ? '' : shortTokens(usage.tokens)
    capsules.unshift({ label: 'ctx', percent: usage.context, projected: null, note, state: contextState(usage.context), isEstimate: usage.isEstimate })
  }

  return capsules
}

// Between two meters of a row, where a line would run into those of the row above.
const BETWEEN: Cell = { text: '    ' }
const DOT: Cell = { text: ' · ', isDim: true }
const joined = (parts: readonly Cell[][], by: Cell): Cell[] => parts.flatMap((part, i) => [...(i > 0 ? [by] : []), ...part])

// The command, named after the tokens of a full context.
const withCommand = (capsules: readonly Capsule[]): Capsule[] =>
  capsules.map(c => (c.label === 'ctx' && c.percent >= COMPACT_AT ? { ...c, note: [c.note, '/compact'].filter(Boolean).join(' · ') } : c))

// Beside which meter each stands: the turns by the context they are of, the cache by the
// first limit, or by the context where there is none.
const besideOf = (capsules: readonly Capsule[], turns: Cell | null, cache: Cell | null): Cell[][] => {
  const cacheAt = Math.max(0, capsules.findIndex(c => c.label !== 'ctx'))
  return capsules.map((c, i) => [c.label === 'ctx' ? turns : null, i === cacheAt ? cache : null].filter(cell => cell !== null))
}

// The bars of one row.
const BARS = [40, 32, 24, 20, 16, 12, 8, 6]
const LEAST_BAR = 12

const barsInRow = (capsules: readonly Capsule[], width: number, p: Palette, beside: readonly Cell[][] = [], hasReset = true) =>
  joined(capsules.map((c, i): Cell[] => [
    { text: `${c.label} `, isDim: true }, ...drawBar(c, width, p), { text: ' ' }, drawFigure(c, p),
    ...drawFacts(c, p, hasReset), ...(beside[i] ?? []).flatMap(cell => [DOT, cell]),
  ]), BETWEEN)

// The meters on one row. What does not fit is left out: the turns first, then the cache, the
// figures last. With `isCompactNamed` a full context names the command too, where no button
// beside it does.
export const usageRow = (usage: Usage, now: number, columns: number, p: Palette, isCompactNamed = true, history: readonly number[] = []): Cell[] => {
  const plain = capsulesOf(usage, now)
  if (plain.length === 0) return []
  const capsules = isCompactNamed ? withCommand(plain) : plain
  const { turns, cache } = sideOf(usage, now, history, p)
  for (const [beside, least] of [[besideOf(capsules, turns, cache), LEAST_BAR], [besideOf(capsules, null, cache), 0], [[], 0]] as const) {
    const row = BARS.filter(width => width >= least).map(width => barsInRow(capsules, width, p, beside)).find(row => widthOf(row) <= columns)
    if (row) return row
  }
  const short = barsInRow(plain, BARS[BARS.length - 1]!, p, [], false)
  if (widthOf(short) <= columns) return short

  const bare = [2, 1, 0].map(level =>
    joined(plain.map((c): Cell[] => {
      const known = level > 1 ? c : { ...c, note: '' }
      return [{ text: `${c.label} `, isDim: true }, drawFigure(c, p), ...(level > 0 ? drawFacts(known, p, false) : [])]
    }), BETWEEN))
  return bare.find(row => widthOf(row) <= columns) ?? bare[bare.length - 1]!
}

// From this width the meters stand side by side; narrower, one under another.
const ROW_FROM = 155
// The bars of the column, by the width of the window.
const COLUMN = [
  { from: 120, bar: 50 },
  { from: 100, bar: 40 },
  { from: 80, bar: 28 },
  { from: 72, bar: 22 },
  { from: 60, bar: 12 },
  { from: 48, bar: 10 },
  { from: 0, bar: 6 },
]
const NAME_ROOM = 4

// The meters of the status line, by the width of the window. In a column names, bars, figures
// and words each start at one place; the turns left follow the context and the cache the first
// limit. Where they do not fit the bars get shorter, then the cache goes to the context and
// the turns to a row below. Where `maxRows` leaves no room for a column, one row with what fits.
export const usageRows = (
  usage: Usage, now: number, columns: number, p: Palette, isCompactNamed = true, history: readonly number[] = [], maxRows = 1,
): Cell[][] => {
  const plain = capsulesOf(usage, now)
  const capsules = isCompactNamed ? withCommand(plain) : plain
  const { turns, cache } = sideOf(usage, now, history, p)
  const row = usageRow(usage, now, columns, p, isCompactNamed, history)
  const inRow = widthOf(barsInRow(capsules, LEAST_BAR, p, besideOf(capsules, turns, cache)))
  if (plain.length < 2 || maxRows < plain.length || (columns >= ROW_FROM && inRow <= columns)) return row.length > 0 ? [row] : []

  // One blank after the bar, whatever the longest figure.
  const figureRoom = 1 + Math.max(...capsules.map(c => figureOf(c).length))
  const column = (bar: number, beside: (Cell | null)[], below: Cell | null = null, hasReset = true): Cell[][] | null => {
    const rows = capsules.map((c, i): Cell[] => {
      const line = [{ text: c.label.padEnd(NAME_ROOM), isDim: true }, ...drawBar(c, bar, p), drawFigure(c, p, figureRoom), ...drawFacts(c, p, hasReset)]
      return beside[i] ? [...line, DOT, beside[i]] : line
    })
    if (below) rows.push([{ text: ' '.repeat(NAME_ROOM + bar + 1) }, below])
    return rows.every(cells => widthOf(cells) <= columns) ? rows : null
  }
  const bars = COLUMN.filter(({ from }) => from <= columns).map(({ bar }) => bar)
  const ways: [(Cell | null)[], Cell | null][] = [
    [[turns, cache], null],
    ...(maxRows > plain.length ? [[[cache], turns] as [(Cell | null)[], Cell | null]] : []),
    [[cache], null],
    [[], null],
  ]
  for (const [beside, below] of ways) {
    for (const bar of bars) {
      const rows = column(bar, beside, below)
      if (rows) return rows
    }
  }
  return column(bars[bars.length - 1]!, [], null, false) ?? [row]
}
