/* A link that is read as it is checked out: to a folder of the project's own repository, and to another repository
   beside it (Peter, 2026-12-23). What it brings is the person's own, and is changed under the link as the rest of the
   project is, in the files where they are; git is asked of each such folder as a root of its own, and what is changed
   there is committed, shelved, ignored and compared in the repository the folder is in, and in no other. */
// tag: real git
import { leading, nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readdir, readFile, realpath, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { Content } from '../../src/core/storage/gen/adp/storage/v1/content_pb';
import { ChangeState, Git } from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { History } from '../../src/core/storage/gen/adp/storage/v1/history_pb';
import { Levels } from '../../src/core/storage/gen/adp/storage/v1/levels_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { Solution, type Item } from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import { Status } from '../../src/core/storage/gen/adp/storage/v1/status_pb';
import { adp, commit, tempFolder, write } from './on-disk';
import { account, program, SILENT } from './program';
import { hierarchy, refused } from './support';

const MD = 'kind: adp/document-markdown@0.0.1';
const TAKES = ['accepts: [adp/document-markdown, adp/structure-group, adp/structure-area]'];
const HOUSE: Record<string, string> = {
  '.adp': adp(
    'root0000',
    'House',
    'structure-solution',
    [`id: read0000, file: about.md, name: "About", ${MD}`, 'id: lgar0000, folder: garage'],
    TAKES,
  ),
  '.gitignore': '.user.adp\npreview.cache\n',
  '.gitattributes': '.adp text eol=lf merge=union\n',
  'about.md': '# The house\n',
  'garage/.adp': adp('lgar0000', 'Garage', 'structure-link', [], ['link:', '  repository: "../garage-of-ours"']),
};
const GARAGE: Record<string, string> = {
  '.adp': adp(
    'gara0000',
    'Garage of ours',
    'structure-group',
    [`id: tool0000, file: tools.md, name: "Tools", ${MD}`, 'id: shel0000, folder: shelf'],
    TAKES,
    ['place: tool0000, x: 10, y: 20'],
  ),
  '.gitignore': '.user.adp\npreview.cache\n',
  'tools.md': '# Tools\n',
  'shelf/.adp': adp('shel0000', 'Shelf', 'structure-group', [], TAKES),
};

/* a project, and another repository beside it that it links to by the way there */
async function house(more: Record<string, string> = {}) {
  const home = await realpath(await tempFolder('beside'));
  const folder = join(home, 'house');
  const garage = join(home, 'garage-of-ours');
  await write(folder, { ...HOUSE, ...more });
  await write(garage, GARAGE);
  const ofHouse = commit(folder);
  const ofGarage = commit(garage);
  /* the program commits as each repository says: a computer may have no name of its own for git */
  for (const git of [ofHouse, ofGarage]) {
    git('config', 'user.name', 'Dana Lee');
    git('config', 'user.email', 'dana@example.test');
  }
  const { workspace } = await program({
    watching: { watcher: SILENT, timing: { settleMs: 1, longestMs: 5, againMs: 50 } },
  });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const projectId = present((await page.wire.call(Projects.method.add, { folder })).project, 'its project').id;
  await page.wire.call(Projects.method.open, { projectId });
  const call = page.wire.call.bind(page.wire);
  const read = async (): Promise<Item[]> => (await hierarchy(page.wire, projectId)).items;
  const paths = async (): Promise<string[]> => (await read()).slice(1).map(one => `${one.path} | ${one.name}`);
  const problems = async (): Promise<string[]> =>
    (await call(Status.method.read, { projectId })).problems.map(problem => `${problem.code}: ${problem.message}`);
  const text = async (itemId: string, to: string): Promise<unknown> => {
    const { version } = await call(Content.method.read, { projectId, itemId });
    return call(Content.method.write, { projectId, itemId, baseVersion: version, text: to });
  };
  /* what git says of each root: its changes as "state path of item", the path from the item's own folder */
  const roots = async () =>
    Object.fromEntries(
      (await call(Git.method.read, { projectId })).roots.map(root => [
        root.id || 'own',
        root.changes.flatMap(one =>
          one.files.map(file => `${ChangeState[file.state].toLowerCase()} ${file.path} of ${one.itemId}`),
        ),
      ]),
    );
  await read();
  return {
    home,
    folder,
    garage,
    ofHouse,
    ofGarage,
    workspace,
    page,
    projectId,
    call,
    read,
    paths,
    problems,
    text,
    roots,
  };
}
const last = (git: (...args: string[]) => string): string => git('log', '-1', '--format=%s').trim();
const count = (git: (...args: string[]) => string): number => Number(git('rev-list', '--count', 'HEAD'));

test('a link to a repository beside the project shows its files as they are there, and is changed there', async () => {
  const { garage, folder, projectId, call, read, paths, problems, text } = await house();
  assert.deepEqual(await problems(), []);
  assert.deepEqual(await paths(), [
    'about.md | About',
    'garage | Garage',
    'garage/tools.md | Tools',
    'garage/shelf | Shelf',
  ]);
  const link = present(
    present(
      (await read()).find(one => one.id === 'lgar0000'),
      'the value',
    ).link,
    'its link',
  );
  assert.deepEqual([link.repository, link.ref, link.resolved, link.editable], ['../garage-of-ours', '', '', true]);

  /* a document, an element, a folder, a place on the canvas and a note are written where the link leads */
  await text('tool0000', '# Tools\n\nA saw.\n');
  assert.equal(await readFile(join(garage, 'tools.md'), 'utf8'), '# Tools\n\nA saw.\n');
  await call(Solution.method.add, { projectId, parentId: 'lgar0000', kind: 'document-markdown' });
  await call(Solution.method.add, { projectId, parentId: 'lgar0000', kind: 'structure-group' });
  const added = (await read()).filter(one => one.fromLink === 'lgar0000' && !['tool0000', 'shel0000'].includes(one.id));
  assert.equal(added.length, 2);
  for (const one of added) {
    await stat(join(garage, one.path.slice('garage/'.length)));
    assert.match(await readFile(join(garage, '.adp'), 'utf8'), new RegExp(one.id));
  }
  await call(Levels.method.addNote, { projectId, itemId: 'lgar0000', text: 'Tidy up', colour: 'yellow' });
  assert.match(await readFile(join(garage, '.adp'), 'utf8'), /Tidy up/);
  await call(Solution.method.rename, { projectId, itemId: 'tool0000', name: 'Hand tools' });
  assert.match(await readFile(join(garage, '.adp'), 'utf8'), /Hand tools/);
  /* an element moves between the two, and Undo brings it back */
  await call(Solution.method.move, { projectId, itemId: 'read0000', parentId: 'shel0000', beforeId: '' });
  assert.equal(await readFile(join(garage, 'shelf', 'about.md'), 'utf8'), '# The house\n');
  await call(History.method.undo, { projectId });
  assert.equal(await readFile(join(folder, 'about.md'), 'utf8'), '# The house\n');
  /* what the link itself is called is the project's, and nothing of the garage is beside it */
  await call(Solution.method.rename, { projectId, itemId: 'lgar0000', name: 'Shed' });
  assert.match(await readFile(join(folder, 'garage', '.adp'), 'utf8'), /name: "Shed"/);
  assert.match(await readFile(join(garage, '.adp'), 'utf8'), /name: "Garage of ours"/);
  assert.deepEqual(await readdir(join(folder, 'garage')), ['.adp']);
  assert.deepEqual(await problems(), []);
});

test('git is asked of the repository beside the project as a root of its own, and each is committed by itself', async () => {
  const { garage, ofHouse, ofGarage, projectId, call, roots, text } = await house();
  assert.deepEqual(await roots(), { own: [], lgar0000: [] });
  await text('read0000', '# Our house\n');
  await text('tool0000', '# Our tools\n');
  await call(Solution.method.add, { projectId, parentId: 'shel0000', kind: 'document-markdown' });
  const now = await roots();
  assert.deepEqual(now.own, ['modified about.md of read0000']);
  assert.ok(
    present(now.lgar0000, 'now.lgar0000').includes('modified tools.md of tool0000'),
    present(now.lgar0000, 'now.lgar0000').join('\n'),
  );
  assert.ok(
    present(now.lgar0000, 'now.lgar0000').includes('modified .adp of shel0000'),
    present(now.lgar0000, 'now.lgar0000').join('\n'),
  );

  /* what is another in a file is read from the repository it is in */
  const diff = await call(Git.method.diff, {
    projectId,
    root: 'lgar0000',
    file: { itemId: 'tool0000' },
    from: 'HEAD',
    to: '',
  });
  assert.deepEqual([diff.before, diff.after], ['# Tools\n', '# Our tools\n']);

  /* a commit of the garage is in the garage, with its own files and with none of the house */
  await call(Git.method.commit, {
    projectId,
    root: 'lgar0000',
    message: 'Our tools',
    files: [{ itemId: 'tool0000' }],
  });
  assert.deepEqual([last(ofGarage), count(ofGarage), count(ofHouse)], ['Our tools', 2, 1]);
  assert.equal(ofGarage('show', '--format=', '--name-only', 'HEAD').trim(), 'tools.md');
  assert.deepEqual((await roots()).own, ['modified about.md of read0000']);
  await call(Git.method.commit, { projectId, message: 'Our house', files: [{ itemId: 'read0000' }] });
  assert.deepEqual([last(ofHouse), count(ofHouse), count(ofGarage)], ['Our house', 2, 2]);
  assert.deepEqual((await roots()).own, []);

  /* its log and a commit of it are its own, by their paths in the project */
  const log = await call(Git.method.log, { projectId, root: 'lgar0000' });
  assert.deepEqual(
    log.commits.map(one => one.message),
    ['Our tools', 'As it was written'],
  );
  const shown = await call(Git.method.readCommit, { projectId, root: 'lgar0000', hash: nth(log.commits, 0).hash });
  assert.deepEqual(
    shown.files.map(file => [file.path, file.itemId]),
    [['garage/tools.md', 'tool0000']],
  );
  /* a file of the one cannot be committed in the other */
  await text('read0000', '# House\n');
  assert.notEqual(
    (
      await refused(
        call(Git.method.commit, { projectId, root: 'lgar0000', message: 'x', files: [{ itemId: 'read0000' }] }),
      )
    ).code,
    '',
  );
  assert.equal(count(ofGarage), 2);
  assert.equal(await readFile(join(garage, 'tools.md'), 'utf8'), '# Our tools\n');
});

test('rolling back, shelving, ignoring and branching are of the repository the files are in', async () => {
  const { garage, folder, ofHouse, ofGarage, projectId, call, roots, text } = await house();
  const root = 'lgar0000';
  await text('read0000', '# Our house\n');
  await text('tool0000', '# Our tools\n');
  await call(Git.method.rollback, { projectId, root, files: [{ itemId: 'tool0000' }] });
  assert.equal(await readFile(join(garage, 'tools.md'), 'utf8'), '# Tools\n');
  assert.deepEqual(await roots(), { own: ['modified about.md of read0000'], lgar0000: [] });

  await text('tool0000', '# Other tools\n');
  await call(Git.method.shelve, { projectId, root, name: 'Tools', files: [{ itemId: 'tool0000' }] });
  assert.equal(await readFile(join(garage, 'tools.md'), 'utf8'), '# Tools\n');
  const [shelved] = leading((await call(Git.method.readShelf, { projectId })).shelved, 1);
  /* it comes back where it was, whichever root the call names */
  await call(Git.method.unshelve, { projectId, id: shelved.id });
  assert.equal(await readFile(join(garage, 'tools.md'), 'utf8'), '# Other tools\n');

  await writeFile(join(garage, 'list.txt'), 'Nails\n');
  await call(Git.method.setIgnored, { projectId, ownerId: root, path: 'list.txt', ignored: true });
  assert.match(await readFile(join(garage, '.gitignore'), 'utf8'), /^\/list\.txt$/m);
  assert.doesNotMatch(await readFile(join(folder, '.gitignore'), 'utf8'), /list/);
  assert.equal(ofGarage('status', '--porcelain', 'list.txt'), '');

  await call(Git.method.createBranch, { projectId, root, name: 'shelves', checkout: true });
  assert.equal(ofGarage('branch', '--show-current').trim(), 'shelves');
  assert.equal(ofHouse('branch', '--show-current').trim(), 'main');
});

test('a link beside the project that leads nowhere says so in words', async () => {
  const { home, garage, folder, workspace, projectId, problems } = await house();
  await rename(garage, join(home, 'elsewhere'));
  /* the link is followed anew when its own file is another */
  const again = async (): Promise<void> => {
    const file = join(folder, 'garage', '.adp');
    await writeFile(file, (await readFile(file, 'utf8')).replace(/^name: "(.*)"$/m, 'name: "$1 again"'));
    await workspace.opened.changed(projectId, ['garage/.adp']);
  };
  await again();
  assert.deepEqual(await problems(), [
    'link: garage/.adp is a link that cannot be followed. There is no folder ../garage-of-ours beside this repository.',
  ]);
  await mkdir(garage);
  await write(garage, GARAGE);
  await again();
  assert.deepEqual(await problems(), [
    'link: garage/.adp is a link that cannot be followed. ../garage-of-ours is not a Git repository.',
  ]);
  execFileSync('git', ['init', '--quiet'], { cwd: garage });
  await again();
  assert.deepEqual(await problems(), []);
});
