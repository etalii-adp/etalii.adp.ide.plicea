/* A document as its file in an example holds it, and as its tool reads it (src/core/service/example/kept.ts): a
   file is text that ends in a line end, JSON is written over several lines, a text document is its text, and the file
   of an ontology model names its entity types. */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { fileOf, heldIn, keptOf, readOf, textOf } from '../../src/core/service/example/kept';
import { catalogue } from '../../src/core/service/catalogue';
import { starterOf } from '../../src/core/service/making/starters';
import { Content } from '../../src/core/storage/gen/adp/storage/v1/content_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { isOwnAdp } from '../../src/core/storage/rules/names-and-paths';
import { exampleServer, hierarchy } from './support';
import { present } from '../../src/core/platform/present';
/* a kind as the file of its document is kept: by its tool, and not as an .adp of its own */
const k = (tool: string) => ({ tool, storedSuffix: '' });

const nobody = (): string => '';

test('a file is its text with a line end, and nothing when there is no text', () => {
  assert.equal(fileOf('select 1'), 'select 1\n');
  assert.equal(fileOf(''), '');
  assert.equal(textOf('select 1\n'), 'select 1');
  /* only the one line end is the file's own */
  assert.equal(fileOf('a\n'), 'a\n\n');
  assert.equal(textOf('a\n\n'), 'a\n');
  assert.equal(textOf('no line end'), 'no line end');
  assert.equal(textOf(''), '');
});

test('what a tool reads as JSON is kept over several lines, so a change is a change of a few lines', () => {
  const text = '{"nodes":[{"id":"a","label":"Start"}],"edges":[]}';
  const file = keptOf(k('flow'), text, nobody);
  assert.equal(
    file,
    '{\n  "nodes": [\n    {\n      "id": "a",\n      "label": "Start"\n    }\n  ],\n  "edges": []\n}\n',
  );
  assert.equal(readOf(k('flow'), file), text);
  /* however the file was laid out, the tool reads the one form */
  assert.equal(readOf(k('flow'), '{ "nodes": [ { "id": "a", "label": "Start" } ],\n\t"edges": [] }'), text);
  for (const tool of ['flow', 'markdown', 'onto', 'code', 'page']) {
    assert.equal(keptOf(k(tool), '', nobody), '', tool);
    assert.equal(readOf(k(tool), ''), '', tool);
  }
});

test('code is kept as it is, and a text document as its text and not an object around it', () => {
  assert.equal(keptOf(k('code'), '{"not": "read as JSON"}', nobody), '{"not": "read as JSON"}\n');
  assert.equal(readOf(k('code'), '{"not": "read as JSON"}\n'), '{"not": "read as JSON"}');
  /* a kind that says its document is its file's text, as the Markdown document does (spec 107) */
  const markdown = { tool: 'markdown', storedSuffix: '', text: true };
  assert.equal(keptOf(markdown, '# Plan\n\nFirst.', nobody), '# Plan\n\nFirst.\n');
  assert.equal(readOf(markdown, '# Plan\n\nFirst.\n'), '# Plan\n\nFirst.');
});

test('the file of an ontology model names its entity types, which no file of their own holds', () => {
  const text = JSON.stringify({
    entities: { e1: { x: 10, y: 20, attrs: [] }, e2: { x: 30, y: 40, attrs: [], ext: 'Customer model' } },
    relations: [{ from: 'e1', to: 'e2', label: 'serves' }],
  });
  const names: Record<string, string> = { e1: 'Feeder', e2: 'Customer' };
  const model = { tool: 'onto', type: 'adp/data-ontology@1', storedSuffix: '' };
  const file = keptOf(model, text, id => present(names[id], 'names[id]'));
  const kept = JSON.parse(file) as { entities: Record<string, { name: string }> };
  assert.deepEqual(Object.keys(present(kept.entities.e1, 'kept.entities.e1')), ['name', 'x', 'y', 'attrs']);
  assert.equal(present(kept.entities.e2, 'kept.entities.e2').name, 'Customer');
  assert.deepEqual(heldIn(model, file), [
    { id: 'e1', name: 'Feeder', external: false },
    { id: 'e2', name: 'Customer', external: true },
  ]);
  assert.deepEqual(heldIn(model, ''), []);
  /* the tool reads the model without the names: an entity type is called what its item is called */
  assert.equal(readOf(model, file), text);
});

test('every document of the example is kept and read back as what its tool read', async () => {
  const server = await exampleServer();
  after(() => server.close());
  const { wire } = server.page();
  const { lastOpenedId: projectId } = await wire.call(Projects.method.read, {});
  await wire.call(Projects.method.open, { projectId });
  const { items } = await hierarchy(wire, projectId);
  const nameOf = (id: string): string => items.find(item => item.id === id)?.name ?? '';
  const kinds = new Map(catalogue().kinds.map(kind => [kind.name, kind]));
  const tools = new Set<string>();
  for (const item of items) {
    const kind = kinds.get(item.kind);
    if (!kind?.tool) {
      continue;
    }
    const { text } = await wire.call(Content.method.read, { projectId, itemId: item.id });
    if (!text) {
      continue;
    }
    tools.add(kind.tool);
    /* the service answers with the file's own text: what its tool reads of it is kept and read back as the same */
    const read = readOf(kind, fileOf(text));
    const file = keptOf(kind, read, nameOf);
    assert.ok(file.endsWith('\n') && !file.includes('\r'), `${item.name}: its file does not end in one line end`);
    assert.equal(readOf(kind, file), read, `${item.name}: its document is not what was kept`);
  }
  for (const tool of [
    'flow',
    'data-ontology',
    'data-schema',
    'web-page',
    'reporting-rdl',
    'reporting-jrxml',
    'form',
    'check',
    'document-markdown',
    'code',
  ]) {
    assert.ok(tools.has(tool), `no document of the example is of the tool ${tool}`);
  }
});

test('a document that is an .adp of its own is its file as it is, of every kind that is kept that way: no tool of one is read as JSON', () => {
  const own = catalogue().kinds.filter(kind => isOwnAdp(kind) && kind.tool);
  assert.deepEqual(own.map(kind => kind.name).sort(), [
    'code-dotnet-project-structure',
    'code-nodejs-project-structure',
    'code-rust-project-structure',
    'document-pdf',
    'knowledge-cascading-dependency-graph',
    'knowledge-designer',
    'knowledge-org-structure',
    'knowledge-path-dependence',
    'knowledge-scribbles',
    'knowledge-sdg-evaluation',
    'knowledge-tension-graph',
    'knowledge-values-compass',
    'network-client-grpc',
    'network-client-rest',
    'network-client-tcp',
    'network-client-udp',
    'network-client-websockets',
    'network-snmp',
    'process-sankey',
    'scene-story',
  ]);
  for (const kind of own) {
    const starts = starterOf(kind.name, 'New one');
    assert.ok(starts !== undefined, kind.name);
    const file = `id: abcd0000\nname: "New one"\nkind: ${kind.type}\n${starts}`;
    assert.equal(keptOf(kind, file, nobody), file, kind.name);
    assert.equal(readOf(kind, file), file, kind.name);
  }
});
