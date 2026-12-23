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
