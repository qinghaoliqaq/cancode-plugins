---
description: Run an end-to-end test of a website or an app with Computer Use, and report what passed and failed
argument-hint: [plan file, steps, or what to test]
---

Run an end-to-end test, following the end-to-end-testing skill.

What I typed (a plan file, steps, a goal, or nothing): $ARGUMENTS

A plan file: run its cases. Steps: run those. Only a goal: write the cases first, as the skill
says. Nothing: list the plans in `e2e/plans/` and ask which one to run. In every case, settle what
the skill asks for before the first step (which copy of the app this is, the start state, signing
in) before acting in the app.

Operate the real website or app with Computer Use. If Computer Use is not available, say so and stop rather
than testing some other way. Finish with the result line, each failure with what was expected and
what was seen, and the report's path.
