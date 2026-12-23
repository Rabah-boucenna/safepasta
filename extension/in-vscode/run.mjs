// Starts a real VS Code with the extension and runs suite.cjs inside it.
//   npm install --no-save @vscode/test-electron@2 && node extension/in-vscode/run.mjs
import { fileURLToPath } from 'node:url';
import { runTests } from '@vscode/test-electron';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
await runTests({
  extensionDevelopmentPath: path('..'),
  extensionTestsPath: path('./suite.cjs'),
  launchArgs: ['--disable-extensions', '--skip-welcome', '--skip-release-notes'],
});
