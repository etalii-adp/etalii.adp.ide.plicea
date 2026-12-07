/* The example data: the examples under examples/, and the YAML files of what the showcase draws around a project.
   Every name a YAML file uses finds one item of the example, and the project that opens has every item's document
   readable. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { example, exampleFiles } from './example-seed';
import { data } from '../../src/service/backends/_example/gen/data';
import { KINDS } from '../../src/service/backends/common/catalogue/kinds';
import { makeWorld } from '../../src/service/backends/common/server';
import { startFile } from '../../src/service/backends/common/server/files';
import { kindOf } from '../../src/service/backends/common/server/project';
import { empty } from '../../src/service/backends/empty/seed';

/* what the web page's example/tools-example.yaml says, where the tool is there: the items and kinds it names */
interface PagesSaid {
  library: { item: string; kind: string; own: { item: string; kind: string } };
  sections: Record<string, { component?: string }>;
}
const pages = data.tools['adp/web-page'] as PagesSaid | undefined;

/* how often each name is an item's in the project that opens: the hierarchy, without the entity types of the models
   in it */
const named = new Map<string, number>();
{
  const world = makeWorld(example);
  for (const item of world.project(example.lastOpenedId).items.values())
    if (item.kind !== 'entity') named.set(item.name, (named.get(item.name) ?? 0) + 1);
}

test('every item a file names is one item of the hierarchy', () => {
  const { git, status, workbench, agent, workspace, forms } = data;
  const uses: [where: string, name: string][] = [
    ...git.commits.flatMap(c => c.touched.map((t): [string, string] => ['git.yaml commits', t.item])),
    ...git.changes.map((c): [string, string] => ['git.yaml changes', c.item]),
    ...git.items.map((x): [string, string] => ['git.yaml items', x.item]),
    ...status.problems.map((p): [string, string] => ['status.yaml problems', p.item]),
    ['status.yaml defaultRun', status.defaultRun],
    ['workbench.yaml selected', workbench.selected],
    ['workbench.yaml document', workbench.document],
    ...[...workbench.tabs, ...workbench.expanded].map((name): [string, string] => ['workbench.yaml', name]),
    ...agent.conversations.flatMap(c =>
      c.messages.flatMap(m => (m.items ?? []).map((name): [string, string] => ['agent.yaml', name])),
    ),
    ['workspace.yaml suggestedLink', workspace.suggestedLink.under],
    ...Object.keys(workspace.examples.ignored).map((name): [string, string] => ['workspace.yaml ignored', name]),
    ...[...Object.values(forms.kinds), forms.otherwise].flatMap(sections =>
      sections!.flatMap(s =>
        s.fields.filter(f => f[1] === 'ref').map((f): [string, string] => ['forms.yaml', f[2] as string]),
      ),
    ),
    ...(pages
      ? [
          ['web page library', pages.library.item] as [string, string],
          ['web page library own', pages.library.own.item] as [string, string],
          ...Object.values(pages.sections).flatMap(s =>
            s.component ? [['web page sections', s.component] as [string, string]] : [],
          ),
        ]
      : []),
  ];
  assert.ok(uses.length > 100, 'the files name fewer items than they did');
  for (const [where, name] of uses)
    assert.equal(named.get(name), 1, `${where}: "${name}" is the name of ${named.get(name) ?? 'no'} items`);
});

test('what the files say of a kind is said of a kind that is there, and of a folder of the examples that is there', () => {
  const { flows, checks, code, forms, workspace, knowledge } = data;
  const examples = exampleFiles.files;
  const world = makeWorld(example);
  const kinds = [
    ...Object.keys(flows.kinds),
    ...Object.keys(checks.kinds),
    ...Object.keys(code.kinds),
    ...Object.keys(forms.kinds),
    ...(pages ? [pages.library.kind, pages.library.own.kind] : []),
    ...workspace.linkedRepository.items.map(i => i.kind),
  ];
  for (const kind of kinds) assert.ok(world.kinds.has(kind), `no kind is called "${kind}"`);
  assert.ok(
    workspace.projects.some(p => p.name === workspace.opens),
    'the project that opens is not one of the projects',
  );
  for (const folder of [workspace.examples.opens, knowledge.project.folder])
    assert.ok(folder + '/.adp' in examples, `examples/${folder} is no project`);
  for (const name of Object.values(workspace.examples.ignored).flat())
    assert.ok(
      name.split('/').pop()! in data.files.holds,
      `files.yaml does not say what ${name} holds, which git ignores`,
    );
});

test('the project the examples hold opens, and every item in it has a document its tool can read', () => {
  const world = makeWorld(example);
  const state = world.project(example.lastOpenedId);
  assert.ok(state.items.size > 150, 'the project that opens has fewer items than it had');
  for (const x of state.items.values()) {
    const text = example.document(state, x, world);
    const tool = kindOf(world, x).tool;
    assert.ok(!/\{\{\w+\}\}/.test(text), `${x.name}: a part of its document was not filled in`);
    if (['flow', 'onto', 'schema', 'page', 'dash', 'form', 'check', 'doc'].includes(tool))
      assert.doesNotThrow(() => {
        JSON.parse(text);
      }, `${x.name}: its document is not what its tool reads`);
    for (const file of [...x.files, ...x.ignoredFiles, '.adp', 'notes.txt', 'query.sql'])
      assert.ok(
        !/\{\{\w+\}\}/.test(example.file(state, x, file, world).text ?? ''),
        `${x.name}/${file}: a part of the file was not filled in`,
      );
  }
  const about = example.projects.find(p => p.id === example.lastOpenedId)!.about!;
  assert.match(about, /^Platform · \d+ areas, \d+ items · \d+ linked repositories$/);
});

test('every kind is called a media type with a semantic version, which no other kind has', () => {
  const types = new Map(KINDS.map(k => [k.name, k.type]));
  for (const [name, type] of types)
    assert.match(type ?? '', /^adp\/[a-z]+(-[a-z]+)+@\d+\.\d+\.\d+$/, `${name} is called ${type}`);
  assert.equal(new Set(types.values()).size, KINDS.length, 'two kinds are called the same');
  const called = (...names: string[]): (string | undefined)[] => names.map(name => types.get(name));
  assert.deepEqual(
    called('group', 'area', 'solution', 'tscomponent', 'csapp', 'pipeline', 'ontology', 'schema', 'release'),
    [
      'adp/structure-group@0.0.1',
      'adp/structure-area@0.0.1',
      'adp/structure-solution@0.0.1',
      'adp/component-tscript@0.0.1',
      'adp/application-console-csharp@0.0.1',
      'adp/data-pipeline@0.0.1',
      'adp/data-ontology@0.0.1',
      'adp/data-schema@0.0.1',
      'adp/deployment-release@0.0.1',
    ],
  );
});

test('a file of the project says the kind of its item by what the kind is called, in the example and in a project that starts empty', () => {
  const kindIn = (text: string | undefined): string | undefined => /^kind: (.*)$/m.exec(text ?? '')?.[1];
  const world = makeWorld(example);
  const state = world.project(example.lastOpenedId);
  for (const x of state.items.values()) {
    /* a link shows as what it leads to, and its own file is a link's */
    const said = x.link?.root ? 'adp/structure-link@0.0.1' : kindOf(world, x).type;
    assert.equal(kindIn(example.file(state, x, '.adp', world).text), said, `${x.name}: its .adp file`);
    assert.equal(
      kindIn(example.file(state, x, 'notes.txt', world).text),
      kindOf(world, x).type,
      `${x.name}: a file beside it`,
    );
  }
  const root = [...state.items.values()].find(x => !x.parentId)!;
  assert.equal(kindIn(example.file(state, root, '.adp', world).text), 'adp/structure-solution@0.0.1');
  const bare = makeWorld(empty);
  const start = bare.project(empty.lastOpenedId);
  const first = [...start.items.values()].find(x => !x.parentId)!;
  assert.equal(kindIn(startFile(bare, start, first, '.adp').text), kindOf(bare, first).type);
  assert.equal(kindIn(empty.file(start, first, '.adp', bare).text), 'adp/structure-solution@0.0.1');
});
