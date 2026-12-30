// The options a person sets for the plugin, and what depends on them. `register` reads them
// anew at each load, before anything is drawn.

import type { LinkTarget } from './paths'

const SIGNS = {
  full: { copy: '⧉ ', edit: '✎', window: '⛭' },
  // In nearly every font.
  plain: { copy: '□ ', edit: '*', window: '≡' },
}

// The Latin letters and marks of a keyboard, row by row.
const LATIN = "qwertyuiop[]asdfghjkl;zxcvbnm'\\,."

type Words = { names: string[]; asks: string[]; or: string[] }

export const settings = {
  links: 'auto' as LinkTarget | 'auto',
  signs: SIGNS.full,
  layout: '',
  words: { names: [], asks: [], or: [] } as Words,
}

// "names: a, b*; asks: c; or: d": words of another language, `*` for any ending.
export const wordsOf = (text: string): Words => {
  const found: Words = { names: [], asks: [], or: [] }
  for (const part of text.split(';')) {
    const [, kind, list = ''] = /^\s*(names|asks|or)\s*:(.*)$/is.exec(part) ?? []
    if (kind) found[kind.toLowerCase() as keyof Words] = list.split(',').map(word => word.trim()).filter(Boolean)
  }
  return found
}

export const applySettings = (options: Readonly<Record<string, unknown>>): void => {
  const textOf = (name: string) => (typeof options[name] === 'string' ? (options[name] as string) : '')
  const links = textOf('links')
  settings.links = links === 'vscode' || links === 'cursor' || links === 'file' ? links : 'auto'
  settings.signs = textOf('signs') === 'plain' ? SIGNS.plain : SIGNS.full
  settings.layout = [...textOf('layout')].length === LATIN.length ? textOf('layout').toLowerCase() : ''
  settings.words = wordsOf(textOf('words'))
}

// The Latin key a letter of the person's layout is typed with.
export const latinOf = (letter: string): string | undefined => {
  const at = settings.layout === '' || [...letter].length !== 1 ? -1 : [...settings.layout].indexOf(letter.toLowerCase())
  return at < 0 ? undefined : LATIN[at]
}
