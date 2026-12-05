/* The operations of a drawing (src/tools/adp/knowledge-scribbles/tools-operations.ts): one function a gesture, from a
   drawing to a drawing. A stroke that is drawn gets an id no object of the document has, lies over all others, or
   under them when a highlighter drew it, and is kept as its box and its points counted from it. The look of a stroke
   is changed and its points are left. A gesture that changes nothing gives the drawing it was given. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readScribbles, writeScribbles } from '../../src/storage/disk/scribbles';
import type { ScribblesDocument, ScribblesStroke } from '../../src/tools/adp/knowledge-scribbles/tools-document';
import { addStroke, objectId, setLook } from '../../src/tools/adp/knowledge-scribbles/tools-operations';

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
  const [stroke] = strokes(doc);
  assert.equal(stroke.type, 'stroke');
  assert.deepEqual(
    { x: stroke.x, y: stroke.y, width: stroke.width, height: stroke.height },
    { x: 92, y: 150, width: 131.5, height: 9.2 },
  );
  assert.deepEqual(stroke.points, [0, 4.1, 22.5, 0, 61, 9.2, 131.5, 5.5]);
  /* what has its default is not said, and a pen that is no brush has no widths */
  for (const key of ['pen', 'dash', 'size', 'colour', 'widths', 'rotation'] as const)
    assert.ok(!(key in stroke), `${key} is said of a stroke that has its default`);
  assert.notEqual(doc, EMPTY);
  assert.equal(EMPTY.objects.length, 0, 'the drawing that was handed is changed');
});

test('a stroke gets an id of ten characters of 0-9 and a-z that no object of the document has', () => {
  let doc = EMPTY;
  for (let i = 0; i < 200; i++) doc = addStroke(doc, { points: [i, i, i + 5, i + 5] });
  const ids = doc.objects.map(object => object.id);
  for (const id of ids) assert.match(id, /^[0-9a-z]{10}$/);
  assert.equal(new Set(ids).size, 200);
  /* an id the document has is not given again, however often it is made */
  const made = ['aaaaaaaaaa', 'aaaaaaaaaa', 'bbbbbbbbbb', 'cccccccccc'];
  const taken = addStroke(EMPTY, { points: [0, 0, 1, 1] }, () => made.shift()!);
  assert.equal(taken.objects[0].id, 'aaaaaaaaaa');
  const next = addStroke(taken, { points: [0, 0, 1, 1] }, () => made.shift()!);
  assert.equal(next.objects[1].id, 'bbbbbbbbbb');
  assert.deepEqual(made, ['cccccccccc']);
  /* one that is made is the end of an item's id, where it differs most */
  assert.match(objectId([]), /^[0-9a-z]{10}$/);
  assert.notEqual(objectId([]), objectId([]));
});

test('a stroke lies over all others, and a highlighter stroke under them', () => {
  const first = addStroke(EMPTY, { points: [0, 0, 5, 5] });
  assert.equal(first.objects[0].order, 1);
  const second = addStroke(first, { points: [0, 0, 5, 5], pen: 'marker' });
  assert.equal(second.objects[1].order, 2);
  const under = addStroke(second, { points: [0, 0, 5, 5], pen: 'highlighter' });
  assert.equal(under.objects[2].order, 0);
  const lower = addStroke(under, { points: [0, 0, 5, 5], pen: 'highlighter' });
  assert.equal(lower.objects[3].order, -1);
  const over = addStroke(lower, { points: [0, 0, 5, 5], pen: 'pencil' });
  assert.equal(over.objects[4].order, 3);
  /* the first of a document under nothing */
  assert.equal(addStroke(EMPTY, { points: [0, 0, 5, 5], pen: 'highlighter' }).objects[0].order, -1);
  /* the objects there were are the same objects, in the places they had */
  for (let i = 0; i < 4; i++) assert.equal(over.objects[i], lower.objects[i]);
});

test('a stroke says the pen type, stroke type, size and colour it was drawn with where they are not the default', () => {
  const doc = addStroke(EMPTY, { points: [0, 0, 5, 5], pen: 'marker', dash: 'dashed', size: 6, colour: '#ff00aa' });
  const [stroke] = strokes(doc);
  assert.deepEqual(
    { pen: stroke.pen, dash: stroke.dash, size: stroke.size, colour: stroke.colour },
    { pen: 'marker', dash: 'dashed', size: 6, colour: '#ff00aa' },
  );
  const plain = addStroke(EMPTY, { points: [0, 0, 5, 5], pen: 'pen', dash: 'solid', size: 2, colour: 'ink' });
  assert.deepEqual(Object.keys(plain.objects[0]).sort(), [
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
  const brush = strokes(addStroke(EMPTY, { points: [0, 0, 5, 5, 9, 9, 20, 4], pen: 'brush', widths }))[0];
  assert.deepEqual(brush.widths, [1.6, 1.2, 0.2, 2]);
  const pen = strokes(addStroke(EMPTY, { points: [0, 0, 5, 5, 9, 9, 20, 4], pen: 'pencil', widths }))[0];
  assert.ok(!('widths' in pen));
  /* a brush nobody timed, and one whose widths are not one a point, is drawn at its size throughout */
  assert.ok(!('widths' in strokes(addStroke(EMPTY, { points: [0, 0, 5, 5], pen: 'brush' }))[0]));
  assert.ok(!('widths' in strokes(addStroke(EMPTY, { points: [0, 0, 5, 5], pen: 'brush', widths: [1] }))[0]));
});

test('a stroke of one point is a dot: a box without a width and a height', () => {
  const [dot] = strokes(addStroke(EMPTY, { points: [40.26, 12] }));
  assert.deepEqual(
    { x: dot.x, y: dot.y, width: dot.width, height: dot.height, points: dot.points },
    { x: 40.3, y: 12, width: 0, height: 0, points: [0, 0] },
  );
  /* a pointer that did not move is a dot as well */
  const [still] = strokes(addStroke(EMPTY, { points: [7, 7, 7, 7, 7.01, 7] }));
  assert.deepEqual(still.points, [0, 0]);
  const [brushed] = strokes(addStroke(EMPTY, { points: [7, 7, 7, 7], pen: 'brush', widths: [1.4, 1.4] }));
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
  const [first, second] = strokes(doc);
  const looked = setLook(doc, [first.id], { pen: 'marker', dash: 'dash-dot', size: 12, colour: 'teal' });
  const [now, other] = strokes(looked);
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
  assert.deepEqual(
    { pen: coloured.objects[0].type === 'stroke' && coloured.objects[0].pen, has: 'colour' in coloured.objects[0] },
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
  const { id } = doc.objects[0];
  assert.deepEqual(strokes(setLook(doc, [id], { colour: 'red' }))[0].widths, [1.6, 1, 0.4]);
  const pencil = strokes(setLook(doc, [id], { pen: 'pencil' }))[0];
  assert.ok(!('widths' in pencil));
  assert.deepEqual(written({ objects: [pencil] }), { objects: [pencil] });
});

test('a look that changes nothing gives the drawing it was given', () => {
  const doc = addStroke(EMPTY, { points: [0, 0, 5, 5], pen: 'marker', size: 6 });
  const { id } = doc.objects[0];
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
