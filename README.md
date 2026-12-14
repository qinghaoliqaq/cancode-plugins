# Cancode plugin marketplace

Plugins for CanCode: skills, slash commands, hooks and connectors that people have made and
shared. Every plugin here is read by a person before it is listed, and is listed at the exact
commit that was read.

[中文说明](#中文说明)

## Use it

**CanCode** lists this marketplace by default. Open **Plugins** and look under **Cancode**.

**Claude Code** reads the same format:

```
/plugin marketplace add qinghaoliqaq/cancode-plugins
/plugin install weekly-report@cancode
```

## Plugins

| Plugin | What it does |
| --- | --- |
| [plugin-builder](plugins/plugin-builder) | Make a plugin, check it against this marketplace's rules, and get it ready to submit. `/new-plugin`, `/check-plugin` |
| [meeting-minutes](plugins/meeting-minutes) | Turn meeting notes or a transcript into one page of minutes: decisions, action items with owners, open questions. `/minutes` |
| [weekly-report](plugins/weekly-report) | Write a weekly report from what was actually done: your notes, the folder's changes and its git history. `/weekly` |

## Publish your plugin

1. **Make it.** A plugin is a folder with `.claude-plugin/plugin.json` and at least one skill,
   command, hook or MCP server. The `plugin-builder` plugin above explains the layout and starts
   one for you with `/new-plugin`.
2. **Put it in a public git repository**, with a license. It stays yours: the marketplace lists
   it, it does not copy it.
3. **Check it** with `/check-plugin`, and fix what it finds.
4. **Open a pull request here** that adds one entry to
   [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json):

   ```json
   {
     "name": "my-plugin",
     "source": { "source": "github", "repo": "owner/repo", "sha": "<the full 40-character commit>" },
     "description": "One sentence: what the user gets.",
     "version": "0.1.0",
     "author": { "name": "Your name" },
     "category": "productivity",
     "license": "MIT"
   }
   ```

   A plugin that is one folder of a larger repository uses
   `{ "source": "git-subdir", "url": "https://github.com/owner/repo", "path": "plugins/my-plugin", "sha": "…" }`.
5. **It is checked, then read.** `node scripts/validate.mjs` runs on every pull request. After
   that a person reads the plugin at the commit you gave. Skills and commands that only hold
   text are quick; anything that runs on the user's computer takes longer.
6. **To update**, open another pull request with the new commit and the new version. Users are
   offered the update once it is merged; until then they stay on the commit that was read.

## Rules

1. Public repository, with a license and a README that says what the plugin does.
2. `plugin.json` has `name`, `version`, `description`, `author` and `license`. The name is
   lowercase letters, digits and hyphens, is not taken here, and does not start with `cancode`,
   `claude` or `anthropic`.
3. Every skill has `name` and `description`; every command has `description`.
4. No keys, tokens or passwords. No code that is hidden, packed, or fetched when it runs.
   Nothing is sent anywhere the README does not name.
5. Hooks, MCP servers and the shell parts of commands and skills run on the user's computer.
   They are allowed; the plugin's README says what each one runs and why.
6. Listed at one commit. A branch or a tag is not accepted as the source.

Categories: `development`, `productivity`, `writing`, `data`, `design`, `research`,
`automation`, `other`.

## Report a problem

Open an issue. A plugin that breaks the rules, or that changes what it does without saying so,
is taken off the list.

## 中文说明

这里是 CanCode 的插件市场。每个插件上架前都有人读过，并且固定在被读过的那个提交上。

- **使用**：CanCode 默认带这个市场，打开 **Plugins**，看 **Cancode** 一组。Claude Code 里用
  `/plugin marketplace add qinghaoliqaq/cancode-plugins` 添加。
- **发布**：把插件放进你自己的公开仓库（带许可证），用 `plugin-builder` 插件里的
  `/check-plugin` 检查，然后在这里提一个 Pull Request，往
  `.claude-plugin/marketplace.json` 里加一条，写明仓库和完整的 40 位提交号。自动检查通过、
  有人读过之后合并，就上架了。
- **更新**：再提一个 Pull Request，换成新的提交号和版本号。
- **规则**：不放密钥；不放隐藏、打包或运行时再下载的代码；钩子、MCP 服务和命令里的 shell
  部分会在用户电脑上运行，必须在插件的 README 里写清楚各自做什么。

## License

MIT for this repository's own files and the plugins under `plugins/`. Plugins listed from other
repositories keep their own licenses.
