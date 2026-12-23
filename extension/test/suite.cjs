// Runs inside VS Code. Uses the real clipboard, so it is meant for CI machines.
const assert = require('node:assert/strict');
const vscode = require('vscode');

exports.run = async () => {
  const open = async (content) => vscode.window.showTextDocument(await vscode.workspace.openTextDocument({ content }));
  const text = 'password: hunter2\nmail sara@acme.io\n';

  await open(text);
  await vscode.commands.executeCommand('safepasta.copy');
  assert.equal(await vscode.env.clipboard.readText(), 'password: [PASSWORD_1]\nmail [EMAIL_1]\n');

  await vscode.commands.executeCommand('safepasta.check');
  const uri = vscode.window.activeTextEditor.document.uri;
  assert.equal(vscode.languages.getDiagnostics(uri).filter((d) => d.source === 'SafePasta').length, 2);

  await vscode.env.clipboard.writeText('Tell [EMAIL_1]: [PASSWORD_1] is weak.');
  const target = await open('');
  await vscode.commands.executeCommand('safepasta.paste');
  assert.equal(target.document.getText(), 'Tell sara@acme.io: hunter2 is weak.');
  console.log('safepasta: extension works in VS Code', vscode.version);
};
