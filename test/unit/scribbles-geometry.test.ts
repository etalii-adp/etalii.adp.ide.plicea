/* The geometry of a drawing (src/tools/adp/knowledge-scribbles/tools-geometry.ts): the five pens as data, the stroke
   types as dash patterns of the width that is drawn, the smooth curve through the points of a stroke, the outline of a
   brush, the box around what a drawing holds, the view that has it in sight, and the order objects lie in. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DASHES, PENS, type ScribblesObject } from '../../src/tools/adp/knowledge-scribbles/tools-document';
import {
  boundsOf,
  boxOf,
  brushOutline,
  dashesOf,
  fitted,
  PEN_LOOKS,
  said,
  smoothPath,
  stacked,
} from '../../src/tools/adp/knowledge-scribbles/tools-geometry';

const LIMITS = { least: 0.1, most: 8 };
const stroke = (over: Partial<ScribblesObject> & { id: string }): ScribblesObject =>
  ({ type: 'stroke', order: 0, x: 0, y: 0, width: 10, height: 10, points: [0, 0, 10, 10], ...over }) as ScribblesObject;

test('the five pens are what research R7 says they are', () => {
  assert.deepEqual(Object.keys(PEN_LOOKS), [...PENS]);
  assert.deepEqual(PEN_LOOKS.pen, { times: 1, opacity: 1, ends: 'round' });
  assert.deepEqual(PEN_LOOKS.pencil, { times: 0.6, opacity: 0.7, ends: 'round' });
  assert.deepEqual(PEN_LOOKS.brush, { times: 1, opacity: 1, ends: 'round', outline: true });
  assert.deepEqual(PEN_LOOKS.marker, { times: 2.5, opacity: 1, ends: 'round' });
  assert.deepEqual(PEN_LOOKS.highlighter, { times: 4, opacity: 0.35, ends: 'butt' });
});

test('a stroke type is a dash pattern in multiples of the width that is drawn, and solid is none', () => {
  for (const ends of ['round', 'butt'] as const) {
    assert.equal(dashesOf('solid', 4, ends), undefined);
    for (const dash of DASHES.filter(dash => dash !== 'solid')) {
      const [narrow, wide] = [dashesOf(dash, 2, ends)!, dashesOf(dash, 6, ends)!];
      assert.deepEqual(
        wide.split(' ').map(Number),
        narrow.split(' ').map(part => Number(part) * 3),
        `${dash} with ${ends} ends`,
      );
    }
  }
  /* a dot between round ends is drawn as nothing, as the ends are the dot; with flat ends it is as long as wide */
  assert.equal(dashesOf('dotted', 4, 'round'), '0 8');
  assert.equal(dashesOf('dotted', 4, 'butt'), '4 4');
  assert.equal(dashesOf('dashed', 4, 'round'), '8 12');
  assert.equal(dashesOf('dash-dot', 2, 'butt'), '6 4 2 4');
  /* the four are four patterns */
  assert.equal(new Set(DASHES.map(dash => dashesOf(dash, 4, 'round'))).size, DASHES.length);
});

test('a number is said with two decimals at most', () => {
  assert.equal(said(1), '1');
  assert.equal(said(1.005), '1');
  assert.equal(said(2.345), '2.35');
  assert.equal(said(-0.5), '-0.5');
});

test('the curve of a stroke goes from its first point to its last and bends at each between them', () => {
  assert.equal(smoothPath([]), '');
  /* one point is a line of no length, which round ends draw as a dot */
  assert.equal(smoothPath([3, 4]), 'M3 4L3 4');
  assert.equal(smoothPath([0, 0, 10, 0]), 'M0 0L10 0');
  assert.equal(smoothPath([0, 0, 10, 0, 10, 10]), 'M0 0Q10 0 10 5L10 10');
  assert.equal(smoothPath([0, 0, 10, 0, 10, 10, 0, 10]), 'M0 0Q10 0 10 5Q10 10 5 10L0 10');
});

test('the outline of a brush is closed and as wide at a point as its size times the width there', () => {
  assert.equal(brushOutline([], undefined, 4), '');
  /* a flat line of size 4 reaches 2 above and below, with half a circle at either end */
  assert.equal(brushOutline([0, 0, 20, 0], undefined, 4), 'M0 2L20 2A2 2 0 0 0 20 -2L0 -2A2 2 0 0 0 0 2Z');
  /* one whose widths are 2 reaches 4 */
  assert.equal(brushOutline([0, 0, 20, 0], [2, 2], 4), 'M0 4L20 4A4 4 0 0 0 20 -4L0 -4A4 4 0 0 0 0 4Z');
  /* and one that is wide in the middle bends out there, on both sides */
  assert.equal(
    brushOutline([0, 0, 10, 0, 20, 0], [0.5, 2, 0.5], 4),
    'M0 1Q10 4 15 2.5L20 1A1 1 0 0 0 20 -1Q10 -4 5 -2.5L0 -1A1 1 0 0 0 0 1Z',
  );
  /* one point is a dot as wide as the brush is there */
  assert.equal(brushOutline([5, 5], [1], 4), 'M3 5A2 2 0 1 0 7 5A2 2 0 1 0 3 5Z');
});

test('the box of a stroke is its box and half its line around it, as its pen draws it', () => {
  assert.deepEqual(boxOf(stroke({ id: 'a', size: 4 })), { x: -2, y: -2, width: 14, height: 14 });
  assert.deepEqual(boxOf(stroke({ id: 'a', size: 4, pen: 'marker' })), { x: -5, y: -5, width: 20, height: 20 });
  /* a stroke that is turned a quarter about its middle takes the box of what is turned */
  const turned = boxOf(stroke({ id: 'a', size: 0.5, width: 40, height: 10, rotation: 90 }));
  assert.ok(Math.abs(turned.width - 10.5) < 0.01 && Math.abs(turned.height - 40.5) < 0.01, JSON.stringify(turned));
});

test('the box around a drawing holds every object, and a drawing that holds nothing has none', () => {
  assert.equal(boundsOf([]), undefined);
  const bounds = boundsOf([stroke({ id: 'a', size: 2 }), stroke({ id: 'b', size: 2, x: 100, y: 50 })])!;
  assert.deepEqual(bounds, { x: -1, y: -1, width: 112, height: 62 });
});

test('the view that shows a whole drawing has it in the middle, no closer than 100% and within the limits', () => {
  const room = { width: 800, height: 600 };
  assert.deepEqual(fitted(undefined, room, LIMITS), { x: 0, y: 0, k: 1 });
  /* a small drawing is not zoomed in on */
  const small = fitted({ x: 0, y: 0, width: 100, height: 100 }, room, LIMITS);
  assert.deepEqual(small, { k: 1, x: 350, y: 250 });
  /* a wide one zooms out until it fits between the margins */
  const wide = fitted({ x: -1000, y: 0, width: 3000, height: 100 }, room, LIMITS);
  assert.ok(Math.abs(wide.k - (800 - 64) / 3000) < 1e-9);
  assert.ok(Math.abs(wide.x + 500 * wide.k - 400) < 1e-9);
  /* and no further than the limits say */
  assert.equal(fitted({ x: 0, y: 0, width: 1e6, height: 1e6 }, room, LIMITS).k, LIMITS.least);
});

test('objects lie by their order, and two that have the same by their id', () => {
  const objects = [
    { id: 'b', order: 1 },
    { id: 'c', order: -1 },
    { id: 'a', order: 1 },
    { id: 'd', order: 0 },
  ];
  assert.deepEqual(
    stacked(objects).map(object => object.id),
    ['c', 'd', 'a', 'b'],
  );
  /* the list it was given stays as it was */
  assert.equal(objects[0].id, 'b');
});
