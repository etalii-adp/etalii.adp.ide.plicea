/* What the Rust library reads and writes: a Cargo.toml in every way it says a thing, changed so that nothing but the
   change shows, what is wrong with it on its line, the targets of a crate and the tests of its files by the names cargo
   runs them under, and what a build and a run of tests said. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addMember,
  blocksOf,
  buildSaid,
  inheritField,
  memberTakes,
  moduleOf,
  moveDependency,
  readCargoToml,
  refusalOf,
  removeDependency,
  removeFeature,
  removeMember,
  resultsIn,
  setDependency,
  setFeature,
  setField,
  setResolver,
  targetsOf,
  testsInSource,
  testsOfCrate,
  workspaceHolds,
} from '../public';

const WORKSPACE = `# the workspace of the meters
[workspace]
resolver = "3"
members = [
  "crates/readings", # what a meter says
  "crates/service",
]
exclude = ["crates/old"]

[workspace.package]
version = "1.2.0"
edition = "2024"

[workspace.dependencies]
serde = { version = "1.0", features = ["derive"] }
`;
const CRATE = `[package]
name = "readings"
version.workspace = true
edition = "2024"

[dependencies]
serde = { workspace = true, optional = true } # as text
log = "0.4"

[dependencies.regex]
version = "1"
default-features = false

[target.'cfg(windows)'.dependencies]
winapi = "0.3"

[features]
default = ["text"]
text = ["dep:serde"]
`;

test('a workspace and a crate are read, in every way their parts are written', () => {
  const top = readCargoToml(WORKSPACE);
  assert.deepEqual(top.findings, []);
  assert.deepEqual(
    top.workspace?.members.map(one => [one.path, one.line]),
    [
      ['crates/readings', 5],
      ['crates/service', 6],
    ],
  );
  assert.equal(top.workspace?.resolver, '3');
  assert.deepEqual(top.workspace?.fields, { version: '1.2.0', edition: '2024' });
  assert.deepEqual(top.workspace?.dependencies[0]?.features, ['derive']);
  const crate = readCargoToml(CRATE);
  assert.deepEqual(crate.findings, []);
  assert.deepEqual(crate.package?.inherited, ['version']);
  assert.deepEqual(
    crate.dependencies.map(one => [one.name, one.version, one.inherited, one.optional, one.platform]),
    [
      ['serde', '', true, true, undefined],
      ['log', '0.4', false, false, undefined],
      ['regex', '1', false, false, undefined],
      ['winapi', '0.3', false, false, 'cfg(windows)'],
    ],
  );
  assert.deepEqual(
    crate.features.map(one => one.name),
    ['default', 'text'],
  );
});

test('what is wrong is said on its line', () => {
  const said = (text: string): string[] =>
    readCargoToml(text).findings.map(one => `${one.line} ${one.severity} ${one.message}`);
  assert.match(said('[package\nname = 1')[0] ?? '', /^1 error It cannot be read as TOML/);
  assert.match(said('[dependencies]\nlog = "0.4"\n')[0] ?? '', /neither a \[package\] nor a \[workspace\]/);
  const found = said(
    '[package]\nname = "9 lives"\nversion = "1"\nedition = "2023"\n[dependencies]\nlog = "latest"\nserde = {}\n[features]\nall = ["dep:none", "some"]\n',
  );
  assert.deepEqual(
    found.map(one => one.slice(0, 7)),
    ['2 error', '3 error', '4 error', '6 error', '7 error', '9 error', '9 error'],
  );
  assert.match(said('[workspace]\nmembers = ["a", "a"]\n').join('\n'), /2 warning The member a is named twice/);
});

test('members are added and taken away, and everything else stays as it was', () => {
  const more = addMember(WORKSPACE, './crates/cli/');
  assert.equal(more, WORKSPACE.replace('  "crates/service",\n]', '  "crates/service",\n  "crates/cli",\n]'));
  assert.equal(removeMember(more, 'crates/cli'), WORKSPACE);
  assert.throws(() => addMember(WORKSPACE, 'crates/service'), /already/);
  assert.throws(() => removeMember(WORKSPACE, 'crates/none'), /no member/);
  assert.equal(setResolver(WORKSPACE, '2'), WORKSPACE.replace('"3"', '"2"'));
  assert.throws(() => setResolver(WORKSPACE, '4'));
  /* a file with the line endings of Windows keeps them */
  assert.ok(!/[^\r]\n/.test(addMember(WORKSPACE.replaceAll('\n', '\r\n'), 'crates/cli')));
});

test('fields are set, taken away and taken from the workspace', () => {
  assert.equal(setField(CRATE, 'package', 'edition', '2021'), CRATE.replace('"2024"', '"2021"'));
  const own = readCargoToml(setField(CRATE, 'package', 'version', '2.0.0'));
  assert.equal(own.package?.fields.version, '2.0.0');
  assert.deepEqual(own.package?.inherited, []);
  assert.equal(inheritField(CRATE, 'edition'), CRATE.replace('edition = "2024"', 'edition.workspace = true'));
  assert.deepEqual(readCargoToml(inheritField(CRATE, 'license')).package?.inherited, ['version', 'license']);
  assert.equal(readCargoToml(setField(CRATE, 'package', 'edition', '')).package?.fields.edition, undefined);
  assert.throws(() => setField(CRATE, 'package', 'version', 'one'));
  assert.throws(() => setField(CRATE, 'package', 'name', ''));
  assert.throws(() => setField(WORKSPACE, 'workspace', 'name', 'meters'));
  const bare = setField('[workspace]\nmembers = []\n', 'workspace', 'version', '1.0.0');
  assert.equal(readCargoToml(bare).workspace?.fields.version, '1.0.0');
});

test('dependencies are changed in the way they are written', () => {
  assert.equal(setDependency(CRATE, 'run', 'log', { version: '0.5' }), CRATE.replace('"0.4"', '"0.5"'));
  assert.equal(
    setDependency(CRATE, 'run', 'log', { features: ['std'] }),
    CRATE.replace('log = "0.4"', 'log = { version = "0.4", features = ["std"] }'),
  );
  assert.equal(
    setDependency(CRATE, 'run', 'regex', { version: '1.11' }),
    CRATE.replace('version = "1"\n', 'version = "1.11"\n'),
  );
  assert.equal(
    setDependency(WORKSPACE, 'workspace', 'serde', { features: [] }),
    WORKSPACE.replace('{ version = "1.0", features = ["derive"] }', '{ version = "1.0" }'),
  );
  const tested = readCargoToml(setDependency(CRATE, 'test', 'service', { path: '..\\service\\' }));
  assert.deepEqual(
    tested.dependencies.filter(one => one.use === 'test').map(one => [one.name, one.path]),
    [['service', '../service']],
  );
  const taken = readCargoToml(setDependency(CRATE, 'run', 'regex', { inherited: true }));
  assert.deepEqual(
    taken.dependencies.filter(one => one.name === 'regex').map(one => [one.version, one.inherited]),
    [['', true]],
  );
  const moved = readCargoToml(moveDependency(CRATE, 'log', 'run', 'test'));
  assert.deepEqual(
    moved.dependencies.filter(one => one.name === 'log').map(one => [one.use, one.version]),
    [['test', '0.4']],
  );
  for (const name of ['serde', 'log', 'regex']) {
    const less = readCargoToml(removeDependency(CRATE, 'run', name));
    assert.ok(less.read && !less.dependencies.some(one => one.name === name), name);
    assert.equal(less.dependencies.length, 3);
  }
  assert.throws(() => setDependency(CRATE, 'run', 'rand', {}), /needs its versions/);
  assert.throws(() => setDependency(CRATE, 'run', 'rand', { version: 'newest' }), /no versions cargo reads/);
  assert.throws(() => setDependency(CRATE, 'test', 'rand', { version: '1', optional: true }));
  assert.throws(() => removeDependency(CRATE, 'test', 'log'));
});

test('features are set and taken away', () => {
  const more = setFeature(CRATE, 'windows', ['text']);
  assert.deepEqual(readCargoToml(more).features.at(-1)?.enables, ['text']);
  assert.equal(removeFeature(more, 'windows'), CRATE);
  assert.throws(() => setFeature(CRATE, 'no name', []));
  assert.throws(() => removeFeature(CRATE, 'none'));
});

test('a member takes the folder it names, and a glob every folder it stands for', () => {
  assert.ok(memberTakes('./crates/readings/', 'crates/readings'));
  assert.ok(memberTakes('crates/*', 'crates/readings') && !memberTakes('crates/*', 'crates/a/b'));
  const workspace = { members: [{ path: 'crates/*', line: 1 }], exclude: ['crates/old'] };
  assert.ok(workspaceHolds(workspace, 'crates/readings') && !workspaceHolds(workspace, 'crates/old'));
});

const FILES = ['src/lib.rs', 'src/main.rs', 'src/units/mod.rs', 'src/units/power.rs', 'src/bin/import.rs'];
test('the targets of a crate are those of its folders and those it declares', () => {
  const read = readCargoToml(CRATE);
  const targets = targetsOf(read, [...FILES, 'tests/totals.rs', 'tests/common/mod.rs'], 'readings');
  assert.deepEqual(
    targets.map(one => `${one.kind} ${one.name} ${one.path}`),
    [
      'lib readings src/lib.rs',
      'bin readings src/main.rs',
      'bin import src/bin/import.rs',
      'test totals tests/totals.rs',
    ],
  );
  assert.deepEqual(moduleOf(targets, 'src/units/power.rs')?.modules, ['units', 'power']);
  assert.deepEqual(moduleOf(targets, 'src/units/mod.rs')?.modules, ['units']);
  assert.equal(moduleOf(targets, 'src/units/power.rs')?.target.kind, 'lib');
  assert.equal(moduleOf(targets, 'tests/common/mod.rs'), null);
  const declared = readCargoToml(`${CRATE}\n[[bin]]\nname = "meter"\npath = "src/main.rs"\n`);
  assert.deepEqual(
    targetsOf(declared, FILES, 'readings').map(one => one.name),
    ['readings', 'meter', 'import'],
  );
});

const SOURCE = `/// a brace { in a comment
fn plain() { let brace = '{'; let life: &'static str = "}"; }

#[cfg(test)]
mod tests {
    use super::*;
    /* #[test] fn commented() {} */
    #[test]
    fn adds() { assert_eq!(1, r#"{"#.len()); }

    #[test]
    #[ignore = "needs a meter"]
    #[should_panic(expected = "x")]
    fn reads() {}

    mod deep {
        #[tokio::test(flavor = "multi_thread")]
        async fn waits() {}
    }
}
#[test]
fn last() {}
`;
test('the tests of a file are found in their modules, and named as cargo runs them', () => {
  assert.deepEqual(testsInSource(SOURCE), [
    { name: 'tests::adds', line: 9 },
    { name: 'tests::reads', skip: 'needs a meter', line: 14 },
    { name: 'tests::deep::waits', line: 18 },
    { name: 'last', line: 22 },
  ]);
  const texts = new Map([
    ['src/lib.rs', ''],
    ['src/units/power.rs', '#[test]\nfn sums() {}'],
    ['tests/totals.rs', '#[test]\nfn whole() {}'],
  ]);
  assert.deepEqual(
    testsOfCrate(readCargoToml(CRATE), 'crates/readings/Cargo.toml', texts, file => `crates/readings/${file}`).map(
      one => [one.fullName, one.file],
    ),
    [
      ['readings units::power::sums', 'crates/readings/src/units/power.rs'],
      ['readings::totals whole', 'crates/readings/tests/totals.rs'],
    ],
  );
});

test('a build says its errors and warnings once, and the programs of tests it made', () => {
  const diagnostic = JSON.stringify({
    reason: 'compiler-message',
    message: {
      level: 'error',
      message: 'mismatched types',
      code: { code: 'E0308' },
      rendered: 'error[E0308]: mismatched types\n',
      spans: [{ file_name: 'crates/readings/src/lib.rs', line_start: 3, column_start: 7, is_primary: true }],
    },
  });
  const lines = [
    diagnostic,
    diagnostic,
    JSON.stringify({
      reason: 'compiler-message',
      message: { level: 'error', message: 'aborting due to 1 error', spans: [] },
    }),
    JSON.stringify({
      reason: 'compiler-artifact',
      manifest_path: '/w/crates/readings/Cargo.toml',
      target: { kind: ['lib'], name: 'readings', doctest: true },
      profile: { test: true },
      executable: '/w/target/debug/deps/readings-1',
    }),
    'a line of a build script',
  ];
  const said = buildSaid(lines.join('\n'));
  assert.deepEqual(said.diagnostics, [
    {
      severity: 'error',
      code: 'E0308',
      message: 'mismatched types',
      file: 'crates/readings/src/lib.rs',
      line: 3,
      column: 7,
    },
  ]);
  assert.deepEqual(said.tests, [
    { manifest: '/w/crates/readings/Cargo.toml', kind: 'lib', name: 'readings', program: 'readings-1' },
  ]);
  assert.deepEqual(said.documented, ['/w/crates/readings/Cargo.toml']);
  assert.equal(
    refusalOf('error: failed to load manifest\n\nCaused by:\n  no targets specified in the manifest\n')?.message,
    'failed to load manifest: no targets specified in the manifest',
  );
  assert.equal(refusalOf('   Compiling readings\n'), null);
});

test('the results of a run of tests say what each came to, and where one panicked', () => {
  const run = resultsIn(
    `running 4 tests
test tests::adds ... ok
test tests::reads ... ignored, needs a meter
test tests::panics - should panic ... ok
test tests::fails ... FAILED

failures:

---- tests::fails stdout ----
a line it wrote

thread 'tests::fails' (12) panicked at crates/readings/src/lib.rs:11:18:
assertion \`left == right\` failed
  left: 1
 right: 2
note: run with \`RUST_BACKTRACE=1\`


failures:
    tests::fails

test result: FAILED. 2 passed; 1 failed; 1 ignored; 0 measured; 0 filtered out; finished in 0.25s
`,
    { binary: 'readings', path: 'crates/readings/Cargo.toml', crate: 'readings' },
  );
  assert.deepEqual([run.passed, run.failed, run.skipped, run.ms], [2, 1, 1, 250]);
  assert.deepEqual(
    run.results.map(one => one.name),
    ['readings tests::adds', 'readings tests::reads', 'readings tests::panics', 'readings tests::fails'],
  );
  const failed = run.results.find(one => one.outcome === 'failed');
  assert.equal(failed?.place, 'crates/readings/src/lib.rs:11:18');
  assert.match(failed?.message ?? '', /left: 1\n right: 2$/);
  assert.match(failed?.output ?? '', /^a line it wrote/);
});

test('what each program of tests wrote is told apart by the order cargo runs them in', () => {
  const errors = `   Compiling readings v1.2.0
    Finished \`test\` profile [unoptimized] target(s) in 0.05s
     Running unittests src/lib.rs (target/debug/deps/readings-1)
     Running tests/totals.rs (target\\debug\\deps\\totals-2.exe)
`;
  const output = '\nrunning 1 test\ntest a ... ok\n\ntest result: ok.\n\n\nrunning 0 tests\n\ntest result: ok.\n';
  const blocks = blocksOf(output, errors);
  assert.deepEqual(
    blocks?.map(one => one.program),
    ['readings-1', 'totals-2'],
  );
  assert.match(blocks[0]?.output ?? '', /test a \.\.\. ok/);
  /* a program that says nothing of its tests leaves no order to trust */
  assert.equal(blocksOf('running 0 tests\n', errors), null);
});

test('a program in a folder with parentheses in its name is named', () => {
  const errors = '     Running unittests src/lib.rs (C:\\Program Files (x86)\\target\\debug\\deps\\readings-1.exe)\r\n';
  assert.deepEqual(
    blocksOf('running 1 test\n', errors)?.map(one => one.program),
    ['readings-1'],
  );
});
