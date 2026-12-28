/* The tests of Rust code, as the Tests view shows them (library-code-tests): the solutions and the projects find and run
   them with cargo, through their services. A test no file says, as one of the documentation or one a macro makes, is
   listed once it ran.

   Where the owners' services cannot read folders (the online version), the tests are found in the Rust files the
   hierarchy holds beside each Cargo.toml, as items of the kind Rust file, so that they are listed there as well. */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import {
  testLevels,
  type FoundProject,
  type Owner,
  type TestLanguage,
} from '../../../../libraries/library-code-tests/0.0.1/client/public';
import {
  crateNameOf,
  docsOf,
  partsOfName,
  readCargoToml,
  testsOfCrate,
  type Discovered,
  type FoundTest,
  type TestCrate,
  type TestResult,
} from '../../../../libraries/library-rust/0.0.1/public';
import {
  cargoTextOf,
  rustFilesOf,
  rustOf,
  stateOf,
  watchRuns,
  workspaceCrates,
} from '../../../../libraries/library-rust/0.0.1/client/public';
import { kind as solution } from '../../../code-rust-solution/0.0.1/public';
import { kind as project } from '../../../code-rust-project/0.0.1/public';

/* the tests of a crate the hierarchy holds, in the Rust files of its folder; null where it holds none, undefined while a
   file is on its way */
function heldTests(host: ToolHost, owner: Owner, crate: Item): TestCrate | null | undefined {
  const text = cargoTextOf(host, crate);
  if (text === undefined) {
    return undefined;
  }
  /* a Rust file is a document of the code tool, which holds no form of it: its text is read as a file of the level that
     holds the crate, by its address from the crate's folder */
  const folder = crate.children ? crate : crate.parent;
  const files = [...rustFilesOf(host, crate)].filter(([path]) => /^(?:src|tests)\//.test(path));
  const texts = new Map<string, string>();
  for (const [path] of folder ? files : []) {
    const read = folder ? host.hierarchy.file(folder, path) : undefined;
    if (read === undefined) {
      return undefined;
    }
    texts.set(path, read.notText ? '' : read.text);
  }
  const read = readCargoToml(text);
  const path = host.hierarchy.addressOf(owner.item, crate);
  const toItem = new Map(files);
  const tests = testsOfCrate(read, path, texts, file => {
    const source = toItem.get(file);
    return source ? host.hierarchy.addressOf(owner.item, source) : file;
  });
  return read.package && tests.length ? { path, name: crateNameOf(read, path), tests } : null;
}
/* the tests an owner holds in the hierarchy, those of its members where it is a solution */
function heldOf(host: ToolHost, owner: Owner): TestCrate[] | undefined {
  const text = cargoTextOf(host, owner.item);
  if (text === undefined) {
    return undefined;
  }
  const members =
    owner.item.kind === solution.name ? workspaceCrates(host, owner.item, readCargoToml(text), project.name) : [];
  const crates: TestCrate[] = [];
  for (const crate of [owner.item, ...members.flatMap(one => one.item ?? [])]) {
    const one = heldTests(host, owner, crate);
    if (one === undefined) {
      return undefined;
    }
    if (one) {
      crates.push(one);
    }
  }
  return crates;
}

/* the crates, and in each the tests no file says, as those of its documentation, once they ran */
function ran(
  found: ReadonlyArray<FoundProject<FoundTest>>,
  owner: Owner,
  results: readonly TestResult[],
): ReadonlyArray<FoundProject<FoundTest>> {
  const crates = [...found];
  const known = new Set(crates.flatMap(one => one.tests.map(test => test.fullName)));
  for (const result of results.filter(one => !known.has(one.name))) {
    const test: FoundTest = { name: partsOfName(result.name).test, fullName: result.name, file: '', line: 1 };
    const at = crates.findIndex(one => one.owner.item.id === owner.item.id && one.path === result.path);
    const was = crates[at];
    if (was) {
      crates[at] = { ...was, tests: [...was.tests, test] };
    } else {
      crates.push({ path: result.path, name: result.crate, tests: [test], owner });
    }
  }
  return crates;
}

/** Whether a test is one of the documentation of its crate. */
export const isDocs = (crate: TestCrate, test: FoundTest): boolean =>
  partsOfName(test.fullName).binary === docsOf(crate.name);

/* the file a test is listed under and its folder, or what brought it where no file says it */
function groupOf(crate: TestCrate, test: FoundTest): { label: string; dim: string } {
  if (!test.file) {
    return { label: isDocs(crate, test) ? 'Documentation' : 'Made by macros', dim: '' };
  }
  const at = test.file.lastIndexOf('/');
  return { label: test.file.slice(at + 1), dim: test.file.slice(0, Math.max(at, 0)) };
}

export const language: TestLanguage<FoundTest, TestResult> = {
  owners: [
    { kind: solution.name, type: `adp/${solution.called}` },
    { kind: project.name, type: `adp/${project.called}` },
  ],
  discover: async (host, { item }) => (await host.service.call<Discovered>(item, 'discover')).crates,
  held: heldOf,
  stateOf,
  watchRuns,
  run: (host, { item, type }, names) => rustOf(host, item, type).test(names),
  ran,
  labelOf: test => test.name,
  groupOf,
  skipped: 'Ignored',
  none: 'No tests here: write a function with #[test] in a Rust file of a crate.',
};

/** The tests at every level of the hierarchy. */
export const tests = testLevels(language);
