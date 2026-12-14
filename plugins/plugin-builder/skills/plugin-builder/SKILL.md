---
name: plugin-builder
description: Use when the user wants to make, change, check or publish a plugin for CanCode or Claude Code (skills, slash commands, hooks, connectors), or asks how to get a plugin into the Cancode marketplace.
---

# Building a plugin

A plugin is a folder. CanCode and Claude Code read the same layout, so one plugin works in both.

## Layout

```
my-plugin/
├── .claude-plugin/plugin.json    required: name, version, description
├── skills/<skill-name>/SKILL.md  knowledge the model loads when a task fits
├── commands/<name>.md            a prompt the user runs by typing /<name>
├── hooks/hooks.json              shell commands run on events
├── .mcp.json                     MCP servers; CanCode shows them as connectors
└── README.md                     what it does and what it runs
```

`plugin.json` and `README.md` are required, and a plugin needs at least one of the other parts. Most good
plugins are a skill or two and a command: start there, and add hooks or servers only when the
job cannot be done without running something.

## plugin.json

```json
{
  "name": "my-plugin",
  "version": "0.1.0",
  "description": "One sentence: what the user gets.",
  "author": { "name": "Your name" },
  "license": "MIT"
}
```

`name` is lowercase letters, digits and hyphens. `version` is three numbers (1.2.3); raise it
with every change you publish, because that is how an update is noticed.

## A skill

`skills/<skill-name>/SKILL.md` starts with a header, then the instructions:

```markdown
---
name: skill-name
description: Use when the user … (the situations, in their words). Says what the skill is for.
---

What to do, step by step, and what a good result looks like.
```

The description is all the model sees until it decides to load the skill, so write it as the
situations that should trigger it, not as a title. Keep it on one line. Put long reference
material in other files of the skill's folder and say in SKILL.md when to read each one.

## A command

`commands/<name>.md` becomes `/<name>`; a file in a sub-folder becomes `/<folder>:<name>`.

```markdown
---
description: Shown beside the command in the list
argument-hint: <file> [tone]
---

The prompt. $ARGUMENTS is everything typed after the command; $1 … $9 are its words.
```

A command with no `$ARGUMENTS` or `$1` has what was typed added after it. `${CLAUDE_PLUGIN_ROOT}`
is the plugin's own folder, for pointing at its files.

## Parts that run code

These run on the user's computer, so each is read by a person before the plugin is listed, and
the README must say what each one does:

- `hooks/hooks.json`: `{ "hooks": { "PreToolUse": [ { "matcher": "…", "hooks": [ { "type": "command", "command": "…" } ] } ] } }`
- `.mcp.json`: `{ "mcpServers": { "name": { "command": "…", "args": [] } } }`, or a server's address
- shell parts in a command or a skill: an exclamation mark directly before a command in
  backticks, or a fenced block whose opening fence is followed by an exclamation mark. Their
  output is put into the prompt. (Not written out here, because this file would run them.)

## The Cancode marketplace's rules

1. The plugin is in a public git repository, with a license and a README that says what it
   does and what, if anything, it runs.
2. `plugin.json` has `name`, `version`, `description`, `author` and `license`; the name is not
   taken in the marketplace and does not start with `cancode`, `claude` or `anthropic`.
3. Every skill has `name` and `description`; every command has `description`.
4. No keys, tokens or passwords in any file. No code that is hidden, packed, or fetched when it
   runs. Nothing is sent anywhere the README does not name.
5. It is listed at one commit, which is on the repository's default branch. A new version is a
   new submission with the new commit and a later version number.
6. No file over 1 MB, and no symbolic links.

## Trying it

Push the folder to a GitHub repository, then in CanCode open Plugins, press +, choose
"Add from GitHub…" and give `owner/repo` (or the address of the plugin's folder inside a
repository). Start a new chat: skills are read by new chats, and commands appear on typing `/`.

## Submitting

In CanCode, open Plugins, press Add, and choose "Publish a plugin…". Paste the repository's
address: CanCode checks the plugin against these rules, and then opens the submission in the
browser, filled in, for the author to send from their own GitHub account. Without CanCode, the
marketplace's repository has a "Submit a plugin" form under New issue.

The submission is checked again there, and a comment says what was found. When it passes, a pull
request is opened that adds this entry to `.claude-plugin/marketplace.json`, for a maintainer to
read and merge:

```json
{
  "name": "my-plugin",
  "source": { "source": "github", "repo": "owner/repo", "sha": "<the full 40-character commit>" },
  "description": "The same sentence as in plugin.json.",
  "version": "0.1.0",
  "author": { "name": "Your name" },
  "category": "productivity",
  "license": "MIT"
}
```

For a plugin that is one folder of a larger repository, the source is
`{ "source": "git-subdir", "url": "https://github.com/owner/repo", "path": "plugins/my-plugin", "sha": "…" }`.
Categories: `development`, `productivity`, `writing`, `data`, `design`, `research`, `automation`, `other`.

Before sending it, run `/check-plugin` on the folder and fix what it finds.
