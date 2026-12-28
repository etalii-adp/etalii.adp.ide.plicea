/* What a page knows of the xUnit tests at a level of the hierarchy: which solutions or projects hold them (the owners
   whose services find and run them), the tests each project of tests holds as its source says them, and what each came
   to the last time it ran, gathered from every owner at or below the level, as a test explorer aggregates the tests of
   a solution, a folder of it, or one project.

   A solution or a project is its own owner. A folder (a group or an area) owns nothing itself: its owners are the
   projects below it, or where it holds none, the solutions below it. What was found is kept per level for the page; what
   ran is kept per owner by library-dotnet's runner, so a run started from the solution's designer shows here too.

   Where the owners' services cannot read folders (the online version), the tests are found in the C# files the
   hierarchy holds beside each project file, as items of the kind C# file, so that they are listed there as well. */
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import {
  isTestProject,
  projectNameOf,
  readCsproj,
  readSlnx,
  testNameOf,
  testsInSource,
  type Discovered,
  type FoundTest,
  type Outcome,
  type TestProject,
  type TestResult,
} from '../../../../libraries/library-dotnet/0.0.1/public';
import {
  defaultBuildType,
  dotnetOf,
  stateOf,
  watchRuns,
} from '../../../../libraries/library-dotnet/0.0.1/client/public';
import { kind as solution } from '../../../code-net-solution/0.0.1/public';
import { kind as project } from '../../../code-net-project/0.0.1/public';
import { present } from '../../../../../core/platform/present';

/* the type the service of each kind is called by */
const TYPES: Readonly<Record<string, string>> = {
  [solution.name]: `adp/${solution.called}`,
  [project.name]: `adp/${project.called}`,
};

/** A solution or a project whose service finds and runs tests. */
export interface Owner {
  readonly item: Item;
  readonly type: string;
}
/** A project of tests, with the owner that found it. */
export interface FoundProject extends TestProject {
  readonly owner: Owner;
}
/** What was found at a level. */
export interface Found {
  readonly finding: boolean;
  readonly projects: readonly FoundProject[];
  readonly refused?: string | undefined;
}
/** What a test came to: the worst of its cases, how long they took together, and each case's result. */
export interface Came {
  readonly outcome: Outcome | 'running' | 'not run';
  readonly ms: number;
  readonly results: readonly TestResult[];
}

const isUnder = (one: Item, level: Item): boolean => {
  for (let at = one.parent; at; at = at.parent) {
    if (at.id === level.id) {
      return true;
    }
  }
  return false;
};

/** The owners of a level: itself where it is a solution or a project, else the projects below it, or the solutions. */
export function ownersOf(host: ToolHost, level: Item): Owner[] {
  const own = TYPES[level.kind];
  if (own) {
    return [{ item: level, type: own }];
  }
  const under = host.hierarchy.everyItem().filter(one => isUnder(one, level));
  const projects = under.filter(one => one.kind === project.name);
  const chosen = projects.length ? projects : under.filter(one => one.kind === solution.name);
  return chosen.map(item => ({ item, type: present(TYPES[item.kind], 'TYPES[item.kind]') }));
}

const found = new Map<string, Found>();
const told = new Set<() => void>();
const tell = (): void => {
  for (const one of told) {
    one();
  }
};

/* the kind of a C# file of the hierarchy */
const CSHARP = 'csharp';
/* a document of the hierarchy as its text: a project, a solution or a C# file is read as text; undefined while it is on
   its way */
const textOf = (host: ToolHost, item: Item): string | undefined => {
  const doc = host.hierarchy.doc<unknown>(item);
  return typeof doc === 'string' ? doc : undefined;
};
/* the tests of a project file the hierarchy holds, in the C# files at or below its folder; null where it is no project
   of tests, undefined while a file is on its way */
function heldTests(host: ToolHost, owner: Owner, file: Item): FoundProject | null | undefined {
  const text = textOf(host, file);
  if (text === undefined) {
    return undefined;
  }
  if (!isTestProject(readCsproj(text))) {
    return null;
  }
  /* a project is the folder of its project file, and holds its C# files */
  const folder = file.children ? file : file.parent;
  const sources = folder ? host.hierarchy.everyItem().filter(one => one.kind === CSHARP && isUnder(one, folder)) : [];
  const tests: FoundTest[] = [];
  for (const source of sources) {
    /* a C# file is a document of the code tool, which holds no form of it: its text is read as a file of the level
       that holds the project, by its address from the project's folder */
    const read = host.hierarchy.file(present(folder, 'folder'), host.hierarchy.addressOf(file, source));
    if (read === undefined) {
      return undefined;
    }
    const code = read.notText ? '' : read.text;
    tests.push(...testsInSource(code).map(one => ({ ...one, file: host.hierarchy.addressOf(owner.item, source) })));
  }
  return {
    path: host.hierarchy.addressOf(owner.item, file),
    name: projectNameOf(host.hierarchy.addressOf(owner.item, file)),
    tests,
    owner,
  };
}
/** The tests the hierarchy holds at a level, read by the page; undefined while a file is on its way. */
export function testsHeld(host: ToolHost, level: Item): FoundProject[] | undefined {
  const projects: FoundProject[] = [];
  for (const owner of ownersOf(host, level)) {
    const files =
      owner.item.kind === project.name
        ? [owner.item]
        : (() => {
            const text = textOf(host, owner.item);
            if (text === undefined) {
              return undefined;
            }
            return readSlnx(text).projects.flatMap(one => host.hierarchy.byPath(owner.item, one.path) ?? []);
          })();
    if (!files) {
      return undefined;
    }
    for (const file of files) {
      const one = heldTests(host, owner, file);
      if (one === undefined) {
        return undefined;
      }
      if (one) {
        projects.push(one);
      }
    }
  }
  return projects;
}

/** What was found at a level; nothing until it was looked for. */
export const foundAt = (level: Item): Found | undefined => found.get(level.id);

/** Looks for the tests at a level, by asking each owner's service. */
export async function discover(host: ToolHost, level: Item): Promise<Found> {
  found.set(level.id, { finding: true, projects: found.get(level.id)?.projects ?? [] });
  tell();
  const projects: FoundProject[] = [];
  let refused: string | undefined;
  for (const owner of await ownersOnceHere(host, level)) {
    try {
      const answer = await host.service.call<Discovered>(owner.item, 'discover');
      projects.push(...answer.projects.map(one => ({ ...one, owner })));
    } catch (error) {
      refused = error instanceof Error ? error.message : String(error);
    }
  }
  /* where the services read no folders, the hierarchy's C# files are read instead, once they are here */
  const held = refused && !projects.length ? await heldOnceRead(host, level) : undefined;
  const now: Found = held
    ? { finding: false, projects: held }
    : { finding: false, projects, refused: projects.length ? undefined : refused };
  found.set(level.id, now);
  tell();
  return now;
}
/* the tests the hierarchy holds at a level, waiting for its items and files to arrive, for a few seconds at most: the
   items are found by a search that is answered later, and the files are read when first asked for, so it looks again
   whenever a document arrives and every little while */
async function heldOnceRead(host: ToolHost, level: Item): Promise<FoundProject[] | undefined> {
  const now = testsHeld(host, level);
  if (now?.some(one => one.tests.length)) {
    return now;
  }
  return new Promise(resolve => {
    const started = Date.now();
    const look = (): void => {
      const read = testsHeld(host, level);
      const done = Date.now() - started >= HELD_WAIT_MS;
      if (!done && !read?.some(one => one.tests.length)) {
        return;
      }
      clearInterval(timer);
      stop();
      resolve(read);
    };
    const timer = setInterval(look, HELD_LOOK_MS);
    const stop = host.hierarchy.onArrive(look);
  });
}
/* the owners of a level, waiting a few seconds at most for the items below a folder to arrive: they are found by a
   search that is answered later, and a folder no one opened yet has none of them at first */
async function ownersOnceHere(host: ToolHost, level: Item): Promise<Owner[]> {
  const now = ownersOf(host, level);
  if (now.length) {
    return now;
  }
  return new Promise(resolve => {
    const started = Date.now();
    const look = (): void => {
      const owners = ownersOf(host, level);
      if (!owners.length && Date.now() - started < HELD_WAIT_MS) {
        return;
      }
      clearInterval(timer);
      stop();
      resolve(owners);
    };
    const timer = setInterval(look, HELD_LOOK_MS);
    const stop = host.hierarchy.onArrive(look);
  });
}
const HELD_LOOK_MS = 250;
const HELD_WAIT_MS = 5000;

/** Calls back whenever what was found or what ran changes; answers how to stop. */
export function watchTests(changed: () => void): () => void {
  told.add(changed);
  const runs = watchRuns(changed);
  return () => {
    told.delete(changed);
    runs();
  };
}

/** The results of the last runs of a level's owners, by the full name of the test they are of. */
export function resultsAt(host: ToolHost, level: Item): ReadonlyMap<string, Came> {
  const by = new Map<string, TestResult[]>();
  const running = new Set<string>();
  let runsAll = false;
  for (const owner of ownersOf(host, level)) {
    const state = stateOf(owner.item);
    for (const result of state.tested?.results ?? []) {
      const name = testNameOf(result);
      (by.get(name) ?? present(by.set(name, []).get(name), 'by.set(name, []).get(name)')).push(result);
    }
    if (state.doing === 'test') {
      if (state.testing?.length) {
        state.testing.forEach(name => running.add(name));
      } else {
        runsAll = true;
      }
    }
  }
  const came = new Map<string, Came>();
  for (const [name, results] of by) {
    came.set(name, {
      outcome: results.some(one => one.outcome === 'failed')
        ? 'failed'
        : results.every(one => one.outcome === 'skipped')
          ? 'skipped'
          : 'passed',
      ms: results.reduce((sum, one) => sum + one.ms, 0),
      results,
    });
  }
  for (const project of foundAt(level)?.projects ?? []) {
    for (const test of project.tests) {
      const was = came.get(test.fullName);
      if (runsAll || running.has(test.fullName)) {
        came.set(test.fullName, { outcome: 'running', ms: 0, results: was?.results ?? [] });
      } else if (!was) {
        came.set(test.fullName, { outcome: 'not run', ms: 0, results: [] });
      }
    }
  }
  return came;
}

/** Whether a level's owners run tests now. */
export const testingAt = (host: ToolHost, level: Item): boolean =>
  ownersOf(host, level).some(owner => stateOf(owner.item).doing !== null);

/** Runs tests at a level: every test, those that failed last time, or those named; each owner runs the ones it holds. */
export async function runTests(
  host: ToolHost,
  level: Item,
  which: 'all' | 'failed' | readonly string[] = 'all',
): Promise<void> {
  const results = resultsAt(host, level);
  const failed = [...results].filter(([, came]) => came.outcome === 'failed').map(([name]) => name);
  const named = which === 'all' ? null : which === 'failed' ? failed : which;
  if (named && !named.length) {
    return;
  }
  const seen = foundAt(level);
  const projects = seen?.projects ?? [];
  /* an owner that holds no project of tests is left alone, once the tests were looked for */
  const owners = ownersOf(host, level).filter(
    owner => !seen || projects.some(one => one.owner.item.id === owner.item.id),
  );
  await Promise.all(
    owners.map(async owner => {
      const holds = new Set(
        projects
          .filter(one => one.owner.item.id === owner.item.id)
          .flatMap(one => one.tests.map(test => test.fullName)),
      );
      const mine = named ? named.filter(name => holds.has(name)) : [];
      if (named && !mine.length) {
        return;
      }
      await dotnetOf(host, owner.item, owner.type).test(defaultBuildType(host), mine);
    }),
  );
}

/** Run Tests of the context menu: the Tests view is opened, the tests found where they were not yet, and all run. */
export async function runAll(host: ToolHost, level: Item): Promise<void> {
  host.shell.openDoc(level, 'tests');
  if (!foundAt(level)) {
    await discover(host, level);
  }
  await runTests(host, level, 'all');
  const came = [...resultsAt(host, level).values()];
  const failed = came.filter(one => one.outcome === 'failed').length;
  const passed = came.filter(one => one.outcome === 'passed').length;
  /* those that failed are in the Problems, each at the test it is */
  if (!failed) {
    host.shell.toast(`All ${passed} tests passed.`);
  }
}

/** Opens the C# file a test is written in. */
export function openTest(host: ToolHost, project: FoundProject, test: FoundTest): void {
  const file = host.hierarchy.byPath(project.owner.item, test.file);
  if (file) {
    host.shell.openDoc(file, 'text');
  }
}
