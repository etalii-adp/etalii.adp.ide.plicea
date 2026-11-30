/* src/tools/adp has a folder for every kind of the catalogue, which is a tool, with what is of that tool alone: what the
   catalogue says of it, the schema of its settings, which are what an .adp file holds, what it can be placed in and
   hold, and where it has them its view, its styles, the shape of what it keeps, what a new one starts with and the
   language of its files. These tests hold the folders to the catalogue and to the files the example writes. One file
   holds every schema, written from the others: WRITE_TOOLS=1 node test/unit/run.mjs tools writes it again. */
import Ajv2020 from 'ajv/dist/2020.js';
import type { ValidateFunction } from 'ajv';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import { example } from '../../src/storage/backends/_example';
import { KINDS, OPTIONS, WORDS } from '../../src/storage/backends/common/catalogue/kinds';
import { RECIPES, AREAS } from '../../src/storage/backends/common/catalogue/wizard';
import { makeWorld } from '../../src/storage/backends/common/server';
import type { ProjectState, World } from '../../src/storage/backends/common/server/core';
import { plainFile } from '../../src/storage/backends/common/server/files';
import { kindOf } from '../../src/storage/backends/common/server/project';
import { empty } from '../../src/storage/backends/empty/seed';
import { KINDS as SAID } from '../../src/tools/adp/tools-kinds';
import { LANGUAGES } from '../../src/tools/adp/tools-languages';
import { STARTERS } from '../../src/tools/adp/tools-starters';
import type { ToolKind } from '../../src/tools/kind';
import { pageOn } from './support';

const ROOT = 'src/tools/adp';
const BASE = 'https://etalii.net/adp/tools/adp/';
const COMMON = 'tools-settings-common-schema.json';
const RELATIONS = 'tools-relations-schema.json';
const ALL = 'tools-settings-all-schemas.json';
const SETTINGS = 'tools-settings-schema.json';
const FILE = 'adp/structure-file';

type Json = Record<string, any>;
type Kind = (typeof KINDS)[number];
type Side = { allowed?: string[]; disallowed?: string[] };
type Relations = { tool: string; parents: Side; children: Side };

const json = (path: string): Json => JSON.parse(readFileSync(`${ROOT}/${path}`, 'utf8'));
/* a tool is a kind by its type without the version, and its folder is named as what follows adp/ */
const toolOf = (kind: Kind): string => kind.type!.slice(0, kind.type!.indexOf('@'));
const folderOf = (kind: Kind): string => toolOf(kind).slice('adp/'.length);
const byName = new Map(KINDS.map(kind => [kind.name!, kind]));
const toolNamed = (name: string): string => toolOf(byName.get(name)!);
const TOOLS = KINDS.map(toolOf);

const common = json(COMMON);
const settings = new Map(KINDS.map(kind => [toolOf(kind), json(`${folderOf(kind)}/${SETTINGS}`)]));
const relations = new Map(
  KINDS.map(kind => [
    toolOf(kind),
    parse(readFileSync(`${ROOT}/${folderOf(kind)}/tools-relations.yml`, 'utf8')) as Relations,
  ]),
);

/* the schemas, each known by its $id as the others refer to it */
const separate = new Ajv2020({ allErrors: true, strictTypes: true });
separate.addSchema(common);
separate.addSchema(json(RELATIONS));
for (const schema of settings.values()) separate.addSchema(schema);
const checkOf = (id: string): ValidateFunction => {
  const check = separate.getSchema(BASE + id);
  assert.ok(check, `no schema is called ${id}`);
  return check;
};
const settingsOf = (tool: string): ValidateFunction => checkOf(`${tool.slice('adp/'.length)}/${SETTINGS}`);
const userSettingsOf = (tool: string): ValidateFunction =>
  checkOf(`${tool.slice('adp/'.length)}/${SETTINGS}#/$defs/userSettings`);

/* the one file with every schema: it sends a file to the schema of the kind it names, and holds them all */
function written(): string {
  const all = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: BASE + ALL,
    title: 'The settings of every tool',
    description:
      'Every schema of src/tools/adp in one file: an .adp file is checked with the settings schema of the kind it names. It is written from the separate files, which are under $defs as they are, and is never changed by hand.',
    type: 'object',
    properties: { kind: { enum: KINDS.map(kind => kind.type) } },
    required: ['kind'],
    allOf: KINDS.map(kind => ({
      if: { properties: { kind: { const: kind.type } } },
      then: { $ref: `${folderOf(kind)}/${SETTINGS}` },
    })),
    $defs: {
      common,
      ...Object.fromEntries(KINDS.map(kind => [folderOf(kind), settings.get(toolOf(kind))])),
    },
  };
  return JSON.stringify(all, null, 2) + '\n';
}

/* whether a side of a relations file lets a tool in */
const lets = (side: Side, tool: string): boolean =>
  side.allowed ? side.allowed.includes(tool) : !side.disallowed!.includes(tool);
const said = (check: ValidateFunction): string =>
  (check.errors ?? []).map(error => `${error.instancePath || '/'} ${error.message}`).join('; ');

/* what a folder of a tool can hold beside what every folder has: what it is opened in, how that looks, what it keeps,
   what a new one starts with, the language of its files, and what the Properties say of it */
const OWN = [
  'tools-view.ts',
  'tools-view.tsx',
  'tools-view.css',
  'tools-document.ts',
  'tools-starter.ts',
  'tools-language.ts',
  'tools-properties.ts',
];
/* the folders that have a file of a name */
const having = (file: string): string[] =>
  KINDS.map(folderOf)
    .filter(folder => readdirSync(`${ROOT}/${folder}`).includes(file))
    .sort();

test('every kind of the catalogue has a folder with what its tool says of it, and no folder is of another', () => {
  const folders = readdirSync(ROOT, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name);
  assert.deepEqual(folders.sort(), KINDS.map(folderOf).sort());
  for (const kind of KINDS) {
    const folder = folderOf(kind);
    const files = readdirSync(`${ROOT}/${folder}`);
    for (const needed of ['tools-kind.ts', 'tools-relations.yml', SETTINGS])
      assert.ok(files.includes(needed), `${folder} has no ${needed}`);
    assert.deepEqual(
      files.filter(file => !['tools-kind.ts', 'tools-relations.yml', SETTINGS, ...OWN].includes(file)),
      [],
      `${folder} holds a file no folder of a tool has`,
    );
    /* what opens in a tool has the view of that tool, and nothing else has one */
    assert.equal(files.includes('tools-view.ts'), !!kind.tool, `${folder}: its view, and the tool the catalogue names`);
    assert.ok(!files.includes('tools-view.tsx') || files.includes('tools-view.ts'), `${folder}: a template of no view`);
  }
  /* beside the folders: the schemas every folder shares, and what gathers the folders */
  assert.deepEqual(
    readdirSync(ROOT, { withFileTypes: true })
      .filter(entry => entry.isFile())
      .map(entry => entry.name)
      .sort(),
    [
      'tools-documents.ts',
      'tools-kinds.ts',
      'tools-languages.ts',
      'tools-properties.ts',
      RELATIONS,
      ALL,
      COMMON,
      'tools-starters.ts',
      'tools-views.ts',
    ],
  );
});

/* every source of the pages and the storage that is not of the tools, by its path */
function sourcesOutside(folder = 'src'): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) return path === 'src/tools' || entry.name === 'gen' ? [] : sourcesOutside(path);
    return /\.(tsx?|html|css)$/.test(entry.name) ? [path] : [];
  });
}

test('nothing outside the tools names the folder of one tool: what is of a tool is reached through what gathers them', () => {
  const sources = sourcesOutside();
  assert.ok(sources.length > 100, 'fewer sources were read than there are');
  for (const source of sources) {
    const named = /tools\/adp\/([\w-]+)\//.exec(readFileSync(source, 'utf8'));
    assert.equal(named, null, `${source} names the folder of ${named?.[1]}`);
  }
});

test('what a folder says of its tool is what is gathered: its kind, its starter and its language', () => {
  /* a kind is what its folder says, under the name of the folder */
  assert.deepEqual(
    SAID.map(said => said.called),
    KINDS.map(folderOf),
  );
  /* kinds that open in the same tool call it the same, and a kind that opens in none calls it nothing */
  for (const said of SAID as readonly ToolKind[]) {
    assert.equal(!!said.word, !!said.tool, `${said.called}: a tool and what it is called`);
    if (said.tool) assert.equal(said.word, WORDS[said.tool], `${said.called} calls ${said.tool} another word`);
  }
  /* a starter is of the kind of its folder, and so is a language */
  const folderNamed = new Map(SAID.map(said => [said.name as string, said.called as string]));
  assert.deepEqual(
    Object.keys(STARTERS)
      .map(name => folderNamed.get(name))
      .sort(),
    having('tools-starter.ts'),
  );
  assert.equal(LANGUAGES.length, having('tools-language.ts').length);
  /* and the shape of what a tool keeps is passed on, for every folder that has one */
  const passed = readFileSync(`${ROOT}/tools-documents.ts`, 'utf8');
  assert.deepEqual(
    [...passed.matchAll(/from '\.\/([\w-]+)\/tools-document'/g)].map(match => match[1]).sort(),
    having('tools-document.ts'),
  );
  for (const [name, starter] of Object.entries(STARTERS))
    assert.equal(typeof JSON.stringify(starter('One')), 'string', `${name} starts with nothing that can be kept`);
});

test('a settings schema is of the kind the catalogue names, and the common parts name what the catalogue has', () => {
  for (const kind of KINDS) {
    const schema = settings.get(toolOf(kind))!;
    assert.equal(schema.$id, `${BASE}${folderOf(kind)}/${SETTINGS}`);
    assert.equal(schema.title, kind.label);
    assert.equal(schema.properties.kind.const, kind.type);
    /* a kind that is kept as one file names that file by the ending the catalogue gives it */
    const ending = schema.properties.file?.pattern;
    if (kind.storedSuffix) assert.ok(new RegExp(ending).test('a' + kind.storedSuffix), `${kind.name}: ${ending}`);
    /* only what is kept as a folder has a .user.adp beside it */
    const folder =
      !kind.storedInside && !kind.storedSuffix && kind.name !== 'file' && !(kind.tool && !kind.storedFiles?.length);
    assert.equal('$defs' in schema, folder, `${kind.name}: the settings of a person`);
  }
  assert.deepEqual(common.$defs.tool.enum, TOOLS);
  assert.deepEqual(common.$defs.noteColour.enum, OPTIONS['note-colours']);
  for (const kind of KINDS) assert.match(kind.type!, new RegExp(common.$defs.kind.pattern));
});

test('the file with all schemas holds the others as they are', () => {
  if (process.env.WRITE_TOOLS) writeFileSync(`${ROOT}/${ALL}`, written());
  assert.equal(
    readFileSync(`${ROOT}/${ALL}`, 'utf8'),
    written(),
    `${ALL} is not what the other files say: write it again with WRITE_TOOLS=1 node test/unit/run.mjs tools`,
  );
});

/* the files the example writes for what it keeps as a folder */
function exampleFiles(): { name: string; tool: string; shared: unknown; own: unknown }[] {
  const world = makeWorld(example);
  const state = world.project(example.lastOpenedId);
  return [...state.items.values()]
    .filter(item => item.container || kindOf(world, item).storedFiles.length)
    .map(item => ({
      name: item.name,
      tool: toolNamed(item.kind),
      shared: parse(example.file(state, item, '.adp', world).text ?? ''),
      own: parse(example.file(state, item, '.user.adp', world).text ?? ''),
    }));
}

test('every .adp and .user.adp file of the example is what the schema of its tool allows', () => {
  const together = new Ajv2020({ allErrors: true, strictTypes: true }).compile(json(ALL));
  const files = exampleFiles();
  assert.ok(files.length > 40, 'the example keeps fewer folders than it did');
  const tools = new Set(files.map(file => file.tool));
  for (const needed of ['solution', 'area', 'group', 'pipeline', 'ontology', 'model', 'page', 'csapp', 'tscomponent'])
    assert.ok(tools.has(toolNamed(needed)), `the example has no ${needed}`);
  let notes = 0;
  let linked = 0;
  for (const file of files) {
    const check = settingsOf(file.tool);
    assert.ok(check(file.shared), `${file.name}, .adp: ${said(check)}`);
    assert.ok(together(file.shared), `${file.name}, .adp by the file with all schemas: ${said(together)}`);
    const own = userSettingsOf(file.tool);
    assert.ok(own(file.own), `${file.name}, .user.adp: ${said(own)}`);
    notes += (file.shared as Json).canvas?.notes?.length ?? 0;
    linked += (file.shared as Json).link ? 1 : 0;
  }
  assert.ok(notes > 0, 'no file of the example has a note');
  assert.ok(linked > 0, 'no file of the example is of a linked repository');
});

test('a project that starts empty, and one the wizard made of every recipe, write files their tools allow', async () => {
  const check = (world: World, state: ProjectState, of: string): Set<string> => {
    const tools = new Set<string>();
    for (const item of state.items.values()) {
      if (!item.container && !kindOf(world, item).storedFiles.length) continue;
      const tool = toolNamed(item.kind);
      tools.add(tool);
      const shared = settingsOf(tool);
      assert.ok(
        shared(parse(plainFile(world, state, item, '.adp').text ?? '')),
        `${item.name} of ${of}, .adp: ${said(shared)}`,
      );
      const own = userSettingsOf(tool);
      assert.ok(
        own(parse(plainFile(world, state, item, '.user.adp').text ?? '')),
        `${item.name} of ${of}, .user.adp: ${said(own)}`,
      );
    }
    return tools;
  };
  const bare = makeWorld(empty);
  assert.deepEqual([...check(bare, bare.project(empty.lastOpenedId), 'the empty project')], [toolNamed('solution')]);

  const { storage, world } = await pageOn(makeWorld({ ...example, answerMs: 0 }), 'wizard');
  const made = new Set<string>();
  for (const size of storage.catalogue.sizes) {
    const optionIds = storage.catalogue.questionsFor(size.id).flatMap(question => question.options.map(o => o.id));
    const recipeIds = storage.catalogue.recipesFor(size.id, optionIds).map(recipe => recipe.id);
    const project = await storage.projects.create({ name: `Of ${size.id}`, sizeId: size.id, optionIds, recipeIds });
    for (const tool of check(world, world.project(project.id), `a ${size.label}`)) made.add(tool);
  }
  /* the wizard makes what the example has none of */
  for (const needed of ['webapp', 'mobileapp', 'service', 'srcproject'])
    assert.ok(made.has(toolNamed(needed)), `no project of the wizard has a ${needed}`);
  /* and so does a copy of each example */
  assert.equal(storage.catalogue.examples.length, 2);
  for (const one of storage.catalogue.examples) {
    const answers = { name: `Copy of ${one.id}`, sizeId: '', optionIds: [], recipeIds: [], exampleId: one.id };
    const project = await storage.projects.create(answers);
    assert.ok(check(world, world.project(project.id), `a copy of ${one.name}`).has(toolNamed('area')));
  }
});

test('a file that is not what its tool allows is refused, by its own schema and by the file with all schemas', () => {
  const together = new Ajv2020({ allErrors: true, strictTypes: true }).compile(json(ALL));
  const files = exampleFiles();
  const first = (name: string, having: (file: Json) => boolean = () => true): Json => {
    const found = files.find(file => file.tool === toolNamed(name) && having(file.shared as Json));
    assert.ok(found, `the example has no ${name} to change`);
    return structuredClone(found.shared) as Json;
  };
  const id = '0'.repeat(25);
  const wrong: [what: string, of: string, change: (file: Json) => void, having?: (file: Json) => boolean][] = [
    ['no id', 'group', file => delete file.id],
    ['an id that is too short', 'group', file => (file.id = file.id.slice(1))],
    ['an id with a capital', 'group', file => (file.id = 'A' + file.id.slice(1))],
    ['no name', 'area', file => delete file.name],
    ['a name with a slash', 'area', file => (file.name = 'Data/Platform')],
    ['no kind', 'area', file => delete file.kind],
    ['a kind without a version', 'area', file => (file.kind = 'adp/structure-area')],
    [
      'the kind of a tool that holds no elements',
      'group',
      file => (file.kind = 'adp/data-pipeline@0.0.1'),
      file => file.children.length,
    ],
    ['a kind nobody knows', 'area', file => (file.kind = 'adp/structure-shelf@0.0.1')],
    ['a property nobody knows', 'group', file => (file.colour = 'green')],
    ['a view nobody knows', 'group', file => (file.view = 'tiles')],
    ['a place as text', 'group', file => (file.canvas.layout[id] = { x: '10', y: 20 })],
    ['a place without y', 'group', file => (file.canvas.layout[id] = { x: 10 })],
    ['a place by something that is no id', 'group', file => (file.canvas.layout.first = { x: 10, y: 20 })],
    ['a child without an id', 'group', file => file.children.push({ name: 'Orders' })],
    [
      'a note in a colour nobody knows',
      'area',
      file => (file.canvas.notes[0].colour = 'pink'),
      file => file.canvas.notes,
    ],
    ['a note that is too narrow', 'area', file => (file.canvas.notes[0].box.width = 100), file => file.canvas.notes],
    ['a note without a moment', 'area', file => delete file.canvas.notes[0].at, file => file.canvas.notes],
    ['an arrow to nothing', 'group', file => (file.canvas.flows = [{ from: id }])],
    ['a link in an area', 'area', file => (file.link = { repository: 'https://example.org/a.git', ref: 'main' })],
    ['a link without a ref', 'group', file => delete file.link.ref, file => file.link],
    ['a solution that takes a pipeline', 'solution', file => (file.accepts = ['adp/data-pipeline'])],
    ['a group that takes an area', 'group', file => (file.accepts = ['adp/structure-area'])],
    ['a tool nobody knows among what is taken', 'group', file => (file.accepts = ['adp/data-shelf'])],
    ['elements in a pipeline', 'pipeline', file => (file.children = [{ id }])],
    ['places in a pipeline', 'pipeline', file => (file.canvas = { layout: { [id]: { x: 0, y: 0 } } })],
    ['notes in a pipeline', 'pipeline', file => (file.canvas = { notes: [] })],
  ];
  for (const [what, of, change, having] of wrong) {
    const file = first(of, having);
    const check = settingsOf(toolNamed(of));
    assert.ok(check(file), `${of}: the file to change is refused already: ${said(check)}`);
    change(file);
    assert.ok(!check(file), `${what} is allowed in ${of}`);
    assert.ok(!together(file), `${what} is allowed in ${of} by the file with all schemas`);
  }

  /* the kinds the example writes no .adp for: what one would hold is allowed, and what it would not is refused */
  const kept: [of: string, right: Json, wrongs: [what: string, change: (file: Json) => void][]][] = [
    [
      'source',
      { id, name: 'Orders', kind: 'adp/data-source@0.0.1', icon: 'database', file: 'orders.source.yaml' },
      [
        ['a file with another ending', file => (file.file = 'orders.yaml')],
        ['a file in a folder', file => (file.file = 'data/orders.source.yaml')],
        ['elements', file => (file.children = [])],
        ['a view', file => (file.view = 'logical')],
      ],
    ],
    [
      'entity',
      { id, name: 'Customer', kind: 'adp/data-entity@0.0.1' },
      [
        ['a file', file => (file.file = 'customer.yaml')],
        ['no id', file => delete file.id],
      ],
    ],
    [
      'file',
      { kind: 'adp/structure-file@0.0.1', file: 'docs/readme.txt' },
      [
        ['no path', file => delete file.file],
        ['a path that starts at the root', file => (file.file = '/docs/readme.txt')],
        ['an id', file => (file.id = id)],
      ],
    ],
  ];
  for (const [of, right, wrongs] of kept) {
    const check = settingsOf(toolNamed(of));
    assert.ok(check(right), `${of}: ${said(check)}`);
    assert.ok(together(right), `${of} by the file with all schemas: ${said(together)}`);
    for (const [what, change] of wrongs) {
      const file = structuredClone(right);
      change(file);
      assert.ok(!check(file), `${what} is allowed in ${of}`);
      assert.ok(!together(file), `${what} is allowed in ${of} by the file with all schemas`);
    }
  }
  /* a .user.adp says how a folder shows and where its elements are, and nothing else */
  const own = userSettingsOf(toolNamed('group'));
  assert.ok(own({ view: 'files', showAllFiles: true, canvas: { layout: { [id]: { x: 1, y: 2 } } } }), said(own));
  assert.ok(!own({ view: 'files', name: 'Mine' }), 'a .user.adp with a name is allowed');
  assert.ok(!own({ canvas: { notes: [] } }), 'a .user.adp with notes is allowed');
});

test('the relations name the tool of their folder, and what one allows as a child allows it as a parent', () => {
  const check = checkOf(RELATIONS);
  for (const [tool, own] of relations) {
    assert.ok(check(own), `${tool}: ${said(check)}`);
    assert.equal(own.tool, tool);
  }
  for (const [parent, of] of relations)
    for (const [child, own] of relations)
      assert.equal(
        lets(of.children, child),
        lets(own.parents, parent),
        `${parent} and ${child} do not say the same of ${child} in ${parent}`,
      );
  /* a side that could not say one thing less is not there to be read: nothing is all but nothing */
  const refused = { tool: FILE, parents: { allowed: [], disallowed: [] }, children: {} };
  assert.ok(!check(refused), 'a side with both lists, and one with none, are allowed');
});

test('the relations allow what the catalogue, the example and the recipes of the wizard put in one another', () => {
  const pairs = new Map<string, string>();
  const pair = (parent: string, child: string, from: string): void => {
    pairs.set(toolNamed(parent) + ' > ' + toolNamed(child), from);
  };
  /* what a kind takes, and what an element says it takes */
  for (const kind of KINDS) for (const taken of kind.takes ?? []) pair(kind.name!, taken, 'the catalogue');
  const world = makeWorld(example);
  const state = world.project(example.lastOpenedId);
  for (const item of state.items.values()) {
    const parent = item.parentId ? state.items.get(item.parentId) : undefined;
    if (parent) pair(parent.kind, item.kind, `${item.name} of the example`);
    for (const taken of item.accepts) pair(item.kind, taken, `what ${item.name} of the example takes`);
  }
  type Element = { name?: string; kind?: string; accepts?: string[]; children?: Element[] };
  const walk = (parent: string, elements: Element[], from: string): void => {
    for (const element of elements) {
      pair(parent, element.kind!, from);
      for (const taken of element.accepts ?? []) pair(element.kind!, taken, from);
      walk(element.kind!, element.children ?? [], from);
    }
  };
  for (const recipe of RECIPES) walk('area', (recipe.elements ?? []) as Element[], `the recipe ${recipe.id}`);
  for (const area of AREAS) for (const taken of area.accepts ?? []) pair('area', taken, `the area ${area.name}`);
  pair('solution', 'area', 'a new project');
  assert.ok(pairs.size > 80, 'fewer pairs were found than there are');
  for (const [key, from] of pairs) {
    const [parent, child] = key.split(' > ');
    assert.ok(lets(relations.get(parent)!.children, child), `${key} is not allowed, and ${from} has it`);
  }
});

test('what the settings of a level may say it takes is what its relations allow as elements', () => {
  for (const kind of KINDS) {
    const tool = toolOf(kind);
    const schema = settings.get(tool)!;
    const children = relations.get(tool)!.children;
    const elements = TOOLS.filter(one => one !== FILE && lets(children, one));
    const items = schema.properties.accepts?.items;
    if (!items) {
      /* it holds no elements: at most the files of its folder */
      assert.deepEqual(elements, [], `${tool} allows elements its settings cannot name`);
      continue;
    }
    const taken = TOOLS.filter(one => (items.enum ? items.enum.includes(one) : !items.not.enum.includes(one)));
    assert.deepEqual(taken, elements, `${tool}: its settings and its relations name other elements`);
    /* and its settings refuse an element it does not allow, where there is one */
    const other = TOOLS.find(one => !taken.includes(one));
    const check = settingsOf(tool);
    const file = { id: '0'.repeat(25), name: 'One', kind: kind.type, accepts: [...taken] };
    assert.ok(check(file), `${tool}: ${said(check)}`);
    if (other) assert.ok(!check({ ...file, accepts: [other] }), `${tool} may say it takes ${other}`);
  }
});
