# Weekly report

Writes a weekly report from what was actually done, rather than from memory: your notes, the
files changed in the working folder, and the folder's git history when it has one.

- **Skill `weekly-report`**: loaded when you ask for a weekly report, a status update or a work
  summary. Results first, with numbers; what is late or stuck is said plainly.
- **`/weekly [period, or notes on what was done]`**: writes the report for the last seven days,
  or for the period you give.

To read the git history the model uses its ordinary tools (`git log`), under the permissions you
have set. The plugin itself holds only text: no hooks, no MCP servers, nothing that runs on its own.
