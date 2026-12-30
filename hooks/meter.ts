// The figures of the turn line, the status line and `/limits`: plain functions, no drawing.

export type Limit = { kind: string; percent: number; resetsAt: number | null }
export type Usage = { context: number | null; tokens: number | null; window: number; limits: Limit[]; cacheUntil?: number | null; isEstimate?: boolean }
export type Turn = { ms: number; tools: number; errors: number; isAborted: boolean }
export type Tone = 'ok' | 'warn' | 'bad' | 'dim' | 'plain'
export type Segment = { text: string; tone: Tone }

const HOUR = 3_600_000
const DAY = 24 * HOUR
const SPARKS = '▁▂▃▄▅▆▇█'
// The context fill from which the band suggests /compact.
export const COMPACT_AT = 75

// A forecast needs enough of the window behind it to mean anything.
const WINDOWS: Record<string, { label: string; length: number; minElapsed: number }> = {
  five_hour: { label: '5h', length: 5 * HOUR, minElapsed: HOUR / 2 },
  seven_day: { label: '7d', length: 7 * DAY, minElapsed: DAY },
}

type Measured = {
  context: { percent?: number; tokens?: number; window: number; breakdown?: { totalTokens: number; rawMaxTokens: number } }
  rateLimits: readonly { kind: string; percentUsed: number; resetsAt?: string }[]
  promptCache?: { expiresAt?: number }
}

// `capacity` is the size at which the conversation is compacted, often well under the
// model's window; the fill is measured against it, as the status line does.
// Until a response reports the fill, the breakdown's total stands in for it as an estimate.
const fillOf = ({ tokens, percent, window, breakdown }: Measured['context'], capacity: number | null) => {
  if (tokens === undefined && breakdown && breakdown.totalTokens > 0) {
    const size = breakdown.rawMaxTokens
    return { context: (breakdown.totalTokens / size) * 100, tokens: breakdown.totalTokens, window: size, isEstimate: true }
  }
  return {
    context: capacity && tokens !== undefined ? (tokens / capacity) * 100 : (percent ?? null),
    tokens: tokens ?? null,
    window: capacity ?? window,
  }
}

export const toUsage = (m: Measured, capacity: number | null): Usage => ({
  ...fillOf(m.context, capacity),
  limits: m.rateLimits.map(l => {
    const at = l.resetsAt ? Date.parse(l.resetsAt) : NaN
    return { kind: l.kind, percent: l.percentUsed, resetsAt: Number.isFinite(at) ? at : null }
  }),
  cacheUntil: m.promptCache?.expiresAt ?? null,
})

// The next figures, with the estimate on show kept until a response gives the real fill.
export const keepEstimate = (shown: Usage | null, next: Usage): Usage =>
  shown?.isEstimate && (next.isEstimate || next.context === null)
    ? { ...next, context: shown.context, tokens: shown.tokens, window: shown.window, isEstimate: true }
    : next

export const bar = (percent: number, width: number): string => {
  const share = Math.min(Math.max(percent, 0), 100) / 100
  // Anything above zero shows at least one cell.
  const filled = share > 0 ? Math.min(width, Math.max(1, Math.round(share * width))) : 0
  // Lines, not blocks: full-height cells of stacked rows merge into one shape.
  return '━'.repeat(filled) + '─'.repeat(width - filled)
}

// One column per value, on a fixed 0–100 scale.
export const spark = (values: readonly number[]): string =>
  values.map(v => SPARKS[Math.min(7, Math.floor((Math.max(v, 0) / 100) * 8))]).join('')

// Minutes the person's time is ahead of the terminal's, where the two differ (see system.ts).
let zoneShift = 0
export const setZoneShift = (minutes: number): void => { zoneShift = minutes }

// "18:40", or "Mon 10:00" when it is another day.
export const clock = (at: number, now: number): string => {
  const shown = at + zoneShift * 60_000
  const day = (t: number) => new Intl.DateTimeFormat('en-CA').format(t)
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(shown)
  if (day(shown) === day(now + zoneShift * 60_000)) return time
  return `${new Intl.DateTimeFormat('en-GB', { weekday: 'short' }).format(shown)} ${time}`
}

// When the limit runs out at the window's average pace so far; null when it lasts
// until the reset, or when it is too early to tell.
export const runsOutAt = (limit: Limit, now: number): number | null => {
  const window = WINDOWS[limit.kind]
  if (!window || limit.resetsAt === null || limit.percent <= 0 || limit.percent >= 100) return null
  const start = limit.resetsAt - window.length
  const elapsed = now - start
  if (elapsed < window.minElapsed) return null
  const at = start + (elapsed * 100) / limit.percent
  return at < limit.resetsAt ? at : null
}

// The fill at the reset, in percent, at the window's average pace so far; null when
// it is too early to tell or the limit is already out.
export const projectedOf = (limit: Limit, now: number): number | null => {
  const window = WINDOWS[limit.kind]
  if (!window || limit.resetsAt === null || limit.percent >= 100) return null
  const elapsed = window.length - (limit.resetsAt - now)
  if (elapsed < window.minElapsed) return null
  return Math.round((limit.percent * window.length) / Math.min(elapsed, window.length))
}

// The turns until /compact is advised, at the pace of the latest ones; null when it is too
// early to tell, too far to matter or already due.
const PACE_OF = 6
const FAR = 30
export const turnsLeft = (history: readonly number[], percent: number): number | null => {
  // A fall is a compaction: the pace is counted from it.
  const start = history.findLastIndex((value, i) => i > 0 && value < history[i - 1]!)
  const recent = history.slice(Math.max(0, start)).slice(-PACE_OF)
  if (recent.length < 3 || percent >= COMPACT_AT) return null
  const pace = (recent[recent.length - 1]! - recent[0]!) / (recent.length - 1)
  const turns = Math.ceil((COMPACT_AT - percent) / pace)
  return pace > 0 && turns <= FAR ? turns : null
}

export const counted = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? '' : 's'}`

export const duration = (ms: number): string => {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`
}

export const turnLine = (turn: Turn): Segment[] => [
  turn.isAborted ? { text: '■ stopped', tone: 'warn' } : { text: '✓ done', tone: turn.errors > 0 ? 'warn' : 'ok' },
  { text: ` · ${duration(turn.ms)}`, tone: 'dim' },
  ...(turn.tools > 0 ? [{ text: ` · ${counted(turn.tools, 'tool')}`, tone: 'dim' } as Segment] : []),
  ...(turn.errors > 0 ? [{ text: ` · ${counted(turn.errors, 'error')}`, tone: 'bad' } as Segment] : []),
]

// A window past its reset says nothing until the next response measures it again.
export const liveLimits = (usage: Usage, now: number) =>
  usage.limits.filter(l => WINDOWS[l.kind] && (l.resetsAt === null || l.resetsAt > now))

export const labelOf = (limit: Limit): string => WINDOWS[limit.kind]?.label ?? limit.kind

// "2h 5m", "4d 3h": the time left, rounded up to a minute.
export const timeLeft = (ms: number): string => {
  const minutes = Math.max(1, Math.ceil(ms / 60_000))
  const hours = Math.floor(minutes / 60)
  if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

const resetText = (at: number, now: number) => `resets in ${timeLeft(at - now)} (${clock(at, now)})`

const tokens = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : `${Math.round(n / 1000)}k`)

const CATEGORY_NAMES: Record<string, string> = {
  system_prompt: 'System prompt',
  system_tools: 'Built-in tools',
  mcp_tools: 'MCP tools',
  mcp_instructions: 'MCP instructions',
  custom_agents: 'Agents',
  memory_files: 'CLAUDE.md and memory',
  skills: 'Skills',
  messages: 'Conversation',
}

// The text `/limits` prints. `isNarrow` fits it to a pane beside the chat.
export const report = (
  usage: Usage,
  history: readonly number[],
  categories: readonly { id?: string; name: string; tokens: number }[],
  now: number,
  isNarrow = false,
): string => {
  // The engine heads the text with the mod's name, so the figures start on the next line.
  const out: string[] = ['Context and limits']
  const row = (label: string, percent: number, note: string) =>
    out.push(...(isNarrow
      ? [`${label.padEnd(4)}${bar(percent, 30)} ${String(Math.round(percent)).padStart(3)}%`, ...note.split(' · ').filter(Boolean).map(part => `    ${part}`)]
      : [`${label.padEnd(9)} ${bar(percent, 30)} ${String(Math.round(percent)).padStart(3)}%  ${note}`.trimEnd()]))

  if (usage.context !== null) {
    row('ctx', usage.context, usage.tokens === null ? '' : `${usage.isEstimate ? '~' : ''}${tokens(usage.tokens)} of ${tokens(usage.window)}${usage.isEstimate ? ' · estimate until the first reply' : ''}`)
  }
  for (const limit of liveLimits(usage, now)) {
    const end = runsOutAt(limit, now)
    const reset = limit.resetsAt === null ? '' : resetText(limit.resetsAt, now)
    row(WINDOWS[limit.kind]!.label, limit.percent, end === null ? reset : `${reset} · at this pace runs out at ${clock(end, now)}`)
  }
  if (out.length === 1) return 'No figures yet: they come with the first reply.'
  if (history.length > 1) out.push('', `Context by turn: ${spark(history)}`)

  const used = categories
    .filter(c => c.tokens > 0)
    .map(c => ({ name: CATEGORY_NAMES[c.id ?? ''] ?? c.name, tokens: c.tokens }))
    .sort((a, b) => b.tokens - a.tokens)
  if (used.length > 0) {
    const width = Math.max(...used.map(c => c.name.length))
    const total = used.reduce((sum, c) => sum + c.tokens, 0)
    out.push('', 'What fills the context (estimate, share of used):')
    for (const c of used) {
      const share = (c.tokens / total) * 100
      out.push(`${c.name.padEnd(width)} ${bar(share, isNarrow ? 12 : 20)} ${String(Math.round(share)).padStart(3)}%  ${tokens(c.tokens)}`)
    }
  }
  return out.join('\n')
}
