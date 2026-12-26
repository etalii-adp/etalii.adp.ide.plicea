/* What a Node.js solution offers the agent and the Problems: the agent reads the solution in words and changes its
   workspaces, package fields, scripts and dependencies through the same changes the designer makes, every parameter
   typed; the checks say what is wrong on its line, and a workspace folder that holds no package.json. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { agent } from '../service/agent/agent';
import { checks as checksOf } from '../service/checks/checks';
import type { Finding } from '../../../../../core/platform/service/statement';
import { readPackageJson } from '../../../../libraries/library-nodejs/0.0.1/public';
import { present } from '../../../../../core/platform/present';

/* the checks' findings, each as a finding with its severity and message */
const checks = async (...args: Parameters<typeof checksOf>): Promise<Finding[]> =>
  (await checksOf(...args)).map(one => (typeof one === 'string' ? { severity: 'error', message: one } : one));

const run = (doc: string, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};

test('every function says what it does and asks for typed values, never a text of JSON', () => {
  assert.deepEqual(
    agent.functions.map(one => one.name),
    [
      'add_workspace',
      'remove_workspace',
      'set_package_field',
      'set_script',
      'remove_script',
      'set_dependency',
      'remove_dependency',
    ],
  );
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
    for (const [name, parameter] of Object.entries(one.parameters.properties ?? {})) {
      assert.notEqual((parameter as { type?: string }).type, 'object', `${one.name}.${name}`);
    }
  }
});

test('the agent adds and takes away workspaces, and sets the fields, scripts and dependencies', () => {
  assert.match(agent.describe(newExampleFile('shop')), /packages\/\*/);
  const one = present(
    run(newEmptyFile('shop'), 'add_workspace', { workspace: './apps/web/' }).document,
    "run(newEmptyFile('shop'), 'add_workspace', { workspace: '...",
  );
  assert.deepEqual(
    readPackageJson(one).workspaces.map(workspace => workspace.path),
    ['apps/web'],
  );
  const two = present(
    run(one, 'add_workspace', { workspace: 'packages/*' }).document,
    "run(one, 'add_workspace', { workspace: 'packages/*' }).do...",
  );
  const fewer = present(
    run(two, 'remove_workspace', { workspace: 'apps/web' }).document,
    "run(two, 'remove_workspace', { workspace: 'apps/web' }).d...",
  );
  assert.deepEqual(
    readPackageJson(fewer).workspaces.map(workspace => workspace.path),
    ['packages/*'],
  );
  const versioned = present(
    run(fewer, 'set_package_field', { field: 'version', value: '2.0.0' }).document,
    "run(fewer, 'set_package_field', { field: 'version', value...",
  );
  assert.equal(readPackageJson(versioned).version, '2.0.0');
  assert.throws(() => run(versioned, 'set_package_field', { field: 'main', value: 'x.js' }));
  const scripted = present(
    run(versioned, 'set_script', { script: 'start', command: 'node src/main.ts' }).document,
    "run(versioned, 'set_script', { script: 'start', command: ...",
  );
  assert.equal(readPackageJson(scripted).scripts.find(one => one.name === 'start')?.command, 'node src/main.ts');
  const depends = present(
    run(scripted, 'set_dependency', {
      dependency: 'typescript',
      versions: '^5.7.2',
      development: true,
    }).document,
    "run(scripted, 'set_dependency', { dependency: 'typescript...",
  );
  assert.deepEqual(
    readPackageJson(depends).dependencies.map(one => [one.name, one.dev]),
    [['typescript', true]],
  );
  const none = present(
    run(depends, 'remove_dependency', { dependency: 'typescript' }).document,
    "run(depends, 'remove_dependency', { dependency: 'typescri...",
  );
  assert.equal(readPackageJson(none).dependencies.length, 0);
});

test('the checks say what is wrong, where, and a workspace folder without a package.json', async () => {
  assert.deepEqual(await checks({ text: newExampleFile('shop') }), []);
  const broken = await checks({ text: '{ "name": "Shop Front", "version": "1" }' });
  assert.ok(broken.length >= 2 && broken.every(one => one.severity === 'warning'));
  const named = present(
    run(newEmptyFile('shop'), 'add_workspace', { workspace: 'apps/web' }).document,
    "run(newEmptyFile('shop'), 'add_workspace', { workspace: '...",
  );
  const missing = await checks({ text: named, beside: () => Promise.resolve(undefined) });
  assert.ok(missing.some(one => one.message.includes('apps/web has no package.json')));
  const there = await checks({ text: named, beside: () => Promise.resolve('{}') });
  assert.ok(!there.some(one => one.message.includes('has no package.json')));
});
