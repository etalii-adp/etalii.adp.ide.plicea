/* What a page knows of the Python tests at a level of the hierarchy: which solutions or projects hold them (the owners
   whose services find and run them), the tests each project with tests holds as its files say them, and what each came to
   the last time it ran, gathered from every owner at or below the level, as a test explorer aggregates the tests of a
   solution, a folder of it, or one project.

   A solution or a project is its own owner. A folder (a group or an area) owns nothing itself: its owners are the
   solutions below it, whose members hold their projects, or where it holds none, the projects below it. What was found is
   kept per level for the page; what ran is kept per owner by library-python's runner, so a run started from the solution's
   designer shows here too. A test that is run for several values is listed as its cases
   once those ran, and one no file says, as one a plugin makes, once it ran.

   Where the owners' services cannot read folders (the online version), the tests are found in the Python files the
   hierarchy holds beside each pyproject.toml, as items of the kind Python file, so that they are listed there as well. */
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import {
  isTestFile,
  partsOfName,
  projectNameOf,
  projectPathOf,
  readPyproject,
  testOfCase,
  testsInSource,
  type Discovered,
  type FoundTest,
  type Outcome,
  type TestProject,
  type TestResult,
} from '../../../../libraries/library-python/0.0.1/public';
import {
  isUnder,
  pythonFilesOf,
  pythonOf,
  stateOf,
  textOf,
  watchRuns,
  workspaceProjects,
} from '../../../../libraries/library-python/0.0.1/client/public';
import { kind as solution } from '../../../code-python-solution/0.0.1/public';
import { kind as project } from '../../../code-python-project/0.0.1/public';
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
/** A project with tests, with the owner that found it. */
export interface FoundProject extends TestProject {
  readonly owner: Owner;
}
/** What was found at a level. */
export interface Found {
  readonly finding: boolean;
  readonly projects: readonly FoundProject[];
  readonly refused?: string | undefined;
}
/** What a test came to: what its last result came to, and that result. */
export interface Came {
  readonly outcome: Outcome | 'running' | 'not run';
  readonly result?: TestResult | undefined;
}

/** The owners of a level: itself where it is a solution or a project, else the solutions below it, or the projects. */
export function ownersOf(host: ToolHost, level: Item): Owner[] {
  const own = TYPES[level.kind];
  if (own) {
    return [{ item: level, type: own }];
  }
  const under = host.hierarchy.everyItem().filter(one => isUnder(one, level));
  const solutions = under.filter(one => one.kind === solution.name);
  const chosen = solutions.length ? solutions : under.filter(one => one.kind === project.name);
  return chosen.map(item => ({ item, type: present(TYPES[item.kind], 'TYPES[item.kind]') }));
}

const found = new Map<string, Found>();
const told = new Set<() => void>();
const tell = (): void => {
  for (const one of told) {
    one();
  }
};

/* the tests of a project the hierarchy holds, in the Python files of its folder; null where it holds none, undefined while
   a file is on its way */
function heldTests(host: ToolHost, owner: Owner, item: Item): FoundProject | null | undefined {
  const text = textOf(host, item);
  if (text === undefined) {
    return undefined;
  }
  /* a Python file is a document of the code tool, which holds no form of it: its text is read as a file of the project,
     by its address from the project's folder */
  const tests: FoundTest[] = [];
  for (const [address, source] of pythonFilesOf(host, item)) {
    if (!isTestFile(address.slice(address.lastIndexOf('/') + 1))) {
      continue;
    }
    const read = host.hierarchy.file(item, address);
    if (read === undefined) {
      return undefined;
    }
    const file = host.hierarchy.addressOf(owner.item, source);
    tests.push(
      ...testsInSource(read.notText ? '' : read.text).map(one => ({ ...one, file, fullName: `${file}::${one.name}` })),
    );
  }
  const path = host.hierarchy.addressOf(owner.item, item);
  return tests.length ? { path, name: projectNameOf(readPyproject(text), path || item.name), tests, owner } : null;
}
/** The tests the hierarchy holds at a level, read by the page; undefined while a file is on its way. */
export function testsHeld(host: ToolHost, level: Item): FoundProject[] | undefined {
  const projects: FoundProject[] = [];
  for (const owner of ownersOf(host, level)) {
    const text = textOf(host, owner.item);
    if (text === undefined) {
      return undefined;
    }
    const members = workspaceProjects(host, owner.item, readPyproject(text), project.name);
    for (const item of [
      owner.item,
      ...(owner.item.kind === solution.name ? members : []).flatMap(one => one.item ?? []),
    ]) {
      const one = heldTests(host, owner, item);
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
  /* where the services read no folders, the hierarchy's Python files are read instead, once they are here */
  const held = refused && !projects.length ? await heldOnceRead(host, level) : undefined;
  const now: Found = held
    ? { finding: false, projects: held }
    : { finding: false, projects, refused: projects.length ? undefined : refused };
  found.set(level.id, now);
  tell();
  return now;
}
const HELD_LOOK_MS = 250;
const HELD_WAIT_MS = 5000;
/* calls back when what it looks at is there, or a few seconds passed: the items are found by a search that is answered
   later, and the files are read when first asked for, so it looks again whenever a document arrives and every little
   while */
function once<T>(host: ToolHost, look: () => T, there: (now: T) => boolean): Promise<T> {
  const now = look();
  if (there(now)) {
    return Promise.resolve(now);
  }
  return new Promise(resolve => {
    const started = Date.now();
    const again = (): void => {
      const read = look();
      if (!there(read) && Date.now() - started < HELD_WAIT_MS) {
        return;
      }
      clearInterval(timer);
      stop();
      resolve(read);
    };
    const timer = setInterval(again, HELD_LOOK_MS);
    const stop = host.hierarchy.onArrive(again);
  });
}
/* the tests the hierarchy holds at a level, once its items and files arrived */
const heldOnceRead = (host: ToolHost, level: Item): Promise<FoundProject[] | undefined> =>
  once(
    host,
    () => testsHeld(host, level),
    now => !!now?.some(one => one.tests.length),
  );
/* the owners of a level, once the items below a folder arrived */
const ownersOnceHere = (host: ToolHost, level: Item): Promise<Owner[]> =>
  once(
    host,
    () => ownersOf(host, level),
    now => now.length > 0,
  );

/** Calls back whenever what was found or what ran changes; answers how to stop. */
export function watchTests(changed: () => void): () => void {
  told.add(changed);
  const runs = watchRuns(changed);
  return () => {
    told.delete(changed);
    runs();
  };
}

/* the folder of a project from its owner's, which the names of its tests start with */
const folderOf = (one: FoundProject): string => {
  const folder = projectPathOf(one.path);
  return folder && `${folder}/`;
};
/** The projects with tests at a level: those found in the files, with the cases of each test in its place once they
    ran, and in each the tests no file says, as those a plugin makes, once they ran. */
export function projectsAt(host: ToolHost, level: Item): FoundProject[] {
  const projects = [...(foundAt(level)?.projects ?? [])];
  for (const owner of ownersOf(host, level)) {
    const ran = stateOf(owner.item).tested?.results ?? [];
    const known = new Set(projects.flatMap(one => one.tests.map(test => test.fullName)));
    const cases = new Map<string, TestResult[]>();
    for (const result of ran.filter(one => !known.has(one.name))) {
      const base = testOfCase(result.name);
      cases.set(base, [...(cases.get(base) ?? []), result]);
    }
    for (const [at, one] of projects.entries()) {
      if (one.owner.item.id !== owner.item.id) {
        continue;
      }
      projects[at] = {
        ...one,
        tests: one.tests.flatMap(test => {
          const own = cases.get(test.fullName);
          cases.delete(test.fullName);
          return own?.map(result => caseOf(result, test)) ?? [test];
        }),
      };
    }
    for (const results of cases.values()) {
      for (const result of results) {
        /* the project whose folder is the nearest above the file of the test */
        const [nearest] = projects
          .filter(one => one.owner.item.id === owner.item.id && result.name.startsWith(folderOf(one)))
          .sort((a, b) => folderOf(b).length - folderOf(a).length);
        const at = nearest ? projects.indexOf(nearest) : -1;
        if (nearest) {
          projects[at] = { ...nearest, tests: [...nearest.tests, caseOf(result)] };
        } else {
          projects.push({ path: '', name: owner.item.name, tests: [caseOf(result)], owner });
        }
      }
    }
  }
  return projects;
}
/* a result as a test of the tree: a case of a test the file says, or one no file says */
const caseOf = (result: TestResult, of?: FoundTest): FoundTest => {
  const { file, test } = partsOfName(result.name);
  return { name: test, fullName: result.name, file, line: of?.line ?? 1 };
};

/** The results of the last runs of a level's owners, by the full name of the test they are of. */
export function resultsAt(host: ToolHost, level: Item): ReadonlyMap<string, Came> {
  const came = new Map<string, Came>();
  for (const owner of ownersOf(host, level)) {
    for (const result of stateOf(owner.item).tested?.results ?? []) {
      came.set(result.name, { outcome: result.outcome, result });
    }
  }
  for (const one of projectsAt(host, level)) {
    const { doing, testing } = stateOf(one.owner.item);
    for (const { fullName } of one.tests) {
      const was = came.get(fullName);
      if (doing === 'test' && (!testing?.length || testing.includes(fullName))) {
        came.set(fullName, { outcome: 'running', result: was?.result });
      } else if (!was) {
        came.set(fullName, { outcome: 'not run' });
      }
    }
  }
  return came;
}
/** How long the last runs of a level's owners took, in milliseconds. */
export const tookAt = (host: ToolHost, level: Item): number =>
  ownersOf(host, level).reduce((sum, owner) => sum + (stateOf(owner.item).tested?.ms ?? 0), 0);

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
  const projects = projectsAt(host, level);
  /* an owner that holds no project with tests is left alone, once the tests were looked for */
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
      await pythonOf(host, owner.item, owner.type).test(mine);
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

/** Opens the file a test is written in. */
export function openTest(host: ToolHost, found: FoundProject, test: FoundTest): void {
  const file = test.file ? host.hierarchy.byPath(found.owner.item, test.file) : undefined;
  if (file) {
    host.shell.openDoc(file, 'text');
  }
}
