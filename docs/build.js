// npm run build:web -- packs the engine and template.html into one file that
// also works when opened straight from disk.
import { readFileSync, writeFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const engine = ['../src/detectors.js', '../src/validators.js', '../src/engine.js'].map((p) => read(p)
  .replace(/^import [\s\S]*? from '[^']+';\n/gm, '')
  .replace(/^export /gm, '')).join('\n');
if (/^\s*(?:import|export)\s/m.test(engine) || engine.includes('</script')) throw new Error('The engine did not pack cleanly.');
const page = read('./template.html').replace('/*ENGINE*/', () => engine);
const out = new URL('./index.html', import.meta.url);
if (process.argv.includes('--check')) {
  if (read('./index.html') !== page) throw new Error('docs/index.html is out of date. Run: npm run build:web');
} else writeFileSync(out, page);
