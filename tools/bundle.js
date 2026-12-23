// Packs this project's modules into one CommonJS file, for the places that
// need it: the Windows app file and the VS Code extension. It understands the
// import and export styles used in this repository, and refuses anything else.
import { readFileSync } from 'node:fs';
import { dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

export function bundle(entry) {
  const modules = new Map();
  const visit = (id) => {
    if (modules.has(id)) return;
    modules.set(id, null);
    const names = [];
    const at = (spec) => {
      if (!spec.startsWith('.')) return `require('${spec}')`;
      const target = posix.join(posix.dirname(id), spec);
      visit(target);
      return `load('${target}')`;
    };
    let code = readFileSync(`${ROOT}/${id}`, 'utf8').replaceAll('\r\n', '\n').replace(/^#!.*\n/, '');
    code = code
      .replace(/^import \{([\s\S]*?)\} from '([^']+)';$/gm, (_, list, spec) => `const {${list.replace(/(\w+) as (\w+)/g, '$1: $2')}} = ${at(spec)};`)
      .replace(/^import \* as (\w+) from '([^']+)';$/gm, (_, name, spec) => `const ${name} = ${at(spec)};`)
      .replace(/\bimport\('([^']+)'\)/g, (_, spec) => `Promise.resolve(${at(spec)})`)
      .replace(/^export (?=(?:async )?(?:function|class|const) (\w+))/gm, '')
      .replaceAll('import.meta.url', "require('node:url').pathToFileURL(__filename).href");
    const original = readFileSync(`${ROOT}/${id}`, 'utf8');
    for (const m of original.matchAll(/^export (?:async )?(?:function|class|const) (\w+)/gm)) names.push(m[1]);
    if (/^\s*(?:import|export)\b(?!\()/m.test(code)) throw new Error(`Cannot pack ${id}: unsupported import or export.`);
    modules.set(id, `${code}\nObject.assign(exports, { ${names.join(', ')} });`);
  };
  visit(entry);
  const parts = [...modules].map(([id, code]) => `modules['${id}'] = (exports) => {\n${code}\n};`);
  return `'use strict';
const modules = {}, loaded = {};
const load = (id) => {
  if (!loaded[id]) { loaded[id] = {}; modules[id](loaded[id]); }
  return loaded[id];
};
${parts.join('\n')}
module.exports = load('${entry}');
`;
}
