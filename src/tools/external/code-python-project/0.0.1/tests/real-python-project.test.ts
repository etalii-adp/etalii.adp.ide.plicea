/* The checks of a Python project in a real workspace: a project is the folder of its pyproject.toml, and what is wrong in
   that file is an error of the project, said of the file and its line. A dependency by its path is read beside the
   pyproject.toml, and the project is checked again when the file it leads to is there. */
import '../../../../../../test/support/no-git';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { adp, commit, onProject, tempFolder, until, write } from '../../../../../../test/support/for-tools';
import { newExampleFile } from '../disk/starter';

const MISSING = 'readings is looked for in ../readings, which has no pyproject.toml.';
const SERVICE = `[project]
name = "service"
version = "1.0"
dependencies = ["readings"]

[tool.uv.sources]
readings = { path = "../readings" }
`;
const FILES: Record<string, string> = {
  '.adp': adp('root0000', 'Meters', 'structure-solution', ['id: packages, folder: packages']),
  '.gitignore': '.user.adp\npreview.cache\n',
  'packages/.adp': adp('packages', 'Packages', 'structure-group', ['id: service0, folder: service']),
  'packages/service/.adp': adp('service0', 'service', 'code-python-project', []),
  'packages/service/pyproject.toml': SERVICE,
  'packages/readings/readings.py': '',
};

test('what is wrong in the pyproject.toml of a project is said of it, and again when a file it leads to is another', async () => {
  const folder = join(await tempFolder('python-project'), 'meters');
  await write(folder, FILES);
  const { item, errors, typed } = await onProject(folder, commit(folder));
  const project = await item('packages/service');
  const said = (): string[] => errors().map(one => one.message);
  await until('The dependency that is not there', () => said().some(one => one.includes(MISSING)));
  const found = errors().find(one => one.message.includes(MISSING));
  assert.deepEqual([found?.paths, found?.item.id, found?.line], [['packages/service/pyproject.toml'], project.id, 4]);
  await typed('packages/readings/pyproject.toml', newExampleFile('readings'));
  await until('The dependency that is there now', () => !said().some(one => one.includes(MISSING)));
  await typed('packages/service/pyproject.toml', '[project]\nname = "service"\nversion = "one"\n');
  await until('The version that is none', () => said().some(one => one.includes('version')));
});
