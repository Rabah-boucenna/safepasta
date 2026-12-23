// npm run build:extension -- writes extension/dist/extension.js.
// To make an installable file: cd extension && npx @vscode/vsce package
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { bundle } from '../tools/bundle.js';

const at = (p) => new URL(p, import.meta.url);
mkdirSync(at('./dist/'), { recursive: true });
writeFileSync(at('./dist/extension.js'), bundle('extension/src/extension.js'));
copyFileSync(at('../LICENSE'), at('./LICENSE'));
