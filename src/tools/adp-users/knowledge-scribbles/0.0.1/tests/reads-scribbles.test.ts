/* What keeps Scribbles from reading a drawing: every type of object a file holds, and the primitives it has. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addPrimitive,
  primitiveOf,
  primitives,
  removePrimitive,
  spelled,
} from '../../../../libraries/library-shapes/0.0.1/public';
import { reads } from '../client/reads';
import { newExampleFile } from '../disk/starter';
import { present } from '../../../../../core/platform/present';

test('Scribbles reads a drawing of every type of object a file holds', () => {
  const stroke = { id: 'a000000001', type: 'stroke', order: 1, x: 0, y: 0, width: 4, height: 0, points: [0, 0, 4, 0] };
  const shape = { id: 'a000000002', type: 'shape', order: 2, x: 0, y: 0, width: 9, height: 9, primitive: 'basic/star' };
  const line = { id: 'a000000004', type: 'line', order: 4, from: { x: 0, y: 0 }, to: { x: 9, y: 9 } };
  assert.equal(reads({ objects: [] }), undefined);
  assert.equal(reads({ objects: [stroke, { ...stroke, id: 'a000000003' }] }), undefined);
  assert.equal(reads(newExampleFile()), undefined);
  assert.equal(reads({ objects: [stroke, shape, line] }), undefined);
  const text = { id: 'a000000005', type: 'text', order: 5, x: 0, y: 0, text: 'a' };
  const memo = { ...text, id: 'a000000006', form: 'memo', width: 80, height: 40 };
  assert.equal(reads({ objects: [stroke, shape, line, text, memo] }), undefined);
  assert.equal(
    reads({
      objects: [
        { ...shape, text: 'a' },
        { ...line, text: 'b' },
      ],
    }),
    undefined,
  );
});

test('Scribbles reads a shape of a primitive it has, and names the first shape of one it has not', () => {
  const shape = { id: 'a000000001', type: 'shape', order: 1, x: 0, y: 0, width: 9, height: 9 };
  for (const primitive of primitives()) {
    assert.equal(reads({ objects: [{ ...shape, primitive: spelled(primitive) }] }), undefined);
  }
  assert.equal(
    reads({
      objects: [
        { ...shape, primitive: 'basic/star' },
        { ...shape, id: 'a000000002', primitive: 'basic/blob' },
        { ...shape, id: 'a000000003', primitive: 'shapes/star' },
      ],
    }),
    'the object "a000000002" is a shape of the primitive "basic/blob", which Scribbles does not have',
  );
  /* one that is handed to the tool is read from then on, and no longer once it is taken out again */
  const blob = { ...present(primitiveOf('basic/star'), "primitiveOf('basic/star')"), id: 'blob', name: 'Blob' };
  addPrimitive(blob);
  try {
    assert.equal(reads({ objects: [{ ...shape, primitive: 'basic/blob' }] }), undefined);
  } finally {
    removePrimitive(blob);
  }
  assert.ok(reads({ objects: [{ ...shape, primitive: 'basic/blob' }] }));
});
