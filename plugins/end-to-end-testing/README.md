# End-to-end testing

Tests an app the way a user would: the model opens the real app, clicks and types through each
case with Computer Use, checks what the window shows after every step, and writes a report in
which each verdict has its evidence.

There are no selectors and no test scripts to keep up. A case is a few lines of plain words, and
a renamed button does not break it. The price is speed: every step is a turn of the model, so
this suits smoke tests, acceptance checks and re-testing a fix. Keep scripted tests for the
suite of a thousand cases that runs on every commit.

## What it needs

- CanCode on a Mac, with Computer Use switched on (Settings › Computer Use) and its two macOS
  permissions given.
- A model that follows tools well. One that reads images is needed for what has no readable
  controls (a canvas, a game); ordinary windows and web pages work without.
- The app under test: a Mac app, or a web app in a browser.

## Install

In CanCode: Plugins, then **End to end testing** under Cancode, then Install.

In Claude Code, where it uses that app's own computer-use tools:

```
/plugin install end-to-end-testing --marketplace qinghaoliqaq/cancode-plugins
```

## What is in it

- **Skill `end-to-end-testing`**: loaded when you ask for an end-to-end, smoke, acceptance or
  regression test. It sets how a case is run, when a step counts as passed, failed, blocked or
  skipped, and what the report holds.
- **`/e2e [plan file, steps, or what to test]`**: runs a test. With only a goal it writes the
  cases first.
- **`/e2e-plan [app or feature]`**: writes a plan to `e2e/plans/` without running it.
- **`/e2e-retest [report file]`**: runs again what failed or was blocked in a report.

Plans are Markdown files in `e2e/plans/`, reports in `e2e/reports/`. An example plan is in
[`skills/end-to-end-testing/example-plan.md`](skills/end-to-end-testing/example-plan.md).

## A first try

```
/e2e In TextEdit: make a new document, type "E2E test line", and check that the document shows it. Do not save.
```

## Good to know

- The run works in the app's window: leave the mouse and keyboard alone meanwhile. Esc stops it.
  One chat at a time can work in the Mac's apps.
- CanCode asks you before a step that sends, deletes, pays, publishes or submits, also in a
  test and in every permission mode. A plan with many such steps needs you nearby.
- Run plans that change things against a test copy with a test account. The skill asks which copy
  it is before a run that creates, sends or deletes.
- CanCode cannot operate itself, password managers, or (beyond clicking) terminals and code
  editors, so those cannot be tested this way.
- The plugin holds only text: no hooks, no MCP servers, nothing that runs on its own.

## 中文说明

像真实用户一样测试应用：模型用 Computer Use 打开真实的应用，按用例一步步点击、输入，每一步之后
核对窗口里实际显示的内容，最后写出一份每个结论都带证据的测试报告。

- 需要：Mac 上的 CanCode，并在 Settings › Computer Use 里打开 Computer Use、给好两项系统权限。
- `/e2e [计划文件、步骤，或要测什么]`：执行测试；只给目标时会先写出用例。
- `/e2e-plan [应用或功能]`：只写测试计划（存到 `e2e/plans/`），不执行。
- `/e2e-retest [报告文件]`：只重跑报告里失败和受阻的用例。
- 结论分四种：通过、失败、受阻（没法执行，不代表应用有问题）、跳过。报告存到 `e2e/reports/`。
- 发送、删除、支付、发布、提交这类步骤，CanCode 每次都会先问你，测试时也一样。
- 会改动数据的计划请在测试环境、用测试账号执行。
- 它比脚本慢（每一步都是模型的一轮），适合冒烟测试、验收和修复后的复测。
