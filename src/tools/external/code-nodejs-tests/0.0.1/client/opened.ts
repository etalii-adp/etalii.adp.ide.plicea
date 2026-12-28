/* The Tests view of a Node.js solution, a Node.js project or a folder: the tests at or below it for the test runner of
   Node.js as a tree of packages, files and tests (each named with the suites of its describe calls), each with what it
   came to the last time it ran (passed, failed, skipped, not run, running) and how long it took, the counts of them over
   the tree, and the test that is chosen with its message and stack below, as the Test Explorer of Visual Studio Code and
   WebStorm's test runner show them. Run All, Run Failed and Run Chosen run tests through the owners' services
   (tests.ts); a double click on a test opens the file it is written in.

   Tests are found the first time the view shows, and again with Refresh: from the files of tests of every package, so
   that a test shows before it ran. What is drawn is worked out here (useTests); opened.tsx draws it. */
import { h, type VNode } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { draw, type Item, type Tool, type ToolHost } from '../../../../../core/client/common/tool/kit';
import type { FoundTest } from '../../../../libraries/library-nodejs/0.0.1/public';
import {
  discover,
  foundAt,
  openTest,
  resultsAt,
  runTests,
  testingAt,
  watchTests,
  type Came,
  type FoundPackage,
} from './tests';
import { present } from '../../../../../core/platform/present';

/** A row of the tree: a package, a file, or a test. */
export type TestRow =
  | { readonly kind: 'package'; readonly key: string; readonly label: string; readonly came: Came['outcome'] }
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
      readonly found: FoundPackage;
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
  let ms = 0;
  for (const one of [...(found?.packages ?? [])].sort((a, b) => a.name.localeCompare(b.name))) {
    const files = new Map<string, FoundTest[]>();
    for (const test of one.tests) {
      const list = files.get(test.file) ?? [];
      list.push(test);
      files.set(test.file, list);
    }
    const packageRow = rows.length;
    const outcomes: Array<Came['outcome']> = [];
    for (const [file, tests] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
      const fileRow = rows.length;
      const ofFile: Array<Came['outcome']> = [];
      for (const test of tests) {
        const result = came.get(test.fullName) ?? { outcome: 'not run' as const, ms: 0, results: [] };
        counts[result.outcome]++;
        ms += result.ms;
        ofFile.push(result.outcome);
        if (onlyFailed && result.outcome !== 'failed') {
          continue;
        }
        rows.push({
          kind: 'test',
          key: `${one.owner.item.id}:${file}:${test.fullName}`,
          label: test.fullName,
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
          key: `${one.owner.item.id}:${file}`,
          label: file.slice(at + 1),
          folder: at > 0 ? file.slice(0, at) : '',
          came: worst(ofFile),
        });
      }
    }
    if (rows.length > packageRow || !onlyFailed) {
      rows.splice(packageRow, 0, {
        kind: 'package',
        key: `${one.owner.item.id}:${one.path}`,
        label: one.name,
        came: worst(outcomes),
      });
    }
  }
  const chosen = rows.find((row): row is TestOnly => isTest(row) && row.key === picked);
  /* the tests a chosen row stands for: a test itself, or every test of a file or a package */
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
          ? `${one.found.owner.item.id}:${one.test.file}` === row.key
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
    ms,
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
  skipped: ['minus', 'c-yellow', 'Skipped'],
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
