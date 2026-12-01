/* The hierarchy a level at a time: what the storage answers and tells of the levels a connection holds open, and what a
   page that holds some levels open shows of a change. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  fromBinary,
  type DescMessage,
  type DescMethodUnary,
  type MessageInitShape,
  type MessageShape,
} from '@bufbuild/protobuf';
import { Storage, type Item, type ProjectStorage } from '../../src/storage';
import type { CallOptions } from '../../src/storage/backend';
import { example } from '../../src/storage/backends/_example';
import { InPage } from '../../src/storage/backends/common/in-page';
import { makeWorld } from '../../src/storage/backends/common/server';
import type { World } from '../../src/storage/backends/common/server/core';
import type { Event } from '../../src/storage/gen/adp/storage/v1/envelope_pb';
import { Git } from '../../src/storage/gen/adp/storage/v1/git_pb';
import { History } from '../../src/storage/gen/adp/storage/v1/history_pb';
import { Projects } from '../../src/storage/gen/adp/storage/v1/projects_pb';
import {
  Solution,
  SolutionChangesSchema,
  type Children,
  type Item as Sent,
  type SolutionChanges,
} from '../../src/storage/gen/adp/storage/v1/solution_pb';
import { Workbench } from '../../src/storage/gen/adp/storage/v1/workbench_pb';
import { hierarchy, refused, soon } from './support';

/* a backend in the page that keeps the calls it was asked, and that can be made deaf to what the storage tells */
class Heard extends InPage {
  readonly calls: string[] = [];
  deaf = false;
  override call<I extends DescMessage, O extends DescMessage>(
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
    return super.call(method, request, options);
  }
  override watch(listener: (event: Event) => void): () => void {
    return super.watch(event => {
      if (!this.deaf) listener(event);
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
async function connection(world: World = makeWorld(example)): Promise<{
  backend: Heard;
  projectId: string;
  told: () => (SolutionChanges & { revision: number })[];
  id: (name: string) => string;
  world: World;
}> {
  const backend = new Heard('memory', world);
  const events: Event[] = [];
  backend.watch(event => events.push(event));
  const projects = await backend.call(Projects.method.read, {});
  const projectId = projects.lastOpenedId;
  await backend.call(Projects.method.open, { projectId });
  const everything = await hierarchy(new InPage('memory', world), projectId);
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
      if (!item) throw new Error('No item is called ' + name);
      return item.id;
    },
    world,
  };
}
const ROWS = { holds: 'the rows that are open' };
const TABS = { holds: 'the levels the tabs are in' };

/* a page on a world with the project that opens, as a window that has no row open but the root */
async function page(world: World = makeWorld(example)): Promise<{
  backend: Heard;
  storage: Storage;
  project: ProjectStorage;
  projectId: string;
  asked: () => number;
  world: World;
}> {
  const backend = new Heard('memory', world);
  const storage = new Storage(backend);
  await Promise.all([storage.catalogue.load(), storage.identity.load(), storage.projects.load()]);
  const projectId = storage.projects.lastOpenedId;
  const project = await storage.open(projectId);
  project.solution.release(project.workbench);
  let asked = 0;
  project.solution.onAsked(() => asked++);
  await soon();
  for (const name of ['Expand', 'Collapse', 'Reveal', 'Find']) backend.since('Solution.' + name);
  return { backend, storage, project, projectId, asked: () => asked, world };
}
const child = (level: Item, name: string): Item => {
  const found = level.children?.find(item => item.name === name);
  if (!found) throw new Error(`${level.name} shows no ${name}`);
  return found;
};
const names = (level: Item): string[] => (level.children ?? []).map(item => item.name);
const sentNames = (level: Children): string[] => level.items.map(item => item.name);
const depth = (item: Item): number => (item.parent ? depth(item.parent) + 1 : 0);

test('Read answers the root and its children, and says of every level how many items it holds', async () => {
  const { backend, projectId, world } = await connection();
  const read = await backend.call(Solution.method.read, { projectId });
  const everything = world.project(projectId).items;
  const [root, ...children] = read.items;
  assert.equal(root.id, read.rootId);
  assert.ok(children.length > 5 && children.length < everything.size / 4, 'more than the first level was sent');
  assert.deepEqual(
    root.children,
    children.map(item => item.id),
  );
  assert.ok(children.every(item => item.parentId === root.id && item.entered));
  assert.equal(root.childCount, children.length);
  assert.equal(root.path, '');
  const ingestion = children.find(item => item.name === 'Ingestion')!;
  assert.deepEqual(
    [ingestion.container, ingestion.children, ingestion.childCount, ingestion.path],
    [true, [], 2, 'ingestion'],
  );
  /* a level that holds nothing says so, and an item that holds none is no level */
  for (const item of children) assert.equal(item.childCount, everything.get(item.id)!.children.length);
});

test('a level that is held open is sent, and told of from then on; one that is let go is not, nor what is below it', async () => {
  const { backend, projectId, told, id } = await connection();
  const read = await backend.call(Solution.method.read, { projectId });
  const rename = (name: string): Promise<unknown> =>
    backend.call(Solution.method.rename, { projectId, itemId: id('Customer sync'), name });
  /* a change in a level that is not open arrives without its items, and the revision has no gap */
  await rename('Customer feed');
  assert.deepEqual(told(), [
    { $typeName: 'adp.storage.v1.SolutionChanges', upserted: [], removed: [], revision: read.revision + 1 },
  ]);

  const ingestion = await backend.call(Solution.method.expand, { projectId, itemId: id('Ingestion') });
  assert.deepEqual([ingestion.itemId, sentNames(ingestion)], [id('Ingestion'), ['Sources', 'Pipelines']]);
  const pipelines = await backend.call(Solution.method.expand, { projectId, itemId: id('Pipelines') });
  assert.equal(pipelines.items.length, 4);
  assert.ok(
    pipelines.items.every(item => item.parentId === id('Pipelines') && item.path.startsWith('ingestion/pipelines/')),
  );
  assert.equal(sentNames(pipelines).at(-1), 'Customer feed');
  await rename('Customer sync');
  const [change] = told();
  assert.deepEqual([change.upserted.map(item => item.name), change.revision], [['Customer sync'], read.revision + 2]);

  /* letting go of a level lets go of the levels below it */
  await backend.call(Solution.method.collapse, { projectId, itemId: id('Ingestion') });
  await rename('Customer feed');
  await backend.call(Solution.method.rename, { projectId, itemId: id('Pipelines'), name: 'Flows' });
  assert.deepEqual(
    told().map(one => [one.upserted.length, one.revision]),
    [
      [0, read.revision + 3],
      [0, read.revision + 4],
    ],
  );
  /* and the root stays open: what changes among its children is told */
  await backend.call(Solution.method.rename, { projectId, itemId: id('Ingestion'), name: 'Intake' });
  assert.deepEqual(
    told().map(one => one.upserted.map(item => [item.name, item.children, item.childCount])),
    [[['Intake', [], 2]]],
  );
});

test('Reveal answers the levels down to what is named, by its id or by its place on disk, and holds none of them open', async () => {
  const { backend, projectId, told, id } = await connection();
  await backend.call(Solution.method.read, { projectId });
  const revealed = await backend.call(Solution.method.reveal, {
    projectId,
    itemIds: [id('Customer sync'), id('Telemetry stream'), id('Meter')],
  });
  /* each level once, and a level after the ones above it */
  assert.deepEqual(
    revealed.levels.map(level => level.itemId),
    [id('Atlas Platform'), id('Ingestion'), id('Pipelines'), id('Ontology'), id('Asset model')],
  );
  assert.ok(sentNames(revealed.levels[2]).includes('Customer sync') && sentNames(revealed.levels[4]).includes('Meter'));
  await backend.call(Solution.method.rename, { projectId, itemId: id('Customer sync'), name: 'Customer feed' });
  assert.deepEqual(
    told().map(one => one.upserted.length),
    [0],
  );

  const place = revealed.levels[2].items.find(item => item.name === 'Telemetry stream')!.path;
  assert.match(place, /^ingestion\/pipelines\/telemetry-stream/);
  const byPlace = await backend.call(Solution.method.reveal, { projectId, path: place });
  assert.equal(byPlace.itemId, id('Telemetry stream'));
  assert.deepEqual(
    byPlace.levels.map(level => level.itemId),
    [id('Atlas Platform'), id('Ingestion'), id('Pipelines')],
  );
  assert.equal((await backend.call(Solution.method.reveal, { projectId, path: 'no/such/place' })).itemId, '');
});

test('Find answers the items of some kinds, or the linked repositories, in the order they were made, with the levels down to them', async () => {
  const { backend, projectId, world } = await connection();
  const everything = [...world.project(projectId).items.values()];
  const kind = everything.find(item => item.name === 'Customer sync')!.kind;
  const found = await backend.call(Solution.method.find, { projectId, kinds: [kind] });
  assert.deepEqual(
    found.itemIds,
    everything.filter(item => item.kind === kind).map(item => item.id),
  );
  assert.ok(found.itemIds.length >= 4);
  const sent = new Map<string, Sent>(
    found.levels.flatMap(level => level.items.map((item): [string, Sent] => [item.id, item])),
  );
  assert.ok(found.itemIds.every(itemId => sent.has(itemId)));
  /* a level comes after the level its item is in */
  const seen = new Set([found.levels[0].itemId]);
  for (const level of found.levels) {
    assert.ok(seen.has(level.itemId), 'a level was sent before the level its item is in');
    for (const item of level.items) seen.add(item.id);
  }

  const links = await backend.call(Solution.method.find, { projectId, links: true });
  assert.deepEqual(
    links.itemIds,
    everything.filter(item => item.link).map(item => item.id),
  );
  assert.equal(links.itemIds.length, 4);
  /* and with nothing asked, every item */
  assert.equal((await backend.call(Solution.method.find, { projectId })).itemIds.length, everything.length);
});

test('Move takes an item to another level, tells both levels, and says in words why it does not', async () => {
  const { backend, projectId, told, id } = await connection();
  await backend.call(Solution.method.read, { projectId });
  for (const level of ['Ingestion', 'Pipelines'])
    await backend.call(Solution.method.expand, { projectId, itemId: id(level) });
  const move = (item: string, to: string, before = ''): Promise<{ message: string }> =>
    backend.call(Solution.method.move, {
      projectId,
      itemId: id(item),
      parentId: id(to),
      beforeId: before && id(before),
    });

  assert.equal((await move('Customer sync', 'Ingestion', 'Pipelines')).message, 'Moved Customer sync to Ingestion');
  const [change] = told();
  const sent = (name: string): Sent => change.upserted.find(item => item.id === id(name))!;
  assert.equal(sent('Customer sync').parentId, id('Ingestion'));
  assert.equal(sent('Customer sync').path.split('/').length, 2);
  assert.deepEqual(sent('Ingestion').children, [id('Sources'), id('Customer sync'), id('Pipelines')]);
  assert.deepEqual([sent('Pipelines').children.length, sent('Pipelines').childCount], [3, 3]);
  assert.equal(change.removed.length, 0);
  /* within its level it goes to another place */
  assert.equal((await move('Customer sync', 'Ingestion')).message, '');
  assert.deepEqual(told()[0].upserted[0].children, [id('Sources'), id('Pipelines'), id('Customer sync')]);
  assert.equal((await move('Customer sync', 'Ingestion')).message, '');
  assert.equal(told().length, 0);

  for (const [item, to, why] of [
    ['Atlas Platform', 'Ingestion', 'The project root stays where it is.'],
    ['Ingestion', 'Pipelines', 'Ingestion cannot be moved into itself.'],
    ['Customer sync', 'Telemetry stream', 'Telemetry stream does not hold items.'],
    ['Customer sync', 'Schemas', /^Schemas does not take /],
    ['Meter', 'Customer model', 'Meter is kept inside Asset model and stays there.'],
  ] as const) {
    const refusal = await refused(move(item, to));
    if (typeof why === 'string') assert.equal(refusal.message, why);
    else assert.match(refusal.message, why);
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
  for (const level of ['Ingestion', 'Pipelines'])
    await backend.call(Solution.method.expand, { projectId, itemId: id(level) });
  await backend.call(Solution.method.delete, { projectId, itemId: id('Pipelines') });
  const [gone] = told();
  /* what is gone is named by its top: everything under it is gone with it */
  assert.deepEqual(gone.removed, [id('Pipelines')]);
  await backend.call(History.method.undo, { projectId });
  assert.ok(told()[0].upserted.some(item => item.id === id('Pipelines')));
  await backend.call(Solution.method.rename, { projectId, itemId: id('Customer sync'), name: 'Customer feed' });
  assert.deepEqual(
    told().map(one => one.upserted.length),
    [0],
  );
});

test('a window opens with the items it kept the ids of and the levels it had open, and with the items the other stores name', async () => {
  const backend = new Heard('memory', makeWorld(example));
  const storage = new Storage(backend);
  await Promise.all([storage.catalogue.load(), storage.identity.load(), storage.projects.load()]);
  const projectId = storage.projects.lastOpenedId;
  const project = await storage.open(projectId);
  const kept = await backend.call(Workbench.method.read, { projectId });
  assert.ok(kept.expandedIds.length > 3 && kept.tabIds.length === 4);
  for (const id of [...kept.tabIds, kept.selectedId, kept.documentId, ...kept.expandedIds])
    assert.ok(!id || project.solution.byId(id), 'an item the window kept the id of was not read');
  /* the root is open for everybody, whoever holds it */
  const rows = kept.expandedIds.map(id => project.solution.byId(id)!).filter(row => row.children && row.parent);
  assert.ok(
    rows.every(row => project.solution.held(row, project.workbench) && row.children!.length === row.childCount),
  );
  assert.ok(rows.some(row => depth(row) > 1));
  /* the whole hierarchy was not read for it */
  const everything = (await backend.call(Solution.method.find, { projectId })).itemIds.length;
  assert.ok([...project.solution.all()].length < everything, 'every item was read');

  /* what the git and the status store say is said of items that are here, wherever they are */
  const git = await backend.call(Git.method.read, { projectId });
  assert.equal(project.git.changes.length, git.changes.length);
  assert.ok(project.git.changes.every(change => project.solution.has(change.item)));
  assert.ok(project.git.changes.filter(change => change.item.vcs).length >= 6);
  assert.equal(project.status.problems.length, 8);
  assert.ok(project.status.problems.every(problem => project.solution.has(problem.item)));
  const deep = project.status.problems.map(problem => problem.item).filter(item => depth(item) > 1);
  assert.ok(deep.length > 0);

  /* the window lets go of what it had open: the levels are let go of at the storage, the highest of each branch */
  project.solution.release(project.workbench);
  await soon();
  const let_ = backend.calls.filter(call => call.startsWith('Solution.Collapse '));
  assert.ok(let_.length > 0 && let_.length <= rows.length);
  assert.ok(rows.every(row => !project.solution.held(row, project.workbench)));
});

test('who holds a level open is counted, and the storage is told when nobody holds it or a level below it', async () => {
  const { backend, project, projectId } = await page();
  /* a level nobody opened says how many items it holds, and has none of them */
  assert.ok(project.solution.root.children!.some(level => level.childCount && !level.children!.length));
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
  assert.deepEqual(names(ingestion), ['Sources', 'Flows']);
});

test('an item somebody names and what a search finds are asked for once, and a part that drew without them is told when they are here', async () => {
  const { backend, project, projectId, asked, world } = await page();
  const everything = [...world.project(projectId).items.values()];
  /* two items of a level the window never read */
  const unread = everything.filter(item => !project.solution.byId(item.id));
  const first = unread.find(item => unread.some(other => other !== item && other.parentId === item.parentId))!;
  const second = unread.find(other => other !== first && other.parentId === first.parentId)!;
  assert.equal(project.solution.seek(first.id, true), undefined);
  assert.equal(project.solution.seek(first.id, true), undefined);
  assert.equal(project.solution.seek(second.id), undefined);
  /* named again while it is on its way, it is not asked for a second time */
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(project.solution.seek(first.id, true), undefined);
  await soon();
  assert.deepEqual(backend.since('Solution.Reveal'), [first.id + ',' + second.id]);
  assert.equal(project.solution.seek(first.id, true)?.name, first.name);
  assert.equal(project.solution.byId(first.id)!.parent!.id, first.parentId);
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
  const ofKind = (): string[] =>
    [...world.project(projectId).items.values()].filter(item => item.kind === first.kind).map(item => item.id);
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
  const added = await project.solution.add(project.solution.byId(first.id)!.parent!, first.kind);
  await soon();
  assert.deepEqual(searched(), [first.kind]);
  assert.ok(project.solution.found(query).includes(added.item));
  await project.solution.remove(added.item);
  await soon();
  assert.deepEqual(searched(), [first.kind]);
  await project.solution.rename(project.solution.byId(first.id)!, 'Another name');
  await soon();
  assert.deepEqual(searched(), [], 'a search nobody read since is asked again');
  assert.equal((await project.solution.find(query)).length, ofKind().length);
});

test('an item that is moved shows in the level it went to, and one that goes to a level that is closed is gone from where it was', async () => {
  const world = makeWorld(example);
  const one = await page(world);
  const two = await page(world);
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
  assert.deepEqual([pipelines.childCount, ingestion.childCount], [3, 3]);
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
  const world = makeWorld(example);
  const one = await page(world);
  const two = await page(world);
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
  await soon(30);
  assert.deepEqual(names(pipelines), ['Meter readings to Bronze', 'Telemetry', 'Weather enrichment', 'Customer feed']);
  /* a level after the one above it; the levels another store holds open are read again as well */
  assert.deepEqual(
    one.backend.since('Solution.Expand').filter(id => id === ingestion.id || id === pipelines.id),
    [ingestion.id, pipelines.id],
  );
  assert.ok(one.project.solution.held(pipelines, ROWS));
});
