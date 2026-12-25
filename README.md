# 🍝 SafePasta

**English** · [العربية](README.ar.md)

**Paste anything into AI safely.** SafePasta hides secrets and personal data in text *and screenshots* before you paste, then puts the real values back in the answer.

**[Try it in your browser](https://rabah-boucenna.github.io/safepasta/)**, nothing to install.

![Demo: a config file is copied, its secrets become placeholders, an AI answers using them, and the real values come back](docs/demo.gif)

- **Works with every AI.** It works on your clipboard, so ChatGPT, Claude, Gemini and the rest are all the same to it.
- **Screenshots too.** It reads the picture on your PC and paints solid black bars over secrets. Not blur, which can sometimes be undone.
- **The answer still makes sense.** The same value always gets the same placeholder, and one key press restores the real ones.
- **Always undoable.** A small card shows what was hidden, with an Undo button.
- **Nothing leaves your computer.** No account, no network requests, no dependencies.

## Use it with your AI

There is nothing to connect: SafePasta works on what you copy, so it fits any chat app.

1. **Copy** an error, an email, a config file or a screenshot.
2. **Press `Ctrl+Alt+M`.** Secrets become placeholders such as `[PASSWORD_1]`.
3. **Paste** into ChatGPT, Claude, Gemini or any other AI. It answers using the placeholders.
4. **Copy the answer and press `Ctrl+Alt+U`.** Your real values are back.

With a command-line AI, put SafePasta on both sides:

```
cat error.log | safepasta cloak | your-ai | safepasta restore
```

### AI coding agents

Claude Code, Codex, Cursor and other agents open files by themselves. The [SafePasta skill](skills/safepasta/SKILL.md) teaches them to hide secrets first, work with the placeholders, and put the real values back without looking at them. Install the command line version below, then:

```
npx skills add Rabah-boucenna/safepasta
```

That installer is a separate project and needs Node.js 22.20 or newer. You can also copy the folder `skills/safepasta` into your agent's skills folder, for example `~/.claude/skills` for Claude Code.

**A skill is an instruction, not a lock.** An agent can still open a file directly. For files it must never see, block them in the agent's own settings too, or give it a safe copy: `safepasta cloak config.yml --out safe.yml`.

## Install

**Windows app:** download [SafePasta.exe](https://github.com/Rabah-boucenna/safepasta/releases/latest/download/SafePasta.exe) and open it. There's nothing to install. It isn't code-signed yet, so Windows may warn you the first time. You can compare it with the [checksums](https://github.com/Rabah-boucenna/safepasta/releases/latest/download/SHA256SUMS.txt), or use the command line version below.

**VS Code:** install [SafePasta from the Marketplace](https://marketplace.visualstudio.com/items?itemName=rabah-boucenna.safepasta), or search for "SafePasta" in the Extensions view. For other editors based on VS Code, there is a [.vsix file](https://github.com/Rabah-boucenna/safepasta/releases/latest/download/safepasta-vscode.vsix). Press `Ctrl+Alt+Shift+M` to copy safely and `Ctrl+Alt+Shift+U` to paste an answer with the real values. [More about the extension](extension/README.md)

**Command line, on Windows, macOS and Linux:** you need [Node.js](https://nodejs.org) 20.12 or newer and Git.

```
npm install -g github:Rabah-boucenna/safepasta
safepasta start      # Windows: the same tray app
```

| | Windows | macOS, Linux |
|---|---|---|
| Hide what you copied | `Ctrl+Alt+M` | `safepasta` |
| Restore the AI's answer | `Ctrl+Alt+U` | `safepasta back` |
| Screenshots | `Ctrl+Alt+M` | not yet |

If another program already uses a key, SafePasta picks a free one and tells you. On macOS and Linux, bind the two commands to keyboard shortcuts.

The [web page](https://rabah-boucenna.github.io/safepasta/) also works offline: save it and open the file.

## What it hides

**Secrets:** API keys and tokens from more than 25 services (OpenAI, Anthropic, Google, AWS, GitHub, Stripe, Slack and others), private keys, JWTs, passwords in URLs, config files, commands and headers.

**Personal data:** emails, phone numbers, card numbers, IBANs, IP and MAC addresses, the user name in file paths, and ID numbers from the US, UK, France, Spain, Italy, Brazil and Algeria.

**Your own words:** people, companies and projects can't be guessed reliably, so list them in `~/.safepasta/config.json`:

```json
{
  "words": ["Acme Corp", "Project Falcon"],
  "patterns": [{ "type": "TICKET", "regex": "PROJ-\\d+" }],
  "allow": ["support@example.com"]
}
```

## How accurate is it?

We wrote these samples ourselves and tuned the rules on them, so expect real text to be harder. Both benchmarks print every mistake.

| | Hidden | Harmless text left alone |
|---|---|---|
| Text (`npm run bench`) | 75 of 75 | 45 of 45 tricky lookalikes |
| Screenshots (`python bench/screenshots.py`) | 277 of 284 | 63 of 64 ordinary lines, 60 of 164 tricky lookalikes |

The screenshot test draws the samples in four styles and checks the pixels. In the 7 misses, only a public prefix such as `ghp_` stayed visible.

Screenshots are deliberately overcautious: **if SafePasta can't read something that looks like text, it covers it.** You'll sometimes see a bar over something harmless.

**It will still miss things.** It doesn't recognise names, street addresses or a secret with no clue around it. Look at the result before you send it.

## In scripts

```
cat error.log | safepasta cloak > safe.log
safepasta restore answer.md --out real.md   # never shows the real values
safepasta check config.yml      # exit code 1 if something sensitive is found
safepasta image shot.png safe.png
```

`safepasta forget` deletes the remembered values.

## Where real values are kept

- **Windows app and VS Code:** in memory only, until you quit.
- **Web page:** in the open tab only. The browser itself blocks the page from making requests.
- **Commands:** in `~/.safepasta/vault.json`, encrypted with AES-256-GCM. The key is kept by your system: protected by your Windows account, in the macOS Keychain or in the Linux keyring. On a system without a keyring, such as a server, the key is in a file that only your user can read. Values expire 24 hours after you last hid something, and `safepasta forget` deletes them and the key at once.

A program that already runs as you can read what you can read, and that includes your clipboard. [SECURITY.md](SECURITY.md) explains what SafePasta protects against, and how to report a problem.

## Contributing

Add a rule for your country or favourite API: [CONTRIBUTING.md](CONTRIBUTING.md) takes you through it in four steps.

MIT licensed.
