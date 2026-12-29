/* A project that is a folder in a clone (FR-006, FR-007, FR-012; research R5, R6): where it is found, its hierarchy
   read a level at a time, what the whole of it is read for, that reading writes nothing, and what differs when a
   folder is read again. */
import { leading, nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { catalogue } from '../../src/core/service/catalogue';
import { shortGuidOf } from '../../src/core/storage/ids';
import { DiskProject } from '../../src/core/service/workspace/project';
import { refOf, whereOf } from '../../src/core/service/workspace/files/where';
import type { ItemInit, Node } from '../../src/core/service/workspace/nodes';
import { fileOf, makeLarge } from '../git/large.mjs';
import { adp, cloneOfExample, commit, gitIn, moments, tempFolder, write } from './on-disk';
import { refused } from './support';

const CATALOGUE = catalogue();
const MD = 'kind: adp/document-markdown@0.0.1';

/* a small project: a document and a level at the root, a level in that, a file nobody entered, a file beside the
   elements and a folder that is no element */
const SMALL = {
  '.adp': adp('root0000', 'Shop', 'structure-solution', [
    'id: docs0000, folder: docs',
    `id: note0000, file: notes.md, name: "Notes", ${MD}`,
  ]),
  '.gitignore': '.user.adp\npreview.cache\n',
  '.gitattributes': '.adp text eol=lf merge=union\n',
  'notes.md': '# Notes\n',
  'loose.md': '# Nobody entered this\n',
  'readme.txt': 'beside\n',
  'assets/logo.bin': new Uint8Array([0, 1, 2, 3]),
  'docs/.adp': adp(
    'docs0000',
    'Docs',
    'structure-area',
    ['id: deep0000, folder: deep', `id: guid0000, file: guide.md, name: "Guide", ${MD}`],
    ['icon: book'],
    ['place: deep0000, x: 10, y: 20', 'from: deep0000, to: guid0000'],
  ),
  'docs/.user.adp': 'view: files\n',
  'docs/guide.md': '# Guide\n',
  'docs/deep/.adp': adp('deep0000', 'Deep', 'structure-group', [`id: innr0000, file: inner.md, name: "Inner", ${MD}`]),
  'docs/deep/inner.md': '# Inner\n',
};
async function small(more: Record<string, string | Uint8Array> = {}) {
  const folder = join(await tempFolder('project'), 'shop');
  await write(folder, { ...SMALL, ...more });
  const git = commit(folder);
  return { folder, git, project: await DiskProject.open('p1', folder, CATALOGUE) };
}
const itemsOf = async (project: DiskProject, nodes: Node[]): Promise<Record<string, ItemInit>> =>
  Object.fromEntries<ItemInit>((await project.items(nodes)).map(item => [item.name ?? '', item]));

test('a project is named by its clone, the branch or tag that is checked out, and its root folder in it', async () => {
  const folder = await tempFolder('where');
  await write(folder, {
    'readme.md': 'a repository that holds other things\n',
    'examples/shop/.adp': SMALL['.adp'],
    'examples/shop/part/.adp': adp('part0000', 'Part', 'structure-group'),
  });
  const git = commit(folder);
  const inner = join(folder, 'examples', 'shop');
  assert.deepEqual(await whereOf(inner), { repository: folder, ref: 'main', root: 'examples/shop' });
  assert.deepEqual(await whereOf(folder), { repository: folder, ref: 'main', root: '' });

  git('checkout', '--quiet', '-b', 'feature/one');
  assert.equal(await refOf(folder), 'feature/one');
  /* at a tag, with and without a message, and after git packed what it keeps */
  git('tag', 'v1');
  git('checkout', '--quiet', 'v1');
  assert.equal(await refOf(folder), 'v1');
  await writeFile(join(folder, 'more.md'), 'more\n');
  git('add', '.');
  git('commit', '--quiet', '-m', 'More');
  git('tag', '-a', 'v2', '-m', 'The second');
  assert.equal(await refOf(folder), 'v2');
  git('pack-refs', '--all');
  assert.equal(await refOf(folder), 'v2');
  /* at a commit no branch and no tag names */
  await writeFile(join(folder, 'more.md'), 'more still\n');
  git('commit', '--quiet', '-am', 'More still');
  const head = git('rev-parse', 'HEAD').trim();
  assert.equal(await refOf(folder), head.slice(0, 7));
  const project = await DiskProject.open('p', inner, CATALOGUE);
  assert.equal(project.where.ref, head.slice(0, 7));
  assert.equal(nth(await project.items([project.root]), 0).name, 'Shop', 'A project at a commit is browsed.');

  /* a folder that is in no clone is where it is, at nothing */
  const bare = await tempFolder('bare');
  await write(bare, { '.adp': SMALL['.adp'] });
  assert.deepEqual(await whereOf(bare), { repository: bare, ref: '', root: '' });
  /* and a folder with no .adp of a solution is no project */
  assert.equal((await refused(DiskProject.open('p', folder, CATALOGUE))).code, 'no-project');
  assert.equal((await refused(DiskProject.open('p', join(folder, 'examples'), CATALOGUE))).code, 'no-project');
  assert.equal((await refused(DiskProject.open('p', join(inner, 'part'), CATALOGUE))).code, 'no-project');
});

test('a level is read from disk when it is asked for, and an item says what its folder holds', async () => {
  const { project } = await small();
  const [root] = leading(await project.items([project.root]), 1);
  assert.deepEqual(
    { id: root.id, name: root.name, kind: root.kind, parentId: root.parentId, path: root.path },
    { id: 'root0000', name: 'Shop', kind: 'structure-solution', parentId: '', path: '' },
  );
  assert.equal(root.container, true);
  /* the entered ones in their order, then the file nobody entered */
  assert.deepEqual(root.children, ['docs0000', 'note0000', shortGuidOf('loose.md')]);
  assert.equal(root.childCount, 3);
  /* the files beside the elements; one in a folder that is no element by its path, and git's own files left out */
  assert.deepEqual(root.files, ['readme.txt', 'assets/logo.bin']);

  const children = await itemsOf(project, await project.children(project.root));
  assert.deepEqual(Object.keys(children), ['Docs', 'Notes', 'loose']);
  const [Docs, Notes, loose] = [
    present(children.Docs, 'Docs'),
    present(children.Notes, 'Notes'),
    present(children.loose, 'loose'),
  ];
  assert.deepEqual(
    [Docs.kind, Docs.icon, Docs.path, Docs.container, Docs.childCount, Docs.entered, Docs.file],
    ['structure-area', 'book', 'docs', true, 2, true, ''],
  );
  assert.deepEqual(Docs.flows, [{ fromId: 'deep0000', toId: 'guid0000' }]);
  assert.deepEqual(
    [Notes.kind, Notes.path, Notes.container, Notes.childCount, Notes.entered, Notes.file],
    ['document-markdown', 'notes.md', false, 0, true, ''],
  );
  /* a file nobody entered is of the kind its ending gives it, under an id made from its path */
  assert.deepEqual(
    [loose.kind, loose.entered, loose.id, loose.path],
    ['document-markdown', false, shortGuidOf('loose.md'), 'loose.md'],
  );

  /* what was read is the root's level and, for what its items say, the level of each child: nothing below those */
  assert.ok(project.node('deep0000'), 'The level of Docs was read for what Docs says of itself.');
  assert.equal(project.node('innr0000'), undefined, 'A level nobody asked for was read.');
  const deep = await itemsOf(
    project,
    await project.children(present(project.node('docs0000'), "project.node('docs0000')")),
  );
  assert.equal(present(deep.Deep, 'deep.Deep').childCount, 1);
  assert.ok(project.node('innr0000'));
  assert.equal(project.at('docs/deep/inner.md')?.id, 'innr0000');
});

test('the whole project is read in the background, for the settings of its levels and what is wrong in it', async () => {
  const { project } = await small({
    /* an id two elements carry, in two levels */
    'docs/deep/.adp': adp('deep0000', 'Deep', 'structure-group', [
      `id: note0000, file: inner.md, name: "Inner", ${MD}`,
      /* an entry whose file is gone */
      `id: gone0000, file: gone.md, name: "Gone", ${MD}`,
    ]),
    /* a settings file that cannot be read, and one that holds a conflict */
    'docs/broken/.adp': 'id: [\n',
    'docs/merged/.adp': '<<<<<<< HEAD\nid: a\n=======\nid: b\n>>>>>>> theirs\n',
    /* documents: one with a conflict in it, one that is not text */
    'docs/guide.md': '# Guide\n<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> theirs\n',
    'loose.md': new Uint8Array([0x23, 0x00, 0xff, 0xfe]),
    /* a kind no tool here knows */
    'docs/odd/.adp': adp('oddk0000', 'Odd', 'structure-nothing'),
  });
  await project.whole();
  const errors = project.errors();
  const by = (code: string) => errors.filter(error => error.code === code).map(error => error.paths);
  assert.deepEqual(by('duplicate-id'), [['.adp', 'docs/deep/.adp', 'docs/deep/inner.md', 'notes.md']]);
  assert.deepEqual(by('gone'), [['docs/deep/.adp']]);
  assert.deepEqual(by('unreadable-settings'), [['docs/broken/.adp']]);
  assert.deepEqual(by('conflict').sort(), [['docs/guide.md'], ['docs/merged/.adp']]);
  assert.deepEqual(by('unreadable-document'), [['loose.md']]);
  assert.deepEqual(by('unknown-kind'), [['docs/odd']]);
  assert.equal(errors.length, 7, JSON.stringify(errors, null, 1));
  /* the second element of an id shows all the same, under an id of its own */
  const inner = project.at('docs/deep/inner.md');
  assert.ok(inner && inner.id !== 'note0000');
  assert.equal(project.node('note0000')?.path, 'notes.md');
  /* an element of a kind nobody knows shows as a group, and is the error's */
  assert.equal(
    nth(await project.items([present(project.node('oddk0000'), "project.node('oddk0000')")]), 0).kind,
    'structure-group',
  );

  /* the settings of the levels: what everybody gets from .adp, and a person's own from .user.adp */
  assert.deepEqual(project.levels(), [
    {
      itemId: 'docs0000',
      view: 2,
      layout: [{ itemId: 'deep0000', x: 10, y: 20 }],
      ownLayout: [],
      notes: [],
    },
  ]);
});

test('opening and browsing a project leave every file and what git says as they were', async () => {
  const { folder, git } = await cloneOfExample('atlas-platform');
  const before = { moments: await moments(folder), status: git('status', '--porcelain', '--ignored') };
  const project = await DiskProject.open('atlas', folder, CATALOGUE);
  await project.whole();
  const all = project.all();
  assert.ok(all.length > 60, `Only ${all.length} elements were read of the Atlas example.`);
  await project.items(all);
  project.levels();
  assert.deepEqual(project.errors(), []);
  assert.deepEqual(await moments(folder), before.moments);
  assert.equal(git('status', '--porcelain', '--ignored'), before.status);
  assert.equal(before.status, '');
});

test('a folder that changed is read again, and what differs is what is said', async () => {
  const { folder, project } = await small();
  await project.whole();
  await project.items(project.all());
  const names = (nodes: Node[]): string[] => nodes.map(node => node.found.name).sort();

  /* a file is added where a level takes its kind: it is new, and its level counts one more */
  await writeFile(join(folder, 'docs', 'added.md'), '# Added\n');
  let differs = await project.refresh(['docs/added.md']);
  assert.deepEqual(names(differs.upserted), ['Docs', 'added']);
  assert.deepEqual(differs.removed, []);
  assert.equal(
    nth(await project.items([present(project.node('docs0000'), "project.node('docs0000')")]), 0).childCount,
    3,
  );

  /* nothing changed: nothing is said */
  differs = await project.refresh(['docs/added.md']);
  assert.deepEqual([differs.upserted, differs.removed, differs.errors], [[], [], false]);

  /* the text of an element's file changed: its text may be another, and the hierarchy is as it was */
  await writeFile(join(folder, 'notes.md'), '# Notes, changed\n');
  differs = await project.refresh(['notes.md']);
  assert.deepEqual([names(differs.stale), differs.upserted, differs.files], [['Notes'], [], false]);
  /* a file beside the elements changed */
  await writeFile(join(folder, 'readme.txt'), 'changed\n');
  assert.equal((await project.refresh(['readme.txt'])).files, true);

  /* a folder says its own name in its own .adp */
  await writeFile(join(folder, 'docs', 'deep', '.adp'), SMALL['docs/deep/.adp'].replace('"Deep"', '"Deeper"'));
  differs = await project.refresh(['docs/deep/.adp']);
  assert.deepEqual(names(differs.upserted), ['Deeper']);

  /* a folder element that is moved in a terminal carries its .adp, and with it its id: it is not gone */
  await rename(join(folder, 'docs', 'deep'), join(folder, 'deep'));
  differs = await project.refresh(['docs/deep', 'deep']);
  assert.deepEqual(names(differs.removed), []);
  assert.deepEqual(names(differs.upserted), ['Deeper', 'Docs', 'Shop']);
  assert.equal(project.node('deep0000')?.path, 'deep');
  assert.equal(project.node('deep0000')?.parent?.id, 'root0000');
  assert.equal(project.node('innr0000')?.path, 'deep/inner.md', 'What it holds was not read where it is now.');
  /* the entry it left behind names a folder that is gone */
  assert.equal(differs.errors, true);
  assert.deepEqual(
    project.errors().map(error => [error.code, error.paths]),
    [['gone', ['docs/.adp']]],
  );

  /* a file is deleted: it is gone, with only itself named */
  await rm(join(folder, 'docs', 'added.md'));
  differs = await project.refresh(['docs/added.md']);
  assert.deepEqual([names(differs.removed), names(differs.upserted)], [['added'], ['Docs']]);
  /* a folder with what it holds is deleted: only the top of what went is named */
  await rm(join(folder, 'deep'), { recursive: true });
  differs = await project.refresh(['deep', 'deep/inner.md', 'deep/.adp']);
  assert.deepEqual(names(differs.removed), ['Deeper']);
  assert.equal(project.node('innr0000'), undefined);

  /* a folder that is new, with a level in it, is read with what it holds */
  await mkdir(join(folder, 'plans', 'q1'), { recursive: true });
  await write(folder, {
    'plans/.adp': adp('plan0000', 'Plans', 'structure-group', ['id: q1000000, folder: q1']),
    'plans/q1/.adp': adp('q1000000', 'First quarter', 'structure-group'),
    'plans/q1/goals.md': '<<<<<<< HEAD\na\n=======\nb\n>>>>>>> theirs\n',
  });
  differs = await project.refresh(['plans', 'plans/.adp', 'plans/q1/.adp', 'plans/q1/goals.md']);
  assert.deepEqual(names(differs.upserted), ['Plans', 'Shop']);
  assert.equal(project.node('q1000000')?.path, 'plans/q1');
  assert.ok(
    project.errors().some(error => error.code === 'conflict' && error.paths[0] === 'plans/q1/goals.md'),
    'What is wrong in a folder that is new was not found.',
  );
  /* and what was wrong is gone when it is repaired */
  await writeFile(join(folder, 'plans', 'q1', 'goals.md'), 'a\n');
  await writeFile(join(folder, 'docs', '.adp'), SMALL['docs/.adp'].replace('  - { id: deep0000, folder: deep }\n', ''));
  differs = await project.refresh(['plans/q1/goals.md', 'docs/.adp']);
  assert.equal(differs.errors, true);
  assert.deepEqual(project.errors(), []);
  gitIn(folder)('status', '--porcelain');
});

test('a large project is ready before every file of it was looked at, and a small one after', async () => {
  /* one file holds a conflict, which only looking at the file finds */
  const conflict = (disk: DiskProject): string[] =>
    disk
      .errors()
      .filter(error => error.code === 'conflict')
      .map(error => nth(error.paths, 0));
  const large = join(await tempFolder('large'), 'large');
  await makeLarge(large, 2100, 2099);
  const disk = await DiskProject.open('large', large, CATALOGUE);
  assert.equal(disk.large(), false, 'Before its levels were read, nothing says the project is large.');
  await disk.ready();
  assert.equal(disk.large(), true);
  /* its levels were read: every element is there by its id, and nothing was said of the files yet */
  assert.equal(disk.all().length, 2102);
  assert.ok(disk.node(`note${'2100'.padStart(21, '0')}`));
  assert.deepEqual(conflict(disk), []);
  await disk.whole();
  assert.deepEqual(conflict(disk), [`many/${fileOf(2099)}`]);

  const small = join(await tempFolder('small'), 'small');
  await makeLarge(small, 20, 19);
  const other = await DiskProject.open('small', small, CATALOGUE);
  await other.ready();
  assert.equal(other.large(), false);
  assert.deepEqual(conflict(other), [`many/${fileOf(19)}`]);
});
