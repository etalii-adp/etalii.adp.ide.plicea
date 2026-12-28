/* The shapes and texts of a Scribbles drawing as Link lists and updates them (service/items/items.ts): by id and text,
   and a new id carried to the ends of the lines attached to the object. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { items } from '../service/items/items';
import type { ScribblesObject } from '../document';
import { present } from '../../../../../core/platform/present';
import { standIn } from '../../../../../../test/support/stand-in';

const objects = [
  {
    id: 'a000000001',
    type: 'shape',
    order: 1,
    primitive: 'basic/rectangle',
    x: 0,
    y: 0,
    width: 120,
    height: 80,
    text: 'Gateway',
  },
  { id: 'a000000002', type: 'shape', order: 2, primitive: 'basic/rectangle', x: 300, y: 0, width: 120, height: 80 },
  { id: 'a000000003', type: 'text', order: 3, x: 0, y: 200, text: 'Note this' },
  {
    id: 'a000000004',
    type: 'line',
    order: 4,
    from: { object: 'a000000001', x: 0, y: 0 },
    to: { object: 'a000000002', x: 9, y: 9 },
    text: 'calls',
  },
] as ScribblesObject[];
const DOC = standIn<Parameters<typeof items.items>[0]>({
  identity: { id: 'x', name: 'Sketch', kind: 'adp/knowledge-scribbles@0.0.1' },
  drawing: { objects },
});

test('a drawing lists the shapes and texts that say something', () => {
  assert.deepEqual(
    items.items(DOC).map(one => [one.key, one.name, one.what]),
    [
      ['a000000001', 'Gateway', 'Shape'],
      ['a000000003', 'Note this', 'Text'],
    ],
  );
});

test('a shape that takes a new id takes it at the ends of its lines too', () => {
  const updated = present(
    items.update(DOC, { key: 'a000000001', newId: 'b000000001', name: 'API gateway' }),
    "items.update(DOC, { key: 'a000000001', newId: 'b000000001...",
  );
  const [shape, , , line] = updated.drawing.objects as Array<{
    id: string;
    text?: string;
    from?: { object?: string };
  }>;
  assert.deepEqual([present(shape, 'shape').id, present(shape, 'shape').text], ['b000000001', 'API gateway']);
  assert.equal(present(present(line, 'line').from, "present(line, 'line').from").object, 'b000000001');
  assert.equal((objects[0] as { id: string }).id, 'a000000001');
  assert.equal(items.update(DOC, { key: 'a000000004', name: 'X' }), undefined, 'a line is not linked');
  assert.ok(items.accepts('a1b2c3d4e5') && !items.accepts('demand'));
});
