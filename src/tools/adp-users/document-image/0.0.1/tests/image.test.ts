/* An image: turning, mirroring and cropping it with what is drawn on it (client/operations.ts), what the service finds
   wrong in one (service/checks/checks.ts), what it offers the agent (service/agent/agent.ts), and the example of the
   Atlas. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import type { Finding } from '../../../../../core/platform/service/statement';
import {
  addMark,
  arrowBetween,
  asItIs,
  changeMark,
  crop,
  mirror,
  penThrough,
  removeMarks,
  restack,
  turnedSize,
  turnQuarter,
  type Size,
} from '../client/operations';
import { reads } from '../client/reads';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { untouched, type ImageDocument, type Mark } from '../document';
import { agent } from '../service/agent/agent';
import { checks } from '../service/checks/checks';

const FOLDER = 'examples/atlas-platform/documentation';
const PICTURE = 'substation-inspection.jpg';
const bytes = (path: string): Promise<Uint8Array> => readFile(`${FOLDER}/${path}`);
const besideBytes = (path: string): Promise<Uint8Array | undefined> => bytes(path).catch(() => undefined);
const found = async (document: ImageDocument): Promise<readonly Finding[]> =>
  (await checks({ text: '', document, besideBytes })) as readonly Finding[];
const SIZE: Size = { width: 400, height: 300 };
const box = (): Omit<Mark, 'id'> => ({ kind: 'box', x: 50, y: 40, width: 60, height: 20, colour: '#e5322d', line: 3 });

/* runs a function as the service does: what it needs of the picture file first */
async function run(doc: ImageDocument, name: string, args: Record<string, unknown> = {}) {
  const one = present(
    agent.functions.find(fn => fn.name === name),
    name,
  );
  const prepared = await one.prepares?.(doc, args, { bytes });
  return one.run(doc, args, { ...(prepared !== undefined ? { prepared } : {}) });
}
const after = async (doc: ImageDocument, name: string, args: Record<string, unknown> = {}): Promise<ImageDocument> =>
  present((await run(doc, name, args)).document, 'the document');

test('a new image names no picture file, reads, and is no fault', async () => {
  for (const made of [newExampleFile(), newEmptyFile()]) {
    assert.equal(reads(made), undefined);
    assert.deepEqual(await found(made), []);
    assert.ok(asItIs(made));
  }
  assert.ok(reads({ ...untouched(), turn: 45 }));
  assert.ok(reads({ ...untouched(), marks: [{ id: 'a' }] }));
});

test('the example reads and has no fault', async () => {
  const doc = agent.read(await readFile(`${FOLDER}/substation-inspection.image.json`, 'utf8'));
  assert.equal(reads(doc), undefined);
  assert.deepEqual(await found(doc), []);
  for (const mark of doc.marks) {
    assert.match(mark.id, /^[0-9a-z]{25}$/);
  }
});

test('four quarter turns, and mirroring twice, leave an image as it was, with what is cropped and drawn', () => {
  const start = untouched('a.png');
  addMark(start, { ...box(), angle: 30 });
  addMark(start, { kind: 'arrow', colour: '#1f6feb', line: 3, ...arrowBetween({ x: 10, y: 20 }, { x: 110, y: 20 }) });
  addMark(start, {
    kind: 'pen',
    colour: '#1f6feb',
    line: 3,
    ...penThrough([
      { x: 5, y: 5 },
      { x: 15, y: 25 },
    ]),
  });
  crop(start, SIZE, { x: 10, y: 20, width: 100, height: 50 });
  for (const right of [true, false]) {
    for (const mirrored of [true, false]) {
      const doc = structuredClone(start);
      if (mirrored) {
        mirror(doc, SIZE, false);
      }
      const before = structuredClone(doc);
      for (let turns = 0; turns < 4; turns++) {
        turnQuarter(doc, turnedSize(SIZE, doc.turn), right);
      }
      assert.deepEqual(doc, before);
    }
  }
  for (const down of [true, false]) {
    const doc = structuredClone(start);
    mirror(doc, SIZE, down);
    assert.notDeepEqual(doc, start);
    mirror(doc, SIZE, down);
    assert.deepEqual(doc, start);
  }
});

test('what is drawn stays on what it was drawn on when the picture turns', () => {
  const doc = untouched('a.png');
  addMark(doc, box());
  crop(doc, SIZE, { x: 0, y: 0, width: 100, height: 60 });
  turnQuarter(doc, SIZE, true);
  /* the top left of the picture is its top right now */
  assert.deepEqual([doc.marks[0].x, doc.marks[0].y, doc.marks[0].angle], [260, 50, 90]);
  assert.deepEqual(doc.crop, { x: 240, y: 0, width: 60, height: 100 });
  /* an arrow that points right points left once left and right are swapped */
  const pointed = untouched('a.png');
  addMark(pointed, { kind: 'arrow', colour: '#1f6feb', line: 3, ...arrowBetween({ x: 0, y: 9 }, { x: 80, y: 9 }) });
  mirror(pointed, SIZE, false);
  assert.deepEqual([pointed.marks[0].x, pointed.marks[0].angle], [360, 180]);
});

test('a crop stays in the picture, and all of it is no crop', () => {
  const doc = untouched('a.png');
  assert.ok(crop(doc, SIZE, { x: -20, y: 10.4, width: 120, height: 900 }));
  assert.deepEqual(doc.crop, { x: 0, y: 10, width: 100, height: 290 });
  assert.equal(crop(doc, SIZE, { x: 500, y: 0, width: 10, height: 10 }), false);
  assert.ok(crop(doc, SIZE, { x: -1, y: -1, width: 900, height: 900 }));
  assert.equal(doc.crop, undefined);
});

test('something drawn is changed, put in front and taken away', () => {
  const doc = untouched('a.png');
  const [first, second] = [addMark(doc, box()), addMark(doc, { ...box(), filled: true })];
  assert.match(first, /^[0-9a-z]{25}$/);
  changeMark(doc, second, { filled: false, angle: 360, x: 12.345 });
  assert.deepEqual(doc.marks[1], { id: second, ...box(), x: 12.3 });
  restack(doc, [first], true);
  assert.deepEqual(
    doc.marks.map(mark => mark.id),
    [second, first],
  );
  removeMarks(doc, [second]);
  assert.equal(doc.marks.length, 1);
});

test('the service finds a picture file that is not there, one that is none, and what cannot be shown', async () => {
  const [missing] = await found(untouched('gone.png'));
  assert.match(present(missing, 'missing').message, /"gone.png" is not there/);
  const [none] = await found(untouched('release-notes.html'));
  assert.match(present(none, 'none').message, /is no PNG, JPEG, BMP or GIF picture/);
  const doc = untouched(PICTURE);
  doc.crop = { x: 1200, y: 0, width: 200, height: 100 };
  doc.marks = [
    { id: 'a', ...box(), colour: 'red' },
    { id: 'a', kind: 'text', x: 1, y: 1, width: 10, height: 10, colour: '#000000', text: '' },
    { id: 'b', kind: 'pen', x: 1, y: 1, width: 10, height: 10, colour: '#000000', points: [1] },
  ];
  const said = (await found(doc)).map(one => one.message).join('\n');
  for (const wrong of [/have the id a/, /"red" is no colour/, /says nothing/, /not pairs/, /does not have/]) {
    assert.match(said, wrong);
  }
});

test('the agent sets the picture file and reads its size', async () => {
  const set = await run(newEmptyFile(), 'set_image', { path: PICTURE });
  assert.equal(present(set.document, 'the document').image, PICTURE);
  assert.match(set.said, /a JPEG picture of 1280 by 800 pixels/);
  await assert.rejects(run(newEmptyFile(), 'set_image', { path: 'release-notes.html' }), /is no PNG, JPEG/);
  await assert.rejects(run(newEmptyFile(), 'read_image'), /shows no picture file yet/);
  assert.match((await run({ ...untouched(PICTURE), turn: 90 }, 'read_image')).said, /800 by 1280 pixels/);
});

test('the agent turns, crops and adjusts the picture', async () => {
  const start = untouched(PICTURE);
  assert.equal((await after(start, 'turn_image', { how: 'half' })).turn, 180);
  assert.equal((await after(start, 'turn_image', { how: 'left' })).turn, 270);
  assert.equal((await after(start, 'turn_image', { how: 'mirror' })).mirrored, true);
  const cropped = await after(start, 'crop_image', { x: 40, y: 0, width: 800, height: 600 });
  assert.deepEqual(cropped.crop, { x: 40, y: 0, width: 800, height: 600 });
  assert.equal((await after(cropped, 'crop_image')).crop, undefined);
  await assert.rejects(run(start, 'crop_image', { x: 40 }), /needs y/);
  await assert.rejects(run(start, 'crop_image', { x: 4000, y: 0, width: 8, height: 8 }), /Nothing of the picture/);
  const adjusted = await after(start, 'adjust_image', { brightness: 15, effect: 'greyscale' });
  assert.deepEqual([adjusted.adjust.brightness, adjusted.adjust.contrast, adjusted.effect], [15, 0, 'greyscale']);
});

test('the agent draws, each refused alone, and changes and removes what is drawn', async () => {
  const drew = await run(untouched(PICTURE), 'draw_on_image', {
    drawings: [
      { kind: 'box', x: 100, y: 80, width: 200, height: 90 },
      { kind: 'arrow', x: 500, y: 300, to_x: 500, to_y: 100, colour: 'blue' },
      { kind: 'text', x: 510, y: 300, text: 'Replace this one', size: 20 },
      {
        kind: 'pen',
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 20 },
        ],
      },
      { kind: 'oval', x: 1 },
      { kind: 'box', x: 1, y: 1, width: 5, height: 5, colour: 'reddish' },
    ],
  });
  const doc = present(drew.document, 'the document');
  assert.deepEqual(
    doc.marks.map(mark => mark.kind),
    ['box', 'arrow', 'text', 'pen'],
  );
  assert.deepEqual([doc.marks[0].x, doc.marks[0].y, doc.marks[0].line], [200, 125, 5]);
  assert.deepEqual([doc.marks[1].width, doc.marks[1].angle, doc.marks[1].colour], [200, 270, '#1f6feb']);
  assert.match(drew.said, /Drew 4/);
  assert.match(drew.said, /"reddish" is no colour/);
  assert.equal(reads(doc), undefined);
  assert.deepEqual(await found(doc), []);
  const [frame, , words] = doc.marks;
  const changed = await after(doc, 'change_drawing', { id: words.id, text: 'Two\nlines', colour: 'black' });
  assert.deepEqual([changed.marks[2].text, changed.marks[2].height], ['Two\nlines', 46.4]);
  await assert.rejects(run(doc, 'change_drawing', { id: frame.id, text: 'No' }), /has no text/);
  await assert.rejects(run(doc, 'remove_drawings', { ids: ['nothing'] }), /has the id "nothing"/);
  assert.equal((await after(doc, 'remove_drawings', { ids: [frame.id, words.id] })).marks.length, 2);
  assert.match(agent.describe(doc), /Drawn on it \(4\)/);
});
