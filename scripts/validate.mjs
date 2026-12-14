#!/usr/bin/env node
// Checks the marketplace and the plugins kept in it: node scripts/validate.mjs [folder]
// Errors fail the check. Notes name what a person has to read before a plugin is listed.
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkEntry, checkPlugin } from './rules.mjs';

const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const errors = [];
const notes = [];
const isDir = (p) => existsSync(p) && lstatSync(p).isDirectory();

// A folder's files as the rules read them: path -> { size, link, text }.
function filesOf(dir, base = dir, out = new Map()) {
  for (const name of readdirSync(dir).sort()) {
    if (name === '.DS_Store') continue;
    const full = path.join(dir, name);
    const stat = lstatSync(full);
    const key = path.relative(base, full).split(path.sep).join('/');
    if (stat.isSymbolicLink()) out.set(key, { size: 0, link: true, text: null });
    else if (stat.isDirectory()) filesOf(full, base, out);
    else {
      const data = stat.size > 1_000_000 ? null : readFileSync(full);
      out.set(key, { size: stat.size, link: false, text: data && !data.includes(0) ? data.toString('utf8') : null });
    }
  }
  return out;
}

// A plugin whose files are in this repository; `entry` is its line in the list, if it has one.
function checkFolder(dir, entry) {
  const at = path.relative(root, dir);
  const result = checkPlugin(filesOf(dir));
  errors.push(...result.errors.map((error) => `${at}: ${error}`));
  notes.push(...result.notes.map((note) => `${at}: ${note}`));
  if (!entry) return;
  if (result.manifest.name !== entry.name) errors.push(`${at}: plugin.json is named "${result.manifest.name}", the marketplace says "${entry.name}"`);
  if (result.manifest.version !== entry.version) errors.push(`${at}: plugin.json is version ${result.manifest.version}, the marketplace says ${entry.version}`);
}

let market = null;
const file = path.join(root, '.claude-plugin', 'marketplace.json');
try {
  market = JSON.parse(readFileSync(file, 'utf8'));
} catch (error) {
  errors.push(`.claude-plugin/marketplace.json: ${existsSync(file) ? `not valid JSON (${error.message})` : 'missing'}`);
}

if (market) {
  if (market.name !== 'cancode') errors.push('marketplace.json: "name" must stay "cancode"');
  if (typeof market.owner?.name !== 'string' || !market.owner.name.trim()) errors.push('marketplace.json: no owner.name');
  if (!Array.isArray(market.plugins) || !market.plugins.length) errors.push('marketplace.json: no plugins');
  const seen = new Set();
  for (const entry of Array.isArray(market.plugins) ? market.plugins : []) {
    const found = checkEntry(entry);
    errors.push(...found);
    const name = typeof entry?.name === 'string' ? entry.name : '';
    if (seen.has(name)) errors.push(`${name}: listed twice`);
    seen.add(name);
    if (entry?.source === `./plugins/${name}`) {
      if (isDir(path.join(root, 'plugins', name))) checkFolder(path.join(root, 'plugins', name), entry);
      else errors.push(`plugins/${name}: missing`);
    } else if (entry?.source && typeof entry.source === 'object' && !found.length) {
      notes.push(`${name}: its files are in ${entry.source.repo || entry.source.url}, listed at ${String(entry.source.sha).slice(0, 12)}`);
    }
  }
  // A folder under plugins/ that nothing lists is a mistake waiting to be installed by hand.
  const pluginsDir = path.join(root, 'plugins');
  for (const name of isDir(pluginsDir) ? readdirSync(pluginsDir) : []) {
    if (isDir(path.join(pluginsDir, name)) && !seen.has(name)) errors.push(`plugins/${name}: not listed in marketplace.json`);
  }
  // The examples are plugins too, and keep the rules they show.
  const examples = path.join(root, 'examples');
  for (const name of isDir(examples) ? readdirSync(examples) : []) {
    if (isDir(path.join(examples, name))) checkFolder(path.join(examples, name));
  }
  // The list is kept in the form the submission check writes it in, so its changes stay small.
  if (readFileSync(file, 'utf8') !== `${JSON.stringify(market, null, 2)}\n`) errors.push('marketplace.json: not in the standard form (two-space JSON, as JSON.stringify writes it)');
  console.log(`${seen.size} plugin${seen.size === 1 ? '' : 's'} listed`);
}

for (const note of notes) console.log(`to read  ${note}`);
for (const error of errors) console.error(`error    ${error}`);
console.log(errors.length ? `\n${errors.length} problem${errors.length === 1 ? '' : 's'}` : '\nAll checks passed');
process.exit(errors.length ? 1 : 0);
