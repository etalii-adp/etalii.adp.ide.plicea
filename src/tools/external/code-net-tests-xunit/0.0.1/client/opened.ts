/* The Tests view of a .NET solution, a .NET project or a folder: the xUnit tests at or below it as a tree of projects,
   classes and tests, each with what it came to the last time it ran (passed, failed, skipped, not run, running) and how
   long it took, the counts of them over the tree, and the test that is chosen with its message, stack trace and output
   below, as Rider's unit test sessions and Visual Studio's Test Explorer show them. Run All, Run Failed and Run Chosen
   run tests through the owners' services (tests.ts); a double click on a test opens the C# file it is written in.

   Tests are found the first time the view shows, and again with Refresh: from the source of every project of tests, so
   that a test shows before it was built. What is drawn is worked out here (useTests); opened.tsx draws it. */
import { h, type VNode } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { draw, type Item, type Tool, type ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { FoundTest } from '../../../../libraries/library-dotnet/0.0.1/public';
import {
  discover,
  foundAt,
  openTest,
  resultsAt,
  runTests,
  testingAt,
  watchTests,
  type Came,
  type FoundProject,
} from './tests';
import { present } from '../../../../../core/platform/present';

/** A row of the tree: a project, a class, or a test. */
export type TestRow =
  | { readonly kind: 'project'; readonly key: string; readonly label: string; readonly came: Came['outcome'] }
  | {
      readonly kind: 'class';
      readonly key: string;
      readonly label: string;
      readonly namespace: string;
      readonly came: Came['outcome'];
    }
  | {
      readonly kind: 'test';
      readonly key: string;
      readonly label: string;
      readonly came: Came;
      readonly test: FoundTest;
      readonly project: FoundProject;
    };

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
  readonly chosen: Extract<TestRow, { kind: 'test' }> | undefined;
  open: (row: Extract<TestRow, { kind: 'test' }>) => void;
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
  for (const project of [...(found?.projects ?? [])].sort((a, b) => a.name.localeCompare(b.name))) {
    const classes = new Map<string, FoundTest[]>();
    for (const test of project.tests) {
      const key = `${test.namespace}.${test.className}`;
      (classes.get(key) ?? present(classes.set(key, []).get(key), 'classes.set(key, []).get(key)')).push(test);
    }
    const projectRow = rows.length;
    const outcomes: Array<Came['outcome']> = [];
    for (const [key, tests] of [...classes].sort(([a], [b]) => a.localeCompare(b))) {
      const classRow = rows.length;
      const ofClass: Array<Came['outcome']> = [];
      for (const test of tests) {
        const one = came.get(test.fullName) ?? { outcome: 'not run' as const, ms: 0, results: [] };
        counts[one.outcome]++;
        ms += one.ms;
        ofClass.push(one.outcome);
        if (onlyFailed && one.outcome !== 'failed') {
          continue;
        }
        rows.push({
          kind: 'test',
          key: `${project.owner.item.id}:${project.path}:${test.fullName}`,
          label: test.method + (test.cases.length ? ` (${test.cases.length} cases)` : ''),
          came: one,
          test,
          project,
        });
      }
      outcomes.push(...ofClass);
      if (rows.length > classRow || !onlyFailed) {
        rows.splice(classRow, 0, {
          kind: 'class',
          key: `${project.owner.item.id}:${project.path}:${key}`,
          label: present(tests[0], 'tests[0]').className,
          namespace: present(tests[0], 'tests[0]').namespace,
          came: worst(ofClass),
        });
      }
    }
    if (rows.length > projectRow || !onlyFailed) {
      rows.splice(projectRow, 0, {
        kind: 'project',
        key: `${project.owner.item.id}:${project.path}`,
        label: project.name,
        came: worst(outcomes),
      });
    }
  }
  const chosen = rows.find(
    (row): row is Extract<TestRow, { kind: 'test' }> => row.kind === 'test' && row.key === picked,
  );
  /* the tests a chosen row stands for: a test itself, or every test of a class or a project */
  const namesOf = (key: string): string[] =>
    rows
      .filter(
        (row): row is Extract<TestRow, { kind: 'test' }> =>
          row.kind === 'test' && (row.key === key || row.key.startsWith(key + ':') || row.key.startsWith(key + '.')),
      )
      .map(row => row.test.fullName);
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
      openTest(host, row.project, row.test);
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

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith =
  ({ Tests }: { Tests: (props: { item: Item; host: ToolHost }) => VNode }): Tool =>
  (area, item, host) => {
    draw(area, h(Tests, { key: item.id, item, host }));
  };

/* the mark of what a test came to, and what it says */
export const MARKS: Record<string, readonly [icon: string, cls: string, said: string]> = {
  passed: ['check', 'c-green', 'Passed'],
  failed: ['x', 'c-red', 'Failed'],
  skipped: ['minus', 'c-yellow', 'Skipped'],
  'not run': ['clock', 'c-muted', 'Not run'],
  running: ['reload', 'c-blue', 'Running'],
};
