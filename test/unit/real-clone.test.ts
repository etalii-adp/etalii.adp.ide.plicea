/* A project from an address (FR-006, FR-037; contracts/workspace-service.md, "A project from an address"): a
   repository is cloned into a folder the person names, with the branch or the tag that was asked checked out, and the
   project in its root folder is entered in the person's list. Where git refuses nothing is left behind, and an
   address with a password in it is not taken. */
// tag: real git
import assert from 'node:assert/strict';
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { example } from '../../src/storage/backends/_example';
import { InPage } from '../../src/storage/backends/common/in-page';
import { makeWorld } from '../../src/storage/backends/common/server';
import { Projects } from '../../src/storage/gen/adp/storage/v1/projects_pb';
import { cloneFolderName } from '../../src/storage/rules';
import { NO_GIT } from '../../workspace/git/run';
import { gitIn, tempFolder } from './on-disk';
import { account, program, SILENT, told, type Page } from './program';
import { shop } from './real-shop';
import { hierarchy, refused } from './support';

async function workspaceOf(): Promise<Page> {
  const { workspace } = await program({ watching: { watcher: SILENT } });
  return account(workspace, 'Dana Lee', 'dana@example.test');
}
const there = (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    () => false,
  );
/* a shop somebody else has, with a branch that has a commit of its own and a tag at the first commit */
async function origin(name: string, root = '') {
  const from = await shop(name, root);
  from.git('tag', 'v1.0');
  from.git('switch', '--quiet', '-c', 'features/notes');
  await writeFile(join(from.folder, 'notes.md'), '# Notes\n\nOn a branch.\n');
  from.git('commit', '--quiet', '-am', 'Notes on a branch');
  from.git('switch', '--quiet', 'main');
  return from;
}

test('a repository is cloned into a folder the person names that is not there yet, and its project is the first of the list and opens', async () => {
  const from = await origin('clone-from');
  const page = await workspaceOf();
  const folder = join(await tempFolder('clone-into'), 'made', 'the shop');
  const { project } = await page.wire.call(Projects.method.clone, { address: ` ${from.repository} `, folder });
  assert.deepEqual(
    [project!.name, project!.path, project!.repository, project!.root, project!.ref, project!.branch],
    ['Shop', folder, folder, '', 'main', 'main'],
  );
  /* a clone as git in a terminal makes one: it follows where it came from, and nothing in it is changed */
  const git = gitIn(folder);
  assert.equal(git('remote', 'get-url', 'origin').trim(), from.repository);
  assert.equal(git('rev-parse', 'HEAD'), from.git('rev-parse', 'main'));
  assert.equal(git('rev-parse', '--abbrev-ref', 'main@{upstream}').trim(), 'origin/main');
  assert.equal(git('status', '--porcelain', '--untracked-files=all'), '');
  assert.equal(git('rev-parse', 'origin/features/notes'), from.git('rev-parse', 'features/notes'));

  const list = await page.wire.call(Projects.method.read, {});
  assert.deepEqual([list.projects.map(one => one.name), list.lastOpenedId], [['Shop'], project!.id]);
  assert.equal(told(page.events, 'Projects').length, 1);
  const opened = await page.wire.call(Projects.method.open, { projectId: project!.id });
  assert.equal(opened.project!.errors, 0);
  assert.deepEqual(
    (await hierarchy(page.wire, project!.id)).items.map(item => item.name),
    ['Shop', 'Docs', 'Guide', 'Notes'],
  );

  /* a second clone into that folder is none: it is not empty any more */
  assert.equal(
    (await refused(page.wire.call(Projects.method.clone, { address: from.repository, folder }))).code,
    'not-empty',
  );
});

test('a clone has the branch that was asked checked out, following the one it is of, or the tag, with no branch', async () => {
  const from = await origin('clone-ref');
  const page = await workspaceOf();
  const base = await tempFolder('clone-ref-into');

  const branch = await page.wire.call(Projects.method.clone, {
    address: from.repository,
    folder: join(base, 'branch'),
    ref: ' features/notes ',
  });
  assert.deepEqual([branch.project!.ref, branch.project!.branch], ['features/notes', 'features/notes']);
  const onBranch = gitIn(join(base, 'branch'));
  assert.equal(onBranch('symbolic-ref', '--short', 'HEAD').trim(), 'features/notes');
  assert.equal(onBranch('rev-parse', 'HEAD'), from.git('rev-parse', 'features/notes'));
  assert.equal(onBranch('rev-parse', '--abbrev-ref', '@{upstream}').trim(), 'origin/features/notes');

  const tag = await page.wire.call(Projects.method.clone, {
    address: from.repository,
    folder: join(base, 'tag'),
    ref: 'v1.0',
  });
  assert.equal(tag.project!.ref, 'v1.0');
  const onTag = gitIn(join(base, 'tag'));
  assert.equal(onTag('rev-parse', '--abbrev-ref', 'HEAD').trim(), 'HEAD');
  assert.equal(onTag('rev-parse', 'HEAD'), from.git('rev-parse', 'v1.0'));
  /* both are in the list, the last one first */
  const list = await page.wire.call(Projects.method.read, {});
  assert.deepEqual(
    list.projects.map(one => [one.path, one.ref]),
    [
      [join(base, 'tag'), 'v1.0'],
      [join(base, 'branch'), 'features/notes'],
    ],
  );
});

test('a project that is a folder of a repository that holds other things is entered by its root folder, in a folder that is there and empty', async () => {
  const from = await origin('clone-root', 'apps/shop');
  const page = await workspaceOf();
  const folder = join(await tempFolder('clone-root-into'), 'whole');
  await mkdir(folder);
  const { project } = await page.wire.call(Projects.method.clone, {
    address: from.repository,
    folder,
    root: '\\apps\\shop/',
  });
  assert.deepEqual(
    [project!.name, project!.path, project!.repository, project!.root, project!.ref],
    ['Shop', join(folder, 'apps', 'shop'), folder, 'apps/shop', 'main'],
  );
  /* the whole repository is cloned: what is beside the project is there as well */
  assert.ok(await there(join(folder, 'outside.txt')));
  await page.wire.call(Projects.method.open, { projectId: project!.id });
  assert.equal((await hierarchy(page.wire, project!.id)).items[0].name, 'Shop');
});

test('a folder that is not named is made of the name of the repository in the person’s own folder, and ~ is that folder, in the address as well', async () => {
  for (const [address, name] of [
    ['https://git.example.com/team/shop.git', 'shop'],
    ['https://git.example.com/team/Web Shop/', 'Web Shop'],
    ['git@git.example.com:team/shop.git', 'shop'],
    ['git@git.example.com:shop', 'shop'],
    ['ssh://git@git.example.com:22/team/shop.git/', 'shop'],
    ['/home/dana/git/shop', 'shop'],
    ['C:\\git\\adp\\shop\\', 'shop'],
    ['https://git.example.com/a<b>|c.git', 'a b c'],
    ['https://git.example.com/', 'git.example.com'],
    ['https://git.example.com/..', 'repository'],
    ['  ', 'repository'],
  ])
    assert.equal(cloneFolderName(address), name, address);

  const home = await tempFolder('clone-home');
  const before = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  process.env.HOME = process.env.USERPROFILE = home;
  try {
    const from = await origin('clone-home-from');
    const page = await workspaceOf();
    const made = await page.wire.call(Projects.method.clone, { address: from.repository });
    assert.equal(made.project!.path, join(home, 'git', 'clone'));
    /* a repository of the person's own folder, cloned into another folder of it */
    const named = await page.wire.call(Projects.method.clone, { address: '~/git/clone', folder: '~/work/second' });
    assert.equal(named.project!.path, join(home, 'work', 'second'));
    assert.equal(gitIn(join(home, 'work', 'second'))('remote', 'get-url', 'origin').trim(), join(home, 'git', 'clone'));
  } finally {
    process.env.HOME = before.HOME;
    if (before.USERPROFILE === undefined) delete process.env.USERPROFILE;
    else process.env.USERPROFILE = before.USERPROFILE;
  }
});

test('a clone is refused without an address, with one that is none or holds a password, into a folder that is not empty, and for a name or a root folder that is none; nothing is made then', async () => {
  const from = await origin('clone-refused-from');
  const page = await workspaceOf();
  const base = await tempFolder('clone-refused');
  const into = join(base, 'new');
  const code = async (request: Record<string, unknown>): Promise<[string, string]> => {
    const answer = await refused(
      page.wire.call(Projects.method.clone, { address: from.repository, folder: into, ...request }),
    );
    return [answer.code, answer.message];
  };
  await writeFile(join(base, 'a-file'), 'x');
  await mkdir(join(base, 'held'));
  await writeFile(join(base, 'held', 'readme.md'), '# Held\n');
  await mkdir(join(base, 'started'));
  gitIn(join(base, 'started'))('init', '--quiet');

  assert.deepEqual(await code({ address: '  ' }), ['incomplete', 'Enter the address of the repository.']);
  const NONE = 'That is not an address a repository is cloned from.';
  assert.deepEqual(await code({ address: 'ext::sh -c "touch made"' }), ['invalid', NONE]);
  assert.deepEqual(await code({ address: '--upload-pack=touch made' }), ['invalid', NONE]);
  /* the person's own are with git's credential helper and the SSH agent, and no address holds one (FR-037) */
  const KEPT =
    'An address with a password or a token in it is not taken here. Leave it out: git asks its credential helper, as in a terminal.';
  for (const address of [
    'https://dana:a-pass-phrase@127.0.0.1:9/shop.git',
    'ssh://dana:a-pass-phrase@127.0.0.1:9/shop.git',
    'https://a-token-of-somebody@127.0.0.1:9/shop.git',
  ])
    assert.deepEqual(await code({ address }), ['invalid', KEPT], address);

  assert.deepEqual(await code({ folder: 'relative/folder' }), [
    'not-a-folder',
    'relative/folder is not a whole path. Enter the folder as your computer names it.',
  ]);
  assert.deepEqual(await code({ folder: join(base, 'a-file') }), [
    'not-a-folder',
    `${join(base, 'a-file')} is a file. A repository is cloned into a folder.`,
  ]);
  assert.deepEqual(await code({ folder: join(base, 'held') }), [
    'not-empty',
    `${join(base, 'held')} is not empty. A repository is cloned into an empty folder.`,
  ]);
  /* what git keeps of a repository is something as well: git clones into no repository */
  assert.deepEqual(await code({ folder: join(base, 'started') }), [
    'not-empty',
    `${join(base, 'started')} is not empty. A repository is cloned into an empty folder.`,
  ]);
  assert.deepEqual(await code({ ref: '--upload-pack=x' }), [
    'invalid',
    '"--upload-pack=x" is not a name of a branch or a tag.',
  ]);
  assert.deepEqual(await code({ root: '../elsewhere' }), [
    'outside',
    '../elsewhere is not a folder in the repository.',
  ]);
  assert.deepEqual(await code({ root: 'docs/../../x' }), [
    'outside',
    'docs/../../x is not a folder in the repository.',
  ]);

  assert.equal(await there(into), false);
  assert.equal(await there(join('relative', 'folder')), false, 'A repository was cloned where the program runs.');
  assert.equal(await there('made'), false);
  assert.deepEqual(await readdir(join(base, 'held')), ['readme.md']);
  assert.deepEqual(await readdir(join(base, 'started')), ['.git']);
  assert.deepEqual((await page.wire.call(Projects.method.read, {})).projects, []);
  assert.equal(told(page.events, 'Projects').length, 0);
});

test('what git refuses is answered in git’s words and leaves no folder; a clone whose root folder holds no project stays, which is said', async () => {
  const from = await origin('clone-git-from');
  const page = await workspaceOf();
  const base = await tempFolder('clone-git');
  const into = join(base, 'deep', 'new');
  const answer = (request: Record<string, unknown>) =>
    refused(page.wire.call(Projects.method.clone, { address: from.repository, folder: into, ...request }));

  const nowhere = await answer({ address: join(base, 'nowhere') });
  assert.equal(nowhere.code, 'git');
  /* git says it in one of two ways, by how the folder that is not there was written */
  assert.match(nowhere.message, /nowhere' (?:does not exist|does not appear to be a git repository)/);
  const unnamed = await answer({ ref: 'features/none' });
  assert.equal(unnamed.code, 'git');
  assert.match(unnamed.message, /Remote branch features\/none not found/);
  /* nothing answers at that address: git is not asked on a terminal, and ends with its own words */
  const silent = await answer({ address: 'http://127.0.0.1:9/shop.git' });
  assert.equal(silent.code, 'git');
  assert.ok(silent.message.length > 0, silent.message);
  assert.equal(await there(into), false);
  assert.deepEqual((await page.wire.call(Projects.method.read, {})).projects, []);

  const none = await answer({ root: 'docs/plain' });
  assert.deepEqual(
    [none.code, none.message],
    [
      'no-project',
      `The repository is cloned into ${into}, and ${join(into, 'docs', 'plain')} holds no project: it has no .adp file. "Open" enters a project of that folder by its root folder.`,
    ],
  );
  assert.equal(gitIn(into)('rev-parse', 'HEAD'), from.git('rev-parse', 'main'));
  assert.deepEqual((await page.wire.call(Projects.method.read, {})).projects, []);
  /* which "Open" does */
  const added = await page.wire.call(Projects.method.add, { folder: into });
  assert.equal(added.project!.name, 'Shop');
});

test('a computer without git says so, and the storage in the page clones nothing', async () => {
  const from = await origin('clone-no-git-from');
  const page = await workspaceOf();
  const into = join(await tempFolder('clone-no-git'), 'new');
  const empty = await tempFolder('no-git');
  const kept = process.env.PATH;
  process.env.PATH = empty;
  try {
    const no = await refused(page.wire.call(Projects.method.clone, { address: from.repository, folder: into }));
    assert.deepEqual([no.code, no.message], ['unavailable', NO_GIT]);
  } finally {
    process.env.PATH = kept;
  }
  assert.equal(await there(into), false);

  const showcase = new InPage('memory', makeWorld(example));
  const before = (await showcase.call(Projects.method.read, {})).projects.map(one => one.id);
  const here = await refused(showcase.call(Projects.method.clone, { address: from.repository, folder: into }));
  assert.deepEqual(
    [here.code, here.message],
    ['not-here', 'A repository is cloned to a computer with the Plicea workspace program.'],
  );
  assert.deepEqual(
    (await showcase.call(Projects.method.read, {})).projects.map(one => one.id),
    before,
  );
  assert.equal(await there(into), false);
});
