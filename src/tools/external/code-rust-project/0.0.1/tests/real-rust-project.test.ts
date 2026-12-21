/* The checks of a Rust project in a real workspace: a project is the folder of its Cargo.toml, and what is wrong in that
   file is an error of the project, said of the file and its line. A dependency by its path is read beside
   the Cargo.toml, and the project is checked again when the file it leads to is there. */
import '../../../../../../test/support/no-git';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { adp, commit, onProject, tempFolder, until, write } from '../../../../../../test/support/for-tools';
import { newExampleFile } from '../disk/starter';

const MISSING = 'readings is looked for in ../readings, which has no Cargo.toml.';
const FILES: Record<string, string> = {
  '.adp': adp('root0000', 'Meters', 'structure-solution', ['id: crates00, folder: crates']),
  '.gitignore': '.user.adp\npreview.cache\n',
  'crates/.adp': adp('crates00', 'Crates', 'structure-group', ['id: service0, folder: service']),
  'crates/service/.adp': adp('service0', 'service', 'code-rust-project', []),
  'crates/service/Cargo.toml': `${newExampleFile('service')}readings = { path = "../readings" }\n`,
  'crates/readings/src/lib.rs': '',
};

test('what is wrong in the Cargo.toml of a project is said of it, and again when a file it leads to is another', async () => {
  const folder = join(await tempFolder('rust-project'), 'meters');
  await write(folder, FILES);
  const { item, errors, typed } = await onProject(folder, commit(folder));
  const project = await item('crates/service');
  const said = (): string[] => errors().map(one => one.message);
  await until('The dependency that is not there', () => said().some(one => one.includes(MISSING)));
  const found = errors().find(one => one.message.includes(MISSING));
  assert.deepEqual([found?.paths, found?.item.id, found?.line], [['crates/service/Cargo.toml'], project.id, 7]);
  await typed('crates/readings/Cargo.toml', newExampleFile('readings'));
  await until('The dependency that is there now', () => !said().some(one => one.includes(MISSING)));
  await typed('crates/service/Cargo.toml', '[package]\nname = "service"\nversion = "one"\nedition = "2024"\n');
  await until('The version that is none', () => said().some(one => one.includes('is no semantic version')));
});
