/* The examples as projects on disk (examples/): each is a project of the form (project-format.md) that reads without
   an error and is written again as the same files, every .adp in them is what the schema of its kind allows. Nothing
   is kept twice: the build reads the examples and writes nothing into them. */
import Ajv2020 from 'ajv/dist/2020.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Item } from '../../src/core/storage';
import { writeProject, type Files } from '../../src/core/disk/project';
import { rootWarnings } from '../../src/core/disk/root-files';
import { readSettings } from '../../src/core/disk/settings';
import { AREA_TYPE, GROUP_TYPE, LINK_TYPE, SOLUTION_TYPE } from '../../src/core/loader/system';
import { allSchemas } from './all-schemas';
import { exampleServer, opened } from './support';
import {
  everyPart,
  examples,
  FIELD_SERVICE,
  ORCHESTRAL,
  KNOWLEDGE,
  OPENS,
  read,
  ROOTS,
  SAID,
  typeOf,
  under,
} from '../support/examples';

/* two sets of files held beside each other, so that what differs is named by its path */
function same(written: Files, kept: Files, of: string): void {
  assert.deepEqual([...written.keys()].sort(), [...kept.keys()].sort(), `${of}: other files`);
  for (const [path, text] of kept) assert.equal(written.get(path), text, `${of}: ${path}`);
}
test('every example is a project that reads without an error, with the files a root has and none that git ignores', () => {
  assert.deepEqual(ROOTS.sort(), [
    OPENS,
    'components/audit-logging',
    'components/design-system',
    'components/identity-access',
    'components/outage-map',
    FIELD_SERVICE,
    ORCHESTRAL,
    KNOWLEDGE,
  ]);
  for (const folder of ROOTS) {
    const files = under(folder);
    const root = read(folder);
    assert.ok(root.folder!.parts.length > 0, `examples/${folder} holds nothing`);
    assert.deepEqual(rootWarnings(files.get('.gitignore'), files.get('.gitattributes')), [], `examples/${folder}`);
    for (const path of files.keys())
      assert.ok(!/(^|\/)(\.user\.adp|preview\.cache)$/.test(path), `examples/${folder}/${path} is what git ignores`);
  }
  /* every file of the examples is of one of them */
  for (const path of Object.keys(examples))
    assert.ok(path === '.gitattributes' || ROOTS.some(folder => path.startsWith(folder + '/')), `examples/${path}`);
  for (const text of Object.values(examples)) assert.ok(!text.includes('\r'), 'a file of the examples has a CR');
});

test('an example that is read is written again as the same files, byte for byte', () => {
  for (const folder of ROOTS) same(writeProject(read(folder)), under(folder), `examples/${folder}`);
});

test('every .adp of the examples is what the schema of its kind allows, and every id is of one element', () => {
  const allowed = new Ajv2020({ allErrors: true, strictTypes: true }).compile(JSON.parse(allSchemas()));
  const kinds = new Set<string>();
  let files = 0;
  for (const [path, text] of Object.entries(examples)) {
    if (!path.endsWith('/.adp')) continue;
    const settings = readSettings(text);
    assert.ok('settings' in settings, `examples/${path}: ${'error' in settings ? settings.error : ''}`);
    assert.ok(
      allowed(settings.plain),
      `examples/${path}: ${(allowed.errors ?? []).map(error => `${error.instancePath || '/'} ${error.message}`).join('; ')}`,
    );
    kinds.add(typeOf(settings.settings.kind));
    files++;
  }
  assert.ok(files > 60, 'the examples have fewer folders than they had');
  /* the system's own kinds, and many of the tools' */
  for (const needed of [SOLUTION_TYPE, AREA_TYPE, GROUP_TYPE, LINK_TYPE])
    assert.ok(kinds.has(needed), `no .adp is a ${needed}`);
  assert.ok(kinds.size > 12, 'the examples hold fewer kinds than they did');
  /* a link carries an id of its own, so the ids of an example and of what it links are all different */
  const seen = new Map<string, string>();
  for (const folder of ROOTS)
    everyPart(read(folder), part => {
      assert.match(part.id, /^[0-9a-z]{25}$/, `examples/${folder}: ${part.name}`);
      assert.equal(seen.get(part.id), undefined, `${part.name} of examples/${folder} has the id of another element`);
      seen.set(part.id, folder);
    });
});

test('a link of the example says where it leads and nothing of what is there, and leads to the root of a project among the examples', () => {
  const links = Object.keys(examples)
    .filter(path => path.startsWith(OPENS + '/') && path.endsWith('/.adp'))
    .map(path => readSettings(examples[path]))
    .filter(own => 'settings' in own && own.settings.link?.root)
    .map(own => ('settings' in own ? own.settings : undefined)!);
  assert.equal(links.length, 4);
  for (const own of links) {
    const link = own.link!;
    assert.equal(link.repository, '.');
    assert.ok(link.root!.startsWith(SAID.inRepository + '/components/'), own.name);
    assert.equal(link.ref, SAID.examples[0].branch, `${own.name} follows ${link.ref}`);
    const target = read(link.root!.slice(SAID.inRepository.length + 1));
    assert.notEqual(own.id, target.id);
    assert.deepEqual([own.kind, own.children, own.canvas], ['adp/structure-link@0.0.1', [], []]);
  }
});

test('the files beside the elements show in the order they are entered, and the ones nobody entered after them by name', async () => {
  const server = await exampleServer();
  try {
    const { storage } = await server.storage();
    const project = await opened(storage, storage.projects.lastOpenedId);
    const found = (under: Item, name: string): Item | undefined =>
      under.name === name ? under : (under.children ?? []).map(child => found(child, name)).find(Boolean);
    const filesOf = (name: string): string[] => [...(found(project.solution.root, name)!.files ?? [])];
    /* entered, in an order that is not the one of their names */
    assert.deepEqual(filesOf('Reading collector'), ['pyproject.toml', 'uv.lock', '.python-version']);
    /* and so are the files of what a link leads to */
    assert.deepEqual(filesOf('Live outage map'), ['package.json', 'tsconfig.json', 'vite.config.ts', 'README.md']);
    /* nobody entered these, so they show by name */
    assert.deepEqual(filesOf('Console client'), [
      'Atlas.ConsoleClient.csproj',
      'appsettings.json',
      'packages.lock.json',
    ]);
    const inFile = (path: string): string[] =>
      [...examples[path].matchAll(/file: "?([^,"]+)"?, name: "[^"]*", kind: adp\/structure-file@/g)].map(
        match => match[1],
      );
    assert.deepEqual(inFile('atlas-platform/applications/Atlas.ConsoleClient/.adp'), []);
    assert.deepEqual(inFile('atlas-platform/applications/reading-collector/.adp'), filesOf('Reading collector'));
  } finally {
    await server.close();
  }
});
