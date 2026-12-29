/* The version the entry of an NVG file reads it as, in a real workspace (etalii.adp spec 117, FR-017, FR-019): the
   service hands it to the check, a version the file says that differs is a warning of the item, and a changed entry
   checks the file again at once, with no change of the file itself. */
import '../../../../../../test/support/no-git';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { adp, commit, onProject, tempFolder, until, write } from '../../../../../../test/support/for-tools';

const SMALL = readFileSync('src/tools/adp-users/data-gis-nvg/0.0.1/tests/fixtures/small.nvg', 'utf8');
const level = (more: string) =>
  adp('data0000', 'Data', 'structure-group', [
    `id: over0000, file: overlay.nvg, name: "Overlay", kind: adp/data-gis-nvg@0.0.1${more}`,
  ]);
const FILES: Record<string, string> = {
  '.adp': adp('root0000', 'Field', 'structure-solution', ['id: data0000, folder: data']),
  '.gitignore': '.user.adp\npreview.cache\n',
  'data/.adp': level(', nvg: 2.0.2'),
  'data/overlay.nvg': SMALL.replace('version="2.0.2"', 'version="2.0.0"'),
};

test("a version the file says that differs from its entry's is a warning, and a changed entry checks the file again", async () => {
  const folder = join(await tempFolder('nvg-version'), 'field');
  await write(folder, FILES);
  const { item, warnings, typed } = await onProject(folder, commit(folder));
  await item('data/overlay.nvg');
  const said = () => warnings().map(warning => warning.message);
  await until('The warning of the entry', () => said().some(one => one.includes('its entry reads it as NVG 2.0.2')));
  assert.match(said().join('\n'), /Set the file's version to 2\.0\.2/);
  /* without the key the file goes by the version it says, which no schema is held of */
  await typed('data/.adp', level(''));
  await until('The warning of the version', () => said().some(one => one.includes('holds the schema of 2.0.2 only')));
  assert.ok(!said().some(one => one.includes('its entry reads it')));
});

test("the NVG version of the tool's settings is what a file whose entry says none is read as, and the file is checked again when a level changes it", async () => {
  const folder = join(await tempFolder('nvg-setting'), 'field');
  await write(folder, { ...FILES, 'data/.adp': level('') });
  const { item, warnings, project, typed } = await onProject(folder, commit(folder));
  await item('data/overlay.nvg');
  const said = () => warnings().map(warning => warning.message);
  await until('The warning of the version', () => said().some(one => one.includes('holds the schema of 2.0.2 only')));
  /* the project's level sets the version: the file is checked again though it is not another */
  await project.layers.set('project', 'toolSettings.data-gis-nvg.version', '2.0.2');
  await until('The warning of the setting', () =>
    said().some(one => one.includes('the NVG version of the settings is 2.0.2')),
  );
  assert.ok(!said().some(one => one.includes('holds the schema of 2.0.2 only')));
  /* the entry of the file overrides it */
  await typed('data/.adp', level(', nvg: 2.0.2'));
  await until('The warning of the entry', () => said().some(one => one.includes('its entry reads it as NVG 2.0.2')));
  assert.ok(!said().some(one => one.includes('the NVG version of the settings')));
  /* taken away from the level and the entry, the file goes by the version it says again */
  await typed('data/.adp', level(''));
  await project.layers.set('project', 'toolSettings.data-gis-nvg.version', undefined);
  await until('The warning of the version again', () =>
    said().some(one => one.includes('holds the schema of 2.0.2 only')),
  );
});
