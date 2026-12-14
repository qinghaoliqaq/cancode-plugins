---
description: Check a plugin folder against the Cancode marketplace's rules
argument-hint: [folder]
---

Check the plugin in this folder (the current folder when none is given): $ARGUMENTS

Read the plugin-builder skill for the rules, then read the plugin's files; change nothing.

Report, in this order:

1. **Must fix**: anything that breaks a rule. A missing or incomplete `plugin.json`; a name that
   is not lowercase-with-hyphens; a version that is not three numbers; a skill without `name` or
   `description`; a command without `description`; no license; no README; anything that looks
   like a key, token or password; code that is packed, hidden, or downloaded when it runs.
2. **Will be read by a person**: every hook, every MCP server and every shell part in a command
   or a skill, each with the exact command it runs and one line on what that does. Say whether
   the README explains it.
3. **Worth improving**: skill descriptions that read like titles instead of situations,
   instructions too vague to follow, commands that ignore what is typed after them.

For each finding give the file and the line. If there is nothing under "Must fix", say the plugin
is ready to submit and print the entry to add to the marketplace, with the repository's current
commit if this folder is a git repository (otherwise leave the commit to be filled in).
