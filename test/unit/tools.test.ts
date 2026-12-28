/* Every kind of the catalogue is a tool with a folder, src/tools/adp-users/<tool>/, whose disk/ folder says what the
   catalogue says of it, the schema of its settings, which are what an .adp file holds, what it can be placed in and
   hold, and where it has one what a new one starts with. What the service alone reads of it is in its service/
   folder. A tool the pages show has a client/ folder too, with its view, its styles and the language of its files,
   and the shape of what it keeps beside them. These tests hold the folders to the catalogue and to the files the example writes. One schema
   holds every other, made from them (all-schemas.ts), as no committed file names every tool (etalii.adp spec 110). */
import { leading, nth, present } from '../../src/core/platform/present';
import Ajv2020 from 'ajv/dist/2020.js';
import type { ValidateFunction } from 'ajv';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';
import { needsIn, versionOf } from '../../scripts/tool-needs.mjs';
import '../support/page-tools';
import { kinds as kindsOf, options as optionsOf, words as wordsOf } from '../../src/core/service/catalogue/kinds';
import { recipes as recipesOf, areas as areasOf } from '../../src/core/service/catalogue/wizard';
import { readSettings, writeSettings } from '../../src/core/disk/write-settings';
import type { Settings } from '../../src/core/platform/adp-file';
import { TOOLS as FROM_FOLDERS } from 'plicea:tools';
import { userTools } from '../../src/core/loader/set';
import { PAGE_TOOLS } from '../../src/core/loader/client/page-tools';
import { languagesReady } from '../../src/core/loader/client/page-views';

const LANGUAGES = PAGE_TOOLS.languages;
import { REPOSITORY, type ToolKind, type ToolShared } from '../../src/core/platform/kind';
import type { ToolClient } from '../../src/core/client/contract/statement';
import { SYSTEM_TYPES } from '../../src/core/loader/system';
import { placedIn } from '../../src/core/loader/relations';
import type { Item } from '../../src/core/storage';
import { APPLICATIONS } from '../support/examples';
import { allSchemas } from './all-schemas';
import { exampleServer, opened } from './support';

const RECIPES = recipesOf();
const AREAS = areasOf();

const KINDS = kindsOf();
/* the kinds of the user portal's tools as their tool.ts say them, and what a new item of each starts with */
const SAID = userTools().kinds;
const STARTERS = userTools().starters;
/* what each tool of these sets says of itself, from its folder */
const statementsOf = (...sets: readonly string[]): readonly ToolShared[] =>
  FROM_FOLDERS.filter(one => sets.includes(one.set)).map(one => present(one.side.tool, 'one.side.tool'));
const ADP_TOOLS = statementsOf('adp-users', 'libraries', 'languages', 'external/github', 'external');
const ADMIN_TOOLS = statementsOf('adp-admin');
const OPTIONS = optionsOf();
const WORDS = wordsOf();

/* the folder of the set, which has the folders of its tools */
const BACK = 'src/tools/adp-users';
/* the sets of the user portal's tools: adp's and the folders of tools beside it (etalii.adp spec 112) */
const SETS = [BACK, 'src/tools/libraries', 'src/tools/languages', 'src/tools/external/github', 'src/tools/external'];
/* the folder of the set a tool's folder is in */
const homeOf = (folder: string): string => SETS.find(set => readdirSync(set).includes(folder)) ?? BACK;
/* the folder of one tool: that of the version Plicea is built with, in the tool's own (src/tools/<set>/<tool>/<version>/) */
const at = (folder: string): string =>
  `${homeOf(folder)}/${folder}/${versionOf(`${homeOf(folder)}/${folder}`) ?? ''}`.replace(/\/$/, '');
/* the same below src/tools/, for an import: the build takes in every file a pattern fits, and only those of the tools do */
const inTools = (folder: string): string => at(folder).slice('src/tools/'.length);
/* the folders of each side, in a tool's folder (and in no set's folder, which has only tools and _ folders) */
const SIDES = ['client', 'service'];
/* what every folder of a tool has to be a package of npm: its package.json and its documentation, which
   test/unit/tool-npm.test.ts holds */
const PACKAGE = ['package.json', 'docs'];
/* the folder of one tool's declarations, and the folder of what the pages show of it */
const declared = (folder: string): string => `${at(folder)}/disk`;
const client = (folder: string): string => `${at(folder)}/client`;
const BASE = 'https://plicea.net/tools/adp/';
const COMMON = 'tools-settings-common-schema.json';
const SETTINGS = 'settings-schema.json';

/* what the tests read of a schema */
interface Schema {
  readonly $id: string;
  readonly title: string;
  readonly $defs?: Readonly<Record<string, { readonly pattern?: string; readonly enum?: readonly string[] }>>;
  readonly properties: {
    readonly kind: { readonly const: string };
    readonly file?: { readonly pattern: string };
    readonly accepts?: { readonly items: object };
  };
}
/* what they read and change of a settings file; what a change makes wrong is left open */
interface SettingsFile {
  id?: string | undefined;
  name?: string;
  kind?: string;
  shape?: string;
  colour?: string;
  view?: string;
  icon?: string;
  file?: string;
  canvas?: unknown;
  children?: unknown;
  accepts?: string[];
  link?: Record<string, unknown>;
}
interface Note {
  note?: string;
  at?: string;
  colour?: string;
  box: { width: number };
}
type Kind = (typeof KINDS)[number];

const schemaIn = (path: string): Schema => JSON.parse(readFileSync(path, 'utf8')) as Schema;
/* a tool is a kind by its type without the version, and its folder is named as what follows adp/ */
const toolOf = (kind: Kind): string =>
  present(kind.type, 'kind.type').slice(0, present(kind.type, 'kind.type').indexOf('@'));
const folderOf = (kind: Kind): string => toolOf(kind).slice('adp/'.length);
const byName = new Map(KINDS.map(kind => [present(kind.name, 'kind.name'), kind]));
const toolNamed = (name: string): string => toolOf(present(byName.get(name), 'byName.get(name)'));
/* the tool an .adp file is of is the one of the kind it names: a link shows as what it leads to, and its file is a
   link's */
const toolSaid = (file: unknown, otherwise: string): string =>
  String((file as SettingsFile | undefined)?.kind ?? '').replace(/@.*$/, '') || toolNamed(otherwise);
const TOOLS = KINDS.map(toolOf);

const common = schemaIn(`src/tools/${COMMON}`);
const settings = new Map(KINDS.map(kind => [toolOf(kind), schemaIn(`${at(folderOf(kind))}/${SETTINGS}`)]));

/* the schemas, each known by its $id as the others refer to it */
const separate = new Ajv2020({ allErrors: true, strictTypes: true });
separate.addSchema(common);
for (const schema of settings.values()) {
  separate.addSchema(schema);
}
const checkOf = (id: string): ValidateFunction => {
  const check = separate.getSchema(BASE + id);
  assert.ok(check, `no schema is called ${id}`);
  return check;
};
const settingsOf = (tool: string): ValidateFunction => checkOf(`${tool.slice('adp/'.length)}/${SETTINGS}`);
const userSettingsOf = (tool: string): ValidateFunction =>
  checkOf(`${tool.slice('adp/'.length)}/${SETTINGS}#/$defs/userSettings`);

/* what a settings file has on its canvas, and the notes among it */
const onCanvas = (file: SettingsFile): object[] => (file.canvas ??= []) as object[];
const notesOf = (file: SettingsFile): Note[] =>
  ((file.canvas ?? []) as object[]).filter((entry): entry is Note => 'note' in entry);
const entered = (file: SettingsFile): object[] => (file.children ??= []) as object[];
const linkOf = (file: SettingsFile): Record<string, unknown> => present(file.link, 'file.link');

const said = (check: ValidateFunction): string =>
  (check.errors ?? []).map(error => `${error.instancePath || '/'} ${error.message}`).join('; ');

/* what a folder of a tool can hold beside what every folder has: what it is opened in, how that looks, what it keeps,
   what a new one starts with, what keeps it from reading a real file, the language of its files, what the Properties
   say of it, what makes what somebody else wrote safe to show, what changes its document, one function a gesture,
   and what it shows of its document; and where what it is opened in is too much for one file, the parts that is
   drawn with and how its columns are, or the objects it draws, their geometry, the routes of its lines and the ways
   to work on them; and where it has primitives, what one is, the list of them, and their descriptions, one file a
   group; and where other tools are made of it, what they share of it: what it reads and the sheets of its parts
   (shared), its drawing, its layout, its query or filter language and its grammar, the earth and the map, the
   sheet of a feature, and the layers a map reads; and where it reads a folder of documents written by another program,
   what it finds there, the list of what it works on and how Markdown is shown (project, tasks,
   tools-markdown); and where its document holds scenarios of itself, what they overwrite (scenarios) */
const OWN = [
  /* what the tool says of itself to the pages (src/core/client/contract/statement.ts) */
  'client.ts',
  'view.ts',
  /* what the module and the template of a view both read, where the module draws the template */
  'view-shared.ts',
  'view.css',
  'opened.ts',
  'opened.tsx',
  'thumb.tsx',
  'parts.tsx',
  'parts.ts',
  /* the hierarchy surface of ADP's designers, the page of the Hierarchical requirement designer as the standalone IDE
     has it, each part a template with its module, and the definition the surface draws by */
  'surface',
  'definition.ts',
  'objects.tsx',
  'objects.ts',
  'geometry.ts',
  'ways.ts',
  'columns.tsx',
  'columns.ts',
  'cells.tsx',
  'cells.ts',
  'rows.tsx',
  'rows.ts',
  'safe.ts',
  /* what a notebook's cells left when they ran, drawn, with the colours of a terminal in them */
  'outputs.tsx',
  'ansi.ts',
  /* the cells of a notebook that wait or run, and the kernel they run in */
  'running.ts',
  'run-cells.ts',
  'run-bar.tsx',
  'kernels.ts',
  'blocks.ts',
  'links.ts',
  'operations.ts',
  'scenarios.ts',
  'query.ts',
  'shared.ts',
  'graph.tsx',
  'graph.ts',
  'layout.ts',
  'times.ts',
  /* the months a hype cycle graph is dated in, and the ruler of them under its curve */
  'months.ts',
  'ruler.ts',
  'ruler.tsx',
  'lark.ts',
  /* the run configurations a tool offers the title bar's run widget, and the tests a Tests view finds and runs */
  'runs.ts',
  'tests.ts',
  'geo.ts',
  'map.tsx',
  'map.ts',
  'draw.ts',
  /* the canvas a picture is edited on, and how a picture and what is drawn on it are drawn */
  'stage.ts',
  'drawn.ts',
  /* what was done to a picture since it was read, and its way into the file */
  'sessions.ts',
  /* the page an SVG file is drawn on, apart from the styles of the page around it */
  'paper.ts',
  'bases.ts',
  'feature.ts',
  'filter.ts',
  'queue.ts',
  'layers.ts',
  'reads.ts',
  'project.ts',
  'tasks.ts',
  'markdown.tsx',
  'markdown.ts',
  'language.ts',
  'live.ts',
  'properties.ts',
  'loops.ts',
  'visualize.ts',
  /* what a canvas of C# types can draw, the design patterns among it, and the types it finds in the source */
  'figures.ts',
  'patterns.ts',
  'types.ts',
  /* how the states of a diagram's elements are worked out from each other, where they are never kept */
  'cascade.ts',
  /* what the documents a knowledge table's links name hold, as the table reads them while it shows */
  'linked.ts',
  /* what a rollup of a knowledge table fetches and shows, and what the calculations of a column are called */
  'rollup.ts',
  'calculations.ts',
  /* the settings of a tool's settings panel and what reads them, as the NVG version and symbol set of NVG */
  'tool-settings.ts',
  /* the base layer under a data tool's map, chosen as the GeoJSON data chooses it (NVG) */
  'base.ts',
  /* the rows of a military symbol's code in Properties, and the toolbox's symbols (NVG) */
  'symbol-rows.ts',
  'toolbox.tsx',
  'toolbox.ts',
  /* a page of its own a tool writes as a file, with its template copied from elsewhere */
  'flow-page',
  /* how a tool lays out what it draws on pages, as the music engraving designer's engraver (engrave/) */
  'engrave',
  /* the words of a score's header in its Properties, and the preview that plays it (music engraving designer) */
  'about.ts',
  'play.ts',
  /* the pages of a score saved as files, an SVG of a page and a PDF of a book (music engraving designer) */
  'export.ts',
  /* what of it another tool's page may use (etalii.adp spec 110, FR-027) */
  'public.ts',
  /* the pages of its own it serves, which a page frames (src/core/client/contract/statement.ts, ToolPages) */
  'pages.ts',
  /* the notes of a diagram, drawn as a canvas draws its own, and how large an element is drawn (mind map) */
  'notes.tsx',
  'notes.ts',
  'sizes.ts',
  /* the picture a view plays, frame after frame, and how it is painted (Git history) */
  'stage.ts',
  'draw.ts',
  /* the page of the devices, and what each of its tabs shows with the charts and the dialogs of them (SNMP devices) */
  'page.tsx',
  'page.ts',
  'overview.tsx',
  'overview.ts',
  'browse.tsx',
  'browse.ts',
  'configuration.tsx',
  'configuration.ts',
  'chart.tsx',
  'chart.ts',
  'dialogs.tsx',
];
/* the folders of the tools of the sets */
const foldersOfAll = (): string[] =>
  SETS.flatMap(set =>
    readdirSync(set, { withFileTypes: true })
      .filter(
        entry =>
          entry.isDirectory() && ![...SIDES, 'library-designers'].includes(entry.name) && !entry.name.startsWith('_'),
      )
      /* a folder of tools inside a set's folder (src/tools/external/github/) is no tool */
      .filter(entry => versionOf(`${set}/${entry.name}`))
      .map(entry => entry.name),
  );
/* a tool without a kind of its own: its tool.ts says no kind */
const kindless = (folder: string): boolean =>
  !/^export const kind\b/m.test(readFileSync(`${at(folder)}/tool.ts`, 'utf8'));
/* one that is called by a name of its own (ToolShared.named), as OSM Overpass: settings and agent functions of its
   own, and nothing on a page beside its settings and the ways it adds to what it is added to (Git history) */
const naming = (folder: string): boolean =>
  kindless(folder) && /^export const named\b/m.test(readFileSync(`${at(folder)}/tool.ts`, 'utf8'));
/* one that adds ways to show the kinds of others (ToolClient.adds), with code for the pages */
const adding = (folder: string): boolean =>
  kindless(folder) && !naming(folder) && existsSync(`${at(folder)}/client/client.ts`);
/* one of code several tools share (library-geo, library-graph-query), which offers its public faces alone */
const offering = (folder: string): boolean =>
  kindless(folder) && !naming(folder) && !existsSync(`${at(folder)}/client/client.ts`);
/* the folders of the tools that are kinds of the catalogue */
const foldersOfTools = (): string[] => foldersOfAll().filter(folder => !kindless(folder));
const shown = (): string[] => foldersOfTools().filter(folder => readdirSync(at(folder)).includes('client'));
/* the tools that have a file of a name: of the pages, beside them for the shape of a document, or, for a declaration,
   of the form on disk */
const having = (file: string): string[] =>
  KINDS.map(folderOf)
    .filter(folder =>
      file === 'starter.ts'
        ? existsSync(`${declared(folder)}/${file}`)
        : file === 'document.ts'
          ? readdirSync(at(folder)).includes(file)
          : shown().includes(folder) && readdirSync(client(folder)).includes(file),
    )
    .sort();
/* the modules a tool's own code imports, each by its path without its ending: a long file is written as several, so
   beside the files that are known by their names a folder holds the parts those files are made of (ADP-STRUCTURE-005) */
const importedIn = (folder: string): readonly string[] =>
  readdirSync(at(folder), { recursive: true, encoding: 'utf8' })
    .map(path => path.replaceAll('\\', '/'))
    .filter(path => /\.tsx?$/.test(path) && !path.startsWith('tests/'))
    .flatMap(path =>
      [...readFileSync(`${at(folder)}/${path}`, 'utf8').matchAll(/\bfrom '(\.[^']*)'/g)].map(([, named = '']) =>
        posix.join(posix.dirname(path), named).replace(/\.tsx?$/, ''),
      ),
    );
/* the files of a tool's folder that are neither known by their names nor a part another file of the tool imports */
const strays = (folder: string, inside: string, known: readonly string[]): string[] => {
  const files = readdirSync(`${at(folder)}/${inside}`).filter(file => !known.includes(file));
  const imported = files.length ? importedIn(folder) : [];
  return files.filter(file => {
    const path = `${inside}/${file.replace(/\.tsx?$/, '')}`;
    return !imported.some(one => one === path || one.startsWith(`${path}/`));
  });
};
/* what the folder of a tool can hold, by its capabilities: in disk/ its form on disk and what a new item starts with, and in
   service/ how a collaboration shares it, what the example data asks of it, how it holds items of its own and what it
   offers the agent */
const CAPABILITIES: Record<string, string[]> = {
  /* grammar.ts: the Lark grammar its file is read by, where it has one; templates/: the files its recipes of the New
     Project wizard start with, which wizard.ts takes in as texts (folder-texts:) */
  disk: ['starter.ts', 'disk.ts', 'values.ts', 'html.ts', 'wizard.ts', 'grammar.ts', 'templates'],
  collaborate: ['collaborate.ts', 'nodes.ts', 'objects.ts'],
  /* what the tool says of itself to the service (src/core/platform/service/statement.ts) */
  'service.ts': [],
  /* what of it another tool's service may use (etalii.adp spec 110, FR-027) */
  'public.ts': [],
  inside: ['inside.ts'],
  /* what the agent a person set may read and do with its documents (src/core/platform/service/agent.ts), and what each of its
     functions tells the agent beside its description (AgentFunctionMeta); parts.ts: what its
     functions share, views.ts: those of how it shows, and changes.ts: those that move and change what is there, where
     there are too many for one file */
  agent: ['agent.ts', 'meta.ts', 'parts.ts', 'views.ts', 'changes.ts'],
  /* what its pages ask its service (src/core/platform/service/tool-service.ts, etalii.adp spec 119), with what it reads to
     answer: the sources a viewer of Claude projects reads, their stream of events and the plan usage; and what the answers
     were, kept for the agent (kept.ts, the package management's) and said to it in words (said.ts); and how a network client sends a request and hears the
     answer (exchange.ts), with the call and the reflection of gRPC */
  calls: [
    'calls.ts',
    'source.ts',
    'local.ts',
    'envelopes.ts',
    'compliance.ts',
    'managed.ts',
    'http.ts',
    'sse.ts',
    'usage.ts',
    'kept.ts',
    'said.ts',
    'exchange.ts',
    'call.ts',
    'reflection.ts',
    /* how a device is reached, what it answered, and how an answer is said to the agent (SNMP devices) */
    'devices.ts',
    'reading.ts',
    'words.ts',
    /* the Jupyter servers a notebook runs with, their kernels, the calls of its page about them, and the agent running
       cells with them (Jupyter notebook editor) */
    'servers.ts',
    'kernels.ts',
    'kernel-calls.ts',
    'agent-runs.ts',
    /* a tool that is being made: its files and its code, what is there to read, and how it is made, run and told of
       (Tool builder) */
    'code.ts',
    'files.ts',
    'reading.ts',
    'making.ts',
    'running.ts',
    'telling.ts',
  ],
  /* a protocol a tool speaks itself over what ide-io opens for it: how its messages are written and read, how they are
     signed and encrypted, and a conversation of them (SNMP devices) */
  protocol: ['ber.ts', 'pdu.ts', 'usm.ts', 'session.ts'],
  /* what is wrong in the file of one of its documents (src/core/platform/service/statement.ts, DocumentChecks) */
  checks: ['checks.ts', 'folder.ts'],
  /* the items of its documents that Link lists, joins under one id and keeps alike (src/core/platform/service/items.ts) */
  items: ['items.ts'],
};

test('every kind of the catalogue has a folder with what its tool declares, and no folder is of another', () => {
  const folders = foldersOfTools();
  assert.deepEqual(folders.sort(), KINDS.map(folderOf).sort());
  for (const kind of KINDS) {
    const folder = folderOf(kind);
    /* the folder of a tool holds its kind and the schema of its settings, its form on disk and the shape of its
       document, what each side reads of it, and the tests of the tool alone, which go with it when it is taken away;
       where its file is in a format of its own that both sides read, the reader and writer of that format and the
       schemas it is checked against (format/, as data-gis-nvg's), and the model both sides read it into (model/, as the
       music engraving designer's; or the reader of the source it shows, as that of a project structure); and what it
       does on a thread beside the service, where that takes long (worker/, as the Tool builder compiles and tests) */
    assert.deepEqual(
      readdirSync(at(folder)).filter(
        one =>
          ![
            'disk',
            'format',
            'model',
            'worker',
            'tool.ts',
            SETTINGS,
            'public.ts',
            'document.ts',
            'tests',
            ...SIDES,
            ...PACKAGE,
          ].includes(one),
      ),
      [],
      `${folder} holds what is of neither side and of both`,
    );
    const service = readdirSync(at(folder)).includes('service')
      ? readdirSync(`${at(folder)}/service`).map(one => `service/${one}`)
      : [];
    const disk = readdirSync(at(folder)).includes('disk') ? ['disk'] : [];
    for (const capability of [...disk, ...service]) {
      const name = capability.replace(/^service\//, '');
      assert.ok(
        name in CAPABILITIES && (name === 'disk') === (capability === 'disk'),
        `${folder} has a folder ${capability}, which is no capability`,
      );
      if (name === 'service.ts' || name === 'public.ts') {
        continue;
      }
      assert.deepEqual(
        strays(folder, capability, present(CAPABILITIES[name], 'CAPABILITIES[name]')),
        [],
        `${folder}/${capability} holds a file no tool has there`,
      );
    }
    const files = readdirSync(at(folder));
    for (const needed of ['tool.ts', SETTINGS]) {
      assert.ok(files.includes(needed), `${folder} has no ${needed}`);
    }
    assert.ok(existsSync(`${at(folder)}/tool.ts`), `${folder} has no tool.ts`);
  }
  /* beside the folders nothing: the schema every tool's settings schema is made of is beside the sets */
  const filesIn = (path: string): string[] =>
    readdirSync(path, { withFileTypes: true })
      .filter(entry => entry.isFile())
      .map(entry => entry.name)
      .sort();
  assert.deepEqual(filesIn(BACK), []);
  assert.ok(filesIn('src/tools').includes(COMMON), `src/tools has no ${COMMON}`);
  /* and nothing that gathers them: the bundles make that of the folders as they are made (scripts/tools.mjs) */
  for (const side of ['_client', '_service']) {
    assert.ok(!existsSync(`${BACK}/${side}`), `${BACK}/${side}`);
  }
});

test('a tool the pages show has a folder of the pages with its view, and no folder is of another', () => {
  for (const folder of shown()) {
    const kind = KINDS.find(one => folderOf(one) === folder);
    assert.ok(kind, `${folder} is of no kind of the catalogue`);
    const files = readdirSync(client(folder));
    assert.deepEqual(strays(folder, 'client', OWN), [], `${folder} holds a file no folder of a tool has`);
    assert.ok(!files.includes('opened.tsx') || files.includes('opened.ts'), `${folder}: a template of nothing opened`);
  }
  /* what opens in a tool has the view of that tool, and nothing else has one */
  for (const kind of KINDS) {
    const folder = folderOf(kind);
    const viewed = shown().includes(folder) && readdirSync(client(folder)).includes('view.ts');
    assert.equal(viewed, !!kind.tool, `${folder}: its view, and the tool the catalogue names`);
  }
});

test('a tool without a kind adds ways to show the kinds of the tools it is made of, and holds nothing else', async () => {
  const folders = foldersOfAll().filter(adding);
  for (const folder of folders) {
    assert.deepEqual(
      readdirSync(at(folder)).filter(one => !['tool.ts', 'tests', 'client', ...PACKAGE].includes(one)),
      [],
      `${folder} has no kind, so it has nothing on disk and nothing of the service`,
    );
    assert.deepEqual(strays(folder, 'client', OWN), [], `${folder} holds a file no folder of a tool has`);
    const { tool } = (await import(`../../src/tools/${inTools(folder)}/client/client.ts`)) as { tool: ToolClient };
    const { tool: shared } = (await import(`../../src/tools/${inTools(folder)}/tool.ts`)) as { tool: ToolShared };
    assert.ok(tool.adds?.length, `${folder} has no kind and adds no way to show one`);
    for (const added of tool.adds ?? []) {
      if (added.kind === REPOSITORY) {
        continue;
      }
      const of = byName.get(added.kind);
      assert.ok(of, `${folder} adds a way to ${added.kind}, which is no kind of the catalogue`);
      assert.ok(
        shared.needs?.some(need => need.tool === folderOf(of) && !need.optional),
        `${folder} adds a way to ${added.kind} and is not made of it`,
      );
    }
  }
});

test('a tool a person adds to items says to the service what its pages say', async () => {
  for (const folder of foldersOfAll()) {
    const { tool: shared } = (await import(`../../src/tools/${inTools(folder)}/tool.ts`)) as { tool: ToolShared };
    const { tool } = existsSync(`${client(folder)}/client.ts`)
      ? ((await import(`../../src/tools/${inTools(folder)}/client/client.ts`)) as { tool: ToolClient })
      : { tool: undefined };
    const ways = (tool?.adds ?? []).filter(way => way.added);
    assert.deepEqual(
      [...(shared.addedTo?.kinds ?? [])].sort(),
      ways
        .map(({ kind }) => (kind === REPOSITORY ? kind : (byName.get(kind)?.type ?? kind).replace(/@.*$/, '')))
        .sort(),
      `${folder}: addedTo of its tool.ts and adds of its client/client.ts`,
    );
    for (const { added } of ways) {
      assert.equal(added, shared.addedTo?.label, folder);
    }
  }
});

test('a tool has one id: its kind is called by the name of its folder', () => {
  for (const folder of foldersOfAll().filter(one => !naming(one))) {
    const said = readFileSync(`${at(folder)}/tool.ts`, 'utf8');
    const [, name] = /export const kind = \{\s*name: '([^']+)'/.exec(said) ?? [];
    assert.ok(name === undefined || name === folder, `${folder} calls its kind ${name}`);
  }
});

test('a tool without a kind that is called by a name of its own has settings, agent functions, or ways it adds, and no document', async () => {
  const folders = foldersOfAll().filter(naming);
  assert.ok(folders.includes('data-gis-osm-overpass'), String(folders));
  for (const folder of folders) {
    const files = readdirSync(at(folder));
    /* a library may have settings of its own, which every tool made of it runs with; no other tool offers code this way */
    const library = folder.startsWith('library-');
    for (const one of ['disk', 'settings-schema.json', 'document.ts', ...(library ? [] : ['public.ts'])]) {
      assert.ok(!files.includes(one), `${folder} has no kind, so it has no ${one}`);
    }
    const { tool: shared } = (await import(`../../src/tools/${inTools(folder)}/tool.ts`)) as { tool: ToolShared };
    assert.equal(shared.named?.name, folder, `${folder} is called by another name than its folder's`);
    assert.match(shared.named.says ?? 'none', /^[a-z0-9]+$/, `${folder}: its functions begin with letters and digits`);
    const { tool } = files.includes('client')
      ? ((await import(`../../src/tools/${inTools(folder)}/client/client.ts`)) as { tool: ToolClient })
      : { tool: undefined };
    if (tool) {
      /* it may add ways to show the items a person adds it to, which its calls are then answered for; a tool that serves
         files by their endings says how they look in the text editor */
      assert.deepEqual(
        Object.keys(tool).sort(),
        [
          ...(tool.adds ? ['adds'] : []),
          ...(tool.look ? ['look'] : []),
          ...(tool.settings ? ['named', 'settings'] : []),
        ],
        `${folder} shows nothing but its settings, the look of its files and what it adds`,
      );
      for (const added of tool.adds ?? []) {
        /* or to every item of a kind, whose items its calls are answered for (ToolNamed.answers) */
        const answered = shared.named.answers?.includes((byName.get(added.kind)?.type ?? '').replace(/@.*$/, ''));
        assert.ok(added.added ?? answered, `${folder} is called by a name of its own, so a person adds its ways`);
        if (added.kind === REPOSITORY) {
          continue;
        }
        const of = byName.get(added.kind);
        assert.ok(of, `${folder} adds a way to ${added.kind}, which is no kind of the catalogue`);
        assert.ok(
          shared.needs?.some(need => need.tool === folderOf(of) && !need.optional),
          `${folder} adds a way to ${added.kind} and is not made of it`,
        );
      }
      /* a library or a tool of settings alone keeps the files its work needs; one that shows something keeps to those */
      assert.deepEqual(
        tool.adds ? strays(folder, 'client', OWN) : [],
        [],
        `${folder} holds a file no folder of a tool has`,
      );
      if (tool.named) {
        assert.equal(tool.named, shared.named, `${folder} is called the same on both sides`);
      }
    }
    const functions = userTools().functions?.find(one => one.tool === folder);
    assert.ok(
      Boolean(tool?.settings?.length || tool?.adds?.length || functions?.functions.length),
      `${folder} has no settings, adds no way and has no functions`,
    );
  }
});

test('a tool of code several tools share offers its public faces, and holds nothing of a tool of the catalogue', () => {
  const folders = foldersOfAll().filter(offering);
  assert.ok(folders.length, 'no tool of shared code');
  const needed = new Set(
    foldersOfAll().flatMap(one => needsIn(readFileSync(`${at(one)}/tool.ts`, 'utf8')).map(need => need.tool)),
  );
  for (const folder of folders) {
    const files = readdirSync(at(folder));
    assert.ok(files.includes('public.ts'), `${folder} offers no public face`);
    assert.ok(needed.has(folder), `${folder} is code no tool needs`);
    for (const one of ['service', 'settings-schema.json']) {
      assert.ok(!files.includes(one), `${folder} has no kind, so it has no ${one}`);
    }
    /* it keeps no document of its own; what the disk/ folders of several tools whose documents are alike share, it
       offers them as another face, with the shape of those documents */
    if (files.includes('disk')) {
      assert.deepEqual(readdirSync(`${at(folder)}/disk`), ['public.ts'], `${folder}/disk`);
    } else {
      assert.ok(!files.includes('document.ts'), `${folder} has no kind, so it has no document.ts`);
    }
    if (files.includes('client')) {
      assert.deepEqual(
        readdirSync(client(folder)).filter(file => file === 'client.ts' || file === 'tool.ts'),
        [],
        `${folder} has code for the pages of its own`,
      );
    }
  }
});

/* every source of the pages and the storage that is not of the tools, by its path */
function sourcesOutside(folder = 'src'): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) {
      return path === 'src/tools' || entry.name === 'gen' ? [] : sourcesOutside(path);
    }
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
  for (const [, property = '', value = ''] of plain.matchAll(/(?:^|[;{])\s*([\w-]+)\s*:\s*([^;{}]+)/g)) {
    const said = `${property}: ${value.trim()}`;
    if (/#[0-9a-f]{3,8}\b/i.test(value) || /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i.test(value)) {
      found.push(said);
    } else if (
      new RegExp(`(?:^|[\\s,(])(?:${NAMED_COLOURS})(?:$|[\\s,)])`, 'i').test(value.replace(/var\([^)]*\)/g, ''))
    ) {
      found.push(said);
    } else if (property === 'font-family' || (property === 'font' && value.trim() !== 'inherit')) {
      found.push(said);
    }
  }
  return found;
};
test('the styles of the knowledge table name no colour value and no font: they use the ones the concept has', () => {
  assert.deepEqual(coloursAndFontsIn(readFileSync(`${client('knowledge-designer')}/view.css`, 'utf8')), []);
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

test('what a folder says of its tool is what is gathered: its kind, its starter and its language', async () => {
  /* a kind is what its folder says, under the name of the folder */
  assert.deepEqual(
    SAID.map(said => said.name),
    KINDS.map(folderOf),
  );
  /* kinds that open in the same tool call it the same, and a kind that opens in none calls it nothing */
  for (const said of SAID) {
    assert.equal(!!said.word, !!said.tool, `${said.name}: a tool and what it is called`);
    if (said.tool) {
      assert.equal(said.word, WORDS[said.tool], `${said.name} calls ${said.tool} another word`);
    }
  }
  /* a kind that is a folder with files in it starts with those (newFolder), and has no document to start with */
  const startsFolder = FROM_FOLDERS.flatMap(({ side }) =>
    side.tool?.newFolder ? [present(side.tool.kind, 'side.tool.kind').name] : [],
  );
  assert.deepEqual([...Object.keys(STARTERS), ...startsFolder].sort(), having('starter.ts'));
  /* the languages come the first time a file is highlighted */
  await languagesReady();
  assert.equal(LANGUAGES.length, having('language.ts').length);
  for (const [name, starter] of Object.entries(STARTERS)) {
    assert.equal(
      typeof JSON.stringify(starter.newExampleFile('One')),
      'string',
      `${name} starts with nothing that can be kept`,
    );
    assert.equal(
      typeof JSON.stringify(starter.newEmptyFile('One')),
      'string',
      `${name} starts empty with nothing that can be kept`,
    );
  }
  /* every starter.ts has both: the example a person starts with and the empty one the agent starts with */
  for (const one of FROM_FOLDERS.filter(each => each.side.tool?.kind)) {
    const said = present(one.side.tool, 'one.side.tool');
    if (!said.newExampleFile && !said.newEmptyFile) {
      continue;
    }
    assert.ok(
      said.newExampleFile && said.newEmptyFile,
      `${present(said.kind, 'said.kind').name}: newEmptyFile and newExampleFile`,
    );
  }
});

test('a settings schema is of the kind the catalogue names, and the common parts name what the catalogue has', () => {
  for (const kind of KINDS) {
    const schema = present(settings.get(toolOf(kind)), 'settings.get(toolOf(kind))');
    assert.equal(schema.$id, `${BASE}${folderOf(kind)}/${SETTINGS}`);
    assert.equal(schema.title, kind.label);
    assert.equal(schema.properties.kind.const, kind.type);
    /* a kind that is kept as one file names that file by the ending the catalogue gives it */
    const ending = schema.properties.file?.pattern;
    if (kind.storedSuffix) {
      /* an ending names any file that ends so; a whole name (package.json) names that file alone */
      const named = (/^[.@]/.test(kind.storedSuffix) ? 'a' : '') + kind.storedSuffix;
      assert.ok(new RegExp(ending ?? '').test(named), `${kind.name}: ${ending}`);
    }
    /* only what is kept as a folder has a .user.adp beside it */
    const folder =
      !kind.storedInside &&
      !kind.storedSuffix &&
      kind.name !== 'structure-file' &&
      !(kind.tool && !kind.storedFiles?.length);
    /* $defs/entry is the keys an entry of its file carries (etalii.adp spec 117), which is no setting of a person */
    const personal = Object.keys(schema.$defs ?? {}).some(name => name !== 'entry');
    assert.equal(personal, folder, `${kind.name}: the settings of a person`);
  }
  const parts = present(common.$defs, 'common.$defs');
  /* which tools there are is what the build has: no committed schema lists them */
  for (const tool of TOOLS) {
    assert.match(tool, new RegExp(present(present(parts.tool, 'parts.tool').pattern, 'its pattern')));
  }
  assert.ok(!('enum' in present(parts.tool, 'parts.tool')));
  assert.deepEqual(present(parts.noteColour, 'parts.noteColour').enum, OPTIONS['note-colours']);
  for (const kind of KINDS) {
    assert.match(
      present(kind.type, 'kind.type'),
      new RegExp(present(present(parts.kind, 'parts.kind').pattern, 'its pattern')),
    );
  }
});

/* the .adp file of every folder under one that has one, with the .user.adp beside it */
interface Kept {
  name: string;
  tool: string;
  shared: unknown;
  own: unknown;
}
function keptUnder(folder: string, into: Kept[] = []): Kept[] {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name !== '.git') {
      keptUnder(join(folder, entry.name), into);
    }
    if (entry.name !== '.adp') {
      continue;
    }
    const shared = parse(readFileSync(join(folder, '.adp'), 'utf8')) as unknown;
    const own = join(folder, '.user.adp');
    into.push({
      name: folder,
      tool: toolSaid(shared, ''),
      shared,
      /* a .user.adp with nothing set holds nothing, and so does one that is not there */
      own: (existsSync(own) ? (parse(readFileSync(own, 'utf8')) as unknown) : undefined) ?? {},
    });
  }
  return into;
}

/* the files the example keeps for what it keeps as a folder */
const exampleFiles = (): Kept[] => [
  ...keptUnder('examples/atlas-platform'),
  ...APPLICATIONS.flatMap(folder => keptUnder('examples/' + folder)),
];

test('every .adp and .user.adp file of the example is what the schema of its tool allows', () => {
  const together = new Ajv2020({ allErrors: true, strictTypes: true }).compile(JSON.parse(allSchemas()));
  const files = exampleFiles();
  assert.ok(files.length > 40, 'the example keeps fewer folders than it did');
  const tools = new Set(files.map(file => file.tool));
  for (const needed of [
    'structure-solution',
    'structure-area',
    'structure-group',
    'structure-link',
    'data-pipeline',
    'data-ontology',
    'ai-model',
    'web-page',
    'code-net-project',
  ]) {
    assert.ok(tools.has(toolNamed(needed)), `the example has no ${needed}`);
  }
  let notes = 0;
  let linked = 0;
  for (const file of files) {
    const check = settingsOf(file.tool);
    assert.ok(check(file.shared), `${file.name}, .adp: ${said(check)}`);
    assert.ok(together(file.shared), `${file.name}, .adp by the file with all schemas: ${said(together)}`);
    const own = userSettingsOf(file.tool);
    assert.ok(own(file.own), `${file.name}, .user.adp: ${said(own)}`);
    notes += notesOf(file.shared as SettingsFile).length;
    linked += (file.shared as SettingsFile).link ? 1 : 0;
  }
  assert.ok(notes > 0, 'no file of the example has a note');
  assert.ok(linked > 0, 'no file of the example is of a linked repository');
});

test('a project that starts empty, and one the wizard made of every recipe, write files their tools allow', async () => {
  const server = await exampleServer();
  try {
    const { storage } = await server.storage('wizard');
    const check = (path: string, of: string): Set<string> => {
      const tools = new Set<string>();
      for (const file of keptUnder(path)) {
        tools.add(file.tool);
        const shared = settingsOf(file.tool);
        assert.ok(shared(file.shared), `${file.name} of ${of}, .adp: ${said(shared)}`);
        const own = userSettingsOf(file.tool);
        assert.ok(own(file.own), `${file.name} of ${of}, .user.adp: ${said(own)}`);
      }
      return tools;
    };
    const bare = await storage.projects.create({ name: 'Bare', sizeId: 'service', optionIds: [], recipeIds: [] });
    assert.deepEqual([...check(bare.path, 'the empty project')], [toolNamed('structure-solution')]);

    const made = new Set<string>();
    for (const size of storage.catalogue.sizes) {
      const optionIds = storage.catalogue.questionsFor(size.id).flatMap(question => question.options.map(o => o.id));
      const recipeIds = storage.catalogue.recipesFor(size.id, optionIds).map(recipe => recipe.id);
      const project = await storage.projects.create({ name: `Of ${size.id}`, sizeId: size.id, optionIds, recipeIds });
      for (const tool of check(project.path, `a ${size.label}`)) {
        made.add(tool);
      }
    }
    /* the wizard makes what the example has none of */
    for (const needed of ['application-web', 'application-mobile', 'application-service', 'application-project']) {
      assert.ok(made.has(toolNamed(needed)), `no project of the wizard has a ${needed}`);
    }
    /* and so does a copy of each example */
    assert.equal(storage.catalogue.examples.length, 18);
    for (const one of storage.catalogue.examples) {
      const answers = { name: `Copy of ${one.id}`, sizeId: '', optionIds: [], recipeIds: [], exampleId: one.id };
      const project = await storage.projects.create(answers);
      assert.ok(check(project.path, `a copy of ${one.name}`).has(toolNamed('structure-area')));
    }
  } finally {
    await server.close();
  }
});

test('a file that is not what its tool allows is refused, by its own schema and by the file with all schemas', () => {
  const together = new Ajv2020({ allErrors: true, strictTypes: true }).compile(JSON.parse(allSchemas()));
  const files = exampleFiles();
  const first = (name: string, having: (file: SettingsFile) => boolean = () => true): SettingsFile => {
    const found = files.find(file => file.tool === toolNamed(name) && having(file.shared as SettingsFile));
    assert.ok(found, `the example has no ${name} to change`);
    return structuredClone(found.shared) as SettingsFile;
  };
  const id = '0'.repeat(25);
  const DOC = 'adp/document-markdown@0.0.1';
  const wrong: Array<
    [what: string, of: string, change: (file: SettingsFile) => void, having?: (file: SettingsFile) => boolean]
  > = [
    ['no id', 'structure-group', file => delete file.id],
    ['an id that is too short', 'structure-group', file => (file.id = file.id?.slice(1))],
    ['an id with a capital', 'structure-group', file => (file.id = 'A' + (file.id ?? '').slice(1))],
    ['no name', 'structure-area', file => delete file.name],
    ['a name with a slash', 'structure-area', file => (file.name = 'Data/Platform')],
    ['no kind', 'structure-area', file => delete file.kind],
    ['a kind without a version', 'structure-area', file => (file.kind = 'adp/structure-area')],
    [
      'the kind of a tool that holds no elements',
      'structure-group',
      file => (file.kind = 'adp/data-pipeline@0.0.1'),
      file => Array.isArray(file.children) && file.children.length > 0,
    ],
    ['a kind nobody knows', 'structure-area', file => (file.kind = 'adp/structure-shelf@0.0.1')],
    ['a property nobody knows', 'structure-group', file => (file.shape = 'round')],
    ['a colour no icon is drawn in', 'structure-group', file => (file.colour = 'pink')],
    ['a view nobody knows', 'structure-group', file => (file.view = 'tiles')],
    ['a place as text', 'structure-group', file => onCanvas(file).push({ place: id, x: '10', y: 20 })],
    ['a place without y', 'structure-group', file => onCanvas(file).push({ place: id, x: 10 })],
    [
      'a place by something that is no id',
      'structure-group',
      file => onCanvas(file).push({ place: 'first', x: 10, y: 20 }),
    ],
    ['a place with a size', 'structure-group', file => onCanvas(file).push({ place: id, x: 10, y: 20, width: 5 })],
    ['something on the canvas that is none of the three', 'structure-group', file => onCanvas(file).push({ id })],
    ['a canvas that is no list', 'structure-group', file => (file.canvas = { layout: {} })],
    ['a child without an id', 'structure-group', file => entered(file).push({ folder: 'orders' })],
    ['a child by its id alone', 'structure-group', file => entered(file).push({ id })],
    [
      'an entry that is a folder and a file',
      'structure-group',
      file => entered(file).push({ id, folder: 'a', file: 'a.md', name: 'A', kind: DOC }),
    ],
    ['a file entry without a name', 'structure-group', file => entered(file).push({ id, file: 'a.md', kind: DOC })],
    ['a file entry without a kind', 'structure-group', file => entered(file).push({ id, file: 'a.md', name: 'A' })],
    ['a folder entry with a name', 'structure-group', file => entered(file).push({ id, folder: 'a', name: 'A' })],
    ['an entry with a path', 'structure-group', file => entered(file).push({ id, folder: 'a/b' })],
    ['a link with a root that starts at the disk', 'structure-link', file => (linkOf(file).root = '/components/a')],
    [
      'a group of a repository with a root that starts at the disk',
      'structure-group',
      file => (file.link = { repository: 'https://example.org/a.git', ref: 'main', root: '/components/a' }),
    ],
    [
      'a note in a colour nobody knows',
      'structure-area',
      file => (nth(notesOf(file), 0).colour = 'pink'),
      file => notesOf(file).length > 0,
    ],
    [
      'a note that is too narrow',
      'structure-area',
      file => (nth(notesOf(file), 0).box.width = 100),
      file => notesOf(file).length > 0,
    ],
    [
      'a note without a moment',
      'structure-area',
      file => delete nth(notesOf(file), 0).at,
      file => notesOf(file).length > 0,
    ],
    [
      'a note without an id',
      'structure-area',
      file => delete nth(notesOf(file), 0).note,
      file => notesOf(file).length > 0,
    ],
    ['an arrow to nothing', 'structure-group', file => onCanvas(file).push({ from: id })],
    [
      'a link in an area',
      'structure-area',
      file => (file.link = { repository: 'https://example.org/a.git', ref: 'main' }),
    ],
    [
      'a link into another repository without a ref',
      'structure-link',
      file => (file.link = { repository: 'https://example.org/a.git' }),
    ],
    ['a link without where it leads', 'structure-link', file => delete file.link],
    ['a link with elements', 'structure-link', file => (file.children = [{ id, folder: 'a' }])],
    [
      'a group of a repository without a ref',
      'structure-group',
      file => (file.link = { repository: 'https://example.org/a.git' }),
    ],
    ['something that is no tool among what is taken', 'structure-group', file => (file.accepts = ['Data shelf'])],
    [
      'a tool with its version among what is taken',
      'structure-group',
      file => (file.accepts = ['adp/data-pipeline@0.0.1']),
    ],
    ['elements in a pipeline', 'data-pipeline', file => (file.children = [{ id, folder: 'a' }])],
    ['places in a pipeline', 'data-pipeline', file => (file.canvas = [{ place: id, x: 0, y: 0 }])],
    ['an arrow in a pipeline', 'data-pipeline', file => (file.canvas = [{ from: id, to: id }])],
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
  const kept: Array<
    [of: string, right: SettingsFile, wrongs: Array<[what: string, change: (file: SettingsFile) => void]>]
  > = [
    [
      'data-source',
      { id, name: 'Orders', kind: 'adp/data-source@0.0.1', icon: 'database', file: 'orders.source.yaml' },
      [
        ['a file with another ending', file => (file.file = 'orders.yaml')],
        ['a file in a folder', file => (file.file = 'data/orders.source.yaml')],
        ['elements', file => (file.children = [])],
        ['a view', file => (file.view = 'logical')],
      ],
    ],
    [
      'data-entity',
      { id, name: 'Customer', kind: 'adp/data-entity@0.0.1' },
      [
        ['a file', file => (file.file = 'customer.yaml')],
        ['no id', file => delete file.id],
      ],
    ],
    [
      'structure-link',
      {
        id,
        name: 'Design system',
        kind: 'adp/structure-link@0.0.1',
        icon: 'palette',
        link: { repository: '.', root: 'examples/components/design-system' },
      },
      [
        ['no link', file => delete file.link],
        [
          'another repository without a branch or a tag',
          file => (linkOf(file).repository = 'https://example.org/a.git'),
        ],
        ['no repository', file => delete linkOf(file).repository],
        ['a root with a backslash', file => (linkOf(file).root = 'examples\\components')],
        ['something nobody knows in its link', file => (linkOf(file).depth = 1)],
        ['elements', file => (file.children = [])],
        ['a canvas', file => (file.canvas = [])],
        ['what it takes', file => (file.accepts = ['adp/structure-group'])],
      ],
    ],
    [
      'structure-file',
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
  const own = userSettingsOf(toolNamed('structure-group'));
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
    id: nth(ids, 0),
    name: 'Data',
    kind: 'adp/structure-group@0.0.1',
    icon: 'database',
    colour: 'teal',
    view: 'files',
    showAllFiles: true,
    accepts: ['adp/data-query-sql', 'adp/structure-link'],
    children: [
      { id: nth(ids, 1), folder: 'meter-readings' },
      {
        id: nth(ids, 2),
        file: 'outage-report.sql',
        name: 'Outage report',
        kind: 'adp/data-query-sql@0.0.1',
        icon: 'chart',
        colour: 'red',
      },
    ],
    canvas: [
      { place: nth(ids, 1), x: 10, y: 20.5 },
      { from: nth(ids, 1), to: nth(ids, 2) },
      {
        note: nth(ids, 0),
        by: 'A person',
        at: '2026-12-01T20:00:00Z',
        colour: 'yellow',
        box: { x: 0, y: 0, width: 240, height: 120 },
        text: '# A note',
      },
    ],
  };
  const check = settingsOf(toolNamed('structure-group'));
  assert.ok(check(plain(group)), said(check));
  const link = settingsOf(toolNamed('structure-link'));
  const own: Settings = {
    ...base,
    id: nth(ids, 0),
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

test("what is placed in what is the system's rules among the system tools, and otherwise what a level accepts", () => {
  const [solution, area, group, file, link] = leading(
    ['structure-solution', 'structure-area', 'structure-group', 'structure-file', 'structure-link'].map(toolNamed),
    5,
  );
  const holdsFiles = SAID.filter(kind => kind.holdsFiles).map(kind => `adp/${kind.name}`);
  const holdsGroups = SAID.filter(kind => kind.holdsGroups).map(kind => `adp/${kind.name}`);
  assert.equal(holdsFiles.length, 20);
  assert.equal(holdsGroups.length, 11);
  for (const parent of TOOLS) {
    assert.equal(placedIn(parent, solution), false, `a solution in ${parent}`);
    assert.equal(placedIn(parent, area), parent === solution, `an area in ${parent}`);
    const structural = [solution, area, group].includes(parent);
    assert.equal(
      placedIn(parent, file),
      structural || parent === file || holdsFiles.includes(parent),
      `a file in ${parent}`,
    );
    for (const one of [group, link]) {
      assert.equal(placedIn(parent, one, []), structural || holdsGroups.includes(parent), `${one} in ${parent}`);
    }
  }
  /* what is no system tool goes where the level accepts it, whatever its kind */
  const page = toolNamed('web-page');
  assert.ok(placedIn(group + '@0.0.1', page, [page + '@0.0.1']));
  assert.ok(!placedIn(group, page, [toolNamed('web-theme')]));
  assert.ok(placedIn(toolNamed('application-web'), page, [page]));
  /* and where nothing is said of what a level accepts, the system's rules alone hold */
  assert.ok(placedIn('other/thing', page) && placedIn(file, 'other/thing'));
});

test("the system's rules allow what the catalogue, the example and the recipes of the wizard put in one another", async () => {
  const pairs = new Map<string, string>();
  const pair = (parent: string, child: string, from: string): void => {
    pairs.set(toolNamed(parent) + ' > ' + toolNamed(child), from);
  };
  /* what a kind takes, and what an element says it takes */
  for (const kind of KINDS) {
    for (const taken of kind.takes ?? []) {
      pair(present(kind.name, 'kind.name'), taken, 'the catalogue');
    }
  }
  const server = await exampleServer();
  try {
    const { storage } = await server.storage();
    const project = await opened(storage, storage.projects.lastOpenedId);
    const under = (parent: Item): void => {
      for (const item of parent.children ?? []) {
        pair(parent.kind, item.kind, `${item.name} of the example`);
        for (const taken of item.accepts ?? []) {
          pair(item.kind, taken, `what ${item.name} of the example takes`);
        }
        under(item);
      }
    };
    under(project.solution.root);
  } finally {
    await server.close();
  }
  interface Element {
    name?: string;
    kind?: string;
    accepts?: string[];
    children?: Element[];
  }
  const walk = (parent: string, elements: Element[], from: string): void => {
    for (const element of elements) {
      pair(parent, present(element.kind, 'element.kind'), from);
      for (const taken of element.accepts ?? []) {
        pair(present(element.kind, 'element.kind'), taken, from);
      }
      walk(present(element.kind, 'element.kind'), element.children ?? [], from);
    }
  };
  for (const recipe of RECIPES) {
    walk('structure-area', recipe.elements ?? [], `the recipe ${recipe.id}`);
  }
  for (const area of AREAS) {
    for (const taken of area.accepts ?? []) {
      pair('structure-area', taken, `the area ${area.name}`);
    }
  }
  pair('structure-solution', 'structure-area', 'a new project');
  assert.ok(pairs.size > 80, 'fewer pairs were found than there are');
  for (const [key, from] of pairs) {
    const [parent, child] = leading(key.split(' > '), 2);
    assert.ok(placedIn(parent, child), `${key} is against the system's rules, and ${from} has it`);
  }
});

test('what the settings of a level may say it accepts is any tool, by its type', () => {
  for (const kind of KINDS) {
    const tool = toolOf(kind);
    const schema = present(settings.get(tool), 'settings.get(tool)');
    if (!schema.properties.accepts) {
      continue;
    }
    assert.deepEqual(
      schema.properties.accepts.items,
      { $ref: '../tools-settings-common-schema.json#/$defs/tool' },
      tool,
    );
    const check = settingsOf(tool);
    const file = {
      id: '0'.repeat(25),
      name: 'One',
      kind: kind.type,
      accepts: [...TOOLS, 'other/tool-of-another-build'],
    };
    assert.ok(check(file), `${tool}: ${said(check)}`);
    assert.ok(!check({ ...file, accepts: ['Not a tool'] }), `${tool} may say it accepts what is no tool`);
  }
});

test('a tool says it is a system tool where src/core/loader/system.ts names it, and no two tools of a set share a name or a place', () => {
  /* the kinds the tools of a set say they are; these sets have no tool without a kind */
  const kindsOf = (tools: readonly ToolShared[]): readonly ToolKind[] =>
    tools.flatMap(tool => (tool.kind ? [tool.kind] : []));
  for (const tools of [ADP_TOOLS, ADMIN_TOOLS]) {
    const said: readonly ToolShared[] = tools;
    /* a tool without a kind is made of the tools whose kinds it adds a way to show to, or is code several tools share,
       which says what it depends on too (test 'a tool of code several tools share') */
    for (const tool of said) {
      assert.ok(tool.kind ?? tool.needs, 'a tool of a set has no kind and says no needs');
    }
    for (const key of ['name', 'at'] as const) {
      const values: readonly unknown[] =
        key === 'at' ? said.flatMap(tool => (tool.kind ? [tool.at] : [])) : kindsOf(said).map(kind => kind.name);
      assert.equal(new Set(values).size, values.length, `two tools have the same ${key}`);
    }
    for (const kind of kindsOf(said)) {
      assert.equal(
        !!kind.system,
        SYSTEM_TYPES.has(`adp/${kind.name}`),
        `${kind.name}: system: true and src/core/loader/system.ts`,
      );
    }
  }
  const all = kindsOf([...ADP_TOOLS, ...ADMIN_TOOLS]);
  for (const type of SYSTEM_TYPES) {
    assert.ok(
      all.some(kind => `adp/${kind.name}` === type),
      `${type} is a system tool and has no folder`,
    );
  }
});
