/* The hierarchy a level at a time: what the storage answers and tells of the levels a connection holds open, and what a
   page that holds some levels open shows of a change. */
import { leading, nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import {
  fromBinary,
  type DescMessage,
  type DescMethodUnary,
  type MessageInitShape,
  type MessageShape,
} from '@bufbuild/protobuf';
import { Storage, type Item, type ProjectStorage } from '../../src/core/storage';
import type { Backend, BackendState, CallOptions } from '../../src/core/storage/backend';
import type { Event } from '../../src/core/storage/gen/adp/storage/v1/envelope_pb';
import { Git } from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { History } from '../../src/core/storage/gen/adp/storage/v1/history_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import {
  Solution,
  SolutionChangesSchema,
  type Children,
  type Item as Sent,
  type SolutionChanges,
} from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import { Workbench } from '../../src/core/storage/gen/adp/storage/v1/workbench_pb';
import { exampleServer, hierarchy, refused, soon } from './support';

type Server = Awaited<ReturnType<typeof exampleServer>>;
/* a service of its own for a test, as a change of one is not another's */
const servers: Server[] = [];
async function fresh(): Promise<Server> {
  const server = await exampleServer();
  servers.push(server);
  return server;
}
after(async () => {
  for (const server of servers) {
    await server.close();
  }
});

/* a backend in the page that keeps the calls it was asked, and that can be made deaf to what the storage tells */
class Heard implements Backend {
  readonly calls: string[] = [];
  deaf = false;
  private readonly inner: Backend;

  constructor(inner: Backend) {
    this.inner = inner;
  }
  get name(): string {
    return this.inner.name;
  }
  get state(): BackendState {
    return this.inner.state;
  }
  onState(listener: (state: BackendState) => void): () => void {
    return this.inner.onState(listener);
  }
  close(): void {
    this.inner.close();
  }
  call<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options?: CallOptions,
  ): Promise<MessageShape<O>> {
    const asked = request as { itemId?: string; itemIds?: string[]; kinds?: string[] };
    this.calls.push(
      [method.parent.name + '.' + method.name, asked.itemId ?? asked.itemIds?.join(',') ?? asked.kinds?.join(',')]
        .filter(Boolean)
        .join(' '),
    );
    return this.inner.call(method, request, options);
  }
  watch(listener: (event: Event) => void): () => void {
    return this.inner.watch(event => {
      if (!this.deaf) {
        listener(event);
      }
    });
  }
  /* the calls of one name since the last time they were asked for, each as the item it named */
  private readonly read = new Map<string, number>();
  since(name: string): string[] {
    const calls = this.calls.slice(this.read.get(name) ?? 0).filter(call => call.split(' ')[0] === name);
    this.read.set(name, this.calls.length);
    return calls.map(call => call.split(' ')[1] ?? '');
  }
}

/* the storage asked directly, as one connection: the project that opens, what it was told of the hierarchy, and every
   item of the project by its name */
async function connection(given?: Server): Promise<{
  backend: Heard;
  projectId: string;
  told: () => Array<SolutionChanges & { revision: number }>;
  id: (name: string) => string;
}> {
  const server = given ?? (await fresh());
  const backend = new Heard(server.page().wire);
  const events: Event[] = [];
  backend.watch(event => events.push(event));
  const projects = await backend.call(Projects.method.read, {});
  const projectId = projects.lastOpenedId;
  await backend.call(Projects.method.open, { projectId });
  const everything = await hierarchy(server.page().wire, projectId);
  let read = 0;
  return {
    backend,
    projectId,
    told: () => {
      const told = events
        .slice(read)
        .filter(event => event.store === 'Solution')
        .map(event => ({ ...fromBinary(SolutionChangesSchema, event.changes), revision: event.revision }));
      read = events.length;
      return told;
    },
    id: name => {
      const item = everything.items.find(one => one.name === name);
      if (!item) {
        throw new Error('No item is called ' + name);
      }
      return item.id;
    },
  };
}
const ROWS = { holds: 'the rows that are open' };
const TABS = { holds: 'the levels the tabs are in' };

/* a page on a world with the project that opens, as a window that has no row open but the root */
async function page(given?: Server): Promise<{
  backend: Heard;
  storage: Storage;
  project: ProjectStorage;
  projectId: string;
  asked: () => number;
  server: Server;
}> {
  const server = given ?? (await fresh());
  const backend = new Heard(server.page().wire);
  const storage = new Storage(backend);
  await Promise.all([storage.catalogue.load(), storage.identity.load(), storage.projects.load()]);
  const projectId = storage.projects.lastOpenedId;
  const project = await storage.open(projectId);
  project.solution.release(project.workbench);
  let asked = 0;
  project.solution.onAsked(() => asked++);
  await soon();
  for (const name of ['Expand', 'Collapse', 'Reveal', 'Find']) {
    backend.since('Solution.' + name);
  }
  return { backend, storage, project, projectId, asked: () => asked, server };
}
const child = (level: Item, name: string): Item => {
  const found = level.children?.find(item => item.name === name);
  if (!found) {
    throw new Error(`${level.name} shows no ${name}`);
  }
  return found;
};
const names = (level: Item): string[] => (level.children ?? []).map(item => item.name);
const sentNames = (level: Children): string[] => level.items.map(item => item.name);
const depth = (item: Item): number => (item.parent ? depth(item.parent) + 1 : 0);

/* Read, Expand, Collapse, Reveal and Find are held as every backend has to answer them in contract/solution.ts; here is
   what is asked of the program's service on the examples besides */
test('an item is revealed under the levels down to it, and a change in a level that is not open arrives without its items', async () => {
  const { backend, projectId, told, id } = await connection();
  const read = await backend.call(Solution.method.read, { projectId });
  const revealed = await backend.call(Solution.method.reveal, { projectId, itemIds: [id('Customer sync')] });
  assert.equal(nth(revealed.levels, 0).itemId, id('Atlas Platform'));
  assert.equal(present(revealed.levels.at(-1), 'revealed.levels.at(-1)').itemId, id('Pipelines'));
  assert.ok(sentNames(present(revealed.levels.at(-1), 'revealed.levels.at(-1)')).includes('Customer sync'));
  /* revealing holds no level open, and the revision has no gap */
  await backend.call(Solution.method.rename, {
    projectId,
    itemId: id('Customer sync'),
    name: 'Customer synchronization',
  });
  assert.deepEqual(told(), [
    { $typeName: 'adp.storage.v1.SolutionChanges', upserted: [], removed: [], revision: read.revision + 1 },
  ]);
});

test('Move takes an item to another level, tells both levels, and says in words why it does not', async () => {
  const { backend, projectId, told, id } = await connection();
  await backend.call(Solution.method.read, { projectId });
  for (const level of ['Ingestion', 'Pipelines']) {
    await backend.call(Solution.method.expand, { projectId, itemId: id(level) });
  }
  const move = (item: string, to: string, before = ''): Promise<{ message: string }> =>
    backend.call(Solution.method.move, {
      projectId,
      itemId: id(item),
      parentId: id(to),
      beforeId: before && id(before),
    });

  assert.equal((await move('Customer sync', 'Ingestion', 'Pipelines')).message, 'Moved Customer sync to Ingestion');
  const [change] = leading(told(), 1);
  const sent = (name: string): Sent =>
    present(
      change.upserted.find(item => item.id === id(name)),
      'the one asked of change.upserted',
    );
  assert.equal(sent('Customer sync').parentId, id('Ingestion'));
  assert.equal(sent('Customer sync').path.split('/').length, 2);
  assert.deepEqual(sent('Ingestion').children, [
    id('Sources'),
    id('Customer sync'),
    id('Pipelines'),
    id('Smart meter data flow'),
  ]);
  assert.deepEqual([sent('Pipelines').children.length, sent('Pipelines').childCount], [3, 3]);
  assert.equal(change.removed.length, 0);
  /* within its level it goes to another place */
  assert.equal((await move('Customer sync', 'Ingestion')).message, '');
  assert.deepEqual(nth(nth(told(), 0).upserted, 0).children, [
    id('Sources'),
    id('Pipelines'),
    id('Smart meter data flow'),
    id('Customer sync'),
  ]);
  assert.equal((await move('Customer sync', 'Ingestion')).message, '');
  assert.equal(told().length, 0);

  for (const [item, to, why] of [
    ['Atlas Platform', 'Ingestion', 'The project root stays where it is.'],
    ['Ingestion', 'Pipelines', 'Ingestion cannot be moved into itself.'],
    ['Customer sync', 'Telemetry stream', /^Telemetry stream does not /],
    ['Customer sync', 'Schemas', /^Schemas does not take /],
  ] as const) {
    const refusal = await refused(move(item, to));
    if (typeof why === 'string') {
      assert.equal(refusal.message, why);
    } else {
      assert.match(refusal.message, why);
    }
  }
  /* a name that is taken where it goes */
  await backend.call(Solution.method.rename, { projectId, itemId: id('Telemetry stream'), name: 'Customer sync' });
  assert.match((await refused(move('Telemetry stream', 'Ingestion'))).message, /Customer sync/);
  assert.equal(told().length, 1);

  /* Undo takes the moves back, one after the other */
  await backend.call(History.method.undo, { projectId });
  await backend.call(History.method.undo, { projectId });
  await backend.call(History.method.undo, { projectId });
  const back = await backend.call(Solution.method.expand, { projectId, itemId: id('Pipelines') });
  assert.deepEqual(sentNames(back), [
    'Meter readings to Bronze',
    'Telemetry stream',
    'Weather enrichment',
    'Customer sync',
  ]);
});

test('a level that is gone is no longer held open when it is back', async () => {
  const { backend, projectId, told, id } = await connection();
  await backend.call(Solution.method.read, { projectId });
  for (const level of ['Ingestion', 'Pipelines']) {
    await backend.call(Solution.method.expand, { projectId, itemId: id(level) });
  }
  await backend.call(Solution.method.delete, { projectId, itemId: id('Pipelines') });
  const [gone] = leading(told(), 1);
  /* what is gone is named by its top: everything under it is gone with it */
  assert.deepEqual(gone.removed, [id('Pipelines')]);
  await backend.call(History.method.undo, { projectId });
  assert.ok(nth(told(), 0).upserted.some(item => item.id === id('Pipelines')));
  /* a change of the level, which nobody holds open any more: the folder of an item of it renamed */
  await backend.call(Solution.method.renameFile, {
    projectId,
    itemId: id('Customer sync'),
    name: 'customer-feed',
    path: '',
  });
  assert.deepEqual(
    told().map(one => one.upserted.length),
    [0],
  );
});

test('a window opens with the items it kept the ids of and the levels it had open, and with the items the other stores name', async () => {
  const backend = new Heard((await fresh()).page().wire);
  const storage = new Storage(backend);
  await Promise.all([storage.catalogue.load(), storage.identity.load(), storage.projects.load()]);
  const projectId = storage.projects.lastOpenedId;
  const project = await storage.open(projectId);
  const kept = await backend.call(Workbench.method.read, { projectId });
  assert.ok(kept.expandedIds.length > 3 && kept.tabIds.length === 4);
  for (const id of [...kept.tabIds, kept.selectedId, kept.documentId, ...kept.expandedIds]) {
    assert.ok(!id || project.solution.byId(id), 'an item the window kept the id of was not read');
  }
  /* the root is open for everybody, whoever holds it */
  const rows = kept.expandedIds
    .map(id => present(project.solution.byId(id), 'project.solution.byId(id)'))
    .filter(row => row.children && row.parent);
  assert.ok(
    rows.every(
      row =>
        project.solution.held(row, project.workbench) &&
        present(row.children, 'row.children').length === row.childCount,
    ),
  );
  assert.ok(rows.some(row => depth(row) > 1));
  /* the whole hierarchy was not read for it */
  const everything = (await backend.call(Solution.method.find, { projectId })).itemIds.length;
  assert.ok([...project.solution.all()].length < everything, 'every item was read');

  /* what the git and the status store say is said of items that are here, wherever they are */
  const git = await backend.call(Git.method.read, { projectId });
  /* a change of a file that is no item's is not one of an item */
  assert.ok(project.git.changes.length > 0 && project.git.changes.length <= nth(git.roots, 0).changes.length);
  assert.ok(project.git.changes.every(change => project.solution.has(change.item)));
  assert.ok(project.git.changes.filter(change => change.item.vcs).length >= 2);
  assert.equal(project.status.problems.length, 8);
  assert.ok(project.status.problems.every(problem => project.solution.has(problem.item)));
  const deep = project.status.problems.map(problem => problem.item).filter(item => depth(item) > 1);
  assert.ok(deep.length > 0);

  /* the window lets go of what it had open: the levels are let go of at the storage, the highest of each branch */
  project.solution.release(project.workbench);
  await soon();
  const collapses = backend.calls.filter(call => call.startsWith('Solution.Collapse '));
  assert.ok(collapses.length > 0 && collapses.length <= rows.length);
  assert.ok(rows.every(row => !project.solution.held(row, project.workbench)));
});

test('who holds a level open is counted, and the storage is told when nobody holds it or a level below it', async () => {
  const { backend, project, projectId } = await page();
  /* a level nobody opened says how many items it holds, and has none of them */
  assert.ok(
    present(project.solution.root.children, 'project.solution.root.children').some(
      level => level.childCount && !present(level.children, 'level.children').length,
    ),
  );
  const ingestion = child(project.solution.root, 'Ingestion');
  assert.equal(await project.solution.expand(ingestion, ROWS), true);
  const pipelines = child(ingestion, 'Pipelines');
  await Promise.all([project.solution.expand(pipelines, ROWS), project.solution.expand(pipelines, TABS)]);
  assert.deepEqual(backend.since('Solution.Expand'), [ingestion.id, pipelines.id]);
  assert.equal(names(pipelines).length, 4);
  /* a level that is open already is not read again */
  assert.equal(await project.solution.expand(ingestion, TABS), false);
  project.solution.collapse(ingestion, TABS);
  project.solution.collapse(pipelines, TABS);
  await soon();
  assert.deepEqual(backend.since('Solution.Collapse'), []);
  assert.ok(project.solution.held(pipelines) && !project.solution.held(pipelines, TABS));
  project.solution.collapse(pipelines, ROWS);
  await soon();
  assert.deepEqual(backend.since('Solution.Collapse'), [pipelines.id]);
  /* a level somebody holds keeps the levels above it open, whoever let go of them */
  await project.solution.expand(pipelines, TABS);
  project.solution.collapse(ingestion, ROWS);
  await soon();
  assert.deepEqual(backend.since('Solution.Collapse'), []);
  project.solution.collapse(pipelines, TABS);
  await soon();
  assert.deepEqual(backend.since('Solution.Collapse'), [ingestion.id]);
  /* and opened again, it is read again: it shows what it holds now */
  await backend.call(Solution.method.rename, { projectId, itemId: pipelines.id, name: 'Flows' });
  await project.solution.expand(ingestion, ROWS);
  assert.deepEqual(backend.since('Solution.Expand'), [pipelines.id, ingestion.id]);
  assert.deepEqual(names(ingestion), ['Sources', 'Flows', 'Smart meter data flow']);
});

test('an item somebody names and what a search finds are asked for once, and a part that drew without them is told when they are here', async () => {
  const { backend, project, projectId, asked, server } = await page();
  const everything = (await hierarchy(server.page().wire, projectId)).items;
  /* two items of a level the window never read */
  const unread = everything.filter(item => !project.solution.byId(item.id));
  const first = present(
    unread.find(item => unread.some(other => other !== item && other.parentId === item.parentId)),
    'the one asked of unread',
  );
  const second = present(
    unread.find(other => other !== first && other.parentId === first.parentId),
    'the one asked of unread',
  );
  assert.equal(project.solution.seek(first.id, true), undefined);
  assert.equal(project.solution.seek(first.id, true), undefined);
  assert.equal(project.solution.seek(second.id), undefined);
  /* named again while it is on its way, it is not asked for a second time */
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(project.solution.seek(first.id, true), undefined);
  /* a busy computer takes longer to answer than a moment */
  for (let tries = 0; tries < 100 && !project.solution.byId(first.id); tries++) {
    await soon();
  }
  assert.deepEqual(backend.since('Solution.Reveal'), [first.id + ',' + second.id]);
  assert.equal(project.solution.seek(first.id, true)?.name, first.name);
  assert.equal(
    present(
      present(project.solution.byId(first.id), 'project.solution.byId(first.id)').parent,
      'project.solution.byId(first.id).parent',
    ).id,
    first.parentId,
  );
  assert.equal(asked(), 1);
  /* an item the storage does not have is asked for once, until the hierarchy changes */
  assert.equal(project.solution.seek('nosuchitem', true), undefined);
  await soon();
  assert.equal(project.solution.seek('nosuchitem', true), undefined);
  await soon();
  assert.deepEqual(backend.since('Solution.Reveal'), ['nosuchitem']);
  assert.equal(asked(), 1);

  /* a search is handed back once it is here, and asked once */
  const query = { kinds: [first.kind] };
  /* the searches for it, beside the ones other stores keep */
  const searched = (): string[] => backend.since('Solution.Find').filter(kinds => kinds === first.kind);
  const ofKind = (): string[] => everything.filter(item => item.kind === first.kind).map(item => item.id);
  assert.deepEqual(project.solution.found(query), []);
  assert.deepEqual(project.solution.found(query), []);
  await soon();
  assert.deepEqual(
    project.solution.found(query).map(item => item.id),
    ofKind(),
  );
  assert.deepEqual(searched(), [first.kind]);
  assert.equal(asked(), 2);
  /* it is asked again when the hierarchy changed, for as long as somebody reads it */
  const added = await project.solution.add(
    present(
      present(project.solution.byId(first.id), 'project.solution.byId(first.id)').parent,
      'project.solution.byId(first.id).parent',
    ),
    first.kind,
  );
  await soon();
  assert.deepEqual(searched(), [first.kind]);
  assert.ok(project.solution.found(query).includes(added.item));
  await project.solution.remove(added.item);
  await soon();
  assert.deepEqual(searched(), [first.kind]);
  await project.solution.rename(
    present(project.solution.byId(first.id), 'project.solution.byId(first.id)'),
    'Another name',
  );
  await soon();
  assert.deepEqual(searched(), [], 'a search nobody read since is asked again');
  assert.equal((await project.solution.find(query)).length, ofKind().length);
});

test('an item that is moved shows in the level it went to, and one that goes to a level that is closed is gone from where it was', async () => {
  const one = await page();
  const two = await page(one.server);
  /* the first page has both levels open, the second only the one the item goes to */
  const ingestion = child(one.project.solution.root, 'Ingestion');
  await one.project.solution.expand(ingestion, ROWS);
  const pipelines = child(ingestion, 'Pipelines');
  await one.project.solution.expand(pipelines, ROWS);
  const there = child(two.project.solution.root, 'Ingestion');
  await two.project.solution.expand(there, ROWS);
  const sync = child(pipelines, 'Customer sync');

  await one.project.solution.move(sync, ingestion);
  await soon();
  assert.equal(sync.parent, ingestion);
  assert.ok(names(ingestion).includes('Customer sync') && !names(pipelines).includes('Customer sync'));
  assert.deepEqual([pipelines.childCount, ingestion.childCount], [3, 4]);
  assert.ok(
    names(there).includes('Customer sync'),
    'the page that holds the level open does not show what came into it',
  );

  const seen = child(there, 'Customer sync');
  await one.project.history.undo();
  await soon();
  assert.ok(names(pipelines).includes('Customer sync') && !names(ingestion).includes('Customer sync'));
  assert.ok(!names(there).includes('Customer sync'), 'the item still shows in the level it left');
  assert.equal(child(there, 'Pipelines').childCount, 4);

  /* an item that went to a level this page does not hold open is still the item, where it is now: a tab of it stays */
  assert.ok(two.project.solution.has(seen), 'the item is gone from the page that does not hold its level open');
  assert.equal(seen.parent, child(there, 'Pipelines'));
});

test('a page that missed a change reads the levels it holds open again', async () => {
  const one = await page();
  const two = await page(one.server);
  const ingestion = child(one.project.solution.root, 'Ingestion');
  await one.project.solution.expand(ingestion, ROWS);
  const pipelines = child(ingestion, 'Pipelines');
  await one.project.solution.expand(pipelines, ROWS);
  const there = child(two.project.solution.root, 'Ingestion');
  await two.project.solution.expand(there, ROWS);
  await two.project.solution.expand(child(there, 'Pipelines'), ROWS);
  one.backend.since('Solution.Expand');

  one.backend.deaf = true;
  await two.project.solution.rename(child(child(there, 'Pipelines'), 'Customer sync'), 'Customer feed');
  await soon();
  assert.ok(names(pipelines).includes('Customer sync'));
  one.backend.deaf = false;
  await two.project.solution.rename(child(child(there, 'Pipelines'), 'Telemetry stream'), 'Telemetry');
  /* the page finds the gap, and reads the levels it holds again: as long as that takes on a computer that is busy */
  const after = ['Meter readings to Bronze', 'Telemetry', 'Weather enrichment', 'Customer feed'];
  for (let tries = 0; tries < 400 && JSON.stringify(names(pipelines)) !== JSON.stringify(after); tries++) {
    await soon();
  }
  assert.deepEqual(names(pipelines), after);
  /* a level after the one above it; the levels another store holds open are read again as well */
  assert.deepEqual(
    one.backend.since('Solution.Expand').filter(id => id === ingestion.id || id === pipelines.id),
    [ingestion.id, pipelines.id],
  );
  assert.ok(one.project.solution.held(pipelines, ROWS));
});
