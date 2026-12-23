import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/safepasta.js', import.meta.url));
const home = mkdtempSync(join(tmpdir(), 'safepasta-test-'));
const run = (args, input = '') => spawnSync(process.execPath, [BIN, ...args], { input, encoding: 'utf8', env: { ...process.env, SAFEPASTA_HOME: home } });
test.after(() => run(['forget']));
test.after(() => rmSync(home, { recursive: true, force: true }));

test('cloak, then restore in a separate run', () => {
  const text = 'mail سارة sara@acme.io 🍝\r\npassword: hunter2\n';
  const safe = run(['cloak'], text);
  assert.equal(safe.stdout, 'mail سارة [EMAIL_1] 🍝\r\npassword: [PASSWORD_1]\n');
  assert.ok(!safe.stderr.includes('hunter2'));
  assert.equal(run(['restore'], safe.stdout).stdout, text);
});

test('wraps a command-line AI in one pipe', () => {
  const quote = (p) => `"${p}"`;
  const safepasta = `${quote(process.execPath)} ${quote(BIN)}`;
  // Stands in for the AI: repeats what it was sent, so the test sees what an AI would see.
  // It answers late, as a real one does.
  const ai = join(home, 'ai.mjs');
  const seen = join(home, 'seen.txt');
  writeFileSync(ai, `import { writeFileSync } from 'node:fs'; let t = ''; for await (const c of process.stdin.setEncoding('utf8')) t += c; await new Promise((r) => setTimeout(r, 300)); writeFileSync(process.argv[2], t); process.stdout.write('Answer: ' + t);`);
  const r = spawnSync(`${safepasta} cloak | ${quote(process.execPath)} ${quote(ai)} ${quote(seen)} | ${safepasta} restore`, {
    shell: true, input: 'login sara@pipe.io password: hunter2', encoding: 'utf8', env: { ...process.env, SAFEPASTA_HOME: home },
  });
  assert.equal(r.stdout, 'Answer: login sara@pipe.io password: hunter2');
  assert.ok(!/hunter2|sara/.test(readFileSync(seen, 'utf8')));
});

test('remembered values expire after a day and can be forgotten', () => {
  const file = join(home, 'vault.json');
  run(['cloak'], 'a@b.co');
  const data = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, JSON.stringify({ ...data, savedAt: Date.now() - 25 * 3600e3 }));
  assert.equal(run(['restore'], '[EMAIL_1]').stdout, '[EMAIL_1]');
  assert.ok(!existsSync(file));
  run(['cloak'], 'a@b.co');
  run(['forget']);
  assert.ok(!existsSync(file));
});

test('remembered values are encrypted, and tampering is noticed', () => {
  const file = join(home, 'vault.json');
  run(['cloak'], 'zoe@secret.io password: hunter2');
  const raw = readFileSync(file, 'utf8');
  const data = JSON.parse(raw);
  assert.ok(!/zoe|hunter2/.test(raw + Buffer.from(data.data, 'base64')));
  console.log(`key kept in: ${data.key}`);
  if (process.platform === 'win32') assert.equal(data.key, 'dpapi');
  // Pretending the file is newer than it is must not work.
  writeFileSync(file, JSON.stringify({ ...data, savedAt: data.savedAt + 1 }));
  const r = run(['restore'], '[EMAIL_1]');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Cannot unlock/);
  // Once forgotten, even a copy of the old file is useless.
  run(['forget']);
  writeFileSync(file, raw);
  assert.equal(run(['restore'], '[EMAIL_1]').status, 2);
  run(['forget']);
});

test('a file from an older version is read once and then encrypted', () => {
  const file = join(home, 'vault.json');
  writeFileSync(file, JSON.stringify({ savedAt: Date.now(), entries: [['EMAIL_1', 'old@file.io']] }));
  assert.equal(run(['restore'], '[EMAIL_1]').stdout, 'old@file.io');
  assert.ok(!readFileSync(file, 'utf8').includes('old@file.io'));
  assert.equal(run(['restore'], '[EMAIL_1]').stdout, 'old@file.io');
  run(['forget']);
});

test('UTF-16 files, as Windows PowerShell saves them, are hidden too', () => {
  const text = 'DB_PASSWORD=hunter2\r\nسارة sara@acme.io\r\n';
  const file = join(home, 'utf16.env');
  const little = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]);
  const big = Buffer.from(little).swap16();
  for (const bytes of [little, big]) {
    writeFileSync(file, bytes);
    const r = run(['cloak', file]);
    assert.equal(r.stdout, 'DB_PASSWORD=[PASSWORD_1]\r\nسارة [EMAIL_1]\r\n');
    assert.equal(run(['restore'], r.stdout).stdout, text);
    assert.equal(run(['check', file]).status, 1);
  }
  // Without the marker nobody can be sure, so it stops and shows nothing.
  writeFileSync(file, Buffer.from(text, 'utf16le'));
  for (const command of ['cloak', 'check']) {
    const r = run([command, file]);
    assert.equal(r.status, 2);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /not plain text/);
  }
  run(['forget']);
});

test('--out writes a file and keeps values off the screen', () => {
  const real = join(home, 'real.yml');
  const safe = join(home, 'safe.yml');
  writeFileSync(real, 'password: hunter2\n');
  const a = run(['cloak', real, '--out', safe]);
  assert.equal(a.stdout, '');
  assert.equal(readFileSync(safe, 'utf8'), 'password: [PASSWORD_1]\n');
  writeFileSync(safe, 'password: [PASSWORD_1]\nold: [PASSWORD_7]\n');
  const b = run(['restore', safe, '-o', real]);
  assert.equal(readFileSync(real, 'utf8'), 'password: hunter2\nold: [PASSWORD_7]\n');
  assert.equal(b.stdout, '');
  assert.ok(!b.stderr.includes('hunter2'));
  assert.match(b.stderr, /Restored 1 value\..*\n.*\[PASSWORD_7\]/);
  // Hiding a file onto itself would destroy the only copy of the values.
  const c = run(['cloak', real, '--out', real]);
  assert.equal(c.status, 2);
  assert.match(readFileSync(real, 'utf8'), /hunter2/);
  assert.equal(run(['check', real, '--out', safe]).status, 2);
  run(['forget']);
});

test('version matches the package', () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(run(['--version']).stdout.trim(), version);
});

test('check reports lines and types, never values', () => {
  const r = run(['check'], 'ok\npassword: hunter2');
  assert.equal(r.status, 1);
  assert.equal(r.stdout, 'stdin:2: PASSWORD\n');
  assert.equal(run(['check'], 'all good').status, 0);
});

test('own words from the option and the config file', () => {
  assert.equal(run(['cloak', '-w', 'Acme'], 'Acme').stdout, '[PRIVATE_1]');
  writeFileSync(join(home, 'config.json'), '\uFEFF{"words":["Globex"]}');
  assert.equal(run(['cloak'], 'Globex').stdout, '[PRIVATE_2]');
});

test('a broken config stops the program instead of leaking', () => {
  writeFileSync(join(home, 'config.json'), '{oops');
  const r = run(['cloak'], 'Globex');
  assert.equal(r.status, 2);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /not valid JSON/);
});

test('unknown commands fail', () => assert.equal(run(['nope']).status, 2));
