/* Military symbols by mil-sym-ts (etalii.adp spec 117, FR-020 to FR-024, contracts/library-mil-sym.md): which schemes
   are drawn, the form of a code of each, what a symbol is, its picture, the lines of a tactical graphic on its places,
   and the symbols a picker lists. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSymbolCode, schemes } from '../public';
import { graphicFigure, scaleAt, symbolInfo, symbolList, symbolPicture } from '../client/public';
import { present } from '../../../../../core/platform/present';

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

/* the colours of a tactical graphic are those of its affiliation, as symbol.army's table gives them (Peter,
   2026-12-15) */
test('a tactical graphic is drawn in the colour of its affiliation, an obstacle as well', async () => {
  const places: Array<[number, number]> = [
    [5.1, 52.05],
    [5.11, 52.06],
    [5.12, 52.05],
    [5.11, 52.04],
  ];
  const coloursOf = async (scheme: string, code: string): Promise<string> => {
    const parts = await graphicFigure(scheme, code, places, {}, scaleAt(14, 52));
    const strokes = new Set(parts.flatMap(part => (part.kind === 'shape' && part.stroke ? [part.stroke] : [])));
    return [...strokes].join(' ');
  };
  /* APP-6B's letters of each standard identity, the exercises (D, M, L, W, G) included */
  const expected: Readonly<Record<string, string>> = {
    F: '#80E0FF',
    A: '#80E0FF',
    D: '#80E0FF',
    M: '#80E0FF',
    H: '#FF8080',
    S: '#FF8080',
    J: '#FF8080',
    K: '#FF8080',
    N: '#AAFFAA',
    L: '#AAFFAA',
    U: '#FFFF80',
    P: '#FFFF80',
    W: '#FFFF80',
    G: '#FFFF80',
  };
  for (const [identity, colour] of Object.entries(expected)) {
    /* a boundary, an assembly area, and a mined area, its mines too */
    assert.equal(await coloursOf('app6b', `G${identity}GPGLB--------`), colour, `boundary ${identity}`);
    assert.equal(await coloursOf('app6b', `G${identity}GPGAA--------`), colour, `assembly area ${identity}`);
    assert.equal(await coloursOf('app6b', `G${identity}MPOFA--------`), colour, `mined area ${identity}`);
  }
  const mines = (await graphicFigure('app6b', 'GHMPOFA--------', places, {}, scaleAt(14, 52))).find(
    part => part.kind === 'image',
  );
  assert.ok(mines);
  const svg = atob(mines.href.slice(mines.href.indexOf(',') + 1));
  assert.ok(svg.includes('#FF8080') && !/#00FF00/i.test(svg), 'the mines of a hostile minefield are light red');
  /* an APP-6D friendly boundary as well */
  assert.equal(await coloursOf('app6d', '10032500001101000000'), '#80E0FF');
});

/* the course of what flies, sails or dives is drawn as mil-sym-ts draws the arrow of a land unit, behind the symbol;
   that of a land unit stays the arrow mil-sym-ts draws itself (Peter, 2026-12-16) */
test('a course is drawn as the arrow of a land unit, for an aircraft and a ship too', async () => {
  const { loaded, courseOf } = await import('../client/draw');
  const { courseArrow } = await import('../client/graphic-figure');
  const lib = await loaded();
  const AIR = '10030100221102000302';
  const SHIP = '10033000001201000000';
  assert.equal(courseOf(lib, AIR, { Q: '90' }), 90);
  assert.equal(courseOf(lib, AIR, { Q: '360' }), 0);
  assert.equal(courseOf(lib, SHIP, { Q: '45' }), 45);
  assert.equal(courseOf(lib, AIR, {}), undefined);
  assert.equal(courseOf(lib, INFANTRY, { Q: '90' }), undefined, 'mil-sym-ts draws the arrow of a land unit itself');
  /* the very points mil-sym-ts 2.11 draws the arrow of an infantry unit at 60 px with, at 45 degrees:
     M29 40.90L29 69.90L46.85 52.14 and the head M50 49L48.94 54.24L44.76 50.04 */
  const arrow = courseArrow({ x: 0, y: 0, width: 60, height: 40.90185676392573 }, 29, 45);
  const near = (one: number[][], two: number[][]): boolean =>
    one.length === two.length &&
    one.every((point, at) =>
      point.every(
        (value, xy) =>
          Math.abs(value - present(present(two[at], 'two[at]')[xy], "present(two[at], 'two[at]')[xy]")) < 0.01,
      ),
    );
  assert.ok(
    near(arrow.line, [
      [29, 40.90185676392573],
      [29, 69.90185676392573],
      [46.85, 52.135],
    ]),
    JSON.stringify(arrow.line),
  );
  assert.ok(
    near(arrow.head, [
      [50, 49],
      [48.940185676392574, 54.23527851458886],
      [44.75981432360743, 50.03527851458886],
    ]),
    JSON.stringify(arrow.head),
  );
});

/* the arrow lies behind the symbol: it is drawn first, and the picture grows to hold it, its place moving with it */
test('the arrow of a course is drawn behind the symbol, in a picture that holds both', async () => {
  const { behindArrow } = await import('../client/graphic-figure');
  const picture = {
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30" viewBox="0 0 40 30"><rect width="40" height="30"/></svg>',
    width: 40,
    height: 30,
    anchor: { x: 20, y: 15 },
    body: { x: 0, y: 0, width: 40, height: 30 },
  };
  const left = behindArrow(picture, 270, '#000000', 2);
  assert.ok(left.svg.indexOf('class="course"') < left.svg.indexOf('<rect'), 'the arrow comes before the symbol');
  assert.ok(left.height > 30 && left.width > 40, 'the picture holds the arrow under and beside the symbol');
  assert.deepEqual(
    [left.anchor.x - left.body.x, left.anchor.y - left.body.y],
    [20, 15],
    'the place stays on the symbol',
  );
  assert.ok(left.anchor.x > 20, 'the symbol moves right where the arrow points left of it');
});
