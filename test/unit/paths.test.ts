/* Holding a path inside its folders (research R15, FR-047): what a page can name, what a link in the file system does
   to it, and what a folder is listed as. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, realpath, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Roots, partsOf } from '../../src/core/service/workspace/files/paths';
import { refused } from './support';

/* a project and what is beside it: a folder nobody gave the program, with a file in it */
async function folders(): Promise<{ home: string; project: string; other: string; given: Roots }> {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'adp-paths-')));
  const project = join(home, 'project');
  const other = join(home, 'other');
  await mkdir(join(project, 'area', 'deep'), { recursive: true });
  await mkdir(other);
  await writeFile(join(project, 'notes.md'), 'notes\n');
  await writeFile(join(project, 'area', 'plan.md'), 'plan\n');
  await writeFile(join(other, 'secret.txt'), 'not of the project\n');
  return { home, project, other, given: await Roots.of(project) };
}
const code = (run: () => unknown): string => {
  try {
    run();
  } catch (error) {
    return (error as { code?: string }).code ?? String(error);
  }
  return 'taken';
};

test('a path is the names from a folder down, and nothing that is whole, climbs or no folder holds', () => {
  assert.deepEqual(partsOf(''), []);
  assert.deepEqual(partsOf('notes.md'), ['notes.md']);
  assert.deepEqual(partsOf('area/deep/plan.md'), ['area', 'deep', 'plan.md']);
  assert.deepEqual(partsOf('.adp'), ['.adp']);
  for (const path of [
    '/etc/passwd',
    '\\\\server\\share',
    'C:\\Users\\dana',
    'c:/Users/dana',
    '..',
    '../other/secret.txt',
    'area/../../other/secret.txt',
    'area/./plan.md',
    'area\\plan.md',
    'area//plan.md',
    'area/',
    'notes.md\0.txt',
    'area/con',
    'area/plan.md.',
    'area/what?.md',
  ]) {
    assert.equal(
      code(() => partsOf(path)),
      'outside',
      path,
    );
  }
});

test('a path resolves inside the folders the program was given, also for a file that is not there yet', async () => {
  const { project, given } = await folders();
  assert.equal(await given.resolve(project, ''), project);
  assert.equal(await given.resolve(project, 'area/plan.md'), join(project, 'area', 'plan.md'));
  assert.equal(await given.resolve(join(project, 'area'), 'deep'), join(project, 'area', 'deep'));
  assert.equal(await given.resolve(project, 'area/new/made.md'), join(project, 'area', 'new', 'made.md'));
  assert.equal((await refused(given.resolve(project, '../other/secret.txt'))).code, 'outside');
  assert.equal(given.holds(project), true);
  assert.equal(given.holds(project + '-beside'), false, 'a folder whose name starts as the project is another folder');
});

test('a link in the file system that leads out is listed as a file and never followed', async () => {
  const { home, project, other, given } = await folders();
  await symlink(other, join(project, 'out'), 'junction');
  await symlink(join(project, 'area'), join(project, 'inside'), 'junction');
  await symlink(join(home, 'nowhere'), join(project, 'broken'), 'junction');
  await symlink(other, join(project, 'area', 'deep', 'out'), 'junction');
  let fileLinks = true;
  try {
    await symlink(join(other, 'secret.txt'), join(project, 'secret.md'), 'file');
    await symlink(join(project, 'notes.md'), join(project, 'area', 'same.md'), 'file');
  } catch (error) {
    /* a system on which only an administrator links a file */
    if ((error as NodeJS.ErrnoException).code !== 'EPERM') {
      throw error;
    }
    fileLinks = false;
  }
  const listed = new Map((await given.list(project)).map(entry => [entry.name, entry]));
  assert.deepEqual(listed.get('area'), { name: 'area', folder: true, leadsOut: false });
  assert.deepEqual(listed.get('notes.md'), { name: 'notes.md', folder: false, leadsOut: false });
  /* a folder outside the project is a file here, and so is a link to nowhere; a link that stays inside is what it
     leads to */
  assert.deepEqual(listed.get('out'), { name: 'out', folder: false, leadsOut: true });
  assert.deepEqual(listed.get('broken'), { name: 'broken', folder: false, leadsOut: true });
  assert.deepEqual(listed.get('inside'), { name: 'inside', folder: true, leadsOut: false });
  if (fileLinks) {
    assert.deepEqual(listed.get('secret.md'), { name: 'secret.md', folder: false, leadsOut: true });
  }

  /* nothing is read through a link that leads out, however the path is written */
  for (const path of ['out', 'out/secret.txt', 'area/deep/out/secret.txt', ...(fileLinks ? ['secret.md'] : [])]) {
    assert.equal((await refused(given.resolve(project, path))).code, 'outside', path);
  }
  assert.equal((await refused(given.list(join(project, 'out')))).code, 'outside');
  /* and through one that stays inside, what it leads to */
  assert.equal(await given.resolve(project, 'inside/plan.md'), join(project, 'area', 'plan.md'));
  if (fileLinks) {
    assert.equal(await given.resolve(project, 'area/same.md'), join(project, 'notes.md'));
  }
  /* a file that would be made behind a link that leads out is refused before it is made */
  assert.equal((await refused(given.resolve(project, 'out/new.txt'))).code, 'outside');

  /* a folder that is given beside the project is one of the folders */
  const more = await given.with(other);
  assert.equal(await more.resolve(project, 'out/secret.txt'), join(other, 'secret.txt'));
  assert.equal((await more.list(project)).find(entry => entry.name === 'out')?.folder, true);
  assert.equal(await Roots.isLink(join(project, 'out')), true);
  assert.equal(await Roots.isLink(join(project, 'area')), false);
});
