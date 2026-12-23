#!/usr/bin/env node
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { isSea } from 'node:sea';
import { parseArgs } from 'node:util';
import { cloak, restore, summarize, detect } from '../src/engine.js';
import { loadVault, saveVault, forgetVault, loadConfig } from '../src/vault-file.js';
import { readText } from '../src/read-text.js';
import { VERSION } from '../src/version.js';
import { readClipboard, writeClipboard } from '../src/clipboard.js';

const HELP = `safepasta - paste anything into AI safely

  safepasta                cloak the text on your clipboard
  safepasta back           put the real values back into the text on your clipboard
  safepasta start          tray app: Ctrl+Alt+M cloaks, Ctrl+Alt+U restores (Windows)
  safepasta image <in> <out.png>   black out secrets in a screenshot (Windows)

  safepasta cloak [file]   cloak a file or stdin, print to stdout
  safepasta restore [file] restore a file or stdin, print to stdout
  safepasta check [file]   exit with code 1 if anything sensitive is found
  safepasta forget         delete the remembered values now

Options
  -o, --out <file>     write to a file instead of the screen (cloak, restore)
  -w, --word <text>    also hide this word (repeatable), e.g. a company name
      --secrets-only   hide keys and passwords, leave personal data alone
  -h, --help           -v, --version

Always hide certain words: put {"words": ["Acme Corp"]} in ~/.safepasta/config.json
Nothing ever leaves your computer.`;

const say = (s) => process.stderr.write(`${s}\n`);

async function input(file) {
  if (file) return readText(readFileSync(file), file);
  if (process.stdin.isTTY) throw new Error('Give a file name or pipe some text in.');
  // Not readFileSync(0): on Linux and macOS that fails with EAGAIN while the
  // program before us in the pipe is still working.
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return readText(Buffer.concat(chunks));
}

const same = (a, b) => {
  try {
    return realpathSync(a) === realpathSync(b);
  } catch {
    return false; // one of them does not exist yet
  }
};

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string', short: 'o' },
      word: { type: 'string', short: 'w', multiple: true, default: [] },
      'secrets-only': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });
  // Double-clicking SafePasta.exe starts the tray app.
  const [command = isSea() ? 'start' : 'clip', file, file2] = positionals;
  if (values.help || command === 'help') return console.log(HELP);
  if (values.version) {
    return console.log(VERSION);
  }
  const options = () => {
    const config = loadConfig();
    return {
      ...config,
      words: [...(config.words || []), ...values.word],
      only: values['secrets-only'] ? 'secrets' : config.only,
    };
  };

  if (values.out !== undefined && (!values.out || !['cloak', 'restore'].includes(command))) {
    throw new Error('--out needs a file name, and works with cloak and restore only.');
  }
  const output = (text) => (values.out ? writeFileSync(values.out, text) : process.stdout.write(text));
  const where = values.out ? ` Written to ${values.out}.` : '';

  switch (command) {
    case 'clip': {
      const text = readClipboard();
      if (!text) return say('The clipboard has no text.');
      const vault = loadVault();
      const r = cloak(text, vault, options());
      if (!r.findings.length) return say('Nothing sensitive found. Clipboard unchanged. Give it a quick look anyway.');
      saveVault(vault); // first, so a cloaked clipboard can always be restored
      writeClipboard(r.text);
      return say(`Hidden: ${summarize(r.findings)}. Paste away. Run "safepasta back" on the answer.`);
    }
    case 'back': {
      const r = restore(readClipboard(), loadVault());
      if (!r.count) return say('No known placeholders on the clipboard.');
      writeClipboard(r.text);
      return say(`Restored ${r.count} value${r.count > 1 ? 's' : ''}.`);
    }
    case 'cloak': {
      if (file && values.out && same(file, values.out)) throw new Error('That would replace your real values. Choose another --out file.');
      const text = await input(file);
      const vault = loadVault();
      const r = cloak(text, vault, options());
      saveVault(vault);
      output(r.text);
      return say(`${r.findings.length ? `Hidden: ${summarize(r.findings)}.` : 'Nothing sensitive found.'}${where}`);
    }
    case 'restore': {
      // Read everything first: by then the cloak step of the pipe has saved its values.
      const text = await input(file);
      const vault = loadVault();
      const r = restore(text, vault);
      output(r.text);
      // Only to a file: on screen, messages would mix with the restored text.
      if (!values.out) return;
      const unknown = [...new Set(text.match(/\[[A-Z][A-Z_]{0,40}_\d{1,6}\]/g))].filter((t) => !vault.byToken.has(t.slice(1, -1)));
      say(`Restored ${r.count} value${r.count === 1 ? '' : 's'}.${where}`);
      if (unknown.length) say(`Not known, left as is: ${unknown.join(', ')}`);
      return;
    }
    case 'check': {
      const text = await input(file);
      const found = detect(text, options());
      for (const f of found) {
        console.log(`${file ?? 'stdin'}:${text.slice(0, f.start).split('\n').length}: ${f.type}`);
      }
      process.exitCode = found.length ? 1 : 0;
      return;
    }
    case 'forget':
      forgetVault();
      return say('Forgotten.');
    case 'start':
      return (await import('../src/tray.js')).startTray(options());
    case 'image': {
      if (!file || !file2) throw new Error('Usage: safepasta image <in> <out.png>');
      const n = await (await import('../src/tray.js')).cloakImageFile(file, file2, options());
      return say(`Covered ${n} place${n === 1 ? '' : 's'}. Check the picture before you share it.`);
    }
    default:
      throw new Error(`Unknown command: ${command}. Try safepasta --help`);
  }
}

main().catch((e) => {
  say(`safepasta: ${e.message}`);
  process.exitCode = 2;
});
