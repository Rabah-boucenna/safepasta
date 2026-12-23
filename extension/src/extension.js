// SafePasta inside VS Code. The engine is the same one the app and the web page
// use. Real values stay in memory and are gone when VS Code closes.

import * as vscode from 'vscode';
import { Vault, cloak, detect, restore, summarize } from '../../src/engine.js';

let vault = new Vault();
let problems;

const options = () => {
  const c = vscode.workspace.getConfiguration('safepasta');
  return { words: c.get('words', []), allow: c.get('allow', []), only: c.get('secretsOnly', false) ? 'secrets' : undefined };
};
const tell = (text, ...buttons) => vscode.window.showInformationMessage(`SafePasta: ${text}`, ...buttons);

async function copySafely(text) {
  const r = cloak(text, vault, options());
  await vscode.env.clipboard.writeText(r.text);
  // Not awaited: the command is done, the message can stay open.
  tell(r.findings.length
    ? `copied. Hidden: ${summarize(r.findings)}. Read it once before you send it.`
    : 'copied. Nothing sensitive found. Read it once before you send it.');
}

async function copy() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return void tell('open a file first.');
  const parts = editor.selections.filter((s) => !s.isEmpty).map((s) => editor.document.getText(s));
  await copySafely(parts.length ? parts.join('\n') : editor.document.getText());
}

async function copyTerminal() {
  const before = await vscode.env.clipboard.readText();
  const marker = `safepasta-${Date.now()}`;
  await vscode.env.clipboard.writeText(marker);
  await vscode.commands.executeCommand('workbench.action.terminal.copySelection');
  const text = await vscode.env.clipboard.readText();
  if (text === marker || !text) {
    await vscode.env.clipboard.writeText(before);
    return void tell('select some text in the terminal first.');
  }
  await copySafely(text);
}

async function paste() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return void tell('open a file to paste into.');
  const r = restore(await vscode.env.clipboard.readText(), vault);
  if (!r.text) return void tell('the clipboard has no text.');
  // One edit, so a single Undo takes it back.
  const done = await editor.edit((edit) => editor.selections.forEach((s) => edit.replace(s, r.text)));
  if (!done) return void vscode.window.showErrorMessage('SafePasta: this file cannot be edited.');
  tell(r.count
    ? `restored ${r.count} value${r.count > 1 ? 's' : ''}. This file now holds real secrets, so don't commit them.`
    : 'pasted. It had no placeholders that I know.');
}

function check() {
  const document = vscode.window.activeTextEditor?.document;
  if (!document) return void tell('open a file first.');
  const found = detect(document.getText(), options());
  problems.set(document.uri, found.map((f) => {
    const range = new vscode.Range(document.positionAt(f.start), document.positionAt(f.end));
    const d = new vscode.Diagnostic(range, `SafePasta would hide this: ${summarize([f]).replace(/^1 /, '')}`, vscode.DiagnosticSeverity.Warning);
    d.source = 'SafePasta';
    return d;
  }));
  if (!found.length) return void tell('nothing sensitive found in this file.');
  tell(`found ${summarize(found)}.`, 'Show').then((b) => b && vscode.commands.executeCommand('workbench.actions.view.problems'));
}

async function alwaysHide() {
  const editor = vscode.window.activeTextEditor;
  const word = editor?.document.getText(editor.selection).trim();
  if (!word || word.includes('\n')) return void tell('select a name or a word first.');
  const c = vscode.workspace.getConfiguration('safepasta');
  const words = c.get('words', []);
  if (!words.includes(word)) await c.update('words', [...words, word], vscode.ConfigurationTarget.Global);
  tell('added to the words I always hide. You can edit the list in Settings.');
}

export function activate(context) {
  problems = vscode.languages.createDiagnosticCollection('safepasta');
  const commands = {
    copy, paste, copyTerminal, check, alwaysHide,
    forget: () => { vault = new Vault(); tell('forgotten. Old placeholders can no longer be restored.'); },
  };
  context.subscriptions.push(
    problems,
    ...Object.entries(commands).map(([name, run]) => vscode.commands.registerCommand(`safepasta.${name}`, run)),
    // The marks describe the text that was checked, so drop them once it changes.
    vscode.workspace.onDidChangeTextDocument((e) => { if (e.contentChanges.length) problems.delete(e.document.uri); }),
    vscode.workspace.onDidCloseTextDocument((d) => problems.delete(d.uri)),
  );
}

export function deactivate() {
  vault = new Vault();
}
