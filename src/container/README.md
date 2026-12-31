# Plicea {{version}}: the download to host

Plicea, where every context unfolds. This folder is the whole program of a real Plicea workspace: `adp-workspace.mjs` is one file with every page inside it, and it needs nothing else from this folder. It serves the pages, keeps its own accounts, and reads and writes the files of clones of git repositories with the git of the computer it runs on. Nothing it keeps is sent anywhere.

What it needs:

- Node.js 22 or newer. `node --version` says which one there is.
- git 2.38 or newer. `git --version` says which one there is.

## On your own computer

In a terminal (PowerShell on Windows, Terminal on macOS, a shell on Linux), in this folder:

```text
node adp-workspace.mjs C:\git\my-repository
```

Name the folder of a clone of yours, as your computer names it (`~/git/my-repository` on macOS or Linux), or nothing to start on the folder the terminal is in. The first time, the program says where it is set up and what its start code is, and opens your browser there:

```text
Plicea workspace
  Set up      http://127.0.0.1:4851/admin/
  Users       http://127.0.0.1:4850/
  Start code  7K4M-2QXD   (asked for when the portal is set up, an account is made or a password is set)
  The user portal opens once the administration portal is set up.
  Stop with Ctrl+C
```

Set it up once (a name and a password for the administrator, and the data folder), then make your account at the user portal. Ctrl+C stops the program; the same command starts it again. The start code is new at every start and is only ever shown in the terminal.

| Argument | What it does |
|---|---|
| `[folder]` | The folder it is started on: a folder that holds a project opens that project, any other lists the projects |
| `--root <folder>` | The project's root folder, from the root of the repository, where it is not the folder itself |
| `--port <number>` | The port of the user portal (4850, or the next free one) |
| `--admin-port <number>` | The port of the administration portal (the first free one after the user portal's) |
| `--admin-on-user-port` | Both portals on one port, where a proxy in front of it reaches one port alone |
| `--no-open` | Opens no browser |

## As one command on Windows

The same program comes as one executable for Windows, with Node.js inside it, so only git is needed: `plicea-service-{{version}}-win-x64.exe` of the release, or with winget, which installs git with it where there is none:

```text
winget install EtAlii.Adp.Plicea.Service
plicea-service C:\git\my-repository
```

`EtAlii.Adp.Plicea.Service.Preview` has the previews. It takes the arguments above, and `plicea-service --version` says which version it is.

## With npm

With Node.js 22 or newer, on any system, the same program is the npm package `@etalii/adp-plicea-service`, which takes the arguments above:

```text
npx @etalii/adp-plicea-service C:\git\my-repository
```

`npm install --global @etalii/adp-plicea-service` keeps it as the command `plicea-service`, and `@next` after the name gives the previews.

## On a server, behind a proxy

On its own, the program answers the computer it runs on alone: it listens on `127.0.0.1` and answers only requests for its own address. To host it for others, put a proxy that signs people in (HTTPS, and who may reach it) in front of it, and tell the program where it is reached with these variables:

| Variable | What it says |
|---|---|
| `PLICEA_BIND_ADDRESS` | The IP address it listens on, as `0.0.0.0` in a container |
| `PLICEA_PUBLIC_URL` | The address people open, as `https://plicea.example.org/`; its host and origin are trusted by themselves |
| `PLICEA_TRUSTED_HOSTS` | Further host names a request may name, comma-separated, as `host` or `host:port` |
| `PLICEA_TRUSTED_ORIGINS` | Further origins a page may open its connection from, as `https://plicea.example.org` |
| `PLICEA_DATA_FOLDER`, `PLICEA_SETTINGS_FOLDER` | Whole paths where it keeps accounts, sign-ins and settings, in place of the system's folders |
| `PLICEA_COLLABORATE_RELAYS`, `PLICEA_COLLABORATE_STUN`, `PLICEA_COLLABORATE_TURN`, `PLICEA_COLLABORATE_TURN_SECRET` | What a shared drawing connects through, where a person set nothing |

Who makes an account is still asked for the start code, which only the program's output shows, so a person who can read that output is the one who lets others in. Give each person a program of their own, in a container of their own, where you can.

## In a container

This folder holds a `Dockerfile`. In this folder:

```text
docker build -t plicea .
docker run --name plicea -p 4850:4850 -p 4851:4851 -v plicea-data:/data -v C:\git:/workspace plicea
docker logs plicea
```

The logs show the start code and the addresses. Open `http://localhost:4851/admin/` to set it up, with `/data/portal` as the data folder, and `http://localhost:4850/` for the user portal. Publish the ports under the same numbers, or set `PLICEA_PUBLIC_URL` (or `PLICEA_TRUSTED_HOSTS`) to the address people open, since it answers no other. The folders of your clones are under `/workspace` in the container; where git there says a folder is owned by someone else, add `-e GIT_CONFIG_COUNT=1 -e GIT_CONFIG_KEY_0=safe.directory -e GIT_CONFIG_VALUE_0=*`.

## More

- Plicea online, with example data and no program behind it: https://plicea.net/
- The source, and how the program works: https://github.com/etalii-adp/etalii.adp.ide.plicea
- License: Apache License 2.0, in `LICENSE`.
