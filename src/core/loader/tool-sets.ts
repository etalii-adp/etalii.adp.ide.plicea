/* The sets of tools with the loaded versions of them in place of those that were there. */
import type { Sharing } from '../platform/service/sharing';
import { COMES_WITH, type ToolPackage, compareVersions, needsGiven } from './package-said';
import {
  EVERY_PLACE,
  type ToolAddedTo,
  type ToolDiscovery,
  type ToolKind,
  type ToolPlace,
  type ToolShared,
  starterIn,
} from '../platform/kind';
import type { ToolService } from '../platform/service/statement';
import type { FolderReader } from '../platform/disk';
import type { WorkerSource } from '../platform/service/tool-work';
import { drop } from '../platform/drop';
import type { LoadedCode, SharedTools, ToolSet, ToolWorking } from './set';
import { present } from '../platform/present';
import type { Purpose } from '../platform/kind/wizard';

/* A version of a tool as it can be: where it is, and whether it is a preview. location is empty for the one Plicea
   comes with. */
export interface ToolVersionThere {
  readonly tool: string;
  readonly version: string;
  readonly location: string;
  readonly preview: boolean;
}
/* what the version setting of a tool can say besides a version: its newest release, or its newest version of all */
export const LATEST = 'latest';
export const LATEST_PREVIEW = 'latest-preview';

/* The version of a tool a choice names, of the versions there are of it: the newest release for Latest, the newest of
   all for Latest preview, and the one it names otherwise; the one Plicea comes with where a choice names none that is
   there. Of two that are one version, the first that was found is taken: one of a folder before one of a repository,
   as the settings list them. */
export function chosenVersion(
  choice: string,
  there: readonly ToolVersionThere[],
  tool: string,
): { version: ToolVersionThere; missing: boolean } {
  const own = there.filter(one => one.tool === tool);
  const bundled = own.find(one => !one.location) ?? { tool, version: COMES_WITH, location: '', preview: false };
  const newest = (of: readonly ToolVersionThere[]): ToolVersionThere =>
    of.reduce((best, one) => (compareVersions(one.version, best.version) > 0 ? one : best), bundled);
  if (choice === LATEST || !choice) {
    return { version: newest(own.filter(one => !one.preview)), missing: false };
  }
  if (choice === LATEST_PREVIEW) {
    return { version: newest(own), missing: false };
  }
  const named = own.find(one => one.version === choice);
  return named ? { version: named, missing: false } : { version: bundled, missing: true };
}

/* What a loaded version brings to each side: its statement to both, what the service reads of it, and what keeps it
   from reading a document. */
export interface LoadedTool {
  readonly package: ToolPackage;
  readonly shared: ToolShared;
  readonly service?: ToolService;
  readonly reads?: (document: unknown) => string | undefined;
  /* how the service reads a document that is the files of a folder with a parser for Node, where it does (disk/html.ts) */
  readonly reader?: FolderReader<unknown>;
  /* where the code of its worker is, where it has one */
  readonly worker?: WorkerSource;
  /* the text of its service side, by a key no other version has, for the worker that checks files */
  readonly code?: Pick<LoadedCode, 'key' | 'text'>;
}
/* the code of the versions that were loaded, as the sets say it (GivenTools.loaded) */
export const codeOf = (loaded: readonly LoadedTool[]): readonly LoadedCode[] =>
  loaded.flatMap(({ package: { tool, imports }, code }) =>
    code ? [{ ...code, tool, imports: imports?.service }] : [],
  );
/* what each tool of a set says of itself, as the set is made of them: to find what of a set is the tool's own */
export interface Statements {
  readonly shared: readonly ToolShared[];
  readonly served: ReadonlyArray<{ name?: string; type?: string; tool: ToolService }>;
  /* every tool Plicea comes with, of every set, by its folder, as a tool that depends on it names it; where it is not
     given, nothing is held to what the tools need of each other */
  readonly named?: Readonly<Record<string, ToolShared>>;
}

export const typeOf = (kind: ToolKind): string => `adp/${kind.name}`;
export const sharings = (service: ToolService | undefined): Sharing[] =>
  service?.collaborate ? [service.collaborate].flat() : [];
const without = <V>(record: Readonly<Record<string, V>>, key: string): Record<string, V> => {
  const rest = { ...record };
  drop(rest, key);
  return rest;
};
const withOwn = <V>(record: Readonly<Record<string, V>>, key: string, value: V | undefined): Record<string, V> =>
  value === undefined ? without(record, key) : { ...record, [key]: value };

/* what of the statements a page has of the tools it came with: each tool's kind by its name and folder alone, which is
   what is needed to find the tool a loaded version takes the place of (PageTools.kindsOnly, src/core/loader/client/page-tools.ts) */
export interface StatementsNamed {
  readonly shared: ReadonlyArray<{ readonly kind?: Pick<ToolKind, 'name'> }>;
  readonly served: Statements['served'];
}
/* the statements of the tool a loaded version takes the place of, in a set */
function replaced<T extends StatementsNamed['shared'][number]>(
  statements: { readonly shared: readonly T[]; readonly served: Statements['served'] },
  loaded: LoadedTool,
) {
  const shared = statements.shared.find(one => one.kind?.name === loaded.package.tool);
  const type = `adp/${loaded.package.tool}`;
  return { shared, service: statements.served.find(one => one.type === type)?.tool, type };
}

/* What the pages read of a set, with loaded versions in place of the tools it came with, and the tools Plicea does not
   come with that the program added: their forms on disk, how a collaboration shares their documents and how those
   hold items of their own. */
export function sharedWithLoaded<S extends SharedTools>(
  set: S,
  statements: StatementsNamed,
  loaded: readonly LoadedTool[],
): S {
  let { forms, collaborate, insides } = set as SharedTools;
  for (const one of loaded) {
    const was = replaced(statements, one);
    if (!was.shared && !one.shared.kind) {
      continue;
    }
    forms = withOwn(forms, was.type, one.shared.form);
    const gone = new Set(sharings(was.service));
    collaborate = [...collaborate.filter(sharing => !gone.has(sharing)), ...sharings(one.service)];
    insides = withOwn(insides, was.type, one.service?.inside);
  }
  return { ...set, forms, collaborate, insides };
}

/* A set with loaded versions in place of the tools it came with: each field as the set is made, of the
   loaded version's statements. A loaded tool the set does not have is added to it, after its own tools (etalii.adp spec
   116, part I): a tool Plicea does not come with, which the program found in the places tools are found in. */
export function setWithLoaded(set: ToolSet, statements: Statements, loaded: readonly LoadedTool[]): ToolSet {
  let next: ToolSet = sharedWithLoaded(set, statements, loaded);
  for (const one of loaded) {
    const was = replaced(statements, one);
    const kind = one.shared.kind;
    if (!kind) {
      next = withWorker(withNamed(next, one), one);
      continue;
    }
    const added = !was.shared;
    const before = was.shared;
    if (before && (!before.kind || kind.name !== before.kind.name)) {
      continue;
    }
    if (added && next.kinds.some(each => each.name === kind.name)) {
      continue;
    }
    const name = kind.name;
    const swap = (of: readonly ToolKind[]) =>
      added ? [...of, kind] : of.map(each => (each.name === name ? kind : each));
    next = {
      ...next,
      kinds: swap(next.kinds),
      offered: added ? (one.shared.offered !== undefined ? [...next.offered, kind] : next.offered) : swap(next.offered),
      wizard: added
        ? [...next.wizard, ...(one.shared.wizard ? [one.shared.wizard] : [])]
        : next.wizard.flatMap(part =>
            part === present(was.shared, 'was.shared').wizard ? (one.shared.wizard ? [one.shared.wizard] : []) : [part],
          ),
      starters: withOwn(next.starters, name, starterIn(one.shared)),
      newFolders: withOwn(next.newFolders ?? {}, name, one.shared.newFolder),
      folders: withOwn(next.folders, typeOf(kind), one.shared.folder),
      reads: withOwn(next.reads, name, one.reads),
      agents: withOwn(next.agents ?? {}, typeOf(kind), one.service?.agent),
      calls: withOwn(next.calls ?? {}, typeOf(kind), one.service?.calls),
      found: withOwn(next.found ?? {}, name, one.service?.found),
      checks: withOwn(next.checks ?? {}, name, one.service?.checks),
      folderChecks: withOwn(next.folderChecks ?? {}, name, one.service?.folderChecks),
      items: withOwn(next.items ?? {}, name, one.service?.items),
    };
    next = withWorker(next, one);
  }
  return next;
}

/* what a set says of the worker of a tool, and of the tools whose workers it may ask, its own first */
export const workerOf = (one: LoadedTool): ToolWorking => ({
  ...(one.worker ? { source: one.worker } : {}),
  asks: [one.package.tool, ...needsGiven(one.package.needs ?? one.shared.needs).map(need => need.tool)],
});
/* a set with the worker of a loaded version in place of that of the one it came with */
const withWorker = (set: ToolSet, one: LoadedTool): ToolSet => ({
  ...set,
  workers: { ...set.workers, [one.package.tool]: workerOf(one) },
});

/* A set with a loaded version of a tool without a kind that is called by a name of its own (ToolNamed), as OSM
   Overpass, in place of the one it came with: the functions it offers the agent on no document
   and the calls it answers for the items it was added to are the version's. */
function withNamed(set: ToolSet, one: LoadedTool): ToolSet {
  const { named, io } = one.shared;
  if (!named) {
    return set;
  }
  const tool = one.package.tool;
  const functions = one.service?.functions ?? [];
  const calls = one.service?.calls;
  return {
    ...set,
    calls: withOwn(set.calls ?? {}, `adp/${tool}`, calls),
    added: withOwn(set.added ?? {}, `adp/${tool}`, calls && named),
    found: withOwn(set.found ?? {}, named.name, one.service?.found),
    checks: withOwn(set.checks ?? {}, named.name, one.service?.checks),
    functions: [
      ...(set.functions ?? []).filter(each => each.tool !== tool),
      ...(functions.length ? [{ tool, named, ...(io ? { io } : {}), functions }] : []),
    ],
  };
}

/* A set without what these tools do, for a project that switched them off (Settings > Tools), each by its folder:
   their kinds stay kinds, with their forms on disk, what keeps a document from being read and how documents hold and
   link items, so that the hierarchy of the project reads as it did and an item of such a kind shows as its text. What
   the tool does beyond that is not in the set: what it offers the agent (on its documents, and on none where it has no
   kind), what its pages ask its service, what it checks of its files, how a collaboration shares its documents, and
   its place among what the New Project wizard and the agent offer. */
export function setWithout(set: ToolSet, statements: Statements, off: ReadonlySet<string>): ToolSet {
  if (!off.size) {
    return set;
  }
  let next = set;
  for (const shared of statements.shared) {
    const kind = shared.kind;
    if (!kind || !off.has(kind.name)) {
      continue;
    }
    const type = typeOf(kind);
    const gone = new Set(sharings(statements.served.find(one => one.type === type)?.tool));
    next = {
      ...next,
      offered: next.offered.filter(each => each.name !== kind.name),
      wizard: next.wizard.filter(part => part !== shared.wizard),
      collaborate: next.collaborate.filter(sharing => !gone.has(sharing)),
      agents: without(next.agents ?? {}, type),
      calls: without(next.calls ?? {}, type),
      found: without(next.found ?? {}, kind.name),
      checks: without(next.checks ?? {}, kind.name),
      folderChecks: without(next.folderChecks ?? {}, kind.name),
    };
  }
  for (const type of Object.keys(next.added ?? {}).filter(one => off.has(one.replace(/^adp\//, '')))) {
    next = {
      ...next,
      calls: without(next.calls ?? {}, type),
      checks: without(next.checks ?? {}, next.added?.[type]?.name ?? ''),
      added: without(next.added ?? {}, type),
    };
  }
  return {
    ...next,
    functions: (next.functions ?? []).filter(one => !off.has(one.tool)),
    workers: Object.fromEntries(Object.entries(next.workers ?? {}).filter(([tool]) => !off.has(tool))),
  };
}

/* where a loaded tool can run: as its package says, or, of a package that says nothing, as its code says; a tool that
   says it nowhere was made before tools did, and runs on each place */
export const placesOf = (one: {
  readonly package: Pick<ToolPackage, 'runsOn'>;
  readonly shared: Partial<Pick<ToolShared, 'runsOn'>>;
}): readonly ToolPlace[] => one.package.runsOn ?? one.shared.runsOn ?? EVERY_PLACE;
/* What a person finds a version that was loaded by, as it says itself; nothing where it says none, or not in the shape
   of one (ToolDiscovery), as a package made elsewhere may: it is found by its name alone then. */
export function discoveryOf(shared: Partial<Pick<ToolShared, 'discovery'>> | undefined): ToolDiscovery | undefined {
  const said: Partial<Record<keyof ToolDiscovery, unknown>> | undefined = shared?.discovery;
  if (!said || typeof said !== 'object' || typeof said.purpose !== 'string' || typeof said.about !== 'string') {
    return undefined;
  }
  const keywords: readonly unknown[] = Array.isArray(said.keywords) ? said.keywords : [];
  return {
    purpose: said.purpose as Purpose,
    about: said.about,
    keywords: keywords.filter((word): word is string => typeof word === 'string'),
    ...(said.usual === true ? { usual: true as const } : {}),
  };
}

/* What a person finds the tools by, with what versions that were loaded say: each by the folder of its tool, as its
   kind is called, where it has one. A version that says nothing leaves what was said. */
export function discoveriesWith(
  given: Readonly<Record<string, ToolDiscovery>> | undefined,
  loaded: ReadonlyArray<{ readonly shared: Partial<Pick<ToolShared, 'discovery' | 'kind'>> }>,
): Readonly<Record<string, ToolDiscovery>> {
  const all: Record<string, ToolDiscovery> = { ...given };
  for (const { shared } of loaded) {
    const said = discoveryOf(shared);
    if (said && shared.kind?.name) {
      all[shared.kind.name] = said;
    }
  }
  return all;
}

/* What the tools are added to, with what versions that were loaded say: each by the folder its package names. A version
   that says nothing leaves what was said. */
export function addedToWith(
  given: Readonly<Record<string, ToolAddedTo>> | undefined,
  loaded: ReadonlyArray<{
    readonly package: Pick<ToolPackage, 'tool'>;
    readonly shared: Partial<Pick<ToolShared, 'addedTo'>>;
  }>,
): Readonly<Record<string, ToolAddedTo>> {
  const said = loaded.flatMap(({ package: { tool }, shared: { addedTo } }) =>
    addedTo ? [[tool, addedTo] as const] : [],
  );
  return { ...given, ...Object.fromEntries(said) };
}
