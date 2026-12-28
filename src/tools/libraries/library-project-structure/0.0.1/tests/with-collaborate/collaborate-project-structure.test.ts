/* The canvas of a project's structure shared with others (spec 102): its elements and arrows as objects with ids, a moved
   element the only object that changes, an arrow to an element another took away kept and reported, and Undo of a move. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ordersOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { applied, changeOf, Steps } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { findingsOf, moveElement, removeAll } from '../../operations';
import type { StructureDocument } from '../../document';
import { needsIds, STRUCTURE_LINES, structureDocOf, structureOfLine, structureSharedOf } from '../../figures/objects';
import { leading, nth } from '../../../../../../core/platform/present';

const canvas = (): StructureDocument => ({
  elements: [
    {
      id: 'feeder',
      is: 'type',
      x: 0,
      y: 0,
      width: 200,
      height: 94,
      type: 'Atlas.Feeder',
      form: 'class',
      file: 'Feeder.cs',
    },
    { id: 'watch', is: 'figure', x: 300, y: 0, width: 150, height: 110, figure: 'pattern/observer', label: 'Observer' },
    { id: 'why', is: 'note', x: 0, y: 200, width: 220, height: 140, text: 'Why', colour: 'yellow', author: 'Ana' },
  ],
  relations: [{ id: 'r1', from: 'feeder', to: 'watch', toAnchor: 'left', label: 'subject' }],
});
const sharedOf = (doc: StructureDocument, before?: ReturnType<typeof structureSharedOf>) =>
  structureSharedOf(ordersOf, doc, before);

test('a canvas is its objects and back, and one whose ids cannot be shared gets new ones', () => {
  const shared = sharedOf(canvas());
  assert.deepEqual(structureDocOf(shared), canvas());
  assert.deepEqual(
    shared.objects.map(object => object.id),
    ['e.feeder', 'e.watch', 'e.why', 'r.r1'],
  );
  for (const object of shared.objects) {
    assert.deepEqual(structureOfLine(STRUCTURE_LINES.lineOf(object)), object);
  }
  assert.equal(needsIds(canvas()), false);
  const odd = canvas();
  nth(odd.elements, 1).id = 'the watch';
  nth(odd.relations, 0).to = 'the watch';
  nth(odd.elements, 2).id = 'feeder';
  assert.equal(needsIds(odd), true);
  const given = structureDocOf(sharedOf(odd));
  assert.equal(needsIds(given), false);
  assert.equal(nth(given.relations, 0).to, nth(given.elements, 1).id);
  assert.equal(nth(given.relations, 0).from, 'feeder');
});

test('what a canvas cannot hold is no object', () => {
  const [type, , , arrow] = leading(
    sharedOf(canvas()).objects.map(
      object =>
        JSON.parse(STRUCTURE_LINES.lineOf(object)) as Record<string, unknown> & {
          readonly of: Record<string, unknown>;
        },
    ),
    4,
  );
  assert.ok(structureOfLine(JSON.stringify(type)));
  for (const wrong of [
    { ...type, of: { ...type.of, form: 'gadget' } },
    { ...type, of: { ...type.of, x: '0' } },
    { ...type, of: { ...type.of, script: 'x' } },
    { ...type, id: 'r.feeder' },
    { ...type, t: 'r' },
    { ...arrow, of: { from: 'feeder' } },
    { ...arrow, of: { ...arrow.of, to: 'two words' } },
  ]) {
    assert.equal(structureOfLine(JSON.stringify(wrong)), undefined, JSON.stringify(wrong));
  }
  assert.equal(structureOfLine('{'), undefined);
});

test('a moved element is the only object that changes, and an arrow to one another took away stays and is reported', () => {
  const before = sharedOf(canvas());
  const moved = canvas();
  moveElement(moved, 'watch', 40, 20);
  const change = changeOf(before, sharedOf(moved, before), STRUCTURE_LINES);
  assert.deepEqual(
    change.set.map(object => object.id),
    ['e.watch'],
  );
  const taken = canvas();
  removeAll(taken, ['why']);
  const removal = changeOf(before, sharedOf(taken, before), STRUCTURE_LINES);
  const linked = canvas();
  linked.relations.push({ id: 'r2', from: 'why', to: 'feeder' });
  const addition = changeOf(before, sharedOf(linked, before), STRUCTURE_LINES);
  const both = structureDocOf(applied(applied(before, removal, STRUCTURE_LINES), addition, STRUCTURE_LINES));
  assert.deepEqual(
    both.relations.map(relation => relation.id),
    ['r1', 'r2'],
  );
  assert.deepEqual(
    findingsOf(both).map(finding => finding.id),
    ['r2'],
  );
  /* Undo of the move puts the element back where it was */
  const steps = new Steps(() => 'Ana', STRUCTURE_LINES);
  steps.did('ana', 'Move', before, change);
  const after = applied(before, change, STRUCTURE_LINES);
  const back = steps.undo('ana', after);
  assert.ok('change' in back);
  assert.deepEqual(structureDocOf(applied(after, back.change, STRUCTURE_LINES)), canvas());
});
