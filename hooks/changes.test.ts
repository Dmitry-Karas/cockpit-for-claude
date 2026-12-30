import { expect, test } from 'claude-code/testing'

import { type Snapshot, changedBetween, changedByTools, filesOf, filesText, mergeChanged, namesOf, statOf } from './changes'
import { toastScript } from './notify'

const snap = (stat: string, untracked = ''): Snapshot => ({ root: '/p', revision: 'abc', branch: 'main', stat: statOf(stat), untracked: namesOf(untracked) })

test('git’s counts are read, tabs in a name and binary files too', () => {
  expect([...statOf('1\t2\ta b.ts\0-\t-\tx.png\x003\t0\tq\tw\0')]).toEqual([
    ['a b.ts', { added: 1, removed: 2 }], ['x.png', { added: 0, removed: 0 }], ['q\tw', { added: 3, removed: 0 }],
  ])
})

test('only what the turn changed is counted', () => {
  const changed = changedBetween(snap('5\t1\told\x002\t0\tmore\0', 'was\0'), snap('5\t1\told\x006\t1\tmore\x004\t0\tnew\0', 'was\0made\0'))
  expect(changed).toEqual({ changed: [{ path: 'more', added: 4, removed: 1 }, { path: 'new', added: 4, removed: 0 }], created: ['made'] })
})

test('edits are counted by the tools, one file once', () => {
  const edit = (file_path: string) => ({ tool: 'Edit', input: { file_path }, result: { structuredPatch: [{ lines: ['-a', '+b'] }] } })
  const write = { tool: 'Write', input: { file_path: '/q/n' }, result: { type: 'create', content: 'a\nb\n', structuredPatch: [] } }
  expect(changedByTools([edit('/q/a'), edit('/q/a'), write, { ...edit('/q/bad'), isError: true }])).toEqual([{ path: '/q/a', added: 2, removed: 2 }, { path: '/q/n', added: 2, removed: 0 }])
})

test('an edit git sees no difference in is still counted, one it sees is counted once', () => {
  const file = (path: string, added = 1) => ({ path, added, removed: 1 })
  expect(mergeChanged([file('a', 5)], [file('/p/a'), file('/p/same'), file('/q/x')], '/p')).toEqual([file('a', 5), file('same'), file('/q/x')])
  expect(mergeChanged([], [file('/p/a')], null)).toEqual([file('/p/a')])
})

test('the totals, and the largest change first', () => {
  const files = filesOf([{ path: 'a', added: 1, removed: 0 }, { path: 'b', added: 3, removed: 2 }], true)
  expect(filesText(files)).toBe('2 files +4 −2')
  expect(files.list.map(f => f.path)).toEqual(['b', 'a'])
})

test('words of a notification never reach PowerShell as code', () => {
  const script = toastScript("a'; rm x", 'déjà $(calc)')
  for (const part of ["rm x", 'calc', 'déjà']) expect(script).not.toContain(part)
  expect(/^[\x20-\x7e]+$/.test(script)).toBe(true)
})
