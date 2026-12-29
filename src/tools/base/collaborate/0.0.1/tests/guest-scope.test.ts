/* The backend of the shared view where a hierarchy is shared (spec 102, Collaborate on an area; spec 109, T033): the
   items the host sends are a project in a worker that started on nothing, with the items above the shared ones; a
   document is there once the host sent it, and a write of it goes to the host; the canvas of a level is the host's,
   and a card the guest moves, an arrow and a note go to the host as the canvas after them; items that are renamed,
   added and taken away show; every other command is refused. */
import '../../../../../../test/support/with-test-tools';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Storage, type Item } from '../../../../../core/storage';
import { ScopeGuestBackend } from '../../../../../core/service/backends/guest/scope';
import { ONLY_DRAWN } from '../../../../../core/service/backends/guest';
import type { CanvasDocument } from '../../../../ide/ide-collaboration/0.0.1/public';
import { sharedFormOf } from '../service/forms';
import type { SharedItem } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import type { TestNote, TestNoteDocument } from '../../../../../../test/support/tools/test-note/0.0.1/document';
import { guestServer } from '../../../../../../test/support/for-tools';
import { soon } from '../../../../../../test/support/for-tools';
import { leading, present } from '../../../../../core/platform/present';

const [ROOT, AREA, SKETCH, NOTES, PAGE, LATER] = leading(
  ['root', 'area', 'sket', 'note', 'page', 'late'].map(name => name + '0'.repeat(21)),
  6,
);
const ITEMS: SharedItem[] = [
  { id: ROOT, parent: '', name: 'Atlas Platform', kind: 'structure-solution', open: false },
  { id: AREA, parent: ROOT, name: 'Ingestion', kind: 'structure-area', icon: 'inbox', open: true },
  { id: SKETCH, parent: AREA, name: 'Sketch', kind: 'test-note', open: true },
  { id: NOTES, parent: AREA, name: 'Field notes', kind: 'test-note', open: true },
  { id: PAGE, parent: AREA, name: 'Outage map', kind: 'test-folder-note', open: false },
];
const shape = (id: string, x = 0): TestNote => ({ id, text: `at ${x}` });
const identityOf = (id: string, name: string, kind: string) => ({ header: [], id, name, kind });
const [scribbles, text, area] = [
  present(sharedFormOf('test-note'), "sharedFormOf('test-note')"),
  present(sharedFormOf('test-note'), "sharedFormOf('test-note')"),
  present(sharedFormOf('structure-area'), "sharedFormOf('structure-area')"),
];
const CANVAS: CanvasDocument = {
  places: [
    { item: SKETCH, x: 40, y: 60 },
    { item: NOTES, x: 300, y: 60 },
  ],
  flows: [[SKETCH, NOTES]],
  notes: [],
};

const workers: Array<Awaited<ReturnType<typeof guestServer>>> = [];
after(async () => {
  for (const worker of workers) {
    await worker.close();
  }
});
async function until(holds: () => boolean, what: string): Promise<void> {
  for (let tries = 0; tries < 600 && !holds(); tries++) {
    await soon();
  }
  assert.ok(holds(), what);
}

async function opened() {
  const changes: Array<{ doc: string; label: string; after: unknown }> = [];
  const undos: Array<[boolean, string]> = [];
  const worker = await guestServer();
  workers.push(worker);
  const backend = new ScopeGuestBackend(
    ITEMS,
    {
      changed: (after, label, doc) => void changes.push({ doc, label, after }),
      undo: (redo, doc) => void undos.push([redo, doc]),
    },
    worker.server,
  );
  const storage = new Storage(backend);
  await Promise.all([storage.catalogue.load(), storage.identity.load(), storage.projects.load()]);
  const project = await storage.open(backend.projectId);
  const found = async (id: string): Promise<Item> => {
    const [item] = await project.solution.reveal([id]);
    assert.ok(item, `${id} is no item of the project`);
    return item;
  };
  return { backend, storage, project, found, changes, undos };
}

test('the items the host shares are a project with the items above them, and only the shared ones open', async () => {
  const { backend, project, found } = await opened();
  const areaItem = await found(AREA);
  await project.solution.expand(areaItem, {});
  assert.equal(project.solution.root.name, 'Atlas Platform');
  assert.deepEqual([areaItem.name, areaItem.kind, areaItem.icon], ['Ingestion', 'structure-area', 'inbox']);
  assert.deepEqual(
    (areaItem.children ?? []).map(item => [item.id, item.name, item.kind]),
    [
      [SKETCH, 'Sketch', 'test-note'],
      [NOTES, 'Field notes', 'test-note'],
      [PAGE, 'Outage map', 'test-folder-note'],
    ],
  );
  assert.deepEqual(
    [ROOT, AREA, SKETCH, NOTES, PAGE].map(id => backend.opens(id)),
    [false, true, true, true, false],
  );
});

test('a document is there once the host sent it, what the host sends later shows, and a write of it goes to the host', async () => {
  const { backend, project, found, changes, undos } = await opened();
  const [sketch, notes] = [await found(SKETCH), await found(NOTES)];
  backend.shown({ objects: [shape('aaaaaaaaaa')] }, identityOf(SKETCH, 'Sketch', scribbles.fileKind), scribbles);
  backend.shown(
    text.sharedOf({ objects: [{ id: 'f', text: 'First line.' }] }),
    identityOf(NOTES, 'Field notes', text.fileKind),
    text,
  );
  const ids = (): string[] =>
    ((project.content.doc(sketch) as TestNoteDocument | null)?.objects ?? []).map(object => object.id);
  await until(() => ids().length === 1, 'the drawing did not arrive');
  await until(
    () => JSON.stringify(project.content.doc(notes) ?? '').includes('First line.'),
    'the text did not arrive',
  );
  backend.shown(
    { objects: [shape('aaaaaaaaaa'), shape('bbbbbbbbbb', 60)] },
    identityOf(SKETCH, 'Sketch', scribbles.fileKind),
    scribbles,
  );
  await until(() => ids().length === 2, 'what the host drew does not show');
  await project.content.write(sketch, { objects: [shape('bbbbbbbbbb', 60)] });
  assert.deepEqual(ids(), ['bbbbbbbbbb']);
  assert.deepEqual(
    changes.map(change => [change.doc, change.label]),
    [[SKETCH, 'Change']],
  );
  /* Undo is the host's, of the document this guest changed last while the one that shows showed: the drawing, while
     the area, which opens, shows; once that has no step left, of the area itself */
  backend.told(SKETCH, { undo: 'Delete shape', redo: '' });
  backend.told(AREA, { undo: 'Move', redo: '' });
  await until(() => project.history.undoLabel === 'Delete shape', 'the label of Undo is not the host’s');
  await project.history.undo();
  assert.deepEqual(undos, [[false, SKETCH]]);
  backend.told(SKETCH, { undo: '', redo: 'Delete shape' });
  await until(
    () => project.history.undoLabel === 'Move',
    'the label of Undo is not the area’s once the drawing has none',
  );
  await project.history.undo();
  assert.deepEqual(undos, [
    [false, SKETCH],
    [false, AREA],
  ]);
});

test('the canvas of a level is the host’s; a card the guest moves, an arrow and a note go to the host as the canvas after them', async () => {
  const { backend, project, found, changes } = await opened();
  const level = await found(AREA);
  await project.solution.expand(level, {});
  backend.shown(area.sharedOf(CANVAS), identityOf(AREA, 'Ingestion', area.fileKind), area);
  await until(() => level.shared?.get(NOTES)?.x === 300, 'the places of the host do not show');
  assert.deepEqual(level.shared?.get(SKETCH), { x: 40, y: 60 });
  await project.levels.setLayout(level, new Map([[SKETCH, { x: 119.6, y: 200.4 }]]));
  /* the card is where the host will have it, on whole numbers, at the guest as well */
  await until(() => level.own?.get(SKETCH)?.x === 120, 'the card is not on whole numbers at the guest');
  assert.deepEqual(level.own?.get(SKETCH), { x: 120, y: 200 });
  const last = (): CanvasDocument => present(changes.at(-1), 'changes.at(-1)').after as CanvasDocument;
  assert.deepEqual(
    [present(changes.at(-1), 'changes.at(-1)').doc, present(changes.at(-1), 'changes.at(-1)').label],
    [AREA, 'Move'],
  );
  assert.deepEqual(last().places, [
    { item: SKETCH, x: 120, y: 200 },
    { item: NOTES, x: 300, y: 60 },
  ]);
  assert.deepEqual(last().flows, [[SKETCH, NOTES]]);
  /* the host carried it out: the card is where the host has it, for everybody */
  backend.shown(area.sharedOf(last()), identityOf(AREA, 'Ingestion', area.fileKind), area);
  await until(() => level.shared?.get(SKETCH)?.x === 120 && !level.own?.size, 'the card is not where the host put it');
  const added = await project.levels.addNote(level, { x: 10, y: 10, width: 160, height: 90 }, 'yellow', 'Check this');
  assert.equal(present(changes.at(-1), 'changes.at(-1)').label, 'Add a note');
  assert.deepEqual(
    last().notes.map(note => [note.id, note.text, note.colour]),
    [[added.note.id, 'Check this', 'yellow']],
  );
  await project.levels.setFlow(level, [SKETCH, NOTES], null);
  assert.deepEqual(last().flows, []);
});

test('a document of a kind that holds items too, as a project that wraps its folder, is its file and never a canvas', async () => {
  const { backend, project, found } = await opened();
  backend.items([...ITEMS, { id: LATER, parent: SKETCH, name: 'Later', kind: 'test-note', open: true }]);
  const sketch = await found(SKETCH);
  const ids = (): string[] =>
    ((project.content.doc(sketch) as TestNoteDocument | null)?.objects ?? []).map(object => object.id);
  backend.shown({ objects: [shape('aaaaaaaaaa')] }, identityOf(SKETCH, 'Sketch', scribbles.fileKind), scribbles);
  await until(() => ids().join() === 'aaaaaaaaaa', 'the document of the item that holds an item did not arrive');
});

test('items the host renames, adds and takes away show, with what they hold', async () => {
  const { backend, project, found } = await opened();
  const level = await found(AREA);
  await project.solution.expand(level, {});
  backend.shown({ objects: [shape('aaaaaaaaaa')] }, identityOf(SKETCH, 'Sketch', scribbles.fileKind), scribbles);
  const sketch = await found(SKETCH);
  const ids = (): string[] =>
    ((project.content.doc(sketch) as TestNoteDocument | null)?.objects ?? []).map(object => object.id);
  await until(() => ids().length === 1, 'the drawing did not arrive');
  backend.items([
    ...ITEMS.filter(item => item.id !== NOTES).map(item => (item.id === SKETCH ? { ...item, name: 'Overview' } : item)),
    { id: LATER, parent: AREA, name: 'Later', kind: 'test-note', open: true },
  ]);
  const names = (): string[] => (level.children ?? []).map(item => item.name);
  await until(() => names().join() === 'Overview,Outage map,Later', `the items show as ${names().join()}`);
  /* the drawing that was renamed is the drawing it was */
  await until(() => ids().join() === 'aaaaaaaaaa', 'the renamed drawing lost what it held');
  /* what the host draws later comes with the name the drawing was first sent with, and does not take the new one back */
  backend.shown(
    { objects: [shape('aaaaaaaaaa'), shape('bbbbbbbbbb', 60)] },
    identityOf(SKETCH, 'Sketch', scribbles.fileKind),
    scribbles,
  );
  await until(() => ids().length === 2, 'what the host drew after the rename does not show');
  for (let tries = 0; tries < 20; tries++) {
    await soon();
  }
  assert.equal(names().join(), 'Overview,Outage map,Later');
});

test('every other command is refused', async () => {
  const { project, found } = await opened();
  const level = await found(AREA);
  await project.solution.expand(level, {});
  for (const refused of [
    () => project.solution.add(level, 'note'),
    () => project.solution.rename(level, 'Other'),
    () => project.git.commit('Commit', [], false),
  ]) {
    await assert.rejects(refused, (error: Error) => error.message === ONLY_DRAWN);
  }
});
