/* The example drawings (spec 100, FR-037, SC-007): the Atlas Platform example holds two Scribbles documents, one of
   them about its smart meter data, and the Smart Charging Strategy example one. Each is a file of the form that is
   written again as the same text, is entered in its level and is read by the tool; and a list of what the tool
   offers, made from the tool's own constants and primitives, finds each in the three together. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { ScribblesDocument, ScribblesObject } from '../document';
import type { DocumentIdentity } from '../../../../../core/platform/adp-file';
import { readScribbles, writeScribbles } from '../disk/disk';
import { readSettings } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { DASHES, DEFAULTS, FONTS, LINE_ENDS, PENS, ROUTES, TEXT_FORMS } from '../document';
import { PRIMITIVE_GROUPS, primitiveOf } from '../../../../libraries/library-shapes/0.0.1/public';
import { reads } from '../client/reads';
import { exampleServer, opened } from '../../../../../../test/support/for-tools';
import { nonEmpty, present } from '../../../../../core/platform/present';

/* the four documents: the example each is of, its level, its file and what it is called */
const DRAWINGS = [
  ['atlas-platform', 'documentation', 'platform-sketch.adp', 'Platform sketch'],
  ['atlas-platform', 'ingestion', 'smart-meter-data-flow.adp', 'Smart meter data flow'],
  ['smart-charging-strategy', 'explore', 'charging-day.adp', 'Charging day'],
  ['field-service-app', 'explore', 'technician-day.adp', "A technician's day"],
] as const;
const KIND = 'adp/knowledge-scribbles@0.0.1';
const textOf = (example: string, level: string, file: string): string =>
  readFileSync(`examples/${example}/${level}/${file}`, 'utf8');
function drawingOf(source: string): { identity: DocumentIdentity; drawing: ScribblesDocument } {
  const got = readScribbles(source);
  if ('error' in got) {
    throw new Error(`It did not read: ${got.error}`);
  }
  return got;
}
const all = (): ScribblesObject[] =>
  DRAWINGS.flatMap(([example, level, file]) => [...drawingOf(textOf(example, level, file)).drawing.objects]);
/* what an object says: a label and a memo, and a shape and a line that carry a text */
const saidBy = (object: ScribblesObject): string | undefined => (object.type === 'stroke' ? undefined : object.text);

for (const [example, level, file, name] of DRAWINGS) {
  test(`${name} of ${example} is a Scribbles document that is written again as the same file`, () => {
    const source = textOf(example, level, file);
    const { identity, drawing } = drawingOf(source);
    assert.equal(identity.name, name);
    assert.equal(identity.kind, KIND);
    assert.ok(drawing.objects.length >= 12, `${name} holds ${drawing.objects.length} objects`);
    assert.equal(writeScribbles(identity, drawing), source);
    /* the tool draws it: it holds no shape of a primitive the tool does not have */
    assert.equal(reads(drawing), undefined);
  });

  test(`${name} is entered in its level with its id and its file`, () => {
    const { identity } = drawingOf(textOf(example, level, file));
    const settings = readFileSync(`examples/${example}/${level}/.adp`, 'utf8');
    assert.ok(
      settings.includes(`\n  - { id: ${identity.id}, file: ${file} }\n`),
      `${level}/.adp does not enter ${file} with its id`,
    );
    const own = readSettings(settings);
    assert.ok(!('error' in own), `${level}/.adp does not read`);
  });
}

test('the Atlas Platform example holds two drawings, one of them about its smart meter data, the Smart Charging Strategy example one and the Field Service App one (FR-037)', () => {
  const of = (example: string): string[] => DRAWINGS.filter(([its]) => its === example).map(([, , , name]) => name);
  assert.equal(of('atlas-platform').length, 2);
  assert.ok(of('atlas-platform').some(name => /smart meter/i.test(name)));
  assert.equal(of('smart-charging-strategy').length, 1);
  assert.equal(of('field-service-app').length, 1);
  /* the one about the smart meter data says so in what it holds, and not in its name alone */
  const flow = drawingOf(textOf('atlas-platform', 'ingestion', 'smart-meter-data-flow.adp')).drawing.objects;
  assert.ok(flow.some(object => /meter/i.test(saidBy(object) ?? '')));
});

test('what the tool offers is in the example drawings together: every pen type, stroke type, group of primitives, route, type of end, kind of text and font (SC-007)', () => {
  const objects = all();
  const strokes = objects.filter(object => object.type === 'stroke');
  const shapes = objects.filter(object => object.type === 'shape');
  const lines = objects.filter(object => object.type === 'line');
  const texts = objects.filter(object => object.type === 'text');
  const missing = (offered: readonly string[], held: Iterable<string>): string[] => {
    const there = new Set(held);
    return offered.filter(one => !there.has(one));
  };
  assert.deepEqual(
    missing(
      PENS,
      strokes.map(stroke => stroke.pen ?? DEFAULTS.pen),
    ),
    [],
    'pen types no stroke is drawn with',
  );
  /* a stroke type is of a stroke, and also of the line of a shape and of a connection line */
  assert.deepEqual(
    missing(
      DASHES,
      strokes.map(stroke => stroke.dash ?? DEFAULTS.dash),
    ),
    [],
    'stroke types no stroke is drawn with',
  );
  assert.deepEqual(
    missing(
      PRIMITIVE_GROUPS,
      shapes.map(shape => primitiveOf(shape.primitive)?.group ?? ''),
    ),
    [],
    'groups no shape has a primitive of',
  );
  assert.deepEqual(
    missing(
      ROUTES,
      lines.map(line => line.route ?? DEFAULTS.route),
    ),
    [],
    'routes no line has',
  );
  assert.deepEqual(
    missing(
      LINE_ENDS,
      lines.flatMap(line => [line.begin ?? DEFAULTS.end, line.end ?? DEFAULTS.end]),
    ),
    [],
    'types of end no line has',
  );
  assert.deepEqual(
    missing(
      TEXT_FORMS,
      texts.map(text => text.form ?? DEFAULTS.form),
    ),
    [],
    'kinds of text that are not there',
  );
  /* every font, among the labels and the memos and what a shape and a line say */
  assert.deepEqual(
    missing(
      FONTS,
      objects
        .filter(object => saidBy(object))
        .map(object => (object.type === 'stroke' ? '' : (object.font ?? DEFAULTS.font))),
    ),
    [],
    'fonts nothing is written in',
  );
  /* and what a shape and a line say themselves */
  assert.ok(
    shapes.some(shape => shape.text),
    'no shape says something',
  );
  assert.ok(
    lines.some(line => line.text),
    'no line says something',
  );
  /* a line on a shape at both ends, and one with a loose end */
  assert.ok(
    lines.some(line => line.from.object && line.to.object),
    'no line is between two shapes',
  );
});

test('the strokes of the example drawings are drawn by hand: each of several places, and no two the same', () => {
  for (const [example, level, file, name] of DRAWINGS) {
    const strokes = drawingOf(textOf(example, level, file)).drawing.objects.filter(object => object.type === 'stroke');
    assert.ok(strokes.length >= 3, `${name} has ${strokes.length} strokes`);
    const drawn = strokes.filter(stroke => stroke.points.length >= 8);
    assert.ok(drawn.length >= 3, `${name} has ${drawn.length} strokes of four places and more`);
    assert.equal(new Set(strokes.map(stroke => stroke.points.join(','))).size, strokes.length);
  }
});

test('no example drawing says of itself that it is an example, and each says what its project is about', () => {
  const about: Record<string, RegExp> = {
    'platform-sketch.adp': /meter|reading|portal|ingest/i,
    'smart-meter-data-flow.adp': /meter|reading|kWh|15 min/i,
    'charging-day.adp': /charg|load|peak|kW/i,
    'technician-day.adp': /visit|van|signal|planning|sync/i,
  };
  for (const [example, level, file, name] of DRAWINGS) {
    const said = drawingOf(textOf(example, level, file))
      .drawing.objects.map(saidBy)
      .filter(Boolean)
      .join('\n');
    assert.ok(!/\b(example|sample|mock-?up|demo|lorem|placeholder|showcase)\b/i.test(said), `${name} says: ${said}`);
    assert.match(said, present(about[file], 'about[file]'), `${name} says nothing of its project`);
  }
});

/* The online version gives a drawing of an example to the tool as its file holds it. The example of knowledge management
   read every document but a text and a table as JSON, to follow the items it names: a drawing names none and is no
   JSON, so reading one threw, and the page asked for it again and again without an end. */
test('a copy of each example gives its drawings to the tool as their files hold them, under the id and name the copy has', async () => {
  const server = await exampleServer();
  const { storage } = await server.storage('wizard');
  const found: string[] = [];
  for (const one of storage.catalogue.examples) {
    const answers = { name: `Copy of ${one.id}`, sizeId: '', optionIds: [], recipeIds: [], exampleId: one.id };
    const project = await opened(storage, (await storage.projects.create(answers)).id);
    for (const [folder, level, file, name] of DRAWINGS) {
      const item = [...project.solution.all()].find(here => here.name === name);
      if (!item) {
        continue;
      }
      found.push(name);
      project.content.text(item);
      await project.content.settled(item);
      const text = project.content.text(item);
      assert.ok(text, `${name} is not read in a copy of ${one.name}`);
      const kept = drawingOf(textOf(folder, level, file));
      const shown = drawingOf(text);
      assert.deepEqual(shown.drawing, kept.drawing, `${name} is another drawing in a copy of ${one.name}`);
      assert.deepEqual([shown.identity.id, shown.identity.name, shown.identity.kind], [item.id, name, KIND]);
      assert.equal(
        nonEmpty(project.content.state(item)?.notText) ?? '',
        '',
        `${name} is not opened in a copy of ${one.name}`,
      );
    }
  }
  assert.deepEqual(
    found.sort(),
    DRAWINGS.map(drawing => drawing[3]).sort(),
    'a drawing is in no example of the online version',
  );
  await server.close();
});
