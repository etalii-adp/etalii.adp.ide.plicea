/* The stores, as a page uses them: what they read, that a command shows in the views a page already holds, and that a
   second page hears of it. */
import { leading, nth, present } from '../../src/core/platform/present';
import '../support/with-test-tools';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { PUSH_ACTION, REJECTED } from '../../src/core/storage';
import type { Backend } from '../../src/core/storage/backend';
import type { Commit, Note } from '../../src/core/storage/views';
import { named, opened, refused, soon } from './support';
import { fresh, NOTES, page, until, withNotes } from '../support/stores';
import type { TestNoteDocument } from '../support/tools/test-note/0.0.1/document';
import { insideOf } from '../support/stand-in';

test('a project opens with its hierarchy, and every store says something about its items', async () => {
  const { storage, project } = await page();
  const root = project.solution.root;
  assert.equal(root.parent, null);
  assert.ok(
    present(root.children, 'root.children').length > 5 &&
      present(root.children, 'root.children').every(k => k.parent === root),
  );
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

/* a page whose storage answers what git says only once it is let, or refuses it */
async function heldGit() {
  const { storage } = await (await fresh()).storage();
  const { backend } = insideOf<{ link: { backend: Backend } }>(storage).link;
  const call = backend.call.bind(backend) as (...given: unknown[]) => Promise<unknown>;
  let answer!: (how: 'let' | 'refuse') => void;
  const held = new Promise<'let' | 'refuse'>(done => (answer = done));
  backend.call = (async (...given: unknown[]) => {
    const { name, parent } = given[0] as { name: string; parent: { name: string } };
    if (parent.name === 'Git' && (await held) === 'refuse' && name === 'Read') {
      throw new Error('git is away');
    }
    return call(...given);
  }) as Backend['call'];
  return { storage, answer };
}

test('a project opens before git said anything, and what git says shows once it is there', async () => {
  const { storage, answer } = await heldGit();
  const applied: string[] = [];
  storage.onApplied(store => applied.push(store));
  /* neither opening it nor what a page waits for before it draws waits for git longer than a moment */
  const project = await storage.open(storage.projects.lastOpenedId, false);
  await project.settled();
  assert.ok(present(project.solution.root.children, 'project.solution.root.children').length > 5);
  assert.equal(project.git.known, false);
  assert.match(project.git.unavailable, /^Reading what git says/);
  assert.deepEqual([project.git.branch, project.git.commits.length], ['', 0]);

  applied.length = 0;
  answer('let');
  await project.gitRead;
  assert.equal(project.git.known, true);
  assert.equal(project.git.unavailable, '');
  assert.ok(project.git.branch && project.git.refs.length && project.git.commits.length > 10);
  assert.ok(applied.includes('Git'), 'the parts that show git were not told of it');
});

test('a git that answers soon has answered when the project is open, so that the page is drawn once with it', async () => {
  const world = await fresh();
  /* what git says is kept from a first page, and given to the second one after a few hundredths of a second: git itself may start slowly here */
  const said = new Map<string, unknown>();
  const paged = async () => {
    const { storage } = await world.storage();
    const { backend } = insideOf<{ link: { backend: Backend } }>(storage).link;
    const call = backend.call.bind(backend) as (...given: unknown[]) => Promise<unknown>;
    backend.call = (async (...given: unknown[]) => {
      const { name, parent } = given[0] as { name: string; parent: { name: string } };
      if (parent.name !== 'Git') {
        return call(...given);
      }
      if (!said.has(name)) {
        said.set(name, await call(...given));
      } else {
        await new Promise(done => setTimeout(done, 40));
      }
      return said.get(name);
    }) as Backend['call'];
    return storage;
  };
  const first = await paged();
  await first.open(first.projects.lastOpenedId);
  /* the page waits for git a fifth of a second, which a busy runner may hold it up for by itself: of a few pages one has it all */
  let commits = 0;
  for (let page = 0; page < 5 && !commits; page++) {
    const storage = await paged();
    const project = await storage.open(storage.projects.lastOpenedId, false);
    commits = project.git.known ? project.git.commits.length : 0;
  }
  assert.ok(commits > 10);
});

test('a project opens where what git says cannot be read, and says why', async () => {
  const { storage, answer } = await heldGit();
  const project = await storage.open(storage.projects.lastOpenedId, false);
  answer('refuse');
  await assert.rejects(project.gitRead, /git is away/);
  assert.equal(project.git.known, false);
  assert.equal(project.git.unavailable, 'git is away');
});

test('an item that is deleted and brought back by Undo is the same object, where it was', async () => {
  const { project } = await page();
  const x = named(project, 'Weather enrichment');
  const parent = present(x.parent, 'x.parent');
  const at = present(parent.children, 'parent.children').indexOf(x);
  const done = await project.solution.remove(x);
  assert.equal(done.message, 'Deleted Weather enrichment');
  assert.ok(!project.solution.has(x) && !present(parent.children, 'parent.children').includes(x));
  assert.equal(project.history.undoLabel, 'Delete Weather enrichment');
  await project.history.undo(done.undo);
  assert.ok(project.solution.has(x));
  assert.equal(present(parent.children, 'parent.children').indexOf(x), at);
  assert.equal(project.solution.byId(x.id), x);
  assert.equal(project.history.redoLabel, 'Delete Weather enrichment');
  await project.history.redo();
  assert.ok(!project.solution.has(x));
});

test('adding and renaming show in the views, and a name that is taken is refused', async () => {
  const { project } = await page();
  const pipelines = named(project, 'Pipelines');
  const count = present(pipelines.children, 'pipelines.children').length;
  const made = await project.solution.add(pipelines, 'data-pipeline');
  assert.equal(present(pipelines.children, 'pipelines.children').at(-1), made.item);
  assert.equal(present(pipelines.children, 'pipelines.children').length, count + 1);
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
  const { project } = await page(await withNotes());
  const notes = named(project, 'Readings');
  let arrived = 0;
  project.content.onArrive(() => {
    arrived++;
  });
  assert.equal(project.content.doc<TestNoteDocument>(notes), undefined);
  await until(() => arrived === 1, 'the document did not arrive');
  const read = present(project.content.doc<TestNoteDocument>(notes), 'the one asked of project');
  assert.ok(read.objects.length > 3);
  const doc = structuredClone(read) as TestNoteDocument;
  doc.objects[0] = { id: 'n0', text: 'meterNumber' };
  await project.content.write(notes, doc);
  assert.equal(
    nth(present(project.content.doc<TestNoteDocument>(notes), 'the one asked of project').objects, 0).text,
    'meterNumber',
  );
  await until(() => notes.vcs === 'M', 'the note does not show as changed');
  await project.history.undo();
  await until(
    () => project.content.doc<TestNoteDocument>(notes)?.objects[0]?.text === nth(read.objects, 0).text,
    'what was written was not taken back',
  );
});

test('a document that changes while it is first read shows as it is after the change', async () => {
  const one = await page(await withNotes());
  const two = await page(one.server);
  const notes = named(one.project, 'Readings');
  const theirs = named(two.project, 'Readings');
  one.project.content.doc(notes);
  await until(() => !!one.project.content.doc(notes), 'the note was not read');

  /* the answer of the second page's first read, from before the change, comes after the change was told */
  const { backend } = insideOf<{ link: { backend: Backend } }>(two.storage).link;
  const call = backend.call.bind(backend) as (...given: unknown[]) => Promise<unknown>;
  let answer!: () => void;
  const held = new Promise<void>(done => (answer = done));
  let reads = 0;
  backend.call = (async (...given: unknown[]) => {
    const { name, parent } = given[0] as { name: string; parent: { name: string } };
    const said = await call(...given);
    if (parent.name === 'Content' && name === 'Read' && ++reads === 1) {
      await held;
    }
    return said;
  }) as Backend['call'];
  assert.equal(two.project.content.doc(theirs), undefined);
  await until(() => reads === 1, 'the note was not asked for');

  const doc = structuredClone(
    present(one.project.content.doc<TestNoteDocument>(notes), 'the one asked of one'),
  ) as TestNoteDocument;
  doc.objects[0] = { id: 'n0', text: 'changed meanwhile' };
  const before = two.project.content.revision;
  await one.project.content.write(notes, doc);
  await until(() => two.project.content.revision > before, 'the second page was not told of the change');
  answer();
  await until(() => !!two.project.content.doc(theirs), 'the note was not read on the second page');
  assert.equal(
    nth(present(two.project.content.doc<TestNoteDocument>(theirs), 'the one asked of two').objects, 0).text,
    'changed meanwhile',
  );
});

test('a second page hears of a change once, and a write on what is no longer there is refused and read again', async () => {
  const one = await page(await withNotes());
  const two = await page(one.server);
  const notes = named(one.project, 'Readings');
  const theirs = named(two.project, 'Readings');
  one.project.content.doc(notes);
  two.project.content.doc(theirs);
  /* both are read from the service, which takes as long as it takes */
  await until(
    () => !!one.project.content.doc(notes) && !!two.project.content.doc(theirs),
    'the note was not read on both pages',
  );
  const doc = structuredClone(one.project.content.doc<TestNoteDocument>(notes)) as TestNoteDocument;
  doc.objects[0] = { id: 'n0', text: 'meterNumber' };
  await one.project.content.write(notes, doc);
  /* the second page is told of the change, and both of what git says of it then */
  await until(
    () => two.project.content.doc<TestNoteDocument>(theirs)?.objects[0]?.text === 'meterNumber',
    'the second page did not hear of the change',
  );
  await until(() => theirs.vcs === 'M', 'the note does not show as changed in the second page');
  assert.ok(two.told() >= 1);

  /* the second page writes from what it read before a third change it has not heard of yet */
  const stale = structuredClone(two.project.content.doc<TestNoteDocument>(theirs)) as TestNoteDocument;
  const file = join(one.server.repository, 'examples', NOTES);
  await writeFile(file, (await readFile(file, 'utf8')).replace('meterNumber', 'meterId'));
  assert.equal((await refused(two.project.content.write(theirs, stale))).code, 'conflict');
  await until(() => two.project.content.doc(theirs) !== undefined, 'it is not read again');

  const added = await one.project.solution.add(named(one.project, 'Pipelines'), 'data-pipeline');
  await until(
    () => two.project.solution.byId(added.item.id)?.name === added.item.name,
    'the second page did not hear of the new item',
  );
});

test('a level keeps how it shows and where its cards are, for this person', async () => {
  const { project, server } = await page();
  const level = named(project, 'Sources');
  const card = nth(present(level.children, 'level.children'), 0);
  await project.levels.setLayout(level, new Map([[card.id, { x: 12, y: 34 }]]));
  assert.deepEqual(present(level.own, 'level.own').get(card.id), { x: 12, y: 34 });
  await project.levels.resetLayout(level);
  assert.equal(level.own, undefined);
  await project.levels.setView(level, 'files');
  assert.equal(level.mode, 'files');
  await project.levels.setShowAll(level, true);
  assert.equal(level.showAll, true);
  /* what is ignored is a file or a folder that is there */
  const folder = join(server.repository, 'examples/atlas-platform/ingestion/sources');
  await mkdir(join(folder, 'out/kept'), { recursive: true });
  for (const file of ['notes.txt', 'out/app.dll', 'out/kept/readme.txt']) {
    await writeFile(join(folder, file), 'x\n');
  }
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
  const [first] = leading(present(root.notes, 'root.notes'), 1);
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
  await until(() => there.notes?.[0]?.id === note.id, 'the second page did not hear of the note');
  await until(() => level.vcs === 'M', 'the level does not show as changed');
  assert.ok(two.told() >= 1);

  await two.project.levels.changeNote(there, note.id, {
    text: '**Hello**',
    box: { x: 1, y: 2, width: 300, height: 200 },
  });
  await until(() => level.notes?.[0]?.text === '**Hello**', 'the first page did not hear of the note');
  /* read each time anew, since what is on the level changes between */
  const noteNow = (): Note => nth(present(level.notes, 'the notes of the level'), 0);
  assert.deepEqual([noteNow().text, noteNow().x, noteNow().width, noteNow().colour], ['**Hello**', 1, 300, 'green']);
  await one.project.levels.removeNote(level, note.id);
  assert.equal(level.notes, undefined);
  await one.project.history.undo();
  assert.equal(noteNow().text, '**Hello**');
});

test('a commit takes the chosen files and clears their marks, and what a push would send is read, rejected, updated and sent', async () => {
  const { project } = await page();
  const pipelines = named(project, 'Pipelines');
  await project.solution.add(pipelines, 'data-pipeline');
  assert.notEqual(project.history.undoLabel, '');
  const files = project.git.changes.flatMap(c => c.files.map(f => ({ item: c.item, file: f.file })));
  const keep = present(files.pop(), 'files.pop()');
  assert.equal((await refused(project.git.commit('', files, false))).message, 'Write a commit message first.');
  const before = project.git.commits.length;
  assert.equal((await project.git.commit('Work', files, false)).message, `Committed ${files.length} files to develop`);
  assert.equal(project.git.commits.length, before + 1);
  assert.equal(nth(project.git.commits, 0).message, 'Work');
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
  assert.equal(nth(going.commits, 0).message, 'Work');
  assert.ok(nth(going.commits, 0).files.length > 0 && nth(going.commits, 0).files.every(file => file.path && file.vcs));
  assert.ok(going.commits.every(commit => commit.hash && commit.author && !Number.isNaN(commit.at.getTime())));
  /* the remote has more: the push is rejected, which the page answers with "Push Rejected" */
  const push = await refused(project.git.push());
  assert.deepEqual([push.code, push.actionLabel], [REJECTED, 'Update Project']);
  const cameIn = (): typeof project.git.updateInfo => project.git.updateInfo;
  assert.equal(cameIn(), null);
  assert.match((await project.git.update('merge')).message, /^\d+ files? updated in 3 commits/);
  assert.equal(project.git.behind, 0);
  const info = present(cameIn(), 'what the update brought in');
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
    [
      present(of('develop'), "of('develop')").upstream,
      present(of('develop'), "of('develop')").ahead,
      present(of('develop'), "of('develop')").behind,
    ],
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
  assert.equal(
    present(of('features/spike'), "of('features/spike')").hash,
    present(of('develop'), "of('develop')").hash,
  );
  await until(() => two.project.git.branch === 'features/spike', 'the second page does not hear of the checkout');
  assert.deepEqual([two.project.git.branch, two.project.git.recent], ['features/spike', ['develop']]);
  /* made at another branch, and not checked out */
  assert.equal((await git.createBranch('trial', 'origin/develop')).message, 'Branch trial was created');
  assert.deepEqual(
    [git.branch, present(of('trial'), "of('trial')").hash, present(of('trial'), "of('trial')").upstream],
    ['features/spike', present(of('origin/develop'), "of('origin/develop')").hash, ''],
  );
  assert.match((await refused(git.createBranch('trial'))).message, /a branch named 'trial' already exists/);
  assert.equal((await git.renameBranch('trial', 'attempt')).message, 'Renamed trial to attempt');
  assert.deepEqual([of('trial'), present(of('attempt'), "of('attempt')").kind], [undefined, 'local']);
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
  const was = present(of('attempt'), "of('attempt')").hash;
  const deleted = await git.deleteBranch('attempt');
  assert.deepEqual([deleted.hash.slice(0, was.length), of('attempt')], [was, undefined]);
  await git.createBranch('attempt', deleted.hash);
  assert.equal(present(of('attempt'), "of('attempt')").hash, was);
  assert.equal((await refused(git.deleteBranch('develop'))).code, 'invalid');
});

test('the log is kept to what is asked, and a commit is read, cherry-picked and reset to, which a second page sees', async () => {
  const one = await page();
  const two = await page(one.server);
  const git = one.project.git;
  const said = (): string[] => git.commits.map(commit => commit.hash);
  const whole = said();
  const by = new Map(git.commits.map(commit => [commit.hash, commit]));
  const kept = (holds: (commit: Commit) => boolean, of = whole): string[] =>
    of.filter(hash => holds(present(by.get(hash), 'by.get(hash)')));
  /* the last commit of the examples is the build's, made of what the examples hold, so its hash changes with them */
  const head = nth(whole, 0);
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
    [...whole.map(() => false), ...Array.from({ length: 10 }, () => true)],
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
  const work = nth(git.commits, 0).hash;
  assert.match((await git.cherryPick(bind)).message, new RegExp(`^Cherry-pick successful: ${bind} `));
  assert.deepEqual(
    [
      git.commits.length,
      nth(git.commits, 0).author,
      nth(git.commits, 0).committer,
      nth(git.commits, 0).parents,
      git.ahead,
    ],
    [15, 'Priya Nair', one.storage.identity.user.name, [work], 3],
  );
  const picked = nth(git.commits, 0).hash;
  await until(() => nth(two.project.git.commits, 0).hash === picked, 'the second page did not hear of the commit');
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
  await until(() => nth(two.project.git.commits, 0).hash === merged, 'the second page did not hear of the reset');
});

test('validation and runs answer in words, and the window keeps its state', async () => {
  const one = await page();
  assert.match((await one.project.status.validate()).message, /^Read \d+ items again: 2 errors, 3 warnings$/);
  assert.match((await one.project.status.run(named(one.project, 'Pipeline regression'))).message, / queued on /);
  assert.match(
    (await one.project.status.run(present(one.project.status.defaultRun, 'one.project.status.defaultRun'), true))
      .message,
    / started$/,
  );
  const state = {
    ...one.project.workbench.state,
    selectedId: named(one.project, 'Pipelines').id,
    commitMessage: 'Half a message',
  };
  one.project.workbench.keepSoon(() => state);
  one.project.workbench.keepNow();
  /* the window's state is written a moment after it is kept, later on a busy computer: a page opened before then reads
     what was there before, so a page is opened again until the write is in */
  let two = await page(one.server);
  for (
    const by = Date.now() + 10_000;
    two.project.workbench.state.selectedId !== state.selectedId && Date.now() < by;
  ) {
    await soon(100);
    two = await page(one.server);
  }
  assert.equal(two.project.workbench.state.selectedId, state.selectedId);
  assert.equal(two.project.workbench.state.commitMessage, 'Half a message');
});

test('in a storage that holds nothing yet a project is made to work in', async () => {
  const { storage } = await (await fresh('nothing')).storage('icons');
  await storage.projects.create({ name: 'Nothing yet', sizeId: 'console', optionIds: [], recipeIds: [] });
  assert.equal(storage.projects.list.length, 1);
  const project = await opened(storage, nth(storage.projects.list, 0).id);
  const root = project.solution.root;
  assert.equal(project.status.problems.length, 0);
  const made = await project.solution.add(root, 'structure-group');
  assert.equal(present(root.children, 'root.children').at(-1), made.item);
  const doc = await project.solution.add(made.item, 'document-markdown');
  project.content.doc(doc.item);
  await until(() => project.content.doc(doc.item) != null, 'the new document did not arrive');
  /* a new Markdown document starts with its name as a heading (spec 107) */
  assert.equal(project.content.doc(doc.item), '# New Markdown document\n\nStart writing here.\n');
  await project.content.write(doc.item, 'First words\n');
  assert.equal(project.content.doc(doc.item), 'First words\n');
});
