/* The primitives a shape of a drawing is made of, as descriptions (spec 100, research R10;
   src/tools/adp-users/library-shapes/0.0.1/primitives/primitives.ts and one file a group beside it): what the tool offers, and
   the rules every description keeps, so that one more is one more description and nothing else. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readScribbles, writeScribbles } from '../disk/disk';
import type { ScribblesDocument, ScribblesLine, ScribblesShape } from '../document';
import { amongOf, endOn, routeOf, under } from '../format/geometry';
import { shapeLook } from '../client/objects';
import { addLine, setLook } from '../format/operations/looks-and-lines';
import { addShape } from '../format/operations/shapes';
import { move, scale, turn } from '../format/operations/move-and-erase';
import {
  addPrimitive,
  anchorsAt,
  type Form,
  GROUP_NAMES,
  outlined,
  pathParts,
  placesOf,
  type Primitive,
  PRIMITIVE_GROUPS,
  primitiveOf,
  primitives,
  primitivesBy,
  removePrimitive,
  SIDES,
  spelled,
  stretched,
} from '../../../../libraries/library-shapes/0.0.1/public';
import { userTools } from '../../../../../core/loader/set';
import { leading, nth, present } from '../../../../../core/platform/present';

/* what keeps each tool of the user portal from reading a document, by its kind */
const READS = userTools().reads;

/* what research R10 lists, group by group */
const LISTED: Record<string, string[]> = {
  basic: [
    'rectangle',
    'rounded-rectangle',
    'ellipse',
    'triangle',
    'diamond',
    'pentagon',
    'hexagon',
    'star',
    'parallelogram',
    'trapezoid',
  ],
  arrows: ['right', 'left', 'up', 'down', 'both', 'chevron', 'bent', 'back'],
  flowchart: [
    'process',
    'decision',
    'terminator',
    'data',
    'document',
    'database',
    'manual-input',
    'predefined-process',
    'connector',
  ],
  callouts: ['speech', 'rounded-speech', 'thought', 'cloud', 'banner', 'bracket'],
  people: ['person', 'group', 'laptop', 'phone', 'server', 'meter'],
  symbols: ['check', 'cross', 'plus', 'warning', 'light-bulb', 'heart', 'lightning', 'gear', 'lock'],
};
const within = (value: number, from: number, to: number): boolean => value >= from && value <= to;
const said = (primitive: Primitive): string => spelled(primitive);

test('the tool has six groups of primitives, with a name each, and at least forty primitives between them', () => {
  assert.deepEqual([...PRIMITIVE_GROUPS], ['basic', 'arrows', 'flowchart', 'callouts', 'people', 'symbols']);
  assert.deepEqual(
    PRIMITIVE_GROUPS.map(group => GROUP_NAMES[group]),
    ['Basic shapes', 'Arrows', 'Flowchart', 'Callouts', 'People and devices', 'Symbols'],
  );
  assert.ok(primitives().length >= 40, `the tool has ${primitives().length} primitives`);
  assert.equal(primitives().length, 48);
});

test('each group has the primitives the research lists, in that order', () => {
  assert.deepEqual(
    Object.fromEntries(primitivesBy().map(({ group, primitives }) => [group, primitives.map(one => one.id)])),
    LISTED,
  );
  assert.deepEqual(
    primitivesBy().map(({ title }) => title),
    PRIMITIVE_GROUPS.map(group => GROUP_NAMES[group]),
  );
});

test('a primitive has an id that is its own within its group, and a name that no other has', () => {
  const [ids, names] = [new Set<string>(), new Set<string>()];
  for (const primitive of primitives()) {
    assert.match(primitive.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${said(primitive)} has an id a file cannot name`);
    assert.ok(PRIMITIVE_GROUPS.includes(primitive.group), `${said(primitive)} is of no group`);
    assert.ok(!ids.has(said(primitive)), `${said(primitive)} is there twice`);
    ids.add(said(primitive));
    assert.ok(primitive.name.trim() === primitive.name && primitive.name, `${said(primitive)} has no name`);
    assert.ok(!names.has(primitive.name), `two primitives are called "${primitive.name}"`);
    names.add(primitive.name);
  }
});

test('a shape names its primitive as <group>/<id>, and the tool finds it by that; another name finds none', () => {
  for (const primitive of primitives()) {
    assert.equal(primitiveOf(said(primitive)), primitive);
  }
  assert.equal(spelled(present(primitiveOf('basic/rectangle'), "primitiveOf('basic/rectangle')")), 'basic/rectangle');
  assert.equal(present(primitiveOf('basic/rectangle'), "primitiveOf('basic/rectangle')").name, 'Rectangle');
  for (const name of ['basic/no-such', 'none/rectangle', 'rectangle', '', 'basic/rectangle/x', 'toString']) {
    assert.equal(primitiveOf(name), undefined, `"${name}" finds a primitive`);
  }
});

test('a primitive is dropped at a size, and has forms in a box of 100 by 100 that reach its sides', () => {
  for (const primitive of primitives()) {
    assert.ok(within(primitive.width, 16, 400) && within(primitive.height, 16, 400), `${said(primitive)}: its size`);
    assert.ok(primitive.forms.length, `${said(primitive)} has no form`);
    const places = primitive.forms.flatMap(form => placesOf(form));
    for (const [x, y] of places) {
      assert.ok(within(x, 0, 100) && within(y, 0, 100), `${said(primitive)} reaches ${x}, ${y}, outside its box`);
    }
    /* what is drawn fills the box: a shape is as large as its box says */
    const [xs, ys] = [places.map(place => place[0]), places.map(place => place[1])];
    assert.ok(Math.min(...xs) <= 1 && Math.max(...xs) >= 99, `${said(primitive)} does not reach its left and right`);
    assert.ok(Math.min(...ys) <= 1 && Math.max(...ys) >= 99, `${said(primitive)} does not reach its top and bottom`);
  }
});

test('a form is a path, a rectangle, an ellipse, a line or a polygon, and says what fills it', () => {
  const sized = (form: Form): boolean => {
    if (form.is === 'rect') {
      return form.width > 0 && form.height > 0 && (form.round === undefined || within(form.round, 0, 0.5));
    }
    if (form.is === 'ellipse') {
      return form.rx > 0 && form.ry > 0;
    }
    if (form.is === 'polygon') {
      return form.points.length >= 6 && form.points.length % 2 === 0;
    }
    if (form.is === 'line') {
      return form.x1 !== form.x2 || form.y1 !== form.y2;
    }
    return pathParts(form.d).length >= 2;
  };
  for (const primitive of primitives()) {
    for (const form of primitive.forms) {
      assert.ok(['path', 'rect', 'ellipse', 'line', 'polygon'].includes(form.is), `${said(primitive)}: ${form.is}`);
      assert.ok(sized(form), `${said(primitive)} has a ${form.is} of no size`);
      if (form.is !== 'line') {
        assert.ok(
          form.paint === undefined || ['fill', 'line', 'none'].includes(form.paint),
          `${said(primitive)}: a ${form.is} filled with "${form.paint}"`,
        );
      }
    }
  }
});

test('a path is written with M, L, C, Q, A and Z alone, each with the numbers it takes, so it is scaled to any box', () => {
  assert.deepEqual(pathParts('M 0 10 L 100 10 Q 75 70 50 85 C 1 2 3 4 5 6 A 50 15 0 0 1 0 15 Z'), [
    { command: 'M', numbers: [0, 10] },
    { command: 'L', numbers: [100, 10] },
    { command: 'Q', numbers: [75, 70, 50, 85] },
    { command: 'C', numbers: [1, 2, 3, 4, 5, 6] },
    { command: 'A', numbers: [50, 15, 0, 0, 1, 0, 15] },
    { command: 'Z', numbers: [] },
  ]);
  assert.deepEqual(pathParts('M12.5,0L-3 4'), [
    { command: 'M', numbers: [12.5, 0] },
    { command: 'L', numbers: [-3, 4] },
  ]);
  for (const wrong of [
    'M 0 0 l 10 10',
    'M 0 0 H 10',
    'M 0',
    'L 0 0 10',
    'M 0 0 A 5 5 30 0 1 10 10',
    '0 0',
    'M 0 0 S 1 2 3 4',
  ]) {
    assert.throws(() => pathParts(wrong), `"${wrong}" is read as a path`);
  }
  for (const primitive of primitives()) {
    for (const form of primitive.forms) {
      if (form.is === 'path') {
        const parts = pathParts(form.d);
        assert.equal(nth(parts, 0).command, 'M', `${said(primitive)}: a path that does not begin with M`);
      }
    }
  }
});

test('a primitive has an anchor point on each of its four sides, named for the side, from which a line leaves that way', () => {
  for (const primitive of primitives()) {
    const ids = primitive.anchors.map(anchor => anchor.id);
    assert.equal(new Set(ids).size, ids.length, `${said(primitive)} has two anchor points of one id`);
    for (const anchor of primitive.anchors) {
      assert.match(anchor.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${said(primitive)}: the anchor point "${anchor.id}"`);
      assert.ok(within(anchor.x, 0, 1) && within(anchor.y, 0, 1), `${said(primitive)}: "${anchor.id}" is off its box`);
      assert.ok(SIDES.includes(anchor.leaves), `${said(primitive)}: "${anchor.id}" leaves towards no side`);
    }
    for (const side of SIDES) {
      const anchor = primitive.anchors.find(one => one.id === side);
      assert.ok(anchor, `${said(primitive)} has no anchor point "${side}"`);
      assert.equal(anchor.leaves, side, `${said(primitive)}: a line leaves "${side}" towards ${anchor.leaves}`);
    }
    /* the four lie where their names say: the top one over the bottom one, the left one left of the right one */
    const at = (side: string) =>
      present(
        primitive.anchors.find(one => one.id === side),
        'primitive.anchors.find(one => one.id === side)',
      );
    assert.ok(at('top').y < at('bottom').y, `${said(primitive)}: "top" is not over "bottom"`);
    assert.ok(at('left').x < at('right').x, `${said(primitive)}: "left" is not left of "right"`);
  }
});

test('a primitive says which part of its box a text is written in, and that part is in the box', () => {
  for (const { text, ...primitive } of primitives()) {
    assert.ok(text.width > 0 && text.height > 0, `${spelled(primitive)}: a text has no room`);
    assert.ok(
      within(text.x, 0, 1) && within(text.y, 0, 1) && text.x + text.width <= 1.0001 && text.y + text.height <= 1.0001,
      `${spelled(primitive)}: the room of its text is not in its box`,
    );
  }
});

test('the places a form reaches are its corners, its ends and the points its curves are drawn towards', () => {
  assert.deepEqual(placesOf({ is: 'rect', x: 10, y: 20, width: 30, height: 40 }), [
    [10, 20],
    [40, 60],
  ]);
  assert.deepEqual(placesOf({ is: 'ellipse', cx: 50, cy: 40, rx: 20, ry: 10 }), [
    [30, 30],
    [70, 50],
  ]);
  assert.deepEqual(placesOf({ is: 'line', x1: 1, y1: 2, x2: 3, y2: 4 }), [
    [1, 2],
    [3, 4],
  ]);
  assert.deepEqual(placesOf({ is: 'polygon', points: [0, 0, 10, 0, 5, 8] }), [
    [0, 0],
    [10, 0],
    [5, 8],
  ]);
  /* of an arc its end, and how far it can reach from there at most: its radii */
  assert.deepEqual(placesOf({ is: 'path', d: 'M 0 15 Q 5 6 7 8 A 50 15 0 0 0 100 15 Z' }), [
    [0, 15],
    [5, 6],
    [7, 8],
    [100, 15],
  ]);
});

test('a form is stretched to the box of a shape by its numbers: what is drawn has the size the box says', () => {
  /* the corners of a rectangle are rounded by a part of its shorter side as it is drawn, so they stay round */
  assert.deepEqual(stretched({ is: 'rect', x: 0, y: 0, width: 100, height: 100, round: 0.18 }, 120, 80), {
    is: 'rect',
    x: 0,
    y: 0,
    width: 120,
    height: 80,
    rx: 14.4,
  });
  assert.deepEqual(stretched({ is: 'rect', x: 12, y: 0, width: 76, height: 74 }, 200, 50), {
    is: 'rect',
    x: 24,
    y: 0,
    width: 152,
    height: 37,
    rx: 0,
  });
  assert.deepEqual(stretched({ is: 'ellipse', cx: 50, cy: 50, rx: 50, ry: 50 }, 120, 80), {
    is: 'ellipse',
    cx: 60,
    cy: 40,
    rx: 60,
    ry: 40,
  });
  assert.deepEqual(stretched({ is: 'line', x1: 12, y1: 0, x2: 12, y2: 100 }, 130, 70), {
    is: 'line',
    x1: 15.6,
    y1: 0,
    x2: 15.6,
    y2: 70,
  });
  assert.deepEqual(stretched({ is: 'polygon', points: [50, 0, 100, 100, 0, 100] }, 100, 90), {
    is: 'polygon',
    points: '50,0 100,90 0,90',
  });
  /* of a path the places and the points its curves are drawn towards; of an arc its radii too, and its flags stay */
  assert.deepEqual(
    stretched({ is: 'path', d: 'M 0 15 L 0 85 Q 75 70 50 85 C 1 2 3 4 5 6 A 50 15 0 1 0 100 85 Z' }, 200, 50),
    { is: 'path', d: 'M 0 7.5 L 0 42.5 Q 150 35 100 42.5 C 2 1 6 2 10 3 A 100 7.5 0 1 0 200 42.5 Z' },
  );
  /* numbers are said to a hundredth, and a box of no width draws what has none */
  assert.deepEqual(stretched({ is: 'line', x1: 33.3, y1: 0, x2: 66.7, y2: 100 }, 91, 110), {
    is: 'line',
    x1: 30.3,
    y1: 0,
    x2: 60.7,
    y2: 110,
  });
  assert.deepEqual(stretched({ is: 'polygon', points: [50, 0, 100, 100, 0, 100] }, 0, 40), {
    is: 'polygon',
    points: '0,0 0,40 0,40',
  });
});

test('every form of every primitive is stretched to the size it is dropped at, and to a size that is far from it', () => {
  for (const primitive of primitives()) {
    for (const [width, height] of [
      [primitive.width, primitive.height],
      [8, 300],
      [900, 12],
    ] as const) {
      for (const form of primitive.forms) {
        const drawn = stretched(form, width, height);
        assert.equal(drawn.is, form.is);
        assert.ok(
          !/NaN|undefined|Infinity/.test(JSON.stringify(drawn)),
          `${said(primitive)}: ${JSON.stringify(drawn)}`,
        );
      }
    }
  }
});

/* the corners of a line of an outline, each a place */
const cornersOf = (points: readonly number[]): Array<[number, number]> =>
  Array.from({ length: points.length / 2 }, (_, at) => [nth(points, 2 * at), nth(points, 2 * at + 1)]);
const near = (actual: number, expected: number, by = 0.02): boolean => Math.abs(actual - expected) <= by;

test('the outline of a form in a box is its lines: straight ones as they are, and a curve as short lines along it', () => {
  /* a rectangle and a polygon are their corners, closed; a line is its two ends, open */
  assert.deepEqual(outlined({ is: 'rect', x: 0, y: 0, width: 100, height: 100 }, 200, 100), [
    { points: [0, 0, 200, 0, 200, 100, 0, 100], closed: true },
  ]);
  assert.deepEqual(outlined({ is: 'polygon', points: [50, 0, 100, 100, 0, 100] }, 200, 100), [
    { points: [100, 0, 200, 100, 0, 100], closed: true },
  ]);
  assert.deepEqual(outlined({ is: 'line', x1: 0, y1: 12, x2: 100, y2: 12 }, 60, 200), [
    { points: [0, 24, 60, 24], closed: false },
  ]);

  /* a rectangle with round corners: each corner is a quarter of a circle of a part of its shorter side */
  const [round] = leading(outlined({ is: 'rect', x: 0, y: 0, width: 100, height: 100, round: 0.5 }, 200, 100), 1);
  assert.equal(round.closed, true);
  for (const [x, y] of cornersOf(round.points)) {
    /* a box of 200 by 100 that is round by half its height is two half circles of 50 and what is between them */
    const far = Math.hypot(x - Math.min(150, Math.max(50, x)), y - 50);
    assert.ok(near(far, 50), `(${x}, ${y}) is ${far} from the middle line`);
  }
  assert.ok(cornersOf(round.points).some(([x, y]) => near(x, 0) && near(y, 50)));
  assert.ok(cornersOf(round.points).some(([x, y]) => near(x, 200) && near(y, 50)));

  /* an ellipse: every corner is on it, all around */
  const [ellipse] = leading(outlined({ is: 'ellipse', cx: 50, cy: 50, rx: 50, ry: 50 }, 120, 80), 1);
  assert.equal(ellipse.closed, true);
  assert.ok(ellipse.points.length / 2 >= 24);
  for (const [x, y] of cornersOf(ellipse.points)) {
    assert.ok(near(((x - 60) / 60) ** 2 + ((y - 40) / 40) ** 2, 1, 1e-9), `(${x}, ${y})`);
  }
  for (const [x, y] of [
    [120, 40],
    [60, 80],
    [0, 40],
    [60, 0],
  ] as const) {
    assert.ok(
      cornersOf(ellipse.points).some(([px, py]) => near(px, x) && near(py, y)),
      `(${x}, ${y})`,
    );
  }
});

test('the outline of a path follows its commands: a line a part that is moved to, closed where it says Z', () => {
  /* two parts, the first closed and the second not */
  assert.deepEqual(outlined({ is: 'path', d: 'M 0 0 L 100 0 L 100 100 Z M 10 50 L 20 60' }, 50, 200), [
    { points: [0, 0, 50, 0, 50, 200], closed: true },
    { points: [5, 100, 10, 120], closed: false },
  ]);
  /* a curve towards two points: it starts and ends where it says, and its middle is where the curve has it */
  const [cubic] = leading(outlined({ is: 'path', d: 'M 0 100 C 0 0 100 0 100 100' }, 100, 100), 1);
  assert.equal(cubic.closed, false);
  assert.deepEqual(
    [cubic.points.slice(0, 2), cubic.points.slice(-2)],
    [
      [0, 100],
      [100, 100],
    ],
  );
  assert.ok(cornersOf(cubic.points).some(([x, y]) => near(x, 50) && near(y, 25)));
  /* a curve towards one point */
  const [quad] = leading(outlined({ is: 'path', d: 'M 0 100 Q 50 0 100 100' }, 200, 100), 1);
  assert.deepEqual(quad.points.slice(-2), [200, 100]);
  assert.ok(cornersOf(quad.points).some(([x, y]) => near(x, 100) && near(y, 50)));
  /* an arc: the scale of a meter is the larger part of a circle of 37 about the middle, over the top; a short line
     of it is a twenty-fourth of a circle at most, so one of its corners is that near the top */
  const [arc] = leading(outlined({ is: 'path', paint: 'none', d: 'M 15 62 A 37 37 0 1 1 85 62' }, 200, 100), 1);
  assert.deepEqual(
    [arc.points.slice(0, 2), arc.points.slice(-2).map(Math.round)],
    [
      [30, 62],
      [170, 62],
    ],
  );
  for (const [x, y] of cornersOf(arc.points)) {
    assert.ok(near(((x - 100) / 74) ** 2 + ((y - 50) / 37) ** 2, 1, 1e-6), `(${x}, ${y})`);
  }
  assert.ok(
    cornersOf(arc.points).some(([x, y]) => near(x, 100, 10) && near(y, 13, 0.5)),
    'the arc passes over the top',
  );
  assert.ok(
    cornersOf(arc.points).every(([, y]) => y < 62.01),
    'and not under its ends',
  );
  /* the smaller part the other way round */
  const [under] = leading(outlined({ is: 'path', d: 'M 15 62 A 37 37 0 0 0 85 62' }, 100, 100), 1);
  assert.ok(cornersOf(under.points).every(([, y]) => y > 61.99));
  assert.ok(cornersOf(under.points).some(([x, y]) => near(x, 50, 5) && near(y, 87, 0.5)));
});

test('the outline of every form of every primitive lies in the box of its shape, at every size', () => {
  for (const primitive of primitives()) {
    for (const [width, height] of [
      [primitive.width, primitive.height],
      [8, 300],
      [900, 12],
    ] as const) {
      for (const form of primitive.forms) {
        const lines = outlined(form, width, height);
        assert.ok(lines.length > 0, said(primitive));
        for (const line of lines) {
          assert.ok(line.points.length >= 4 && line.points.length % 2 === 0, said(primitive));
          for (const [x, y] of cornersOf(line.points)) {
            assert.ok(
              x >= -0.5 && y >= -0.5 && x <= width + 0.5 && y <= height + 0.5,
              `${said(primitive)} at ${width} by ${height}: (${x}, ${y})`,
            );
          }
        }
      }
    }
  }
});

test('a primitive that no file of the tool names, described here and handed to the tool, is offered, dropped, coloured, drawn, clicked, moved, written and read back, with no other change (SC-006)', () => {
  /* a kite: its outline and the stick down its middle */
  const kite: Primitive = {
    id: 'kite',
    name: 'Kite',
    group: 'basic',
    width: 80,
    height: 120,
    forms: [
      { is: 'polygon', points: [50, 0, 100, 35, 50, 100, 0, 35] },
      { is: 'line', x1: 50, y1: 0, x2: 50, y2: 100 },
    ],
    anchors: anchorsAt([0.5, 0], [1, 0.35], [0.5, 1], [0, 0.35]),
    text: { x: 0.3, y: 0.2, width: 0.4, height: 0.3 },
  };
  const NAME = 'basic/kite';
  const EMPTY: ScribblesDocument = { objects: [] };
  const shape = (doc: ScribblesDocument): ScribblesShape => doc.objects[0] as ScribblesShape;
  const drawing = (name: string): ScribblesDocument => ({
    objects: [{ id: 'a000000001', type: 'shape', order: 1, x: 0, y: 0, width: 80, height: 120, primitive: name }],
  });
  /* no file of the tool or of the library of shapes names it */
  const FOLDERS = [
    'src/tools/adp-users/knowledge-scribbles/0.0.1/client',
    'src/tools/libraries/library-shapes/0.0.1/primitives',
  ];
  for (const folder of FOLDERS) {
    for (const file of readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter(name => name.includes('.'))) {
      assert.ok(!/kite/i.test(readFileSync(`${folder}/${file}`, 'utf8')), `${file} names the kite`);
    }
  }
  /* and before it is handed to the tool there is none: not offered, not dropped, not read */
  const [were, basics] = [primitives().length, nth(primitivesBy(), 0).primitives.length];
  assert.equal(primitiveOf(NAME), undefined);
  assert.equal(addShape(EMPTY, NAME, [200, 200]).doc, EMPTY);
  assert.ok(present(READS['knowledge-scribbles'], "READS['knowledge-scribbles']")(drawing(NAME)));
  assert.deepEqual(endOn(drawing(NAME).objects, 40, 60, 0), { x: 40, y: 60 });

  addPrimitive(kite);
  try {
    /* offered: in its group, after the ones the group had, under its name */
    assert.equal(primitives().length, were + 1);
    const [basic] = leading(primitivesBy(), 1);
    assert.deepEqual([basic.group, basic.title, basic.primitives.length], ['basic', 'Basic shapes', basics + 1]);
    assert.equal(basic.primitives[basics], kite);
    assert.equal(primitiveOf(NAME), kite);
    /* dropped: its middle where it is let go, at its size, and at half of it at 200% */
    const { doc, ids } = addShape(EMPTY, NAME, [200, 200], 1, () => 'a000000001');
    assert.deepEqual(shape(doc), {
      id: 'a000000001',
      type: 'shape',
      order: 1,
      x: 160,
      y: 140,
      width: 80,
      height: 120,
      primitive: NAME,
    });
    assert.deepEqual(ids, ['a000000001']);
    const small = shape(addShape(EMPTY, NAME, [200, 200], 2).doc);
    assert.deepEqual([small.width, small.height], [40, 60]);
    /* coloured, and drawn: its forms at its size, the outline with its fill and the stick with none */
    const looked = setLook(doc, ids, { fill: 'teal', colour: 'purple', size: 4, dash: 'dashed' });
    assert.deepEqual(shapeLook(shape(looked)), {
      colour: 'var(--purple)',
      width: 4,
      dashes: present(
        shapeLook({ ...shape(looked), primitive: 'basic/rectangle' }),
        "shapeLook({ ...shape(looked), primitive: 'basic/rectangle...",
      ).dashes,
      forms: [
        { form: { is: 'polygon', points: '40,0 80,42 40,120 0,42' }, fill: 'var(--teal)' },
        { form: { is: 'line', x1: 40, y1: 0, x2: 40, y2: 120 }, fill: 'none' },
      ],
    });
    assert.ok(present(shapeLook(shape(looked)), 'shapeLook(shape(looked))').dashes);
    /* clicked: with no fill on its outline and on its stick, and not beside them; with a fill anywhere in its box */
    assert.equal(under(doc.objects, 160, 182, 0)?.id, 'a000000001');
    assert.equal(under(doc.objects, 200, 200, 0)?.id, 'a000000001');
    assert.equal(under(doc.objects, 180, 200, 0), undefined);
    assert.equal(under(looked.objects, 180, 200, 0)?.id, 'a000000001');
    /* moved, scaled and turned as every object */
    const moved = shape(move(doc, ids, 10, 20));
    assert.deepEqual([moved.x, moved.y, moved.primitive], [170, 160, NAME]);
    const scaled = shape(scale(doc, ids, { across: 2, down: 2, about: [160, 140], turn: 0 }));
    assert.deepEqual([scaled.x, scaled.y, scaled.width, scaled.height], [160, 140, 160, 240]);
    assert.equal(shape(turn(doc, ids, 90, [200, 200])).rotation, 90);
    /* written and read back, by the file's form and by the tool */
    const read = readScribbles(
      writeScribbles(
        { header: [], id: '0000000000000000000000001', name: 'Sketch', kind: 'adp/knowledge-scribbles@0.0.1' },
        looked,
      ),
    );
    assert.ok('drawing' in read, 'error' in read ? read.error : '');
    assert.deepEqual(read.drawing, looked);
    assert.equal(present(READS['knowledge-scribbles'], "READS['knowledge-scribbles']")(read.drawing), undefined);
    /* it has what a connection line is attached to: an anchor point on each of its sides */
    assert.deepEqual(
      kite.anchors.map(anchor => anchor.id),
      [...SIDES],
    );
    /* and a line is attached to it (FR-021): an end that is let go on the kite is on its anchor point that is nearest,
       where the kite has that one, the line that is drawn from there says so, and its route begins there, also after
       the kite is moved, which changes nothing of the line */
    const on = endOn(doc.objects, 232, 190, 0);
    assert.deepEqual(on, { object: 'a000000001', anchor: 'right', x: 240, y: 182 });
    assert.deepEqual(endOn(doc.objects, 170, 250, 0), { object: 'a000000001', anchor: 'bottom', x: 200, y: 260 });
    const tied = addLine(doc, on, { x: 400, y: 182 }, {}, () => 'a000000002');
    assert.deepEqual(tied.ids, ['a000000002']);
    const line = tied.doc.objects[1] as ScribblesLine;
    assert.deepEqual([line.from, line.to], [on, { x: 400, y: 182 }]);
    const begins = (drawn: ScribblesDocument): number[] => {
      const { begin } = routeOf(drawn.objects[1] as ScribblesLine, amongOf(drawn.objects));
      return [begin.x, begin.y];
    };
    assert.deepEqual(begins(tied.doc), [240, 182]);
    const along = move(tied.doc, ids, 10, 20);
    assert.equal(along.objects[1], line);
    assert.deepEqual(begins(along), [250, 202]);
  } finally {
    removePrimitive(kite);
  }
  /* taken out again the tool is as it was */
  assert.equal(primitives().length, were);
  assert.equal(primitiveOf(NAME), undefined);
  assert.ok(present(READS['knowledge-scribbles'], "READS['knowledge-scribbles']")(drawing(NAME)));
});
