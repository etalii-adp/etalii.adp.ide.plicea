/* What a change of an SVG writes (format/edit.ts, format/transform.ts): only what it is about, so that the comments,
   the white space, the definitions and what another program wrote stay byte for byte; and what it writes: a shape moved
   in its own attributes, a turned one in its transform, groups made and taken away with what they looked like. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { added, copied, setId, setStyle, setText, setTitle, without } from '../format/elements';
import { addedShape, distributed, fitted, markupsOf, setPath, setView, toPath } from '../format/edit';
import { aligned, duplicated, grouped, ordered, pasted, ungrouped } from '../format/arrange';
import { boxOfNode } from '../format/geometry';
import {
  boxOnto,
  IDENTITY,
  moved,
  readTransform,
  scaled,
  times,
  turned,
  type Box,
  type Matrix,
} from '../format/matrix';
import { readSvg } from '../format/read';
import { each, transformed } from '../format/transform';
import { readPath, segmentsOf } from '../format/path';
import { present } from '../../../../../core/platform/present';

const DRAWING = `<?xml version="1.0"?>
<!-- made by hand -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 200 100">
  <defs>
    <linearGradient id="sky"><stop offset="0"/></linearGradient>
    <linearGradient id="fixed" gradientUnits="userSpaceOnUse" x2="10"><stop offset="0"/></linearGradient>
  </defs>
  <style>.warm { fill: orange }</style>
  <rect id="r"   x='10' y="10" width="20" height="10"  inkscape:label="Box"/> <!-- the box -->
  <g id="g" transform="translate(5 5)" fill="red">
    <circle id="c" cx="50" cy="20" r="10"/>
    <path id="p" d="m1 1l2 2 3 0z" class="warm"/>
  </g>
  <text id="t" x="10" y="90">Hello &amp; you</text>
</svg>
`;
const boxAt = (text: string, key: string): Box => {
  const document = readSvg(text);
  return present(boxOfNode(document, present(document.byKey.get(key), key)), `the box of ${key}`);
};
const near = (a: Box, b: Box, by = 0.01): void => {
  for (const side of ['x', 'y', 'width', 'height'] as const) {
    assert.ok(Math.abs(a[side] - b[side]) <= by, `${side}: ${a[side]} is not ${b[side]}`);
  }
};

test('a shape that moves is changed in its own attributes alone', () => {
  const now = transformed(DRAWING, each(['r'], moved(5, -2.5)));
  assert.equal(now, DRAWING.replace(`x='10' y="10"`, `x='15' y="7.5"`));
  assert.equal(transformed(now, each(['r'], moved(-5, 2.5))), DRAWING, 'and moved back it is the file it was');
});

test('a circle and a path in a group that is moved are moved by what is seen', () => {
  const now = transformed(DRAWING, each(['c', 'p'], moved(1, 2)));
  assert.match(now, /<circle id="c" cx="51" cy="22" r="10"\/>/);
  assert.match(now, /d="m2 3l2 2l3 0z"/);
});

test('a group is moved by its transform, and a second move does not add another', () => {
  const now = transformed(transformed(DRAWING, each(['g'], moved(1, 2))), each(['g'], moved(1, 2)));
  assert.match(now, /transform="translate\(7 9\)"/);
});

test('what is in a group that is selected with it is not moved twice', () => {
  const now = transformed(DRAWING, each(['g', 'c'], moved(1, 0)));
  assert.match(now, /translate\(6 5\)/);
  assert.match(now, /cx="50"/);
});

test('a shape painted by a gradient that is placed on the drawing takes it along', () => {
  const text = DRAWING.replace('id="r"', 'id="r" fill="url(#fixed)"');
  assert.match(transformed(text, each(['r'], moved(5, 0))), /x='10'[^>]*transform="translate\(5 0\)"/);
  const own = DRAWING.replace('id="r"', 'id="r" fill="url(#sky)"');
  assert.match(transformed(own, each(['r'], moved(5, 0))), /x='15'/);
});

test('every way of transforming shows an element where the matrix takes it', () => {
  const ways: ReadonlyArray<readonly [string, Matrix]> = [
    ['move', moved(12, -7)],
    ['grow', scaled(2, 2, { x: 10, y: 10 })],
    ['stretch', scaled(2, 0.5, { x: 0, y: 50 })],
    ['flip', scaled(-1, 1, { x: 100, y: 0 })],
    ['a quarter turn', turned(90, { x: 100, y: 50 })],
  ];
  for (const [name, m] of ways) {
    for (const key of ['r', 'c', 'p', 'g']) {
      near(boxAt(transformed(DRAWING, each([key], m)), key), boxOnto(m, boxAt(DRAWING, key)), 0.02);
      assert.ok(name);
    }
  }
});

test('a circle that is stretched becomes an ellipse, and an arc that is stretched curves', () => {
  const wide = transformed(DRAWING, each(['c'], scaled(2, 1)));
  assert.match(wide, /<ellipse id="c" cx="105" cy="20" rx="20" ry="10"\/>/);
  const arc = DRAWING.replace('m1 1l2 2 3 0z', 'M0 0A5 5 0 0 1 10 0');
  near(boxAt(transformed(arc, each(['p'], scaled(2, 1))), 'p'), boxOnto(scaled(2, 1), boxAt(arc, 'p')));
});

test('a turn is written about its middle, and a turned shape that moves stays turned', () => {
  const now = transformed(DRAWING, each(['r'], turned(30, { x: 20, y: 15 })));
  assert.match(now, /transform="rotate\(30 20 15\)"/);
  const after = transformed(now, each(['r'], moved(10, 0)));
  assert.match(after, /x='20'/);
  assert.match(after, /transform="rotate\(30 30 15\)"/);
  const back = transformed(after, each(['r'], turned(-30, { x: 30, y: 15 })));
  assert.doesNotMatch(back, /transform="rotate/);
});

test('a turned shape is resized as it stands', () => {
  const now = transformed(DRAWING, each(['r'], turned(30, { x: 20, y: 15 })));
  const wide = transformed(now, each(['r'], scaled(2, 1, { x: 10, y: 10 })), { within: true });
  assert.match(wide, /width="40" height="10"/);
  assert.match(wide, /rotate\(30 20 15\)/);
});

test('a text moves with the parts of it that have a place', () => {
  const text = DRAWING.replace(
    'Hello &amp; you',
    '<tspan x="10" dy="0">Hello</tspan><tspan x="10" dy="1.2em">you</tspan>',
  );
  const now = transformed(text, each(['t'], moved(5, 1)));
  assert.match(now, /<text id="t" x="15" y="91"><tspan x="15" dy="0">Hello<\/tspan><tspan x="15" dy="1.2em">/);
});

test('a style is set where the file says it: an attribute, a style, or over a rule of its sheet', () => {
  assert.match(
    setStyle(DRAWING, ['r'], { fill: 'blue' }),
    /inkscape:label="Box" {2}fill="blue"\/>|inkscape:label="Box" fill="blue"\/>/,
  );
  const inline = DRAWING.replace('id="r"', 'id="r" style="fill:red; opacity: .5"');
  assert.match(setStyle(inline, ['r'], { fill: 'blue' }), /style="fill:blue;opacity:.5"/);
  assert.match(setStyle(DRAWING, ['p'], { fill: 'blue' }), /class="warm" style="fill:blue"/);
  /* a group passes it on, and what it holds that says it itself is set too */
  const group = setStyle(DRAWING.replace('r="10"', 'r="10" fill="none"'), ['g'], { fill: 'blue' });
  assert.match(group, /<g id="g" transform="translate\(5 5\)" fill="blue">/);
  assert.match(group, /r="10" fill="none"/);
  assert.match(group, /class="warm" style="fill:blue"/);
});

test('elements change places among those of their group, and what is between them stays', () => {
  const front = ordered(DRAWING, ['r'], 'front');
  assert.deepEqual(front.keys, ['r']);
  assert.ok(front.text.indexOf('id="r"') > front.text.indexOf('id="t"'));
  assert.ok(front.text.includes('<!-- the box -->') && front.text.includes('<!-- made by hand -->'));
  assert.equal(ordered(front.text, ['r'], 'back').text, DRAWING);
  assert.equal(ordered(ordered(DRAWING, ['r'], 'forward').text, ['r'], 'backward').text, DRAWING);
});

test('elements are grouped, and a group that is taken away leaves what it held as it looked', () => {
  const { text, keys } = grouped(DRAWING, ['r', 't']);
  const [id] = keys;
  assert.match(present(id, 'id'), /^a[0-9a-z]{25}$/);
  assert.deepEqual(
    readSvg(text)
      .byKey.get(present(id, 'id'))
      ?.children.map(one => one.key),
    ['r', 't'],
  );
  assert.equal(ungrouped(text, present(id, 'id')).text.includes(present(id, 'id')), false);
  const was = boxAt(DRAWING, 'c');
  const apart = ungrouped(DRAWING, 'g');
  assert.deepEqual(apart.keys, ['c', 'p']);
  near(boxAt(apart.text, 'c'), was);
  assert.match(apart.text, /<circle id="c" cx="55" cy="25" r="10" fill="red"\/>/);
  assert.match(apart.text, /class="warm"\/>/, 'what a rule says wins of what the group said');
  assert.throws(() => ungrouped(DRAWING.replace('fill="red"', 'opacity="0.5"'), 'g'), /opacity/);
  assert.throws(() => grouped(DRAWING, ['r', 'c']), /same group/);
});

test('copies have ids of their own, and refer to what they brought', () => {
  const text = DRAWING.replace('id="r"', 'id="r" fill="url(#sky)"');
  const twice = duplicated(text, ['g', 'r'], { x: 10, y: 10 });
  assert.equal(twice.keys.length, 2);
  const ids = [...twice.text.matchAll(/\sid="([^"]+)"/g)].map(one => one[1]);
  assert.equal(new Set(ids).size, ids.length, 'no id is there twice');
  /* into another drawing, with the gradient it is painted by, and without what Inkscape said of it */
  const other = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><g id="sky"/></defs></svg>';
  const into = pasted(other, copied(text, ['r', 'c']), { x: 0, y: 0 });
  const read = readSvg(into.text);
  assert.equal(read.fault, undefined);
  assert.doesNotMatch(into.text, /inkscape/);
  const paint = /fill="url\(#([^)]+)\)"/.exec(into.text)?.[1];
  assert.equal(read.byId.get(present(paint, 'paint'))?.local, 'linearGradient');
  near(boxOfNode(read, present(read.byKey.get(present(into.keys[1], 'key')), 'c')) as Box, boxAt(text, 'c'));
});

test('an element is taken away with its line, and new ones are put in front', () => {
  assert.equal(without(DRAWING, ['t']), DRAWING.replace(/ {2}<text.*\n/, ''));
  const { text, keys } = addedShape(DRAWING, { what: 'rect', x: 1, y: 2, width: 3, height: 4 }, { fill: 'red' });
  assert.match(text, /<\/text>\n {2}<rect id="a[0-9a-z]{25}" x="1" y="2" width="3" height="4" fill="red"\/>\n<\/svg>/);
  assert.equal(keys.length, 1);
  /* in a group that is moved, where it was drawn */
  const inside = addedShape(DRAWING, { what: 'ellipse', x: 50, y: 50, width: 20, height: 10 }, {}, 'g');
  near(boxAt(inside.text, present(inside.keys[0], 'key')), { x: 50, y: 50, width: 20, height: 10 });
  const empty = added('<svg xmlns="http://www.w3.org/2000/svg"/>\n', ['<g/>']);
  assert.equal(empty.text, '<svg xmlns="http://www.w3.org/2000/svg">\n  <g/>\n</svg>\n');
});

test('texts, titles and ids are written, and what refers to an id follows it', () => {
  assert.match(setText(DRAWING, 't', 'A < B'), /<text id="t" x="10" y="90">A &lt; B<\/text>/);
  const two = setText(DRAWING, 't', 'one\ntwo');
  assert.match(two, /<tspan x="10" dy="0">one<\/tspan><tspan x="10" dy="1.2em">two<\/tspan>/);
  assert.match(setText(two, 't', 'one\nthree'), /dy="1.2em">three</);
  const titled = setTitle(DRAWING, 'r', 'A box');
  assert.match(titled, /inkscape:label="Box"><title>A box<\/title><\/rect>/);
  assert.match(setTitle(DRAWING, 'g', 'Both'), /fill="red">\n {4}<title>Both<\/title>\n {4}<circle/);
  assert.match(setTitle(titled, 'r', 'Crate'), /<title>Crate<\/title>/);
  const used = DRAWING.replace('id="r"', 'id="r" fill="url(#sky)"');
  assert.match(setId(used, 'sky', 'heaven'), /fill="url\(#heaven\)"/);
  assert.throws(() => setId(used, 'sky', 'r'), /Another element/);
});

test('elements line up, and the room between them is made the same', () => {
  const boxes = (text: string): Map<string, Box> => new Map(['r', 'c', 'p'].map(key => [key, boxAt(text, key)]));
  const now = aligned(DRAWING, boxes(DRAWING), 'left');
  assert.deepEqual(
    [...boxes(now).values()].map(box => Math.round(box.x)),
    [6, 6, 6],
  );
  const apart = [...boxes(distributed(DRAWING, boxes(DRAWING), true)).values()].sort((a, b) => a.x - b.x);
  const [a, b, c] = [present(apart[0], '0'), present(apart[1], '1'), present(apart[2], '2')];
  assert.ok(Math.abs(b.x - a.x - a.width - (c.x - b.x - b.width)) < 0.02);
});

test('a shape becomes a path that is drawn alike, and its points are moved', () => {
  const now = toPath(DRAWING, ['r', 'c']);
  near(boxAt(now, 'r'), boxAt(DRAWING, 'r'));
  near(boxAt(now, 'c'), boxAt(DRAWING, 'c'));
  assert.match(now, /<path id="r" {2}inkscape:label="Box"/);
  const line = setPath(DRAWING, 'p', segmentsOf(readPath('M0 0L1 1').commands));
  assert.match(line, /d="M0 0 L1 1"/);
});

test('the drawing is made as large as what is on it, and its size follows', () => {
  const sized = DRAWING.replace('viewBox', 'width="20cm" height="10cm" viewBox');
  assert.match(
    setView(sized, { x: 0, y: 0, width: 100, height: 100 }),
    /width="10cm" height="10cm" viewBox="0 0 100 100"/,
  );
  assert.match(fitted(DRAWING, { x: 6, y: 10, width: 50, height: 20 }, 1), /viewBox="5 9 52 22"/);
});

test('markup is taken as elements, and what runs is refused', () => {
  const document = readSvg(DRAWING);
  assert.equal(markupsOf('<g id="r"/><use href="#r"/>', document).length, 2);
  assert.doesNotMatch(markupsOf('<g id="r"/><use href="#r"/>', document).join(''), /"#?r"/);
  assert.deepEqual(markupsOf('<svg viewBox="0 0 1 1"><path d="M0 0"/></svg>', document), ['<path d="M0 0"/>']);
  assert.throws(() => markupsOf('<script>1</script>', document), /Scripts/);
  assert.throws(() => markupsOf('<rect onclick="1"/>', document), /handlers/);
  assert.throws(() => markupsOf('<rect>', document), /well-formed/);
});

test('a transform is read as SVG has it', () => {
  assert.deepEqual(readTransform('translate(1,2) scale(2)'), times(moved(1, 2), scaled(2, 2)));
  assert.deepEqual(readTransform(undefined), IDENTITY);
  assert.equal(readTransform('spin(3)'), undefined);
});
