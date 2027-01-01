/* An ontology model: what is found wrong in its file, what changes it, on the page and for the agent, where its entity
   types and relations are drawn, and how two people change one at once. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nth, present } from '../../../../../core/platform/present';
import type { OntologyDocument } from '../document';
import { newExampleFile } from '../disk/starter';
import { form as file } from '../disk/disk';
import { reads } from '../client/reads';
import * as model from '../format/operations';
import { linesOf, placesOf } from '../format/places';
import { agent } from '../service/agent/agent';
import { checks } from '../service/checks/checks';
import { items } from '../service/items/items';

const made = (): OntologyDocument => ({
  entities: {
    meter: { name: 'Meter', attrs: ['id: text', 'place: text', 'note: text'], x: 0, y: 0 },
    grid: { name: 'Grid', attrs: ['id: text'], req: [false], ext: 'Network' },
  },
  relations: [['meter', 'grid', 'feeds']],
});

test('an entity type without its attributes, a relation that is none and one that leads nowhere are found', async () => {
  assert.deepEqual(await checks({ text: '', document: made() }), []);
  assert.deepEqual(await checks({ text: '', document: { ...made(), relations: [['meter', 'gone', 'feeds']] } }), [
    'relations[0][1] names the entity type "gone", which is not there',
  ]);
  const found = await checks({
    text: '',
    document: { entities: { meter: { name: 'Meter' } }, relations: [['meter']] },
  });
  assert.equal(found.length, 2, found.join('\n'));
  assert.deepEqual(await checks({ text: '', document: { entities: [], relations: [] } }), [
    'entities is not an object',
  ]);
});

test('a model that lacks what it is drawn by is not read, and a new one is', () => {
  assert.equal(reads(made()), undefined);
  assert.equal(reads(newExampleFile()), undefined);
  assert.ok(reads({ entities: { meter: { attrs: [] } }, relations: [] }));
  assert.ok(reads({ entities: {}, relations: [['meter', 'grid']] }));
});

test('a file that holds JSON stays JSON, and a new one is YAML', () => {
  const json = JSON.stringify(made(), null, 2);
  const read = file.text.read(json) as OntologyDocument;
  assert.deepEqual(read, made());
  assert.equal(file.text.write(read, json).trim(), json);
  const yaml = file.text.write(made(), '');
  assert.match(yaml, /^entities:\n {2}meter: \{ name: Meter/);
  assert.deepEqual(file.text.read(yaml), made());
});

test('entity types, attributes and relations are added, changed and taken away', () => {
  const doc = made();
  const id = model.addType(doc);
  /* under the others: the Meter is 38 high and 19 for each of its three attributes, and the Grid stands under it */
  assert.equal(present(doc.entities[id], id).name, 'NewType');
  assert.ok((doc.entities[id]?.y ?? 0) > 38 + 3 * 19, 'a new entity type stands on another');
  assert.equal(doc.entities[model.addType(doc)]?.name, 'NewType2');

  assert.equal(model.addAttribute(doc, 'meter', { type: 'date' }), 3);
  /* the first two are required where nobody said, and stay so once somebody says it of another */
  model.setAttribute(doc, 'meter', 3, { name: 'installed: on', required: true });
  assert.deepEqual(
    model.attributesOf(present(doc.entities.meter, 'meter')).map(one => [one.name, one.type, one.required]),
    [
      ['id', 'text', true],
      ['place', 'text', true],
      ['note', 'text', false],
      ['installed  on', 'date', true],
    ],
  );
  model.moveAttribute(doc, 'meter', 3, 0);
  assert.equal(present(doc.entities.meter, 'meter').attrs[0], 'installed  on: date');

  assert.equal(model.relate(doc, 'meter', 'grid', 'feeds'), undefined);
  assert.equal(model.relate(doc, 'grid', 'meter', 'reads'), 1);
  assert.equal(model.relate(doc, id, id, 'contains'), 2);
  assert.equal(linesOf(doc).size, 3);
  const [one, other] = [present(linesOf(doc).get(0), '0'), present(linesOf(doc).get(1), '1')];
  assert.notEqual(one.label.x + one.label.y, other.label.x + other.label.y, 'two relations lie on each other');

  model.removeElements(doc, [model.attributeElement('meter', 0), model.relationElement(0)]);
  assert.deepEqual(present(doc.entities.meter, 'meter').req, [true, true, false]);
  assert.deepEqual(
    doc.relations.map(relation => relation[2]),
    ['reads', 'contains'],
  );
  model.removeElements(doc, [model.typeElement('meter')]);
  assert.deepEqual([Object.keys(doc.entities).length, doc.relations.length], [3, 1]);
});

test('an entity type without a place stands under the others', () => {
  const places = placesOf(made());
  assert.deepEqual(places.get('grid'), { x: 0, y: 38 + 3 * 19 + 40 });
});

const asked = (doc: OntologyDocument, name: string, args: Record<string, unknown>): OntologyDocument => {
  const one = present(
    agent.functions.find(each => each.name === name),
    name,
  );
  return present(one.run(doc, args, undefined as never).document, name);
};
test('the agent writes a model, and is refused what a person could not do either', () => {
  let doc: OntologyDocument = made();
  doc = asked(doc, 'add_entity_type', {
    name: 'Customer',
    attributes: [{ name: 'number', type: 'text', required: true }],
    x: 400,
  });
  doc = asked(doc, 'add_attribute', { entity_type: 'customer', name: 'since', type: 'date' });
  doc = asked(doc, 'set_attribute', { entity_type: 'Customer', attribute: 'since', type: 'datetime' });
  doc = asked(doc, 'add_relation', { from: 'Customer', to: 'Meter', label: 'holds' });
  doc = asked(doc, 'set_relation', { from: 'Customer', to: 'Meter', new_label: 'heldBy', turned: true });
  assert.match(agent.describe(doc), /"Customer" \(id \w+, at 400, \d+\): number: text \(required\); since: datetime/);
  assert.match(agent.describe(doc), /- "Meter" heldBy "Customer"/);
  doc = asked(doc, 'remove_relation', { from: 'Meter', to: 'Customer' });
  doc = asked(doc, 'remove_attribute', { entity_type: 'Customer', attribute: 'number' });
  doc = asked(doc, 'set_entity_type', { entity_type: 'Customer', name: 'Client', defined_in: 'Customer model' });
  const refused: Array<[string, Record<string, unknown>, RegExp]> = [
    ['add_entity_type', { name: 'meter' }, /already/],
    ['add_attribute', { entity_type: 'Client', name: 'city', type: 'text' }, /defined in "Customer model"/],
    ['add_relation', { from: 'Meter', to: 'Grid', label: 'feeds' }, /already/],
    ['remove_relation', { from: 'Grid', to: 'Meter' }, /no such relation/],
    ['remove_entity_type', { entity_type: 'Pole' }, /No entity type is called "Pole"/],
  ];
  for (const [name, args, why] of refused) {
    assert.throws(() => asked(doc, name, args), why);
  }
  doc = asked(doc, 'remove_entity_type', { entity_type: 'Client' });
  assert.deepEqual(doc, made());
});

test('an entity type that took another id or name elsewhere takes its relations along', () => {
  const doc = present(items.update(made(), { key: 'meter', newId: 'm2', name: 'SmartMeter' }), 'the model');
  assert.deepEqual(Object.keys(doc.entities), ['m2', 'grid']);
  assert.equal(doc.entities.m2?.name, 'SmartMeter');
  assert.deepEqual(doc.relations, [['m2', 'grid', 'feeds']]);
  assert.equal(items.update(made(), { key: 'gone', name: 'x' }), undefined);
  assert.equal(nth(items.items(doc), 0).name, 'SmartMeter');
});
