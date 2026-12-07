/* The examples as projects on disk (examples/): each is a project of the form (project-format.md) that reads without
   an error and is written again as the same files, every .adp in them is what the schema of its kind allows, and the
   world the showcase starts from, written as files, is the files of the example again. Nothing is kept twice: the
   build reads the examples and writes nothing into them. */
import Ajv2020 from 'ajv/dist/2020.js';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { example, exampleFiles } from './example-seed';
import { data } from '../../src/service/backends/_example/gen/data';
import { started } from '../../src/service/backends/_example/project';
import { aroundOf } from '../../src/service/backends/_example/reading';
import { catalogue } from '../../src/service/backends/common/catalogue';
import { makeWorld } from '../../src/service/backends/common/server';
import { enteredFiles } from '../../src/service/backends/common/server/files';
import { kindOf } from '../../src/service/backends/common/server/project';
import { isPlainFile } from '../../src/service/disk/level';
import { readProject, writeProject, type Files, type Part } from '../../src/service/disk/project';
import { rootWarnings } from '../../src/service/disk/root-files';
import { readSettings } from '../../src/service/disk/settings';
import { readTable } from '../../src/service/tools/adp/knowledge-designer/disk/tools-disk';
// @ts-expect-error a script of the build, without types of its own
import { ownFiles } from '../../own-files.mjs';
import { projectOf } from './project-of';
import { blocksOf, shownOfBlock, textOf } from '../../src/client/tools/adp/document-markdown/tools-blocks';

const CATALOGUE = catalogue();
const typeOf = (kind: string): string => kind.replace(/@.*$/, '');
const TAKEN = CATALOGUE.defaultAccepts.map(name => typeOf(CATALOGUE.kinds.find(kind => kind.name === name)!.type));
const { workspace, knowledge, git } = data;
const examples = exampleFiles.files;
const AROUND = aroundOf(git.refs, exampleFiles.pages);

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
    workspace.examples.opens,
    'components/audit-logging',
    'components/design-system',
    'components/identity-access',
    'components/outage-map',
    knowledge.project.folder,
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
    [workspace.examples.opens, 'documentation/platform-sketch.adp', 'Platform sketch'],
    [workspace.examples.opens, 'ingestion/smart-meter-data-flow.adp', 'Smart meter data flow'],
    [knowledge.project.folder, 'explore/charging-day.adp', 'Charging day'],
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
    [workspace.examples.opens, 'delivery/releases.adp', 'Releases'],
    [workspace.examples.opens, 'delivery/release-work.adp', 'Release work'],
    [workspace.examples.opens, 'documentation/team.adp', 'Team'],
    [knowledge.project.folder, 'knowledge/technologies.adp', 'Technologies'],
    [knowledge.project.folder, 'knowledge/stakeholders.adp', 'Stakeholders'],
    [knowledge.project.folder, 'knowledge/milestones.adp', 'Milestones'],
    [knowledge.project.folder, 'knowledge/risks.adp', 'Risks'],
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
    JSON.parse(readFileSync('src/service/tools/adp/tools-settings-all-schemas.json', 'utf8')),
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

/* a moment as a file holds it, from the moment the showcase has: the showcase shows a moment as many days before
   today as it is before the day the files are of, at the same time of day */
const midnight = (day: Date): number => new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
function keptMoment(shown: string): string {
  const then = new Date(shown);
  const days = Math.round((midnight(new Date()) - midnight(then)) / 864e5);
  const [year, month, day] = workspace.examples.asOf.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day - days, then.getHours(), then.getMinutes())).toISOString();
}

test('the project the showcase opens, written as the files of the form, is the files of its example', () => {
  const world = makeWorld(example);
  const state = world.project(example.lastOpenedId);
  /* a picture is a file beside the elements, whose bytes are read apart, as a picture (spec 107) */
  const opens = workspace.examples.opens;
  const pictured = Object.keys(exampleFiles.pictures ?? {})
    .filter(path => path.startsWith(opens + '/'))
    .map((path): [string, string] => [path.slice(opens.length + 1), '']);
  same(
    writeProject(projectOf(world, state, keptMoment)),
    new Map([...under(opens), ...pictured]),
    'the project that opens',
  );
  /* and a note of the example shows as many days ago as it was written before the day the files are of */
  const note = state.kept.levels!.levels.flatMap(level => level.notes)[0];
  assert.ok(note, 'the example has no note');
  const line = Object.values(examples).find(text => text.includes(`note: ${note.id},`));
  assert.ok(line, 'no file of the example holds the note');
  const kept = new RegExp(`note: ${note.id}, by: "[^"]*", at: "([^"]+)"`).exec(line)![1];
  assert.equal(keptMoment(note.addedAt), kept);
  const [shown, today] = [new Date(note.addedAt), new Date()];
  const day = (text: string): number => Date.parse(text.slice(0, 10) + 'T00:00:00Z');
  assert.equal(
    Math.round((midnight(today) - midnight(shown)) / 864e5),
    Math.round((day(workspace.examples.asOf) - day(kept)) / 864e5),
    'a note does not show as many days ago as it was written before the day the files are of',
  );
  assert.deepEqual([shown.getHours(), shown.getMinutes()], [Number(kept.slice(11, 13)), Number(kept.slice(14, 16))]);
  /* were the files of two days later, every note would show two days earlier */
  const notes = (asOf: string): string[] =>
    started(examples, workspace.examples.opens, { ...AROUND, asOf }).levels.flatMap(level =>
      (level.notes ?? []).map(one => one.addedAt as string),
    );
  const later = new Date(day(workspace.examples.asOf) + 2 * 864e5).toISOString().slice(0, 10);
  const [asKept, asLater] = [notes(workspace.examples.asOf), notes(later)];
  assert.ok(asKept.length > 0 && asKept.length === asLater.length);
  asKept.forEach((at, i) =>
    assert.equal(
      Math.round((midnight(new Date(at)) - midnight(new Date(asLater[i]))) / 864e5),
      2,
      'a note does not follow the day the files are of',
    ),
  );
});

test('a link of the example shows as the element its root folder is, under the id and the name of the link', () => {
  const world = makeWorld(example);
  const state = world.project(example.lastOpenedId);
  const links = [...state.items.values()].filter(item => item.link?.root);
  assert.equal(links.length, 4);
  for (const item of links) {
    const { link } = item;
    assert.equal(link!.repository, '.');
    assert.ok(link!.root.startsWith(workspace.examples.inRepository + '/components/'), item.name);
    assert.ok(link!.refs.includes(link!.ref) && link!.refs.includes(git.branch), `${item.name} follows ${link!.ref}`);
    const target = read(link!.root.slice(workspace.examples.inRepository.length + 1));
    assert.equal(kindOf(world, item).type, target.kind, `${item.name} is of another kind than what it leads to`);
    assert.notEqual(item.id, target.id);
    assert.deepEqual(
      item.children,
      target.folder!.parts.filter(part => !isPlainFile(part)).map(part => part.id),
      `${item.name} holds other elements than what it leads to`,
    );
    /* its own file says where it leads and nothing of what is there */
    const own = readSettings(example.file(state, item, '.adp', world).text ?? '');
    assert.ok('settings' in own);
    assert.deepEqual(
      [own.settings.id, own.settings.name, own.settings.kind, own.settings.children, own.settings.canvas],
      [item.id, item.name, 'adp/structure-link@0.0.1', [], []],
    );
    assert.deepEqual(own.settings.link, { repository: '.', ref: link!.ref, root: link!.root });
  }
});

test('the files beside the elements show in the order they are entered, and the ones nobody entered after them by name', () => {
  const world = makeWorld(example);
  const state = world.project(example.lastOpenedId);
  const filesOf = (name: string): string[] => [...state.items.values()].find(item => item.name === name)!.files;
  /* entered, in an order that is not the one of their names */
  assert.deepEqual(filesOf('Reading collector'), ['pyproject.toml', 'uv.lock', '.python-version']);
  /* and so are the files of what a link leads to */
  assert.deepEqual(filesOf('Live outage map'), ['package.json', 'tsconfig.json', 'vite.config.ts', 'README.md']);
  /* nobody entered these, so they show by name */
  assert.deepEqual(filesOf('Console client'), ['Atlas.ConsoleClient.csproj', 'appsettings.json', 'packages.lock.json']);
  const inFile = (path: string): string[] =>
    [...examples[path].matchAll(/file: "?([^,"]+)"?, name: "[^"]*", kind: adp\/structure-file@/g)].map(
      match => match[1],
    );
  assert.deepEqual(inFile('atlas-platform/applications/Atlas.ConsoleClient/.adp'), []);
  assert.deepEqual(inFile('atlas-platform/applications/reading-collector/.adp'), filesOf('Reading collector'));

  /* what is entered: the files that would read as an element, and all of them where that does not give their order */
  assert.deepEqual(enteredFiles(['a.json', 'b.json'], []), []);
  assert.deepEqual(enteredFiles(['b.json', 'a.json'], []), ['b.json', 'a.json']);
  assert.deepEqual(enteredFiles(['setup.ts', 'a.json', 'b.json'], ['setup.ts']), ['setup.ts']);
  assert.deepEqual(enteredFiles(['a.json', 'setup.ts', 'b.json'], ['setup.ts']), ['a.json', 'setup.ts', 'b.json']);
  assert.deepEqual(enteredFiles(['z.ts', 'a.ts'], ['a.ts', 'z.ts']), ['z.ts', 'a.ts']);
  assert.deepEqual(enteredFiles([], []), []);
});

test('an example that is not a project of the form, or links out of the examples, does not start', () => {
  const opens = workspace.examples.opens;
  const having = (path: string, change: (text: string) => string): Record<string, string> => ({
    ...examples,
    [path]: change(examples[path]),
  });
  assert.doesNotThrow(() => started(examples, opens, AROUND));
  const linked = Object.keys(examples).find(
    path => path.startsWith(opens + '/') && /^kind: adp\/structure-link@/m.test(examples[path]),
  )!;
  assert.throws(
    () =>
      started(
        having(linked, text => text.replace(/root: .*/, 'root: elsewhere/outage-map')),
        opens,
        AROUND,
      ),
    /a link of an example leads into .*examples of its own repository/,
  );
  assert.throws(
    () =>
      started(
        having(linked, text => text.replace('repository: "."', 'repository: "https://example.org/a.git"')),
        opens,
        AROUND,
      ),
    /a link of an example leads into/,
  );
  assert.throws(
    () =>
      started(
        having(opens + '/.adp', text => text.replace(/^kind: .*$/m, 'kind: adp/structure-shelf@0.0.1')),
        opens,
        AROUND,
      ),
    /no kind is called adp\/structure-shelf/,
  );
  assert.throws(
    () =>
      started(
        having(opens + '/.adp', text => text.replace(/folder: ingestion/, 'folder: gone')),
        opens,
        AROUND,
      ),
    new RegExp(`^Error: examples/${opens}: .*is not there`),
  );
  assert.throws(() => started(examples, 'nowhere', AROUND), /^Error: examples\/nowhere: The folder has no \.adp\./);
});

test("reading the examples for the build writes nothing into them, and reads the files that are the repository's", async () => {
  /* the files the repository has or would take: what a program or an IDE that was opened on an example left in it
     and git ignores is of no example, and may change while this runs */
  const own = async (): Promise<string[]> => (await ownFiles('examples')) as string[];
  const snapshot = async (): Promise<string> => {
    const hash = createHash('sha256');
    for (const path of await own())
      hash
        .update(path)
        .update(String(statSync('examples/' + path).mtimeMs))
        .update(readFileSync('examples/' + path));
    return hash.digest('hex');
  };
  const before = await snapshot();
  const run = spawnSync(process.execPath, ['example.mjs'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(await snapshot(), before, 'example.mjs changed a file under examples/');
  /* what it read is what is there: the modules of the examples hold every file of a folder of them as it is, and the
     files of the folder of the examples itself, which say how git keeps them, are of no example */
  const paths = (await own()).filter(path => path.includes('/'));
  /* the files of the data folder are read apart, by their paths from it (spec 101, FR-050) */
  const DATA = 'administration/';
  const read: Record<string, string> = {
    ...examples,
    ...Object.fromEntries(Object.entries(data.administration).map(([path, text]) => [DATA + path, text])),
  };
  /* a file that is a picture is kept as its bytes, apart (spec 107) */
  const pictures = new Set(Object.keys(exampleFiles.pictures ?? {}));
  assert.deepEqual(
    Object.keys(read).sort(),
    paths.filter(path => !pictures.has(path)),
  );
  for (const path of paths)
    if (pictures.has(path))
      assert.equal(exampleFiles.pictures?.[path], readFileSync('examples/' + path).toString('base64'), path);
    else assert.equal(read[path], readFileSync('examples/' + path, 'utf8').replace(/\r\n/g, '\n'), path);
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
