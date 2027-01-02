# Plicea: architecture diagrams

Diagrams of Plicea as its code is now: the parts it is built of and how they reach each other, and the hierarchies of the types it works with. The [README](../README.md) and the pages of [docs/](./) say the same in prose and are where the rules are; [kinds.md](kinds.md) lists every tool type and [project-format.md](project-format.md) the form of a project on disk. Where a diagram and the code disagree, the code is right and the diagram is stale.

The same is a canvas of Plicea itself: `src/core/plicea-code.structure.adp` shows how the main types and functions link together, from a page to the files and git, with their members read from the source, the design patterns they follow, and a flowchart of one change. Open this repository as a project in Plicea and go to src > core > How the code links together. The Problems panel says when a type on it is no longer in its file.

The diagrams are Mermaid, which GitHub draws. A diagram names folders and modules as they are under `src/core/`: the pages under `src/core/client/`, the storage under `src/core/storage/`, and what answers it under `src/core/service/`.

- [Parts](#parts)
  - [The two forms](#the-two-forms)
  - [The pages](#the-pages)
  - [The layers of a page](#the-layers-of-a-page)
  - [The IDE page](#the-ide-page)
  - [The stores and the contract](#the-stores-and-the-contract)
  - [The backends](#the-backends)
  - [A call over the wire](#a-call-over-the-wire)
  - [The program](#the-program)
  - [The administration portal](#the-administration-portal)
  - [Tenancy: who reaches what](#tenancy-who-reaches-what)
  - [A tool's folder](#a-tools-folder)
  - [A tool's service](#a-tools-service)
- [Type hierarchies](#type-hierarchies)
  - [Tool types by how they are kept](#tool-types-by-how-they-are-kept)
  - [Tool types by the tool they open in](#tool-types-by-the-tool-they-open-in)
  - [What a level takes](#what-a-level-takes)
  - [The storage's types](#the-storages-types)
  - [What a page reads](#what-a-page-reads)
  - [The form on disk](#the-form-on-disk)
  - [The program's types](#the-programs-types)

## Parts

### The two forms

The same pages run in two forms. In the online version the program's service runs in a worker of the page, on the examples as a git repository in the worker's own file system; in a real workspace the program on a person's computer serves the pages and answers their storage from the files of a clone and the git of that computer.

```mermaid
flowchart LR
  subgraph online["Online version of Plicea (plicea.net)"]
    direction TB
    pagesA["Pages<br/>dist/pages/"]
    inpage["The program's service in a worker<br/>memory · browser · empty · slow · loopback · clone"]
    seed["The example archive<br/>examples/ as a git repository, with its remote"]
    idb[("IndexedDB<br/>(browser and clone backends)")]
    pagesA -- "the same messages over a port" --> inpage
    inpage --> seed
    inpage -.-> idb
  end

  subgraph real["Real workspace (a person's computer)"]
    direction TB
    pagesB["The same pages<br/>dist/pages/"]
    program["The program<br/>src/service/ + src/core/service/workspace/ → dist/workspace/<br/>http://127.0.0.1:4850/"]
    clone[("Files of a clone<br/>.adp · .user.adp · documents")]
    git[("git of the computer")]
    data[("Accounts, settings,<br/>project lists, links")]
    pagesB -- "Protocol Buffers over one WebSocket" --> program
    program --> clone
    program --> git
    program --> data
  end

  hostedsvc["A hosted service<br/>(none is hosted; tests run one)"]
  pagesA -. "?backend=hosted&service=wss://…" .-> hostedsvc
```

### The pages

Five pages of the user portal, each a module of its own built by `scripts/build.mjs`, with what they share as chunks under `portal/chunks/`. The start page loads no storage. The sixth page, `admin/`, is the administration portal: it leads to the user portal and is led to from no page of it ([The administration portal](#the-administration-portal)).

```mermaid
flowchart LR
  start["Start<br/>index.html · splash/"]
  login["Login<br/>login/"]
  projects["Projects<br/>projects/"]
  wizard["New Project<br/>wizard/"]
  ide["IDE<br/>portal/ide/"]
  about(["About page of the ADP site"])

  start --> login
  start -.-> about
  login -- "sign in" --> projects
  projects -- "Open / double click" --> ide
  projects -- "New Project" --> wizard
  wizard -- "Cancel / Escape" --> projects
  wizard -- "the project it made" --> ide
  ide -- "project menu" --> projects
  ide -- "sign out" --> login

  portal["portal/<br/>page.html · boot.ts · nav.ts · page.ts · dom.ts · popups.ts · mark.tsx · prefs.ts · css/"]
  portal -.- login & projects & wizard & ide & start
```

### The layers of a page

A page reaches data only through the storage boundary: it imports `storage/index.ts`, `local.ts`, `ids.ts`, `rules.ts` and `text.ts`, and nothing behind them. The backend a visit uses is picked in `client/portal/connect.ts`, the composition root of the pages, which sits with the pages so that the storage imports nothing of the service, which reads only the names of the backends (`service/backends/names.ts`) up front and loads the backend picked when the page connects; the shared view of a collaboration takes its own storage from `client/collaborate/shared-view.ts`. The pages that open no project (login, projects, wizard) are given no tool set, and those that open one are given only what the content of a project is read, written and shared with (`client/portal/tools-given.ts`); `scripts/build.mjs` refuses a login, projects or wizard page that loads a tool's folder, a backend or the YAML parser before it asks for more.

The folders are in layers, and `scripts/checks.mjs` holds them (`LAYERS`): from the bottom the log and the contract's generated code, the rules and shapes a page and the storage share, git's port and its differences, the foundations of the tools (the platform, `src/core/platform/`, what a tool declares itself with, and the loader, `src/core/loader/`, which finds, loads and gives the tools, the tool kit and the page's primitives it is built from, the shapes a collaboration is described with, `src/core/disk`), the tools, the storage, git's adapters, what the tools serve the program (the Git store of git-storage), the service, and the pages. An import that goes up a layer is refused unless `scripts/checks.layers.json` lists it with its reason; that list only shrinks. What the shared code (all of `src/` outside `src/tools/`) offers and only one tool uses belongs in that tool's folder: `scripts/checks-single.mjs` refuses it, also where a tool reaches it through the tool kit or a face of the IDE's tools, unless `scripts/checks.single.json` lists it with the reason it is shared all the same; that list only shrinks too. `scripts/checks.mjs` refuses a build that crosses the boundary, that imports from the program, or that names the example data outside its own files.

```mermaid
flowchart TB
  subgraph pages["Pages (src/core/client/splash, login, projects, wizard, ide)"]
    modules["Modules (*.ts)<br/>state and behavior, no markup"]
    templates["Templates (*.tsx)<br/>Preact components, no state"]
    modules -- "draw(element, h(Component, props))" --> templates
  end

  subgraph tools["src/tools/adp-users/ — a folder per tool the pages show"]
    views["view.ts / .tsx / .css"]
    docT["document.ts"]
  end

  subgraph boundary["Storage boundary (what a page may import)"]
    index["storage/index.ts<br/>Storage · ProjectStorage"]
    connectR["client/portal/connect.ts<br/>connect(): picks and loads the backend"]
    local["local.ts<br/>kept in this browser"]
    rules["rules.ts · ids.ts · text.ts<br/>rules a page and the storage share"]
  end

  subgraph storage["Behind the boundary (src/core/storage/)"]
    stores["stores/<br/>13 stores"]
    link["link.ts · listeners.ts"]
    backendI["backend.ts<br/>interface Backend"]
    gen["gen/<br/>TypeScript of the contract"]
    contract["contract/*.proto"]
  end

  subgraph backendF["What answers the storage (src/core/service/)"]
    backends["backends/<br/>memory · browser · empty · slow · loopback · hosted · workspace"]
    disk["disk/<br/>the form of a project on disk"]
    backendTools["tools/&lt;set&gt;/&lt;tool&gt;/<br/>disk (declarations, form) · collaborate"]
  end

  modules --> index & local & rules
  modules --> views
  index --> stores --> link --> backendI
  backends -. implements .-> backendI
  backends --> disk
  disk & backends -- "through tools-*.ts" --> backendTools
  backendTools -. "shape of a document" .-> docT
  stores & backends --> gen
  contract -- "npm run generate (buf)" --> gen
```

### The IDE page

`portal/ide/window/shell.ts` alone touches the page as it loads and mounts every part, for the two pages that are drawn by it: `ide/main.ts` and `admin/main.ts` each say what their page is (`portal/ide/window/portal.ts`: its tool windows, whether a level has a canvas, the gathered views of its tools) before they start it, and a part asks the portal where the pages differ. What the window remembers (the selection, the tabs, what is expanded, the docks, the filters of the log) is `portal/ide/state.ts`, whose every member is a signal of `@preact/signals-core`; a list, a set or a record is replaced by `update`, never changed in place, and one effect of `state.ts` hands it to the storage to keep. A part (`explorer`, `editor`, `properties`, `status`, `title`, `problems`, `commit`, `git`, `agent`, and `marks` for the selection as the document area marks it) is an effect that `shell.ts` registers through `portal/ide/window/parts.ts`: it reads what it shows from the state and from the stores while it draws, and it is drawn again when something it read changed, once for a batch of changes (`changes`), and at no other time. A store's change, the page's own as well, counts as a change of what was read from it (`storage.onApplied`); what a module keeps for itself beside the state, as the tab the Git tool window shows, is a small signal of its own (`own()`); what a tool says changed in what it draws is a counter in the state (`host.shell.redraw`, `toolChanged`). Code that changes the state names no part and draws nothing, so no two parts import each other, and the Properties keep the field somebody types in while they are drawn again around it. The document area opens an item in the tool its tool type names: a view of its own in `src/tools/adp-users/<tool>/<version>/`, or a designer that several tool types share, in `src/tools/base/library-designers/0.0.1/`, drawn with what `portal/ide/tools/` holds.

```mermaid
flowchart TB
  main["shell.ts<br/>mounts the parts and registers each as an effect"]
  parts["state.ts · parts.ts<br/>the window's state as signals; explorer · editor · properties ·<br/>status · title · problems · commit · git · agent · marks"]
  storageTs["storage.ts<br/>the stores the page reads,<br/>the one way it carries out a command"]
  stateTs["levels.ts · model.ts · kinds.ts · types.ts"]

  subgraph shell["Shell"]
    titlebar["titlebar.ts"]
    docks["docks.ts · sash.tsx"]
    keys["keys.ts"]
  end

  subgraph left["Left dock"]
    explorer["explorer.ts<br/>Logical / File System view"]
    commit["commit.ts · shelf.ts<br/>changelists, commit"]
  end

  subgraph center["Document area"]
    docarea["document-area.ts · trail.ts · open.ts"]
    canvas["canvas.ts · notes.ts · markdown.ts · note-text.ts<br/>a level as cards, arrows and notes"]
    shared["portal/ide/tools/<br/>code · contents · diff · merge · across · shared<br/>(flow · form · check · code designers: src/tools/base/library-designers/0.0.1/)"]
    own["src/tools/adp-users/&lt;tool&gt;/view.ts<br/>mind map, timeline, Wardley map, …"]
  end

  subgraph right["Right dock"]
    properties["Properties<br/>ide-properties/client/window.ts"]
    toolbox["Toolbox<br/>ide-toolbox/client/window.ts"]
    agent["Agent<br/>ide-agent/client/window.ts"]
  end

  subgraph bottom["Bottom dock"]
    problems["Problems<br/>ide-problems/client/window.ts"]
    gitPanel["git.ts · commits.ts · branches.ts · refs.ts · file-history.ts"]
  end

  main --> shell & left & center & right & bottom
  explorer & docarea & properties & commit & gitPanel & agent -- "change the state" --> parts
  storageTs -- "a store changed" --> parts
  parts -- "draws again what read it" --> explorer & docarea & properties & problems & commit & gitPanel & agent & titlebar
  docarea --> canvas
  docarea -- "kind with a shared tool" --> shared
  docarea -- "kind with a tool of its own" --> own
  left & center & right & bottom --> storageTs
  left & center & right & bottom --> stateTs
```

### The stores and the contract

`Storage` holds what is not of one project; `ProjectStorage` holds the stores of the project that is open. Each store answers to one service of the contract (`src/core/storage/contract/adp/storage/v1/`), reads a snapshot, keeps one object per thing and brings it up to date from the events the backend tells. `envelope.proto` carries every call, `common.proto` holds what services share and `kept.proto` what is kept of a project.

```mermaid
flowchart LR
  subgraph S["Storage (one per page)"]
    catalogue["CatalogueStore"]
    identity["IdentityStore"]
    projectsS["ProjectsStore"]
  end
  subgraph P["ProjectStorage (the open project)"]
    solution["SolutionStore"]
    levels["LevelsStore"]
    content["ContentStore"]
    gitS["GitStore"]
    status["StatusStore"]
    workbench["WorkbenchStore"]
    history["HistoryStore"]
    agentS["AgentStore"]
  end
  link["Link<br/>one way to the backend"]

  subgraph C["Contract (services)"]
    cCat["Catalogue<br/>Read · ReadIcons · ReadProjectWizard"]
    cId["Identity<br/>SignIn · SignOut · CreateAccount · SetSettings …"]
    cProj["Projects<br/>Read · Open · Create · Add · Clone · Forget"]
    cSol["Solution<br/>Read · Expand · Collapse · Reveal · Find ·<br/>Add · Rename · RenameFile · AddFile · Delete · Move · Link …"]
    cLev["Levels<br/>SetView · SetLayout · AddNote …"]
    cCon["Content<br/>Read · ReadFile · Write · WriteFile · WriteSeveral"]
    cGit["Git<br/>Log · Commit · Shelve · Fetch · Push ·<br/>Branches · Merge · Rebase · Resolve …"]
    cSta["Status<br/>Read · Validate · Run"]
    cWb["Workbench<br/>Read · Write"]
    cHis["History<br/>Read · Undo · Redo"]
    cAg["Agent<br/>Read · Ask · Rename · Delete"]
  end

  catalogue --- cCat
  identity --- cId
  projectsS --- cProj
  solution --- cSol
  levels --- cLev
  content --- cCon
  gitS --- cGit
  status --- cSta
  workbench --- cWb
  history --- cHis
  agentS --- cAg
  S & P --> link
```

### The backends

`?backend=` picks a backend for the visit. One server answers every call of the storage contract: the program's service (`src/core/service/workspace/`), on a person's computer or in a worker of the page (etalii.adp spec 109). A backend only carries calls to it. `memory`, `browser`, `empty`, `administration` and `clone` are the worker, and differ in what it starts on (the example archive, nothing, or a clone of this repository) and where its files are kept (in memory, or in this browser's database); `slow` and `loopback` put delays and faults around a connection to it; `hosted` and `workspace` reach a service over a WebSocket; and the guest of a shared view has a worker of its own that started on nothing.

```mermaid
flowchart TB
  backendI{{"interface Backend<br/>call · watch · state · onState · close"}}

  subgraph workerFamily["Served by the worker (backends/worker/)"]
    memory["memory (default)<br/>the examples, in memory"]
    browser["browser<br/>the examples, in IndexedDB;<br/>tabs share one worker"]
    empty["empty<br/>nothing, in memory"]
    administration["administration<br/>the example data folder, in memory"]
    cloneB["clone<br/>a clone of this repository, in IndexedDB"]
  end

  subgraph around["Around a connection to the worker"]
    slow["slow[:ms|offline|read-only]<br/>Slow wraps another backend"]
    loopback["loopback<br/>faults on the way"]
    guest["guest<br/>what a host shares, as the files<br/>of one project in a worker of its own"]
  end

  subgraph wireFamily["Over a WebSocket"]
    hosted["hosted<br/>to &service="]
    workspaceB["workspace<br/>to the program that served the page"]
  end

  subgraph service["src/core/service/"]
    wire["backends/wire/<br/>client (Wire) · service (serveOn) · socket"]
    cat["catalogue/<br/>kinds from tool.ts · icon library · wizard"]
  end

  worker["src/core/client/worker/<br/>the program's service, the browser's git,<br/>a file system of its own"]
  archive["the example archive<br/>dist/pages/examples.bin"]
  program["src/core/service/workspace/ program"]

  memory & browser & empty & administration & cloneB & slow & loopback & guest & hosted & workspaceB -. implements .-> backendI
  memory & browser & empty & administration & cloneB -- "MessagePort" --> worker
  slow & loopback & guest --> worker
  memory & browser & administration --> archive
  hosted & workspaceB --> wire
  worker --> wire
  workspaceB -- WebSocket --> program
  worker --> program
```

### The online version on a clone

The published online version (etalii.adp spec 105) runs the program's own stores in the visitor's browser. A shared worker, `src/core/client/worker/`, holds one program for every tab of the site: its file system is lightning-fs in IndexedDB, and its git is the browser's git (`src/core/git/browser/`), which answers the questions of the git port (`src/core/git/port.ts`) with isomorphic-git as what each asks for, as the computer's git answers them, or refuses the ones a browser cannot do. A push of the examples' clone sends nothing; a push of a visitor's own project goes to their own repository through the relay's second passage, with their token (spec 106). The worker clones this repository at the commit the pages were built from, through the relay, with the files of `examples/` and no others, and the visitor's changes are commits on a branch of that clone. Each tab talks to the worker over a `MessagePort` with the same bytes as over the program's WebSocket (`port-socket.ts`). People make accounts and sign in on the sign-in page as on a computer, without a start code; the accounts are kept in that browser only, and the clone is brought up at the first call that is not of signing in, so the sign-in page fetches nothing of the repository (spec 105, amendment 1). Each account has workspaces, as a user of the program's data folder has (spec 101): the worker keeps a data folder in the browser with a user per account and its workspace Default, and the program lists the clone itself as the workspace Examples, which is never renamed, deleted or made in. Deleting a workspace names every project whose work is on no remote, and is refused unless the workspace's name is typed (spec 105, amendment 2). Where a browser has no shared worker, every tab runs the worker itself and a Web Lock lets one of them at a time write.

```mermaid
flowchart LR
  subgraph browser["The visitor's browser"]
    tab1["Tab: IDE page<br/>clone backend (Wire)"]
    tab2["Tab: projects / admin page<br/>clone backend (Wire)"]
    subgraph worker["SharedWorker src/core/client/worker/"]
      service["src/core/service/workspace/ service<br/>stores, projects, admin"]
      runner["src/core/git/browser/<br/>the port's questions, isomorphic-git"]
      fs[("lightning-fs<br/>IndexedDB")]
    end
  end
  relay["src/collaboration-relay/ (Cloudflare Worker plicea-git)<br/>1: this repository, read only<br/>2: a visitor's own repository, with their token"]
  github[("GitHub<br/>etalii-adp/etalii.adp.ide.plicea")]
  own[("The visitor's repository<br/>GitHub, Azure DevOps, GitLab, Bitbucket")]

  tab1 & tab2 -- "MessagePort (port-socket)" --> service
  service --> runner --> fs
  service --> fs
  runner -- "info/refs, git-upload-pack" --> relay --> github
  runner -- "git-receive-pack, Authorization" --> relay --> own
```

Tenancy (the architecture review's recommendation 9): the online version runs one program per browser, for the accounts made in that browser, with nothing shared between visitors and nothing kept anywhere but in that browser. The relay keeps nothing. Its first passage carries no credential; its second passes on the visitor's own Authorization to the service of their repository and logs nothing of it.

GitHub now and then refuses or fails the relay for a moment, since the relay reaches it from addresses it shares with others. `src/core/client/worker/patient.ts` asks for the clone again a few times, and gives up an answer that falls silent, before the page says that the repository cannot be read. Behind that notice the worker goes on asking for about four minutes, and the page opens by itself once the clone is there.

The worker also loads files of Plicea itself, the packages of the tools among them, and one that is refused is asked for again a few times. Where one keeps failing, or the worker's own script does not load, the page says so (`gone` in `CloneState`) and loads again by itself up to four times (`src/core/service/backends/worker/index.ts`). A page does the same for its own scripts and style sheets, from its head (`src/core/client/portal/dialogs/refused.ts`), and asks for the packages of the tools again (`src/core/platform/texts/repeated.ts`).

### A call over the wire

A call travels in an `Envelope`. A command carries an id; when its answer is lost it is sent again under the same id and carried out once. The events a command caused arrive before its answer.

```mermaid
sequenceDiagram
  participant Page as Page (a store)
  participant Wire as Wire client
  participant Service as Service (serve / program)
  participant Server as Server handlers

  Wire->>Service: Envelope{Hello}
  Service-->>Wire: Envelope{Hello}
  Page->>Wire: call(method, request)
  Wire->>Service: Envelope{Request id, method, bytes}
  Service->>Server: run the handler
  Server-->>Service: changes and answer
  Service-->>Wire: Envelope{Event} (each change)
  Wire-->>Page: watch listener: the store updates its objects
  Service-->>Wire: Envelope{Response id, bytes | Refusal | Fault}
  Wire-->>Page: answer, or Refused / Unreachable
  opt the page gives up
    Wire->>Service: Envelope{Cancel id}
  end
  loop while connected
    Wire->>Service: Envelope{Ping}
    Service-->>Wire: Envelope{Pong}
  end
```

### The program

`src/service/` starts the program, serves the pages at `http://127.0.0.1:4850/` and answers their storage over one WebSocket at the same address, with the service of `src/core/service/workspace/`, which registers the handlers of each store on a `Server` (`src/core/service/calls/core.ts`) and serves it with the wire service; the handlers work on real files and real git. The worker of a page runs the same service on a file system of its own with the browser's git, so both read and write the same form (`src/core/disk/`).

```mermaid
flowchart TB
  mainP["src/service/: main.ts · adp-workspace.ts · run.mjs<br/>arguments, banner, start code"]
  http["src/service/http.ts<br/>serves the pages, upgrades to a WebSocket"]
  service["service.ts<br/>makeWorkspace · attach"]
  serverP["Server + serveOn<br/>(from src/core/service/backends/wire/)"]

  subgraph storesP["src/core/service/workspace/stores/ (one per service)"]
    sCat["catalogue"]
    sId["identity"]
    sProj["projects"]
    sSol["solution"]
    sLev["levels"]
    sCon["content"]
    sGit["git, the git-storage tool's<br/>(src/tools/base/git-storage/0.0.1/service/)"]
    sSta["status"]
    sHis["history (Commands)"]
    sOth["others (workbench, agent)"]
    opened["opened.ts<br/>OpenProjects"]
  end

  subgraph projectP["A project on disk"]
    diskProject["project.ts<br/>DiskProject"]
    whereN["where.ts · nodes.ts<br/>repository, ref and root · the model"]
    hierarchy["hierarchy.ts"]
    write["write.ts<br/>Changes"]
    watch["watch.ts"]
    paths["paths.ts<br/>Roots"]
    createP["create.ts"]
    links["links.ts<br/>Links"]
  end

  port["src/core/git/port.ts<br/>the questions of git, typed answers"]
  subgraph gitP["src/core/git/program/"]
    answers["answers.ts<br/>reads what git wrote"]
    run["run.ts<br/>runs git, GitRefused"]
    gstatus["status.ts<br/>WatchedRoot"]
    others["log · commit · branches · update · push ·<br/>shelf · changelists · conflicts · file · ignore"]
  end

  accounts["accounts.ts<br/>Accounts · StartCode"]
  system["system.ts<br/>the folders of the system"]
  diskShared["src/core/disk/<br/>settings · level · differ · errors · names · root-files"]
  fs[("files of the clone")]
  gitBin[("git")]

  mainP --> http & service & system
  http --> serverP
  service --> serverP & accounts & links
  serverP --> storesP
  sSol & sLev & sCon & sHis --> opened
  opened --> diskProject & write & watch
  sGit --> gitP
  diskProject --> hierarchy & paths & diskShared
  write --> diskShared
  sProj --> createP
  diskProject & write --> fs
  gitP -- "asks" --> port --> answers --> run --> gitBin
```

### The administration portal

The page `admin/` is the shell of the IDE page with tools of its own, on a storage of its own. In the program a second `Server` answers it at `/admin/storage`, on a port of its own (the first free one after the user portal's, or the one `--admin-port` names), so that its pages are of another origin than the user portal's, or on the user portal's port with `--admin-on-user-port`, with the data folder as its one project. In the online version the worker runs the same administration service in the page, on a copy of the example data folder.

```mermaid
flowchart TB
  subgraph pageA["The page (src/core/client/admin/)"]
    mainA["main.ts<br/>what shows by the state of the program,<br/>says what the page is, mounts the shell"]
    setupA["setup.tsx<br/>set-up · data folder · sign-in"]
    actionsA["actions.ts · actions.tsx<br/>New User · Lock Out · Set Password ·<br/>End Sign-ins · Delete"]
    toolsA["tools/<br/>admin-portal · admin-users · admin-user ·<br/>admin-workspace · admin-repository"]
    shellA["portal/ide/<br/>portal.ts · shell.ts · the parts"]
    signA["portal/sign-in/"]
  end

  storeA["storage/stores/admin.ts<br/>AdminStore"]

  subgraph programA["The program (src/core/service/workspace/admin/)"]
    serviceA["service.ts<br/>makeAdmin · attachAdmin"]
    setUp["setup.ts<br/>SetUp: the administrator, admin.yaml"]
    dataFolder["data-folder.ts<br/>DataFolder"]
    usersA["users.ts<br/>Users: accounts and files held together"]
    repoA["repository.ts<br/>what git says, addresses cleaned"]
    sizesA["sizes.ts<br/>counted on request"]
  end

  subgraph inPageA["The online version (in the page)"]
    backendA["backends/worker/<br/>administration · clone:admin"]
    serveA["src/core/client/worker/<br/>the same service, in a worker"]
    exampleA[("a copy of examples/administration/<br/>in the worker's file system")]
  end

  kept[("the system's data folder<br/>admin/: the administrator's account, admin.yaml<br/>what is kept of passwords and sign-ins")]
  folder[("the data folder<br/>a git repository: .adp files alone")]
  clones[("the repositories of the users")]

  mainA --> setupA & shellA
  setupA --> signA
  shellA --> toolsA & actionsA
  toolsA & actionsA & setupA --> storeA
  storeA -- "/admin/storage" --> serviceA
  storeA -- "no program" --> backendA
  serviceA --> setUp & dataFolder & usersA & repoA & sizesA
  setUp & usersA --> kept
  dataFolder & usersA --> folder
  repoA -- "git, for what is shown" --> clones
  sizesA -- "sizes of files" --> clones
  backendA --> serveA --> exampleA
  serveA --> serviceA
```

What authenticates is in the system's data folder alone, and no arrow leads from it to the page: no call of `Admin` answers it, and nothing of it is written into the data folder (`test/safety/admin-secrets.mjs`). Of a user's repository git is asked for what is shown and the sizes of its files are counted; no file of it is read.

### Tenancy: who reaches what

The program is made for one computer and the people who sign in to it. What separates them is the account a connection signed in with: every call of the user portal's WebSocket names its account through the token of its hello, and each store answers it for that account alone. It is not a boundary between tenants that do not trust each other: they share the program's process, its files and the git credentials of the computer, so a deployment for several organizations, or for people who must not reach each other's work, runs one program for each of them, in a container of its own, with the variables of `deployment.ts` (`PLICEA_BIND_ADDRESS`, `PLICEA_TRUSTED_HOSTS`, `PLICEA_TRUSTED_ORIGINS`, `PLICEA_PUBLIC_URL`, `PLICEA_DATA_FOLDER`, `PLICEA_SETTINGS_FOLDER`).

```mermaid
flowchart TB
  subgraph computer["One program, one computer"]
    subgraph user["User portal (its own origin)"]
      a["account A: token of the tab or the browser"]
      b["account B"]
    end
    subgraph admin["Administration portal (another port, another origin)"]
      adm["the administrator"]
    end
    subgraph perAccount["Kept per account"]
      lists["the list of projects"]
      undo["Undo and Redo (Commands, byAccount)"]
      own["changelists and the shelf"]
    end
    subgraph shared["Shared by everybody"]
      started["the project the program was started on"]
      outside["folders outside the data folder"]
      gitCred["git and its credential helper"]
      kept[("the system's data folder: passwords, sign-ins")]
    end
    subgraph dataFolder["The data folder"]
      wsA["A's workspaces"]
      wsB["B's workspaces"]
    end
  end

  a --> lists & undo & own
  a --> wsA
  a -. "refused (projects.ts, confined)" .-> wsB
  a & b --> started & outside & gitCred
  adm --> dataFolder
  adm -. "never" .-> kept
```

| What | Kept for | Where it is held |
| --- | --- | --- |
| A sign-in | The tab, or the browser for thirty days; the program keeps its SHA-256 | `accounts.ts`, `src/core/storage/local.ts` (`plicea-session`, and `plicea-admin-session` for the administration portal) |
| The list of projects, what was opened last | The account | `stores/projects.ts` |
| What the New Project wizard remembers: a wizard that was left, for 30 days, and the choices and hosting service of the last project | The person, in this browser only; never a password, a token or an address, and never sent to the storage (etalii.adp spec 125) | `src/core/storage/local.ts` (`plicea-wizard-<person>`), `src/core/client/wizard/wizard-kept.ts` |
| Undo and Redo | The account and the project, while the program runs | `stores/history.ts` (`byAccount`) |
| Changelists and the shelf | The account and the project | The system's data folder, `accounts/<account>/projects/<project>/` |
| A workspace in the data folder | The account: what is entered, made, cloned into or cloned from in the data folder must be in one of the person's own workspaces (spec 101, FR-018) | `stores/projects.ts` (`confined`), `links.ts` (`confine`) |
| A folder outside the data folder, and the project the program was started on | Everybody who signs in (spec 101: "Open" of any folder of the computer) | `stores/projects.ts` |
| git's credentials | The computer: the program asks git, which asks its credential helper, and never asks for or keeps a credential itself | `git/run.ts` |
| A TURN credential of a collaboration | A signed-in account, made for twelve hours from the secret the TURN server shares | `deployment.ts` (`turnFor`), `stores/identity.ts` |
| The administrator's account and what authenticates | The administration portal alone; no call answers it | The system's data folder, `admin/` |

In the online version every project is in the browser's own worker, so the only tenant is the browser: the browser keeps what it keeps under `plicea-` and the database `plicea`, and a collaboration's guest sees only what its host shares.

### A tool's folder

Every tool has one folder in `src/tools/adp-users/`, named as the type of its tool type without `adp/` and the version: what the pages alone read of it is in its `client/` folder, what the service alone reads in its `service/` folder, and what both read beside them: what every tool type declares (its `tool.ts` and `settings-schema.json`), its `disk/` folder with its starter and form on disk, and the shape of its document ([A tool's service](#a-tools-service)). No module names a tool's folder: the build makes a package of each folder (`scripts/tool-package.mjs`, `scripts/tool-index.mjs`), the program and the pages load the packages and make the sets of them by the type of each tool type (`src/core/loader/packaged.ts`, `src/core/loader/client/page-packages.ts`), and the unit tests take the same of the folders while they are bundled (`scripts/tools.mjs`); no file of `src/tools/` is generated (Peter, 2026-12-15), so a tool is added by adding its folder and taken away by removing it. Where a tool stands in the catalogue is in its `tool.ts` (`at`, and `offered` for the wizard), and a tool made of another one says so there (`needs`); code several tools share is a tool of its own without a tool type (`library-geo`, `library-graph-query`, `library-xsd`, `library-mil-sym`), which they need and import through its public face as any other. A tool imports of another only its public face (`public.ts`, `client/public.ts`, `service/public.ts`), which `scripts/checks.mjs` holds. `npm run test:tools` takes every tool away in a copy of the sources, type-checks what is left and runs every recipe and example without it; every tool but the system tools can be taken away. The shared tests that need a document of some tool use the tools of the tests (`test/support/tools/`), which no build holds. The storage reads the tool types and the starters of the sets it is given, the IDE page the views, languages and properties of the tools it loads, and each tool the shape of its own documents.

```mermaid
flowchart LR
  subgraph declared["src/tools/adp-users/&lt;family-name&gt;/"]
    kind["tool.ts<br/>name, label, icon, color, kept as, tool, word, takes, options"]
    schema["settings-schema.json<br/>.adp (and .user.adp)"]
    starter["disk/starter.ts"]
  end

  subgraph folder["src/tools/adp-users/&lt;family-name&gt;/"]
    view["client/view.ts / .tsx / .css"]
    document["document.ts"]
    language["client/language.ts"]
    props["client/properties.ts"]
  end

  subgraph made["made of the folders, in no file of src/tools/"]
    package["tools/packages/&lt;tool&gt;@0.0.1/<br/>tool.json · client.js · service.js · serve.js · worker.js · style.css<br/>scripts/tool-package.mjs, tool-index.mjs"]
    sources["plicea:tools · plicea:page-tools<br/>the same, while a test is bundled (scripts/tools.mjs)"]
  end
  gSchemas["src/tools/tools-settings-common-schema.json"]

  kind & starter & document & view & language & props --> package & sources
  schema --> gSchemas
  package & sources --> setsR["the sets (src/core/loader/packaged.ts) · the page's source (src/core/loader/client/page-tools.ts)"]
  setsR --> storageR["storage (catalogue, starters, forms)"]
  setsR --> ideR["IDE page (document area, code editor, Properties)"]
  view & props --> host["host, handed to the tool where the page calls it<br/>ToolHost: a face of each IDE system tool<br/>shell, hierarchy, properties, problems, toolbox, collaboration,<br/>symbols, settings, administration (administration portal alone)"]
  view & props --> kit["src/core/client/portal/tool/kit.ts<br/>shapes, parts, components, graph and map drawing, DOM helpers"]
  host & kit --> contract["src/core/client/contract/contract.ts and types.ts<br/>the types of both directions, its own words"]
  toolHost["src/core/client/portal/ide/tool-host.ts<br/>the page's side, handed to each tool it calls"] -. hands .-> host
```

A tool's view reaches the page through the contract of `src/core/client/contract/` and the kit of `src/core/client/portal/tool/` alone: the `host` it is handed as the third argument of every call (a `ToolHost`, which the page implements in `src/core/client/portal/ide/tool-host.ts`; no module holds one to be imported) which is one face of each of the IDE's system tools (`host.shell`, `host.hierarchy`, `host.properties`, `host.problems`, `host.toolbox`, `host.collaboration`, `host.symbols`, `host.settings`, and `host.administration` for what the administration portal offers its own tools; `src/tools/ide/ide-*/`, named in `src/core/loader/system.ts`), each of which a tool names in its `needs`, and `kit.ts`, which holds nothing of the window, for what it is built from. A tool's backend and its form on disk reach Plicea through the public faces of the same system tools (`service/public.ts`, `disk/public.ts`) and never import the core; [system-tools.md](system-tools.md) lists every face and what it took over. The page reaches a tool only through the sets it is given and the tools it loads from their packages, whose shapes are in `contract.ts` too. The words of the contract are its own (`types.ts`): the page implements them, and the contract imports nothing of it. What a tool declares, and the storage reads, imports nothing of a page. `scripts/checks.mjs` holds all of it.

### A tool's service

What the storage does for one tool alone, and what every tool declares of itself, is in its folder, `src/tools/<set>/<tool>/<version>/`, with its tool type and settings schema at its root (`tool.ts`, `settings-schema.json`) and one folder per capability the tool provides: `disk/` with its starter and its form on disk, which the pages read too, and under `service/` the folder `collaborate/`. No module names a tool's folder, but that a view of a tool may import its own declarations: the program loads each tool from its package and makes the sets of them by the type of each tool type.

```mermaid
flowchart LR
  subgraph tool["src/tools/adp-users/&lt;family-name&gt;/"]
    declF["tool.ts · disk/starter.ts<br/>settings-schema.json"]
    diskF["disk/disk.ts<br/>DiskForm: read, write, empty"]
    collabF["service/collaborate/collaborate.ts<br/>SharedForm: lines, objects, welcome, page text"]
  end

  subgraph sets["the sets, made of the packages (src/core/loader/packaged.ts)"]
    gDeclared["kinds · starters"]
    gDisk["forms · folders"]
    gHtml["readers"]
    gCollab["collaborate"]
  end

  declF --> gDeclared
  gDeclared --> catalogueB["the catalogue and the starters of the backends"]
  diskF --> gDisk & gHtml
  collabF --> gCollab
  gDisk --> document["src/core/loader/documents.ts<br/>the form by the kind a file names"]
  gDisk --> others["backends · the program · the kit"]
  gHtml --> program["the program and the build, no page"]
  gCollab --> forms["src/tools/base/collaborate/0.0.1/service/forms.ts<br/>sharedFormOf · sharedKinds"]
  contracts["src/core/platform/disk.ts · src/core/platform/service/sharing.ts (SharedForm)"] -. implemented by .-> diskF & collabF
```

### A collaboration

Collaboration is a tool, `collaborate`, of the base set (`src/tools/base/`), which hands the tools that are shared what their forms are made with, so that they import nothing of it: taken away, the tools stay and share nothing (etalii.adp spec 113); its connection and protocol stay in the storage (`src/core/storage/collaborate/`). A collaboration shares one Scribbles drawing, mind map, causal loop diagram or knowledge table, or an area or a group with everything under it, between the host's IDE page and the shared view (`src/core/client/collaborate/`) of up to ten guests, browser to browser ([specs/102](https://github.com/etalii-adp/etalii.adp/blob/develop/specs/102-hosted-scribbles-collaborate/hosted-scribbles-collaborate.spec.md), its `contracts/` and `research.md`). There is no server of its own: the pages meet in a Trystero room over public Nostr relays, or a relay a setting or the page's address names, and talk over encrypted WebRTC data channels.

| Part | Folder | Does |
|---|---|---|
| Link | `src/core/storage/collaborate/link.ts` | `<shared view>#v1.<room>.<link>.<host key>`: 128 random bits for the room (its name and the password of its handshakes) and for each link's code, and the host's key, by which a guest knows the host's peer. Everything secret is after `#`, which a browser sends to no server. The signaling relays the host uses travel in the query (`collaborate-relays`, or `collaborate-relay` for a relay of one's own) |
| Channel | `src/core/storage/collaborate/channel.ts` | The room as a `Wire`: send, hear, who came and left, and trouble in words. The relays, STUN and TURN servers are a `Connecting`, which `connectingFor` (`src/core/storage/collaborate/wire.ts`) makes from the page's address, the person's settings, the deployment's (`PLICEA_COLLABORATE_*`) and the defaults, in that order |
| Protocol | `src/core/storage/collaborate/protocol.ts` | The messages, each with the protocol's version. A guest sends `join`, `patch`, `undo`, `redo`, `presence`, `again` and `leave`; the host sends `tools` (the version of the tool its project makes the documents of each shared tool type with, before it welcomes and whenever one is another: a guest whose page has another version of one leaves and says which; one that has none is asked whether the tool of the host may run in its browser, and gets it with an `ask` for `tool` only after a yes: `src/core/client/collaborate/tools-sent.ts`, `src/core/loader/sent.ts`), `welcome` (the drawing as its file's text, the trail, who takes part), `patched`, `presence`, `roster`, `access`, `trail`, `refused` and `ended` |
| Patch | `src/core/storage/collaborate/patch.ts` | A change as the objects set (as their lines) and the ids removed, and each participant's own steps, so that Undo takes back one's own. The lines are those of the form of the tool type that is shared, which every call is handed |
| Forms | `SharedForm` in `src/core/platform/service/sharing.ts`; the forms gathered and the helpers they are built with in the collaborate tool (`src/tools/base/collaborate/0.0.1/service/`: `forms.ts`, `canvas.ts`, `json-form.ts`, `text.ts`, `order.ts`, and `structure.ts`, the canvas of the solution, an area and a group), and `service/collaborate/collaborate.ts` in the folder of each tool that is shared (`src/tools/adp-users/knowledge-scribbles/0.0.1/`, `knowledge-mind-map/`, with its nodes in `nodes.ts`, `knowledge-causal-loop/`, with its objects in `objects.ts`, `knowledge-designer/`, with its objects in `objects.ts`) | The tool types that are shared and how each is held as objects with ids: a drawing as the objects of its file; a mind map as its nodes, each with the id of its parent and an order among its siblings that only a node that is added or moved changes, so that moves of two people among the same siblings both hold. A branch whose node another deleted is gone everywhere (`settled`). A causal loop diagram as its variables and loops, each with the id its file keeps, and its links, each known by the two variables it joins; a link to a variable another deleted is gone everywhere. A knowledge table as the table itself, each property, each view and each row, a property and a view with its members and a row with each cell a member, and each with an order (`order.ts`) that only one that is added or moved changes; a change carries what the object was, and the host sets only the members it changed, so that two cells of one row changed at once are both kept. The canvas of an area or a group (`canvas.ts`) as the place of each card, known by its item, each arrow, known by the two it joins, and each note. The guest's tool type is the tool type of the last crumb of the trail, or that of each item where a hierarchy is shared |
| Host | `src/core/storage/collaborate/host.ts` | The one place the drawing changes: checks each join (code, time, banned keys, room), refuses what a look-only guest sends, carries out a change and sends it to everyone, keeps who is away and gone, links, access and disconnects |
| Guest | `src/core/storage/collaborate/guest.ts` | Listens to the host's key alone, holds the drawing as the host sent it with its own changes laid over until answered |
| Guest backend | `src/core/service/backends/guest/` | The storage of the shared view: a worker that started on nothing, in memory, into which the page writes what the host shares as the files of one project, which the stores draw as any project. Every call but reading and writing what is shared and Undo is refused; a look-only guest's writes too. Where a hierarchy is shared, `scope.ts` holds its items, the canvas of each area and group in the levels, written through them as the IDE writes a canvas, and the documents as they arrive |
| IDE side | `src/tools/base/collaborate/0.0.1/client/` | The page side of the collaborate tool: `session.ts` starts and stops a page's collaborations (`Hostings`), `hosted.ts` binds them to what the page hands the part (`SharedPage`, which the shell builds in `portal/ide/documents/shared-page.ts`), `panel.ts(x)` is the host's panel, `presence.ts` and `guest.ts` hand a tool the others (`HostCollaborate` of the tool contract), and `part.ts` is what the page asks (`PageSharing`: whether and with how many an item is shared, Undo in a shared document, the end of every sharing). The shell reads it through `portal/ide/sharing.ts`, which answers that nothing is shared where the page was given no such part |

Where an area or a group is shared (`ScopeHosting` in `session.ts`), the host sends a guest the items (`items`: the ones above it, which open nothing, and under it every one whose tool collaborates, with the ones that lead to them), and then each document in a message of its own (`document`); a change, an Undo and a presence name the document they are of (`doc`), and each document has its own steps. Whenever the page draws again or reads something anew, what changed of the items or of a document goes to the guests; a canvas a guest changed is written as the host's own layout, its arrows and its notes.

A host's own step is written as a command of no history (`collaborated`), and the drawing's file is written as any other; a guest's page keeps nothing of the drawing once it left. `test/e2e/collaborate.mjs` and `test/safety/collaborate-guest.mjs` run a host and its guests through a relay on the loopback (`test/support/relay.mjs`).

## Type hierarchies

### Tool types by how they are kept

An element's `.adp` names its tool type by type (`adp/<family>-<what>@0.0.1`). The settings schemas compose what every element keeps (`element`) with what a folder keeps (`folder`), what a level keeps (`level`), what a folder that holds no elements keeps (`leaf`) and where a linked element's content comes from (`link`); these are the `$defs` of `tools-settings-common-schema.json`. A tool type kept as one file has no `.adp` of its own: it is one entry in the `.adp` of its folder.

```mermaid
classDiagram
  direction TB
  class Element {
    <<$defs/element>>
    id: ShortGuid
    name
    kind: adp/…@version
    icon?
  }
  class FileElement {
    <<one file>>
    one entry in the .adp of its folder
  }
  class FolderElement {
    <<$defs/folder>>
    .adp + .user.adp
    view: logical | files
    showAllFiles
  }
  class Level {
    <<$defs/level>>
    accepts: kinds
    children: entries
    canvas: places, arrows, notes
  }
  class Leaf {
    <<$defs/leaf>>
    children: none
    canvas: none
    fixed files, e.g. pipeline.did
  }
  class Linked {
    <<$defs/link>>
    repository
    ref: branch, tag or none
    root folder
    read-only at a ref
  }
  class AnyFile {
    <<adp/structure-file>>
    any file in an element's folder
    no .adp entry
  }
  Element <|-- FileElement
  Element <|-- FolderElement
  FolderElement <|-- Level
  FolderElement <|-- Leaf
  FolderElement <|-- LinkKind
  Level ..> Linked : groups, applications and TypeScript components may be linked
  LinkKind ..> Linked
  class LinkKind {
    <<adp/structure-link>>
    no elements, no canvas
  }
```

Which tool types have which shape:

```mermaid
flowchart LR
  element(["Element"])

  element --> level["Level<br/>(a folder that holds elements)"]
  element --> leaf["Leaf folder<br/>(fixed files, no elements)"]
  element --> linkK["Link"]
  element --> file["One file"]
  anyfile(["File: any file in a folder"])

  level --> lStruct["Solution · Area · Group"]
  level --> lApp["Web application ·<br/>Mobile app · Service · Source project · TypeScript component"]
  level --> lData["Ontology model · Knowledge graph"]

  leaf --> fData["Data pipeline"]
  leaf --> fAI["AI model · Agent"]
  leaf --> fRest["Web page · Component ·<br/>Release pipeline · Test suite"]

  file --> fiData["Data source · Schema · Vocabulary · Graph view ·<br/>Graph query · GeoJSON data"]
  file --> fiAn["Map view · Notebook · Query"]
  file --> fiAI["Prompt · Evaluation set"]
  file --> fiWeb["Theme"]
  file --> fiSrc["TypeScript file · C# file · Python file · Source file"]
  file --> fiDep["Environment · Validation procedure"]
  file --> fiKn["Mind map · Timeline · Dependency graph · Cascading dependency graph ·<br/>Tension graph · Values compass · Path dependency graph · Socio-technical configuration · Target audience personas diagram · SDG evaluation · Knowledge table · Gartner technology radar · Gartner hype cycle graph ·<br/>Wardley map · Causal loop diagram · Hierarchical requirement designer · Calendar"]
  file --> fiPl["Data store · Message channel · Platform service"]
  file --> fiDoc["Document"]
```

### What a tool's service tells is wrong as it finds it

A check of a tool's file format answers when the file changed (`DocumentChecks`). A service that learns what is wrong at its own time, as a language service does while a person types, tells it instead: `ToolServiceHost.found(source, files)` hands the project what a source found in each file, in place of what that source said of the file before, and `forgets` takes it away. The project keeps it by tool and source (`src/core/service/workspace/checks/told-findings.ts`, `ProjectTold`), settles a moment, and lists it in the Problems with the checks' findings, each with who found it (`Problem.foundBy`), leaving out one a check found at the same place too (`stores/status.ts`). `follows` tells such a service which files of the project changed, whoever changed them, and that the project closed. A tool without a tool type that names the endings of the files it serves (`ToolNamed.serves`) is asked by its type for any such file of a project (`tool-calls.ts`), and its calls for the agent are functions on the project (`agent/calls.ts`). The language tools are built on both, through the system tool `ide-language` ([tools.md](tools.md)).

### What is wrong follows the files it was found with

Whatever finds something in the files of a project says what it looked at while it does, and a change of the project then has it done again. It is one mechanism, `src/core/platform/service/follows.ts`, that every finder uses: `Follows.begin(name)` begins a check and forgets what it looked at before, the `Following` it gives notes each file the check reads or looks for (`reads`, also where there is none yet) and each folder it lists (`lists`), and `touchedBy(changes)` answers which checks a change touches. `Changes` reads the paths of a change as the project hands them on: a file, a folder that was renamed, which touches everything in it, or a folder that ends in `/.`, of which nothing says what changed.

| What finds | What it follows | Where |
| --- | --- | --- |
| The check of a tool's file format | The files it read beside its own (`beside`, `besideBytes`) | `project/beside-files.ts`, asked by `project/refresh.ts` |
| The check of an item that is a folder | Everything in the folder but what git ignores and packages, and what it read beside it | `checks/folder-checks/project-checks.ts` |
| A language service that is part of Plicea | The file, and each file and folder its tool read for it, as a schema the file names | `sessions/builtin.ts` of `ide-language` |
| A language service that is a program | A file it found something in, and the files of its language, since it says not which of them it read | `sessions/sessions.ts` of `ide-language` |

A new finder begins a check with `begin` and notes what it reads, and needs no rule of its own for what a change may touch. Validate goes the same way: it names every level as one that may have changed.

### Tool types by the tool they open in

A tool type opens in the canvas (a level), or in a tool, which is a diagram, a designer or an editor (`ToolWord`). The tool is named by `ToolName`; several tool types share a designer of `src/tools/base/library-designers/0.0.1/` (flow, form, check, code) or what `portal/ide/tools/` draws (the code editor, contents, differences, merges), and the others have a view of their own.

```mermaid
flowchart LR
  kind(["Kind"])
  kind --> canvasT["Canvas<br/>every level and a link"]
  kind --> diagram["Diagram"]
  kind --> designer["Designer"]
  kind --> editor["Editor"]

  diagram --> dFlow["flow (tools/base/library-designers/flow)<br/>Data pipeline · Release pipeline"]
  diagram --> dOnto["onto<br/>Ontology model"]
  diagram --> dGraph["graphview (tools/adp-users/data-graph-view, with library-graph-query)<br/>Graph view"]
  diagram --> dMap["geomap (tools/adp-users/analysis-map, with library-geo)<br/>Map view"]
  diagram --> dKn["mind · timeline · deps · cascade · tension · values · paths · wheels · personas · sdg · hype · hypegraph · wardley · loops<br/>Mind map · Timeline · Dependency graph · Cascading dependency graph · Tension graph · Values compass · Path dependency graph · Socio-technical configuration · Target audience personas diagram · SDG evaluation · Gartner technology radar ·<br/>Gartner hype cycle graph · Wardley map · Causal loop diagram"]

  designer --> gForm["form (tools/base/library-designers/form)<br/>Data source · AI model · Agent · Component · Theme ·<br/>Environment · Data store · Message channel · Platform service"]
  designer --> gCheck["check (tools/base/library-designers/check)<br/>Evaluation set · Test suite · Validation procedure"]
  designer --> gOwn["schema · page · kgraph · geodata · table · reqs · calendar<br/>Schema · Web page · Knowledge graph ·<br/>GeoJSON data · Knowledge table · Hierarchical requirement designer · Calendar"]

  editor --> eCode["code (tools/base/library-designers/code, drawn by portal/ide/tools/code)<br/>Prompt · Notebook · Query · Vocabulary ·<br/>TypeScript file · C# file · Python file · Source file · File"]
  editor --> eGq["graphquery (portal/ide/tools/code + library-graph-query)<br/>Graph query"]
  editor --> eDoc["doc<br/>Document"]
```

### What a level takes

What can be placed in what is said by no tool of another (etalii.adp spec 110): among the system tools (`src/core/loader/system.ts`) the system's rules say it, and otherwise what a level accepts, which starts as what its tool type takes (`takes` in its `tool.ts`) and is in the `accepts` of its `.adp`. The program and the online version's server ask it (`placedIn`, `src/core/loader/relations.ts`) before an element is added to a level or moved into one. Every folder also holds files without them being added as elements. A group takes what the level it is in takes, except a solution, an area, a graph view and a graph query; a link holds nothing that is placed here.

```mermaid
flowchart TB
  solution["Solution"] --> area["Area"]
  solution --> group["Group"]
  solution --> link["Link"]
  solution --> doc["Document"]

  area --> group
  area --> link
  area --> apps["Web application · Mobile app · Service · Source project ·<br/>TypeScript component"]
  area --> onto["Ontology model"]
  area --> kg["Knowledge graph"]
  area --> leafs["every leaf-folder and one-file kind:<br/>data, analysis, AI, web, component, deployment,<br/>quality, knowledge, platform, document"]

  group -. "what its level takes" .-> area
  kg --> gview["Graph view"]
  kg --> gquery["Graph query"]

  apps --> appKids["Group · Link · their sources<br/>(C# file, Python file, TypeScript file, Source file),<br/>pages, components and themes, schemas"]
  service["Service"] --> svcKids["Group · Link · Schema ·<br/>Source project"]
  apps -.- service
```

### The storage's types

The page's side of the storage: the stores, the one `Link` they share and the `Backend` they reach through it. The two ways a call fails are errors of their own.

```mermaid
classDiagram
  direction LR
  class Backend {
    <<interface>>
    name
    call(method, request, options) Promise
    watch(listener) unsubscribe
    state: ready | connecting | offline
    onState(listener)
    close()
  }
  class Wire
  class Slow
  class GuestWire
  Backend <|.. Wire
  Backend <|.. Slow
  Backend <|.. GuestWire
  Slow o-- Backend : answers late, not at all or read-only
  GuestWire o-- Backend : a worker that started on nothing

  class Server {
    on(method, handler)
    handle(method, request, id, connection)
    watch(listener, connection)
  }
  class Connection {
    account
    holds(project, item)
  }
  Wire ..> Server : envelopes over a port or a WebSocket
  Server o-- Connection

  class Storage {
    catalogue: CatalogueStore
    identity: IdentityStore
    projects: ProjectsStore
  }
  class ProjectStorage {
    info: ProjectInfo
    solution: SolutionStore
    levels: LevelsStore
    content: ContentStore
    git: GitStore
    status: StatusStore
    workbench: WorkbenchStore
    history: HistoryStore
    agent: AgentStore
  }
  class Link {
    one way to a backend
    calls on one project
  }
  Storage *-- Link
  Storage ..> ProjectStorage : opens
  ProjectStorage o-- Link
  Link o-- Backend

  class Refused {
    words for the user
  }
  class Unreachable
  Error <|-- Refused
  Error <|-- Unreachable
```

### What a page reads

What the stores hand a page (`storage/views.ts`): read-only shapes, each the same object for as long as it exists. An `Item` is one element of the hierarchy, with fields filled in by the store that owns them.

```mermaid
classDiagram
  direction LR
  class Item {
    id: ShortGuid
    name
    kind: KindName
    parent: Item | null
    children? / childCount?
    icon? fresh?
    accepts? link?: RepoLink
    flows?: [from, to][]
    file? files? ignoredFiles?
    — from levels: mode, showAll, shared, own, notes
    — from git: vcs, lastChange
    — from content: relations, attributes, required, definedIn
    pseudo? entries?
  }
  class KindInfo {
    name, label, icon, color
    stored?
    tool?: ToolName
    files?
  }
  class RepoLink {
    repo, ref, refs, resolved, root?
  }
  class Note {
    id, x, y, width, height
    color, text, author, addedAt
  }
  class Relation {
    from: Item
    to: Item
    label
  }
  class Problem {
    severity: error | warning | info
    message, item, paths, disables
    action?
  }
  class ProjectInfo {
    id, name, initials, color
    path, branch, about, opened
    asset, errors
  }
  class WindowState {
    selectedId, documentId, tabIds
    expandedIds, documentModes, views
    docks, active, hiddenSeverities, git
  }
  class Commit {
    hash, full, root, lane
    parents, parentLanes, message
  }
  class FileItem {
    pseudo: true
  }
  Item "1" o-- "*" Item : children
  Item --> KindInfo : kind
  Item o-- RepoLink
  Item o-- "*" Note
  Item o-- "*" Relation
  Relation --> Item
  Problem --> Item
  Item <|-- FileItem
  ProjectInfo ..> Item : root of
  WindowState ..> Item : by id
```

The documents a tool reads: each tool's shape is its folder's `document.ts`, which its own code and tests import, and no other tool.

```mermaid
classDiagram
  direction LR
  class Document {
    <<what a tool reads of an item>>
  }
  class FlowDocument {
    steps: Source | Validate | Transform | Map | Sink | Stage | Gate | Deploy | Test
  }
  class FormDocument {
    sections: [title, fields][]
  }
  class CheckDocument {
    rows: [what, Passed | Failed | Not run, owner][]
  }
  class ToolDocument {
    <<document.ts of a tool's folder>>
    mind map, timeline, Wardley map, …
  }
  Document <|-- FlowDocument
  Document <|-- FormDocument
  Document <|-- CheckDocument
  Document <|-- ToolDocument
```

### The form on disk

What `src/core/disk/` reads and writes, used by the program wherever it runs: every folder element has a `.adp` (`Settings`) and may have a `.user.adp` (`UserSettings`) that git ignores and that wins over it.

```mermaid
classDiagram
  direction LR
  class ProjectRead {
    root?: Part
    errors: DiskError[]
  }
  class Part {
    id, name, kind, icon?
    disk: name on disk
    entered
    text?
    folder?: Folder
  }
  class Folder {
    settings: Settings
    user?: UserSettings
    parts: Part[]
    beside: files beside the elements
  }
  class Settings {
    <<.adp>>
    id, name, kind, icon?
    view?, showAllFiles?
    accepts?
    link?: KeptLink
    children: Entry[]
    canvas: CanvasLine[]
  }
  class UserSettings {
    <<.user.adp>>
    view?, showAllFiles?
    canvas: PlaceLine[]
  }
  class Entry {
    id
    folder? | file?
    name?, kind?, icon?
  }
  class KeptLink {
    repository, ref, root
  }
  class CanvasLine {
    <<union>>
  }
  class PlaceLine
  class FlowLine
  class NoteLine
  class DiskError {
    the files it disables
  }
  ProjectRead o-- Part
  ProjectRead o-- DiskError
  Part o-- Folder
  Folder *-- Settings
  Folder *-- UserSettings
  Folder o-- "*" Part
  Settings o-- "*" Entry
  Settings o-- KeptLink
  Settings o-- "*" CanvasLine
  UserSettings o-- "*" PlaceLine
  CanvasLine <|-- PlaceLine
  CanvasLine <|-- FlowLine
  CanvasLine <|-- NoteLine
```

### The program's types

The main objects of `src/core/service/workspace/`: one `Workspace` per program, an `Opened` per project that a person has open, and the git a project's root is watched with.

```mermaid
classDiagram
  direction LR
  class Workspace {
    server: Server
    accounts: Accounts
    startCode: StartCode
    folders: Folders
    catalogue
    links: Links
    opened: OpenProjects
  }
  class Accounts
  class Account
  class StartCode
  class Links {
    linked repositories, kept under the data folder
  }
  class OpenProjects
  class Opened {
    disk: DiskProject
    git: WatchedRoot
    changes: Changes
    commands: Commands
    revisions per store
    conflicted
  }
  class DiskProject {
    id, folder, where
    root: Node
    roots: Roots
    kinds by type and name
  }
  class Roots
  class Changes {
    writes files, Stopped
  }
  class Commands {
    Undo and Redo
  }
  class WatchedRoot {
    git status of a root
  }
  class KeptLists {
    changelists
  }
  class KeptShelf {
    shelved changes
  }
  class GitRefused
  class NotFollowed
  class Stopped

  Workspace *-- Accounts
  Accounts o-- "*" Account
  Workspace *-- StartCode
  Workspace *-- Links
  Workspace *-- OpenProjects
  OpenProjects o-- "*" Opened
  Opened *-- DiskProject
  Opened *-- WatchedRoot
  Opened *-- Changes
  Opened *-- Commands
  DiskProject *-- Roots
  Opened ..> KeptLists : the git store keeps them per account
  Opened ..> KeptShelf : the git store keeps them per account
  Error <|-- GitRefused
  Error <|-- NotFollowed
  Error <|-- Stopped
```
