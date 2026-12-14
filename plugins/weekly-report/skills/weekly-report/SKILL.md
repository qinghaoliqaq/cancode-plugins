---
name: weekly-report
description: Use when the user asks for a weekly report, a status update, a work summary for a period, or a stand-up note (周报, 日报, 月报, 工作总结).
---

# Weekly report

A report is read by someone deciding whether things are on track and whether they need to step
in. Lead with results, give numbers, and say plainly what is late or stuck.

## Gather first

Use every source that is there, and say at the end which ones you used:

1. What the user wrote or pasted: it outranks everything else.
2. The working folder: files changed in the period (by their dates), and notes or task lists in it.
3. If the folder is a git repository: `git log --since=<start> --until=<end> --no-merges` for the
   user's own commits (`--author` from `git config user.name`), and the files they touched.
4. Earlier reports in the folder: for the format the user already uses, and for last week's
   "next week" list, which this report should answer.

The period is the last seven days ending today unless another is given. If there is nothing to go
on at all, ask what was done rather than writing an empty report.

## The report

```
# Weekly report · <start> – <end>

## Done
- <result>, with its number or its effect. One line each, most important first.

## In progress
- <item>: where it stands, and when it is expected.

## Next week
- <what will be worked on>, in order.

## Risks and help needed
- <what is late, blocked or uncertain>, what it affects, and what is needed from whom.
```

## Rules

- Results, not activity: "Login page shipped; sign-in errors down from 4% to 1%" rather than
  "Worked on the login page". Group many small commits into the one thing they achieved.
- Only what the sources show. No invented numbers, percentages or dates; if a result has no
  number, state it without one.
- If last week's report promised something that did not happen, say so under Risks.
- Leave out a section that is empty, except "Risks and help needed": there, write "None."
- Half a page. Write in the user's language and in the format of their earlier reports if any.
- Daily or monthly reports use the same sections over that period; a stand-up note is three
  lines: yesterday, today, blocked.
