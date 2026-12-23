// Follows skills/safepasta/SKILL.md the way an AI agent would, and checks that
// nothing the agent gets to see contains a real value.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const skill = readFileSync(root('skills/safepasta/SKILL.md'), 'utf8').replaceAll('\r\n', '\n');
const [, head, body] = skill.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
const fields = Object.fromEntries(head.split('\n').map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]));

const dir = mkdtempSync(join(tmpdir(), 'safepasta-skill-'));
const seen = [];
const agent = (args, input) => {
  const r = spawnSync(process.execPath, [root('bin/safepasta.js'), ...args], { cwd: dir, input, encoding: 'utf8', env: { ...process.env, SAFEPASTA_HOME: join(dir, 'home') } });
  seen.push(r.stdout, r.stderr);
  return r;
};
const at = (name) => join(dir, name);
test.after(() => { agent(['forget']); rmSync(dir, { recursive: true, force: true }); });

test('skill: the header follows the Agent Skills format', () => {
  assert.equal(fields.name, 'safepasta');
  assert.ok(fields.description.length > 100 && fields.description.length <= 1024, `description: ${fields.description.length}`);
  assert.ok(fields.compatibility.length <= 500);
  assert.ok(!/[<>]|: /.test(fields.description), 'characters that break the header');
  // The version it asks for must exist.
  const [need, have] = [fields.compatibility.match(/\d+\.\d+\.\d+/)[0], JSON.parse(readFileSync(root('package.json'), 'utf8')).version];
  assert.ok(have.localeCompare(need, 'en', { numeric: true }) >= 0);
  assert.ok(body.includes(`older than ${need}`));
});

test('skill: every command it teaches exists', () => {
  const help = agent(['--help']).stdout;
  const used = [...body.matchAll(/\bsafepasta (cloak|restore|check|back|forget|image|start|[a-z]+)\b(?= [\w.-]|`|$)/gm)].map((m) => m[1]);
  assert.ok(used.length > 6);
  for (const c of used) assert.ok(help.includes(`safepasta ${c}`), c);
  for (const o of body.matchAll(/(?<=\s)--[a-z-]+/g)) assert.ok(help.includes(o[0]), o[0]);
  // The one mistake that would print secrets.
  for (const m of body.matchAll(/^.*safepasta restore.*$/gm)) assert.match(m[0], /--out/);
});

test('skill: a config is read, edited and checked without a real value on screen', () => {
  const secrets = ['hunter2', 'sara@acme.io', '10.20.30.40', '9f8e7d6c5b4a39281706f5e4', 'Globex'];
  const config = 'client: Globex\ndb:\n  url: postgres://app:hunter2@10.20.30.40/shop\n  pool: 5\nadmin: sara@acme.io\napi_key: 9f8e7d6c5b4a39281706f5e4\n';
  writeFileSync(at('config.yml'), config);

  assert.equal(agent(['check', 'config.yml']).status, 1);
  agent(['cloak', 'config.yml', '--word', 'Globex', '--out', 'config.safe.yml']);
  const safe = readFileSync(at('config.safe.yml'), 'utf8');
  seen.push(safe); // the agent opens this one
  writeFileSync(at('config.safe.yml'), safe.replace('pool: 5', 'pool: 20'));
  agent(['restore', 'config.safe.yml', '--out', 'config.yml']);

  assert.equal(readFileSync(at('config.yml'), 'utf8'), config.replace('pool: 5', 'pool: 20'));
  agent(['cloak', 'config.yml', '--word', 'Globex']);
  agent(['cloak'], '-DB_PASSWORD=hunter2\n+DB_PASSWORD=hunter2\n+  admin: sara@acme.io\n');
  for (const s of secrets) assert.ok(!seen.join('\n').includes(s), `the agent saw ${s}`);
});
