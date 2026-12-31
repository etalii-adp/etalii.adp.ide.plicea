/* The tests of Node.js code, as the Tests view shows them (library-code-tests): the solutions and the projects find them in
   the files of tests of every package and run them with the test runner of Node.js, through their services.

   Where the owners' services cannot read folders (the online version), the tests are found in the TypeScript files the
   hierarchy holds beside each package.json, as items of the kind TypeScript file, so that they are listed there as
   well. */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import {
  isUnder,
  testLevels,
  type Owner,
  type TestLanguage,
} from '../../../../libraries/library-code-tests/0.0.1/client/public';
import {
  isTestFile,
  packageNameOf,
  readPackageJson,
  testsInSource,
  workspacePathOf,
  workspaceTakes,
  type Discovered,
  type FoundTest,
  type TestPackage,
  type TestResult,
} from '../../../../libraries/library-nodejs/0.0.1/public';
import { nodeOf, stateOf, watchRuns } from '../../../../libraries/library-nodejs/0.0.1/client/public';
import { kind as solution } from '../../../code-nodejs-solution/0.0.1/public';
import { kind as project } from '../../../code-nodejs-project/0.0.1/public';

/* the kind of a TypeScript file of the hierarchy */
const TYPESCRIPT = 'source-typescript';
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
): TestPackage | null | undefined {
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
  return { path, name: packageNameOf(readPackageJson(text), path), tests };
}
/* the package.json files an owner holds in the hierarchy: its own, and those of the workspaces of a solution */
function filesOf(host: ToolHost, owner: Owner): Item[] | undefined {
  if (owner.item.kind === project.name) {
    return [owner.item];
  }
  const text = textOf(host, owner.item);
  if (text === undefined) {
    return undefined;
  }
  const { workspaces } = readPackageJson(text);
  const isMember = (one: Item): boolean => {
    const path = workspacePathOf(host.hierarchy.addressOf(owner.item, one));
    return workspaces.some(workspace => workspaceTakes(workspace.path, path));
  };
  return [owner.item, ...host.hierarchy.ofKind(project.name).filter(isMember)];
}
/* the tests an owner holds in the hierarchy */
function heldOf(host: ToolHost, owner: Owner): TestPackage[] | undefined {
  const files = filesOf(host, owner);
  if (!files) {
    return undefined;
  }
  const folders = files.flatMap(one => folderOf(one) ?? []);
  const packages: TestPackage[] = [];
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
  return packages;
}

export const language: TestLanguage<FoundTest, TestResult> = {
  owners: [
    { kind: solution.name, type: `adp/${solution.name}` },
    { kind: project.name, type: `adp/${project.name}` },
  ],
  discover: async (host, { item }) => (await host.service.call<Discovered>(item, 'discover')).packages,
  held: heldOf,
  stateOf,
  watchRuns,
  run: (host, { item, type }, names) => nodeOf(host, item, type).test(names),
  labelOf: test => test.fullName,
  none: 'No tests here: add a file whose name ends in .test.ts to a package, with a test of node:test in it.',
};

/** The tests at every level of the hierarchy. */
export const tests = testLevels(language);
