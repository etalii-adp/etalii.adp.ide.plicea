/* The stores, as a page uses them: what they read, that a command shows in the views a page already holds, and that a
   second page hears of it. */
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as fs from 'node:fs';
import { after, test } from 'node:test';
import {
  Storage,
  PUSH_ACTION,
  REJECTED,
  type Item,
  type KnowledgeTableDocument,
  type PageDocument,
  type ProjectStorage,
  type SchemaDocument,
  type ScribblesDocument,
  type ScribblesStroke,
  type Writable,
} from '../../src/storage';
import type { Commit } from '../../src/storage/views';
import { readScribbles } from '../../src/tools/adp/knowledge-scribbles/disk/tools-disk';
import { readTable } from '../../src/tools/adp/knowledge-designer/disk/tools-disk';
import { sectionIdOf } from '../../src/tools/adp/web-page/tools-document';
import { exampleServer, named, opened, refused, soon } from './support';

const SCHEMA_FILE = 'atlas-platform/schemas/source-schemas/meter-reading.schema.json';
type Server = Awaited<ReturnType<typeof exampleServer>>;
/* a service of its own for a test, as a change of one is not another's */
const servers: Server[] = [];
async function fresh(start: 'examples' | 'nothing' = 'examples'): Promise<Server> {
  const server = await exampleServer(start);
  servers.push(server);
  return server;
}
after(async () => {
  for (const server of servers) await server.close();
});
/* what the program tells by itself, of git and of what it validates, arrives a moment after the call that caused it */
async function until(holds: () => boolean, what: string): Promise<void> {
  for (let tries = 0; tries < 400 && !holds(); tries++) await soon();
  assert.ok(holds(), what);
}
/* a page of a service: its storage, the project that opens, and how often it was told of a change it did not make */
async function page(
  given?: Server,
): Promise<{ storage: Storage; project: ProjectStorage; told: () => number; server: Server }> {
  const server = given ?? (await fresh());
  const { storage, told } = await server.storage('icons');
  const project = await opened(storage, storage.projects.lastOpenedId);
  /* what git says of the project is read once it is open */
  await until(() => project.git.commits.length > 0 && project.git.refs.length > 0, 'git said nothing of the project');
  return { storage, project, told, server };
}

test('a project opens with its hierarchy, and every store says something about its items', async () => {
  const { storage, project } = await page();
  const root = project.solution.root;
  assert.equal(root.parent, null);
  assert.ok(root.children!.length > 5 && root.children!.every(k => k.parent === root));
  assert.equal(storage.catalogue.kind(root.kind).label.length > 0, true);
  assert.equal(storage.catalogue.kind('no-such-kind').icon, 'file');
  assert.ok(storage.catalogue.options('attribute-types').includes('datetime'));
  assert.ok(storage.catalogue.icons.count > 500 && storage.catalogue.icons.byDomain.length > 50);
  assert.equal(storage.identity.user.initials.length, 2);
  assert.ok(storage.projects.list.length > 1);
  await until(() => [...project.solution.all()].some(x => x.vcs === 'M'), 'no item shows as changed');
  assert.ok([...project.solution.all()].some(x => x.vcs === 'U'));
  assert.ok(project.status.problems.every(p => project.solution.has(p.item)));
  assert.ok(
    project.git.commits.length > 10 && project.git.changes.length > 0 && project.git.refs.some(r => r.kind === 'tag'),
  );
  assert.equal(project.workbench.state.tabIds.length, 4);
  assert.equal(project.history.undoLabel, '');
});

test('an item that is deleted and brought back by Undo is the same object, where it was', async () => {
  const { project } = await page();
  const x = named(project, 'Weather enrichment');
  const parent = x.parent!;
  const at = parent.children!.indexOf(x);
  const done = await project.solution.remove(x);
  assert.equal(done.message, 'Deleted Weather enrichment');
  assert.ok(!project.solution.has(x) && !parent.children!.includes(x));
  assert.equal(project.history.undoLabel, 'Delete Weather enrichment');
  await project.history.undo(done.undo);
  assert.ok(project.solution.has(x));
  assert.equal(parent.children!.indexOf(x), at);
  assert.equal(project.solution.byId(x.id), x);
  assert.equal(project.history.redoLabel, 'Delete Weather enrichment');
  await project.history.redo();
  assert.ok(!project.solution.has(x));
});

test('adding and renaming show in the views, and a name that is taken is refused', async () => {
  const { project } = await page();
  const pipelines = named(project, 'Pipelines');
  const count = pipelines.children!.length;
  const made = await project.solution.add(pipelines, 'pipeline');
  assert.equal(pipelines.children!.at(-1), made.item);
  assert.equal(pipelines.children!.length, count + 1);
  await until(() => made.item.vcs === 'U', 'what was added does not show as new to git');
  assert.equal(
    (await refused(project.solution.rename(made.item, 'Customer sync'))).message,
    '"Customer sync" already exists in Pipelines.',
  );
  await project.solution.rename(made.item, 'Night batch');
  assert.equal(made.item.name, 'Night batch');
  assert.equal(project.content.doc(made.item), undefined, 'a document is on its way when it is first asked for');
});

test('a document arrives after it was asked for, and what is written of it is taken back', async () => {
  const { project } = await page();
  const schema = named(project, 'Meter reading');
  let arrived = 0;
  project.content.onArrive(() => {
    arrived++;
  });
  assert.equal(project.content.doc<SchemaDocument>(schema), undefined);
  await until(() => arrived === 1, 'the document did not arrive');
  const read = project.content.doc<SchemaDocument>(schema)!;
  assert.ok(read.fields.length > 3);
  const doc = structuredClone(read) as SchemaDocument;
  doc.fields[0][0] = 'meterNumber';
  await project.content.write(schema, doc);
  assert.equal(project.content.doc<SchemaDocument>(schema)!.fields[0][0], 'meterNumber');
  await until(() => schema.vcs === 'M', 'the schema does not show as changed');
  await project.history.undo();
  await until(
    () => project.content.doc<SchemaDocument>(schema)?.fields[0][0] === read.fields[0][0],
    'what was written was not taken back',
  );
});

test('a knowledge table is kept as the text of its own .adp: its tool is handed the table, and what it writes, a rename and an icon are lines of that text', async () => {
  const { storage } = await page();
  const made = await storage.projects.create({
    name: 'Charging',
    sizeId: '',
    optionIds: [],
    recipeIds: [],
    exampleId: 'knowledge',
  });
  const project = await opened(storage, made.id);
  const risks = named(project, 'Risks');
  project.content.doc(risks);
  await until(() => project.content.doc(risks) !== undefined, 'the table did not arrive');
  /* the tool is handed the table, and nothing of what identifies it */
  const table = project.content.doc<KnowledgeTableDocument>(risks)!;
  assert.deepEqual(Object.keys(table).sort(), ['properties', 'rows', 'views']);
  assert.ok(table.rows.length > 3 && table.views.length === 3);
  /* its stored form is the text of its file, which says what it is first */
  const text = project.content.text(risks)!;
  assert.ok(
    text.startsWith(`id: ${risks.id}\nname: "Risks"\nkind: adp/knowledge-designer@0.0.1\nproperties:\n`),
    text.slice(0, 120),
  );
  const read = readTable(text);
  assert.ok('table' in read, 'error' in read ? read.error : '');
  assert.deepEqual(read.table, table);
  /* and its level names that file by the id of the table, and says nothing else of it */
  const level = async (): Promise<string> =>
    (await project.content.again(risks.parent!, { owner: risks.parent!, path: '.adp' })).text;
  assert.ok((await level()).includes(`\n  - { id: ${risks.id}, file: risks.adp }\n`), await level());

  /* what the tool writes is the line of what it changed */
  const changed = structuredClone(table) as Writable<KnowledgeTableDocument>;
  changed.rows.push({ id: 'new-row', cells: [{ property: 'name', text: 'A new risk' }] });
  await project.content.write(risks, changed);
  assert.equal(
    project.content.text(risks),
    text + '  - { id: new-row, cells: [{ property: name, text: "A new risk" }] }\n',
  );
  assert.deepEqual(project.content.doc(risks), changed);

  /* a rename and an icon are said in the file of the table, and what it holds stays */
  const written = project.content.text(risks)!;
  await project.solution.rename(risks, 'Open risks');
  await project.solution.setIcon(risks, 'shield');
  await project.solution.setColour(risks, 'red');
  const now = (await project.content.again(risks)).text;
  assert.ok(
    now.startsWith(
      `id: ${risks.id}\nname: "Open risks"\nkind: adp/knowledge-designer@0.0.1\nicon: shield\ncolour: red\nproperties:\n`,
    ),
    now.slice(0, 140),
  );
  assert.equal(risks.colour, 'red');
  await assert.rejects(project.solution.setColour(risks, 'pink'), /An icon cannot be pink\./);
  await project.solution.setColour(risks, '');
  assert.equal(risks.colour, undefined);
  assert.equal(now.split('\n').slice(5).join('\n'), written.split('\n').slice(3).join('\n'));
  assert.doesNotMatch(await level(), /name: "Open risks"|icon: shield/);
  /* a table the tool writes after that still says the name and the icon the element has */
  project.content.doc(risks);
  await until(() => project.content.doc(risks) !== undefined, 'the table did not arrive');
  changed.rows.pop();
  await project.content.write(risks, changed);
  assert.equal(
    (await project.content.again(risks)).text.split('\n').slice(0, 4).join('\n'),
    now.split('\n').slice(0, 4).join('\n'),
  );
  assert.deepEqual(project.content.doc(risks), changed);
});

test('a Scribbles document is kept as the text of its own .adp: one file and one line of its level, and a stroke, a rename, an icon, a move and a delete are that file and that line', async () => {
  const { storage } = await page();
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
  const { item: sketch } = await project.solution.add(explore, 'scribbles');
  assert.equal(sketch.kind, 'scribbles');
  await project.solution.rename(sketch, 'Load curve');
  const head = `id: ${sketch.id}\nname: "Load curve"\nkind: adp/knowledge-scribbles@0.0.1\n`;
  assert.equal((await project.content.again(sketch)).text, head);
  assert.equal(
    await level(),
    before.replace('\ncanvas:\n', `\n  - { id: ${sketch.id}, file: load-curve.adp }\ncanvas:\n`),
    'one line more, the last of its children',
  );
  /* the tool is handed the drawing, and nothing of what identifies it */
  project.content.doc(sketch);
  await until(() => project.content.doc(sketch) !== undefined, 'the drawing did not arrive');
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
  const { item: group } = await project.solution.add(explore, 'group');
  await project.solution.rename(group, 'Sketches');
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
  await until(() => [...project.solution.all()].some(item => item.name === 'Load curve'), 'the drawing is not back');
  assert.equal((await project.content.again(named(project, 'Load curve'))).text, now);
});

test('a second page hears of a change once, and a write on what is no longer there is refused and read again', async () => {
  const one = await page();
  const two = await page(one.server);
  const schema = named(one.project, 'Meter reading');
  const theirs = named(two.project, 'Meter reading');
  one.project.content.doc(schema);
  two.project.content.doc(theirs);
  /* both are read from the service, which takes as long as it takes */
  await until(
    () => !!one.project.content.doc(schema) && !!two.project.content.doc(theirs),
    'the schema was not read on both pages',
  );
  const doc = structuredClone(one.project.content.doc<SchemaDocument>(schema)) as SchemaDocument;
  doc.fields[0][0] = 'meterNumber';
  await one.project.content.write(schema, doc);
  /* the second page is told of the change, and both of what git says of it then */
  await until(
    () => two.project.content.doc<SchemaDocument>(theirs)?.fields[0][0] === 'meterNumber',
    'the second page did not hear of the change',
  );
  await until(() => theirs.vcs === 'M', 'the schema does not show as changed in the second page');
  assert.ok(two.told() >= 1);

  /* the second page writes from what it read before a third change it has not heard of yet */
  const stale = structuredClone(two.project.content.doc<SchemaDocument>(theirs)) as SchemaDocument;
  const file = join(one.server.repository, 'examples', SCHEMA_FILE);
  await writeFile(file, (await readFile(file, 'utf8')).replace('meterNumber', 'meterId'));
  assert.equal((await refused(two.project.content.write(theirs, stale))).code, 'conflict');
  await until(() => two.project.content.doc(theirs) !== undefined, 'it is not read again');

  const added = await one.project.solution.add(named(one.project, 'Pipelines'), 'pipeline');
  await until(
    () => two.project.solution.byId(added.item.id)?.name === added.item.name,
    'the second page did not hear of the new item',
  );
});

test('a level keeps how it shows and where its cards are, for this person', async () => {
  const { project, server } = await page();
  const level = named(project, 'Sources');
  const card = level.children![0];
  await project.levels.setLayout(level, new Map([[card.id, { x: 12, y: 34 }]]));
  assert.deepEqual(level.own!.get(card.id), { x: 12, y: 34 });
  await project.levels.resetLayout(level);
  assert.equal(level.own, undefined);
  await project.levels.setView(level, 'files');
  assert.equal(level.mode, 'files');
  await project.levels.setShowAll(level, true);
  assert.equal(level.showAll, true);
  /* what is ignored is a file or a folder that is there */
  const folder = join(server.repository, 'examples/atlas-platform/ingestion/sources');
  await mkdir(join(folder, 'out/kept'), { recursive: true });
  for (const file of ['notes.txt', 'out/app.dll', 'out/kept/readme.txt']) await writeFile(join(folder, file), 'x\n');
  await project.git.setIgnored(level, 'notes.txt', true);
  assert.equal(project.git.ignores(level, 'notes.txt'), true);
  assert.equal(project.git.ignores(level, 'other.txt'), undefined);
  /* a file in a folder that is ignored is ignored with it (what .gitignore can say besides is real-ignore.test.ts's) */
  await project.git.setIgnored(level, 'out', true);
  assert.deepEqual(
    ['out/app.dll', 'out/kept/readme.txt', 'outside/app.dll', 'other/out/app.dll'].map(path =>
      project.git.ignores(level, path),
    ),
    [true, true, undefined, undefined],
  );
  await project.git.setIgnored(level, 'out', false);
  assert.equal(project.git.ignores(level, 'out/app.dll'), undefined);
});

test('the notes of a level show on its item, for the page that changed them and for a second page', async () => {
  const one = await page();
  const two = await page(one.server);
  /* the notes the example starts with, with a moment for when each was added */
  const root = one.project.solution.root;
  const [first] = root.notes!;
  assert.equal(first.author, 'Priya Nair');
  assert.ok(
    first.addedAt instanceof Date &&
      first.addedAt.getTime() < Date.now() &&
      first.text.includes('- [x] Outage map page'),
  );

  const level = named(one.project, 'Pipelines');
  const there = named(two.project, 'Pipelines');
  assert.equal(level.notes, undefined);
  const { note } = await one.project.levels.addNote(level, { x: 40, y: 50, width: 220, height: 150 }, 'green', 'Hello');
  assert.deepEqual(
    [note.x, note.y, note.width, note.height, note.colour, note.text, note.author],
    [40, 50, 220, 150, 'green', 'Hello', one.storage.identity.user.name],
  );
  await until(() => there.notes?.[0].id === note.id, 'the second page did not hear of the note');
  await until(() => level.vcs === 'M', 'the level does not show as changed');
  assert.ok(two.told() >= 1);

  await two.project.levels.changeNote(there, note.id, {
    text: '**Hello**',
    box: { x: 1, y: 2, width: 300, height: 200 },
  });
  await until(() => level.notes?.[0].text === '**Hello**', 'the first page did not hear of the note');
  assert.deepEqual(
    [level.notes![0].text, level.notes![0].x, level.notes![0].width, level.notes![0].colour],
    ['**Hello**', 1, 300, 'green'],
  );
  await one.project.levels.removeNote(level, note.id);
  assert.equal(level.notes, undefined);
  await one.project.history.undo();
  assert.equal(level.notes![0].text, '**Hello**');
});

test('a commit takes the chosen files and clears their marks, and what a push would send is read, rejected, updated and sent', async () => {
  const { project } = await page();
  const pipelines = named(project, 'Pipelines');
  await project.solution.add(pipelines, 'pipeline');
  assert.notEqual(project.history.undoLabel, '');
  const files = project.git.changes.flatMap(c => c.files.map(f => ({ item: c.item, file: f.file })));
  const keep = files.pop()!;
  assert.equal((await refused(project.git.commit('', files, false))).message, 'Write a commit message first.');
  const before = project.git.commits.length;
  assert.equal((await project.git.commit('Work', files, false)).message, `Committed ${files.length} files to develop`);
  assert.equal(project.git.commits.length, before + 1);
  assert.equal(project.git.commits[0].message, 'Work');
  assert.deepEqual(
    project.git.changes.map(c => c.item),
    [keep.item],
  );
  /* what a push would send is read before it goes: the commits, the newest first, each with its files */
  const going = await project.git.outgoing();
  assert.deepEqual(
    [going.branch, going.remote, going.remoteBranch, going.newBranch, going.protectedBranch],
    ['develop', 'origin', 'develop', false, false],
  );
  assert.equal(going.commits.length, project.git.ahead);
  assert.equal(going.commits[0].message, 'Work');
  assert.ok(going.commits[0].files.length > 0 && going.commits[0].files.every(file => file.path && file.vcs));
  assert.ok(going.commits.every(commit => commit.hash && commit.author && !Number.isNaN(commit.at.getTime())));
  /* the remote has more: the push is rejected, which the page answers with "Push Rejected" */
  const push = await refused(project.git.push());
  assert.deepEqual([push.code, push.actionLabel], [REJECTED, 'Update Project']);
  assert.equal(project.git.updateInfo, null);
  assert.match((await project.git.update('merge')).message, /^\d+ files? updated in 3 commits/);
  assert.equal(project.git.behind, 0);
  const info = project.git.updateInfo!;
  assert.ok(info.commits.length >= 3);
  assert.ok(info.commits.every(commit => commit.message && commit.author && !Number.isNaN(commit.at.getTime())));
  assert.ok(info.files.length > 0 && info.files.every(file => file.path && file.vcs));
  /* nothing came in: what the update before brought in stays until it is forgotten */
  assert.match((await project.git.update('rebase')).message, /^All files are up to date/);
  assert.ok(project.git.updateInfo);
  project.git.forgetUpdate();
  assert.equal(project.git.updateInfo, null);
  /* after the update the push goes, and nothing is left to push */
  assert.match((await project.git.push()).message, /^Pushed \d+ commits to origin\/develop$/);
  assert.deepEqual([project.git.ahead, (await project.git.outgoing()).commits.length], [0, 0]);
  /* the page shows what goes out before it pushes, so the storage has no step of its own for a push */
  assert.equal(project.action(PUSH_ACTION), null);
});

test('a branch is made, checked out, renamed, compared, merged, deleted and restored, and a second page sees it', async () => {
  const one = await page();
  const two = await page(one.server);
  const git = one.project.git;
  const of = (name: string) => git.refs.find(ref => ref.name === name);
  assert.deepEqual([git.branch, git.detached, git.recent], ['develop', false, []]);
  assert.deepEqual(
    [of('develop')!.upstream, of('develop')!.ahead, of('develop')!.behind],
    ['origin/develop', git.ahead, git.behind],
  );
  /* nothing is in the way of a checkout once what changed is committed */
  await git.commit(
    'Work',
    git.changes.flatMap(change => change.files.map(file => ({ item: change.item, file: file.file }))),
    false,
  );
  /* made where what is checked out is, and checked out where that is asked */
  assert.equal((await git.createBranch('features/spike', '', true)).message, 'Branch features/spike was created');
  assert.deepEqual([git.branch, git.recent, git.upstream], ['features/spike', ['develop'], '']);
  assert.equal(of('features/spike')!.hash, of('develop')!.hash);
  await until(() => two.project.git.branch === 'features/spike', 'the second page does not hear of the checkout');
  assert.deepEqual([two.project.git.branch, two.project.git.recent], ['features/spike', ['develop']]);
  /* made at another branch, and not checked out */
  assert.equal((await git.createBranch('trial', 'origin/develop')).message, 'Branch trial was created');
  assert.deepEqual(
    [git.branch, of('trial')!.hash, of('trial')!.upstream],
    ['features/spike', of('origin/develop')!.hash, ''],
  );
  assert.match((await refused(git.createBranch('trial'))).message, /a branch named 'trial' already exists/);
  assert.equal((await git.renameBranch('trial', 'attempt')).message, 'Renamed trial to attempt');
  assert.deepEqual([of('trial'), of('attempt')!.kind], [undefined, 'local']);
  /* a tag is checked out with no branch, and shows as itself */
  assert.equal((await git.checkout('v0.8.0')).message, 'Checked out v0.8.0');
  assert.deepEqual([git.branch, git.detached, git.recent], ['v0.8.0', true, ['features/spike', 'develop']]);
  assert.equal((await git.checkout('develop')).message, 'Checked out develop');
  assert.deepEqual([git.branch, git.detached, git.upstream], ['develop', false, 'origin/develop']);
  /* beside what is checked out: what each has that the other has not, and nothing of the other's after a merge */
  const other = 'origin/features/outage-map';
  const beside = await git.compare(other);
  assert.deepEqual([beside.theirs.length, beside.ours.length], [2, 4]);
  assert.ok(beside.theirs.every(commit => commit.hash && commit.message && !Number.isNaN(commit.at.getTime())));
  assert.equal((await git.merge(other)).message, `Merged ${other} into develop`);
  assert.deepEqual((await git.compare(other)).theirs, []);
  assert.equal((await git.merge(other)).message, 'Already up to date');
  assert.equal((await git.rebase(other)).message, `develop is up to date with ${other}`);
  /* deleted with the commit it was at, which is where it is restored */
  const was = of('attempt')!.hash;
  const deleted = await git.deleteBranch('attempt');
  assert.deepEqual([deleted.hash.slice(0, was.length), of('attempt')], [was, undefined]);
  await git.createBranch('attempt', deleted.hash);
  assert.equal(of('attempt')!.hash, was);
  assert.equal((await refused(git.deleteBranch('develop'))).code, 'invalid');
});

test('the log is kept to what is asked, and a commit is read, cherry-picked and reset to, which a second page sees', async () => {
  const one = await page();
  const two = await page(one.server);
  const git = one.project.git;
  const said = (): string[] => git.commits.map(commit => commit.hash);
  const whole = said();
  const by = new Map(git.commits.map(commit => [commit.hash, commit]));
  const kept = (holds: (commit: Commit) => boolean, of = whole): string[] => of.filter(hash => holds(by.get(hash)!));
  /* the last commit of the examples is the build's, made of what the examples hold, so its hash changes with them */
  const head = whole[0];
  /* origin/develop: the merge of the outage map */
  /* the commits by their subject: their hashes are made from what the examples hold, so they change with them */
  const subject = (text: string): string =>
    git.commits.find(commit => commit.message.split('\n', 1)[0] === text)?.hash ?? text;
  const tune = subject('Tune load forecast model and add the 2025 backtest');
  const weather = subject('Add weather enrichment pipeline');
  const assets = subject('Model the asset hierarchy in the ontology');
  const release = subject('Release 0.8.0');
  const pipelines = subject('Add staging and production release pipelines');
  const bind = subject('Bind outage table to the Grid topology ontology');
  const conformance = subject('Add ontology conformance procedure');
  const merged = git.commits.find(commit => commit.message.startsWith('Merge pull request #214'))?.hash ?? '';
  assert.deepEqual([whole.length, git.more, /^[0-9a-f]{7}$/.test(head)], [13, false, true]);
  assert.ok(git.commits.every(commit => commit.full.startsWith(commit.hash) && !commit.committer));

  /* kept to a branch, an author, a text and the last days; asked for what it is kept to already, nothing is read */
  await git.keepLogTo({ branch: 'features/load-forecast', author: '', text: '', days: 0 });
  const forecast = said();
  assert.deepEqual(forecast, [tune, weather, assets, release, pipelines]);
  assert.equal(git.keepLogTo({ branch: 'features/load-forecast', author: '', text: '', days: 0 }), null);
  await git.keepLogTo({ branch: 'features/load-forecast', author: 'mei', text: '', days: 0 });
  assert.deepEqual(said(), [tune, assets]);
  await git.keepLogTo({ branch: '', author: '', text: 'ONTOLOGY', days: 0 });
  assert.deepEqual(said(), [bind, conformance, assets]);
  await git.keepLogTo({ branch: '', author: '', text: 'outage', days: 0 });
  assert.deepEqual(
    said(),
    kept(commit => /outage/i.test(commit.message)),
  );
  assert.equal(said().length, 3);
  /* the examples' commits are of fixed days, which are behind us */
  await git.keepLogTo({ branch: '', author: '', text: '', days: 1 });
  assert.deepEqual(said(), []);
  await git.keepLogTo({ branch: '', author: '', text: '', days: 36500 });
  assert.deepEqual(said(), whole);
  /* a branch that is not there has an empty log */
  await git.keepLogTo({ branch: 'gone', author: '', text: '', days: 0 });
  assert.deepEqual([said(), git.more], [[], false]);
  /* asked twice in a row, the log is what was asked for last, whichever answer comes first */
  const first = git.keepLogTo({ branch: '', author: 'priya', text: '', days: 0 });
  const second = git.keepLogTo({ branch: '', author: 'mei', text: '', days: 0 });
  await Promise.all([first, second]);
  assert.ok(git.commits.length > 0 && git.commits.every(commit => commit.author === 'Mei Tanaka'));
  /* a branch that moves leaves the log kept to what it was kept to */
  await git.createBranch('spike', '', true);
  assert.ok(git.commits.length > 0 && git.commits.every(commit => commit.author === 'Mei Tanaka'));
  await git.checkout('develop');
  await git.deleteBranch('spike');
  await git.keepLogTo({ branch: '', author: '', text: '', days: 0 });
  assert.deepEqual(said(), whole);
  /* The log of every repository is another one than that of the project's own, and is read as such: the commits of
     the project's own, and after them what each link has, which here is the one repository as its link sees it. */
  await git.keepLogTo({ every: true, branch: '', author: '', text: '', days: 0 });
  assert.deepEqual(
    kept(() => true, said().slice(0, whole.length)),
    whole,
  );
  assert.deepEqual(
    git.commits.map(commit => !!commit.root),
    [...whole.map(() => false), true, true, true, true],
  );
  assert.equal(git.keepLogTo({ every: true, branch: '', author: '', text: '', days: 0 }), null);
  const back = git.keepLogTo({ branch: '', author: '', text: '', days: 0 });
  assert.ok(back);
  await back;

  /* a commit by itself: its files with the items they are of, and the branches that have it */
  const read = await git.readCommit(bind);
  assert.deepEqual(
    [read.hash, read.message, read.author, read.branches],
    [
      bind,
      'Bind outage table to the Grid topology ontology',
      'Priya Nair',
      ['origin/develop', 'origin/features/outage-map'],
    ],
  );
  assert.deepEqual(
    read.files.map(file => [file.item?.name, file.vcs, file.path]),
    [['Portal outage', 'M', 'documentation/runbooks/portal-outage.md']],
  );
  /* of a commit with many files the first ones are read, and it says how many it has */
  const many = await git.readCommit(pipelines);
  const few = await git.readCommit(pipelines, 2);
  assert.ok(many.fileCount > 2);
  assert.deepEqual([few.files.length, few.fileCount], [2, many.fileCount]);
  assert.equal((await refused(git.readCommit('nope'))).message, '"nope" is not a commit.');

  /* cherry-picked, by who made it, committed by the person, once what changed is committed */
  await git.commit(
    'Work',
    git.changes.flatMap(change => change.files.map(file => ({ item: change.item, file: file.file }))),
    false,
  );
  const work = git.commits[0].hash;
  assert.match((await git.cherryPick(bind)).message, new RegExp(`^Cherry-pick successful: ${bind} `));
  assert.deepEqual(
    [git.commits.length, git.commits[0].author, git.commits[0].committer, git.commits[0].parents, git.ahead],
    [15, 'Priya Nair', one.storage.identity.user.name, [work], 3],
  );
  const picked = git.commits[0].hash;
  await until(() => two.project.git.commits[0].hash === picked, 'the second page did not hear of the commit');
  assert.deepEqual(
    [(await git.readCommit(picked)).committer, (await git.readCommit(bind)).committer],
    [one.storage.identity.user.name, ''],
  );
  /* reset: the branch is at the commit, and what was on top of it is gone from the log */
  assert.equal((await git.reset(head, 'mixed')).message, `Reset develop to ${head}`);
  assert.deepEqual([said().includes(picked), said().includes(work), git.ahead, git.behind], [false, false, 1, 3]);
  assert.ok(git.changes.length > 0);
  await git.reset(head, 'hard');
  assert.equal(git.changes.length, 0);
  await git.reset(merged, 'soft');
  assert.deepEqual([git.ahead, git.behind, said()[0]], [0, 0, merged]);
  await until(() => two.project.git.commits[0].hash === merged, 'the second page did not hear of the reset');
});

test('validation and runs answer in words, and the window keeps its state', async () => {
  const one = await page();
  assert.match((await one.project.status.validate()).message, /^Read \d+ items again: 2 errors, 3 warnings$/);
  assert.match((await one.project.status.run(named(one.project, 'Pipeline regression'))).message, / queued on /);
  assert.match((await one.project.status.run(one.project.status.defaultRun!, true)).message, / started$/);
  const state = {
    ...one.project.workbench.state,
    selectedId: named(one.project, 'Pipelines').id,
    commitMessage: 'Half a message',
  };
  one.project.workbench.keepSoon(() => state);
  one.project.workbench.keepNow();
  await soon(100);
  const two = await page(one.server);
  assert.equal(two.project.workbench.state.selectedId, state.selectedId);
  assert.equal(two.project.workbench.state.commitMessage, 'Half a message');
});

test('in a storage that holds nothing yet a project is made to work in', async () => {
  const { storage } = await (await fresh('nothing')).storage('icons');
  await storage.projects.create({ name: 'Nothing yet', sizeId: 'console', optionIds: [], recipeIds: [] });
  assert.equal(storage.projects.list.length, 1);
  const project = await opened(storage, storage.projects.list[0].id);
  const root = project.solution.root;
  assert.equal(project.status.problems.length, 0);
  const made = await project.solution.add(root, 'group');
  assert.equal(root.children!.at(-1), made.item);
  const doc = await project.solution.add(made.item, 'doc');
  project.content.doc(doc.item);
  await until(() => project.content.doc(doc.item) != null, 'the new document did not arrive');
  /* a new Markdown document starts with its name as a heading (spec 107) */
  assert.equal(project.content.doc(doc.item), '# New Markdown document\n\nStart writing here.\n');
  await project.content.write(doc.item, 'First words\n');
  assert.equal(project.content.doc(doc.item), 'First words\n');
});

test('a component of the project is made of TypeScript files that each have their text, and a page says which of its sections is that component', async () => {
  const { storage, project } = await page();
  const component = named(project, 'Live outage map');
  assert.equal(storage.catalogue.kind(component.kind).label, 'TypeScript component');
  /* it is a project of its own in a folder of the repository the project is in, linked in at a branch */
  assert.ok(
    component.link!.repo === '.' &&
      component.link!.root === 'examples/components/outage-map' &&
      component.link!.ref === 'develop' &&
      component.link!.refs.includes('develop') &&
      component.link!.refs.includes('v0.8.0'),
  );
  assert.ok(
    named(project, 'Components').accepts!.includes(component.kind) && component.accepts!.includes('typescript'),
    'a TypeScript component cannot be added where this one is, or takes no TypeScript files',
  );
  /* what it is made of: items for its source files, with the files beside them that a package has */
  const below = (x: Item): Item[] => [x, ...(x.children ?? []).flatMap(below)];
  const parts = below(component);
  const sources = parts.filter(x => x.kind === 'typescript');
  assert.ok(
    sources.some(x => x.file!.endsWith('.ts')) &&
      sources.some(x => x.file!.endsWith('.tsx')) &&
      sources.some(x => x.file!.endsWith('.test.tsx')),
    'the component has no .ts, .tsx or test file',
  );
  assert.ok(
    ['package.json', 'tsconfig.json', 'README.md'].every(f => component.files!.includes(f)) &&
      parts.some(x => x.files?.some(f => f.endsWith('.css'))),
    'the component has no package, TypeScript settings, readme or style sheet',
  );
  for (const x of sources) project.content.text(x);
  const files = parts.flatMap(x => [...(x.files ?? []), ...(x.ignoredFiles ?? [])].map((f): [Item, string] => [x, f]));
  for (const [x, f] of files) project.content.file(x, f);
  await soon(400);
  for (const x of sources)
    assert.ok(
      project.content.text(x)!.length > 100 && /\b(import|export)\b/.test(project.content.text(x)!),
      `${x.file} has no TypeScript in it`,
    );
  for (const [x, f] of files)
    assert.ok(!project.content.file(x, f)!.text!.includes('Stored form of'), `${f} has no text of its own`);
  /* the page that shows it: its section is the component, by its id, and the components a page can use have it */
  const shows = named(project, 'Outage map');
  const home = named(project, 'Home');
  project.content.doc(shows);
  project.content.doc(home);
  await soon(400);
  const doc = project.content.doc<PageDocument>(shows)!;
  const own = doc.sections.filter(s => s.component);
  assert.deepEqual(
    own.map(s => [s.name, s.component, s.type]),
    [['Live outage map', component.id, 'map']],
  );
  assert.ok(doc.components.includes('Live outage map') && doc.components.includes('Header'));
  assert.ok(
    project.content.doc<PageDocument>(home)!.sections.every(s => !s.component),
    'a page that does not show the component says it does',
  );
});

/* the three files of a web page as the storage shows them, each to the line end a file ends in */
const PAGE_FILES = ['.adp', 'page.html', 'page.css'];
async function filesOfPage(project: ProjectStorage, item: Item): Promise<Record<string, string>> {
  await until(
    () => PAGE_FILES.every(file => project.content.file(item, file) !== undefined),
    'a file of the page did not arrive',
  );
  /* the settings of a folder are given with their line end, and any other file without */
  const whole = (text: string): string => (text.endsWith('\n') ? text : text + '\n');
  return Object.fromEntries(PAGE_FILES.map(file => [file, whole(project.content.file(item, file)!.text ?? '')]));
}
const changedOf = (project: ProjectStorage, item: Item): string[] =>
  project.git.changes.filter(change => change.item === item).flatMap(change => change.files.map(file => file.file));

test('a web page shows as its three files, written from its document, and a change of it is one write, one step of Undo and the lines that changed', async () => {
  const { project } = await page();
  const home = named(project, 'Home');
  const kept = (file: string): string => fs.readFileSync(`examples/atlas-platform/portal/pages/home/${file}`, 'utf8');
  const start = await filesOfPage(project, home);
  for (const file of PAGE_FILES) assert.equal(start[file], kept(file), file);
  assert.deepEqual(changedOf(project, home), []);

  /* a section is added, as the Toolbox adds one: second, with an id made of its name */
  project.content.doc(home);
  await soon(400);
  const doc = structuredClone(project.content.doc<PageDocument>(home)!) as PageDocument;
  const id = sectionIdOf('Card grid', doc);
  assert.equal(id, 'card-grid');
  const element = `<section id="${id}"><div>Card grid</div></section>`;
  doc.sections.splice(1, 0, {
    id,
    type: 'drop',
    name: 'Card grid',
    html: element,
    binding: 'Static',
    refresh: 'On load',
  });
  await project.content.write(home, doc);
  assert.equal(project.history.undoLabel, 'Edit Home');

  const lines = (text: string): string[] => text.split('\n');
  const now = await filesOfPage(project, home);
  /* page.html has one line more, the element of the section, after the first section */
  const at = lines(start['page.html']).findIndex(line => line.startsWith('<section ')) + 1;
  assert.deepEqual(lines(now['page.html']), lines(start['page.html']).toSpliced(at, 0, element));
  /* its .adp has one line more, the line of the section, at the same place among the lines */
  const first = lines(start['.adp']).indexOf('sections:') + 2;
  assert.deepEqual(
    lines(now['.adp']),
    lines(start['.adp']).toSpliced(
      first,
      0,
      '  - { id: card-grid, name: "Card grid", type: drop, binding: "Static", refresh: "On load" }',
    ),
  );
  assert.equal(now['page.css'], start['page.css']);
  /* and those two files are what git shows as changed, each with the line that was added */
  await until(() => changedOf(project, home).length === 2, 'two files of the page do not show as changed');
  assert.deepEqual(changedOf(project, home).sort(), ['.adp', 'page.html']);
  const shown = await project.git.diff({ item: home, file: 'page.html' });
  assert.equal(shown.before, start['page.html']);
  assert.equal(shown.after, now['page.html']);

  /* a second section of that name has another id, and a change of what a section is bound to is a change of the .adp
     alone */
  const again = structuredClone(project.content.doc<PageDocument>(home)!) as PageDocument;
  assert.equal(sectionIdOf('Card grid', again), 'card-grid-2');
  await project.history.undo();
  await until(() => changedOf(project, home).length === 0, 'the page still shows as changed');
  assert.deepEqual(await filesOfPage(project, home), start);
  await until(
    () => project.content.doc<PageDocument>(home)?.sections.length === doc.sections.length - 1,
    'the document of the page was not read again',
  );
  const bound = structuredClone(project.content.doc<PageDocument>(home)!) as PageDocument;
  bound.sections[0].refresh = 'Every 60 s';
  await project.content.write(home, bound);
  await until(() => changedOf(project, home).length === 1, 'one file of the page does not show as changed');
  assert.deepEqual(changedOf(project, home), ['.adp']);
  const after = await filesOfPage(project, home);
  assert.equal(after['page.html'], start['page.html']);
  assert.notEqual(after['.adp'], start['.adp']);
});
