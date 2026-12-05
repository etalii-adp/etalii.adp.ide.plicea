/* A large drawing (spec 100, SC-005; research R6): five thousand objects with two hundred thousand points between
   them. It is read after every change of it, so a line that did not change must not be read again, and an object
   that did not change must not be written again. The times are printed, and each is held to a limit that leaves room
   for a machine that is slower than the one they were measured on. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ScribblesObject, ScribblesStroke } from '../../src/storage/documents';
import { readScribbles, writeScribbles } from '../../src/storage/disk/scribbles';

const OBJECTS = 5000;
const POINTS = 40;
const IDENTITY = { header: [], id: '5v0e2a6k1m9q3s7u4w8y0b2d4', name: 'Large', kind: 'adp/knowledge-scribbles@0.0.1' };
/* a number that is the same in every run, so that the document is */
let seed = 1;
const next = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
const tenth = (value: number): number => Math.round(value * 10) / 10;
const stroke = (at: number): ScribblesStroke => {
  const [width, height] = [tenth(40 + next() * 400), tenth(20 + next() * 200)];
  const points = Array.from({ length: POINTS }, (_, index) => [
    index === POINTS - 1 ? width : tenth(next() * width),
    index === POINTS - 1 ? height : tenth(next() * height),
  ]).flat();
  return {
    id: 's' + String(at).padStart(9, '0'),
    type: 'stroke',
    order: at,
    x: tenth(next() * 20000),
    y: tenth(next() * 20000),
    width,
    height,
    ...(at % 5 ? {} : { pen: 'marker' as const, colour: 'yellow' }),
    points,
  };
};
const timed = <T>(run: () => T): [T, number] => {
  const started = performance.now();
  const got = run();
  return [got, performance.now() - started];
};
const objectsOf = (text: string): ScribblesObject[] => {
  const read = readScribbles(text);
  assert.ok(!('error' in read), 'error' in read ? read.error : '');
  return read.drawing.objects;
};

test('a drawing of five thousand objects with two hundred thousand points is read, read again after one line changed, and written, each within its limit (SC-005)', () => {
  const [text, wrote] = timed(() =>
    writeScribbles(IDENTITY, { objects: Array.from({ length: OBJECTS }, (_, at) => stroke(at + 1)) }),
  );
  assert.equal(text.split('\n').length, OBJECTS + 5);
  const lines = text.split('\n');
  /* a file whose every line is new to the reader: each stroke moved by a unit */
  const moved = lines.map(line => line.replace(/ x: (\d+)/, (_all, x: string) => ` x: ${Number(x) + 1}`)).join('\n');
  const [first, cold] = timed(() => objectsOf(moved));
  assert.equal(first.length, OBJECTS);
  assert.equal(
    first.reduce((sum, object) => sum + (object as ScribblesStroke).points.length / 2, 0),
    OBJECTS * POINTS,
  );

  /* one stroke is added by hand, as a change from outside is: every other line is the one it was */
  const added =
    moved +
    `  - { id: n000000001, type: stroke, order: ${OBJECTS + 1}, x: 0, y: 0, width: 4, height: 0, points: [0, 0, 4, 0] }\n`;
  const [second, warm] = timed(() => objectsOf(added));
  assert.equal(second.length, OBJECTS + 1);
  for (const at of [0, 2499, 4999])
    assert.equal(second[at], first[at], 'an object whose line did not change is the same object');

  /* what a tool writes after one gesture: every object but one is the one that was read */
  const drawn: ScribblesStroke = {
    id: 'n000000002',
    type: 'stroke',
    order: OBJECTS + 2,
    x: 0,
    y: 0,
    width: 4,
    height: 0,
    points: [0, 0, 4, 0],
  };
  const [, firstWrite] = timed(() => writeScribbles(IDENTITY, { objects: [...second, drawn] }));
  const [after, nextWrite] = timed(() =>
    writeScribbles(IDENTITY, { objects: [...second, Object.freeze({ ...drawn, x: 1 })] }),
  );
  const [third, reread] = timed(() => objectsOf(after));
  assert.equal(third.length, OBJECTS + 2);
  assert.equal(third[100], second[100]);

  const kb = Math.round(text.length / 1024);
  console.log(
    `large drawing of ${kb} kB: written new in ${wrote.toFixed(0)} ms; read new in ${cold.toFixed(0)} ms; read again after one added line in ${warm.toFixed(1)} ms; written after one gesture in ${firstWrite.toFixed(0)} ms the first time and ${nextWrite.toFixed(1)} ms after; read back in ${reread.toFixed(1)} ms`,
  );
  assert.ok(cold < 4000, `Reading it new took ${cold.toFixed(0)} ms.`);
  assert.ok(warm < 400, `Reading it again after one line changed took ${warm.toFixed(0)} ms.`);
  assert.ok(nextWrite < 150, `Writing it after one gesture took ${nextWrite.toFixed(0)} ms.`);
  assert.ok(reread < 400, `Reading back what was written took ${reread.toFixed(0)} ms.`);
});
