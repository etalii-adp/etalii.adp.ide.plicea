/* What the calls of the Tool builder answer the page, and the same in words for the agent. */
import type { ToolBuilt } from '../../../../../core/platform/service/tool-service';
import type { BuilderDocument } from '../document';
import type { CodeFinding, Tested, Tried } from './work';

/** How the tool stands: its files, what it lacks, and whether Plicea runs it. */
export interface Standing {
  /** the folder of its code, from the project's root */
  readonly folder: string;
  readonly files: readonly string[];
  /** the files its code is made of that are no text, as pictures */
  readonly others: readonly string[];
  /** what a whole tool has and this one has not yet, each in a sentence */
  readonly missing: readonly string[];
  /** what of the .adpt file no tool can be made of */
  readonly findings: readonly string[];
  readonly loaded?: ToolBuilt;
  /** whether code can run here at all, and what the person who asks answered to whether it may */
  readonly runs: boolean;
  readonly trusted?: boolean;
}
export interface Findings {
  readonly findings: readonly CodeFinding[];
}
export interface BuiltSaid extends Findings {
  /** the files of the package and how many characters each has; none where the code has errors */
  readonly files?: Readonly<Record<string, number>>;
  /** the folder of the project the package was written to, where that was asked */
  readonly kept?: string;
  readonly loaded?: ToolBuilt;
}
export interface Changed {
  readonly folder: string;
  readonly files: readonly string[];
  /** what is good to know of it, each in a sentence */
  readonly notes: readonly string[];
}
/** What the code came to when it was last checked, tested, tried out or built; the page shows the last. */
export type Came =
  | { readonly did: 'check'; readonly is: Findings }
  | { readonly did: 'run_tests'; readonly is: Tested }
  | { readonly did: 'try_out'; readonly is: Tried }
  | { readonly did: 'build' | 'load'; readonly is: BuiltSaid };
/** What the service tells the pages, by its topics. */
export const CAME = 'came';
export const CHANGED = 'changed';

const list = (lines: readonly string[]): string => lines.map(one => `- ${one}`).join('\n');
const isError = (one: CodeFinding): boolean => one.severity === 'error';

/** What a tool of this kind has once it is whole, and these files have not. */
export function missingOf(doc: BuilderDocument, files: readonly string[]): string[] {
  const has = (start: string, end = ''): boolean => files.some(path => path.startsWith(start) && path.endsWith(end));
  const { to } = doc.applies;
  const shows = doc.is !== 'none';
  const lacks: ReadonlyArray<readonly [boolean, string]> = [
    [has('client/client.'), 'A page that shows it (client/client.ts).'],
    [has('service/service.'), 'What it says to the service (service/service.ts).'],
    [has('disk/starter.'), 'What a new item starts with (disk/starter.ts).'],
    [has('service/checks/'), 'Checks of its files, whose findings the Problems list (service/checks/checks.ts).'],
    [has('service/agent/') || has('service/calls/'), 'Functions for the agent (service/agent/agent.ts).'],
    [has('service/collaborate/'), 'How two people share it (service/collaborate/collaborate.ts).'],
    [has('tests/', '.test.ts') || has('tests/', '.test.tsx'), 'Tests (tests/*.test.ts).'],
    [has('examples/'), 'An example of its files, which the tests read (examples/).'],
    [has('docs/readme.md'), 'Documentation (docs/readme.md).'],
  ];
  const isOwn = to === 'file' || to === 'folder';
  /* what a tool of this kind has none of is not asked: a library offers code, and has no item, page or file */
  const asked = [shows, true, isOwn, isOwn, to !== 'nothing', isOwn && shows, true, isOwn, true];
  return lacks.filter(([there], at) => asked[at] && !there).map(([, said]) => said);
}

/** Whether the tool is loaded in this Plicea, in words. */
export function loadedSaid(loaded: ToolBuilt | undefined): string {
  if (!loaded) {
    return 'It is not loaded in this Plicea.';
  }
  return loaded.runs
    ? `Version ${loaded.version} of it is loaded and runs in this Plicea.`
    : `It is loaded and does not run: ${loaded.refused ?? 'it is not known why.'}`;
}
/** Where the tool stands: its files, what it lacks and what can be done with it, in words. */
export function standingSaid(standing: Standing): string {
  const { folder, files, others, missing, findings, runs, trusted } = standing;
  return [
    files.length
      ? `The code is in ${folder}, ${files.length} files:\n${list([...files, ...others])}`
      : `There is no code yet; it goes in ${folder}.`,
    missing.length ? `What it lacks:\n${list(missing)}` : 'It has every part a whole tool has.',
    ...(findings.length ? [`What the .adpt file has wrong:\n${list(findings)}`] : []),
    loadedSaid(standing.loaded),
    runs
      ? trusted
        ? 'Its code may run here: tool_builder_run_tests, tool_builder_try_out and tool_builder_load work.'
        : 'Its code may not run here until a person presses Trust Project on the page of this .adpt file: only tool_builder_check and tool_builder_build work until then.'
      : 'This is the online version, which runs no code of a project: tool_builder_check and tool_builder_build work, and tool_builder_run_tests, tool_builder_try_out and tool_builder_load need the program on a computer.',
  ].join('\n\n');
}

/** What a check of the code found, in words. */
export function findingsSaid({ findings }: Findings): string {
  if (!findings.length) {
    return 'Nothing is wrong: the code fits together and fits this Plicea.';
  }
  const errors = findings.filter(isError).length;
  return `${errors} errors and ${findings.length - errors} warnings:\n${list(
    findings.map(
      one =>
        `${one.path ? `${one.path}:${one.line}:${one.column}` : 'the .adpt file'}: ${isError(one) ? '' : 'warning: '}${one.message}`,
    ),
  )}`;
}
/** How the tests went, in words. */
export function testedSaid({ tests, said }: Tested): string {
  const failed = tests.filter(one => one.failed !== undefined);
  return [
    `${tests.length - failed.length} of ${tests.length} tests passed.`,
    ...failed.map(one => `Failed: ${one.file}, ${one.name}\n${one.failed ?? ''}`),
    ...(failed.length ? [] : [list(tests.map(one => `${one.file}: ${one.name} (${one.ms} ms)`))]),
    said,
  ]
    .filter(Boolean)
    .join('\n\n');
}
export const triedSaid = ({ steps }: Tried): string =>
  steps.map(one => `${one.fine ? 'Works' : 'FAILS'}: ${one.step}\n${one.said}`).join('\n\n');
/** What a build made, in words. */
export function builtSaid({ findings, files, loaded, kept }: BuiltSaid): string {
  if (!files) {
    return `It was not built. ${findingsSaid({ findings })}`;
  }
  const made = Object.entries(files)
    .map(([name, size]) => `${name} (${size} characters)`)
    .join(', ');
  return [
    `Built: ${made}.`,
    ...(kept ? [`The package is in ${kept}.`] : []),
    ...(findings.length ? [findingsSaid({ findings })] : []),
    ...(loaded ? [loadedSaid(loaded)] : []),
  ].join('\n');
}
export const changedSaid = ({ folder, files, notes }: Changed): string =>
  [`In ${folder}:\n${list(files)}`, ...notes].join('\n\n');
