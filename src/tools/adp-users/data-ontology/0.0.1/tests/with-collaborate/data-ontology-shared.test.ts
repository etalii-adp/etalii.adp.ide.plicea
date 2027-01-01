/* Two people who change one ontology model at once (etalii.adp spec 102): what each changed is an object of its own. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../../core/platform/present';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import type { OntologyDocument } from '../../document';
import { addType, relate, removeElements, setType, typeElement } from '../../format/operations';

const form = present(sharedFormOf('data-ontology'), 'data-ontology');
const shared = (doc: OntologyDocument) => form.sharedOf(doc).objects;

test('each entity type and each relation is an object, and a model is made of them again', () => {
  const doc: OntologyDocument = { entities: {}, relations: [] };
  const [meter, grid] = [addType(doc, { name: 'Meter' }), addType(doc, { name: 'Grid' })];
  relate(doc, meter, grid, 'feeds');
  assert.equal(shared(doc).length, 3);
  assert.deepEqual(form.docOf(form.sharedOf(doc)), doc);

  const was = form.sharedOf(doc);
  const renamed = structuredClone(doc);
  setType(renamed, meter, { name: 'SmartMeter' });
  const lines = (objects: typeof was.objects) => objects.map(object => form.lines.lineOf(object));
  const before = new Set(lines(was.objects));
  const changed = lines(form.sharedOf(renamed, was).objects).filter(line => !before.has(line));
  assert.equal(changed.length, 1, 'a new name changes more than its entity type');

  /* somebody else took the other one away: the relation to it goes with it */
  const less = structuredClone(doc);
  removeElements(less, [typeElement(grid)]);
  const left = form.sharedOf(less, was).objects.map(object => object.id);
  const relation = was.objects.filter(
    object => !left.includes(object.id) && !form.lines.lineOf(object).includes('"Grid"'),
  );
  const merged = form.docOf({ objects: [...form.sharedOf(less, was).objects, ...relation] }) as OntologyDocument;
  assert.deepEqual([Object.keys(merged.entities), merged.relations], [[meter], []]);
});
