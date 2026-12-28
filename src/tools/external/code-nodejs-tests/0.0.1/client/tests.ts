/* What a page knows of the Node.js tests at a level of the hierarchy: which solutions or projects hold them (the owners
   whose services find and run them), the tests each package with tests holds as its files say them, and what each came
   to the last time it ran, gathered from every owner at or below the level, as a test explorer aggregates the tests of
   a solution, a folder of it, or one package.

   A solution or a project is its own owner. A folder (a group or an area) owns nothing itself: its owners are the
   solutions below it, whose workspaces hold their packages, or where it holds none, the projects below it. What was
   found is kept per level for the page; what ran is kept per owner by library-nodejs's runner, so a run started from the
   solution's designer shows here too.

   Where the owners' services cannot read folders (the online version), the tests are found in the TypeScript files the
   hierarchy holds beside each package.json, as items of the kind TypeScript file, so that they are listed there as
   well. */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import {
  isTestFile,
  packageNameOf,
  readPackageJson,
  testsInSource,
  workspacePathOf,
  workspaceTakes,
  type Discovered,
  type FoundTest,
  type Outcome,
  type TestPackage,
  type TestResult,
} from '../../../../libraries/library-nodejs/0.0.1/public';
import { nodeOf, stateOf, watchRuns } from '../../../../libraries/library-nodejs/0.0.1/client/public';
import { kind as solution } from '../../../code-nodejs-solution/0.0.1/public';
import { kind as project } from '../../../code-nodejs-project/0.0.1/public';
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
/** A package with tests, with the owner that found it. */
export interface FoundPackage extends TestPackage {
  readonly owner: Owner;
}
/** What was found at a level. */
export interface Found {
  readonly finding: boolean;
  readonly packages: readonly FoundPackage[];
  readonly refused?: string | undefined;
}
/** What a test came to: what its last result came to, how long it took, and that result. */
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

/* the kind of a TypeScript file of the hierarchy */
const TYPESCRIPT = 'typescript';
/* a document of the hierarchy as its text: a package.json is read as its text; undefined while it is on its way */
const textOf = (host: ToolHost, item: Item): string | undefined => {
  const doc = host.hierarchy.doc<unknown>(item);
  return typeof doc === 'string' ? doc : doc && typeof doc === 'object' && 'text' in doc ? String(doc.text) : undefined;
};
/* the folder of a package.json: a Node.js project is the folder of its package.json and holds its files, a solution's
   package.json is in the level that holds it */
const folderOf = (file: Item): Item | null => (file.children ? file : file.parent);

/* the tests of a package.json the hierarchy holds, in the files of tests at or below its folder but for those in the
   folders of the packages below it; null where it holds none, undefined while a file is on its way */
function heldTests(
  host: ToolHost,
  owner: Owner,
  file: Item,
  others: readonly Item[] = [],
): FoundPackage | null | undefined {
  const text = textOf(host, file);
  const folder = folderOf(file);
  if (text === undefined || !folder) {
    return text === undefined ? undefined : null;
  }
  const sources = host.hierarchy
    .everyItem()
    .filter(
      one =>
        one.kind === TYPESCRIPT &&
        isUnder(one, folder) &&
        !others.some(other => isUnder(one, other)) &&
        isTestFile(host.hierarchy.addressOf(file, one).split('/').pop() ?? ''),
    );
  if (!sources.length) {
    return null;
  }
  const tests: FoundTest[] = [];
  for (const source of sources) {
    /* a TypeScript file is a document of the code tool, which holds no form of it: its text is read as a file of the
       level that holds the package, by its address from the package's folder */
    const read = host.hierarchy.file(folder, host.hierarchy.addressOf(file, source));
    if (read === undefined) {
      return undefined;
    }
    const code = read.notText ? '' : read.text;
    tests.push(...testsInSource(code).map(one => ({ ...one, file: host.hierarchy.addressOf(owner.item, source) })));
  }
  const path = host.hierarchy.addressOf(owner.item, file);
  return { path, name: packageNameOf(readPackageJson(text), path), tests, owner };
}
/** The tests the hierarchy holds at a level, read by the page; undefined while a file is on its way. */
export function testsHeld(host: ToolHost, level: Item): FoundPackage[] | undefined {
  const packages: FoundPackage[] = [];
  for (const owner of ownersOf(host, level)) {
    let files: Item[];
    if (owner.item.kind === project.name) {
      files = [owner.item];
    } else {
      const text = textOf(host, owner.item);
      if (text === undefined) {
        return undefined;
      }
      const read = readPackageJson(text);
      files = [
        owner.item,
        ...host.hierarchy
          .ofKind(project.name)
          .filter(one =>
            read.workspaces.some(workspace =>
              workspaceTakes(workspace.path, workspacePathOf(host.hierarchy.addressOf(owner.item, one))),
            ),
          ),
      ];
    }
    const folders = files.flatMap(one => folderOf(one) ?? []);
    for (const file of files) {
      const at = folderOf(file);
      const one = heldTests(
        host,
        owner,
        file,
        folders.filter(other => !!at && isUnder(other, at)),
      );
      if (one === undefined) {
        return undefined;
      }
      if (one) {
        packages.push(one);
      }
    }
  }
  return packages;
}

/** What was found at a level; nothing until it was looked for. */
export const foundAt = (level: Item): Found | undefined => found.get(level.id);

/** Looks for the tests at a level, by asking each owner's service. */
export async function discover(host: ToolHost, level: Item): Promise<Found> {
  found.set(level.id, { finding: true, packages: found.get(level.id)?.packages ?? [] });
  tell();
  const packages: FoundPackage[] = [];
  let refused: string | undefined;
  for (const owner of await ownersOnceHere(host, level)) {
    try {
      const answer = await host.service.call<Discovered>(owner.item, 'discover');
      packages.push(...answer.packages.map(one => ({ ...one, owner })));
    } catch (error) {
      refused = error instanceof Error ? error.message : String(error);
    }
  }
  /* where the services read no folders, the hierarchy's TypeScript files are read instead, once they are here */
  const held = refused && !packages.length ? await heldOnceRead(host, level) : undefined;
  const now: Found = held
    ? { finding: false, packages: held }
    : { finding: false, packages, refused: packages.length ? undefined : refused };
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
const heldOnceRead = (host: ToolHost, level: Item): Promise<FoundPackage[] | undefined> =>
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

/** The results of the last runs of a level's owners, by the full name of the test they are of. */
export function resultsAt(host: ToolHost, level: Item): ReadonlyMap<string, Came> {
  const came = new Map<string, Came>();
  const running = new Set<string>();
  let runsAll = false;
  for (const owner of ownersOf(host, level)) {
    const state = stateOf(owner.item);
    for (const result of state.tested?.results ?? []) {
      came.set(result.name, { outcome: result.outcome, ms: result.ms, results: [result] });
    }
    if (state.doing === 'test') {
      if (state.testing?.length) {
        state.testing.forEach(name => running.add(name));
      } else {
        runsAll = true;
      }
    }
  }
  for (const one of foundAt(level)?.packages ?? []) {
    for (const test of one.tests) {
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
  const packages = seen?.packages ?? [];
  /* an owner that holds no package with tests is left alone, once the tests were looked for */
  const owners = ownersOf(host, level).filter(
    owner => !seen || packages.some(one => one.owner.item.id === owner.item.id),
  );
  await Promise.all(
    owners.map(async owner => {
      const holds = new Set(
        packages
          .filter(one => one.owner.item.id === owner.item.id)
          .flatMap(one => one.tests.map(test => test.fullName)),
      );
      const mine = named ? named.filter(name => holds.has(name)) : [];
      if (named && !mine.length) {
        return;
      }
      await nodeOf(host, owner.item, owner.type).test(mine);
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
export function openTest(host: ToolHost, found: FoundPackage, test: FoundTest): void {
  const file = host.hierarchy.byPath(found.owner.item, test.file);
  if (file) {
    host.shell.openDoc(file, 'text');
  }
}
