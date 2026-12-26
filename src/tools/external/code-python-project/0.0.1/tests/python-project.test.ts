/* What a Python project offers the agent and the Problems: the agent reads the project in words and changes its fields,
   dependencies and programs through the same changes the designer makes, every parameter typed; the checks say what is
   wrong on its line, a dependency whose folder holds no project, and a readme that is not there. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readPyproject } from '../../../../libraries/library-python/0.0.1/public';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { agent } from '../service/agent/agent';
import { checks } from '../service/checks/checks';

/* what a function of the agent leaves of a document */
const run = (doc: string, name: string, args: Record<string, unknown>): string => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  const { document } = one.run(doc, args);
  assert.ok(document !== undefined, name);
  return document;
};

test('every function says what it does and asks for typed values, never a text of TOML', () => {
  assert.deepEqual(
    agent.functions.map(one => one.name),
    ['set_project_field', 'set_dependency', 'move_dependency', 'remove_dependency', 'set_program', 'remove_program'],
  );
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
    for (const [name, parameter] of Object.entries(one.parameters.properties ?? {})) {
      assert.notEqual((parameter as { type?: string }).type, 'object', `${one.name}.${name}`);
    }
  }
});

test('a new project has a name Python packages take', () => {
  assert.equal(readPyproject(newExampleFile('Meter Service!')).fields?.name, 'meter-service');
  assert.equal(readPyproject(newEmptyFile('!')).fields?.name, 'project');
});

test('the agent reads the project and changes its fields, dependencies and programs', () => {
  assert.match(agent.describe(newExampleFile('grid')), /^A Python project\.\n[^]*grid[^]*0\.1\.0/);
  assert.match(agent.describe('['), /cannot be read/);
  const named = run(newEmptyFile('grid'), 'set_project_field', { field: 'description', value: 'The grid' });
  assert.equal(readPyproject(named).fields?.description, 'The grid');
  assert.throws(() => run(named, 'set_project_field', { field: 'name', value: '' }));
  assert.throws(() => run(named, 'set_project_field', { field: 'colour', value: 'blue' }));
  const depends = run(named, 'set_dependency', { package: 'httpx', versions: '>=0.28', extras: ['http2'] });
  const local = run(depends, 'set_dependency', { package: 'atlas-readings', source: 'path', from: '../readings' });
  assert.deepEqual(
    readPyproject(local).dependencies.map(one => [one.name, one.use, one.from || one.versions]),
    [
      ['httpx', 'run', '>=0.28'],
      ['atlas-readings', 'run', '../readings'],
      ['pytest', 'group:dev', '>=8'],
    ],
  );
  assert.throws(() => run(named, 'set_dependency', { package: 'httpx', extras: 'http2' }));
  const moved = run(depends, 'move_dependency', { package: 'httpx', use: 'run', to: 'extra:web' });
  assert.equal(readPyproject(moved).dependencies.find(one => one.name === 'httpx')?.use, 'extra:web');
  assert.equal(run(depends, 'remove_dependency', { package: 'httpx' }), named);
  const program = run(named, 'set_program', { program: 'grid', calls: 'grid.cli:main' });
  assert.deepEqual(
    readPyproject(program).scripts.map(one => [one.name, one.target]),
    [['grid', 'grid.cli:main']],
  );
  assert.throws(() => run(named, 'set_program', { program: 'grid', calls: 'grid main' }));
  assert.equal(readPyproject(run(program, 'remove_program', { program: 'grid' })).scripts.length, 0);
});

test('the checks say what is wrong, where', async () => {
  assert.deepEqual(await checks({ text: newExampleFile('grid') }), []);
  const text = run(newExampleFile('grid'), 'set_dependency', {
    package: 'readings',
    source: 'path',
    from: '../readings',
  });
  const missing = await checks({ text, beside: () => Promise.resolve(undefined) });
  assert.deepEqual(
    missing.map(one => (typeof one === 'string' ? one : one.message)),
    ['readings is looked for in ../readings, which has no pyproject.toml.'],
  );
  const there = (path: string): Promise<string | undefined> =>
    Promise.resolve(path === '../readings/pyproject.toml' ? '' : undefined);
  assert.deepEqual(await checks({ text, beside: there }), []);
  const readme = run(newExampleFile('grid'), 'set_project_field', { field: 'readme', value: 'README.md' });
  assert.deepEqual(
    (await checks({ text: readme, beside: () => Promise.resolve(undefined) })).map(one =>
      typeof one === 'string' ? one : one.message,
    ),
    ['Its readme README.md is not there.'],
  );
});
