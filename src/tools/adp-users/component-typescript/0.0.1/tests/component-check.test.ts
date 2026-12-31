/* The types of a component checked (etalii.adp spec 124, FR-004, FR-013, FR-023): the example without an error, an error
   one file makes in another, the setting that switches it off, a component read through a link at a branch, and one
   without TypeScript. */
// tag: real git
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { adp, cloneOfExamples, commit, tempFolder, write } from '../../../../../../test/unit/on-disk';
import { until } from '../../../../../../test/support/real-files';
import { openedAt } from './component';
import { saidOf } from '../client/parts';

const PROJECT: Record<string, string> = {
  '.gitignore': '.user.adp\nnode_modules/\n',
  '.gitattributes': '.adp text eol=lf merge=union\n',
};
const COMPONENT: Record<string, string> = {
  '.adp': adp('badge000', 'Badge', 'component-typescript', []),
  'tsconfig.json': '{ "compilerOptions": { "strict": true, "module": "ESNext" }, "include": ["src"] }\n',
  'src/price.ts': 'export const price = (cents: number): string => (cents / 100).toFixed(2);\n',
  'src/index.ts': "import { price } from './price';\nexport const label: string = price(250);\n",
};
const under = (folder: string, files: Record<string, string>) =>
  Object.fromEntries(Object.entries(files).map(([path, text]) => [`${folder}/${path}`, text]));

async function shop() {
  const folder = join(await tempFolder('component'), 'shop');
  await write(folder, {
    ...PROJECT,
    '.adp': adp('root0000', 'Shop', 'structure-solution', ['id: badge000, folder: badge']),
    ...under('badge', COMPONENT),
  });
  commit(folder);
  const shown = await openedAt(folder);
  const item = await shown.at('badge');
  await shown.ended(item);
  return { ...shown, item };
}

test('the example component has no error, online as well, where its packages are not installed', async () => {
  const { folder, repository } = await cloneOfExamples('atlas-platform');
  const { at, ended, checked, found, changed } = await openedAt(folder);
  const item = await at('components/outage-map');
  await ended(item);
  const now = checked(item);
  assert.deepEqual(
    [now?.state, now?.errors, now?.by.slice(0, 11)],
    ['checked', 0, 'TypeScript '],
    found(item).join('\n'),
  );
  assert.deepEqual(now?.missing, [], 'the packages of its source have their types here');
  /* the link is read as it is checked out, so what is typed where it leads is checked */
  const source = join(repository, 'examples/components/outage-map/src/projection.ts');
  await writeFile(source, (await readFile(source, 'utf8')).replace('width / 2, height / 2', "width / 2, 'the middle'"));
  await changed('components/outage-map/src/projection.ts');
  await until('The error', () => checked(item)?.errors === 1);
  assert.match(
    found(item).find(one => one.includes(' TS')) ?? '',
    /outage-map\/src\/projection\.ts\(\d+,\d+\): TS2322 /,
  );
});

test('a change in one file makes an error in another, which goes as it is corrected', async () => {
  const { item, typed, checked, found } = await shop();
  assert.deepEqual([checked(item)?.state, found(item)], ['checked', []]);
  await typed('badge/src/price.ts', text => text.replace('cents: number', 'cents: Date').replace('cents / 100', '1'));
  await until('The error', () => checked(item)?.errors === 1);
  assert.match(found(item)[0] ?? '', /^badge\/src\/index\.ts\(2,36\): TS2345 /);
  await typed('badge/src/price.ts', () => COMPONENT['src/price.ts'] ?? '');
  await until('The error to be gone', () => checked(item)?.state === 'checked' && !checked(item)?.errors);
  assert.deepEqual(found(item), []);
});

test('switched off in the settings nothing is checked, and what was found is gone', async () => {
  const { item, typed, checked, found, opened, changed } = await shop();
  await typed('badge/src/index.ts', text => text.replace('string', 'number'));
  await until('The error', () => found(item).length === 1);
  opened.disk.useToolSettings({ 'toolSettings.component-typescript.check': 'false' });
  await changed();
  await until('The check to be off', () => checked(item)?.state === 'off');
  assert.deepEqual(found(item), []);
});

test('a component that is linked at a branch is checked as it is there', async () => {
  const beside = await tempFolder('linked');
  const parts = join(beside, 'parts');
  await write(parts, { ...COMPONENT, 'src/index.ts': 'export const label: number = "two";\n' });
  commit(parts);
  await write(parts, { 'src/index.ts': 'export const label = 2;\n' });
  const folder = join(beside, 'shop');
  await write(folder, {
    ...PROJECT,
    '.adp': adp('root0000', 'Shop', 'structure-solution', ['id: link0000, folder: badge']),
    'badge/.adp': adp(
      'link0000',
      'Badge',
      'structure-link',
      [],
      ['link:', `  repository: ${JSON.stringify(parts)}`, '  ref: main'],
    ),
  });
  commit(folder);
  const { at, ended, checked, found } = await openedAt(folder);
  const item = await at('badge');
  await ended(item);
  assert.deepEqual([checked(item)?.errors, found(item).length], [1, 1]);
});

test('a component without TypeScript says nothing', async () => {
  const folder = join(await tempFolder('empty'), 'shop');
  await write(folder, {
    ...PROJECT,
    '.adp': adp('root0000', 'Shop', 'structure-solution', ['id: badge000, folder: badge']),
    'badge/.adp': adp('badge000', 'Badge', 'component-typescript', []),
    'badge/tsconfig.json': '{ "include": ["src"] }\n',
  });
  commit(folder);
  const { at, ended, checked, found } = await openedAt(folder);
  const item = await at('badge');
  await ended(item);
  assert.deepEqual([checked(item)?.errors, checked(item)?.by, found(item)], [0, '', []]);
  assert.equal(saidOf(checked(item)), undefined);
});

test('the words over the canvas say how far the check is and what it found', () => {
  const words = (state: 'off' | 'waiting' | 'checking' | 'checked' | 'failed', errors = 0, warnings = 0) =>
    saidOf({ state, errors, warnings, missing: [], by: 'TypeScript 6.0.3' })?.words;
  assert.equal(words('checking', 2), 'Checking types');
  assert.equal(words('checked'), 'No errors · TypeScript 6.0.3');
  assert.equal(words('checked', 1, 2), '1 error, 2 warnings · TypeScript 6.0.3');
  assert.equal(words('off'), 'Types not checked');
  assert.equal(words('failed'), 'Types could not be checked');
  assert.equal(saidOf(undefined), undefined);
});
