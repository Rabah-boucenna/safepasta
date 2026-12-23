// Where the commands remember placeholders between `cloak` and `restore`.
// The file is encrypted (AES-256-GCM, see keystore.js) and expires.
// The tray app does not use it: it keeps everything in memory.

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Vault } from './engine.js';
import { getKey, makeKey, removeKeys } from './keystore.js';

export const HOME = process.env.SAFEPASTA_HOME || join(homedir(), '.safepasta');
const FILE = join(HOME, 'vault.json');
const TTL = 24 * 60 * 60 * 1000;

// The date and the key's place are not secret, but nobody may change them.
const sealed = (d) => Buffer.from(`safepasta:${d.v}:${d.key}:${d.savedAt}`);

export function loadVault(now = Date.now()) {
  let data;
  try {
    data = JSON.parse(readFileSync(FILE, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return new Vault();
    throw new Error(`Cannot read ${FILE}: ${e.message}. Run "safepasta forget" to start over.`);
  }
  if (!(now - data.savedAt <= TTL)) {
    forgetVault();
    return new Vault();
  }
  if (data.entries) { // written before 0.3.0, when this file was not encrypted
    const vault = new Vault(data.entries);
    saveVault(vault);
    return vault;
  }
  try {
    const key = getKey(HOME, data.key);
    const d = createDecipheriv('aes-256-gcm', key, Buffer.from(data.iv, 'base64'), { authTagLength: 16 });
    d.setAAD(sealed(data)).setAuthTag(Buffer.from(data.tag, 'base64'));
    return new Vault(JSON.parse(Buffer.concat([d.update(data.data, 'base64'), d.final()]).toString('utf8')));
  } catch {
    throw new Error('Cannot unlock the remembered values. Run "safepasta forget" to start over.');
  }
}

export function saveVault(vault) {
  if (!vault.size) return;
  mkdirSync(HOME, { recursive: true, mode: 0o700 });
  const { kind, key } = makeKey(HOME);
  const iv = randomBytes(12);
  const out = { v: 2, key: kind, savedAt: Date.now() };
  const c = createCipheriv('aes-256-gcm', key, iv, { authTagLength: 16 }).setAAD(sealed(out));
  const data = Buffer.concat([c.update(JSON.stringify(vault), 'utf8'), c.final()]);
  Object.assign(out, { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') });
  const tmp = `${FILE}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(out), { mode: 0o600 });
  renameSync(tmp, FILE);
}

/** Deletes the values and the key, so old copies of the file are useless too. */
export function forgetVault() {
  rmSync(FILE, { force: true });
  removeKeys(HOME);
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
