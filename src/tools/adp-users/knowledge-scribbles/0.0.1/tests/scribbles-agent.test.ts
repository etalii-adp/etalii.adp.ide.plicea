/* What Scribbles offers the agent a person set (service/agent/agent.ts; an experiment): the drawing in words, and the
   functions that add shapes, texts and lines, change and move them and take them away. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import { present } from '../../../../../core/platform/present';

const SOURCE = `id: 5v0e2a6k1m9q3s7u4w8y0b2d4
name: "Platform sketch"
kind: adp/knowledge-scribbles@0.0.1
`;
type Doc = ReturnType<typeof agent.read>;
const run = (doc: Doc, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};
const idOf = (said: string): string =>
  present(
    present(
      /([0-9a-z]{25})\.?$/.exec(present(said.split(' from ')[0], "said.split(' from ')[0]").replace(/\.$/, '')),
      "/([0-9a-z]{25})\\.?$/.exec(present(said.split(' from ')[0]...",
    )[1],
    "present(/([0-9a-z]{25})\\.?$/.exec(present(said.split(' fr...",
  );

test('the agent draws two shapes, a line between them that follows, and a memo', () => {
  const start = agent.read(SOURCE);
  const one = run(start, 'add_shape', {
    primitive: 'basic/rectangle',
    x: 100,
    y: 100,
    width: 120,
    height: 60,
    text: 'Ingest',
    fill: 'blue',
  });
  assert.deepEqual(start.drawing.objects, [], 'the document it was given stays as it was');
  const a = idOf(one.said);
  const two = run(present(one.document, 'one.document'), 'add_shape', {
    primitive: 'flowchart/database',
    x: 400,
    y: 100,
  });
  const b = idOf(two.said);
  const line = run(present(two.document, 'two.document'), 'add_line', {
    from: a,
    to: b,
    end: 'arrow',
    text: 'every hour',
  });
  assert.match(line.said, new RegExp(`^Drew the line \\S+ from ${a} to ${b}\\.$`));
  let doc = present(line.document, 'line.document');
  doc = present(
    run(doc, 'add_text', { text: 'Raw data', x: 80, y: 200, memo: true }).document,
    "run(doc, 'add_text', { text: 'Raw data', x: 80, y: 200, m...",
  );
  /* the line is attached to the sides that face each other */
  const drawn = present(
    doc.drawing.objects.find(object => object.type === 'line'),
    "doc.drawing.objects.find(object => object.type === 'line')",
  );
  assert.equal(drawn.type === 'line' && drawn.from.anchor, 'right');
  assert.equal(drawn.type === 'line' && drawn.to.anchor, 'left');
  const shape = present(
    doc.drawing.objects.find(object => object.id === a),
    'doc.drawing.objects.find(object => object.id === a)',
  );
  assert.deepEqual([shape.type === 'shape' && shape.x, shape.type === 'shape' && shape.width], [40, 120]);

  const moved = present(
    run(doc, 'move_objects', { objects: [b], dx: 0, dy: 100 }).document,
    "run(doc, 'move_objects', { objects: [b], dx: 0, dy: 100 }...",
  );
  /* the line stays attached to the shape that moved, which is how the canvas draws it where the shape is */
  const after = present(
    moved.drawing.objects.find(object => object.type === 'line'),
    "moved.drawing.objects.find(object => object.type === 'line')",
  );
  assert.equal(after.type === 'line' && after.to.object, b);
  const box = present(
    moved.drawing.objects.find(object => object.id === b),
    'moved.drawing.objects.find(object => object.id === b)',
  );
  assert.equal(
    box.type === 'shape' && box.y,
    (present(two.document, 'two.document').drawing.objects.find(o => o.id === b) as { y: number }).y + 100,
  );

  const described = agent.describe(moved);
  assert.match(described, new RegExp(`- Rectangle shape ${a} at x 40, y 70, 120 × 60, fill blue, says "Ingest"`));
  assert.match(
    described,
    new RegExp(`- line \\S+: from ${a} \\(right\\) to ${b} \\(left\\), ends with arrow, says "every hour"`),
  );
  assert.match(described, /- memo \S+ at x 80, y 200, 200 × 120, says "Raw data"/);
  assert.deepEqual(agent.read(agent.write(moved)), moved);

  const removed = present(
    run(moved, 'remove_objects', { objects: [a] }).document,
    "run(moved, 'remove_objects', { objects: [a] }).document",
  );
  assert.equal(removed.drawing.objects.length, 3);
  assert.throws(
    () => run(removed, 'set_text', { object: 'nothing123', text: 'x' }),
    /The drawing has no object nothing123/,
  );
  assert.throws(
    () => run(removed, 'add_shape', { primitive: 'basic/blob', x: 0, y: 0 }),
    /There is no primitive basic\/blob/,
  );
});

test('the agent draws with a pen, and resizes, turns, orders and copies what is there', () => {
  let doc = agent.read(SOURCE);
  const after = (name: string, args: Record<string, unknown>): string => {
    const result = run(doc, name, args);
    doc = present(result.document, name);
    return result.said;
  };
  const find = (id: string) =>
    present(
      doc.drawing.objects.find(object => object.id === id),
      id,
    );
  const a = idOf(after('add_shape', { primitive: 'basic/rectangle', x: 100, y: 100, width: 120, height: 60 }));
  const b = idOf(after('add_shape', { primitive: 'basic/rectangle', x: 400, y: 100, width: 120, height: 60 }));
  const line = idOf(after('add_line', { from: a, to: b }));
  const stroke = idOf(
    after('draw_stroke', {
      places: [
        { x: 10, y: 10 },
        { x: 60, y: 20 },
        { x: 110, y: 10 },
      ],
      pen: 'marker',
      size: 4,
    }),
  );
  const drawn = find(stroke);
  assert.deepEqual(drawn.type === 'stroke' && [drawn.pen, drawn.size, drawn.x, drawn.y, drawn.width, drawn.height], [
    'marker',
    4,
    10,
    10,
    100,
    10,
  ]);

  const corner = find(a);
  after('resize_objects', { objects: [a], width: 240 });
  const wide = find(a);
  assert.deepEqual(
    [corner, wide].map(one => one.type === 'shape' && [one.x, one.y, one.width, one.height]),
    [
      [40, 70, 120, 60],
      [40, 70, 240, 120],
    ],
  );
  after('turn_objects', { objects: [a], degrees: 30 });
  assert.match(agent.describe(doc), new RegExp(`${a} at x 40, y 70, 240 × 120, turned 30°`));

  after('order_objects', { objects: [a], to: 'front' });
  assert.ok(doc.drawing.objects.every(one => one.id === a || one.order < find(a).order));
  const count = doc.drawing.objects.length;
  after('duplicate_objects', { objects: [a, b, line] });
  assert.equal(doc.drawing.objects.length, count + 3);

  after('set_line_end', { line, which: 'to', x: 700, y: 300 });
  const loose = find(line);
  assert.deepEqual(loose.type === 'line' && loose.to, { x: 700, y: 300 });
  after('set_line_end', { line, which: 'to', shape: b, anchor: 'top' });
  const on = find(line);
  assert.equal(on.type === 'line' && on.to.object === b && on.to.anchor, 'top');
  assert.deepEqual(agent.read(agent.write(doc)), doc);

  assert.throws(() => run(doc, 'resize_objects', { objects: [a] }), /Give a width, a height or both/);
  assert.throws(() => run(doc, 'set_line_end', { line, which: 'to', shape: b, anchor: 'nose' }), /Its sides are: /);
});
