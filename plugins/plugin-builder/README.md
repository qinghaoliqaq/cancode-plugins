# Plugin builder

Helps you make a plugin for CanCode or Claude Code and get it into the Cancode marketplace.

- **Skill `plugin-builder`**: the plugin layout, how to write a skill and a command, the
  marketplace's rules, and how to submit. Loaded when you ask about making or publishing a plugin.
- **`/new-plugin <name> [what it should do]`**: starts a plugin folder in the current folder with
  a manifest, a first skill, a command when one makes sense, and a README.
- **`/check-plugin [folder]`**: reads a plugin and reports what must be fixed before submitting,
  what a reviewer will read by hand, and what could be better. It changes nothing.

This plugin holds only text: no hooks, no MCP servers, and nothing that runs on your computer.
