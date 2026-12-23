# 🍝 SafePasta

**Paste anything into AI safely.** SafePasta hides secrets and personal data in text *and screenshots* before you paste, then puts the real values back in the answer.

**[Try it in your browser](https://rabah-boucenna.github.io/safepasta/)**, nothing to install.

![Demo: an error report is hidden, the AI answers with placeholders, the real values come back, and a screenshot gets black bars](docs/demo.gif)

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

SafePasta can't stop an AI agent that opens your files by itself. Give it a safe copy instead: `safepasta cloak config.yml > safe.yml`.

## Install

You need [Node.js](https://nodejs.org) 20 or newer and Git.

```
npm install -g github:Rabah-boucenna/safepasta
safepasta start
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
| Text (`npm run bench`) | 69 of 69 | 40 of 40 tricky lookalikes |
| Screenshots (`python bench/screenshots.py`) | 273 of 280 | 63 of 64 ordinary lines, 60 of 160 tricky lookalikes |

The screenshot test draws the samples in four styles and checks the pixels. In the 7 misses, only a public prefix such as `ghp_` stayed visible.

Screenshots are deliberately overcautious: **if SafePasta can't read something that looks like text, it covers it.** You'll sometimes see a bar over something harmless.

**It will still miss things.** It doesn't recognise names, street addresses or a secret with no clue around it. Look at the result before you send it.

## In scripts

```
cat error.log | safepasta cloak > safe.log
safepasta restore answer.md
safepasta check config.yml      # exit code 1 if something sensitive is found
safepasta image shot.png safe.png
```

`safepasta forget` deletes the remembered values.

## Where real values are kept

- **Tray app:** in memory only, until you quit it.
- **Commands:** in `~/.safepasta/vault.json`, unencrypted and limited to your user account where the system supports it. They expire 24 hours after you last hid something.
- **Web page:** in the open tab only. The browser itself blocks the page from making requests.

## Contributing

Add a rule for your country or favourite API: [CONTRIBUTING.md](CONTRIBUTING.md) takes you through it in four steps.

MIT licensed.
