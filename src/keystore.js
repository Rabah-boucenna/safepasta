// Keeps the key that locks the remembered values. The key lives in the
// system's own protected storage, never next to the values in readable form:
//   Windows  encrypted for this Windows account (DPAPI)
//   macOS    login Keychain
//   Linux    the desktop keyring, through secret-tool
// Without any of those (a server, a container) it is a file only this user can
// read, and `kind` says so.

import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const call = (cmd, args, input) => {
  const r = spawnSync(cmd, args, { input, encoding: 'utf8', windowsHide: true, timeout: 15000 });
  return r.status === 0 ? r.stdout.trim() : null;
};
const read = (file) => {
  try {
    return readFileSync(file, 'utf8').trim();
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
};
// Fails when the file exists, so two runs at once cannot replace each other's key.
const writeNew = (file, text) => {
  try {
    writeFileSync(file, text, { mode: 0o600, flag: 'wx' });
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
};
const account = (home) => createHash('sha256').update(resolve(home)).digest('hex').slice(0, 16);

const dpapi = (op, text) => call('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
  `Add-Type -A System.Security; [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::${op}([Convert]::FromBase64String([Console]::In.ReadToEnd()), $null, 'CurrentUser'))`], text);

const stores = {
  dpapi: {
    get: (home) => {
      const locked = read(join(home, 'key.dpapi'));
      return locked && dpapi('Unprotect', locked);
    },
    set: (home, key) => {
      const locked = dpapi('Protect', key);
      if (locked) writeNew(join(home, 'key.dpapi'), locked);
    },
    remove: (home) => rmSync(join(home, 'key.dpapi'), { force: true }),
  },
  keychain: {
    get: (home) => call('security', ['find-generic-password', '-s', 'safepasta', '-a', account(home), '-w']),
    // Through stdin: command-line arguments are visible to other programs.
    set: (home, key) => call('security', ['-i'], `add-generic-password -s safepasta -a ${account(home)} -w ${key}\n`),
    remove: (home) => call('security', ['delete-generic-password', '-s', 'safepasta', '-a', account(home)]),
  },
  keyring: {
    get: (home) => call('secret-tool', ['lookup', 'app', 'safepasta', 'home', account(home)]),
    set: (home, key) => call('secret-tool', ['store', '--label=SafePasta', 'app', 'safepasta', 'home', account(home)], key),
    remove: (home) => call('secret-tool', ['clear', 'app', 'safepasta', 'home', account(home)]),
  },
  file: {
    get: (home) => read(join(home, 'key')),
    set: (home, key) => writeNew(join(home, 'key'), key),
    remove: (home) => rmSync(join(home, 'key'), { force: true }),
  },
};
const preferred = { win32: 'dpapi', darwin: 'keychain', linux: 'keyring' }[process.platform];

const usable = (text) => {
  const key = Buffer.from(text || '', 'base64');
  return key.length === 32 ? key : null;
};

export const getKey = (home, kind) => usable(stores[kind]?.get(home));

/** An existing key, or a new one in the best place this system offers. */
export function makeKey(home) {
  mkdirSync(home, { recursive: true, mode: 0o700 });
  for (const kind of [preferred, 'file']) {
    if (!kind) continue;
    if (!getKey(home, kind)) stores[kind].set(home, randomBytes(32).toString('base64'));
    const key = getKey(home, kind); // read back: proves it was really stored
    if (key) return { kind, key };
  }
  throw new Error(`Cannot store a key in ${home}.`);
}

export function removeKeys(home) {
  for (const kind of new Set([preferred, 'file'])) stores[kind]?.remove(home);
}
