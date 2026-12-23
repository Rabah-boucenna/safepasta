// Runs the packed extension against a small stand-in for VS Code. The real
// VS Code is driven by extension/in-vscode/run.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { bundle } from '../tools/bundle.js';

function start(text, settings = {}) {
  const state = { clipboard: '', messages: [], marks: [], text, terminal: '', settings, selection: [0, 0] };
  const commands = {};
  const document = {
    uri: 'file:///x', getText: (s) => (s ? state.text.slice(...state.selection) : state.text),
    positionAt: (n) => n,
  };
  const editor = {
    document,
    get selection() { return { isEmpty: state.selection[0] === state.selection[1] }; },
    get selections() { return [this.selection]; },
    edit: async (fn) => { fn({ replace: (_, v) => { state.text = state.text.slice(0, state.selection[0]) + v + state.text.slice(state.selection[1]); } }); return true; },
  };
  const vscode = {
    window: { activeTextEditor: editor, showInformationMessage: async (m) => { state.messages.push(m); }, showErrorMessage: (m) => state.messages.push(m) },
    env: { clipboard: { readText: async () => state.clipboard, writeText: async (t) => { state.clipboard = t; } } },
    workspace: {
      getConfiguration: () => ({ get: (k, d) => state.settings[k] ?? d, update: async (k, v) => { state.settings[k] = v; } }),
      onDidChangeTextDocument: () => {}, onDidCloseTextDocument: () => {},
    },
    commands: {
      registerCommand: (id, fn) => { commands[id] = fn; },
      executeCommand: async (id) => { if (id.endsWith('copySelection') && state.terminal) state.clipboard = state.terminal; },
    },
    languages: { createDiagnosticCollection: () => ({ set: (_, l) => { state.marks = l; }, delete() {} }) },
    ConfigurationTarget: { Global: 1 }, DiagnosticSeverity: { Warning: 1 },
    Range: class { constructor(a, b) { Object.assign(this, { a, b }); } },
    Diagnostic: class { constructor(range, message) { Object.assign(this, { range, message }); } },
  };
  const module = { exports: {} };
  const real = createRequire(import.meta.url);
  new Function('module', 'require', '__filename', bundle('extension/src/extension.js'))(module, (id) => (id === 'vscode' ? vscode : real(id)), 'x');
  module.exports.activate({ subscriptions: [] });
  return { state, run: (name) => commands[`safepasta.${name}`](), commands };
}

test('extension: copy hides, paste restores', async () => {
  const { state, run } = start('password: hunter2\nmail sara@acme.io\n');
  await run('copy');
  assert.equal(state.clipboard, 'password: [PASSWORD_1]\nmail [EMAIL_1]\n');
  state.clipboard = 'Tell [EMAIL_1] to change `[PASSWORD_1]`.';
  state.text = '';
  await run('paste');
  assert.equal(state.text, 'Tell sara@acme.io to change `hunter2`.');
  assert.ok(!state.messages.join().match(/hunter2|sara/));
  await run('forget');
  state.clipboard = '[EMAIL_1]'; state.text = '';
  await run('paste');
  assert.equal(state.text, '[EMAIL_1]');
});

test('extension: only the selection is copied', async () => {
  const { state, run } = start('keep a@b.co out');
  state.selection = [5, 11];
  await run('copy');
  assert.equal(state.clipboard, '[EMAIL_1]');
});

test('extension: terminal output, and no selection leaves the clipboard alone', async () => {
  const { state, run } = start('');
  state.clipboard = 'mine';
  await run('copyTerminal');
  assert.equal(state.clipboard, 'mine');
  state.terminal = 'token=9f8e7d6c5b4a39281706';
  await run('copyTerminal');
  assert.equal(state.clipboard, 'token=[SECRET_1]');
});

test('extension: check marks places without repeating the values', async () => {
  const { state, run } = start('x password: hunter2');
  await run('check');
  assert.deepEqual(state.marks.map((m) => [m.range.a, m.range.b, m.message]), [[12, 19, 'SafePasta would hide this: password']]);
});

test('extension: words from settings and from the selection', async () => {
  const { state, run } = start('Falcon ships for Globex', { words: ['Globex'] });
  state.selection = [0, 6];
  await run('alwaysHide');
  assert.deepEqual(state.settings.words, ['Globex', 'Falcon']);
  state.selection = [0, 0];
  await run('copy');
  assert.equal(state.clipboard, '[PRIVATE_1] ships for [PRIVATE_2]');
});

test('extension: every command in package.json exists, and the other way round', () => {
  const p = JSON.parse(readFileSync(new URL('../extension/package.json', import.meta.url), 'utf8'));
  const root = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.deepEqual(p.contributes.commands.map((c) => c.command).sort(), Object.keys(start('').commands).sort());
  assert.equal(p.version, root.version);
});
