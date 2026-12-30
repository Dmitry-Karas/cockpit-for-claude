// The looks `/cockpit` switches between. Change colors here.
// Theme keys ('suggestion', 'warning', ...) follow the person's theme;
// a hex color stays the same in every theme, so each hex comes in a dark and a light variant.

import type { CalloutType } from './parse'

export type Scheme = 'dark' | 'light'
type PaletteName =
  | 'nord' | 'dracula' | 'gruvbox' | 'ocean'
  | 'tokyo' | 'catppuccin' | 'rosepine' | 'solarized' | 'matrix'
  | 'synthwave' | 'forest' | 'sakura' | 'sunset' | 'xmas'
  | 'aurora' | 'cyberpunk' | 'galaxy' | 'lavender' | 'candy' | 'lava' | 'arctic' | 'coffee' | 'cozy'
  | 'onedark' | 'monokai' | 'github' | 'vscode' | 'nightowl' | 'palenight' | 'kanagawa' | 'ayu' | 'cobalt2' | 'horizon'
  | 'tron' | 'plasma' | 'acid' | 'vaporwave' | 'arcade' | 'rave'
  | 'miami' | 'blacklight' | 'electric' | 'laser' | 'glitch' | 'halloween' | 'hologram' | 'abyss' | 'tropic' | 'casino'
  | 'tomorrow' | 'nightfox' | 'flexoki' | 'iceberg' | 'sonokai' | 'oxocarbon' | 'snazzy' | 'shades'
export type StyleName = 'vivid' | 'calm' | 'neon' | 'mono' | 'minimal' | PaletteName

export const STYLE_NAMES: readonly StyleName[] = [
  'vivid', 'calm', 'neon', 'mono', 'minimal', 'nord', 'dracula', 'gruvbox', 'ocean',
  'tokyo', 'catppuccin', 'rosepine', 'solarized', 'matrix', 'synthwave', 'forest', 'sakura', 'sunset', 'xmas',
  'aurora', 'cyberpunk', 'galaxy', 'lavender', 'candy', 'lava', 'arctic', 'coffee', 'cozy',
  'onedark', 'monokai', 'github', 'vscode', 'nightowl', 'palenight', 'kanagawa', 'ayu', 'cobalt2', 'horizon',
  'tron', 'plasma', 'acid', 'vaporwave', 'arcade', 'rave',
  'miami', 'blacklight', 'electric', 'laser', 'glitch', 'halloween', 'hologram', 'abyss', 'tropic', 'casino',
  'tomorrow', 'nightfox', 'flexoki', 'iceberg', 'sonokai', 'oxocarbon', 'snazzy', 'shades',
]
// The ones `/cockpit` lists at first; the others are a press away.
export const MAIN_STYLES: readonly StyleName[] = [
  'vivid', 'calm', 'neon', 'mono', 'minimal', 'nord', 'dracula', 'gruvbox', 'tokyo', 'catppuccin', 'github', 'snazzy',
]
export const DEFAULT_STYLE: StyleName = 'vivid'

export const STYLE_NOTES: Record<StyleName, string> = {
  vivid: 'theme colors, gradient heading, code on a chip',
  calm: 'theme colors, no gradient or chip',
  neon: 'bright colors',
  mono: 'no colors, bold and italic only',
  minimal: 'like calm, without the frame',
  nord: 'cold muted blues',
  dracula: 'purple, pink, green',
  gruvbox: 'warm retro colors',
  ocean: 'teal and sky blue',
  tokyo: 'city at night: blue, lilac, mint',
  catppuccin: 'soft pastels',
  rosepine: 'muted rose and gold',
  solarized: 'classic balanced colors',
  matrix: 'green terminal',
  synthwave: 'eighties neon: pink and teal',
  forest: 'moss, bark, pine',
  sakura: 'cherry blossom: pink and tender green',
  sunset: 'ember, coral, purple',
  xmas: 'fir tree, lights, gold',
  aurora: 'northern lights: green, teal, violet',
  cyberpunk: 'night city: acid yellow, cyan, magenta',
  galaxy: 'deep space: indigo, violet, stardust',
  lavender: 'quiet lilac field, sage',
  candy: 'bubblegum, mint, lemon',
  lava: 'glowing orange over basalt',
  arctic: 'clear ice and pale sky',
  coffee: 'espresso, caramel, cream',
  cozy: 'low glare, for long evenings',
  onedark: 'One Dark, from Atom: blue, purple, green',
  monokai: 'Monokai, from Sublime Text: pink, lime, cyan',
  github: 'GitHub: clear blue and calm green',
  vscode: 'VS Code Dark+: blue, teal, clay',
  nightowl: 'Night Owl: soft blue, lilac, mint',
  palenight: 'Material Palenight: lilac and sky',
  kanagawa: 'Kanagawa: ink, wave blue, old gold',
  ayu: 'Ayu: amber, sky, fresh green',
  cobalt2: 'Cobalt2: bright yellow over deep blue',
  horizon: 'Horizon: coral, peach, turquoise',
  tron: 'neon grid: ice cyan, electric blue, orange',
  plasma: 'neon plasma: violet, magenta, orange',
  acid: 'neon acid: lime, toxic green, violet',
  vaporwave: 'soft neon: pink, lilac, sky',
  arcade: 'neon arcade: yellow, cherry, maze blue',
  rave: 'neon rave: hot pink, lime, laser blue',
  miami: 'neon Miami: flamingo, turquoise, sunset',
  blacklight: 'neon under UV: violet, white glow, lime',
  electric: 'neon lightning: yellow, white, arc blue',
  laser: 'neon laser: ruby red, pink, cold white',
  glitch: 'neon glitch: cyan, red, white noise',
  halloween: 'neon Halloween: pumpkin, purple, slime',
  hologram: 'soft neon foil: mint, lilac, ice, blush',
  abyss: 'deep sea glow: plankton teal, jellyfish violet',
  tropic: 'neon tropics: parrot green, mango, hibiscus',
  casino: 'neon casino: gold, red, table green',
  tomorrow: 'Tomorrow Night: calm blue, plum, sand',
  nightfox: 'Nightfox: dusk blue, violet, teal',
  flexoki: 'Flexoki: ink on paper, earthy reds and greens',
  iceberg: 'Iceberg: cold slate blue, quiet lilac',
  sonokai: 'Sonokai: vivid pink, lime, sky, orange',
  oxocarbon: 'Oxocarbon, from IBM: hot pink, blue, teal on carbon',
  snazzy: 'Snazzy: bright candy neon on slate',
  shades: 'Shades of Purple: bold yellow over violet',
}

export type Look = {
  frame?: string
  isFramed: boolean
  heading?: string
  marker?: string
  bold?: string
  code?: string
  // Background of `inline code`; absent, no chip.
  chip?: string
  // Colors of the `#` heading's letters; absent, one color.
  headingGradient?: readonly string[]
  tableHeader?: string
  // Background of every second table row; absent, none.
  zebra?: string
  done?: string
  callout: Record<CalloutType, string | undefined>
}

const THEME_CALLOUTS: Look['callout'] = {
  note: 'suggestion',
  tip: 'success',
  important: 'merged',
  warning: 'warning',
  caution: 'error',
}

const calm = (): Look => ({
  frame: 'subtle',
  isFramed: true,
  heading: 'suggestion',
  marker: 'warning',
  bold: 'success',
  code: 'merged',
  tableHeader: 'suggestion',
  done: 'success',
  callout: THEME_CALLOUTS,
})

// A palette of its own: [dark, light] for each color.
type Pair = readonly [string, string]
type Palette = Record<
  'frame' | 'heading' | 'heading2' | 'marker' | 'bold' | 'code' | 'chip' | 'zebra' | 'ok' | 'warn' | 'bad' | 'note',
  Pair
> & { heading3?: Pair }

const PALETTES: Record<PaletteName, Palette> = {
  nord: {
    frame: ['#4c566a', '#aeb7c7'], heading: ['#88c0d0', '#2f6f86'], heading2: ['#81a1c1', '#41658f'],
    marker: ['#ebcb8b', '#94690f'], bold: ['#a3be8c', '#4f7236'], code: ['#b48ead', '#83517b'],
    chip: ['#2e3440', '#e5e9f0'], zebra: ['#272c36', '#eef1f6'],
    ok: ['#a3be8c', '#4f7236'], warn: ['#ebcb8b', '#94690f'], bad: ['#bf616a', '#a3323d'], note: ['#81a1c1', '#41658f'],
  },
  dracula: {
    frame: ['#6272a4', '#a9b1cc'], heading: ['#bd93f9', '#6f3fc0'], heading2: ['#ff79c6', '#b8327f'],
    marker: ['#f1fa8c', '#7d7400'], bold: ['#50fa7b', '#14792f'], code: ['#ff79c6', '#b8327f'],
    chip: ['#343746', '#f1ecfb'], zebra: ['#262833', '#f6f4fb'],
    ok: ['#50fa7b', '#14792f'], warn: ['#ffb86c', '#a65a00'], bad: ['#ff5555', '#c21f1f'], note: ['#8be9fd', '#0b7285'],
  },
  gruvbox: {
    frame: ['#665c54', '#bdae93'], heading: ['#fabd2f', '#8f5f0a'], heading2: ['#fe8019', '#af3a03'],
    marker: ['#fe8019', '#af3a03'], bold: ['#b8bb26', '#6b6a08'], code: ['#8ec07c', '#427b58'],
    chip: ['#32302f', '#f2e5bc'], zebra: ['#2a2827', '#f7efd2'],
    ok: ['#b8bb26', '#6b6a08'], warn: ['#fabd2f', '#8f5f0a'], bad: ['#fb4934', '#9d0006'], note: ['#83a598', '#076678'],
  },
  ocean: {
    frame: ['#2f5d75', '#9dbccb'], heading: ['#4fc3f7', '#0277a8'], heading2: ['#4dd0c0', '#00796b'],
    marker: ['#ffca7a', '#9a6200'], bold: ['#4dd0c0', '#00796b'], code: ['#9fa8ff', '#4350b0'],
    chip: ['#12303f', '#e0f1f8'], zebra: ['#0f2733', '#edf7fb'],
    ok: ['#69d8a0', '#1b7a48'], warn: ['#ffca7a', '#9a6200'], bad: ['#ff7b7b', '#bf2c2c'], note: ['#4fc3f7', '#0277a8'],
  },
  tokyo: {
    frame: ['#565f89', '#a8aecb'], heading: ['#7aa2f7', '#2e5fc4'], heading2: ['#bb9af7', '#7847bd'],
    marker: ['#e0af68', '#8c6012'], bold: ['#9ece6a', '#4b6f1c'], code: ['#7dcfff', '#0b6e92'],
    chip: ['#24283b', '#e4e7f3'], zebra: ['#1e2130', '#f1f3f9'],
    ok: ['#9ece6a', '#4b6f1c'], warn: ['#e0af68', '#8c6012'], bad: ['#f7768e', '#b8294a'], note: ['#7aa2f7', '#2e5fc4'],
  },
  catppuccin: {
    frame: ['#6c7086', '#acb0be'], heading: ['#cba6f7', '#8839ef'], heading2: ['#f5c2e7', '#b03c8c'],
    marker: ['#fab387', '#b84a05'], bold: ['#a6e3a1', '#2f7d20'], code: ['#94e2d5', '#137075'],
    chip: ['#313244', '#e6e9ef'], zebra: ['#262637', '#f2f4f8'],
    ok: ['#a6e3a1', '#2f7d20'], warn: ['#f9e2af', '#996000'], bad: ['#f38ba8', '#c20d35'], note: ['#89b4fa', '#1e66f5'],
  },
  rosepine: {
    frame: ['#6e6a86', '#b5afb8'], heading: ['#ebbcba', '#a8504c'], heading2: ['#c4a7e7', '#76609a'],
    marker: ['#f6c177', '#a0640c'], bold: ['#9ccfd8', '#3f7480'], code: ['#c4a7e7', '#76609a'],
    chip: ['#26233a', '#f2e9e1'], zebra: ['#211f30', '#faf4ed'],
    ok: ['#9ccfd8', '#3f7480'], warn: ['#f6c177', '#a0640c'], bad: ['#eb6f92', '#a34462'], note: ['#9ccfd8', '#286983'],
  },
  solarized: {
    frame: ['#586e75', '#a9b5b5'], heading: ['#268bd2', '#1a6ca8'], heading2: ['#2aa198', '#1b7a73'],
    marker: ['#e0632e', '#b03f10'], bold: ['#859900', '#5f6d00'], code: ['#2aa198', '#1b7a73'],
    chip: ['#073642', '#eee8d5'], zebra: ['#06303b', '#f7f1df'],
    ok: ['#859900', '#5f6d00'], warn: ['#b58900', '#846400'], bad: ['#ee5753', '#b92320'], note: ['#868bd8', '#5257a8'],
  },
  matrix: {
    frame: ['#1f6b35', '#94c4a2'], heading: ['#00ff66', '#007a33'], heading2: ['#a6ff00', '#4d7300'],
    marker: ['#a6ff00', '#4d7300'], bold: ['#5dff9b', '#00692c'], code: ['#00d9a3', '#00705a'],
    chip: ['#0b2614', '#e0f5e7'], zebra: ['#091d10', '#eef9f1'],
    ok: ['#00ff66', '#007a33'], warn: ['#e5ff00', '#6f7300'], bad: ['#ff5c5c', '#b82424'], note: ['#00d9a3', '#00705a'],
  },
  synthwave: {
    frame: ['#6a4c9c', '#b8a4d6'], heading: ['#ff7edb', '#b8268f'], heading2: ['#72f1f8', '#0a7480'],
    marker: ['#fede5d', '#856b00'], bold: ['#72f1b8', '#0f7550'], code: ['#ff8b39', '#ab4c05'],
    chip: ['#34294f', '#f3e8fa'], zebra: ['#2a213f', '#f8f2fc'],
    ok: ['#72f1b8', '#0f7550'], warn: ['#fede5d', '#856b00'], bad: ['#fe4450', '#c01824'], note: ['#72f1f8', '#0a7480'],
  },
  forest: {
    frame: ['#5c6a5e', '#a9b8a6'], heading: ['#a7c080', '#55701f'], heading2: ['#83c092', '#2f7550'],
    marker: ['#dbbc7f', '#876214'], bold: ['#83c092', '#2f7550'], code: ['#e69875', '#a34e22'],
    chip: ['#2d353b', '#e9eedd'], zebra: ['#272e33', '#f3f6ea'],
    ok: ['#a7c080', '#55701f'], warn: ['#dbbc7f', '#876214'], bad: ['#e67e80', '#b33638'], note: ['#7fbbb3', '#2c706b'],
  },
  sakura: {
    frame: ['#8a6577', '#d4b3c1'], heading: ['#ff9ebb', '#b83a66'], heading2: ['#ffc8dd', '#a34f7d'],
    marker: ['#ffb3a7', '#b04a38'], bold: ['#b5e0a8', '#44752f'], code: ['#d9b8ff', '#7c4bb0'],
    chip: ['#3b2a33', '#fdebf1'], zebra: ['#2f232a', '#fef5f8'],
    ok: ['#b5e0a8', '#44752f'], warn: ['#ffd59e', '#92600f'], bad: ['#ff6b81', '#bd2440'], note: ['#a9d3ff', '#2d69a3'],
  },
  sunset: {
    frame: ['#7d5068', '#cfaab6'], heading: ['#ff9a56', '#b34a00'], heading2: ['#ff5e7e', '#bd2450'],
    marker: ['#ffd166', '#8a6300'], bold: ['#ff9e9e', '#b03838'], code: ['#d68cff', '#8536b0'],
    chip: ['#3a2230', '#fdeae0'], zebra: ['#2f1d28', '#fef5ef'],
    ok: ['#9fdc8c', '#3e7528'], warn: ['#ffd166', '#8a6300'], bad: ['#ff4d5e', '#bf1f32'], note: ['#8fb8ff', '#345fb0'],
  },
  xmas: {
    frame: ['#3f7a52', '#9dc2a8'], heading: ['#ff5f5f', '#b81f1f'], heading2: ['#5fd787', '#1a7a3c'],
    marker: ['#ffd75f', '#8a6500'], bold: ['#5fd787', '#1a7a3c'], code: ['#ffd75f', '#8a6500'],
    chip: ['#17301f', '#e6f4e9'], zebra: ['#132619', '#f2f9f3'],
    ok: ['#5fd787', '#1a7a3c'], warn: ['#ffaf5f', '#a35400'], bad: ['#ff5f5f', '#b81f1f'], note: ['#afd7ff', '#2b679e'],
  },
  aurora: {
    frame: ['#3d6b73', '#9cc4c4'], heading: ['#5ef2c2', '#0a7a5c'], heading2: ['#a98bff', '#6a45c9'],
    marker: ['#7fe0ff', '#0b6f94'], bold: ['#9df59a', '#2f7a2c'], code: ['#c3a6ff', '#6a45c9'],
    chip: ['#1c2b3a', '#e4f4f2'], zebra: ['#17232f', '#f0f9f8'],
    ok: ['#5ef2c2', '#0a7a5c'], warn: ['#ffd97a', '#8a6400'], bad: ['#ff7a9c', '#b8264f'], note: ['#7fe0ff', '#0b6f94'],
  },
  cyberpunk: {
    frame: ['#7a3b8f', '#c9a3d6'], heading: ['#fcee0a', '#756c00'], heading2: ['#ff2a9d', '#c2107a'],
    marker: ['#00f0ff', '#007985'], bold: ['#00f0ff', '#007985'], code: ['#ff6ac1', '#b81c78'],
    chip: ['#2a1836', '#f8e8f6'], zebra: ['#20132a', '#fcf3fb'],
    ok: ['#39ff9f', '#00794a'], warn: ['#fcb400', '#8c6100'], bad: ['#ff4060', '#c4143a'], note: ['#00f0ff', '#007985'],
  },
  galaxy: {
    frame: ['#4b4a8a', '#aeadd6'], heading: ['#a48bff', '#5b3fd1'], heading2: ['#ff8ad8', '#b0308a'],
    marker: ['#ffd1f5', '#a03f8c'], bold: ['#8fd3ff', '#1f6a9e'], code: ['#ffb3e6', '#a8357f'],
    chip: ['#231f45', '#eceafb'], zebra: ['#1c1937', '#f5f4fd'],
    ok: ['#7ee8c0', '#13765a'], warn: ['#ffd58a', '#8c6208'], bad: ['#ff6f91', '#bb2650'], note: ['#8fb4ff', '#3458b8'],
  },
  lavender: {
    frame: ['#6f6891', '#bdb7d6'], heading: ['#c5b3ff', '#6b50b8'], heading2: ['#e6b8f0', '#95489f'],
    marker: ['#a8d5ba', '#377553'], bold: ['#b9e0c8', '#377553'], code: ['#d9c2ff', '#7450ad'],
    chip: ['#2e2a42', '#f0ecfa'], zebra: ['#262337', '#f7f5fc'],
    ok: ['#a8d5ba', '#377553'], warn: ['#f2d49b', '#8c6414'], bad: ['#f29bb0', '#ad3a58'], note: ['#a9c4f5', '#3f62a8'],
  },
  candy: {
    frame: ['#a05c86', '#e0b0cb'], heading: ['#ff8fd0', '#bf2c82'], heading2: ['#8ff5d6', '#0c7a60'],
    marker: ['#fff08a', '#7c6c00'], bold: ['#8ff5d6', '#0c7a60'], code: ['#b6b0ff', '#5a50c4'],
    chip: ['#3a2440', '#fdeaf6'], zebra: ['#2d1d33', '#fef4fa'],
    ok: ['#8ff5a8', '#1a7a38'], warn: ['#ffe066', '#7f6800'], bad: ['#ff6680', '#c4203f'], note: ['#8fd8ff', '#146a99'],
  },
  lava: {
    frame: ['#7a4030', '#d6a898'], heading: ['#ff8a3d', '#b04800'], heading2: ['#ff4a3d', '#c42415'],
    marker: ['#ffc24a', '#8a5f00'], bold: ['#ffc9a3', '#a04a14'], code: ['#ffab8a', '#a8441c'],
    chip: ['#33201b', '#fbe9e2'], zebra: ['#291a16', '#fdf4f0'],
    ok: ['#b5d66b', '#56700f'], warn: ['#ffc24a', '#8a5f00'], bad: ['#ff5a4d', '#c42415'], note: ['#9fc0d9', '#38658a'],
  },
  arctic: {
    frame: ['#4f7389', '#a9c5d4'], heading: ['#a8e6ff', '#0d6f94'], heading2: ['#d6f0ff', '#3c6d8a'],
    marker: ['#7cc8ff', '#1a68a8'], bold: ['#e3f6ff', '#28617e'], code: ['#b5ccff', '#3d5cb0'],
    chip: ['#1d3140', '#e6f3fa'], zebra: ['#182835', '#f2f9fc'],
    ok: ['#8fe3cf', '#14755f'], warn: ['#ffe0a3', '#8a640f'], bad: ['#ff8f9f', '#b8304a'], note: ['#7cc8ff', '#1a68a8'],
  },
  coffee: {
    frame: ['#75604f', '#c7b4a3'], heading: ['#e0b283', '#85561f'], heading2: ['#f2ddc0', '#77603e'],
    marker: ['#d9925b', '#9c5418'], bold: ['#f2ddc0', '#77532c'], code: ['#d4a5a0', '#93504a'],
    chip: ['#332a24', '#f4ebe1'], zebra: ['#2a231e', '#faf5ef'],
    ok: ['#b3c48a', '#5a6d25'], warn: ['#edc069', '#8a6210'], bad: ['#e07a66', '#ab3a26'], note: ['#9fb8c4', '#416a7c'],
  },
  cozy: {
    frame: ['#5f5d57', '#bcb8ae'], heading: ['#d8c3a0', '#77603a'], heading2: ['#b8c4a8', '#566b45'],
    marker: ['#c9a98a', '#86603a'], bold: ['#d3cdb8', '#635d47'], code: ['#a9bfb8', '#44695f'],
    chip: ['#2f2d2a', '#f1eee6'], zebra: ['#282623', '#f8f6f1'],
    ok: ['#a9bf95', '#53703a'], warn: ['#dcbd84', '#80632a'], bad: ['#d08c80', '#9c4438'], note: ['#9cb2c2', '#4a677b'],
  },
  // The palettes of well-known editor themes; some light variants are darkened to read well.
  onedark: {
    frame: ['#5c6370', '#a9adb7'], heading: ['#61afef', '#2f62d0'], heading2: ['#c678dd', '#a626a4'],
    marker: ['#d19a66', '#986801'], bold: ['#98c379', '#3d7d3c'], code: ['#56b6c2', '#0b7285'],
    chip: ['#2c313a', '#eceef2'], zebra: ['#262a31', '#f5f6f8'],
    ok: ['#98c379', '#3d7d3c'], warn: ['#e5c07b', '#8a6100'], bad: ['#e06c75', '#c4332a'], note: ['#61afef', '#2f62d0'],
  },
  monokai: {
    frame: ['#75715e', '#b5b1a0'], heading: ['#ff4f8b', '#c4135a'], heading2: ['#ae81ff', '#7440c9'],
    marker: ['#fd971f', '#a65400'], bold: ['#a6e22e', '#4f7300'], code: ['#66d9ef', '#0b7189'],
    chip: ['#34352e', '#f1f0e8'], zebra: ['#2a2b25', '#f8f7f2'],
    ok: ['#a6e22e', '#4f7300'], warn: ['#e6db74', '#7d6b00'], bad: ['#f92672', '#c4135a'], note: ['#66d9ef', '#0b7189'],
  },
  github: {
    frame: ['#484f58', '#afb8c1'], heading: ['#58a6ff', '#0969da'], heading2: ['#bc8cff', '#8250df'],
    marker: ['#ffa657', '#953800'], bold: ['#7ee787', '#116329'], code: ['#a5d6ff', '#0a3069'],
    chip: ['#262c36', '#eaeef2'], zebra: ['#1b2028', '#f6f8fa'],
    ok: ['#3fb950', '#1a7f37'], warn: ['#d29922', '#8a5c00'], bad: ['#f85149', '#cf222e'], note: ['#58a6ff', '#0969da'],
  },
  vscode: {
    frame: ['#5a5a5a', '#b8b8b8'], heading: ['#569cd6', '#0451a5'], heading2: ['#c586c0', '#af00db'],
    marker: ['#dcdcaa', '#795e26'], bold: ['#4ec9b0', '#1b6f86'], code: ['#ce9178', '#a31515'],
    chip: ['#2d2d30', '#eeeeee'], zebra: ['#252526', '#f7f7f7'],
    ok: ['#73b06a', '#1b7a1b'], warn: ['#dcb862', '#85601a'], bad: ['#f14c4c', '#cd2a1e'], note: ['#569cd6', '#0451a5'],
  },
  nightowl: {
    frame: ['#5f7e97', '#a5b4c0'], heading: ['#82aaff', '#3a62bd'], heading2: ['#c792ea', '#8a3fb3'],
    marker: ['#f78c6c', '#b0461f'], bold: ['#addb67', '#4c7310'], code: ['#7fdbca', '#0a7074'],
    chip: ['#0f2c44', '#eaf0f5'], zebra: ['#0b2236', '#f5f8fa'],
    ok: ['#addb67', '#4c7310'], warn: ['#ecc48d', '#8a5f10'], bad: ['#ef5350', '#c22d2b'], note: ['#82aaff', '#3a62bd'],
  },
  palenight: {
    frame: ['#676e95', '#b3b7cc'], heading: ['#c792ea', '#7c3fb5'], heading2: ['#82aaff', '#3a62c8'],
    marker: ['#ffcb6b', '#8a6000'], bold: ['#c3e88d', '#4a7318'], code: ['#89ddff', '#0b6f90'],
    chip: ['#32374d', '#eceef7'], zebra: ['#292d3e', '#f5f6fb'],
    ok: ['#c3e88d', '#4a7318'], warn: ['#ffcb6b', '#8a6000'], bad: ['#ff5370', '#c4203f'], note: ['#82aaff', '#3a62c8'],
  },
  kanagawa: {
    frame: ['#625e70', '#b5ae92'], heading: ['#7e9cd8', '#4d699b'], heading2: ['#957fb8', '#624c83'],
    marker: ['#ffa066', '#a34f00'], bold: ['#98bb6c', '#55702c'], code: ['#7aa89f', '#3a6963'],
    chip: ['#2a2a37', '#f0ead0'], zebra: ['#22222c', '#f8f5e6'],
    ok: ['#98bb6c', '#55702c'], warn: ['#e6c384', '#826010'], bad: ['#e46876', '#b8364a'], note: ['#7fb4ca', '#3d6d8c'],
  },
  ayu: {
    frame: ['#565b66', '#b3b7bd'], heading: ['#ffb454', '#a35a00'], heading2: ['#ff8f40', '#b34a0a'],
    marker: ['#59c2ff', '#1a70a8'], bold: ['#aad94c', '#557300'], code: ['#95e6cb', '#23785c'],
    chip: ['#2a2f3a', '#eff1f3'], zebra: ['#1f232c', '#f7f8f9'],
    ok: ['#aad94c', '#557300'], warn: ['#e6b450', '#8a6200'], bad: ['#f07178', '#c93a42'], note: ['#59c2ff', '#1a70a8'],
  },
  cobalt2: {
    frame: ['#2f6ea5', '#9dbdd8'], heading: ['#ffc600', '#806200'], heading2: ['#ff9d00', '#a35400'],
    marker: ['#ff628c', '#c2255c'], bold: ['#9effff', '#06707a'], code: ['#4db5ff', '#0a5fb0'],
    chip: ['#193549', '#e4eef7'], zebra: ['#15293a', '#f2f7fb'],
    ok: ['#3ad900', '#1f7a00'], warn: ['#ff9d00', '#a35400'], bad: ['#ff628c', '#c2255c'], note: ['#4db5ff', '#0a5fb0'],
  },
  horizon: {
    frame: ['#6c6f93', '#b9b6c4'], heading: ['#f0708c', '#c02f52'], heading2: ['#fab795', '#a84f1e'],
    marker: ['#b877db', '#8440a8'], bold: ['#fac29a', '#8f5212'], code: ['#59e1e3', '#0c7277'],
    chip: ['#2e303e', '#fbeee9'], zebra: ['#232530', '#fdf6f3'],
    ok: ['#29d398', '#0c7a55'], warn: ['#fac25e', '#8a6000'], bad: ['#f4506c', '#c02a48'], note: ['#26bbd9', '#0b6f86'],
  },
  // Neon: the heading runs through three colors.
  tron: {
    frame: ['#1f6f8b', '#9cc6d4'], heading: ['#6ff3ff', '#00738a'], heading2: ['#2f9bff', '#0a5fc0'], heading3: ['#ff9a1f', '#a34f00'],
    marker: ['#ff9a1f', '#a34f00'], bold: ['#d6fbff', '#0f6478'], code: ['#ffb84d', '#945400'],
    chip: ['#0c2430', '#e2f4f8'], zebra: ['#0a1c26', '#f0f9fb'],
    ok: ['#3dffc0', '#00755a'], warn: ['#ffd23f', '#806200'], bad: ['#ff4d4d', '#c41f1f'], note: ['#2f9bff', '#0a5fc0'],
  },
  plasma: {
    frame: ['#6a35c9', '#bda6e6'], heading: ['#b26bff', '#7a1fd6'], heading2: ['#ff3dbb', '#c01486'], heading3: ['#ff8a2b', '#a84a00'],
    marker: ['#ff8a2b', '#a84a00'], bold: ['#ff7ad9', '#b01c86'], code: ['#8fa2ff', '#3f50cc'],
    chip: ['#241540', '#f1e9fd'], zebra: ['#1b1030', '#f8f4fe'],
    ok: ['#4dffa6', '#00784a'], warn: ['#ffc93d', '#856000'], bad: ['#ff4668', '#c4143c'], note: ['#5cc8ff', '#0a6a9e'],
  },
  acid: {
    frame: ['#5a7a12', '#b5c98a'], heading: ['#c6ff00', '#557000'], heading2: ['#39ff14', '#147a00'], heading3: ['#00ffd0', '#007561'],
    marker: ['#d36bff', '#8a22b8'], bold: ['#39ff14', '#147a00'], code: ['#dc8cff', '#8a22b8'],
    chip: ['#1d2a08', '#eff7dc'], zebra: ['#162006', '#f7fbec'],
    ok: ['#39ff14', '#147a00'], warn: ['#fff200', '#736c00'], bad: ['#ff4a5e', '#c41a30'], note: ['#00ffd0', '#007561'],
  },
  vaporwave: {
    frame: ['#7d6bb8', '#c3b8e2'], heading: ['#ff8ad4', '#b82e86'], heading2: ['#b79bff', '#6d48cc'], heading3: ['#6fe9ff', '#0a7288'],
    marker: ['#6fe9ff', '#0a7288'], bold: ['#8dffd2', '#0a7558'], code: ['#fff3a1', '#766600'],
    chip: ['#2b2350', '#f3ecfc'], zebra: ['#221c40', '#f9f5fe'],
    ok: ['#8dffd2', '#0a7558'], warn: ['#ffcf8a', '#8c5c10'], bad: ['#ff6b9a', '#bf2458'], note: ['#8ab8ff', '#3560bd'],
  },
  arcade: {
    frame: ['#3a4be0', '#a5adf0'], heading: ['#ffe600', '#756900'], heading2: ['#ff9f1c', '#a35200'], heading3: ['#ff4b4b', '#c22020'],
    marker: ['#ff5c8a', '#c22456'], bold: ['#40e8ff', '#00727f'], code: ['#ffb0e0', '#a83580'],
    chip: ['#14183f', '#e8eafc'], zebra: ['#101330', '#f4f5fe'],
    ok: ['#4dff6a', '#0a7a22'], warn: ['#ffb52e', '#8c5c00'], bad: ['#ff4b4b', '#c22020'], note: ['#7d9bff', '#3350c8'],
  },
  rave: {
    frame: ['#b0247a', '#e3a3c8'], heading: ['#ff3d9a', '#c4126a'], heading2: ['#b8ff2e', '#4f7300'], heading3: ['#3fa9ff', '#0a60b0'],
    marker: ['#b8ff2e', '#4f7300'], bold: ['#5cd6ff', '#0a6c94'], code: ['#ff9a3d', '#a34c00'],
    chip: ['#33102a', '#fde8f3'], zebra: ['#270c20', '#fef4f9'],
    ok: ['#4dff88', '#00783a'], warn: ['#ffe03d', '#7a6500'], bad: ['#ff4646', '#c41c1c'], note: ['#3fa9ff', '#0a60b0'],
  },
  miami: {
    frame: ['#2a8c94', '#9fcfd2'], heading: ['#ff5fa8', '#bd2470'], heading2: ['#ff9e6b', '#a84a14'], heading3: ['#2ff0e0', '#00746c'],
    marker: ['#2ff0e0', '#00746c'], bold: ['#ffb38a', '#a3480f'], code: ['#7fe8ff', '#0a6c88'],
    chip: ['#12303a', '#e3f5f6'], zebra: ['#0f262e', '#f1fafa'],
    ok: ['#5cf2a5', '#0c7547'], warn: ['#ffd35c', '#806000'], bad: ['#ff5468', '#c21f38'], note: ['#6fb7ff', '#1f64b0'],
  },
  blacklight: {
    frame: ['#5b2fd6', '#b9a8ec'], heading: ['#a970ff', '#6d28d9'], heading2: ['#6f8bff', '#3a4fcc'], heading3: ['#e8ff5a', '#687000'],
    marker: ['#e8ff5a', '#687000'], bold: ['#f1e6ff', '#5b3f96'], code: ['#5effc3', '#007553'],
    chip: ['#1d1140', '#eee8fd'], zebra: ['#160d31', '#f7f4fe'],
    ok: ['#5effc3', '#007553'], warn: ['#ffd84d', '#7d6200'], bad: ['#ff4f8b', '#c01a58'], note: ['#6f8bff', '#3a4fcc'],
  },
  electric: {
    frame: ['#2563c9', '#a3bfe8'], heading: ['#fff04d', '#716900'], heading2: ['#5ccbff', '#0a6a9e'], heading3: ['#4d8dff', '#1f56c4'],
    marker: ['#5ccbff', '#0a6a9e'], bold: ['#fffbd1', '#665e14'], code: ['#8db4ff', '#2f58b8'],
    chip: ['#0f2147', '#e6eefb'], zebra: ['#0c1a38', '#f3f7fd'],
    ok: ['#59ffa0', '#00763f'], warn: ['#ffc533', '#855f00'], bad: ['#ff5252', '#c22020'], note: ['#4d8dff', '#1f56c4'],
  },
  laser: {
    frame: ['#a3223f', '#e0a6b2'], heading: ['#ff4a5e', '#c41a30'], heading2: ['#ff6fb0', '#b82a70'], heading3: ['#ffe3e8', '#8a4250'],
    marker: ['#ff6fb0', '#b82a70'], bold: ['#ffe3e8', '#8a3344'], code: ['#6fe6ff', '#0a6e88'],
    chip: ['#361018', '#fce8ec'], zebra: ['#290c13', '#fef4f6'],
    ok: ['#52f7b0', '#00754a'], warn: ['#ffc04d', '#8a5e00'], bad: ['#ff7a45', '#b03f0a'], note: ['#6fe6ff', '#0a6e88'],
  },
  glitch: {
    frame: ['#5c6b78', '#b3bec7'], heading: ['#00f5ff', '#00727a'], heading2: ['#f5f7ff', '#4c5570'], heading3: ['#ff3355', '#c4163a'],
    marker: ['#ff3355', '#c4163a'], bold: ['#f5f7ff', '#3f475e'], code: ['#00f5ff', '#006e76'],
    chip: ['#22272e', '#eaeff2'], zebra: ['#1b1f25', '#f6f8f9'],
    ok: ['#4dffb8', '#00754f'], warn: ['#ffe14d', '#766400'], bad: ['#ff3355', '#c4163a'], note: ['#7da2ff', '#3459c0'],
  },
  halloween: {
    frame: ['#7a3fb0', '#c8a9e0'], heading: ['#ff8c1a', '#a84c00'], heading2: ['#b85cff', '#8528c9'], heading3: ['#8dff3a', '#3a7500'],
    marker: ['#8dff3a', '#3a7500'], bold: ['#ffb566', '#9c4e00'], code: ['#cf94ff', '#7a2fb5'],
    chip: ['#28153a', '#f4eafb'], zebra: ['#1f102d', '#faf5fd'],
    ok: ['#8dff3a', '#3a7500'], warn: ['#ffd12e', '#7d6200'], bad: ['#ff4545', '#c21c1c'], note: ['#73c8ff', '#14689c'],
  },
  hologram: {
    frame: ['#7a8fb3', '#bac7db'], heading: ['#8ffff0', '#0a7468'], heading2: ['#c3a8ff', '#6f4cc0'], heading3: ['#ffb0e6', '#a83a86'],
    marker: ['#ffb0e6', '#a83a86'], bold: ['#c8f7ff', '#216a7c'], code: ['#d3bdff', '#6b47ba'],
    chip: ['#232a40', '#eef0fb'], zebra: ['#1c2234', '#f7f8fd'],
    ok: ['#9cffcb', '#0f754a'], warn: ['#ffe6a1', '#7d6214'], bad: ['#ff8fa8', '#b8304f'], note: ['#9fcbff', '#2f65a8'],
  },
  abyss: {
    frame: ['#1c5f7a', '#9bc3d1'], heading: ['#1fffd2', '#007560'], heading2: ['#29b6ff', '#0a65a3'], heading3: ['#9d7bff', '#6240c4'],
    marker: ['#ff8fc7', '#b0317a'], bold: ['#8af5ff', '#086e7c'], code: ['#b69cff', '#6240c4'],
    chip: ['#0a2436', '#e1f1f6'], zebra: ['#081c2a', '#f0f8fa'],
    ok: ['#1fffa8', '#00764a'], warn: ['#ffd66e', '#806010'], bad: ['#ff6680', '#bf2442'], note: ['#29b6ff', '#0a65a3'],
  },
  tropic: {
    frame: ['#2c8a5a', '#a2cfb6'], heading: ['#3dff8f', '#00783c'], heading2: ['#ffc421', '#7f6000'], heading3: ['#ff4f9a', '#c01a68'],
    marker: ['#ff4f9a', '#c01a68'], bold: ['#ffc421', '#7f6000'], code: ['#4de1ff', '#086c86'],
    chip: ['#0f2e20', '#e4f5ea'], zebra: ['#0c2419', '#f2faf5'],
    ok: ['#3dff8f', '#00783c'], warn: ['#ff9d3b', '#a04c00'], bad: ['#ff5148', '#c0241c'], note: ['#4de1ff', '#086c86'],
  },
  casino: {
    frame: ['#a37a1f', '#d9c48f'], heading: ['#ffd84a', '#7d6000'], heading2: ['#ff4d5a', '#c21f2e'], heading3: ['#38e07b', '#0c743a'],
    marker: ['#ff4d5a', '#c21f2e'], bold: ['#ffe9a3', '#755a10'], code: ['#5cf09a', '#0c7038'],
    chip: ['#102c1d', '#e6f4ea'], zebra: ['#0d2317', '#f3faf5'],
    ok: ['#38e07b', '#0c743a'], warn: ['#ffab3d', '#985000'], bad: ['#ff4d5a', '#c21f2e'], note: ['#8fc4ff', '#2563a8'],
  },
  // More well-known terminal themes, after the iTerm2-Color-Schemes catalogue; a few colors are
  // moved to read well.
  tomorrow: {
    frame: ['#5c6066', '#b4b4b2'], heading: ['#81a2be', '#3f6ca7'], heading2: ['#b294bb', '#8657a5'],
    marker: ['#f0c674', '#866800'], bold: ['#b5bd68', '#5d7300'], code: ['#8abeb7', '#2f7479'],
    chip: ['#2a2d31', '#eeeeee'], zebra: ['#25272b', '#f7f7f7'],
    ok: ['#b5bd68', '#5d7300'], warn: ['#f0c674', '#866800'], bad: ['#cf6f6f', '#c82829'], note: ['#81a2be', '#3f6ca7'],
  },
  nightfox: {
    frame: ['#4d6178', '#bfb3a8'], heading: ['#719cd6', '#2848a9'], heading2: ['#a989db', '#6e33ce'],
    marker: ['#dbc074', '#a24f02'], bold: ['#81b29a', '#396847'], code: ['#63cdcf', '#256f76'],
    chip: ['#29394f', '#ece5dd'], zebra: ['#212e3f', '#f7f3ef'],
    ok: ['#81b29a', '#396847'], warn: ['#dbc074', '#a24f02'], bad: ['#d88096', '#a5222f'], note: ['#86abdc', '#4863b6'],
  },
  flexoki: {
    frame: ['#575653', '#b7b5ac'], heading: ['#d0a215', '#876601'], heading2: ['#da702c', '#b44f14'],
    marker: ['#cf6099', '#a02f6f'], bold: ['#879a39', '#5e760a'], code: ['#3aa99f', '#217971'],
    chip: ['#282726', '#f2f0e5'], zebra: ['#232221', '#fbf9ee'],
    ok: ['#879a39', '#5e760a'], warn: ['#d0a215', '#876601'], bad: ['#d76258', '#af3029'], note: ['#4b8ac1', '#205ea6'],
  },
  iceberg: {
    frame: ['#4e5575', '#adb1c1'], heading: ['#84a0c6', '#2d539e'], heading2: ['#a093c7', '#6d52a6'],
    marker: ['#e2a478', '#8e5329'], bold: ['#b4be82', '#4b692d'], code: ['#89b8c2', '#326985'],
    chip: ['#272c42', '#dcdfe7'], zebra: ['#212536', '#f1f2f5'],
    ok: ['#b4be82', '#4b692d'], warn: ['#e2a478', '#8e5329'], bad: ['#e27878', '#a34162'], note: ['#84a0c6', '#2d539e'],
  },
  sonokai: {
    frame: ['#7f8490', '#b6b9c1'], heading: ['#fc6784', '#cc2e56'], heading2: ['#b39df3', '#7558c8'],
    marker: ['#f39660', '#ad5119'], bold: ['#9ed072', '#467920'], code: ['#76cce0', '#15768e'],
    chip: ['#363944', '#f0f0f3'], zebra: ['#2c2e34', '#f8f8fa'],
    ok: ['#9ed072', '#467920'], warn: ['#e7c664', '#896900'], bad: ['#fc6784', '#cc2e56'], note: ['#76cce0', '#15768e'],
  },
  oxocarbon: {
    frame: ['#585858', '#b5b9c0'], heading: ['#ff74b8', '#c8246c'], heading2: ['#c693ff', '#843cf2'],
    marker: ['#00dfdb', '#007a77'], bold: ['#00b4ff', '#0e5ef4'], code: ['#ff4297', '#c0207a'],
    chip: ['#262626', '#edeff4'], zebra: ['#202020', '#f7f8fa'],
    ok: ['#00c15a', '#187d37'], warn: ['#ffb340', '#946300'], bad: ['#ff5a64', '#d11d26'], note: ['#00b4ff', '#0e5ef4'],
  },
  snazzy: {
    frame: ['#606580', '#b3b6c8'], heading: ['#fc53b7', '#c8208a'], heading2: ['#49baff', '#0c6fb5'],
    marker: ['#f0fb8c', '#6e7109'], bold: ['#50fb7c', '#117d39'], code: ['#8be9fe', '#0b7590'],
    chip: ['#34353e', '#eeeff5'], zebra: ['#282a36', '#f7f7fb'],
    ok: ['#50fb7c', '#117d39'], warn: ['#ffc55c', '#956000'], bad: ['#fc6164', '#cc2226'], note: ['#49baff', '#0c6fb5'],
  },
  shades: {
    frame: ['#6943ff', '#b9aefa'], heading: ['#ffe700', '#6a35d9'], heading2: ['#ff77ff', '#b0249e'],
    marker: ['#ff9d00', '#a55200'], bold: ['#43d426', '#1e7a0c'], code: ['#79e8fb', '#0b7288'],
    chip: ['#2d2b55', '#ebe9fb'], zebra: ['#232142', '#f6f5fd'],
    ok: ['#43d426', '#1e7a0c'], warn: ['#ffb340', '#915e00'], bad: ['#ff4d6a', '#d50428'], note: ['#8a90ff', '#4c50d0'],
  },
}

const paletteLook = (p: Palette, scheme: Scheme): Look => {
  const pick = (pair: Pair) => pair[scheme === 'dark' ? 0 : 1]
  return {
    frame: pick(p.frame),
    isFramed: true,
    heading: pick(p.heading),
    marker: pick(p.marker),
    bold: pick(p.bold),
    code: pick(p.code),
    chip: pick(p.chip),
    headingGradient: [p.heading, p.heading2, ...(p.heading3 ? [p.heading3] : [])].map(pick),
    tableHeader: pick(p.heading),
    zebra: pick(p.zebra),
    done: pick(p.ok),
    callout: {
      note: pick(p.note), tip: pick(p.ok), important: pick(p.code), warning: pick(p.warn), caution: pick(p.bad),
    },
  }
}

export const lookOf = (name: StyleName, scheme: Scheme): Look => {
  const dark = scheme === 'dark'

  switch (name) {
    case 'vivid':
      return {
        ...calm(),
        chip: dark ? '#2e2a3a' : '#efe9f7',
        zebra: dark ? '#22222b' : '#f3f3f7',
        headingGradient: dark ? ['#5fafff', '#af87ff', '#ff87af'] : ['#005fd7', '#8700d7', '#d7005f'],
      }
    case 'neon':
      return {
        frame: dark ? '#af5fff' : '#8700d7',
        isFramed: true,
        heading: dark ? '#00ffff' : '#0087af',
        marker: dark ? '#ffff00' : '#af8700',
        bold: dark ? '#00ff87' : '#008700',
        code: dark ? '#ff5fff' : '#af00af',
        chip: dark ? '#1c1c2e' : '#f5e9ff',
        zebra: dark ? '#1a1a24' : '#f5f0fa',
        headingGradient: dark ? ['#00ffff', '#ff00ff', '#ffff00'] : ['#0087af', '#af00af', '#af8700'],
        tableHeader: dark ? '#00ffff' : '#0087af',
        done: dark ? '#00ff87' : '#008700',
        callout: dark
          ? { note: '#00afff', tip: '#00ff87', important: '#d75fff', warning: '#ffaf00', caution: '#ff005f' }
          : { note: '#0087d7', tip: '#008700', important: '#8700d7', warning: '#d78700', caution: '#d70000' },
      }
    case 'mono':
      return {
        isFramed: true,
        callout: { note: undefined, tip: undefined, important: undefined, warning: undefined, caution: undefined },
      }
    case 'minimal':
      return { ...calm(), isFramed: false }
    case 'calm':
      return calm()
    default:
      return paletteLook(PALETTES[name], scheme)
  }
}

// Reads a theme setting's value ("dark", "light-daltonized", ...) as dark or light.
export const schemeOf = (theme: unknown): Scheme =>
  typeof theme === 'string' && theme.toLowerCase().startsWith('light') ? 'light' : 'dark'

export const isStyleName = (v: unknown): v is StyleName =>
  typeof v === 'string' && (STYLE_NAMES as readonly string[]).includes(v)
