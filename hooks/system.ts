// What differs between macOS, Linux, Windows and WSL, asked of the engine.

import type { EngineInterface } from 'claude-code'

import { setZoneShift } from './meter'
import { appleNotice, toastScript } from './notify'
import type { LinkTarget } from './paths'
import { settings } from './settings'

type Platform = 'macos' | 'windows' | 'wsl' | 'linux' | 'unknown'

let platform: Platform | undefined
let foundTarget: Promise<LinkTarget> | undefined

async function platformOf($: EngineInterface): Promise<Platform> {
  return (platform ??= (await $.session.info().catch(() => undefined))?.platform ?? 'unknown')
}

async function powershell($: EngineInterface, script: string) {
  return $.process.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', script], { timeoutMs: 15_000 })
}

// A notification of the system itself, for a terminal that has none of its own. Where the
// program is missing nothing is shown.
export async function systemNotify($: EngineInterface, title: string, text: string): Promise<void> {
  const on = await platformOf($)
  if (on === 'macos') await $.process.run(appleNotice(title, text), { timeoutMs: 5000 })
  else if (on === 'linux') await $.process.run(['notify-send', '--app-name=Claude Code', '--', title, text], { timeoutMs: 5000 })
  else if (on === 'windows' || on === 'wsl') await powershell($, toastScript(title, text))
}

const VSCODE_APP = '/Applications/Visual Studio Code.app'

// VS Code where it is installed, else what the system opens a file with.
async function findTarget($: EngineInterface): Promise<LinkTarget> {
  const on = await platformOf($)
  if (on === 'macos' && (await $.fs.exists(VSCODE_APP).catch(() => false))) return 'vscode'
  const found = await $.process.run([on === 'windows' ? 'where' : 'which', 'code'], { timeoutMs: 5000 }).catch(() => undefined)
  return found?.exitCode === 0 ? 'vscode' : 'file'
}

export async function linkTargetOf($: EngineInterface): Promise<LinkTarget> {
  return settings.links === 'auto' ? (foundTarget ??= findTarget($)) : settings.links
}

// WSL is often left in UTC while Windows knows the person's time: the difference is taken
// from there. A terminal with a zone of its own is believed.
export async function findZone($: EngineInterface): Promise<void> {
  if ((await platformOf($)) !== 'wsl' || new Date(await $.clock.now()).getTimezoneOffset() !== 0) return
  const { exitCode, stdout } = await powershell($, '[int][TimeZoneInfo]::Local.GetUtcOffset([DateTime]::UtcNow).TotalMinutes')
  const minutes = Number.parseInt(stdout, 10)
  if (exitCode === 0 && Math.abs(minutes) <= 14 * 60) setZoneShift(minutes)
}
