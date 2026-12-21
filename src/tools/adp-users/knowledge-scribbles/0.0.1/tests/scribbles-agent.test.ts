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
