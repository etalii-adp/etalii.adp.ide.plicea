/* Versions of tools that were loaded from the places tools are found in (the settings toolLocations.folders and
   toolLocations.repositories), beside the ones Plicea comes with. A version of a tool is a package: what
   tool-package.mjs makes of a tool's folder, a tool.json that says which tool and which version it is, and the code of
   each side, client.js and service.js. Its code reaches what Plicea itself has by the modules Plicea lends it
   (hostModules), never a copy of its own, so that a tool loaded later works with the page and the service as they
   are. What is no one side's is here: what a package says of itself, how versions are compared, and how a set of tools
   holds a loaded version in place of the one it came with. */
import type { ToolKind, ToolShared } from './kind';
import type { SharedTools, ToolSet } from './set';
import type { ToolService } from './_service/statement';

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
}
/* the name of a package's own file */
export const PACKAGE_FILE = 'tool.json';
/* the version every tool Plicea comes with is at: the version of its kind (src/core/service/backends/common/catalogue/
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
  if (!a || !b) return one < other ? -1 : one > other ? 1 : 0;
  for (let at = 1; at <= 3; at++) {
    const difference = Number(a[at]) - Number(b[at]);
    if (difference) return difference;
  }
  if (a[4] === undefined || b[4] === undefined) return a[4] === b[4] ? 0 : a[4] === undefined ? 1 : -1;
  const ours = a[4].split('.');
  const theirs = b[4].split('.');
  for (let at = 0; at < Math.max(ours.length, theirs.length); at++) {
    const x = ours[at];
    const y = theirs[at];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const numbers = /^\d+$/.test(x) && /^\d+$/.test(y);
    if (numbers && Number(x) !== Number(y)) return Number(x) - Number(y);
    if (!numbers && x !== y) return /^\d+$/.test(x) ? -1 : /^\d+$/.test(y) ? 1 : x < y ? -1 : 1;
  }
  return 0;
}

/* why what a tool.json holds is no package, in words; empty where it is one */
export function packageRefused(said: unknown): string {
  if (!said || typeof said !== 'object' || Array.isArray(said)) return 'It is no JSON object.';
  const { tool, version, plicea, client, style, service } = said as Record<string, unknown>;
  if (typeof tool !== 'string' || !isToolName(tool)) return 'Its "tool" is no name of a tool, as knowledge-mind-map.';
  if (typeof version !== 'string' || !isVersion(version)) return 'Its "version" is no semantic version, as 0.2.0.';
  if (typeof plicea !== 'string') return 'Its "plicea" does not say which Plicea it was made with.';
  for (const [name, file] of Object.entries({ client, style, service }))
    if (file !== undefined && (typeof file !== 'string' || !/^[\w.-]+$/.test(file) || file.startsWith('.')))
      return `Its "${name}" is no file beside it.`;
  return '';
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
  if (choice === LATEST || !choice) return { version: newest(own.filter(one => !one.preview)), missing: false };
  if (choice === LATEST_PREVIEW) return { version: newest(own), missing: false };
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
}
/* what each tool of a set says of itself, as the set's gatherers have it: to find what of a set is the tool's own */
export interface Statements {
  readonly shared: readonly ToolShared[];
  readonly served: readonly { name?: string; type?: string; tool: ToolService }[];
}

const typeOf = (kind: ToolKind): string => `adp/${kind.called}`;
const sharings = (service: ToolService | undefined) => (service?.collaborate ? [service.collaborate].flat() : []);
const without = <V>(record: Readonly<Record<string, V>>, key: string): Record<string, V> => {
  const rest = { ...record };
  delete rest[key];
  return rest;
};
const withOwn = <V>(record: Readonly<Record<string, V>>, key: string, value: V | undefined): Record<string, V> =>
  value === undefined ? without(record, key) : { ...record, [key]: value };

/* the statements of the tool a loaded version takes the place of, in a set */
function replaced(statements: Statements, loaded: LoadedTool) {
  const shared = statements.shared.find(one => one.kind?.called === loaded.package.tool);
  const type = `adp/${loaded.package.tool}`;
  return { shared, service: statements.served.find(one => one.type === type)?.tool, type };
}

/* What the pages read of a set, with loaded versions in place of the tools it came with: their forms on disk, how a
   collaboration shares their documents and how those hold items of their own. */
export function sharedWithLoaded<S extends SharedTools>(
  set: S,
  statements: Statements,
  loaded: readonly LoadedTool[],
): S {
  let { forms, collaborate, insides } = set as SharedTools;
  for (const one of loaded) {
    const was = replaced(statements, one);
    if (!was.shared) continue;
    forms = withOwn(forms, was.type, one.shared.form);
    const gone = new Set(sharings(was.service));
    collaborate = [...collaborate.filter(sharing => !gone.has(sharing)), ...sharings(one.service)];
    insides = withOwn(insides, was.type, one.service?.inside);
  }
  return { ...set, forms, collaborate, insides };
}

/* A set with loaded versions in place of the tools it came with: each field as the set's gatherers make it, of the
   loaded version's statements. A loaded version of a tool the set does not have is left out: a package replaces a tool,
   it does not add one. */
export function setWithLoaded(set: ToolSet, statements: Statements, loaded: readonly LoadedTool[]): ToolSet {
  let next: ToolSet = sharedWithLoaded(set, statements, loaded);
  for (const one of loaded) {
    const was = replaced(statements, one);
    const kind = one.shared.kind;
    if (!was.shared?.kind || !kind || kind.name !== was.shared.kind.name) continue;
    const name = kind.name;
    const swap = (of: readonly ToolKind[]) => of.map(each => (each.name === name ? kind : each));
    next = {
      ...next,
      kinds: swap(next.kinds),
      offered: swap(next.offered),
      wizard: next.wizard.flatMap(part =>
        part === was.shared!.wizard ? (one.shared.wizard ? [one.shared.wizard] : []) : [part],
      ),
      starters: withOwn(next.starters, name, one.shared.starter),
      folders: withOwn(next.folders, typeOf(kind), one.shared.folder),
      reads: withOwn(next.reads, name, one.reads),
      agents: withOwn(next.agents ?? {}, typeOf(kind), one.service?.agent),
      checks: withOwn(next.checks ?? {}, name, one.service?.checks),
    };
  }
  return next;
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
export function lendModules(modules: Readonly<Record<string, unknown>>): void {
  const global = globalThis as unknown as Record<string, Record<string, unknown> | undefined>;
  global[HOST_MODULES] = { ...global[HOST_MODULES], ...modules };
}
