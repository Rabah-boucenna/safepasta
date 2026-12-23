---
name: safepasta
description: Read and edit files that contain secrets without seeing the real values. Replaces passwords, API keys, tokens, connection strings, emails, phone numbers and other personal data with placeholders such as [PASSWORD_1], then puts the real values back in the finished file. Use this before opening, printing, searching or editing .env files, config files, logs, stack traces, database dumps, customer exports or shell history, and before running commands that print them, such as env, docker inspect, docker logs or git diff on config. Also use it whenever the user mentions secrets, credentials, personal data, customer data, GDPR or redaction, or does not want the AI to see something, even if they do not name SafePasta.
license: MIT
compatibility: Needs the safepasta command, version 0.4.0 or newer (Node.js 20.12 or newer). Works offline.
---

# Work on files without seeing their secrets

Everything you read becomes part of the conversation and is sent to the AI provider. It cannot be taken back. So hide first, then read. `safepasta` does the hiding on the user's own computer.

## Before you start

Run `safepasta --version`. If the command is missing or older than 0.4.0, tell the user and ask before installing it:

```
npm install -g github:Rabah-boucenna/safepasta
```

Leave the file closed until then. Opening it "just this once" is exactly what the user wants to avoid.

## Read

```
safepasta cloak .env
docker logs web 2>&1 | safepasta cloak
safepasta cloak app.log | grep -n timeout
```

Hide first and search afterwards, as in the last line. The label beside a value, such as `password=`, is often what gives it away, so a line that was cut first can slip through.

The same value gets the same placeholder in every file for 24 hours, so you can still see that two files use the same password.

To learn only whether a file holds anything sensitive, run `safepasta check app.log`. It prints line numbers and types, never values, and exits with code 1 if it found something.

## Edit

1. `safepasta cloak config.yml --out config.safe.yml`
2. Edit `config.safe.yml`. Keep every placeholder exactly as it is, brackets included. You can move or copy them.
3. `safepasta restore config.safe.yml --out config.yml`
4. Delete `config.safe.yml`.

Always give `restore` an `--out` file. Without it, the real values are printed into the conversation. If it reports a placeholder it does not know, fix the spelling and run it again.

If the file needs a new secret, don't make one up. Write `CHANGE_ME` and ask the user to fill it in.

## Check your work

The restored file holds real secrets, so don't open it. Look at it through SafePasta, like the original:

```
safepasta cloak config.yml
git diff | safepasta cloak
npm start 2>&1 | safepasta cloak
```

## What it misses

- It does not recognise people's names, street addresses, or a secret with no clue around it. If the user names a person, company or project, add it to each command: `safepasta cloak notes.txt --word "Acme Corp"`.
- Some files are nothing but secrets: private keys, keystores, password manager exports, browser cookies. Don't open those at all, not even through SafePasta. Ask the user what you need to know.
- Leave `~/.safepasta` alone. It holds the remembered values.

If you do see a real value that got through, don't repeat it. Tell the user its type and where it is, so they can change it.

## When you are done

Tell the user which files you read with placeholders and which file holds the real values again. Say that SafePasta can miss things, rather than promising that nothing sensitive was seen.
