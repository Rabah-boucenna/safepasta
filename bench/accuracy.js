// npm run bench -- shows every miss, so the numbers can be checked by hand.
import { cloak } from '../src/engine.js';
import { mustHide, mustKeep } from './corpus.js';

const missed = mustHide.filter(([, text, secret]) => cloak(text).text.includes(secret));
const harmed = mustKeep.map((t) => [t, cloak(t).text]).filter(([a, b]) => a !== b);
console.log(`Hidden:        ${mustHide.length - missed.length} / ${mustHide.length}`);
for (const [name] of missed) console.log(`  missed: ${name}`);
console.log(`Left alone:    ${mustKeep.length - harmed.length} / ${mustKeep.length}`);
for (const [a, b] of harmed) console.log(`  changed: ${a}\n       to: ${b}`);
if (process.argv.includes('--strict') && (missed.length || harmed.length)) process.exitCode = 1;
