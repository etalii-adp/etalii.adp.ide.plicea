/* Versions of tools that were loaded from the places tools are found in (the settings toolLocations.folders and
   toolLocations.repositories), beside the ones Plicea comes with. A version of a tool is a package: what
   tool-package.mjs makes of a tool's folder, a tool.json that says which tool and which version it is, and the code of
   each side, client.js and service.js. Its code reaches what Plicea itself has by the modules Plicea lends it
   (hostModules), never a copy of its own, so that a tool loaded later works with the page and the service as they
   are. What is no one side's is here: what a package says of itself, how versions are compared, and how a set of tools
   holds a loaded version in place of the one it came with. */
import { EVERY_PLACE, type ToolPlace, type ToolShared, starterIn } from '../platform/kind';
import type { GivenTools, ToolSet } from './set';
import { type LoadedTool, type Statements, setWithout, sharings, typeOf, workerOf } from './tool-sets';
import { knowFormerly } from '../platform/formerly';
import type { LentImports } from './package-said';
import { withFormerNames } from './formerly-lent';
import { present } from '../platform/present';
import type { FolderReader } from '../platform/disk';
export {
  type ToolPackage,
  type LentImports,
  type PackageImports,
  PACKAGE_FILE,
  COMES_WITH,
  isVersion,
  isPreview,
  isToolName,
  compareVersions,
  packageRefused,
  needRefused,
  needsGiven,
  isRange,
  fits,
  needSaid,
  needsMissing,
  type NeedsSettled,
  settleNeeds,
} from './package-said';
export {
  type ToolVersionThere,
  LATEST,
  LATEST_PREVIEW,
  chosenVersion,
  type LoadedTool,
  type Statements,
  type StatementsNamed,
  sharedWithLoaded,
  setWithLoaded,
  setWithout,
  placesOf,
  discoveryOf,
  discoveriesWith,
  addedToWith,
} from './tool-sets';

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
  knowFormerly(Object.values(named).flatMap(said => (said.named ? [said.named] : [])));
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
   their endings (src/core/client/portal/tool/kit), and the packages of npm by their names (preact). A package's code
   asks for one with plicea.module(path), which tool-package.mjs writes in place of every import of what is not the
   tool's own. */
export const HOST_MODULES = '__pliceaModules';
/* the modules a side lends, each the namespace of one module, by the name a package asks for it by */
export type LentModules = Readonly<Record<string, object>>;
/* the global object of a side, which holds them */
type Lending = typeof globalThis & { [HOST_MODULES]?: LentModules };
/* Lends modules of this side to the tools' packages, which import them by their name. */
export function lendModules(modules: LentModules): void {
  const global = globalThis as Lending;
  global[HOST_MODULES] = { ...global[HOST_MODULES], ...withFormerNames(modules) };
}
/* what this side lends now */
export const lentNow = (): LentModules => (globalThis as Lending)[HOST_MODULES] ?? {};
/* The modules a side lends that it loads when a version's code first takes them, each by what brings it: on the pages'
   side, those no page has before a tool needs them (plicea:lent/client, MODULES_LATER), so that a page carries
   no code of a tool until it shows one. */
export type LentLater = Readonly<Record<string, () => Promise<object>>>;
let later: LentLater = {};
/* Lends modules that are loaded only when a tool first asks for them. */
export function lendLater(modules: LentLater): void {
  later = { ...later, ...withFormerNames(modules) };
}
/* A module of CommonJS, as saxes, comes from a chunk of the pages as its exports under default alone: it is lent with
   its names as well, as a package's code takes them (import { SaxesParser } from 'saxes'). */
function namedOf(module: object): object {
  const keys = Object.keys(module);
  const whole = (module as { default?: unknown }).default;
  if (keys.length !== 1 || keys[0] !== 'default' || !whole || typeof whole !== 'object') {
    return module;
  }
  return { ...whole, default: whole };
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
  const global = globalThis as Lending;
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
    throw new Error(`${unnamed.map(({ kind }) => kind.name).join(' and ')} both read unnamed files`);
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
