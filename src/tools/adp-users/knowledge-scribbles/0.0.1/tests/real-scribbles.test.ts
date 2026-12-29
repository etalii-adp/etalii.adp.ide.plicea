/* A Scribbles document in a real workspace (spec 100, phase 1; FR-002, FR-006, FR-038, FR-039): the document is one
   file `<name>.adp` that says its id, name, kind and icon itself, and its level names that file in one line. Adding,
   renaming, moving and deleting one and giving it an icon write that file and that line and nothing else, each taken
   back by one Undo. It opens with its tool, which is handed the objects its file holds; what the tool writes is the
   lines of what changed, as one command, on the file as it was read. A file that cannot be read as a drawing is an
   error in the words of the form: the document is disabled, no command and no tool changes it, it is repaired as
   text, and the error is gone when it reads again. */
// tag: timing
import '../../../../../../test/support/no-git';
import assert from 'node:assert/strict';
import { chmod, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Item } from '../../../../../core/storage';
import type { ScribblesDocument, ScribblesStroke } from '../document';
import { Refused } from '../../../../../core/storage/backend';
import { readScribbles, writeScribbles } from '../disk/disk';
import { addStroke } from '../format/operations/shapes';
import { setLook } from '../format/operations/looks-and-lines';
import { userTools } from '../../../../../core/loader/set';
import type { Opened } from '../../../../../core/service/workspace/stores/opened';
import type { Done } from '../../../../../core/service/workspace/files/write';
import { IDENTITY, largeDrawing, OBJECTS } from './large-drawing';
import {
  adp,
  commit,
  moments,
  onProject,
  refused,
  tempFolder,
  until,
  write,
} from '../../../../../../test/support/for-tools';
import { leading, nth, present } from '../../../../../core/platform/present';
import { insideOf } from '../../../../../../test/support/stand-in';

/* what a new item of each kind of the user portal starts with */
const STARTERS = userTools().starters;

const SCRIBBLES = 'adp/knowledge-scribbles@0.0.1';
const LINE = '*.adp text eol=lf merge=union';
const stroke = (id: string, order: number, y: number, more: Partial<ScribblesStroke> = {}): ScribblesStroke => ({
  id,
  type: 'stroke',
  order,
  x: 10,
  y,
  width: 30,
  height: 0,
  ...more,
  points: [0, 0, 30, 0],
});
/* the line of such a stroke in its file */
const lineOf = (id: string, order: number, y: number, more = ''): string =>
  `  - { id: ${id}, type: stroke, order: ${order}, x: 10, y: ${y}, width: 30, height: 0, ${more}points: [0, 0, 30, 0] }`;
/* a drawing of two strokes as its file holds it */
const drawing0 = (id: string, name: string, icon?: string): string =>
  writeScribbles(
    { header: [], id, name, kind: SCRIBBLES, ...(icon ? { icon } : {}) },
    { objects: [stroke('a000000001', 1, 20), stroke('a000000002', 2, 40, { pen: 'marker', colour: 'teal' })] },
  );
const SKETCH = drawing0('sket0000', 'Sketch');
const KNOWLEDGE = adp(
  'know0000',
  'Knowledge',
  'structure-area',
  ['id: sket0000, file: sketch.adp', 'id: plan0000, file: plan.adp'],
  ['accepts: [adp/knowledge-scribbles, adp/structure-group]'],
  ['place: sket0000, x: 10, y: 20', 'from: sket0000, to: plan0000'],
);
const SIDE = adp('side0000', 'Side', 'structure-group', [], ['accepts: [adp/knowledge-scribbles]']);
const FILES: Record<string, string> = {
  '.adp': adp('root0000', 'Shop', 'structure-solution', [
    'id: know0000, folder: knowledge',
    'id: side0000, folder: side',
  ]),
  '.gitignore': '.user.adp\npreview.cache\n',
  '.gitattributes': LINE + '\n',
  'knowledge/.adp': KNOWLEDGE,
  'knowledge/sketch.adp': SKETCH,
  'knowledge/plan.adp': drawing0('plan0000', 'Plan', 'flag'),
  /* a drawing nobody entered: an element all the same, by the id its file says */
  'knowledge/loose.adp': drawing0('loos0000', 'Loose ends'),
  'side/.adp': SIDE,
};

const on = (folder: string, git: (...args: string[]) => string, repository = folder) =>
  onProject<ScribblesDocument>(folder, git, repository);
/* a small project of its own, as a repository */
async function shop(files: Record<string, string> = FILES) {
  const folder = join(await tempFolder('scribbles'), 'shop');
  await write(folder, files);
  return on(folder, commit(folder));
}

test('a Scribbles document of a clone is an element by what its own file says, entered or not, and it opens with its tool as the objects its file holds', async () => {
  const { storage, project, item, doc, level, errors, warnings } = await shop();
  await until('The project to be read', async () => (await level('knowledge')).length === 3);
  assert.deepEqual(await level('knowledge'), [
    'Sketch | sket0000 | ',
    'Plan | plan0000 | flag',
    'Loose ends | loos0000 | ',
  ]);
  const sketch = await item('knowledge/sketch.adp');
  assert.equal(sketch.kind, 'knowledge-scribbles');
  assert.deepEqual([errors(), warnings()], [[], []]);
  /* its tool reads real files: it is handed the drawing, without the lines that say what the item is */
  assert.equal(storage.catalogue.kind(sketch.kind).tool, 'knowledge-scribbles');
  const read = readScribbles(SKETCH);
  assert.ok('drawing' in read);
  assert.deepEqual(await doc(sketch), read.drawing);
  assert.deepEqual(Object.keys(await doc(sketch)), ['objects']);
  assert.equal(project.content.text(sketch), SKETCH);
  /* and so is a drawing nobody entered */
  assert.deepEqual(await doc(await item('knowledge/loose.adp')), read.drawing);
});

test('what the tool writes is the lines of what changed in the file of the document, a command each, and a program that is started again reads it', async () => {
  const { folder, git, project, item, doc, onDisk, lines } = await shop();
  const PATH = 'knowledge/sketch.adp';
  const sketch = await item(PATH);
  const drawing = await doc(sketch);
  /* an object that is moved is its line written anew in its place */
  drawing.objects[0] = { ...(drawing.objects[0] as ScribblesStroke), y: 25 };
  await project.content.write(sketch, structuredClone(drawing));
  const moved = ['-' + lineOf('a000000001', 1, 20), '+' + lineOf('a000000001', 1, 25)];
  assert.deepEqual(lines(PATH), moved);
  /* the file holds it when the write is answered, and what was written is what is held */
  assert.deepEqual(project.content.doc(sketch), drawing);
  assert.equal(project.content.text(sketch), await onDisk(PATH));
  /* a stroke that is drawn is one line, after the objects that are there */
  drawing.objects.push(stroke('a000000003', 3, 60, { dash: 'dotted' }));
  await project.content.write(sketch, structuredClone(drawing));
  const added = '+' + lineOf('a000000003', 3, 60, 'dash: dotted, ');
  assert.deepEqual(lines(PATH).sort(), [...moved, added].sort());
  /* an object that is taken out is its line taken out */
  drawing.objects.splice(1, 1);
  await project.content.write(sketch, structuredClone(drawing));
  assert.deepEqual(
    lines(PATH).sort(),
    [...moved, added, '-' + lineOf('a000000002', 2, 40, 'pen: marker, colour: teal, ')].sort(),
  );
  /* the lines that say what the item is are as they were, and no other file is touched */
  assert.ok((await onDisk(PATH)).startsWith(`id: sket0000\nname: "Sketch"\nkind: ${SCRIBBLES}\nobjects:\n`));
  assert.equal(git('status', '--porcelain'), ' M knowledge/sketch.adp\n');
  /* a drawing that did not change is not written, and is no command */
  const before = await moments(folder);
  await project.content.write(sketch, structuredClone(drawing));
  assert.deepEqual(await moments(folder), before);
  /* a program that is started on the folder reads what was written */
  const again = await on(folder, git);
  assert.deepEqual(await again.doc(await again.item(PATH)), drawing);
  /* each write was one command: three steps of Undo, and the clone is as it was */
  for (let times = 0; times < 3; times++) {
    await project.history.undo();
  }
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(await onDisk(PATH), SKETCH);
  await until(
    'The drawing as it was',
    () => project.content.doc<ScribblesDocument>(sketch)?.objects[1]?.id === 'a000000002',
  );
});

test('a drawing that changed on disk shows the change, a write on the drawing as it was before is refused with the reason and read again, and two windows see what the other changed', async () => {
  const { folder, project, item, doc, onDisk, typed, second } = await shop();
  const PATH = 'knowledge/sketch.adp';
  const sketch = await item(PATH);
  const drawing = await doc(sketch);
  const count = (): number | undefined => project.content.doc<ScribblesDocument>(sketch)?.objects.length;
  /* a line that somebody adds in a terminal shows in the drawing that is open */
  const three = SKETCH + lineOf('a000000003', 3, 60) + '\n';
  await typed(PATH, three);
  await until('The stroke that was added in a terminal', () => count() === 3);
  /* a file that changed without the program hearing of it yet: what the tool writes was made on the drawing as it was
     before, so it is refused, nothing is written, and the drawing is read again */
  const four = three + lineOf('a000000004', 4, 80) + '\n';
  await writeFile(join(folder, PATH), four);
  drawing.objects[0] = { ...(drawing.objects[0] as ScribblesStroke), y: 25 };
  const no = await refused(project.content.write(sketch, structuredClone(drawing)));
  assert.deepEqual(
    [no.code, no.message],
    ['conflict', `${PATH} changed on disk since it was opened here. Nothing was written.`],
  );
  assert.equal(await onDisk(PATH), four);
  await until('The drawing as the file has it now', () => count() === 4);
  /* a second window on the same drawing: each sees what the other writes */
  const other = await second();
  const theirs = await other.item(PATH);
  const seen = await other.doc(theirs);
  assert.equal(seen.objects.length, 4);
  seen.objects.push(stroke('a000000005', 5, 100));
  await other.project.content.write(theirs, structuredClone(seen));
  await until('The stroke of the second window', () => count() === 5);
  const mine = await doc(sketch);
  mine.objects = mine.objects.filter(object => object.id !== 'a000000001');
  await project.content.write(sketch, structuredClone(mine));
  await until(
    'The stroke that the first window took out',
    () => other.project.content.doc<ScribblesDocument>(theirs)?.objects.length === 4,
  );
  assert.deepEqual(
    (await other.doc(theirs)).objects.map(object => object.id),
    ['a000000002', 'a000000003', 'a000000004', 'a000000005'],
  );
});

test('a drawing whose file is read-only on disk is read, and what its tool writes is refused with the reason; a drawing under a link that follows no branch is written where it is', async () => {
  const { folder, git, project, item, doc, onDisk } = await shop();
  const PATH = 'knowledge/plan.adp';
  /* the file is read-only before the drawing is opened, so a program that has read it hears nothing of it */
  await chmod(join(folder, PATH), 0o444);
  const plan = await item(PATH);
  const drawing = await doc(plan);
  assert.equal(drawing.objects.length, 2);
  assert.equal(project.content.held(plan)?.readOnly, true);
  assert.deepEqual(
    project.status.problems.filter(problem => problem.paths.includes(PATH)),
    [],
  );
  drawing.objects.pop();
  const no = await refused(project.content.write(plan, structuredClone(drawing)));
  assert.deepEqual([no.code, no.message], ['read-only', `${PATH} is read-only on disk. Nothing was written.`]);
  assert.equal(await onDisk(PATH), drawing0('plan0000', 'Plan', 'flag'));
  assert.equal(git('status', '--porcelain'), '');

  /* a drawing under a link: a project in a folder of a repository, with a link to another folder of it */
  const root = await tempFolder('scribbles-link');
  await write(root, {
    ...Object.fromEntries(Object.entries(FILES).map(([path, text]) => ['shop/' + path, text])),
    'shop/.adp': adp('root0000', 'Shop', 'structure-solution', [
      'id: know0000, folder: knowledge',
      'id: side0000, folder: side',
      'id: lpar0000, folder: shared',
    ]),
    'shop/shared/.adp': adp(
      'lpar0000',
      'Shared',
      'structure-link',
      [],
      ['link:', '  repository: "."', '  root: parts'],
    ),
    'parts/.adp': adp(
      'part0000',
      'Parts',
      'structure-area',
      ['id: whit0000, file: whiteboard.adp'],
      ['accepts: [adp/knowledge-scribbles]'],
    ),
    'parts/whiteboard.adp': drawing0('whit0000', 'Whiteboard'),
  });
  const linked = await on(join(root, 'shop'), commit(root), root);
  const whiteboard = await linked.item('shared/whiteboard.adp');
  const brought = await linked.doc(whiteboard);
  assert.equal(brought.objects.length, 2);
  brought.objects.pop();
  /* the link follows no branch, so what it leads to is written where it is */
  await linked.project.content.write(whiteboard, structuredClone(brought));
  assert.notEqual(await readFile(join(root, 'parts/whiteboard.adp'), 'utf8'), drawing0('whit0000', 'Whiteboard'));
  assert.equal(linked.git('status', '--porcelain').trim(), 'M parts/whiteboard.adp');
});

test('Add makes one new file that says what the document is, with no objects, and one new line of its level, and no second file; Undo takes both back', async () => {
  const { git, project, item, doc, onDisk, there, lines, staged } = await shop();
  const { item: added } = await project.solution.add(await item('side'), 'knowledge-scribbles');
  assert.equal(added.name, 'New scribbles');
  /* the identity lines and nothing else: what its tool starts a new one with */
  const file = await onDisk('side/new-scribbles.adp');
  assert.equal(file, `id: ${added.id}\nname: "New scribbles"\nkind: ${SCRIBBLES}\n`);
  const read = readScribbles(file);
  assert.ok('drawing' in read, 'error' in read ? read.error : '');
  assert.deepEqual(
    read.drawing,
    present(STARTERS['knowledge-scribbles'], "STARTERS['knowledge-scribbles']").newExampleFile('New scribbles'),
  );
  assert.deepEqual(await doc(added), { objects: [] });
  assert.deepEqual(lines('side/.adp'), [`+children:`, `+  - { id: ${added.id}, file: new-scribbles.adp }`]);
  assert.deepEqual(staged(), ['A  side/new-scribbles.adp', 'M  side/.adp']);
  /* the first stroke is the list and its line, in that file alone */
  await project.content.write(added, { objects: [stroke('a000000001', 1, 20)] });
  assert.equal(await onDisk('side/new-scribbles.adp'), `${file}objects:\n${lineOf('a000000001', 1, 20)}\n`);
  assert.deepEqual(staged(), ['A  side/new-scribbles.adp', 'M  side/.adp']);
  await project.history.undo();
  assert.equal(await onDisk('side/new-scribbles.adp'), file);
  await project.history.undo();
  assert.equal(await there('side/new-scribbles.adp'), false);
  assert.equal(git('status', '--porcelain'), '');
});

test('Rename writes the name in the document own file, and Rename File renames the file and its entry, under the id it had; an icon and its colour are a line each of the file', async () => {
  const { git, project, item, onDisk, there, lines, staged, level } = await shop();
  const sketch = await item('knowledge/sketch.adp');
  await project.solution.rename(sketch, 'First sketch');
  /* the name is the file's own, which keeps its name on disk */
  assert.equal(await onDisk('knowledge/sketch.adp'), SKETCH.replace('name: "Sketch"', 'name: "First sketch"'));
  assert.deepEqual(lines('knowledge/.adp'), []);
  assert.deepEqual(staged(), ['M  knowledge/sketch.adp']);
  assert.equal((await level('knowledge'))[0], 'First sketch | sket0000 | ');
  await project.history.undo();
  assert.equal(git('status', '--porcelain'), '');

  /* Rename File renames the file and its entry, under the id it had */
  await project.solution.renameFile(sketch, 'first-sketch.adp');
  assert.equal(await there('knowledge/sketch.adp'), false);
  assert.equal(await onDisk('knowledge/first-sketch.adp'), SKETCH);
  assert.deepEqual(lines('knowledge/.adp'), [
    '-  - { id: sket0000, file: sketch.adp }',
    '+  - { id: sket0000, file: first-sketch.adp }',
    /* and the drawing nobody entered is entered with it, by the id its file says */
    '+  - { id: loos0000, file: loose.adp }',
  ]);
  assert.deepEqual(staged(), ['M  knowledge/.adp', 'R  knowledge/sketch.adp -> knowledge/first-sketch.adp']);
  assert.equal((await level('knowledge'))[0], 'Sketch | sket0000 | ');
  await project.history.undo();
  assert.equal(git('status', '--porcelain'), '');
  assert.equal((await level('knowledge'))[0], 'Sketch | sket0000 | ');

  /* an icon is said in the file, and its level is not written for it */
  const settings = join(git('rev-parse', '--show-toplevel').trim(), 'knowledge', '.adp');
  const before = (await stat(settings)).mtimeMs;
  const done = await project.solution.setIcon(await item('knowledge/sketch.adp'), 'trend');
  assert.equal(done.message, 'Icon saved in knowledge/sketch.adp');
  assert.deepEqual(lines('knowledge/sketch.adp'), ['+icon: trend']);
  assert.deepEqual(staged(), ['M  knowledge/sketch.adp']);
  assert.equal((await stat(settings)).mtimeMs, before);
  assert.equal((await level('knowledge'))[0], 'Sketch | sket0000 | trend');
  /* one Undo takes it off, and the file is as it was */
  await project.history.undo();
  assert.equal(git('status', '--porcelain'), '');
  /* the colour of its icon is said in the file as well, after the icon, and one Undo takes each back */
  const coloured = await project.solution.setColour(await item('knowledge/sketch.adp'), 'red');
  assert.equal(coloured.message, 'Colour saved in knowledge/sketch.adp');
  assert.deepEqual(lines('knowledge/sketch.adp'), ['+colour: red']);
  await project.solution.setIcon(await item('knowledge/sketch.adp'), 'trend');
  assert.deepEqual(lines('knowledge/sketch.adp'), ['+icon: trend', '+colour: red']);
  assert.equal((await stat(settings)).mtimeMs, before);
  await project.history.undo();
  assert.deepEqual(lines('knowledge/sketch.adp'), ['+colour: red']);
  await project.history.undo();
  assert.equal(git('status', '--porcelain'), '');
  /* the objects of the drawing are as they were through all of it */
  assert.equal(await onDisk('knowledge/sketch.adp'), SKETCH);
});

test('a drawing that was renamed, given an icon or moved while it is open takes the changes of its tool as before: what the page holds of it is the file as it is now, in a second window as well', async () => {
  const { git, project, item, doc, onDisk, second } = await shop();
  const sketch = await item('knowledge/sketch.adp');
  await doc(sketch);
  const other = await second();
  await other.doc(await other.item('knowledge/sketch.adp'));
  /* a change of the tool, written on what the page holds of the drawing at a path */
  const adds = async (path: string, id: string, order: number): Promise<void> => {
    const at = await item(path);
    await until(
      `What the page holds of ${path} is its file`,
      async () => project.content.text(at) === (await onDisk(path)),
    );
    const drawing = await doc(at);
    drawing.objects.push(stroke(id, order, order * 20));
    await project.content.write(at, structuredClone(drawing));
    assert.ok(
      (await onDisk(path)).endsWith(lineOf(id, order, order * 20) + '\n'),
      `${path} does not end in the stroke ${id}.`,
    );
  };
  await project.solution.rename(sketch, 'First sketch');
  await project.solution.renameFile(sketch, 'first-sketch.adp');
  await adds('knowledge/first-sketch.adp', 'a000000007', 7);
  await project.solution.setIcon(await item('knowledge/first-sketch.adp'), 'trend');
  await adds('knowledge/first-sketch.adp', 'a000000008', 8);
  await project.solution.move(await item('knowledge/first-sketch.adp'), await item('side'));
  await adds('side/first-sketch.adp', 'a000000009', 9);
  /* and the other window, which was told of each, writes on the drawing as it is now */
  const theirs = await other.item('side/first-sketch.adp');
  await until(
    'The second window holds the drawing as its file is',
    async () => other.project.content.text(theirs) === (await onDisk('side/first-sketch.adp')),
  );
  const drawing = await other.doc(theirs);
  drawing.objects.push(stroke('a000000010', 10, 200));
  await other.project.content.write(theirs, structuredClone(drawing));
  assert.ok((await onDisk('side/first-sketch.adp')).endsWith(lineOf('a000000010', 10, 200) + '\n'));
  /* each of them is a command, and Undo takes the last one back */
  await project.history.undo();
  assert.ok(!(await onDisk('side/first-sketch.adp')).includes('id: a000000010'));
  assert.ok(git('status', '--porcelain').length > 0);
});

test('a drawing that is at another path with another text, of which the program hears by the path it had first, is read again by the page that has it open', async () => {
  const { folder, workspace, project, item, doc, onDisk } = await shop();
  const sketch = await item('knowledge/sketch.adp');
  await doc(sketch);
  /* Somebody renames the drawing as Rename does: its file under another name, with the name it says, and the line of
     its level. What watches the folder hears of a file in parts, and may name the path the drawing had before the
     path it has now: by then the folder is read as it is, and the drawing is found where it is. */
  const renamed = SKETCH.replace('name: "Sketch"', 'name: "Outline"');
  assert.notEqual(renamed, SKETCH);
  await rename(join(folder, 'knowledge/sketch.adp'), join(folder, 'knowledge/outline.adp'));
  await writeFile(join(folder, 'knowledge/outline.adp'), renamed);
  await writeFile(join(folder, 'knowledge/.adp'), KNOWLEDGE.replace('file: sketch.adp', 'file: outline.adp'));
  await workspace.opened.changed(project.info.id, ['knowledge/sketch.adp']);
  await workspace.opened.changed(project.info.id, ['knowledge/outline.adp', 'knowledge/.adp']);
  const outline = await item('knowledge/outline.adp');
  assert.equal(outline.id, sketch.id);
  await until('The page holds the drawing as its file is now', () => project.content.text(outline) === renamed);
  /* and what its tool writes next is written on the file as it is */
  await project.content.settled(outline);
  const drawing = await doc(outline);
  drawing.objects.push(stroke('a000000005', 5, 100));
  await project.content.write(outline, structuredClone(drawing));
  assert.ok((await onDisk('knowledge/outline.adp')).endsWith(lineOf('a000000005', 5, 100) + '\n'));
  assert.ok((await onDisk('knowledge/outline.adp')).startsWith('id: sket0000\nname: "Outline"\n'));
});

test('Move takes the file of a drawing to another level with its entry, and Delete takes both; Undo puts each back', async () => {
  const { git, project, item, onDisk, there, lines, staged, level } = await shop();
  await project.solution.move(await item('knowledge/sketch.adp'), await item('side'));
  assert.equal(await onDisk('side/sketch.adp'), SKETCH);
  assert.deepEqual(lines('knowledge/.adp'), [
    '-  - { id: sket0000, file: sketch.adp }',
    '-canvas:',
    '-  - { place: sket0000, x: 10, y: 20 }',
    '-  - { from: sket0000, to: plan0000 }',
    '+  - { id: loos0000, file: loose.adp }',
  ]);
  assert.deepEqual(lines('side/.adp'), ['+children:', '+  - { id: sket0000, file: sketch.adp }']);
  assert.deepEqual(staged(), ['M  knowledge/.adp', 'M  side/.adp', 'R  knowledge/sketch.adp -> side/sketch.adp']);
  assert.deepEqual(await level('side'), ['Sketch | sket0000 | ']);
  await project.history.undo();
  assert.equal(git('status', '--porcelain'), '');

  const removed = await project.solution.remove(await item('knowledge/plan.adp'));
  assert.equal(removed.message, 'Deleted Plan');
  assert.equal(await there('knowledge/plan.adp'), false);
  assert.deepEqual(lines('knowledge/.adp'), [
    '-  - { id: plan0000, file: plan.adp }',
    '+  - { id: loos0000, file: loose.adp }',
    '-  - { from: sket0000, to: plan0000 }',
  ]);
  assert.deepEqual(staged(), ['D  knowledge/plan.adp', 'M  knowledge/.adp']);
  await project.history.undo();
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(await onDisk('knowledge/plan.adp'), FILES['knowledge/plan.adp']);
});

test('a file that cannot be read as a drawing is an error in the words of the form: the document is disabled, no command and no tool changes it, no drawing is made from a part of it, and the error is gone when it is repaired as text', async () => {
  const { folder, project, item, doc, typed, errors, level } = await shop();
  const PATH = 'knowledge/sketch.adp';
  const sketch = await item(PATH);
  const side = await item('side');
  const whole = await doc(sketch);
  const first = lineOf('a000000001', 1, 20);
  const with1 = (line: string): string => SKETCH.replace(first, line);
  for (const [what, text, says] of [
    ['empty', '', `${PATH} cannot be read. It is empty.`],
    ['not YAML', SKETCH + '  - { id: [\n', `${PATH} cannot be read. It is not YAML`],
    [
      'an unknown key at the top',
      SKETCH + 'zoom: 2\n',
      `${PATH} cannot be read. The file has the key "zoom", which its form does not know.`,
    ],
    [
      'an unknown key of an object',
      with1(first.replace(' }', ', zoom: 2 }')),
      `${PATH} cannot be read. Line 5 has the key "zoom", which its form does not know.`,
    ],
    [
      'an object without an id',
      with1(first.replace('id: a000000001, ', '')),
      `${PATH} cannot be read. Line 5, id is empty`,
    ],
    [
      'a type that is none of the four',
      with1(first.replace('type: stroke', 'type: picture')),
      `${PATH} cannot be read. Line 5, type is "picture", and is one of stroke, shape, line, text.`,
    ],
    [
      'a key of another type',
      with1(first.replace(' }', ', primitive: basic/star }')),
      `${PATH} cannot be read. Line 5 has the key "primitive", which a stroke does not have.`,
    ],
    [
      'a pen that is none',
      with1(first.replace('points', 'pen: crayon, points')),
      `${PATH} cannot be read. Line 5, pen is "crayon", and is one of pen, pencil, brush, marker, highlighter.`,
    ],
    [
      'a stream with an odd count',
      with1(first.replace('[0, 0, 30, 0]', '[0, 0, 30]')),
      `${PATH} cannot be read. Line 5, points holds 3 numbers, and is an even count of at least two.`,
    ],
    [
      'two different lines with one id',
      SKETCH + lineOf('a000000001', 1, 25) + '\n',
      `${PATH} cannot be read. The object "a000000001" is there twice, on lines 5 and 7; take one of them out.`,
    ],
    [
      'the markers of a conflict',
      SKETCH.replace('objects:\n', 'objects:\n<<<<<<< HEAD\n=======\n>>>>>>> theirs\n'),
      `${PATH} holds a conflict that is not resolved.`,
    ],
    [
      'another id than its entry',
      SKETCH.replace('id: sket0000', 'id: othr0000'),
      `knowledge/.adp enters ${PATH} with the id sket0000, and ${PATH} gives it othr0000.`,
    ],
    ['gone', null, `"sketch.adp" is entered in knowledge/.adp and its file, ${PATH}, is not there.`],
  ] as const) {
    await typed(PATH, text);
    await until(`The error of a file that is ${what}`, () => errors().length === 1);
    const [error] = errors();
    assert.ok(
      text === null ? present(error, 'error').message === says : present(error, 'error').message.startsWith(says),
      `${what}: ${present(error, 'error').message}`,
    );
    assert.equal(present(error, 'error').disables, true, what);
    assert.equal(present(error, 'error').action?.label, 'Open as Text', what);
    assert.ok(present(error, 'error').paths.includes(text === null ? 'knowledge/.adp' : PATH), what);
    if (text !== null) {
      /* what is wrong stays visible, and no command writes the file or its level */
      const shown = project.solution.byId('sket0000');
      assert.ok(shown, `${what}: the document is no longer an element`);
      const before = await moments(folder);
      for (const asked of [
        project.solution.rename(shown, 'Other'),
        project.solution.setIcon(shown, 'star'),
        project.solution.move(shown, side),
        project.solution.remove(shown),
      ]) {
        assert.equal((await refused(asked)).code, 'disabled', what);
      }
      /* its tool is handed no drawing, so none is made from a part of the file, and what it writes is refused */
      if (what !== 'another id than its entry') {
        await until(`No drawing of a file that is ${what}`, () => project.content.doc(shown) === null);
      }
      const tool = await project.content.write(shown, structuredClone(whole)).then(
        () => 'written',
        (error: unknown) => (error instanceof Refused ? error.code : String(error)),
      );
      assert.ok(['disabled', 'unreadable-document'].includes(tool), `${what}: ${tool}`);
      assert.deepEqual(await moments(folder), before, what);
    }
    /* repaired, the error is gone and the drawing is what its file says */
    await typed(PATH, SKETCH);
    await until(`The error of a file that is ${what} to be gone`, () => errors().length === 0);
    assert.equal((await level('knowledge'))[0], 'Sketch | sket0000 | ', what);
    await until(`The drawing again, after a file that was ${what}`, () => project.content.doc(sketch) != null);
    assert.deepEqual(project.content.doc(sketch), whole, what);
  }

  /* it is repaired as text in the page, where it shows as its text: the text editor writes the file that the
     document's own tool is refused, also where it holds the markers of a conflict */
  for (const broken of [
    SKETCH + 'zoom: 2\n',
    SKETCH.replace('objects:\n', 'objects:\n<<<<<<< HEAD\n=======\n>>>>>>> theirs\n'),
  ]) {
    await typed(PATH, broken);
    await until('The error of a file that is repaired as text', () => errors().length === 1);
    const again = await project.content.again(sketch);
    assert.equal(again.text, broken);
    await project.content.save(sketch, SKETCH, again.version);
    await until('The error to be gone once the text is saved', () => errors().length === 0);
    assert.equal(await readFile(join(folder, PATH), 'utf8'), SKETCH);
    await until('The drawing of the repaired file', () => project.content.doc(sketch) != null);
  }

  /* a drawing nobody entered that cannot be read is an error of its file, and a file beside the elements */
  await typed('knowledge/loose.adp', drawing0('loos0000', 'Loose ends') + 'zoom: 2\n');
  await until('The error of a drawing nobody entered', () => errors().length === 1);
  assert.ok(
    present(errors()[0], 'errors()[0]').message.startsWith('knowledge/loose.adp cannot be read. '),
    present(errors()[0], 'errors()[0]').message,
  );
  assert.equal((await level('knowledge')).length, 2);
});

test('a drawing that holds a text is drawn; one that holds a shape of a primitive its tool has not is a row of the Problems that names the object: it is disabled, shows as its text, and is a drawing again once the object is taken out', async () => {
  const { folder, project, item, doc, typed, errors } = await shop();
  const PATH = 'knowledge/sketch.adp';
  const sketch = await item(PATH);
  const whole = await doc(sketch);
  const TEXT = '  - { id: k3x9p2aq7m, type: text, order: 3, x: 80, y: 60, text: "every 15 minutes" }';
  await typed(PATH, SKETCH + TEXT + '\n');
  await until('The drawing with a text', () => project.content.doc<ScribblesDocument>(sketch)?.objects.length === 3);
  assert.equal(errors().length, 0);
  assert.deepEqual(
    present(project.content.doc<ScribblesDocument>(sketch), 'project.content.doc<ScribblesDocument>(sketch)')
      .objects[2],
    {
      id: 'k3x9p2aq7m',
      type: 'text',
      order: 3,
      x: 80,
      y: 60,
      text: 'every 15 minutes',
    },
  );
  await typed(PATH, SKETCH);
  await until('The drawing again', () => project.content.doc<ScribblesDocument>(sketch)?.objects.length === 2);
  assert.deepEqual(project.content.doc(sketch), whole);

  /* a shape of a primitive the tool has is drawn; one of a primitive it has not is such a row, which names it */
  const shaped = (primitive: string): string =>
    `${SKETCH}  - { id: k3x9p2aq7m, type: shape, order: 3, x: 80, y: 60, width: 160, height: 80, primitive: ${primitive} }\n`;
  await typed(PATH, shaped('basic/rounded-rectangle'));
  await until('The drawing with a shape', () => project.content.doc<ScribblesDocument>(sketch)?.objects.length === 3);
  assert.equal(errors().length, 0);
  assert.deepEqual(
    present(project.content.doc<ScribblesDocument>(sketch), 'project.content.doc<ScribblesDocument>(sketch)')
      .objects[2],
    {
      id: 'k3x9p2aq7m',
      type: 'shape',
      order: 3,
      x: 80,
      y: 60,
      width: 160,
      height: 80,
      primitive: 'basic/rounded-rectangle',
    },
  );
  await typed(PATH, shaped('basic/blob'));
  await until('The error of a shape of a primitive nobody has', () => errors().length === 1);
  assert.equal(
    present(errors()[0], 'errors()[0]').message,
    `${PATH} cannot be read by its tool. It is not what its tool reads: the object "k3x9p2aq7m" is a shape of the primitive "basic/blob", which Scribbles does not have.`,
  );
  const [error] = errors();
  assert.deepEqual(
    [present(error, 'error').disables, present(error, 'error').action],
    [true, { label: 'Open as Text', path: PATH }],
  );
  /* its tool does not write over it: the shape would be kept, and nobody saw it */
  const before = await moments(folder);
  assert.equal((await refused(project.content.write(sketch, structuredClone(whole)))).code, 'disabled');
  assert.deepEqual(await moments(folder), before);
  await typed(PATH, SKETCH);
  await until('The error to be gone', () => errors().length === 0);
  await until('The drawing once more', () => project.content.doc<ScribblesDocument>(sketch)?.objects.length === 2);
  assert.deepEqual(project.content.doc(sketch), whole);
});

test('a project that holds a drawing and whose .gitattributes lacks the line of a document that is a file of its own is warned of it', async () => {
  const OLD = '.adp text eol=lf merge=union\n';
  const says = `.gitattributes of the project does not hold the line "${LINE}": two people who add to one document that is a file of its own will get a conflict.`;
  const { typed, warnings } = await shop({ ...FILES, '.gitattributes': OLD });
  await until('The warning of the line', () => warnings().length === 1);
  assert.deepEqual(
    warnings().map(warning => [warning.message, warning.paths]),
    [[says, ['.gitattributes']]],
  );
  /* with the line it is gone */
  await typed('.gitattributes', LINE + '\n');
  await until('The warning to be gone', () => warnings().length === 0);
});

test('a stroke that is drawn right after an Undo is drawn on what the Undo left: the document is settled before it is changed, and the write is not refused', async () => {
  const { project, item, onDisk } = await shop();
  const PATH = 'knowledge/sketch.adp';
  const sketch = await item(PATH);
  await until('The drawing', () => project.content.doc(sketch) != null);
  const held = (): ScribblesDocument =>
    structuredClone(project.content.doc<ScribblesDocument>(sketch)) as ScribblesDocument;
  const holds = async (id: string): Promise<boolean> => (await onDisk(PATH)).includes(`id: ${id},`);
  for (let round = 0; round < 10; round++) {
    const [one, two] = [`b${String(round).padStart(9, '0')}`, `c${String(round).padStart(9, '0')}`];
    await project.content.settled(sketch);
    await project.content.write(sketch, { objects: [...held().objects, stroke(one, 100 + round, 60)] });
    assert.ok(await holds(one), `The stroke ${one} is not in the file.`);
    /* The Undo is answered once the file is as it was, which is before this page read the file again. What changes the
       document next waits until it did (edit in src/core/client/portal/ide/tools/tool-parts.ts), and starts from the drawing without the
       stroke: started from the one that is held at the answer, it would be written on a version of the file that is
       no longer there, and be refused. */
    await project.history.undo();
    await project.content.settled(sketch);
    const left = held();
    assert.ok(
      !left.objects.some(object => object.id === one),
      `The drawing that is held once it is settled after the Undo still has the stroke ${one}.`,
    );
    await project.content.write(sketch, { objects: [...left.objects, stroke(two, 100 + round, 80)] });
    assert.ok(await holds(two), `The stroke ${two} is not in the file.`);
    assert.ok(!(await holds(one)), `The stroke ${one} is in the file after its Undo.`);
  }
  /* a document nobody is reading is settled at once, and so is one that was never asked for */
  await project.content.settled(sketch);
  await project.content.settled();
});

test('a stroke that a pen draws is one command, "Draw stroke", and a look that is changed one, "Change stroke": each is one line of the file, Undo and Redo take it back and bring it again under the id it had, a second window draws on what the first drew, a line a terminal adds is drawn over, and a program that is started again has all of it (FR-036, FR-038, FR-039)', async () => {
  const { folder, git, project, item, onDisk, lines, typed, second } = await shop();
  const PATH = 'knowledge/sketch.adp';
  const sketch = await item(PATH);
  await until('The drawing', () => project.content.doc(sketch) != null);
  /* what a window holds of the drawing, which no operation changes */
  const held = (of = project, at = sketch): ScribblesDocument =>
    of.content.doc<ScribblesDocument>(at) as ScribblesDocument;
  /* the ids of what a window holds of it: none while it is not there yet */
  const ids = (of = project, at = sketch): string[] =>
    of.content.doc<ScribblesDocument>(at)?.objects.map(object => object.id) ?? [];
  /* as the tool writes: the drawing an operation gives, as one command with the name the history calls it */
  const drawn = async (
    by: (doc: ScribblesDocument) => ScribblesDocument,
    label: string,
    of = project,
    at = sketch,
  ): Promise<void> => {
    await of.content.settled(at);
    const doc = held(of, at);
    const next = by(doc);
    assert.notEqual(next, doc, `${label} changed nothing.`);
    await of.content.writeSeveral([{ item: at, doc: next }], label);
  };
  /* a stroke of a marker: one line after the lines that are there, over the strokes that are there */
  await drawn(doc => addStroke(doc, { points: [5, 60, 25, 64, 45, 60], pen: 'marker', colour: 'blue' }), 'Draw stroke');
  const [, , first] = leading(held().objects as ScribblesStroke[], 3);
  assert.match(first.id, /^[0-9a-z]{25}$/);
  assert.deepEqual([first.order, first.pen, first.colour], [3, 'marker', 'blue']);
  const line = `  - { id: ${first.id}, type: stroke, order: 3, x: 5, y: 60, width: 40, height: 4, pen: marker, colour: blue, points: [0, 0, 20, 4, 40, 0] }`;
  assert.deepEqual(lines(PATH), ['+' + line]);
  assert.equal(project.history.undoLabel, 'Draw stroke');
  /* Undo takes the line out, and Redo brings the stroke back as it was, under its id */
  await project.history.undo();
  assert.equal(await onDisk(PATH), SKETCH);
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(project.history.redoLabel, 'Draw stroke');
  await until('The drawing without the stroke', () => ids().length === 2);
  await project.history.redo();
  assert.deepEqual(lines(PATH), ['+' + line]);
  await until('The stroke again', () => ids()[2] === first.id);
  /* another look is that line written anew, which git says is the one added line still, and a command of its own */
  await drawn(doc => setLook(doc, [first.id], { dash: 'dashed', size: 8 }), 'Change stroke');
  const looked = line.replace('pen: marker, ', 'pen: marker, dash: dashed, size: 8, ');
  assert.deepEqual(lines(PATH), ['+' + looked]);
  assert.equal(project.history.undoLabel, 'Change stroke');
  await project.history.undo();
  assert.deepEqual(lines(PATH), ['+' + line]);
  assert.equal(project.history.undoLabel, 'Draw stroke');
  await project.history.redo();
  await until('The look again', () => (held().objects[2] as ScribblesStroke).size === 8);
  /* a second window sees the stroke, and what it draws lies over it; a highlighter of the first lies under all */
  const other = await second();
  const theirs = await other.item(PATH);
  await until('The stroke in the second window', () => ids(other.project, theirs)[2] === first.id);
  await drawn(doc => addStroke(doc, { points: [5, 80, 45, 80] }), 'Draw stroke', other.project, theirs);
  await until('The stroke of the second window', () => ids().length === 4);
  await drawn(doc => addStroke(doc, { points: [5, 90, 45, 90], pen: 'highlighter' }), 'Draw stroke');
  await until('The stroke of the first window in the second', () => ids(other.project, theirs).length === 5);
  assert.deepEqual(
    held(other.project, theirs).objects.map(object => object.order),
    [1, 2, 3, 4, 0],
  );
  /* a line that somebody adds in a terminal is in the drawing, and the next stroke is drawn over it */
  await typed(PATH, (await onDisk(PATH)) + lineOf('z000000009', 40, 120) + '\n');
  await until('The stroke that was added in a terminal', () => ids().includes('z000000009'));
  await drawn(doc => addStroke(doc, { points: [5, 130, 45, 130], pen: 'pencil' }), 'Draw stroke');
  assert.equal(nth(held().objects, 6).order, 41);
  assert.equal(git('status', '--porcelain'), ' M knowledge/sketch.adp\n');
  /* nothing waits to be saved: a program that is started on the folder has every stroke, and the files of the folder
     are the ones there were */
  const again = await on(folder, git);
  assert.deepEqual(await again.doc(await again.item(PATH)), held());
  assert.equal((await again.doc(await again.item(PATH))).objects.length, 7);
});

test('a drawing of five thousand objects in a real folder: one added stroke is in its file well within a second of the write of its tool, fifty times, and the fifty steps of history keep what is said here (SC-005, FR-038; research R6)', async t => {
  const PATH = 'knowledge/large.adp';
  const LARGE = writeScribbles(IDENTITY, { objects: largeDrawing() });
  const { project, item, doc, onDisk, git, workspace } = await shop({ ...FILES, [PATH]: LARGE });
  let started = performance.now();
  const large = await item(PATH);
  const drawing = await doc(large);
  const read = performance.now() - started;
  assert.equal(drawing.objects.length, OBJECTS);
  /* a stroke is drawn fifty times: each is the whole document handed to the storage, written by the program as one
     command, and held by the page as what the file holds now */
  const STEPS = 50;
  const took: number[] = [];
  let objects = drawing.objects;
  for (let at = 1; at <= STEPS; at++) {
    objects = [...objects, stroke('n' + String(at).padStart(9, '0'), OBJECTS + at, at * 10)];
    started = performance.now();
    await project.content.write(large, { objects });
    took.push(performance.now() - started);
    objects = present(project.content.doc<ScribblesDocument>(large), 'project.content.doc<ScribblesDocument>(large)')
      .objects as ScribblesStroke[];
  }
  const text = await onDisk(PATH);
  assert.ok(text.startsWith(LARGE) && text.endsWith(lineOf('n000000050', OBJECTS + STEPS, 500) + '\n'));
  assert.equal(text.split('\n').length, LARGE.split('\n').length + STEPS);
  assert.equal(git('status', '--porcelain'), ` M ${PATH}\n`);
  /* what the fifty commands keep to be taken back: the bytes each wrote, in memory, and the file as it was before
     each, in the folder of its journal */
  const opened = await present(
    insideOf<{ open: Map<string, Promise<Opened>> }>(workspace.opened).open.get(project.info.id),
    '(workspace.opened as { open: Map<string, Promi...',
  );
  const kept = [
    ...insideOf<{ byAccount: Map<string, Array<{ done: Done }>> }>(opened.commands).byAccount.values(),
  ].flat();
  assert.equal(kept.length, STEPS);
  let [memory, disk] = [0, 0];
  for (const { done } of kept) {
    for (const step of done.steps) {
      memory += step.do === 'write' ? step.bytes.byteLength : 0;
    }
    for (const name of await readdir(done.journal)) {
      disk += (await stat(join(done.journal, name))).size;
    }
  }
  const sorted = [...took].sort((a, b) => a - b);
  const [median, slowest] = [
    present(sorted[STEPS / 2], 'sorted[STEPS / 2]'),
    present(sorted[STEPS - 1], 'sorted[STEPS - 1]'),
  ];
  const mb = (bytes: number): string => (bytes / 1024 / 1024).toFixed(0);
  t.diagnostic(
    `a drawing of ${Math.round(LARGE.length / 1024)} kB in a real folder: read in ${read.toFixed(0)} ms; one added stroke written in ${median.toFixed(0)} ms (the slowest of ${STEPS}: ${slowest.toFixed(0)} ms, the first: ${present(took[0], 'took[0]').toFixed(0)} ms); ${STEPS} steps of history keep ${mb(memory)} MB in memory and ${mb(disk)} MB in their journals`,
  );
  /* the second of FR-038 is from the pointer being let go until the file holds the stroke; the limits leave room for
     a machine that is slower than the one this was measured on */
  assert.ok(median < 500, `One added stroke took ${median.toFixed(0)} ms.`);
  assert.ok(slowest < 1000, `The slowest added stroke took ${slowest.toFixed(0)} ms.`);
  /* a step keeps the file as it wrote it, and its journal the file as it was before: the document once each, and
     no more than that */
  const most = STEPS * Buffer.byteLength(text);
  assert.ok(memory <= most, `The history keeps ${mb(memory)} MB in memory.`);
  assert.ok(disk <= most + STEPS * 4096, `The journals of the history keep ${mb(disk)} MB.`);
  /* Undo takes the last stroke back, and the file is the one before it */
  await project.history.undo();
  assert.equal((await onDisk(PATH)).split('\n').length, LARGE.split('\n').length + STEPS - 1);
});

test('a write for a collaboration is written as any other and is no command of the history: Undo still takes back what the person did before, in another document (spec 102, FR-018, FR-020; research R8)', async () => {
  const { project, item, onDisk } = await shop();
  const [sketch, plan] = [await item('knowledge/sketch.adp'), await item('knowledge/plan.adp')];
  await until('The drawings', () => project.content.doc(sketch) != null && project.content.doc(plan) != null);
  const held = (at: Item): ScribblesDocument => project.content.doc<ScribblesDocument>(at) as ScribblesDocument;
  /* the person draws in the plan, then a collaboration writes the sketch */
  await project.content.write(plan, { objects: [...held(plan).objects, stroke('b000000001', 3, 60)] });
  assert.equal(project.history.undoLabel, 'Edit plan.adp');
  await project.content.write(
    sketch,
    { objects: [...held(sketch).objects, stroke('c000000001', 3, 70)] },
    undefined,
    true,
  );
  assert.match(await onDisk('knowledge/sketch.adp'), /c000000001/);
  assert.equal(project.history.undoLabel, 'Edit plan.adp');
  await project.history.undo();
  assert.doesNotMatch(await onDisk('knowledge/plan.adp'), /b000000001/);
  assert.match(await onDisk('knowledge/sketch.adp'), /c000000001/);
});
