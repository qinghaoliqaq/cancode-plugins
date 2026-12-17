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
| [end-to-end-testing](plugins/end-to-end-testing) | Test a website or an app the way a user would: click through each case in the browser with Computer Use, check what the page shows, and write a report with evidence. `/e2e`, `/e2e-plan`, `/e2e-retest` |

## Publish your plugin

1. **Make it.** A plugin is a folder with `.claude-plugin/plugin.json`, a `README.md`, and at
   least one skill, command, hook or MCP server. [`examples/hello-plugin`](examples/hello-plugin)
   is a complete one to copy, and the `plugin-builder` plugin above starts one for you with
   `/new-plugin`.
2. **Put it in a public GitHub repository**, with a license. It stays yours: the marketplace
   lists it, it does not copy it.
3. **Submit it.** In CanCode, open **Plugins → Add → Publish a plugin…** and paste the
   repository's address. CanCode checks the plugin, tells you what to fix, and then opens the
   submission in your browser, filled in; you send it from your own GitHub account.
   Without CanCode, fill in the [submission form](https://github.com/qinghaoliqaq/cancode-plugins/issues/new?template=submit.yml).
4. **It is checked, then read.** Within a minute or two a comment on your submission says what
   was found. If something must be fixed, fix it in your repository and edit the submission to
   name the new commit: it is checked again. When the checks pass, a pull request is opened for
   you; a person reads the plugin at that commit, and merging lists it. Skills and commands
   that only hold text are quick; anything that runs on the user's computer takes longer.
5. **To update**, submit again with the new commit and a later version. Users are offered the
   update once it is merged; until then they stay on the commit that was read.

## Rules

1. Public repository, with a license and a README that says what the plugin does.
2. `plugin.json` has `name`, `version`, `description` (one sentence, 20 to 200 characters),
   `author` and `license`. The name is lowercase letters, digits and hyphens, is not taken
   here, and does not start with `cancode`, `claude` or `anthropic`.
3. Every skill has `name` and `description`; every command has `description`.
4. No keys, tokens or passwords. No code that is hidden, packed, or fetched when it runs.
   Nothing is sent anywhere the README does not name.
5. Hooks, MCP servers and the shell parts of commands and skills run on the user's computer.
   They are allowed; the plugin's README says what each one runs and why.
6. Listed at one commit, which is on the repository's default branch. A branch or a tag is not
   accepted as the source.
7. No file over 1 MB, and no symbolic links.

Categories: `development`, `productivity`, `writing`, `data`, `design`, `research`,
`automation`, `other`.

## Report a problem

Open an issue. A plugin that breaks the rules, or that changes what it does without saying so,
is taken off the list.

## For maintainers

- A submission is an issue with the `submission` label. The **Submission** workflow checks it,
  comments, and opens or updates a pull request from the branch `submit/<name>`. Merging that
  pull request lists the plugin and closes the issue.
- Before merging, read the plugin at the commit the pull request links to, and above all what
  it puts under "For the reviewer to read": every hook, MCP server and shell part.
- The Validate check of such a pull request does not start by itself, because a workflow opened
  the pull request; approve it on the pull request's page if you want it run. The submission
  check has already held the plugin against the same rules.
- Each pull request adds to the end of the list, so after one is merged another that was open
  will conflict. Run the Submission workflow by hand (Actions → Submission → Run workflow, with
  the issue's number): it rebuilds the branch on the list as it now stands.
- The marketplace's own plugins are under `plugins/` and change by ordinary pull requests.
  Run `node scripts/validate.mjs && node scripts/test.mjs` before pushing.
- `scripts/rules.mjs` is also in CanCode (`desktop/web/plugin-rules.js`), which checks a plugin
  the same way before it is submitted. Change both together.

## 中文说明

这里是 CanCode 的插件市场。每个插件上架前都有人读过，并且固定在被读过的那个提交上。

- **使用**：CanCode 默认带这个市场，打开 **Plugins**，看 **Cancode** 一组。Claude Code 里用
  `/plugin marketplace add qinghaoliqaq/cancode-plugins` 添加。
- **发布**：把插件放进你自己的公开 GitHub 仓库（带许可证和 README）。在 CanCode 里打开
  **Plugins → Add → Publish a plugin…**，粘贴仓库地址：CanCode 会先检查一遍并告诉你要改什么，
  然后在浏览器里打开填好的提交页，由你用自己的 GitHub 账号发出。不用 CanCode 也可以直接填
  [提交表单](https://github.com/qinghaoliqaq/cancode-plugins/issues/new?template=submit.yml)。
- **审核**：提交后一两分钟内会有一条评论说明检查结果。需要修改就在你的仓库里改，再编辑这条
  提交写上新的提交号，会重新检查。通过后会自动开一个合并请求，有人读过插件后合并，就上架了。
- **更新**：用新的提交号和更高的版本号再提交一次。
- **规则**：不放密钥；不放隐藏、打包或运行时再下载的代码；钩子、MCP 服务和命令、技能里的
  shell 部分会在用户电脑上运行，必须在插件的 README 里写清楚各自做什么；提交号必须在仓库的
  默认分支上。

## License

MIT for this repository's own files and the plugins under `plugins/`. Plugins listed from other
repositories keep their own licenses.
