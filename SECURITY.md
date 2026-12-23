# Security

## What SafePasta protects against

Sending secrets and personal data to an AI service by accident when you paste text or a screenshot.

## What it does not protect against

- **Secrets it does not recognise.** It misses things. Always read the text before you send it.
- **AI agents that open your files by themselves.** The [agent skill](skills/safepasta/SKILL.md) asks them to hide secrets first, but an agent can ignore it. Block files it must never see in the agent's own settings, or give it a safe copy.
- **Other programs running under your account.** They can read your clipboard and use the same system keyring as you.

## Promises you can check

- **No network requests.** There is no networking code in `src/`, `desktop/` or `extension/src/`, and the web page's security policy blocks all requests.
- **No dependencies.** Nothing else is installed with it. Two build tools are used only to pack the downloads.
- **Values are never printed.** Messages and `safepasta check` show types and line numbers, not the values.
- **Remembered values are encrypted.** See `src/keystore.js` and `src/vault-file.js`.
- **Downloads are built in public** by `.github/workflows/test.yml`, with checksums next to them.

## Reporting a problem

Please do not describe a vulnerability in a public issue. Open an issue that only says you found one, and you will get a private way to send the details. For a value that SafePasta failed to hide, a normal issue is fine: use a made-up value of the same shape, never a real one.
