// File paths of every system, as plain functions. Windows writes them with a drive and
// backslashes; here they are kept with slashes, which Windows takes too.

const DRIVE = /^[a-z]:[\\/]/i

export const isWindowsPath = (path: string): boolean => DRIVE.test(path) || path.startsWith('\\\\')
export const isAbsolute = (path: string): boolean => path.startsWith('/') || isWindowsPath(path)
export const baseName = (path: string): string => path.split(/[\\/]/).filter(Boolean).pop() ?? path

// Joins a path onto a directory and folds "." and "..". A backslash parts folders on
// Windows alone: elsewhere it may stand in a name.
export const resolvePath = (cwd: string, path: string): string => {
  const isWindows = isWindowsPath(path) || (isWindowsPath(cwd) && !path.startsWith('/'))
  const joined = isAbsolute(path) ? path : `${cwd}/${path}`
  const whole = isWindows ? joined.replace(/\\/g, '/') : joined
  const root = !isWindows ? '/' : whole.startsWith('//') ? '//' : `${whole[0]!.toUpperCase()}:/`
  const out: string[] = []
  for (const part of whole.slice(isWindows && DRIVE.test(whole) ? 3 : 0).split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return root + out.join('/')
}

// The path as seen from `folder`; undefined for one that is not in it.
export const insideOf = (folder: string, path: string): string | undefined => {
  const root = resolvePath('/', folder).replace(/\/$/, '')
  const whole = resolvePath(folder, path)
  const same = (text: string) => (isWindowsPath(folder) ? text.toLowerCase() : text)
  return same(whole).startsWith(`${same(root)}/`) ? whole.slice(root.length + 1) : undefined
}

export type LinkTarget = 'vscode' | 'cursor' | 'file'

// The link that opens a file, whose path is whole; `at` is its line, as ":12", and `distro`
// the Linux of WSL it is in.
export const linkOf = (path: string, at: string, target: LinkTarget, distro: string | null): string => {
  const plain = encodeURI(path).replace(/[?#]/g, encodeURIComponent)
  const rooted = plain.startsWith('/') ? plain : `/${plain}`
  if (target !== 'file') return distro ? `${target}://vscode-remote/wsl+${distro}${rooted}${at}` : `${target}://file${rooted}${at}`
  if (distro) return `file://wsl.localhost/${distro}${rooted}`
  return plain.startsWith('//') ? `file:${plain}` : `file://${rooted}`
}
