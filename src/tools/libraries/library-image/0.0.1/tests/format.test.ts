/* What a file is as a picture (format.ts): its format, its size and whether it moves, read from its first bytes; and a
   picture written as a BMP file. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { bmpOf } from '../bmp';
import { imageInfo, isImageName } from '../format';

const of = (base64: string): Uint8Array => new Uint8Array(Buffer.from(base64, 'base64'));
/* GIF files of 8 by 8 pixels, of one picture and of two */
const STILL = of('R0lGODlhCAAIAIAAAP8AAP///ywAAAAACAAIAAACB4SPqcvtXQAAOw==');
const FOLDER = 'examples/atlas-platform/documentation';

/* the first bytes of a JPEG file that says it is shown on its side (Exif orientation 6), 400 wide and 300 high */
function onItsSide(): Uint8Array {
  const exif = [
    ...[0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1],
    ...[0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0],
  ];
  const frame = [0xff, 0xc0, 0, 11, 8, 300 >> 8, 300 & 255, 400 >> 8, 400 & 255, 1, 1, 0x11, 0];
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, exif.length + 2, ...exif, ...frame]);
}

test('a picture says its format and its size', async () => {
  assert.deepEqual(imageInfo(await readFile(`${FOLDER}/substation-inspection.jpg`)), {
    format: 'jpeg',
    width: 1200,
    height: 700,
    moves: false,
  });
  assert.equal(imageInfo(await readFile(`${FOLDER}/release-banner.png`))?.format, 'png');
  assert.deepEqual(imageInfo(STILL), { format: 'gif', width: 8, height: 8, moves: false });
  const twice = new Uint8Array([...STILL.slice(0, -1), ...STILL.slice(19)]);
  assert.equal(imageInfo(twice)?.moves, true);
});

test('a JPEG file that is shown on its side is as large as it is seen', () => {
  assert.deepEqual(imageInfo(onItsSide()), { format: 'jpeg', width: 300, height: 400, moves: false });
});

test('a file that is no picture, or ends too soon, is none', () => {
  assert.equal(imageInfo(new Uint8Array()), undefined);
  assert.equal(imageInfo(new TextEncoder().encode('Dear all')), undefined);
  assert.equal(imageInfo(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), undefined);
  assert.equal(imageInfo(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1])), undefined);
  assert.ok(isImageName('Photo.JPG') && !isImageName('drawing.svg'));
});

test('a picture written as a BMP file has its rows from the bottom up, in blue, green and red', () => {
  /* red and green above, blue and white below */
  const pixels = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]);
  const file = bmpOf(pixels, 2, 2);
  assert.deepEqual(imageInfo(file), { format: 'bmp', width: 2, height: 2, moves: false });
  assert.deepEqual([...file.slice(54)], [255, 0, 0, 255, 255, 255, 0, 0, 0, 0, 255, 0, 255, 0, 0, 0]);
});
