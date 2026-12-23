import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('tray app hides and restores text and screenshots', { skip: process.platform !== 'win32' && 'Windows only' }, async () => {
  const script = fileURLToPath(new URL('./windows-app.ps1', import.meta.url));
  const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { out += d; });
  const code = await new Promise((ok) => p.on('close', ok));
  console.log(out.trim());
  assert.equal(code, 0, out);
});
