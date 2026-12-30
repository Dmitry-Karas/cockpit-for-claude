// The model and effort buttons of the status line: plain functions, no drawing.

import { cellWidth } from './parse'
import { settings } from './settings'

export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const

// Versions by model, newest first.
export type Models = Record<string, string[]>

// What is offered until Anthropic's list has been read, or when it cannot be.
export const BUILT_IN: Models = {
  fable: ['5.2', '5.1', '5'],
  opus: ['5.6', '5.5', '5', '4.8'],
  sonnet: ['5.6', '5.5', '5', '4.6'],
  haiku: ['5.5', '4.5'],
}

// Anthropic's public table of models and their status.
export const MODELS_URL = 'https://platform.claude.com/docs/en/about-claude/model-deprecations.md'

const PER_MODEL = 4
// Open to invited organizations alone.
const RESTRICTED = ['mythos']

const byNewest = (a: string, b: string): number => {
  const [x = 0, y = 0] = a.split('.').map(Number)
  const [u = 0, v = 0] = b.split('.').map(Number)
  return u - x || v - y
}

// The active models of that page, new names after the known ones; null when it does not
// read as the table it was, so that a changed page never empties the row.
export const modelsOf = (page: string): Models | null => {
  const found: Models = {}
  for (const [, name = '', major, minor] of page.matchAll(/^\| *`?claude-([a-z]+)-(\d{1,2})(?:-(\d{1,2}))?(?:-\d{8})?`? *\| *Active\b/gm)) {
    if (RESTRICTED.includes(name)) continue
    const version = minor === undefined ? major! : `${major}.${minor}`
    const versions = (found[name] ??= [])
    if (!versions.includes(version)) versions.push(version)
  }
  if (!found.opus || !found.sonnet) return null
  const names = [...Object.keys(BUILT_IN).filter(n => found[n]), ...Object.keys(found).filter(n => !Object.hasOwn(BUILT_IN, n))]
  return Object.fromEntries(names.map(n => [n, found[n]!.sort(byNewest).slice(0, PER_MODEL)]))
}

export const isModels = (value: unknown): value is Models =>
  typeof value === 'object' && value !== null && Object.keys(value).length > 0 &&
  Object.values(value).every(v => Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'string'))

export type Pick = { model?: string; version?: string; effort?: string }

const plainOf = (text: string) => text.replace(/\x1b\[[0-9;]*m/g, '')
const modelPattern = (models: Models) => new RegExp(`^(${Object.keys(models).join('|')}) (\\d+(?:\\.\\d+)?)(?=\\s|$)`, 'i')
const EFFORT = /^effort (low|medium|high|xhigh|max)$/i

// The model and effort a status line names, as in "Opus 5.6 | effort medium".
export const currentOf = (text: string, models: Models = BUILT_IN): Pick => {
  const pattern = modelPattern(models)
  const parts = plainOf(text).split(/ \| |\n/).map(p => p.trim())
  const model = parts.map(p => pattern.exec(p)).find(Boolean)
  const effort = parts.map(p => EFFORT.exec(p)).find(Boolean)
  return { model: model?.[1]?.toLowerCase(), version: model?.[2], effort: effort?.[1]?.toLowerCase() }
}

// "Opus 5.6" of "claude-opus-5-6", whatever stands around the id; undefined for another model.
export const nameOfModel = (id: string): string | undefined => {
  const [, name, major, minor] = /claude-([a-z]+)-(\d{1,2})(?!\d)(?:-(\d{1,2})(?!\d))?/.exec(id) ?? []
  return name && `${name[0]!.toUpperCase()}${name.slice(1)} ${major}${minor === undefined ? '' : `.${minor}`}`
}

// The person's status line, with the model and the effort added where it names no model, so
// that the buttons have their place with any status line, or with none.
export const withModel = (text: string | null, facts: { model?: string; effort?: string }, folder: string, models: Models = BUILT_IN): string | null => {
  if (facts.model === undefined || (text !== null && currentOf(text, models).model !== undefined)) return text
  const named = [facts.model, ...(facts.effort ? [`effort ${facts.effort}`] : [])]
  if (text === null || text.trim() === '') return [folder, ...named].join(' | ')
  const lines = text.split('\n')
  // One that names the effort alone keeps its own.
  const own = currentOf(text, models).effort === undefined ? named : named.slice(0, 1)
  return [[lines[0]!, ...own].join(' | '), ...lines.slice(1)].join('\n')
}

// What a press does: `args` go to /model or /effort, `pick` is what is marked at once.
export type Menu = 'model' | 'effort' | null
export type Action =
  | { kind: 'model' | 'effort'; args: string; pick: Pick }
  | { kind: 'menu'; menu: Menu }
  | { kind: 'compact' }
  | { kind: 'window' }
// `current` is what is in use, `idle` the other choices, `name` heads a row of a list, `advice` stands out.
export type Item = { text: string; tone: 'current' | 'idle' | 'name' | 'rule' | 'advice'; key?: string; action?: Action }

const RULE: Item = { text: ' │ ', tone: 'rule' }

// Full ids alone: what a plain name stands for depends on the version of Claude Code.
const modelItem = (model: string, version: string, text: string, isCurrent: boolean): Item => ({
  text: ` ${text} `,
  tone: isCurrent ? 'current' : 'idle',
  key: `model:${model}:${version}`,
  action: { kind: 'model', args: `claude-${model}-${version.replace('.', '-')}`, pick: { model, version } },
})

// The list under a button, row by row: a model with its versions, or an effort. All rows are
// of one width, as blanks are to be drawn over what is below.
export const menuOf = (pick: Pick, menu: 'model' | 'effort', models: Models = BUILT_IN): Item[][] => {
  const rows = menu === 'effort'
    ? EFFORTS.map((effort): Item[] => {
      const isCurrent = pick.effort === effort
      return [
        { text: isCurrent ? ' ●' : '  ', tone: 'current' },
        { text: ` ${effort.padEnd(7)}`, tone: isCurrent ? 'current' : 'idle', key: `effort:${effort}`, action: { kind: 'effort', args: effort, pick: { effort } } },
      ]
    })
    : Object.entries(models).map(([model, all]): Item[] => {
      // The one in use is always there.
      const isListed = pick.model !== model || !pick.version || all.includes(pick.version)
      const shown = isListed ? all : [...all.slice(0, PER_MODEL - 1), pick.version!]
      const room = Math.max(...Object.keys(models).map(name => name.length))
      return [
        // The name alone stands for the newest version.
        { ...modelItem(model, all[0]!, model.padEnd(room), false), key: `model:${model}`, tone: pick.model === model ? 'current' : 'name' },
        ...shown.map(v => modelItem(model, v, v.padEnd(4), pick.model === model && pick.version === v)),
      ]
    })
  const width = Math.max(...rows.map(itemsWidth))
  return rows.map(row => [...row, { text: ' '.repeat(width - itemsWidth(row)), tone: 'name' as const }])
}

// Its sign stands in place of the upper right corner of an open list, and the blank after
// it is pressed too: one cell is hard to hit.
export const CLOSE: Item = { text: ' ✕ ', tone: 'idle', key: 'close', action: { kind: 'menu', menu: null } }

// The row of the status line: the model and the effort in use, each opening its list below.
// The first has no blank before it: the rows of the status line share one left edge.
export const itemsOf = (pick: Pick, open: Menu = null, isCompactAdvised = false): Item[] => {
  const opener = (menu: 'model' | 'effort', text: string | undefined): Item => ({
    text: `${menu === 'model' ? '' : ' '}${text ?? menu} ${open === menu ? '▴' : '▾'} `, tone: text ? 'current' : 'idle',
    key: `menu:${menu}`, action: { kind: 'menu', menu: open === menu ? null : menu },
  })
  return [
    opener('model', pick.model && [pick.model, pick.version].filter(Boolean).join(' ')),
    RULE,
    opener('effort', pick.effort),
    RULE,
    ...(isCompactAdvised ? [{ text: ' /compact ', tone: 'advice', key: 'compact', action: { kind: 'compact' } } as Item, RULE] : []),
    // Not ⚙: that one is an emoji, drawn in its own colors, so it is lost on the fill under
    // the pointer. Two spaces after, as fonts may draw the sign wider than its cell.
    { text: ` ${settings.signs.window}  `, tone: 'idle', key: 'window', action: { kind: 'window' } },
  ]
}

export const itemsWidth = (items: readonly Item[]): number => items.reduce((sum, i) => sum + cellWidth(i.text), 0)

// Where the row lies over the status line: `left` cells in, on row `row` of its text, and
// `width` cells wide.
export type Place = { left: number; row: number; width: number }

// The status line without the model and effort it names, and the place that frees: after
// what stays, or, where that is too narrow and `hasSpareRow`, on a line of its own below.
// Null when the line names no model or the buttons do not fit.
export const makeRoom = (text: string, columns: number, models: Models = BUILT_IN, hasSpareRow = false): { text: string; place: Place } | null => {
  const pattern = modelPattern(models)
  const lines = text.split('\n').map(line => line.split(' | '))
  const row = lines.findIndex(parts => parts.some(p => pattern.test(plainOf(p).trim())))
  if (row === -1) return null
  const kept = lines.map(parts => parts.filter(p => !pattern.test(plainOf(p).trim()) && !EFFORT.test(plainOf(p).trim())).join(' | '))
  const used = cellWidth(plainOf(kept[row]!))
  const left = used === 0 ? 0 : used + 3
  // As wide as it gets, so that a switch never changes the room.
  const width = itemsWidth(itemsOf({ model: 'sonnet', version: '5.10', effort: 'medium' }, null, true))
  if (left + width <= columns) return { text: kept.join('\n'), place: { left, row, width } }
  if (!hasSpareRow || width > columns) return null
  return { text: kept.toSpliced(row + 1, 0, ' ').join('\n'), place: { left: 0, row: row + 1, width } }
}
