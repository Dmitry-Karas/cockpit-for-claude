// What stands out in a call Claude asks permission for. A hint for the person, no guard:
// it knows common commands by their form alone, and saying nothing does not mean safe.

import { insideOf, isAbsolute } from './paths'

export type Risk = { level: 'danger' | 'caution'; text: string }

// Tried in order on each command of a line, after any `NAME=value` and `sudo`.
const RULES: [RegExp, Risk['level'], string][] = [
  [/^rm\s/, 'danger', 'deletes files for good'],
  [/^(?:remove-item|ri|del|erase|rd|rmdir)\s/i, 'danger', 'deletes files for good'],
  [/^(?:shred|mkfs\S*|dd)\s/, 'danger', 'overwrites data for good'],
  [/^find\s.*\s(?:-delete|-exec\s+rm)\b/, 'danger', 'deletes every file it finds'],
  [/^git\s+reset\s.*--hard\b/, 'danger', 'discards uncommitted changes'],
  [/^git\s+clean\s.*(?:-\w*f|--force)/, 'danger', 'deletes files git does not track'],
  [/^git\s+checkout\s(?:.*\s)?(?:--\s|\.(?:\s|$))/, 'danger', 'discards changes in files'],
  [/^git\s+restore\s(?!--staged\s+(?!.*(?:--worktree|-W)))/, 'danger', 'discards changes in files'],
  [/^git\s+push\b.*(?:--force|\s-\w*f\b|\s\+\S)/, 'danger', 'rewrites the history on the server'],
  [/^git\s+push\b.*(?:--delete\b|\s-d\b|\s:\S)/, 'danger', 'deletes a branch on the server'],
  [/^git\s+branch\s.*(?:-D\b|--delete\s+--force)/, 'danger', 'deletes a branch, merged or not'],
  [/^git\s+stash\s+(?:drop|clear)\b/, 'danger', 'deletes stashed changes'],
  [/^(?:psql|mysql|sqlite3|bq)\b.*\b(?:drop\s+(?:table|database|schema)|truncate|delete\s+from)\b/i, 'danger', 'deletes data in a database'],
  [/^docker\s+(?:\w+\s+)?(?:prune|rm|rmi)\b/, 'danger', 'deletes containers, images or volumes'],
  [/^(?:npx\s+)?(?:firebase|netlify|vercel)\s.*(?:\bdeploy\b|--prod\b)/, 'danger', 'deploys to a server'],
  [/^(?:npm|pnpm|yarn)\s+publish\b/, 'danger', 'publishes a package'],
  [/^gh\s+(?:pr\s+merge|repo\s+delete|release\s+(?:create|delete))\b/, 'danger', 'changes the repository on GitHub'],
  [/^git\s+push(?:\s|$)/, 'caution', 'sends commits to the server'],
  [/^git\s+(?:rebase|commit\s.*--amend|filter-\w+)\b/, 'caution', 'rewrites local history'],
  [/^(?:kill|pkill|killall)\s/, 'caution', 'stops running programs'],
  [/^(?:chmod|chown)\s.*-\w*R/, 'caution', 'changes access to a whole folder'],
  [/^(?:npm|pnpm|yarn|pip3?|apt|apt-get|brew)\s+(?:i|install|add|ci)\b/, 'caution', 'installs packages, whose scripts may run'],
  [/^gh\s+(?:pr|issue)\s+(?:create|comment|close|edit|review)\b/, 'caution', 'writes to GitHub'],
]

const PIPED_SHELL = /\b(?:curl|wget)\b[^\n;&]*\|\s*(?:sudo\s+)?(?:ba|z)?sh\b/

const riskOfCommand = (command: string): Risk | null => {
  const found: Risk[] = PIPED_SHELL.test(command) ? [{ level: 'danger', text: 'runs a script straight from the internet' }] : []
  for (const part of command.split(/&&|\|\||[;|\n]/)) {
    const [, sudo, rest = ''] = /^[\s({]*(?:\w+=\S*\s+)*(sudo\s+(?:-\w+\s+)*)?(.*)$/s.exec(part) ?? []
    // Where git works does not change what it does.
    const plain = rest.replace(/^git\s+(?:-C\s+\S+\s+|-c\s+\S+\s+|--no-pager\s+)+/, 'git ')
    const rule = RULES.find(([pattern]) => pattern.test(plain))
    if (rule) found.push({ level: rule[1], text: rule[2] })
    else if (sudo) found.push({ level: 'caution', text: 'runs as administrator' })
  }
  // The worst is named first, each once.
  const texts = [...found.filter(r => r.level === 'danger'), ...found.filter(r => r.level === 'caution')].map(r => r.text)
  if (texts.length === 0) return null
  return { level: found.some(r => r.level === 'danger') ? 'danger' : 'caution', text: [...new Set(texts)].join(' · ') }
}

export const riskOf = (tool: string, input: unknown, cwd: string): Risk | null => {
  const fields = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  if (tool === 'Bash' || tool === 'PowerShell') return typeof fields.command === 'string' ? riskOfCommand(fields.command) : null
  const path = fields.file_path ?? fields.notebook_path
  if (!['Edit', 'Write', 'NotebookEdit'].includes(tool) || typeof path !== 'string') return null
  return isAbsolute(path) && insideOf(cwd, path) === undefined ? { level: 'caution', text: 'changes a file outside this folder' } : null
}
