// Finds what in a reply the person may want to copy: links, file paths, and inline code that is
// a command, a path or an address, or what the reply names ("branch `x`") or asks them to write.
// Everything else gets no icon: a line of icons is hard to read.
// Pure functions only: no `$`, so the tests call them directly.

import { type Inline, plainText } from './parse'
import { settings } from './settings'

// The drawn copy control. The space after the sign is part of it: many fonts draw the sign
// wider than its one column, over whatever stands next.
export const copySign = (): string => settings.signs.copy

type Style = 'bold' | 'italic' | 'strike'

// A stretch of a line drawn in one go; `copy` is what its icon copies.
export type Piece = { node: Inline; styles: Style[]; copy?: string }

const SLASH_RE = /^\/[a-z][\w-]*(?::[\w-]+)*(?:\s|$)/i
const BANG_RE = /^!\s+\S/
const PROMPT_RE = /^\$\s+(?=\S)/
// A program and at least one argument, after any `NAME=value` and `sudo`.
const SHELL_RE =
  /^(?:\w+=\S*\s+)*(?:sudo\s+)?(?:\.{0,2}\/\S+|[a-z]:\\\S+|\.{1,2}\\\S+|npm|npx|pnpm|yarn|bun|deno|node|tsx|git|gh|claude|cd|ls|cat|mkdir|cp|mv|rm|touch|chmod|chown|kill|pkill|curl|wget|ssh|scp|tar|unzip|grep|rg|sed|awk|find|python3?|pip3?|uv|docker|make|cargo|go|apt|apt-get|brew|systemctl|wsl|wsl\.exe|powershell|powershell\.exe|pwsh|winget|code|bash|sh|zsh|source|export|echo|netlify|firebase|gcloud|tmux|tsc|jq|vite|vitest|eslint|prettier|head|tail|less|df|du|ps|ln|diff|openssl|rsync|dotnet|java|sqlite3|psql|explorer\.exe|cmd\.exe)\s+\S/

// What the icon after a piece of inline code copies; undefined for code that is no command.
export const commandOf = (code: string): string | undefined => {
  const text = code.trim()
  // An outline of a command ("git …") is nothing to paste.
  if (/…|\.\.\.$/.test(text)) return undefined
  if (PROMPT_RE.test(text)) return text.replace(PROMPT_RE, '')
  return SLASH_RE.test(text) || BANG_RE.test(text) || SHELL_RE.test(text) || /^\.\/\S+$/.test(text) ? text : undefined
}

const EXTENSIONS =
  'tsx?|jsx?|mjs|cjs|json|jsonc|md|css|scss|html?|svg|png|jpe?g|gif|webp|ico|pdf|docx?|xlsx?|xlsm|pptx?|csv|txt|log|ya?ml|toml|ini|conf|lock|sh|ps1|bat|py|go|rs|sql|xml|zip|7z|tar|gz|rules|exe|dll|wasm|map|patch|diff'

const VALUES: RegExp[] = [
  // Paths, and branches and packages with a slash: parts joined by slashes, not a lone "/".
  /^(?:~|\.{1,2}|[a-z]:)?[\\/]?[\p{L}\p{N}_.@-]+(?:[\\/][\p{L}\p{N}_.@ -]+)+[\\/]?(?::\d+){0,2}$/iu,
  /^(?:~|\.{1,2})?\/?[\p{L}\p{N}_.@-]+\/$/u,
  /^~\/[\p{L}\p{N}_.@-]+$/u,
  // A file by its extension.
  new RegExp(`^[\\p{L}\\p{N}_.@() -]+\\.(?:${EXTENSIONS})(?::\\d+){0,2}$`, 'iu'),
  // Addresses: with a scheme, mail, a site, a host with its port, an IP.
  /^[a-z][a-z\d+.-]*:\/\/\S+$/i,
  /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/,
  /^(?:[a-z\d-]+\.)+(?:com|org|net|app|dev|io|ai|ua|gov|edu|co|me)(?::\d+)?(?:\/\S*)?$/i,
  /^(?:localhost|\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(?:\/\S*)?$/,
]

// Whether inline code is a value worth copying, by its form alone.
export const isValue = (code: string): boolean => {
  const text = code.trim()
  return !/[…<>*]|\.\.\.$/.test(text) && VALUES.some(re => re.test(text))
}

// The words of the person's own language come from the settings, with `*` for any ending.
const either = (english: string, own: readonly string[]): string =>
  [english, ...own.map(word => word.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '\\p{L}*'))].join('|')

const patterns = () => ({
  // The word before names what follows: "branch `snow`".
  names: new RegExp(`(?<![\\p{L}])(?:${either('branch(?:es)?|commits?|tags?|folder|files?|password|id', settings.words.names)})(?![\\p{L}])[:\\s*_(«"]*$`, 'iu'),
  // The text before a word ends in a request to write it: "type `yes`".
  asks: new RegExp(`(?<![\\p{L}])(?:${either('type|write|reply|say|enter|paste', settings.words.asks)})(?![\\p{L}])[^.,;!?«»"“”\\n]{0,25}$`, 'iu'),
  or: new RegExp(`^\\s*(?:${either('or|,|\\/', settings.words.or)})\\s*$`, 'iu'),
})
let built: { from: unknown; is: ReturnType<typeof patterns> } | undefined
const patternsNow = () => (built?.from === settings.words ? built : (built = { from: settings.words, is: patterns() })).is

export const pieces = (nodes: Inline[]): Piece[] => {
  const out: Piece[] = []
  // The line's text so far, and where the last asked-for or named word ended in it.
  let before = ''
  let lastEnd = -1

  const { names, asks, or } = patternsNow()
  const isAsked = (text: string) => asks.test(text) || names.test(text) || (lastEnd >= 0 && or.test(text.slice(lastEnd)))

  const walk = (list: Inline[], styles: Style[]) => {
    for (const node of list) {
      if (node.kind === 'bold' || node.kind === 'italic' || node.kind === 'strike') {
        walk(node.children, [...styles, node.kind])
        continue
      }

      const isCode = node.kind === 'code' || (node.kind === 'path' && node.isCode)
      const text = plainText([node])
      const asked = isCode && isAsked(before)
      const copy = isCode
        ? (commandOf(text) ?? (asked || node.kind === 'path' || isValue(text) ? text : undefined))
        : node.kind === 'path'
          ? text
          : node.kind === 'link'
            ? node.href.replace(/^mailto:/, '') || undefined
            : undefined
      before += text
      if (asked) lastEnd = before.length
      out.push(copy === undefined ? { node, styles } : { node, styles, copy })
    }
  }

  walk(nodes, [])
  return out
}

// Pieces grouped into the units a line may break between: each word with the space after it.
// A piece to copy stays whole, and so do the marks that touch it.
export const units = (list: Piece[]): Piece[][] => {
  const out: Piece[][] = []
  let unit: Piece[] = []

  for (const piece of list) {
    if (piece.node.kind !== 'plain' || piece.copy !== undefined) {
      unit.push(piece)
      continue
    }
    for (const text of piece.node.text.match(/\S+\s*|\s+/g) ?? []) {
      unit.push({ ...piece, node: { kind: 'plain', text } })
      if (/\s$/.test(text)) {
        out.push(unit)
        unit = []
      }
    }
  }

  if (unit.length > 0) out.push(unit)
  return out
}
