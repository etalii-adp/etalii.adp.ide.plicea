/* What a Rust project offers the agent and the Problems: the agent reads the crate in words and changes its fields,
   dependencies and features through the same changes the designer makes, every parameter typed; the checks say what is
   wrong on its line, and a dependency whose folder holds no Cargo.toml. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readCargoToml } from '../../../../libraries/library-rust/0.0.1/public';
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
    [
      'set_package_field',
      'take_from_workspace',
      'set_dependency',
      'remove_dependency',
      'set_feature',
      'remove_feature',
    ],
  );
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
    for (const [name, parameter] of Object.entries(one.parameters.properties ?? {})) {
      assert.notEqual((parameter as { type?: string }).type, 'object', `${one.name}.${name}`);
    }
  }
});

test('a new project is a crate by a name cargo takes', () => {
  assert.equal(readCargoToml(newExampleFile('3 Meter Service!')).package?.fields.name, 'meter-service');
  assert.equal(readCargoToml(newEmptyFile('42')).package?.fields.name, 'crate');
});

test('the agent reads the crate and changes its fields, dependencies and features', () => {
  assert.match(
    agent.describe(newExampleFile('grid')),
    /^A Rust project\.\nPackage grid: version 0\.1\.0, edition 2024\./,
  );
  assert.match(agent.describe('['), /cannot be read/);
  const named = run(newEmptyFile('grid'), 'set_package_field', { field: 'description', value: 'The grid' });
  assert.equal(readCargoToml(named).package?.fields.description, 'The grid');
  const taken = run(named, 'take_from_workspace', { field: 'version' });
  assert.deepEqual(readCargoToml(taken).package?.inherited, ['version']);
  assert.throws(() => run(named, 'take_from_workspace', { field: 'name' }));
  const depends = run(taken, 'set_dependency', { crate: 'meter-readings', path: '../meter-readings' });
  const tested = run(depends, 'set_dependency', { crate: 'proptest', versions: '1', use: 'test' });
  const optional = run(tested, 'set_dependency', { crate: 'serde', from_workspace: true, optional: true });
  assert.deepEqual(
    readCargoToml(optional).dependencies.map(one => [one.name, one.use, one.path || one.version || one.inherited]),
    [
      ['meter-readings', 'run', '../meter-readings'],
      ['serde', 'run', true],
      ['proptest', 'test', '1'],
    ],
  );
  assert.throws(() => run(tested, 'set_dependency', { crate: 'serde', versions: '1', use: 'play' }));
  const featured = run(optional, 'set_feature', { feature: 'text', enables: ['dep:serde'] });
  assert.deepEqual(readCargoToml(featured).findings, []);
  assert.equal(run(featured, 'remove_feature', { feature: 'text' }), optional);
  const less = run(optional, 'remove_dependency', { crate: 'proptest', use: 'test' });
  assert.ok(!readCargoToml(less).dependencies.some(one => one.name === 'proptest'));
});

test('the checks say what is wrong, where', async () => {
  assert.deepEqual(await checks({ text: newExampleFile('grid') }), []);
  const text = `${newExampleFile('grid')}readings = { path = "../readings" }\n`;
  const missing = await checks({ text, beside: () => Promise.resolve(undefined) });
  assert.deepEqual(missing, [
    {
      severity: 'error',
      message: 'readings is looked for in ../readings, which has no Cargo.toml.',
      line: 7,
      column: 1,
    },
  ]);
  assert.deepEqual(
    await checks({ text, beside: path => Promise.resolve(path === '../readings/Cargo.toml' ? '' : undefined) }),
    [],
  );
});
