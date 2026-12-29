/* An image: turning, mirroring and cropping it with what is drawn on it (format/operations.ts), its changes put into the
   file one after another (client/sessions.ts), what the service finds wrong in one (service/checks/checks.ts), what it
   offers the agent (service/agent/agent.ts), and the example of the Atlas. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { base64Of, bytesOf } from '../../../../../core/platform/texts/base64';
import { leading, nth, present } from '../../../../../core/platform/present';
import type { Finding } from '../../../../../core/platform/service/statement';
import {
  decoded,
  encoded,
  imageInfo,
  newPixels,
  type ImageFormat,
  type Pixels,
} from '../../../../libraries/library-image/0.0.1/public';
import {
  addMark,
  arrowBetween,
  changeMark,
  crop,
  mirror,
  penThrough,
  removeMarks,
  restack,
  turnedSize,
  turnQuarter,
  type Size,
} from '../format/operations';
import { sessionOf, type Making, type Session } from '../client/sessions';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { untouched, type Mark } from '../document';
import { earlierImage } from '../format/earlier';
import { agent } from '../service/agent/agent';
import { checks } from '../service/checks/checks';
import { insideOf, standIn } from '../../../../../../test/support/stand-in';

const PHOTO = 'examples/atlas-platform/documentation/substation-inspection.jpg';
const found = async (start: Uint8Array): Promise<readonly Finding[]> =>
  (await checks({ text: '', document: undefined, start })) as readonly Finding[];
const SIZE: Size = { width: 400, height: 300 };
const box = (): Omit<Mark, 'id'> => ({ kind: 'box', x: 50, y: 40, width: 60, height: 20, colour: '#e5322d', line: 3 });

/* a white sheet with a black corner, as a file of a format, as the tool is handed it */
function sheet(format: ImageFormat, width = 200, height = 100): string {
  const picture = newPixels(width, height);
  picture.data.fill(255);
  for (let y = 0; y < 20; y++) {
    for (let x = 0; x < 20; x++) {
      picture.data.set([0, 0, 0], (y * width + x) * 4);
    }
  }
  return base64Of(encoded(picture, format));
}
const at = ({ data, width }: Pixels, x: number, y: number): number[] => [
  ...data.slice((y * width + x) * 4, (y * width + x) * 4 + 3),
];

/* runs a function as the service does, on the text the tool is handed */
const run = (text: string, name: string, args: Record<string, unknown> = {}) => {
  const done = present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(agent.read(text), args);
  return { ...done, text: done.document && agent.write(done.document) };
};
const after = (text: string, name: string, args: Record<string, unknown> = {}): Pixels =>
  decoded(bytesOf(present(run(text, name, args).text, 'the file')));

test('a new image is a white sheet, a PNG file', async () => {
  for (const made of [newExampleFile(), newEmptyFile()]) {
    const bytes = bytesOf(made);
    assert.deepEqual(imageInfo(bytes), { format: 'png', width: 1280, height: 800, moves: false });
    assert.deepEqual(at(decoded(bytes), 640, 400), [255, 255, 255]);
    assert.deepEqual(await found(bytes), []);
  }
});

test('the example is a picture and has no fault', async () => {
  const bytes = new Uint8Array(await readFile(PHOTO));
  assert.deepEqual(imageInfo(bytes), { format: 'jpeg', width: 1200, height: 700, moves: false });
  assert.deepEqual(await found(bytes), []);
});

test('four quarter turns, and mirroring twice, leave an image as it was, with what is cropped and drawn', () => {
  const start = untouched();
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
  const doc = untouched();
  addMark(doc, box());
  crop(doc, SIZE, { x: 0, y: 0, width: 100, height: 60 });
  turnQuarter(doc, SIZE, true);
  /* the top left of the picture is its top right now */
  assert.deepEqual([nth(doc.marks, 0).x, nth(doc.marks, 0).y, nth(doc.marks, 0).angle], [260, 50, 90]);
  assert.deepEqual(doc.crop, { x: 240, y: 0, width: 60, height: 100 });
  /* an arrow that points right points left once left and right are swapped */
  const pointed = untouched();
  addMark(pointed, { kind: 'arrow', colour: '#1f6feb', line: 3, ...arrowBetween({ x: 0, y: 9 }, { x: 80, y: 9 }) });
  mirror(pointed, SIZE, false);
  assert.deepEqual([nth(pointed.marks, 0).x, nth(pointed.marks, 0).angle], [360, 180]);
});

test('a crop stays in the picture, and all of it is no crop', () => {
  const doc = untouched();
  assert.ok(crop(doc, SIZE, { x: -20, y: 10.4, width: 120, height: 900 }));
  assert.deepEqual(doc.crop, { x: 0, y: 10, width: 100, height: 290 });
  assert.equal(crop(doc, SIZE, { x: 500, y: 0, width: 10, height: 10 }), false);
  assert.ok(crop(doc, SIZE, { x: -1, y: -1, width: 900, height: 900 }));
  assert.equal(doc.crop, undefined);
});

test('something drawn is changed, put in front and taken away', () => {
  const doc = untouched();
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

/* the file of the first version of the tool: what was done to a picture beside it */
const EARLIER = new TextEncoder().encode(JSON.stringify({ image: 'site.jpg', ...untouched() }));

test('a file that is no picture is found, and so is an image of the first version', async () => {
  assert.deepEqual(await found(new Uint8Array()), []);
  const [none] = leading(await found(new TextEncoder().encode('Dear all')), 1);
  assert.equal(none.severity, 'error');
  assert.match(none.message, /no PNG, JPEG, BMP or GIF picture/);
  assert.equal(earlierImage(EARLIER)?.image, 'site.jpg');
  assert.equal(earlierImage(new TextEncoder().encode('{"image":1}')), undefined);
  const [earlier] = leading(await found(EARLIER), 1);
  assert.equal(earlier.severity, 'warning');
  assert.match(earlier.message, /earlier version/);
  assert.throws(() => agent.read(base64Of(EARLIER)), /earlier version/);
  assert.throws(() => agent.read(base64Of(new TextEncoder().encode('Dear all'))), /no PNG, JPEG/);
});

test('the agent turns, crops and adjusts the picture, in the format its file has', () => {
  for (const format of ['png', 'jpeg', 'bmp', 'gif'] as const) {
    const file = sheet(format);
    const turned = run(file, 'turn_image', { how: 'right' });
    assert.match(turned.said, /100 by 200 pixels/);
    const bytes = bytesOf(present(turned.text, 'the file'));
    assert.deepEqual(imageInfo(bytes), { format, width: 100, height: 200, moves: false });
    /* the black corner went from the top left to the top right */
    assert.ok(nth(at(decoded(bytes), 95, 5), 0) < 20 && nth(at(decoded(bytes), 5, 5), 0) > 235);
  }
  const file = sheet('png');
  assert.ok(nth(at(after(file, 'turn_image', { how: 'mirror_down' }), 5, 95), 0) < 20);
  const cropped = after(file, 'crop_image', { x: 10, y: 10, width: 50, height: 400 });
  assert.deepEqual([cropped.width, cropped.height], [50, 90]);
  assert.deepEqual(at(after(file, 'adjust_image', { effect: 'negative' }), 5, 5), [255, 255, 255]);
  assert.throws(() => run(file, 'crop_image', { x: 4000, y: 0, width: 8, height: 8 }), /Nothing of the picture/);
  assert.throws(() => run(file, 'adjust_image'), /Nothing was asked/);
  assert.throws(() => run('', 'turn_image', { how: 'left' }), /is empty/);
  assert.match(run(file, 'read_image').said, /a PNG file of 200 by 100 pixels/);
});

test('the agent draws into the picture, each refused alone', () => {
  const file = sheet('png');
  const drew = run(file, 'draw_on_image', {
    drawings: [
      { kind: 'box', x: 40, y: 40, width: 30, height: 20, filled: true },
      { kind: 'oval', x: 100, y: 40, width: 40, height: 40, colour: 'blue', line: 4 },
      { kind: 'arrow', x: 10, y: 90, to_x: 60, to_y: 90, colour: 'green' },
      { kind: 'text', x: 150, y: 10, text: 'Hôtel', size: 14 },
      {
        kind: 'pen',
        points: [
          { x: 180, y: 90 },
          { x: 190, y: 90 },
        ],
      },
      { kind: 'text', x: 1, y: 1, text: '東京' },
      { kind: 'oval', x: 1 },
      { kind: 'box', x: 1, y: 1, width: 5, height: 5, colour: 'reddish' },
    ],
  });
  assert.match(drew.said, /Drew 5/);
  for (const refused of [/letters that cannot be drawn: 東 京/, /needs y/, /"reddish" is no colour/]) {
    assert.match(drew.said, refused);
  }
  const picture = decoded(bytesOf(present(drew.text, 'the file')));
  assert.deepEqual(at(picture, 55, 50), [229, 50, 45]);
  assert.deepEqual(at(picture, 100, 60), [31, 111, 235]);
  /* what is not filled shows what is under it */
  assert.deepEqual(at(picture, 120, 60), [255, 255, 255]);
  assert.deepEqual(at(picture, 30, 90), [46, 164, 79]);
  assert.deepEqual(at(picture, 185, 90), [229, 50, 45]);
  assert.deepEqual(at(picture, 5, 5), [0, 0, 0]);
});

test('a picture that moves is looked at by the agent, and not changed', () => {
  const still = Buffer.from('R0lGODlhCAAIAIAAAP8AAP///ywAAAAACAAIAAACB4SPqcvtXQAAOw==', 'base64');
  const moving = base64Of(new Uint8Array([...still.subarray(0, -1), ...still.subarray(19)]));
  assert.match(run(moving, 'read_image').said, /moves/);
  assert.throws(() => run(moving, 'turn_image', { how: 'left' }), /one still picture/);
});

/* ---- the changes of a page, put into the file ---- */

/* a page with one image, whose files are texts: 'png:' and what was done to it; a file is written when it is let go */
function page(file = 'png:') {
  const written: string[] = [];
  const failed: string[] = [];
  const ways: Array<Promise<unknown>> = [];
  const held = { file, refuses: false };
  const item = standIn<Item>({ id: `image-${Math.random()}`, name: 'Site' });
  const host = standIn<ToolHost>({
    shell: {
      redraw: () => undefined,
      editSeveral: async (made: () => ReadonlyArray<{ doc: unknown }> | undefined) => {
        await Promise.resolve();
        const asked = made();
        if (!asked || held.refuses) {
          return false;
        }
        held.file = String(nth(asked, 0).doc);
        written.push(held.file);
        return true;
      },
    },
    hierarchy: { doc: () => held.file, onItsWay: (change: Promise<unknown>) => ways.push(change) },
    problems: { failed: (_item: Item, message: string) => failed.push(message) },
  });
  const making: Making = {
    read: text =>
      Promise.resolve(
        standIn({
          bytes: new Uint8Array(),
          info: {
            format: text.startsWith('gif') ? 'gif' : 'png',
            width: 400,
            height: 300,
            moves: text.includes('moves'),
          },
          picture: { of: text },
          reduced: false,
        }),
      ),
    write: ({ from, doc, format }) =>
      Promise.resolve(
        `${format === from.info.format ? '' : `${format} of `}${insideOf<{ of: string }>(from.picture).of} ${doc.turn} ${doc.adjust.brightness} ${doc.marks.length}`,
      ),
  };
  const session: Session = sessionOf(host, item, making);
  const see = async (): Promise<void> => {
    session.see(host, item, held.file);
    await new Promise(resolve => setTimeout(resolve));
  };
  const done = async (): Promise<void> => {
    await Promise.all(ways);
    await see();
  };
  return { session, held, written, failed, see, done };
}

test('every change is written from the picture as it was read, and Undo leads back to what was drawn', async () => {
  const { session, held, written, see, done } = page();
  await see();
  session.change(doc => void addMark(doc, box()), 'Draw rectangle');
  assert.equal(session.worked?.doc.marks.length, 1, 'it shows at once');
  session.change(doc => {
    turnQuarter(doc, SIZE, true);
  }, 'Turn image');
  await done();
  assert.deepEqual(written, ['png: 0 0 1', 'png: 90 0 1']);
  /* Undo puts the bytes back that were there, which this page made */
  held.file = 'png: 0 0 1';
  await see();
  assert.deepEqual([session.worked.doc.turn, session.worked.doc.marks.length], [0, 1]);
  held.file = 'png:';
  await see();
  assert.equal(session.worked.doc.marks.length, 0);
  /* a file another program wrote is a picture of its own */
  held.file = 'png:other';
  await see();
  session.change(doc => void addMark(doc, box()), 'Draw rectangle');
  await done();
  assert.equal(written.at(-1), 'png:other 0 0 1');
});

test('a slider that moves on writes its last place, and a change that changes nothing is not written', async () => {
  const { session, written, see, done } = page();
  await see();
  for (const brightness of [1, 2, 3, 4]) {
    session.change(
      doc => {
        doc.adjust.brightness = brightness;
      },
      'Adjust image',
      'brightness',
    );
  }
  session.change(() => undefined, 'Nothing');
  await done();
  assert.deepEqual(written, ['png: 0 1 0', 'png: 0 4 0']);
});

test('a change is not written over what another made of the file, and one that is refused does not show', async () => {
  const { session, held, written, failed, see, done } = page();
  await see();
  session.change(doc => void addMark(doc, box()), 'Draw rectangle');
  held.file = 'png:theirs';
  await done();
  assert.deepEqual([written, held.file], [[], 'png:theirs']);
  assert.match(nth(failed, 0), /changed meanwhile/);
  assert.equal(session.worked?.doc.marks.length, 0);
  held.refuses = true;
  session.change(doc => void addMark(doc, box()), 'Draw rectangle');
  await done();
  assert.deepEqual([written, session.worked.doc.marks.length], [[], 0]);
});

test('a picture that moves is not changed, and another may take its place', async () => {
  const { session, written, see, done } = page('png:moves');
  await see();
  assert.match(present(session.fixed, 'why'), /moves/);
  session.change(doc => void addMark(doc, box()), 'Draw rectangle');
  await done();
  assert.deepEqual(written, []);
  assert.ok(await session.replace('png:new'));
  await done();
  assert.deepEqual([written, session.fixed], [['png:new 0 0 0'], undefined]);
});

test('a picture of another format is written in the format the file has, now and with every change after it', async () => {
  const { session, written, see, done } = page();
  await see();
  assert.ok(await session.replace('gif:moves'));
  await done();
  assert.equal(session.fixed, undefined, 'it is one still picture in a PNG file');
  session.change(doc => {
    turnQuarter(doc, SIZE, true);
  }, 'Turn image');
  await done();
  assert.deepEqual(written, ['png of gif:moves 0 0 0', 'png of gif:moves 90 0 0']);
});
