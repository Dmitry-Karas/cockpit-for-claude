import { expect, test } from 'claude-code/testing'

import { bar, clock, duration, keepEstimate, projectedOf, report, runsOutAt, spark, timeLeft, toUsage, turnLine, turnsLeft } from './meter'
import { currentOf, itemsOf, itemsWidth, makeRoom, menuOf, modelsOf } from './switcher'
import { capsuleColors, contextState, limitState, usageRow, usageRows } from './capsules'

// The tests run in UTC.
const NOW = Date.parse('2026-12-25T16:00:00Z')
const HOUR = 3_600_000
const five = (percent: number, leftHours: number) => ({ kind: 'five_hour', percent, resetsAt: NOW + leftHours * HOUR })
const text = (line: { text: string }[]) => line.map(s => s.text).join('')
// The words alone, without the room between them.
const words = (line: { text: string }[]) => text(line).replace(/[ ▆]+/g, ' ')
const usage = { context: 42, tokens: 84_000, window: 200_000, limits: [five(40, 1), { kind: 'seven_day', percent: 20, resetsAt: NOW + 48 * HOUR }] }

test('bar and spark', () => {
  expect(bar(42, 10)).toBe('━━━━──────')
  expect(bar(1, 10)).toBe('━─────────')
  expect(bar(140, 4)).toBe('━━━━')
  expect(spark([0, 50, 100])).toBe('▁▅█')
})

test('clock speaks local time and names another day', () => {
  expect(clock(NOW, NOW)).toBe('16:00')
  expect(clock(NOW + 48 * HOUR, NOW)).toBe('Sun 16:00')
})

test('a forecast only when the pace is too fast and the window old enough', () => {
  // 80% in 2 of 5 hours: 100% after 2.5 hours, half an hour from now.
  expect(runsOutAt(five(80, 3), NOW)).toBe(NOW + HOUR / 2)
  expect(runsOutAt(five(40, 1), NOW)).toBeNull()
  expect(runsOutAt(five(30, 4.9), NOW)).toBeNull()
  expect(runsOutAt(five(100, 3), NOW)).toBeNull()
})

const P = { dark: capsuleColors('dark'), light: capsuleColors('light') }
const full = { ...usage, cacheUntil: null }
const only = (limit: ReturnType<typeof five>) => ({ ...full, context: null, limits: [limit] })
test('one row that never outgrows the terminal, shorter as it narrows', () => {
  for (const scheme of ['dark', 'light'] as const) {
    for (let columns = 44; columns < 160; columns += 9) expect(text(usageRow(full, NOW, columns, P[scheme])).length <= columns).toBe(true)
  }
  const row = (columns: number) => text(usageRow(full, NOW, columns, P.dark)).replace(/[ ▆]+/g, ' ').trim()
  for (const columns of [160, 110]) expect(row(columns)).toBe('ctx 42% 84k 5h 40% → 50% · resets 17:00 7d 20% → 28% · resets Sun 16:00')
  expect(row(65)).toBe('ctx 42% 84k 5h 40% → 50% 7d 20% → 28%')
  expect(row(44)).toBe('ctx 42% 84k 5h 40% → 50% 7d 20% → 28%')
  expect(row(36)).toBe('ctx 42% 5h 40% 7d 20%')
})

test('every meter has one shape, and its figure the color of its bar', () => {
  const row = usageRow({ ...full, context: 65 }, NOW, 150, P.dark)
  expect(text(row).match(/▆+/g)?.map(bar => bar.length)).toEqual([20, 20, 20])
  expect(row.filter(c => c.isBold).map(c => [c.text, c.color])).toEqual([['65%', P.dark.warn], ['40%', P.dark.ok], ['20%', P.dark.ok]])
  // One left edge with the lines above.
  expect(text(row)).toMatch(/^ctx/)
})

test('a forecast is given as soon as there is a pace to tell it by', () => {
  const week = (percent: number, leftHours: number) => words(usageRow(only({ kind: 'seven_day', percent, resetsAt: NOW + leftHours * HOUR }), NOW, 70, P.dark))
  expect(week(15, 2)).toContain('15% → 15% · resets 18:00')
  expect(week(20, 48)).toContain('20% → 28% · resets Sun 16:00')
  expect(week(1, 167.9)).toContain('1% · resets')
})

// The one bar of a row of the column: its cells used, still to be used by the reset, and free.
const barOf = (limit: ReturnType<typeof five>) => {
  const row = usageRows({ ...usage, limits: [limit] }, NOW, 125, P.dark, false, [], 4)[1]!
  const state = limitState(limit, NOW)
  return [P.dark[state], P.dark.ahead[state], P.dark.track].map(color =>
    row.filter(c => c.text.startsWith('▆') && c.color === color).reduce((n, c) => n + c.text.length, 0))
}

test('a bar is filled to what is used, darker to where the pace leads, and has no other colors', () => {
  // At 1 hour of 5 left 40% leads to 50%; at 3 hours left 80% runs out.
  expect(barOf(five(40, 1))).toEqual([20, 5, 25])
  expect(barOf(five(80, 3))).toEqual([40, 10, 0])
  expect(barOf(five(20, 2.5))).toEqual([10, 10, 30])
  // No pace yet.
  expect(barOf(five(20, 4.9))).toEqual([10, 0, 40])
  // The least use is seen, and only the whole of it fills the bar.
  expect([0, 0.2, 99.9, 100].map(percent => barOf(five(percent, 4.9))[0])).toEqual([0, 1, 49, 50])
})

test('the facts after a figure are told apart: the forecast by its color, the others by a dot', () => {
  const row = usageRows({ ...usage, cacheUntil: NOW + 48 * 60_000 }, NOW, 80, P.dark, false, [], 4)[1]!
  expect(text(row)).toMatch(/ 40% → 50% · resets 17:00 · cache 48m$/)
  expect(row.find(c => c.text === ' → 50%')?.color).toBe(P.dark.aheadText.ok)
  // On a dark page it is the very color of its part of the bar.
  expect(P.dark.aheadText).toEqual(P.dark.ahead)
})

test('a forecast is seen in a short bar too', () => {
  const ahead = (percent: number) => usageRows({ ...usage, limits: [five(percent, 1)] }, NOW, 48, P.dark, false, [], 4)[1]!.some(c => c.text.startsWith('▆') && c.color === P.dark.ahead.ok)
  // At 1 hour of 5 left: 24% leads to 30%, 8% to 10%.
  expect([ahead(24), ahead(8)]).toEqual([true, false])
})

test('a limit names what the pace leads to, and at what hour', () => {
  const row = (percent: number, left: number) => words(usageRow(only(five(percent, left)), NOW, 80, P.dark))
  expect(row(80, 3)).toContain('80% → 100% at 16:30 · resets 19:00')
  expect(row(72, 1)).toContain('72% → 90% · resets 17:00')
  expect(row(100, 1)).toMatch(/100% · resets 17:00$/)
})

test('green lasts, yellow is close, red runs out', () => {
  const [ok, warn, bad] = ['ok', 'warn', 'bad']
  const color = (percent: number, left: number) => limitState(five(percent, left), NOW)
  expect(color(40, 1)).toBe(ok)
  expect(color(68, 1)).toBe(ok)
  expect(color(72, 1)).toBe(warn)
  expect(color(80, 1)).toBe(warn)
  expect(color(88, 1)).toBe(bad)
  expect(color(100, 1)).toBe(bad)
  // Too fast, yet little is spent.
  expect(color(45, 3)).toBe(warn)
  // Too early for a forecast.
  expect(color(10, 4.9)).toBe(ok)
  expect([12, 59, 60, 74, 75, 95].map(p => contextState(p))).toEqual([ok, ok, warn, warn, bad, bad])
})

test('a colored figure is readable', () => {
  const luminance = (hex: string) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  for (const [scheme, page] of [['dark', '#1e1e1e'], ['light', '#ffffff']] as const) {
    for (const color of [P[scheme].chosen, P[scheme].text.warn, P[scheme].text.bad]) {
      const [hi = 0, lo = 0] = [luminance(color), luminance(page)].sort((x, y) => y - x)
      expect([color, (hi + 0.05) / (lo + 0.05) >= 4.5]).toEqual([color, true])
    }
    for (const color of Object.values(P[scheme].aheadText)) {
      const [hi = 0, lo = 0] = [luminance(color), luminance(page)].sort((x, y) => y - x)
      expect([color, (hi + 0.05) / (lo + 0.05) >= 3]).toEqual([color, true])
    }
    const { hover, chosen, text } = P[scheme]
    for (const pair of [[chosen, hover.chosen], [text.bad, hover.bad]] as [string, string][]) {
      const [hi = 0, lo = 0] = pair.map(luminance).sort((x, y) => y - x)
      expect([pair, (hi + 0.05) / (lo + 0.05) >= 4]).toEqual([pair, true])
    }
  }
})

test('a week that runs out names the day', () => {
  const week = text(usageRow(only({ kind: 'seven_day', percent: 80, resetsAt: NOW + 48 * HOUR }), NOW, 80, P.dark))
  expect(week).toMatch(/80% → 100% at \w{3} \d\d:\d\d · resets Sun 16:00/)
})

test('on one row the turns stand by the context and the cache by the first limit, which stays the longest', () => {
  const row = (minutes: number, columns = 170, history = [30, 34, 38, 42]) => usageRow({ ...usage, cacheUntil: NOW + minutes * 60_000 }, NOW, columns, P.dark, true, history)
  expect(words(row(48))).toBe('ctx 42% 84k · ~9 turns to /compact 5h 40% → 50% · resets 17:00 · cache 48m 7d 20% → 28% · resets Sun 16:00')
  expect(row(8).find(c => c.text === 'cache 8m')?.color).toBe(P.dark.text.warn)
  expect(words(row(-1, 150, []))).toContain('resets 17:00 · cache expired')
  for (let columns = 44; columns < 220; columns += 7) expect(text(row(48, columns)).length <= columns).toBe(true)
  // Where one fits it is the cache; the least room is for the meters.
  expect(words(row(48, 125))).toContain('cache 48m')
  expect(words(row(48, 125))).not.toContain('turns')
  expect(words(row(48, 60))).not.toMatch(/cache|turns/)
  // No limits: the cache is by the context.
  expect(words(usageRow({ ...usage, limits: [], cacheUntil: NOW + 48 * 60_000 }, NOW, 80, P.dark))).toMatch(/^ctx 42% 84k · cache 48m$/)
  // No lines to run into those of the row above.
  for (const columns of [170, 125, 60, 44, 30]) expect(text(row(48, columns))).not.toContain('│')
})

test('the turns to /compact follow the pace since the last compaction', () => {
  expect(turnsLeft([10, 20, 30], 30)).toBe(5)
  expect(turnsLeft([10, 40, 70, 12, 16, 20], 20)).toBe(14)
  expect(turnsLeft([10, 20], 20)).toBeNull()
  expect(turnsLeft([20, 20, 20], 20)).toBeNull()
  expect(turnsLeft([10, 10.1, 10.2], 10.2)).toBeNull()
  expect(turnsLeft([60, 70, 80], 80)).toBeNull()
})

test('time left', () => {
  expect(timeLeft(125 * 60_000)).toBe('2h 5m')
  expect(timeLeft(30_000)).toBe('1m')
})

test('a full context suggests /compact, a passed reset hides the window', () => {
  const row = text(usageRow({ ...full, context: 80, limits: [five(40, -1)] }, NOW, 50, P.dark))
  expect(row).toContain('84k · /compact')
  expect(row).not.toContain('5h')
})

test('a full context keeps its tokens where /compact does not fit, or a button has it', () => {
  const full80 = { ...full, context: 80 }
  const row = (columns: number, isNamed?: boolean) => text(usageRow(full80, NOW, columns, P.dark, isNamed))
  expect(row(110)).toContain('84k · /compact')
  expect(row(110, false)).toContain('84k')
  expect(row(110, false)).not.toContain('/compact')
  expect(row(80)).toContain('84k')
  for (let columns = 44; columns < 160; columns += 9) expect(row(columns).length <= columns).toBe(true)
})

test('the turn line is short', () => {
  expect(duration(3_720_000)).toBe('1h 2m')
  expect(text(turnLine({ ms: 134_000, tools: 12, errors: 1, isAborted: false }))).toBe('✓ done · 2m 14s · 12 tools · 1 error')
  expect(text(turnLine({ ms: 5_000, tools: 0, errors: 0, isAborted: true }))).toBe('■ stopped · 5s')
})

test('the fill is measured against the compaction size once it is known', () => {
  const measured = { context: { tokens: 100_000, percent: 10, window: 1_000_000 }, rateLimits: [] }
  expect(toUsage(measured, null).context).toBe(10)
  expect(toUsage(measured, 400_000).context).toBe(25)
})

test('before the first reply the breakdown gives an estimate, and a reply replaces it', () => {
  const breakdown = { totalTokens: 24_000, rawMaxTokens: 200_000 }
  const cold = toUsage({ context: { window: 1_000_000, breakdown }, rateLimits: [] }, null)
  expect(cold).toMatchObject({ context: 12, tokens: 24_000, window: 200_000, isEstimate: true })
  expect(words(usageRow(cold, NOW, 40, P.dark))).toBe('ctx ~12% 24k')
  expect(usageRow(cold, NOW, 40, P.dark).filter(c => c.isBold).map(c => c.text).join('')).toBe('~12%')
  expect(report(cold, [], [], NOW)).toContain('~24k of 200k · estimate until the first reply')

  const none = toUsage({ context: { window: 1_000_000 }, rateLimits: [] }, 200_000)
  expect(keepEstimate(cold, none)).toMatchObject({ context: 12, isEstimate: true })
  const real = toUsage({ context: { tokens: 30_000, window: 1_000_000, breakdown }, rateLimits: [] }, 200_000)
  expect(real.isEstimate).toBeUndefined()
  expect(keepEstimate(cold, real)).toEqual(real)
  expect(keepEstimate(real, none).context).toBeNull()
})

test('the report without data says so', () => {
  expect(report({ context: null, tokens: null, window: 200_000, limits: [] }, [], [], NOW)).toContain('No figures yet')
})

test('the current model and effort are read off the status line', () => {
  expect(currentOf('\x1b[36mopus 9\x1b[0m-app | Sonnet 5.5 | effort xhigh | ctx 4%')).toEqual({ model: 'sonnet', version: '5.5', effort: 'xhigh' })
  expect(currentOf('dir')).toEqual({ model: undefined, version: undefined, effort: undefined })
})

const shownText = (items: { text: string }[]) => items.map(i => i.text).join('').replace(/ +/g, ' ').trim()

test('the row names the model and the effort in use, and /compact when it is due', () => {
  const pick = { model: 'opus', version: '5.5', effort: 'high' }
  expect(shownText(itemsOf(pick))).toBe('opus 5.5 ▾ │ high ▾ │ ⛭')
  expect(shownText(itemsOf(pick, null, true))).toBe('opus 5.5 ▾ │ high ▾ │ /compact │ ⛭')
  expect(shownText(itemsOf({}))).toBe('model ▾ │ effort ▾ │ ⛭')
  // Open, a button points up and closes its list.
  const open = itemsOf(pick, 'effort')
  expect(shownText(open)).toBe('opus 5.5 ▾ │ high ▴ │ ⛭')
  expect(open.find(i => i.key === 'menu:effort')?.action).toEqual({ kind: 'menu', menu: null })
})

test('the list under a button has a row for each model or effort, all of one width', () => {
  const rows = menuOf({ model: 'opus', version: '4.8' }, 'model')
  expect(rows.map(shownText)).toEqual(['fable 5.2 5.1 5', 'opus 5.6 5.5 5 4.8', 'sonnet 5.6 5.5 5 4.6', 'haiku 5.5 4.5'])
  const args = (key: string) => { const a = rows.flat().find(i => i.key === key)?.action; return a?.kind === 'model' ? a.args : undefined }
  expect(args('model:opus:5.6')).toBe('claude-opus-5-6')
  expect(args('model:sonnet:5')).toBe('claude-sonnet-5')
  // A name alone is its newest version.
  expect(['fable', 'opus', 'haiku'].map(name => args(`model:${name}`))).toEqual(['claude-fable-5-2', 'claude-opus-5-6', 'claude-haiku-5-5'])
  expect(rows.flat().filter(i => i.tone === 'current').map(i => i.key)).toEqual(['model:opus', 'model:opus:4.8'])
  // One in use that is not offered any more stays.
  expect(shownText(menuOf({ model: 'opus', version: '4.1' }, 'model')[1]!)).toBe('opus 5.6 5.5 5 4.1')

  const efforts = menuOf({ effort: 'high' }, 'effort')
  expect(efforts.map(shownText)).toEqual(['low', 'medium', '● high', 'xhigh', 'max'])
  for (const list of [rows, efforts]) expect(new Set(list.map(itemsWidth)).size).toBe(1)
})

test('the row fits the room the status line makes, whatever it shows', () => {
  const line = '\x1b[32m➜\x1b[0m  dir | Opus 5.6 | effort medium'
  const kept = '\x1b[32m➜\x1b[0m  dir'
  for (const columns of [140, 90, 60]) expect(makeRoom(line, columns)).toMatchObject({ text: kept, place: { left: 9, row: 0 } })
  expect(makeRoom('dir', 140)).toBeNull()
  expect(makeRoom('dir\nOpus 5.6', 140)?.place).toMatchObject({ left: 0, row: 1 })
  // A long branch: the buttons go to a line of their own, if there is a row for it.
  const long = `dir git:(${'b'.repeat(50)}) | Opus 5.6 | effort medium`
  expect(makeRoom(long, 98)).toBeNull()
  expect(makeRoom(long, 98, undefined, true)).toMatchObject({ text: `dir git:(${'b'.repeat(50)})\n `, place: { left: 0, row: 1 } })
  for (let columns = 44; columns < 130; columns += 3) {
    const place = makeRoom(line, columns, undefined, true)?.place
    if (!place) continue
    expect(place.left + place.width <= columns).toBe(true)
    for (const model of ['fable', 'opus', 'sonnet', 'haiku'])
      expect(itemsWidth(itemsOf({ model, version: '5.5', effort: 'medium' }, 'model', true)) <= place.width).toBe(true)
  }
})

test('a new version and a new model come from Anthropic’s page by themselves', () => {
  const row = (id: string, state = 'Active') => `| ${id} | ${state} | N/A | Not sooner than May 1, 2028 |`
  const page = [
    '## Model status', '| API model name | Current state |', '| :---- | :---- |',
    row('claude-mythos-5-2'), row('claude-saga-1'), row('claude-opus-5'), row('claude-opus-5-10'), row('claude-opus-5-6'),
    row('claude-opus-4-5-20251101', 'Deprecated'), row('claude-sonnet-6'), row('claude-sonnet-4-5-20250929', 'Retired'),
    row('claude-haiku-4-5-20251001'),
  ].join('\n')
  const models = modelsOf(page)!
  expect(models).toEqual({ opus: ['5.10', '5.6', '5'], sonnet: ['6'], haiku: ['4.5'], saga: ['1'] })
  expect(Object.keys(models)).toEqual(['opus', 'sonnet', 'haiku', 'saga'])
  expect(currentOf('dir | Saga 1 | effort low', models)).toEqual({ model: 'saga', version: '1', effort: 'low' })
  expect(shownText(menuOf({ model: 'saga', version: '1' }, 'model', models).flat())).toBe('opus 5.10 5.6 5 sonnet 6 haiku 4.5 saga 1')
  // Not the table any more: nothing is taken from it.
  expect(modelsOf('<html>moved</html>')).toBeNull()
})

test('each width has its layout: a row when wide, else a column with bars of one length', () => {
  const rows = (columns: number, maxRows = 4) =>
    usageRows({ ...usage, cacheUntil: NOW + 48 * 60_000 }, NOW, columns, P.dark, false, [30, 34, 38, 42], maxRows)
  expect([170, 154, 100, 72, 60, 48, 46].map(columns => rows(columns).length)).toEqual([1, 3, 3, 3, 3, 3, 4])
  const parts = ['42% 84k', '40% → 50% · resets 17:00', '20% → 28% · resets Sun 16:00', 'cache 48m', '~9 turns to /compact']
  const wrong: number[] = []
  for (let columns = 200; columns >= 48; columns--) {
    const drawn = rows(columns)
    const all = drawn.map(words).join('\n')
    const bars = drawn.flatMap(row => text(row).match(/▆+/g) ?? [])
    if (!parts.every(part => all.includes(part)) || drawn.some(row => text(row).length > columns) || bars.length !== 3 || new Set(bars).size > 1) wrong.push(columns)
  }
  expect(wrong).toEqual([])
  // Without the fourth row the cache stays.
  expect(rows(46, 3)).toHaveLength(3)
  expect(rows(46, 3).map(text).join()).toContain('cache 48m')
})

test('nothing of a column fills its row, so that the bars stand apart, and the figures stand in line', () => {
  for (const columns of [48, 60, 80, 110, 154]) {
    const drawn = usageRows(usage, NOW, columns, P.dark, false, [], 4)
    expect(drawn.flat().some(c => c.background !== undefined)).toBe(false)
    expect(new Set(drawn.map(row => text(row).indexOf('%'))).size).toBe(1)
    expect(drawn.every(row => /▆ \d/.test(text(row)))).toBe(true)
    // Lines one under another would run into one.
    expect(drawn.map(text).join()).not.toContain('│')
  }
})

test('in a column the turns to /compact stand by the context, the cache by the first limit', () => {
  const rows = (columns: number, history = [30, 34, 38, 42]) => usageRows({ ...usage, cacheUntil: NOW + 48 * 60_000 }, NOW, columns, P.dark, false, history, 4).map(text)
  expect(rows(80)[0]).toMatch(/^ctx .*~9 turns to \/compact$/)
  expect(rows(80)[1]).toMatch(/^5h .*cache 48m$/)
  // The cache keeps its place where there are no turns to tell.
  expect(rows(80, [])[1]).toMatch(/^5h .*cache 48m$/)
})

test('with no rows to spare one row keeps what fits, and fewer rows are never exceeded', () => {
  for (const maxRows of [1, 2, 3]) {
    for (let columns = 30; columns < 160; columns += 9) {
      const drawn = usageRows({ ...usage, cacheUntil: NOW + 48 * 60_000 }, NOW, columns, P.dark, true, [30, 34, 38, 42], maxRows)
      expect(drawn.length <= maxRows).toBe(true)
      expect(drawn.every(row => text(row).length <= columns)).toBe(true)
    }
  }
  expect(usageRows({ context: null, tokens: null, window: 0, limits: [] }, NOW, 80, P.dark, true, [], 4)).toEqual([])
})
