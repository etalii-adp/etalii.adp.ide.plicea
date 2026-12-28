/* What a tool says of itself to the catalogue, in the tool.ts of its folder: the kind of item it is of. A backend
   serves these as the kinds of the catalogue; a page reads them from the storage, never from here. */

import type { DiskForm, FolderForm } from './disk';
import { typeNow } from './formerly';
import type { WizardElement, WizardTemplate } from './wizard-element';

export type { WizardElement, WizardTemplate } from './wizard-element';

/* what a tool is: a diagram, a designer or an editor */
export type ToolWord = 'Diagram' | 'Designer' | 'Editor';

export interface ToolKind {
  /* what an item of the kind says its kind is */
  name: string;
  /* what the kind belongs to and what it is, as its type has it after adp/, and as its folder is named */
  called: string;
  /* what the kind was called before (etalii.adp spec 117, FR-040): a file that names it so is read as the kind, with
     no problem, and is written with what it is called now (data-gis-geojson was data-gis-geojson) */
  formerly?: readonly string[];
  label: string;
  icon: string;
  colour: string;
  /* how an item is kept: a file suffix, the files of its folder, or '@' for inside its parent's file; without one it
     is a folder of its own. A file of the folder whose name starts with '*' is named after the folder, and then the item
     wraps the folder: what else it holds is under it, as a .NET project is the folder of its Atlas.Grid.csproj */
  stored?: string | readonly string[];
  /* the other endings a file of an item of the kind may have, where stored is one ending: a file with one of them
     under a level that takes the kind is an item of it too, as .ily beside .ly (etalii.adp spec 120). Where stored is
     the files of a folder, the names the first of them had before: one is read where the file of now is not there */
  also?: readonly string[];
  /* what an item of the kind opens in, and what that is; a kind without one shows what it holds */
  tool?: string;
  word?: ToolWord;
  /* the kinds an item of the kind takes, where the kind decides that: the accepted tools a new item of it starts with,
     which a person changes per item afterwards */
  takes?: readonly string[];
  /* true where the tool is part of the system (src/core/loader/system.ts): it cannot be taken away, and the code that is no
     tool's may name it, through system.ts alone */
  system?: true;
  /* true where files can be placed in an item of the kind, beside what it accepts */
  holdsFiles?: true;
  /* true where groups and links can be placed in an item of the kind, beside what it accepts */
  holdsGroups?: true;
  /* the lists the tool offers a choice from, by their names */
  options?: Readonly<Record<string, readonly string[]>>;
  /* true where the tool reads and writes real files; until a tool does, a real workspace opens its documents as text
     (research R8) */
  files?: boolean;
  /* true where the document its tool reads is the text of its file as it is, with nothing around it */
  text?: boolean;
  /* true where the file of an item is no text, as a picture is none: the document its tool reads and writes is the bytes
     of the file, as one text in base64 (src/core/platform/texts/base64.ts), and nobody reads or types it as text. Undo puts
     the bytes back that were there */
  binary?: true;
  /* true where, until its tool reads and writes real files, a real workspace shows an item of the kind with its tool
     from the text of its file, read-only, and changes it as text alone */
  shownFromText?: boolean;
  /* true where a new item of the kind takes what the level it is added to takes, as a group does */
  inherits?: boolean;
  /* true where a plain file of a level whose name ends in the kind's stored ending, or in another it may have (also), can
     be made an item of it from the file's context menu, keeping the file */
  adopts?: boolean;
  /* where an item of the kind can be started (the Run menu lists it): 'started' where a run of it starts at once, and
     'queued' where it waits for its turn, as a suite of tests does; the kinds that are queued are what Run All Tests
     runs */
  run?: 'started' | 'queued';
  /* the endings of the files whose programs the tool debugs, as '.cs' (ide-debug): the code editor offers breakpoints
     beside the lines of a file with one of them */
  debugs?: readonly string[];
  /* true where its tool builds, tests or runs something whose output the Console tool window shows (ide-console) */
  outputs?: true;
  /* true where a level that says nothing of what it takes takes items of the kind */
  everywhere?: boolean;
  /* true where an item of the kind can show on its level's canvas as a note whose text is the text of its file, in the
     place of its card; its document has to be that text (text) */
  notes?: true;
  /* true for the one kind a new project's first document, which says what the New Project wizard was told, is of */
  brief?: boolean;
  /* the areas of a new project (the New Project wizard) that take items of the kind, beside the kinds an area names
     itself */
  areas?: readonly string[];
  /* what the New Project wizard offers of the tool among the tools a team thinks with: the option it is picked by and
     what that says, and the one item a new project then starts with and what that says */
  offer?: ToolOffer;
}

export interface ToolOffer {
  /* what the option and the recipe are known by: km-<id> and knowledge-<id> */
  readonly id: string;
  readonly option: string;
  readonly about: string;
  readonly item: string;
  readonly itemAbout: string;
}

/* A tool another tool depends on (etalii.adp.ide.plicea, Peter 2026-12-13): the tool by its folder (ide-shell,
   knowledge-causal-loop), the versions of it that fit as an npm semantic version range (range, as
   https://docs.npmjs.com/cli/v6/using-npm/semver says: '>=0.0.1 <1.0.0', '^1.2.0', '1.x'), and
   whether the tool runs without it (optional): a tool that shares its documents runs alone where there is no
   collaboration, and gives the agent nothing where there is no agent. A need that is not optional is required: where
   that tool is not there, or runs at a version outside its range, the tool is not loaded. Each tool's needs are
   written as a literal list in its kind.ts (or its tool.ts), as scripts/tool-needs.mjs reads them, and the checks
   hold them to what the tool imports and reaches (test/unit/tool-interface.test.ts). */
export interface ToolNeed {
  readonly tool: string;
  readonly range: string;
  readonly optional?: true;
}

/* Where a tool can run (Peter, 2026-12-22): 'web' is the online version of Plicea, whose service runs in the browser and
   reaches no command, no network and no file of the computer, and 'local' is the program: the desktop app, or the
   service on a person's own computer or a server. A tool says it of itself in its tool.ts (runsOn), and nobody changes
   it: Settings > Tools shows it, and where Plicea runs at a place a tool does not run on, the tool is off
   (src/core/loader/loaded.ts, givenHere). */
export type ToolPlace = 'web' | 'local';
export const EVERY_PLACE: readonly ToolPlace[] = ['web', 'local'];

/* What a person wants to do with a tool, in the order Settings > Tools groups the tools by it in its Structured view: what
   each is called and what it is about. */
export const PURPOSES = {
  think: {
    name: 'Think and decide',
    about: 'Explore ideas, causes, plans and choices in a picture.',
    field: 'think',
    icon: 'bulb',
  },
  specify: {
    name: 'Specify and plan',
    about: 'Say what has to be made, and keep track of it.',
    field: 'specify',
    icon: 'checkbox',
  },
  write: {
    name: 'Write and read',
    about: 'Documents, pages and what you keep to read.',
    field: 'write',
    icon: 'text-memo',
  },
  data: {
    name: 'Data and knowledge',
    about: 'Describe, connect, question and show what is known.',
    field: 'data',
    icon: 'table',
  },
  map: { name: 'Maps and places', about: 'Everything that has a place on a map.', field: 'map', icon: 'globe' },
  code: { name: 'Code', about: 'Solutions, projects, source files and their tests.', field: 'software', icon: 'code' },
  app: {
    name: 'Apps and websites',
    about: 'What people see and use: pages, components and apps.',
    field: 'software',
    icon: 'window',
  },
  ai: { name: 'AI and agents', about: 'Models, prompts and what agents do.', field: 'ai', icon: 'sparkle' },
  run: {
    name: 'Services and releases',
    about: 'Where a solution runs, and how it gets there.',
    field: 'software',
    icon: 'server',
  },
  science: {
    name: 'Science and music',
    about: 'Formulas, molecules, notebooks and scores.',
    field: 'science',
    icon: 'beaker',
  },
  together: { name: 'Work together', about: 'Share the work with others, and keep its history.' },
  parts: { name: 'Libraries', about: 'Parts other tools are made of. You do not use them by themselves.' },
} as const satisfies Readonly<
  Record<string, { readonly name: string; readonly about: string; readonly field?: string; readonly icon?: string }>
>;
/* The fields of work a project can be for, as the New Project wizard offers them (etalii.adp spec 127): each purpose
   says the field it is of (field), and a purpose that says none is no field, as nobody starts a project to use a
   library. A purpose is its own field, but the three about software, which are one: what that one is called is said
   here, because no purpose is called so. */
export const SOFTWARE = 'software';
export const SOFTWARE_FIELD = {
  name: 'Software',
  about: 'Applications, websites and services, from one program to a whole platform.',
  icon: 'code',
} as const;
/** The field a purpose is of, or nothing where it is of none. */
export const fieldOf = (purpose: Purpose): string | undefined =>
  (PURPOSES[purpose] as { readonly field?: string }).field;
export type Purpose = keyof typeof PURPOSES;

/* What a tool says so that a person finds it (Peter, 2026-12-22): what it is used for, what it does in one sentence, and
   the words a person may look for who does not know what it is called: what it is also known as, the work it is for,
   and the technologies it is about. The Structured view of Settings > Tools groups the tools by it and searches it. */
export interface ToolDiscovery {
  readonly purpose: Purpose;
  readonly about: string;
  readonly keywords: readonly string[];
  /* true where a project of its field starts with it until a person chooses otherwise (the New Project wizard); a
     field has one to four such tools */
  readonly usual?: true;
}

/* The tool a kind is of: its type as the files of a project name it (adp/structure-group@0.0.1) without its version.
   Whatever asks what tool a type is of asks here, so a type is read in one way; a type a kind was called before is
   the kind's (typeNow). */
export const toolOf = (type: string): string => typeNow(type.replace(/@.*/, ''));

export interface WizardRecipe {
  id: string;
  name: string;
  about: string;
  /* the area of the hierarchy its elements go in, by name */
  area: string;
  /* the sizes it is for; none means every size */
  sizes: string[];
  /* the options that all have to be chosen for it to be offered */
  needs: string[];
  elements: WizardElement[];
  /* where it stands among the recipes of its area */
  at: number;
}
/* an option of one of the wizard's questions (by the question's id), which a tool brings */
export interface WizardOption {
  question: string;
  id: string;
  label: string;
  about: string;
  /* where it stands among the options of its question */
  at: number;
}
/* how projects and files of a language are named, and which kinds they are of: the option of the question on
   languages it is chosen by, and the kinds of a console application, of a project and of a file of it */
export interface WizardLanguage {
  id: string;
  label: string;
  about: string;
  short: string;
  console: string;
  project: string;
  file: string;
  main: string;
  named: (words: string) => string;
  /* the port its service listens at, so that those of two languages run beside each other */
  port: number;
  /* its console application, its service with an API and its worker: projects that run as they are */
  texts: Readonly<Record<string, string>>;
  templates: Readonly<Record<'console' | 'service' | 'worker', WizardTemplate>>;
  /* where it stands among the languages */
  at: number;
}
/* what a tool's recipes are made with: the sizes, the languages of the build, the label of an option and the sizes
   an option is asked about among some, and the shapes of elements */
export interface WizardMaking {
  all: string[];
  backed: string[];
  large: string[];
  languages: readonly WizardLanguage[];
  label: (optionId: string) => string;
  askedOf: (optionId: string, among: string[]) => string[];
  item: (name: string, kind: string, file?: string) => WizardElement;
  /* an item with what is in it: the text of its file, or the document its tool reads as JSON */
  begun: (name: string, kind: string, document: string | object) => WizardElement;
  /* a group of items of some kinds, which takes more of them */
  group: (name: string, kinds: string[], children?: WizardElement[]) => WizardElement;
  level: (name: string, kind: string, accepts: string[], children: WizardElement[]) => WizardElement;
  /* a file of a language, a group of them, and a level of code in a language that takes its files and groups */
  source: (language: WizardLanguage, name: string, file?: string) => WizardElement;
  sources: (language: WizardLanguage, name: string, files?: string[]) => WizardElement;
  code: (language: WizardLanguage, name: string, kind: string, children: WizardElement[]) => WizardElement;
  /* the element of a template and all it holds */
  template: (texts: Readonly<Record<string, string>>, template: WizardTemplate) => WizardElement;
}
export interface WizardPart {
  /* the kind of a file of a template whose ending no kind has, by its name; one tool brings it */
  otherFile?: string;
  options?: readonly WizardOption[];
  languages?: readonly WizardLanguage[];
  recipes?: (making: WizardMaking) => WizardRecipe[];
}

/* What a tool's folder declares of itself to both sides, in its tool.ts (etalii.adp spec 110, FR-022): typed, so that
   a mistake in its shape is a type error, and gathered by tools.mjs from the file alone. Its form on disk is imported
   with its declarations; what the pages alone read of it is in client/client.ts (src/core/client/contract/statement.ts), what
   the service alone reads in service/service.ts (src/core/platform/service/statement.ts). The shape of its document is the
   types of its document.ts, and what keeps it from reading a document is its client/reads.ts, which both
   sides read and which neither statement imports, so that neither side takes in what the other alone reads. */
/* What a tool's backend reaches beyond its project's files through ide-io (etalii.adp spec 116, FR-006): the commands
   it runs, by the name the program finds them by, and the hosts of the network it asks. ide-io refuses any other. */
export interface ToolIo {
  readonly commands?: readonly string[];
  readonly hosts?: readonly string[];
  /* true where it also asks the hosts of the https addresses its own settings name that only a person or the host
     instance sets (toolOwn.<name>.<key>, never a project's or a workspace's), as the Overpass endpoints a person lists:
     ide-io allows those hosts too, for the person whose settings name them */
  readonly configuredHosts?: true;
  /* true where it speaks over a WebSocket with a program it started on this computer, at the loopback alone, as the
     Node.js tools speak with the inspector of the program they debug (ToolCallIo.connect), or asks a server that runs on
     this computer over http, as a local SonarQube (ToolCallIo.ask) */
  readonly loopback?: true;
  /* true where it calls the addresses a person entered in its own documents, whichever they are, over HTTP, a WebSocket,
     TCP or UDP, as a REST client does (ToolCallIo.call and open). A program that others reach never calls an address of
     its own network for them (ide-io, service/net.ts) */
  readonly anyHost?: true;
}

/* What a tool without a kind is called where it has settings of its own or offers the agent functions of its own
   (src/core/platform/service/functions.ts): the name its settings are kept under (toolSettings.<name>.<key>) and its
   functions begin with, letters and digits, and what Settings > Tools call its row. */
export interface ToolNamed {
  readonly name: string;
  readonly label: string;
  /* the file it keeps of each item it was added to, by its ending, as .dependencies.adp: under that name in the folder of
     an item that is one, and beside the file of any other, under that file's name (src/core/platform/kept-file.ts). The
     service checks it with the tool's checks whenever it changes, and it goes where the item's file goes */
  readonly keeps?: string;
  /* the endings of the files it serves, as '.py', where it serves files of a project by their names (etalii.adp spec
     126, contracts/language-tool.md): its service answers its calls for any such file of the project, named in the
     call's `file` by its address from the project's root, and those that name no file, without the tool having been
     added to an item */
  readonly serves?: readonly string[];
  /* the kinds it adds a way to on every item, each by its type, as adp/structure-group: its service answers the agent's
     calls for an item of one without the tool having been added to it */
  readonly answers?: readonly string[];
}

/* Whether an address from a project's root is a file a tool serves by its endings: a plain path of forward slashes
   that steps nowhere, whose name ends as one of them says, in any case. */
export function servesFile(serves: readonly string[] | undefined, address: unknown): address is string {
  if (!serves?.length || typeof address !== 'string' || !address || address.length > 1000) {
    return false;
  }
  const parts = address.split('/');
  if (
    address.includes('\\') ||
    parts.some(part => !part || part === '.' || part === '..') ||
    /^[A-Za-z]:/.test(address)
  ) {
    return false;
  }
  const name = address.toLowerCase();
  return serves.some(ending => name.endsWith(ending.toLowerCase()));
}

/* The repository a person can add a tool to, in place of a kind: the project, or a link to another repository. */
export const REPOSITORY = 'git:repository';

/* What a tool without a kind is added to with Add Tool, where the ways it adds show only where a person added it
   (Item.tools): what it is called there, and the kinds it is added to, each by its type, as adp/structure-group, or
   REPOSITORY. The pages have the same of the ways themselves (AddedWay.added); this is what the service knows. */
export interface ToolAddedTo {
  readonly label: string;
  readonly kinds: readonly string[];
}

/* What a new item of a kind starts with (a tool's disk/starter.ts): newExampleFile where a person adds it, a small
   document that shows what the tool is for, and newEmptyFile where the agent adds it, to fill it itself: the structure
   of the document and no items in it. */
export interface Starter {
  readonly newExampleFile: (name: string) => unknown;
  readonly newEmptyFile: (name: string) => unknown;
}

/* A tool's starter, from what it says of itself; nothing where it has neither. A tool that has one of the two starts
   every new item with that one. */
export const starterIn = (shared: ToolShared): Starter | undefined => {
  const example = shared.newExampleFile ?? shared.newEmptyFile;
  const empty = shared.newEmptyFile ?? shared.newExampleFile;
  return example && empty ? { newExampleFile: example, newEmptyFile: empty } : undefined;
};

/* What a new item of a kind that is a level starts with in its folder (a tool's disk/starter.ts, newFolder): its files,
   each by its path in the folder, and the items it holds. Made of the name it is given, so that an item that is named
   for the first time starts with its new name. */
export interface NewFolder {
  readonly files: Readonly<Record<string, string>>;
  readonly items?: readonly NewFolderItem[];
}
/* An item it holds: a document with its text, or a group with the items in it. A project without a tool of its kind
   gets the file alone. */
export interface NewFolderItem {
  /* its kind, by its name, and its name on disk */
  readonly kind: string;
  readonly name: string;
  readonly disk: string;
  readonly text?: string;
  readonly items?: readonly NewFolderItem[];
}

export interface ToolShared {
  /* the kind of item it is; a tool without one cannot be placed in the hierarchy (etalii.adp spec 113, FR-007): it
     offers code to other tools, the page or the service, and the catalogue, the wizard, the Toolbox, New, Accepted
     Tools and the starters never see it */
  readonly kind?: ToolKind;
  /* where it stands in the catalogue, among the kinds of its set; a tool without a kind stands nowhere */
  readonly at?: number;
  /* true where a tool without a kind is part of the system (src/core/loader/system.ts) and cannot be taken away; a tool with
     a kind says so on its kind */
  readonly system?: true;
  /* where it stands among the tools a team thinks with, where the New Project wizard offers it */
  readonly offered?: number;
  /* the tools it depends on, each by its folder, with the versions of it that fit and whether it runs without it
     (ToolNeed): it is taken away with a tool it cannot run without, and it is loaded only where each of those runs at
     a version that fits (src/core/service/workspace/tools/tool-loading.ts) */
  readonly needs?: readonly ToolNeed[];
  /* where it can run, one place at least (ToolPlace); a system tool runs on each */
  readonly runsOn: readonly ToolPlace[];
  /* a word that says how far the tool is, as 'preview', 'beta' or 'showcase': Settings > Tools shows it as a tag beside
     the tool's name; most tools have none */
  readonly tag?: string;
  /* what a person finds it by: what it is for, what it does and its keywords (ToolDiscovery); a tool of a package made
     elsewhere may say none */
  readonly discovery?: ToolDiscovery;
  /* what a new item of it starts with where a person adds it: a small document that shows what the tool is for */
  readonly newExampleFile?: (name: string) => unknown;
  /* what a new item of it starts with where the agent adds it, to fill it itself: the structure of its document and no
     items in it */
  readonly newEmptyFile?: (name: string) => unknown;
  /* what the folder of a new item of it starts with, where the kind is a level, whether a person or the agent adds it */
  readonly newFolder?: (name: string, by: 'person' | 'agent') => NewFolder;
  /* what it brings to the New Project wizard */
  readonly wizard?: WizardPart;
  /* how a document that is an .adp of its own is read and written (src/core/platform/disk.ts) */
  // oxlint-disable-next-line typescript/no-explicit-any -- one slot holds the form of every tool's own document type, read and written both ways, so no one type fits
  readonly form?: DiskForm<any>;
  /* how a document that is the files of a folder is read and written */
  // oxlint-disable-next-line typescript/no-explicit-any -- one slot holds the form of every tool's own document type, read and written both ways, so no one type fits
  readonly folder?: FolderForm<any>;
  /* true where a file that names no kind is read by it */
  readonly unnamed?: true;
  /* the commands it runs and the hosts it asks through ide-io; none where it says nothing */
  readonly io?: ToolIo;
  /* what a tool without a kind is called, where it has settings or agent functions of its own (ToolNamed) */
  readonly named?: ToolNamed;
  /* what a person adds it to with Add Tool, where the ways it adds show only there (ToolAddedTo) */
  readonly addedTo?: ToolAddedTo;
  /* what Settings > Tools call a tool without a kind that is called by no name of its own, as the xUnit tests or a
     library: its row there switches it on and off and chooses its version, as the row of a tool of a kind does */
  readonly label?: string;
}
