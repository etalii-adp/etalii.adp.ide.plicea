/* A graph view: what is found wrong in its file, how it is shared, and what the agent does with it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { standIn } from '../../../../../../test/support/stand-in';
import type { AgentContext, AgentDone } from '../../../../../core/platform/service/agent';
import { present } from '../../../../../core/platform/present';
import { loaded, type KnowledgeGraphDocument } from '../../../../libraries/library-graph-query/0.0.1/public';
import { sharedFormOf } from '../../../../base/collaborate/0.0.1/service/public';
import type { GraphViewDocument } from '../document';
import { agent } from '../service/agent/agent';
import { checks } from '../service/checks/checks';

const GRAPH: KnowledgeGraphDocument = {
  types: [],
  relations: [],
  nodes: [
    { id: 'a', type: 'Person', name: 'Ada' },
    { id: 'b', type: 'Person', name: 'Ben' },
    { id: 't', type: 'Team', name: 'Tools' },
  ],
  edges: [['a', 'leads', 'b']],
};
const run = async (
  doc: GraphViewDocument,
  name: string,
  args: Record<string, unknown>,
): Promise<AgentDone<GraphViewDocument>> => {
  await loaded();
  return present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(doc, args, standIn<AgentContext>({ prepared: GRAPH }));
};
const VIEW: GraphViewDocument = { query: 'MATCH (p:Person)', layout: 'rings', places: { a: { x: 40, y: 60 } } };

test('a query that is none, a layout there is not and a place without its y are found in its file', async () => {
  assert.deepEqual(await checks({ text: '', document: VIEW }), []);
  assert.deepEqual(await checks({ text: '', document: { query: '' } }), []);
  const found = await checks({ text: '', document: { query: 'FIND', layout: 'pile', places: { a: { x: 1 } } } });
  assert.equal(found.length, 3, found.join('\n'));
  assert.ok(found.some(one => String(one).startsWith('query is no query: ')));
  assert.ok(found.some(one => String(one).includes('places.a')));
  assert.deepEqual(await checks({ text: '', document: { query: '', places: [] } }), ['places is not an object']);
});

test('a view is shared by its query, its layout and each place, and comes back the same', () => {
  const form = present(sharedFormOf('data-graph-view'), 'data-graph-view');
  for (const doc of [VIEW, { query: 'MATCH (p)' }]) {
    assert.deepEqual(form.docOf(form.sharedOf(doc)), doc);
  }
  /* each place is an object of its own: two who move two nodes at once both keep what they moved */
  assert.equal(form.sharedOf(VIEW).objects.length, 3);
});

test('another query and another layout put the moved nodes back', async () => {
  const asked = await run(VIEW, 'set_query', { query: 'MATCH (t:Team)' });
  assert.deepEqual(asked.document, { query: 'MATCH (t:Team)', layout: 'rings', places: {} });
  assert.equal(asked.said, 'Wrote the query. Nodes (1):\n- Team "Tools" (id t)');
  assert.deepEqual((await run(VIEW, 'set_layout', { layout: 'web' })).document, { ...VIEW, layout: 'web', places: {} });
  await assert.rejects(run(VIEW, 'set_query', { query: 'MATCH' }), /That is no query/);
});

test('the nodes are listed where they are drawn, and moved by their name or id, never off the plane', async () => {
  assert.match(
    (await run(VIEW, 'list_nodes', {})).said,
    /^Nodes \(2\):\n- Person "Ada" \(id a\) at 40, 60\n- Person "Ben"/,
  );
  assert.match((await run({ query: ' ' }, 'list_nodes', {})).said, /asks nothing yet/);
  const moved = await run(VIEW, 'move_nodes', {
    nodes: [
      { node: 'Ben', x: 200, y: -5 },
      { node: 'Tools', x: 1, y: 1 },
    ],
  });
  assert.deepEqual(moved.document?.places, { a: { x: 40, y: 60 }, b: { x: 200, y: 16 } });
  assert.match(moved.said, /^Moved 1 node\. .*Tools/);
  /* the document it was given stays as it was */
  assert.deepEqual(VIEW.places, { a: { x: 40, y: 60 } });
});
