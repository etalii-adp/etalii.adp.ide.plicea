/* Versions of tools that were loaded from the places tools are found in (the settings toolLocations.folders and
   toolLocations.repositories), beside the ones Plicea comes with. A version of a tool is a package: what
   tool-package.mjs makes of a tool's folder, a tool.json that says which tool and which version it is, and the code of
   each side, client.js and service.js. Its code reaches what Plicea itself has by the modules Plicea lends it
   (hostModules), never a copy of its own, so that a tool loaded later works with the page and the service as they
   are. What is no one side's is here: what a package says of itself, how versions are compared, and how a set of tools
   holds a loaded version in place of the one it came with. */
import semver from 'semver';
import {
  starterIn,
  EVERY_PLACE,
  type Purpose,
  type ToolAddedTo,
  type ToolDiscovery,
  type ToolKind,
  type ToolNeed,
  type ToolPlace,
  type ToolShared,
} from '../platform/kind';
import type { GivenTools, SharedTools, ToolSet, ToolWorking } from './set';
import type { ToolService } from '../platform/service/statement';
import type { FolderReader } from '../platform/disk';
import type { WorkerSource } from '../platform/service/tool-work';
import { present } from '../platform/present';
import { drop } from '../platform/drop';

/* what a package's tool.json says of it */
export interface ToolPackage {
  /* what the tool is called, as its type has it after adp/ (knowledge-mind-map) */
  readonly tool: string;
  /* its semantic version */
  readonly version: string;
  /* the version of Plicea it was made with */
  readonly plicea: string;
  /* the files of each side, beside tool.json */
  readonly client?: string;
  readonly style?: string;
  readonly service?: string;
  /* the services of the storage contract it answers, which the program and the online version's worker run and no page
     does (src/core/platform/service/store-host.ts) */
  readonly serve?: string;
  /* its work beside the service (src/core/platform/service/tool-work.ts), one file that takes nothing Plicea lends */
  readonly worker?: string;
  /* the files the page side loads only when its code first asks for them, beside client */
  readonly chunks?: readonly string[];
  /* the tools it depends on (src/core/platform/kind.ts, ToolNeed), as its kind.ts says; a package made before tools said so
     has none */
  readonly needs?: readonly ToolNeed[];
  /* where it can run (src/core/platform/kind.ts, ToolPlace), as its tool.ts says; a package made before tools said so
     has none, and runs on each */
  readonly runsOn?: readonly ToolPlace[];
  /* what its code takes of the modules Plicea lends (HOST_MODULES), for each side: the names it imports of each
     module, '*' where it takes the module whole; a package made before packages said so has none */
  readonly imports?: PackageImports;
}
/* what a side's code takes of the modules Plicea lends: by module, the names it imports of it */
export type LentImports = Readonly<Record<string, readonly string[]>>;
export interface PackageImports {
  readonly client?: LentImports;
  readonly service?: LentImports;
  readonly serve?: LentImports;
}
/* the name of a package's own file */
export const PACKAGE_FILE = 'tool.json';
/* the version every tool Plicea comes with is at: the version of its kind (src/core/service/common/catalogue/
   kinds.ts) */
export const COMES_WITH = '0.0.1';

/* a semantic version: three numbers, and a preview after a hyphen */
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?$/;
const CALLED = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const isVersion = (version: string): boolean => SEMVER.test(version);
export const isPreview = (version: string): boolean => SEMVER.exec(version)?.[4] !== undefined;
export const isToolName = (called: string): boolean => CALLED.test(called);

/* compares two semantic versions as semver orders them: a preview before its release, and the parts of a preview one
   by one, numbers before words */
export function compareVersions(one: string, other: string): number {
  const a = SEMVER.exec(one);
  const b = SEMVER.exec(other);
  if (!a || !b) {
    return one < other ? -1 : one > other ? 1 : 0;
  }
  for (let at = 1; at <= 3; at++) {
    const difference = Number(a[at]) - Number(b[at]);
    if (difference) {
      return difference;
    }
  }
  if (a[4] === undefined || b[4] === undefined) {
    return a[4] === b[4] ? 0 : a[4] === undefined ? 1 : -1;
  }
  const ours = a[4].split('.');
  const theirs = b[4].split('.');
  for (let at = 0; at < Math.max(ours.length, theirs.length); at++) {
    const x = ours[at];
    const y = theirs[at];
    if (x === undefined) {
      return -1;
    }
    if (y === undefined) {
      return 1;
    }
    const numbers = /^\d+$/.test(x) && /^\d+$/.test(y);
    if (numbers && Number(x) !== Number(y)) {
      return Number(x) - Number(y);
    }
    if (!numbers && x !== y) {
      return /^\d+$/.test(x) ? -1 : /^\d+$/.test(y) ? 1 : x < y ? -1 : 1;
    }
  }
  return 0;
}

/* why what a tool.json holds is no package, in words; empty where it is one */
export function packageRefused(said: unknown): string {
  if (!said || typeof said !== 'object' || Array.isArray(said)) {
    return 'It is no JSON object.';
  }
  const { tool, version, plicea, client, style, service, serve, worker } = said as Record<string, unknown>;
  if (typeof tool !== 'string' || !isToolName(tool)) {
    return 'Its "tool" is no name of a tool, as knowledge-mind-map.';
  }
  if (typeof version !== 'string' || !isVersion(version)) {
    return 'Its "version" is no semantic version, as 0.2.0.';
  }
  if (typeof plicea !== 'string') {
    return 'Its "plicea" does not say which Plicea it was made with.';
  }
  for (const [name, file] of Object.entries({ client, style, service, serve, worker })) {
    if (file !== undefined && (typeof file !== 'string' || !/^[\w.-]+$/.test(file) || file.startsWith('.'))) {
      return `Its "${name}" is no file beside it.`;
    }
  }
  const { chunks } = said as Record<string, unknown>;
  if (
    chunks !== undefined &&
    (!Array.isArray(chunks) ||
      chunks.some(file => typeof file !== 'string' || !/^[\w.-]+\.js$/.test(file) || file.startsWith('.')))
  ) {
    return 'Its "chunks" is no list of files of code beside it.';
  }
  const { needs } = said as Record<string, unknown>;
  if (needs !== undefined) {
    if (!Array.isArray(needs)) {
      return 'Its "needs" is no list of the tools it depends on.';
    }
    for (const need of needs as unknown[]) {
      const wrong = needRefused(need);
      if (wrong) {
        return `Its "needs" holds ${JSON.stringify(need)}: ${wrong}`;
      }
    }
  }
  const { runsOn } = said as Record<string, unknown>;
  if (
    runsOn !== undefined &&
    (!Array.isArray(runsOn) || !runsOn.length || runsOn.some(place => !EVERY_PLACE.includes(place as ToolPlace)))
  ) {
    return 'Its "runsOn" is no list of places a tool runs on, "web" and "local".';
  }
  const { imports } = said as Record<string, unknown>;
  if (imports !== undefined) {
    if (!imports || typeof imports !== 'object' || Array.isArray(imports)) {
      return 'Its "imports" says nothing of what each side takes of what Plicea lends.';
    }
    for (const [side, taken] of Object.entries(imports as Record<string, unknown>)) {
      if (side !== 'client' && side !== 'service' && side !== 'serve') {
        return `Its "imports" names "${side}", which is no side.`;
      }
      if (!taken || typeof taken !== 'object' || Array.isArray(taken)) {
        return `Its "imports" of the ${side} is no object of modules.`;
      }
      for (const [module, names] of Object.entries(taken as Record<string, unknown>)) {
        if (!Array.isArray(names) || names.some(name => typeof name !== 'string')) {
          return `Its "imports" of the ${side} takes no list of names of ${module}.`;
        }
      }
    }
  }
  return '';
}

/* why something is no need of a tool (ToolNeed), in words; empty where it is one */
export function needRefused(need: unknown): string {
  if (!need || typeof need !== 'object' || Array.isArray(need)) {
    return 'it is no JSON object.';
  }
  const { tool, range, optional } = need as Record<string, unknown>;
  if (typeof tool !== 'string' || !isToolName(tool)) {
    return 'its "tool" is no name of a tool.';
  }
  if (typeof range !== 'string' || !isRange(range)) {
    return 'its "range" is no semantic version range.';
  }
  if (optional !== undefined && typeof optional !== 'boolean') {
    return 'its "optional" is neither true nor false.';
  }
  return '';
}
/* the needs of what a package or its code says, those that are needs alone: a version made before tools said what
   they depend on named them by their folders alone, and says nothing that can be held to */
export const needsGiven = (said: unknown): readonly ToolNeed[] =>
  Array.isArray(said)
    ? (said as unknown[]).flatMap(need => {
        if (needRefused(need)) {
          return [];
        }
        const { tool, range, optional } = need as ToolNeed;
        return [{ tool, range, ...(optional ? { optional } : {}) }];
      })
    : [];

/* Whether a text is an npm semantic version range (https://docs.npmjs.com/cli/v6/using-npm/semver) that some version
   fits: '>=0.0.1 <1.0.0', '^1.2.0', '~1.2', '1.x', '1.0.0 - 2.0.0', '>=1.0.0 || 2.x'. */
export const isRange = (text: string): boolean => {
  const valid = semver.validRange(text);
  return valid !== null && text.trim() !== '' && semver.minVersion(valid) !== null;
};
/* whether a version of a tool fits what a need says of it: the version is in its range. A preview counts as the
   version it comes before (0.3.0-preview.1 fits >=0.2.0 <1.0.0, 0.2.0-preview.1 does not), as Plicea's places offer
   previews of a tool beside its releases, where npm takes a preview only in a range that names one. */
export const fits = (need: ToolNeed, version: string): boolean =>
  semver.satisfies(version, need.range, { includePrerelease: true });
/* a need in words: the tool and the versions of it that fit */
export const needSaid = (need: ToolNeed): string => `${need.tool} ${need.range}`;

/* What the tools that are here lack of what they cannot run without (Peter, 2026-12-18): for each tool, each tool it
   needs and not optionally that is not among them, or is at a version that does not fit, in words. Whoever loads the
   tools writes each down as an error before the code of any tool runs (src/core/loader/packaged.ts), so that a tool
   that then fails says why first. */
export function needsMissing(
  tools: ReadonlyArray<{ readonly tool: string; readonly version: string; readonly needs?: readonly ToolNeed[] }>,
): string[] {
  const versions = new Map(tools.map(one => [one.tool, one.version]));
  return tools.flatMap(one =>
    (one.needs ?? []).flatMap(need => {
      const version = versions.get(need.tool);
      if (need.optional || (version !== undefined && fits(need, version))) {
        return [];
      }
      const there = version === undefined ? `there is no ${need.tool}` : `${need.tool} ${version} is here`;
      return [`${one.tool} ${one.version} needs ${needSaid(need)}, and ${there}.`];
    }),
  );
}

/* What is wrong with what the tools of a project need of each other, the versions it chose taken in: a version that
   was loaded and is not run, and why, as an error; a tool that runs without a tool it works with, as a warning. */
export interface NeedsSettled {
  /* the loaded versions that are not run, by their tools: the one Plicea comes with runs in their place */
  readonly refused: ReadonlySet<string>;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}
/* Settles which of the loaded versions of a project run (Peter, 2026-12-13): every tool Plicea comes with runs at
   COMES_WITH and needs what its statement says (bundled, by folder), and a loaded version takes its tool's place with
   what its package says. A tool runs only where each tool it cannot run without is there at a version that fits; a
   loaded version that does not is not run, and neither is a loaded version that would leave a tool that runs without a
   version it cannot run without, so that the tool it would replace runs instead. What Plicea comes with fits itself
   (the checks hold it), so taking loaded versions away until none is wrong ends. A tool that works with an optional
   tool that is not there, or not at a version that fits, runs without it, which is said where a loaded version is
   part of it. */
export function settleNeeds(
  bundled: Readonly<Record<string, readonly ToolNeed[]>>,
  loaded: ReadonlyMap<string, { readonly version: string; readonly needs: readonly ToolNeed[] }>,
): NeedsSettled {
  const taken = new Map(loaded);
  const refused = new Set<string>();
  const errors: string[] = [];
  const versionOf = (tool: string): string | undefined =>
    taken.get(tool)?.version ?? (tool in bundled ? COMES_WITH : undefined);
  const running = (tool: string): string => {
    const version = versionOf(tool);
    return version ? `${tool} ${version} runs` : `there is no ${tool}`;
  };
  const refuse = (tool: string, why: string): void => {
    errors.push(
      tool in bundled
        ? `${tool} ${present(taken.get(tool), 'taken.get(tool)').version} is not run, and ${tool} ${COMES_WITH} runs in its place: ${why}`
        : `${tool} ${present(taken.get(tool), 'taken.get(tool)').version} is not run: ${why}`,
    );
    taken.delete(tool);
    refused.add(tool);
  };
  for (let changed = true; changed;) {
    changed = false;
    for (const tool of new Set([...Object.keys(bundled), ...taken.keys()])) {
      const needs = taken.get(tool)?.needs ?? bundled[tool] ?? [];
      const unmet = needs.find(need => {
        const version = versionOf(need.tool);
        return !need.optional && !(version && fits(need, version));
      });
      if (!unmet) {
        continue;
      }
      if (taken.has(tool)) {
        refuse(tool, `it needs ${needSaid(unmet)}, and ${running(unmet.tool)}.`);
      } else if (taken.has(unmet.tool)) {
        refuse(unmet.tool, `${tool} needs ${needSaid(unmet)}.`);
      } else {
        continue;
      }
      changed = true;
      break;
    }
  }
  const warnings: string[] = [];
  for (const tool of new Set([...Object.keys(bundled), ...taken.keys()])) {
    for (const need of taken.get(tool)?.needs ?? bundled[tool] ?? []) {
      const version = versionOf(need.tool);
      if (!need.optional || (version && fits(need, version))) {
        continue;
      }
      if (!taken.has(tool) && !taken.has(need.tool)) {
        continue;
      }
      warnings.push(
        `${tool} ${versionOf(tool)} runs without ${need.tool}: it works with ${needSaid(need)}, and ${running(need.tool)}.`,
      );
    }
  }
  return { refused, errors, warnings };
}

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
}
/* what each tool of a set says of itself, as the set is made of them: to find what of a set is the tool's own */
export interface Statements {
  readonly shared: readonly ToolShared[];
  readonly served: ReadonlyArray<{ name?: string; type?: string; tool: ToolService }>;
  /* every tool Plicea comes with, of every set, by its folder, as a tool that depends on it names it; where it is not
     given, nothing is held to what the tools need of each other */
  readonly named?: Readonly<Record<string, ToolShared>>;
}

const typeOf = (kind: ToolKind): string => `adp/${kind.called}`;
const sharings = (service: ToolService | undefined) => (service?.collaborate ? [service.collaborate].flat() : []);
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
  readonly shared: ReadonlyArray<{ readonly kind?: Pick<ToolKind, 'name' | 'called'> }>;
  readonly served: Statements['served'];
}
/* the statements of the tool a loaded version takes the place of, in a set */
function replaced<T extends StatementsNamed['shared'][number]>(
  statements: { readonly shared: readonly T[]; readonly served: Statements['served'] },
  loaded: LoadedTool,
) {
  const shared = statements.shared.find(one => one.kind?.called === loaded.package.tool);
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
const workerOf = (one: LoadedTool): ToolWorking => ({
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
    if (!kind || !off.has(kind.called)) {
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
    if (said && shared.kind?.called) {
      all[shared.kind.called] = said;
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
  const said = loaded.flatMap(({ package: { tool }, shared: { addedTo } }) => (addedTo ? [[tool, addedTo]] : []));
  return { ...given, ...Object.fromEntries(said) };
}

/* The tools that do not run at a place, by their folders: those that say they do not, and those that cannot run
   without one of them. A system tool runs on each place (test/unit/tool-places.test.ts). */
export function notRunningOn(
  place: ToolPlace,
  named: Readonly<Record<string, Pick<ToolShared, 'needs'> & Partial<Pick<ToolShared, 'runsOn'>>>>,
): ReadonlySet<string> {
  const tools = Object.entries(named);
  const not = new Set(tools.filter(([, said]) => !(said.runsOn ?? EVERY_PLACE).includes(place)).map(([tool]) => tool));
  for (let before = -1; before !== not.size;) {
    before = not.size;
    for (const [tool, said] of tools) {
      if (said.needs?.some(need => !need.optional && not.has(need.tool))) {
        not.add(tool);
      }
    }
  }
  return not;
}
/* The tools that are off for a guest of a collaboration. A tool without a kind shows what its service answers, which for a
   guest the host's does: one whose calls guests may look at (ToolCall.looked) is there wherever the guest is, and one
   that answers calls and none for guests is nowhere. */
export function notLookedAt(
  place: ToolPlace,
  named: Parameters<typeof notRunningOn>[1],
  user: Pick<ToolSet, 'added' | 'calls'>,
): ReadonlySet<string> {
  const not = new Set(notRunningOn(place, named));
  for (const type of Object.keys(user.added ?? {})) {
    const tool = type.replace(/^adp\//, '');
    if (Object.values(user.calls?.[type] ?? {}).some(call => call.looked)) {
      not.delete(tool);
    } else {
      not.add(tool);
    }
  }
  return not;
}
/* The sets as an entry point gives them at the place it runs: without what the tools do that do not run there, as a
   project that switched them off has them (setWithout), with which those are, where each tool can run and its tag,
   which the pages are told (layers.proto, tools_off, tool_places, tool_tags and tool_discoveries). */
export function givenHere(tools: GivenTools, statements: Statements, place: ToolPlace, forGuest = false): GivenTools {
  const named = statements.named ?? {};
  const notHere = forGuest ? notLookedAt(place, named, tools.user) : notRunningOn(place, named);
  return {
    ...tools,
    user: setWithout(tools.user, statements, notHere),
    notHere: [...notHere],
    places: Object.fromEntries(Object.entries(named).map(([tool, said]) => [tool, said.runsOn])),
    tags: Object.fromEntries(Object.entries(named).flatMap(([tool, said]) => (said.tag ? [[tool, said.tag]] : []))),
    discoveries: Object.fromEntries(
      Object.entries(named).flatMap(([tool, said]) => (said.discovery ? [[tool, said.discovery]] : [])),
    ),
    addedTo: Object.fromEntries(
      Object.entries(named).flatMap(([tool, said]) => (said.addedTo ? [[tool, said.addedTo]] : [])),
    ),
  };
}

/* the address a page loads a file of a loaded version from, at the program that loaded it */
export const PACKAGES_PATH = '/plicea-tools/';
export const packageAddress = (tool: string, version: string, file: string): string =>
  `${PACKAGES_PATH}${encodeURIComponent(`${tool}@${version}`)}/${encodeURIComponent(file)}`;

/* The modules Plicea lends the code of a loaded version, by their paths from the root of Plicea's repository without
   their endings (src/core/client/common/tool/kit), and the packages of npm by their names (preact). A package's code
   asks for one with plicea.module(path), which tool-package.mjs writes in place of every import of what is not the
   tool's own. */
export const HOST_MODULES = '__pliceaModules';
/* the modules a side lends, each the namespace of one module, by the name a package asks for it by */
export type LentModules = Readonly<Record<string, object>>;
/* Lends modules of this side to the tools' packages, which import them by their name. */
export function lendModules(modules: LentModules): void {
  const global = globalThis as unknown as Record<string, LentModules | undefined>;
  global[HOST_MODULES] = { ...global[HOST_MODULES], ...modules };
}
/* what this side lends now */
export const lentNow = (): LentModules =>
  (globalThis as unknown as Record<string, LentModules | undefined>)[HOST_MODULES] ?? {};
/* The modules a side lends that it loads when a version's code first takes them, each by what brings it: on the pages'
   side, those no page has before a tool needs them (plicea:lent/client, MODULES_LATER), so that a page carries
   no code of a tool until it shows one. */
export type LentLater = Readonly<Record<string, () => Promise<object>>>;
let later: LentLater = {};
/* Lends modules that are loaded only when a tool first asks for them. */
export function lendLater(modules: LentLater): void {
  later = { ...later, ...modules };
}
/* A module of CommonJS, as saxes, comes from a chunk of the pages as its exports under default alone: it is lent with
   its names as well, as a package's code takes them (import { SaxesParser } from 'saxes'). */
function namedOf(module: object): object {
  const keys = Object.keys(module);
  const whole = (module as { default?: unknown }).default;
  if (keys.length !== 1 || keys[0] !== 'default' || !whole || typeof whole !== 'object') {
    return module;
  }
  return { ...(whole as object), default: whole };
}
/* Brings the modules lent later that code taking these takes, and lends them: done once they are lent. Code that does
   not say what it takes is lent every one of them, since what it takes is not known. */
export async function lendFor(taken: LentImports | undefined): Promise<void> {
  const lent = lentNow();
  const names = Object.keys(taken ?? later).filter(name => !(name in lent));
  if (!names.length) {
    return;
  }
  const brought = await Promise.all(
    names.map(async name => {
      if (name in later) {
        return [[name, namedOf(await present(later[name], 'later[name]')())] as const];
      }
      const face = faceOwner(name) ? await faceFrom(name) : undefined;
      return face ? [[name, face] as const] : [];
    }),
  );
  lendModules(Object.fromEntries(brought.flat()));
}

/* The public faces of the tools (src/tools/<set>/<tool>/public.ts and its side's public.ts, scripts/tool-modules.mjs)
   are not lent from what Plicea was built with: a package that takes one is lent it by the version of that tool that
   runs, whose package offers it (its faces), so that a tool that is taken away or replaced takes its face with it. On
   the pages' side those of the tools that can be loaded in another version are, on the service's those of every set,
   but the few files of a tool Plicea's own code imports, which Plicea lends as it has them (reachedAs). A source answers
   the face by its name, or nothing where that tool does not run. */
export type FaceSource = (name: string) => Promise<object | undefined> | undefined;
const faceSources: FaceSource[] = [];
/* Adds a place from which the public faces of tools are lent to the tools that need them. */
export function lendFaces(source: FaceSource): void {
  faceSources.push(source);
}
/* the tool a lent module is the public face of, where it is one: a tool of any set, since the service and the pages
   load every set from its packages */
export const faceOwner = (name: string): string | undefined =>
  /^src\/tools\/(?:adp-users|libraries|languages|external\/github|external|adp-admin|base|ide)\/([^_/][^/]*)\//.exec(
    name,
  )?.[1];
async function faceFrom(name: string): Promise<object | undefined> {
  for (const source of faceSources) {
    const face = await source(name);
    if (face) {
      return face;
    }
  }
  return undefined;
}
/* Takes back the faces lent of these tools, as another version of them runs now: code loaded from now on is lent the
   faces of the version that runs. */
export function unlendFacesOf(tools: ReadonlySet<string>): void {
  const global = globalThis as unknown as Record<string, LentModules | undefined>;
  const lent = global[HOST_MODULES];
  if (!lent) {
    return;
  }
  global[HOST_MODULES] = Object.fromEntries(
    Object.entries(lent).filter(([name]) => {
      const owner = faceOwner(name);
      return !owner || !tools.has(owner);
    }),
  );
}

/* What a side's code takes that the modules lent to it do not have, as module (all of it) or module#name, in the
   order the package names them: a version whose code would take what is not there is refused before its code runs, so
   that it fails with words rather than with an error of its code somewhere later. Nothing is missing of a package that
   does not say what it takes. */
export function importsMissing(taken: LentImports | undefined, lent: LentModules): string[] {
  const missing: string[] = [];
  for (const [module, names] of Object.entries(taken ?? {})) {
    const there = lent[module];
    if (!there) {
      missing.push(module);
      continue;
    }
    for (const name of names) {
      if (name !== '*' && !(name in there)) {
        missing.push(`${module}#${name}`);
      }
    }
  }
  return missing;
}
/* why a version cannot run on a side, in words, for what it takes that is not lent; empty where it can */
export const importsRefused = (taken: LentImports | undefined, lent: LentModules): string => {
  const missing = importsMissing(taken, lent);
  if (!missing.length) {
    return '';
  }
  const shown = missing.slice(0, 5).join(', ') + (missing.length > 5 ? ` and ${missing.length - 5} more` : '');
  return `its code takes ${shown}, which this Plicea does not lend: it was made for another version of Plicea.`;
};

/* A set made of the packages of its tools, as the build ships the tools of the user portal (etalii.adp spec 116,
   part I, T043): its kinds and what each tool brings, in the order of the catalogue (the at of each), with what
   each says of itself for the statements a version that a project runs in its place is held against, and the readers
   of its folders. The settings schemas are each package's, after those the set's are made of. */
export function setOfPackages(
  packaged: readonly LoadedTool[],
  schemas: { readonly common: readonly object[]; readonly of: readonly object[] },
): { set: ToolSet; statements: Statements; readers: Readonly<Record<string, FolderReader<unknown>>> } {
  const at = (one: LoadedTool): number => one.shared.at ?? 0;
  const tools = [...packaged].sort((one, other) => at(one) - at(other));
  const shared = tools.map(one => one.shared);
  const kinded = tools.flatMap(one => (one.shared.kind ? [{ one, kind: one.shared.kind }] : []));
  const byType = <V>(value: (one: LoadedTool) => V | undefined): Record<string, V> =>
    Object.fromEntries(
      kinded.flatMap(({ one, kind }) => {
        const got = value(one);
        return got === undefined ? [] : [[typeOf(kind), got] as const];
      }),
    );
  const byName = <V>(value: (one: LoadedTool) => V | undefined): Record<string, V> =>
    Object.fromEntries(
      kinded.flatMap(({ one, kind }) => {
        const got = value(one);
        return got === undefined ? [] : [[kind.name, got] as const];
      }),
    );
  /* the tools without a kind that answer calls, for the items they were added to */
  const answering = tools.flatMap(({ package: { tool }, shared: { kind, named }, service }) =>
    !kind && named && service?.calls ? [{ type: `adp/${tool}`, named, calls: service.calls }] : [],
  );
  const unnamed = kinded.filter(({ one }) => one.shared.unnamed);
  if (unnamed.length > 1) {
    throw new Error(`${unnamed.map(({ kind }) => kind.called).join(' and ')} both read unnamed files`);
  }
  const offered = kinded
    .filter(({ one }) => one.shared.offered !== undefined)
    .sort(
      (one, other) =>
        present(one.one.shared.offered, 'one.one.shared.offered') -
        present(other.one.shared.offered, 'other.one.shared.offered'),
    )
    .map(({ kind }) => kind);
  const set: ToolSet = {
    kinds: kinded.map(({ kind }) => kind),
    offered,
    wizard: shared.flatMap(tool => (tool.wizard ? [tool.wizard] : [])),
    starters: byName(one => starterIn(one.shared)),
    newFolders: byName(one => one.shared.newFolder),
    forms: byType(one => one.shared.form),
    folders: byType(one => one.shared.folder),
    ...(unnamed[0] ? { unnamed: typeOf(unnamed[0].kind) } : {}),
    reads: byName(one => one.reads),
    collaborate: tools.flatMap(one => sharings(one.service)),
    insides: byType(one => one.service?.inside),
    agents: byType(one => one.service?.agent),
    calls: { ...byType(one => one.service?.calls), ...Object.fromEntries(answering.map(one => [one.type, one.calls])) },
    added: Object.fromEntries(answering.map(one => [one.type, one.named])),
    found: Object.fromEntries(
      tools.flatMap(one => {
        const name = one.shared.kind?.name ?? one.shared.named?.name;
        return name && one.service?.found ? [[name, one.service.found] as const] : [];
      }),
    ),
    functions: tools.flatMap(one =>
      !one.shared.kind && one.shared.named && one.service?.functions?.length
        ? [
            {
              tool: one.package.tool,
              named: one.shared.named,
              ...(one.shared.io ? { io: one.shared.io } : {}),
              functions: one.service.functions,
            },
          ]
        : [],
    ),
    checks: Object.fromEntries(
      tools.flatMap(one => {
        const name = one.shared.kind?.name ?? one.shared.named?.name;
        return name && one.service?.checks ? [[name, one.service.checks] as const] : [];
      }),
    ),
    folderChecks: byName(one => one.service?.folderChecks),
    items: byName(one => one.service?.items),
    workers: Object.fromEntries(tools.map(one => [one.package.tool, workerOf(one)])),
    settingsSchemas: [...schemas.common, ...schemas.of],
  };
  return {
    set,
    statements: {
      shared,
      served: tools.flatMap(one =>
        one.service
          ? [
              one.shared.kind
                ? { name: one.shared.kind.name, type: typeOf(one.shared.kind), tool: one.service }
                : { tool: one.service },
            ]
          : [],
      ),
      named: Object.fromEntries(tools.map(one => [one.package.tool, one.shared])),
    },
    readers: byType(one => one.reader),
  };
}
