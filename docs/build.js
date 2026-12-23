// npm run build:web -- packs the engine, page.html and the two pictures into
// one file that also works when opened straight from disk.
import { readFileSync, writeFileSync } from 'node:fs';

const url = (p) => new URL(p, import.meta.url);
const read = (p) => readFileSync(url(p), 'utf8').replaceAll('\r\n', '\n');
const engine = ['../src/detectors.js', '../src/validators.js', '../src/engine.js'].map((p) => read(p)
  .replace(/^import [\s\S]*? from '[^']+';\n/gm, '')
  .replace(/^export /gm, '')).join('\n');
if (/^\s*(?:import|export)\s/m.test(engine) || engine.includes('</script')) throw new Error('The engine did not pack cleanly.');
const page = read('./page.html')
  .replace('/*ENGINE*/', () => engine)
  .replace('{{BEFORE}}', () => readFileSync(url('./shot-before.png')).toString('base64'))
  .replace('{{AFTER}}', () => readFileSync(url('./shot-after.png')).toString('base64'));
if (process.argv.includes('--check')) {
  if (read('./index.html') !== page) throw new Error('docs/index.html is out of date. Run: npm run build:web');
} else writeFileSync(url('./index.html'), page);
