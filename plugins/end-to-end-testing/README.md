# End-to-end testing

Tests a website the way a user would: the model opens it in a real browser, clicks and types
through each case with Computer Use, checks what the page shows after every step, and writes a
report in which each verdict has its evidence. Desktop apps are tested the same way.

There are no selectors and no test scripts to keep up. A case is a few lines of plain words, and
a renamed button does not break it. The price is speed: every step is a turn of the model, so
this suits smoke tests, acceptance checks and re-testing a fix. Keep scripted tests for the
suite of a thousand cases that runs on every commit.

## What it needs

- An up-to-date CanCode on a Mac, with Computer Use switched on (Settings › Computer Use) and its
  two macOS permissions given. An older CanCode cannot read the page inside Chrome: it sees only
  the browser's toolbar, and every case comes out blocked.
- A browser for the site under test, or the Mac app to test. Chrome is the browser this was tried
  in; Edge, Brave and the other Chromium browsers are read the same way. Safari has not been
  tried yet.
- A model that follows tools well. One that reads images is needed to judge how a page looks, and
  for what has no readable controls (a canvas, a game); text, values and states work without.

## Install

In CanCode: Plugins, then **End to end testing** under Cancode, then Install.

In Claude Code, where it uses that app's own computer-use tools:

```
/plugin install end-to-end-testing --marketplace qinghaoliqaq/cancode-plugins
```

## What is in it

- **Skill `end-to-end-testing`**: loaded when you ask for an end-to-end, smoke, acceptance or
  regression test. It sets how a site is driven in the browser, how a case is run, when a step
  counts as passed, failed, blocked or skipped, and what the report holds.
- **`/e2e [plan file, steps, or what to test]`**: runs a test. With only a goal it writes the
  cases first.
- **`/e2e-plan [site, app or feature]`**: writes a plan to `e2e/plans/` without running it.
- **`/e2e-retest [report file]`**: runs again what failed or was blocked in a report.
- **`/e2e-script [report or plan file]`**: turns a run of a website into a Playwright test, so
  the cases run again in seconds, in CI, without a model. Controls are found by their role and
  name as the run saw them (`getByRole('button', { name: 'Add' })`), the same names a screen
  reader uses, so the test does not break on a changed CSS class.

Plans are Markdown files in `e2e/plans/`, reports in `e2e/reports/`. An example plan is in
[`skills/end-to-end-testing/example-plan.md`](skills/end-to-end-testing/example-plan.md).

## A first try

With your site running, and your own address and words in place of these:

```
/e2e On http://localhost:3000 in Chrome: add a task called "E2E task", and check that it is the first row of the list and that the counter reads "1 task left".
```

## Good to know

- The run works in the browser's window: leave the mouse and keyboard alone meanwhile. Esc stops
  it. One chat at a time can work in the Mac's apps.
- It works in the tab of the site under test and leaves your other tabs alone. For a clean,
  signed-out start, say so in the plan and it uses a private window.
- CanCode asks you before a step that sends, deletes, pays, publishes or submits, also in a
  test and in every permission mode. A plan with many such steps needs you nearby.
- Run plans that change things against a test copy of the site with a test account. The skill asks
  which copy it is before a run that creates, sends or deletes.
- A failed step comes with a picture of the window, saved beside the report
  (`e2e/reports/<report>/<case>-<step>.png`). That needs a CanCode that has Computer Use's
  `save`; without it, the report has the words only.
- It sees what a user sees. Errors in the console, failed requests and speed are not covered.
- What a run costs, measured with a text model on a four-case plan for a small site: about three
  minutes, 27 tool calls, some 370,000 tokens read and 5,500 written. Most of what is read is the
  window's list sent again each step, so a provider that caches the prompt makes it much cheaper.
- CanCode cannot operate itself, password managers, or (beyond clicking) terminals and code
  editors, so those cannot be tested this way.
- The plugin holds only text: no hooks, no MCP servers, nothing that runs on its own.

## 中文说明

像真实用户一样测试网站：模型在真实的浏览器里打开网站，用 Computer Use 按用例一步步点击、输入，
每一步之后核对页面上实际显示的内容，最后写出一份每个结论都带证据的测试报告。桌面应用也能用同样
的方式测试。

- 需要：Mac 上较新的 CanCode，并在 Settings › Computer Use 里打开 Computer Use、给好两项系统权限；
  旧版 CanCode 读不到 Chrome 里的网页内容，所有用例都会是"受阻"。
- 浏览器：实测用的是 Chrome；Edge、Brave 等 Chromium 内核浏览器的读取方式相同；Safari 还没有实测。
- `/e2e [计划文件、步骤，或要测什么]`：执行测试；只给目标时会先写出用例。
- `/e2e-plan [网站、应用或功能]`：只写测试计划（存到 `e2e/plans/`），不执行。
- `/e2e-retest [报告文件]`：只重跑报告里失败和受阻的用例。
- `/e2e-script [报告或计划文件]`：把一次网站测试转成 Playwright 脚本，之后在 CI 里几秒跑完，不再需要模型；按控件的角色和名字定位（与读屏软件用的一致），不怕 CSS 改动。
- 结论分四种：通过、失败、受阻（没法执行，不代表网站有问题）、跳过。报告存到 `e2e/reports/`。
- 只在被测网站所在的标签页里操作，不碰你的其他标签页。
- 发送、删除、支付、发布、提交这类步骤，CanCode 每次都会先问你，测试时也一样。
- 会改动数据的计划请在测试环境、用测试账号执行。
- 失败的那一步会附一张窗口截图，存在报告旁边（`e2e/reports/<报告名>/<用例>-<步骤>.png`）；需要带 Computer Use 截图保存功能的新版 CanCode。
- 它看到的是用户能看到的内容；控制台报错、失败的网络请求和速度不在范围内。
- 它比脚本慢（每一步都是模型的一轮），适合冒烟测试、验收和修复后的复测。实测一个小网站的 4 个用例：
  约 3 分钟、27 次工具调用、读入约 37 万 token、写出约 5500 token。
