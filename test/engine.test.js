import test from 'node:test';
import assert from 'node:assert/strict';
import { cloak, restore, detect, Vault, wordsToCover, toRows, toBars, summarize } from '../src/engine.js';

const types = (t, o) => detect(t, o).map((f) => f.type);

test('restoring a cloaked text gives back the exact original', () => {
  const t = 'C:\\Users\\sara\\x, sara@acme.io \\[EMAIL_1\\] $EMAIL_2 password="a]b[c" sara@acme.io';
  const r = cloak(t);
  assert.ok(!r.text.includes('sara'));
  assert.equal(restore(r.text, r.vault).text, t);
});

test('round trip holds for random mixtures', () => {
  let seed = 7;
  const rnd = (n) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  const bits = ['a@b.co', 'C:\\Users\\', 'sam', '\\', '[', ']', 'EMAIL_1', '[EMAIL_2]', '<IP_1>', ' ', '\n', 'password=', 'Zx9!kk2', '"', "'",
    '10.1.2.3', 'https://u:p4ss@h.io', '+1 415 555 0199', 'sk-ant-abcdefghij0123456789', 'é', '🍝', '$&', ':', ',', 'AKIAIOSFODNN7EXAMPLE'];
  const vault = new Vault();
  for (let i = 0; i < 5000; i++) {
    const t = Array.from({ length: 1 + rnd(12) }, () => bits[rnd(bits.length)]).join('');
    const own = cloak(t);
    assert.equal(restore(own.text, own.vault).text, t);
    for (const f of own.findings) assert.equal(t.slice(f.start, f.end), f.value);
    cloak(t, vault);
  }
});

test('the same value always gets the same placeholder', () => {
  const r = cloak('a@x.io b@x.io a@x.io');
  assert.equal(r.text, '[EMAIL_1] [EMAIL_2] [EMAIL_1]');
  assert.equal(cloak('b@x.io', r.vault).text, '[EMAIL_2]');
  assert.equal(cloak('b@x.io', new Vault(JSON.parse(JSON.stringify(r.vault)))).text, '[EMAIL_2]');
});

test('cloaking twice changes nothing', () => {
  const once = cloak('password: hunter2, DB_PASSWORD="x y z", a@b.co');
  assert.equal(cloak(once.text, once.vault).text, once.text);
});

test('restore copes with how chat models rewrite placeholders', () => {
  const { vault } = cloak('a@x.io');
  for (const s of ['[EMAIL_1]', '[email_1]', 'EMAIL_1', '\\[EMAIL\\_1\\]', '<EMAIL_1>']) {
    assert.equal(restore(`**${s}**`, vault).text, '**a@x.io**', s);
  }
  for (const s of ['MY_EMAIL_1', 'EMAIL_12', '[EMAIL_9]', '$EMAIL_1', 'EMAIL_1x']) {
    assert.equal(restore(s, vault).text, s, s);
  }
});

test('restore reports where the values are', () => {
  const { vault } = cloak('a@x.io 10.1.2.3');
  const r = restore('to [EMAIL_1], <IP_1>!', vault);
  assert.deepEqual(r.spans.map((s) => r.text.slice(s.start, s.end)), ['a@x.io', '10.1.2.3']);
});

test('restored values are not expanded again', () => {
  const vault = new Vault([['SECRET_1', '[SECRET_2] $& $1'], ['SECRET_2', 'no']]);
  assert.equal(restore('[SECRET_1]', vault).text, '[SECRET_2] $& $1');
});

test('own words and patterns', () => {
  assert.equal(cloak('Acme corp and acme CORP, not Acmecorp', new Vault(), { words: ['acme corp'] }).text,
    '[PRIVATE_1] and [PRIVATE_2], not Acmecorp');
  assert.equal(cloak('شركة النور هنا', new Vault(), { words: ['النور'] }).text, 'شركة [PRIVATE_1] هنا');
  assert.equal(cloak('see PROJ-123', new Vault(), { patterns: [{ type: 'TICKET', regex: 'PROJ-\\d+' }] }).text, 'see [TICKET_1]');
  assert.equal(cloak('Bob: bob@x.io', new Vault(), { words: ['bob'] }).text, '[PRIVATE_1]: [EMAIL_1]');
  assert.throws(() => detect('x', { patterns: [{ type: 'bad', regex: 'x' }] }));
});

test('allow list and secrets-only', () => {
  assert.deepEqual(types('a@b.co', { allow: ['a@b.co'] }), []);
  assert.deepEqual(types('a@b.co password=hunter2', { only: 'secrets' }), ['PASSWORD']);
});

test('summary never contains the values', () => {
  assert.equal(summarize(detect('a@b.co c@d.co password=hunter2')), '2 emails, 1 password');
});

test('screenshots: covers keys that text recognition split or misread', () => {
  const line = (s) => ({ words: s.split(' ').map((text, i) => ({ text, x: i * 100, y: 0, w: 20, h: 10 })) });
  const covered = (s) => wordsToCover([line(s)]).map((w) => w.text).join(' ');
  assert.equal(covered('KEY = sk-proj -abcD EFgh1234'), 'sk-proj -abcD EFgh1234');
  assert.equal(covered('contact sara @ acme.io today'), 'sara @ acme.io');
  assert.equal(covered('Password: hunter two'), 'hunter two');
  assert.equal(covered('The quick brown fox, version 12'), '');
});

test('screenshots: a line split by text recognition is put back together', () => {
  const w = (text, x, y) => ({ text, x, y, w: 10, h: 10 });
  const rows = toRows([{ words: [w('def', 20, 1)] }, { words: [w('next', 0, 30)] }, { words: [w('sk-ant-abc', 0, 0)] }]);
  assert.deepEqual(rows.map((r) => r.words.map((x) => x.text).join(' ')), ['sk-ant-abc def', 'next']);
  assert.deepEqual(toBars(wordsToCover(rows)), [{ x: 0, y: 0, w: 30, h: 11 }]);
});

test('screenshots: the whole word is covered when recognition splits it', () => {
  const w = (text, x, width) => ({ text, x, y: 0, w: width, h: 14 });
  const row = [w('see', 0, 30), w('root:p%40', 40, 90), w('ss@db.acme.io', 133, 130), w('now', 275, 30)];
  assert.deepEqual(wordsToCover([{ words: row }]).map((x) => x.text), ['root:p%40', 'ss@db.acme.io']);
});

test('screenshots: unread text is covered, with the word it touches', () => {
  const w = (text, x, width, unread) => ({ text, x, y: 0, w: width, h: 14, unread });
  const row = [w('from', 0, 40), w('■', 52, 100, true), w('7334', 153, 40), w('port', 205, 40)];
  assert.deepEqual(wordsToCover([{ words: row }]).map((x) => x.text), ['■', '7334']);
});

for (const [name, make] of Object.entries({
  letters: (n) => 'a'.repeat(n),
  digits: (n) => '1'.repeat(n),
  'dotted words': (n) => 'a.b-c_'.repeat(n / 6),
  'phone-like': (n) => '+1 23 45 67 '.repeat(n / 12),
  'ip-like': (n) => '1.1.1.1.'.repeat(n / 8),
  colons: (n) => 'a:'.repeat(n / 2),
  'open keys': (n) => '-----BEGIN PRIVATE KEY-----'.repeat(n / 27),
  'url starts': (n) => 'http://a:'.repeat(n / 9),
  labels: (n) => 'token_'.repeat(n / 6),
  spaces: (n) => ' '.repeat(n),
  emails: (n) => 'a@b.'.repeat(n / 4),
})) {
  test(`stays fast on hostile input: ${name}`, () => {
    const t0 = performance.now();
    cloak(make(100_000));
    const ms = performance.now() - t0;
    assert.ok(ms < 3000, `took ${Math.round(ms)} ms`);
  });
}
