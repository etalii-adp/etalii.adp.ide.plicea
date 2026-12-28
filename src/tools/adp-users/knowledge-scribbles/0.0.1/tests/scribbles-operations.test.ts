/* The operations of a drawing (src/tools/adp-users/knowledge-scribbles/0.0.1/format/operations.ts): one function a gesture, from a
   drawing to a drawing. A stroke that is drawn gets an id no object of the document has, lies over all others, or
   under them when a highlighter drew it, and is kept as its box and its points counted from it. The look of a stroke
   is changed and its points are left. What is selected, of any types together, is moved, scaled, turned, given
   another look and removed. What is selected is copied as the lines the file would hold, and pasted as new objects
   beside what they are copies of; it is brought to the front, sent to the back and moved one step in the order. A
   gesture that changes nothing gives the drawing it was given. A shape of a primitive is added with its middle at a
   place, at the size the primitive is dropped at for the zoom that shows, and has a fill beside the look of its
   line. A connection line is drawn between two ends, each on an anchor point of a shape or loose; an end is put
   elsewhere; a line has a route, a begin, an end and, as a curve, a bend; and it stays on its shapes when they are
   moved, comes loose when they are removed, and is copied with them or without. The stroke eraser takes every stroke
   its circle came over, and the area eraser what was under it, of strokes alone. A label is added at a place and a
   memo in a box; what one says is changed, and one that says nothing is gone; a shape and a line carry a text of
   their own; a text has a font, a size, a weight, italic, an alignment and a colour; and a label that is scaled has
   another size of its letters, measured by what the caller hands. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { objectLines, objectsOf, readScribbles, writeScribbles } from '../disk/disk';
import type { ScribblesDocument, ScribblesObject, ScribblesShape, ScribblesStroke, ScribblesText } from '../document';
import { primitives, spelled } from '../../../../libraries/library-shapes/0.0.1/public';
import { amongOf, endAt, routeOf } from '../format/geometry';
import type { Measure } from '../format/geometry/erased';
import {
  addLabel,
  addMemo,
  eraseArea,
  eraseStrokes,
  move,
  remove,
  scale,
  setText,
  turn,
} from '../format/operations/move-and-erase';
import { addLine, setBend, setEnd, setEnds, setLook, setRoute, sharedLook } from '../format/operations/looks-and-lines';
import { addShape, addStroke, objectId } from '../format/operations/shapes';
import { backward, copied, cut, duplicate, forward, paste, toBack, toFront } from '../format/operations';
import { leading, nth, present } from '../../../../../core/platform/present';
import { standIn } from '../../../../../../test/support/stand-in';

const EMPTY: ScribblesDocument = { objects: [] };
const KIND = 'adp/knowledge-scribbles@0.0.1';
const IDENTITY = { header: [], id: '0000000000000000000000001', name: 'Sketch', kind: KIND };
const strokes = (doc: ScribblesDocument): ScribblesStroke[] =>
  doc.objects.filter((object): object is ScribblesStroke => object.type === 'stroke');
/* a drawing as its file gives it back */
const written = (doc: ScribblesDocument): ScribblesDocument => {
  const read = readScribbles(writeScribbles(IDENTITY, doc));
  assert.ok('drawing' in read, 'error' in read ? read.error : '');
  return read.drawing;
};

test('a stroke that is drawn is kept as the smallest box around it and its points counted from that box', () => {
  const doc = addStroke(EMPTY, { points: [92, 154.12, 114.5, 150, 153, 159.2, 223.5, 155.5] });
  assert.equal(doc.objects.length, 1);
  const [stroke] = leading(strokes(doc), 1);
  assert.equal(stroke.type, 'stroke');
  assert.deepEqual(
    { x: stroke.x, y: stroke.y, width: stroke.width, height: stroke.height },
    { x: 92, y: 150, width: 131.5, height: 9.2 },
  );
  assert.deepEqual(stroke.points, [0, 4.1, 22.5, 0, 61, 9.2, 131.5, 5.5]);
  /* what has its default is not said, and a pen that is no brush has no widths */
  for (const key of ['pen', 'dash', 'size', 'colour', 'widths', 'rotation'] as const) {
    assert.ok(!(key in stroke), `${key} is said of a stroke that has its default`);
  }
  assert.notEqual(doc, EMPTY);
  assert.equal(EMPTY.objects.length, 0, 'the drawing that was handed is changed');
});

test('a stroke gets an id of ten characters of 0-9 and a-z that no object of the document has', () => {
  let doc = EMPTY;
  for (let i = 0; i < 200; i++) {
    doc = addStroke(doc, { points: [i, i, i + 5, i + 5] });
  }
  const ids = doc.objects.map(object => object.id);
  for (const id of ids) {
    assert.match(id, /^[0-9a-z]{25}$/);
  }
  assert.equal(new Set(ids).size, 200);
  /* an id the document has is not given again, however often it is made */
  const made = ['aaaaaaaaaa', 'aaaaaaaaaa', 'bbbbbbbbbb', 'cccccccccc'];
  const taken = addStroke(EMPTY, { points: [0, 0, 1, 1] }, () => present(made.shift(), 'made.shift()'));
  assert.equal(nth(taken.objects, 0).id, 'aaaaaaaaaa');
  const next = addStroke(taken, { points: [0, 0, 1, 1] }, () => present(made.shift(), 'made.shift()'));
  assert.equal(nth(next.objects, 1).id, 'bbbbbbbbbb');
  assert.deepEqual(made, ['cccccccccc']);
  /* one that is made is the end of an item's id, where it differs most */
  assert.match(objectId([]), /^[0-9a-z]{25}$/);
  assert.notEqual(objectId([]), objectId([]));
});

test('a stroke lies over all others, and a highlighter stroke under them', () => {
  const first = addStroke(EMPTY, { points: [0, 0, 5, 5] });
  assert.equal(nth(first.objects, 0).order, 1);
  const second = addStroke(first, { points: [0, 0, 5, 5], pen: 'marker' });
  assert.equal(nth(second.objects, 1).order, 2);
  const under = addStroke(second, { points: [0, 0, 5, 5], pen: 'highlighter' });
  assert.equal(nth(under.objects, 2).order, 0);
  const lower = addStroke(under, { points: [0, 0, 5, 5], pen: 'highlighter' });
  assert.equal(nth(lower.objects, 3).order, -1);
  const over = addStroke(lower, { points: [0, 0, 5, 5], pen: 'pencil' });
  assert.equal(nth(over.objects, 4).order, 3);
  /* the first of a document under nothing */
  assert.equal(nth(addStroke(EMPTY, { points: [0, 0, 5, 5], pen: 'highlighter' }).objects, 0).order, -1);
  /* the objects there were are the same objects, in the places they had */
  for (let i = 0; i < 4; i++) {
    assert.equal(over.objects[i], lower.objects[i]);
  }
});

test('a stroke says the pen type, stroke type, size and colour it was drawn with where they are not the default', () => {
  const doc = addStroke(EMPTY, { points: [0, 0, 5, 5], pen: 'marker', dash: 'dashed', size: 6, colour: '#ff00aa' });
  const [stroke] = leading(strokes(doc), 1);
  assert.deepEqual(
    { pen: stroke.pen, dash: stroke.dash, size: stroke.size, colour: stroke.colour },
    { pen: 'marker', dash: 'dashed', size: 6, colour: '#ff00aa' },
  );
  const plain = addStroke(EMPTY, { points: [0, 0, 5, 5], pen: 'pen', dash: 'solid', size: 2, colour: 'ink' });
  assert.deepEqual(Object.keys(nth(plain.objects, 0)).sort(), [
    'height',
    'id',
    'order',
    'points',
    'type',
    'width',
    'x',
    'y',
  ]);
});

test('a brush alone keeps the width at each of its points, each a tenth between 0.2 and 2', () => {
  const widths = [1.6, 1.234, 0.05, 3];
  const brush = nth(strokes(addStroke(EMPTY, { points: [0, 0, 5, 5, 9, 9, 20, 4], pen: 'brush', widths })), 0);
  assert.deepEqual(brush.widths, [1.6, 1.2, 0.2, 2]);
  const pen = nth(strokes(addStroke(EMPTY, { points: [0, 0, 5, 5, 9, 9, 20, 4], pen: 'pencil', widths })), 0);
  assert.ok(!('widths' in pen));
  /* a brush nobody timed, and one whose widths are not one a point, is drawn at its size throughout */
  assert.ok(!('widths' in nth(strokes(addStroke(EMPTY, { points: [0, 0, 5, 5], pen: 'brush' })), 0)));
  assert.ok(!('widths' in nth(strokes(addStroke(EMPTY, { points: [0, 0, 5, 5], pen: 'brush', widths: [1] })), 0)));
});

test('a stroke of one point is a dot: a box without a width and a height', () => {
  const [dot] = leading(strokes(addStroke(EMPTY, { points: [40.26, 12] })), 1);
  assert.deepEqual(
    { x: dot.x, y: dot.y, width: dot.width, height: dot.height, points: dot.points },
    { x: 40.3, y: 12, width: 0, height: 0, points: [0, 0] },
  );
  /* a pointer that did not move is a dot as well */
  const [still] = leading(strokes(addStroke(EMPTY, { points: [7, 7, 7, 7, 7.01, 7] })), 1);
  assert.deepEqual(still.points, [0, 0]);
  const [brushed] = leading(strokes(addStroke(EMPTY, { points: [7, 7, 7, 7], pen: 'brush', widths: [1.4, 1.4] })), 1);
  assert.deepEqual([brushed.points, brushed.widths], [[0, 0], [1.4]]);
});

test('a gesture that drew nothing gives the drawing it was given', () => {
  const doc = addStroke(EMPTY, { points: [0, 0, 5, 5] });
  assert.equal(addStroke(doc, { points: [] }), doc);
  assert.equal(addStroke(doc, { points: [3] }), doc);
  assert.equal(addStroke(doc, { points: [3, Number.NaN] }), doc);
});

test('what a stroke is drawn as is what its file gives back', () => {
  let doc = addStroke(EMPTY, { points: [92, 154.1, 114.5, 150, 153, 159.2], pen: 'marker', colour: 'yellow' });
  doc = addStroke(doc, { points: [10, 10, 30, 12, 60, 40], pen: 'brush', size: 8, widths: [1.6, 1.1, 0.4] });
  doc = addStroke(doc, { points: [5, 5], pen: 'highlighter', dash: 'dotted', colour: '#00aaff' });
  assert.deepEqual(written(doc), doc);
});

test('the look of a stroke is changed, and its points, its box and its place in the order are left', () => {
  let doc = addStroke(EMPTY, { points: [0, 0, 5, 5, 20, 3] });
  doc = addStroke(doc, { points: [9, 9, 12, 30] });
  const [first, second] = leading(strokes(doc), 2);
  const looked = setLook(doc, [first.id], { pen: 'marker', dash: 'dash-dot', size: 12, colour: 'teal' });
  const [now, other] = leading(strokes(looked), 2);
  assert.deepEqual(
    { pen: now.pen, dash: now.dash, size: now.size, colour: now.colour },
    { pen: 'marker', dash: 'dash-dot', size: 12, colour: 'teal' },
  );
  assert.equal(now.points, first.points);
  assert.deepEqual([now.id, now.order, now.x, now.y, now.width, now.height], [first.id, 1, 0, 0, 20, 5]);
  assert.equal(other, second, 'a stroke that was not named is another object');
  assert.ok(!('pen' in first), 'the stroke that was handed is changed');
  /* one key leaves the others, and a default is not said */
  const coloured = setLook(looked, [first.id], { colour: 'ink' });
  const [stroke] = coloured.objects;
  assert.deepEqual(
    { pen: stroke?.type === 'stroke' && stroke.pen, has: stroke && 'colour' in stroke },
    { pen: 'marker', has: false },
  );
  assert.deepEqual(written(coloured), coloured);
  /* several at once */
  const both = setLook(doc, [first.id, second.id], { size: 4 });
  assert.deepEqual(
    strokes(both).map(stroke => stroke.size),
    [4, 4],
  );
});

test('a brush keeps its widths while it is a brush, and another pen has none', () => {
  const doc = addStroke(EMPTY, { points: [0, 0, 5, 5, 9, 9], pen: 'brush', widths: [1.6, 1, 0.4] });
  const { id } = nth(doc.objects, 0);
  assert.deepEqual(nth(strokes(setLook(doc, [id], { colour: 'red' })), 0).widths, [1.6, 1, 0.4]);
  const pencil = nth(strokes(setLook(doc, [id], { pen: 'pencil' })), 0);
  assert.ok(!('widths' in pencil));
  assert.deepEqual(written({ objects: [pencil] }), { objects: [pencil] });
});

test('a look that changes nothing gives the drawing it was given', () => {
  const doc = addStroke(EMPTY, { points: [0, 0, 5, 5], pen: 'marker', size: 6 });
  const { id } = nth(doc.objects, 0);
  assert.equal(setLook(doc, [id], {}), doc);
  assert.equal(setLook(doc, [id], { pen: 'marker', size: 6 }), doc);
  assert.equal(setLook(doc, [id], { dash: 'solid', colour: 'ink' }), doc);
  assert.equal(setLook(doc, [], { colour: 'red' }), doc);
  assert.equal(setLook(doc, ['zzzzzzzzzz'], { colour: 'red' }), doc);
  /* a size the file may not hold, and a colour that is none, change nothing */
  assert.equal(setLook(doc, [id], { size: 0.1 }), doc);
  assert.equal(setLook(doc, [id], { size: 65 }), doc);
  assert.equal(setLook(doc, [id], { colour: 'mauve' }), doc);
  assert.equal(setLook(doc, [id], { colour: '#FF00AA' }), doc);
});

/* a drawing with one object of each type, as its file gives it back: a stroke, a shape that is turned, a connection
   line from the shape to a place, a label and a memo */
const MIXED: ScribblesDocument = written({
  objects: [
    { id: 'stroke0001', type: 'stroke', order: 1, x: 10, y: 10, width: 40, height: 20, points: [0, 0, 20, 20, 40, 5] },
    {
      id: 'shape00001',
      type: 'shape',
      order: 2,
      x: 100,
      y: 100,
      width: 100,
      height: 40,
      rotation: 90,
      primitive: 'basic/rounded-rectangle',
      fill: 'blue',
    },
    {
      id: 'line000001',
      type: 'line',
      order: 3,
      from: { object: 'shape00001', anchor: 'right', x: 150, y: 170 },
      to: { x: 300, y: 300 },
      end: 'arrow',
    },
    { id: 'label00001', type: 'text', order: 4, x: 400, y: 20, text: 'North' },
    { id: 'memo000001', type: 'text', order: 5, form: 'memo', x: 400, y: 100, width: 120, height: 80, text: 'To do' },
  ],
});
const ALL = MIXED.objects.map(object => object.id);
const byId = (doc: ScribblesDocument, id: string): ScribblesObject =>
  present(
    doc.objects.find(object => object.id === id),
    'doc.objects.find(object => object.id === id)',
  );
const box = (doc: ScribblesDocument, id: string): Array<number | undefined> => {
  const { x, y, width, height, rotation } = byId(doc, id) as ScribblesStroke;
  return [x, y, width, height, rotation];
};

test('what is selected is moved together, of any types: each has another place, and its points, its turn, its place in the order and every other object are left', () => {
  const there = move(MIXED, ['stroke0001', 'shape00001', 'line000001', 'memo000001'], 15, -7.5);
  assert.deepEqual(box(there, 'stroke0001'), [25, 2.5, 40, 20, undefined]);
  assert.deepEqual(box(there, 'shape00001'), [115, 92.5, 100, 40, 90]);
  assert.deepEqual(box(there, 'memo000001'), [415, 92.5, 120, 80, undefined]);
  const line = byId(there, 'line000001') as Extract<ScribblesObject, { type: 'line' }>;
  assert.deepEqual(
    [line.from, line.to],
    [
      { object: 'shape00001', anchor: 'right', x: 165, y: 162.5 },
      { x: 315, y: 292.5 },
    ],
  );
  assert.equal(
    (byId(there, 'stroke0001') as ScribblesStroke).points,
    (byId(MIXED, 'stroke0001') as ScribblesStroke).points,
  );
  assert.equal(byId(there, 'label00001'), byId(MIXED, 'label00001'), 'an object that was not named is another object');
  assert.deepEqual(
    there.objects.map(object => [object.id, object.order]),
    MIXED.objects.map(object => [object.id, object.order]),
  );
  assert.deepEqual(written(there), there);
  assert.equal(box(MIXED, 'stroke0001')[0], 10, 'the drawing that was handed is changed');
});

test('what is selected is scaled together about a place: a box and the points of a stroke with it, a turned shape along its own sides, a line by its ends', () => {
  /* twice as wide and as high about (0, 0) */
  const twice = scale(MIXED, ALL, { across: 2, down: 2, about: [0, 0], turn: 0 });
  assert.deepEqual(box(twice, 'stroke0001'), [20, 20, 80, 40, undefined]);
  assert.deepEqual((byId(twice, 'stroke0001') as ScribblesStroke).points, [0, 0, 40, 40, 80, 10]);
  assert.deepEqual(box(twice, 'shape00001'), [200, 200, 200, 80, 90]);
  assert.deepEqual(box(twice, 'memo000001'), [800, 200, 240, 160, undefined]);
  /* a label has a place and no size of its own */
  assert.deepEqual(box(twice, 'label00001'), [800, 40, undefined, undefined, undefined]);
  const line = byId(twice, 'line000001') as Extract<ScribblesObject, { type: 'line' }>;
  assert.deepEqual([line.from.x, line.from.y, line.to.x, line.to.y], [300, 340, 600, 600]);
  assert.deepEqual(written(twice), twice);
  /* wider alone: the shape, which stands upright, is made higher along its own sides, and is turned as it was */
  const wider = scale(MIXED, ['shape00001'], { across: 2, down: 1, about: [150, 120], turn: 0 });
  assert.deepEqual(box(wider, 'shape00001'), [100, 80, 100, 80, 90]);
  /* by its own frame, which is turned as it is: its width */
  const longer = scale(MIXED, ['shape00001'], { across: 2, down: 1, about: [150, 120], turn: 90 });
  assert.deepEqual(box(longer, 'shape00001'), [50, 100, 200, 40, 90]);
});

test('what is selected is turned together about a place, each about its own middle as well, and in steps of fifteen degrees where asked', () => {
  /* the shape about its own middle: it is turned further and stays where it is */
  const more = turn(MIXED, ['shape00001'], 30, [150, 120]);
  assert.deepEqual(box(more, 'shape00001'), [100, 100, 100, 40, 120]);
  /* a quarter turn of two about (0, 0): the middle of the stroke (30, 20) comes to (-20, 30) */
  const both = turn(MIXED, ['stroke0001', 'memo000001'], 90, [0, 0]);
  assert.deepEqual(box(both, 'stroke0001'), [-40, 20, 40, 20, 90]);
  assert.deepEqual(box(both, 'memo000001'), [-200, 420, 120, 80, 90]);
  assert.equal(
    (byId(both, 'stroke0001') as ScribblesStroke).points,
    (byId(MIXED, 'stroke0001') as ScribblesStroke).points,
  );
  assert.deepEqual(written(both), both);
  /* in steps: 52 degrees are 45, and 7 are none */
  assert.equal(box(turn(MIXED, ['memo000001'], 52, [460, 140], true), 'memo000001')[4], 45);
  assert.equal(turn(MIXED, ['memo000001'], 7, [460, 140], true), MIXED);
  /* back to where it was it has no turn */
  assert.ok(!('rotation' in byId(turn(MIXED, ['shape00001'], -90, [150, 120]), 'shape00001')));
});

test('a look is given to every selected object that has the property, and to no other', () => {
  const looked = setLook(MIXED, ALL, { size: 6, dash: 'dashed', colour: 'red', pen: 'marker' });
  const of = (id: string): Record<string, unknown> => {
    const { pen, dash, size, colour } = byId(looked, id) as ScribblesStroke;
    return { pen, dash, size, colour };
  };
  assert.deepEqual(of('stroke0001'), { pen: 'marker', dash: 'dashed', size: 6, colour: 'red' });
  assert.deepEqual(of('shape00001'), { pen: undefined, dash: 'dashed', size: 6, colour: 'red' });
  assert.deepEqual(of('line000001'), { pen: undefined, dash: 'dashed', size: 6, colour: 'red' });
  /* a text has a colour, and neither a line that is wide nor a stroke type */
  assert.deepEqual(of('label00001'), { pen: undefined, dash: undefined, size: undefined, colour: 'red' });
  assert.deepEqual(written(looked), looked);
  /* what a shape has beside it is left, and a default is not said */
  assert.equal((byId(looked, 'shape00001') as Extract<ScribblesObject, { type: 'shape' }>).fill, 'blue');
  const plain = setLook(looked, ALL, { size: 2, dash: 'solid', colour: 'ink', pen: 'pen' });
  for (const object of plain.objects) {
    for (const key of ['pen', 'dash', 'size', 'colour']) {
      assert.ok(!(key in object), `${key} is said of the ${object.type} that has its default`);
    }
  }
  /* a pen type alone changes the strokes, and a drawing whose named objects have none is the drawing it was */
  assert.equal(setLook(MIXED, ['shape00001', 'label00001'], { pen: 'brush' }), MIXED);
});

test('remove takes the named objects out, and the others are the objects they were, in their order; a line that was attached to a shape that goes has that end loose where it was', () => {
  const left = remove(MIXED, ['shape00001', 'label00001']);
  assert.deepEqual(
    left.objects.map(object => object.id),
    ['stroke0001', 'line000001', 'memo000001'],
  );
  for (const id of ['stroke0001', 'memo000001']) {
    assert.equal(byId(left, id), byId(MIXED, id));
  }
  /* the line alone is another: its first end is loose at the place it last had, and nothing else of it changed */
  const { from, ...rest } = byId(left, 'line000001') as Extract<ScribblesObject, { type: 'line' }>;
  const { from: was, ...before } = byId(MIXED, 'line000001') as Extract<ScribblesObject, { type: 'line' }>;
  assert.deepEqual(from, { x: 150, y: 170 });
  assert.deepEqual(was, { object: 'shape00001', anchor: 'right', x: 150, y: 170 });
  assert.deepEqual(rest, before);
  assert.equal(MIXED.objects.length, 5, 'the drawing that was handed is changed');
  /* what is left is a drawing the file holds as it is: no end names a shape that is gone */
  assert.deepEqual(written(left), left);
  /* a line that goes with its shape, and a line whose shape stays, are not touched */
  assert.equal(byId(remove(MIXED, ['label00001']), 'line000001'), byId(MIXED, 'line000001'));
  assert.deepEqual(
    remove(MIXED, ['shape00001', 'line000001']).objects.map(object => object.id),
    ['stroke0001', 'label00001', 'memo000001'],
  );
});

test('a move of no distance, a scaling by one, a turn of nothing and nothing that is named give the drawing they were given', () => {
  assert.equal(move(MIXED, ALL, 0, 0), MIXED);
  assert.equal(move(MIXED, ALL, 0.04, 0.04), MIXED);
  assert.equal(move(MIXED, [], 5, 5), MIXED);
  assert.equal(move(MIXED, ['zzzzzzzzzz'], 5, 5), MIXED);
  assert.equal(scale(MIXED, ALL, { across: 1, down: 1, about: [3, 3], turn: 0 }), MIXED);
  assert.equal(scale(MIXED, [], { across: 2, down: 2, about: [3, 3], turn: 0 }), MIXED);
  assert.equal(turn(MIXED, ALL, 0, [3, 3]), MIXED);
  assert.equal(turn(MIXED, ALL, 360, [3, 3]), MIXED);
  assert.equal(turn(MIXED, [], 90, [3, 3]), MIXED);
  assert.equal(remove(MIXED, []), MIXED);
  assert.equal(remove(MIXED, ['zzzzzzzzzz']), MIXED);
});

/* ---- copying (research R15) ------------------------------------------------------------------------------------ */

type Line = Extract<ScribblesObject, { type: 'line' }>;
/* objects as the lines of a file and back, as the form of a project on disk has them */
const AS = { lines: objectLines, objects: objectsOf };
/* the lines of the objects in the file of the drawing, by their ids */
const linesOf = (doc: ScribblesDocument, ids: readonly string[]): string[] =>
  writeScribbles(IDENTITY, doc)
    .split('\n')
    .filter(line => ids.some(id => line.startsWith(`  - { id: ${id}, `)));
/* ids that are made one after another */
const making = (...ids: string[]): (() => string) => {
  let at = 0;
  return () => ids[at++] ?? `made${String(at).padStart(6, '0')}`;
};
const orders = (doc: ScribblesDocument): Record<string, number> =>
  Object.fromEntries(doc.objects.map(object => [object.id, object.order]));
/* the objects of one drawing that are not the objects they were in another */
const others = (doc: ScribblesDocument, was: ScribblesDocument): string[] =>
  doc.objects.filter(object => object !== byId(was, object.id)).map(object => object.id);

test('what is copied is the lines of the named objects as the file holds them, in the order the document has them in', () => {
  assert.deepEqual(copied(MIXED, ['line000001', 'shape00001'], AS), linesOf(MIXED, ['shape00001', 'line000001']));
  assert.equal(copied(MIXED, ['line000001', 'shape00001'], AS).length, 2);
  assert.deepEqual(copied(MIXED, ALL, AS), linesOf(MIXED, ALL));
  assert.deepEqual(copied(MIXED, [], AS), []);
  assert.deepEqual(copied(MIXED, ['zzzzzzzzzz'], AS), []);
});

test('a paste makes new objects of what was copied, sixteen units right of and under what they are copies of, over everything, and says which they are', () => {
  const lines = copied(MIXED, ['shape00001', 'line000001', 'stroke0001'], AS);
  const { doc, ids } = paste(MIXED, lines, AS, {}, making('copy000001', 'copy000002', 'copy000003'));
  /* the copies are named in the order of what was copied, and what was there is what it was */
  assert.deepEqual(ids, ['copy000001', 'copy000002', 'copy000003']);
  assert.deepEqual(
    doc.objects.map(object => object.id),
    [...ALL, ...ids],
  );
  for (const id of ALL) {
    assert.equal(byId(doc, id), byId(MIXED, id));
  }
  assert.equal(MIXED.objects.length, 5, 'the drawing that was handed is changed');
  /* each copy is what it is a copy of, with another id, a place in the order over everything, and moved */
  const [stroke, shape, line] = ids.map(id => byId(doc, id));
  assert.deepEqual(stroke, { ...byId(MIXED, 'stroke0001'), id: 'copy000001', order: 6, x: 26, y: 26 });
  assert.deepEqual(shape, { ...byId(MIXED, 'shape00001'), id: 'copy000002', order: 7, x: 116, y: 116 });
  /* a line that was copied with its shape is attached to the copy of the shape */
  assert.deepEqual(line, {
    ...byId(MIXED, 'line000001'),
    id: 'copy000003',
    order: 8,
    from: { object: 'copy000002', anchor: 'right', x: 166, y: 186 },
    to: { x: 316, y: 316 },
  });
  /* the drawing is one a file holds as it is */
  assert.deepEqual(written(doc), doc);
});

test('a paste goes a step further each time, or about a place that is given; a line that is copied without its shape has that end loose', () => {
  const lines = copied(MIXED, ['line000001', 'memo000001'], AS);
  const twice = paste(MIXED, lines, AS, { step: 2 }, making('copy000001', 'copy000002'));
  const [line, memo] = leading(
    twice.ids.map(id => byId(twice.doc, id)),
    2,
  );
  assert.deepEqual((line as Line).from, { x: 182, y: 202 });
  assert.deepEqual((line as Line).to, { x: 332, y: 332 });
  assert.deepEqual([memo.order, (memo as ScribblesStroke).x, (memo as ScribblesStroke).y], [7, 432, 132]);
  assert.equal(line.order, 6);
  assert.deepEqual(written(twice.doc), twice.doc);
  /* about a place: the middle of the copies together is there. The line and the memo are within 150, 100 and 520,
     300, whose middle is 335, 200 */
  const there = paste(EMPTY, lines, AS, { about: [1000, 500] }, making('copy000001', 'copy000002'));
  const [far, note] = there.ids.map(id => byId(there.doc, id));
  assert.deepEqual((far as Line).from, { x: 815, y: 470 });
  assert.deepEqual([(note as ScribblesStroke).x, (note as ScribblesStroke).y], [1065, 400]);
  /* in a drawing without objects the copies keep the order they had among themselves, from 1 */
  assert.deepEqual(orders(there.doc), { copy000001: 1, copy000002: 2 });
});

test('a paste gives every copy an id no object of the document has, and nothing that is no line of a file is pasted', () => {
  const lines = copied(MIXED, ['stroke0001', 'label00001'], AS);
  /* ids the document has, and one that was just given, are not given */
  const { doc, ids } = paste(
    MIXED,
    lines,
    AS,
    {},
    making('stroke0001', 'copy000001', 'copy000001', 'memo000001', 'copy000002'),
  );
  assert.deepEqual(ids, ['copy000001', 'copy000002']);
  assert.equal(new Set(doc.objects.map(object => object.id)).size, 7);
  for (const id of paste(MIXED, lines, AS).ids) {
    assert.match(id, /^[0-9a-z]{25}$/);
  }
  /* nothing, and what is not what a file holds, change nothing */
  for (const none of [[], ['  - { id: short, type: stroke }'], ['hello'], [nth(lines, 0), 'objects:']]) {
    const pasted = paste(MIXED, none, AS);
    assert.equal(pasted.doc, MIXED);
    assert.deepEqual(pasted.ids, []);
  }
});

test('a cut is what a copy gives and what a removal leaves; a duplicate is a copy that is pasted at once', () => {
  const taken = cut(MIXED, ['shape00001', 'label00001'], AS);
  assert.deepEqual(taken.lines, copied(MIXED, ['shape00001', 'label00001'], AS));
  assert.deepEqual(taken.doc, remove(MIXED, ['shape00001', 'label00001']));
  assert.equal(cut(MIXED, [], AS).doc, MIXED);
  assert.deepEqual(cut(MIXED, ['zzzzzzzzzz'], AS), { lines: [], doc: MIXED });
  /* what was cut is pasted as it was, its line to the shape with it */
  const back = paste(
    taken.doc,
    cut(MIXED, ['shape00001', 'line000001'], AS).lines,
    AS,
    {},
    making('copy000001', 'copy000002'),
  );
  assert.deepEqual((byId(back.doc, 'copy000002') as Line).from.object, 'copy000001');
  const two = duplicate(MIXED, ['memo000001', 'stroke0001'], AS, making('copy000001', 'copy000002'));
  assert.deepEqual(
    two,
    paste(MIXED, copied(MIXED, ['memo000001', 'stroke0001'], AS), AS, {}, making('copy000001', 'copy000002')),
  );
  assert.deepEqual(two.ids, ['copy000001', 'copy000002']);
  assert.equal(duplicate(MIXED, [], AS).doc, MIXED);
});

/* ---- the order of objects (research R3) ------------------------------------------------------------------------ */

test('to the front gives what is selected numbers above the highest of the others, and to the back numbers under the lowest, in the order it had among itself', () => {
  /* the stroke lies at 1, the shape at 2, the line at 3, the label at 4 and the memo at 5 */
  const front = toFront(MIXED, ['shape00001', 'stroke0001']);
  assert.deepEqual(orders(front), { stroke0001: 6, shape00001: 7, line000001: 3, label00001: 4, memo000001: 5 });
  assert.deepEqual(others(front, MIXED), ['stroke0001', 'shape00001']);
  assert.deepEqual(
    front.objects.map(object => object.id),
    ALL,
    'the objects are in another order in the document',
  );
  const back = toBack(MIXED, ['memo000001', 'line000001']);
  assert.deepEqual(orders(back), { stroke0001: 1, shape00001: 2, line000001: -1, label00001: 4, memo000001: 0 });
  assert.deepEqual(others(back, MIXED), ['line000001', 'memo000001']);
  /* nothing but the number changes */
  const { order: _now, ...rest } = byId(front, 'shape00001');
  const { order: _was, ...before } = byId(MIXED, 'shape00001');
  assert.deepEqual(rest, before);
  assert.deepEqual(written(front), front);
  assert.deepEqual(written(back), back);
});

test('what is at the front brought to the front, and what is at the back sent to the back, change nothing', () => {
  assert.equal(toFront(MIXED, ['memo000001']), MIXED);
  assert.equal(toFront(MIXED, ['memo000001', 'label00001']), MIXED);
  assert.equal(toFront(MIXED, ALL), MIXED);
  assert.equal(toFront(MIXED, []), MIXED);
  assert.equal(toFront(MIXED, ['zzzzzzzzzz']), MIXED);
  assert.equal(toBack(MIXED, ['stroke0001']), MIXED);
  assert.equal(toBack(MIXED, ['shape00001', 'stroke0001']), MIXED);
  assert.equal(toBack(MIXED, ALL), MIXED);
  assert.equal(toBack(MIXED, []), MIXED);
  assert.equal(forward(MIXED, ['memo000001']), MIXED);
  assert.equal(forward(MIXED, ['label00001', 'memo000001']), MIXED);
  assert.equal(forward(MIXED, ALL), MIXED);
  assert.equal(forward(MIXED, []), MIXED);
  assert.equal(backward(MIXED, ['stroke0001']), MIXED);
  assert.equal(backward(MIXED, ['stroke0001', 'shape00001']), MIXED);
  assert.equal(backward(MIXED, ALL), MIXED);
  assert.equal(backward(MIXED, ['zzzzzzzzzz']), MIXED);
});

test('a step forward or backward swaps numbers with the nearest object over or under what is selected: the selection and what it passed change, and no other', () => {
  const up = forward(MIXED, ['shape00001']);
  assert.deepEqual(orders(up), { stroke0001: 1, shape00001: 3, line000001: 2, label00001: 4, memo000001: 5 });
  assert.deepEqual(others(up, MIXED), ['shape00001', 'line000001']);
  const down = backward(MIXED, ['label00001']);
  assert.deepEqual(orders(down), { stroke0001: 1, shape00001: 2, line000001: 4, label00001: 3, memo000001: 5 });
  assert.deepEqual(others(down, MIXED), ['line000001', 'label00001']);
  /* several that lie together pass one object together, and keep their order among themselves */
  const both = forward(MIXED, ['stroke0001', 'shape00001']);
  assert.deepEqual(orders(both), { stroke0001: 2, shape00001: 3, line000001: 1, label00001: 4, memo000001: 5 });
  /* several that lie apart each pass the object over them */
  const apart = forward(MIXED, ['stroke0001', 'line000001']);
  assert.deepEqual(orders(apart), { stroke0001: 2, shape00001: 1, line000001: 4, label00001: 3, memo000001: 5 });
  /* one of them at the front already stays, and the other goes its step */
  const one = forward(MIXED, ['stroke0001', 'memo000001']);
  assert.deepEqual(orders(one), { stroke0001: 2, shape00001: 1, line000001: 3, label00001: 4, memo000001: 5 });
  const under = backward(MIXED, ['shape00001', 'memo000001']);
  assert.deepEqual(orders(under), { stroke0001: 2, shape00001: 1, line000001: 3, label00001: 5, memo000001: 4 });
  /* a step forward and one backward again is the order there was */
  assert.deepEqual(orders(backward(up, ['shape00001'])), orders(MIXED));
  assert.deepEqual(written(apart), apart);
});

test('two objects with one number, of which the id decides, pass each other as any two', () => {
  /* two people drew at the same time, and both strokes got the number after the highest */
  const tied: ScribblesDocument = written({
    objects: [
      { id: 'aaaaaaaaaa', type: 'stroke', order: 1, x: 0, y: 0, width: 5, height: 5, points: [0, 0, 5, 5] },
      { id: 'bbbbbbbbbb', type: 'stroke', order: 1, x: 0, y: 0, width: 5, height: 5, points: [0, 0, 5, 5] },
      { id: 'cccccccccc', type: 'stroke', order: 2, x: 0, y: 0, width: 5, height: 5, points: [0, 0, 5, 5] },
    ],
  });
  const lies = (doc: ScribblesDocument): string =>
    [...doc.objects]
      .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1))
      .map(object => object.id[0])
      .join('');
  assert.equal(lies(tied), 'abc');
  assert.equal(lies(forward(tied, ['aaaaaaaaaa'])), 'bac');
  assert.equal(lies(backward(tied, ['bbbbbbbbbb'])), 'bac');
  assert.equal(lies(forward(tied, ['bbbbbbbbbb'])), 'acb');
  assert.equal(lies(backward(tied, ['cccccccccc'])), 'acb');
  assert.equal(lies(toFront(tied, ['aaaaaaaaaa'])), 'bca');
  assert.equal(lies(toBack(tied, ['bbbbbbbbbb'])), 'bac');
  assert.equal(toBack(tied, ['aaaaaaaaaa']), tied);
  assert.equal(backward(tied, ['aaaaaaaaaa']), tied);
});

/* ---- what a selection has in common (FR-030) -------------------------------------------------------------------- */

test('what the selected objects have of a look in common: a key none of them has is not named, and one they differ in has no value', () => {
  /* a stroke alone has all of a look, as it is said or as its default */
  assert.deepEqual(sharedLook(MIXED, ['stroke0001']), {
    has: ['pen', 'dash', 'size', 'colour'],
    look: { pen: 'pen', dash: 'solid', size: 2, colour: 'ink' },
  });
  /* a shape and a connection line have no pen type, and a text its colour alone */
  assert.deepEqual(sharedLook(MIXED, ['shape00001', 'line000001']), {
    has: ['route', 'begin', 'end', 'dash', 'size', 'colour', 'fill'],
    look: { route: 'straight', begin: 'none', end: 'arrow', dash: 'solid', size: 2, colour: 'ink', fill: 'blue' },
  });
  /* a shape that says no fill has none, which is a value as any other */
  assert.deepEqual(sharedLook(addShape(EMPTY, 'basic/star', [0, 0], 1, () => 'a000000001').doc, ['a000000001']), {
    has: ['dash', 'size', 'colour', 'fill'],
    look: { dash: 'solid', size: 2, colour: 'ink', fill: 'none' },
  });
  /* a text has its colour and how it is written, and a memo its background beside them */
  assert.deepEqual(sharedLook(MIXED, ['label00001']), {
    has: ['colour', 'font', 'textSize', 'weight', 'italic', 'align'],
    look: { colour: 'ink', font: 'sans', textSize: 16, weight: 'normal', italic: false, align: 'left' },
  });
  assert.deepEqual(sharedLook(MIXED, ['label00001', 'memo000001']), {
    has: ['colour', 'fill', 'font', 'textSize', 'weight', 'italic', 'align'],
    look: { colour: 'ink', fill: 'none', font: 'sans', textSize: 16, weight: 'normal', italic: false, align: 'left' },
  });
  /* together they have what any of them has, and the value where all that have it have the same */
  const red = setLook(MIXED, ['shape00001', 'label00001'], { colour: 'red', size: 6 });
  assert.deepEqual(sharedLook(red, ALL), {
    has: [
      'pen',
      'route',
      'begin',
      'end',
      'dash',
      'size',
      'colour',
      'fill',
      'font',
      'textSize',
      'weight',
      'italic',
      'align',
    ],
    look: {
      pen: 'pen',
      route: 'straight',
      begin: 'none',
      end: 'arrow',
      dash: 'solid',
      font: 'sans',
      textSize: 16,
      weight: 'normal',
      italic: false,
      align: 'left',
    },
  });
  assert.deepEqual(sharedLook(red, ['shape00001', 'label00001']), {
    has: ['dash', 'size', 'colour', 'fill', 'font', 'textSize', 'weight', 'italic', 'align'],
    look: {
      dash: 'solid',
      size: 6,
      colour: 'red',
      fill: 'blue',
      font: 'sans',
      textSize: 16,
      weight: 'normal',
      italic: false,
      align: 'left',
    },
  });
  /* nothing has nothing */
  assert.deepEqual(sharedLook(MIXED, []), { has: [], look: {} });
  assert.deepEqual(sharedLook(MIXED, ['zzzzzzzzzz']), { has: [], look: {} });
});

const shapes = (doc: ScribblesDocument): ScribblesShape[] =>
  doc.objects.filter((object): object is ScribblesShape => object.type === 'shape');

test('a shape of a primitive is added with its middle at a place, at the size the primitive is dropped at, over all others, and is said to be what was added', () => {
  const added = addShape(EMPTY, 'basic/rectangle', [300, 200], 1, () => 'a000000001');
  /* a rectangle is dropped at 120 by 80; what has its default is not said */
  assert.deepEqual(added, {
    doc: {
      objects: [
        {
          id: 'a000000001',
          type: 'shape',
          order: 1,
          x: 240,
          y: 160,
          width: 120,
          height: 80,
          primitive: 'basic/rectangle',
        },
      ],
    },
    ids: ['a000000001'],
  });
  assert.deepEqual(written(added.doc), added.doc);
  /* over all others, a highlighter's stroke and what was brought to the front too, with an id none of them has */
  const drawn = addStroke(addStroke(EMPTY, { points: [0, 0, 9, 9] }), { points: [0, 0, 9, 9], pen: 'highlighter' });
  const taken = drawn.objects.map(object => object.id);
  const ids = [...taken, 'b000000002'];
  const over = addShape(drawn, 'symbols/heart', [10.26, 20.24], 1, () => present(ids.shift(), 'ids.shift()'));
  assert.deepEqual(over.ids, ['b000000002']);
  assert.deepEqual(over.doc.objects.slice(0, 2), drawn.objects);
  assert.equal(over.doc.objects[0], drawn.objects[0]);
  const [heart] = leading(shapes(over.doc), 1);
  assert.equal(heart.order, Math.max(...drawn.objects.map(object => object.order)) + 1);
  /* a heart is dropped at 90 by 80, and a place is kept in tenths */
  assert.deepEqual([heart.x, heart.y, heart.width, heart.height], [-34.7, -19.8, 90, 80]);
  /* an id of its own where none is handed */
  assert.match(nth(addShape(EMPTY, 'basic/star', [0, 0]).ids, 0), /^[0-9a-z]{25}$/);
});

test('a shape is added at the size its primitive is dropped at divided by the zoom that shows, so it is as large on the screen at every zoom', () => {
  const sized = (zoom: number): number[] => {
    const [shape] = leading(shapes(addShape(EMPTY, 'basic/rectangle', [300, 200], zoom).doc), 1);
    return [shape.x, shape.y, shape.width, shape.height];
  };
  assert.deepEqual(sized(2), [270, 180, 60, 40]);
  assert.deepEqual(sized(0.5), [180, 120, 240, 160]);
  assert.deepEqual(sized(0.25), [60, 40, 480, 320]);
  /* a size is kept in tenths */
  assert.deepEqual(sized(3).slice(2), [40, 26.7]);
  /* a zoom that is none is as 100% */
  for (const zoom of [0, -1, Number.NaN, Infinity]) {
    assert.deepEqual(sized(zoom), [240, 160, 120, 80]);
  }
});

test('a shape of a primitive the tool has not, and one at a place that is none, are not added', () => {
  assert.deepEqual(addShape(MIXED, 'basic/blob', [0, 0]), { doc: MIXED, ids: [] });
  assert.equal(addShape(MIXED, 'basic/blob', [0, 0]).doc, MIXED);
  assert.equal(addShape(MIXED, 'rectangle', [0, 0]).doc, MIXED);
  assert.equal(addShape(MIXED, 'basic/star', [Number.NaN, 0]).doc, MIXED);
  assert.equal(addShape(MIXED, 'basic/star', [0, Infinity]).doc, MIXED);
});

test('every primitive the tool has is added as a shape that its file gives back', () => {
  let doc = EMPTY;
  for (const [at, primitive] of primitives().entries()) {
    doc = addShape(doc, spelled(primitive), [at * 150, 0]).doc;
  }
  assert.equal(doc.objects.length, primitives().length);
  assert.deepEqual(
    shapes(doc).map(shape => [shape.primitive, shape.width, shape.height, shape.order]),
    primitives().map((primitive, at) => [spelled(primitive), primitive.width, primitive.height, at + 1]),
  );
  assert.deepEqual(written(doc), doc);
});

test('a shape is given a fill, which can be none, beside the colour, the size and the stroke type of its line; a stroke has no fill', () => {
  const { doc, ids } = addShape(MIXED, 'flowchart/decision', [300, 300], 1, () => 'a000000001');
  const looked = setLook(doc, ids, { fill: 'yellow', colour: 'red', size: 6, dash: 'dotted' });
  const of = (in_: ScribblesDocument, id = 'a000000001'): Record<string, unknown> => {
    const { fill, colour, size, dash } = byId(in_, id) as ScribblesShape;
    return { fill, colour, size, dash };
  };
  assert.deepEqual(of(looked), { fill: 'yellow', colour: 'red', size: 6, dash: 'dotted' });
  assert.deepEqual(written(looked), looked);
  /* its box, its primitive and its place in the order are left, and so is every other object */
  const {
    fill: _fill,
    colour: _colour,
    size: _size,
    dash: _dash,
    ...rest
  } = byId(looked, 'a000000001') as ScribblesShape;
  assert.deepEqual(rest, byId(doc, 'a000000001'));
  for (const id of ALL) {
    assert.equal(byId(looked, id), byId(doc, id));
  }
  /* a value of its own, and none again: what has its default is not said */
  assert.equal(of(setLook(looked, ids, { fill: '#12ab34' })).fill, '#12ab34');
  const none = setLook(looked, ids, { fill: 'none' });
  assert.ok(!('fill' in byId(none, 'a000000001')));
  assert.deepEqual(of(none), { fill: undefined, colour: 'red', size: 6, dash: 'dotted' });
  /* a fill that is no colour, and the fill it has, change nothing */
  assert.equal(setLook(looked, ids, { fill: 'mauve' }), looked);
  assert.equal(setLook(looked, ids, { fill: '#FF00AA' }), looked);
  assert.equal(setLook(looked, ids, { fill: 'yellow' }), looked);
  assert.equal(setLook(doc, ids, { fill: 'none' }), doc);
  /* a fill is given to the shapes of a selection and to the memos, whose background it is, and to nothing else of it */
  const all = setLook(doc, [...ALL, ...ids], { fill: 'green' });
  assert.equal(of(all).fill, 'green');
  assert.equal(of(all, 'shape00001').fill, 'green');
  assert.equal(of(all, 'memo000001').fill, 'green');
  for (const id of ['stroke0001', 'line000001', 'label00001']) {
    assert.equal(byId(all, id), byId(doc, id));
  }
  assert.equal(setLook(doc, ['stroke0001', 'line000001'], { fill: 'green' }), doc);
});

test('a shape that was added moves, scales and turns as every object', () => {
  const { doc, ids } = addShape(EMPTY, 'basic/rectangle', [300, 200], 1, () => 'a000000001');
  assert.deepEqual(box(move(doc, ids, 10, -5), 'a000000001'), [250, 155, 120, 80, undefined]);
  assert.deepEqual(box(turn(doc, ids, 90, [300, 200]), 'a000000001'), [240, 160, 120, 80, 90]);
  const twice = scale(doc, ids, { across: 2, down: 0.5, about: [240, 160], turn: 0 });
  assert.deepEqual(box(twice, 'a000000001'), [240, 160, 240, 40, undefined]);
  assert.equal((byId(twice, 'a000000001') as ScribblesShape).primitive, 'basic/rectangle');
});

/* ---- connection lines (research R11) --------------------------------------------------------------------------- */

/* two shapes and a stroke, and the same with a line from the right of the one shape to the left of the other */
const BOXES: ScribblesDocument = written({
  objects: [
    { id: 'left000001', type: 'shape', order: 1, x: 0, y: 0, width: 100, height: 60, primitive: 'basic/rectangle' },
    { id: 'right00001', type: 'shape', order: 2, x: 300, y: 100, width: 100, height: 60, primitive: 'basic/rectangle' },
    { id: 'stroke0002', type: 'stroke', order: 3, x: 0, y: 300, width: 10, height: 10, points: [0, 0, 10, 10] },
  ],
});
const FROM = { object: 'left000001', anchor: 'right', x: 0, y: 0 };
const TO = { object: 'right00001', anchor: 'left', x: 9, y: 9 };
const JOINED = addLine(BOXES, FROM, TO, {}, () => 'line000002').doc;
const LINE = 'line000002';
const lineIn = (doc: ScribblesDocument, id = LINE): Line => byId(doc, id) as Line;

test('a line is drawn between two anchor points: it names each shape and anchor, says where they are, lies over all others and says nothing of a look that is the default', () => {
  const { doc, ids } = addLine(BOXES, FROM, TO, {}, () => 'line000002');
  assert.deepEqual(ids, [LINE]);
  assert.deepEqual(lineIn(doc), {
    id: LINE,
    type: 'line',
    order: 4,
    from: { object: 'left000001', anchor: 'right', x: 100, y: 30 },
    to: { object: 'right00001', anchor: 'left', x: 300, y: 130 },
  });
  assert.deepEqual(written(doc), doc);
  assert.equal(BOXES.objects.length, 3, 'the drawing that was handed is changed');
  /* a look that is not the default is said, in the order the file has its keys in */
  const look = { route: 'curve', begin: 'dot', end: 'arrow', size: 4, dash: 'dashed', colour: 'red' } as const;
  const curve = lineIn(addLine(BOXES, { x: 10, y: 10 }, { x: 50, y: 80.04 }, look, () => LINE).doc);
  assert.deepEqual(curve, {
    id: LINE,
    type: 'line',
    order: 4,
    route: 'curve',
    from: { x: 10, y: 10 },
    to: { x: 50, y: 80 },
    begin: 'dot',
    end: 'arrow',
    size: 4,
    dash: 'dashed',
    colour: 'red',
  });
  assert.deepEqual(Object.keys(curve), [
    'id',
    'type',
    'order',
    'route',
    'from',
    'to',
    'begin',
    'end',
    'size',
    'dash',
    'colour',
  ]);
  const plain = { route: 'straight', begin: 'none', end: 'none', size: 2, dash: 'solid', colour: 'ink' } as const;
  assert.deepEqual(Object.keys(lineIn(addLine(BOXES, { x: 1, y: 1 }, { x: 5, y: 5 }, plain, () => LINE).doc)), [
    'id',
    'type',
    'order',
    'from',
    'to',
  ]);
});

test('an end of a line is on an anchor point of a shape or loose: never on a stroke, a line, itself, or what the drawing has not; and two ends at one place are no line', () => {
  for (const end of [
    { object: 'stroke0002', anchor: 'top', x: 5, y: 5 },
    { object: 'zzzzzzzzzz', anchor: 'top', x: 5, y: 5 },
    { object: 'left000001', anchor: 'nowhere', x: 5, y: 5 },
    { object: LINE, anchor: 'top', x: 5, y: 5 },
  ]) {
    const { doc, ids } = addLine(JOINED, end, TO, {}, () => 'line000003');
    assert.deepEqual(lineIn(doc, ids[0]).from, { x: 5, y: 5 }, JSON.stringify(end));
    assert.deepEqual(written(doc), doc);
    /* and an end that is put there afterwards is loose as well */
    assert.deepEqual(lineIn(setEnd(JOINED, LINE, 'from', end)).from, { x: 5, y: 5 }, JSON.stringify(end));
  }
  for (const [from, to] of [
    [
      { x: 5, y: 5 },
      { x: 5, y: 5 },
    ],
    [FROM, { ...FROM, x: 77 }],
    [FROM, { x: 100, y: 30 }],
    [
      { x: Number.NaN, y: 0 },
      { x: 1, y: 1 },
    ],
  ] as const) {
    assert.deepEqual(addLine(BOXES, from, to), { doc: BOXES, ids: [] });
  }
});

test('a shape that is moved, turned or scaled leaves its lines the objects they were, and they end on its anchor points where those are now', () => {
  const there = move(JOINED, ['right00001'], 50, 20);
  assert.equal(lineIn(there), lineIn(JOINED));
  assert.deepEqual(others(there, JOINED), ['right00001']);
  assert.deepEqual(routeOf(lineIn(there), amongOf(there.objects)).points, [100, 30, 350, 150]);
  const turned = turn(JOINED, ['right00001'], 90, [350, 130]);
  assert.equal(lineIn(turned), lineIn(JOINED));
  assert.deepEqual(endAt(lineIn(turned).to, amongOf(turned.objects)), { x: 350, y: 80, leaves: [0, -1] });
  const wider = scale(JOINED, ['right00001'], { across: 2, down: 1, about: [400, 100], turn: 0 });
  assert.equal(lineIn(wider), lineIn(JOINED));
  assert.deepEqual(endAt(lineIn(wider).to, amongOf(wider.objects)), { x: 200, y: 130, leaves: [-1, 0] });
});

test('an end of a line is let loose at a place and put on another anchor point; a line that is written says where both its ends are now', () => {
  const loose = setEnd(JOINED, LINE, 'to', { x: 500, y: 500.26 });
  assert.deepEqual(lineIn(loose).to, { x: 500, y: 500.3 });
  assert.equal(lineIn(loose).from, lineIn(JOINED).from);
  assert.deepEqual(others(loose, JOINED), [LINE]);
  const back = setEnd(loose, LINE, 'to', { object: 'left000001', anchor: 'bottom', x: 0, y: 0 });
  assert.deepEqual(lineIn(back).to, { object: 'left000001', anchor: 'bottom', x: 50, y: 60 });
  assert.deepEqual(written(back), back);
  /* where it was, onto the other end, of what is no line and of what is not there: nothing */
  assert.equal(setEnd(back, LINE, 'to', { object: 'left000001', anchor: 'bottom', x: 1, y: 1 }), back);
  assert.equal(setEnd(JOINED, LINE, 'to', FROM), JOINED);
  assert.equal(setEnd(JOINED, 'left000001', 'to', { x: 1, y: 1 }), JOINED);
  assert.equal(setEnd(JOINED, 'zzzzzzzzzz', 'to', { x: 1, y: 1 }), JOINED);
  /* the other end is written where its anchor point is now, which is elsewhere since its shape was moved */
  const moved = move(JOINED, ['left000001'], 10, 0);
  assert.deepEqual(lineIn(moved).from, { object: 'left000001', anchor: 'right', x: 100, y: 30 });
  assert.deepEqual(lineIn(setEnd(moved, LINE, 'to', { x: 500, y: 500 })).from, {
    object: 'left000001',
    anchor: 'right',
    x: 110,
    y: 30,
  });
  assert.deepEqual(lineIn(setLook(moved, [LINE], { colour: 'red' })).from.x, 110);
});

test('a line has a route, a begin and an end, for one and for several, and a curve a bend that no other route has', () => {
  const look = { route: 'curve', begin: 'diamond', end: 'arrow', size: 4, dash: 'dotted', colour: 'blue' } as const;
  const all = setLook(JOINED, [LINE], look);
  assert.deepEqual(Object.keys(lineIn(all)), [
    'id',
    'type',
    'order',
    'route',
    'from',
    'to',
    'begin',
    'end',
    'size',
    'dash',
    'colour',
  ]);
  assert.deepEqual(sharedLook(all, [LINE]).look, look);
  assert.deepEqual(written(all), all);
  assert.equal(setLook(all, [LINE], look), all);
  /* each alone, and what is the default is not said */
  assert.equal(lineIn(setRoute(JOINED, [LINE], 'angled')).route, 'angled');
  assert.ok(!('route' in lineIn(setRoute(all, [LINE], 'straight'))));
  const barred = lineIn(setEnds(all, [LINE], { end: 'bar' }));
  assert.deepEqual([barred.begin, barred.end], ['diamond', 'bar']);
  assert.ok(!('begin' in lineIn(setEnds(all, [LINE], { begin: 'none' }))));
  assert.equal(setLook(JOINED, [LINE], { route: 'wavy' as never, end: 'hook' as never }), JOINED);
  /* several: every line gets it, a shape has no route */
  const two = addLine(JOINED, { x: 0, y: 200 }, { x: 90, y: 200 }, { end: 'arrow' }, () => 'line000003').doc;
  const rounded = setRoute(two, [LINE, 'line000003', 'left000001'], 'rounded');
  assert.deepEqual(others(rounded, two), [LINE, 'line000003']);
  assert.deepEqual(sharedLook(rounded, [LINE, 'line000003']), {
    has: ['route', 'begin', 'end', 'dash', 'size', 'colour'],
    look: { route: 'rounded', begin: 'none', dash: 'solid', size: 2, colour: 'ink' },
  });
  /* the bend of a curve: a place counted from the middle between its ends, in tenths */
  const curve = setRoute(JOINED, [LINE], 'curve');
  const bent = setBend(curve, LINE, [10.04, -30]);
  assert.deepEqual(lineIn(bent).bend, [10, -30]);
  assert.deepEqual(routeOf(lineIn(bent), amongOf(bent.objects)).middle, [210, 50]);
  assert.deepEqual(written(bent), bent);
  assert.equal(setBend(bent, LINE, [10, -30]), bent);
  assert.ok(!('bend' in lineIn(setBend(bent, LINE))));
  assert.equal(setBend(JOINED, LINE, [10, -30]), JOINED, 'a straight line has a bend');
  assert.equal(setBend(curve, 'left000001', [10, -30]), curve);
  /* a line that is no curve any more has none */
  assert.ok(!('bend' in lineIn(setRoute(bent, [LINE], 'angled'))));
  assert.deepEqual(lineIn(setLook(bent, [LINE], { colour: 'red' })).bend, [10, -30]);
});

test('a shape that is removed leaves its line with a loose end where its anchor point was then, also where the shape was moved since the line was written', () => {
  const there = move(JOINED, ['right00001'], 50, 20);
  const left = remove(there, ['right00001']);
  assert.deepEqual(lineIn(left).to, { x: 350, y: 150 });
  assert.equal(lineIn(left).from, lineIn(JOINED).from);
  assert.deepEqual(written(left), left);
});

test('a line that is copied with its shapes stays on the copies, and one that is copied without them has loose ends where they are now', () => {
  const there = move(JOINED, ['right00001'], 50, 20);
  const all = paste(
    there,
    copied(there, ['left000001', 'right00001', LINE], AS),
    AS,
    {},
    making('copy000001', 'copy000002', 'copy000003'),
  );
  const line = lineIn(all.doc, 'copy000003');
  assert.deepEqual([line.from.object, line.to.object], ['copy000001', 'copy000002']);
  assert.deepEqual(routeOf(line, amongOf(all.doc.objects)).points, [116, 46, 366, 166]);
  assert.deepEqual([line.to.x, line.to.y], [366, 166]);
  assert.deepEqual(written(all.doc), all.doc);
  /* the line it is a copy of is as it was */
  assert.equal(lineIn(all.doc), lineIn(JOINED));
  const alone = paste(there, copied(there, [LINE], AS), AS, {}, making('copy000001'));
  assert.deepEqual(
    [lineIn(alone.doc, 'copy000001').from, lineIn(alone.doc, 'copy000001').to],
    [
      { x: 116, y: 46 },
      { x: 366, y: 166 },
    ],
  );
  /* with one of its shapes: that end stays on the copy, the other is loose */
  const half = paste(there, copied(there, ['left000001', LINE], AS), AS, {}, making('copy000001', 'copy000002'));
  assert.deepEqual(
    [lineIn(half.doc, 'copy000002').from.object, lineIn(half.doc, 'copy000002').to],
    ['copy000001', { x: 366, y: 166 }],
  );
});

test('a line that is moved, scaled or turned takes its loose ends along, and an end that is on a shape that stays behind stays on it', () => {
  /* both ends on shapes that stay: the line it was */
  assert.equal(move(JOINED, [LINE], 10, 10), JOINED);
  assert.equal(turn(JOINED, [LINE], 90, [0, 0]), JOINED);
  assert.equal(scale(JOINED, [LINE], { across: 2, down: 2, about: [0, 0], turn: 0 }), JOINED);
  const half = setEnd(JOINED, LINE, 'to', { x: 500, y: 500 });
  const there = move(half, [LINE], 10, 10);
  assert.deepEqual(lineIn(there).to, { x: 510, y: 510 });
  assert.equal(lineIn(there).from, lineIn(half).from);
  assert.deepEqual(lineIn(scale(half, [LINE], { across: 2, down: 2, about: [0, 0], turn: 0 })).to, {
    x: 1000,
    y: 1000,
  });
  assert.deepEqual(lineIn(turn(half, [LINE], 90, [0, 0])).to, { x: -500, y: 500 });
  assert.equal(lineIn(turn(half, [LINE], 90, [0, 0])).from, lineIn(half).from);
  /* with its shape: the end that is on it is written where the shape went */
  const both = move(half, [LINE, 'left000001'], 10, 10);
  assert.deepEqual(
    [lineIn(both).from, lineIn(both).to],
    [
      { object: 'left000001', anchor: 'right', x: 110, y: 40 },
      { x: 510, y: 510 },
    ],
  );
  assert.deepEqual(written(both), both);
});

/* ---- the erasers (research R12) --------------------------------------------------------------------------------- */

/* a drawing as its file gives it back: a stroke across and one down that cross at 200, 100, one away from them, and
   over the crossing a shape, a connection line, a label and a memo */
const CROSSED: ScribblesDocument = written({
  objects: [
    {
      id: 'across0001',
      type: 'stroke',
      order: 1,
      x: 100,
      y: 100,
      width: 200,
      height: 0,
      dash: 'dashed',
      size: 4,
      colour: 'red',
      points: [0, 0, 200, 0],
    },
    { id: 'down000001', type: 'stroke', order: 2, x: 200, y: 0, width: 0, height: 200, points: [0, 0, 0, 200] },
    { id: 'away000001', type: 'stroke', order: 3, x: 100, y: 300, width: 200, height: 0, points: [0, 0, 200, 0] },
    {
      id: 'shape00001',
      type: 'shape',
      order: 4,
      x: 150,
      y: 50,
      width: 100,
      height: 100,
      primitive: 'basic/rectangle',
      fill: 'blue',
    },
    { id: 'line000001', type: 'line', order: 5, from: { x: 100, y: 90 }, to: { x: 300, y: 110 } },
    { id: 'label00001', type: 'text', order: 6, x: 190, y: 95, text: 'North' },
    { id: 'memo000001', type: 'text', order: 7, form: 'memo', x: 180, y: 80, width: 40, height: 40, text: 'To do' },
  ],
});
const idsOf = (doc: ScribblesDocument): string[] => doc.objects.map(object => object.id);
/* ids as a drawing would make them, one after the other */
const made = (...ids: string[]): (() => string) => {
  const left = [...ids];
  return () => left.shift() ?? 'none000000';
};

test('the stroke eraser takes every stroke its circle came over as a whole, and leaves every shape, line and text; a drag over no stroke gives the drawing it was given', () => {
  /* through the crossing: the two strokes that cross, and nothing else of all that lies there */
  const through = eraseStrokes(CROSSED, [190, 90, 210, 110], 4);
  assert.deepEqual(idsOf(through), ['away000001', 'shape00001', 'line000001', 'label00001', 'memo000001']);
  for (const id of idsOf(through)) {
    assert.equal(byId(through, id), byId(CROSSED, id), id);
  }
  assert.deepEqual(written(through), through);
  assert.equal(CROSSED.objects.length, 7, 'the drawing that was handed is changed');
  /* one that is only touched at its width goes as a whole: the stroke across is 4 wide */
  assert.deepEqual(idsOf(eraseStrokes(CROSSED, [120, 105], 4)), idsOf(CROSSED).slice(1));
  assert.equal(eraseStrokes(CROSSED, [120, 107], 4), CROSSED);
  /* a drag over a shape, a line and a text alone, over nothing, and one that is no path */
  assert.equal(eraseStrokes(CROSSED, [160, 60, 170, 70], 4), CROSSED);
  assert.equal(eraseStrokes(CROSSED, [0, 400, 50, 400], 4), CROSSED);
  assert.equal(eraseStrokes(CROSSED, [], 4), CROSSED);
  assert.equal(eraseStrokes(CROSSED, [200, Number.NaN], 4), CROSSED);
  assert.equal(eraseStrokes(CROSSED, [200, 100], Number.NaN), CROSSED);
  assert.equal(eraseStrokes(CROSSED, [120, 101], 0), CROSSED);
});

test('the area eraser takes what was under its circle: of the parts that are left of a stroke the first keeps its id and its line of the file, the others are added with new ids, and each has the look, the turn and the order of the stroke', () => {
  /* down through the crossing, along the stroke that runs down: both strokes are left as two parts */
  const cut = eraseArea(CROSSED, [200, 80, 200, 120], 4, made('part000001', 'part000002'));
  assert.deepEqual(idsOf(cut), [...idsOf(CROSSED), 'part000001', 'part000002']);
  assert.deepEqual(byId(cut, 'across0001'), {
    id: 'across0001',
    type: 'stroke',
    order: 1,
    x: 100,
    y: 100,
    width: 94,
    height: 0,
    dash: 'dashed',
    size: 4,
    colour: 'red',
    points: [0, 0, 94, 0],
  });
  assert.deepEqual(byId(cut, 'part000001'), { ...byId(cut, 'across0001'), id: 'part000001', x: 206 });
  assert.deepEqual(byId(cut, 'down000001'), {
    id: 'down000001',
    type: 'stroke',
    order: 2,
    x: 200,
    y: 0,
    width: 0,
    height: 75,
    points: [0, 0, 0, 75],
  });
  assert.deepEqual(byId(cut, 'part000002'), { ...byId(cut, 'down000001'), id: 'part000002', y: 125 });
  /* everything else is the object it was, and the file holds what is left as it is */
  for (const id of idsOf(CROSSED).slice(2)) {
    assert.equal(byId(cut, id), byId(CROSSED, id), id);
  }
  assert.deepEqual(written(cut), cut);
  assert.equal((byId(CROSSED, 'across0001') as ScribblesStroke).width, 200, 'the drawing that was handed is changed');
  /* a new id is one no object of the drawing has, also not a part that was added before it */
  const again = eraseArea(
    CROSSED,
    [200, 80, 200, 120],
    4,
    made('away000001', 'part000001', 'part000001', 'part000002'),
  );
  assert.deepEqual(idsOf(again).slice(-2), ['part000001', 'part000002']);
});

test('a stroke the area eraser takes whole leaves nothing, one it cuts in several places leaves as many strokes as there are parts, and a drag over no stroke gives the drawing it was given', () => {
  /* all of the stroke that lies away: it is gone and nothing is added */
  const whole = eraseArea(CROSSED, [90, 300, 310, 300], 4, made('part000001'));
  assert.deepEqual(
    idsOf(whole),
    idsOf(CROSSED).filter(id => id !== 'away000001'),
  );
  for (const id of idsOf(whole)) {
    assert.equal(byId(whole, id), byId(CROSSED, id), id);
  }
  /* in two places: three strokes, in the order of the line */
  const twice = eraseArea(CROSSED, [150, 290, 150, 320, 250, 320, 250, 290], 4, made('part000001', 'part000002'));
  assert.deepEqual(
    ['away000001', 'part000001', 'part000002'].map(id => box(twice, id)),
    [
      [100, 300, 45, 0, undefined],
      [155, 300, 90, 0, undefined],
      [255, 300, 45, 0, undefined],
    ],
  );
  assert.deepEqual(written(twice), twice);
  /* over a shape, a line and a text alone, over nothing, and what is no path or no size */
  assert.equal(eraseArea(CROSSED, [160, 60, 170, 70], 4), CROSSED);
  assert.equal(eraseArea(CROSSED, [0, 400, 50, 400], 4), CROSSED);
  assert.equal(eraseArea(CROSSED, [], 4), CROSSED);
  assert.equal(eraseArea(CROSSED, [200, Number.NaN], 4), CROSSED);
  assert.equal(eraseArea(CROSSED, [200, 100], 0), CROSSED);
});

test('what the area eraser leaves of a stroke that is turned is turned as it was, and of a brush has its widths', () => {
  const doc = written({
    objects: [
      {
        id: 'turned0001',
        type: 'stroke',
        order: 1,
        x: 100,
        y: 100,
        width: 200,
        height: 0,
        rotation: 90,
        points: [0, 0, 200, 0],
      },
      {
        id: 'brush00001',
        type: 'stroke',
        order: 2,
        x: 100,
        y: 400,
        width: 200,
        height: 0,
        pen: 'brush',
        size: 10,
        points: [0, 0, 200, 0],
        widths: [0.4, 1.6],
      },
    ],
  });
  const cut = eraseArea(eraseArea(doc, [200, 100], 5, made('part000001')), [150, 400], 5, made('part000002'));
  assert.deepEqual(
    ['turned0001', 'part000001'].map(id => box(cut, id)),
    [
      [153, 47, 94, 0, 90],
      [153, 153, 94, 0, 90],
    ],
  );
  const [first, second] = leading(
    ['brush00001', 'part000002'].map(id => byId(cut, id) as ScribblesStroke),
    2,
  );
  assert.deepEqual(
    [first.points, first.widths],
    [
      [0, 0, 37, 0],
      [0.4, 0.6],
    ],
  );
  assert.deepEqual([second.x, second.points, second.widths], [163, [0, 0, 137, 0], [0.8, 1.6]]);
  assert.deepEqual([second.pen, second.size, second.order], ['brush', 10, 2]);
  assert.deepEqual(written(cut), cut);
});

/* ---- texts (research R14) --------------------------------------------------------------------------------------- */

const texts = (doc: ScribblesDocument): ScribblesText[] =>
  doc.objects.filter((object): object is ScribblesText => object.type === 'text');
/* what measures a text in these tests: every letter half as wide as the letters are high, a line a fifth higher than
   they are, and a text that wraps broken after as many letters as its width holds */
/* where a text is and how large its box is */
const boxed = (text: ScribblesText): Array<number | undefined> => [text.x, text.y, text.width, text.height];
const MEASURE: Measure = (words, wrap) => {
  const size = words.textSize ?? 16;
  const most = wrap === undefined ? Infinity : Math.max(1, Math.floor(wrap / (size / 2)));
  const lines = (words.text ?? '').split('\n').flatMap(line => {
    const parts: string[] = [];
    for (let at = 0; at === 0 || at < line.length; at += most) {
      parts.push(line.slice(at, at + most));
    }
    return parts;
  });
  return [Math.max(...lines.map(line => line.length)) * (size / 2), lines.length * size * 1.2];
};

test('a label is added at a place and a memo in a box, over all others: each says what was typed, and of how it is written what is not the default', () => {
  const label = addLabel(MIXED, [100.04, 50.26], 'North\nand south', {}, () => 'label00002');
  assert.deepEqual(label.ids, ['label00002']);
  assert.deepEqual(byId(label.doc, 'label00002'), {
    id: 'label00002',
    type: 'text',
    order: 6,
    x: 100,
    y: 50.3,
    text: 'North\nand south',
  });
  assert.equal(byId(label.doc, 'memo000001'), byId(MIXED, 'memo000001'), 'another object is another object');
  const memo = addMemo(label.doc, { x: 10.04, y: 20, width: 160, height: 80.06 }, 'To do', {}, () => 'memo000002');
  assert.deepEqual(byId(memo.doc, 'memo000002'), {
    id: 'memo000002',
    type: 'text',
    order: 7,
    form: 'memo',
    x: 10,
    y: 20,
    width: 160,
    height: 80.1,
    text: 'To do',
  });
  assert.deepEqual(written(memo.doc), memo.doc);
  /* how it is written, where that is not what a text has by itself; a label has no background */
  const look = {
    font: 'hand',
    textSize: 24.04,
    weight: 'bold',
    italic: true,
    align: 'centre',
    colour: 'red',
    fill: 'yellow',
    size: 6,
  } as const;
  const said = addLabel(EMPTY, [0, 0], 'Loud', look, () => 'label00003').doc.objects[0];
  assert.deepEqual(said, {
    id: 'label00003',
    type: 'text',
    order: 1,
    x: 0,
    y: 0,
    text: 'Loud',
    font: 'hand',
    textSize: 24,
    weight: 'bold',
    italic: true,
    align: 'centre',
    colour: 'red',
  });
  const note = addMemo(EMPTY, { x: 0, y: 0, width: 100, height: 50 }, 'Note', look, () => 'memo000003').doc.objects[0];
  assert.deepEqual(note, {
    ...said,
    id: 'memo000003',
    form: 'memo',
    width: 100,
    height: 50,
    text: 'Note',
    fill: 'yellow',
  });
  const plain = {
    font: 'sans',
    textSize: 16,
    weight: 'normal',
    italic: false,
    align: 'left',
    colour: 'ink',
    fill: 'none',
  } as const;
  assert.deepEqual(Object.keys(nth(addLabel(EMPTY, [0, 0], 'Quiet', plain).doc.objects, 0)).sort(), [
    'id',
    'order',
    'text',
    'type',
    'x',
    'y',
  ]);
  assert.equal(
    'fill' in nth(addMemo(EMPTY, { x: 0, y: 0, width: 9, height: 9 }, 'Quiet', plain).doc.objects, 0),
    false,
  );
  for (const doc of [memo.doc, { objects: [said] }, { objects: [note] }]) {
    assert.deepEqual(written(doc), doc);
  }
});

test('what is typed is kept as plain lines, without what trails it; a text that says nothing, a place that is none and a box without a size add nothing', () => {
  const [typed] = leading(texts(addLabel(EMPTY, [0, 0], '  one\r\ntwo\rthree \n\n  ').doc), 1);
  assert.equal(typed.text, '  one\ntwo\nthree');
  for (const nothing of ['', '   ', '\n \n', '\t']) {
    assert.equal(addLabel(MIXED, [0, 0], nothing).doc, MIXED);
    assert.deepEqual(addLabel(MIXED, [0, 0], nothing).ids, []);
    assert.equal(addMemo(MIXED, { x: 0, y: 0, width: 10, height: 10 }, nothing).doc, MIXED);
  }
  assert.equal(addLabel(MIXED, [Number.NaN, 0], 'a').doc, MIXED);
  assert.equal(addLabel(MIXED, [0, Infinity], 'a').doc, MIXED);
  for (const box of [
    { x: 0, y: 0, width: 0, height: 10 },
    { x: 0, y: 0, width: 10, height: -1 },
    { x: Number.NaN, y: 0, width: 10, height: 10 },
  ]) {
    assert.equal(addMemo(MIXED, box, 'a').doc, MIXED);
  }
  /* an id no object of the drawing has */
  const ids = ['label00001', 'memo000001', 'fresh00001'];
  assert.deepEqual(addLabel(MIXED, [0, 0], 'a', {}, () => present(ids.shift(), 'ids.shift()')).ids, ['fresh00001']);
});

test('a memo is as high as what it says needs, measured by what the caller hands: never lower than it was drawn, and higher where its text wraps over more lines', () => {
  /* 40 wide holds five letters of 16 a line; a line is 19.2 high */
  const made = (text: string, height: number): ScribblesText =>
    nth(texts(addMemo(EMPTY, { x: 10, y: 10, width: 40, height }, text, {}, undefined, MEASURE).doc), 0);
  assert.equal(made('abcde', 60).height, 60);
  assert.equal(made('abcdefghijkl', 20).height, 57.6);
  assert.equal(made('abcdefghijkl', 100).height, 100);
  /* without a measure it is as it was drawn */
  assert.equal(nth(texts(addMemo(EMPTY, { x: 0, y: 0, width: 40, height: 20 }, 'abcdefghijkl').doc), 0).height, 20);
  /* what is typed into it later makes it higher, and its corner stays where it is; less text leaves it as high */
  const doc = { objects: [made('abcde', 20)] };
  const more = nth(texts(setText(doc, nth(doc.objects, 0).id, 'abcdefghijklmnop', MEASURE)), 0);
  assert.deepEqual([more.x, more.y, more.width, more.height], [10, 10, 40, 76.8]);
  const less = nth(texts(setText({ objects: [more] }, more.id, 'ab', MEASURE)), 0);
  assert.deepEqual([less.x, less.y, less.width, less.height, less.text], [10, 10, 40, 76.8, 'ab']);
  /* a memo that is turned grows away from its upper side, which stays where it is drawn: turned a quarter, to its left */
  const turned = { objects: [standIn<ScribblesText>({ ...made('abcde', 20), rotation: 90 })] };
  const grown = nth(texts(setText(turned, nth(turned.objects, 0).id, 'abcdefghij', MEASURE)), 0);
  assert.deepEqual([grown.x, grown.y, grown.width, grown.height, grown.rotation], [0.8, 0.8, 40, 38.4, 90]);
});

test('what a label or a memo says is changed, and one that says nothing is gone; the same text and an object that is not there change nothing', () => {
  const edited = setText(MIXED, 'label00001', 'South');
  assert.deepEqual(byId(edited, 'label00001'), {
    id: 'label00001',
    type: 'text',
    order: 4,
    x: 400,
    y: 20,
    text: 'South',
  });
  assert.deepEqual(
    edited.objects.filter(object => object.id !== 'label00001'),
    MIXED.objects.filter(object => object.id !== 'label00001'),
  );
  assert.equal(byId(edited, 'memo000001'), byId(MIXED, 'memo000001'));
  assert.equal(setText(MIXED, 'label00001', 'North'), MIXED);
  assert.equal(setText(MIXED, 'label00001', 'North  \n'), MIXED);
  assert.equal(setText(MIXED, 'zzzzzzzzzz', 'a'), MIXED);
  /* a stroke carries no text */
  assert.equal(setText(MIXED, 'stroke0001', 'a'), MIXED);
  for (const id of ['label00001', 'memo000001']) {
    const gone = setText(MIXED, id, ' \n ');
    assert.deepEqual(
      gone.objects,
      MIXED.objects.filter(object => object.id !== id),
    );
    assert.deepEqual(written(gone), gone);
  }
  assert.deepEqual(written(edited), edited);
});

test('a shape and a line carry a text of their own, typed later: it is kept with the object, and taken away with how it was written', () => {
  const named = setText(setText(MIXED, 'shape00001', 'Ingest\nall'), 'line000001', 'every 15 minutes');
  const shape = byId(named, 'shape00001') as ScribblesShape;
  assert.deepEqual(shape, { ...(byId(MIXED, 'shape00001') as ScribblesShape), text: 'Ingest\nall' });
  const line = byId(named, 'line000001') as Extract<ScribblesObject, { type: 'line' }>;
  assert.equal(line.text, 'every 15 minutes');
  /* a line that is written says where its ends are now */
  assert.deepEqual(line.from, { object: 'shape00001', anchor: 'right', x: 150, y: 170 });
  assert.deepEqual(written(named), named);
  /* it goes along: the object is moved, turned and scaled with it, and copied with it */
  const moved = move(named, ['shape00001'], 10, 10);
  assert.equal((byId(moved, 'shape00001') as ScribblesShape).text, 'Ingest\nall');
  /* how it is written is the object's, in the keys of a text; its colour is apart from the colour of the line */
  const styled = setLook(named, ['shape00001', 'line000001'], {
    font: 'mono',
    textSize: 12,
    textColour: 'red',
    align: 'left',
  });
  const { font, textSize, textColour, align, colour } = byId(styled, 'shape00001') as ScribblesShape;
  assert.deepEqual([font, textSize, textColour, align, colour], ['mono', 12, 'red', 'left', undefined]);
  assert.equal((byId(styled, 'line000001') as ScribblesShape).textColour, 'red');
  assert.deepEqual(written(styled), styled);
  /* without its text the object is as it was before it had one */
  const bare = setText(setText(styled, 'shape00001', ''), 'line000001', '  ');
  assert.deepEqual(byId(bare, 'shape00001'), byId(MIXED, 'shape00001'));
  assert.deepEqual(byId(bare, 'line000001'), byId(MIXED, 'line000001'));
  assert.deepEqual(written(bare), bare);
  assert.equal(setText(MIXED, 'shape00001', ''), MIXED);
});

test('a text has a font, a size of its letters, a weight, italic, an alignment and a colour, for one and for several: what is the default is not said, and what a file may not hold is not taken', () => {
  const loud = setLook(MIXED, ['label00001', 'memo000001'], {
    font: 'serif',
    textSize: 31.96,
    weight: 'semibold',
    italic: true,
    align: 'right',
    colour: 'blue',
    fill: 'yellow',
  });
  const label = byId(loud, 'label00001') as ScribblesText;
  assert.deepEqual(label, {
    id: 'label00001',
    type: 'text',
    order: 4,
    x: 400,
    y: 20,
    text: 'North',
    font: 'serif',
    textSize: 32,
    weight: 'semibold',
    italic: true,
    align: 'right',
    colour: 'blue',
  });
  const memo = byId(loud, 'memo000001') as ScribblesText;
  assert.deepEqual([memo.font, memo.italic, memo.fill, memo.width], ['serif', true, 'yellow', 120]);
  assert.deepEqual(written(loud), loud);
  assert.deepEqual(sharedLook(loud, ['label00001', 'memo000001']).look, {
    colour: 'blue',
    fill: 'yellow',
    font: 'serif',
    textSize: 32,
    weight: 'semibold',
    italic: true,
    align: 'right',
  });
  /* back to what a text has by itself: the keys are gone */
  const quiet = setLook(loud, ['label00001', 'memo000001'], {
    font: 'sans',
    textSize: 16,
    weight: 'normal',
    italic: false,
    align: 'left',
    colour: 'ink',
    fill: 'none',
  });
  assert.deepEqual(quiet.objects, MIXED.objects);
  /* the same look again changes nothing */
  assert.equal(setLook(loud, ['label00001'], { font: 'serif', italic: true }), loud);
  /* what a file may not hold */
  for (const look of [
    { font: 'comic' },
    { textSize: 3 },
    { textSize: 257 },
    { weight: 'heavy' },
    { align: 'middle' },
    { textSize: Number.NaN },
  ]) {
    assert.equal(setLook(MIXED, ['label00001'], look as never), MIXED);
  }
  /* a shape and a line that say nothing have no text to write otherwise, and a stroke never has */
  assert.equal(
    setLook(MIXED, ['shape00001', 'line000001', 'stroke0001'], { font: 'mono', italic: true, textColour: 'red' }),
    MIXED,
  );
  assert.deepEqual(sharedLook(MIXED, ['shape00001']).has, ['dash', 'size', 'colour', 'fill']);
  /* a shape with a text has the keys of a text, with its own alignment and colour where it says none */
  const named = setText(MIXED, 'shape00001', 'Ingest');
  assert.deepEqual(sharedLook(named, ['shape00001']), {
    has: ['dash', 'size', 'colour', 'fill', 'font', 'textSize', 'weight', 'italic', 'align', 'textColour'],
    look: {
      dash: 'solid',
      size: 2,
      colour: 'ink',
      fill: 'blue',
      font: 'sans',
      textSize: 16,
      weight: 'normal',
      italic: false,
      align: 'centre',
      textColour: 'ink',
    },
  });
  /* a label is written from the left and a shape's own text in the middle: together they have no alignment in common */
  assert.equal('align' in sharedLook(named, ['shape00001', 'label00001']).look, false);
  assert.equal(setLook(named, ['shape00001'], { align: 'centre' }), named);
  assert.equal(
    (byId(setLook(named, ['label00001'], { align: 'centre' }), 'label00001') as ScribblesText).align,
    'centre',
  );
});

test('a label that is scaled has letters of another size, between the smallest and the largest a file holds, and stays where the scaling puts what it measures; a memo has another box and the letters it had', () => {
  /* "North" at 16 measures 40 by 19.2 */
  const about: [number, number] = [400, 20];
  const twice = scale(MIXED, ['label00001', 'memo000001'], { across: 2, down: 2, about, turn: 0 }, MEASURE);
  const label = byId(twice, 'label00001') as ScribblesText;
  assert.deepEqual(label, { id: 'label00001', type: 'text', order: 4, x: 400, y: 20, text: 'North', textSize: 32 });
  const memo = byId(twice, 'memo000001') as ScribblesText;
  assert.deepEqual([memo.x, memo.y, memo.width, memo.height, memo.textSize], [400, 180, 240, 160, undefined]);
  assert.deepEqual(written(twice), twice);
  /* about its lower right corner: the corner stays, and the label is where its new size puts it */
  const smaller = byId(
    scale(MIXED, ['label00001'], { across: 0.5, down: 0.5, about: [440, 39.2], turn: 0 }, MEASURE),
    'label00001',
  ) as ScribblesText;
  assert.deepEqual([smaller.x, smaller.y, smaller.textSize], [420, 29.6, 8]);
  /* a side alone scales the letters as much: a text is not stretched */
  const wider = byId(
    scale(MIXED, ['label00001'], { across: 1.5, down: 1, about, turn: 0 }, MEASURE),
    'label00001',
  ) as ScribblesText;
  assert.deepEqual([wider.x, wider.y, wider.textSize], [400, 15.2, 24]);
  /* no smaller than 4 and no larger than 256 */
  const most = byId(
    scale(MIXED, ['label00001'], { across: 100, down: 100, about, turn: 0 }, MEASURE),
    'label00001',
  ) as ScribblesText;
  assert.equal(most.textSize, 256);
  const least = byId(
    scale(MIXED, ['label00001'], { across: 0.01, down: 0.01, about, turn: 0 }, MEASURE),
    'label00001',
  ) as ScribblesText;
  assert.equal(least.textSize, 4);
  /* back at its default the size is not said */
  const back = scale(twice, ['label00001'], { across: 0.5, down: 0.5, about, turn: 0 }, MEASURE);
  assert.deepEqual(byId(back, 'label00001'), byId(MIXED, 'label00001'));
  for (const doc of [twice, back]) {
    assert.equal('width' in byId(doc, 'label00001'), false, 'a label has a size in its file');
  }
});

test('a label is turned about the middle of what it measures, and with others about the place they are turned about', () => {
  /* "North" at 16 measures 40 by 19.2: its middle is at 420, 29.6 */
  const own = byId(turn(MIXED, ['label00001'], 90, [420, 29.6], false, MEASURE), 'label00001') as ScribblesText;
  assert.deepEqual(own, { id: 'label00001', type: 'text', order: 4, x: 400, y: 20, text: 'North', rotation: 90 });
  const round = byId(turn(MIXED, ['label00001'], 180, [400, 20], false, MEASURE), 'label00001') as ScribblesText;
  assert.deepEqual([round.x, round.y, round.rotation], [360, 0.8, 180]);
  assert.equal('width' in round, false);
  for (const turned of [own, round]) {
    assert.deepEqual(written({ objects: [turned] }), { objects: [turned] });
  }
});

test('a memo whose letters get larger or whose box gets narrower is as high as its text needs afterwards, by what the caller measures with, and without a measure it is the box it was', () => {
  const doc = addMemo(EMPTY, { x: 0, y: 0, width: 40, height: 40 }, 'abcde', {}, () => 'memo000009', MEASURE).doc;
  assert.deepEqual(boxed(nth(texts(doc), 0)), [0, 0, 40, 40]);
  /* twice as large letters: two fit on a line, so there are three lines of 38.4 */
  const larger = nth(texts(setLook(doc, ['memo000009'], { textSize: 32 }, MEASURE)), 0);
  assert.deepEqual([larger.textSize, ...boxed(larger)], [32, 0, 0, 40, 115.2]);
  assert.deepEqual(boxed(nth(texts(setLook(doc, ['memo000009'], { textSize: 32 })), 0)), [0, 0, 40, 40]);
  /* what leaves its lines as they are leaves its box */
  assert.deepEqual(
    boxed(nth(texts(setLook(doc, ['memo000009'], { colour: 'red', weight: 'bold' }, MEASURE)), 0)),
    [0, 0, 40, 40],
  );
  /* half as wide: two letters fit on a line, so there are three lines of 19.2 */
  const narrow = { across: 0.5, down: 1, about: [0, 0] as [number, number], turn: 0 };
  assert.deepEqual(boxed(nth(texts(scale(doc, ['memo000009'], narrow, MEASURE)), 0)), [0, 0, 20, 57.6]);
  assert.deepEqual(boxed(nth(texts(scale(doc, ['memo000009'], narrow)), 0)), [0, 0, 20, 40]);
  /* and never lower than its text: a memo that is made lower than its one line is as high as that */
  const low = { across: 1, down: 0.25, about: [0, 0] as [number, number], turn: 0 };
  assert.deepEqual(boxed(nth(texts(scale(doc, ['memo000009'], low, MEASURE)), 0)), [0, 0, 40, 19.2]);
});

test('a label that is turned keeps the corner its first line starts at where it is drawn when it says more or is written larger, and one that is not turned its place', () => {
  const upright = addLabel(EMPTY, [0, 0], 'ab', {}, () => 'label00009').doc;
  assert.deepEqual(boxed(nth(texts(setText(upright, 'label00009', 'abcd', MEASURE)), 0)).slice(0, 2), [0, 0]);
  assert.deepEqual(
    boxed(nth(texts(setLook(upright, ['label00009'], { textSize: 32 }, MEASURE)), 0)).slice(0, 2),
    [0, 0],
  );
  /* turned a quarter about the middle of its 16 by 19.2: its corner is drawn at 17.6, 1.6 */
  const turned: ScribblesDocument = { objects: [{ ...nth(texts(upright), 0), rotation: 90 }] };
  const more = nth(texts(setText(turned, 'label00009', 'abcd', MEASURE)), 0);
  assert.deepEqual([more.text, more.x, more.y, more.rotation], ['abcd', -8, 8, 90]);
  assert.ok(!('width' in more) && !('height' in more));
  const larger = nth(texts(setLook(turned, ['label00009'], { textSize: 32 }, MEASURE)), 0);
  assert.deepEqual([larger.textSize, larger.x, larger.y, larger.rotation], [32, -17.6, -1.6, 90]);
  /* without a measure nobody knows how large it is, and it stays where it says */
  assert.deepEqual(
    [nth(texts(setText(turned, 'label00009', 'abcd')), 0).x, nth(texts(setText(turned, 'label00009', 'abcd')), 0).y],
    [0, 0],
  );
  /* what leaves its size leaves its place */
  assert.deepEqual(
    [
      nth(texts(setLook(turned, ['label00009'], { colour: 'red' }, MEASURE)), 0).x,
      nth(texts(setLook(turned, ['label00009'], { colour: 'red' }, MEASURE)), 0).y,
    ],
    [0, 0],
  );
});
