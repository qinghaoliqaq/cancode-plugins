// The marketplace's rules as code: what a plugin must hold to be listed, and how one is read from
// GitHub at one commit. No dependencies: the same file runs in Node (the checks in this
// repository) and in CanCode's window, which carries a copy as desktop/web/plugin-rules.js.
// Change both together.

export const CATEGORIES = ['development', 'productivity', 'writing', 'data', 'design', 'research', 'automation', 'other'];
export const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const RESERVED = /^(cancode|claude|anthropic)(-|$)/;
export const VERSION = /^\d+\.\d+\.\d+$/;
export const SHA = /^[0-9a-f]{40}$/;
export const REPO = /^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9._-]+$/;

const MAX_FILE = 1_000_000; // a larger file is not read, and not accepted
// The shell parts of a command or a skill: !`…` inline, and ```! blocks.
const SHELL_INLINE = /!`([^`\n]+)`/g;
const SHELL_BLOCK = /```!\n/;
const SECRETS = [/\bsk-[A-Za-z0-9_-]{20,}/, /\bgh[pousr]_[A-Za-z0-9]{30,}/, /\bgithub_pat_[A-Za-z0-9_]{30,}/, /\bAKIA[0-9A-Z]{16}\b/, /\bxox[abprs]-[A-Za-z0-9-]{10,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/];
const PICTURES = /\.(png|jpe?g|gif|webp|ico|svg|pdf|woff2?)$/i;

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const short = (value, max = 160) => (String(value).length > max ? `${String(value).slice(0, max)}…` : String(value));
const authorOf = (manifest) => text(typeof manifest?.author === 'string' ? manifest.author : manifest?.author?.name);

// The `key: value` header of a SKILL.md or a command.
export function header(source) {
  const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/.exec(String(source || ''));
  const data = {};
  for (const line of match ? match[1].split(/\r?\n/) : []) {
    const pair = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (pair) data[pair[1]] = pair[2].trim().replace(/^(["'])([\s\S]*)\1$/, '$2');
  }
  return data;
}

// Whether version a is later than version b.
export function newer(a, b) {
  const [x, y] = [a, b].map((v) => String(v).split('.').map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

// A folder inside a repository, as typed: without ./ and slashes at its ends; null if it leaves the repository.
export function cleanFolder(value) {
  const folder = text(value).replace(/^\.?\/+/, '').replace(/\/+$/, '');
  if (!folder || folder === '.') return '';
  return folder.split('/').every((part) => /^[A-Za-z0-9._@-]+$/.test(part) && part !== '.' && part !== '..') ? folder : null;
}

// owner/name of a GitHub address or of owner/name itself; '' if it is neither.
export function cleanRepo(value) {
  const repo = text(value).replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/, '').replace(/\/+$/, '');
  return REPO.test(repo) ? repo : '';
}

// ---------------------------------------------------------------- what a plugin holds

// files: Map of a path inside the plugin -> { size, link, text } (text is null for a file that was
// not read: too large, or not text). Returns { manifest, errors, notes, holds }: errors keep a
// plugin off the list; notes name what a person reads before it goes on.
export function checkPlugin(files) {
  const errors = [];
  const notes = [];
  const paths = [...files.keys()].sort();
  const json = (path) => {
    const file = files.get(path);
    if (!file || file.text == null) return undefined;
    try {
      return JSON.parse(file.text);
    } catch {
      errors.push(`${path}: not valid JSON`);
      return null;
    }
  };

  const read = json('.claude-plugin/plugin.json');
  if (read === undefined) errors.push('.claude-plugin/plugin.json: missing');
  const manifest = read && typeof read === 'object' ? read : {};
  if (read) {
    if (!NAME.test(text(manifest.name)) || manifest.name.length > 50) errors.push('plugin.json: "name" is lowercase letters, digits and hyphens, 50 at most');
    if (!VERSION.test(text(manifest.version))) errors.push('plugin.json: "version" is three numbers, like 1.2.3');
    const length = text(manifest.description).length;
    if (length < 20 || length > 200) errors.push(`plugin.json: "description" is one sentence of 20 to 200 characters (it has ${length})`);
    if (!authorOf(manifest)) errors.push('plugin.json: no author.name');
    if (!text(manifest.license)) errors.push('plugin.json: no license');
  }
  if (!paths.some((path) => /^readme\.md$/i.test(path))) errors.push('README.md: missing');

  // Skills: every SKILL.md, and a folder under skills/ must have one.
  const skills = paths.filter((path) => /(^|\/)SKILL\.md$/.test(path));
  for (const dir of new Set(paths.filter((path) => /^skills\/[^/]+\//.test(path)).map((path) => path.split('/')[1]))) {
    if (!files.has(`skills/${dir}/SKILL.md`)) errors.push(`skills/${dir}: no SKILL.md`);
  }
  const named = (value) => (typeof value === 'string' ? [value] : Array.isArray(value) ? value.filter((v) => typeof v === 'string') : []).map(cleanFolder).filter(Boolean);
  const commandRoots = ['commands', ...named(manifest.commands)];
  const commands = paths.filter((path) => path.endsWith('.md') && !/(^|\/)SKILL\.md$/.test(path) && commandRoots.some((root) => path === root || path.startsWith(`${root}/`)));
  const holds = { skills: [], commands: [], hooks: false, servers: false };
  for (const path of skills) {
    const data = header(files.get(path).text);
    for (const key of ['name', 'description']) if (!data[key]) errors.push(`${path}: no ${key} in its header`);
    holds.skills.push(data.name || path.split('/').slice(-2, -1)[0] || 'skill');
  }
  for (const path of commands) {
    if (!header(files.get(path).text).description) errors.push(`${path}: no description in its header`);
    holds.commands.push(path.replace(/^commands\//, '').replace(/\.md$/, '').replaceAll('/', ':'));
  }
  // Shell parts run when the command is used (and, in Claude Code, when a skill is loaded).
  for (const path of [...skills, ...commands]) {
    const body = files.get(path).text || '';
    for (const match of body.matchAll(SHELL_INLINE)) notes.push(`${path} runs: ${short(match[1])}`);
    if (SHELL_BLOCK.test(body)) notes.push(`${path}: has a block of shell commands`);
  }

  // Hooks: hooks/hooks.json, and the manifest's own (the object, or the path of such a file).
  const hookSets = [json('hooks/hooks.json'), manifest.hooks && typeof manifest.hooks === 'object' ? manifest.hooks : null, typeof manifest.hooks === 'string' ? json(cleanFolder(manifest.hooks) || '') : null].filter(Boolean);
  holds.hooks = hookSets.length > 0 || 'hooks' in manifest;
  for (const set of hookSets) {
    const events = set.hooks && typeof set.hooks === 'object' ? set.hooks : set;
    for (const [event, groups] of Object.entries(events)) {
      for (const group of Array.isArray(groups) ? groups : []) {
        for (const hook of Array.isArray(group?.hooks) ? group.hooks : []) notes.push(`a hook on ${event} runs: ${short(hook?.command || hook?.type || 'something unnamed')}`);
      }
    }
  }
  if (holds.hooks && !notes.some((note) => note.startsWith('a hook on '))) notes.push('has hooks, in a form that could not be listed here');

  // MCP servers: .mcp.json, and the manifest's own (the map, or the path of such a file).
  const serverSets = [json('.mcp.json'), manifest.mcpServers && typeof manifest.mcpServers === 'object' ? manifest.mcpServers : null, typeof manifest.mcpServers === 'string' ? json(cleanFolder(manifest.mcpServers) || '') : null].filter(Boolean);
  holds.servers = serverSets.length > 0 || 'mcpServers' in manifest;
  for (const set of serverSets) {
    const servers = set.mcpServers && typeof set.mcpServers === 'object' ? set.mcpServers : set;
    for (const [name, server] of Object.entries(servers)) {
      const what = server?.command ? `runs: ${short([server.command, ...(Array.isArray(server.args) ? server.args : [])].join(' '))}` : server?.url ? `connects to ${short(server.url)}` : 'is of a kind that could not be read';
      notes.push(`the MCP server "${name}" ${what}`);
    }
  }

  if (read && !skills.length && !commands.length && !holds.hooks && !holds.servers) errors.push('holds no skill, command, hook or MCP server');

  for (const path of paths) {
    const file = files.get(path);
    if (file.link) errors.push(`${path}: a link to another file; links are not accepted`);
    else if (file.size > MAX_FILE) errors.push(`${path}: larger than 1 MB`);
    else if (file.text == null) PICTURES.test(path) || notes.push(`${path}: not text, so it was not read`);
    else if (SECRETS.some((pattern) => pattern.test(file.text))) errors.push(`${path}: holds what looks like a key or token`);
  }
  return { manifest, errors, notes, holds };
}

// "2 skills and 1 command", for a line that says what a plugin holds.
export function holdsLabel(holds) {
  const count = (n, word) => (n ? `${n} ${word}${n === 1 ? '' : 's'}` : '');
  const parts = [count(holds.skills.length, 'skill'), count(holds.commands.length, 'command'), holds.hooks && 'hooks', holds.servers && 'MCP servers'].filter(Boolean);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] || 'nothing';
}

// ---------------------------------------------------------------- the list

// Where an entry's files are, as "owner/name#folder" in lowercase; '' for a plugin kept in the marketplace.
export function placeOf(entry) {
  const source = entry?.source;
  if (!source || typeof source !== 'object') return '';
  const repo = source.source === 'github' ? text(source.repo) : cleanRepo(source.url);
  return repo ? `${repo}#${cleanFolder(source.path) || ''}`.toLowerCase() : '';
}

// The entry that lists a plugin read from { repo, path, sha }.
export function entryFor({ repo, path, sha }, manifest, category) {
  return {
    name: manifest.name,
    source: path ? { source: 'git-subdir', url: `https://github.com/${repo}`, path, sha } : { source: 'github', repo, sha },
    description: text(manifest.description),
    version: manifest.version,
    author: { name: authorOf(manifest) },
    category,
    license: text(manifest.license),
    ...(Array.isArray(manifest.keywords) && manifest.keywords.length ? { keywords: manifest.keywords.filter((k) => typeof k === 'string').slice(0, 8) } : {}),
  };
}

// The fields every entry of the list has. `own` is a plugin kept in the marketplace's repository.
export function checkEntry(entry) {
  const errors = [];
  const name = text(entry?.name);
  if (!NAME.test(name) || name.length > 50) return [`"${name}": a name is lowercase letters, digits and hyphens, 50 at most`];
  const length = text(entry.description).length;
  if (length < 20 || length > 200) errors.push(`${name}: the description is one sentence of 20 to 200 characters (it has ${length})`);
  if (!VERSION.test(text(entry.version))) errors.push(`${name}: "version" is three numbers, like 1.2.3`);
  if (!authorOf(entry)) errors.push(`${name}: no author.name`);
  if (!text(entry.license)) errors.push(`${name}: no license`);
  if (!CATEGORIES.includes(entry.category)) errors.push(`${name}: "category" is one of ${CATEGORIES.join(', ')}`);
  const source = entry.source;
  if (typeof source === 'string') {
    if (source !== `./plugins/${name}`) errors.push(`${name}: a plugin kept here has "source": "./plugins/${name}"`);
  } else if (source && typeof source === 'object') {
    const where = `${name}: source`;
    if (!['github', 'url', 'git-subdir'].includes(source.source)) errors.push(`${where} is of an unknown kind "${source.source}"`);
    else {
      if (source.source === 'github' && !REPO.test(text(source.repo))) errors.push(`${where} needs "repo": "owner/name"`);
      if (source.source !== 'github' && !/^https:\/\/\S+$/.test(text(source.url))) errors.push(`${where} needs an https "url"`);
      if (source.source === 'git-subdir' && !cleanFolder(source.path)) errors.push(`${where} needs a "path" inside the repository`);
      if (!SHA.test(text(source.sha))) errors.push(`${where} needs "sha": the full 40-character commit that was read`);
    }
    if (RESERVED.test(name)) errors.push(`${name}: names starting with cancode, claude or anthropic are kept for the marketplace's own plugins`);
  } else {
    errors.push(`${name}: no source`);
  }
  return errors;
}

// A new entry against the list as it stands. Returns { errors, replaces }: the index of the entry
// it updates, or -1 for a plugin that is new to the list.
export function checkAgainst(plugins, entry) {
  const errors = [];
  const place = placeOf(entry);
  const index = plugins.findIndex((listed) => listed.name === entry.name);
  const same = plugins.find((listed) => listed.name !== entry.name && place && placeOf(listed) === place);
  if (same) errors.push(`this plugin is already listed as "${same.name}"; a new name for it is for a maintainer to give`);
  if (index < 0) return { errors, replaces: -1 };
  const listed = plugins[index];
  if (placeOf(listed) !== place) return { errors: [...errors, `the name "${entry.name}" is taken by another plugin in the marketplace`], replaces: -1 };
  if (listed.source.sha === entry.source.sha) errors.push(`${entry.name} is already listed at this commit`);
  else if (!newer(entry.version, listed.version)) errors.push(`an update needs a later version than the listed ${listed.version} (plugin.json says ${entry.version})`);
  return { errors, replaces: index };
}

// ---------------------------------------------------------------- reading a plugin from GitHub

// Bytes off a stream, a piece at a time, so that what is skipped is never held.
class Bytes {
  constructor(reader, limit) {
    Object.assign(this, { reader, limit, chunks: [], have: 0, seen: 0 });
  }
  async fill(n) {
    while (this.have < n) {
      const { done, value } = await this.reader.read();
      if (done) return false;
      if (!value?.length) continue;
      this.seen += value.length;
      if (this.seen > this.limit) throw new Error(`The repository is too large to check here (over ${Math.round(this.limit / 1e6)} MB unpacked).`);
      this.chunks.push(value);
      this.have += value.length;
    }
    return true;
  }
  drop(n) {
    while (n > 0) {
      const chunk = this.chunks[0];
      const use = Math.min(chunk.length, n);
      if (use === chunk.length) this.chunks.shift();
      else this.chunks[0] = chunk.subarray(use);
      this.have -= use;
      n -= use;
    }
  }
  async take(n) {
    if (!(await this.fill(n))) throw new Error('The archive ended early.');
    const out = new Uint8Array(n);
    let at = 0;
    for (const chunk of this.chunks) {
      if (at >= n) break;
      const use = Math.min(chunk.length, n - at);
      out.set(chunk.subarray(0, use), at);
      at += use;
    }
    this.drop(n);
    return out;
  }
  async skip(n) {
    while (n > 0) {
      if (!this.have && !(await this.fill(1))) throw new Error('The archive ended early.');
      const use = Math.min(this.have, n);
      this.drop(use);
      n -= use;
    }
  }
}

// The files of a tar stream (as git and GitHub make it) that `inside` gives a path to: a Map of
// that path -> { size, link, text }. A file over 1 MB, or one that is not text, has text null.
export async function untar(stream, inside, { maxFiles = 2000, maxUnpacked = 400e6 } = {}) {
  const bytes = new Bytes(stream.getReader(), maxUnpacked);
  const decode = (data) => new TextDecoder().decode(data);
  const files = new Map();
  let extended = {};
  let longName = '';
  while (await bytes.fill(512)) {
    const head = await bytes.take(512);
    if (head.every((byte) => byte === 0)) break;
    const field = (from, length) => decode(head.subarray(from, from + length)).replace(/\0[\s\S]*$/, '');
    const type = head[156] ? String.fromCharCode(head[156]) : '0';
    let size = parseInt(field(124, 12).trim() || '0', 8);
    if (!Number.isFinite(size)) throw new Error('The archive could not be read.');
    const padded = Math.ceil(size / 512) * 512;
    if (type === 'x' || type === 'g' || type === 'L') {
      const data = decode((await bytes.take(padded)).subarray(0, size));
      // A pax header: records of "<length> <key>=<value>\n" for the file that follows.
      if (type === 'x') extended = Object.fromEntries([...data.matchAll(/\d+ ([^=\n]+)=([^\n]*)\n/g)].map((m) => [m[1], m[2]]));
      if (type === 'L') longName = data.replace(/\0[\s\S]*$/, '');
      continue;
    }
    const name = extended.path || longName || (field(345, 155) ? `${field(345, 155)}/${field(0, 100)}` : field(0, 100));
    if (extended.size) size = Number(extended.size);
    extended = {};
    longName = '';
    const path = type === '5' ? null : inside(name);
    const body = Math.ceil(size / 512) * 512;
    if (path == null) {
      await bytes.skip(body);
      continue;
    }
    if (files.size >= maxFiles) throw new Error(`The plugin has more than ${maxFiles} files.`);
    if (type === '1' || type === '2') {
      files.set(path, { size: 0, link: true, text: null });
      await bytes.skip(body);
    } else if (size > MAX_FILE) {
      files.set(path, { size, link: false, text: null });
      await bytes.skip(body);
    } else {
      const data = (await bytes.take(body)).subarray(0, size);
      files.set(path, { size, link: false, text: data.includes(0) ? null : decode(data) });
    }
  }
  return files;
}

// Reads a plugin from GitHub: { repo, path, ref, sha } -> { repo, owner, ownerKind, defaultBranch,
// sha, onDefaultBranch, files }. With no sha, the newest commit of `ref` (or of the default
// branch) is the one read. `headers` go to api.github.com only (a token, in the marketplace's check).
export async function readPlugin({ repo, path = '', ref = '', sha = '' }, { fetch = globalThis.fetch, headers = {} } = {}) {
  // GitHub's API refuses a request that does not say who is asking, and CanCode's window does not say by itself.
  const agent = { 'user-agent': 'cancode-plugins' };
  const api = async (url, accept = 'application/vnd.github+json') => {
    const response = await fetch(`https://api.github.com${url}`, { headers: { accept, 'x-github-api-version': '2022-11-28', ...agent, ...headers } });
    const spent = response.status === 429 || (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0');
    if (spent) throw new Error('GitHub is not answering just now (too many requests from this address). Try again in a while.');
    return response;
  };
  const about = await api(`/repos/${repo}`);
  if (about.status === 404) throw new Error(`There is no public repository ${repo} on GitHub.`);
  if (!about.ok) throw new Error(`GitHub answered ${about.status} for ${repo}.`);
  const info = await about.json();
  if (info.private) throw new Error(`${repo} is private. A listed plugin is in a public repository.`);
  const full = info.full_name;
  const branch = info.default_branch;

  let commit = sha;
  if (!commit) {
    const found = await api(`/repos/${full}/commits/${encodeURIComponent(ref || branch)}`, 'application/vnd.github.sha');
    if (!found.ok) throw new Error(`${full} has no branch or commit "${ref || branch}".`);
    commit = (await found.text()).trim();
  }
  if (!SHA.test(commit)) throw new Error(`"${short(commit, 50)}" is not a full 40-character commit.`);
  // A commit of a fork can be asked for through the repository it was forked from: only one that
  // the default branch holds is the repository's own.
  let onDefaultBranch = !sha && (!ref || ref === branch);
  if (!onDefaultBranch) {
    const compared = await api(`/repos/${full}/compare/${encodeURIComponent(branch)}...${commit}`);
    if (compared.status === 404) throw new Error(`${full} has no commit ${commit.slice(0, 12)}.`);
    onDefaultBranch = compared.ok && ['identical', 'behind'].includes((await compared.json()).status);
  }

  const archive = await fetch(`https://codeload.github.com/${full}/tar.gz/${commit}`, { headers: agent });
  if (!archive.ok) throw new Error(`GitHub answered ${archive.status} for the files of ${full} at ${commit.slice(0, 12)}.`);
  if (typeof DecompressionStream === 'undefined') throw new Error('This system is too old to unpack a plugin here. Use the form on the marketplace\'s page instead.');
  const packed = archive.body || new Response(await archive.arrayBuffer()).body;
  const prefix = path ? `${path}/` : '';
  const files = await untar(packed.pipeThrough(new DecompressionStream('gzip')), (name) => {
    const rest = name.slice(name.indexOf('/') + 1); // without the archive's own top folder
    return rest.startsWith(prefix) && rest.length > prefix.length && !rest.endsWith('/') ? rest.slice(prefix.length) : null;
  });
  if (!files.size) throw new Error(path ? `${full} has no folder ${path} at that commit.` : `${full} is empty at that commit.`);
  return { repo: full, owner: info.owner?.login || full.split('/')[0], ownerKind: info.owner?.type || 'User', defaultBranch: branch, sha: commit, onDefaultBranch, files };
}

// Everything that is checked before a plugin is put forward: reads it, and holds it against the
// rules and the list. Returns { plugin, manifest, entry, errors, notes, holds, replaces, listed }:
// `listed` is the entry this one would update, or null for a plugin that is new to the list.
export async function checkSubmission({ repo, path = '', ref = '', sha = '', category = '' }, plugins, options) {
  const plugin = await readPlugin({ repo, path, ref, sha }, options);
  const { manifest, errors, notes, holds } = checkPlugin(plugin.files);
  if (!plugin.onDefaultBranch) errors.push(`the commit ${plugin.sha.slice(0, 12)} is not on ${plugin.repo}'s default branch (${plugin.defaultBranch})`);
  let entry = null;
  let replaces = -1;
  if (NAME.test(text(manifest.name))) {
    entry = entryFor({ repo: plugin.repo, path, sha: plugin.sha }, manifest, category);
    if (RESERVED.test(entry.name)) errors.push('names starting with cancode, claude or anthropic are kept for the marketplace\'s own plugins');
    const against = checkAgainst(plugins, entry);
    errors.push(...against.errors);
    replaces = against.replaces;
  }
  return { plugin, manifest, entry, errors, notes, holds, replaces, listed: replaces >= 0 ? plugins[replaces] : null };
}
