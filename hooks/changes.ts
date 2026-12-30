// What a turn changed on disk: plain functions over what git and the tools report.

import { counted } from './meter'
import { insideOf } from './paths'

type Counts = { added: number; removed: number }
export type Changed = Counts & { path: string }
// `list` holds the largest changes, `count` counts them all.
export type Files = Counts & { count: number; hasDiff: boolean; list: (Changed & { href?: string })[] }

// A repository at one moment: its lines against `revision`, and the files git does not know.
export type Snapshot = { root: string; revision: string; branch: string; stat: Map<string, Counts>; untracked: Set<string> }

// `git diff --numstat -z --no-renames`: "12\t3\tpath\0"; a binary file has "-" for counts.
export const statOf = (output: string): Map<string, Counts> => {
  const stat = new Map<string, Counts>()
  for (const row of output.split('\0')) {
    const [, added, removed, path] = /^(\d+|-)\t(\d+|-)\t([\s\S]+)$/.exec(row) ?? []
    if (path !== undefined) stat.set(path, { added: Number(added) || 0, removed: Number(removed) || 0 })
  }
  return stat
}

export const namesOf = (output: string): Set<string> => new Set(output.split('\0').filter(name => name !== ''))

// What differs between two snapshots measured against the same revision, so a commit made
// in between hides nothing. `created` are the new files, whose lines git does not count.
export const changedBetween = (before: Snapshot, after: Snapshot): { changed: Changed[]; created: string[] } => {
  const changed: Changed[] = []
  for (const path of new Set([...before.stat.keys(), ...after.stat.keys()])) {
    const was = before.stat.get(path) ?? { added: 0, removed: 0 }
    const is = after.stat.get(path) ?? { added: 0, removed: 0 }
    if (was.added === is.added && was.removed === is.removed) continue
    changed.push({ path, added: Math.max(0, is.added - was.added), removed: Math.max(0, is.removed - was.removed) })
  }
  return { changed, created: [...after.untracked].filter(path => !before.untracked.has(path)) }
}

type Use = { tool: string; input: Record<string, unknown>; result?: unknown; isError?: true }

// The files Edit and Write touched, by their full paths.
export const changedByTools = (uses: readonly Use[]): Changed[] => {
  const files = new Map<string, Changed>()
  for (const { tool, input, result, isError } of uses) {
    const path = input.file_path
    if ((tool !== 'Edit' && tool !== 'Write') || isError || typeof path !== 'string') continue
    const file = files.get(path) ?? { path, added: 0, removed: 0 }
    files.set(path, file)
    const record = (typeof result === 'object' && result !== null ? result : {}) as { type?: string; content?: string; structuredPatch?: { lines: string[] }[] }
    const patch = record.structuredPatch ?? []
    if (patch.length === 0 && record.type === 'create' && record.content) file.added += record.content.replace(/\n$/, '').split('\n').length
    for (const line of patch.flatMap(hunk => hunk.lines)) {
      if (line.startsWith('+')) file.added++
      else if (line.startsWith('-')) file.removed++
    }
  }
  return [...files.values()]
}

// What git saw in `root`, and what it cannot tell: files elsewhere, and an edit that left a
// file changed before the turn with the same number of lines.
export const mergeChanged = (inside: readonly Changed[], byTools: readonly Changed[], root: string | null): Changed[] => {
  const seen = new Set(inside.map(f => f.path))
  const rest = byTools
    .map(f => ({ ...f, path: (root === null ? undefined : insideOf(root, f.path)) ?? f.path }))
    .filter(f => !seen.has(f.path))
  return [...inside, ...rest]
}

// The files a list has room for.
const LISTED = 30

export const filesOf = (changed: readonly Changed[], hasDiff: boolean): Files => ({
  count: changed.length,
  added: changed.reduce((sum, f) => sum + f.added, 0),
  removed: changed.reduce((sum, f) => sum + f.removed, 0),
  hasDiff,
  list: [...changed].sort((a, b) => b.added + b.removed - a.added - a.removed).slice(0, LISTED),
})

export const filesText = ({ count, added, removed }: Files): string => `${counted(count, 'file')} +${added} −${removed}`
