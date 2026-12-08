/* Every kind of the catalogue is a tool with a folder, src/tools/adp/<tool>/, whose disk/ folder says what the
   catalogue says of it, the schema of its settings, which are what an .adp file holds, what it can be placed in and
   hold, and where it has one what a new one starts with. What the service alone reads of it is in its service/
   folder. A tool the pages show has a client/ folder too, with its view, its styles and the language of its files,
   and the shape of what it keeps beside them. These tests hold the folders to the catalogue and to the files the example writes. One file
   holds every schema, written from the others: WRITE_TOOLS=1 node test/unit/run.mjs tools writes it again. */
import Ajv2020 from 'ajv/dist/2020.js';
import type { ValidateFunction } from 'ajv';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import { example } from './example-seed';
import { KINDS, OPTIONS, WORDS } from '../../src/service/backends/common/catalogue/kinds';
import { RECIPES, AREAS } from '../../src/service/backends/common/catalogue/wizard';
import { makeWorld } from '../../src/service/backends/common/server';
import type { ProjectState, World } from '../../src/service/backends/common/server/core';
import { plainFile } from '../../src/service/backends/common/server/files';
import { kindOf } from '../../src/service/backends/common/server/project';
import { empty } from '../../src/service/backends/empty/seed';
import { readSettings, writeSettings, type Settings } from '../../src/service/disk/settings';
import { KINDS as SAID } from '../../src/tools/adp/tools-kinds';
import { CHILDREN, PARENTS } from '../../src/tools/adp/tools-relations';
import { LANGUAGES } from '../../src/tools/adp/client/tools-languages';
import { STARTERS } from '../../src/tools/adp/tools-starters';
import type { ToolKind } from '../../src/tools/kind';
import { placedIn } from '../../src/tools/relations';
import { pageOn } from './support';

/* the folder of the set, which has the folders of its tools */
const BACK = 'src/tools/adp';
/* the sets of tools: the folders of tools beside adp's, whose gatherers are adp's (etalii.adp spec 112) */
const SETS = [BACK, 'src/tools/github'];
/* the folder of the set a tool's folder is in */
const homeOf = (folder: string): string => SETS.find(set => readdirSync(set).includes(folder)) ?? BACK;
/* the folder of one tool */
const at = (folder: string): string => `${homeOf(folder)}/${folder}`;
/* what is no tool in the folder of the set: the gatherers of each side */
const SIDES = ['client', 'service'];
/* the folder of one tool's declarations, and the folder of what the pages show of it */
const declared = (folder: string): string => `${at(folder)}/disk`;
const client = (folder: string): string => `${at(folder)}/client`;
const BASE = 'https://plicea.net/tools/adp/';
const COMMON = 'tools-settings-common-schema.json';
const RELATIONS = 'tools-relations-schema.json';
const ALL = 'tools-settings-all-schemas.json';
const SETTINGS = 'tools-settings-schema.json';
const FILE = 'adp/structure-file';

type Json = Record<string, any>;
type Kind = (typeof KINDS)[number];
type Side = { allowed?: string[]; disallowed?: string[] };
type Relations = { tool: string; parents: Side };

const json = (path: string): Json => JSON.parse(readFileSync(`${BACK}/${path}`, 'utf8'));
/* a tool is a kind by its type without the version, and its folder is named as what follows adp/ */
const toolOf = (kind: Kind): string => kind.type!.slice(0, kind.type!.indexOf('@'));
const folderOf = (kind: Kind): string => toolOf(kind).slice('adp/'.length);
const byName = new Map(KINDS.map(kind => [kind.name!, kind]));
const toolNamed = (name: string): string => toolOf(byName.get(name)!);
/* the tool an .adp file is of is the one of the kind it names: a link shows as what it leads to, and its file is a
   link's */
const toolSaid = (file: unknown, otherwise: string): string =>
  String((file as Json | undefined)?.kind ?? '').replace(/@.*$/, '') || toolNamed(otherwise);
const TOOLS = KINDS.map(toolOf);

const common = json(COMMON);
const settings = new Map(
  KINDS.map(kind => [toolOf(kind), JSON.parse(readFileSync(`${declared(folderOf(kind))}/${SETTINGS}`, 'utf8'))]),
);
const relations = new Map(
  KINDS.map(kind => [
    toolOf(kind),
    parse(readFileSync(`${declared(folderOf(kind))}/tools-relations.yml`, 'utf8')) as Relations,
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

/* what a settings file has on its canvas, and the notes among it */
const onCanvas = (file: Json): Json[] => (file.canvas ??= []);
const notesOf = (file: Json): Json[] => ((file.canvas ?? []) as Json[]).filter(entry => 'note' in entry);
const entered = (file: Json): Json[] => (file.children ??= []);

/* whether a side of a relations file lets a tool in */
const lets = (side: Side, tool: string): boolean =>
  side.allowed ? side.allowed.includes(tool) : !side.disallowed!.includes(tool);
const said = (check: ValidateFunction): string =>
  (check.errors ?? []).map(error => `${error.instancePath || '/'} ${error.message}`).join('; ');

/* what a folder of a tool can hold beside what every folder has: what it is opened in, how that looks, what it keeps,
   what a new one starts with, what keeps it from reading a real file, the language of its files, what the Properties
   say of it, what makes what somebody else wrote safe to show, what changes its document, one function a gesture,
   and what it shows of its document; and where what it is opened in is too much for one file, the parts that is
   drawn with and how its columns are, or the objects it draws, their geometry, the routes of its lines and the ways
   to work on them; and where it has primitives, what one is, the list of them, and their descriptions, one file a
   group; and where other tools are made of it, what they share of it: what it reads and the sheets of its parts
   (tools-shared), its drawing, its layout, its query or filter language and its grammar, the earth and the map, the
   sheet of a feature, and the layers a map reads; and where it reads a folder of documents written by another program,
   what it finds there, the list of what it works on and how Markdown is shown (tools-project, tools-tasks,
   tools-markdown) */
const OWN = [
  'tools-view.ts',
  'tools-view.tsx',
  'tools-view.css',
  'tools-opened.ts',
  'tools-thumb.tsx',
  'tools-parts.tsx',
  'tools-objects.tsx',
  'tools-geometry.ts',
  'tools-routes.ts',
  'tools-ways.ts',
  'tools-primitive.ts',
  'tools-primitives.ts',
  'tools-primitives-basic.ts',
  'tools-primitives-arrows.ts',
  'tools-primitives-flowchart.ts',
  'tools-primitives-callouts.ts',
  'tools-primitives-people.ts',
  'tools-primitives-symbols.ts',
  'tools-columns.tsx',
  'tools-cells.tsx',
  'tools-rows.tsx',
  'tools-safe.ts',
  'tools-blocks.ts',
  'tools-links.ts',
  'tools-operations.ts',
  'tools-query.ts',
  'tools-shared.ts',
  'tools-graph.tsx',
  'tools-layout.ts',
  'tools-lark.ts',
  'tools-geo.ts',
  'tools-map.tsx',
  'tools-draw.ts',
  'tools-bases.ts',
  'tools-feature.ts',
  'tools-filter.ts',
  'tools-queue.ts',
  'tools-layers.ts',
  'tools-reads.ts',
  'tools-project.ts',
  'tools-tasks.ts',
  'tools-markdown.tsx',
  'tools-language.ts',
  'tools-live.ts',
  'tools-properties.ts',
];
/* the tools that have a folder of the pages */
const foldersOfTools = (): string[] =>
  SETS.flatMap(set =>
    readdirSync(set, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && !SIDES.includes(entry.name))
      .map(entry => entry.name),
  );
const shown = (): string[] => foldersOfTools().filter(folder => readdirSync(at(folder)).includes('client'));
/* the tools that have a file of a name: of the pages, beside them for the shape of a document, or, for a declaration,
   of the form on disk */
const having = (file: string): string[] =>
  KINDS.map(folderOf)
    .filter(folder =>
      file === 'tools-starter.ts'
        ? readdirSync(declared(folder)).includes(file)
        : file === 'tools-document.ts'
          ? readdirSync(at(folder)).includes(file)
          : shown().includes(folder) && readdirSync(client(folder)).includes(file),
    )
    .sort();
/* what the folder of a tool can hold, by its capabilities: in disk/ what it declares and its form on disk, and in
   service/ how a collaboration shares it, what the example data asks of it and how it holds items of its own */
const CAPABILITIES: Record<string, string[]> = {
  disk: [
    'tools-kind.ts',
    'tools-relations.yml',
    SETTINGS,
    'tools-starter.ts',
    'tools-disk.ts',
    'tools-values.ts',
    'tools-html.ts',
  ],
  collaborate: ['tools-collaborate.ts', 'tools-nodes.ts', 'tools-objects.ts'],
  example: ['tools-example.ts', 'tools-example.yaml'],
  inside: ['tools-inside.ts'],
};

test('every kind of the catalogue has a folder with what its tool declares, and no folder is of another', () => {
  const folders = foldersOfTools();
  assert.deepEqual(folders.sort(), KINDS.map(folderOf).sort());
  for (const kind of KINDS) {
    const folder = folderOf(kind);
    /* the folder of a tool holds its form on disk and the shape of its document, what each side reads of it, and
       the tests of the tool alone, which go with it when it is taken away */
    assert.deepEqual(
      readdirSync(at(folder)).filter(one => !['disk', 'tools-document.ts', 'tests', ...SIDES].includes(one)),
      [],
      `${folder} holds what is of neither side and of both`,
    );
    const service = readdirSync(at(folder)).includes('service')
      ? readdirSync(`${at(folder)}/service`).map(one => `service/${one}`)
      : [];
    for (const capability of ['disk', ...service]) {
      const name = capability.replace(/^service\//, '');
      assert.ok(
        name in CAPABILITIES && (name === 'disk') === (capability === 'disk'),
        `${folder} has a folder ${capability}, which is no capability`,
      );
      const files = readdirSync(`${at(folder)}/${capability}`);
      assert.deepEqual(
        files.filter(file => !CAPABILITIES[name].includes(file)),
        [],
        `${folder}/${capability} holds a file no tool has there`,
      );
    }
    const files = readdirSync(declared(folder));
    for (const needed of ['tools-kind.ts', 'tools-relations.yml', SETTINGS])
      assert.ok(files.includes(needed), `${folder}/disk has no ${needed}`);
  }
  /* beside the folders: the schemas every folder shares, and what gathers the folders, of both sides and of each */
  const filesIn = (path: string): string[] =>
    readdirSync(path, { withFileTypes: true })
      .filter(entry => entry.isFile())
      .map(entry => entry.name)
      .sort();
  assert.deepEqual(filesIn(BACK), [
    'tools-disk.ts',
    'tools-documents.ts',
    'tools-html.ts',
    'tools-kinds.ts',
    'tools-reads.ts',
    RELATIONS,
    'tools-relations.ts',
    ALL,
    COMMON,
    'tools-starters.ts',
  ]);
  assert.deepEqual(filesIn(`${BACK}/client`), ['tools-languages.ts', 'tools-properties.ts', 'tools-views.ts']);
  assert.deepEqual(filesIn(`${BACK}/service`), ['tools-collaborate.ts', 'tools-examples.ts', 'tools-inside.ts']);
});

test('a tool the pages show has a folder of the pages with its view, and no folder is of another', () => {
  for (const folder of shown()) {
    const kind = KINDS.find(one => folderOf(one) === folder);
    assert.ok(kind, `${folder} is of no kind of the catalogue`);
    const files = readdirSync(client(folder));
    assert.deepEqual(
      files.filter(file => !OWN.includes(file)),
      [],
      `${folder} holds a file no folder of a tool has`,
    );
    assert.ok(!files.includes('tools-view.tsx') || files.includes('tools-view.ts'), `${folder}: a template of no view`);
  }
  /* what opens in a tool has the view of that tool, and nothing else has one */
  for (const kind of KINDS) {
    const folder = folderOf(kind);
    const viewed = shown().includes(folder) && readdirSync(client(folder)).includes('tools-view.ts');
    assert.equal(viewed, !!kind.tool, `${folder}: its view, and the tool the catalogue names`);
  }
});

/* every source of the pages and the storage that is not of the tools, by its path */
function sourcesOutside(folder = 'src'): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) return path === 'src/tools' || entry.name === 'gen' ? [] : sourcesOutside(path);
    return /\.(tsx?|html|css)$/.test(entry.name) ? [path] : [];
  });
}

/* Spec 098, FR-028: the knowledge table keeps the look of the concept. Its styles name no colour and no font of their
   own: a colour is one the IDE has, by its name, or follows the text it is in, and the font is the one of the page. */
const NAMED_COLOURS =
  'aqua|black|blue|brown|coral|crimson|cyan|fuchsia|gold|gray|grey|green|indigo|ivory|khaki|lavender|lime|magenta|maroon|navy|olive|orange|orchid|pink|plum|purple|red|salmon|silver|tan|teal|tomato|turquoise|violet|white|yellow|\\w+(?:blue|green|red|gray|grey|white|pink|brown|yellow|orange|purple|cyan|turquoise|violet|magenta)';
export const coloursAndFontsIn = (css: string): string[] => {
  const found: string[] = [];
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, property, value] of plain.matchAll(/(?:^|[;{])\s*([\w-]+)\s*:\s*([^;{}]+)/g)) {
    const said = `${property}: ${value.trim()}`;
    if (/#[0-9a-f]{3,8}\b/i.test(value) || /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i.test(value))
      found.push(said);
    else if (new RegExp(`(?:^|[\\s,(])(?:${NAMED_COLOURS})(?:$|[\\s,)])`, 'i').test(value.replace(/var\([^)]*\)/g, '')))
      found.push(said);
    else if (property === 'font-family' || (property === 'font' && value.trim() !== 'inherit')) found.push(said);
  }
  return found;
};
test('the styles of the knowledge table name no colour value and no font: they use the ones the concept has', () => {
  assert.deepEqual(coloursAndFontsIn(readFileSync(`${client('knowledge-designer')}/tools-view.css`, 'utf8')), []);
  /* and the check finds one where there is one, in each of the ways a colour or a font is written */
  assert.deepEqual(
    coloursAndFontsIn(
      [
        '.a { color: #1e88e5; border: 1px solid var(--line); }',
        '.b { background: rgb(1 2 3 / 50%); box-shadow: 0 0 0 1px var(--accent) }',
        '.c { border-color: red; color: var(--red); }',
        '.d { outline: 1px solid darkslateblue; fill: currentColor; }',
        '.e { font-family: Inter, sans-serif; font: inherit; }',
        '.f { font: 12px/1.4 Arial; background: color-mix(in srgb, currentColor 45%, transparent); }',
        '/* color: #fff */',
      ].join('\n'),
    ),
    [
      'color: #1e88e5',
      'background: rgb(1 2 3 / 50%)',
      'border-color: red',
      'outline: 1px solid darkslateblue',
      'font-family: Inter, sans-serif',
      'font: 12px/1.4 Arial',
    ],
  );
});

test('nothing outside the tools names the folder of one tool: what is of a tool is reached through what gathers them', () => {
  const sources = sourcesOutside();
  assert.ok(sources.length > 100, 'fewer sources were read than there are');
  for (const source of sources) {
    const named = /tools\/adp\/(?!(?:client|service)\/)([\w-]+)\//.exec(readFileSync(source, 'utf8'));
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
  const passed = readFileSync(`${BACK}/tools-documents.ts`, 'utf8');
  assert.deepEqual(
    [...passed.matchAll(/from '(?:\.\/|\.\.\/github\/)([\w-]+)\/tools-document'/g)].map(match => match[1]).sort(),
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
  if (process.env.WRITE_TOOLS) writeFileSync(`${BACK}/${ALL}`, written());
  assert.equal(
    readFileSync(`${BACK}/${ALL}`, 'utf8'),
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
    .map(item => {
      const shared = parse(example.file(state, item, '.adp', world).text ?? '');
      return {
        name: item.name,
        tool: toolSaid(shared, item.kind),
        shared,
        /* a .user.adp with nothing set holds nothing */
        own: parse(example.file(state, item, '.user.adp', world).text ?? '') ?? {},
      };
    });
}

test('every .adp and .user.adp file of the example is what the schema of its tool allows', () => {
  const together = new Ajv2020({ allErrors: true, strictTypes: true }).compile(json(ALL));
  const files = exampleFiles();
  assert.ok(files.length > 40, 'the example keeps fewer folders than it did');
  const tools = new Set(files.map(file => file.tool));
  for (const needed of ['solution', 'area', 'group', 'link', 'pipeline', 'ontology', 'model', 'page', 'csapp'])
    assert.ok(tools.has(toolNamed(needed)), `the example has no ${needed}`);
  let notes = 0;
  let linked = 0;
  for (const file of files) {
    const check = settingsOf(file.tool);
    assert.ok(check(file.shared), `${file.name}, .adp: ${said(check)}`);
    assert.ok(together(file.shared), `${file.name}, .adp by the file with all schemas: ${said(together)}`);
    const own = userSettingsOf(file.tool);
    assert.ok(own(file.own), `${file.name}, .user.adp: ${said(own)}`);
    notes += notesOf(file.shared as Json).length;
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
      const file = parse(plainFile(world, state, item, '.adp').text ?? '');
      const tool = toolSaid(file, item.kind);
      tools.add(tool);
      const shared = settingsOf(tool);
      assert.ok(shared(file), `${item.name} of ${of}, .adp: ${said(shared)}`);
      const own = userSettingsOf(tool);
      assert.ok(
        own(parse(plainFile(world, state, item, '.user.adp').text ?? '') ?? {}),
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
  const DOC = 'adp/document-markdown@0.0.1';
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
    ['a property nobody knows', 'group', file => (file.shape = 'round')],
    ['a colour no icon is drawn in', 'group', file => (file.colour = 'pink')],
    ['a view nobody knows', 'group', file => (file.view = 'tiles')],
    ['a place as text', 'group', file => onCanvas(file).push({ place: id, x: '10', y: 20 })],
    ['a place without y', 'group', file => onCanvas(file).push({ place: id, x: 10 })],
    ['a place by something that is no id', 'group', file => onCanvas(file).push({ place: 'first', x: 10, y: 20 })],
    ['a place with a size', 'group', file => onCanvas(file).push({ place: id, x: 10, y: 20, width: 5 })],
    ['something on the canvas that is none of the three', 'group', file => onCanvas(file).push({ id })],
    ['a canvas that is no list', 'group', file => (file.canvas = { layout: {} })],
    ['a child without an id', 'group', file => entered(file).push({ folder: 'orders' })],
    ['a child by its id alone', 'group', file => entered(file).push({ id })],
    [
      'an entry that is a folder and a file',
      'group',
      file => entered(file).push({ id, folder: 'a', file: 'a.md', name: 'A', kind: DOC }),
    ],
    ['a file entry without a name', 'group', file => entered(file).push({ id, file: 'a.md', kind: DOC })],
    ['a file entry without a kind', 'group', file => entered(file).push({ id, file: 'a.md', name: 'A' })],
    ['a folder entry with a name', 'group', file => entered(file).push({ id, folder: 'a', name: 'A' })],
    ['an entry with a path', 'group', file => entered(file).push({ id, folder: 'a/b' })],
    ['a link with a root that starts at the disk', 'link', file => (file.link.root = '/components/a')],
    [
      'a group of a repository with a root that starts at the disk',
      'group',
      file => (file.link = { repository: 'https://example.org/a.git', ref: 'main', root: '/components/a' }),
    ],
    [
      'a note in a colour nobody knows',
      'area',
      file => (notesOf(file)[0].colour = 'pink'),
      file => notesOf(file).length > 0,
    ],
    ['a note that is too narrow', 'area', file => (notesOf(file)[0].box.width = 100), file => notesOf(file).length > 0],
    ['a note without a moment', 'area', file => delete notesOf(file)[0].at, file => notesOf(file).length > 0],
    ['a note without an id', 'area', file => delete notesOf(file)[0].note, file => notesOf(file).length > 0],
    ['an arrow to nothing', 'group', file => onCanvas(file).push({ from: id })],
    ['a link in an area', 'area', file => (file.link = { repository: 'https://example.org/a.git', ref: 'main' })],
    [
      'a link into another repository without a ref',
      'link',
      file => (file.link = { repository: 'https://example.org/a.git' }),
    ],
    ['a link without where it leads', 'link', file => delete file.link],
    ['a link with elements', 'link', file => (file.children = [{ id, folder: 'a' }])],
    [
      'a group of a repository without a ref',
      'group',
      file => (file.link = { repository: 'https://example.org/a.git' }),
    ],
    ['a solution that takes a pipeline', 'solution', file => (file.accepts = ['adp/data-pipeline'])],
    ['a group that takes an area', 'group', file => (file.accepts = ['adp/structure-area'])],
    ['a tool nobody knows among what is taken', 'group', file => (file.accepts = ['adp/data-shelf'])],
    ['elements in a pipeline', 'pipeline', file => (file.children = [{ id, folder: 'a' }])],
    ['places in a pipeline', 'pipeline', file => (file.canvas = [{ place: id, x: 0, y: 0 }])],
    ['an arrow in a pipeline', 'pipeline', file => (file.canvas = [{ from: id, to: id }])],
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
      'link',
      {
        id,
        name: 'Design system',
        kind: 'adp/structure-link@0.0.1',
        icon: 'palette',
        link: { repository: '.', root: 'examples/components/design-system' },
      },
      [
        ['no link', file => delete file.link],
        ['another repository without a branch or a tag', file => (file.link.repository = 'https://example.org/a.git')],
        ['no repository', file => delete file.link.repository],
        ['a root with a backslash', file => (file.link.root = 'examples\\components')],
        ['something nobody knows in its link', file => (file.link.depth = 1)],
        ['elements', file => (file.children = [])],
        ['a canvas', file => (file.canvas = [])],
        ['what it takes', file => (file.accepts = ['adp/structure-group'])],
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
  assert.ok(own({ view: 'files', showAllFiles: true, canvas: [{ place: id, x: 1, y: 2 }] }), said(own));
  assert.ok(!own({ view: 'files', name: 'Mine' }), 'a .user.adp with a name is allowed');
  assert.ok(!own({ canvas: [{ from: id, to: id }] }), 'a .user.adp with an arrow is allowed');
});

test('what is written for a folder on disk is what the schema of its kind allows, in both forms of an entry', () => {
  const ids = ['0c5f1d3e8a9b47d2a6e0f1b2c', '0b7e2a4c9d1f43e8b5a6c7d8e', '0a1b2c3d4e5f6a7b8c9d0e1f2'];
  const base = { header: [], children: [], canvas: [] };
  const plain = (settings: Settings): unknown => {
    const read = readSettings(writeSettings(settings));
    assert.ok('plain' in read, 'error' in read ? read.error : '');
    return read.plain;
  };
  const group: Settings = {
    ...base,
    id: ids[0],
    name: 'Data',
    kind: 'adp/structure-group@0.0.1',
    icon: 'database',
    colour: 'teal',
    view: 'files',
    showAllFiles: true,
    accepts: ['adp/analysis-query', 'adp/structure-link'],
    children: [
      { id: ids[1], folder: 'meter-readings' },
      {
        id: ids[2],
        file: 'outage-report.sql',
        name: 'Outage report',
        kind: 'adp/analysis-query@0.0.1',
        icon: 'chart',
        colour: 'red',
      },
    ],
    canvas: [
      { place: ids[1], x: 10, y: 20.5 },
      { from: ids[1], to: ids[2] },
      {
        note: ids[0],
        by: 'A person',
        at: '2026-12-01T20:00:00Z',
        colour: 'yellow',
        box: { x: 0, y: 0, width: 240, height: 120 },
        text: '# A note',
      },
    ],
  };
  const check = settingsOf(toolNamed('group'));
  assert.ok(check(plain(group)), said(check));
  const link = settingsOf(toolNamed('link'));
  const own: Settings = {
    ...base,
    id: ids[0],
    name: 'Design system',
    kind: 'adp/structure-link@0.0.1',
    link: { repository: '.' },
  };
  assert.ok(link(plain(own)), said(link));
  const other = {
    ...own,
    link: { repository: 'https://example.org/a.git', ref: 'v1.2.0', root: 'packages/design-system' },
  };
  assert.ok(link(plain(other)), said(link));
  /* a link is of its kind alone: the same file under the kind of a level is refused, and a level's under a link's */
  assert.ok(!link(plain(group)), 'the settings of a group are allowed as a link');
  assert.ok(
    !link({ ...(plain(own) as object), kind: 'adp/structure-group@0.0.1' }),
    'a link of the kind of a group is allowed',
  );
});

test('the relations name the tool of their folder, and a relation is said once: by what is placed', () => {
  const check = checkOf(RELATIONS);
  for (const [tool, own] of relations) {
    assert.ok(check(own), `${tool}: ${said(check)}`);
    assert.equal(own.tool, tool);
  }
  /* what is written from them (tools.mjs) and asked when an element is added or moved says the same, both ways */
  for (const parent of TOOLS)
    for (const child of TOOLS) {
      const allowed = lets(relations.get(child)!.parents, parent);
      assert.equal(PARENTS[child].includes(parent), allowed, `${child} in ${parent}, as its parents are written`);
      assert.equal(CHILDREN[parent].includes(child), allowed, `${child} in ${parent}, as its children are written`);
      assert.equal(placedIn(parent + '@0.0.1', child), allowed, `${child} in ${parent}, as it is asked`);
    }
  /* a tool that is not of the catalogue is held to nothing */
  assert.ok(placedIn('other/thing', FILE) && placedIn(FILE, 'other/thing'));
  /* a side that could not say one thing less is not there to be read: nothing is all but nothing; and the side of
     what is placed in a tool is not said a second time */
  assert.ok(!check({ tool: FILE, parents: { allowed: [], disallowed: [] } }), 'a side with both lists is allowed');
  assert.ok(!check({ tool: FILE, parents: {} }), 'a side with no list is allowed');
  assert.ok(!check({ tool: FILE, parents: { allowed: [] }, children: { allowed: [] } }), 'children are allowed');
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
    assert.ok(placedIn(parent, child), `${key} is not allowed, and ${from} has it`);
  }
});

test('what the settings of a level may say it takes is what its relations allow as elements', () => {
  for (const kind of KINDS) {
    const tool = toolOf(kind);
    const schema = settings.get(tool)!;
    const elements = TOOLS.filter(one => one !== FILE && placedIn(tool, one));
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

test('what is shared by the tools names no kind: what a kind does differently, its tool declares', () => {
  /* the names of the kinds that are words of their own; one of these in quotes is not taken for a kind */
  const WORDS_OF_THEIR_OWN = new Set([
    ...['agent', 'area', 'code', 'component', 'csharp', 'doc', 'entity', 'environment', 'file', 'group', 'link'],
    ...['page', 'python', 'release', 'service', 'solution', 'source', 'theme', 'typescript'],
  ]);
  /* what a new project is made of names kinds as its content does: the recipes of the New Project wizard and how they
     are laid out, the showcase's example and the empty project */
  const CONTENT = [
    'src/service/backends/common/catalogue/wizard.ts',
    'src/service/backends/common/server/wizard-plan.ts',
    'src/service/backends/_example/',
    'src/service/backends/empty/',
    'src/client/wizard/',
  ];
  const names = new Set(KINDS.map(kind => kind.name!));
  const shared: string[] = [];
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = `${folder}/${entry.name}`;
      /* the folder of one tool is its own: src/tools/<set>/<tool>/, and what is written from the contract */
      if (/^src\/tools\/[^/]+\/[^/]+$/.test(path) && !/^src\/tools\/(client|service)$/.test(folder)) {
        if (entry.isDirectory() && !SIDES.includes(entry.name)) continue;
      }
      if (entry.isDirectory()) {
        if (entry.name !== 'gen') walk(path);
      } else if (/\.tsx?$/.test(entry.name) && !CONTENT.some(one => path.startsWith(one))) shared.push(path);
    }
  };
  walk('src');
  assert.ok(shared.length > 300, 'fewer files were read than there are');
  const found: string[] = [];
  for (const path of shared) {
    const text = readFileSync(path, 'utf8');
    /* a kind that is asked whether it is one by its name, whatever the name */
    for (const match of text.matchAll(/\bkind(?:\.name)?\s*[!=]==\s*'([a-z-]+)'/g))
      if (names.has(match[1])) found.push(`${path} asks whether a kind is ${match[1]}`);
    /* and a name no other thing has, wherever it is */
    for (const match of text.matchAll(/'([a-z-]+)'/g))
      if (names.has(match[1]) && !WORDS_OF_THEIR_OWN.has(match[1])) found.push(`${path} names ${match[1]}`);
  }
  assert.deepEqual(found, []);
});
