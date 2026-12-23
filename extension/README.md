# SafePasta for VS Code

Copy code, logs and config files for ChatGPT, Claude or any other AI **without your keys, passwords and personal data**, then paste the answer back with the real values in place.

1. Select some text and press `Ctrl+Alt+Shift+M` (`Cmd+Alt+Shift+M` on macOS). With nothing selected, it copies the whole file.
2. Paste it into your AI. It sees `[PASSWORD_1]` instead of your password.
3. Copy the AI's answer and press `Ctrl+Alt+Shift+U` in the editor. Your real values are back.

Both are in the right-click menu too, and **Copy Terminal Selection for AI** does the same for terminal output.

## More commands

- **Check This File for Secrets** marks everything SafePasta would hide.
- **Always Hide the Selected Text** remembers a name, a company or a project.
- **Forget Remembered Values** clears everything now.

## Good to know

- Nothing leaves your computer. Real values are kept in memory only and are gone when VS Code closes.
- **It will miss things.** It doesn't recognise names, street addresses or a secret with no clue around it. Read the text before you send it.
- It can't stop an AI assistant inside VS Code from opening your files by itself. It protects what you copy.

[Try it in your browser](https://rabah-boucenna.github.io/safepasta/) or [see the code](https://github.com/Rabah-boucenna/safepasta).
