// Runs desktop/host.ps1 and answers its questions. Placeholders live in memory
// only and disappear when the app quits.

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { getAsset, isSea } from 'node:sea';
import { fileURLToPath } from 'node:url';
import { Vault, cloak, restore, summarize, toBars, toRows, wordsToCover } from './engine.js';

// SafePasta.exe carries the helper inside itself; unpack it for this run only.
function helper() {
  if (!isSea()) return fileURLToPath(new URL('../desktop/host.ps1', import.meta.url));
  const folder = mkdtempSync(join(tmpdir(), 'safepasta-'));
  process.once('exit', () => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, 'host.ps1');
  writeFileSync(file, getAsset('host.ps1', 'utf8'));
  return file;
}
const enc = (s) => Buffer.from(s, 'utf8').toString('base64');
const dec = (s) => Buffer.from(s, 'base64').toString('utf8');

/** One request line in, one reply line out. Exported for the tests. */
export function answer(line, state, options) {
  const [op, payload = '', extra = ''] = line.split('\t');
  if (op === 'cloak') {
    const r = cloak(dec(payload), state.vault, options);
    return r.findings.length
      ? `ok\t${enc(r.text)}\t${enc(summarize(r.findings).split(', ').join('\n'))}`
      : 'none';
  }
  if (op === 'restore') {
    const r = restore(dec(payload), state.vault);
    return r.count
      ? `ok\t${enc(r.text)}\t${enc(`${r.count} value${r.count > 1 ? 's' : ''} restored in the text you copied.`)}`
      : 'none';
  }
  if (op === 'cover') {
    // The picture is read several times at different sizes; "pass" keeps them apart.
    const passes = new Map();
    for (const item of payload.split(';').filter(Boolean)) {
      const [pass, n, x, y, w, h, text] = item.split(',');
      if (!passes.has(pass)) passes.set(pass, []);
      (passes.get(pass)[+n] ??= { words: [] }).words.push({ x: +x, y: +y, w: +w, h: +h, text: dec(text) });
    }
    // Text the recogniser could not read is hidden, because nobody checked it.
    const unread = extra.split(';').filter(Boolean).map((b) => {
      const [x, y, w, h] = b.split(',').map(Number);
      return { words: [{ x, y, w, h, text: '\u25a0', unread: true }] };
    });
    if (!passes.size) passes.set('', []);
    const bars = toBars([...passes.values()].flatMap((lines) => wordsToCover(toRows([...lines.filter(Boolean), ...unread]), options)));
    return `ok\t${bars.map((b) => [b.x, b.y, b.w, b.h].join(',')).join(';')}`;
  }
  if (op === 'forget') {
    state.vault = new Vault();
    return 'ok';
  }
  return null;
}

function host(args, options, onLine) {
  if (process.platform !== 'win32') {
    throw new Error('This command is Windows-only for now. On macOS and Linux, bind a shortcut to "safepasta" and "safepasta back".');
  }
  const state = { vault: new Vault() };
  const child = spawn('powershell.exe', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', helper(), ...args], { windowsHide: true });
  let errors = '';
  child.stderr.setEncoding('utf8').on('data', (d) => {
    errors += d;
    if (args.includes('tray')) process.stderr.write(d); // a failed key press, for whoever runs it in a terminal
  });
  child.stdin.on('error', () => {}); // the exit handler reports it
  createInterface({ input: child.stdout }).on('line', (line) => {
    const reply = answer(line, state, options);
    if (reply !== null) child.stdin.write(`${reply}\n`);
    else onLine(line.split('\t'));
  });
  process.once('exit', () => child.kill());
  return new Promise((ok, fail) => {
    child.once('error', fail);
    child.once('close', (code) => (code ? fail(new Error(errors.trim() || `The Windows helper stopped (${code}).`)) : ok()));
  });
}

export function startTray(options = {}) {
  const keys = { cloak: 'M', restore: 'U', ...options.hotkeys };
  for (const k of Object.values(keys)) if (!/^[A-Za-z0-9]$/.test(k)) throw new Error(`Hotkeys must be one letter or digit, got: ${k}`);
  process.once('SIGINT', () => process.exit(0));
  return host(['-Mode', 'tray', '-ParentId', String(process.pid), '-CloakKey', keys.cloak.toUpperCase(), '-RestoreKey', keys.restore.toUpperCase()], options, ([op, hide, back]) => {
    if (op !== 'ready') return;
    const name = (k) => (k ? `Ctrl+Alt+${k}` : 'The tray icon menu');
    console.log(`SafePasta is running. ${name(hide)} hides, ${name(back)} restores. Ctrl+C quits.`);
  });
}

export async function cloakImageFile(input, output, options = {}) {
  let count = 0;
  await host(['-Mode', 'image', '-In', resolve(input), '-Out', resolve(output)], options, ([op, n]) => { if (op === 'done') count = +n; });
  return count;
}
