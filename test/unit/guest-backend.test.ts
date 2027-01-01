/* The backend of the shared view (spec 102, T016; spec 109, T033): a project of the host's welcome in a worker that
   started on nothing, drawn by the stores as any project; a write of the drawing written there and handed on as a
   change with its label; what the host sends written there too; Undo and its labels the host's; every other command
   refused; nothing of the drawing kept once the guest left (FR-010 to FR-013, FR-019, FR-045). */
import { present } from '../../src/core/platform/present';
import '../support/with-test-tools';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { Storage, type Item } from '../../src/core/storage';
import { GuestBackend, ONLY_DRAWN, ONLY_LOOKED_AT, type Welcomed } from '../../src/core/service/backends/guest';
import { form as noteForm } from '../support/tools/test-note/0.0.1/service/collaborate/collaborate';
import type { TestNote, TestNoteDocument } from '../support/tools/test-note/0.0.1/document';
import { guestServer } from './example-server';
import { soon } from './support';

const shape = (id: string, x = 0): TestNote => ({ id, text: `at ${x}` });
const WELCOMED: Welcomed = {
  identity: { header: [], id: 'sket00000000000000000000a', name: 'Sketch', kind: 'adp/test-note@0.0.1' },
  drawing: { objects: [shape('aaaaaaaaaa')] },
  trail: [
    { name: 'Atlas Platform', kind: 'structure-solution' },
    { name: 'Ingestion', kind: 'structure-area', icon: 'inbox' },
    { name: 'Sketch', kind: 'test-note' },
  ],
  form: noteForm,
};
const ids = (doc: unknown): string[] => ((doc as TestNoteDocument | null)?.objects ?? []).map(object => object.id);

/* the workers of the tests, each closed when all are done */
const workers: Array<Awaited<ReturnType<typeof guestServer>>> = [];
after(async () => {
  for (const worker of workers) {
    await worker.close();
  }
});

async function until(there: () => boolean): Promise<void> {
  for (let tries = 0; !there() && tries < 400; tries++) {
    await soon();
  }
}
/* changed: what the collaboration does with a change of this guest, beside keeping what it was told */
async function opened(changed?: (backend: GuestBackend, after: unknown) => void) {
  const told = {
    changes: [] as Array<{ ids: string[]; label: string; from?: string[] }>,
    undos: [] as boolean[],
  };
  const worker = await guestServer();
  workers.push(worker);
  const backend: GuestBackend = GuestBackend.open(
    WELCOMED,
    {
      changed: (after, label, from) => {
        told.changes.push({ ids: ids(after), label, ...(from === undefined ? {} : { from: ids(from) }) });
        changed?.(backend, after);
      },
      undo: redo => void told.undos.push(redo),
    },
    worker.server,
  );
  const storage = new Storage(backend);
  await Promise.all([storage.catalogue.load(), storage.identity.load(), storage.projects.load()]);
  const project = await storage.open(backend.projectId);
  const [item] = await project.solution.reveal([backend.documentId]);
  assert.ok(item, 'the drawing is an item of the project');
  for (let tries = 0; ids(project.content.doc(item)).length < 1 && tries < 400; tries++) {
    await soon();
  }
  return { backend, project, item: item, told, worker };
}

test('the drawing is the one item the project leads to, under the path the host named, and reads as the host sent it', async () => {
  const { project, item } = await opened();
  assert.equal(item.name, 'Sketch');
  assert.equal(item.kind, 'test-note');
  const path: string[] = [];
  for (let at: Item | null = item; at; at = at.parent) {
    path.unshift(at.name);
  }
  assert.deepEqual(path, ['Atlas Platform', 'Ingestion', 'Sketch']);
  assert.deepEqual(ids(project.content.doc(item)), ['aaaaaaaaaa']);
});

test('a write of the drawing is answered at once and handed on with its label; one of several is labeled as asked', async () => {
  const { project, item, told } = await opened();
  await project.content.write(item, { objects: [shape('aaaaaaaaaa'), shape('bbbbbbbbbb', 50)] });
  assert.deepEqual(ids(project.content.doc(item)), ['aaaaaaaaaa', 'bbbbbbbbbb']);
  await project.content.writeSeveral([{ item, doc: { objects: [shape('bbbbbbbbbb', 50)] } }], 'Delete shape');
  assert.deepEqual(
    told.changes.map(({ ids, label }) => ({ ids, label })),
    [
      { ids: ['aaaaaaaaaa', 'bbbbbbbbbb'], label: 'Change' },
      { ids: ['bbbbbbbbbb'], label: 'Delete shape' },
    ],
  );
  assert.equal(project.history.undoLabel, '', 'a write of the guest is no step of a history in the page');
});

test('a write the page made before what the host sent reached it is handed on with the document it changed', async () => {
  const { backend, project, item, told } = await opened();
  await project.content.write(item, { objects: [shape('aaaaaaaaaa'), shape('bbbbbbbbbb', 50)] });
  /* what the host changed is on its way into the page while the page writes on what it shows: the guest takes the
     page's document for a change of the one it showed, not of the host's, which has the host's shape in it */
  const writing = project.content.write(item, {
    objects: [shape('aaaaaaaaaa'), shape('bbbbbbbbbb', 50), shape('dddddddddd', 9)],
  });
  backend.shown({ objects: [shape('aaaaaaaaaa'), shape('bbbbbbbbbb', 50), shape('cccccccccc', 90)] });
  await writing;
  assert.deepEqual(told.changes.at(-1), {
    ids: ['aaaaaaaaaa', 'bbbbbbbbbb', 'dddddddddd'],
    label: 'Change',
    from: ['aaaaaaaaaa', 'bbbbbbbbbb'],
  });
});

test('what the host sent before it had a change of this guest is not written over that change, not even for a moment', async () => {
  const hosts = [shape('aaaaaaaaaa'), shape('cccccccccc', 90)];
  /* as the collaboration does: once it has the change, the drawing is the host's with the change laid over it */
  const { backend, project, item, worker } = await opened((guest, after) => {
    guest.shown({ objects: [...hosts, ...(after as TestNoteDocument).objects.filter(one => one.id === 'dddddddddd')] });
  });
  /* the shapes of every text that is written into the page's project, in their order */
  const written: string[][] = [];
  const wire = worker.server.backend;
  const call = wire.call.bind(wire);
  wire.call = (method, request, options) => {
    const { text } = request as { text?: string };
    if (text) {
      written.push([...text.matchAll(/([a-d])\1{9}/g)].map(([id]) => id));
    }
    return call(method, request, options);
  };
  const writing = project.content.write(item, { objects: [shape('aaaaaaaaaa'), shape('dddddddddd', 9)] });
  await until(() => written.length > 0);
  backend.shown({ objects: hosts });
  await writing;
  const all = ['aaaaaaaaaa', 'cccccccccc', 'dddddddddd'];
  await until(() => ids(project.content.doc(item)).length === all.length);
  assert.deepEqual(written, [['aaaaaaaaaa', 'dddddddddd'], all]);
  assert.deepEqual(ids(project.content.doc(item)), all);
});

test('what the host sends is written into the world and shows; the labels of Undo are the host’s, and Undo goes there', async () => {
  const { backend, project, item, told } = await opened();
  backend.shown({ objects: [shape('aaaaaaaaaa'), shape('cccccccccc', 90)] });
  for (let tries = 0; ids(project.content.doc(item)).length < 2 && tries < 400; tries++) {
    await soon();
  }
  assert.deepEqual(ids(project.content.doc(item)), ['aaaaaaaaaa', 'cccccccccc']);
  backend.told({ undo: 'Add shape', redo: '' });
  for (let tries = 0; !project.history.undoLabel && tries < 100; tries++) {
    await soon();
  }
  assert.equal(project.history.undoLabel, 'Add shape');
  await project.history.undo();
  await project.history.redo();
  assert.deepEqual(told.undos, [false, true]);
});

test('a guest the host lets look only is shown the drawing as not written, and its writes are refused; back to edit, it draws', async () => {
  const { backend, project, item, told } = await opened();
  backend.access('look');
  for (let tries = 0; !project.content.held(item)?.notWritten && tries < 100; tries++) {
    await soon();
  }
  assert.equal(project.content.held(item)?.notWritten, ONLY_LOOKED_AT);
  assert.ok(project.content.held(item)?.version, 'a document said to be not written has a version');
  await assert.rejects(project.content.write(item, { objects: [] }));
  assert.deepEqual(told.changes, []);
  backend.access('edit');
  for (let tries = 0; project.content.held(item)?.notWritten && tries < 100; tries++) {
    await soon();
  }
  assert.equal(project.content.held(item)?.notWritten, '');
  await project.content.write(item, { objects: [] });
  assert.equal(told.changes.length, 1);
});

test('every other command is refused, and nothing changes', async () => {
  const { project, item } = await opened();
  const root = present(present(item.parent, 'item.parent').parent, 'item.parent.parent');
  for (const refused of [
    () => project.solution.add(root, 'note'),
    () => project.solution.rename(item, 'Other'),
    () => project.solution.remove(item),
    () => project.git.commit('Commit', [], false),
  ]) {
    await assert.rejects(refused, (error: Error) => error.message === ONLY_DRAWN);
  }
  assert.equal(item.name, 'Sketch');
});

test('once the guest left, nothing of the drawing is held by the worker', async () => {
  const { backend, worker } = await opened();
  const shared = `${worker.folder}/plicea/shared`;
  const files = readdirSync(shared, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile());
  assert.ok(
    files.some(file => readFileSync(`${file.parentPath}/${file.name}`, 'utf8').includes('aaaaaaaaaa')),
    'the drawing is a file of the worker while the guest is there',
  );
  backend.forget();
  for (let tries = 0; existsSync(shared) && tries < 400; tries++) {
    await soon();
  }
  assert.ok(!existsSync(shared), 'the files of the project are still there');
});
