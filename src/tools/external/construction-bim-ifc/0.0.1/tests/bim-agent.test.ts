/* The agent and a BIM model: it builds a small house with parameters, a type and an opening, reads what it made, and is
   told in words what cannot be; the checks say what is wrong with its line. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import type { AgentFunction } from '../../../../../core/platform/service/agent';
import { emptyModel, exampleModel } from '../document';
import { elementsOf } from '../format/elements';
import { modelOf } from '../format/file';
import { agent } from '../service/agent/agent';
import { checks as checked } from '../service/checks/checks';

type Args = Parameters<AgentFunction<string>['run']>[1];
const run = (text: string, name: string, args: Args): { text: string; said: string; made: string } => {
  const done = present(
    agent.functions.find(one => one.name === name),
    name,
  ).run(agent.read(text), args, {});
  const { said } = done;
  return {
    text: done.document === undefined ? text : agent.write(done.document, text),
    said,
    made: /^Made (\S+)/.exec(said)?.[1] ?? '',
  };
};

test('the agent builds a house that follows its parameters', async () => {
  let text = emptyModel('Cabin');
  const does = (name: string, args: Args): string => {
    const done = run(text, name, args);
    text = done.text;
    return done.made;
  };
  does('set_parameter', { parameter: 'WallHeight', value: 2.6 });
  const type = does('add_type', { kind: 'wall', name: 'Log wall' });
  does('set_type_measure', { type, measure: 'Height', formula: 'WallHeight' });
  const wall = does('add_wall', { start: { x: 0, y: 0 }, end: { x: 5, y: 0 }, name: 'Front', type });
  does('add_wall', { start: { x: 5, y: 0 }, end: { x: 5, y: 4 }, name: 'Side', type });
  const door = does('add_opening', { kind: 'door', wall, along: 2.5, name: 'Door' });
  const upper = does('add_storey', { name: 'Loft', elevation: 2.6 });
  does('set_elevation', { storey: upper, formula: 'WallHeight' });
  does('set_parameter', { parameter: 'WallHeight', value: 3 });
  assert.match(agent.describe(agent.read(text)), /Storey \d+ "Loft" at 3 m \(=WallHeight\)/);
  const elements = elementsOf(modelOf(text));
  assert.equal(elements.length, 3);
  assert.equal(elements.find(one => one.id === wall)?.dims.Height, 3);
  assert.equal(elements.find(one => one.id === door)?.host, wall);
  assert.match(run(text, 'read_element', { element: wall }).said, /Wall \(IfcWall\) "Front": .*Height 3/);
  assert.deepEqual(await checked({ text }), []);

  /* a wall is removed with the door that is in it */
  does('remove_elements', { elements: [wall] });
  assert.deepEqual(
    elementsOf(modelOf(text)).map(one => one.name),
    ['Side'],
  );
});

test('the agent is told in words what cannot be', () => {
  const text = exampleModel('House');
  assert.throws(() => run(text, 'read_element', { element: '99999' }), /Nothing in the model has the id 99999/);
  assert.throws(() => run(text, 'set_measure', { element: '1', measure: 'Height' }), /a value or a formula/);
  assert.throws(() => run(text, 'set_parameter', { parameter: 'A', formula: 'B + 1' }), /there is no parameter B/);
});

test('the checks say what is wrong with its line', async () => {
  const text = exampleModel('House');
  const broken = text.replace(/IFCPROJECT\(/, 'IFCPROJECTS(');
  const found = (await checked({ text: broken })).map(one => (typeof one === 'string' ? { message: one } : one));
  assert.ok(found.length > 0);
  assert.equal(
    found.find(one => one.message.includes('IFCPROJECTS'))?.line,
    broken.split('\n').findIndex(line => line.includes('IFCPROJECTS(')) + 1,
  );
});

test('a property and a material are set of an object, and not of a part of its shape', () => {
  const text = exampleModel('House');
  const model = modelOf(text);
  const direction = present(
    [...model.entities.values()].find(one => one.type === 'IfcDirection'),
    'a direction',
  );
  const set = { set: 'Pset_X', property: 'Color', text: 'red' };
  assert.throws(() => run(text, 'set_property', { element: direction.id, ...set }), /is an IfcDirection, a part of/);
  const material = run(text, 'add_material', { name: 'Brick' });
  assert.throws(
    () => run(material.text, 'assign_material', { elements: [direction.id], material: material.made }),
    /is an IfcDirection/,
  );
  const wall = present(elementsOf(model)[0], 'an element');
  assert.match(run(text, 'set_property', { element: wall.id, ...set }).text, /Pset_X/);
});
