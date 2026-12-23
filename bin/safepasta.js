#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { cloak, restore, summarize, detect } from '../src/engine.js';
import { loadVault, saveVault, forgetVault, loadConfig } from '../src/vault-file.js';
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
  -w, --word <text>    also hide this word (repeatable), e.g. a company name
      --secrets-only   hide keys and passwords, leave personal data alone
  -h, --help           -v, --version

Always hide certain words: put {"words": ["Acme Corp"]} in ~/.safepasta/config.json
Nothing ever leaves your computer.`;

const say = (s) => process.stderr.write(`${s}\n`);

function input(file) {
  if (!file && process.stdin.isTTY) throw new Error('Give a file name or pipe some text in.');
  return readFileSync(file ?? 0, 'utf8');
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      word: { type: 'string', short: 'w', multiple: true, default: [] },
      'secrets-only': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });
  const [command = 'clip', file, file2] = positionals;
  if (values.help || command === 'help') return console.log(HELP);
  if (values.version) {
    return console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  }
  const options = () => {
    const config = loadConfig();
    return {
      ...config,
      words: [...(config.words || []), ...values.word],
      only: values['secrets-only'] ? 'secrets' : config.only,
    };
  };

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
      const vault = loadVault();
      const r = cloak(input(file), vault, options());
      saveVault(vault);
      process.stdout.write(r.text);
      return say(r.findings.length ? `Hidden: ${summarize(r.findings)}` : 'Nothing sensitive found.');
    }
    case 'restore':
      return void process.stdout.write(restore(input(file), loadVault()).text);
    case 'check': {
      const text = input(file);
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
