/* The ways to work on a drawing and what is chosen for what is drawn next
   (src/tools/adp/knowledge-scribbles/tools-ways.ts): Select, the five pens and the two erasers, and a connection
   line of each route, of which a window has the pen until another is chosen; for each pen the stroke type, the size
   and the colour it draws with, for a line what is at its begin and at its end beside those, and for the area eraser
   how large its circle is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PENS, ROUTES, SIZES } from '../../src/tools/adp/knowledge-scribbles/tools-document';
import {
  AREA_ERASER,
  chooseWay,
  ERASER_SIZES,
  eraserOf,
  isEraser,
  isLine,
  isPen,
  lineLookOf,
  lineWay,
  lookOf,
  routeOfWay,
  SELECT,
  setEraserOf,
  setLineLookOf,
  setLookOf,
  sized,
  STROKE_ERASER,
  unchosen,
  WAY_KEYS,
  WAYS,
} from '../../src/tools/adp/knowledge-scribbles/tools-ways';

test('the ways are Select, the five pens and the two erasers in one group and a connection line of each route in another, each with a name and an icon', () => {
  assert.deepEqual(
    WAYS.map(group => [group.title, group.entries.map(entry => entry.id)]),
    [
      ['Draw', [SELECT, ...PENS, 'eraser', 'area-eraser']],
      ['Connect', ['line:straight', 'line:curve', 'line:angled', 'line:rounded']],
    ],
  );
  const entries = WAYS.flatMap(group => group.entries);
  for (const entry of entries) assert.ok(entry.label && entry.icon, `${entry.id} has no name or no icon`);
  assert.deepEqual(
    entries.map(entry => entry.label),
    [
      'Select',
      'Pen',
      'Pencil',
      'Brush',
      'Marker',
      'Highlighter',
      'Stroke eraser',
      'Area eraser',
      'Line',
      'Curved line',
      'Angled line',
      'Rounded line',
    ],
  );
  assert.equal(new Set(entries.map(entry => entry.icon)).size, entries.length, 'two ways have one icon');
  /* the keys: V, P, E and L, said beside the way they choose */
  assert.deepEqual(WAY_KEYS, { v: SELECT, p: 'pen', e: 'eraser', l: 'line:straight' });
  assert.deepEqual(
    entries.filter(entry => entry.key).map(entry => [entry.id, entry.key]),
    [
      [SELECT, 'V'],
      ['pen', 'P'],
      ['eraser', 'E'],
      ['line:straight', 'L'],
    ],
  );
  /* a line of every route is a way, by its route, and nothing else is one */
  assert.deepEqual(
    ROUTES.map(route => lineWay(route)),
    WAYS[1].entries.map(entry => entry.id),
  );
  for (const route of ROUTES) assert.equal(routeOfWay(lineWay(route)), route);
  assert.ok(ROUTES.every(route => isLine(lineWay(route)) && !isPen(lineWay(route))));
  assert.ok(![SELECT, 'pen', 'line', 'line:', 'line:wavy'].some(isLine));
});

test('a connection line is drawn with what is at its begin and at its end, a stroke type, a size and a colour, which are those of every route and which the file may hold', () => {
  const window = unchosen();
  assert.equal(chooseWay(window, 'line:curve'), true);
  assert.equal(window.way, 'line:curve');
  assert.equal(chooseWay(window, 'line:wavy'), false);
  assert.deepEqual(lineLookOf(window, 'line:curve'), {
    route: 'curve',
    begin: 'none',
    end: 'arrow',
    dash: 'solid',
    size: 2,
    colour: 'ink',
  });
  assert.equal(
    setLineLookOf(window, { begin: 'dot', end: 'triangle', dash: 'dotted', size: 4, colour: '#00aaff' }),
    true,
  );
  const drawn = { begin: 'dot', end: 'triangle', dash: 'dotted', size: 4, colour: '#00aaff' };
  for (const route of ROUTES) assert.deepEqual(lineLookOf(window, lineWay(route)), { route, ...drawn });
  /* the pens are as they were */
  assert.deepEqual(lookOf(window, 'pen'), { pen: 'pen', dash: 'solid', size: 2, colour: 'ink' });
  /* what the file may not hold is not taken, and what is there already changes nothing */
  assert.equal(setLineLookOf(window, { end: 'feather' as never }), false);
  assert.equal(setLineLookOf(window, { size: 0.1 }), false);
  assert.equal(setLineLookOf(window, { colour: 'mauve' }), false);
  assert.equal(setLineLookOf(window, { end: 'triangle' }), false);
  assert.deepEqual(lineLookOf(window, 'line:straight'), { route: 'straight', ...drawn });
  /* a size goes a step up and down as a pen's does */
  assert.equal(sized(window, 'line:angled', 1), true);
  assert.equal(lineLookOf(window, 'line:rounded').size, 6);
  assert.equal(sized(window, 'line:angled', -1), true);
  assert.equal(sized(window, 'line:angled', -1), true);
  assert.equal(lineLookOf(window, 'line:straight').size, 3);
  assert.equal(lookOf(window, 'pen').size, 2);
});

test('a window has the pen until another way is chosen, and a way that is none is not chosen', () => {
  const window = unchosen();
  assert.equal(window.way, 'pen');
  assert.equal(chooseWay(window, 'marker'), true);
  assert.equal(window.way, 'marker');
  assert.equal(chooseWay(window, 'marker'), false, 'the way that is chosen is chosen again');
  assert.equal(chooseWay(window, 'crayon'), false);
  assert.equal(window.way, 'marker');
  assert.equal(chooseWay(window, SELECT), true);
  assert.ok(!isPen(window.way));
  assert.ok(PENS.every(isPen));
  /* another window has its own */
  assert.equal(unchosen().way, 'pen');
});

test('each pen draws with a stroke type, a size and a colour of its own, which the file may hold', () => {
  const window = unchosen();
  assert.deepEqual(lookOf(window, 'pen'), { pen: 'pen', dash: 'solid', size: 2, colour: 'ink' });
  for (const pen of PENS) {
    const look = lookOf(window, pen);
    assert.equal(look.pen, pen);
    assert.ok((SIZES as readonly number[]).includes(look.size), `${pen} starts at a size that is not offered`);
  }
  assert.equal(lookOf(window, 'highlighter').colour, 'yellow');
  assert.equal(setLookOf(window, 'marker', { dash: 'dashed', size: 12, colour: '#00aaff' }), true);
  assert.deepEqual(lookOf(window, 'marker'), { pen: 'marker', dash: 'dashed', size: 12, colour: '#00aaff' });
  /* the other pens are as they were */
  assert.deepEqual(lookOf(window, 'pen'), { pen: 'pen', dash: 'solid', size: 2, colour: 'ink' });
  /* what the file may not hold is not taken, and what is there already changes nothing */
  assert.equal(setLookOf(window, 'marker', { size: 0.1 }), false);
  assert.equal(setLookOf(window, 'marker', { colour: 'mauve' }), false);
  assert.equal(setLookOf(window, 'marker', { colour: '#00AAFF' }), false);
  assert.equal(setLookOf(window, 'marker', { size: 12 }), false);
  assert.deepEqual(lookOf(window, 'marker'), { pen: 'marker', dash: 'dashed', size: 12, colour: '#00aaff' });
});

test('a size goes a step up and a step down through the sizes that are offered, and stops at the first and the last', () => {
  const window = unchosen();
  const walked: number[] = [];
  setLookOf(window, 'pen', { size: 1 });
  assert.equal(sized(window, 'pen', -1), false);
  do walked.push(lookOf(window, 'pen').size);
  while (sized(window, 'pen', 1));
  assert.deepEqual(walked, [...SIZES]);
  assert.equal(sized(window, 'pen', 1), false);
  assert.equal(sized(window, 'pen', -1), true);
  assert.equal(lookOf(window, 'pen').size, 16);
  /* a size between two steps goes to the nearest step that way */
  setLookOf(window, 'pen', { size: 5 });
  sized(window, 'pen', 1);
  assert.equal(lookOf(window, 'pen').size, 6);
  setLookOf(window, 'pen', { size: 5 });
  sized(window, 'pen', -1);
  assert.equal(lookOf(window, 'pen').size, 4);
});

test('the two erasers are ways: the stroke eraser has a circle of one size, and the area eraser one of six that goes a step up and down and stops at the first and the last', () => {
  assert.deepEqual([STROKE_ERASER, AREA_ERASER], ['eraser', 'area-eraser']);
  assert.ok([STROKE_ERASER, AREA_ERASER].every(way => isEraser(way) && !isPen(way) && !isLine(way)));
  assert.ok(![SELECT, 'pen', 'line:straight', 'erasers', ''].some(isEraser));
  assert.deepEqual(ERASER_SIZES, [8, 16, 24, 40, 64, 96]);
  const window = unchosen();
  /* neither is the eraser of a way that is none */
  assert.equal(eraserOf(window, SELECT), null);
  assert.equal(eraserOf(window, 'pen'), null);
  assert.equal(eraserOf(window, 'line:curve'), null);
  /* the stroke eraser takes strokes whole, under a circle that is as small as the smallest */
  assert.equal(chooseWay(window, STROKE_ERASER), true);
  assert.equal(window.way, 'eraser');
  assert.deepEqual(eraserOf(window, STROKE_ERASER), { whole: true, size: 8 });
  assert.equal(sized(window, STROKE_ERASER, 1), false);
  assert.deepEqual(eraserOf(window, STROKE_ERASER), { whole: true, size: 8 });
  /* the area eraser starts at 24, and takes a size that is one of the six */
  assert.equal(chooseWay(window, AREA_ERASER), true);
  assert.deepEqual(eraserOf(window, AREA_ERASER), { whole: false, size: 24 });
  assert.equal(setEraserOf(window, 64), true);
  assert.equal(setEraserOf(window, 64), false, 'the size it has is taken again');
  assert.equal(setEraserOf(window, 50), false);
  assert.equal(setEraserOf(window, Number.NaN), false);
  assert.equal(eraserOf(window, AREA_ERASER)?.size, 64);
  const walked: number[] = [];
  setEraserOf(window, 8);
  assert.equal(sized(window, AREA_ERASER, -1), false);
  do walked.push(eraserOf(window, AREA_ERASER)!.size);
  while (sized(window, AREA_ERASER, 1));
  assert.deepEqual(walked, [...ERASER_SIZES]);
  assert.equal(sized(window, AREA_ERASER, 1), false);
  assert.equal(sized(window, AREA_ERASER, -1), true);
  assert.equal(eraserOf(window, AREA_ERASER)?.size, 64);
  /* Select has no size, the pens are as they were, and another window has its own */
  assert.equal(sized(window, SELECT, 1), false);
  assert.deepEqual(lookOf(window, 'pen'), { pen: 'pen', dash: 'solid', size: 2, colour: 'ink' });
  assert.equal(eraserOf(unchosen(), AREA_ERASER)?.size, 24);
});
