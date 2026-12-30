# Cockpit for Claude Code

A plugin for [Claude Code](https://code.claude.com/docs) that turns its terminal into a cockpit: how much context and limit is left and whether it will last, what Claude is doing right now, and replies that are easy to read.

It works in **Claude Code in the terminal** only. It is not a plugin for other coding agents.

![A reply, the files a turn changed, and the usage meters under the prompt](docs/screenshot.png)

*The figures are made up, to show all three colors.*

## Install

At the prompt of a terminal session of Claude Code:

```
/plugin install cockpit --marketplace Dmitry-Karas/cockpit-for-claude
```

Answer `y` to add the marketplace, then choose a scope. Or from a shell:

```
claude plugin install cockpit --marketplace Dmitry-Karas/cockpit-for-claude
```

It needs no setup. It was made on Claude Code 2.1.358; older versions may lack what it needs.

## What it adds

- **Usage meters** under the status line: context, the 5-hour and the 7-day limit. The vivid part of a bar is what is used, the faded part is where it will be at the reset at the present pace. Green lasts, yellow is close, red runs out, and then the time is named. Click them, or run `/limits`, for the details.
- **Model and effort menus** in the status line. A model's name picks its newest version.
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

<img src="docs/model-menu.png" width="660" alt="The list of models open under its button">

They stand in the status line, with a status line of your own or without one. If yours names the model and the effort as parts split by ` | `, such as `my-app | Opus 5.6 | effort high`, the menus take the place of those parts; otherwise they are added after your text. The effort is shown once you have set it or sent the first prompt.

## Systems

| | macOS | Linux | Windows | WSL |
| --- | --- | --- | --- | --- |
| Meters, menus, themes, replies | yes | yes | yes | yes |
| Links to files | yes | yes | yes | yes |
| Notification where the terminal has none | `osascript` | `notify-send` | PowerShell | PowerShell |
| Tried by hand | not yet | not yet | not yet | yes |

What differs by system is covered by tests, but only WSL has been tried by hand. If something is off on yours, please [open an issue](https://github.com/Dmitry-Karas/cockpit-for-claude/issues).

The terminal draws the letters and colors, so they are its own:

- **Clicks** need the fullscreen layout of Claude Code. Elsewhere the same information is shown without buttons.
- **Signs** such as `⛭` and `⧉` come from the font. If you see boxes, set `signs` to `plain`.
- **Colors** are picked to stay themselves in a terminal with 256 colors.

## Options

Set them with `/plugin configure cockpit` or in `/config`. All are optional.

| Option | Values | What it does |
| --- | --- | --- |
| `links` | `auto`, `vscode`, `cursor`, `file` | What opens a file named in a reply. `auto` is VS Code where it is installed, else what your system uses. |
| `signs` | `full`, `plain` | `plain` replaces signs that some fonts lack |
| `words` | `names: rama*; asks: escribe; or: o` | Words of your language after which code gets a copy icon, as "branch", "type" and "or" do in English. `*` is any ending. |
| `layout` | 33 characters | What your keyboard layout types with the keys ``qwertyuiop[]asdfghjkl;zxcvbnm'\,.`` in this order, so that the keys of `/cockpit` work in it |

## What it runs and sends

- It reads Anthropic's public [page of models](https://platform.claude.com/docs/en/about-claude/model-deprecations.md) at the start and every 6 hours, to offer new versions by itself.
- It asks Claude Code to count the tokens of a new session once, which uses Anthropic's token-count API.
- It runs `git` in your repository, only to read what a turn changed.
- Where the terminal has no notifications of its own, it shows one with the program named [above](#systems).
- It asks once whether VS Code is installed. Under WSL set to UTC, it asks Windows for your time zone.

It has no server of its own and collects nothing.

## Development

```
claude --plugin-dir <folder>       # run it from a folder
claude plugin test <folder>        # tests
claude plugin validate <folder>    # what the engine would refuse
```

## License

[MIT](LICENSE)
