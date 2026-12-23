/* What the Python library reads and writes: a pyproject.toml and its dependencies in every way they say a thing, changed
   so that nothing but the change shows, what is wrong with it on its line, the programs of a project, the tests of its
   files by the names pytest gives them, and what mypy and a run of tests said. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addMember,
  memberTakes,
  moveDependency,
  programsOf,
  projectPathOf,
  readPyproject,
  readRequirement,
  removeDependency,
  removeMember,
  removeScript,
  requirementText,
  resultsOf,
  sameName,
  setDependency,
  setField,
  setScript,
  testOfCase,
  testsInSource,
  typeErrorsIn,
  wordsOfProgram,
  workspaceHolds,
} from '../public';

const WORKSPACE = `# the workspace of the forecast
[tool.uv.workspace]
members = [
    "packages/*", # what the applications share
    "applications/studio",
]
exclude = ["packages/old"]

[dependency-groups]
dev = ["pytest>=8", { include-group = "types" }]
types = ["mypy>=1.13"]
`;
const PROJECT = `[project]
name = "atlas-readings"
version = "1.2.0"
description = "What the meters say"
readme = "README.md"
requires-python = ">=3.12"
dependencies = [
    "httpx[http2]>=0.28,<1", # asks the head-end
    'tomli ; python_version < "3.11"',
    "atlas-grid",
]

[project.optional-dependencies]
plot = ["matplotlib~=3.9"]

[project.scripts]
atlas-readings = "atlas_readings.cli:main"

[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[tool.uv.sources]
atlas_grid = { path = "../atlas-grid", editable = true }

[tool.mypy]
strict = true
`;

test('a dependency is taken apart and written again', () => {
  for (const text of [
    'httpx',
    'httpx[http2,cli]>=0.28,<1',
    'tomli ; python_version < "3.11"',
    'pip @ https://example.org/pip.zip ; os_name == "nt"',
    'torch==2.5.*',
  ]) {
    const read = readRequirement(text);
    assert.ok(read, text);
    assert.equal(requirementText(read), text);
  }
  assert.deepEqual(readRequirement(' rich (>=14) '), {
    name: 'rich',
    extras: [],
    versions: '>=14',
    address: '',
    marker: '',
  });
  for (const text of ['', '-httpx', 'httpx 0.28', 'httpx>=', 'httpx[', 'httpx;', 'a b']) {
    assert.equal(readRequirement(text), undefined, text);
  }
  assert.equal(sameName('Pydantic_Settings'), sameName('pydantic-settings'));
});

test('a workspace and a project are read, in every way their parts are written', () => {
  const top = readPyproject(WORKSPACE);
  assert.deepEqual(top.findings, []);
  assert.equal(top.fields, undefined);
  assert.deepEqual(
    top.workspace?.members.map(one => [one.path, one.line]),
    [
      ['packages/*', 4],
      ['applications/studio', 5],
    ],
  );
  assert.deepEqual(top.uses, ['group:dev', 'group:types']);
  const project = readPyproject(PROJECT);
  assert.deepEqual(project.findings, []);
  assert.equal(project.fields?.['requires-python'], '>=3.12');
  assert.deepEqual([project.packaged, project.typed, project.readmeLine], [true, true, 5]);
  assert.deepEqual(
    project.dependencies.map(one => [one.name, one.use, one.versions, one.source, one.from, one.line]),
    [
      ['httpx', 'run', '>=0.28,<1', 'index', '', 8],
      ['tomli', 'run', '', 'index', '', 9],
      ['atlas-grid', 'run', '', 'path', '../atlas-grid', 10],
      ['matplotlib', 'extra:plot', '~=3.9', 'index', '', 14],
    ],
  );
  assert.deepEqual(
    project.scripts.map(one => [one.name, one.target]),
    [['atlas-readings', 'atlas_readings.cli:main']],
  );
});

test('what is wrong is said on its line', () => {
  const said = (text: string): string[] =>
    readPyproject(text).findings.map(one => `${one.line} ${one.severity} ${one.message}`);
  assert.match(said('[project\nname = 1')[0] ?? '', /^1 error It cannot be read as TOML/);
  assert.match(said('[tool.black]\nline-length = 100\n')[0] ?? '', /describes no project/);
  assert.match(said('[tool.poetry]\nname = "one"\n')[0] ?? '', /Poetry alone/);
  const found = said(
    [
      '[project]',
      'name = "-readings"',
      'version = "one"',
      'requires-python = "3.12"',
      'dependencies = ["httpx 1", "rich", "Rich"]',
      '[project.scripts]',
      'start = "atlas readings"',
      '[dependency-groups]',
      'dev = [{ include-group = "none" }]',
      '',
    ].join('\n'),
  );
  assert.deepEqual(
    found.map(one => one.split(' ').slice(0, 2).join(' ')),
    ['2 error', '3 error', '4 error', '5 error', '5 warning', '7 error', '9 error'],
  );
  assert.deepEqual(said('[project]\nname = "one"\ndynamic = ["version"]\n'), []);
  assert.match(said('[project]\nname = "one"\n')[0] ?? '', /has no version/);
  assert.match(said('[tool.uv.workspace]\nmembers = ["a", "a"]\n').join('\n'), /2 warning The member a is named twice/);
});

test('members are added and taken away, and everything else stays as it was', () => {
  const more = addMember(WORKSPACE, './tools/import/');
  assert.equal(more, WORKSPACE.replace('studio",\n]', 'studio",\n    "tools/import",\n]'));
  assert.equal(removeMember(more, 'tools/import'), WORKSPACE);
  assert.throws(() => addMember(WORKSPACE, 'applications/studio'), /already/);
  assert.throws(() => removeMember(WORKSPACE, 'tools/none'), /no member/);
  /* a file with the line endings of Windows keeps them */
  assert.ok(!/[^\r]\n/.test(addMember(WORKSPACE.replaceAll('\n', '\r\n'), 'tools/import')));
  const { workspace } = readPyproject(WORKSPACE);
  assert.ok(workspace);
  assert.deepEqual(
    ['packages/readings', 'packages/old', 'packages/a/b', 'applications/studio', 'applications/other'].map(one =>
      workspaceHolds(workspace, one),
    ),
    [true, false, false, true, false],
  );
  assert.ok(memberTakes('apps/**', 'apps/a/b'));
  assert.equal(projectPathOf('.\\packages\\readings\\pyproject.toml'), 'packages/readings');
});

test('fields and programs are set and taken away', () => {
  assert.equal(setField(PROJECT, 'version', '2.0.0rc1'), PROJECT.replace('"1.2.0"', '"2.0.0rc1"'));
  assert.equal(readPyproject(setField(PROJECT, 'readme', '')).fields?.readme, undefined);
  assert.equal(readPyproject(setField(PROJECT, 'license', 'MIT')).fields?.license, 'MIT');
  assert.throws(() => setField(PROJECT, 'version', 'one'));
  assert.throws(() => setField(PROJECT, 'name', ''));
  const more = setScript(PROJECT, 'atlas-window', 'atlas_readings.window : main', true);
  assert.deepEqual(
    readPyproject(more).scripts.map(one => [one.name, one.target, one.windowed]),
    [
      ['atlas-readings', 'atlas_readings.cli:main', false],
      ['atlas-window', 'atlas_readings.window:main', true],
    ],
  );
  assert.throws(() => setScript(PROJECT, 'atlas', 'atlas_readings'));
  assert.equal(readPyproject(removeScript(PROJECT, 'atlas-readings')).scripts.length, 0);
  assert.throws(() => removeScript(PROJECT, 'none'), /no program/);
});

test('dependencies are changed in the way they are written', () => {
  assert.equal(
    setDependency(PROJECT, 'run', 'HTTPX', { versions: '>=0.29' }),
    PROJECT.replace('>=0.28,<1"', '>=0.29"'),
  );
  assert.equal(setDependency(PROJECT, 'run', 'httpx', { extras: [] }), PROJECT.replace('[http2]', ''));
  const added = setDependency(PROJECT, 'group:dev', 'pytest', { versions: '>=8' });
  assert.ok(added.startsWith(PROJECT.trimEnd()));
  assert.deepEqual(readPyproject(added).uses, ['run', 'extra:plot', 'group:dev']);
  const shared = setDependency(PROJECT, 'run', 'atlas-weather', { source: 'workspace' });
  assert.match(shared, /atlas-weather = \{ workspace = true \}/);
  assert.equal(readPyproject(shared).dependencies.find(one => one.name === 'atlas-weather')?.source, 'workspace');
  assert.doesNotMatch(removeDependency(shared, 'run', 'atlas-weather'), /atlas-weather/);
  /* the source of one that is written another way in tool.uv.sources is the same source */
  assert.doesNotMatch(setDependency(PROJECT, 'run', 'atlas-grid', { source: 'index' }), /atlas_grid/);
  assert.throws(() => setDependency(PROJECT, 'run', 'atlas-grid', { source: 'git' }), /is empty/);
  assert.throws(() => setDependency(PROJECT, 'run', 'httpx', { versions: 'latest' }));
  assert.throws(() => setDependency(PROJECT, 'run', 'ht tpx', {}));
  const moved = readPyproject(moveDependency(PROJECT, 'tomli', 'run', 'extra:plot'));
  assert.equal(moved.dependencies.find(one => one.name === 'tomli')?.use, 'extra:plot');
  assert.throws(() => moveDependency(added, 'none', 'run', 'group:dev'), /no dependency/);
});

test('the programs of a project are those it installs, its packages with a __main__.py and its main.py', () => {
  const found = programsOf(readPyproject(PROJECT), [
    'main.py',
    'src/atlas_readings/__main__.py',
    'src/atlas_readings/web/__main__.py',
    'tests/helper/__main__.py',
    'src/atlas_readings/cli.py',
  ]);
  assert.deepEqual(
    found.map(one => [one.name, one.kind]),
    [
      ['atlas-readings', 'script'],
      ['atlas_readings', 'module'],
      ['atlas_readings.web', 'module'],
      ['main.py', 'file'],
    ],
  );
  assert.deepEqual(
    found.map(one => wordsOfProgram(one)[0]),
    ['-c', '-m', '-m', 'main.py'],
  );
});

test('the tests of a file are those pytest collects, by its names', () => {
  const source = `
"""def test_in_a_text(): pass"""
import pytest

def helper():
    def test_inside(): ...

@pytest.mark.parametrize(
    "value", [1, 2],
)
def test_values(value,
                other=")"):
    assert value

async def test_waits(): ...

class TestReadings:
    limit = 3
    @pytest.mark.skip(reason="no meter")
    def test_gap(self):
        assert "# not a comment"
    class TestNight:
        def test_low(self): ...
    def helper(self): ...

class Fixture:
    def test_not(self): ...

class Totals(unittest.TestCase):
    def test_sum(self): ...
`;
  assert.deepEqual(
    testsInSource(source).map(one => [one.name, one.line, one.skip]),
    [
      ['test_values', 11, undefined],
      ['test_waits', 15, undefined],
      ['TestReadings::test_gap', 20, 'no meter'],
      ['TestReadings::TestNight::test_low', 23, undefined],
      ['Totals::test_sum', 30, undefined],
    ],
  );
});

test('what mypy and a run of tests said is read by the files and names of the item', () => {
  const errors = typeErrorsIn(
    'note: something\n{"file": "src/a.py", "line": 3, "column": 0, "message": "Wrong", "hint": null, "code": "arg-type", "severity": "error"}\n{"file": "src/a.py", "line": 3, "column": 0, "message": "More", "severity": "note"}\n',
  );
  assert.deepEqual(errors, [
    { severity: 'error', code: 'arg-type', message: 'Wrong', file: 'src/a.py', line: 3, column: 1 },
  ]);
  const [result] = resultsOf(
    {
      results: [
        {
          id: 'tests/test_a.py::test_b[1-x]',
          outcome: 'failed',
          ms: 4,
          message: 'assert 1 == 2',
          stack: '',
          file: '/work/packages/a/tests/test_a.py',
          line: 7,
          output: '',
        },
      ],
      errors: [],
    },
    'packages/a',
    path => path.replace('/work/', ''),
  );
  assert.deepEqual(result, {
    name: 'packages/a/tests/test_a.py::test_b[1-x]',
    outcome: 'failed',
    ms: 4,
    message: 'assert 1 == 2',
    place: 'packages/a/tests/test_a.py:7',
  });
  assert.equal(testOfCase(result.name), 'packages/a/tests/test_a.py::test_b');
});
