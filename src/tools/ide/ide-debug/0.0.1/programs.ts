/* Building, testing and running a program for the agent a person set, in words (Peter, 2026-12-21): what a build found
   wrong, what the tests came to, and what a program wrote and how it ended. How each is done is the tool's (the dotnet
   CLI, Node.js); what the agent is told of it is said once here, for every tool that builds, tests or runs a program. */
import type { ToolCallIo, ToolRunIn } from '../../../../core/platform/service/tool-service';

/** What a build came to, as a tool's build answers it. */
export interface BuiltFor {
  readonly ok: boolean;
  readonly code: number;
  readonly diagnostics: ReadonlyArray<{
    readonly severity: 'error' | 'warning';
    readonly code: string;
    readonly message: string;
    readonly file?: string;
    readonly line?: number;
    readonly column?: number;
  }>;
  readonly tail: string;
}
/** What a run of tests came to, as a tool's test call answers it. */
export interface TestedFor extends BuiltFor {
  readonly run: {
    readonly results: ReadonlyArray<{
      readonly name: string;
      readonly outcome: string;
      readonly message?: string;
      readonly stack?: string | undefined;
    }>;
    readonly passed: number;
    readonly failed: number;
    readonly skipped: number;
  };
}

/* the most diagnostics and failed tests the agent is told, and the lines of what a command wrote */
const MOST_FOUND = 40;
const MOST_TAIL = 30;
/* how long a program the agent runs may run by default, and at most */
export const RUN_S = 30;
export const MOST_RUN_S = 600;
/* the most of what a program wrote that the agent is told: the end of it */
const MOST_OUTPUT = 8000;

const tail = (text: string): string => text.split(/\r?\n/).slice(-MOST_TAIL).join('\n').trim();
const whereOf = (one: BuiltFor['diagnostics'][number]): string =>
  one.file ? `${one.file}${one.line ? `:${one.line}${one.column ? `:${one.column}` : ''}` : ''}: ` : '';

/** What a build came to, in words: whether it went well, its errors and warnings by file and line, and, where it failed
    with no error said, the end of what it wrote. */
export function builtSaid(built: BuiltFor, what: string): string {
  const errors = built.diagnostics.filter(one => one.severity === 'error');
  const warnings = built.diagnostics.filter(one => one.severity === 'warning');
  const listed = [...errors, ...warnings]
    .slice(0, MOST_FOUND)
    .map(one => `- ${whereOf(one)}${one.severity} ${one.code}: ${one.message}`);
  const more =
    errors.length + warnings.length > MOST_FOUND
      ? [`... and ${errors.length + warnings.length - MOST_FOUND} more.`]
      : [];
  return [
    built.ok
      ? `${what} built${warnings.length ? `, with ${warnings.length} warnings` : ''}.`
      : `${what} did not build (exit code ${built.code}): ${errors.length} errors, ${warnings.length} warnings.`,
    ...listed,
    ...more,
    !built.ok && !errors.length && built.tail ? `What it wrote last:\n${tail(built.tail)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** What a run of tests came to, in words: how many passed, failed and were skipped, and each that failed with why. */
export function testedSaid(tested: TestedFor, what: string): string {
  const { run } = tested;
  const failed = run.results.filter(one => one.outcome === 'failed');
  if (!run.results.length) {
    return tested.ok ? `${what} ran no tests.` : builtSaid(tested, what);
  }
  return [
    `The tests of ${what}: ${run.passed} passed, ${run.failed} failed, ${run.skipped} skipped.`,
    ...failed
      .slice(0, MOST_FOUND)
      .map(one =>
        [
          `- ${one.name} failed${one.message ? `: ${one.message.trim()}` : ''}`,
          one.stack ? `  ${tail(one.stack).replaceAll('\n', '\n  ')}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      ),
    failed.length > MOST_FOUND ? `... and ${failed.length - MOST_FOUND} more failed.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** Tests as the source says them, by the project, package or crate that holds them. */
export interface TestsIn {
  readonly path: string;
  readonly name: string;
  readonly tests: ReadonlyArray<{
    readonly fullName: string;
    readonly file: string;
    readonly line: number;
    readonly skip?: string;
  }>;
}
/* the most tests that are listed at once */
const MOST_TESTS = 200;
/** What the agent may ask of the tests that are listed: only some of them, by a part of their name or file. */
export interface TestsAsked {
  readonly about?: string;
}
/** That question as a parameter of a call. */
export const TESTS_ASKED = {
  about: {
    type: 'string',
    description: 'Only the tests with this in their name or in that of their file; every test where left out.',
    minLength: 1,
    maxLength: 200,
  },
} as const;

/** The tests of an item in words, each by the name a run of them takes, with its file and line. */
export function testsSaid(all: readonly TestsIn[], what: string, { about }: TestsAsked): string {
  const asked = about?.toLowerCase();
  const found = all.map(one => ({
    ...one,
    tests: one.tests.filter(
      each => !asked || each.fullName.toLowerCase().includes(asked) || each.file.toLowerCase().includes(asked),
    ),
  }));
  const count = found.reduce((sum, one) => sum + one.tests.length, 0);
  if (!count) {
    return asked ? `No test of ${what} has ${about} in its name or file.` : `The source of ${what} has no tests.`;
  }
  let left = MOST_TESTS;
  const listed = found.flatMap(({ name, path, tests }) => {
    const shown = tests.slice(0, left);
    left -= shown.length;
    return shown.length
      ? [
          `${name} (${path}):`,
          ...shown.map(
            one =>
              `- ${one.fullName} [${one.file}:${one.line}]${one.skip === undefined ? '' : `, skipped${one.skip ? `: ${one.skip}` : ''}`}`,
          ),
        ]
      : [];
  });
  return [
    `${count} ${count === 1 ? 'test' : 'tests'}${asked ? ` with ${about} in the name or file` : ''} of ${what}, as the source says them:`,
    ...listed,
    count > MOST_TESTS ? `... and ${count - MOST_TESTS} more: ask with about for some of them.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** What a program the agent ran came to: how it ended, or that it was stopped when its time was up, and what it wrote. */
export interface RanFor {
  readonly code?: number | undefined;
  readonly stopped: boolean;
  readonly output: string;
}

/** Runs a program for the agent until it ends or its time is up, when it is stopped, keeping the end of what it wrote. */
export async function ranFor(
  io: ToolCallIo,
  command: string,
  words: readonly string[],
  within: ToolRunIn,
  seconds: number,
): Promise<RanFor> {
  let output = '';
  let code: number | undefined;
  let ended!: () => void;
  const over = new Promise<void>(done => (ended = done));
  const started = await io.start(command, words, within, {
    out: line => {
      output = `${output}${line}\n`.slice(-MOST_OUTPUT);
    },
    exit: exit => {
      code = exit;
      ended();
    },
  });
  let stopped = false as boolean;
  const timer = setTimeout(() => {
    stopped = true;
    started.stop();
  }, seconds * 1000);
  await over;
  clearTimeout(timer);
  return { ...(stopped ? {} : { code }), stopped, output };
}

/** What a program the agent ran came to, in words. */
export function ranSaid(ran: RanFor, what: string, seconds: number): string {
  const how = ran.stopped
    ? `${what} ran for ${seconds} seconds and was stopped then.`
    : `${what} ended with exit code ${ran.code ?? 1}.`;
  return ran.output.trim() ? `${how}\nWhat it wrote:\n${ran.output.trimEnd()}` : `${how} It wrote nothing.`;
}
