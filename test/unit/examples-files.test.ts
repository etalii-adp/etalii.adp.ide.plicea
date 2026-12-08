/* The examples as projects on disk (examples/): each is a project of the form (project-format.md) that reads without
   an error and is written again as the same files, every .adp in them is what the schema of its kind allows, and the
   world the showcase starts from, written as files, is the files of the example again. Nothing is kept twice: the
   build reads the examples and writes nothing into them. */
import Ajv2020 from 'ajv/dist/2020.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import { catalogue } from '../../src/service/backends/common/catalogue';
import { pictureType, type Item } from '../../src/storage';
import { readProject, writeProject, type Files, type Part } from '../../src/service/disk/project';
import { rootWarnings } from '../../src/service/disk/root-files';
import { readSettings } from '../../src/service/disk/settings';
import { readTable } from '../../src/tools/adp/knowledge-designer/disk/tools-disk';
// @ts-expect-error a script of the build, without types of its own
import { ownFiles } from '../../own-files.mjs';
import { exampleServer, opened } from './support';
import { blocksOf, shownOfBlock, textOf } from '../../src/tools/adp/document-markdown/client/tools-blocks';

const CATALOGUE = catalogue();
const typeOf = (kind: string): string => kind.replace(/@.*$/, '');
const TAKEN = CATALOGUE.defaultAccepts.map(name => typeOf(CATALOGUE.kinds.find(kind => kind.name === name)!.type));
/* what examples/examples.yaml says of them: the folder they are in their repository, and the folder of each */
const SAID = parse(readFileSync('examples/examples.yaml', 'utf8')) as {
  inRepository: string;
  examples: { id: string; folder: string; branch: string }[];
};
const folderOf = (id: string): string => SAID.examples.find(one => one.id === id)!.folder;
const [OPENS, KNOWLEDGE] = [folderOf('atlas'), folderOf('knowledge')];
/* the text of every file of an example by its path from the folder of the examples: the files the repository has or
   would take, without the pictures, the data folder of the administration and what says how the examples are kept */
const examples: Record<string, string> = Object.fromEntries(
  ((await ownFiles('examples')) as string[])
    .filter(
      path =>
        path.includes('/') && !path.startsWith('administration/') && !pictureType(readFileSync('examples/' + path)),
    )
    .map(path => [path, readFileSync('examples/' + path, 'utf8').replace(/\r\n/g, '\n')]),
);

/* the files of one folder of the examples, by their path from that folder */
const under = (folder: string): Map<string, string> =>
  new Map(
    Object.entries(examples)
      .filter(([path]) => path.startsWith(folder + '/'))
      .map(([path, text]) => [path.slice(folder.length + 1), text]),
  );
/* every folder of the examples that is the root of a project: it has the files a project's root has */
const ROOTS = Object.keys(examples)
  .filter(path => path.endsWith('/.gitattributes'))
  .map(path => path.slice(0, -'/.gitattributes'.length));
const read = (folder: string): Part => {
  const project = readProject(under(folder), CATALOGUE.kinds, TAKEN);
  assert.deepEqual(project.errors, [], `examples/${folder}`);
  return project.root!;
};
/* two sets of files held beside each other, so that what differs is named by its path */
function same(written: Files, kept: Files, of: string): void {
  assert.deepEqual([...written.keys()].sort(), [...kept.keys()].sort(), `${of}: other files`);
  for (const [path, text] of kept) assert.equal(written.get(path), text, `${of}: ${path}`);
}
const everyPart = (part: Part, each: (part: Part) => void): void => {
  each(part);
  part.folder?.parts.forEach(child => everyPart(child, each));
};

test('every example is a project that reads without an error, with the files a root has and none that git ignores', () => {
  assert.deepEqual(ROOTS.sort(), [
    OPENS,
    'components/audit-logging',
    'components/design-system',
    'components/identity-access',
    'components/outage-map',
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

/* the drawings of the examples (spec 100, FR-037): each a file of its level, read as a Scribbles document */
test('the examples hold their three Scribbles documents, each an element of its level under its own name', () => {
  const drawings: [string, string, string][] = [
    [OPENS, 'documentation/platform-sketch.adp', 'Platform sketch'],
    [OPENS, 'ingestion/smart-meter-data-flow.adp', 'Smart meter data flow'],
    [KNOWLEDGE, 'explore/charging-day.adp', 'Charging day'],
  ];
  for (const [folder, path, name] of drawings) {
    assert.ok(examples[`${folder}/${path}`], `examples/${folder}/${path} is not a file of the examples`);
    const found: Part[] = [];
    everyPart(read(folder), part => {
      if (part.name === name) found.push(part);
    });
    assert.equal(found.length, 1, `examples/${folder} has no one element named ${name}`);
    assert.equal(typeOf(found[0].kind), 'adp/knowledge-scribbles');
    assert.equal(found[0].disk, path.slice(path.lastIndexOf('/') + 1));
    assert.equal(found[0].adp, true, `${name} is not kept as an .adp of its own`);
  }
});

/* the knowledge tables of the examples: three in the project that opens and four in the knowledge management
   example, each a file of its level that reads as a table, and what a table names is there */
test('the examples hold their seven knowledge tables, each an element of its level that reads as a table; a relation names a table of its example and rows that table holds, and a link names an element of its project', () => {
  const tables: [string, string, string][] = [
    [OPENS, 'delivery/releases.adp', 'Releases'],
    [OPENS, 'delivery/release-work.adp', 'Release work'],
    [OPENS, 'documentation/team.adp', 'Team'],
    [KNOWLEDGE, 'knowledge/technologies.adp', 'Technologies'],
    [KNOWLEDGE, 'knowledge/stakeholders.adp', 'Stakeholders'],
    [KNOWLEDGE, 'knowledge/milestones.adp', 'Milestones'],
    [KNOWLEDGE, 'knowledge/risks.adp', 'Risks'],
  ];
  /* every knowledge table of the examples is in the list: none is there that this test does not read */
  const kept = Object.entries(examples)
    .filter(([, text]) => /^kind: adp\/knowledge-designer@/m.test(text))
    .map(([path]) => path)
    .sort();
  assert.deepEqual(kept, tables.map(([folder, path]) => `${folder}/${path}`).sort());
  for (const folder of new Set(tables.map(([of]) => of))) {
    const elements = new Map<string, Part>();
    everyPart(read(folder), part => elements.set(part.id, part));
    /* the tables of this example, by their id */
    const held = new Map(
      tables
        .filter(([of]) => of === folder)
        .map(([, path, name]) => {
          const table = readTable(examples[`${folder}/${path}`]);
          assert.ok(!('error' in table), `examples/${folder}/${path} does not read as a table`);
          const element = elements.get(table.identity.id);
          assert.equal(element?.name, name, `examples/${folder}/${path} is not the element ${name} of its level`);
          assert.equal(typeOf(element.kind), 'adp/knowledge-designer');
          assert.equal(element.disk, path.slice(path.lastIndexOf('/') + 1));
          assert.equal(element.adp, true, `${name} is not kept as an .adp of its own`);
          return [table.identity.id, { name, table: table.table }] as const;
        }),
    );
    for (const [id, { name, table }] of held) {
      const typed = new Map(table.properties.map(property => [property.id, property]));
      for (const property of table.properties) {
        if (property.type !== 'relation') continue;
        assert.ok(
          held.has(property.target ?? id),
          `"${property.name}" of ${name} names a table that is none of examples/${folder}`,
        );
      }
      for (const row of table.rows) {
        for (const cell of row.cells ?? []) {
          const property = typed.get(cell.property);
          assert.ok(property, `the row ${row.id} of ${name} has a cell of no property: ${cell.property}`);
          const target = held.get(property.target ?? id)!;
          for (const { row: named } of cell.rows ?? [])
            assert.ok(
              target.table.rows.some(one => one.id === named),
              `"${property.name}" of the row ${row.id} of ${name} names the row ${named}, which ${target.name} does not hold`,
            );
          if (cell.item !== undefined)
            assert.ok(
              elements.has(cell.item),
              `"${property.name}" of the row ${row.id} of ${name} names ${cell.item}, which is no element of examples/${folder}`,
            );
        }
      }
    }
  }
});

test('every .adp of the examples is what the schema of its kind allows, and every id is of one element', () => {
  const allowed = new Ajv2020({ allErrors: true, strictTypes: true }).compile(
    JSON.parse(readFileSync('src/tools/adp/tools-settings-all-schemas.json', 'utf8')),
  );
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
  for (const needed of ['solution', 'area', 'group', 'link', 'pipeline', 'ontology', 'page', 'csapp', 'tscomponent'])
    assert.ok(kinds.has(typeOf(CATALOGUE.kinds.find(kind => kind.name === needed)!.type)), `no .adp is a ${needed}`);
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

/* the Markdown documents of the examples (etalii.adp spec 107, FR-031): each is Markdown, with no line of the HTML it
   held before, and shows the words it showed then, block by block (test/golden/markdown-text.json) */
test('every Markdown document of the examples is Markdown, and shows the words it showed as HTML', () => {
  const golden = JSON.parse(readFileSync('test/golden/markdown-text.json', 'utf8')) as Record<string, string[]>;
  assert.ok(Object.keys(golden).length >= 7);
  for (const [file, words] of Object.entries(golden)) {
    const text = examples[file.replace(/^examples\//, '')];
    assert.ok(text !== undefined, `${file} is not a file of the examples`);
    assert.doesNotMatch(text, /^\s*<[a-z]/im, `${file} holds a line of HTML`);
    const blocks = blocksOf(text);
    assert.ok(!blocks.some(block => block.type === 'html' || block.type === 'other'), `${file} has a block of HTML`);
    const shown = blocks.flatMap(block =>
      block.type === 'list' ? shownOfBlock(block, text).flatMap(list => list.children) : shownOfBlock(block, text),
    );
    assert.deepEqual(
      shown.map(node => textOf(node)),
      words,
      file,
    );
  }
});
