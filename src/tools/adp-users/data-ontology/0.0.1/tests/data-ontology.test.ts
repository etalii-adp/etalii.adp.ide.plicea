/* An ontology model: what is found wrong in its file, and the entity types it holds, which are items of the hierarchy
   that no file of their own keeps. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { standIn } from '../../../../../../test/support/stand-in';
import { nth, present } from '../../../../../core/platform/present';
import type { Item } from '../../../../ide/ide-hierarchy/0.0.1/service/public';
import type { OntologyDocument } from '../document';
import { checks } from '../service/checks/checks';
import { form } from '../service/inside/inside';

const FILE = {
  entities: {
    meter: { name: 'Meter', attrs: ['id: text', 'place: text', 'note: text'], x: 0, y: 0 },
    grid: { name: 'Grid', attrs: ['id: text'], req: [false], ext: 'Network' },
  },
  relations: [['meter', 'grid', 'feeds']],
};

test('an entity type without its attributes, a relation that is none and one that leads nowhere are found', async () => {
  assert.deepEqual(await checks({ text: '', document: FILE }), []);
  assert.deepEqual(await checks({ text: '', document: { ...FILE, relations: [['meter', 'gone', 'feeds']] } }), [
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

test('the file names the entity types, the document its tool reads does not, and neither loses anything', () => {
  assert.deepEqual(form.heldIn(FILE), [
    { id: 'meter', name: 'Meter', external: false },
    { id: 'grid', name: 'Grid', external: true },
  ]);
  const document = form.read(FILE);
  assert.ok(!('name' in present(document.entities.meter, 'meter')));
  assert.deepEqual(
    form.kept(document, id => (id === 'meter' ? 'Meter' : 'Grid')),
    FILE,
  );
});

test('a new entity type is drawn under the ones that were there, and one that leaves takes its relations along', () => {
  const document = form.read(FILE);
  const one = form.added(document, 'new1', [
    { id: 'meter', fresh: false },
    { id: 'grid', fresh: false },
  ]);
  /* the Meter is 38 high and 19 for each of its three attributes, and 40 are left between them */
  assert.deepEqual(one.entities.new1, { attrs: [], x: 0, y: 38 + 3 * 19 + 40 });
  const two = form.added(one, 'new2', [
    { id: 'meter', fresh: false },
    { id: 'new1', fresh: true },
  ]);
  assert.deepEqual(two.entities.new2, { attrs: [], x: 250, y: 135 });
  const left = form.removed(two, 'grid');
  assert.deepEqual(Object.keys(left.entities), ['meter', 'new1', 'new2']);
  assert.deepEqual(left.relations, []);
});

test('the hierarchy shows what the model says of its entity types', () => {
  const meter = standIn<Item>({ id: 'meter' });
  const grid = standIn<Item>({ id: 'grid' });
  const model = standIn<Item>({ id: 'model', children: [meter, grid] });
  const itemOf = (id: string): Item | undefined => [meter, grid].find(item => item.id === id);
  form.shown(form.read(FILE), model, itemOf);
  assert.equal(model.relations?.length, 1);
  assert.deepEqual(nth(model.relations ?? [], 0).slice(2), ['feeds']);
  /* the first two are required where nobody said */
  assert.deepEqual(meter.required, [true, true, false]);
  assert.deepEqual(grid.required, [false]);
  assert.equal(grid.definedIn, 'Network');
  /* and nothing of it where nothing was written yet */
  form.shown(null as OntologyDocument | null, model, itemOf);
  assert.deepEqual(model.relations, []);
  assert.deepEqual(meter.attributes, []);
});
