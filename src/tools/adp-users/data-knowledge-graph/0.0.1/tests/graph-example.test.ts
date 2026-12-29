/* The knowledge graph of the example, with its views and its queries. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ask, loaded, type ReadGraph } from '../../../../libraries/library-graph-query/0.0.1/public';
import { documentsOf, exampleProject } from '../../../../../../test/support/for-tools';
import { present } from '../../../../../core/platform/present';

test('the graph of the example is whole, and each of its views and queries finds something in it', async () => {
  await loaded();
  /* the graph, its views and its queries as the files of the example hold them */
  type Graph = ReadGraph & {
    types: Array<{ name: string; properties: string[] }>;
    relations: Array<{ name: string; from: string; to: string }>;
  };
  const { project, close } = await exampleProject();
  const graphs = (await documentsOf<Graph>(project, 'data-knowledge-graph')).byName;
  const views = (await documentsOf<{ query: string }>(project, 'data-graph-view')).byName;
  const queries = (await documentsOf<{ text: string }>(project, 'data-graph-query')).byName;
  await close();
  const [name] = Object.keys(graphs);
  assert.ok(name, 'the example has no knowledge graph');
  const example = present(graphs[name], 'graphs[name]');
  const types = new Map(example.types.map(type => [type.name, type]));
  const nodes = new Map(example.nodes.map(node => [node.id, node]));
  assert.equal(nodes.size, example.nodes.length, 'two nodes have the same id');
  for (const node of example.nodes) {
    assert.ok(types.has(node.type), `${node.name} is of a type the graph does not have: ${node.type}`);
    for (const property of Object.keys(node.values ?? {})) {
      assert.ok(
        present(types.get(node.type), 'types.get(node.type)').properties.includes(property),
        `${node.name} says ${property}, which its type does not have`,
      );
    }
  }
  for (const [from, relation, to] of example.edges) {
    const type = example.relations.find(one => one.name === relation);
    assert.ok(type, `${from} ${relation} ${to}: the graph has no such relation`);
    assert.equal(nodes.get(from)?.type, type.from, `${from} ${relation} ${to} leads from another type`);
    assert.equal(nodes.get(to)?.type, type.to, `${from} ${relation} ${to} leads to another type`);
  }
  /* the graph has views and queries, and each finds something */
  assert.ok(
    Object.keys(views).length >= 4 && Object.keys(queries).length >= 4,
    'the graph has fewer views than it had',
  );
  for (const [view, { query }] of Object.entries(views)) {
    const found = ask(example, query);
    assert.ok('nodes' in found && found.nodes.length > 2, `${view} shows nothing: ${JSON.stringify(found)}`);
  }
  for (const [query, { text }] of Object.entries(queries)) {
    const found = ask(example, text);
    assert.ok('rows' in found && found.rows.length > 0, `${query} finds nothing: ${JSON.stringify(found)}`);
  }
});
