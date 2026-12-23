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
test.after(() => rmSync(home, { recursive: true, force: true }));

test('cloak, then restore in a separate run', () => {
  const text = 'mail سارة sara@acme.io 🍝\r\npassword: hunter2\n';
  const safe = run(['cloak'], text);
  assert.equal(safe.stdout, 'mail سارة [EMAIL_1] 🍝\r\npassword: [PASSWORD_1]\n');
  assert.ok(!safe.stderr.includes('hunter2'));
  assert.equal(run(['restore'], safe.stdout).stdout, text);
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
