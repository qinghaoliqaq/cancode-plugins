---
description: Start a new plugin folder with a manifest, one skill and one command
argument-hint: <plugin-name> [what it should do]
---

Start a new plugin in the current folder. What was typed: $ARGUMENTS

1. The first word is the plugin's name; the rest says what it should do. If either is missing,
   ask for it before writing anything. Make the name lowercase with hyphens.
2. If a folder of that name is already here, stop and say so.
3. Read the plugin-builder skill, then create:
   - `<name>/.claude-plugin/plugin.json` with name, version 0.1.0, a one-sentence description,
     author and license (ask for the author's name; MIT unless told otherwise)
   - `<name>/skills/<name>/SKILL.md` with a real first draft of the instructions for the job
     described, and a description that names the situations it is for
   - `<name>/commands/<short-name>.md` when the job is something a person would start by hand
   - `<name>/README.md`: what it does, how to use it, and that it runs nothing on its own
4. Do not add hooks, MCP servers or shell parts unless they were asked for.
5. Finish with the files you made and the one thing to try first.
