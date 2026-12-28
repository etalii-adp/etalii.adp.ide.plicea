/* What a package says of itself: its version, what it needs, and why one is refused. */
import semver from 'semver';
import {
  EVERY_PLACE,
  type ToolKind,
  type ToolNeed,
  type ToolPlace,
  type ToolShared,
  USUAL_RANGE,
  functionsOf,
} from '../platform/kind';
import { present } from '../platform/present';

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
/* the version every tool Plicea comes with is at: the version of its kind (src/core/service/catalogue/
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
  const { tool, range, optional, ...other } = need as Record<string, unknown>;
  if (typeof tool !== 'string' || !isToolName(tool)) {
    return 'its "tool" is no name of a tool.';
  }
  if (range !== undefined && (typeof range !== 'string' || !isRange(range))) {
    return 'its "range" is no semantic version range.';
  }
  if (Object.keys(other).length) {
    return `it says ${Object.keys(other).join(' and ')}, which no need has.`;
  }
  if (optional !== undefined && typeof optional !== 'boolean') {
    return 'its "optional" is neither true nor false.';
  }
  return '';
}
/* the versions of a tool that fit a need */
export const rangeOf = (need: ToolNeed): string => need.range ?? USUAL_RANGE;

/* the needs of what a package or its code says, those that are needs alone: a version made before tools said what
   they depend on named them by their folders alone, and says nothing that can be held to */
export const needsGiven = (said: unknown): readonly ToolNeed[] =>
  Array.isArray(said)
    ? (said as unknown[]).flatMap(need => {
        if (needRefused(need)) {
          return [];
        }
        const { tool, optional } = need as ToolNeed;
        return [{ tool, range: rangeOf(need as ToolNeed), ...(optional ? { optional } : {}) }];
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
  semver.satisfies(version, rangeOf(need), { includePrerelease: true });
/* a need in words: the tool and the versions of it that fit */
export const needSaid = (need: ToolNeed): string => `${need.tool} ${rangeOf(need)}`;

/* What the tools that are here lack of what they cannot run without (Peter, 2026-12-18): for each tool, each tool it
   needs and not optionally that is not among them, or is at a version that does not fit, in words. Whoever loads the
   tools writes each down as an error before the code of any tool runs (src/core/loader/packaged.ts), so that a tool
   that then fails says why first. */
export function needsMissing(
  tools: ReadonlyArray<{
    readonly tool: string;
    readonly version: string;
    readonly needs?: readonly ToolNeed[] | undefined;
  }>,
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

/* a kind as a package made before 29 December 2026 says it: by a short name (scribbles), beside what its folder is
   called (knowledge-scribbles) */
type KindBefore = ToolKind & { readonly called?: ToolKind['name'] };
/** What the code of a package says of its tool, as a tool says it now: a kind, and a tool without one, is called what
    its folder is called, and the short name it had before is one it was called formerly. */
export function saidNow(tool: string, said: ToolShared): ToolShared {
  const { kind, named } = said;
  if (kind && 'called' in kind) {
    const { called, ...rest } = kind as KindBefore;
    return called
      ? { ...said, kind: { ...rest, name: called, formerly: [kind.name, ...(kind.formerly ?? [])] } }
      : said;
  }
  if (named && !named.name.includes('-')) {
    const formerly = [named.name, ...(named.formerly ?? [])];
    return { ...said, named: { ...named, name: tool as ToolKind['name'], says: functionsOf(named), formerly } };
  }
  return said;
}
