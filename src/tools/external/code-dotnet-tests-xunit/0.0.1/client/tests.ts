/* The xUnit tests of .NET code, as the Tests view shows them (library-code-tests): the solutions and the projects find them
   in the source of every project of tests and run them with the dotnet CLI, through their services, in the default
   build type of the .NET settings. A theory is one test, which comes to the worst of its cases.

   Where the owners' services cannot read folders (the online version), the tests are found in the C# files the hierarchy
   holds beside each project of tests, as items of the kind C# file, so that they are listed there as well. */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import {
  isUnder,
  testLevels,
  type Owner,
  type TestLanguage,
} from '../../../../libraries/library-code-tests/0.0.1/client/public';
import {
  isTestProject,
  projectNameOf,
  readCsproj,
  readSlnx,
  testNameOf,
  testsInSource,
  type Discovered,
  type FoundTest,
  type TestProject,
  type TestResult,
} from '../../../../libraries/library-dotnet/0.0.1/public';
import {
  defaultBuildType,
  dotnetOf,
  stateOf,
  watchRuns,
} from '../../../../libraries/library-dotnet/0.0.1/client/public';
import { kind as solution } from '../../../code-dotnet-solution/0.0.1/public';
import { kind as project } from '../../../code-dotnet-project/0.0.1/public';
import { present } from '../../../../../core/platform/present';

/* the kind of a C# file of the hierarchy */
const CSHARP = 'source-csharp';
/* a document of the hierarchy as its text: a project, a solution or a C# file is read as text; undefined while it is on
   its way */
const textOf = (host: ToolHost, item: Item): string | undefined => {
  const doc = host.hierarchy.doc<unknown>(item);
  return typeof doc === 'string' ? doc : undefined;
};
/* the tests of a project file the hierarchy holds, in the C# files at or below its folder; null where it is no project
   of tests, undefined while a file is on its way */
function heldTests(host: ToolHost, owner: Owner, file: Item): TestProject | null | undefined {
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
  };
}
/* the tests an owner holds in the hierarchy, those of its projects where it is a solution */
function heldOf(host: ToolHost, owner: Owner): TestProject[] | undefined {
  let files = [owner.item];
  if (owner.item.kind === solution.name) {
    const text = textOf(host, owner.item);
    if (text === undefined) {
      return undefined;
    }
    files = readSlnx(text).projects.flatMap(one => host.hierarchy.byPath(owner.item, one.path) ?? []);
  }
  const projects: TestProject[] = [];
  for (const file of files) {
    const one = heldTests(host, owner, file);
    if (one === undefined) {
      return undefined;
    }
    if (one) {
      projects.push(one);
    }
  }
  return projects;
}

export const language: TestLanguage<FoundTest, TestResult> = {
  /* a folder of a solution holds projects, and seldom the solution: the projects come first */
  owners: [
    { kind: project.name, type: `adp/${project.name}` },
    { kind: solution.name, type: `adp/${solution.name}` },
  ],
  discover: async (host, { item }) => (await host.service.call<Discovered>(item, 'discover')).projects,
  held: heldOf,
  stateOf,
  watchRuns,
  run: (host, { item, type }, names) => dotnetOf(host, item, type).test(defaultBuildType(host), names),
  testOf: testNameOf,
  labelOf: test => test.method + (test.cases.length ? ` (${test.cases.length} cases)` : ''),
  groupOf: (_, test) => ({ label: test.className, dim: test.namespace }),
  none: 'No xUnit tests here: add a project of tests (an xUnit project) to the solution, or write a [Fact] in one.',
};

/** The tests at every level of the hierarchy. */
export const tests = testLevels(language);
