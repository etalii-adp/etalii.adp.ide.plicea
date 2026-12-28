/* The file of a Scribbles document (project-format.md; spec 100, contracts/scribbles-file.md): read from its text,
   with what a union merge of git can leave in it and what makes it a file that cannot be read, and written back in
   the one form, so that a change is the lines of what changed and no other. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import { parse } from 'yaml';
import type { ScribblesDocument, ScribblesLine, ScribblesObject, ScribblesStroke } from '../document';
import type { DocumentIdentity } from '../../../../../core/platform/adp-file';
import { readScribbles, writeScribbles } from '../disk/disk';
import * as form from '../disk/values';
import * as tool from '../document';
import { present } from '../../../../../core/platform/present';

const ID = '5v0e2a6k1m9q3s7u4w8y0b2d4';
const KIND = 'adp/knowledge-scribbles@0.0.1';
const HEAD = `id: ${ID}\nname: "Platform sketch"\nkind: ${KIND}\n`;

/* the example of the contract: an object of every type */
const SHAPE = `  - { id: k3x9p2aq7m, type: shape, order: 1, x: 80, y: 60, width: 160, height: 80, primitive: basic/rounded-rectangle, fill: blue, text: "Ingest" }`;
const DATABASE = `  - { id: 8hd2nq0c5t, type: shape, order: 2, x: 360, y: 52, width: 96, height: 112, primitive: flowchart/database, size: 3, dash: dashed, colour: teal }`;
const LINE = `  - { id: w4r7j1zb9e, type: line, order: 3, route: rounded, from: { object: k3x9p2aq7m, anchor: right, x: 240, y: 100 }, to: { object: 8hd2nq0c5t, anchor: left, x: 360, y: 108 }, begin: dot, end: arrow, colour: green }`;
const STROKE = `  - { id: p0f6y3ua2s, type: stroke, order: 4, x: 92, y: 150, width: 131.5, height: 9.2, pen: marker, colour: yellow, points: [0, 4.1, 22.5, 0, 61, 9.2, 98.4, 2, 131.5, 5.5] }`;
const LABEL = `  - { id: c5m8v1xk4g, type: text, order: 5, x: 300, y: 190, text: "every 15 minutes", font: hand, textSize: 20 }`;
const EXAMPLE = HEAD + ['objects:', SHAPE, DATABASE, LINE, STROKE, LABEL].join('\n') + '\n';

/* every key an object of each type can hold, none at its default */
const FULL =
  HEAD +
  `objects:
  - { id: a000000001, type: stroke, order: -2, x: -10.5, y: 20, width: 30, height: 12.4, rotation: -45, pen: brush, dash: dash-dot, size: 6, colour: "#12ab9f", points: [0, 0, 15.2, 12.4, 30, 3], widths: [0.2, 1.4, 2] }
  - { id: a000000002, type: shape, order: 7, x: 0, y: 0, width: 100, height: 60, rotation: 180, primitive: people/meter, fill: "#ffffff", size: 0.5, dash: dotted, colour: pink, text: "Meter\\n17", font: mono, textSize: 12, weight: bold, italic: true, align: left, textColour: brown }
  - { id: a000000003, type: line, order: 8, route: curve, from: { x: 10, y: 10 }, to: { object: a000000002, anchor: top, x: 50, y: 0 }, begin: open-arrow, end: diamond, bend: [12.5, -40], size: 4, dash: dashed, colour: lime, text: "reads", font: serif, textSize: 14, weight: light, align: right, textColour: grey }
  - { id: a000000004, type: text, order: 9, x: 5, y: 80, width: 200, height: 90, rotation: 15, form: memo, fill: yellow, text: "A: b, c #d", font: rounded, textSize: 24, weight: semibold, italic: true, align: centre, colour: purple }
`;

const read = (source: string): { identity: DocumentIdentity; drawing: ScribblesDocument } => {
  const got = readScribbles(source);
  if ('error' in got) {
    throw new Error(`It did not read: ${got.error}`);
  }
  return got;
};
const errorOf = (source: string): string => {
  const got = readScribbles(source);
  assert.ok('error' in got, 'it read, and should not have');
  return got.error;
};
const again = (source: string): string => {
  const { identity, drawing } = read(source);
  return writeScribbles(identity, drawing);
};
const linesOf = (source: string): string[] => source.split('\n');
const byId = (drawing: ScribblesDocument, id: string): ScribblesObject =>
  present(
    drawing.objects.find(object => object.id === id),
    'drawing.objects.find(object => object.id === id)',
  );

test('the example of the contract is read as objects of the four types, and written again it is the same text', () => {
  const { identity, drawing } = read(EXAMPLE);
  assert.deepEqual(identity, { header: [], id: ID, name: 'Platform sketch', kind: KIND });
  assert.deepEqual(
    drawing.objects.map(object => object.type),
    ['shape', 'shape', 'line', 'stroke', 'text'],
  );
  const stroke = byId(drawing, 'p0f6y3ua2s') as ScribblesStroke;
  assert.deepEqual(stroke.points, [0, 4.1, 22.5, 0, 61, 9.2, 98.4, 2, 131.5, 5.5]);
  assert.equal(stroke.pen, 'marker');
  assert.equal(stroke.size, undefined, 'a key that is not there has its default, and is not held');
  const line = byId(drawing, 'w4r7j1zb9e') as ScribblesLine;
  assert.deepEqual(line.from, { object: 'k3x9p2aq7m', anchor: 'right', x: 240, y: 100 });
  assert.equal(again(EXAMPLE), EXAMPLE);
});

test('every key of every type is read and written back byte for byte', () => {
  const { drawing } = read(FULL);
  assert.deepEqual(byId(drawing, 'a000000001'), {
    id: 'a000000001',
    type: 'stroke',
    order: -2,
    x: -10.5,
    y: 20,
    width: 30,
    height: 12.4,
    rotation: -45,
    pen: 'brush',
    dash: 'dash-dot',
    size: 6,
    colour: '#12ab9f',
    points: [0, 0, 15.2, 12.4, 30, 3],
    widths: [0.2, 1.4, 2],
  });
  assert.equal((byId(drawing, 'a000000002') as { text: string }).text, 'Meter\n17');
  assert.deepEqual((byId(drawing, 'a000000003') as ScribblesLine).bend, [12.5, -40]);
  assert.equal(again(FULL), FULL);
});

test('a document without objects is its identity lines alone, with the comment before them kept', () => {
  const empty = `# Kept with the project.\n${HEAD}`;
  const { identity, drawing } = read(empty);
  assert.deepEqual(identity.header, ['# Kept with the project.']);
  assert.deepEqual(drawing.objects, []);
  assert.equal(again(empty), empty);
  assert.equal(
    writeScribbles({ header: [], id: ID, name: 'A: b, c #d', kind: KIND }, { objects: [] }).split('\n')[1],
    'name: "A: b, c #d"',
  );
  assert.deepEqual(read(HEAD + 'objects:\n').drawing.objects, [], 'the key with nothing under it');
});

test('a key at its default is read and is not written; a number is written in its shortest form, to a tenth', () => {
  const said =
    HEAD +
    `objects:\n  - { id: a000000001, type: stroke, order: 1, x: 1.0, y: 2.04, width: 10.26, height: 0, rotation: 0, pen: pen, dash: solid, size: 2, colour: ink, points: [0, 0, 10.26, -0.0] }\n`;
  assert.equal(
    again(said),
    HEAD +
      `objects:\n  - { id: a000000001, type: stroke, order: 1, x: 1, y: 2, width: 10.3, height: 0, points: [0, 0, 10.3, 0] }\n`,
  );
  const label =
    HEAD +
    `objects:\n  - { id: a000000002, type: text, order: 1, x: 0, y: 0, form: label, text: "a", font: sans, textSize: 16, weight: normal, italic: false, align: left, colour: ink }\n`;
  assert.equal(again(label), HEAD + `objects:\n  - { id: a000000002, type: text, order: 1, x: 0, y: 0, text: "a" }\n`);
});

test('an object that is handed over with its defaults said writes none of them, and a text that looks like a stream stays a text', () => {
  const { identity } = read(HEAD);
  const said: ScribblesObject[] = [
    {
      id: 'a000000001',
      type: 'stroke',
      order: 1,
      x: 0,
      y: 0,
      width: 4,
      height: 0,
      rotation: 0,
      pen: 'pen',
      dash: 'solid',
      size: 2,
      colour: 'ink',
      points: [0, 0, 4, 0],
    },
    {
      id: 'a000000002',
      type: 'shape',
      order: 2,
      x: 0,
      y: 0,
      width: 4,
      height: 4,
      primitive: 'basic/star',
      fill: 'none',
      size: 2,
      dash: 'solid',
      colour: 'ink',
      text: 'a',
      font: 'sans',
      textSize: 16,
      weight: 'normal',
      align: 'centre',
      textColour: 'ink',
    },
    {
      id: 'a000000003',
      type: 'line',
      order: 3,
      route: 'straight',
      from: { x: 0, y: 0 },
      to: { x: 4, y: 4 },
      begin: 'none',
      end: 'none',
      size: 2,
      dash: 'solid',
      colour: 'ink',
    },
    {
      id: 'a000000004',
      type: 'text',
      order: 4,
      x: 0,
      y: 0,
      form: 'label',
      text: 'a',
      font: 'sans',
      textSize: 16,
      weight: 'normal',
      align: 'left',
      colour: 'ink',
    },
  ];
  assert.equal(
    writeScribbles(identity, { objects: said }),
    HEAD +
      `objects:
  - { id: a000000001, type: stroke, order: 1, x: 0, y: 0, width: 4, height: 0, points: [0, 0, 4, 0] }
  - { id: a000000002, type: shape, order: 2, x: 0, y: 0, width: 4, height: 4, primitive: basic/star, text: "a" }
  - { id: a000000003, type: line, order: 3, from: { x: 0, y: 0 }, to: { x: 4, y: 4 } }
  - { id: a000000004, type: text, order: 4, x: 0, y: 0, text: "a" }
`,
  );
  const tricky =
    HEAD +
    `objects:\n  - { id: a000000005, type: shape, order: 1, x: 0, y: 0, width: 4, height: 4, primitive: basic/star, text: "a, points: [1, 2]" }\n`;
  assert.equal((read(tricky).drawing.objects[0] as { text: string }).text, 'a, points: [1, 2]');
  assert.equal(again(tricky), tricky);
});

/* The files that cannot be read, each with what the reader says of it. The schema of the tool refuses them too, but
   for the ones marked: what a schema cannot say of a file, which only the reader holds. */
const stroke = `  - { id: a000000001, type: stroke, order: 1, x: 0, y: 0, width: 10, height: 10, points: [0, 0, 10, 10] }`;
const one = (line: string): string => HEAD + 'objects:\n' + line + '\n';
const REFUSED: Array<[name: string, source: string, says: RegExp, by?: 'the reader alone']> = [
  ['not YAML', HEAD + 'objects:\n  - { id: [\n', /not YAML/, 'the reader alone'],
  ['an unknown key at the top', HEAD + 'zoom: 2\n', /key "zoom"/],
  ['an unknown key of an object', one(stroke.replace(' }', ', zoom: 2 }')), /Line 5 has the key "zoom"/],
  ['no id', one(stroke.replace('id: a000000001, ', '')), /Line 5, id is empty/],
  ['an id of another form', one(stroke.replace('a000000001', 'A-1')), /Line 5, id is "A-1", and is 25 characters/],
  ['no type', one(stroke.replace('type: stroke, ', '')), /Line 5, type is empty/],
  [
    'a type that is none of the four',
    one(stroke.replace('type: stroke', 'type: picture')),
    /type is "picture", and is one of stroke, shape, line, text/,
  ],
  ['no order', one(stroke.replace('order: 1, ', '')), /Line 5, order is empty/],
  [
    'an order that is no whole number',
    one(stroke.replace('order: 1', 'order: 1.5')),
    /order is 1.5, and is a whole number/,
  ],
  [
    'a key of another type',
    one(stroke.replace(' }', ', primitive: basic/star }')),
    /key "primitive", which a stroke does not have/,
  ],
  [
    'points of a shape',
    one(SHAPE.trimEnd().replace(' }', ', points: [0, 0] }').slice(0)),
    /key "points", which a shape does not have/,
  ],
  [
    'a pen that is none',
    one(stroke.replace('points', 'pen: crayon, points')),
    /pen is "crayon", and is one of pen, pencil, brush, marker, highlighter/,
  ],
  ['a stroke type that is none', one(stroke.replace('points', 'dash: wavy, points')), /dash is "wavy"/],
  [
    'a size outside its range',
    one(stroke.replace('points', 'size: 65, points')),
    /size is 65, and is at least 0.5 and at most 64/,
  ],
  ['a colour that is none', one(stroke.replace('points', 'colour: mauve, points')), /colour is "mauve"/],
  ['a colour value in capitals', one(stroke.replace('points', 'colour: "#AABBCC", points')), /colour is "#AABBCC"/],
  ['a number where a text belongs', one(SHAPE.replace('"Ingest"', '12')), /text is not a text/],
  [
    'a stream that is no list of numbers',
    one(stroke.replace('[0, 0, 10, 10]', '[0, 0, ten, 10]')),
    /Line 5, points is not a list of numbers/,
  ],
  [
    'a stream with an odd count',
    one(stroke.replace('[0, 0, 10, 10]', '[0, 0, 10]')),
    /points holds 3 numbers, and is an even count of at least two/,
    'the reader alone',
  ],
  ['a stroke without points', one(stroke.replace(', points: [0, 0, 10, 10]', '')), /has no points/],
  [
    'a point outside the box',
    one(stroke.replace('[0, 0, 10, 10]', '[0, 0, 10, 11]')),
    /points holds 11, which lies outside the box/,
    'the reader alone',
  ],
  [
    'widths of a pen that is no brush',
    one(stroke.replace(' }', ', widths: [1, 1] }')),
    /widths, which only a brush has/,
  ],
  [
    'widths of another count',
    one(stroke.replace('points', 'pen: brush, points').replace(' }', ', widths: [1] }')),
    /widths holds 1 numbers for 2 points/,
    'the reader alone',
  ],
  [
    'a width outside its range',
    one(stroke.replace('points', 'pen: brush, points').replace(' }', ', widths: [1, 3] }')),
    /widths holds 3, and each is at least 0.2 and at most 2/,
  ],
  ['a rotation outside its range', one(stroke.replace('points', 'rotation: 270, points')), /rotation is 270/],
  ['a size below nothing', one(stroke.replace('width: 10', 'width: -1')), /width is -1, and is 0 or more/],
  [
    'a primitive that is no <group>/<id>',
    one(SHAPE.replace('basic/rounded-rectangle', 'Rounded')),
    /primitive is "Rounded"/,
  ],
  ['a line without an end', one(LINE.replace(/to: \{[^}]*\}, /, '')), /to is not there: a line has two ends/],
  [
    'an end that names an object without an anchor point',
    one(LINE.replace('anchor: right, ', '')),
    /from names an object and an anchor point, or neither/,
  ],
  ['a route that is none', one(LINE.replace('route: rounded', 'route: wavy')), /route is "wavy"/],
  ['an end of a type that is none', one(LINE.replace('end: arrow', 'end: heart')), /end is "heart"/],
  ['a bend that is no place', one(LINE.replace('begin: dot', 'bend: [1], begin: dot')), /bend holds 1 numbers/],
  ['a text that says nothing', one(LABEL.replace('"every 15 minutes"', '""')), /text is empty/],
  [
    'a label with a size',
    one(LABEL.replace('y: 190', 'y: 190, width: 80, height: 20')),
    /has a width, which a label does not have/,
  ],
  ['a label with a fill', one(LABEL.replace('text:', 'fill: yellow, text:')), /has a fill, which only a memo has/],
  ['a font without a text', one(DATABASE.replace(' }', ', font: mono }')), /has font and no text/],
  ['a font that is none', one(LABEL.replace('font: hand', 'font: comic')), /font is "comic"/],
  [
    'a text size outside its range',
    one(LABEL.replace('textSize: 20', 'textSize: 2')),
    /textSize is 2, and is at least 4 and at most 256/,
  ],
];
test('a file that cannot be read says the line and what is wrong with it, and nothing is read of it', () => {
  for (const [name, source, says] of REFUSED) {
    assert.match(errorOf(source), says, name);
  }
  assert.match(errorOf(''), /empty/);
});

test('what a union merge leaves: the same line twice is one object, two lines for one id are an error that names it', () => {
  const twice = HEAD + ['objects:', SHAPE, STROKE, SHAPE].join('\n') + '\n';
  assert.deepEqual(
    read(twice).drawing.objects.map(object => object.id),
    ['k3x9p2aq7m', 'p0f6y3ua2s'],
  );
  assert.equal(again(twice), HEAD + ['objects:', SHAPE, STROKE].join('\n') + '\n', 'and it is written with one');

  const moved = HEAD + ['objects:', SHAPE, STROKE, SHAPE.replace('x: 80', 'x: 120')].join('\n') + '\n';
  assert.equal(errorOf(moved), 'The object "k3x9p2aq7m" is there twice, on lines 5 and 7; take one of them out.');

  const sameOrder = HEAD + ['objects:', SHAPE, DATABASE.replace('order: 2', 'order: 1')].join('\n') + '\n';
  assert.equal(read(sameOrder).drawing.objects.length, 2, 'two objects with one order are no error');

  const listTwice = HEAD + ['objects:', SHAPE, 'objects:', STROKE].join('\n') + '\n';
  assert.equal(read(listTwice).drawing.objects.length, 2, 'the key objects twice is one list');
  assert.equal(again(listTwice), HEAD + ['objects:', SHAPE, STROKE].join('\n') + '\n');
});

test('an end of a line that names what is not a shape of the drawing is loose where it last was, and is no error', () => {
  const gone = HEAD + ['objects:', SHAPE, LINE, STROKE].join('\n') + '\n';
  const line = byId(read(gone).drawing, 'w4r7j1zb9e') as ScribblesLine;
  assert.deepEqual(
    line.from,
    { object: 'k3x9p2aq7m', anchor: 'right', x: 240, y: 100 },
    'the end on a shape that is there stays',
  );
  assert.deepEqual(line.to, { x: 360, y: 108 }, 'the end on a shape that is gone is loose where it was');
  assert.match(again(gone), /to: \{ x: 360, y: 108 \}/, 'and it is written loose');
  const onStroke = HEAD + ['objects:', LINE.replace(/k3x9p2aq7m/, 'p0f6y3ua2s'), STROKE].join('\n') + '\n';
  assert.deepEqual(
    (byId(read(onStroke).drawing, 'w4r7j1zb9e') as ScribblesLine).from,
    { x: 240, y: 100 },
    'a stroke is no shape',
  );
});

test('a file in another layout of YAML is read, and is written in the one form', () => {
  const block = `${HEAD}objects:
  - id: p0f6y3ua2s
    type: stroke
    order: 4
    x: 92
    y: 150
    width: 131.5
    height: 9.2
    pen: marker
    colour: yellow
    points:
      - 0
      - 4.1
      - 131.5
      - 5.5
  - {id: c5m8v1xk4g, type: text, order: 5, x: 300, y: 190, text: 'every 15 minutes', font: hand, textSize: 20}
`;
  const { drawing } = read(block);
  assert.deepEqual((drawing.objects[0] as ScribblesStroke).points, [0, 4.1, 131.5, 5.5]);
  assert.equal(
    again(block),
    HEAD +
      [
        'objects:',
        STROKE.replace('[0, 4.1, 22.5, 0, 61, 9.2, 98.4, 2, 131.5, 5.5]', '[0, 4.1, 131.5, 5.5]'),
        LABEL,
      ].join('\n') +
      '\n',
  );
  /* the errors of a file read whole name its lines too */
  assert.match(errorOf(block.replace('pen: marker', 'pen: crayon')), /Line 5, pen is "crayon"/);
});

test('a change is the line of what changed: one written anew, one added after the last, one taken out, and none where nothing changed', () => {
  const { identity, drawing } = read(EXAMPLE);
  const before = linesOf(EXAMPLE);
  const differ = (after: string[]): number[] => before.flatMap((line, index) => (after[index] === line ? [] : [index]));

  const moved = drawing.objects.map(object => (object.id === 'k3x9p2aq7m' ? { ...object, x: 100 } : object));
  const after = linesOf(writeScribbles(identity, { objects: moved }));
  assert.deepEqual(differ(after), [4], 'a shape that moved is its own line, and the line attached to it is as it was');
  assert.equal(after.length, before.length);

  const stroke: ScribblesStroke = {
    id: 'n000000001',
    type: 'stroke',
    order: 6,
    x: 0,
    y: 0,
    width: 4,
    height: 0,
    points: [0, 0, 4, 0],
  };
  const added = linesOf(writeScribbles(identity, { objects: [...drawing.objects, stroke] }));
  assert.equal(added.length, before.length + 1);
  assert.deepEqual(added.slice(0, before.length - 1), before.slice(0, -1), 'every line before it is as it was');
  assert.equal(
    added[before.length - 1],
    '  - { id: n000000001, type: stroke, order: 6, x: 0, y: 0, width: 4, height: 0, points: [0, 0, 4, 0] }',
  );

  const fewer = linesOf(
    writeScribbles(identity, { objects: drawing.objects.filter(object => object.id !== 'p0f6y3ua2s') }),
  );
  assert.deepEqual(
    fewer,
    before.filter(line => line !== STROKE),
  );

  assert.equal(writeScribbles(identity, drawing), EXAMPLE);
  assert.deepEqual(
    linesOf(writeScribbles({ ...identity, name: 'Sketch' }, drawing)).filter((line, index) => line !== before[index]),
    ['name: "Sketch"'],
  );
});

test('a line that was read before gives the object it gave then, and what was written is read back as what was written', () => {
  const first = read(EXAMPLE).drawing;
  const second = read(EXAMPLE.replace('x: 300', 'x: 310')).drawing;
  for (const id of ['k3x9p2aq7m', '8hd2nq0c5t', 'w4r7j1zb9e', 'p0f6y3ua2s']) {
    assert.equal(byId(second, id), byId(first, id), `${id} did not change, and is the same object`);
  }
  assert.notEqual(byId(second, 'c5m8v1xk4g'), byId(first, 'c5m8v1xk4g'));
  assert.ok(Object.isFrozen(byId(first, 'p0f6y3ua2s')), 'an object that is kept cannot be changed in place');

  const { identity } = read(EXAMPLE);
  const stroke = Object.freeze<ScribblesStroke>({
    id: 'n000000002',
    type: 'stroke',
    order: 9,
    x: 0,
    y: 0,
    width: 4,
    height: 0,
    points: [0, 0, 4, 0],
  });
  const text = writeScribbles(identity, { objects: [...first.objects, stroke] });
  assert.equal(
    byId(read(text).drawing, 'n000000002'),
    stroke,
    'the object that was written is the one that is read back',
  );
});

test('the values the form on disk reads a file by are the ones the tool has', () => {
  const [mine, theirs] = [form as Record<string, unknown>, tool as Record<string, unknown>];
  assert.deepEqual(Object.keys(mine).sort(), Object.keys(theirs).sort());
  assert.ok(Object.keys(mine).length >= 18, 'the lists, the ranges and the defaults');
  for (const name of Object.keys(mine)) {
    assert.deepEqual(mine[name], theirs[name], name);
  }
});

/* Research R20: the reader is what refuses a file, and the schema is what an editor of text checks it with. The two
   are held to the same files: what the reader reads the schema allows, and what the reader refuses the schema
   refuses, but for what no schema can say. */
test('the schema of the tool allows the files the reader reads, and refuses the ones it refuses', () => {
  const folder = 'src/tools/adp-users';
  const json = (path: string): object => JSON.parse(readFileSync(`${folder}/${path}`, 'utf8')) as object;
  const ajv = new Ajv2020({ allErrors: true, strictTypes: true });
  ajv.addSchema(JSON.parse(readFileSync('src/tools/tools-settings-common-schema.json', 'utf8')) as object);
  const allows = ajv.compile(json('knowledge-scribbles/0.0.1/settings-schema.json'));
  const said = (): string => (allows.errors ?? []).map(error => `${error.instancePath} ${error.message}`).join('; ');
  for (const [name, source] of [
    ['the example of the contract', EXAMPLE],
    ['every key of every type', FULL],
    ['objects and ends with ids of 25 characters', FULL.replace(/a00000000\d/g, id => id.padStart(25, '0'))],
    ['a document without objects', HEAD],
  ] as const) {
    read(source);
    assert.ok(allows(parse(source)), `${name}: ${said()}`);
  }
  let alone = 0;
  for (const [name, source, , by] of REFUSED) {
    if (name === 'not YAML') {
      continue;
    }
    assert.equal(allows(parse(source)), !!by, `${name}: ${by ? said() : 'the schema allows it'}`);
    alone += by ? 1 : 0;
  }
  assert.equal(alone, 3, 'an odd count of points, a point outside its box, and widths of another count than points');
});
