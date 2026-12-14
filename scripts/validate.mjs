#!/usr/bin/env node
// Checks the marketplace and the plugins kept in it: node scripts/validate.mjs [folder]
// Errors fail the check. Notes name what a person has to read before a plugin is listed.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const errors = [];
const notes = [];

const CATEGORIES = ['development', 'productivity', 'writing', 'data', 'design', 'research', 'automation', 'other'];
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const RESERVED = /^(cancode|claude|anthropic)(-|$)/;
const VERSION = /^\d+\.\d+\.\d+$/;
const SHA = /^[0-9a-f]{40}$/;
// The shell parts of a command or a skill: !`…` inline, and ```! blocks.
const SHELL_PARTS = /!`[^`\n]+`|```!\n/;
const SECRETS = [/\bsk-[A-Za-z0-9_-]{20,}/, /\bgh[pousr]_[A-Za-z0-9]{30,}/, /\bgithub_pat_[A-Za-z0-9_]{30,}/, /\bAKIA[0-9A-Z]{16}\b/, /\bxox[abprs]-[A-Za-z0-9-]{10,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/];

const json = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    errors.push(`${path.relative(root, file)}: ${existsSync(file) ? `not valid JSON (${error.message})` : 'missing'}`);
    return null;
  }
};
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const isDir = (p) => existsSync(p) && statSync(p).isDirectory();

// The `key: value` header of a SKILL.md or a command.
function header(file) {
  const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/.exec(readFileSync(file, 'utf8'));
  const data = {};
  for (const line of match ? match[1].split(/\r?\n/) : []) {
    const pair = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (pair) data[pair[1]] = pair[2].trim().replace(/^(["'])([\s\S]*)\1$/, '$2');
  }
  return data;
}

function files(dir, out = []) {
  if (!isDir(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) files(full, out);
    else out.push(full);
  }
  return out;
}

// A plugin whose files are in this repository.
function checkFolder(entry, dir) {
  const at = path.relative(root, dir);
  const manifest = json(path.join(dir, '.claude-plugin', 'plugin.json'));
  if (!manifest) return;
  if (manifest.name !== entry.name) errors.push(`${at}: plugin.json is named "${manifest.name}", the marketplace says "${entry.name}"`);
  if (manifest.version !== entry.version) errors.push(`${at}: plugin.json is version ${manifest.version}, the marketplace says ${entry.version}`);
  for (const key of ['description', 'license']) if (!text(manifest[key])) errors.push(`${at}: plugin.json has no ${key}`);
  if (!text(manifest.author?.name)) errors.push(`${at}: plugin.json has no author.name`);
  if (!existsSync(path.join(dir, 'README.md'))) errors.push(`${at}: no README.md`);

  const skillsDir = path.join(dir, 'skills');
  const skills = isDir(skillsDir) ? readdirSync(skillsDir).filter((name) => isDir(path.join(skillsDir, name))) : [];
  for (const name of skills) {
    const file = path.join(skillsDir, name, 'SKILL.md');
    if (!existsSync(file)) {
      errors.push(`${at}/skills/${name}: no SKILL.md`);
      continue;
    }
    const data = header(file);
    for (const key of ['name', 'description']) if (!data[key]) errors.push(`${path.relative(root, file)}: no ${key} in its header`);
    // Claude Code runs a skill's shell parts when it loads the skill.
    if (SHELL_PARTS.test(readFileSync(file, 'utf8'))) notes.push(`${path.relative(root, file)}: runs shell commands`);
  }
  const commands = files(path.join(dir, 'commands')).filter((file) => file.endsWith('.md'));
  for (const file of commands) {
    if (!header(file).description) errors.push(`${path.relative(root, file)}: no description in its header`);
    if (SHELL_PARTS.test(readFileSync(file, 'utf8'))) notes.push(`${path.relative(root, file)}: runs shell commands`);
  }
  const hooks = existsSync(path.join(dir, 'hooks', 'hooks.json')) || manifest.hooks;
  const servers = existsSync(path.join(dir, '.mcp.json')) || manifest.mcpServers;
  if (hooks) notes.push(`${at}: has hooks`);
  if (servers) notes.push(`${at}: brings MCP servers`);
  if (!skills.length && !commands.length && !hooks && !servers) errors.push(`${at}: holds no skill, command, hook or MCP server`);

  for (const file of files(dir)) {
    if (statSync(file).size > 1_000_000) {
      errors.push(`${path.relative(root, file)}: larger than 1 MB`);
      continue;
    }
    const body = readFileSync(file, 'utf8');
    if (SECRETS.some((pattern) => pattern.test(body))) errors.push(`${path.relative(root, file)}: holds what looks like a key or token`);
  }
}

// A plugin kept in its author's repository: listed at one commit.
function checkSource(entry, source) {
  const where = `${entry.name}: source`;
  if (!['github', 'url', 'git-subdir'].includes(source.source)) return void errors.push(`${where} is of an unknown kind "${source.source}"`);
  if (source.source === 'github' && !/^[\w.-]+\/[\w.-]+$/.test(text(source.repo))) errors.push(`${where} needs "repo": "owner/name"`);
  if (source.source !== 'github' && !/^https:\/\/\S+$/.test(text(source.url))) errors.push(`${where} needs an https "url"`);
  if (source.source === 'git-subdir' && (!text(source.path) || /(^|\/)\.\.(\/|$)|^\//.test(source.path))) errors.push(`${where} needs a "path" inside the repository`);
  if (!SHA.test(text(source.sha))) errors.push(`${where} needs "sha": the full 40-character commit that was read`);
  if (RESERVED.test(entry.name)) errors.push(`${entry.name}: names starting with cancode, claude or anthropic are kept for the marketplace's own plugins`);
  notes.push(`${entry.name}: files are in ${source.repo || source.url}; read them at ${text(source.sha).slice(0, 12) || 'the listed commit'}`);
}

const market = json(path.join(root, '.claude-plugin', 'marketplace.json'));
if (market) {
  if (market.name !== 'cancode') errors.push('marketplace.json: "name" must stay "cancode"');
  if (!text(market.owner?.name)) errors.push('marketplace.json: no owner.name');
  if (!Array.isArray(market.plugins) || !market.plugins.length) errors.push('marketplace.json: no plugins');
  const seen = new Set();
  for (const entry of Array.isArray(market.plugins) ? market.plugins : []) {
    const name = text(entry?.name);
    if (!NAME.test(name) || name.length > 50) {
      errors.push(`"${name}": a name is lowercase letters, digits and hyphens, 50 at most`);
      continue;
    }
    if (seen.has(name)) errors.push(`${name}: listed twice`);
    seen.add(name);
    const length = text(entry.description).length;
    if (length < 20 || length > 200) errors.push(`${name}: the description is one sentence of 20 to 200 characters (it has ${length})`);
    if (!VERSION.test(text(entry.version))) errors.push(`${name}: "version" is three numbers, like 1.2.3`);
    if (!text(entry.author?.name)) errors.push(`${name}: no author.name`);
    if (!text(entry.license)) errors.push(`${name}: no license`);
    if (!CATEGORIES.includes(entry.category)) errors.push(`${name}: "category" is one of ${CATEGORIES.join(', ')}`);
    if (typeof entry.source === 'string') {
      if (entry.source !== `./plugins/${name}`) errors.push(`${name}: a plugin kept here has "source": "./plugins/${name}"`);
      else checkFolder(entry, path.join(root, 'plugins', name));
    } else if (entry.source && typeof entry.source === 'object') {
      checkSource(entry, entry.source);
    } else {
      errors.push(`${name}: no source`);
    }
  }
  // A folder under plugins/ that nothing lists is a mistake waiting to be installed by hand.
  const pluginsDir = path.join(root, 'plugins');
  for (const name of isDir(pluginsDir) ? readdirSync(pluginsDir) : []) {
    if (isDir(path.join(pluginsDir, name)) && !seen.has(name)) errors.push(`plugins/${name}: not listed in marketplace.json`);
  }
  console.log(`${seen.size} plugin${seen.size === 1 ? '' : 's'} listed`);
}

for (const note of notes) console.log(`to read  ${note}`);
for (const error of errors) console.error(`error    ${error}`);
console.log(errors.length ? `\n${errors.length} problem${errors.length === 1 ? '' : 's'}` : '\nAll checks passed');
process.exit(errors.length ? 1 : 0);
