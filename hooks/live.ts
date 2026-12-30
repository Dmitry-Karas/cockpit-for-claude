// What Claude is doing now: names of tool calls and their times. Plain, no drawing.

import { baseName } from './paths'
import { settings } from './settings'

export type Call = { tool_use_id?: string; tool: string; input: unknown; isRunning: boolean }
export type Kind = { icon: string; name: string; verb: string }

const KINDS: Record<string, Kind> = {
  Bash: { icon: '▶', name: 'bash', verb: 'running' },
  PowerShell: { icon: '▶', name: 'bash', verb: 'running' },
  Read: { icon: '◇', name: 'read', verb: 'reading' },
  Edit: { icon: '✎', name: 'edit', verb: 'editing' },
  Write: { icon: '✎', name: 'write', verb: 'writing' },
  NotebookEdit: { icon: '✎', name: 'edit', verb: 'editing' },
  Grep: { icon: '◎', name: 'search', verb: 'searching' },
  Glob: { icon: '◎', name: 'search', verb: 'searching' },
  WebFetch: { icon: '◍', name: 'web', verb: 'opening' },
  WebSearch: { icon: '◍', name: 'web', verb: 'searching web:' },
  Agent: { icon: '✦', name: 'agent', verb: 'agent' },
}

export const kindOf = (tool: string): Kind => {
  const kind = (Object.hasOwn(KINDS, tool) ? KINDS[tool] : undefined) ?? { icon: '•', name: 'tool', verb: 'running' }
  return kind.icon === '✎' ? { ...kind, icon: settings.signs.edit } : kind
}

export const cut = (text: string, max = 44): string => {
  const line = text.trim().split('\n')[0] ?? ''
  const chars = [...line]
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : line
}

// The kind a folded run of calls is shown as: theirs when they agree.
export const kindOfGroup = (tools: readonly string[]): Kind => {
  const names = new Set(tools.map(t => kindOf(t).name))
  return names.size === 1 ? kindOf(tools[0]!) : { icon: '•', name: 'tools', verb: 'running' }
}

// "running npm test", "reading app.ts": the verb and what the call is about.
export const describe = (tool: string, input: unknown): string => {
  const fields = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const field = (name: string) => (typeof fields[name] === 'string' ? (fields[name] as string) : '')
  const path = field('file_path') || field('notebook_path')
  const about = path
    ? (baseName(path))
    : field('command') || field('pattern') || field('query') || field('url') || field('description')
  const known = Object.hasOwn(KINDS, tool)
  return `${kindOf(tool).verb} ${cut(about || (known ? '' : tool.replace(/^mcp__/, '').replace(/__/g, ' · ')))}`.trim()
}

// Times calls from what is drawn of them: a hook on the calls themselves, even one that
// only watches, makes the engine run some tools differently.
export const createTracker = () => {
  const started = new Map<string, { at: number; text: string }>()
  const took = new Map<string, { from: number; to: number }>()
  let seen = new Set<string>()
  let turnAt: number | null = null

  return {
    begin(now: number) {
      turnAt = now
      seen = new Set()
      started.clear()
    },
    end() {
      turnAt = null
      started.clear()
    },
    note(calls: readonly Call[], now: number) {
      for (const call of calls) {
        const id = call.tool_use_id
        if (id === undefined) continue
        const start = started.get(id)
        if (call.isRunning) {
          if (turnAt === null) continue
          seen.add(id)
          if (!start) started.set(id, { at: now, text: describe(call.tool, call.input) })
        } else if (start) {
          took.set(id, { from: start.at, to: now })
          started.delete(id)
          if (took.size > 500) took.delete(took.keys().next().value!)
        }
      }
    },
    // From the first start to the last end: calls may run side by side. Undefined
    // unless every one was timed.
    tookOf(ids: readonly (string | undefined)[]): number | undefined {
      const spans = ids.map(id => (id === undefined ? undefined : took.get(id)))
      if (spans.length === 0 || spans.includes(undefined)) return undefined
      return Math.max(...spans.map(s => s!.to)) - Math.min(...spans.map(s => s!.from))
    },
    now: () => ({ turnAt, count: seen.size, running: [...started.values()].map(s => s.text) }),
  }
}

// "2 agents: fix tests, review": what the running subagents do.
export const agentsText = (agents: readonly string[]): string =>
  agents.length === 0 ? '' : `${agents.length} ${agents.length === 1 ? 'agent' : 'agents'}: ${agents.map(a => cut(a, 28)).join(', ')}`

export type Phase = 'requesting' | 'responding' | 'thinking' | 'tool-input' | 'tool-use'

export const phaseText = (phase: Phase, running: readonly string[]): string => {
  const last = running[running.length - 1]
  if (last !== undefined && (phase === 'tool-use' || phase === 'requesting')) {
    return running.length > 1 ? `${last} +${running.length - 1}` : last
  }
  switch (phase) {
    case 'thinking': return 'thinking'
    case 'responding': return 'writing reply'
    case 'tool-input': return 'preparing tool'
    case 'tool-use': return 'running tool'
    default: return 'waiting'
  }
}
