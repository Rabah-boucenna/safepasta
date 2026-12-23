// Where the CLI remembers placeholders between `cloak` and `restore`.
// The file holds real values, so it is private to the user and expires.
// The tray app does not use it: it keeps everything in memory.

import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { Vault } from './engine.js';

export const HOME = process.env.SAFEPASTA_HOME || join(homedir(), '.safepasta');
const FILE = join(HOME, 'vault.json');
const TTL = 24 * 60 * 60 * 1000;

export function loadVault(now = Date.now()) {
  let data;
  try {
    data = JSON.parse(readFileSync(FILE, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return new Vault();
    throw new Error(`Cannot read ${FILE}: ${e.message}. Run "safepasta forget" to start over.`);
  }
  if (now - data.savedAt > TTL) {
    forgetVault();
    return new Vault();
  }
  return new Vault(data.entries);
}

export function saveVault(vault) {
  if (!vault.size) return;
  mkdirSync(dirname(FILE), { recursive: true, mode: 0o700 });
  const tmp = `${FILE}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify({ savedAt: Date.now(), entries: vault }), { mode: 0o600 });
  renameSync(tmp, FILE);
}

export function forgetVault() {
  rmSync(FILE, { force: true });
}

export function loadConfig() {
  const file = join(HOME, 'config.json');
  let raw;
  try {
    raw = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  } catch (e) {
    if (e.code === 'ENOENT') return {};
    throw e;
  }
  try {
    return JSON.parse(raw);
  } catch (e) {
    // Never carry on without the user's own words: that would leak them.
    throw new Error(`${file} is not valid JSON: ${e.message}`);
  }
}
