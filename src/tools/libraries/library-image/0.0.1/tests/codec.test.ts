/* Pictures read, changed and written without a browser (codec.ts, pixels.ts, bmp.ts, raster.ts), and what is kept of a file
   that is written anew (kept.ts). */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { decoded, encoded, jpegOf } from '../codec';
import { imageInfo, jpegParts, orientationIn, type ImageFormat } from '../format';
import { keptOf, withKept } from '../kept';
import {
  colourPixels,
  croppedPixels,
  mirroredPixels,
  newPixels,
  smallerPixels,
  turnedPixels,
  type Pixels,
} from '../pixels';
import { ellipse, fill, lettersMissing, stroke, textLines, textOutlines, textWide } from '../raster';
import { leading, nth } from '../../../../../core/platform/present';

const PHOTO = 'examples/atlas-platform/documentation/substation-inspection.jpg';

/* 40 by 24 pixels, each quarter of another colour */
const QUARTERS = [
  [220, 30, 30],
  [30, 180, 60],
  [40, 70, 220],
  [250, 250, 250],
] as const;
function quarters(): Pixels {
  const made = newPixels(40, 24);
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 40; x++) {
      made.data.set([...nth(QUARTERS, (y < 12 ? 0 : 2) + (x < 20 ? 0 : 1)), 255], (y * 40 + x) * 4);
    }
  }
  return made;
}
const at = ({ data, width }: Pixels, x: number, y: number): number[] => [
  ...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4),
];
const near = (one: readonly number[], other: readonly number[], by: number): void => {
  assert.ok(
    one.every((part, nth) => Math.abs(part - (other[nth] ?? 255)) <= by),
    `${one.join()} is not near ${other.join()}`,
  );
};

test('a picture written in each format reads as it was', () => {
  const picture = quarters();
  for (const [format, by] of [
    ['png', 0],
    ['bmp', 0],
    ['gif', 8],
    ['jpeg', 6],
  ] as ReadonlyArray<readonly [ImageFormat, number]>) {
    const file = encoded(picture, format);
    assert.deepEqual(imageInfo(file), { format, width: 40, height: 24, moves: false });
    const read = decoded(file);
    near(at(read, 4, 4), QUARTERS[0], by);
    near(at(read, 35, 4), QUARTERS[1], by);
    near(at(read, 4, 20), QUARTERS[2], by);
    near(at(read, 35, 20), QUARTERS[3], by);
  }
});

test('what shows through is kept in a PNG and a GIF file, and is white in a JPEG and a BMP file', () => {
  const picture = quarters();
  picture.data.fill(0, 0, 40 * 4 * 8);
  assert.equal(at(decoded(encoded(picture, 'png')), 3, 3)[3], 0);
  assert.equal(at(decoded(encoded(picture, 'gif')), 3, 3)[3], 0);
  near(at(decoded(encoded(picture, 'jpeg')), 3, 3), [255, 255, 255], 4);
  assert.deepEqual(at(decoded(encoded(picture, 'bmp')), 3, 3), [255, 255, 255, 255]);
});

test('a picture is turned, mirrored and cropped by its pixels', () => {
  const picture = quarters();
  const right = turnedPixels(picture, 90);
  assert.deepEqual([right.width, right.height], [24, 40]);
  /* what was at the bottom left is at the top left */
  near(at(right, 2, 2), QUARTERS[2], 0);
  near(at(turnedPixels(picture, 270), 2, 2), QUARTERS[1], 0);
  near(at(turnedPixels(picture, 180), 2, 2), QUARTERS[3], 0);
  assert.deepEqual(turnedPixels(right, 270).data, picture.data);
  near(at(mirroredPixels(picture), 2, 2), QUARTERS[1], 0);
  near(at(mirroredPixels(picture, true), 2, 2), QUARTERS[2], 0);
  const part = croppedPixels(picture, { x: 18, y: 10, width: 4, height: 5 });
  assert.deepEqual([part.width, part.height], [4, 5]);
  near(at(part, 0, 0), QUARTERS[0], 0);
  near(at(part, 3, 4), QUARTERS[3], 0);
  near(at(smallerPixels(picture, 10, 6), 9, 0), QUARTERS[1], 0);
});

test('the colours of a picture are changed', () => {
  const none = { brightness: 0, contrast: 0, saturation: 0, effect: 'none' } as const;
  const changed = (how: Partial<Parameters<typeof colourPixels>[1]>): number[] => {
    const picture = quarters();
    colourPixels(picture, { ...none, ...how });
    return at(picture, 0, 0);
  };
  assert.deepEqual(changed({}), [220, 30, 30, 255]);
  assert.deepEqual(changed({ brightness: 20 }), [255, 81, 81, 255]);
  assert.deepEqual(changed({ effect: 'negative' }), [35, 225, 225, 255]);
  assert.deepEqual(changed({ effect: 'greyscale' }), [93, 93, 93, 255]);
  assert.deepEqual(changed({ saturation: -100 }), [220, 220, 220, 255]);
  const [red, green] = leading(changed({ contrast: 30 }), 2);
  assert.ok(red > 220 && green < 30);
});

test('a photo that says it is to be shown turned is read upright, and what it says of itself is kept', async () => {
  const photo = new Uint8Array(await readFile(PHOTO));
  /* the photo with an Exif part: to be turned with the clock (6), with the small picture some cameras add */
  const thumb = [0xff, 0xd8, 0xff, 0xd9];
  const exif = [
    ...[0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8],
    ...[0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 26],
    ...[0, 2, 0x02, 0x01, 0, 4, 0, 0, 0, 1, 0, 0, 0, 56, 0x02, 0x02, 0, 4, 0, 0, 0, 1, 0, 0, 0, 4, 0, 0, 0, 0],
    ...thumb,
  ];
  const turned = new Uint8Array([...[0xff, 0xd8, 0xff, 0xe1, 0, exif.length + 2], ...exif, ...photo.subarray(2)]);
  const read = decoded(turned);
  assert.deepEqual([read.width, read.height], [700, 1200]);
  const written = withKept(encoded(read, 'jpeg'), keptOf(turned));
  assert.deepEqual(imageInfo(written), { format: 'jpeg', width: 700, height: 1200, moves: false });
  const part = [...jpegParts(written)].find(({ mark }) => mark === 0xe1);
  assert.ok(part);
  assert.equal(orientationIn(written, part.at, part.at + part.length)?.orientation, 1);
  /* the small picture showed what the photo was before */
  assert.deepEqual([...written.slice(part.at + part.length - 4, part.at + part.length)], [0, 0, 0, 0]);
  assert.equal(withKept(encoded(read, 'png'), keptOf(turned)).length, encoded(read, 'png').length);
});

test('a JPEG file holds the note it is given', () => {
  const file = jpegOf(quarters(), 0.8, ['a note']);
  const note = [...jpegParts(file)].find(({ mark }) => mark === 0xfe);
  assert.ok(note && String.fromCharCode(...file.subarray(note.at, note.at + 6)) === 'a note');
});

test('shapes, lines and letters are drawn on a picture', () => {
  const picture = newPixels(200, 100);
  picture.data.fill(255);
  fill(picture, [ellipse(50, 50, 30, 20)], '#102030');
  assert.deepEqual(at(picture, 50, 50), [16, 32, 48, 255]);
  assert.deepEqual(at(picture, 19, 50), [255, 255, 255, 255]);
  /* where the line bends and where its pieces meet it is whole */
  fill(
    picture,
    stroke(
      [
        [100, 20],
        [150, 20],
        [150, 80],
      ],
      8,
    ),
    '#ff0000',
  );
  for (const [x, y] of [
    [101, 20],
    [125, 20],
    [150, 20],
    [147, 23],
    [150, 50],
    [150, 79],
  ] as const) {
    assert.deepEqual(at(picture, x, y), [255, 0, 0, 255], `${x}, ${y}`);
  }
  const page = newPixels(200, 60);
  page.data.fill(255);
  fill(page, textOutlines('Hôi', 10, 5, 40), '#000000');
  /* the left of the H is a whole stroke, and right of the text is nothing */
  assert.deepEqual(at(page, 15, 30), [0, 0, 0, 255]);
  assert.deepEqual(at(page, Math.ceil(10 + textWide('Hôi', 40)) + 2, 30), [255, 255, 255, 255]);
  /* what is within the o shows */
  assert.deepEqual(at(page, Math.round(10 + textWide('H', 40) + textWide('o', 40) / 2), 32), [255, 255, 255, 255]);
  assert.deepEqual(textLines('one two three\nfour', 10, textWide('one two', 10)), ['one two', 'three', 'four']);
  assert.deepEqual(lettersMissing('Zürich → 東京'), ['東', '京']);
});
