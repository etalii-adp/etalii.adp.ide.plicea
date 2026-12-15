/* Military symbols by mil-sym-ts (etalii.adp spec 117, FR-020 to FR-024, contracts/library-mil-sym.md): which schemes
   are drawn, the form of a code of each, what a symbol is, its picture, the lines of a tactical graphic on its places,
   and the symbols a picker lists. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSymbolCode, schemes } from '../public';
import { graphicFigure, scaleAt, symbolInfo, symbolList, symbolPicture } from '../client/public';

const INFANTRY = '10031000001211000000';
const FORWARD_LINE = '10032500001401000000';

test('the numeric codes of 2525D and E and APP-6D and E are drawn, the letter codes of 2525B and C and APP-6B through them, and those of APP-6A and C are read and not drawn', () => {
  assert.deepEqual(
    schemes()
      .filter(one => one.drawn)
      .map(one => one.id),
    ['2525d', '2525e', 'app6d', 'app6e', '2525b', '2525c', 'app6b'],
  );
  assert.ok(isSymbolCode('app6d', INFANTRY));
  assert.ok(isSymbolCode('2525d', INFANTRY + '0000000000'));
  assert.ok(!isSymbolCode('app6d', 'SFGPUCI----D---'));
  assert.ok(isSymbolCode('app6b', 'SFGPUCI----D---'));
  assert.ok(!isSymbolCode('2525c', INFANTRY));
});

test('a symbol says what it is, whether it is drawn and why not', async () => {
  const infantry = await symbolInfo('app6d', INFANTRY);
  assert.equal(infantry.name, 'Infantry');
  assert.equal(infantry.drawn, true);
  assert.equal(infantry.graphic, false);
  assert.ok(infantry.modifiers.includes('T'));
  const line = await symbolInfo('2525d', FORWARD_LINE);
  assert.equal(line.name, 'Forward Line of Troops');
  assert.deepEqual([line.graphic, line.points.min], [true, 2]);
  assert.deepEqual(
    [
      (await symbolInfo('app6a', 'SFGPUCI----D---')).why,
      (await symbolInfo('app6d', '123')).why,
      (await symbolInfo('app6d', '99999999999999999999')).why,
    ],
    ['scheme', 'code', 'code'],
  );
});

test('an icon is an SVG picture of the size asked for, with its place in it', async () => {
  const picture = await symbolPicture('app6d', INFANTRY, {}, 40);
  assert.ok(picture);
  assert.match(picture.svg, /^<svg /);
  assert.equal(Math.round(picture.width), 40);
  assert.ok(picture.anchor.x > 0 && picture.anchor.x < picture.width);
  assert.equal(await symbolPicture('app6a', 'SFGPUCI----D---', {}, 40), undefined);
});

test('a tactical graphic is lines on its places, and a picker lists the symbols whose name holds what is searched for', async () => {
  const parts = await graphicFigure(
    '2525d',
    FORWARD_LINE,
    [
      [5, 52],
      [5.1, 52.1],
      [5.2, 52],
    ],
    {},
    scaleAt(10, 52),
  );
  assert.ok(parts.some(part => part.kind === 'shape'));
  /* the lines in the colour of its affiliation, and its letters as texts, rather than dropped */
  assert.ok(parts.every(part => part.kind !== 'shape' || /^#[0-9A-F]{6}$/i.test(part.stroke ?? '')));
  assert.ok(parts.some(part => part.kind === 'text' && part.text.length > 0));
  const strokeOf = async (code: string): Promise<string | undefined> => {
    const drawn = await graphicFigure(
      '2525d',
      code,
      [
        [5, 52],
        [5.1, 52.1],
      ],
      {},
      scaleAt(10, 52),
    );
    return drawn.flatMap(part => (part.kind === 'shape' ? [part.stroke] : []))[0];
  };
  assert.notEqual(await strokeOf('10032500001401000000'), await strokeOf('10062500001401000000'), 'friend and hostile');
  assert.ok(scaleAt(10, 0) > scaleAt(11, 0) && Math.abs(scaleAt(10, 0) / scaleAt(11, 0) - 2) < 0.01);
  const found = await symbolList('app6d', 'infantry');
  assert.ok(found.length > 0);
  assert.ok(found.every(one => /infantry/i.test(one.name) && one.code.length === 20));
  assert.ok(found.some(one => one.code === '10031000001211000000'));
});
