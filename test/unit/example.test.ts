/* The example data (etalii.adp spec 109, T036): the examples under examples/ as the program's service reads them,
   and the words the example parts and the first window say around the project that opens. Every name those words use
   finds one item of the project, and every item's document is one its tool can read. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { parse } from 'yaml';
import { FIRST_WINDOW } from '../../src/core/service/example/gen/window';
import { parts } from '../../src/core/service/example/gen/parts';
import { catalogue } from '../../src/core/service/catalogue';
import { kinds as kindsOf } from '../../src/core/service/catalogue/kinds';
import { Content } from '../../src/core/storage/gen/adp/storage/v1/content_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { exampleServer, hierarchy } from './support';

const KINDS = kindsOf();

const server = await exampleServer();
after(() => server.close());
const { wire } = server.page();
const listed = await wire.call(Projects.method.read, {});
const projectId = listed.lastOpenedId;
await wire.call(Projects.method.open, { projectId });
const { items } = await hierarchy(wire, projectId);

test('every item the example parts and the first window name is one item of the project', () => {
  /* how often each name is an item's in the project that opens */
  const named = new Map<string, number>();
  for (const item of items) {
    named.set(item.name, (named.get(item.name) ?? 0) + 1);
  }
  const uses: Array<[where: string, name: string]> = [
    ...parts.problems.map((p): [string, string] => ['status.yaml problems', p.item]),
    ['status.yaml defaultRun', parts.defaultRun],
    ['workbench.yaml selected', FIRST_WINDOW.selected],
    ['workbench.yaml document', FIRST_WINDOW.document],
    ...[...FIRST_WINDOW.tabs, ...FIRST_WINDOW.expanded].map((name): [string, string] => ['workbench.yaml', name]),
    ...parts.conversations.flatMap(c =>
      c.messages.flatMap(m => (m.items ?? []).map((name): [string, string] => ['agent.yaml', name])),
    ),
  ];
  assert.ok(uses.length > 40, 'the files name fewer items than they did');
  for (const [where, name] of uses) {
    assert.equal(named.get(name), 1, `${where}: "${name}" is the name of ${named.get(name) ?? 'no'} items`);
  }
});

test('the project the examples hold opens, and every item in it has a document its tool can read', async () => {
  assert.ok(items.length > 150, 'the project that opens has fewer items than it had');
  const kinds = new Map(catalogue().kinds.map(kind => [kind.name, kind]));
  let read = 0;
  for (const item of items) {
    const tool = kinds.get(item.kind)?.tool ?? '';
    if (!['flow', 'onto', 'schema', 'page', 'form', 'check', 'doc'].includes(tool)) {
      continue;
    }
    const { text } = await wire.call(Content.method.read, { projectId, itemId: item.id });
    if (!text) {
      continue;
    }
    read++;
    assert.ok(!/\{\{\w+\}\}/.test(text), `${item.name}: a part of its document was not filled in`);
    assert.doesNotThrow(() => {
      parse(text);
    }, `${item.name}: its document is not what its tool reads`);
  }
  assert.ok(read > 30, `fewer documents were read than there are: ${read}`);
  const about = present(
    listed.projects.find(project => project.id === projectId),
    'the one asked of listed.projects',
  );
  assert.equal(about.name, 'Atlas Platform');
});

test('every kind is called a media type with a semantic version, which no other kind has', () => {
  const types = new Map(KINDS.map(k => [k.name, k.type]));
  for (const [name, type] of types) {
    assert.match(type ?? '', /^adp\/[a-z]+(-[a-z]+)+@\d+\.\d+\.\d+$/, `${name} is called ${type}`);
  }
  assert.equal(new Set(types.values()).size, KINDS.length, 'two kinds are called the same');
  const called = (...names: string[]): Array<string | undefined> => names.map(name => types.get(name));
  assert.deepEqual(
    called(
      'structure-group',
      'structure-area',
      'structure-solution',
      'component-typescript',
      'code-dotnet-project',
      'data-pipeline',
      'data-ontology',
      'data-schema',
      'deployment-release',
    ),
    [
      'adp/structure-group@0.0.1',
      'adp/structure-area@0.0.1',
      'adp/structure-solution@0.0.1',
      'adp/component-typescript@0.0.1',
      'adp/code-dotnet-project@0.0.1',
      'adp/data-pipeline@0.0.1',
      'adp/data-ontology@0.0.1',
      'adp/data-schema@0.0.1',
      'adp/deployment-release@0.0.1',
    ],
  );
});
