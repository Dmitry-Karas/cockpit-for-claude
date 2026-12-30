# Cockpit for Claude Code

A plugin for [Claude Code](https://code.claude.com/docs) that turns its terminal into a cockpit: how much context and limit is left and whether it will last, what Claude is doing right now, and replies that are easy to read.

It works in **Claude Code in the terminal** only. It is not a plugin for other coding agents.

```
➜  my-app git:(main)   opus 5.6 ▾  │  high ▾  │  ⛭
ctx ▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆ 42% 84k · ~9 turns to /compact
5h  ▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆ 40% → 50% · resets 17:00 · cache 48m
7d  ▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆▆ 20% → 28% · resets Sun 16:00
```

## Install

At the prompt of a terminal session of Claude Code:

```
/plugin install cockpit --marketplace Dmitry-Karas/cockpit-for-claude
```

Answer `y` to add the marketplace, then choose a scope. Or from a shell:

```
claude plugin install cockpit --marketplace Dmitry-Karas/cockpit-for-claude
```

It was made and tested on Claude Code 2.1.358, on Linux under WSL. Older versions may lack what it needs. Clicks need the fullscreen layout of Claude Code; elsewhere the same information is shown without buttons.

## What it adds

- **Usage meters** under the status line: context, the 5-hour and the 7-day limit. The vivid part of a bar is what is used, the faded part is where it will be at the reset at the present pace. Green lasts, yellow is close, red runs out, and then the time is named. Click them, or run `/limits`, for the details.
- **Model and effort menus** in the status line. A model's name picks its newest version. They need a status line that names both, [see below](#model-and-effort-menus).
- **Styled replies**: headings, tables, callouts and code cards in a choice of themes. An icon beside a command, a path or a link copies it.
- **Live progress**: what Claude is doing, for how long, and what its subagents are at.
- **After a turn**: how long it took, which files it changed, and buttons for `/diff`, `/code-review`, a commit and `/clear`. These last three only write into the prompt; you send it.
- **Risk hints** above a permission request, such as "discards uncommitted changes". They are a hint, not a guard: no hint does not mean safe.
- **A notification** when a long turn ends or Claude waits for you.

## Commands

| Command | What it does |
| --- | --- |
| `/cockpit` | Opens the window of themes and switches |
| `/cockpit <theme or part>` | Puts a theme on, or switches a part on or off |
| `/limits` | Context and limits in detail |
| `/cc [N]` | Copies code block N of the replies, the last one without N |
| `/cc open N` | Unfolds or folds a long code block |

Every part can be switched off in `/cockpit`.

## Model and effort menus

The menus take the place of the model and the effort in your own status line, so it has to print them as parts split by ` | `, such as `my-app | Opus 5.6 | effort high`. If yours does not, or you have none, save this as `~/.claude/statusline.js`:

```js
let raw = ''
process.stdin.on('data', chunk => (raw += chunk))
process.stdin.on('end', () => {
  const { model, effort, workspace } = JSON.parse(raw)
  const parts = [require('node:path').basename(workspace.current_dir), model.display_name]
  if (effort?.level) parts.push(`effort ${effort.level}`)
  process.stdout.write(parts.join(' | '))
})
```

and add this to `~/.claude/settings.json`:

```json
{
  "statusLine": { "type": "command", "command": "node ~/.claude/statusline.js" }
}
```

## What it runs and sends

- It reads Anthropic's public [page of models](https://platform.claude.com/docs/en/about-claude/model-deprecations.md) at the start and every 6 hours, to offer new versions by itself.
- It asks Claude Code to count the tokens of a new session once, which uses Anthropic's token-count API.
- It runs `git` in your repository, only to read what a turn changed.
- Under WSL, where the terminal has no notifications of its own, it shows one through `powershell.exe`.

It has no server of its own and collects nothing.

## Good to know

- File paths in replies open in VS Code.
- Times are in the time zone of the terminal. If they are off (WSL is often set to UTC), start Claude Code with your own: `TZ=Europe/London claude`.

## Development

```
claude --plugin-dir <folder>       # run it from a folder
claude plugin test <folder>        # tests
claude plugin validate <folder>    # what the engine would refuse
```

## License

[MIT](LICENSE)
