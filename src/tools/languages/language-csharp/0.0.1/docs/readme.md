# C# language

Checks C# files as you type. It shows nothing of its own and keeps no document: it gives the editor of every `.cs` file a language service, the [Roslyn language server](https://www.nuget.org/packages/roslyn-language-server) by Microsoft, which runs on the .NET runtime of the computer Plicea runs on. The language server is one its publisher still calls a preview, so this tool is tagged **preview**.

![The settings of the C# language: the Roslyn language server and the .NET runtime, each with the offer to download and install it](csharp-language-settings.png)

## What it does

- What is wrong in a file is underlined in the text and listed in **Problems** while you type, with the file and the line, and found by "C#". An error has a red wave under it, a warning a yellow one and a remark a green one; a hint is a short dotted line, what is not needed, as a using nothing uses, is faded, and what should not be used any more is struck through. Rest the pointer on such a place to read everything that was found there, each with the rule that found it.
- Show Context Actions (Alt+Enter, the first line of the right-click menu, or a link under what the pointer rests on) lists what the language service offers to do at the cursor: the ways to put a finding right, as removing an unused variable or adding a missing using, and other changes of the code. A way that has several forms, as one for this file, its project or the solution, opens a submenu. The chosen one is applied as one step, which one Undo takes back. Alt+Shift+Enter applies the first without the list.
- Findings are asked for once the solution was read, so a using is not called unnecessary before the language service knows what uses it.
- Rest the pointer on a name, or press Ctrl+Q, to read what it is.
- Names are offered while you type and with Ctrl+Space; Enter or Tab puts the chosen one in.
- Go to Definition (Ctrl+B, or a click with Ctrl held) opens where a name is defined, Find Usages (Alt+F7) lists where it is used, and Back (Ctrl+Alt+Left) returns to where you were.
- Rename in Code (Shift+F6) gives the name at the cursor another name in every file that uses it: you type the new name, see the files that change, and confirm. All of them change or none, and one Undo takes it back.
- The status bar names the language of the file you look at, and says where its language service is starting, not installed, switched off, stopped or waiting for the project to be trusted. Its menu says why, restarts it and opens these settings.
- The agent can ask what a name is, where it is defined, where it is used and what is wrong in a file, list the ways to put a place right and apply one.
- The language service starts when the first of its files is opened, and is stopped when none was shown for a while. It starts again by itself.
- It opens the solution in the project's folder (`.slnx` or `.sln`), or else the C# projects in its folders, so what it finds agrees with a build.
- It is started with its reports of use to its publisher switched off.

## Trusting a project

The Roslyn language server loads a solution and its projects as a build does, with MSBuild, which runs what the project files say, and it runs the source generators and analyzers the projects name. That is code of the project, running on your computer as you. So it starts only in a project you trust.

- The first time you open one of its files in a project, Plicea asks **Trust this project?**, with what trusting allows. **Trust Project** starts the language service; **Not Now** leaves the file as plain text, with nothing started.
- A project you made on this computer with the New Project wizard is trusted from the start. One you cloned, copied or opened from elsewhere is not.
- Your answer is kept for you on this computer, outside the project, so a project cannot say that it is trusted.
- The menu of the language in the status bar has **Trust Project** and **Stop Trusting Project**. Taking the trust back stops the language service.
- The agent cannot trust a project for you.

## Settings

Open **Settings > Tools** and the row **C# language**.

- **Roslyn language server program**: the `roslyn-language-server` program, by its whole path or that of the folder it is in. Left empty, it is looked for on the PATH. Under the field Plicea says which one it found, with its version. Only you or the host instance set it, never a project or a workspace.
- **.NET runtime**: the `dotnet` program of the .NET 10 runtime the language server runs on, by its whole path or that of the folder it is in. Left empty, dotnet is looked for on the PATH. Only you or the host instance set it.
- **Check C# files**: switched off, C# files are not checked and the language service is not started.
- **Minutes kept when unused**: how long the language service is kept after the last C# file was closed. Left empty, it is 10 minutes.
- **Color scheme**: the colors these files have in the text editor, from the color schemes of IntelliJ IDEA: Light in the light theme and Islands Dark in the dark one, unless you choose another. You change how an element looks, duplicate, rename or delete a scheme, take back what you changed, and import or export a scheme as an IntelliJ IDEA color scheme file (`.icls`). The colors hold with the checking switched off too.

## Installing the language server and the runtime

Each of the two has a button of its own, under its setting.

Where the Roslyn language server is not on the computer, the settings say so and offer **Download and install**. The text beside the button names what is downloaded: the Roslyn language server, its version, its publisher Microsoft, its licence (MIT), its size and the host it comes from. Nothing is downloaded before you press the button.

- The download shows how far it is, and **Cancel** stops it. A download that was cancelled or failed leaves nothing behind.
- The file is held to the checksum its publisher gave. A file that differs is not installed.
- It is installed in Plicea's own data folder, for Plicea alone: nothing on the PATH or elsewhere on the computer changes.
- **Remove** takes it away again.

The .NET runtime is offered the same way under its own setting, held to the SHA-512 Microsoft states for it. Its publisher states no size, so the text beside the button names none. Loading a project also needs the .NET SDK, which is installed for the whole computer: Plicea offers no button for it and names where it is found.

A Plicea that may not reach the network, or runs on a system the Roslyn language server is not published for, names where to get it instead of offering the button.

## Where it runs

Only where Plicea runs as a program on a computer. The online version of Plicea starts no programs, so C# files are not checked there: the status bar says that the language needs Plicea on your own computer.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
