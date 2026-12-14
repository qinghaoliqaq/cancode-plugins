#!/usr/bin/env node
// Turns a submission issue into a pull request: node scripts/submit.mjs
//
// Run by .github/workflows/submit.yml with GITHUB_REPOSITORY, GITHUB_TOKEN and ISSUE_NUMBER. It
// reads the issue, reads the plugin at the commit it names, and holds it against the rules. If it
// passes, a branch gets the list with the plugin added (or updated) and a pull request is opened
// for a maintainer to read and merge. Either way the issue gets one comment saying what was found.
//
// The plugin's files are only ever read as text; nothing from the issue or the plugin is run.
import { fileURLToPath } from 'node:url';
import { CATEGORIES, SHA, VERSION, checkSubmission, cleanFolder, cleanRepo, holdsLabel } from './rules.mjs';

const MARK = '<!-- cancode-submission -->';
const LIST = '.claude-plugin/marketplace.json';
const LABELS = { submission: 'submission', ready: 'ready', fix: 'needs-changes' };

// What an issue form's body says: "### Label\n\nvalue" for each field.
export function fieldsOf(body) {
  const fields = {};
  for (const part of String(body || '').split(/^### /m).slice(1)) {
    const [label, ...rest] = part.split(/\r?\n/);
    const value = rest.join('\n').trim();
    fields[label.trim().toLowerCase()] = value === '_No response_' ? '' : value;
  }
  return fields;
}

// The submission an issue makes: { repo, path, sha, category }, or { problems } when it cannot be read.
export function submissionOf(body) {
  const fields = fieldsOf(body);
  const problems = [];
  const repo = cleanRepo(fields.repository);
  if (!repo) problems.push('"Repository" is a public GitHub repository, as owner/name');
  const path = cleanFolder(fields.folder);
  if (path == null) problems.push('"Folder" is a folder inside the repository, like plugins/my-plugin');
  const sha = String(fields.commit || '').trim().toLowerCase();
  if (sha && !SHA.test(sha)) problems.push('"Commit" is a full 40-character commit, or empty for the newest one');
  if (!CATEGORIES.includes(fields.category)) problems.push(`"Category" is one of ${CATEGORIES.join(', ')}`);
  return problems.length ? { problems } : { repo, path: path || '', sha, category: fields.category };
}

// What was found is written with words taken from the plugin's own files. As code they stay
// words: no link, picture or @name in them reaches anyone.
const quoted = (value) => `\`${String(value).replace(/`/g, "'").replace(/\s+/g, ' ')}\``;
const list = (items) => items.map((item) => `- ${quoted(item)}`).join('\n');
const plain = (value) => String(value).replace(/[^A-Za-z0-9 ._/·-]/g, '');

// The comment on the issue (and the pull request's text).
export function report({ title, errors, notes, holds, entry, pull, by }) {
  const parts = [MARK, `### ${plain(title)}`];
  if (holds) parts.push(`It holds ${holdsLabel(holds)}.`);
  if (by) parts.push(by);
  if (errors.length) parts.push(`**Must fix**\n${list(errors)}`);
  if (notes.length) parts.push(`**For the reviewer to read**\n${list(notes)}`);
  if (errors.length) parts.push('Fix these in your repository, then edit this issue to name the new commit (or submit again from CanCode). It is checked again each time the issue is edited.');
  else if (pull) parts.push(`The checks passed. #${pull} adds it to the list: a maintainer reads the plugin at this commit, and merging lists it.`);
  if (entry && !errors.length) parts.push(`<details><summary>The entry</summary>\n\n\`\`\`json\n${JSON.stringify(entry, null, 2).replace(/`/g, '\\u0060')}\n\`\`\`\n\n</details>`);
  return parts.join('\n\n');
}

// One submission, start to finish. `api(method, path, body)` talks to GitHub as this repository's
// workflow and resolves to { status, data }; `options` go to the reading of the plugin.
export async function run({ repository, issueNumber, api, options = {}, log = console.log }) {
  const need = async (method, path, body) => {
    const answer = await api(method, path, body);
    if (answer.status >= 400) throw new Error(`${method} ${path}: GitHub answered ${answer.status} ${JSON.stringify(answer.data?.message || '')}`);
    return answer.data;
  };
  const base = `/repos/${repository}`;
  const issue = await need('GET', `${base}/issues/${issueNumber}`);
  const labels = (issue.labels || []).map((label) => (typeof label === 'string' ? label : label.name));
  if (issue.pull_request || !labels.includes(LABELS.submission)) return void log(`#${issueNumber} is not a submission`);
  if (issue.state !== 'open') return void log(`#${issueNumber} is closed`);

  const comment = async (text) => {
    const comments = await need('GET', `${base}/issues/${issueNumber}/comments?per_page=100`);
    const mine = comments.find((c) => c.user?.type === 'Bot' && String(c.body).startsWith(MARK));
    if (mine) await need('PATCH', `${base}/issues/comments/${mine.id}`, { body: text });
    else await need('POST', `${base}/issues/${issueNumber}/comments`, { body: text });
  };
  const label = async (add, remove) => {
    if (!labels.includes(add)) await need('POST', `${base}/issues/${issueNumber}/labels`, { labels: [add] });
    if (labels.includes(remove)) await api('DELETE', `${base}/issues/${issueNumber}/labels/${encodeURIComponent(remove)}`);
  };
  const openPulls = async (branch) => need('GET', `${base}/pulls?state=open&head=${encodeURIComponent(`${repository.split('/')[0]}:${branch}`)}`);
  const refuse = async (title, errors, more = {}) => {
    // What an earlier, passing state of this issue proposed no longer stands.
    const proposed = (await need('GET', `${base}/pulls?state=open&per_page=100`)).filter((pull) => pull.head?.ref?.startsWith('submit/') && new RegExp(`^Closes #${issueNumber}$`, 'm').test(pull.body || ''));
    for (const pull of proposed) {
      await need('POST', `${base}/issues/${pull.number}/comments`, { body: `#${issueNumber} was edited and no longer passes the checks.` });
      await need('PATCH', `${base}/pulls/${pull.number}`, { state: 'closed' });
      await api('DELETE', `${base}/git/refs/heads/${pull.head.ref}`);
    }
    await comment(report({ title, errors, notes: [], ...more }));
    await label(LABELS.fix, LABELS.ready);
    log(`#${issueNumber}: ${errors.length} problem(s)`);
    return { ok: false, errors };
  };

  const wanted = submissionOf(issue.body);
  if (wanted.problems) return refuse('This submission could not be read', wanted.problems);

  const about = await need('GET', base);
  const listed = await need('GET', `${base}/contents/${LIST}?ref=${encodeURIComponent(about.default_branch)}`);
  const market = JSON.parse(Buffer.from(listed.content, 'base64').toString('utf8'));

  let checked;
  try {
    checked = await checkSubmission(wanted, market.plugins, options);
  } catch (error) {
    return refuse(`${wanted.repo} could not be read`, [error.message]);
  }
  const { plugin, entry, errors, notes, holds, replaces } = checked;
  const who = issue.user?.login || 'someone';
  const by = who.toLowerCase() === plugin.owner.toLowerCase() ? '' : `Submitted by ${plain(who)}; the repository belongs to ${plugin.ownerKind === 'Organization' ? 'the organization' : 'the user'} ${plain(plugin.owner)}.`;
  const name = entry?.name || wanted.repo;
  const version = VERSION.test(entry?.version) ? ` ${entry.version}` : '';
  const title = `${name}${version} · ${plugin.repo} at ${plugin.sha.slice(0, 7)}`;
  const branch = `submit/${entry?.name || 'unnamed'}`;

  if (errors.length || !entry) return refuse(title, errors, { holds, by });

  // The list with this plugin in it, as one commit on top of the list as it is now. The branch is
  // moved to that commit in one step, so a pull request already open never sees an empty branch.
  const plugins = [...market.plugins];
  if (replaces >= 0) plugins[replaces] = entry;
  else plugins.push(entry);
  const content = Buffer.from(`${JSON.stringify({ ...market, plugins }, null, 2)}\n`).toString('base64');
  const action = replaces >= 0 ? `Update ${entry.name} to ${entry.version}` : `Add ${entry.name} ${entry.version}`;
  const head = (await need('GET', `${base}/git/ref/heads/${encodeURIComponent(about.default_branch)}`)).object.sha;
  const blob = await need('POST', `${base}/git/blobs`, { content, encoding: 'base64' });
  const tree = await need('POST', `${base}/git/trees`, { base_tree: (await need('GET', `${base}/git/commits/${head}`)).tree.sha, tree: [{ path: LIST, mode: '100644', type: 'blob', sha: blob.sha }] });
  const commit = await need('POST', `${base}/git/commits`, { message: `${action}\n\nSubmitted in #${issueNumber}, from ${plugin.repo} at ${plugin.sha}.`, tree: tree.sha, parents: [head] });
  const existing = await api('GET', `${base}/git/ref/heads/${branch}`);
  if (existing.status === 200) await need('PATCH', `${base}/git/refs/heads/${branch}`, { sha: commit.sha, force: true });
  else await need('POST', `${base}/git/refs`, { ref: `refs/heads/${branch}`, sha: commit.sha });

  const text = `${report({ title, errors, notes, holds, entry, by })}\n\nRead the plugin at the commit: https://github.com/${plugin.repo}/tree/${plugin.sha}${wanted.path ? `/${wanted.path}` : ''}\n\nCloses #${issueNumber}`;
  const [open] = await openPulls(branch);
  const pull = open ? await need('PATCH', `${base}/pulls/${open.number}`, { title: action, body: text }) : await need('POST', `${base}/pulls`, { title: action, head: branch, base: about.default_branch, body: text });
  await comment(report({ title, errors, notes, holds, entry, pull: pull.number, by }));
  await label(LABELS.ready, LABELS.fix);
  log(`#${issueNumber}: ${action}, pull request #${pull.number}`);
  return { ok: true, pull: pull.number, entry };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { GITHUB_REPOSITORY: repository, GITHUB_TOKEN: token, ISSUE_NUMBER: number } = process.env;
  if (!repository || !token || !/^\d+$/.test(number || '')) {
    console.error('Needs GITHUB_REPOSITORY, GITHUB_TOKEN and ISSUE_NUMBER.');
    process.exit(2);
  }
  const headers = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' };
  const api = async (method, path, body) => {
    const response = await fetch(`https://api.github.com${path}`, { method, headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const raw = await response.text();
    let data = null;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch {
      data = { message: raw.slice(0, 200) };
    }
    return { status: response.status, data };
  };
  await run({ repository, issueNumber: Number(number), api, options: { headers: { authorization: `Bearer ${token}` } } });
}
