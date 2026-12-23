// Text clipboard access through whatever the system already ships.

import { spawnSync } from 'node:child_process';

const PS = ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command'];
// Base64 on both sides keeps every language and emoji intact.
const WIN_READ = [...PS, "Add-Type -A System.Windows.Forms; [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes([Windows.Forms.Clipboard]::GetText()))"];
const WIN_WRITE = [...PS, "Add-Type -A System.Windows.Forms; $t=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd())); if($t){[Windows.Forms.Clipboard]::SetText($t)}else{[Windows.Forms.Clipboard]::Clear()}"];

function candidates(mode) {
  if (process.platform === 'win32') return [mode === 'read' ? WIN_READ : WIN_WRITE];
  if (process.platform === 'darwin') return [[mode === 'read' ? 'pbpaste' : 'pbcopy']];
  return mode === 'read'
    ? [['wl-paste', '--no-newline'], ['xclip', '-selection', 'clipboard', '-o'], ['xsel', '-b', '-o']]
    : [['wl-copy'], ['xclip', '-selection', 'clipboard'], ['xsel', '-b', '-i']];
}

function run(mode, input) {
  for (const [cmd, ...args] of candidates(mode)) {
    const r = spawnSync(cmd, args, {
      input, encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 * 1024, timeout: 15000,
      // wl-copy and xclip stay alive to serve the clipboard; don't hold their output open.
      stdio: mode === 'read' ? ['ignore', 'pipe', 'pipe'] : ['pipe', 'ignore', 'ignore'],
    });
    if (r.error?.code === 'ENOENT') continue;
    if (r.error) throw r.error;
    if (r.status !== 0) {
      if (mode === 'read' && process.platform === 'linux') return ''; // empty clipboard
      throw new Error(`Clipboard ${mode} failed: ${(r.stderr || '').trim()}`);
    }
    return r.stdout ?? '';
  }
  throw new Error('No clipboard tool found. Install wl-clipboard, xclip or xsel.');
}

export function readClipboard() {
  const out = run('read');
  return process.platform === 'win32' ? Buffer.from(out.trim(), 'base64').toString('utf8') : out;
}

export function writeClipboard(text) {
  run('write', process.platform === 'win32' ? Buffer.from(text, 'utf8').toString('base64') : text);
}
