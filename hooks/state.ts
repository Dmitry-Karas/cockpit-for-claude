// What the parts of cockpit share: the values kept in $.state, and the switches.

import { atom, read } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import { DEFAULT_STYLE, type Look, isStyleName, lookOf, schemeOf } from './styles'

const styleAtom = atom({ plugin: 'cockpit', key: 'style' } as const, DEFAULT_STYLE as string)
const schemeAtom = atom({ plugin: 'cockpit', key: 'scheme' } as const, 'dark')
const offAtom = atom({ plugin: 'cockpit', key: 'off' } as const, [] as string[])

// What the window's switches turn on and off.
export const PARTS: Record<string, string> = {
  tools: 'icon and time beside tool rows',
  messages: 'label above your messages',
  turn: 'turn summary and the files it changed',
  live: 'waiting line: what Claude is doing now',
  models: 'model and effort buttons in the status line',
  limits: 'context and limit meters in the status line',
  notify: 'notification when a long turn ends or Claude waits for you',
  next: 'buttons of the next step beside the changed files',
  asks: 'what a command risks, above its permission request',
}

export async function currentLook($: EngineInterface): Promise<Look> {
  const name = await read($, styleAtom)
  return lookOf(isStyleName(name) ? name : DEFAULT_STYLE, schemeOf(await read($, schemeAtom)))
}

export async function isOff($: EngineInterface, part: string): Promise<boolean> {
  return (await read($, offAtom)).includes(part)
}
