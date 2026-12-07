/* A shape as it is drawn (spec 100, FR-017): the forms of its primitive at the size of its box, with a line that is as
   wide at every size, a fill that can be none, and the colour, size and stroke type of its line. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ScribblesShape } from '../../src/client/tools/adp/knowledge-scribbles/tools-document';
import { dashesOf } from '../../src/client/tools/adp/knowledge-scribbles/tools-geometry';
import { shapeLook } from '../../src/client/tools/adp/knowledge-scribbles/tools-objects.tsx';
import { primitives, spelled } from '../../src/client/tools/adp/knowledge-scribbles/tools-primitives';

const shape = (primitive: string, more: Partial<ScribblesShape> = {}): ScribblesShape => ({
  id: 'a000000001',
  type: 'shape',
  order: 1,
  x: 40,
  y: 30,
  width: 200,
  height: 100,
  primitive,
  ...more,
});

test('a shape that says nothing of its look is the forms of its primitive at its size, in ink, with no fill', () => {
  assert.deepEqual(shapeLook(shape('basic/rectangle')), {
    colour: 'var(--fg)',
    width: 2,
    dashes: undefined,
    forms: [{ form: { is: 'rect', x: 0, y: 0, width: 200, height: 100, rx: 0 }, fill: 'none' }],
  });
  assert.deepEqual(shapeLook(shape('basic/triangle'))?.forms, [
    { form: { is: 'polygon', points: '100,0 200,100 0,100' }, fill: 'none' },
  ]);
});

test('the line of a shape is as wide at every size, and its corners are as round as its shorter side', () => {
  const small = shapeLook(shape('basic/rounded-rectangle', { size: 3, width: 20, height: 10 }));
  const large = shapeLook(shape('basic/rounded-rectangle', { size: 3, width: 2000, height: 1000 }));
  assert.deepEqual([small?.width, large?.width], [3, 3]);
  assert.deepEqual(small?.forms[0].form, { is: 'rect', x: 0, y: 0, width: 20, height: 10, rx: 1.8 });
  assert.deepEqual(large?.forms[0].form, { is: 'rect', x: 0, y: 0, width: 2000, height: 1000, rx: 180 });
});

test('a shape has its fill, of the palette or a value, its line colour, its size and its stroke type', () => {
  const look = shapeLook(shape('basic/ellipse', { fill: 'yellow', colour: 'blue', size: 6, dash: 'dashed' }));
  assert.deepEqual(look, {
    colour: 'var(--blue)',
    width: 6,
    dashes: dashesOf('dashed', 6, 'round'),
    forms: [{ form: { is: 'ellipse', cx: 100, cy: 50, rx: 100, ry: 50 }, fill: 'var(--yellow)' }],
  });
  assert.ok(look?.dashes);
  assert.equal(shapeLook(shape('basic/ellipse', { fill: '#12ab34' }))?.forms[0].fill, '#12ab34');
  assert.equal(shapeLook(shape('basic/ellipse', { fill: 'none' }))?.forms[0].fill, 'none');
  assert.equal(shapeLook(shape('basic/ellipse', { dash: 'dotted', size: 4 }))?.dashes, dashesOf('dotted', 4, 'round'));
});

test('a form takes the fill of its shape, its line colour as its fill, or no fill, as its primitive says', () => {
  /* a warning: its triangle, the line in it, and the dot under the line */
  const warning = shapeLook(shape('symbols/warning', { fill: 'yellow', colour: 'red' }));
  assert.deepEqual(
    warning?.forms.map(part => [part.form.is, part.fill]),
    [
      ['polygon', 'var(--yellow)'],
      ['line', 'none'],
      ['ellipse', 'var(--red)'],
    ],
  );
  /* a lock: its shackle is a line with nothing in it, whatever the fill */
  const lock = shapeLook(shape('symbols/lock', { fill: 'teal' }));
  assert.deepEqual(
    lock?.forms.map(part => [part.form.is, part.fill]),
    [
      ['path', 'none'],
      ['rect', 'var(--teal)'],
      ['ellipse', 'var(--fg)'],
    ],
  );
  /* with no fill only what is filled with the line colour is filled */
  assert.deepEqual(
    shapeLook(shape('symbols/lock'))?.forms.map(part => part.fill),
    ['none', 'none', 'var(--fg)'],
  );
});

test('every primitive is drawn as a shape, and a shape of a primitive the tool has not is not', () => {
  for (const primitive of primitives()) {
    const look = shapeLook(shape(spelled(primitive), { width: primitive.width, height: primitive.height }));
    assert.equal(look?.forms.length, primitive.forms.length, spelled(primitive));
  }
  assert.equal(shapeLook(shape('basic/blob')), undefined);
});
