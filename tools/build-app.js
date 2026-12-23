// npm run build:app -- makes dist/SafePasta.exe: Node, this project and the
// Windows helper in one file. Needs Windows, and postject:
//   npm install --no-save postject@1.0.0-alpha.6
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { bundle } from './bundle.js';

if (process.platform !== 'win32') throw new Error('SafePasta.exe can only be built on Windows.');
mkdirSync('dist', { recursive: true });
writeFileSync('dist/app.cjs', bundle('bin/safepasta.js'));
writeFileSync('dist/app.json', JSON.stringify({
  main: 'dist/app.cjs', output: 'dist/app.blob', disableExperimentalSEAWarning: true,
  assets: { 'host.ps1': 'desktop/host.ps1' },
}));
execFileSync(process.execPath, ['--experimental-sea-config', 'dist/app.json'], { stdio: 'inherit' });

const exe = 'dist/SafePasta.exe';
copyFileSync(process.execPath, exe);
const bytes = readFileSync(exe);
const pe = bytes.readUInt32LE(0x3c);
if (bytes.toString('latin1', pe, pe + 4) !== 'PE\0\0' || bytes.readUInt16LE(pe + 24) !== 0x20b) throw new Error('Unexpected node.exe format.');
bytes.writeUInt16LE(2, pe + 24 + 68); // a window app: no black console when double-clicked
bytes.fill(0, pe + 24 + 144, pe + 24 + 152); // Node's own signature no longer applies
writeFileSync(exe, bytes);

const { inject } = createRequire(import.meta.url)('postject');
await inject(exe, 'NODE_SEA_BLOB', readFileSync('dist/app.blob'), { sentinelFuse: 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2' });
console.log(`${exe}: ${Math.round(readFileSync(exe).length / 1e6)} MB`);
