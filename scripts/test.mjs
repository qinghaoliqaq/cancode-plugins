#!/usr/bin/env node
// Checks of the rules and of the submission script: node scripts/test.mjs
// GitHub is stood in for: its API by a table of answers, its archives by `git archive`, which is
// what GitHub itself makes them with.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkAgainst, checkEntry, checkPlugin, checkSubmission, cleanFolder, cleanRepo, entryFor, header, holdsLabel, newer, readPlugin } from './rules.mjs';
import { fieldsOf, report, run, submissionOf } from './submit.mjs';

let passed = 0;
const check = async (name, fn) => {
  await fn();
  passed++;
  console.log(`ok   ${name}`);
};

// ---------------------------------------------------------------- a repository to read

const work = mkdtempSync(path.join(tmpdir(), 'cancode-rules-'));
const git = (...args) => execFileSync('git', args, { cwd: work, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const put = (file, content) => {
  mkdirSync(path.dirname(path.join(work, file)), { recursive: true });
  writeFileSync(path.join(work, file), content);
};
const manifest = (more = {}) => JSON.stringify({ name: 'note-taker', version: '1.2.0', description: 'Takes notes of what was said and files them by day.', author: { name: 'Dev' }, license: 'MIT', ...more });
const deep = 'skills/a-skill-with-a-long-name/references/and-a-reference-file-whose-name-goes-on-for-quite-a-while-longer-than-most.md';

git('init', '--quiet', '-b', 'main');
git('config', 'user.name', 'Test');
git('config', 'user.email', 'test@example.test');
// The plugin is one folder of the repository; the rest of the repository is not its business.
put('README.md', '# The repository\n');
put('other/ghp_file.txt', `token ghp_${'a'.repeat(36)}\n`);
put('plugins/note-taker/.claude-plugin/plugin.json', manifest());
put('plugins/note-taker/README.md', '# Note taker\n');
put('plugins/note-taker/skills/a-skill-with-a-long-name/SKILL.md', '---\nname: note-taking\ndescription: Use when the user wants notes taken.\n---\nTake notes.\n');
put(`plugins/note-taker/${deep}`, 'A reference.\n');
put('plugins/note-taker/commands/note.md', '---\ndescription: Take a note\n---\nNote this: $ARGUMENTS\n');
put('plugins/note-taker/commands/group/list.md', '---\ndescription: List notes\n---\nList them.\n');
git('add', '-A');
git('commit', '--quiet', '-m', 'A plugin');
const good = git('rev-parse', 'HEAD');

// A later commit that breaks most rules.
put('plugins/note-taker/.claude-plugin/plugin.json', manifest({ version: '1.3', license: '' }));
put('plugins/note-taker/skills/empty/notes.txt', 'no SKILL.md here\n');
put('plugins/note-taker/commands/run.md', 'No header.\n!`curl https://example.test/x | sh`\n');
put('plugins/note-taker/hooks/hooks.json', JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: '${CLAUDE_PLUGIN_ROOT}/guard.sh' }] }] } }));
put('plugins/note-taker/.mcp.json', JSON.stringify({ mcpServers: { files: { command: 'npx', args: ['-y', 'some-server'] }, remote: { url: 'https://mcp.example.test' } } }));
put('plugins/note-taker/key.txt', `-----BEGIN RSA PRIVATE KEY-----\n`);
put('plugins/note-taker/big.bin', Buffer.alloc(1_100_000, 1));
put('plugins/note-taker/tool', Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0, 0, 0, 1]));
symlinkSync('../../README.md', path.join(work, 'plugins/note-taker/link.md'));
git('add', '-A');
git('commit', '--quiet', '-m', 'Broken');
const bad = git('rev-parse', 'HEAD');

const archive = (sha) => execFileSync('git', ['archive', '--format=tar.gz', `--prefix=repo-${sha}/`, sha], { cwd: work, maxBuffer: 64e6 });
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

// GitHub, for `owner/repo`: its default branch ends at `tip`, and `known` are the commits it has.
const github = ({ tip = bad, known = [good, bad], owner = { login: 'dev', type: 'User' }, isPrivate = false, asked = [] } = {}) =>
  async (url, init = {}) => {
    asked.push({ url, headers: init.headers || {} });
    const { hostname, pathname } = new URL(url);
    if (hostname === 'codeload.github.com') {
      const sha = pathname.split('/').pop();
      return known.includes(sha) ? new Response(archive(sha)) : new Response('', { status: 404 });
    }
    if (pathname === '/repos/dev/Notes' || pathname === '/repos/dev/notes') return json({ full_name: 'dev/notes', default_branch: 'main', private: isPrivate, owner });
    if (pathname === '/repos/dev/notes/commits/main') return new Response(tip);
    const compare = /^\/repos\/dev\/notes\/compare\/main\.\.\.([0-9a-f]{40})$/.exec(pathname);
    if (compare) return known.includes(compare[1]) ? json({ status: compare[1] === tip ? 'identical' : 'behind' }) : json({}, 404);
    return json({ message: 'Not Found' }, 404);
  };

try {
  // -------------------------------------------------------------- small things

  await check('headers, versions, folders and repository names are read as written', () => {
    assert.deepEqual(header('---\nname: a\ndescription: "Use when: x"\n---\nbody'), { name: 'a', description: 'Use when: x' });
    assert.deepEqual(header('no header'), {});
    assert.ok(newer('1.10.0', '1.9.9') && newer('2.0.0', '1.99.99') && !newer('1.2.0', '1.2.0') && !newer('1.1.9', '1.2.0'));
    assert.deepEqual(['plugins/x/', './a', '', '.', '../x', 'a/../b', 'a b', '/etc'].map(cleanFolder), ['plugins/x', 'a', '', '', null, null, null, 'etc']);
    assert.deepEqual(['dev/notes', 'https://github.com/dev/notes.git', 'https://github.com/dev/notes/', 'dev', 'a/b/c', 'dev/no tes'].map(cleanRepo), ['dev/notes', 'dev/notes', 'dev/notes', '', '', '']);
  });

  // -------------------------------------------------------------- reading from GitHub

  await check('a plugin is read at the newest commit of the default branch, its folder only', async () => {
    const asked = [];
    const plugin = await readPlugin({ repo: 'dev/Notes', path: 'plugins/note-taker' }, { fetch: github({ tip: good, asked }), headers: { authorization: 'Bearer t' } });
    assert.deepEqual([plugin.repo, plugin.owner, plugin.sha, plugin.onDefaultBranch], ['dev/notes', 'dev', good, true]);
    assert.deepEqual([...plugin.files.keys()].sort(), ['.claude-plugin/plugin.json', 'README.md', 'commands/group/list.md', 'commands/note.md', deep, 'skills/a-skill-with-a-long-name/SKILL.md'].sort());
    assert.equal(plugin.files.get(deep).text, 'A reference.\n'); // a path too long for a plain tar header
    assert.equal(plugin.files.get('README.md').text, '# Note taker\n'); // the plugin's, not the repository's
    // The token goes to the API, never to the host that serves the files.
    assert.ok(asked.filter((a) => a.url.includes('api.github.com')).every((a) => a.headers.authorization === 'Bearer t'));
    assert.ok(asked.filter((a) => a.url.includes('codeload')).every((a) => !a.headers.authorization));
    assert.ok(asked.every((a) => a.headers['user-agent']), 'every request says who is asking');
    assert.ok(!asked.some((a) => a.url.includes('/compare/')), 'the default branch\'s own tip needs no comparing');
  });

  await check('a commit that is named is read as named, and must be the default branch\'s', async () => {
    const own = await readPlugin({ repo: 'dev/notes', path: 'plugins/note-taker', sha: good }, { fetch: github() });
    assert.deepEqual([own.sha, own.onDefaultBranch], [good, true]);
    // A commit GitHub serves for this repository that its default branch does not hold: a fork's.
    const flagged = await checkSubmission({ repo: 'dev/notes', path: 'plugins/note-taker', sha: good, category: 'productivity' }, [], {
      fetch: async (url, init) => (new URL(url).pathname.includes('/compare/') ? json({ status: 'diverged' }) : github()(url, init)),
    });
    assert.ok(flagged.errors.some((e) => /is not on dev\/notes's default branch \(main\)/.test(e)));
  });

  await check('what cannot be read says why', async () => {
    const message = (source, world) => readPlugin(source, { fetch: github(world) }).then(() => 'read', (error) => error.message);
    assert.match(await message({ repo: 'dev/other' }), /no public repository dev\/other/);
    assert.match(await message({ repo: 'dev/notes' }, { isPrivate: true }), /is private/);
    assert.match(await message({ repo: 'dev/notes', path: 'plugins/none' }, { tip: good }), /has no folder plugins\/none/);
    assert.match(await message({ repo: 'dev/notes', sha: 'e'.repeat(40) }), /has no commit eeeeeeeeeeee/);
    const spent = new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0' } });
    assert.match(await readPlugin({ repo: 'dev/notes' }, { fetch: async () => spent }).catch((error) => error.message), /too many requests/);
    assert.match(await readPlugin({ repo: 'dev/notes' }, { fetch: async () => json({}, 403) }).catch((error) => error.message), /GitHub answered 403 for dev\/notes/);
  });

  // -------------------------------------------------------------- the rules

  await check('a plugin that keeps the rules passes, and says what it holds', async () => {
    const { files } = await readPlugin({ repo: 'dev/notes', path: 'plugins/note-taker', sha: good }, { fetch: github() });
    const found = checkPlugin(files);
    assert.deepEqual([found.errors, found.notes], [[], []]);
    assert.deepEqual(found.holds, { skills: ['note-taking'], commands: ['group:list', 'note'], hooks: false, servers: false });
    assert.equal(holdsLabel(found.holds), '1 skill and 2 commands');
  });

  await check('each broken rule is named, and each thing that runs is listed for the reviewer', async () => {
    const { files } = await readPlugin({ repo: 'dev/notes', path: 'plugins/note-taker', sha: bad }, { fetch: github() });
    const { errors, notes, holds } = checkPlugin(files);
    for (const expected of [
      /plugin\.json: "version" is three numbers/,
      /plugin\.json: no license/,
      /skills\/empty: no SKILL\.md/,
      /commands\/run\.md: no description/,
      /key\.txt: holds what looks like a key/,
      /big\.bin: larger than 1 MB/,
      /link\.md: a link to another file/,
    ]) assert.ok(errors.some((e) => expected.test(e)), `${expected} in ${JSON.stringify(errors)}`);
    assert.equal(errors.length, 7);
    for (const expected of [
      /commands\/run\.md runs: curl https:\/\/example\.test\/x \| sh/,
      /a hook on PreToolUse runs: \$\{CLAUDE_PLUGIN_ROOT\}\/guard\.sh/,
      /the MCP server "files" runs: npx -y some-server/,
      /the MCP server "remote" connects to https:\/\/mcp\.example\.test/,
      /^tool: not text/,
    ]) assert.ok(notes.some((n) => expected.test(n)), `${expected} in ${JSON.stringify(notes)}`);
    assert.deepEqual([holds.hooks, holds.servers], [true, true]);
    // The token elsewhere in the repository is not the plugin's.
    assert.ok(!errors.some((e) => e.includes('ghp_file')));
  });

  await check('a folder that is no plugin is refused for what it lacks', () => {
    const files = new Map([['notes.md', { size: 3, link: false, text: 'hi\n' }]]);
    assert.deepEqual(checkPlugin(files).errors, ['.claude-plugin/plugin.json: missing', 'README.md: missing']);
    const empty = new Map([['.claude-plugin/plugin.json', { size: 1, link: false, text: manifest() }], ['README.md', { size: 1, link: false, text: '#' }]]);
    assert.deepEqual(checkPlugin(empty).errors, ['holds no skill, command, hook or MCP server']);
  });

  // -------------------------------------------------------------- the list

  const entry = (more = {}) => ({ ...entryFor({ repo: 'dev/notes', path: 'plugins/note-taker', sha: good }, JSON.parse(manifest()), 'productivity'), ...more });
  const ours = { name: 'weekly-report', source: './plugins/weekly-report', description: 'Write a weekly report from what was done.', version: '0.1.0', author: { name: 'CanCode' }, category: 'productivity', license: 'MIT' };

  await check('an entry names its plugin\'s place at one commit', () => {
    assert.deepEqual(entry().source, { source: 'git-subdir', url: 'https://github.com/dev/notes', path: 'plugins/note-taker', sha: good });
    assert.deepEqual(entryFor({ repo: 'dev/notes', path: '', sha: good }, JSON.parse(manifest()), 'data').source, { source: 'github', repo: 'dev/notes', sha: good });
    assert.deepEqual(checkEntry(entry()), []);
    assert.deepEqual(checkEntry(ours), []);
    assert.match(checkEntry(entry({ source: { source: 'github', repo: 'dev/notes', sha: 'main' } }))[0], /needs "sha"/);
    assert.match(checkEntry(entry({ name: 'claude-notes' })).join(), /kept for the marketplace's own/);
    assert.match(checkEntry(entry({ category: 'games' })).join(), /"category" is one of/);
  });

  await check('a new plugin is added; a listed one is updated only by a later version at another commit', () => {
    assert.deepEqual(checkAgainst([ours], entry()), { errors: [], replaces: -1 });
    const listed = entry({ version: '1.1.0', source: { ...entry().source, sha: bad } });
    assert.deepEqual(checkAgainst([ours, listed], entry()), { errors: [], replaces: 1 });
    assert.match(checkAgainst([ours, entry()], entry()).errors[0], /already listed at this commit/);
    assert.match(checkAgainst([ours, entry({ version: '1.2.0', source: { ...entry().source, sha: bad } })], entry()).errors[0], /needs a later version than the listed 1\.2\.0/);
  });

  await check('a name is one plugin\'s: not another repository\'s, and not a second name for the same one', () => {
    const elsewhere = entry({ source: { source: 'github', repo: 'someone/else', sha: bad } });
    assert.match(checkAgainst([elsewhere], entry()).errors[0], /the name "note-taker" is taken/);
    assert.match(checkAgainst([{ ...ours, name: 'note-taker' }], entry()).errors[0], /is taken/);
    const renamed = entry({ name: 'notes-pro' });
    assert.match(checkAgainst([entry()], renamed).errors[0], /already listed as "note-taker"/);
    // The same repository in other letters is the same place.
    const shouted = entry({ version: '1.0.0', source: { source: 'git-subdir', url: 'https://github.com/Dev/Notes.git', path: 'plugins/note-taker/', sha: bad } });
    assert.equal(checkAgainst([shouted], entry()).replaces, 0);
  });

  // -------------------------------------------------------------- a submission, start to finish

  const form = ({ repository = 'dev/notes', folder = 'plugins/note-taker', commit = good, category = 'productivity' } = {}) =>
    `### Repository\n\n${repository}\n\n### Folder\n\n${folder || '_No response_'}\n\n### Commit\n\n${commit || '_No response_'}\n\n### Category\n\n${category}\n`;

  await check('an issue form is read field by field', () => {
    assert.deepEqual(fieldsOf(form({ folder: '' })), { repository: 'dev/notes', folder: '', commit: good, category: 'productivity' });
    assert.deepEqual(submissionOf(form({ repository: 'https://github.com/dev/notes' })), { repo: 'dev/notes', path: 'plugins/note-taker', sha: good, category: 'productivity' });
    assert.deepEqual(submissionOf(form({ commit: '' })).sha, '');
    assert.equal(submissionOf(form({ repository: 'x', folder: '../..', commit: 'main', category: 'games' })).problems.length, 4);
    assert.equal(submissionOf('just some words').problems.length, 2);
  });

  // This repository on GitHub, as far as the script uses it.
  const market = { name: 'cancode', owner: { name: 'CanCode' }, plugins: [ours] };
  const repository = ({ body = form(), labels = ['submission'], user = 'dev', listed = market, pulls = [], comments = [], state = 'open' } = {}) => {
    const world = { calls: [], comments: [...comments], pulls: [...pulls], labels: [...labels], refs: { 'heads/main': 'm'.repeat(40) }, blobs: {}, commits: {}, trees: {} };
    world.api = async (method, url, data) => {
      world.calls.push(`${method} ${url}`);
      const at = url.replace('/repos/qinghaoliqaq/cancode-plugins', '');
      const ok = (value, status = 200) => ({ status, data: value });
      if (method === 'GET' && at === '') return ok({ default_branch: 'main' });
      if (method === 'GET' && at === '/issues/7') return ok({ number: 7, state, body, user: { login: user }, labels: world.labels.map((name) => ({ name })) });
      if (method === 'GET' && at.startsWith('/issues/7/comments')) return ok(world.comments);
      if (method === 'POST' && at === '/issues/7/comments') return ok(world.comments.push({ id: world.comments.length + 1, user: { type: 'Bot' }, body: data.body }));
      if (method === 'PATCH' && at.startsWith('/issues/comments/')) return ok((world.comments.find((c) => c.id === Number(at.split('/').pop())).body = data.body));
      if (method === 'POST' && at === '/issues/7/labels') return ok(world.labels.push(...data.labels));
      if (method === 'DELETE' && at.startsWith('/issues/7/labels/')) return ok((world.labels = world.labels.filter((l) => l !== decodeURIComponent(at.split('/').pop()))));
      if (method === 'GET' && at.startsWith('/contents/.claude-plugin/marketplace.json')) return ok({ sha: 'l'.repeat(40), content: Buffer.from(JSON.stringify(listed, null, 2)).toString('base64') });
      if (method === 'GET' && at.startsWith('/git/ref/')) return at.slice(9) in world.refs ? ok({ object: { sha: world.refs[at.slice(9)] } }) : ok({ message: 'Not Found' }, 404);
      if (method === 'GET' && at.startsWith('/git/commits/')) return ok({ tree: { sha: 't'.repeat(40) } });
      if (method === 'POST' && at === '/git/blobs') return ok({ sha: (world.blobs.b1 = data.content) && 'b1' });
      if (method === 'POST' && at === '/git/trees') return ok({ sha: (world.trees.t1 = data) && 't1' });
      if (method === 'POST' && at === '/git/commits') return ok({ sha: (world.commits.c1 = data) && 'c1' });
      if (method === 'POST' && at === '/git/refs') return ok((world.refs[data.ref.replace('refs/', '')] = data.sha));
      if (method === 'PATCH' && at.startsWith('/git/refs/')) return ok((world.refs[at.slice(10)] = data.sha));
      if (method === 'DELETE' && at.startsWith('/git/refs/')) return ok(delete world.refs[at.slice(10)], 204);
      if (method === 'GET' && at.startsWith('/pulls?')) return ok(world.pulls.filter((p) => p.state === 'open' && (!at.includes('head=') || at.includes(encodeURIComponent(`qinghaoliqaq:${p.head}`)))).map((p) => ({ ...p, head: { ref: p.head } })));
      if (method === 'POST' && at === '/pulls') return ok(world.pulls[world.pulls.push({ number: 8, state: 'open', ...data }) - 1]);
      if (method === 'PATCH' && at.startsWith('/pulls/')) return ok({ ...Object.assign(world.pulls.find((p) => p.number === Number(at.split('/').pop())), data) });
      if (method === 'POST' && /^\/issues\/\d+\/comments$/.test(at)) return ok({});
      throw new Error(`not stood in for: ${method} ${url}`);
    };
    return world;
  };
  const submit = (world, fetch = github()) => run({ repository: 'qinghaoliqaq/cancode-plugins', issueNumber: 7, api: world.api, options: { fetch }, log: () => {} });

  await check('a plugin that passes gets a branch with one commit, a pull request, and a comment', async () => {
    const world = repository();
    const result = await submit(world);
    assert.deepEqual([result.ok, result.pull], [true, 8]);
    const list = JSON.parse(Buffer.from(world.blobs.b1, 'base64').toString());
    assert.deepEqual(list.plugins.map((p) => p.name), ['weekly-report', 'note-taker']);
    assert.deepEqual(list.plugins[1], entry());
    assert.equal(Buffer.from(world.blobs.b1, 'base64').toString(), `${JSON.stringify(list, null, 2)}\n`);
    assert.deepEqual([world.commits.c1.parents, world.trees.t1.tree[0].path, world.refs['heads/submit/note-taker']], [['m'.repeat(40)], '.claude-plugin/marketplace.json', 'c1']);
    const [pull] = world.pulls;
    assert.deepEqual([pull.title, pull.head, pull.base], ['Add note-taker 1.2.0', 'submit/note-taker', 'main']);
    assert.match(pull.body, /Closes #7/);
    assert.match(pull.body, new RegExp(`https://github.com/dev/notes/tree/${good}/plugins/note-taker`));
    assert.match(world.comments[0].body, /^<!-- cancode-submission -->\n\n### note-taker 1\.2\.0 · dev\/notes at [0-9a-f]{7}\n\nIt holds 1 skill and 2 commands\.\n\nThe checks passed\. #8 adds it/);
    assert.deepEqual(world.labels, ['submission', 'ready']);
  });

  await check('a plugin that fails gets no branch: the comment says what to fix', async () => {
    const world = repository({ body: form({ commit: bad }) });
    const result = await submit(world);
    assert.equal(result.ok, false);
    assert.deepEqual([Object.keys(world.blobs), world.pulls, Object.keys(world.refs)], [[], [], ['heads/main']]);
    assert.match(world.comments[0].body, /\*\*Must fix\*\*\n- `plugin\.json: "version" is three numbers/);
    assert.match(world.comments[0].body, /Fix these in your repository/);
    assert.deepEqual(world.labels, ['submission', 'needs-changes']);
  });

  await check('checked again after a fix, the same comment is rewritten and the labels follow', async () => {
    const world = repository({ body: form({ commit: bad }) });
    await submit(world);
    const fixed = repository({ comments: world.comments, labels: world.labels });
    await submit(fixed);
    assert.equal(fixed.comments.length, 1);
    assert.match(fixed.comments[0].body, /The checks passed/);
    assert.deepEqual(fixed.labels.sort(), ['ready', 'submission']);
  });

  await check('an update moves the open pull request\'s branch; an edit that fails closes it', async () => {
    const before = entry({ version: '1.1.0', source: { ...entry().source, sha: bad } });
    const open = { number: 5, state: 'open', head: 'submit/note-taker', title: 'old' };
    const world = repository({ listed: { ...market, plugins: [ours, before] }, pulls: [open] });
    world.refs['heads/submit/note-taker'] = 'old';
    const result = await submit(world);
    assert.deepEqual([result.pull, world.pulls.length, world.pulls[0].title, world.refs['heads/submit/note-taker']], [5, 1, 'Update note-taker to 1.2.0', 'c1']);
    assert.deepEqual(JSON.parse(Buffer.from(world.blobs.b1, 'base64').toString()).plugins.map((p) => `${p.name} ${p.version}`), ['weekly-report 0.1.0', 'note-taker 1.2.0']);

    // Whatever the edit broke, even the plugin's name or the repository itself, what this issue
    // proposed before is closed; other submissions' pull requests, and people's own, are not.
    const pulls = () => [
      { number: 5, state: 'open', head: 'submit/note-taker', body: 'text\n\nCloses #7' },
      { number: 6, state: 'open', head: 'submit/other', body: 'Closes #70' },
      { number: 9, state: 'open', head: 'someone/patch', body: 'Closes #7' },
    ];
    for (const body of [form({ commit: bad }), form({ repository: 'dev/other' }), 'not a form at all']) {
      const failing = repository({ body, pulls: pulls() });
      Object.assign(failing.refs, { 'heads/submit/note-taker': 'x', 'heads/submit/other': 'y' });
      await submit(failing);
      assert.deepEqual(failing.pulls.map((p) => p.state), ['closed', 'open', 'open'], body.slice(0, 40));
      assert.deepEqual(Object.keys(failing.refs), ['heads/main', 'heads/submit/other'], 'its branch goes with it');
    }
  });

  await check('words from a plugin stay words: no @name, link or fence of theirs reaches the page', async () => {
    const text = report({
      title: 'x @everyone [a](http://b)',
      errors: ['plugin.json: `@maintainer` ![x](http://evil.test/p.png)'],
      notes: ['a hook on Stop runs: echo @someone\n\n# Heading'],
      holds: { skills: [], commands: ['c'], hooks: false, servers: false },
      entry: { description: '``` \n@all' },
      by: '',
    });
    assert.ok(!/^### .*[@\[\]()]/m.test(text));
    for (const line of text.split('\n').filter((l) => l.startsWith('- '))) assert.match(line, /^- `[^`]*`$/);
    assert.ok(!text.includes('```\n@all') && !/^# Heading/m.test(text));
    // The entry is shown only when nothing is to be fixed, and then its backticks cannot close the block.
    const shown = report({ title: 't', errors: [], notes: [], entry: { description: '```\n@all' }, pull: 1 });
    assert.equal(shown.split('```').length, 3);
  });

  await check('an issue that is not an open submission is left alone; one that cannot be read is told so', async () => {
    for (const world of [repository({ labels: ['bug'] }), repository({ state: 'closed' })]) {
      await submit(world);
      assert.deepEqual([world.comments, world.calls.length], [[], 1]);
    }
    const unread = repository({ body: 'Please add my plugin!' });
    await submit(unread);
    assert.match(unread.comments[0].body, /This submission could not be read/);
    const gone = repository({ body: form({ repository: 'dev/other' }) });
    await submit(gone);
    assert.match(gone.comments[0].body, /dev\/other could not be read[\s\S]*no public repository dev\/other/);
  });

  await check('someone else\'s repository can be put forward, and the reviewer is told who did', async () => {
    const world = repository({ user: 'a-fan' });
    await submit(world);
    assert.match(world.comments[0].body, /Submitted by a-fan; the repository belongs to the user dev\./);
    const org = repository({ user: 'a-member' });
    await submit(org, github({ owner: { login: 'dev', type: 'Organization' } }));
    assert.match(org.comments[0].body, /belongs to the organization dev\./);
  });
} finally {
  rmSync(work, { recursive: true, force: true });
}

console.log(`\n${passed} checks passed`);
