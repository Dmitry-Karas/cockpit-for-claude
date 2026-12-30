// What cockpit keeps in $.state for the session.

// One numbered code block of the session: `/cc N` copies `source`.
export type CodeEntry = { hash: string; language: string; source: string }

// What the turn line and the status line show; the shapes are those of hooks/meter.ts.
export type StoredUsage = {
  context: number | null
  tokens: number | null
  window: number
  limits: { kind: string; percent: number; resetsAt: number | null }[]
  // When the prompt cache expires; absent from values an earlier version stored.
  cacheUntil?: number | null
  // The context fill is an estimate: no response has reported it yet.
  isEstimate?: boolean
}
export type StoredTurn = { ms: number; tools: number; errors: number; isAborted: boolean }
export type StoredFiles = {
  count: number
  added: number
  removed: number
  hasDiff: boolean
  // The largest changes; `href` opens the file, absent for a deleted one.
  list: { path: string; added: number; removed: number; href?: string }[]
}

declare module 'claude-code' {
  interface PluginState {
    'cockpit': {
      // The look in use: one of STYLE_NAMES in hooks/styles.ts.
      style: string
      // 'dark' or 'light', read from the theme setting.
      scheme: string
      // Code blocks in the order they appeared; block N is codes[N - 1].
      codes: CodeEntry[]
      // Hashes of long code blocks shown whole.
      expanded: string[]
      // Goes up every minute, so the band draws the time left anew.
      minute: number
      // The last measured context fill and rate limits.
      usage: StoredUsage | null
      // What the pane of the limits shows.
      report: string
      // Tokens at which the conversation is compacted; null until a turn ends.
      capacity: number | null
      // Context fill, in percent, after each of the latest turns.
      history: number[]
      // The latest finished turns, which their lines in the transcript are found by.
      turns: StoredTurn[]
      // What the last turn changed on disk; null while one runs, and when it changed nothing.
      files: StoredFiles | null
      // Whether those files are listed one by one.
      isFilesOpen: boolean
      // What the running subagents do.
      agents: string[]
      // Goes up every second while a turn runs.
      tick: number
      // The model and effort the buttons mark.
      pick: { model?: string; version?: string; effort?: string }
      // The model and effort in use and the folder's name, for a status line that names none.
      facts: { model?: string; effort?: string; folder: string }
      // The list the buttons are open on.
      menu: 'model' | 'effort' | null
      // Whether the window lists every theme.
      isAllStyles: boolean
      // Goes up when a file named in a reply has appeared, so that its links are drawn.
      links: number
      // The versions offered of each model, newest first.
      models: Record<string, string[]>
      // Where the status line left room for the buttons, how many rows it has,
      // and the room its meters were fitted into.
      place: { left: number; row: number; width: number; rows: number; meters: { columns: number; maxRows: number } | null } | null
      // Whether the pane of the limits is open.
      isLimitsOpen: boolean
      // Parts switched off in the `/cockpit` window: 'tools' | 'messages' | 'turn' | 'live' | 'models' | 'limits' | 'notify' | 'next' | 'asks'.
      off: string[]
    }
  }
}
