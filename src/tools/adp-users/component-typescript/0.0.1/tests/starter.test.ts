/* What a new component starts with (etalii.adp spec 124, FR-022): where a person adds it one that checks and builds at
   once, and where the agent adds it the same settings without a source. */
// tag: real git
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { adp, commit, tempFolder, write } from '../../../../../../test/unit/on-disk';
import { openedAt } from './component';
import { newFolder } from '../disk/starter';

async function empty() {
  const folder = join(await tempFolder('starter'), 'shop');
  await write(folder, {
    '.adp': adp('root0000', 'Shop', 'structure-solution', []),
    '.gitignore': '.user.adp\n',
    '.gitattributes': '.adp text eol=lf merge=union\n',
  });
  commit(folder);
  return openedAt(folder);
}

test('a component a person adds holds its settings and a source, and has nothing wrong', async () => {
  const { folder, project, text, ended, checked, found } = await empty();
  const { item } = await project.solution.add(project.solution.root, 'component-typescript');
  await ended(item);
  assert.deepEqual([checked(item)?.state, checked(item)?.by, found(item)], ['checked', 'TypeScript 6.0.3', []]);
  const at = 'new-typescript-component';
  const about = JSON.parse(await text(`${at}/package.json`)) as Record<string, unknown>;
  assert.deepEqual([about.name, about.scripts], [at, { build: 'tsc -p .' }]);
  assert.match(await text(`${at}/tsconfig.json`), /"rootDir": "src"/);
  assert.match(await text(`${at}/.gitignore`), /^node_modules\/\ndist\/$/m);
  assert.match(await text(`${at}/src/index.ts`), /export function greeting\(name: string\): string/);
  assert.match(await text(`${at}/src/.adp`), /kind: adp\/structure-group@0\.0\.1[\s\S]*file: index\.ts/);

  await project.solution.rename(item, 'Price badge');
  assert.equal((JSON.parse(await text('price-badge/package.json')) as { name: string }).name, 'price-badge');

  await project.history.undo();
  await project.history.undo();
  await assert.rejects(access(join(folder, at)), 'undoing it takes its folder away');
});

test('one the agent adds has the settings alone, and says nothing', () => {
  const { files, items } = newFolder('Price badge', 'agent');
  assert.deepEqual(Object.keys(files), ['package.json', 'tsconfig.json', '.gitignore']);
  assert.equal(items, undefined);
  assert.equal((JSON.parse(files['package.json'] ?? '') as { name: string }).name, 'price-badge');
  assert.deepEqual(files, newFolder('Price badge', 'person').files);
});
