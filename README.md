# etalii.adp.ide.plicea: Plicea, where every context unfolds

[![Build](https://github.com/etalii-adp/etalii.adp.ide.plicea/actions/workflows/build.yml/badge.svg?branch=develop)](https://github.com/etalii-adp/etalii.adp.ide.plicea/actions/workflows/build.yml?query=branch%3Adevelop)

Plicea is a host of ADP, and the name its pages show. It lived in etalii.adp's folder `hosts/_experiments/hosted` until 6 December 2026 and has its own repository since, with its history ([spec 103](https://github.com/etalii-adp/etalii.adp/tree/develop/specs/103-plicea-website)). Its package is `plicea`, what a browser keeps of it is under `plicea-`, and what a browser kept under the names from before (`adp-hosted-`) is moved over by the first page that loads; the jobs of its Build workflow are `plicea (...)` and `plicea-large`. Its specifications stay in [etalii.adp](https://github.com/etalii-adp/etalii.adp) under `specs/`, and the website at plicea.net is published from [etalii.adp.ide.plicea.site](https://github.com/etalii-adp/etalii.adp.ide.plicea.site). A pull request number in a commit message from before the move ("Merge pull request #1053 …") is one of [etalii.adp](https://github.com/etalii-adp/etalii.adp/pulls), not of this repository.

A solution's knowledge lives in many places at once: documents and wikis, diagrams and tickets, spreadsheets, repositories, and the memories of the people who built it. Plicea gathers all of it into one hierarchy that everyone works in, people and agents alike: requirements, designs, decisions, code and knowledge each have their place, described in the same consistent form, and each part opens in the specialized ADP tool made for it. With the context unfolded, connections appear that no single tool could show, so a team can decide where the solution goes next. Plicea is one of ADP's hosts, and the one built around the tools; a whole solution, from a small application to a platform, is designed and developed in it as one hierarchy. It comes in two forms that are one set of pages. The online version, which is what is online, has no service behind it: the pages ask a storage for everything they show, and the storage they use there lives in the page and starts from example data ("Atlas Platform", a platform for an energy utility). A real workspace is the same pages on a person's own computer, on the files of a clone of a git repository and with the git of that computer; [specs/096-hosted-real-files-git](https://github.com/etalii-adp/etalii.adp/blob/develop/specs/096-hosted-real-files-git/hosted-real-files-git.spec.md) specifies it, and [Start a real workspace](#start-a-real-workspace) says how one is started.

The pages are written in TypeScript and built into `dist/pages/`. With Node.js 22 or newer:

```
npm install
npm run check
npm start
```

`npm run check` writes the code of the storage contract, reads the example data from its YAML files, checks the types and builds the pages; `npm start` serves `dist/pages/` at `http://localhost:8080/`. The pages are modules, which a browser loads from a server and not straight from disk. `npm test` runs the tests (see [Tests](#tests)).

`npm run service` starts the program that serves the same pages on a person's own computer to its browser, and `npm run application` starts the same program in the window of the desktop app (`src/desktop/run.mjs`, which installs Electron in `src/desktop/` the first time); both build what is behind first and take a folder after `--`. The program has accounts and a sign-in of its own (see [The program](docs/program.md#the-program)). It lists the folders a person opened as projects, shows what is in them (the hierarchy as the project's own files hold it, and each document as its text), changes their files, and commits what was changed with the git of the computer.

## Downloads

The Build workflow makes three outputs of every change to `develop`:

| Output | What it is | Where it is |
|---|---|---|
| The online version of Plicea | The pages with the example data and no program behind them | [plicea.net](https://plicea.net/), published by [etalii.adp.ide.plicea.site](https://github.com/etalii-adp/etalii.adp.ide.plicea.site) after the `publish` job |
| The download to host | The program of a real workspace as one file, its README and a `Dockerfile` ([src/container/README.md](src/container/README.md)), as `plicea-<version>.zip` and `.tar.gz` | The artifact `plicea-hostable` of the Build run |
| The desktop app | The program in a window of its own, with an installer for Windows, disk images for macOS and an AppImage for Linux ([src/desktop/README.md](src/desktop/README.md)) | The artifacts `plicea-desktop-windows`, `-macos` and `-linux` of the Build run |
| The npm packages | `@etalii/adp-plicea-service` (the program, `npx @etalii/adp-plicea-service [folder]`), `@etalii/adp-plicea-desktop` (the desktop app started in Electron) and `@etalii/plicea` (`npx @etalii/plicea [folder]`, a short name for the desktop app) ([src/npm/README.md](src/npm/README.md)) | The artifact `npm-packages` of the Build run, and [npm](https://www.npmjs.com/package/@etalii/plicea) for a release |

A tag `vX.Y.Z` on `develop` makes a GitHub release of that version with the download to host and the desktop app attached (`.github/workflows/release.yml`), submits them to winget and publishes the npm packages, a release under the dist-tag `latest` and a preview under `next`. New changes are released as previews: the next patch number after the last release and `-preview.N`, where N counts each further preview of that version (`v0.1.3-preview.1`, then `v0.1.3-preview.2`, after `v0.1.2`). A preview is made a pre-release. Raise `src/desktop/package.json` to the same version first. The version of a run on `develop` is that of `src/desktop/package.json` with `-dev.<run number>`. Both outputs are made by `.github/workflows/outputs.yml`, which starts each of them once before it keeps it. The tag is the one source of the version: `outputs.yml` hands what it worked out to the build as `PLICEA_VERSION`, and a build without it takes what `git describe --tags` says (`0.1.3-preview.2-4-g1a2b3c4`, `-dirty` for a working tree with changes), else `src/desktop/package.json`'s version with `-dev`. The build writes it into the pages and the program (`src/core/service/version.ts`), where Help, About Plicea shows it (with the start page's picture, where it runs, and a link to the page `docs/open-source/` that lists every third-party package with its website, license and version, which the build writes from what Plicea is made of), the program says it in its start lines and with `--version`, the download has it in `VERSION` and the desktop app in Help, Start Code and Addresses.

## Start a real workspace

A real workspace is this IDE on your own computer, on the files of a clone of a git repository. Nothing leaves the computer. The first start takes a few minutes, most of it one build.

What is needed:

- git 2.38 or newer. `git --version` says which one there is. Where the program finds none, it says so when it starts, and the administration portal offers to install it (Settings, Git: "Download and Install" on Windows and macOS) or takes the path of one.
- Node.js 22 or newer, which brings `npm`. `node --version` says which one there is.
- A clone of [etalii-adp/etalii.adp](https://github.com/etalii-adp/etalii.adp), with `git clone https://github.com/etalii-adp/etalii.adp.git`.
- On Windows, where PowerShell answers `npm` with "running scripts is disabled on this system": type `npm.cmd` where these steps say `npm`, or allow scripts for your account once with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

Then, in a terminal (PowerShell on Windows, Terminal on macOS, a shell on Linux):

1. Go to the clone:

   ```text
   cd etalii.adp.ide.plicea
   ```

2. Start it on the example project:

   ```text
   npm run service -- examples/atlas-platform
   ```

   Or, in a window of its own as the desktop app: `npm run application -- examples/atlas-platform`. The first time this installs what the build needs and builds the pages and the program. After that it starts at once, and after a pull that brought other sources it builds them again by itself, saying so.

3. The first time on a computer the program is not set up yet. It says where it is set up, which project it opens afterwards and what its start code is, and opens your browser there:

   ```text
   Plicea workspace
     Set up      http://127.0.0.1:4850/admin/
     Project     C:\git\adp\etalii.adp.ide.plicea · examples/atlas-platform · develop
     Start code  7K4M-2QXD   (asked for when the portal is set up, an account is made or a password is set)
     The user portal opens once the administration portal is set up.
     Stop with Ctrl+C
   ```

   Where no browser opens, open the address of the `Set up` line yourself.

4. Set it up, once: a name and a password for the administrator, which you choose, and the data folder, which is filled in and can stay as it is. The start code is filled in already; where it is not, type the one the terminal shows. "Set Up" opens the user portal and shows the administration, which is the data folder in the layout of the IDE; "Open User Portal" of its File menu leads to the user portal.

5. Make your account: your name, an email and a password you choose. The account is of this computer alone: the email is where you sign in with, and nothing is sent to it or anywhere else.

6. Atlas Platform opens in the IDE, from the files of the clone.

Ctrl+C in the terminal stops the program. The same command starts it again. From then on it says `Open` with the address of the user portal, the project it opens and, in an `Admin` line, where the administration portal is, and the browser asks for your email and password.

### A repository of your own

Start it on the folder of a clone of yours, as your computer names it:

```text
npm run service -- C:\git\my-repository
```

- Where that folder holds a project, or exactly one folder below it does, that project opens after signing in. A folder holds a project when it has the `.adp` file of a solution.
- Where it holds none yet, the list of projects opens. "New Project" asks what you are building, and on its last step, "Name and location", the "Location" is a folder of your clone that is not there yet, such as `C:\git\my-repository\design`. "Create Project" writes the project into that folder and opens it. Nothing is committed: the new files are your first change, in the Commit tool window. From then on the same command opens that project.
- "New Project" offers the examples as well, under "Or start from an example": a copy of one is its files, under the name you give it, written into the "Location" and opened. An example that links projects of its own repository, as Atlas Platform links the components it uses, is written as a folder that holds the project, in a folder of its name, and beside it the projects its links lead to, which they then follow as the folder is checked out.
- "Open" on the list of projects opens any other folder that holds a project, and "Clone Repository" clones one from an address first.

[The program](docs/program.md#the-program) says what it does and how, and [What it is not](#what-it-is-not) what to expect of it.

## The pages

| Page | Folder | Shows |
|---|---|---|
| Start | `src/core/client/index.html`, `src/core/client/splash/` | The splash screen, with the way in to the login page, a link to the documentation at plicea.net and a link to ADP's page at etalii.net/adp |
| Login | `src/core/client/login/` | Signing in to a workspace. An email with the password `42!` signs in. Single sign-on and a git provider can be tried as well: each asks, and answers that the workspace has not set it up, so neither leads further. Served by [the program](docs/program.md#the-program) the page offers the email and password only, with "Create your account" and "Forgot your password?" under the form |
| Projects | `src/core/client/projects/` | The projects and assets (repositories that are linked into other projects) on this computer, and the way to the New Project wizard. With the example data only Atlas Platform opens, and every project the wizard made. The projects are under a header per workspace of who is signed in, a named folder of that person's own that holds repositories; the button of a header makes a workspace, renames it and deletes it, and the example's person has one, "Default". Served by the program it lists the folders the person who is signed in opened as projects, those in a folder outside every workspace under "Other folders", and "Open" asks for a folder |
| Admin | `src/core/client/admin/` | The administration portal of [the program](docs/program.md#the-program): its set-up, the administrator's sign-in, and, signed in, the data folder in the shell of the IDE page: the same layout, tool windows and parts, with the tools of this portal, without the Agent and without a canvas. In the online version it opens with no set-up and no sign-in on an example data folder of five users (`examples/administration/`), on a storage in the page: every action works on that data, and nothing is kept |
| New Project | `src/core/client/wizard/` | The New Project wizard, a page of its own between the projects and the IDE |
| IDE | `src/core/client/ide/` (the page: `index.html`, `main.ts`), `src/core/client/common/ide/` (its parts, which the administration portal uses too) | The solution IDE: Explorer, document area with tools and a canvas, Properties, Agent, Problems, Commit and Git |
| Shared view | `src/core/client/collaborate/` | The page a link of a [collaboration](#collaborate-on-a-drawing) opens: it asks a short name and shows the one shared drawing, mind map, causal loop diagram, knowledge table, map view or GeoJSON data, with the Toolbox and the Properties, and nothing else; where an area or a group is shared, the Explorer with the items that are shared and the ones above them |

The pages follow one another as they would in use: the start page leads to the login page, signing in leads to the projects, and opening Atlas Platform leads to the IDE. New Project leads from the projects to the wizard, which leads back with Cancel or Escape, and on to the IDE with the project it made. Signing out, the ADP mark on the login page, and the project and account menus of the IDE lead back. A page that is asked for the same page twice, as by a double click on a project, sets off for it once (`common/nav.ts`), and a page that is sent elsewhere or reloaded while it is on its way, so that the browser cuts the transition between the two pages off, takes that as said and reports no error (`common/boot.ts`).

## What the IDE page shows

What the IDE page shows, tool window by tool window, and how a person works in it. It is described in [docs/ide-page.md](docs/ide-page.md).

## The New Project wizard

New Project, on the projects page, leads to the wizard: a page of its own (`src/core/client/wizard/`), in a panel as that of the projects, with six steps. One step turns into the next: what it asked goes out to one side while what the next one asks comes in from the other, both fading, and going back turns the other way (not when the system asks for less motion). Cancel and Escape lead back to the projects. It asks what is being built, from a console application through a web application, a mobile app, a backend service and a distributed system up to a solution on a platform as a service; what it is built with (languages, web and mobile front ends, data, messaging, hosting, AI, knowledge management), where a larger solution is asked more; and what it needs beside its code (tests, a release pipeline, environments, documentation, sign-off procedures). Each kind of solution starts from what is usual for it.

The answers bring recipes: sets of elements that belong together, such as a service with an API, a web client, a database, a release pipeline. The fourth step lists the recipes that fit, all of them kept until one is put aside, beside the hierarchy they make: every recipe puts its elements in an area (Services, Web, Data, Platform, Delivery and so on), and a group two recipes share is made once. The fifth step asks for the name, the location and the branch, and the last one where the project's repository goes (etalii.adp spec 106): GitHub, Azure DevOps, GitLab or Bitbucket (`examples/source/hosting.yaml`), each with the fields of its address (the repository's name is the project's until another is typed) and a link to the service's page for a new repository; "Another address", for any address git pushes to; or "Not now". The address is shown and can be typed over, and one with a password or a token in it is refused. It is set as `origin` right after the repository is made; nothing is sent until the first push.

Knowledge management, on the step of what it is built with, is asked of every kind of solution. It offers the eleven tools a team thinks with: a mind map, a timeline, a dependency graph, a knowledge designer, a Gartner hype cycle graph, a technology radar, a Wardley map, a causal loop diagram, the Hierarchical Requirement Designer, a cascading dependency graph and an organization structure. Five of them follow the tools ADP has. The Hierarchical Requirement Designer is ADP's own designer of that name, with its page and its files: the parts of a subject as items in columns from left to right and the requirements in them, each with its number, tags, category and state, typed in place, in a Markdown file with its registration beside it ([docs/project-format.md](docs/project-format.md)). The dependency graph has nodes placed freely across and on rows, and dependencies between them, each a curve out of the node that depends into the one it depends on; a drag from a side of a node draws one, to another node or to a new one where it is let go, and a node says how far it is. The timeline has elements that last from one month to another in rows over a ruler of months, moments, which are in one month and drawn as diamonds, and relations between them that can say something. The Gartner hype cycle graph has a trend per row as a banner of the phases it goes through over the years (the peak, the trough, the slope and the plateau, as many of them as it has, each ending when it is said to), triggers, influences from a trend or a trigger to a trend, and tags the trends are kept to. The knowledge designer holds a table: properties of a type (title, text, number, selection, multiple selection, checkbox, date, relation, link) as columns, a row for each thing that is known, views that filter, sort and hide, a search, and under each column what it comes to; a relation names rows of its own table or of another one, and leads there. The technology radar is the curve of the hype cycle with every trend at a place along it. Each one that is chosen brings one item of its kind, in an area Knowledge management, and that item starts with a small document that shows what the tool is for (`service/common/starters.ts`).

Under the kinds of solution the first step says "Or start from an example". An example is a whole project to look around in and to change: Atlas Platform, which is the project that opens with the example data, and Smart Charging Strategy, in which a grid operator thinks smart charging through in nine tools of knowledge management, each leading to the others. Field Service App is the mobile app the field technicians of the same utility work their day in, offline in a cellar if need be: the technicians and the kinds of visit in tables, a mind map, a causal loop diagram, a sketch, a radar and a Wardley map to explore it, its requirements, roadmap, dependencies, decisions and the prompts next for the coding agent, its screens and theme, its depots and visits on maps, what fails when one part stops, and its features as GitHub Spec Kit writes them. Offline planning, the sync queue and the other parts that show in more than one tool are one item, linked across the documents. What is known there is in the four tables of its area Knowledge (technologies, stakeholders, milestones and risks), whose rows are related to each other and name the items that show them; the other areas explore, decide and plan with it. Going on with an example leads straight to the step of the name and then to that of the repository, and the project that is made is a copy of the example under a name of its own, with its hierarchy, its documents, its files and its history. A storage that starts empty offers none.

The project that is made is a repository with one commit. It opens in the IDE with that hierarchy and with a brief of what the wizard was told as its first document; nothing else in it is written yet, and it is composed further in the Explorer as any project. The sizes, questions and recipes are in the catalogue of the storage (`service/common/catalogue/wizard.ts`), and the project is made by the storage, so the wizard works with every backend. The IDE page has no part in it.

## Where things are

Which folder holds what, and where to look for a part of the pages, the storage or the program. It is described in [docs/where-things-are.md](docs/where-things-are.md).

## Templates

What a script draws is in a template file beside it, with the same name: `explorer.ts` has `explorer.tsx`, `tools/flow.ts` has `tools/flow.tsx`, and so on for every module that draws. A module is imported by its name alone (`./explorer`), which TypeScript and the build both read as the `.ts` file; a template is imported with its extension (`./explorer.tsx`). A template file is written in JSX and holds components of [Preact](https://preactjs.com/), which is the one library the pages are built with (about 6 kB compressed, in the chunk every page shares). The two kinds of file have each their own task:

- **A template says what something looks like and which callback an event goes to.** A component gets what it shows and what it can ask for as its properties: `<Flow item doc picked run pick />`. It holds no state and changes none: the build refuses a template that imports the state of the page, the storage or the opening of items (`scripts/checks.mjs`). What it needs to know of an item it is handed, or reads from the item itself through `model.ts` and `kinds.ts`.
- **A template holds markup and nothing else** (Peter, 2026-12-18). What it works out, its constants, its types and its helpers are in the module beside it with its name (`explorer.ts` for `explorer.tsx`), and a template imports them from there; where that module draws the template, which then may not import it back (`scripts/checks.mjs` refuses two files that import each other), what both of them read (the types of the template's properties, and the helpers and constants both use) is in a file of its own beside them, `<name>-shared.ts` (`explorer-shared.ts`), which neither imports back. A large tool turns that around: its template `opened.tsx` imports all of its logic from `opened.ts` and hands the module its components (`export const view = viewWith({ MindMap })`), so `opened.ts` imports nothing of its template and `view.ts` loads `opened.tsx`. Inside a component it is the same: its state, what it works out and its handlers come from a hook of the module beside it, named for it (`useMindMap` in `opened.ts` for `MindMap`), and the component calls it and draws what it hands back. Where a component returns early, the hook says which return it reached (`stop`), and the template draws that return's markup. A handler that raises a dialog or a popup made of the template's own components is handed them by the template, as `useTimeline(props, Asked)` is.
- **The module holds the state and the behaviour, and no markup.** The build refuses a script that sets the HTML of an element itself. It works out what the component shows, hands it the callbacks, and draws it with `draw(element, h(Component, properties))` from `common/dom.ts`. Drawn again, Preact changes only what differs on the page, so an element keeps its focus and where it was scrolled to. A field somebody is typing in keeps what was typed and the place in it as well, whatever the page has for it by now: `draw` sees to that, so a change that arrives from elsewhere does not take a name half typed or put another text under the one who types.
- **A popup is raised, not drawn into an element.** `raise` puts a menu, a toast or a dialog at the end of the page, `redraw` draws it again in place and `drop` takes it off.
- **A tool draws an item under the item's id as its key.** Another item starts from new elements; the same item drawn again keeps the ones it has. What a tool remembers between two draws of the same item, such as the step that was clicked, is a variable of its module that the first draw of an item resets.
- **What the pages have as elements from the start stays in the HTML files**, wired by the module of its part: the title bar's widgets, the docks and their splitters, the login forms.

Three things are still handed to an element as HTML text, because that is the form they are kept or made in: the drawing of an icon (`tools/ide/ide-symbols/client/icons.ts`, as the icon library of the storage delivers its icons too), the lines of the syntax highlighter (`tools/base/library-designers/code/highlight.ts`), and what a document holds, as the storage keeps it. A section of a web page is not among them: its HTML is what somebody wrote in a `page.html`, so the page tool builds it node by node from a closed list of elements and attributes and draws it in a tree of its own (`tools/adp-users/web-page/tools-safe.ts`, below). `esc` in `common/dom.ts` is for those and for nothing else; a text in a template needs no escaping.

## How the scripts fit together

Every file is a TypeScript module that imports what it uses and exports what others use, so nothing is shared by being declared first. `scripts/build.mjs` first writes what is generated again (`npm run generate`: the TypeScript of the contract and the example data, neither of which is in the repository), so a page is never built on what an earlier state of the sources left of them. Then it has esbuild build the script of each page (`splash/splash.js`, `login/login.js`, `projects/projects.js`, `wizard/wizard.js`, `ide/main.js`) as a module, with what the pages have in common as chunks under `common/chunks/`: a browser loads the storage once for the login page, the projects, the wizard and the IDE, and the start page, which needs none of it, loads none of it (the build fails if it would). `common/boot.js` is a script of its own that every page runs in its head before the first paint. A page's own file (`index.html`, `login/index.html`, `projects/index.html`, `wizard/index.html`, `ide/index.html`) holds what that page shows, under a comment that says its name, its title, its style sheets beside the common ones and its script; the build puts it in the frame of `common/page.html`, so the head of a page is written once. Every other file under `src/core/` is copied to `dist/pages/` as it is, except the storage, which has nothing a page loads as a file, and the colours, where the build repeats the light theme. A template file (`.tsx`) is built into the script of its page as any other module. TypeScript only checks the types (`strict`, with unused names refused); esbuild writes the scripts.

Three rules keep the modules of the IDE page apart:

- **No module imports in a circle.** A module in a circle can run before a module it reads from. The build reads the imports esbuild found and fails when there is a circle, naming it.
- **A part is drawn again when what it read changed; nothing names a part to draw it.** The window's state (`common/ide/state.ts`) is made of signals, and each part (`explorer`, `editor`, `properties`, `status`, `title`, `problems`, `commit`, `git`, `agent`, and `marks` for the selected item as the document area marks it) is an effect that `common/ide/shell.ts` registers through `common/ide/parts.ts`: what it reads of the state and of the stores while it draws is what draws it again, once for a batch of changes (`changes`). A store's change, the page's own call as well, is a change of what was read from it, so a command of git draws what shows git, the Problems, the Explorer and the document area among it, without anybody saying so. What a module keeps for itself beside the state is a signal of its own (`own()`), and what a tool says changed in what it draws a counter in the state (`host.shell.redraw`). That is how the Explorer can change what the document area shows, and the document area what the Explorer shows, without importing each other. A part that drew without something it asked the storage for is drawn again when that is here, and no other part is (`awaited`, `arrived`). Code that changes the state names no part, does not ask for the state to be kept, and a part changes no state while it draws: the build refuses each (`scripts/checks.mjs`). And the document area is one for every tab, so a tool that draws an answer later checks that its own tab is still the one that shows.
- **Only `ide/main.ts` touches the page when it is loaded.** What wires another part to the page is in a function (`mountDocks`, `mountExplorer`, `mountTitlebar` and so on) that `main.ts` calls, in an order that can be read there.

The scripts of the build find `git`, `npm`, `tar` and `ffmpeg` in one place, `scripts/programs.mjs`, and start each by its whole path. Where another one is wanted, `PLICEA_GIT`, `PLICEA_NPM`, `PLICEA_TAR` or `PLICEA_FFMPEG` says its whole path. Which git Plicea itself runs is a setting of the administration portal, and these variables do not change it.

## How the code is written

So that every file reads the same way:

- **Layout is the formatter's.** [Prettier](https://prettier.io/) lays out every script, template and style sheet (`.prettierrc.json`: 120 columns, single quotes, a trailing comma where a list is broken over lines). `npm run format` writes it, and `npm run check` refuses a file that is laid out otherwise. A statement has a line of its own, and declares one variable.
- **The linter holds what the types cannot.** [Oxlint](https://oxc.rs/docs/guide/usage/linter.html) (`.oxlintrc.json`, `npm run lint`, a part of `npm run check`) reads `src/core/`, `src/service/`, `src/collaboration-relay/` and `src/desktop/` with the types: a promise is awaited, taken with `.catch` or let go by name with `void`; a `switch` over a union names every member or says what the others do; no module imports itself through another; and nothing writes to the console but `src/core/log.ts`. Beside those, it holds the rules of etalii.adp's [TypeScript guiding principles](https://github.com/etalii-adp/etalii.adp/blob/develop/docs/typescript-guiding-principles.md) that a linter can (Peter, 2026-12-21): a rule Plicea already keeps is an error, and a rule it does not keep yet is a warning, which becomes an error once its findings are fixed. `npm run lint` shows the errors and `npm run lint:warnings` the warnings as well; the rules of `.oxlintrc.json` are named as typescript-eslint names them, and the guide's rule id is in [docs/lint-rules.md](docs/lint-rules.md). Two rules of our own (`scripts/lint-rules.mjs`) and one of Oxlint refuse what SonarQube found before: a regular expression that is slow on a long text, `reduce()` without a first value, and an object literal as a default ([docs/lint-rules.md](docs/lint-rules.md#what-sonarqube-finds)). What the guide asks and no rule of the linter holds, `scripts/checks.mjs` refuses where Plicea keeps it already: an enum and a type in a `@param`. A value the code knows is there is taken with `present(value, 'what')` of `src/core/platform/present.ts`, which throws an error that names it when it is missing, never with a non-null assertion (`value!`). Where the guide and this page differ, as on quotes and on comments, this page holds for Plicea.
- **What is written down goes through `src/core/log.ts`.** `log.debug`, `info`, `warn` and `error` take where the record is made, a few words and what it is about; never a password, a sign-in or the content of a file. The program writes each record as a line of JSON to its error output, from the level `PLICEA_LOG` names (`debug`, `info`, `warn`, `error`; `info` where it names none), and writes down a promise nobody took and an error nobody caught (`src/service/logging.ts`); a page hands the records from `warn` on to the browser's console. An error that is meant to stop nothing is let go with `.catch(ignored('<where>'))`, or `log.debug` in a `catch`, which writes it down at `debug`.
- **A name is a whole word that says what the thing is where it is used**: `event`, `error`, `item`, `level`, `button`, `selected`. A few names mean the same thing everywhere: `state` is what the IDE remembers while it is open, `area` the element a tool draws into, `on` the callbacks a component is given, `request` what a handler of the backend is asked, `snapshot` what a store reads from the backend, `listener` who is told of a change.
- **A short name stays where it is the usual one**: `i` and `j` for a place in a list, `a` and `b` for the two of a comparison, `x` and `y` and what is made of them (`x1`, `dx`), `id`, `h` for Preact's own function, and `$` and `$$`, which find elements. The geometry of the start page (`src/core/client/splash/`) keeps the letters its formulas have.
- **What is kept keeps its names.** The fields of the contract, of a document as a tool reads it and of what the browser keeps for a person are in files and in stored data, so they are not renamed with the code around them. The classes and ids of the pages stay as well: the style sheets and the tests go by them.
- **A comment says what something is for, or why it is as it is**, not what the next line does. It is a block comment (`/* */`, which is what the checks of the build leave out when they read a file), stands above what it describes, and is broken at 120 columns. A file starts with one that says what the file is for; a name that says enough needs none.

## The storage

The storage contract, the backends, the one server that answers it (the program's service, in a worker of the page or on a computer), the online version on a clone and the example data. It is described in [docs/storage.md](docs/storage.md).

## The program

The program of a real workspace: its accounts, its folders, git, the administration portal and how it is deployed. It is described in [docs/program.md](docs/program.md).

## The tools

The tools of ADP in Plicea: how a tool reaches the page, its backend, the stable state and merging. It is described in [docs/tools.md](docs/tools.md). What a tool reaches of Plicea, the system tools and their faces on the page and on the backend, is in [docs/system-tools.md](docs/system-tools.md).

## Collaborate on a drawing

A Scribbles drawing can be drawn on by several people at once ([specs/102-hosted-scribbles-collaborate](https://github.com/etalii-adp/etalii.adp/blob/develop/specs/102-hosted-scribbles-collaborate/hosted-scribbles-collaborate.spec.md)).

1. Right-click the canvas of the drawing and choose "Collaborate". Fill in the name the others see, how long the link can be used to join (15 minutes to 24 hours) and whether people who join can edit or only look, and press "Start".
2. Copy the link and send it. Whoever opens it gives a short name, gets an avatar, and sees the drawing, with the Toolbox and the Properties at the right. Nothing else of the project is shared.
3. Everybody sees the others' pointers, their strokes as they are drawn, and what they select. The avatars at the bottom left show who takes part, the same on every shared document and on the canvas of a shared area: click one to follow that person's view, and pan or zoom yourself, or press "Stop", to stop following. While a document or an area is shared, the tab and its row in the Explorer show the two blue people.
4. Undo and Redo take back your own steps only, and the host's page carries them out for everyone. Once a collaboration ends, its steps can no longer be undone.
5. "Collaborating" on the canvas opens the panel of the collaboration that runs: change what each guest may do, disconnect a guest, end a link, add a link with its own time and access, or stop collaborating. Closing the drawing, the tab or the window, and signing out stop it too.

A mind map is shared the same way: right-click its diagram or one of its nodes and choose "Collaborate". Everybody adds, renames, moves, colours, folds and deletes branches at once, and sees the others' pointers and the nodes they marked. Two people who move branches among the same siblings at once each get their branch where they put it. Every node of a mind map has an id in its file (`"id"`), given when the node is made, by which the changes of several people are told apart; a mind map written elsewhere whose nodes have none gets them when it is first shared.

A causal loop diagram is shared the same way, from the context menu of its diagram, of a variable or of a loop. Everybody adds, renames, drags and deletes variables and loops and sets what raises or lowers what at once. Every variable and loop has an id in its file (`"id"`), given when it is made; a diagram whose variables have none gets them when it is first shared. A right click beside the variables adds a variable or a loop where it was clicked.

A knowledge table is shared the same way: right-click the table and choose "Collaborate". Everybody adds, changes, moves and deletes rows, properties and views at once; two people who change two cells of one row both keep their change. The row another has picked is framed in that person's colour, with their name in its corner. The view each person looks at is their own while the table is shared, so looking at another view takes no one else there.

A map view and GeoJSON data are shared the same way: right-click the map and choose "Collaborate". Everybody draws, moves, reshapes and deletes features with the Toolbox at once, and sees the others' pointers and the features they selected. A map view is shared with the GeoJSON data its layers show, which the guests find in their Explorer: a feature a guest draws on the map goes into the data of the layer, and their Undo takes it back while the map shows. Every layer of a map view has an id in its file (`"id"`), given when it is made; a map view whose layers have none gets them when it is first shared. A guest switches between the map and the table with the buttons above them; a map view keeps which of the two it shows in its file, so on a map view the switch shows for everyone.

An area or a group, or the whole project from its root, is shared with everything under it: right-click it in the Explorer, or its canvas, and choose "Collaborate". The guests' shared view then shows the Explorer too, with the area, the areas and groups under it and every item under it whose tool collaborates (Scribbles, mind maps, causal loop diagrams, knowledge tables, map views, GeoJSON data), and the items above it, which they see but cannot open. The canvas of the area and of each area and group under it is shared as well: the cards that are moved, the arrows that are drawn and the notes. An item you add under the area shows at the guests at once, and one you delete or move away goes; so does a rename. Undo and Redo of a guest take back their own steps in the document they show.

The drawing and every change go straight from browser to browser over an encrypted WebRTC connection; no server of Plicea sees them, and the guest's page reads nothing from the host's computer. The pages find each other through public signalling relays (Nostr), and through STUN servers where they are on different networks. Where the networks allow no direct connection, a TURN server is needed: set one in File, "Settings" (Ctrl+Alt+S), under "Collaboration", with the relays and STUN servers of your own if you have them. The signalling relays you set travel in the link, so your guests meet you there; your TURN server and its credential stay yours.

## Settings

File, "Settings" (Ctrl+Alt+S), or the gear at the top right ("Appearance", "Keymap", "All Settings"), opens the Settings dialog, laid out as an IntelliJ IDE's: a search field and a list of pages on the left, the settings of the chosen page on the right. Its pages are Appearance (theme, font size, density, animation), Keymap (the key of each command, recorded by pressing it, with a warning where two commands share one), Tools and Collaboration. Tools has a switch for the tool of every kind that opens in one, and keeps its changes in the project unless another level is chosen: a tool that is switched off is not loaded, and an item of its kind opens as its text, as a kind with no tool does (`switchOff` in `common/ide/kinds.ts`, keys `tools.<kind>`).

Every setting can be kept at one of four levels, and a level higher in this list goes before the ones under it:

| Level | Where it is kept | Who sets it |
| --- | --- | --- |
| Project | `adp-settings.yaml` in the root folder of the project, committed and shared with it (in the page's own storage, with the project) | Anyone who works on the project |
| Workspace | `workspace-settings.yaml` in the data folder of the program (in the page's own storage, with the workspace) | Anyone who uses that workspace |
| User | Your own settings, kept with your account and in the browser | You |
| Host instance | `host-settings.yaml` in the settings folder of the program | Its administrator; the dialog only reads it |

"Store changes in" at the top of a page says which level the dialog writes to; each setting says where its value comes from, and ✕ takes it away from the chosen level. Changes apply when you press OK. The quick choices of the gear menu (theme, font size, density) set your own level.

The Agent page (etalii.adp spec 114) says which agent the Agent tool window talks with: a model reached through its API (Anthropic Messages, OpenAI, Google Gemini or an OpenAI-compatible server such as Ollama), or a coding agent Plicea starts and talks with through the Agent Client Protocol. None of its settings has a default. The address of an API, the command of a coding agent and its arguments are never taken from a project's `adp-settings.yaml`, and an API key is kept by the program alone, for the host instance in `host-secrets.yaml` and for each person in `secrets/<account>.yaml`, both in the settings folder and readable by the user only; the dialog only learns whether one is set. The online version in a browser keeps no keys. The Agent tool window talks with the agent set there (etalii.adp spec 115): the program sends a model the whole conversation through its API, or starts the coding agent with its command and arguments and talks with it through ACP, one session for each conversation, opened in the project's folder. OpenAI is asked through its Responses API (`/v1/responses`), which takes functions together with a model's reasoning, keeps nothing (`store` is false) and gives the reasoning back encrypted with what the functions answered; an address that names `/chat/completions` is asked there, and an OpenAI-compatible server is asked through chat completions unless its address names `/responses`. As an experiment, both are offered the functions the tools declare in their `service/service.ts` (`agent`, `src/core/platform/service/agent.ts`), beside `list_documents` and `read_document`: the causal loop diagram's add, rename, move and remove variables, draw and remove arrows, and mark, change and remove loops; the knowledge table's add, change and remove properties and options, add and remove rows and set cells; Scribbles' add shapes, texts and connection lines, change their text and look, move and remove them; the Markdown document's write it, write a section, replace a passage and add text; the map view's add, change, order and remove layers and say where it opens; and GeoJSON data's add, reshape, describe and remove features. The program adds functions of the hierarchy itself (`src/core/service/workspace/agent/hierarchy.ts`): `list_items` lists what the project holds, `read_canvas` reads the canvas of the project, an area or a group, `add_item` and `rename_item` add and name items, and the `canvas_` functions add, change and remove notes, draw and remove arrows and move cards; each is the call a person's page makes, so the change is the same command, and `read_document` reads a document no tool gives functions for as its text. The System prompt setting, at any level, says what the agent is told first in place of Plicea's own words, with `{person}` and `{project}` filled in; what its functions let it do is told after it either way. The agent is told the item a question is asked of and, where a part of it was picked in its tool, that part as the Properties name it. A model is offered them as functions of its API, a coding agent as an MCP server the program serves on this computer's own address, where the agent takes one over HTTP. Each change is one command of the person who asked, named "Agent: ..." in History, which Undo takes back. Every permission a coding agent asks for is refused, and it is given no file system and no terminal. Where nothing is set, the program says so, and the online version answers from its example agent.

## Moving between the pages

Every page shares one background, so nothing flashes, and a page turns a few degrees as it leaves or arrives. Going on (start, login, projects, IDE) turns one way and going back turns the other.

Where the browser runs a view transition between two documents, `transitions.css` asks for one and a link simply navigates. Elsewhere `nav.ts` turns the page out before it leaves, and the next page turns in once it is drawn. A page's script is marked `blocking="render"`, so a page is first painted complete. With reduced motion set, pages change without the turn.

The theme, font size and density chosen in the IDE's settings are kept in the browser's local storage (`storage/local.ts`) and applied on every page before the first paint. What was copied from a drawing is kept there too, as the lines its file would hold, so that it is pasted in another window; a browser without a local storage keeps it for the window alone.

## The splash screen

A cloud of points that is one picture from the front and another from the side. Each point keeps its height; its place from left to right is the picture in front, and its depth is the next picture. Turning the cloud a quarter brings the next picture to the front. Nothing is redrawn: the same points are looked at from somewhere else.

The cloud tells Plicea's story in three stages, and the line and the text under it change with the picture. Chaos: data silos of every size, joined by links that cross and break off. Structure: one consistent hierarchy. Insight: a handshake between a person and a machine under a rising sun, flowing lines on the person's side and circuit traces on the machine's.

The cloud turns by itself, and a bar under the three buttons fills while a stage is in front, until it is turned by hand (the three buttons, a click, or the arrow keys). Moving the pointer rocks it, so the depth behind the flat picture shows. With reduced motion set, it changes picture without turning.

## What it is not

- Not a host: it runs no ADP tool and reads no specification or definition. The tools in the document area are drawings of what such tools could look like.
- Not a service: the storage contract and the wire are here, and no service that implements them is hosted. The program of `src/service/` and `src/core/service/workspace/` runs on a person's own computer and answers only that computer.
- Not an agent of its own: the program talks with the model or coding agent a person sets in Settings › Agent, and the online version in a browser answers from its example agent, from what the storage knows of the project, asking no language model.
- Not a generator: the New Project wizard makes the hierarchy of a project, and writes none of its code.
- Not specified as a whole: no feature under `specs/` describes the online version. Real files and real git repositories are specified by [specs/096-hosted-real-files-git](https://github.com/etalii-adp/etalii.adp/blob/develop/specs/096-hosted-real-files-git/hosted-real-files-git.spec.md), and built: the form of a project on disk ([project-format.md](docs/project-format.md), `src/core/disk/`) and the program (`src/core/service/workspace/`).
- Not self-contained offline: the map tiles come from the tile layer a person chooses. The fonts are kept with the pages (Inter and JetBrains Mono, under the SIL Open Font License in `src/core/client/common/css/fonts/`), and a page draws in them without a connection.

A real workspace is:

- The IDE on your own computer, on a project that is a folder in a clone of a git repository. The hierarchy is read from the project's files, a change is written into those files and nowhere else, and what is yours alone (your account, your list of projects, your settings, your changelists and your shelf) is kept in the folders the system has for it, in no repository.
- git as the git of your computer has it, with the names and places a JetBrains IDE gives it: after every action a terminal says what the IDE shows, and what a terminal did shows in the IDE.
- Yours alone to reach: the program answers its own pages on the computer it runs on, after signing in, and nothing else.

A real workspace is not:

- A place for several people at once. Each person runs it on their own clone, and git is how they meet.
- The online version's tools on real files. A file that is text opens as text, in the code editor; the diagrams, designers and editors of the online version are not enabled for real files yet, and an element that is kept inside the file of its model is not shown. The agent, the runs and what validation finds beyond the errors of the files are of the online version alone.
- A keeper of passwords or tokens of a remote. A fetch, a pull, a push and a clone reach what the git of your computer reaches, with its credential helper and its SSH agent; where git would ask in a terminal, the action is refused with git's words. The online version keeps a token only where its visitor asked it to, in their browser.
- A writer of linked repositories. What a link brings is read and never written, and a linked repository is a root of its own in the git views, read and updated and nothing else. A linked repository is the folder its link reads: a commit that changed the folders of two links is in the log of every repository once for each of them, and the "Branch" filter of the log keeps it to the project's own repository.
- An installed product. It is started from a clone with Node.js, has no installer and no updates of its own, and what it keeps in the system's folders may change its form with the concept.
