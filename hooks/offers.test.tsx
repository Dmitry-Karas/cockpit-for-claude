import { expect, test } from 'claude-code/testing'

import { commandOf, isValue, pieces, units } from './offers'
import { plainText, spans } from './parse'

const copies = (text: string) => pieces(spans(text)).flatMap(p => (p.copy === undefined ? [] : [p.copy]))

const FULL = { component: 'AssistantMessage', plugin: 'cockpit', surface: 'terminal', viewport: { columns: 100, rows: 40, isFullscreen: true } } as const

test('commands are told from other code', () => {
  for (const c of ['/clear', '/implement #234', '/mattpocock-skills:tdd', '! gcloud auth login', 'npm run dev', 'TZ=Europe/London node a.mjs', './verify.sh --quick', './verify.sh'])
    expect(commandOf(c)).toBe(c)
  expect(commandOf('$ npm test')).toBe('npm test')
  for (const c of ['useState', 'git', '!important', '/home/user/x', 'a b', 'src/app.ts', 'dev', 'git …', '! …']) expect(commandOf(c)).toBeUndefined()
})

test('code the reply asks to write is offered, words outside code are not', () => {
  expect(copies('Type `yes` or `no`.')).toEqual(['yes', 'no'])
  expect(copies('Type “yes” or “no”.')).toEqual([])
  expect(copies('If you agree, write **`continue`**')).toEqual(['continue'])
  expect(copies('Next `/clear`, then `/implement #234`.')).toEqual(['/clear', '/implement #234'])
  expect(copies('The “Save” button of the “List” tab, the field `name`')).toEqual([])
  expect(copies('I wrote “yes” into it')).toEqual([])
})

test('values are told from names in code', () => {
  for (const v of [
    'origin/dev', 'feat/new-form', '@scope/pkg', 'some-org/some-repo',
    '/home/user/x', '~/claude-mods', '~/claude-mods/cockpit', '.claude/', 'src/', 'E:\\work\\a', 'register.tsx', 'register.tsx:12', 'totals on 01.xlsx',
    'localhost:5173', '127.0.0.1:5173/page', 'dev--my-site.netlify.app', 'https://a.b/c', 'a@b.com',
  ]) expect([v, isValue(v)]).toEqual([v, true])
  for (const v of [
    'useState', 'name', 'restore', '~', 'ctx ~6%', '5h 30% → 75%', 'a === b', 'refreshData()', 'feat/<topic>', 'xhigh', '42', 'defaced', '/', 'x => y', 'node.kind',
    // Copied only where a word before names them.
    '818de23e', 'dev', 'HEAD~1', 'claude-opus-5-6', 'v2.1.358', 'SOME_CLIENT_ID', '--max-old-space-size=1024', 'TZ=Europe/London',
  ])
    expect([v, isValue(v)]).toEqual([v, false])
})

test('commits, branches, paths and links are offered, and what a word before names', () => {
  expect(copies('Merged into `dev` (commit `818de23e`), branch `feat/new-form` is gone, the field `name`.')).toEqual(['818de23e', 'feat/new-form'])
  expect(copies('Branch `snow` or `rain`, but not `useState`')).toEqual(['snow', 'rain'])
  expect(copies('File src/a/b.ts:12 and https://a.b/c, [here](https://d.e)')).toEqual(['src/a/b.ts:12', 'https://a.b/c', 'https://d.e'])
})

test('a table that fits only without icons keeps its borders', async $ => {
  const text = `| Commit | Branch |\n|---|---|\n| \`origin/dev\` | \`feat/new-form\` |`
  const draw = async (columns: number) => {
    const ui = await $.ui.mount({ ...FULL, viewport: { ...FULL.viewport, columns }, props: { text, isFirstOfReply: true } })
    const found = { buttons: (await ui.findAll({ type: 'Button' })).length, hasBorder: (await ui.find({ type: 'Text', text: /┬|│/ })) !== undefined }
    await ui.unmount()
    return found
  }
  const all = []
  for (let columns = 30; columns <= 70; columns += 1) all.push(await draw(columns))
  expect(all.at(-1)).toEqual({ buttons: 2, hasBorder: true })
  expect(all.some(a => a.buttons === 0 && a.hasBorder)).toBe(true)
})

test('units keep every character, and the mark after a command beside it', () => {
  const text = 'First `npm test`, then **bold words** end'
  const all = units(pieces(spans(text)))
  expect(all.flat().map(p => plainText([p.node])).join('')).toBe('First npm test, then bold words end')
  expect(all[1]?.map(p => plainText([p.node]))).toEqual(['npm test', ', '])
})

for (const [name, text, want] of [
  ['a line', 'Enter `/implement #234` now', '/implement #234'],
  ['a list item', '1. **`/clear`** — a clean chat', '/clear'],
  ['a table cell', '| Step | Command |\n|---|---|\n| a | `npm test` |\n| b | x |', 'npm test'],
] as const) {
  test(`${name}: the icon has no words and copies the text`, async ($, on) => {
    const copied: string[] = []
    on('ui.copy', async (_$, e) => {
      copied.push(e.text)
      return { value: { isCopied: true as const } }
    })
    const ui = await $.ui.mount({ ...FULL, props: { text, isFirstOfReply: true } })
    const buttons = await ui.findAll({ type: 'Button' })
    expect(buttons).toHaveLength(1)
    expect(await ui.find({ type: 'Text', text: /^ ?⧉ $/ })).toBeDefined()
    await ui.press({ key: buttons[0]?.key ?? '' })
    expect(copied).toEqual([want])
    await ui.unmount()
  })
}

test('the same command twice gives two icons with their own keys', async $ => {
  const ui = await $.ui.mount({ ...FULL, props: { text: '`/clear` and `/clear`', isFirstOfReply: true } })
  expect(new Set((await ui.findAll({ type: 'Button' })).map(b => b.key)).size).toBe(2)
  await ui.unmount()
})

test('where clicks do not work there are no icons', async $ => {
  const ui = await $.ui.mount({ ...FULL, viewport: { columns: 100, rows: 40, isFullscreen: false }, props: { text: 'Enter `/clear`\n\n> q', isFirstOfReply: true } })
  expect(await ui.findAll({ type: 'Button' })).toHaveLength(0)
  await ui.unmount()
})
