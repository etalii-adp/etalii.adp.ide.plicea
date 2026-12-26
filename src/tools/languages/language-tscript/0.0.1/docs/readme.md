# TypeScript language

Checks TypeScript and JavaScript files as you type. It shows nothing of its own and keeps no document: it gives the editor of every `.ts`, `.tsx`, `.mts`, `.cts`, `.js` and `.jsx` file a language service, [TypeScript](https://www.typescriptlang.org/)'s own program `tsc` of version 7 or later, which runs on the computer Plicea runs on.

![The settings of the TypeScript language: the tsc program, with the offer to download and install it](tscript-language-settings.png)

## What it does

- What is wrong in a file is underlined in the text and listed in **Problems** while you type, with the file and the line, and found by "TypeScript". Rest the pointer on what is underlined to read what is wrong.
- Rest the pointer on a name, or press Ctrl+Q, to read what it is.
- Names are offered while you type and with Ctrl+Space; Enter or Tab puts the chosen one in.
- Go to Definition (Ctrl+B, or a click with Ctrl held) opens where a name is defined, Find Usages (Alt+F7) lists where it is used, and Back (Ctrl+Alt+Left) returns to where you were.
- Rename in Code (Shift+F6) gives the name at the cursor another name in every file that uses it: you type the new name, see the files that change, and confirm. All of them change or none, and one Undo takes it back.
- The status bar names the language of the file you look at, and says where its language service is starting, not installed, switched off, stopped. Its menu says why, restarts it and opens these settings.
- The agent can ask what a name is, where it is defined, where it is used and what is wrong in a file.
- The language service starts when the first of its files is opened, and is stopped when none was shown for a while. It starts again by itself.
- What it finds is what the project's own `tsconfig.json` asks for, so it agrees with a build of the project. It reads the files of a project and runs none of them, so it asks for no trust.

## Settings

Open **Settings > Tools** and the row **TypeScript language**.

- **tsc program**: the tsc program of TypeScript 7 or later, by its whole path or that of the folder it is in. Left empty, tsc is looked for on the PATH. Under the field Plicea says which tsc it found, with its version. An older TypeScript is no language service and is not taken. Only you or the host instance set it, never a project or a workspace.
- **Check TypeScript files**: switched off, the files are not checked and the language service is not started.
- **Minutes kept when unused**: how long the language service is kept after the last of its files was closed. Left empty, it is 10 minutes.
- **Color scheme**: the colors these files have in the text editor, from the color schemes of IntelliJ IDEA: Light in the light theme and Islands Dark in the dark one, unless you choose another. You change how an element looks, duplicate, rename or delete a scheme, take back what you changed, and import or export a scheme as an IntelliJ IDEA color scheme file (`.icls`). The colors hold with the checking switched off too.

## Installing TypeScript

Where TypeScript is not on the computer, the settings say so and offer **Download and install**. The text beside the button names what is downloaded: TypeScript, its version, its publisher Microsoft, its licence (Apache-2.0), its size and the host it comes from. Nothing is downloaded before you press the button.

- The download shows how far it is, and **Cancel** stops it. A download that was cancelled or failed leaves nothing behind.
- The file is held to the checksum its publisher gave. A file that differs is not installed.
- It is installed in Plicea's own data folder, for Plicea alone: nothing on the PATH or elsewhere on the computer changes.
- **Remove** takes it away again.

A Plicea that may not reach the network, or runs on a system TypeScript is not published for, names where to get it instead of offering the button.

## Where it runs

Only where Plicea runs as a program on a computer. The online version of Plicea starts no programs, so TypeScript and JavaScript files are not checked there: the status bar says that the language needs Plicea on your own computer.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
