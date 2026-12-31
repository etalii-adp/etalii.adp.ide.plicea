/* What the Tool builder does with a tool, from its .adpt file to the package Plicea loads: the code of every shape of
   tool it starts is checked, tested and built, and an agent's way through it is walked. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { USUAL_RANGE } from '../../../../../core/platform/kind';
import { nth } from '../../../../../core/platform/present';
import { type Applies, type BuilderDocument, newDocument, RANGE, type ToolIs } from '../document';
import { form } from '../disk/disk';
import type { BuiltSaid, Findings } from '../format/answers';
import type { Tested, Tried } from '../format/work';
import { agent } from '../service/agent/agent';
import { calls } from '../service/calls/calls';
import { type Project, projectOf } from './project-of-files';

const made = (name: string, is: ToolIs, applies: Applies): BuilderDocument => ({
  ...newDocument(name),
  is,
  about: `It's what "${name}" is for.`,
  applies,
});
const ending = (file: string): Applies => ({ to: 'file', file, everywhere: true, adopts: true });
const SHAPES: ReadonlyArray<readonly [string, ToolIs, Applies]> = [
  ['Form of its own', 'designer', ending('.own.yaml')],
  ['Form in an adp', 'designer', ending('.adp')],
  ['Drawing', 'diagram', ending('.drawing.yaml')],
  ['Text', 'editor', ending('.words')],
  ['Plain file', 'none', ending('.plain.yaml')],
  ['Folder with a form', 'designer', { to: 'folder', holds: ['form.yaml'], everywhere: true }],
  ['Folder with a drawing', 'diagram', { to: 'folder', holds: ['drawing.yaml'], everywhere: true }],
  ['Added to folders', 'designer', { to: 'items', kinds: ['adp/structure-group'] }],
  ['Library', 'none', { to: 'nothing' }],
];

const failedOf = ({ tests }: Tested): string[] =>
  tests.flatMap(one => (one.failed ? [`${one.name}: ${one.failed}`] : []));
async function whole(project: Project): Promise<void> {
  assert.deepEqual((await project.make<Findings>('check')).findings, []);
  const tested = await project.make<Tested>('run_tests');
  assert.ok(tested.tests.length);
  assert.deepEqual(failedOf(tested), []);
  assert.deepEqual(
    (await project.make<Tried>('try_out')).steps.filter(one => !one.fine),
    [],
  );
}

for (const [name, is, applies] of SHAPES) {
  test(`${name}: the code it starts with checks, passes its tests, and is built and loaded`, async () => {
    const project = projectOf(made(name, is, applies));
    await project.make('start_code');
    await whole(project);
    const built = await project.make<BuiltSaid>('load');
    assert.deepEqual(built.findings, []);
    assert.ok(built.loaded?.runs);
    assert.ok(project.loaded?.['client.js'] && project.loaded['service.js']);
    assert.match(await project.said('state'), /It has every part a whole tool has\./);
  });
}

/* the tools of the examples, each with the name its code is in a folder of */
const EXAMPLES = [
  ['Atlas Platform', 'examples/atlas-platform/components/plicea-tools', 'switching-plan.adpt', 'switching-plan'],
  ['The missing tool', 'examples/the-missing-tool/tools', 'rubics-cube-solver.adpt', 'games-rubics'],
  ['Where was it', 'examples/where-was-it/tools', 'leonida-scout.adpt', 'games-leonida'],
  ['Walls that talk', 'examples/walls-that-talk/tools', 'sign-by-sign.adpt', 'language-signs'],
] as const;
for (const [example, folder, adpt, tool] of EXAMPLES) {
  test(`the tool of the example ${example} checks, passes its tests, and is built and loaded`, async () => {
    const doc = form.text.read(readFileSync(join(folder, adpt), 'utf8')) as BuilderDocument;
    const project = projectOf(doc, adpt);
    for (const path of readdirSync(folder, { recursive: true, encoding: 'utf8' })) {
      if (path.startsWith(tool) && statSync(join(folder, path)).isFile()) {
        project.files.set(path.replaceAll('\\', '/'), readFileSync(join(folder, path), 'utf8'));
      }
    }
    await whole(project);
    assert.ok((await project.make<BuiltSaid>('load')).loaded?.runs);
  });
}

test('a tool made before a folder of Plicea had another name still checks, passes its tests, and is built and loaded', async () => {
  const project = projectOf(made('Recipe book', 'designer', ending('.recipe.yaml')));
  await project.make('start_code');
  const now = 'core/client/portal/tool/kit';
  const taking = [...project.files].filter(([, text]) => text.includes(now));
  assert.ok(taking.length);
  for (const [path, text] of taking) {
    project.files.set(path, text.replaceAll(now, 'core/client/common/tool/kit'));
  }
  await whole(project);
  assert.ok((await project.make<BuiltSaid>('load')).loaded?.runs);
});

test('an agent writes a function wrong, is told where, puts it right and sees it work', async () => {
  const project = projectOf(made('Recipe book', 'designer', ending('.recipe.yaml')));
  await project.make('start_code');
  await project.make('write_files', {
    files: [{ path: 'format/count.ts', text: 'export const count: number = "one";\n' }],
  });
  const { findings } = await project.make<Findings>('check');
  assert.deepEqual(
    findings.map(one => [one.path, one.line, one.severity]),
    [['format/count.ts', 1, 'error']],
  );
  assert.equal((await project.make<BuiltSaid>('build')).files, undefined, 'code with an error is built');
  await project.make('change_file', { path: 'format/count.ts', find: '"one"', replace: '1' });
  await whole(project);
  const tried = await project.said('try_out', { call: 'add_entry', given: [{ name: 'name', text: 'Soup' }] });
  assert.match(tried, /Added "Soup"/);
  await assert.rejects(project.make('change_file', { path: 'format/count.ts', find: 'nothing' }), /is not in/);
  await assert.rejects(
    project.make('write_files', { files: [{ path: 'tool.ts', text: 'x' }] }),
    /written from the \.adpt/,
  );
  await assert.rejects(project.make('write_files', { files: [{ path: '../out.ts', text: 'x' }] }), /no path of a file/);
  await project.make('remove_files', { paths: ['format/count.ts'] });
  assert.equal(project.files.has('Tools/recipe-book/0.0.1/format/count.ts'), false);
});

test('a test and an example that are wrong say why and where', async () => {
  const project = projectOf(made('Failing', 'designer', ending('.failing.yaml')));
  await project.make('start_code');
  await project.make('write_files', {
    files: [
      {
        path: 'tests/wrong.test.ts',
        text: "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n\ntest('one is two', () => {\n  assert.equal(1, 2);\n});\n",
      },
      { path: 'examples/bad.failing.yaml', text: 'entries:\n  - { id: a, name: "" }\n' },
    ],
  });
  const failed = failedOf(await project.make<Tested>('run_tests'));
  assert.equal(failed.length, 2);
  assert.match(nth(failed, 0), /one is two[\s\S]*tests\/wrong\.test\.ts:5/);
  assert.match(nth(failed, 1), /Entry 1 has no name/);
  assert.equal((await project.make<Tested>('run_tests', { only: 'wrong' })).tests.length, 1);
});

test('a new version keeps the old one, and code that is there is never written over', async () => {
  const project = projectOf(made('Versions', 'diagram', ending('.versions.yaml')));
  await project.make('start_code');
  await assert.rejects(project.make('start_code'), /There is code in/);
  await project.make('new_version', {});
  assert.equal(project.adpt().version, '0.0.2');
  assert.ok(project.files.has('Tools/versions-tool/0.0.1/tool.ts'));
  assert.match(
    project.files.get('Tools/versions-tool/0.0.2/service/collaborate/collaborate.ts') ?? '',
    /adp\/versions-tool@0\.0\.2/,
  );
  await whole(project);
});

test('a tool Plicea comes with is copied as one of its own, and as a new version of itself', async () => {
  const derived = projectOf({ ...newDocument('Milestones'), about: 'Milestones on a line.' });
  await derived.make('copy_tool', { tool: 'knowledge-timeline', as: 'derived' });
  const doc = derived.adpt();
  assert.deepEqual([doc.name, doc.tool, doc.from?.tool], ['Milestones', 'milestones-tool', 'knowledge-timeline']);
  assert.deepEqual((await derived.make<BuiltSaid>('load')).findings, []);
  assert.ok(derived.loaded);

  const next = projectOf(newDocument('Timeline'), 'Timeline.adpt');
  await next.make('copy_tool', { tool: 'knowledge-timeline', as: 'version' });
  assert.deepEqual([next.adpt().tool, next.adpt().version], ['knowledge-timeline', '0.0.2']);
  assert.ok(next.files.has('knowledge-timeline/0.0.2/tool.ts'));
  assert.deepEqual((await next.make<BuiltSaid>('build')).findings, []);
});

test('a tool with templates for the New Project wizard is copied with them, and its package holds their texts', async () => {
  const copy = projectOf(newDocument('Depot'));
  await copy.make('copy_tool', { tool: 'platform-data-store', as: 'derived' });
  assert.ok([...copy.files.keys()].some(path => path.endsWith('/disk/templates/postgres/compose.yaml.txt')));
  assert.deepEqual((await copy.make<BuiltSaid>('load')).findings, []);
  assert.match(copy.loaded?.['service.js'] ?? '', /exports\.texts = \{[^\n]*"postgres\/compose\.yaml":"/);
});

test('a tool is made with another one that is built in the project', async () => {
  const project = projectOf({
    ...made('User of it', 'designer', ending('.user.yaml')),
    needs: [...newDocument().needs, { tool: 'word-counter', range: '>=0.0.1 <1.0.0' }],
  });
  await project.make('start_code');
  assert.match(await project.said('check'), /needs word-counter, which Plicea does not come with/);
  const library = projectOf(made('Word counter', 'none', { to: 'nothing' }));
  await library.make('start_code');
  library.files.forEach((text, path) => project.files.set(path, text));
  await project.make('write_files', {
    files: [
      {
        path: 'format/counted.ts',
        text: "import { wordsIn } from '../../../word-counter/0.0.1/public';\n\nexport const counted = (text: string): number => wordsIn(text);\n",
      },
    ],
  });
  assert.deepEqual((await project.make<Findings>('check')).findings, []);
});

test('nothing of a project runs before a person trusts it, and nothing at all in the online version', async () => {
  const project = projectOf(made('Untrusted', 'designer', ending('.untrusted.yaml')));
  await project.make('start_code');
  project.trusted = undefined;
  for (const name of ['run_tests', 'try_out', 'load']) {
    await assert.rejects(project.make(name), /may not run its own code/);
  }
  await assert.rejects(project.make('trust', { trusted: true }), /Only a person/);
  assert.deepEqual((await project.make<Findings>('check')).findings, []);
  const online = projectOf(made('Online', 'designer', ending('.online.yaml')), 'online.adpt', true);
  await online.make('start_code');
  assert.ok((await online.make<BuiltSaid>('build')).files);
  await assert.rejects(online.make('load'), /online version/);
});

test('an agent finds the guide, what it can call and how others do it', async () => {
  const project = projectOf(newDocument('Reader'));
  assert.match(await project.said('guide'), /Writing a tool/);
  assert.match(await project.said('guide', { topic: 'agent functions' }), /withMeta/);
  assert.match(await project.said('find_api', { words: 'newShortGuid' }), /core\/platform\/ids/);
  assert.match(await project.said('list_tools', { words: 'timeline' }), /knowledge-timeline/);
  assert.match(await project.said('find_icons', { words: 'date planning' }), /^- calendar: Calendar$/m);
  assert.match(await project.said('find_icons', { words: 'wheelbarrow made of cheese' }), /No icon/);
  assert.match(await project.said('list_sources', { folder: 'src/tools/ide' }), /ide-shell/);
  assert.match(await project.said('read_source', { path: 'src/core/platform/ids.ts', lines: 5 }), /lines 1 to 5/);
});

test('every file the guide shows is code that works', async () => {
  const project = projectOf(made('My tool', 'designer', ending('.mine.yaml')));
  await project.make('start_code');
  const doc = project.adpt();
  /* its worker takes nothing of Plicea, so it says the usual range itself */
  assert.equal(RANGE, USUAL_RANGE);
  doc.needs.push({ tool: 'library-toml', range: RANGE });
  project.files.set('Tools/my-tool.adpt', form.text.write(doc));
  const text = readFileSync('src/tools/adp-users/code-tool-builder/0.0.1/docs/writing-a-tool.md', 'utf8');
  const shown = [...text.matchAll(/```ts\n\/\/ (\S+)\n([\s\S]*?)```/g)].map(([, path, code]) => ({ path, text: code }));
  assert.equal(shown.length, 12);
  await project.make('write_files', { files: shown });
  await whole(project);
  assert.ok((await project.make<BuiltSaid>('build', { keep: true })).files);
  assert.ok(project.files.has('Tools/dist/my-tool@0.0.1/tool.json'));
});

/* Peter, 2026-12-28: an agent read write_files in the guide and did not find it, as it is offered as
   tool_builder_write_files, and Plicea's own functions have names such as list_files too. */
test('every function the guide and the descriptions name is offered by that name', () => {
  const short = [
    ...agent.functions.map(one => one.name),
    ...Object.entries(calls).flatMap(([name, one]) => (one.agent ? [name] : [])),
  ];
  const offered = new Set(short.map(name => `${agent.name}_${name}`));
  const folder = 'src/tools/adp-users/code-tool-builder/0.0.1';
  const told: Record<string, string> = {
    'the guide': readFileSync(join(folder, 'docs/writing-a-tool.md'), 'utf8'),
    'what the agent is told of the tool': agent.about,
    ...Object.fromEntries(agent.functions.map(one => [one.name, JSON.stringify([one.description, one.parameters])])),
    ...Object.fromEntries(
      Object.entries(calls).map(([name, one]) => [name, JSON.stringify([one.agent?.description, one.arguments])]),
    ),
  };
  for (const [where, text] of Object.entries(told)) {
    for (const [name] of text.matchAll(/\btool_builder_[a-z_]+/g)) {
      assert.ok(offered.has(name), `${where} names ${name}, which is not offered`);
    }
    for (const name of short) {
      assert.doesNotMatch(text, new RegExp(`\`${name}\``), `${where} names ${name} without its tool`);
      if (name.includes('_')) {
        assert.doesNotMatch(text, new RegExp(`(?<![\\w])${name}\\b`), `${where} names ${name} without its tool`);
      }
    }
  }
});
