/* The calls of the Python tools with a real Python (../calls.ts, ../debug.ts, ../environment.ts): a workspace of two
   projects is installed into a .venv the first time it is needed, its code is compiled and what cannot run is said on
   its line, and its programs run with what they are given. That much needs Python 3.11 alone, and is left out where it is
   not there. Running tests and debugging bring pytest and debugpy from PyPI, so they run where PYPI is set: tests of
   both projects run with their results by their names, and a program stops at a breakpoint, is read there, steps and runs
   to its end. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import type { ToolCall } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { callsOf } from '../../../../ide/ide-io/0.0.1/service/calls-of';
import { files } from '../../../../ide/ide-io/0.0.1/service/public';
import { loopbackOf, networkOf, processesOf } from '../../../../ide/ide-io/0.0.1/service/processes-of';
import { CONSOLE, type ConsoleTold } from '../../../../ide/ide-console/0.0.1/public';
import { pythonCalls, type Built, type Discovered, type StartedRun, type Tested } from '../public';

const python = (() => {
  try {
    execFileSync('python3', ['-c', 'import sys, venv, ensurepip; sys.exit(sys.version_info < (3, 11))'], {
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
})();
const skip = python ? false : 'needs Python 3.11 with venv';
const skipOnline = skip || (process.env.PYPI ? false : 'needs PyPI (PYPI=1)');

const tool = {
  kind: { called: 'code-python-solution' },
  io: { commands: ['python3', 'python', 'py', 'uv'] },
};
const FILES: Readonly<Record<string, string>> = {
  'pyproject.toml': '[tool.uv.workspace]\nmembers = ["packages/*"]\n',
  'packages/readings/pyproject.toml':
    '[project]\nname = "readings"\nversion = "1.0.0"\nrequires-python = ">=3.11"\ndependencies = []\n',
  'packages/readings/main.py': `import sys


def twice(n):
    doubled = n * 2
    return doubled


if __name__ == "__main__":
    print("result", twice(2), *sys.argv[1:])
`,
  'packages/readings/tests/test_twice.py': `import pytest

from main import twice


@pytest.mark.parametrize("n", [1, 2])
def test_twice(n):
    assert twice(n) == n * 2


def test_fails():
    print("what it wrote")
    assert twice(2) == 5
`,
  'packages/readings/tests/conftest.py':
    'import sys\nfrom pathlib import Path\n\nsys.path.insert(0, str(Path(__file__).parent.parent))\n',
  'packages/loads/pyproject.toml': '[project]\nname = "loads"\nversion = "1.0.0"\ndependencies = []\n',
  'packages/loads/loads/__init__.py': '',
  'packages/loads/loads/__main__.py': 'import loads\n\nprint("loads", loads.__name__)\nraise SystemExit(3)\n',
  'packages/loads/test_loads.py':
    'import unittest\n\n\nclass Loads(unittest.TestCase):\n    @unittest.skip("later")\n    def test_later(self): ...\n\n    def test_now(self): ...\n',
};

let root = '';
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'plicea-python-'));
  for (const [path, text] of Object.entries(FILES)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
});
after(() => rm(root, { recursive: true, force: true }));

/* what the pages are told, and who waits for the end of a program */
const pushed: Array<{ topic: string; body: unknown }> = [];
let ended: () => void = () => undefined;
const host: ToolServiceHost = {
  item: 'item',
  project: 'project',
  account: 'account',
  secret: () => Promise.resolve(undefined),
  setting: () => Promise.resolve(undefined),
  /* pip, which every Python has, whether uv is there or not */
  settingOf: (_, key) => Promise.resolve(key === 'installer' ? 'pip' : undefined),
  kept: () => Promise.resolve(null),
  keep: () => Promise.resolve(undefined),
  forget: () => Promise.resolve(undefined),
  push: (topic, body) => {
    pushed.push({ topic, body });
    if (topic === 'exited') {
      ended();
    }
  },
  offered: { ownComputer: true, online: false, processes: true, network: true },
  get where() {
    return { root, file: join(root, 'pyproject.toml') };
  },
  io: one => ({
    home: tmpdir(),
    files,
    run: processesOf(one).run,
    start: processesOf(one).start,
    locate: processesOf(one).locate,
    ask: networkOf(one).ask,
    ...callsOf(one),
    connect: loopbackOf(one).connect,
  }),
};
const calls = pythonCalls(tool, { solution: true });
const call = <T>(name: string, args: Record<string, unknown> = {}): Promise<T> => {
  const one = calls[name] as ToolCall<Record<string, unknown>, T>;
  return Promise.resolve(one.run(args, host));
};

test(
  'a workspace is installed the first time, and compiled: what cannot run is said on its line',
  { skip },
  async () => {
    const good = await call<Built>('compile');
    assert.deepEqual([good.ok, good.diagnostics], [true, []], good.tail);
    assert.match(good.tail, /-m venv \.venv/);
    assert.match(good.tail, /Compiled 6 Python files\./);
    assert.match(await readFile(join(root, '.venv', 'pyvenv.cfg'), 'utf8'), /version/);
    await writeFile(join(root, 'packages/loads/broken.py'), 'def broken(:\n    pass\n');
    const bad = await call<Built>('compile');
    await rm(join(root, 'packages/loads/broken.py'));
    assert.equal(bad.ok, false);
    assert.doesNotMatch(bad.tail, /-m venv/);
    assert.deepEqual(
      bad.diagnostics.map(one => [one.severity, one.code, one.file, one.line]),
      [['error', 'SyntaxError', 'packages/loads/broken.py', 1]],
    );
  },
);

test('a program runs with what it is given, told line by line, and to its end for the agent', { skip }, async () => {
  const end = new Promise<void>(done => (ended = done));
  const started = await call<StartedRun>('run', {
    program: 'main.py',
    project: 'packages/readings/pyproject.toml',
    arguments: ['of', 'two words'],
  });
  await end;
  assert.deepEqual(
    pushed.filter(one => one.topic === 'exited').map(one => one.body),
    [{ run: started.run, code: 0 }],
  );
  const told = pushed.filter(one => one.topic === CONSOLE).map(one => one.body as ConsoleTold);
  const written = told.filter(one => one.about.id === started.run);
  assert.deepEqual(written.flatMap(one => one.lines.map(line => line.text)).slice(1), ['result 4 of two words']);
  assert.deepEqual([written.at(-1)?.about.state, written.at(-1)?.about.code], ['ended', 0]);
  const compiled = told.filter(one => one.about.key === 'compile').flatMap(one => one.lines.map(line => line.text));
  assert.ok(compiled.includes('Compiled 6 Python files.'), compiled.join('\n'));
  assert.ok(
    compiled.some(line => line.startsWith('packages/loads/broken.py:1: error: ')),
    compiled.join('\n'),
  );
  assert.ok(!compiled.some(line => line.includes('@plicea-python@')), 'what a script tells the tools is not shown');
  const ran = JSON.stringify(await call('run_program', { program: 'loads', project: 'packages/loads' }));
  assert.match(ran, /loads loads/);
  assert.match(ran, /3/);
  await assert.rejects(
    call('run', { program: 'none', project: 'packages/loads' }),
    /no program called none: it has loads/,
  );
});

test('the tests of every project are found in its files', { skip }, async () => {
  const { projects } = await call<Discovered>('discover');
  assert.deepEqual(
    projects.map(one => [one.path, one.name, one.tests.map(each => each.fullName)]),
    [
      [
        'packages/loads/pyproject.toml',
        'loads',
        ['Loads::test_later', 'Loads::test_now'].map(one => `packages/loads/test_loads.py::${one}`),
      ],
      [
        'packages/readings/pyproject.toml',
        'readings',
        ['test_twice', 'test_fails'].map(one => `packages/readings/tests/test_twice.py::${one}`),
      ],
    ],
  );
});

test('the tests run with pytest, all of them and those named', { skip: skipOnline }, async () => {
  const all = await call<Tested>('test');
  assert.equal(all.ok, false);
  assert.deepEqual(
    all.run.results.map(one => [one.name, one.outcome]),
    [
      ['packages/loads/test_loads.py::Loads::test_later', 'skipped'],
      ['packages/loads/test_loads.py::Loads::test_now', 'passed'],
      ['packages/readings/tests/test_twice.py::test_twice[1]', 'passed'],
      ['packages/readings/tests/test_twice.py::test_twice[2]', 'passed'],
      ['packages/readings/tests/test_twice.py::test_fails', 'failed'],
    ],
    all.tail,
  );
  const failed = all.run.results.find(one => one.outcome === 'failed');
  assert.match(failed?.message ?? '', /assert 4 == 5/);
  assert.equal(failed?.place, 'packages/readings/tests/test_twice.py:13');
  assert.match(failed.output ?? '', /what it wrote/);
  assert.equal(all.run.results[0]?.message, 'later');
  const some = await call<Tested>('test', { tests: ['packages/readings/tests/test_twice.py::test_twice'] });
  assert.deepEqual([some.ok, some.run.passed, some.run.results.length], [true, 2, 2], some.tail);
  /* a file that cannot be read is a problem of that file */
  await writeFile(join(root, 'packages/loads/test_broken.py'), 'import nowhere\n');
  const broken = await call<Tested>('test');
  await rm(join(root, 'packages/loads/test_broken.py'));
  assert.deepEqual(
    broken.diagnostics.map(one => [one.file, one.line]),
    [['packages/loads/test_broken.py', 1]],
    broken.tail,
  );
  assert.match(broken.diagnostics[0]?.message ?? '', /nowhere/);
});

test('a program stops at its breakpoint, is read there, steps and runs to its end', { skip: skipOnline }, async () => {
  const started = await call<string>('debug_start', {
    program: 'main.py',
    project: 'packages/readings/pyproject.toml',
    arguments: ['debugged'],
    breakpoints: [{ file: 'packages/readings/main.py', lines: [6] }],
    seconds: 120,
  });
  const session = /session (\w+)/.exec(started)?.[1] ?? '';
  assert.ok(session, started);
  assert.match(started, /stopped \(breakpoint\)/, started);
  assert.match(started, /main\.py:6/, started);
  assert.match(await call<string>('debug_variables', { session }), /- doubled \(int\) = 4/);
  assert.match(await call<string>('debug_evaluate', { session, expression: 'n * 10' }), /= 20$/);
  const stepped = await call<string>('debug_step', { session, how: 'out', seconds: 60 });
  assert.match(stepped, /main\.py:10/, stepped);
  const over = await call<string>('debug_continue', { session, seconds: 60 });
  assert.match(over, /The program ended/, over);
  assert.match(over, /result 4 debugged/, over);
});
