/* The Tests view of a Rust solution, a Rust project or a folder: the tests at or below it as a tree of crates, files and
   tests (each named with the modules it is written in), each with what it came to the last time it ran (passed, failed,
   ignored, not run, running), the counts of them and how long they took over the tree, and the test that is chosen with
   its message and what it wrote below, as RustRover's test runner shows them. Run All, Run Failed and Run Chosen run
   tests through the owners' services (tests.ts); a double click on a test opens the file it is written in.

   Tests are found the first time the view shows, and again with Refresh: from the Rust files of every crate, so that a
   test shows before it ran; those of the documentation, and those a macro makes, show once they ran. What is drawn is
   worked out here (useTests); opened.tsx draws it. */
import { h, type VNode } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { draw, type Item, type Tool, type ToolHost } from '../../../../../core/client/common/tool/kit';
import type { FoundTest } from '../../../../libraries/library-rust/0.0.1/public';
import {
  cratesAt,
  discover,
  foundAt,
  isDocs,
  openTest,
  resultsAt,
  runTests,
  testingAt,
  tookAt,
  watchTests,
  type Came,
  type FoundCrate,
} from './tests';
import { present } from '../../../../../core/platform/present';

/** A row of the tree: a crate, a file, or a test. */
export type TestRow =
  | { readonly kind: 'crate'; readonly key: string; readonly label: string; readonly came: Came['outcome'] }
  | {
      readonly kind: 'file';
      readonly key: string;
      readonly label: string;
      readonly folder: string;
      readonly came: Came['outcome'];
    }
  | {
      readonly kind: 'test';
      readonly key: string;
      readonly label: string;
      readonly came: Came;
      readonly test: FoundTest;
      readonly found: FoundCrate;
    };
export type TestOnly = Extract<TestRow, { kind: 'test' }>;

/** What the template draws. */
export interface TestsView {
  readonly finding: boolean;
  readonly refused: string | undefined;
  readonly rows: readonly TestRow[];
  readonly counts: Readonly<Record<'passed' | 'failed' | 'skipped' | 'not run' | 'running', number>>;
  readonly total: number;
  readonly ms: number;
  readonly testing: boolean;
  readonly onlyFailed: boolean;
  toggleFailed: () => void;
  readonly picked: string;
  pick: (key: string) => void;
  readonly chosen: TestOnly | undefined;
  open: (row: TestOnly) => void;
  refresh: () => void;
  runAll: () => void;
  runFailed: () => void;
  runChosen: () => void;
  readonly canRunChosen: boolean;
}

/* the worst of what several came to: a failure over all, then running, then not run, then passed, then skipped */
const ORDER: ReadonlyArray<Came['outcome']> = ['failed', 'running', 'not run', 'passed', 'skipped'];
const worst = (all: ReadonlyArray<Came['outcome']>): Came['outcome'] =>
  ORDER.find(one => all.includes(one)) ?? 'not run';
const isTest = (row: TestRow): row is TestOnly => row.kind === 'test';

/* the file a test is listed under: its own, or what brought it where no file says it */
const fileOf = (crate: FoundCrate, test: FoundTest): string =>
  test.file || (isDocs(crate, test) ? 'Documentation' : 'Made by macros');

/** Works out the tree and what the buttons do. */
export function useTests({ item, host }: { item: Item; host: ToolHost }): TestsView {
  const [, tick] = useState(0);
  const [picked, pick] = useState('');
  const [onlyFailed, setOnlyFailed] = useState(false);
  useEffect(
    () =>
      watchTests(() => {
        tick(n => n + 1);
      }),
    [],
  );
  useEffect(() => {
    if (!foundAt(item)) {
      void discover(host, item);
    }
  }, [item.id]);
  const found = foundAt(item);
  const came = resultsAt(host, item);
  const rows: TestRow[] = [];
  const counts = { passed: 0, failed: 0, skipped: 0, 'not run': 0, running: 0 };
  for (const one of cratesAt(host, item).sort((a, b) => a.name.localeCompare(b.name))) {
    /* the tests no file says are listed as if they were files of the documentation and of macros */
    const files = new Map<string, FoundTest[]>();
    for (const test of one.tests) {
      const file = fileOf(one, test);
      const list = files.get(file) ?? [];
      list.push(test);
      files.set(file, list);
    }
    const crateRow = rows.length;
    const outcomes: Array<Came['outcome']> = [];
    for (const [file, tests] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
      const fileRow = rows.length;
      const ofFile: Array<Came['outcome']> = [];
      for (const test of tests) {
        const result = came.get(test.fullName) ?? { outcome: 'not run' as const };
        counts[result.outcome]++;
        ofFile.push(result.outcome);
        if (onlyFailed && result.outcome !== 'failed') {
          continue;
        }
        rows.push({
          kind: 'test',
          key: `${one.owner.item.id}:${file}:${test.fullName}`,
          label: test.name,
          came: result,
          test,
          found: one,
        });
      }
      outcomes.push(...ofFile);
      if (rows.length > fileRow || !onlyFailed) {
        const at = file.lastIndexOf('/');
        rows.splice(fileRow, 0, {
          kind: 'file',
          key: `${one.owner.item.id}:${one.path}:${file}`,
          label: file.slice(at + 1),
          folder: at > 0 ? file.slice(0, at) : '',
          came: worst(ofFile),
        });
      }
    }
    if (rows.length > crateRow || !onlyFailed) {
      rows.splice(crateRow, 0, {
        kind: 'crate',
        key: `${one.owner.item.id}:${one.path}`,
        label: one.name,
        came: worst(outcomes),
      });
    }
  }
  const chosen = rows.find((row): row is TestOnly => isTest(row) && row.key === picked);
  /* the tests a chosen row stands for: a test itself, or every test of a file or a crate */
  const namesOf = (key: string): string[] => {
    const row = rows.find(one => one.key === key);
    if (!row) {
      return [];
    }
    if (isTest(row)) {
      return [row.test.fullName];
    }
    return rows
      .filter(isTest)
      .filter(one =>
        row.kind === 'file'
          ? `${one.found.owner.item.id}:${one.found.path}:${fileOf(one.found, one.test)}` === row.key
          : `${one.found.owner.item.id}:${one.found.path}` === row.key,
      )
      .map(one => one.test.fullName);
  };
  const testing = testingAt(host, item);
  return {
    finding: found?.finding ?? true,
    refused: found?.refused,
    rows,
    counts,
    total: Object.values(counts).reduce((sum, one) => sum + one, 0),
    ms: tookAt(host, item),
    testing,
    onlyFailed,
    toggleFailed: () => {
      setOnlyFailed(was => !was);
    },
    picked,
    pick,
    chosen,
    open: row => {
      openTest(host, row.found, row.test);
    },
    refresh: () => void discover(host, item),
    runAll: () => void runTests(host, item, 'all'),
    runFailed: () => void runTests(host, item, 'failed'),
    runChosen: () => {
      const names = picked ? namesOf(picked) : [];
      if (names.length) {
        void runTests(host, item, names);
      }
    },
    canRunChosen: !!picked && !testing,
  };
}

/** How long something took, as a test explorer says it. */
export const tookOf = (ms: number): string =>
  ms >= 1000 ? `${(ms / 1000).toFixed(ms >= 10_000 ? 0 : 1)} s` : `${Math.round(ms)} ms`;

/** The mark of what a test came to: its icon, the class of its colour, and what it says. */
export const MARKS: Readonly<Record<string, readonly [icon: string, cls: string, said: string]>> = {
  passed: ['check', 'c-green', 'Passed'],
  failed: ['x', 'c-red', 'Failed'],
  skipped: ['minus', 'c-yellow', 'Ignored'],
  'not run': ['clock', 'c-muted', 'Not run'],
  running: ['reload', 'c-blue', 'Running'],
};
export const markOf = (came: string): readonly [icon: string, cls: string, said: string] =>
  MARKS[came] ?? present(MARKS['not run'], "MARKS['not run']");

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith =
  ({ Tests }: { Tests: (props: { item: Item; host: ToolHost }) => VNode }): Tool =>
  (area, item, host) => {
    draw(area, h(Tests, { key: item.id, item, host }));
  };
