import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { CodeEntry, StoredFiles, StoredTurn, StoredUsage } from '../types'
import { capsuleColors, usageRows } from './capsules'
import { type Files, type Snapshot, changedBetween, changedByTools, filesOf, filesText, mergeChanged, namesOf, statOf } from './changes'
import { agentsText, createTracker, kindOf, kindOfGroup, phaseText } from './live'
import { COMPACT_AT, type Tone, counted, duration, keepEstimate, report, toUsage, turnLine } from './meter'
import { baseName, isAbsolute, resolvePath } from './paths'
import { collectCodes, hrefOf, lines, refreshLinks, registerReply } from './reply'
import { riskOf } from './risk'
import { applySettings, settings } from './settings'
import { PARTS, currentLook, isOff } from './state'
import { DEFAULT_STYLE, type Look, STYLE_NAMES, STYLE_NOTES, isStyleName, schemeOf } from './styles'
import { findZone, systemNotify } from './system'
import { type Action, BUILT_IN, CLOSE, EFFORTS, type Item, type Menu, type Pick, type Place, MODELS_URL, currentOf, isModels, itemsOf, itemsWidth, makeRoom, menuOf, modelsOf, nameOfModel, withModel } from './switcher'
import { applyStyle, openWindow, registerWindow, togglePart } from './window'

// Each file names the state it uses: the engine reads the references in the file itself.
const styleAtom = atom({ plugin: 'cockpit', key: 'style' } as const, DEFAULT_STYLE as string)
const schemeAtom = atom({ plugin: 'cockpit', key: 'scheme' } as const, 'dark')
const codesAtom = atom({ plugin: 'cockpit', key: 'codes' } as const, [] as CodeEntry[])
const expandedAtom = atom({ plugin: 'cockpit', key: 'expanded' } as const, [] as string[])
const usageAtom = atom({ plugin: 'cockpit', key: 'usage' } as const, null as StoredUsage | null)
const reportAtom = atom({ plugin: 'cockpit', key: 'report' } as const, '')
const capacityAtom = atom({ plugin: 'cockpit', key: 'capacity' } as const, null as number | null)
const limitsOpenAtom = atom({ plugin: 'cockpit', key: 'isLimitsOpen' } as const, false)
const minuteAtom = atom({ plugin: 'cockpit', key: 'minute' } as const, 0)
const historyAtom = atom({ plugin: 'cockpit', key: 'history' } as const, [] as number[])
const tickAtom = atom({ plugin: 'cockpit', key: 'tick' } as const, 0)
const menuAtom = atom({ plugin: 'cockpit', key: 'menu' } as const, null as Menu)
const modelsAtom = atom({ plugin: 'cockpit', key: 'models' } as const, BUILT_IN)
const placeAtom = atom({ plugin: 'cockpit', key: 'place' } as const, null as (Place & { rows: number; meters: { columns: number; maxRows: number } | null }) | null)
const pickAtom = atom({ plugin: 'cockpit', key: 'pick' } as const, {} as Pick)
const factsAtom = atom({ plugin: 'cockpit', key: 'facts' } as const, { folder: '' } as { model?: string; effort?: string; folder: string })
const turnsAtom = atom({ plugin: 'cockpit', key: 'turns' } as const, [] as StoredTurn[])
const filesAtom = atom({ plugin: 'cockpit', key: 'files' } as const, null as StoredFiles | null)
const isFilesOpenAtom = atom({ plugin: 'cockpit', key: 'isFilesOpen' } as const, false)
const agentsAtom = atom({ plugin: 'cockpit', key: 'agents' } as const, [] as string[])
const offAtom = atom({ plugin: 'cockpit', key: 'off' } as const, [] as string[])

// The engine leaves a blank line above a tool row; labels beside it are padded to match.
// The running turn's calls and the times of the finished ones.
const tracker = createTracker()
// A blank, the icon and a cell for fonts that draw it wide.
const LABEL_WIDTH = 3
const PULSE = ['◇', '◈', '◆', '◈']

// What the status line last named.
let shownPick: Pick = {}
let isPickStale = false
// Where the status line left room for the buttons; null where it did not.
let shownPlace: (Place & { rows: number; meters: { columns: number; maxRows: number } | null }) | null = null
let isPlaceStale = false

const SETTLE_MS = 1500

// As if the person typed /model or /effort: it waits for the running turn to end.
const switchTo = async ($: EngineInterface, command: 'model' | 'effort', args: string, pick: Pick): Promise<void> => {
  await update($, pickAtom, now => ({ ...now, ...pick }))
  // The person may turn the switch down in its dialog: once it is over and the status line
  // had time to follow, the mark goes back to what that names.
  const settle = () => $.clock.after(SETTLE_MS, () => void update($, pickAtom, () => shownPick))
  void $.command.run({ command, args }).then(settle, error => {
    settle()
    $.ui.toast(`/${command} ${args}: ${String(error)}`)
  })
}

// Turns whose summaries are kept.
const TURNS = 100
// Turns the context graph keeps.
const HISTORY = 16

const toneColors = ({ callout }: Look): Record<Tone, string | undefined> => ({
  ok: callout.tip, warn: callout.warning, bad: callout.caution, dim: undefined, plain: undefined,
})

const MODELS_EVERY_MS = 6 * 3_600_000

// Anthropic's list of models, so that a new one shows up by itself. A plain request for a
// public page; when it fails, the list stays as it was.
const refreshModels = async ($: EngineInterface): Promise<void> => {
  try {
    const { ok, text } = await $.http.fetch(MODELS_URL)
    const models = ok ? modelsOf(text) : null
    if (!models) return
    await update($, modelsAtom, () => models)
    await $.store.set('models', models)
  } catch {
    // Offline, or requests are turned off.
  }
}

// Measures with the breakdown (estimated locally, no request), which alone knows the capacity.
const measure = async ($: EngineInterface) => {
  const measured = await $.session.usage({ breakdown: 'summary' })
  const breakdown = measured.context.breakdown
  const capacity = breakdown?.rawMaxTokens ?? (await read($, capacityAtom))
  const usage = keepEstimate(await read($, usageAtom), toUsage(measured, capacity))
  await update($, capacityAtom, () => capacity)
  await update($, usageAtom, () => usage)
  return { usage, categories: (breakdown?.categories ?? []).filter(c => c.kind === 'used' && !c.isDeferred) }
}

const LIMITS_PANE = 'cockpit-limits'

// What /limits prints, in a pane: the engine runs no command of a mod for that mod itself.
const toggleLimits = async ($: EngineInterface): Promise<void> => {
  if ((await $.ui.panes()).some(pane => pane.id === LIMITS_PANE)) {
    await $.ui.close({ id: LIMITS_PANE })
    return void (await update($, limitsOpenAtom, () => false))
  }
  const { usage, categories } = await measure($)
  const text = report(usage, await read($, historyAtom), categories, await $.clock.now(), true)
  await update($, reportAtom, () => text)
  await update($, limitsOpenAtom, () => true)
  await $.ui.open({ id: LIMITS_PANE, title: 'Context and limits', closeOnEscape: true })
}

// The pane may go without a word to this plugin: the meters must not stay hidden then.
const checkLimitsPane = async ($: EngineInterface): Promise<void> => {
  const isOpen = (await $.ui.panes()).some(pane => pane.id === LIMITS_PANE)
  if (isOpen !== (await read($, limitsOpenAtom))) await update($, limitsOpenAtom, () => isOpen)
}

// Late enough for MCP servers to have connected.
const COUNT_AFTER_MS = 5000
// The latest cold start: a count begun before a /clear must not land after it.
let coldStart = 0

// Shows what a session takes before the first reply: a local estimate at once, then one
// count by the token-count API, unless a reply came first.
const estimateContext = async ($: EngineInterface): Promise<void> => {
  const run = ++coldStart
  const isWanted = async () => {
    if (run !== coldStart || (await isOff($, 'limits'))) return false
    const shown = await read($, usageAtom)
    return shown === null || shown.context === null || shown.isEstimate === true
  }
  const show = async (breakdown: 'summary' | 'full') => {
    if (!(await isWanted())) return
    const measured = await $.session.usage({ breakdown }).catch(() => null)
    if (!measured || !(await isWanted())) return
    const capacity = measured.context.breakdown?.rawMaxTokens ?? (await read($, capacityAtom))
    const usage = toUsage(measured, capacity)
    if (usage.context === null) return
    await update($, capacityAtom, () => capacity)
    await update($, usageAtom, () => usage)
  }
  $.clock.after(COUNT_AFTER_MS, () => void show('full').catch(() => undefined))
  await show('summary')
}

// The transcript row the running turn began after; what follows it is the turn's.
let turnStart: string | undefined

const turnUses = async ($: EngineInterface) => {
  const rows = await $.session.messages(turnStart === undefined ? { last: 200 } : { after: turnStart })
  return 'deny' in rows ? [] : rows.flatMap(row => row.toolUses)
}

// Without the LFS filters, which would run a program of their own for every file.
const GIT = ['git', '--no-optional-locks', '-c', 'filter.lfs.process=', '-c', 'filter.lfs.clean=', '-c', 'filter.lfs.smudge=', '-c', 'filter.lfs.required=false']
const GIT_MS = 5000
// New files whose lines are counted, one run of git each.
const COUNTED_NEW = 20

const git = async ($: EngineInterface, cwd: string, args: string[]): Promise<string | null> => {
  const { exitCode, stdout } = await $.process.run([...GIT, '-C', cwd, ...args], { timeoutMs: GIT_MS })
  return exitCode === 0 ? stdout : null
}

// The repository of the working directory now, against `revision` or what is checked out;
// null outside one, or before its first commit.
const snapshot = async ($: EngineInterface, revision?: string): Promise<Snapshot | null> => {
  const heads = await git($, await $.session.cwd(), ['rev-parse', '--show-toplevel', 'HEAD', '--abbrev-ref', 'HEAD'])
  const [root, head, branch] = heads?.trim().split('\n') ?? []
  if (!root || !head || !branch) return null
  const base = revision ?? head
  const [stat, untracked] = await Promise.all([
    git($, root, ['diff', '--numstat', '-z', '--no-renames', '--no-ext-diff', base]),
    git($, root, ['ls-files', '--others', '--exclude-standard', '-z']),
  ])
  return stat === null || untracked === null ? null : { root, revision: base, branch, stat: statOf(stat), untracked: namesOf(untracked) }
}

// The repository as the running turn found it.
let before: Promise<Snapshot | null> = Promise.resolve(null)

const changedFiles = async ($: EngineInterface, uses: Awaited<ReturnType<typeof turnUses>>): Promise<Files | null> => {
  const was = await before
  const is = was && (await snapshot($, was.revision).catch(() => null))
  // On another branch or in another repository the difference is not the turn's work.
  const own = was && is && was.root === is.root && was.branch === is.branch ? changedBetween(was, is) : null
  const created = own?.created ?? []
  const news = await Promise.all(created.slice(0, COUNTED_NEW).map(async path => {
    // It exits with 1 when the files differ, as they do here.
    const { stdout } = await $.process.run([...GIT, '-C', was!.root, 'diff', '--no-index', '--numstat', '--', '/dev/null', path], { timeoutMs: GIT_MS })
    return Number.parseInt(stdout, 10) || 0
  })).catch(() => [])
  const inside = [...(own?.changed ?? []), ...created.map((path, i) => ({ path, added: news[i] ?? 0, removed: 0 }))]
  const root = own && was ? was.root : null
  const all = mergeChanged(inside, changedByTools(uses), root)
  if (all.length === 0) return null
  const files = filesOf(all, all.some(f => root !== null && !isAbsolute(f.path)))
  const list = await Promise.all(files.list.map(async file => {
    const path = resolvePath(root ?? '/', file.path)
    return (await $.fs.exists(path).catch(() => false)) ? { ...file, href: await hrefOf($, path) } : file
  }))
  return { ...files, list }
}

// What usually follows a turn that changed files. A press writes it into the prompt, and
// the person sends it.
const NEXT_STEPS = [
  { key: 'review', label: '/code-review', text: '/code-review' },
  { key: 'commit', label: 'commit', text: 'commit these changes' },
  { key: 'clear', label: '/clear', text: '/clear' },
]

const writeStep = async ($: EngineInterface, text: string): Promise<void> => {
  const draft = (await $.prompt.read()).text.trim()
  // Another step pressed before may go; the person's own words stay.
  if (draft !== '' && !NEXT_STEPS.some(step => step.text === draft)) return void $.ui.toast('The prompt has a draft: send or clear it first')
  await $.prompt.fill({ text })
}

// Rows of the list of files, with the prompt still in sight.
const FILE_ROWS = 10

const NOTIFY_FROM_MS = 60_000
const WAITS_MS = 5000

// By the person's own channel; where the terminal has none, by the system. Nothing is sent
// to a window that is being looked at.
const notify = async ($: EngineInterface, text: string): Promise<void> => {
  if (await isOff($, 'notify')) return
  const focus = await $.state.get({ plugin: 'engine', key: 'focus' } as const).catch(() => undefined)
  if (focus?.value === 'focused') return
  const title = `Claude · ${baseName(await $.session.cwd())}`
  const sent = await $.ui.notify(text, { title })
  if (sent.isSent || sent.reason !== 'no-channel') return
  await systemNotify($, title, text)
}

// Goes up whenever the session starts or stops waiting for the person.
let waits = 0

// Follows the theme setting, which may change in the middle of a session.
const refreshScheme = async ($: EngineInterface): Promise<void> => {
  const theme = (await $.config.list().catch(() => [])).find(row => row.key === 'theme')
  if (theme) await update($, schemeAtom, () => schemeOf(theme.value))
}

const LIVE_EVERY_MS = 2000
let isRefreshing = false

// The engine reports the figures once a turn is over; within it they are asked for. They
// move with each answer of the model, not with each word.
const refreshLive = async ($: EngineInterface): Promise<void> => {
  if (isRefreshing || tracker.now().turnAt === null) return
  isRefreshing = true
  try {
    if (!(await isOff($, 'limits'))) {
      const measured = await $.session.usage()
      const shown = await read($, usageAtom)
      const usage = keepEstimate(shown, toUsage(measured, await read($, capacityAtom)))
      // New tokens are measured against the size of compaction, which may not be known yet.
      if (usage.context !== null && usage.tokens !== shown?.tokens) await measure($)
      else if (usage.context !== null && JSON.stringify(usage) !== JSON.stringify(shown)) await update($, usageAtom, () => usage)
    }
    const agents = (await $.agent.list()).filter(a => a.status === 'running').map(a => a.description)
    if (tracker.now().turnAt !== null && agents.join('\n') !== (await read($, agentsAtom)).join('\n')) await update($, agentsAtom, () => agents)
  } finally {
    isRefreshing = false
  }
}

// The model and effort in use, for a status line that does not name them.
const refreshFacts = async ($: EngineInterface, effort?: string): Promise<void> => {
  const now = await read($, factsAtom)
  const next = {
    model: nameOfModel(await $.session.model()) ?? now.model,
    effort: effort ?? now.effort,
    folder: baseName(await $.session.cwd()),
  }
  if (JSON.stringify(next) !== JSON.stringify(now)) await update($, factsAtom, () => next)
}

// The status line without the figures the meters under it show: `ctx`, `5h` and `7d`
// parts of a line split by " | ". With `isEmptyOnly`, just those with no figure yet.
export const withoutMeters = (text: string, isEmptyOnly = false): string =>
  text
    .split('\n')
    .map(line => line.split(' | ').filter(part => !(isEmptyOnly ? /^(ctx|5h|7d) --$/ : /^(ctx|5h|7d) /).test(part)).join(' | '))
    .join('\n')

// Brings back what is kept between sessions, and the figures of the status line.
const restore = async ($: EngineInterface): Promise<void> => {
  const stored = await $.store.get('style').catch(() => undefined)
  if (isStyleName(stored)) await update($, styleAtom, () => stored)

  await refreshScheme($)

  const models = await $.store.get('models').catch(() => undefined)
  if (isModels(models)) await update($, modelsAtom, () => models)

  const off = await $.store.get('off').catch(() => undefined)
  if (Array.isArray(off)) await update($, offAtom, () => off.filter((p): p is string => typeof p === 'string'))

  const measured = await $.session.usage().catch(() => null)
  const known = await read($, capacityAtom)
  if (measured) await update($, usageAtom, () => toUsage(measured, known))
}

export const register: Register = (on, options) => {
  applySettings(options)
  registerWindow(on)
  registerReply(on)

  // /clear and /resume empty the state and raise no session.start.
  on('session.load', async ($, e, next) => {
    const loaded = await next(e)
    if (loaded.skip === undefined) {
      await restore($).catch(() => undefined)
      // The state lost these, while the status line may see no change to report.
      isPickStale = true
      isPlaceStale = true
      await collectCodes($).catch(() => undefined)
      void estimateContext($).catch(() => undefined)
    }
    return loaded
  })

  on('session.start', async ($, e, next) => {
    await restore($)

    await $.command.register({
      name: 'cc',
      description: 'Copy code block N of the replies (the last one without N), or unfold it: /cc open N',
      argumentHint: '[N | open N]',
      immediate: true,
    })
    await $.command.register({
      name: 'cockpit',
      description: 'Themes and switches of the interface; or at once: /cockpit <theme or part>',
      argumentHint: '[theme|part]',
      immediate: true,
    })

    await $.command.register({
      name: 'limits',
      description: 'Context and limits: used, resets, and whether they last',
      immediate: true,
    })

    // Not waited for: the session starts with the list of the last time.
    void refreshModels($)
    $.clock.every(MODELS_EVERY_MS, () => void refreshModels($))

    void findZone($).catch(() => undefined)
    void refreshFacts($).catch(() => undefined)
    $.clock.every(LIVE_EVERY_MS, () => void refreshFacts($).catch(() => undefined))

    // Moves the time left on while nothing else redraws the band.
    $.clock.every(60_000, () => {
      void update($, minuteAtom, n => n + 1)
      void checkLimitsPane($).catch(() => undefined)
    })
    void checkLimitsPane($).catch(() => undefined)

    // Moves the clock of the waiting line.
    $.clock.every(1000, () => {
      if (tracker.now().turnAt !== null) void update($, tickAtom, n => n + 1)
    })
    // Brings the figures and the subagents up to date within a turn.
    $.clock.every(LIVE_EVERY_MS, () => void refreshLive($).catch(() => undefined))

    // State cannot be written while drawing, so what the status line names is stored here:
    // often, as until then the buttons stand where the line was before.
    $.clock.every(50, () => {
      if (isPickStale) {
        isPickStale = false
        void update($, pickAtom, () => shownPick)
      }
      if (isPlaceStale) {
        isPlaceStale = false
        void update($, placeAtom, () => shownPlace)
      }
    })

    await collectCodes($).catch(() => undefined)
    const started = await next(e)
    // Not waited for: the session is bound only now, and the count takes a while.
    void estimateContext($).catch(() => undefined)
    return started
  })

  // Each request tells the effort it is made with. It is only looked at: the answer passes on.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined && typeof e.effort === 'string') void refreshFacts($, e.effort).catch(() => undefined)
    return yield* next(e)
  })

  // As the person sets it, before the next request.
  on('command.run', { command: 'effort' }, async ($, e, next) => {
    const result = await next(e)
    const effort = EFFORTS.find(name => name === e.args.trim().toLowerCase())
    if (effort) void refreshFacts($, effort).catch(() => undefined)
    return result
  })

  on('session.measure', async ($, e, next) => {
    const capacity = await read($, capacityAtom)
    await update($, usageAtom, shown => keepEstimate(shown, toUsage(e, capacity)))
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      tracker.begin(await $.clock.now())
      const last = await $.session.messages({ last: 1 }).catch(() => [])
      turnStart = 'deny' in last ? undefined : last[0]?.uuid
      await update($, filesAtom, () => null)
      await update($, isFilesOpenAtom, () => false)
      // Not waited for: the turn's first change comes later than git's answer.
      before = snapshot($).catch(() => null)
      void refreshScheme($).catch(() => undefined)
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)

    if (e.agentId === undefined) {
      tracker.end()
      const uses = await turnUses($).catch(() => [])
      const turn = { ms: e.durationMs, tools: uses.length, errors: uses.filter(use => use.isError).length, isAborted: e.isAborted }
      await update($, turnsAtom, list => [...list, turn].slice(-TURNS))
      await update($, agentsAtom, () => [])
      const files = (await isOff($, 'turn')) ? null : await changedFiles($, uses).catch(() => null)
      await update($, filesAtom, () => files)
      if (e.durationMs >= NOTIFY_FROM_MS && !e.isAborted) {
        const text = [...turnLine(turn).map(s => s.text), files ? ` · ${filesText(files)}` : ''].join('')
        void notify($, text).catch(() => undefined)
      }
      const context = (await measure($).catch(() => null))?.usage.context
      if (typeof context === 'number') await update($, historyAtom, list => [...list, context].slice(-HISTORY))
      await collectCodes($).catch(() => undefined)
      await refreshLinks($).catch(() => undefined)
    }

    return result
  })

  // A question answered at once needs no notification.
  on('session.state', async ($, e, next) => {
    const run = ++waits
    if (e.status === 'waiting' && e.waitingFor !== 'dialog open') {
      const text = `? waiting for you: ${e.waitingFor ?? 'input needed'}`
      $.clock.after(WAITS_MS, () => { if (run === waits) void notify($, text).catch(() => undefined) })
    }
    return next(e)
  })

  on('config.set', { key: 'theme' }, async ($, e, next) => {
    const result = await next(e)
    if (result.deny === undefined) await update($, schemeAtom, () => schemeOf(result.value))
    return result
  })

  on('command.run', { command: 'cc' }, async ($, e) => {
    await collectCodes($).catch(() => undefined)
    const list = await read($, codesAtom)

    if (list.length === 0) {
      return { text: 'No code blocks yet.', isTextDisplayOnly: true }
    }

    const [, open, arg = ''] = /^(open\s*)?(.*)$/s.exec(e.args.trim()) ?? []
    const n = arg === '' ? list.length : Number(arg)
    const entry = Number.isInteger(n) ? list[n - 1] : undefined

    if (!entry) {
      return { text: `No block ${arg}. Blocks run from 1 to ${list.length}.`, isTextDisplayOnly: true }
    }

    if (open) {
      let isOpen = false
      await update($, expandedAtom, all => {
        isOpen = !all.includes(entry.hash)
        return isOpen ? [...all, entry.hash] : all.filter(h => h !== entry.hash)
      })
      return { text: isOpen ? `Block [${n}] unfolded.` : `Block [${n}] folded.`, isTextDisplayOnly: true }
    }

    const copied = await $.ui.copy({ text: entry.source })
    const what = `[${n}]${entry.language ? ` ${entry.language}` : ''}, ${lines(entry.source.split('\n').length)}`

    return {
      text: copied.isCopied ? `Copied block ${what}.` : `Could not copy block ${what}: ${copied.reason}`,
      isTextDisplayOnly: true,
    }
  })

  on('command.run', { command: 'cockpit' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()

    if (arg === '') {
      if (await openWindow($)) return { text: 'Cockpit opened.', isTextDisplayOnly: true }

      // Nowhere to draw the window: its contents as text.
      const current = await read($, styleAtom)
      const off = await read($, offAtom)
      const themes = STYLE_NAMES.map(s => `${s === current ? '●' : '○'} ${s} — ${STYLE_NOTES[s]}`)
      const parts = Object.entries(PARTS).map(([name, note]) => `${off.includes(name) ? '○' : '●'} ${name} — ${note}`)
      return { text: ['Themes (/cockpit <theme>):', ...themes, '', 'Parts (/cockpit <part> switches one):', ...parts].join('\n'), isTextDisplayOnly: true }
    }

    if (isStyleName(arg)) {
      await applyStyle($, arg)
      return { text: `Theme: ${arg}.`, isTextDisplayOnly: true }
    }
    if (Object.hasOwn(PARTS, arg)) {
      return { text: `${(await togglePart($, arg)) ? 'On' : 'Off'}: ${PARTS[arg]}.`, isTextDisplayOnly: true }
    }
    return {
      text: `No theme or part "${arg}". Themes: ${STYLE_NAMES.join(', ')}. Parts: ${Object.keys(PARTS).join(', ')}.`,
      isTextDisplayOnly: true,
    }
  })

  on('command.run', { command: 'limits' }, async $ => {
    const { usage, categories } = await measure($)
    const text = report(usage, await read($, historyAtom), categories, await $.clock.now())
    return { text, isTextDisplayOnly: true }
  })

  on('ui.render', { component: 'Pane', requestId: LIMITS_PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    // The pane has the heading in its title.
    const rows = (await read($, reportAtom)).replace(/^Context and limits\n/, '').split('\n')
    return <Box flexDirection="column">{rows.map(row => <Text wrap="truncate">{row || ' '}</Text>)}</Box>
  })

  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    // Only what the person typed: notifications and other agents' messages keep their look.
    if (e.surface !== 'terminal' || e.props.origin.kind !== 'composer' || (await isOff($, 'messages'))) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const look = await currentLook($)
    return (
      <Box flexDirection="row">
        <Box flexDirection="column" flexGrow={1} flexShrink={1} paddingLeft={1}>
          <Text color={look.heading} weight="bold">you</Text>
          {await next(e)}
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    const { turnAt, count, running } = tracker.now()
    // A message (a compaction, a retry) is the engine's own to show.
    if (e.surface !== 'terminal' || e.props.message !== null || turnAt === null || (await isOff($, 'live'))) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const { callout } = await currentLook($)
    const tick = await read($, tickAtom)
    const agents = agentsText(await read($, agentsAtom))
    const { mode } = e.props
    const color = {
      thinking: callout.important, requesting: callout.note, responding: callout.tip, 'tool-input': callout.warning, 'tool-use': callout.warning,
    }[mode]
    const ms = Math.max(0, (await $.clock.now()) - turnAt)
    return (
      <Box flexDirection="row">
        <Box flexGrow={1} flexShrink={1} paddingLeft={1}>
          <Text wrap="truncate">
            <Text color={color} weight="bold">{`${PULSE[tick % PULSE.length]} ${phaseText(mode, running)}`}</Text>
            <Text dimColor>{`   ${duration(ms)}${count > 0 ? ` · ${counted(count, 'tool')}` : ''}${agents ? ` · ${agents}` : ''}`}</Text>
          </Text>
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)
    tracker.note([e.props], await $.clock.now())
    if (await isOff($, 'tools')) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const { callout } = await currentLook($)
    const { isRunning, isErrored, isInterrupted } = e.props
    const color = isErrored ? callout.caution : isRunning || isInterrupted ? callout.warning : callout.tip
    const { icon } = kindOf(e.props.tool)
    const took = tracker.tookOf([e.props.tool_use_id])
    return (
      <Box flexDirection="row">
        <Box width={isErrored ? 9 : LABEL_WIDTH} flexShrink={0} paddingLeft={1} paddingTop={1}>
          <Text color={color} weight={isErrored ? 'bold' : undefined}>{isErrored ? '✖ error' : icon}</Text>
        </Box>
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>{await next(e)}</Box>
        {/* Under a second is no news. */}
        {took !== undefined && took >= 1000 ? <Box flexShrink={0} paddingLeft={1} paddingTop={1}><Text dimColor>{duration(took)}</Text></Box> : null}
      </Box>
    )
  })

  on('ui.render', { component: 'ToolGroup' }, async ($, e, next) => {
    if (e.surface === 'terminal') tracker.note(e.props.calls, await $.clock.now())
    // Unfolded, each call draws its own ToolUse row.
    if (e.surface !== 'terminal' || e.props.isExpanded || (await isOff($, 'tools'))) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const { callout } = await currentLook($)
    const { calls } = e.props
    const color = calls.some(c => c.isErrored)
      ? callout.caution
      : calls.some(c => c.isRunning || c.isInterrupted) ? callout.warning : callout.tip
    const { icon } = kindOfGroup(calls.map(c => c.tool))
    const took = tracker.tookOf(calls.map(c => c.tool_use_id))
    return (
      <Box flexDirection="row">
        <Box width={LABEL_WIDTH} flexShrink={0} paddingLeft={1} paddingTop={1}><Text color={color}>{icon}</Text></Box>
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>{await next(e)}</Box>
        {took !== undefined && took >= 1000 ? <Box flexShrink={0} paddingLeft={1} paddingTop={1}><Text dimColor>{duration(took)}</Text></Box> : null}
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const rest = await next(e)
    if (e.surface !== 'terminal' || e.props.hasSurvey) return rest

    const files = (await isOff($, 'turn')) ? null : await read($, filesAtom)
    if (!files) return rest

    const { Box, Text, Button, Link } = $.ui.resolve(e)
    const { callout } = await currentLook($)
    // Clicks reach Claude Code in the fullscreen layout alone.
    const isFullscreen = e.viewport?.isFullscreen === true
    const isOpen = isFullscreen && (await read($, isFilesOpenAtom))
    const steps = isFullscreen && !(await isOff($, 'next')) ? NEXT_STEPS : []
    const openDiff = () => void $.command.run({ command: 'diff', args: '' }).catch(error => $.ui.toast(`/diff: ${String(error)}`))
    const total = `${settings.signs.edit} ${counted(files.count, 'file')} `
    const shown = files.list.slice(0, Math.max(1, Math.min(FILE_ROWS, e.props.maxRows - 3)))
    const width = Math.max(...shown.map(f => `+${f.added} −${f.removed}`.length))
    return (
      <Box flexDirection="column">
        {rest}
        {isOpen ? shown.map(f => (
          <Box flexDirection="row">
            <Box width={width + 4} flexShrink={0} paddingLeft={2}>
              <Text><Text color={callout.tip}>{`+${f.added}`}</Text><Text color={callout.caution}>{` −${f.removed}`}</Text></Text>
            </Box>
            <Text wrap="truncate-start">{f.href ? <Link href={f.href}>{f.path}</Link> : <Text strikethrough dimColor>{f.path}</Text>}</Text>
          </Box>
        )) : null}
        {isOpen && files.count > shown.length ? <Text dimColor>{`  … ${counted(files.count - shown.length, 'file')} more`}</Text> : null}
        <Box flexDirection="row" flexWrap="wrap">
          {isFullscreen
            ? <Button key="files" plain onPress={() => update($, isFilesOpenAtom, now => !now)}>{`${total}${isOpen ? '▾' : '▸'} `}</Button>
            : <Text>{total}</Text>}
          <Text color={callout.tip}>{`+${files.added} `}</Text>
          <Text color={callout.caution}>{`−${files.removed}`}</Text>
          {files.hasDiff && isFullscreen ? <Button key="diff" plain onPress={openDiff}><Text dimColor>{'  /diff '}</Text></Button> : null}
          {steps.map(step => (
            <Box flexDirection="row">
              <Text dimColor>│</Text>
              <Button key={`next:${step.key}`} plain onPress={() => writeStep($, step.text)}><Text dimColor>{` ${step.label} `}</Text></Button>
            </Box>
          ))}
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Ask' }, async ($, e, next) => {
    const risk = (await isOff($, 'asks')) ? null : riskOf(e.props.tool, e.props.input, await $.session.cwd())
    if (!risk) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const { callout } = await currentLook($)
    const isDanger = risk.level === 'danger'
    return (
      <Box flexDirection="column">
        <Text color={isDanger ? callout.caution : callout.warning} weight="bold">{`${isDanger ? '✖' : '▲'} ${risk.text}`}</Text>
        {await next(e)}
      </Box>
    )
  })

  // The engine's own line of the turn's length, with what the turn did.
  on('ui.render', { component: 'TurnDuration' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.isExpanded || e.props.waitingFor || (await isOff($, 'turn'))) return next(e)
    const turn = (await read($, turnsAtom)).find(t => t.ms === e.props.durationMs)
    if (!turn) return next(e)

    const { Text } = $.ui.resolve(e)
    const colors = toneColors(await currentLook($))
    return (
      <Text wrap="truncate">
        {turnLine(turn).map(s => <Text color={colors[s.tone]} dimColor={s.tone === 'dim'}>{s.text}</Text>)}
      </Text>
    )
  })

  // Closed by the person, with its cross or Esc.
  on('ui.close', async ($, e, next) => {
    if (e.id === LIMITS_PANE) await update($, limitsOpenAtom, () => false)
    return next(e)
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const models = await read($, modelsAtom)
    const facts = await read($, factsAtom)
    // Clicks reach Claude Code in the fullscreen layout alone: elsewhere the line stays as it is.
    const hasButtons = e.viewport?.isFullscreen === true && !(await isOff($, 'models'))
    const own = hasButtons && !e.props.isManaged ? withModel(e.props.text, facts, facts.folder, models) : e.props.text
    if (own !== null) {
      const now = currentOf(own, models)
      if (now.model !== shownPick.model || now.version !== shownPick.version || now.effort !== shownPick.effort) {
        shownPick = now
        isPickStale = true
      }
    }
    const setPlace = (place: typeof shownPlace) => {
      if (JSON.stringify(place) === JSON.stringify(shownPlace)) return
      shownPlace = place
      isPlaceStale = true
    }

    const usage = (await isOff($, 'limits')) ? null : await read($, usageAtom)
    await read($, minuteAtom)
    const colors = capsuleColors(schemeOf(await read($, schemeAtom)))
    const now = await $.clock.now()
    const history = await read($, historyAtom)
    const metersOf = (isCompactNamed: boolean, maxRows: number) =>
      usage ? usageRows(usage, now, e.props.columns, colors, isCompactNamed, history, maxRows) : []
    const hasMeters = metersOf(true, 1).length > 0
    const trimmed = own === null ? null : withoutMeters(own, !hasMeters)
    const hasSpareRow = trimmed !== null && e.props.maxRows > trimmed.split('\n').length + (hasMeters ? 1 : 0)
    const room =
      trimmed !== null && hasButtons
        ? makeRoom(trimmed, e.props.columns, models, hasSpareRow)
        : null
    const text = room?.text ?? trimmed
    const lines = text === null || (text === '' && !room) ? 0 : text.split('\n').length
    // The buttons hold one for /compact.
    const spare = Math.max(1, e.props.maxRows - lines)
    const all = metersOf(room === null, spare)
    // The pane of the limits cuts the rows of the status line without telling, and has the
    // same figures: a column of meters is left out while it is open.
    const meters = all.length > 1 && (await read($, limitsOpenAtom)) ? [] : all
    const rows = lines + meters.length
    // With no row to spare the line keeps its own figures.
    if ((meters.length === 0 && !room) || e.props.maxRows < rows) {
      setPlace(null)
      return next(e)
    }
    setPlace(room ? { ...room.place, rows, meters: meters.length > 0 ? { columns: e.props.columns, maxRows: spare } : null } : null)

    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {text ? await next({ ...e, props: { ...e.props, text } }) : room ? <Text> </Text> : null}
        {meters.map(row => (
          <Text wrap="truncate">
            {row.map(c => (
              <Text color={c.color} backgroundColor={c.background} weight={c.isBold ? 'bold' : undefined} dimColor={c.isDim}>{c.text}</Text>
            ))}
          </Text>
        ))}
      </Box>
    )
  })

  // The status line takes no Button, the hint line under it does: the buttons belong to
  // the hint line and are floated up over the room the status line left for them.
  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    // The atom redraws this; a place found since is the newer one.
    const stored = await read($, placeAtom)
    const place = isPlaceStale ? shownPlace : stored
    if (e.surface !== 'terminal' || place === null) return next(e)

    const { Box, Text, Button } = $.ui.resolve(e)
    const palette = capsuleColors(schemeOf(await read($, schemeAtom)))
    const { chosen, bad } = palette
    const usage = (await isOff($, 'limits')) ? null : await read($, usageAtom)
    await read($, minuteAtom)
    // The meters once more, over themselves: here a click on them is heard.
    const meters = usage && place.meters
      ? usageRows(usage, await $.clock.now(), place.meters.columns, palette, false, await read($, historyAtom), place.meters.maxRows)
      : []
    const isFull = (usage?.context ?? 0) >= COMPACT_AT
    const pick = await read($, pickAtom)
    const menu = await read($, menuAtom)
    const items = itemsOf(pick, menu, isFull)
    const list = menu === null ? [] : menuOf(pick, menu, await read($, modelsAtom))
    const press = async (action: Action) => {
      if (action.kind === 'window') return void (await openWindow($))
      if (action.kind === 'compact') return void $.command.run({ command: 'compact', args: '' }).catch(error => $.ui.toast(`/compact: ${String(error)}`))
      await update($, menuAtom, () => (action.kind === 'menu' ? action.menu : null))
      if (action.kind !== 'menu') await switchTo($, action.kind, action.args, action.pick)
    }
    // Blanks are drawn, to the full width: over another line a gap keeps what was there before.
    const rest = Math.max(0, place.width - itemsWidth(items))
    // What is absolute counts its `top` from the row after the hint line.
    const top = place.row - place.rows - 1
    // The list hangs under its button, over the meters; the rows it lacks are added below.
    const listRows = list.length + 2
    const listWidth = list.length > 0 ? itemsWidth(list[0]!) + 2 : 0
    const at = items.findIndex(i => i.key === `menu:${menu}`)
    const listLeft = Math.max(0, Math.min(place.left + itemsWidth(items.slice(0, Math.max(0, at))), (e.viewport?.columns ?? 80) - listWidth - 4))
    const added = list.length > 0 ? Math.max(0, listRows + top + 1) : 0
    const draw = ({ text, tone, key, action }: Item) => {
      const label = (
        <Text
          color={tone === 'current' ? chosen : tone === 'advice' ? bad : undefined}
          dimColor={tone === 'idle' || tone === 'rule'}
          weight={tone === 'current' || tone === 'advice' ? 'bold' : undefined}
        >
          {text}
        </Text>
      )
      if (!action) return label
      // As the meters below: a card, whose bar is covered. Its column takes the place of the
      // blank before the words; the blanks after them are pressed too. Under the pointer all
      // of it is filled with another shade of the color of the words, which stay readable.
      const fill = tone === 'current' ? palette.hover.chosen : tone === 'advice' ? palette.hover.bad : palette.hover.idle
      return (
        <Box key={`over:${key}`} flexDirection="row">
          <Button key={key} plain onPress={() => press(action)}>
            <Box flexDirection="row">
              <Text
                color={tone === 'current' ? chosen : tone === 'advice' ? bad : undefined}
                dimColor={tone === 'idle'}
                weight={tone === 'current' || tone === 'advice' ? 'bold' : undefined}
                hover={{ backgroundColor: fill, dimColor: false }}
              >
                {text.trimStart()}
              </Text>
            </Box>
          </Button>
          <Box position="absolute" top={0} left={0}><Text hover={{ backgroundColor: fill }}> </Text></Box>
        </Box>
      )
    }
    return (
      <Box flexDirection="column" flexShrink={0}>
        {await next(e)}
        {added > 0 ? <Box height={added} flexShrink={0} /> : null}
        <Box position="absolute" top={top} left={place.left - (items[0]?.action ? 1 : 0)} flexDirection="row">
          {items.map(draw)}
          <Text>{' '.repeat(rest)}</Text>
        </Box>
        {meters.length > 0 && list.length === 0 ? (
          // A card, as a plain button would have all of its colors inverted under the pointer.
          // The bar a card gets instead is covered, and the dim words light up.
          <Box key="meters" position="absolute" top={-1 - meters.length} left={-1} flexDirection="row">
            <Button key="limits" plain onPress={() => toggleLimits($)}>
              <Box flexDirection="column">
                {meters.map(row => (
                  <Text>
                    {row.map(c => (
                      <Text
                        color={c.color}
                        backgroundColor={c.background}
                        weight={c.isBold ? 'bold' : undefined}
                        dimColor={c.isDim}
                        hover={c.isDim ? { dimColor: false } : undefined}
                      >
                        {c.text}
                      </Text>
                    ))}
                  </Text>
                ))}
              </Box>
            </Button>
            <Box position="absolute" top={0} left={0} flexDirection="column">{meters.map(() => <Text> </Text>)}</Box>
          </Box>
        ) : null}
        {list.length > 0 ? (
          <Box position="absolute" top={top + 1} left={listLeft} flexDirection="column" borderStyle="round" borderDimColor>
            {list.map(row => <Box flexDirection="row">{row.map(draw)}</Box>)}
          </Box>
        ) : null}
        {list.length > 0 ? <Box position="absolute" top={top + 1} left={listLeft + listWidth - 2} flexDirection="row">{draw(CLOSE)}</Box> : null}
      </Box>
    )
  })

}
