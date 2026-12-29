/* The Tests view of a solution, a project or a folder: the tests at or below it as a tree of projects, files (or the
   classes of .NET) and tests, each with what it came to the last time it ran (passed, failed, skipped, not run, running),
   the counts of them and how long they took over the tree, and the test that is chosen with its message and what it wrote
   below, as the test runners of JetBrains' IDEs and the Test Explorer of Visual Studio show them. Run All, Run Failed and
   Run Chosen run tests through the owners' services (levels.ts); a double click on a test opens the file it is written
   in.

   Tests are found the first time the view shows, and again with Refresh: from the files of every project, so that a test
   shows before it ran. What is drawn is worked out here (useTests); opened.tsx draws it. */
import { useEffect, useState } from 'preact/hooks';
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { present } from '../../../../../core/platform/present';
import type { Case, FoundProject, Test, TestLanguage } from './language';
import type { Came, TestLevels } from './levels';

/** A row of the tree: a project, what its tests are grouped by, or a test. */
interface Row {
  readonly key: string;
  readonly label: string;
  /* what is said of it beside its label, dimmed: the folder of a file, the namespace of a class, why a test is left out */
  readonly dim: string;
}
export interface TestOnly<One extends Test, Result extends Case> extends Row {
  readonly kind: 'test';
  readonly came: Came<Result>;
  readonly test: One;
  readonly project: FoundProject<One>;
  /* the rows it is under */
  readonly under: readonly string[];
}
interface Above extends Row {
  readonly kind: 'project' | 'group';
  readonly came: Pick<Came<Case>, 'outcome'>;
}
export type TestRow<One extends Test, Result extends Case> = Above | TestOnly<One, Result>;

type Outcomes = Came<Case>['outcome'];
export type Counts = Readonly<Record<Outcomes, number>>;

/** What the template draws. */
export interface TestsView<One extends Test, Result extends Case> {
  readonly finding: boolean;
  readonly refused: string | undefined;
  readonly rows: ReadonlyArray<TestRow<One, Result>>;
  readonly counts: Counts;
  readonly total: number;
  readonly ms: number;
  readonly testing: boolean;
  readonly onlyFailed: boolean;
  toggleFailed: () => void;
  readonly picked: string;
  pick: (key: string) => void;
  readonly chosen: TestOnly<One, Result> | undefined;
  open: (row: TestRow<One, Result>) => void;
  refresh: () => void;
  runAll: () => void;
  runFailed: () => void;
  runChosen: () => void;
  readonly canRunChosen: boolean;
}

/* the worst of what several came to: a failure over all, then running, then not run, then passed, then skipped */
const ORDER: readonly Outcomes[] = ['failed', 'running', 'not run', 'passed', 'skipped'];
const worst = (all: readonly Outcomes[]): Outcomes => ORDER.find(one => all.includes(one)) ?? 'not run';

/* the file a test is listed under, and the folder it is in */
const fileOf = ({ file }: Test): { label: string; dim: string } => {
  const at = file.lastIndexOf('/');
  return { label: file.slice(at + 1), dim: file.slice(0, Math.max(at, 0)) };
};

/** The rows of the tree, and how many of its tests came to what. */
export function rowsOf<One extends Test, Result extends Case>(
  language: TestLanguage<One, Result>,
  projects: ReadonlyArray<FoundProject<One>>,
  came: ReadonlyMap<string, Came<Result>>,
  onlyFailed: boolean,
): { readonly rows: ReadonlyArray<TestRow<One, Result>>; readonly counts: Counts } {
  const rows: Array<TestRow<One, Result>> = [];
  const counts = { passed: 0, failed: 0, skipped: 0, 'not run': 0, running: 0 };
  for (const project of [...projects].sort((a, b) => a.name.localeCompare(b.name))) {
    const projectKey = `${project.owner.item.id}:${project.path}`;
    const groups = new Map<string, { label: string; dim: string; tests: One[] }>();
    for (const test of project.tests) {
      const { label, dim } = language.groupOf?.(project, test) ?? fileOf(test);
      const key = `${projectKey}:${dim}/${label}`;
      const group = groups.get(key) ?? { label, dim, tests: [] };
      group.tests.push(test);
      groups.set(key, group);
    }
    const below: Array<TestRow<One, Result>> = [];
    const outcomes: Outcomes[] = [];
    for (const [key, { label, dim, tests }] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
      const all = tests.map((test): TestOnly<One, Result> => ({
        kind: 'test',
        key: `${key}:${test.fullName}`,
        label: language.labelOf(test),
        dim: test.skip ?? '',
        came: came.get(test.fullName) ?? { outcome: 'not run', ms: 0, results: [] },
        test,
        project,
        under: [projectKey, key],
      }));
      for (const row of all) {
        counts[row.came.outcome]++;
        outcomes.push(row.came.outcome);
      }
      const shown = all.filter(row => !onlyFailed || row.came.outcome === 'failed');
      if (shown.length || !onlyFailed) {
        below.push({ kind: 'group', key, label, dim, came: { outcome: worst(all.map(one => one.came.outcome)) } });
        below.push(...shown);
      }
    }
    if (below.length || !onlyFailed) {
      const outcome = worst(outcomes);
      rows.push({ kind: 'project', key: projectKey, label: project.name, dim: '', came: { outcome } }, ...below);
    }
  }
  return { rows, counts };
}

/** Works out the tree and what the buttons do. */
export function useTests<One extends Test, Result extends Case>(
  language: TestLanguage<One, Result>,
  tests: TestLevels<One, Result>,
  { item, host }: { item: Item; host: ToolHost },
): TestsView<One, Result> {
  const [, tick] = useState(0);
  const [picked, pick] = useState('');
  const [onlyFailed, setOnlyFailed] = useState(false);
  useEffect(
    () =>
      tests.watchTests(() => {
        tick(n => n + 1);
      }),
    [tests],
  );
  useEffect(() => {
    if (!tests.foundAt(item)) {
      void tests.discover(host, item);
    }
  }, [item.id, host, tests]);
  const found = tests.foundAt(item);
  const { rows, counts } = rowsOf(language, tests.projectsAt(host, item), tests.resultsAt(host, item), onlyFailed);
  const only = rows.filter((row): row is TestOnly<One, Result> => row.kind === 'test');
  const testing = tests.testingAt(host, item);
  return {
    finding: found?.finding ?? true,
    refused: found?.refused,
    rows,
    counts,
    total: Object.values(counts).reduce((sum, one) => sum + one, 0),
    ms: tests.tookAt(host, item),
    testing,
    onlyFailed,
    toggleFailed: () => {
      setOnlyFailed(was => !was);
    },
    picked,
    pick,
    chosen: only.find(row => row.key === picked),
    open: row => {
      if (row.kind === 'test') {
        tests.openTest(host, row.project, row.test);
      }
    },
    refresh: () => void tests.discover(host, item),
    runAll: () => void tests.runTests(host, item, 'all'),
    runFailed: () => void tests.runTests(host, item, 'failed'),
    /* the tests a chosen row stands for: a test itself, or every test under it */
    runChosen: () => {
      const names = only.filter(row => row.key === picked || row.under.includes(picked)).map(row => row.test.fullName);
      if (names.length) {
        void tests.runTests(host, item, names);
      }
    },
    canRunChosen: !!picked && !testing,
  };
}

/** How long something took, as a test explorer says it. */
export const tookOf = (ms: number): string =>
  ms >= 1000 ? `${(ms / 1000).toFixed(ms >= 10_000 ? 0 : 1)} s` : `${Math.round(ms)} ms`;

/* the mark of what a test came to: its icon, the class of its colour, and what it says */
const MARKS: Readonly<Record<string, readonly [icon: string, cls: string, said: string]>> = {
  passed: ['check', 'c-green', 'Passed'],
  failed: ['x', 'c-red', 'Failed'],
  skipped: ['minus', 'c-yellow', 'Skipped'],
  'not run': ['clock', 'c-muted', 'Not run'],
  running: ['reload', 'c-blue', 'Running'],
};
/** The mark of what a test came to. */
export const markOf = (came: string): readonly [icon: string, cls: string, said: string] =>
  MARKS[came] ?? present(MARKS['not run'], "MARKS['not run']");
