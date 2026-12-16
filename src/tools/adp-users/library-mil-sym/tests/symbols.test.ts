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

/* the colours of a tactical graphic are those of its affiliation, as symbol.army's table gives them (Peter,
   2026-12-15) */
test('a tactical graphic is drawn in the colour of its affiliation, an obstacle as well', async () => {
  const places: [number, number][] = [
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
  assert.ok(mines && mines.kind === 'image');
  const svg = atob(mines.href.slice(mines.href.indexOf(',') + 1));
  assert.ok(svg.includes('#FF8080') && !/#00FF00/i.test(svg), 'the mines of a hostile minefield are light red');
  /* an APP-6D friendly boundary as well */
  assert.equal(await coloursOf('app6d', '10032500001101000000'), '#80E0FF');
});

/* the course of what flies, sails or dives is drawn as its speed leader, which mil-sym-ts draws from "<speed> KPH
   <degrees>" only; the course of a land unit stays the arrow it draws itself (Peter, 2026-12-16) */
test('a course is drawn as the arrow of a land unit and as the speed leader of an aircraft', async () => {
  const { loaded, withCourse } = await import('../client/draw');
  const lib = await loaded();
  const AIR = '10030100221102000302';
  const { AJ_SPEED_LEADER: AJ, Q_DIRECTION_OF_MOVEMENT: Q } = lib.Modifiers;
  assert.equal(withCourse(lib, AIR, { Q: '90' }).get(AJ), '556 KPH 090');
  assert.equal(withCourse(lib, AIR, { Q: '360', Z: '200' }).get(AJ), '200 KPH 000');
  assert.equal(withCourse(lib, AIR, {}).has(AJ), false);
  const land = withCourse(lib, INFANTRY, { Q: '90' });
  assert.deepEqual([land.get(Q), land.has(AJ)], ['90', false]);
});
