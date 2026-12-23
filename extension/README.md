# SafePasta for VS Code

Copy code, logs and config files for ChatGPT, Claude or any other AI **without your keys, passwords and personal data**, then paste the answer back with the real values in place.

![Animation: a file with secrets is copied, an AI answers using placeholders, and the real values come back when the answer is pasted](https://raw.githubusercontent.com/Rabah-boucenna/safepasta/main/docs/vscode-demo.gif)

**Free, open source and offline.** No account, no API key, nothing to set up.

## How to use it

1. Select some text and press `Ctrl+Alt+Shift+M` (`Cmd+Alt+Shift+M` on macOS). With nothing selected, it copies the whole file.
2. Paste it into your AI. It sees `[PASSWORD_1]` instead of your password.
3. Copy the AI's answer and press `Ctrl+Alt+Shift+U` in the editor. Your real values are back.

Both are in the right-click menu too, and **Copy Terminal Selection for AI** does the same for terminal output.

## What it hides

- **Secrets:** API keys and tokens from more than 25 services, private keys, JWTs, and passwords in config files, URLs and commands.
- **Personal data:** emails, phone numbers, card numbers, IBANs, IP addresses, the user name in file paths, and ID numbers from seven countries.
- **Your own words:** names, your company or a project, once you add them.

## More commands

Press `Ctrl+Shift+P` and type `SafePasta`:

- **Check This File for Secrets** marks everything SafePasta would hide.
- **Always Hide the Selected Text** remembers a name, a company or a project.
- **Forget Remembered Values** clears everything now.

## Good to know

- Nothing leaves your computer. Real values are kept in memory only and are gone when VS Code closes.
- **It will miss things.** It doesn't recognise names, street addresses or a secret with no clue around it. Read the text before you send it.
- It can't stop an AI assistant inside VS Code from opening your files by itself. It protects what you copy.

## More

[Try it in your browser](https://rabah-boucenna.github.io/safepasta/), [see the code](https://github.com/Rabah-boucenna/safepasta) or [report something it missed](https://github.com/Rabah-boucenna/safepasta/issues). There is also a [Windows app](https://github.com/Rabah-boucenna/safepasta/releases/latest) that works in every program and covers secrets in screenshots.
