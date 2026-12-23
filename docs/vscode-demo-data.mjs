// Runs the real extension code against a tiny stand-in for VS Code and prints
// what it copied, pasted and said. Used by make-vscode-demo.py.
import { createRequire } from 'node:module';
import { bundle } from '../tools/bundle.js';

const [file, answer] = JSON.parse(process.argv[2]);
const out = { said: [], marks: [] };
let clipboard = '';
let text = file;
const commands = {};
const document = { uri: 'x', getText: () => text, positionAt: (n) => n };
const editor = {
  document, selections: [{ isEmpty: true }], selection: { isEmpty: true },
  edit: async (fn) => { fn({ replace: (_, v) => { text = v; } }); return true; },
};
const vscode = {
  window: { activeTextEditor: editor, showInformationMessage: async (m) => { out.said.push(m); } },
  env: { clipboard: { readText: async () => clipboard, writeText: async (t) => { clipboard = t; } } },
  workspace: { getConfiguration: () => ({ get: (_, d) => d }), onDidChangeTextDocument() {}, onDidCloseTextDocument() {} },
  commands: { registerCommand: (id, fn) => { commands[id] = fn; } },
  languages: { createDiagnosticCollection: () => ({ set: (_, l) => { out.marks = l; }, delete() {} }) },
  DiagnosticSeverity: {},
  Range: class { constructor(a, b) { Object.assign(this, { a, b }); } },
  Diagnostic: class { constructor(range, message) { Object.assign(this, { ...range, message }); } },
};
const module = { exports: {} };
const real = createRequire(import.meta.url);
new Function('module', 'require', '__filename', bundle('extension/src/extension.js'))(module, (id) => (id === 'vscode' ? vscode : real(id)), 'x');
module.exports.activate({ subscriptions: [] });
await commands['safepasta.check']();
await commands['safepasta.copy']();
out.copied = clipboard;
clipboard = answer;
text = '';
await commands['safepasta.paste']();
out.pasted = text;
console.log(JSON.stringify(out));
