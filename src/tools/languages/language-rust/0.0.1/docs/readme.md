# Rust language

Checks Rust files as you type. It shows nothing of its own and keeps no document: it gives the editor of every `.rs` file a language service, [rust-analyzer](https://rust-analyzer.github.io/) of the Rust project, which runs on the computer Plicea runs on.

![The settings of the Rust language: the rust-analyzer program, with the offer to download and install it](rust-language-settings.png)

## What it does

- What is wrong in a file is underlined in the text and listed in **Problems** while you type, with the file and the line, and found by "Rust". Rest the pointer on what is underlined to read what is wrong.
- Rest the pointer on a name, or press Ctrl+Q, to read what it is.
- Names are offered while you type and with Ctrl+Space; Enter or Tab puts the chosen one in.
- Go to Definition (Ctrl+B, or a click with Ctrl held) opens where a name is defined, Find Usages (Alt+F7) lists where it is used, and Back (Ctrl+Alt+Left) returns to where you were.
- Rename in Code (Shift+F6) gives the name at the cursor another name in every file that uses it: you type the new name, see the files that change, and confirm. All of them change or none, and one Undo takes it back.
- The status bar names the language of the file you look at, and says where its language service is starting, not installed, switched off, stopped or waiting for the project to be trusted. Its menu says why, restarts it and opens these settings.
- The agent can ask what a name is, where it is defined, where it is used and what is wrong in a file.
- The language service starts when the first of its files is opened, and is stopped when none was shown for a while. It starts again by itself.

## Trusting a project

![Plicea asks whether the project is trusted before the Rust language service starts](rust-language-trust.png)

rust-analyzer builds parts of the project it opens to understand it: it runs the build scripts and the procedural macros of the project and of the crates it uses. That is code of the project, running on your computer as you. So it starts only in a project you trust.

- The first time you open one of its files in a project, Plicea asks **Trust this project?**, with what trusting allows. **Trust Project** starts the language service; **Not Now** leaves the file as plain text, with nothing started.
- A project you made on this computer with the New Project wizard is trusted from the start. One you cloned, copied or opened from elsewhere is not.
- Your answer is kept for you on this computer, outside the project, so a project cannot say that it is trusted.
- The menu of the language in the status bar has **Trust Project** and **Stop Trusting Project**. Taking the trust back stops the language service.
- The agent cannot trust a project for you.

## Settings

Open **Settings > Tools** and the row **Rust language**.

- **rust-analyzer program**: the rust-analyzer program, by its whole path or that of the folder it is in. Left empty, rust-analyzer is looked for on the PATH. Under the field Plicea says which one it found, with its version. Only you or the host instance set it, never a project or a workspace.
- **Check Rust files**: switched off, Rust files are not checked and the language service is not started.
- **Minutes kept when unused**: how long the language service is kept after the last Rust file was closed. Left empty, it is 10 minutes.
- **Color scheme**: the colors these files have in the text editor, from the color schemes of IntelliJ IDEA: Light in the light theme and Islands Dark in the dark one, unless you choose another. You change how an element looks, duplicate, rename or delete a scheme, take back what you changed, and import or export a scheme as an IntelliJ IDEA color scheme file (`.icls`). The colors hold with the checking switched off too.

## Installing rust-analyzer

Where rust-analyzer is not on the computer, the settings say so and offer **Download and install**. The text beside the button names what is downloaded: rust-analyzer, its version, its publisher the Rust project, its licence (MIT or Apache-2.0), its size and the host it comes from. Nothing is downloaded before you press the button.

- The download shows how far it is, and **Cancel** stops it. A download that was cancelled or failed leaves nothing behind.
- The file is held to the checksum its publisher gave. A file that differs is not installed.
- It is installed in Plicea's own data folder, for Plicea alone: nothing on the PATH or elsewhere on the computer changes.
- **Remove** takes it away again.

rust-analyzer reads a project with Rust's own tools, cargo and rustc. Those are installed for you and change your computer, so Plicea offers no button for them: where cargo is not on the PATH, the settings and the status bar say so and name [rustup.rs](https://rustup.rs), where Rust is installed from.

A Plicea that may not reach the network, or runs on a system rust-analyzer is not published for, names where to get it instead of offering the button.

## Where it runs

Only where Plicea runs as a program on a computer. The online version of Plicea starts no programs, so Rust files are not checked there: the status bar says that the language needs Plicea on your own computer.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
