# The system tools

A tool reaches Plicea through the system tools of the IDE, `src/tools/ide/ide-*/`, and never through the core (etalii.adp spec 116). A system tool has no kind and cannot be taken away. Each one offers faces:

- a member of the host the page hands a tool (`host.<member>`, `src/core/client/common/tool/contract.ts`);
- a public face that a tool imports: `public.ts` for both sides, `client/public.ts` for the page, `service/public.ts` for the backend and `disk/public.ts` for the form on disk.

A tool names every system tool it reaches in its `needs` (`src/core/platform/kind.ts`, `ToolNeed`), and `test/unit/tool-interface.test.ts` holds the two to each other. A tool that imports a public face needs that tool; it cannot be optional, because the code does not run without it. Every system tool is at version 0.0.1, the version Plicea comes with (`COMES_WITH` in `src/core/loader/loaded.ts`). A loaded version of a tool that needs another version of a system tool is refused before its code runs.

`scripts/checks.mjs` refuses an import of the core by a tool. The exceptions are the tools' contracts and the composition root, listed with their reasons in `scripts/checks.boundary.json`. It also refuses an import of a tool by the core outside that composition root.

| System tool | On the page | On the backend and on disk | What it took over |
| --- | --- | --- | --- |
| `ide-shell` | `host.shell`: menus, dialogs, notices, opening, drawing again, the Edit menu, the clipboard | | the page's frame |
| `ide-hierarchy` | `host.hierarchy` | `disk/public.ts`: a document's identity and the rules of a project. `service/public.ts`: the same, plus the views of an item, the merge of a text, the storage's backend, texts, changes, ids and root files | `core/disk/identity`, `rules`, `views`, `merge-text` |
| `ide-properties` | `host.properties`, the Properties tool window | | |
| `ide-toolbox` | `host.toolbox`, the Toolbox tool window | | |
| `ide-problems` | `host.problems`, the Problems tool window | | errors and warnings in notices |
| `ide-agent` | the Agent tool window | a tool whose service gives `agent` needs it | |
| `ide-git` | the Git tool window; `client/public.ts` for ide-commit | `service/public.ts`: git's runners of the program (branches, changes, changelists, shelves, history, remotes, conflicts); only the program loads it | `core/git/program/*` |
| `ide-commit` | the Commit tool window | | |
| `ide-collaboration` | `host.collaboration`; `client/public.ts`: the sharing engine (protocol, link, wire, guest, host) for collaborate | `public.ts`: the shape of a shared document, its patches, the canvas of a sharing tool | `core/storage/collaborate/*` |
| `ide-symbols` | `host.symbols`; `client/public.ts`: `ico` | | the icons, menu icons, icon picker and icon colours |
| `ide-settings` | `host.settings`: what holds of a tool's setting on the levels of the project | `disk/public.ts` and `service/public.ts`: the sections and lines of a settings file | `core/disk/settings` |
| `ide-io` | | `service/public.ts`: `files.real`, `files.about` and `files.read`, only for an absolute path with no `..` step, and nothing writes. `processesOf(tool).run(command, args, { root, cwd })` runs only a command the tool declares in `io.commands` of its `tool.ts`, with its arguments as a list, no shell, in a folder inside the root; `env` adds to its environment and `path` names folders that come first on its PATH. `processesOf(tool).locate(command)` says where such a command is on the PATH. `networkOf(tool).ask(address)` asks only a host the tool declares in `io.hosts`, over https alone. `callsOf(tool)` is for a tool that declares `io.anyHost`: `call` sends an HTTP request to any host and `open` opens a WebSocket, a TCP connection or a UDP socket, for as long as the call that asked runs. A program on a person's own computer offers all three; a deployment that others reach runs no commands unless `ADP_TOOL_PROCESSES=on`; the online version loads none of it | `node:fs`, `node:child_process` and `fetch` in a tool |
| `ide-administration` | `host.administration`, offered on the administration portal alone (accounts, locking, e-mail) | `disk/public.ts`: the facts of a repository of a data folder | `host.capability(...)`, `HostAccounts` |
| `ide-links` | `host.links`: the Link entry of a tool's context menu, with the other documents a linked item is in under it; its page part adds Edit › Link › Find Potential Duplicates and draws both dialogs | `service/serve.ts`: the project's index of which documents hold each id, kept in the program's data folder, and the messages that keep linked items alike, through `StoreHost.links`; a tool whose service gives `items` needs it | |
| `ide-debug` | `host.debug`: `start` takes a `DebugConnection` a tool made to its debugger, which the IDE asks in its own words (breakpoints, threads, frames, scopes, variables, the steps); its page part draws the Debug tool window and the breakpoints beside the lines of the code editor for the files whose endings a kind names in `debugs`, kept per project in the browser | which debugger runs and how a program starts under it is the tool's own (the .NET tools: netcoredbg over the Debug Adapter Protocol, `library-dotnet/dap.ts`, `debug-calls.ts`, `client/debug.ts`) | |
| `ide-language` | | `public.ts`: `languageCalls(said)` makes the calls of a language tool for the language it says (`LanguageSaid`: its name, the endings of its files, and its language service, a program or one built in), the same for every language: the text of the files a page shows (`opened`, `typed`, `closed`), what a language service says of a place (`describe`, `complete`, `definition`, `uses`), `findings`, `state` and `restart`. It keeps one session for each project and language (`sessions.ts`), speaks the Language Server Protocol with a program (`lsp.ts`, on ide-debug's framing), and tells what was found to the Problems through `ToolServiceHost.found` | which language, which files and which program is the language tool's own, a tool without a kind that names the endings it serves in `named.serves` |

The tool kit (`src/core/client/common/tool/kit.ts`) is what every tool draws with. It takes the page's primitives (elements, dragging, keys, popups) from `src/core/client/common/page-base/` alone, which `scripts/checks.mjs` holds; page-base is part of the kit and has no version of its own. It no longer passes on the storage; only the page sides of `ide-git` and `ide-commit` read `storage/text`, `remotes`, `changes` and `backend` directly.

What a tool package takes from the modules Plicea lends is written in its `tool.json` (`imports`), and is checked when the package loads ([tools.md](tools.md)).

These are not built yet:
- the built-in tools as packages.
