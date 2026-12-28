/* A graph query: what is found wrong in its file, how it is shared, and what the agent reads of it and does with it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { standIn } from '../../../../../../test/support/stand-in';
import type { AgentContext, AgentDone } from '../../../../../core/platform/service/agent';
import { present } from '../../../../../core/platform/present';
import { loaded, type KnowledgeGraphDocument } from '../../../../libraries/library-graph-query/0.0.1/public';
import { sharedFormOf } from '../../../../base/collaborate/0.0.1/service/public';
import type { GraphQueryDocument } from '../document';
import { agent } from '../service/agent/agent';
import { checks } from '../service/checks/checks';

const GRAPH: KnowledgeGraphDocument = {
  types: [{ name: 'Person', colour: 'blue', properties: ['age'] }],
  relations: [],
  nodes: [
    { id: 'a', type: 'Person', name: 'Ada', values: { age: 41 } },
    { id: 'b', type: 'Person', name: 'Ben', values: { age: 29 } },
  ],
  edges: [],
};
const run = async (
  doc: GraphQueryDocument,
  name: string,
  args: Record<string, unknown>,
): Promise<AgentDone<GraphQueryDocument>> => {
  await loaded();
  return present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(doc, args, standIn<AgentContext>({ prepared: GRAPH }));
};

test('a query that is none, and a way of showing there is not, are found in its file', async () => {
  assert.deepEqual(await checks({ text: '', document: { text: 'MATCH (p) RETURN p', shows: 'graph' } }), []);
  /* one that asks nothing yet is not wrong */
  assert.deepEqual(await checks({ text: '', document: { text: '' } }), []);
  const [wrong] = await checks({ text: '', document: { text: 'MATCH (p' } });
  assert.equal(wrong, 'text is no query: The query ends before it is complete.');
  assert.equal((await checks({ text: '', document: { text: 'MATCH (p) RETURN p', shows: 'pie' } })).length, 1);
  assert.equal((await checks({ text: '', document: {} })).length, 1);
});

test('a query is shared by its text and how it shows, and comes back the same', () => {
  const form = present(sharedFormOf('data-graph-query'), 'data-graph-query');
  for (const doc of [{ text: 'MATCH (p) RETURN p' }, { text: '', shows: 'graph' }]) {
    assert.deepEqual(form.docOf(form.sharedOf(doc)), doc);
  }
});

test('the agent reads a query kept as JSON or as its text alone, and each stays what it was', () => {
  assert.deepEqual(agent.read('MATCH (p) RETURN p'), { text: 'MATCH (p) RETURN p' });
  assert.deepEqual(agent.read('{"shows": "graph"}'), { shows: 'graph', text: '' });
  assert.equal(agent.write({ text: 'MATCH (q)' }, 'MATCH (p)'), 'MATCH (q)');
  assert.deepEqual(JSON.parse(agent.write({ text: 'MATCH (q)', shows: 'table' }, 'MATCH (p)')), {
    text: 'MATCH (q)',
    shows: 'table',
  });
  assert.match(agent.describe({ text: '' }), /as a table\.[^]*\(none yet\)/);
});

test('the agent writes a query and is told what it finds, tries another without writing it, and is refused what is none', async () => {
  const before: GraphQueryDocument = { text: 'MATCH (p) RETURN p.name', shows: 'graph' };
  const query = 'MATCH (p) WHERE p.age > 30 RETURN p.name';
  const wrote = await run(before, 'set_query', { query });
  assert.deepEqual(wrote.document, { text: query, shows: 'graph' });
  assert.equal(wrote.said, 'Wrote the query. Found 1 row, of 1 nodes:\np.name\nAda');
  assert.equal((await run(before, 'set_query', { query, shows: 'table' })).document?.shows, 'table');
  const tried = await run(before, 'run_query', { query });
  assert.equal(tried.document, undefined);
  assert.match(tried.said, /^Found 1 row/);
  assert.match((await run(before, 'run_query', {})).said, /^Found 2 rows/);
  await assert.rejects(run({ text: '' }, 'run_query', {}), /asks nothing yet/);
  await assert.rejects(run(before, 'set_query', { query: 'MATCH (p' }), /That is no query/);
});
