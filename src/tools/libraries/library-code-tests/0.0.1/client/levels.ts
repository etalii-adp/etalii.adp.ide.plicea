/* What a page knows of the tests at a level of the hierarchy: which solutions or projects hold them (the owners whose
   services find and run them), the tests each project holds as its files say them, and what each came to the last time it
   ran, gathered from every owner at or below the level, as a test explorer aggregates the tests of a solution, a folder of
   it, or one project.

   What was found is kept per level for the page; what ran is kept per owner by the runs of its language, so a run started
   from the solution's designer shows here too. */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { Outcome } from '../../../library-code-runs/0.0.1/public';
import type { Case, FoundProject, Owner, Test, TestLanguage } from './language';
import { onceThere } from './levels/once-there';
import { isUnder } from './under';

/** What was found at a level. */
export interface Found<One extends Test> {
  readonly finding: boolean;
  readonly projects: ReadonlyArray<FoundProject<One>>;
  readonly refused?: string | undefined;
}
/** What a test came to: the worst of its cases, how long they took together, and each case's result. */
export interface Came<One extends Case> {
  readonly outcome: Outcome | 'running' | 'not run';
  readonly ms: number;
  readonly results: readonly One[];
}

/** The tests at every level, for one language. */
export interface TestLevels<One extends Test, Result extends Case> {
  /** The owners of a level: itself where its service finds tests, else those below it. */
  readonly ownersOf: (host: ToolHost, level: Item) => Owner[];
  /** What was found at a level; nothing until it was looked for. */
  readonly foundAt: (level: Item) => Found<One> | undefined;
  /** Looks for the tests at a level, by asking each owner's service. */
  readonly discover: (host: ToolHost, level: Item) => Promise<Found<One>>;
  /** Calls back whenever what was found or what ran changes; answers how to stop. */
  readonly watchTests: (changed: () => void) => () => void;
  /** The projects with tests at a level: those found in the files, with what a run told of them that no file says. */
  readonly projectsAt: (host: ToolHost, level: Item) => ReadonlyArray<FoundProject<One>>;
  /** The results of the last runs of a level's owners, by the full name of the test they are of. */
  readonly resultsAt: (host: ToolHost, level: Item) => ReadonlyMap<string, Came<Result>>;
  /** How long the last runs of a level's owners took, in milliseconds. */
  readonly tookAt: (host: ToolHost, level: Item) => number;
  /** Whether a level's owners do something now. */
  readonly testingAt: (host: ToolHost, level: Item) => boolean;
  /** Runs tests at a level: every test, those that failed last time, or those named; each owner runs the ones it holds. */
  readonly runTests: (host: ToolHost, level: Item, which?: 'all' | 'failed' | readonly string[]) => Promise<void>;
  /** Run Tests of the context menu: the Tests view is opened, the tests found where they were not yet, and all run. */
  readonly runAll: (host: ToolHost, level: Item) => Promise<void>;
  /** Opens the file a test is written in. */
  readonly openTest: (host: ToolHost, project: FoundProject<One>, test: One) => void;
}

/* what several cases of a test came to together */
const together = (results: readonly Case[]): Outcome =>
  results.some(one => one.outcome === 'failed')
    ? 'failed'
    : results.every(one => one.outcome === 'skipped')
      ? 'skipped'
      : 'passed';
const tookOf = (results: readonly Case[]): number => results.reduce((sum, one) => sum + (one.ms ?? 0), 0);
const isOf = (owner: Owner, project: { readonly owner: Owner }): boolean => project.owner.item.id === owner.item.id;

/** Makes the record of the tests of a language. */
export function testLevels<One extends Test, Result extends Case>(
  language: TestLanguage<One, Result>,
): TestLevels<One, Result> {
  const found = new Map<string, Found<One>>();
  const told = new Set<() => void>();
  const tell = (level: Item, now: Found<One>): Found<One> => {
    found.set(level.id, now);
    for (const one of told) {
      one();
    }
    return now;
  };
  const foundAt = (level: Item): Found<One> | undefined => found.get(level.id);
  const ranOf = (owner: Owner): readonly Result[] =>
    (language.stateOf(owner.item).tested?.results ?? []) as readonly Result[];

  const ownersOf = (host: ToolHost, level: Item): Owner[] => {
    const own = language.owners.find(one => one.kind === level.kind);
    if (own) {
      return [{ item: level, type: own.type }];
    }
    const under = host.hierarchy.everyItem().filter(one => isUnder(one, level));
    for (const { kind, type } of language.owners) {
      const items = under.filter(one => one.kind === kind);
      if (items.length) {
        return items.map(item => ({ item, type }));
      }
    }
    return [];
  };

  /* the tests the hierarchy holds at a level, read by the page; undefined while a file is on its way */
  const heldAt = (host: ToolHost, level: Item): Array<FoundProject<One>> | undefined => {
    const projects: Array<FoundProject<One>> = [];
    for (const owner of ownersOf(host, level)) {
      const held = language.held(host, owner);
      if (!held) {
        return undefined;
      }
      projects.push(...held.map(one => ({ ...one, owner })));
    }
    return projects;
  };

  const discover = async (host: ToolHost, level: Item): Promise<Found<One>> => {
    tell(level, { finding: true, projects: foundAt(level)?.projects ?? [] });
    const projects: Array<FoundProject<One>> = [];
    let refused: string | undefined;
    /* the items below a folder no one opened yet are found by a search that is answered later */
    const owners = await onceThere(
      host,
      () => ownersOf(host, level),
      now => now.length > 0,
    );
    for (const owner of owners) {
      try {
        projects.push(...(await language.discover(host, owner)).map(one => ({ ...one, owner })));
      } catch (error) {
        refused = error instanceof Error ? error.message : String(error);
      }
    }
    if (!refused || projects.length) {
      return tell(level, { finding: false, projects });
    }
    /* where the services read no folders, the files of the hierarchy are read instead, once they are here */
    const held = await onceThere(
      host,
      () => heldAt(host, level),
      now => !!now?.some(one => one.tests.length),
    );
    return tell(level, held ? { finding: false, projects: held } : { finding: false, projects, refused });
  };

  const projectsAt = (host: ToolHost, level: Item): ReadonlyArray<FoundProject<One>> =>
    ownersOf(host, level).reduce<ReadonlyArray<FoundProject<One>>>(
      (projects, owner) => language.ran?.(projects, owner, ranOf(owner)) ?? projects,
      foundAt(level)?.projects ?? [],
    );

  const resultsAt = (host: ToolHost, level: Item): ReadonlyMap<string, Came<Result>> => {
    const came = new Map<string, Came<Result>>();
    for (const owner of ownersOf(host, level)) {
      const by = new Map<string, Result[]>();
      for (const result of ranOf(owner)) {
        const name = language.testOf?.(result) ?? result.name;
        by.set(name, [...(by.get(name) ?? []), result]);
      }
      for (const [name, results] of by) {
        came.set(name, { outcome: together(results), ms: tookOf(results), results });
      }
    }
    for (const project of projectsAt(host, level)) {
      const { doing, testing } = language.stateOf(project.owner.item);
      for (const { fullName } of project.tests) {
        const was = came.get(fullName);
        if (doing === 'test' && (!testing?.length || testing.includes(fullName))) {
          came.set(fullName, { outcome: 'running', ms: 0, results: was?.results ?? [] });
        } else if (!was) {
          came.set(fullName, { outcome: 'not run', ms: 0, results: [] });
        }
      }
    }
    return came;
  };

  const runTests = async (
    host: ToolHost,
    level: Item,
    which: 'all' | 'failed' | readonly string[] = 'all',
  ): Promise<void> => {
    const failed = (): string[] =>
      [...resultsAt(host, level)].filter(([, came]) => came.outcome === 'failed').map(([name]) => name);
    const named = which === 'all' ? null : which === 'failed' ? failed() : which;
    if (named && !named.length) {
      return;
    }
    const seen = foundAt(level);
    const projects = projectsAt(host, level);
    /* an owner that holds no project with tests is left alone, once the tests were looked for */
    const owners = ownersOf(host, level).filter(owner => !seen || projects.some(one => isOf(owner, one)));
    await Promise.all(
      owners.map(async owner => {
        const holds = new Set(
          projects.filter(one => isOf(owner, one)).flatMap(one => one.tests.map(test => test.fullName)),
        );
        const mine = named?.filter(name => holds.has(name)) ?? [];
        if (!named || mine.length) {
          await language.run(host, owner, mine);
        }
      }),
    );
  };

  return {
    ownersOf,
    foundAt,
    discover,
    watchTests: changed => {
      told.add(changed);
      const runs = language.watchRuns(changed);
      return () => {
        told.delete(changed);
        runs();
      };
    },
    projectsAt,
    resultsAt,
    tookAt: (host, level) =>
      ownersOf(host, level).reduce((sum, owner) => {
        const tested = language.stateOf(owner.item).tested as { readonly ms?: number } | null;
        return sum + (tested?.ms ?? tookOf(ranOf(owner)));
      }, 0),
    testingAt: (host, level) => ownersOf(host, level).some(owner => language.stateOf(owner.item).doing !== null),
    runTests,
    runAll: async (host, level) => {
      host.shell.openDoc(level, 'tests');
      if (!foundAt(level)) {
        await discover(host, level);
      }
      await runTests(host, level, 'all');
      const came = [...resultsAt(host, level).values()];
      /* those that failed are in the Problems, each at the test it is */
      if (!came.some(one => one.outcome === 'failed')) {
        host.shell.toast(`All ${came.filter(one => one.outcome === 'passed').length} tests passed.`);
      }
    },
    openTest: (host, project, test) => {
      const file = test.file ? host.hierarchy.byPath(project.owner.item, test.file) : undefined;
      if (file) {
        host.shell.openDoc(file, 'text');
      }
    },
  };
}
