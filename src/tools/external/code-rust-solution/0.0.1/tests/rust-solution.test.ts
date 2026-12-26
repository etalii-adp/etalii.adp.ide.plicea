/* What a Rust solution offers the agent and the Problems: the agent reads the workspace in words and changes its
   members, its resolver and what its crates share through the same changes the designer makes, every parameter typed;
   the checks say what is wrong on its line, and a member that holds no Cargo.toml. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Finding } from '../../../../../core/platform/service/statement';
import { readCargoToml } from '../../../../libraries/library-rust/0.0.1/public';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { agent } from '../service/agent/agent';
import { checks as checksOf } from '../service/checks/checks';

/* the checks' findings, each as a finding with its severity and message */
const checks = async (...args: Parameters<typeof checksOf>): Promise<Finding[]> =>
  (await checksOf(...args)).map(one => (typeof one === 'string' ? { severity: 'error', message: one } : one));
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
      'add_member',
      'remove_member',
      'set_resolver',
      'set_shared_field',
      'set_shared_dependency',
      'remove_shared_dependency',
    ],
  );
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
    for (const [name, parameter] of Object.entries(one.parameters.properties ?? {})) {
      assert.notEqual((parameter as { type?: string }).type, 'object', `${one.name}.${name}`);
    }
  }
});

test('the agent adds and takes away members, and sets what the crates share', () => {
  assert.match(agent.describe(newExampleFile('meters')), /Members: crates\/\*\. Resolver: 3\./);
  assert.match(agent.describe('['), /cannot be read/);
  const one = run(newEmptyFile('meters'), 'add_member', { folder: './crates/readings/' });
  const two = run(one, 'add_member', { folder: 'tools/*' });
  const fewer = run(two, 'remove_member', { folder: 'crates/readings' });
  assert.deepEqual(
    [one, two, fewer].map(doc => readCargoToml(doc).workspace?.members.map(member => member.path)),
    [['crates/readings'], ['crates/readings', 'tools/*'], ['tools/*']],
  );
  assert.equal(readCargoToml(run(fewer, 'set_resolver', { resolver: '2' })).workspace?.resolver, '2');
  assert.throws(() => run(fewer, 'set_resolver', { resolver: '9' }));
  const shared = run(fewer, 'set_shared_field', { field: 'edition', value: '2024' });
  assert.equal(readCargoToml(shared).workspace?.fields.edition, '2024');
  assert.throws(() => run(shared, 'set_shared_field', { field: 'name', value: 'meters' }));
  const depends = run(shared, 'set_shared_dependency', { crate: 'serde', versions: '1.0', features: ['derive'] });
  assert.deepEqual(
    readCargoToml(depends).workspace?.dependencies.map(dependency => [dependency.name, dependency.features]),
    [['serde', ['derive']]],
  );
  assert.throws(() => run(shared, 'set_shared_dependency', { crate: 'serde', features: 'derive' }));
  const none = run(depends, 'remove_shared_dependency', { crate: 'serde' });
  assert.equal(readCargoToml(none).workspace?.dependencies.length, 0);
});

test('the checks say what is wrong, where, and a member without a Cargo.toml', async () => {
  assert.deepEqual(await checks({ text: newExampleFile('meters') }), []);
  assert.deepEqual(await checks({ text: newEmptyFile('meters') }), []);
  const crate = await checks({ text: '[package]\nname = "one"\nedition = "2024"\n' });
  assert.match(crate[0]?.message ?? '', /Cargo\.toml of one crate/);
  const named = run(newEmptyFile('meters'), 'add_member', { folder: 'crates/readings' });
  const missing = await checks({ text: named, beside: () => Promise.resolve(undefined) });
  assert.deepEqual(
    missing.map(one => [one.severity, one.line, one.message]),
    [['error', 3, 'The member crates/readings has no Cargo.toml.']],
  );
  const asked: string[] = [];
  const there = await checks({
    text: named,
    beside: path => {
      asked.push(path);
      return Promise.resolve('');
    },
  });
  assert.deepEqual([there, asked], [[], ['crates/readings/Cargo.toml']]);
});
