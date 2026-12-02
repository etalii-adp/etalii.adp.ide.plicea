/* The backend in the page, asked directly: every store reads, and every command does what its message says. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Backend } from '../../src/storage/backend';
import { example } from '../../src/storage/backends/_example';
import { InPage } from '../../src/storage/backends/common/in-page';
import { makeWorld } from '../../src/storage/backends/common/server';
import { Catalogue } from '../../src/storage/gen/adp/storage/v1/catalogue_pb';
import { Content } from '../../src/storage/gen/adp/storage/v1/content_pb';
import type { Event } from '../../src/storage/gen/adp/storage/v1/envelope_pb';
import { ChangeState, Git, UpdateHow } from '../../src/storage/gen/adp/storage/v1/git_pb';
import { History } from '../../src/storage/gen/adp/storage/v1/history_pb';
import { Identity } from '../../src/storage/gen/adp/storage/v1/identity_pb';
import { Levels, ViewMode, type Note } from '../../src/storage/gen/adp/storage/v1/levels_pb';
import { Projects } from '../../src/storage/gen/adp/storage/v1/projects_pb';
import { Solution } from '../../src/storage/gen/adp/storage/v1/solution_pb';
import { RunScope, Status } from '../../src/storage/gen/adp/storage/v1/status_pb';
import { Workbench } from '../../src/storage/gen/adp/storage/v1/workbench_pb';
import { hierarchy, refused } from './support';

async function open(): Promise<{ backend: Backend; projectId: string; events: Event[] }> {
  const backend = new InPage('memory', makeWorld(example));
  const events: Event[] = [];
  backend.watch(e => events.push(e));
  const projects = await backend.call(Projects.method.read, {});
  await backend.call(Projects.method.open, { projectId: projects.lastOpenedId });
  return { backend, projectId: projects.lastOpenedId, events };
}

test('every store reads', async () => {
  const { backend, projectId } = await open();
  const catalogue = await backend.call(Catalogue.method.read, {});
  const icons = await backend.call(Catalogue.method.readIcons, {});
  assert.ok(catalogue.kinds.length > 20);
  assert.ok(icons.count > 500 && icons.groups.some(g => g.domain) && icons.groups.every(g => g.icons.length > 0));
  const identity = await backend.call(Identity.method.read, {});
  assert.equal(identity.providers.length, 4);
  const solution = await hierarchy(backend, projectId);
  assert.equal(solution.items[0].id, solution.rootId);
  assert.ok(solution.items.every(x => /^[0-9a-z]{25}$/.test(x.id)));
  assert.ok((await backend.call(Levels.method.read, { projectId })).levels.length > 0);
  const git = await backend.call(Git.method.read, { projectId });
  assert.deepEqual([git.roots.length, git.roots[0].ahead, git.roots[0].behind], [1, 1, 3]);
  assert.deepEqual(
    git.changelists.map(list => [list.name, list.active]),
    [['Changes', true]],
  );
  assert.equal((await backend.call(Git.method.log, { projectId })).commits.length, 13);
  assert.equal((await backend.call(Status.method.read, { projectId })).problems.length, 8);
  assert.equal((await backend.call(Workbench.method.read, { projectId })).tabIds.length, 4);
  assert.equal((await backend.call(History.method.read, { projectId })).entries.length, 0);
  for (const x of solution.items) {
    const doc = await backend.call(Content.method.read, { projectId, itemId: x.id });
    const tool = catalogue.kinds.find(k => k.name === x.kind)!.tool;
    if (tool && tool !== 'code' && tool !== 'entity') assert.doesNotThrow(() => JSON.parse(doc.text), x.name);
  }
});

test('validation counts the items as the project page does', async () => {
  const { backend, projectId } = await open();
  assert.equal(
    (await backend.call(Status.method.validate, { projectId })).message,
    'Validated 163 items: 2 errors, 3 warnings, 3 notes',
  );
  assert.equal(
    (await backend.call(Status.method.run, { projectId, scope: RunScope.TEST_SUITES })).message,
    '3 test suites queued on Staging',
  );
});

test('signing in asks for the password, and the other ways answer that they are not set up', async () => {
  const { backend } = await open();
  assert.equal(
    (await refused(backend.call(Identity.method.signIn, { workspace: 'w', email: 'e', password: 'no' }))).message,
    'The email or the password is not right.',
  );
  assert.ok(
    (await backend.call(Identity.method.signIn, { workspace: 'w', email: 'e', password: example.password })).user,
  );
});

test('adding, renaming and deleting tell every store, and can be taken back', async () => {
  const { backend, projectId, events } = await open();
  const solution = await hierarchy(backend, projectId);
  const pipelines = solution.items.find(x => x.name === 'Pipelines')!;
  events.length = 0;
  const added = await backend.call(
    Solution.method.add,
    { projectId, parentId: pipelines.id, kind: 'pipeline' },
    { id: 'call-add' },
  );
  assert.deepEqual(
    events.map(e => e.store),
    ['Solution', 'Git', 'History'],
  );
  assert.ok(events.every(e => e.cause === 'call-add'));
  let now = await hierarchy(backend, projectId);
  assert.equal(now.items.find(x => x.id === added.itemId)!.name, 'New data pipeline');
  assert.equal(
    (await backend.call(Git.method.read, { projectId })).items.find(g => g.itemId === added.itemId)!.state,
    ChangeState.ADDED,
  );

  /* the same command again, under the same id, is answered as before and carried out once */
  assert.equal(
    (
      await backend.call(
        Solution.method.add,
        { projectId, parentId: pipelines.id, kind: 'pipeline' },
        { id: 'call-add' },
      )
    ).itemId,
    added.itemId,
  );
  assert.equal((await hierarchy(backend, projectId)).items.length, now.items.length);

  assert.equal(
    (await refused(backend.call(Solution.method.rename, { projectId, itemId: added.itemId, name: 'Customer sync' })))
      .message,
    '"Customer sync" already exists in Pipelines.',
  );
  assert.equal(
    (await refused(backend.call(Solution.method.rename, { projectId, itemId: added.itemId, name: 'a/b' }))).message,
    'A name cannot contain \\ / : * ? " < > |',
  );
  await backend.call(Solution.method.rename, { projectId, itemId: added.itemId, name: 'Night batch' });
  assert.equal(
    (await backend.call(Git.method.read, { projectId })).items.find(g => g.itemId === added.itemId)!.state,
    ChangeState.ADDED,
  );

  const deleted = await backend.call(
    Solution.method.delete,
    { projectId, itemId: pipelines.id },
    { id: 'call-delete' },
  );
  assert.equal(deleted.message, 'Deleted Pipelines and its 5 items');
  now = await hierarchy(backend, projectId);
  assert.ok(!now.items.some(x => x.id === added.itemId || x.id === pipelines.id));
  assert.equal(
    (await refused(backend.call(History.method.undo, { projectId, entryId: 'call-add' }))).code,
    'later-changes',
  );
  await backend.call(History.method.undo, { projectId, entryId: 'call-delete' });
  now = await hierarchy(backend, projectId);
  assert.equal(now.items.find(x => x.id === added.itemId)!.name, 'Night batch');
  assert.equal(
    (await backend.call(History.method.undo, { projectId })).message,
    'Undid: Rename New data pipeline to Night batch',
  );
  assert.equal(
    (await backend.call(History.method.redo, { projectId })).message,
    'Redid: Rename New data pipeline to Night batch',
  );
  assert.equal(
    (await refused(backend.call(Solution.method.delete, { projectId, itemId: solution.rootId }))).message,
    'The project root stays',
  );
});

test('a linked repository is read-only inside, and follows a branch or a tag', async () => {
  const { backend, projectId } = await open();
  const solution = await hierarchy(backend, projectId);
  const linked = solution.items.find(x => x.link)!;
  const inside = solution.items.find(x => x.parentId === linked.id)!;
  assert.match(
    (await refused(backend.call(Solution.method.rename, { projectId, itemId: inside.id, name: 'Other' }))).message,
    /^Read-only, from /,
  );
  const other = linked.link!.refs.find(r => r !== linked.link!.ref)!;
  assert.equal(
    (await backend.call(Solution.method.setRef, { projectId, itemId: linked.id, ref: other })).message,
    `${linked.name} now follows ${other}`,
  );
  const made = await backend.call(Solution.method.link, {
    projectId,
    parentId: solution.suggestedLinkParentId,
    repository: solution.suggestedLink!.repository,
    name: solution.suggestedLinkName,
    ref: 'main',
  });
  assert.equal(made.message, 'Notification service is linked. Its items continue the hierarchy here.');
});

test('a level keeps how it shows and its own layout', async () => {
  const { backend, projectId } = await open();
  const solution = await hierarchy(backend, projectId);
  const sources = solution.items.find(x => x.name === 'Sources')!;
  assert.equal(
    (await backend.call(Levels.method.setView, { projectId, itemId: sources.id, view: ViewMode.LOGICAL })).message,
    'Sources now shows as Logical Structure. Saved in its .user.adp',
  );
  assert.equal(
    (await backend.call(Levels.method.read, { projectId })).levels.find(l => l.itemId === sources.id)!.view,
    ViewMode.UNSPECIFIED,
  );
  await backend.call(Levels.method.setLayout, {
    projectId,
    itemId: sources.id,
    places: [{ itemId: sources.children[0], x: 10, y: 20 }],
  });
  assert.equal(
    (await backend.call(Levels.method.read, { projectId })).levels.find(l => l.itemId === sources.id)!.ownLayout[0].y,
    20,
  );
});

test('a note on a level says who added it and when, changes only in what is given, and can be taken back', async () => {
  const { backend, projectId, events } = await open();
  const solution = await hierarchy(backend, projectId);
  const sources = solution.items.find(x => x.name === 'Sources')!;
  const notesOf = async (): Promise<Note[]> =>
    (await backend.call(Levels.method.read, { projectId })).levels.find(l => l.itemId === sources.id)?.notes ?? [];
  const before = Date.now();
  const added = await backend.call(Levels.method.addNote, {
    projectId,
    itemId: sources.id,
    box: { x: 10.4, y: 20.6, width: 5, height: 4000 },
    text: 'one\r\ntwo',
  });
  const [note] = await notesOf();
  const identity = await backend.call(Identity.method.read, {});
  assert.equal(note.id, added.noteId);
  assert.match(note.id, /^[0-9a-z]{25}$/);
  /* a place in whole numbers, a size a note can have, the first colour, and the text with the line ends of Markdown */
  assert.deepEqual(
    [note.box!.x, note.box!.y, note.box!.width, note.box!.height, note.colour, note.text],
    [10, 21, 120, 1200, 'yellow', 'one\ntwo'],
  );
  assert.equal(note.author, identity.user!.name);
  assert.ok(Date.parse(note.addedAt) >= before - 1000 && Date.parse(note.addedAt) <= Date.now());
  /* it is a change to the level's .adp file, told to the levels and to git */
  assert.equal(
    (await backend.call(Git.method.read, { projectId })).items.find(g => g.itemId === sources.id)!.state,
    ChangeState.MODIFIED,
  );
  assert.ok(
    events.some(e => e.store === 'Levels') &&
      events.some(e => e.store === 'Git') &&
      events.some(e => e.store === 'History'),
  );

  await backend.call(Levels.method.changeNote, { projectId, itemId: sources.id, noteId: note.id, colour: 'blue' });
  await backend.call(Levels.method.changeNote, { projectId, itemId: sources.id, noteId: note.id, text: '- [x] done' });
  await backend.call(Levels.method.changeNote, {
    projectId,
    itemId: sources.id,
    noteId: note.id,
    box: { x: 30, y: 40, width: 300, height: 200 },
  });
  const [changed] = await notesOf();
  assert.deepEqual(
    [
      changed.box!.x,
      changed.box!.y,
      changed.box!.width,
      changed.box!.height,
      changed.colour,
      changed.text,
      changed.author,
      changed.addedAt,
    ],
    [30, 40, 300, 200, 'blue', '- [x] done', note.author, note.addedAt],
  );
  /* a change that changes nothing is no step to take back */
  const steps = (await backend.call(History.method.read, { projectId })).entries.length;
  await backend.call(Levels.method.changeNote, {
    projectId,
    itemId: sources.id,
    noteId: note.id,
    colour: 'blue',
    text: '- [x] done',
  });
  assert.equal((await backend.call(History.method.read, { projectId })).entries.length, steps);
  assert.equal((await backend.call(History.method.read, { projectId })).undoLabel, 'Resize a note on Sources');

  assert.equal(
    (
      await refused(
        backend.call(Levels.method.changeNote, { projectId, itemId: sources.id, noteId: note.id, colour: 'mauve' }),
      )
    ).code,
    'invalid',
  );
  assert.equal(
    (
      await refused(
        backend.call(Levels.method.changeNote, { projectId, itemId: sources.id, noteId: 'nothing', text: '' }),
      )
    ).code,
    'gone',
  );
  const linked = solution.items.find(x => x.link)!;
  assert.match(
    (
      await refused(
        backend.call(Levels.method.addNote, {
          projectId,
          itemId: linked.id,
          box: { x: 0, y: 0, width: 200, height: 100 },
        }),
      )
    ).message,
    /^Read-only, from /,
  );
  const leaf = solution.items.find(x => !x.container)!;
  assert.equal((await refused(backend.call(Levels.method.addNote, { projectId, itemId: leaf.id }))).code, 'invalid');

  assert.equal(
    (await backend.call(Levels.method.removeNote, { projectId, itemId: sources.id, noteId: note.id })).message,
    'Note deleted',
  );
  assert.equal((await notesOf()).length, 0);
  await backend.call(History.method.undo, { projectId });
  assert.deepEqual(
    (await notesOf()).map(n => n.text),
    ['- [x] done'],
  );
});

test('writing a document needs the revision it was read at', async () => {
  const { backend, projectId } = await open();
  const solution = await hierarchy(backend, projectId);
  const schema = solution.items.find(x => x.kind === 'schema')!;
  const doc = await backend.call(Content.method.read, { projectId, itemId: schema.id });
  await backend.call(Content.method.write, {
    projectId,
    itemId: schema.id,
    baseRevision: doc.revision,
    text: doc.text,
  });
  assert.equal(
    (
      await refused(
        backend.call(Content.method.write, {
          projectId,
          itemId: schema.id,
          baseRevision: doc.revision,
          text: doc.text,
        }),
      )
    ).code,
    'conflict',
  );
  assert.equal(
    (await backend.call(Git.method.read, { projectId })).items.find(g => g.itemId === schema.id)!.state,
    ChangeState.MODIFIED,
  );
});

test('committing, updating and pushing move the log and the counters', async () => {
  const { backend, projectId } = await open();
  let git = await backend.call(Git.method.read, { projectId });
  const files = git.roots[0].changes.flatMap(g => g.files.map(f => ({ itemId: g.itemId, path: f.path })));
  assert.equal(files.length, 10);
  assert.equal(
    (await refused(backend.call(Git.method.commit, { projectId, message: ' ', files }))).message,
    'Write a commit message first.',
  );
  assert.equal(
    (await backend.call(Git.method.commit, { projectId, message: 'Work', files })).message,
    'Committed 10 files to develop',
  );
  /* the remote has commits that are not here: a push is rejected, and nothing but a force push writes over them */
  const rejected = await refused(backend.call(Git.method.push, { projectId }));
  assert.deepEqual(
    [rejected.code, rejected.message],
    [
      'rejected',
      'Push of develop was rejected: origin/develop has 3 commits that are not here. Remote changes need to be merged before pushing.',
    ],
  );
  /* merged: what came in is told, the newest first, with the files of the items it touched */
  const before = (await backend.call(Git.method.log, { projectId })).commits;
  const merged = await backend.call(Git.method.update, { projectId, how: UpdateHow.MERGE });
  assert.match(merged.message, /^\d+ files? updated in 3 commits$/);
  assert.equal(merged.commits.length, 3);
  assert.ok(merged.commits.every(commit => before.some(one => one.hash === commit.hash)));
  assert.ok(merged.files.length > 0 && merged.files.every(file => file.path && file.itemId && file.state));
  const top = (await backend.call(Git.method.log, { projectId })).commits[0];
  assert.deepEqual(
    [top.message, top.parents.length],
    ["Merge remote-tracking branch 'origin/develop' into develop", 2],
  );
  assert.equal(
    (await backend.call(Git.method.update, { projectId, how: UpdateHow.MERGE })).message,
    'All files are up to date',
  );
  /* what a push would send: the commits the branch has and the remote has not, each with its files */
  const going = await backend.call(Git.method.outgoing, { projectId });
  assert.deepEqual(
    [going.branch, going.remote, going.remoteBranch, going.newBranch, going.protectedBranch, going.commits.length],
    ['develop', 'origin', 'develop', false, false, 3],
  );
  assert.deepEqual(
    going.commits.slice(0, 2).map(commit => commit.message),
    ["Merge remote-tracking branch 'origin/develop' into develop", 'Work'],
  );
  assert.ok(going.commits[1].files.length > 0);
  assert.ok(going.commits[1].files.every(file => file.path && file.itemId && file.state));
  assert.equal((await backend.call(Git.method.push, { projectId })).message, 'Pushed 3 commits to origin/develop');
  assert.equal((await backend.call(Git.method.push, { projectId })).message, 'Everything is up to date');
  assert.deepEqual((await backend.call(Git.method.outgoing, { projectId })).commits, []);
  git = await backend.call(Git.method.read, { projectId });
  assert.equal((await backend.call(Git.method.log, { projectId })).commits.length, 15);
  assert.equal(git.roots[0].changes.length, 0);
  assert.equal(git.roots[0].ahead + git.roots[0].behind, 0);
  assert.deepEqual(git.recentMessages, ['Work']);
  assert.ok(git.items.every(g => g.state === ChangeState.UNSPECIFIED));
  assert.equal(
    (await backend.call(Git.method.fetch, { projectId })).message,
    'Fetched origin. Nothing new since 4 minutes ago.',
  );
});

test('an update rebases the commits that were not pushed on top of what came in, and a reset leaves the branch as the remote has it', async () => {
  const { backend, projectId } = await open();
  const log = async () => (await backend.call(Git.method.log, { projectId })).commits;
  const root = async () => (await backend.call(Git.method.read, { projectId })).roots[0];
  const hashOf = async (name: string) => (await root()).refs.find(ref => ref.name === name)!.hash;
  const { ahead, behind, changes } = await root();
  assert.ok(ahead > 0 && behind === 3, `${ahead} ahead, ${behind} behind`);
  const before = await log();
  const theirs = await hashOf('origin/develop');

  /* rebased: no merge commit, the branch's own commits made again on top of what the remote has */
  const rebased = await backend.call(Git.method.update, { projectId, how: UpdateHow.REBASE });
  assert.match(rebased.message, /^\d+ files? updated in 3 commits$/);
  let now = await log();
  assert.equal(now.length, before.length, 'no commit more, and none less');
  assert.deepEqual(
    [(await root()).ahead, (await root()).behind, (await root()).changes.length],
    [ahead, 0, changes.length],
  );
  const own = now.slice(0, ahead);
  assert.ok(own.every(commit => commit.parents.length === 1 && !before.some(one => one.hash === commit.hash)));
  assert.deepEqual(
    own.map(commit => commit.message),
    before.filter(commit => !now.some(one => one.hash === commit.hash)).map(commit => commit.message),
  );
  assert.equal(own.at(-1)!.parents[0], theirs);
  assert.equal(await hashOf('develop'), own[0].hash);

  /* reset: the branch is where the remote's is, and its own commits are gone from the log */
  const reset = await backend.call(Git.method.update, { projectId, how: UpdateHow.RESET });
  assert.equal(
    reset.message,
    `develop is as origin/develop has it: ${ahead} commit${ahead === 1 ? ' that was' : 's that were'} not pushed ${ahead === 1 ? 'is' : 'are'} gone`,
  );
  now = await log();
  assert.equal(now.length, before.length - ahead);
  assert.deepEqual([await hashOf('develop'), now[0].hash], [theirs, theirs]);
  assert.deepEqual(
    [(await root()).ahead, (await root()).behind, (await root()).changes.length],
    [0, 0, changes.length],
  );
  assert.equal((await backend.call(Git.method.push, { projectId })).message, 'Everything is up to date');
});

test('a force push writes over what the remote has, and leaves nothing to push', async () => {
  const { backend, projectId } = await open();
  const log = async () => (await backend.call(Git.method.log, { projectId })).commits;
  const root = async () => (await backend.call(Git.method.read, { projectId })).roots[0];
  const hashOf = async (name: string) => (await root()).refs.find(ref => ref.name === name)!.hash;
  const { ahead, behind } = await root();
  assert.ok(ahead > 0 && behind === 3, `${ahead} ahead, ${behind} behind`);
  const before = await log();
  const theirs = await hashOf('origin/develop');
  assert.equal(
    (await backend.call(Git.method.push, { projectId, forceWithLease: true })).message,
    'Force pushed develop to origin/develop',
  );
  /* the remote's branch is where the branch is, and what only it had is gone from the log */
  assert.deepEqual(
    [await hashOf('origin/develop'), (await root()).ahead, (await root()).behind],
    [await hashOf('develop'), 0, 0],
  );
  const now = await log();
  assert.ok(!now.some(commit => commit.hash === theirs) && now.length < before.length);
  assert.equal(
    (await backend.call(Git.method.push, { projectId, forceWithLease: true })).message,
    'Everything is up to date',
  );
});

test('a project that was just made pushes its branch to a new one on the remote, and a protected branch is not force pushed', async () => {
  const { backend } = await open();
  const { project } = await backend.call(Projects.method.create, { name: 'Web Shop', sizeId: 'console' });
  const projectId = project!.id;
  await backend.call(Projects.method.open, { projectId });
  const going = async () => {
    const out = await backend.call(Git.method.outgoing, { projectId });
    return [out.branch, out.remote, out.remoteBranch, out.newBranch, out.protectedBranch, out.commits.length];
  };
  assert.deepEqual(await going(), ['main', 'origin', 'main', true, true, 1]);
  const protectedOne = await refused(backend.call(Git.method.push, { projectId, forceWithLease: true }));
  assert.deepEqual(
    [protectedOne.code, protectedOne.message],
    ['invalid', 'main is a protected branch: it is not force pushed.'],
  );
  assert.equal((await backend.call(Git.method.push, { projectId })).message, 'Pushed main to new branch origin/main');
  const root = (await backend.call(Git.method.read, { projectId })).roots[0];
  const hashOf = (name: string) => root.refs.find(ref => ref.name === name)?.hash;
  assert.ok(hashOf('main'));
  assert.deepEqual([hashOf('origin/main'), root.upstream, root.ahead], [hashOf('main'), 'origin/main', 0]);
  assert.deepEqual(await going(), ['main', 'origin', 'main', false, true, 0]);
  assert.equal((await backend.call(Git.method.push, { projectId })).message, 'Everything is up to date');
});

test('the log is read a part at a time, of a branch, an author, a text and an item, with the moment of every commit', async () => {
  const { backend, projectId } = await open();
  const all = (await backend.call(Git.method.log, { projectId })).commits;
  const first = await backend.call(Git.method.log, { projectId, limit: 5 });
  assert.deepEqual([first.commits.length, first.next], [5, '5']);
  const second = await backend.call(Git.method.log, { projectId, limit: 5, after: first.next });
  assert.deepEqual(
    second.commits.map(commit => commit.hash),
    all.slice(5, 10).map(commit => commit.hash),
  );
  const last = await backend.call(Git.method.log, { projectId, limit: 5, after: '10' });
  assert.deepEqual([last.commits.length, last.next], [3, '']);
  /* newest first, each at a moment a date reads */
  const moments = all.map(commit => new Date(commit.at).getTime());
  assert.ok(moments.every(moment => Number.isFinite(moment)));
  assert.deepEqual(
    moments,
    [...moments].sort((a, b) => b - a),
  );
  const author = all[0].author;
  const theirs = (await backend.call(Git.method.log, { projectId, author: author.toUpperCase() })).commits;
  assert.ok(theirs.length > 0 && theirs.length < all.length && theirs.every(commit => commit.author === author));
  const word = all[3].message.split(' ')[1];
  const worded = (await backend.call(Git.method.log, { projectId, text: word })).commits;
  assert.ok(worded.length > 0 && worded.every(commit => commit.message.toLowerCase().includes(word.toLowerCase())));
  const git = await backend.call(Git.method.read, { projectId });
  const upstream = (await backend.call(Git.method.log, { projectId, branch: git.roots[0].upstream })).commits;
  assert.ok(upstream.length > 0 && upstream.length < all.length, 'the upstream branch has what is not merged yet');
  const itemId = all.find(commit => commit.touched.length)!.touched[0].itemId;
  const ofItem = (await backend.call(Git.method.log, { projectId, file: { itemId } })).commits;
  assert.ok(ofItem.length > 0 && ofItem.every(commit => commit.touched.some(touched => touched.itemId === itemId)));
  assert.equal((await refused(backend.call(Git.method.log, { projectId, root: 'another' }))).code, 'unknown');
});

test('a changelist is added, renamed, set active and removed, and a changed file is in one of them', async () => {
  const { backend, projectId, events } = await open();
  const read = async () => backend.call(Git.method.read, { projectId });
  const lists = async () => (await read()).changelists.map(list => `${list.name}${list.active ? '*' : ''}`);
  const filesIn = async (id: string) =>
    (await read()).roots[0].changes.flatMap(group => group.files.filter(file => file.changelist === id)).length;
  const [changes] = (await read()).changelists;
  assert.equal(await filesIn(changes.id), 10);

  await backend.call(Git.method.addChangelist, { projectId, name: ' Billing ', active: false });
  assert.deepEqual(await lists(), ['Changes*', 'Billing']);
  assert.equal(events.at(-1)!.store, 'Git');
  assert.equal(
    (await refused(backend.call(Git.method.addChangelist, { projectId, name: 'billing' }))).message,
    'There is a changelist called billing already.',
  );
  assert.equal(
    (await refused(backend.call(Git.method.addChangelist, { projectId, name: '  ' }))).message,
    'A changelist needs a name.',
  );
  const billing = (await read()).changelists[1];
  await backend.call(Git.method.renameChangelist, { projectId, id: billing.id, name: 'Billing export' });
  assert.deepEqual(await lists(), ['Changes*', 'Billing export']);

  /* two files go to it; a file of another item that is changed later is in the active one */
  const [group] = (await read()).roots[0].changes;
  const files = group.files.slice(0, 1).map(file => ({ itemId: group.itemId, path: file.path }));
  await backend.call(Git.method.moveToChangelist, { projectId, files, changelist: billing.id });
  assert.deepEqual([await filesIn(changes.id), await filesIn(billing.id)], [9, 1]);
  await backend.call(Git.method.setActiveChangelist, { projectId, id: billing.id });
  assert.deepEqual(await lists(), ['Changes', 'Billing export*']);
  const solution = await hierarchy(backend, projectId);
  const pipelines = solution.items.find(item => item.name === 'Pipelines')!.id;
  await backend.call(Solution.method.add, { projectId, parentId: pipelines, kind: 'pipeline' });
  assert.ok((await filesIn(billing.id)) > 1, 'a new change is in the active changelist');
  assert.equal(await filesIn(changes.id), 9);

  /* the active one stays; one that goes leaves its files to the active one */
  assert.equal(
    (await refused(backend.call(Git.method.removeChangelist, { projectId, id: billing.id }))).message,
    'Billing export is the active changelist. Set another one active first.',
  );
  await backend.call(Git.method.removeChangelist, { projectId, id: changes.id });
  assert.deepEqual(await lists(), ['Billing export*']);
  assert.equal(await filesIn(changes.id), 0);
  assert.ok((await filesIn(billing.id)) >= 11);
  assert.equal(
    (await refused(backend.call(Git.method.setActiveChangelist, { projectId, id: changes.id }))).code,
    'gone',
  );
});

test('a commit takes the files that are named, an amended one replaces the last, and a rollback leaves the named files unchanged', async () => {
  const { backend, projectId } = await open();
  const read = async () => backend.call(Git.method.read, { projectId });
  const log = async () => (await backend.call(Git.method.log, { projectId })).commits;
  const named = async () =>
    (await read()).roots[0].changes.flatMap(group =>
      group.files.map(file => ({ itemId: group.itemId, path: file.path })),
    );
  const before = await log();
  const files = await named();
  /* the message of the commit the branch is at is told with the state: an amended commit starts from it */
  assert.equal((await read()).roots[0].lastMessage, before[0].message);

  await backend.call(Git.method.commit, { projectId, message: 'First part', files: files.slice(0, 3) });
  assert.equal((await read()).roots[0].lastMessage, 'First part');
  assert.equal((await named()).length, 7);
  assert.deepEqual([(await log()).length, (await read()).roots[0].ahead], [before.length + 1, 2]);
  /* amending takes more in and may change the message alone; the log is as long as it was */
  const first = (await log())[0];
  assert.equal(
    (await backend.call(Git.method.commit, { projectId, message: 'Both parts', files: files.slice(3, 5), amend: true }))
      .message,
    'Amended the last commit on develop',
  );
  const amended = (await log())[0];
  assert.deepEqual([(await log()).length, (await read()).roots[0].ahead], [before.length + 1, 2]);
  assert.notEqual(amended.hash, first.hash);
  assert.deepEqual([amended.message, amended.parents], ['Both parts', first.parents]);
  assert.ok(first.touched.every(was => amended.touched.some(now => now.itemId === was.itemId)));
  await backend.call(Git.method.commit, { projectId, message: 'Both parts, said better', amend: true });
  assert.deepEqual([(await log())[0].message, (await named()).length], ['Both parts, said better', 5]);
  assert.deepEqual((await read()).recentMessages, ['Both parts, said better', 'Both parts', 'First part']);
  assert.equal(
    (await refused(backend.call(Git.method.commit, { projectId, message: 'Nothing' }))).message,
    'Select at least one file to commit.',
  );

  /* a rollback of one file of an item, then of the rest */
  const left = await named();
  assert.equal(
    (await refused(backend.call(Git.method.rollback, { projectId }))).message,
    'Select at least one file to roll back.',
  );
  await backend.call(Git.method.rollback, { projectId, files: left.slice(0, 1) });
  assert.equal((await named()).length, 4);
  assert.equal(
    (await backend.call(Git.method.rollback, { projectId, files: left.slice(1) })).message,
    'Rolled back local changes in 4 files',
  );
  const git = await read();
  assert.deepEqual([git.roots[0].changes.length, git.items.filter(item => item.state).length], [0, 0]);
});

test('the shelf takes the named changes out and brings them back, whole or file by file, and lists what was deleted', async () => {
  const { backend, projectId } = await open();
  const read = async () => backend.call(Git.method.read, { projectId });
  const named = async () =>
    (await read()).roots[0].changes.flatMap(group =>
      group.files.map(file => ({ itemId: group.itemId, path: file.path, changelist: file.changelist })),
    );
  const changed = async () => (await read()).items.filter(item => item.state).length;
  const shelf = async () => (await backend.call(Git.method.readShelf, { projectId })).shelved;
  const said = async () =>
    (await shelf()).map(one => `${one.deleted ? '(deleted) ' : ''}${one.name}: ${one.files.length}`);
  const files = await named();
  const items = await changed();
  assert.deepEqual(await said(), []);
  assert.equal(
    (await refused(backend.call(Git.method.shelve, { projectId, name: 'Nothing' }))).message,
    'Select at least one file to shelve.',
  );

  /* three files are set aside under a name: they are no changes any more, and are listed from the root folder */
  assert.equal(
    (await backend.call(Git.method.shelve, { projectId, name: 'For later', files: files.slice(0, 3) })).message,
    'Shelved 3 files as For later',
  );
  assert.equal((await named()).length, files.length - 3);
  assert.ok((await changed()) < items);
  const [one] = await shelf();
  assert.deepEqual([one.name, one.deleted, one.files.length], ['For later', false, 3]);
  assert.ok(!Number.isNaN(Date.parse(one.at)));
  for (const [at, file] of one.files.entries()) {
    assert.ok(file.path.endsWith(files[at].path), `${file.path} is where ${files[at].path} is`);
    assert.ok(!file.path.startsWith('/') && file.state !== ChangeState.UNVERSIONED);
  }

  /* one file comes back, into a changelist that is named, and is taken off the shelf */
  await backend.call(Git.method.addChangelist, { projectId, name: 'Later', active: false });
  const later = (await read()).changelists.find(list => list.name === 'Later')!.id;
  assert.equal(
    (
      await backend.call(Git.method.unshelve, {
        projectId,
        id: one.id,
        paths: [one.files[1].path],
        changelist: later,
        remove: true,
      })
    ).message,
    'Unshelved 1 file',
  );
  assert.deepEqual(
    (await named()).filter(file => file.changelist === later).map(file => file.path),
    [files[1].path],
  );
  assert.deepEqual(await said(), ['For later: 2']);
  assert.equal(
    (await refused(backend.call(Git.method.unshelve, { projectId, id: one.id, changelist: 'none' }))).code,
    'gone',
  );

  /* "Delete…" lists it as deleted, from where it is restored */
  await backend.call(Git.method.dropShelved, { projectId, id: one.id });
  assert.deepEqual(await said(), ['(deleted) For later: 2']);
  await backend.call(Git.method.restoreShelved, { projectId, id: one.id });
  assert.deepEqual(await said(), ['For later: 2']);
  /* the rest comes back whole, into the active changelist; it stays on the shelf where nobody asked to take it off,
     and is listed as deleted where somebody did */
  assert.equal((await backend.call(Git.method.unshelve, { projectId, id: one.id })).message, 'Unshelved 2 files');
  assert.deepEqual([(await named()).length, await changed()], [files.length, items]);
  assert.deepEqual(await said(), ['For later: 2']);
  await backend.call(Git.method.unshelve, { projectId, id: one.id, remove: true });
  assert.deepEqual([(await named()).length, await said()], [files.length, ['(deleted) For later: 2']]);
  /* deleted for good from there */
  await backend.call(Git.method.dropShelved, { projectId, id: one.id });
  assert.deepEqual(await said(), []);
  assert.equal((await refused(backend.call(Git.method.unshelve, { projectId, id: one.id }))).code, 'unknown');
  assert.equal((await refused(backend.call(Git.method.restoreShelved, { projectId, id: one.id }))).code, 'unknown');
});

test('what the views that are not built yet ask is refused as not offered yet', async () => {
  const { backend, projectId } = await open();
  for (const asked of [
    backend.call(Git.method.abort, { projectId }),
    backend.call(Git.method.checkout, { projectId, ref: 'main' }),
  ]) {
    const no = await refused(asked);
    assert.deepEqual([no.code, no.message], ['not-yet', 'This is not offered here yet.']);
  }
});

test('a project that is not on this computer says so', async () => {
  const { backend } = await open();
  const projects = await backend.call(Projects.method.read, {});
  assert.equal(
    (await refused(backend.call(Projects.method.open, { projectId: projects.projects[1].id }))).message,
    'Only Atlas Platform is available on this computer.',
  );
});
