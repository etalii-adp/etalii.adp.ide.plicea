# Hosted: a mockup of an ADP solution IDE

An experiment, not a host. It is a clickable mockup of a hosted ADP in which a whole solution, from a small application to a platform, is designed and developed as one hierarchy. Nothing here is specified yet, and no service runs behind it: the pages ask a storage for everything they show, and the storage they use by default is one that lives in the page and starts from example data ("Atlas Platform", a platform for an energy utility).

The pages are written in TypeScript and built into `dist/`. With Node.js 22 or newer:

```
npm install
npm run check
npm start
```

`npm run check` writes the code of the storage contract, reads the example data from its YAML files, checks the types and builds the pages; `npm start` serves `dist/` at `http://localhost:8080/`. The pages are modules, which a browser loads from a server and not straight from disk. `npm test` runs the tests (see [Tests](#tests)).

## The pages

| Page | Folder | Shows |
|---|---|---|
| Start | `src/index.html`, `src/splash/` | The splash screen, with the way in to the login page and a link to the About page of the ADP site |
| Login | `src/login/` | Signing in to a workspace. An email with the password `42!` signs in. Single sign-on and a git provider can be tried as well: each asks, and answers that the workspace has not set it up, so neither leads further |
| Projects | `src/projects/` | The projects and assets (repositories that are linked into other projects) on this computer, and the New Project wizard. With the example data only Atlas Platform opens, and every project the wizard made |
| IDE | `src/ide/` | The solution IDE: Explorer, document area with tools and a canvas, Properties, Agent, Problems, Commit and Git |

The pages follow one another as they would in use: the start page leads to the login page, signing in leads to the projects, and opening Atlas Platform leads to the IDE. Signing out, the ADP mark on the login page, and the project and account menus of the IDE lead back.

## What the IDE page shows

- The layout follows the JetBrains New UI: a title bar with menus and the update and push widgets, tool-window stripes, three docks whose panels can be moved, and a status bar.
- Everything in a solution is one hierarchy, shown in the Explorer. The root is a git repository, and repositories from outside the project can be linked in at any level, each following a branch or a tag.
- Every item has an id that stays the same when the item is renamed or moved: a ShortGuid as the other ADP hosts make one, a UUID written as its 128-bit value in lowercase base 36, 25 characters long. It is in the Properties, the status bar and the item's `.adp` file.
- Every level has two views, Logical Structure and File System, set per level from its context menu (View As) or in the Properties, and kept in that level's `.adp` file, with personal overrides in `.user.adp`.
- A solution holds applications as well. The example has two under Applications, a C# console client and a Python project of the ingestion. The Logical Structure view shows their parts by name; the File System view shows the source files under the names they have on disk, with the project and language files beside them (`.csproj`, `pyproject.toml`, lock files), and with Show All Files what git ignores (`bin`, `obj`, `.venv`).
- A solution holds components of its own as well. The example has one under Components, linked in as the other repositories there are, at a version or a branch that the Explorer shows and the Properties change: the map of the open outages as a TypeScript component. Its sources are items (`.ts` and `.tsx` files, with their tests and stories), the files a package has are beside them (`package.json`, `tsconfig.json`, `vite.config.ts`, a readme and a style sheet), and its levels start in the File System view, so the Explorer shows the files under it by their names. The page that shows the map has it as a section: the Properties of the section say which repository and version the component is from, a double click on the section opens the component, and the Toolbox of a page offers it after the components of the design system.
- The document area opens an item in its tool (a diagram, a designer or an editor) and switches to Canvas, an infinite plane with a card per child item that can be walked level by level, in step with the Explorer. Going into a card zooms in completely, until the card is all there is to see, and what the item shows, a canvas or a tool, grows out of it. Going higher is the same played backwards: the level above starts so large that the card of what showed is all there is to see, and shrinks into place while what showed shrinks into that card. Either way what showed and what shows now move and fade as one, in the same time and at the same pace, what showed going exactly as far as what shows now has come (all of it unless animation is switched off on the canvas, or the system asks for less motion). The document area keeps a trail of what it showed (`ide/trail.ts`): the back and forward buttons of a mouse step along it while the pointer is over the document area. The step is taken on `pointerup`: a browser gives no `mouseup` for a button whose `pointerdown` the page answered, and `ide/browser.ts` answers that of every side button.
- The Toolbox tool window, in the right dock beside the Properties, offers what can be added to what the document area shows, and nothing else: a note and the kinds of item its level takes on a canvas, the kinds of step in a pipeline, the kinds of a model, the types of an attribute or a field, the components a page can use, and the items a folder takes. An entry is added by a double click, where it belongs, or by dragging it onto the document area, where it is let go; Escape gives up what is dragged. What was added is the selected one afterwards, and the Toolbox stays in view. What comes from a linked repository is read-only, and the Toolbox says so. Whatever draws the document area says what it offers (`ide/toolbox.ts`), so a tool has no toolbox of its own.
- A canvas holds notes beside its cards (`ide/notes.ts`). A note is Markdown: bold, italic, underline (kept as `<u>`), lists with bullets or numbers, checkboxes and lines that are moved in. It shows as what the Markdown stands for, and its checkboxes are ticked in the note itself; a second click, Enter or F2 shows its text to type in, with a bar for the formats and the keys for them (Ctrl+B, I and U, Tab and Shift+Tab, and Enter, which goes on with a list). A note says who added it and when, has one of seven colours, is moved by dragging it and resized by its corner, and is deleted with Delete or from its bar. Notes are kept with their level in its `.adp` file, so everybody sees them, every change to one can be undone, and it marks the level as changed.
- The context menu adds, renames and deletes items, with what is offered depending on the item.
- The Agent tool window, in the right dock beside the Properties, holds a conversation about the project: a question, about the selected item unless that is switched off, and an answer that says what it read and names the items it is about, each of which opens with a click. The conversations that are over are listed by day, searched, opened again, renamed and deleted. The answers are composed by the storage from what it knows of the project (the hierarchy, validation, git and the runs); no model runs behind them.
- The IDE owns the keyboard and the mouse (`ide/browser.ts`): the browser's keyboard shortcuts, the back and forward buttons of a mouse and the browser's context menu do not do on the IDE page what a browser does with them, so each can be given a task of the IDE's own, on Windows and on a Mac. A text field keeps the clipboard, select all, undo, redo and moving by word. A browser keeps a few shortcuts to itself (a new tab or window, closing one, switching tabs, quitting); Chromium hands those over as well in full screen, which View, Full Screen and F11 enter.
- Icons per domain (`storage/backends/common/catalogue/icon-domains.ts`): besides the general categories, the icon picker offers the icons of 57 domains, from Academic and Agriculture to Water and wastewater and Weather, 555 icons in all, each drawn in the 16px stroke style of the icon set. The picker searches all of them, a domain's name included, and a list beside the search box shows one category or domain alone. A domain also offers the icons of other categories that belong to it, so an icon can be found under more than one name.

## The New Project wizard

New Project, on the projects page, opens a wizard of five steps. It asks what is being built, from a console application through a web application, a mobile app, a backend service and a distributed system up to a solution on a platform as a service; what it is built with (languages, web and mobile front ends, data, messaging, hosting, AI, knowledge management), where a larger solution is asked more; and what it needs beside its code (tests, a release pipeline, environments, documentation, sign-off procedures). Each kind of solution starts from what is usual for it.

The answers bring recipes: sets of elements that belong together, such as a service with an API, a web client, a database, a release pipeline. The fourth step lists the recipes that fit, all of them kept until one is put aside, beside the hierarchy they make: every recipe puts its elements in an area (Services, Web, Data, Platform, Delivery and so on), and a group two recipes share is made once. The last step asks for the name, the location and the branch.

Knowledge management, on the step of what it is built with, is asked of every kind of solution. It offers the eight tools a team thinks with: a mind map, a timeline, a dependency graph, a knowledge base, a Gartner hype cycle, a Wardley map, a causal loop diagram and hierarchical requirements. Each one that is chosen brings one item of its kind, in an area Knowledge management, and that item starts with a small document that shows what the tool is for (`storage/backends/common/server/starters.ts`).

Under the kinds of solution the first step says "Or start from an example". An example is a whole project to look around in and to change: Atlas Platform, which is the project that opens with the example data, and Smart Charging Strategy, in which a grid operator thinks smart charging through in the eight tools of knowledge management, each leading to the others. Choosing one goes straight to the last step, and the project that is made is a copy of the example under a name of its own, with its hierarchy, its documents, its files and its history. A storage that starts empty offers none.

The project that is made is a repository with one commit. It opens in the IDE with that hierarchy and with a brief of what the wizard was told as its first document; nothing else in it is written yet, and it is composed further in the Explorer as any project. The sizes, questions and recipes are in the catalogue of the storage (`storage/backends/common/catalogue/wizard.ts`), and the project is made by the storage, so the wizard works with every backend. The IDE page has no part in it.

## Where things are

The sources are under `src/`, and `dist/` is what `npm run build` makes of them; `dist/` is not in the repository. Whatever more than one page uses is in `src/common/`. Whatever one page uses is in that page's folder.

| Under `src/` | Holds |
|---|---|
| `common/css/` | `tokens.css` (colours, fonts and sizes, dark and light; the light theme is written once, and the build repeats it for a browser that prefers light while no theme was chosen), `base.css` (page frame, buttons, inputs, icons), `popups.css` (menus, toasts, dialogs), `transitions.css` (moving between the pages) |
| `common/img/` | `adp-icon.svg`, the ADP mark: a copy, byte for byte, of the icon of the ADP site (`src/assets/brand/adp-icon.svg` in etalii.adp.site, commit `6266fbf`). It is not redrawn; a newer icon arrives as a newer copy |
| `common/` | `page.html` (the frame every page is put in: the head, and what is around what a page shows), `boot.ts` (theme and direction, before the first paint), `pages.ts` (the pages and which one this is), `prefs.ts` (the theme, font size and density that were chosen), `dom.ts` (finding elements, and the ways a template reaches the page), `drag.ts` (following the pointer from a press until it is let go, how far it moves before that is a drag, and telling a second click), `icons.ts` (the icon set), `popups.ts`, `nav.ts` (going to another page), `page.ts` (what every page does when it starts), `reason.ts` (why the storage did not do something, in words), `away.ts` (what a page shows when the storage does not answer as it starts) |
| `splash/` | `shapes.ts` (the four pictures), `cloud.ts` (the point cloud), `splash.ts`, `splash.css` |
| `login/` | `login.ts`, `login.css` |
| `projects/` | `projects.ts`, `projects.css`, and the New Project wizard in `wizard.ts`, `wizard.css` |
| `*.tsx` | Beside the module of the same name, what that module draws: see [Templates](#templates) |
| `ide/css/` | One style sheet per part: shell, explorer, document, tools, canvas, notes (with the Toolbox), panels, git, agent |
| `ide/` | One module per part: `storage.ts` (the stores the page reads, and the one way it carries out a command), `types.ts`, `kinds.ts`, `model.ts`, `state.ts`, `repaint.ts`, `docks.ts`, `open.ts`, `explorer.ts`, `document-area.ts`, `trail.ts`, `canvas.ts`, `notes.ts` (the notes of a canvas), `markdown.ts` and `note-text.ts` (the Markdown of a note: reading it, and what the keys and the bar do to it), `toolbox.ts`, `properties.ts`, `agent.ts`, `problems.ts`, `commit.ts`, `git.ts`, `titlebar.ts`, `severity.ts`, `browser.ts`, `keys.ts` (the keys of the commands, which a menu shows and what answers a key asks), and `main.ts`, which starts the page |
| `ide/tools/` | One module per tool shown in the document area: flow, ontology, entity, schema, page, dashboard, form, check, document, code, contents, the eight of knowledge management (mind map, timeline, dependencies, knowledge, hype cycle, Wardley, causal loops, requirements, styled in `css/knowledge.css`), and what they share in `shared.ts` |
| `storage/` | Everything that is data, behind one boundary: see [The storage](#the-storage) |

Beside `src/` are `build.mjs` (the build), `frame.mjs` (how the build puts a page in its frame and repeats the light theme), `checks.mjs` (what the build refuses), `buf.gen.yaml` (how the code of the contract is written), `tsconfig.json` (how the types are checked), `kinds.md` (the kinds of the catalogue), `editors/` (what an `.adp` file may hold, per kind: see [The editors](#the-editors)), `test/` and `package.json` with its lock file.

## Templates

What a script draws is in a template file beside it, with the same name: `explorer.ts` has `explorer.tsx`, `tools/flow.ts` has `tools/flow.tsx`, and so on for every module that draws. A module is imported by its name alone (`./explorer`), which TypeScript and the build both read as the `.ts` file; a template is imported with its extension (`./explorer.tsx`). A template file is written in JSX and holds components of [Preact](https://preactjs.com/), which is the one library the pages are built with (about 6 kB compressed, in the chunk every page shares). The two kinds of file have each their own task:

- **A template says what something looks like and which callback an event goes to.** A component gets what it shows and what it can ask for as its properties: `<Flow item doc picked run pick />`. It holds no state and changes none: the build refuses a template that imports the state of the page, the storage, the repaint or the opening of items (`checks.mjs`). What it needs to know of an item it is handed, or reads from the item itself through `model.ts` and `kinds.ts`.
- **The module holds the state and the behaviour, and no markup.** The build refuses a script that sets the HTML of an element itself. It works out what the component shows, hands it the callbacks, and draws it with `draw(element, h(Component, properties))` from `common/dom.ts`. Drawn again, Preact changes only what differs on the page, so an element keeps its focus and where it was scrolled to. A field somebody is typing in keeps what was typed and the place in it as well, whatever the page has for it by now: `draw` sees to that, so a change that arrives from elsewhere does not take a name half typed or put another text under the one who types.
- **A popup is raised, not drawn into an element.** `raise` puts a menu, a toast or a dialog at the end of the page, `redraw` draws it again in place and `drop` takes it off.
- **A tool draws an item under the item's id as its key.** Another item starts from new elements; the same item drawn again keeps the ones it has. What a tool remembers between two draws of the same item, such as the step that was clicked, is a variable of its module that the first draw of an item resets.
- **What the pages have as elements from the start stays in the HTML files**, wired by the module of its part: the title bar's widgets, the docks and their splitters, the login forms.

Three things are still handed to an element as HTML text, because that is the form they are kept or made in: the drawing of an icon (`common/icons.ts`, as the icon library of the storage delivers its icons too), the lines of the syntax highlighter (`ide/tools/code.ts`), and what a document or a section of a portal page holds, as the storage keeps it. `esc` in `common/dom.ts` is for those and for nothing else; a text in a template needs no escaping.

## How the scripts fit together

Every file is a TypeScript module that imports what it uses and exports what others use, so nothing is shared by being declared first. `build.mjs` has esbuild build the script of each page (`splash/splash.js`, `login/login.js`, `projects/projects.js`, `ide/main.js`) as a module, with what the pages have in common as chunks under `common/chunks/`: a browser loads the storage once for the login page, the projects and the IDE, and the start page, which needs none of it, loads none of it (the build fails if it would). `common/boot.js` is a script of its own that every page runs in its head before the first paint. A page's own file (`index.html`, `login/index.html`, `projects/index.html`, `ide/index.html`) holds what that page shows, under a comment that says its name, its title, its style sheets beside the common ones and its script; the build puts it in the frame of `common/page.html`, so the head of a page is written once. Every other file under `src/` is copied to `dist/` as it is, except the storage, which has nothing a page loads as a file, and the colours, where the build repeats the light theme. A template file (`.tsx`) is built into the script of its page as any other module. TypeScript only checks the types (`strict`, with unused names refused); esbuild writes the scripts.

Three rules keep the modules of the IDE page apart:

- **No module imports in a circle.** A module in a circle can run before a module it reads from. The build reads the imports esbuild found and fails when there is a circle, naming it.
- **A part that changes the state asks for a repaint; it does not call the part that draws.** `ide/repaint.ts` knows the parts by name (`explorer`, `editor`, `properties`, `status`, `title`, `problems`, `commit`, `git`, `agent`, and `marks` for the selected item as the document area marks it), and `ide/main.ts` says which function draws which. That is how the Explorer can change what the document area shows, and the document area what the Explorer shows, without importing each other.
- **Only `ide/main.ts` touches the page when it is loaded.** What wires another part to the page is in a function (`mountDocks`, `mountExplorer`, `mountTitlebar` and so on) that `main.ts` calls, in an order that can be read there.

## How the code is written

So that every file reads the same way:

- **Layout is the formatter's.** [Prettier](https://prettier.io/) lays out every script, template and style sheet (`.prettierrc.json`: 120 columns, single quotes, a trailing comma where a list is broken over lines). `npm run format` writes it, and `npm run check` refuses a file that is laid out otherwise. A statement has a line of its own, and declares one variable.
- **A name is a whole word that says what the thing is where it is used**: `event`, `error`, `item`, `level`, `button`, `selected`. A few names mean the same thing everywhere: `state` is what the IDE remembers while it is open, `area` the element a tool draws into, `on` the callbacks a component is given, `request` what a handler of the backend is asked, `snapshot` what a store reads from the backend, `listener` who is told of a change.
- **A short name stays where it is the usual one**: `i` and `j` for a place in a list, `a` and `b` for the two of a comparison, `x` and `y` and what is made of them (`x1`, `dx`), `id`, `h` for Preact's own function, and `$` and `$$`, which find elements. The geometry of the start page (`src/splash/`) keeps the letters its formulas have.
- **What is kept keeps its names.** The fields of the contract, of a document as a tool reads it and of what the browser keeps for a person are in files and in stored data, so they are not renamed with the code around them. The classes and ids of the pages stay as well: the style sheets and the tests go by them.
- **A comment says what something is for, or why it is as it is**, not what the next line does. It is a block comment (`/* */`, which is what the checks of the build leave out when they read a file), stands above what it describes, and is broken at 120 columns. A file starts with one that says what the file is for; a name that says enough needs none.

## The storage

Everything a page shows that is data comes from `src/storage/`, and everything a page changes goes there as a command: the hierarchy and its items, what each tool shows of an item, the views, layouts and notes of a level, git, problems and runs, the history for Undo, the window's own state, the conversations with the agent, the projects and making a new one, the user, the catalogue of kinds and icons and of what the New Project wizard asks, and a person's settings. A page imports `storage/index.ts` (the stores), `storage/local.ts` (what is kept in this browser and read before the first paint), `storage/ids.ts`, `storage/rules.ts` and `storage/text.ts`, and nothing behind them.

| Under `src/storage/` | Holds |
|---|---|
| `contract/` | The contract, in Protocol Buffers: one file per store with its calls and messages, the envelope a call travels in, and what is kept of a project. `npm run generate` lints it and writes its TypeScript to `gen/`, which is not in the repository |
| `index.ts`, `views.ts`, `documents.ts` | What a page imports: `connect()`, the stores, the shapes a page reads (all of them read-only), and the documents of the tools |
| `stores/` | The eleven stores: catalogue, identity, projects, solution, levels, content, git, status, history, workbench, agent. A store holds one object per thing for as long as it exists and brings it up to date when the backend tells of a change, so a page keeps the objects it has |
| `rules.ts` | The rules of the hierarchy that a page and the storage in the page both go by, each written once: the name an element has on disk and its path, the linked repository it is in, a setting a level has from the level above, how a kind reads inside a sentence, the names of the settings files of a folder, and what the New Project wizard offers and was told. Each side hands a rule how its own form of an item is read |
| `text.ts` | Small things done to a text that a page and the storage both do: escaping for HTML, a count with its noun, a capital, a circle as the text an SVG has |
| `link.ts`, `listeners.ts` | What the stores share: one way to a backend, the calls on one project, reading a store again and taking what the backend tells of it, which changes this page caused itself, when the page is waiting, and who is told of a change |
| `backend.ts` | What a store asks of a backend: `call`, `watch`, its state, and the two ways a call fails (`Refused` with words for the user, `Unreachable`) |
| `backends/` | The backends, one folder each, with `common/` for what more than one of them uses and `_example/` for the example data. `index.ts` picks the backend a visit asked for |
| `backends/memory/`, `backends/browser/`, `backends/empty/`, `backends/slow/`, `backends/loopback/`, `backends/hosted/` | One backend each, by the name a visit asks for it with (see the table below). Beside its `index.ts` a folder holds what only that backend needs: the seed with nothing in it (`empty/seed.ts`), the pair of ends inside the page (`loopback/pair.ts`), the WebSocket (`hosted/web-socket.ts`) |
| `backends/common/server/` | One object that answers every call of the contract from state in memory, with the history that Undo takes back; a call on a project is handed that project. Every backend that lives in the page is built on it. `files.ts` writes the `.adp` and `.user.adp` of a folder, for the example and for a project that was made here alike; `starters.ts` has the document a new item of a tool starts with; `create.ts` makes a project of what the wizard was told or as a copy of an example of the seed |
| `backends/common/in-page.ts`, `backends/common/carried.ts` | The backend around such an object in this page, and what a visit carries from page to page when nothing is kept: the projects the wizard made |
| `backends/common/catalogue/` | The kinds of item, each with what it is called in the files of a project (a media type with a semantic version, as `adp/structure-group@0.0.1`, which is what an `.adp` file has as its `kind`; [kinds.md](kinds.md) lists them all, written from the catalogue), the names of the tools, the lists the tools offer a choice from, the icon library, and what the New Project wizard asks: the sizes of a solution, the questions and the recipes |
| `backends/common/wire/` | The wire: a call as an envelope of bytes over one connection, with the client a page uses and the service at the other end |
| `backends/_example/` | The example data, as the seed a backend starts from. Every example name, number and text is in the YAML files of this folder and nowhere else (see [The example data](#the-example-data)) |

A backend is chosen by the address of a page, and the choice holds for the visit, from page to page:

| `?backend=` | Keeps the data |
|---|---|
| `memory` (the default) | In the page, starting from the example data on every page. Nothing is kept but the projects the wizard made, which last for the visit as they were made |
| `browser` | In this browser (IndexedDB), from page to page and from visit to visit. Two tabs hear of each other's changes; what a tab keeps of its own window is no change for the other, and a conversation with the agent reaches the other tab without touching what it can undo |
| `empty` | In the page, starting from one project that holds only its root, and the projects the wizard made in this visit |
| `slow`, `slow:1500`, `slow:offline`, `slow:read-only` | As `memory`, answering late, not at all, or only what is read: what the pages do while they wait and when the storage is away |
| `loopback` | As `memory`, with every call crossing the wire as bytes, to a service that runs in the same page |
| `hosted` with `&service=wss://…` | At a service behind a WebSocket. None is hosted; the tests run one on localhost |

A hosted service is reached with Protocol Buffers messages over one WebSocket, in an envelope of this contract's own (hello, request, response, cancel, event, ping, pong). A command carries an id; when its answer is lost it is sent again under the same id and is carried out once. What changes is told to every page as events, and the events a command caused arrive before its answer. A page that was cut off reads again what it missed when the connection is back.

`checks.mjs` holds the boundary, and the build runs it first and builds nothing when it finds something: a page that uses what a browser keeps or a way to a network itself (`localStorage`, `indexedDB`, `fetch`, `WebSocket` and the like), a page that imports past the five modules above, and a name of the example data anywhere but in its YAML files, the TypeScript beside them included.

### The example data

The example data is written in YAML, one file per subject, in `src/storage/backends/_example/`. Each file starts with a comment that says what is in it.

| File | Holds |
| --- | --- |
| `workspace.yaml` | The workspace and its user, the projects on this computer and which of them opens, what a linked repository brings, and what the New Project wizard says of the project that opens when it offers it as an example |
| `solution.yaml` | The hierarchy of the project that opens, from its root down, in the fields an item has in the contract |
| `git.yaml`, `status.yaml`, `workbench.yaml`, `agent.yaml` | What those stores start with: the log, the branches and what is not committed; what validation found; the window as it first opens; the conversations that are over |
| `flows.yaml`, `ontology.yaml`, `schemas.yaml`, `pages.yaml`, `dashboards.yaml`, `forms.yaml`, `checks.yaml`, `documents.yaml`, `code.yaml` | What the items hold, per tool, in the shape that tool reads (`storage/documents.ts`) |
| `files.yaml` | The text of the files beside the items, such as the sources of the two applications, and what each file is for |
| `knowledge/` | A second project, Smart Charging Strategy, which the New Project wizard offers as an example beside the one that opens: `project.yaml` (what the wizard says of it, its git and its window), `solution.yaml` (its hierarchy), and what its items hold per tool in `mindmaps.yaml`, `timelines.yaml`, `dependencies.yaml`, `bases.yaml`, `hypecycles.yaml`, `wardley.yaml`, `loops.yaml`, `requirements.yaml` and `documents.yaml`. An element of a tool names the item it leads to by that item's name in `solution.yaml` |

Three rules make the files something to write by hand:

- An item is named by the name it has in `solution.yaml`, never by an id. Its id is made from its place in the hierarchy, so it is the same on every load.
- What an item holds is given by its name (`items`), for every other item of a kind (`kinds`), or for the rest (`otherwise`). A single value can be a choice as well: one for some items by name, another for the rest. It goes by the name the item started with, so renaming an item does not change what it holds.
- A text can have parts between `{{` and `}}` that are filled in when it is read, such as `{{name}}` for the item's name and `{{slug}}` for its name on disk. The comment at the top of a file says which.

`example.mjs`, which `npm run generate` runs, reads the files into one module (`backends/_example/gen/data.ts`, not committed), and the type check holds that module against the shapes in `backends/_example/shape.ts`: a field that is missing, misspelt or of the wrong type in a YAML file fails the type check, which names the field and the shape it is held against. `backends/_example/index.ts` turns the data into the messages of the contract and has no example name of its own; `start.ts` has what every example of the folder is made with, and `knowledge.ts` makes the second one. The unit tests check what types cannot: that every name a file uses is the name of exactly one item.

## The editors

`editors/adp/` says, for every kind of the catalogue, what the `.adp` file of an element of that kind holds and where such an element can be. A kind is called an editor there, and its folder is named as its type without `adp/` and the version: `editors/adp/structure-group/` is of `adp/structure-group@0.0.1`. Nothing of the experiment reads these files yet: the pages and the storage go by the catalogue as before, and a unit test holds the two together.

| File | Holds |
| --- | --- |
| `<editor>/editor-settings-schema.json` | A JSON Schema (2020-12) of the settings of an element of the kind: what its `.adp` file holds, read as YAML. For a kind that is kept as a folder, its `$defs/userSettings` is the schema of the `.user.adp` beside it |
| `<editor>/editor-relations.yml` | What an element of the kind can be placed in (`parents`) and what can be placed in it (`children`). A side names the only editors that are `allowed`, where an empty list means none, or the ones that are `disallowed`, where every other editor is allowed |
| `editor-settings-common-schema.json` | What the settings schemas share and refer to: ids, names, the list of editors, kinds, icons, file names, places and boxes on a canvas, notes, arrows, links, and what every element, every folder and every level keeps |
| `editor-relations-schema.json` | The schema of a relations file |
| `editor-settings-all-schemas.json` | Every settings schema in one file: an `.adp` file is checked with the schema of the kind it names. It is written from the other files, which it holds under `$defs` as they are; `WRITE_EDITORS=1 node test/unit/run.mjs editors` writes it again |

The schemas come in the shapes the kinds are kept in. A level (a solution, an area, a group, an application, a component of TypeScript files, an ontology model) has its elements, the kinds it takes, and a canvas with places, arrows and notes. A kind that is kept as a folder but holds no elements (a data pipeline, a page) has how its folder shows and nothing on a canvas. A kind that is kept as one file, inside the file of its parent, or that is any file of a folder has no `.adp` file in the experiment; its schema says what one would hold. What a level may say it takes (`accepts`) is what its relations allow as elements, and every folder also allows `adp/structure-file`: a file is in a folder without being added as an element.

## Tests

`npm test` runs both kinds; the pages have to be built first (`npm run check`). What more than one test file needs is written once: `test/unit/support.ts` (a page on a world, and what a call was refused with) and `test/e2e/page.mjs` (the rows of the Explorer, typing, and the errors of a page).

- `npm run test:unit` (`test/unit/`, Node's own test runner): the backend in the page asked directly, the stores as a page uses them, the Markdown of a note and what the keys do to it, the wire with messages lost and connections cut, every message and call of the contract as bytes and as JSON, the checks of the build, the example data as its YAML files have it, the editors (that there is one for every kind of the catalogue, that the `.adp` and `.user.adp` files of the example are what the schemas allow and files with something wrong are refused, and that the relations agree with each other, with the catalogue and with what the example and the wizard put in one another), the conversations with the agent, the New Project wizard: that its sizes, questions and recipes fit each other and the catalogue, and the project that is made of the answers, and the examples: that a copy of the project that opens is that project in its hierarchy, levels, documents, files, git, status and window and is changed without changing it, that the knowledge management example has its eight tools with every link leading to an item, and that a copy is still there when the storage is read again.
- `npm run test:e2e` (`test/e2e/`, Playwright with Chromium): a walk of 205 steps through the login page, the projects and every part of the IDE, which has to work and has to show the same thing, step by step, with the storage in memory, in the browser, across the wire inside the page, and at a service behind a real WebSocket. Beside it: a reload and a second tab with the storage in the browser, where what one tab keeps of its own leaves the other's Undo alone, every kind of item opened with an empty storage, what the pages say with a storage that is slow, takes no changes, is away, or goes away and comes back, and that a document that arrives late leaves a name that is being typed alone; the canvas, where a card follows the pointer with its arrows, the plane moves and zooms around the pointer, and the shared layout puts everything back, going into a card zooms in until the card covers the document area, to a canvas and to a tool, going higher zooms out of that card again, what showed and what shows now taking the same time at the same pace with a fade over all of it, and the back and forward buttons of a mouse, pressed through the browser's own input, lead through what the document area showed; the Toolbox, which offers for the canvas and for every tool what can be added there, adds it where it was dropped or where it belongs, and leaves it selected; the notes of a canvas, typed in with the bar and the keys, ticked, coloured, moved, resized, deleted and brought back; a component of the project, with the TypeScript files it is made of, each opened as its text, and the page that shows it leading to it; the Git graph, which keeps its lines when the log is kept to a branch; fields that are typed in (the search and a name in the Explorer, a commit message, the name of an attribute, a question to the agent) while another tab changes the project or an answer arrives; the Agent tool window with conversations that are over, questions and a reload; the New Project wizard for every kind of solution, where the hierarchy the wizard shows has to be the one the IDE opens with; the eight tools of knowledge management, which the wizard brings with a document each, drawn with nothing cut off and an element shown in the Properties; and a project made as a copy of an example, where a link in one tool opens the item it names.

`node test/e2e/record.mjs dist trace.json [backend]` writes what a walk saw, and `node test/e2e/diff.mjs a.json b.json` compares two of them.

## Moving between the pages

Every page shares one background, so nothing flashes, and a page turns a few degrees as it leaves or arrives. Going on (start, login, projects, IDE) turns one way and going back turns the other.

Where the browser runs a view transition between two documents, `transitions.css` asks for one and a link simply navigates. Elsewhere `nav.ts` turns the page out before it leaves, and the next page turns in once it is drawn. A page's script is marked `blocking="render"`, so a page is first painted complete. With reduced motion set, pages change without the turn.

The theme, font size and density chosen in the IDE's settings are kept in the browser's local storage (`storage/local.ts`) and applied on every page before the first paint.

## The splash screen

A cloud of points that is one picture from the front and another from the side. Each point keeps its height; its place from left to right is the picture in front, and its depth is the next picture. Turning the cloud a quarter brings the next picture to the front: lines of text, then a diagram, then a hierarchy, then a knowledge graph. Nothing is redrawn. The same points are looked at from somewhere else, which is what "a different perspective" says about text and visuals, about software development, and about what people and AI know of a solution.

The cloud turns by itself until it is turned by hand (the four buttons, a click, or the arrow keys), and moving the pointer rocks it, so the depth behind the flat picture shows. With reduced motion set, it changes picture without turning.

## What it is not

- Not a host: it runs no ADP tool and reads no specification or definition. The tools in the document area are drawings of what such tools could look like.
- Not a service: the storage contract and the wire are here, and no service that implements them is hosted.
- Not an agent: the Agent tool window answers from what the storage knows of the project. No language model is asked.
- Not a generator: the New Project wizard makes the hierarchy of a project, and writes none of its code.
- Not specified: there is no feature under `specs/` for it. A specification comes first if this is to become one.
- Not self-contained offline: the fonts (Inter and JetBrains Mono) come from Google Fonts, and the pages fall back to system fonts without a connection.
