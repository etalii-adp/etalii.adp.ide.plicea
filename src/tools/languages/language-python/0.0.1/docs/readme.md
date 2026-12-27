# Python language

Checks Python files as you type. It shows nothing of its own and keeps no document: it gives the editor of every `.py` and `.pyi` file a language service, [ty](https://docs.astral.sh/ty/) by Astral, which runs on the computer Plicea runs on.

![The settings of the Python language: the ty program, with the offer to download and install it](python-language-settings.png)

## What it does

- What is wrong in a Python file is underlined in the text and listed in **Problems** while you type, with the file and the line, and found by "Python". Rest the pointer on what is underlined to read what is wrong.
- Rest the pointer on a name, or press Ctrl+Q, to read what it is.
- Names are offered while you type and with Ctrl+Space; Enter or Tab puts the chosen one in.
- Go to Definition (Ctrl+B, or a click with Ctrl held) opens where a name is defined, Find Usages (Alt+F7) lists where it is used, and Back (Ctrl+Alt+Left) returns to where you were.
- Rename in Code (Shift+F6) gives the name at the cursor another name in every file that uses it: you type the new name, see the files that change, and confirm. All of them change or none, and one Undo takes it back.
- The status bar names the language of the file you look at, and says where its language service is starting, not installed, switched off or stopped. Its menu says why, restarts it and opens these settings.
- The agent can ask what a name is, where it is defined, where it is used and what is wrong in a file.
- The language service starts when the first Python file is opened, and is stopped when none was shown for a while. It starts again by itself.

## Settings

Open **Settings > Tools** and the row **Python language**.

- **ty program**: the ty program, by its whole path or that of the folder it is in. Left empty, ty is looked for on the PATH. Under the field Plicea says which ty it found, with its version. Only you or the host instance set it, never a project or a workspace.
- **Check Python files**: switched off, Python files are not checked and the language service is not started.
- **Minutes kept when unused**: how long the language service is kept after the last Python file was closed. Left empty, it is 10 minutes.
- **Color scheme**: the colors these files have in the text editor, from the color schemes of IntelliJ IDEA: Light in the light theme and Islands Dark in the dark one, unless you choose another. You change how an element looks, duplicate, rename or delete a scheme, take back what you changed, and import or export a scheme as an IntelliJ IDEA color scheme file (`.icls`). The colors hold with the checking switched off too.

## Installing ty

Where ty is not on the computer, the settings say so and offer **Download and install**. The text beside the button names what is downloaded: ty, its version, its publisher Astral, its licence (MIT), its size and the host it comes from. Nothing is downloaded before you press the button.

- The download shows how far it is, and **Cancel** stops it. A download that was cancelled or failed leaves nothing behind.
- The file is held to the SHA-256 its publisher gave. A file that differs is not installed.
- ty is installed in Plicea's own data folder, for Plicea alone: nothing on the PATH or elsewhere on the computer changes.
- **Remove** takes an installed ty away again.

A Plicea that may not reach the network, or runs on a system ty is not published for, names where to get ty instead of offering the button.

## Where it runs

Only where Plicea runs as a program on a computer. The online version of Plicea starts no programs, so Python files are not checked there: the status bar says that the language needs Plicea on your own computer.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
