/* What a Node.js project offers the agent and the Problems: the agent reads the package in words and changes its
   fields, scripts and dependencies through the same changes the designer makes, every parameter typed; the checks say
   what is wrong on its line. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { agent } from '../service/agent/agent';
import { checks } from '../service/checks/checks';
import { readPackageJson } from '../../../../libraries/library-nodejs/0.0.1/public';
import { present } from '../../../../../core/platform/present';

const run = (doc: string, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};

test('every function says what it does and asks for typed values, never a text of JSON', () => {
  assert.equal(agent.functions.length, 5);
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
    for (const [name, parameter] of Object.entries(one.parameters.properties)) {
      assert.notEqual((parameter as { type?: string }).type, 'object', `${one.name}.${name}`);
    }
  }
});

test('the agent reads the package and changes its fields, scripts and dependencies', () => {
  assert.match(agent.describe(newExampleFile('grid')), /^A Node\.js project\./);
  assert.match(agent.describe('{'), /cannot be read/);
  const named = present(
    run(newEmptyFile('grid'), 'set_package_field', { field: 'description', value: 'The grid' }).document,
    "run(newEmptyFile('grid'), 'set_package_field', { field: '...",
  );
  assert.equal(readPackageJson(named).description, 'The grid');
  const scripted = present(
    run(named, 'set_script', { script: 'test', command: 'node --test' }).document,
    "run(named, 'set_script', { script: 'test', command: 'node...",
  );
  const unscripted = present(
    run(scripted, 'remove_script', { script: 'test' }).document,
    "run(scripted, 'remove_script', { script: 'test' }).document",
  );
  assert.equal(readPackageJson(unscripted).scripts.length, readPackageJson(named).scripts.length);
  const depends = present(
    run(unscripted, 'set_dependency', { dependency: '@atlas/outage-library', versions: '*' }).document,
    "run(unscripted, 'set_dependency', { dependency: '@atlas/o...",
  );
  assert.deepEqual(
    readPackageJson(depends).dependencies.map(one => [one.name, one.range, one.dev]),
    [['@atlas/outage-library', '*', false]],
  );
});

test('the checks say what is wrong, where', () => {
  assert.deepEqual(checks({ text: newExampleFile('grid') }), []);
  const found = checks({ text: '{\n  "scripts": { "start": 3 }\n}' });
  assert.ok(Array.isArray(found));
  assert.ok(
    found.some(
      (one: string | { severity: string; line: number }) =>
        typeof one !== 'string' && one.severity === 'error' && one.line === 2,
    ),
  );
});
