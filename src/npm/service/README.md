# @etalii/adp-plicea-service

Plicea, where every context unfolds, as a service: the program of a Plicea workspace, which works on the files of your own git repositories and serves Plicea's user portal and administration portal to your browser.

It needs **Node.js 22 or newer** and **git 2.38 or newer** (`git --version` says which one you have).

```
npx @etalii/adp-plicea-service ~/git/my-repository
```

Name the folder of a repository you cloned, or nothing to start on the folder you are in. The program says where it can be reached and what its start code is, and opens your browser. Set up the administration portal once, then make your own account at the user portal. Ctrl+C stops it.

Installed for good, it is the command `adp-plicea-service` (or `plicea-service`):

```
npm install --global @etalii/adp-plicea-service
plicea-service ~/git/my-repository
```

| Argument | What it does |
|---|---|
| `[folder]` | The folder it starts on: a folder that holds a project opens that project, any other lists the projects in it |
| `--port <number>` | The port of the user portal (4850, or the next free one) |
| `--admin-port <number>` | The port of the administration portal (the first free one after the user portal's) |
| `--admin-on-user-port` | Both portals on one port, where a proxy in front of it reaches one port alone |
| `--no-open` | Opens no browser |
| `--version` | Says which version it is |

`@etalii/adp-plicea-service@next` is the latest preview. The desktop app is `npx @etalii/plicea`. Everything else, such as hosting Plicea for others behind a proxy or in a container, is on [plicea.net](https://plicea.net/docs/installation/).

Licensed under the Apache License 2.0.
