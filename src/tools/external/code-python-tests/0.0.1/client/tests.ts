/* The tests of Python code, as the Tests view shows them (library-code-tests): the solutions and the projects find and run
   them with pytest, through their services. A test that is run for several values is listed as its cases once those ran,
   and one no file says, as one a plugin makes, once it ran.

   Where the owners' services cannot read folders (the online version), the tests are found in the Python files the
   hierarchy holds beside each pyproject.toml, as items of the kind Python file, so that they are listed there as well. */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import {
  testLevels,
  type FoundProject,
  type Owner,
  type TestLanguage,
} from '../../../../libraries/library-code-tests/0.0.1/client/public';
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
  type TestProject,
  type TestResult,
} from '../../../../libraries/library-python/0.0.1/public';
import {
  pythonFilesOf,
  pythonOf,
  stateOf,
  textOf,
  watchRuns,
  workspaceProjects,
} from '../../../../libraries/library-python/0.0.1/client/public';
import { kind as solution } from '../../../code-python-solution/0.0.1/public';
import { kind as project } from '../../../code-python-project/0.0.1/public';

/* the tests of a project the hierarchy holds, in the Python files of its folder; null where it holds none, undefined while
   a file is on its way */
function heldTests(host: ToolHost, owner: Owner, item: Item): TestProject | null | undefined {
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
  return tests.length ? { path, name: projectNameOf(readPyproject(text), path || item.name), tests } : null;
}
/* the tests an owner holds in the hierarchy, those of its members where it is a solution */
function heldOf(host: ToolHost, owner: Owner): TestProject[] | undefined {
  const text = textOf(host, owner.item);
  if (text === undefined) {
    return undefined;
  }
  const members =
    owner.item.kind === solution.name ? workspaceProjects(host, owner.item, readPyproject(text), project.name) : [];
  const projects: TestProject[] = [];
  for (const item of [owner.item, ...members.flatMap(one => one.item ?? [])]) {
    const one = heldTests(host, owner, item);
    if (one === undefined) {
      return undefined;
    }
    if (one) {
      projects.push(one);
    }
  }
  return projects;
}

/* the folder of a project from its owner's, which the names of its tests start with */
const folderOf = (one: TestProject): string => {
  const folder = projectPathOf(one.path);
  return folder && `${folder}/`;
};
/* a result as a test of the tree: a case of a test the file says, or one no file says */
const caseOf = (result: TestResult, of?: FoundTest): FoundTest => {
  const { file, test } = partsOfName(result.name);
  return { name: test, fullName: result.name, file, line: of?.line ?? 1 };
};

/* the projects with the cases of each test in its place once they ran, and in each the tests no file says */
function ran(
  found: ReadonlyArray<FoundProject<FoundTest>>,
  owner: Owner,
  results: readonly TestResult[],
): ReadonlyArray<FoundProject<FoundTest>> {
  const projects = [...found];
  const known = new Set(projects.flatMap(one => one.tests.map(test => test.fullName)));
  const cases = new Map<string, TestResult[]>();
  for (const result of results.filter(one => !known.has(one.name))) {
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
  for (const result of [...cases.values()].flat()) {
    /* the project whose folder is the nearest above the file of the test */
    const [nearest] = projects
      .filter(one => one.owner.item.id === owner.item.id && result.name.startsWith(folderOf(one)))
      .sort((a, b) => folderOf(b).length - folderOf(a).length);
    if (nearest) {
      projects[projects.indexOf(nearest)] = { ...nearest, tests: [...nearest.tests, caseOf(result)] };
    } else {
      projects.push({ path: '', name: owner.item.name, tests: [caseOf(result)], owner });
    }
  }
  return projects;
}

export const language: TestLanguage<FoundTest, TestResult> = {
  owners: [
    { kind: solution.name, type: `adp/${solution.called}` },
    { kind: project.name, type: `adp/${project.called}` },
  ],
  discover: async (host, { item }) => (await host.service.call<Discovered>(item, 'discover')).projects,
  held: heldOf,
  stateOf,
  watchRuns,
  run: (host, { item, type }, names) => pythonOf(host, item, type).test(names),
  ran,
  labelOf: test => test.name,
  none: 'No tests here: write a function whose name starts with test in a file test_*.py of a project.',
};

/** The tests at every level of the hierarchy. */
export const tests = testLevels(language);
