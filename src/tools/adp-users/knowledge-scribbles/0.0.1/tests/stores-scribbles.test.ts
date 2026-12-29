/* A Scribbles document through the stores of a page: the text of its own .adp. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Item } from '../../../../../core/storage';
import type { ScribblesDocument, ScribblesStroke } from '../document';
import { readScribbles } from '../disk/disk';
import { named, opened, storesPage, storesUntil } from '../../../../../../test/support/for-tools';

test('a Scribbles document is kept as the text of its own .adp: one file and one line of its level, and a stroke, a rename, an icon, a move and a delete are that file and that line', async () => {
  const { storage } = await storesPage();
  const made = await storage.projects.create({
    name: 'Charging',
    sizeId: '',
    optionIds: [],
    recipeIds: [],
    exampleId: 'knowledge',
  });
  const project = await opened(storage, made.id);
  const explore = named(project, 'Explore');
  const level = async (of: Item = explore): Promise<string> =>
    (await project.content.again(of, { owner: of, path: '.adp' })).text;
  const before = await level();

  /* a new document is its identity lines and no objects, and one line of its level that names its file by its id */
  const { item: sketch } = await project.solution.add(explore, 'knowledge-scribbles');
  assert.equal(sketch.kind, 'knowledge-scribbles');
  await project.solution.rename(sketch, 'Load curve', true);
  const head = `id: ${sketch.id}\nname: "Load curve"\nkind: adp/knowledge-scribbles@0.0.1\n`;
  assert.equal((await project.content.again(sketch)).text, head);
  assert.equal(
    await level(),
    before.replace('\ncanvas:\n', `\n  - { id: ${sketch.id}, file: load-curve.adp }\ncanvas:\n`),
    'one line more, the last of its children',
  );
  /* the tool is handed the drawing, and nothing of what identifies it */
  project.content.doc(sketch);
  await storesUntil(() => project.content.doc(sketch) !== undefined, 'the drawing did not arrive');
  assert.deepEqual(project.content.doc<ScribblesDocument>(sketch), { objects: [] });

  /* what the tool writes is one line an object, after the lines that say what the document is */
  const stroke: ScribblesStroke = {
    id: 'a000000001',
    type: 'stroke',
    order: 1,
    x: 10,
    y: 20,
    width: 30,
    height: 0,
    pen: 'marker',
    colour: 'teal',
    points: [0, 0, 30, 0],
  };
  await project.content.write(sketch, { objects: [stroke] });
  const drawn = `${head}objects:\n  - { id: a000000001, type: stroke, order: 1, x: 10, y: 20, width: 30, height: 0, pen: marker, colour: teal, points: [0, 0, 30, 0] }\n`;
  assert.equal(project.content.text(sketch), drawn);
  assert.deepEqual(project.content.doc(sketch), { objects: [stroke] });
  const again: ScribblesStroke = { ...stroke, id: 'a000000002', order: 2, y: 40 };
  await project.content.write(sketch, { objects: [stroke, again] });
  assert.equal(
    project.content.text(sketch),
    `${drawn}  - { id: a000000002, type: stroke, order: 2, x: 10, y: 40, width: 30, height: 0, pen: marker, colour: teal, points: [0, 0, 30, 0] }\n`,
  );
  await project.history.undo();
  assert.equal((await project.content.again(sketch)).text, drawn, 'Undo takes the line of the second stroke back');

  /* an icon and a colour are lines of the document's file; its level says neither */
  await project.solution.setIcon(sketch, 'trend');
  await project.solution.setColour(sketch, 'green');
  const now = (await project.content.again(sketch)).text;
  assert.equal(now, drawn.replace('objects:', 'icon: trend\ncolour: green\nobjects:'));
  assert.doesNotMatch(await level(), /Load curve|trend|green/);
  const read = readScribbles(now);
  assert.ok('drawing' in read, 'error' in read ? read.error : '');
  assert.deepEqual(read.identity, {
    header: [],
    id: sketch.id,
    name: 'Load curve',
    kind: 'adp/knowledge-scribbles@0.0.1',
    icon: 'trend',
    colour: 'green',
  });

  /* moved into a group of its level, its file and its entry are there; deleted, both are gone, and Undo has them back */
  const { item: group } = await project.solution.add(explore, 'structure-group');
  await project.solution.rename(group, 'Sketches', true);
  /* the group is held open, as the Explorer holds a level it shows: what comes back in it is told to this page */
  await project.solution.expand(group, {});
  await project.solution.move(sketch, group);
  assert.equal(sketch.parent, group);
  assert.doesNotMatch(await level(), /load-curve\.adp/);
  assert.ok((await level(group)).includes(`  - { id: ${sketch.id}, file: load-curve.adp }\n`), await level(group));
  assert.equal((await project.content.again(sketch)).text, now);
  await project.solution.remove(sketch);
  assert.doesNotMatch(await level(group), /load-curve\.adp/);
  assert.ok(!group.children?.includes(sketch));
  await project.history.undo();
  assert.ok((await level(group)).includes(`  - { id: ${sketch.id}, file: load-curve.adp }\n`));
  await storesUntil(
    () => [...project.solution.all()].some(item => item.name === 'Load curve'),
    'the drawing is not back',
  );
  assert.equal((await project.content.again(named(project, 'Load curve'))).text, now);
});
