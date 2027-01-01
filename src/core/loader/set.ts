/* The tool sets the shared code works with (etalii.adp spec 110, FR-020, FR-021, contracts/tool-set.md): what an entry
   point hands it, so that no module of the shared code imports a tool. Each set is made of the packages of its tools
   (src/core/loader/packaged.ts), or, for the unit tests, of the tools' folders while they are bundled (scripts/tools.mjs); an
   entry point gives the sets it is made with (provideTools), in a module of its own that it imports first (its
   tools-given.ts), so that a module that reads them as it is loaded finds them there. */
import type { Sharing } from '../platform/service/sharing';
import type { DiskForm, FolderForm, FolderReader } from '../platform/disk';
import type {
  Starter,
  ToolAddedTo,
  ToolDiscovery,
  ToolIo,
  ToolKind,
  ToolNamed,
  ToolPlace,
  ToolShared,
} from '../platform/kind';
import { giveSharedKinds } from '../platform/service/shared-kinds';
import type { ToolFunction } from '../platform/service/functions';
import { knowFormerly } from '../platform/formerly';
import type { InsideForm } from '../platform/service/inside';
import type { AgentForm } from '../platform/service/agent';
import type { ToolCalls, ToolFound } from '../platform/service/tool-call';
import type { DocumentChecks, FindingChecks, FolderChecks } from '../platform/service/statement';
import type { ItemsForm } from '../platform/service/items';
import type { WorkerSource } from '../platform/service/tool-work';
import { joined } from '../platform/texts/joined';
import type { WizardPart } from '../platform/kind/wizard';

/* what the pages read of a set of tools, as the service does: how a document of a kind is read and written (its form
   on disk, and the kind a file that names none is read as), how a collaboration shares it, and how it holds items of
   its own, by the type of its kind. A page is given only this (modularity analysis F1): the catalogue, the wizard, the
   starters and the folders are the service's. */
export interface SharedTools {
  readonly forms: Readonly<Record<string, DiskForm<unknown>>>;
  /* the type of the kind a file that names no kind is read as, where a tool of the set reads it */
  readonly unnamed?: string | undefined;
  readonly collaborate: readonly Sharing[];
  readonly insides: Readonly<Record<string, InsideForm<unknown>>>;
  /* Brings what the pages read of the tools of kinds, by their types, where a page loads it when a document of a kind
     is first read (etalii.adp spec 116, part I): done once the forms are there, and nothing where they are already. */
  readonly ready?: (types: readonly string[]) => Promise<void> | undefined;
  /* Where how its documents are shared comes when a collaboration first needs it (etalii.adp spec 116, part I): the
     kinds it shares, by name, and what brings how every one of them is shared. */
  readonly sharingLater?: {
    readonly kinds: readonly string[];
    readonly ready: () => Promise<void> | undefined;
  };
}

/* what a set of tools offers the shared code of both sides and of the service */
export interface ToolSet extends SharedTools {
  /* its kinds, in the order of its catalogue */
  readonly kinds: readonly ToolKind[];
  /* the kinds a team thinks with, in the order the New Project wizard offers them */
  readonly offered: readonly ToolKind[];
  readonly wizard: readonly WizardPart[];
  /* what a new item starts with, by the name of its kind: where a person adds it, and where the agent does */
  readonly starters: Readonly<Record<string, Starter>>;
  /* what the folder of a new item of a kind that is a level starts with, by the name of its kind */
  readonly newFolders?: Readonly<Record<string, NonNullable<ToolShared['newFolder']>>>;
  /* the forms on disk of the kinds kept as the files of a folder, by the type of their kind */
  readonly folders: Readonly<Record<string, FolderForm<unknown>>>;
  /* what keeps a tool from reading a document, by the name of its kind */
  readonly reads: Readonly<Record<string, (document: unknown) => string | undefined>>;
  /* what the agent a person set may read and do with the documents of a kind, by the type of its kind */
  readonly agents?: Readonly<Record<string, AgentForm<unknown>>>;
  /* what the pages of a kind ask its service, by the type of its kind (src/core/platform/service/tool-service.ts) */
  readonly calls?: Readonly<Record<string, ToolCalls>>;
  /* the tools without a kind whose service answers calls, for the items they were added to (Item.tools), by their type
     as adp/<folder>: what each is called */
  readonly added?: Readonly<Record<string, ToolNamed>>;
  /* what the settings of a tool come to where the program runs, by the name they are kept under: its kind's, or its own
     where it has none (src/core/platform/service/tool-service.ts, ToolFound) */
  readonly found?: Readonly<Record<string, Readonly<Record<string, ToolFound>>>>;
  /* the functions the tools without a kind offer the agent on no document, each with the tool's name and what it
     reaches (src/core/platform/service/functions.ts) */
  readonly functions?: readonly NamedFunctions[];
  /* what is wrong in the file of a document of a kind beside what keeps its tool from reading it, by the name of its
     kind (src/core/platform/service/statement.ts, DocumentChecks) */
  readonly checks?: Readonly<Record<string, DocumentChecks | FindingChecks>>;
  /* what is wrong in the files of an item of a kind that is a folder, by the name of its kind (FolderChecks) */
  readonly folderChecks?: Readonly<Record<string, FolderChecks>>;
  /* the items of the documents of a kind that can be linked, and how its documents follow an update of one, by the
     name of its kind (src/core/platform/service/items.ts) */
  readonly items?: Readonly<Record<string, ItemsForm<unknown>>>;
  /* the workers of its tools, and which each may ask, by the folder of the tool (src/core/platform/service/tool-work.ts) */
  readonly workers?: Readonly<Record<string, ToolWorking>>;
  /* the JSON Schemas of the settings the .adp of an element of each of its kinds keeps, with those they are made of
     (settings-schema.json of each tool) */
  readonly settingsSchemas?: readonly object[];
}

/* the worker of a tool, where it has one, and the tools whose workers it may ask: itself and those it needs */
export interface ToolWorking {
  readonly source?: WorkerSource;
  readonly asks: readonly string[];
}

/* the functions of one tool without a kind, as the agent is offered them */
export interface NamedFunctions {
  /* its folder, as its io names it to ide-io */
  readonly tool: string;
  readonly named: ToolNamed;
  readonly io?: ToolIo;
  readonly functions: readonly ToolFunction[];
}

/* what an entry point gives: the set of the user portal, the administration portal's where it serves that, and the
   readers of folders that read with a parser for Node, which the program alone holds */
export interface GivenTools {
  readonly user: ToolSet;
  readonly admin?: ToolSet;
  /* the tools other tools are made of, given to every portal (etalii.adp spec 113, research R1): they have no kinds */
  readonly base?: ToolSet;
  readonly readers?: Readonly<Record<string, FolderReader<unknown>>>;
  /* the tools that do not run where this entry point does, by their folders, and where each tool can run
     (src/core/loader/loaded.ts, givenHere) */
  readonly notHere?: readonly string[];
  readonly places?: Readonly<Record<string, readonly ToolPlace[]>>;
  /* the tag of each tool that has one, by its folder (ToolShared.tag) */
  readonly tags?: Readonly<Record<string, string>>;
  /* what a person finds each tool by that says it, by its folder (ToolShared.discovery) */
  readonly discoveries?: Readonly<Record<string, ToolDiscovery>>;
  /* what each tool that is added to items is added to, by its folder (ToolShared.addedTo) */
  readonly addedTo?: Readonly<Record<string, ToolAddedTo>>;
  /* the versions of tools among these that were loaded, which the worker that checks files loads too */
  readonly loaded?: readonly LoadedCode[];
  /* how files are checked beside the service; not said where they are checked in its own thread, as in the unit tests */
  readonly checking?: CheckingApart;
}
/* the code of the service side of a version that was loaded: its text, by a key no other version has, and what it takes
   of what Plicea lends */
export interface LoadedCode {
  readonly tool: string;
  readonly key: string;
  readonly imports?: Readonly<Record<string, readonly string[]>> | undefined;
  readonly text: () => Promise<string>;
}
/* the worker the files are checked in (src/core/service/workspace/checks/worker/), by its path among the packages; and how it is told
   the text of a file of the packages, where it cannot load one itself by its address, as in the program */
export interface CheckingApart {
  readonly worker: string;
  readonly text?: (path: string) => string;
}

/* what a page gives: of each set only what the pages read */
export interface GivenToPages {
  readonly user: SharedTools;
  readonly admin?: SharedTools;
  readonly base?: SharedTools;
}

let given: GivenTools | GivenToPages | undefined;
/* the sets of the project a call is answered for, where it has sets of its own: versions of tools that were loaded from
   the places tools are found in, as the project's settings chose them (src/core/loader/loaded.ts). The program says which
   they are at each call (useToolScope); elsewhere, and where a project has none, the sets that were given hold. */
let scoped: () => GivenTools | undefined = () => undefined;
/* Sets where the tools of the scope come from, which loading a set reads. */
export function useToolScope(scope: () => GivenTools | undefined): void {
  scoped = scope;
}

/* Sets are read when they are asked for, never while a module loads (modularity analysis F5): an entry point gives
   them before it asks anything of the storage or the service, in whatever order its modules are loaded. */
export function provideTools(tools: GivenTools | GivenToPages): void {
  given = tools;
  for (const set of [tools.user, tools.admin, tools.base]) {
    if (set && whole(set)) {
      knowFormerly(set.kinds);
    }
  }
}
const shared = (): GivenTools | GivenToPages => {
  const own = scoped();
  if (own) {
    return own;
  }
  if (!given) {
    throw new Error('No tool set was given: the entry point gives its sets first (provideTools)');
  }
  return given;
};
const whole = (set: SharedTools): set is ToolSet => 'kinds' in set;
const sets = (): GivenTools => {
  const all = shared();
  if (!whole(all.user)) {
    throw new Error('This entry point gave only what the pages read of its tools: the service is not run here');
  }
  return all as GivenTools;
};
/* what the pages read of the set of the user portal, and of every set given, where the entry point is a page or not */
export const userShared = (): SharedTools => shared().user;
export const allShared = (): readonly SharedTools[] => {
  const { user, admin, base } = shared();
  return [user, ...(admin ? [admin] : []), ...(base ? [base] : [])];
};
/* Done once every set has what it reads of the kinds of these types; nothing where each has it already. */
export function toolsReady(types: readonly string[]): Promise<void> | undefined {
  const waiting = allShared().flatMap(set => set.ready?.(types) ?? []);
  return waiting.length ? Promise.all(waiting).then(() => undefined) : undefined;
}
/* Done once every set has how each kind it shares is shared; nothing where each has it already. */
export function sharingReady(): Promise<void> | undefined {
  const waiting = allShared().flatMap(set => set.sharingLater?.ready() ?? []);
  return waiting.length ? Promise.all(waiting).then(() => undefined) : undefined;
}
/* the kinds the sets share whose sharing has not come yet, by name */
export const sharedLater = (): readonly string[] => allShared().flatMap(set => set.sharingLater?.kinds ?? []);
/* the set of the user portal */
export const userTools = (): ToolSet => sets().user;
/* the set of the administration portal; none where the entry point serves no administration portal */
export const adminTools = (): ToolSet | undefined => sets().admin;
/* how files are checked beside the service, and the versions of tools that were loaded for the project asked for */
export const checkingApart = (): Pick<GivenTools, 'checking' | 'loaded'> => sets();
/* every set that was given */
export const allTools = (): readonly ToolSet[] => {
  const { user, admin, base } = sets();
  return [user, ...(admin ? [admin] : []), ...(base ? [base] : [])];
};
/* the set of the tools other tools are made of; an empty one where the entry point was given none */
export const baseTools = (): ToolSet | undefined => sets().base;
/* the tools that do not run where this entry point does, by their folders, and where each tool can run */
export const toolsNotHere = (): readonly string[] => sets().notHere ?? [];
export const toolPlaces = (): Readonly<Record<string, readonly ToolPlace[]>> => sets().places ?? {};
/* the tag of each tool that has one, by its folder */
export const toolTags = (): Readonly<Record<string, string>> => sets().tags ?? {};
/* what a person finds each tool by that says it, by its folder */
export const toolDiscoveries = (): Readonly<Record<string, ToolDiscovery>> => sets().discoveries ?? {};
/* what each tool that is added to items is added to, by its folder */
export const toolsAddedTo = (): Readonly<Record<string, ToolAddedTo>> => sets().addedTo ?? {};
export const readersGiven = (): Readonly<Record<string, FolderReader<unknown>>> => sets().readers ?? {};

/* one set of several, as one catalogue: a kind in two of them is a mistake */
export function merged(...all: readonly ToolSet[]): ToolSet {
  const names = all.flatMap(set => set.kinds.map(kind => kind.name));
  const twice = names.find((name, at) => names.indexOf(name) !== at);
  if (twice) {
    throw new Error(`The kind ${twice} is in two tool sets`);
  }
  const unnamed = all.flatMap(set => (set.unnamed ? [set.unnamed] : []));
  if (unnamed.length > 1) {
    throw new Error(`${unnamed.join(' and ')} both read unnamed files`);
  }
  return {
    kinds: all.flatMap(set => set.kinds),
    offered: all.flatMap(set => set.offered),
    wizard: all.flatMap(set => set.wizard),
    starters: joined(all.map(set => set.starters)),
    newFolders: joined(all.map(set => set.newFolders)),
    forms: joined(all.map(set => set.forms)),
    folders: joined(all.map(set => set.folders)),
    unnamed: unnamed[0],
    reads: joined(all.map(set => set.reads)),
    collaborate: all.flatMap(set => set.collaborate),
    insides: joined(all.map(set => set.insides)),
    agents: joined(all.map(set => set.agents)),
    calls: joined(all.map(set => set.calls)),
    added: joined(all.map(set => set.added)),
    found: joined(all.map(set => set.found)),
    functions: all.flatMap(set => set.functions ?? []),
    checks: joined(all.map(set => set.checks)),
    folderChecks: joined(all.map(set => set.folderChecks)),
    workers: joined(all.map(set => set.workers)),
    settingsSchemas: all.flatMap(set => set.settingsSchemas ?? []),
  };
}

/* the result of reading the sets once, the first time it is asked for: what is made of them is made then, not while a
   module loads */
export function once<T>(make: () => T): () => T {
  /* once for each sets that hold: a project with tools of its own reads what is made of its own */
  const made = new WeakMap<object, { value: T }>();
  return () => {
    const of = shared();
    let one = made.get(of);
    if (!one) {
      made.set(of, (one = { value: make() }));
    }
    return one.value;
  };
}

/* the tool that collaborates reads how the kinds of the sets are shared from the platform, and nothing of this module */
giveSharedKinds({
  sharings: () => allShared().flatMap(set => set.collaborate),
  later: sharedLater,
  ready: sharingReady,
  once,
});
