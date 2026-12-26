/* What a Python solution offers the agent and the Problems: the agent reads the workspace in words and changes its
   members and the packages of its groups through the same changes the designer makes, every parameter typed; the checks
   say what is wrong on its line, and a member that holds no pyproject.toml. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Finding } from '../../../../../core/platform/service/statement';
import { readPyproject } from '../../../../libraries/library-python/0.0.1/public';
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
const membersOf = (doc: string): string[] | undefined =>
  readPyproject(doc).workspace?.members.map(member => member.path);

test('every function says what it does and asks for typed values, never a text of TOML', () => {
  assert.deepEqual(
    agent.functions.map(one => one.name),
    ['add_member', 'remove_member', 'set_dependency', 'move_dependency', 'remove_dependency'],
  );
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
    for (const [name, parameter] of Object.entries(one.parameters.properties ?? {})) {
      assert.notEqual((parameter as { type?: string }).type, 'object', `${one.name}.${name}`);
    }
  }
});

test('the agent adds and takes away members, and sets the packages of a group', () => {
  assert.match(agent.describe(newExampleFile('forecast')), /packages\/\*/);
  assert.match(agent.describe('['), /cannot be read/);
  const one = run(newEmptyFile('forecast'), 'add_member', { folder: './packages/readings/' });
  const two = run(one, 'add_member', { folder: 'tools/*' });
  const fewer = run(two, 'remove_member', { folder: 'packages/readings' });
  assert.deepEqual([one, two, fewer].map(membersOf), [
    ['packages/readings'],
    ['packages/readings', 'tools/*'],
    ['tools/*'],
  ]);
  const typed = run(fewer, 'set_dependency', { package: 'mypy', use: 'group:dev', versions: '>=1.13' });
  assert.deepEqual(
    readPyproject(typed).dependencies.map(dependency => [dependency.name, dependency.use, dependency.versions]),
    [
      ['pytest', 'group:dev', '>=8'],
      ['mypy', 'group:dev', '>=1.13'],
    ],
  );
  assert.equal(run(typed, 'remove_dependency', { package: 'mypy', use: 'group:dev' }), fewer);
});

test('the checks say what is wrong, where, and a member without a pyproject.toml', async () => {
  assert.deepEqual(await checks({ text: newExampleFile('forecast') }), []);
  assert.deepEqual(await checks({ text: newEmptyFile('forecast') }), []);
  const project = await checks({ text: '[project]\nname = "one"\nversion = "1.0"\n' });
  assert.deepEqual([project[0]?.severity, project[0]?.message.includes('of one project')], ['warning', true]);
  const named = run(newEmptyFile('forecast'), 'add_member', { folder: 'packages/readings' });
  const missing = await checks({ text: named, beside: () => Promise.resolve(undefined) });
  assert.deepEqual(
    missing.map(one => [one.severity, one.line, one.message]),
    [['error', 2, 'The member packages/readings has no pyproject.toml.']],
  );
  const asked: string[] = [];
  const there = await checks({
    text: named,
    beside: path => {
      asked.push(path);
      return Promise.resolve('');
    },
  });
  assert.deepEqual([there, asked], [[], ['packages/readings/pyproject.toml']]);
});
