/* The backend of the shared view (spec 102, T016): a world of one project seeded from the host's welcome, drawn by the
   stores as any project; a write of the drawing answered at once and handed on as a change with its label; what the
   host sends written into the world; Undo and its labels the host's; every other command refused; nothing of the
   drawing kept once the guest left (FR-010 to FR-013, FR-019, FR-045). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Storage, type Item } from '../../src/storage';
import { GuestBackend, ONLY_DRAWN, ONLY_LOOKED_AT, type Welcomed } from '../../src/storage/backends/guest';
import { form as scribblesForm } from '../../src/storage/tools/adp/knowledge-scribbles/collaborate/tools-collaborate';
import type { ScribblesDocument, ScribblesObject } from '../../src/storage/documents';
import { soon } from './support';

const shape = (id: string, x = 0): ScribblesObject =>
  ({ id, type: 'shape', order: 1, x, y: 0, width: 40, height: 20, primitive: 'basic/rectangle' }) as ScribblesObject;
const WELCOMED: Welcomed = {
  identity: { header: [], id: 'sket00000000000000000000a', name: 'Sketch', kind: 'adp/knowledge-scribbles@0.0.1' },
  drawing: { objects: [shape('aaaaaaaaaa')] },
  trail: [
    { name: 'Atlas Platform', kind: 'solution' },
    { name: 'Ingestion', kind: 'area', icon: 'inbox' },
    { name: 'Sketch', kind: 'scribbles' },
  ],
  form: scribblesForm,
};
const ids = (doc: unknown): string[] => ((doc as ScribblesDocument | null)?.objects ?? []).map(object => object.id);

async function opened() {
  const told = { changes: [] as { ids: string[]; label: string }[], undos: [] as boolean[] };
  const backend = new GuestBackend(WELCOMED, {
    changed: (after, label) => void told.changes.push({ ids: ids(after), label }),
    undo: redo => void told.undos.push(redo),
  });
  const storage = new Storage(backend);
  await Promise.all([storage.catalogue.load(), storage.identity.load(), storage.projects.load()]);
  const project = await storage.open(backend.projectId);
  const [item] = await project.solution.reveal([backend.documentId]);
  assert.ok(item, 'the drawing is an item of the project');
  for (let tries = 0; project.content.doc(item) == null && tries < 100; tries++) await soon();
  return { backend, project, item: item as Item, told };
}

test('the drawing is the one item the project leads to, under the path the host named, and reads as the host sent it', async () => {
  const { project, item } = await opened();
  assert.equal(item.name, 'Sketch');
  assert.equal(item.kind, 'scribbles');
  const path: string[] = [];
  for (let at: Item | null = item; at; at = at.parent) path.unshift(at.name);
  assert.deepEqual(path, ['Atlas Platform', 'Ingestion', 'Sketch']);
  assert.deepEqual(ids(project.content.doc(item)), ['aaaaaaaaaa']);
});

test('a write of the drawing is answered at once and handed on with its label; one of several is labelled as asked', async () => {
  const { project, item, told } = await opened();
  await project.content.write(item, { objects: [shape('aaaaaaaaaa'), shape('bbbbbbbbbb', 50)] });
  assert.deepEqual(ids(project.content.doc(item)), ['aaaaaaaaaa', 'bbbbbbbbbb']);
  await project.content.writeSeveral([{ item, doc: { objects: [shape('bbbbbbbbbb', 50)] } }], 'Delete shape');
  assert.deepEqual(told.changes, [
    { ids: ['aaaaaaaaaa', 'bbbbbbbbbb'], label: 'Change' },
    { ids: ['bbbbbbbbbb'], label: 'Delete shape' },
  ]);
  assert.equal(project.history.undoLabel, '', 'a write of the guest is no step of a history in the page');
});

test('what the host sends is written into the world and shows; the labels of Undo are the host’s, and Undo goes there', async () => {
  const { backend, project, item, told } = await opened();
  backend.shown({ objects: [shape('aaaaaaaaaa'), shape('cccccccccc', 90)] });
  for (let tries = 0; ids(project.content.doc(item)).length < 2 && tries < 100; tries++) await soon();
  assert.deepEqual(ids(project.content.doc(item)), ['aaaaaaaaaa', 'cccccccccc']);
  backend.told({ undo: 'Add shape', redo: '' });
  for (let tries = 0; !project.history.undoLabel && tries < 100; tries++) await soon();
  assert.equal(project.history.undoLabel, 'Add shape');
  await project.history.undo();
  await project.history.redo();
  assert.deepEqual(told.undos, [false, true]);
});

test('a guest the host lets look only is shown the drawing as not written, and its writes are refused; back to edit, it draws', async () => {
  const { backend, project, item, told } = await opened();
  backend.access('look');
  for (let tries = 0; !project.content.held(item)?.notWritten && tries < 100; tries++) await soon();
  assert.equal(project.content.held(item)?.notWritten, ONLY_LOOKED_AT);
  assert.ok(project.content.held(item)?.version, 'a document said to be not written has a version');
  await assert.rejects(project.content.write(item, { objects: [] }));
  assert.deepEqual(told.changes, []);
  backend.access('edit');
  for (let tries = 0; project.content.held(item)?.notWritten && tries < 100; tries++) await soon();
  assert.equal(project.content.held(item)?.notWritten, '');
  await project.content.write(item, { objects: [] });
  assert.equal(told.changes.length, 1);
});

test('every other command is refused, and nothing changes', async () => {
  const { project, item } = await opened();
  const root = item.parent!.parent!;
  for (const refused of [
    () => project.solution.add(root, 'note'),
    () => project.solution.rename(item, 'Other'),
    () => project.solution.remove(item),
    () => project.git.commit('Commit', [], false),
  ])
    await assert.rejects(refused, (error: Error) => error.message === ONLY_DRAWN);
  assert.equal(item.name, 'Sketch');
});

test('once the guest left, nothing of the drawing is held by the world', async () => {
  const { backend } = await opened();
  backend.forget();
  const state = (
    backend as unknown as { world: { project(id: string): { documents: Map<string, unknown> } } }
  ).world.project(backend.projectId);
  assert.equal(state.documents.size, 0);
});
