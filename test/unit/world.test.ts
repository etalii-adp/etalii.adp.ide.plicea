/* The backend in the page, asked directly: every store reads, and every command does what its message says. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Backend } from '../../src/storage/backend';
import { example } from './example-seed';
import { InPage } from '../../src/service/backends/common/in-page';
import { makeWorld } from '../../src/service/backends/common/server';
import { Catalogue } from '../../src/storage/gen/adp/storage/v1/catalogue_pb';
import { Content } from '../../src/storage/gen/adp/storage/v1/content_pb';
import type { Event } from '../../src/storage/gen/adp/storage/v1/envelope_pb';
import { ChangeState, Git, Operation, ResetMode, UpdateHow } from '../../src/storage/gen/adp/storage/v1/git_pb';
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
    const kind = catalogue.kinds.find(k => k.name === x.kind)!;
    const tool = kind.tool;
    /* a drawing and a knowledge table are read in the form of their files, as text, a Markdown document and an entity
       type are */
    if (tool && !kind.text && tool !== 'code' && tool !== 'entity' && tool !== 'scribbles' && tool !== 'table')
      assert.doesNotThrow(() => JSON.parse(doc.text), x.name);
  }
});

/* a picture of the example that a document shows is read from the files the project started from (spec 107) */
test('the release notes of the example show its picture, and nothing out of the project', async () => {
  const { backend, projectId } = await open();
  const notes = (await hierarchy(backend, projectId)).items.find(item => item.name === 'Release notes')!;
  const banner = await backend.call(Content.method.readPicture, {
    projectId,
    itemId: notes.id,
    path: 'release-banner.png',
  });
  assert.equal(banner.type, 'image/png');
  assert.ok(banner.bytes.length > 100);
  /* the picture is a file of its level, which is no text */
  const documentation = (await hierarchy(backend, projectId)).items.find(item => item.name === 'Documentation')!;
  assert.ok(documentation.files.includes('release-banner.png'));
  const file = await backend.call(Content.method.readFile, {
    projectId,
    ownerId: documentation.id,
    path: 'release-banner.png',
  });
  assert.deepEqual([file.text, !!file.notText], ['', true]);
  assert.equal(
    (await refused(backend.call(Content.method.readPicture, { projectId, itemId: notes.id, path: '../../x.png' })))
      .code,
    'outside',
  );
  assert.equal(
    (await refused(backend.call(Content.method.readPicture, { projectId, itemId: notes.id, path: 'gone.png' }))).code,
    'gone',
  );
});

test('validation counts the items as the project page does', async () => {
  const { backend, projectId } = await open();
  assert.equal(
    (await backend.call(Status.method.validate, { projectId })).message,
    'Validated 173 items: 2 errors, 3 warnings, 3 notes',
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

test('an arrow between two items of a level is added, changed and removed in the page, and can be taken back', async () => {
  const { backend, projectId } = await open();
  const items = (await hierarchy(backend, projectId)).items;
  const level = items.find(x => x.name === 'Pipelines')!;
  const [a, b, c] = items.filter(x => x.parentId === level.id).map(x => x.id);
  const flows = async (): Promise<string[]> =>
    (await hierarchy(backend, projectId)).items
      .find(x => x.id === level.id)!
      .flows.map(flow => `${flow.fromId}>${flow.toId}`);
  const set = (was: string[], now: string[]) =>
    backend.call(Levels.method.setFlow, {
      projectId,
      itemId: level.id,
      fromWas: was[0] ?? '',
      toWas: was[1] ?? '',
      fromId: now[0] ?? '',
      toId: now[1] ?? '',
    });
  const before = await flows();
  await set([], [a, b]);
  assert.deepEqual(await flows(), [...before, `${a}>${b}`]);
  await set([a, b], [c, b]);
  assert.deepEqual(await flows(), [...before, `${c}>${b}`]);
  assert.equal((await refused(set([], [c, b]))).code, 'invalid');
  assert.equal((await set([c, b], [])).message, 'Arrow deleted');
  assert.deepEqual(await flows(), before);
  await backend.call(History.method.undo, { projectId });
  assert.deepEqual(await flows(), [...before, `${c}>${b}`]);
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
  const { project } = await backend.call(Projects.method.create, {
    name: 'Web Shop',
    sizeId: 'console',
    remote: 'https://example.org/shop.git',
  });
  const projectId = project!.id;
  await backend.call(Projects.method.open, { projectId });
  const going = async () => {
    const out = await backend.call(Git.method.outgoing, { projectId });
    return [out.branch, out.remote, out.remoteBranch, out.newBranch, out.protectedBranch, out.commits.length];
  };
  assert.deepEqual(await going(), ['main', 'origin', 'main', true, true, 1]);
  /* a branch that is left and come back to follows what it followed, also where the remote has no such branch yet */
  const follows = async () => {
    const now = (await backend.call(Git.method.read, { projectId })).roots[0];
    return [now.branch, now.upstream, now.ahead, now.behind];
  };
  const followed = await follows();
  /* a new repository's branch follows nothing until its first push, as git has it */
  assert.deepEqual(followed.slice(0, 2), ['main', '']);
  await backend.call(Git.method.createBranch, { projectId, name: 'work', checkout: true });
  assert.deepEqual(await follows(), ['work', '', 0, 0]);
  await backend.call(Git.method.checkout, { projectId, ref: 'main' });
  assert.deepEqual(await follows(), followed);
  await backend.call(Git.method.deleteBranch, { projectId, name: 'work' });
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
  /* "Add to VCS" is for a file git does not track: a change is added already */
  assert.equal(
    (await refused(backend.call(Git.method.add, { projectId, files: left.slice(0, 1) }))).message,
    'Select at least one file that git does not track.',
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

test('a branch is made, checked out, renamed, deleted and restored, and a tag or a commit is checked out with no branch', async () => {
  const { backend, projectId } = await open();
  const log = async () => (await backend.call(Git.method.log, { projectId })).commits;
  const root = async () => (await backend.call(Git.method.read, { projectId })).roots[0];
  const refOf = async (name: string) => (await root()).refs.find(ref => ref.name === name);
  const where = async () => {
    const now = await root();
    return [now.branch, now.detached, now.upstream, now.ahead, now.behind, now.recent.join(' ')];
  };
  const develop = (await refOf('develop'))!.hash;
  assert.deepEqual(await where(), ['develop', '', 'origin/develop', 1, 3, '']);
  /* every branch says what it follows and how far it is from it */
  assert.deepEqual(
    (await root()).refs.filter(ref => ref.upstream).map(ref => [ref.name, ref.upstream, ref.ahead, ref.behind]),
    [['develop', 'origin/develop', 1, 3]],
  );

  /* made where the branch is, and checked out: it follows nothing, and the branch that was left is a recent one */
  assert.equal(
    (await backend.call(Git.method.createBranch, { projectId, name: ' features/tariffs ', checkout: true })).message,
    'Branch features/tariffs was created',
  );
  assert.deepEqual(await where(), ['features/tariffs', '', '', 0, 0, 'develop']);
  assert.equal((await refOf('features/tariffs'))!.hash, develop);
  const twice = await refused(backend.call(Git.method.createBranch, { projectId, name: 'features/tariffs' }));
  assert.deepEqual([twice.code, twice.message], ['git', "fatal: a branch named 'features/tariffs' already exists"]);
  const unnamed = await refused(backend.call(Git.method.createBranch, { projectId, name: '  ' }));
  assert.deepEqual([unnamed.code, unnamed.message], ['invalid', 'A branch needs a name.']);
  const spaced = await refused(backend.call(Git.method.createBranch, { projectId, name: 'my branch' }));
  assert.deepEqual([spaced.code, spaced.message], ['git', "fatal: 'my branch' is not a valid branch name"]);
  const nowhere = await refused(backend.call(Git.method.createBranch, { projectId, name: 'x', at: 'nope' }));
  assert.deepEqual([nowhere.code, nowhere.message], ['git', "fatal: not a valid object name: 'nope'"]);

  /* one that starts at a branch of a remote follows it, as git has it */
  await backend.call(Git.method.createBranch, { projectId, name: 'review', at: 'origin/develop' });
  assert.deepEqual(
    (await root()).refs.filter(ref => ref.upstream).map(ref => [ref.name, ref.upstream, ref.ahead, ref.behind]),
    [
      ['develop', 'origin/develop', 1, 3],
      ['review', 'origin/develop', 0, 0],
    ],
  );
  await backend.call(Git.method.deleteBranch, { projectId, name: 'review' });

  /* a commit on it moves it alone */
  const [change] = (await root()).changes;
  await backend.call(Git.method.commit, {
    projectId,
    message: 'Tariff classes',
    files: [{ itemId: change.itemId, path: change.files[0].path }],
  });
  const made = (await refOf('features/tariffs'))!.hash;
  assert.ok(made !== develop && (await refOf('develop'))!.hash === develop);
  /* it follows no branch, so it is ahead of none */
  assert.equal((await root()).ahead, 0);
  assert.equal((await root()).lastMessage, 'Tariff classes');

  /* back on the branch that was left, which follows what it followed */
  assert.equal((await backend.call(Git.method.checkout, { projectId, ref: 'develop' })).message, 'Checked out develop');
  assert.deepEqual(await where(), ['develop', '', 'origin/develop', 1, 3, 'features/tariffs']);
  assert.equal(
    (await backend.call(Git.method.checkout, { projectId, ref: 'develop' })).message,
    'develop is checked out already',
  );

  assert.equal(
    (
      await backend.call(Git.method.renameBranch, {
        projectId,
        name: 'features/tariffs',
        to: 'features/tariff-classes',
      })
    ).message,
    'Renamed features/tariffs to features/tariff-classes',
  );
  assert.deepEqual(await where(), ['develop', '', 'origin/develop', 1, 3, 'features/tariff-classes']);
  assert.deepEqual(
    [await refOf('features/tariffs'), (await refOf('features/tariff-classes'))!.hash],
    [undefined, made],
  );
  const taken = await refused(
    backend.call(Git.method.renameBranch, { projectId, name: 'features/tariff-classes', to: 'develop' }),
  );
  assert.deepEqual([taken.code, taken.message], ['git', "fatal: a branch named 'develop' already exists"]);

  /* the branch that is checked out is not deleted, and one that is not there is not either */
  const checkedOut = await refused(backend.call(Git.method.deleteBranch, { projectId, name: 'develop' }));
  assert.deepEqual(
    [checkedOut.code, checkedOut.message],
    ['invalid', 'develop is checked out: check out another branch before it is deleted.'],
  );
  const none = await refused(backend.call(Git.method.deleteBranch, { projectId, name: 'nope' }));
  assert.deepEqual([none.code, none.message], ['unknown', 'There is no branch nope here.']);
  /* one with a commit no other has is deleted only where that is said, and its commit is gone from the log */
  const kept = await refused(backend.call(Git.method.deleteBranch, { projectId, name: 'features/tariff-classes' }));
  assert.deepEqual(
    [kept.code, kept.message],
    ['git', "error: the branch 'features/tariff-classes' is not fully merged"],
  );
  const before = await log();
  const deleted = await backend.call(Git.method.deleteBranch, {
    projectId,
    name: 'features/tariff-classes',
    unmerged: true,
  });
  assert.deepEqual(
    [deleted.message, deleted.hash],
    ['Deleted branch features/tariff-classes, with 1 commit that was not merged', made],
  );
  assert.deepEqual(await where(), ['develop', '', 'origin/develop', 1, 3, '']);
  assert.ok(before.some(commit => commit.hash === made) && !(await log()).some(commit => commit.hash === made));
  /* "Restore": the branch is made again at the commit it was at, and the log has that commit where it was */
  await backend.call(Git.method.createBranch, { projectId, name: 'features/tariff-classes', at: deleted.hash });
  assert.equal((await refOf('features/tariff-classes'))!.hash, made);
  assert.deepEqual(
    (await log()).map(commit => commit.hash),
    before.map(commit => commit.hash),
  );
  /* a branch that is merged goes without that being said */
  assert.equal(
    (await backend.call(Git.method.deleteBranch, { projectId, name: 'features/load-forecast' })).message,
    'Deleted branch features/load-forecast',
  );
  assert.deepEqual([await refOf('features/load-forecast'), (await log()).length], [undefined, before.length]);

  /* a tag and a commit are checked out with no branch, and the last message is that commit's */
  assert.equal((await backend.call(Git.method.checkout, { projectId, ref: 'v0.8.0' })).message, 'Checked out v0.8.0');
  assert.deepEqual(await where(), ['', 'v0.8.0', '', 0, 0, 'develop']);
  const tagged = (await log()).find(commit => commit.hash === '2f8c9d6')!;
  assert.equal((await root()).lastMessage, tagged.message);
  assert.equal((await backend.call(Git.method.checkout, { projectId, ref: '40f6a3d' })).message, 'Checked out 40f6a3d');
  assert.deepEqual(await where(), ['', '40f6a3d', '', 0, 0, 'develop']);
  const gone = await refused(backend.call(Git.method.checkout, { projectId, ref: 'nope' }));
  assert.deepEqual([gone.code, gone.message], ['git', 'fatal: invalid reference: nope']);
  /* a commit with no branch moves what is checked out, and is told of as that */
  const [another] = (await root()).changes;
  await backend.call(Git.method.commit, {
    projectId,
    message: 'On no branch',
    files: [{ itemId: another.itemId, path: another.files[0].path }],
  });
  const loose = (await log())[0];
  assert.deepEqual([loose.message, loose.parents, (await root()).detached], ['On no branch', ['40f6a3d'], loose.hash]);
  const noBranch = await refused(backend.call(Git.method.update, { projectId }));
  assert.deepEqual(
    [noBranch.code, noBranch.message],
    ['invalid', 'No branch is checked out: there is nothing to update.'],
  );

  /* a branch of a remote is checked out as a branch of its name here, which follows it */
  assert.equal(
    (await backend.call(Git.method.checkout, { projectId, ref: 'origin/features/outage-map' })).message,
    'Checked out features/outage-map',
  );
  assert.deepEqual(await where(), ['features/outage-map', '', 'origin/features/outage-map', 0, 0, 'develop']);
  assert.equal((await refOf('features/outage-map'))!.hash, (await refOf('origin/features/outage-map'))!.hash);
  /* what was committed on no branch is in no log any more */
  assert.ok(!(await log()).some(commit => commit.hash === loose.hash));
  /* and a second time as the one that is there */
  await backend.call(Git.method.checkout, { projectId, ref: 'develop' });
  await backend.call(Git.method.checkout, { projectId, ref: 'origin/features/outage-map' });
  assert.deepEqual(
    [(await root()).branch, (await root()).refs.filter(ref => ref.name === 'features/outage-map').length],
    ['features/outage-map', 1],
  );
  assert.deepEqual((await root()).recent, ['develop']);

  /* the branch that is checked out is renamed as any other, and follows what it followed */
  await backend.call(Git.method.renameBranch, { projectId, name: 'features/outage-map', to: 'features/map' });
  assert.deepEqual(await where(), ['features/map', '', 'origin/features/outage-map', 0, 0, 'develop']);
  /* its commits are not what is checked out then, and the branch it follows has them: it is merged, and goes */
  await backend.call(Git.method.checkout, { projectId, ref: 'develop' });
  const all = (await log()).length;
  assert.equal(
    (await backend.call(Git.method.deleteBranch, { projectId, name: 'features/map' })).message,
    'Deleted branch features/map',
  );
  assert.equal((await log()).length, all);
});

test('a branch is merged and rebased, and is compared with what is checked out', async () => {
  let { backend, projectId } = await open();
  const log = async () => (await backend.call(Git.method.log, { projectId })).commits;
  const root = async () => (await backend.call(Git.method.read, { projectId })).roots[0];
  const hashOf = async (name: string) => (await root()).refs.find(ref => ref.name === name)!.hash;
  const counts = async () => [(await root()).ahead, (await root()).behind];
  const before = await log();
  const [develop, theirs, map] = [
    await hashOf('develop'),
    await hashOf('origin/develop'),
    await hashOf('origin/features/outage-map'),
  ];

  /* beside the branch it follows: what each has that the other has not, and the files that are another there */
  const beside = await backend.call(Git.method.compare, { projectId, ref: 'origin/develop' });
  assert.deepEqual(
    [beside.theirs.map(commit => commit.hash), beside.ours.map(commit => commit.hash)],
    [[theirs, map, 'e84b112'], [develop]],
  );
  assert.ok(beside.files.length > 0 && beside.files.every(file => file.path && file.itemId));
  assert.equal(new Set(beside.files.map(file => file.itemId)).size, beside.files.length);
  const same = await backend.call(Git.method.compare, { projectId, ref: 'features/load-forecast' });
  /* a branch that is merged has nothing of its own, and its files are others all the same: the branch went on */
  assert.ok(same.theirs.length === 0 && same.ours.length > 0 && same.files.length > 0);

  /* nothing to merge, a merge that is refused, and one that makes a merge commit */
  assert.equal(
    (await backend.call(Git.method.merge, { projectId, ref: 'features/load-forecast' })).message,
    'Already up to date',
  );
  const itself = await refused(backend.call(Git.method.merge, { projectId, ref: 'develop' }));
  assert.deepEqual([itself.code, itself.message], ['invalid', 'develop is the branch that is checked out.']);
  const none = await refused(backend.call(Git.method.rebase, { projectId, ref: 'nope' }));
  assert.deepEqual([none.code, none.message], ['unknown', 'There is no branch or tag nope here.']);
  assert.equal(
    (await backend.call(Git.method.merge, { projectId, ref: 'origin/features/outage-map' })).message,
    'Merged origin/features/outage-map into develop',
  );
  let now = await log();
  assert.equal(now.length, before.length + 1);
  assert.deepEqual(
    [now[0].message, now[0].parents, await hashOf('develop')],
    ["Merge remote-tracking branch 'origin/features/outage-map' into develop", [develop, map], now[0].hash],
  );
  /* the merge commit and its own commit are not pushed, and of what the remote has only its merge is not here */
  assert.deepEqual(await counts(), [2, 1]);

  /* a branch with nothing of its own is moved forward, with no commit made */
  await backend.call(Git.method.checkout, { projectId, ref: 'features/load-forecast' });
  assert.equal(
    (await backend.call(Git.method.merge, { projectId, ref: 'develop' })).message,
    'Merged develop into features/load-forecast',
  );
  assert.deepEqual([await hashOf('features/load-forecast'), (await log()).length], [now[0].hash, now.length]);

  /* with no branch checked out there is nothing to merge into */
  await backend.call(Git.method.checkout, { projectId, ref: 'v0.8.0' });
  const loose = await refused(backend.call(Git.method.merge, { projectId, ref: 'develop' }));
  assert.deepEqual(
    [loose.code, loose.message],
    ['invalid', 'No branch is checked out: there is nothing to merge into.'],
  );

  /* rebased: the branch's own commit is made again on top of the other, and the log is as long as it was */
  ({ backend, projectId } = await open());
  assert.equal(
    (await backend.call(Git.method.rebase, { projectId, ref: 'origin/develop' })).message,
    'Rebased develop on origin/develop',
  );
  now = await log();
  assert.equal(now.length, before.length);
  assert.deepEqual(
    [now[0].message, now[0].parents, now[0].hash === develop, await hashOf('develop')],
    [before.find(commit => commit.hash === develop)!.message, [theirs], false, now[0].hash],
  );
  assert.deepEqual(await counts(), [1, 0]);
  assert.equal(
    (await backend.call(Git.method.rebase, { projectId, ref: 'origin/develop' })).message,
    'develop is up to date with origin/develop',
  );

  /* a branch that is not checked out is counted against the one it follows as that one moves */
  ({ backend, projectId } = await open());
  await backend.call(Git.method.createBranch, { projectId, name: 'review', at: 'origin/develop' });
  await backend.call(Git.method.push, { projectId, forceWithLease: true });
  const review = (await root()).refs.find(ref => ref.name === 'review')!;
  assert.deepEqual([review.upstream, review.ahead, review.behind], ['origin/develop', 3, 1]);
});

test('a commit is read with its files and the branches that have it, and is cherry-picked and reverted', async () => {
  const { backend, projectId } = await open();
  const log = async () => (await backend.call(Git.method.log, { projectId })).commits;
  const root = async () => (await backend.call(Git.method.read, { projectId })).roots[0];
  const all = await log();
  /* the log from a moment on */
  const since = (await backend.call(Git.method.log, { projectId, since: all[4].at })).commits;
  assert.ok(since.length >= 5 && since.length < all.length);
  assert.ok(since.every(commit => Date.parse(commit.at) >= Date.parse(all[4].at)));

  const read = await backend.call(Git.method.readCommit, { projectId, hash: 'd3371f9' });
  assert.deepEqual(
    [read.commit!.hash, read.fullMessage, read.branches],
    ['d3371f9', 'Bind outage table to the Grid topology ontology', ['origin/develop', 'origin/features/outage-map']],
  );
  assert.deepEqual(
    read.files.map(file => [file.itemId, file.state]),
    read.commit!.touched.map(touched => [touched.itemId, ChangeState.MODIFIED]),
  );
  assert.ok(read.files.length === 3 && read.files.every(file => file.path));
  const oldest = await backend.call(Git.method.readCommit, { projectId, hash: 'f05a1b3' });
  assert.deepEqual(
    [oldest.files.length, oldest.branches],
    [3, ['develop', 'origin/develop', 'origin/features/outage-map', 'features/load-forecast']],
  );
  /* by the start of its hash as well */
  assert.equal((await backend.call(Git.method.readCommit, { projectId, hash: 'd337' })).commit!.hash, 'd3371f9');
  for (const hash of ['nope', ' ']) {
    const no = await refused(backend.call(Git.method.readCommit, { projectId, hash }));
    assert.deepEqual([no.code, no.message], ['unknown', `There is no commit ${hash.trim()} here.`]);
  }
  assert.equal(
    (await refused(backend.call(Git.method.readCommit, { projectId, root: 'x', hash: 'd3371f9' }))).code,
    'unknown',
  );

  /* cherry-picked: a commit of its own on top, by who made the first one, committed by the person */
  assert.equal(
    (await backend.call(Git.method.cherryPick, { projectId, hash: 'd3371f9' })).message,
    'Cherry-pick successful: d3371f9 Bind outage table to the Grid topology ontology',
  );
  const [picked] = await log();
  assert.deepEqual(
    [picked.message, picked.author, picked.committer, picked.parents, picked.at, picked.touched.length],
    ['Bind outage table to the Grid topology ontology', 'Priya Nair', 'Sam Rivera', ['a91f3c2'], read.commit!.at, 3],
  );
  assert.ok(picked.hash !== 'd3371f9' && (await log()).length === all.length + 1);
  const now = await root();
  assert.deepEqual([now.ahead, now.refs.find(ref => ref.name === 'develop')!.hash], [2, picked.hash]);
  /* what is behind the branch already is not applied again, and a merge is refused in git's words */
  const here = await refused(backend.call(Git.method.cherryPick, { projectId, hash: '5c0e8aa' }));
  assert.deepEqual(
    [here.code, here.message],
    ['invalid', '5c0e8aa is behind what is checked out already: there is nothing to apply.'],
  );
  const merge = await refused(backend.call(Git.method.cherryPick, { projectId, hash: '7be20d4' }));
  assert.deepEqual(
    [merge.code, merge.message],
    ['git', 'error: commit 7be20d4 is a merge but no -m option was given.'],
  );
  assert.equal((await refused(backend.call(Git.method.cherryPick, { projectId, hash: 'nope' }))).code, 'unknown');

  /* reverted: a commit of the person's own that takes it back */
  assert.equal(
    (await backend.call(Git.method.revert, { projectId, hash: picked.hash })).message,
    `Revert successful: ${picked.hash} Bind outage table to the Grid topology ontology`,
  );
  const [reverted] = await log();
  assert.deepEqual(
    [reverted.message, reverted.author, reverted.committer, reverted.parents, reverted.touched.length],
    ['Revert "Bind outage table to the Grid topology ontology"', 'Sam Rivera', '', [picked.hash], 3],
  );
  assert.equal((await root()).ahead, 3);
  const elsewhere = await refused(backend.call(Git.method.revert, { projectId, hash: 'd3371f9' }));
  assert.deepEqual(
    [elsewhere.code, elsewhere.message],
    ['invalid', 'd3371f9 is not behind what is checked out: there is nothing to take back.'],
  );
  assert.equal((await refused(backend.call(Git.method.revert, { projectId, hash: 'c2d9e07' }))).code, 'git');

  /* a commit that added an item is taken back by one that deletes it, and the other way round */
  const added = (await root()).changes.find(change => change.files[0].state === ChangeState.ADDED)!;
  await backend.call(Git.method.commit, {
    projectId,
    message: 'One more',
    files: [{ itemId: added.itemId, path: added.files[0].path }],
  });
  const [more] = await log();
  await backend.call(Git.method.revert, { projectId, hash: more.hash });
  const [gone] = await log();
  assert.deepEqual([more.touched[0].state, gone.touched[0].state], [ChangeState.ADDED, ChangeState.DELETED]);
  await backend.call(Git.method.revert, { projectId, hash: gone.hash });
  assert.equal((await log())[0].touched[0].state, ChangeState.ADDED);

  /* a commit of the person's own that is cherry-picked names nobody else, and one on no branch is picked as well */
  await backend.call(Git.method.createBranch, { projectId, name: 'side', at: '5c0e8aa', checkout: true });
  const [change] = (await root()).changes;
  await backend.call(Git.method.commit, {
    projectId,
    message: 'Of the side',
    files: [{ itemId: change.itemId, path: change.files[0].path }],
  });
  const [side] = await log();
  /* a branch that follows none is ahead of nothing, whatever is picked onto it */
  await backend.call(Git.method.cherryPick, { projectId, hash: 'd3371f9' });
  assert.deepEqual([(await root()).branch, (await root()).upstream, (await root()).ahead], ['side', '', 0]);
  await backend.call(Git.method.checkout, { projectId, ref: 'v0.8.0' });
  await backend.call(Git.method.cherryPick, { projectId, hash: side.hash });
  const [loose] = await log();
  assert.deepEqual(
    [loose.message, loose.author, loose.committer, loose.parents, (await root()).detached === loose.hash],
    ['Of the side', 'Sam Rivera', '', ['2f8c9d6'], true],
  );
});

test('the branch is reset to a commit soft, mixed and hard', async () => {
  let { backend, projectId } = await open();
  const log = async () => (await backend.call(Git.method.log, { projectId })).commits.map(commit => commit.hash);
  const root = async () => (await backend.call(Git.method.read, { projectId })).roots[0];
  const develop = async () => {
    const now = await root();
    return [now.refs.find(ref => ref.name === 'develop')!.hash, now.ahead, now.behind];
  };
  const changed = async () => (await root()).changes.map(change => change.itemId);
  const top = (await backend.call(Git.method.readCommit, { projectId, hash: 'a91f3c2' })).commit!;
  const before = await changed();
  /* of the items the commit touched, one is not changed yet */
  const fresh = top.touched.map(touched => touched.itemId).filter(itemId => !before.includes(itemId));
  assert.equal(fresh.length, 1);

  const unsaid = await refused(backend.call(Git.method.reset, { projectId, hash: '5c0e8aa' }));
  assert.deepEqual([unsaid.code, unsaid.message], ['invalid', 'Choose how the branch is reset: soft, mixed or hard.']);
  assert.equal(
    (await refused(backend.call(Git.method.reset, { projectId, hash: 'nope', mode: ResetMode.SOFT }))).code,
    'unknown',
  );
  assert.equal(
    (await refused(backend.call(Git.method.reset, { projectId, root: 'x', hash: '5c0e8aa', mode: ResetMode.SOFT })))
      .code,
    'unknown',
  );

  /* soft and mixed: the commit is gone from the log, and what it changed is changed and not committed */
  for (const mode of [ResetMode.SOFT, ResetMode.MIXED]) {
    ({ backend, projectId } = await open());
    assert.equal(
      (await backend.call(Git.method.reset, { projectId, hash: '5c0e8aa', mode })).message,
      'Reset develop to 5c0e8aa',
    );
    assert.deepEqual(await develop(), ['5c0e8aa', 0, 3]);
    assert.ok(!(await log()).includes('a91f3c2'));
    assert.deepEqual(await changed(), [...before, ...fresh]);
    const now = await root();
    const again = now.changes.find(change => change.itemId === fresh[0])!;
    assert.deepEqual(
      again.files.map(file => [file.state, file.changelist, Boolean(file.path)]),
      [
        [
          ChangeState.MODIFIED,
          (await backend.call(Git.method.read, { projectId })).changelists.find(list => list.active)!.id,
          true,
        ],
      ],
    );
    assert.equal(
      (await backend.call(Git.method.read, { projectId })).items.find(item => item.itemId === fresh[0])!.state,
      ChangeState.MODIFIED,
    );
  }

  /* hard: nothing is changed any more */
  ({ backend, projectId } = await open());
  await backend.call(Git.method.reset, { projectId, hash: '5c0e8aa', mode: ResetMode.HARD });
  assert.deepEqual([await develop(), await changed()], [['5c0e8aa', 0, 3], []]);
  assert.ok(
    (await backend.call(Git.method.read, { projectId })).items.every(item => item.state === ChangeState.UNSPECIFIED),
  );

  /* to a commit the branch has not behind it: the branch is where that one is, with nothing to push or to take in */
  ({ backend, projectId } = await open());
  await backend.call(Git.method.reset, { projectId, hash: '7be20d4', mode: ResetMode.HARD });
  assert.deepEqual(await develop(), ['7be20d4', 0, 0]);
  assert.ok(!(await log()).includes('a91f3c2') && (await log()).includes('d3371f9'));
  /* a commit that another branch has stays in the log */
  await backend.call(Git.method.reset, { projectId, hash: 'b7730c8', mode: ResetMode.HARD });
  assert.deepEqual(await develop(), ['b7730c8', 0, 8]);
  assert.ok((await log()).includes('40f6a3d') && (await log()).includes('7be20d4'));

  /* of two commits that are gone, the older one says what became of an item: one that was added and then deleted
     is added and not committed, as it was before the two */
  ({ backend, projectId } = await open());
  const added = (await root()).changes.find(change => change.files[0].state === ChangeState.ADDED)!;
  await backend.call(Git.method.commit, {
    projectId,
    message: 'One more',
    files: [{ itemId: added.itemId, path: added.files[0].path }],
  });
  await backend.call(Git.method.revert, { projectId, hash: (await log())[0] });
  assert.deepEqual(await develop(), [(await log())[0], 3, 3]);
  await backend.call(Git.method.reset, { projectId, hash: 'a91f3c2', mode: ResetMode.MIXED });
  assert.deepEqual(await develop(), ['a91f3c2', 1, 3]);
  assert.deepEqual(
    (await root()).changes.find(change => change.itemId === added.itemId)!.files.map(file => file.state),
    [ChangeState.ADDED],
  );

  /* with no branch checked out there is nothing to reset */
  await backend.call(Git.method.checkout, { projectId, ref: 'v0.8.0' });
  const none = await refused(backend.call(Git.method.reset, { projectId, hash: 'f05a1b3', mode: ResetMode.HARD }));
  assert.deepEqual([none.code, none.message], ['invalid', 'No branch is checked out: there is nothing to reset.']);
});

test('a file has both of its texts between commits and beside what it is now, the commits that touched it as its history, and a commit for each of its lines', async () => {
  const { backend, projectId } = await open();
  const root = async () => (await backend.call(Git.method.read, { projectId })).roots[0];
  type Named = { itemId?: string; path?: string };
  const diff = (file: Named, from = '', to = '') => backend.call(Git.method.diff, { projectId, file, from, to });
  const history = async (file: Named) => (await backend.call(Git.method.fileHistory, { projectId, file })).commits;
  const annotate = (file: Named) => backend.call(Git.method.annotate, { projectId, file });

  /* a file of a commit, named by its path as the details of a commit name it: its history is the commits of the
     branch that touched its item, the newest first, each with the one before it as its parent */
  const read = await backend.call(Git.method.readCommit, { projectId, hash: 'd3371f9' });
  const of = read.files.at(-1)!;
  const file = { path: of.path };
  const commits = await history(file);
  const logged = (
    await backend.call(Git.method.log, { projectId, branch: (await root()).branch, file: { itemId: of.itemId } })
  ).commits;
  assert.deepEqual(
    commits.map(commit => commit.hash),
    logged.map(commit => commit.hash),
  );
  /* a commit that is not behind what is checked out is none of them, as the one it was found by */
  assert.ok(commits.length > 2 && !commits.some(commit => commit.hash === 'd3371f9'));
  commits.slice(0, -1).forEach((commit, at) => assert.deepEqual(commit.parents, [commits[at + 1].hash]));
  /* by its item it is the same file */
  assert.deepEqual(
    (await history({ itemId: of.itemId })).map(commit => commit.hash),
    commits.map(commit => commit.hash),
  );
  assert.deepEqual(await diff({ itemId: of.itemId }), await diff(file));
  /* a part of it at a time */
  const part = await backend.call(Git.method.fileHistory, { projectId, file, limit: 2 });
  assert.deepEqual([part.commits.map(commit => commit.hash), part.next], [commits.slice(0, 2).map(c => c.hash), '2']);
  const rest = await backend.call(Git.method.fileHistory, { projectId, file, after: part.next });
  assert.deepEqual([rest.commits.map(commit => commit.hash), rest.next], [commits.slice(2).map(c => c.hash), '']);

  /* what a commit did to it: the text before it is how the text after it starts, and the newest commit left it as it
     is checked out; a file with nothing changed is what is checked out */
  const now = await diff(file);
  for (const commit of commits) {
    const did = await diff(file, commit.parents[0] ?? '', commit.hash);
    /* before a commit with no parent there is nothing, and with no commit named what is checked out is answered */
    const grew = commit.parents.length ? did.after.startsWith(did.before) : did.before === now.before;
    assert.ok(!did.afterMissing && !did.notText && grew, `what ${commit.hash} did`);
  }
  assert.deepEqual([now.beforeMissing, now.afterMissing, now.before === now.after], [false, false, true]);
  assert.equal((await diff(file, '', commits[0].hash)).after, now.before);
  const newest = await diff(file, commits[1].hash, commits[0].hash);
  assert.ok(newest.after.length > newest.before.length, 'the newest commit wrote a line');
  assert.equal(newest.after, now.before);
  /* a branch names the commit it is at */
  assert.deepEqual(await diff(file, (await root()).branch), now);
  /* a commit that is not there, and a file that is not */
  assert.equal((await refused(diff(file, 'nope'))).code, 'unknown');
  assert.equal((await refused(diff({ path: 'no/such.file' }))).code, 'gone');
  assert.equal((await refused(diff({}))).code, 'invalid');

  /* each line of it has the commit that wrote it: one of its history, or the oldest there is for what was there
     before, the older ones first */
  const lines = (await annotate(file)).lines;
  assert.equal(lines.length, now.before.split('\n').length - 1);
  const all = (await backend.call(Git.method.log, { projectId })).commits;
  const ages = [all.at(-1)!.hash, ...commits.map(commit => commit.hash).reverse()];
  const order = lines.map(line => ages.lastIndexOf(line.hash));
  assert.ok(
    order.every((age, at) => age >= 0 && (!at || age >= order[at - 1])),
    `the commits of its lines: ${order}`,
  );
  assert.equal(lines.at(-1)!.hash, commits[0].hash);
  assert.deepEqual(
    [lines.at(-1)!.author, lines.at(-1)!.at, lines.at(-1)!.message],
    [commits[0].author, commits[0].at, commits[0].message],
  );

  /* a change that is not committed is the last of the file: what is checked out is how the file starts */
  const changes = (await root()).changes.flatMap(group =>
    group.files.map(one => ({ file: { itemId: group.itemId, path: one.path }, state: one.state })),
  );
  const changed = changes.filter(change => change.state === ChangeState.MODIFIED);
  const added = changes.filter(change => change.state === ChangeState.ADDED);
  assert.ok(changed.length && added.length);
  for (const change of changed) {
    const both = await diff(change.file);
    if (!both.after) continue;
    assert.ok(
      !both.beforeMissing && both.after.startsWith(both.before) && both.after !== both.before,
      change.file.path,
    );
  }
  /* a file that was added has nothing before, no history, and no line a commit wrote */
  for (const change of added) {
    const both = await diff(change.file);
    assert.deepEqual([both.beforeMissing, both.before, both.afterMissing], [true, '', false], change.file.path);
    assert.deepEqual(await history(change.file), []);
    assert.equal((await refused(annotate(change.file))).code, 'git');
  }

  /* a text that is written here is beside the whole of what was checked out, and once it is committed it is what is
     checked out: the commit is in its history, and wrote its last line */
  const before = await backend.call(Content.method.read, { projectId, itemId: of.itemId });
  const typed = before.text + '\nA line more.\n';
  await backend.call(Content.method.write, {
    projectId,
    itemId: of.itemId,
    text: typed,
    baseRevision: before.revision,
  });
  const written = await diff(file);
  assert.deepEqual([written.before, written.after], [now.after, typed]);
  const mine = (await root()).changes.find(group => group.itemId === of.itemId)!;
  await backend.call(Git.method.commit, {
    projectId,
    message: 'A line more',
    files: [{ itemId: of.itemId, path: mine.files[0].path }],
  });
  const committed = await diff(file);
  assert.deepEqual([committed.before, committed.after], [typed, typed]);
  const after = await history(file);
  assert.deepEqual(
    [after.length, after[0].message, after[0].parents],
    [commits.length + 1, 'A line more', [commits[0].hash]],
  );
  assert.equal((await annotate(file)).lines.at(-1)!.hash, after[0].hash);
});

test('nothing is ever in conflict where no file is behind a commit, and nothing is in the middle of anything', async () => {
  const { backend, projectId } = await open();
  const file = { path: 'README.md' };
  const codes = async (asked: Promise<unknown>[]): Promise<string[]> =>
    Promise.all(asked.map(async one => (await refused(one)).code));
  assert.deepEqual(
    await codes([
      backend.call(Git.method.conflict, { projectId, file }),
      backend.call(Git.method.resolve, { projectId, file, text: '' }),
      backend.call(Git.method.acceptYours, { projectId, files: [file] }),
      backend.call(Git.method.acceptTheirs, { projectId, files: [file] }),
    ]),
    ['gone', 'gone', 'gone', 'gone'],
  );
  assert.deepEqual(
    await codes([
      backend.call(Git.method.conflict, { projectId }),
      backend.call(Git.method.acceptYours, { projectId, files: [] }),
      backend.call(Git.method.continue, { projectId }),
      backend.call(Git.method.abort, { projectId }),
    ]),
    ['invalid', 'invalid', 'invalid', 'invalid'],
  );
  assert.equal((await backend.call(Git.method.read, { projectId })).roots[0].operation, Operation.UNSPECIFIED);
});

test('a project that is not on this computer says so', async () => {
  const { backend } = await open();
  const projects = await backend.call(Projects.method.read, {});
  assert.equal(
    (await refused(backend.call(Projects.method.open, { projectId: projects.projects[1].id }))).message,
    'Only Atlas Platform is available on this computer.',
  );
});
