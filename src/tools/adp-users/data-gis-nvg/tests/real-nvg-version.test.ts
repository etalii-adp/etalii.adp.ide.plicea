/* The version the entry of an NVG file reads it as, in a real workspace (etalii.adp spec 117, FR-017, FR-019): the
   service hands it to the check, a version the file says that differs is a warning of the item, and a changed entry
   checks the file again at once, with no change of the file itself. */
import '../../../../../test/support/no-git';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { adp, commit, onProject, tempFolder, until, write } from '../../../../../test/support/for-tools';

const SMALL = readFileSync('src/tools/adp-users/data-gis-nvg/tests/fixtures/small.nvg', 'utf8');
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
  await until('The warning of the entry', () => said().some(one => /its entry reads it as NVG 2\.0\.2/.test(one)));
  assert.match(said().join('\n'), /Set the file's version to 2\.0\.2/);
  /* without the key the file goes by the version it says, which no schema is held of */
  await typed('data/.adp', level(''));
  await until('The warning of the version', () => said().some(one => /holds the schema of 2\.0\.2 only/.test(one)));
  assert.ok(!said().some(one => /its entry reads it/.test(one)));
});
