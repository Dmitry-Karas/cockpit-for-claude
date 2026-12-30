import { expect, mock, test } from 'claude-code/testing'

import { mergeChanged } from './changes'
import { describe as describeCall } from './live'
import { clock, setZoneShift } from './meter'
import { appleNotice } from './notify'
import { pieces } from './offers'
import { parse, spans } from './parse'
import { baseName, insideOf, linkOf, resolvePath } from './paths'
import { riskOf } from './risk'
import { applySettings, wordsOf } from './settings'
import { STYLE_NAMES } from './styles'
import { nameOfModel, withModel } from './switcher'
import { styleOfLetter } from './window'

// --- paths ---

test('paths are joined on every system', () => {
  expect(resolvePath('/home/u/p', 'src/../a.ts')).toBe('/home/u/p/a.ts')
  expect(resolvePath('C:\\Users\\u\\p', 'src\\..\\a.ts')).toBe('C:/Users/u/p/a.ts')
  expect(resolvePath('C:\\p', 'src/a.ts')).toBe('C:/p/src/a.ts')
  expect(resolvePath('C:\\p', 'd:\\x\\a.ts')).toBe('D:/x/a.ts')
  expect(resolvePath('\\\\server\\share\\p', 'a.ts')).toBe('//server/share/p/a.ts')
  // Elsewhere a backslash is a character of the name.
  expect(resolvePath('/p', 'a\\b.ts')).toBe('/p/a\\b.ts')
  expect(baseName('C:\\Users\\u\\my-app')).toBe('my-app')
  expect(baseName('/home/u/my-app/')).toBe('my-app')
})

test('a path is told to be in a folder or not, on Windows whatever the case', () => {
  expect(insideOf('/p', '/p/src/a.ts')).toBe('src/a.ts')
  expect(insideOf('/p', '/pq/a.ts')).toBeUndefined()
  expect(insideOf('C:/p', 'c:\\P\\src\\a.ts')).toBe('src/a.ts')
  expect(insideOf('C:\\p', 'D:\\p\\a.ts')).toBeUndefined()
  expect(insideOf('/p', '/P/a.ts')).toBeUndefined()
})

test('links open a file on every system', () => {
  expect(linkOf('/p/a.ts', ':12', 'vscode', null)).toBe('vscode://file/p/a.ts:12')
  expect(linkOf('C:/p/a.ts', ':12', 'vscode', null)).toBe('vscode://file/C:/p/a.ts:12')
  expect(linkOf('/p/a.ts', ':12', 'cursor', 'Ubuntu')).toBe('cursor://vscode-remote/wsl+Ubuntu/p/a.ts:12')
  expect(linkOf('/p/my file#1.ts', ':12', 'file', null)).toBe('file:///p/my%20file%231.ts')
  expect(linkOf('C:/p/a.ts', '', 'file', null)).toBe('file:///C:/p/a.ts')
  expect(linkOf('//server/share/a.ts', '', 'file', null)).toBe('file://server/share/a.ts')
  expect(linkOf('/p/a.ts', '', 'file', 'Ubuntu')).toBe('file://wsl.localhost/Ubuntu/p/a.ts')
})

test('a reply’s Windows paths are found, in code and out of it', () => {
  const paths = (text: string) => spans(text).flatMap(n => (n.kind === 'path' ? [[n.path, n.line]] : []))
  expect(paths('see C:\\Users\\u\\a.ts:12 now')).toEqual([['C:\\Users\\u\\a.ts', 12]])
  expect(paths('see `C:\\My Files\\a b.ts:3`')).toEqual([['C:\\My Files\\a b.ts', 3]])
  expect(paths('see `src\\app.ts`')).toEqual([['src\\app.ts', undefined]])
  expect(paths('see `\\d+\\.x` and `a\\b`')).toEqual([])
  expect(parse('x')).toHaveLength(1)
})

test('risks, changed files and calls know Windows paths', () => {
  expect(riskOf('Edit', { file_path: 'C:\\p\\a.ts' }, 'C:\\p')).toBeNull()
  expect(riskOf('Edit', { file_path: 'C:\\q\\a.ts' }, 'C:\\p')?.level).toBe('caution')
  expect(riskOf('PowerShell', { command: 'Remove-Item -Recurse x' }, 'C:\\p')?.level).toBe('danger')
  const file = { added: 1, removed: 0 }
  expect(mergeChanged([{ ...file, path: 'src/a.ts' }], [{ ...file, path: 'C:\\p\\src\\a.ts' }], 'C:/p')).toEqual([{ ...file, path: 'src/a.ts' }])
  expect(describeCall('Read', { file_path: 'C:\\p\\src\\a.ts' })).toBe('reading a.ts')
})

// --- the system ---

const PROGRAM = { macos: 'osascript', linux: 'notify-send', windows: 'powershell.exe', wsl: 'powershell.exe' } as const

for (const platform of ['macos', 'linux', 'windows', 'wsl'] as const) {
  test(`${platform}: a notification goes by its own program, and links open where they can`, async ($, on) => {
    const clock = mock.clock(on)
    mock.store(on)
    const ran: string[][] = []
    on('session.info', async () => ({ value: { transcriptPath: '', platform } }) as never)
    on('session.model', async () => ({ value: 'claude-opus-5-6' }) as never)
    on('session.cwd', async () => ({ value: platform === 'windows' ? 'C:\\u\\my-app' : '/u/my-app' }) as never)
    on('session.start', async () => ({ cwd: '/p' }) as never)
    on('session.state', async (_$, e) => ({ status: e.status }) as never)
    on('command.register', async (_$, e) => ({ value: { command: e.name } }) as never)
    on('fs.exists', async (_$, e) => ({ value: !String(e.path).startsWith('/Applications') }) as never)
    on('ui.notify', async () => ({ value: { isSent: false, reason: 'no-channel' } }) as never)
    on('process.run', async (_$, e) => { ran.push([...e.argv]); return { value: { exitCode: 1, stdout: '', stderr: '' } } as never })
    await $.session.start({ cwd: '/p', source: 'startup' } as never)
    await clock.advance(100)
    ran.length = 0
    await $.session.state({ status: 'waiting', waitingFor: 'input' } as never)
    await clock.advance(6000)
    expect(ran.map(argv => argv[0])).toEqual([PROGRAM[platform]])

    const ui = await $.ui.mount({ plugin: 'cockpit', surface: 'terminal', component: 'AssistantMessage', props: { text: 'See src/a.ts:3 now', isFirstOfReply: true } } as never)
    // No VS Code here.
    expect(String((await ui.find({ type: 'Link' }))?.props.href)).toBe(platform === 'windows' ? 'file:///C:/u/my-app/src/a.ts' : 'file:///u/my-app/src/a.ts')
    await ui.unmount()
  })
}

test('the words of a notification are arguments on macOS, never script', () => {
  const argv = appleNotice('a" & x', 'b')
  expect(argv.slice(-2)).toEqual(['a" & x', 'b'])
  expect(argv.slice(0, -2).join(' ')).not.toContain('& x')
})

test('where the terminal is in another zone than the person, the time is moved', () => {
  const at = Date.parse('2026-12-25T23:30:00Z')
  expect(clock(at, at)).toBe('23:30')
  setZoneShift(120)
  expect(clock(at, at)).toBe('01:30')
  expect(clock(at, at - 4 * 3_600_000)).toBe('Sat 01:30')
  setZoneShift(0)
})

// --- the status line of anyone ---

test('the model is read off its id', () => {
  expect(nameOfModel('claude-opus-5-6')).toBe('Opus 5.6')
  expect(nameOfModel('claude-haiku-4-5-20251001')).toBe('Haiku 4.5')
  expect(nameOfModel('claude-sonnet-5[1m]')).toBe('Sonnet 5')
  expect(nameOfModel('us.anthropic.claude-opus-4-20250514-v1:0')).toBe('Opus 4')
  expect(nameOfModel('gpt')).toBeUndefined()
})

test('a status line that names no model gets it, one that does stays as it is', () => {
  const facts = { model: 'Opus 5.6', effort: 'high' }
  expect(withModel(null, facts, 'my-app')).toBe('my-app | Opus 5.6 | effort high')
  expect(withModel('~/x main\nsecond', facts, 'x')).toBe('~/x main | Opus 5.6 | effort high\nsecond')
  expect(withModel('x | effort low', facts, 'x')).toBe('x | effort low | Opus 5.6')
  expect(withModel('x | Sonnet 5.5', facts, 'x')).toBe('x | Sonnet 5.5')
  expect(withModel(null, {}, 'x')).toBeNull()
})

test('with no status line of the person’s own the buttons are there, and learn the effort', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  on('session.model', async () => ({ value: 'claude-opus-5-6' }) as never)
  on('session.cwd', async () => ({ value: '/u/my-app' }) as never)
  on('session.start', async () => ({ cwd: '/p' }) as never)
  on('command.register', async (_$, e) => ({ value: { command: e.name } }) as never)
  on('command.run', { command: 'effort' }, async () => ({ text: '' }))
  await $.session.start({ cwd: '/p', source: 'startup' } as never)
  await clock.advance(100)
  const viewport = { columns: 120, rows: 40, isFullscreen: true }
  const line = await $.ui.mount({ plugin: 'cockpit', surface: 'terminal', component: 'StatusLine', viewport, props: { text: null, isManaged: false, isWorking: false, maxRows: 5, columns: 116 } } as never)
  await clock.advance(200)
  const ui = await $.ui.mount({ plugin: 'cockpit', surface: 'terminal', component: 'PromptHint', viewport, props: { isDraft: false, isWorking: false, hint: '' } } as never)
  const shown = async () => (await ui.findAll({ type: 'Button' })).map(b => b.text.trim())
  expect((await shown()).slice(0, 2)).toEqual(['opus 5.6 ▾', 'effort ▾'])
  await $.command.run({ command: 'effort', args: 'high' } as never)
  await clock.advance(300)
  expect((await shown()).slice(0, 2)).toEqual(['opus 5.6 ▾', 'high ▾'])
  await ui.unmount()
  await line.unmount()
})

// --- settings ---

test('words of another language offer code to copy', () => {
  const copies = (text: string) => pieces(spans(text)).flatMap(p => (p.copy === undefined ? [] : [p.copy]))
  expect(wordsOf('names: rama*; asks: escribe, teclea; or: o; x: y')).toEqual({ names: ['rama*'], asks: ['escribe', 'teclea'], or: ['o'] })
  expect(copies('Escribe `si` o `no`, ramas `x`')).toEqual([])
  applySettings({ words: 'names: rama*; asks: escribe; or: o' })
  expect(copies('Escribe `si` o `no`, ramas `x`')).toEqual(['si', 'no', 'x'])
  expect(copies('Type `yes` or `no`')).toEqual(['yes', 'no'])
  // Marks of a pattern are plain characters.
  applySettings({ words: 'names: a(b' })
  expect(copies('a `x`')).toEqual([])
  applySettings({})
})

test('a letter of another layout picks the style of its key', () => {
  expect(styleOfLetter('a', STYLE_NAMES)).toBeUndefined()
  // French: "q" is typed with the key of the Latin "a".
  applySettings({ layout: "azertyuiop^$qsdfghjklmwxcvbnù*,;:" })
  const own = styleOfLetter('q', STYLE_NAMES)
  expect(own).toBe(STYLE_NAMES['123456789a'.length - 1])
  applySettings({ layout: 'too short' })
  expect(styleOfLetter('q', STYLE_NAMES)).toBeUndefined()
  applySettings({})
})

test('plain signs take the place of those a font may lack', { options: { signs: 'plain' } }, async $ => {
  const ui = await $.ui.mount({ plugin: 'cockpit', surface: 'terminal', component: 'AssistantMessage', viewport: { columns: 100, rows: 40, isFullscreen: true }, props: { text: 'Run `npm test`', isFirstOfReply: true } } as never)
  const drawn = (await ui.findAll({ type: 'Text' })).map(t => t.text).join('')
  expect(drawn).toContain('□')
  expect(drawn).not.toContain('⧉')
  await ui.unmount()
})
