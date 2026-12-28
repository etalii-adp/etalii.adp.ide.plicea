/* A knowledge graph: what is found wrong in its file, and what the agent does with its types, its nodes and what
   relates them, as a person does in its tables. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nth, present } from '../../../../../core/platform/present';
import type { KnowledgeGraphDocument } from '../document';
import { agent } from '../service/agent/agent';
import { checks } from '../service/checks/checks';

const run = (doc: KnowledgeGraphDocument, name: string, args: Record<string, unknown>): KnowledgeGraphDocument =>
  present(
    present(
      agent.functions.find(fn => fn.name === name),
      name,
    ).run(doc, args).document,
    name,
  );
/* a graph as the agent makes one: two types, a relation type, and two nodes */
function made(): KnowledgeGraphDocument {
  let doc = agent.read('');
  doc = run(doc, 'add_type', { name: 'Person', properties: ['age', 'age', 'role'] });
  doc = run(doc, 'add_type', { name: 'Team' });
  doc = run(doc, 'add_relation_type', { name: 'member of', from: 'Person', to: 'Team' });
  doc = run(doc, 'add_nodes', {
    nodes: [
      { type: 'Person', name: 'Ada', values: [{ property: 'age', value: '41' }] },
      { type: 'Team', name: 'Tools' },
      { type: 'Room', name: 'Attic' },
    ],
  });
  return doc;
}

test('the agent makes types, relation types and nodes, and what fits no type is refused', async () => {
  const doc = made();
  assert.deepEqual(nth(doc.types, 0).properties, ['age', 'role']);
  assert.notEqual(nth(doc.types, 0).colour, nth(doc.types, 1).colour);
  assert.equal(nth(doc.relations, 0).name, 'memberof');
  assert.deepEqual(
    doc.nodes.map(node => [node.type, node.name, node.values]),
    [
      ['Person', 'Ada', { age: 41 }],
      ['Team', 'Tools', undefined],
    ],
  );
  assert.throws(() => run(doc, 'add_type', { name: 'Person' }));
  assert.throws(
    () => run(doc, 'change_node', { node: 'Ada', values: [{ property: 'height', value: '2' }] }),
    /no property/,
  );
  /* what it writes has nothing wrong, and reads as it was */
  const text = agent.write(doc);
  assert.deepEqual(agent.read(text), doc);
  assert.deepEqual(await checks({ text, document: agent.read(text) }), []);
});

test('nodes and relations follow the new name of their type, and a type that is used stays', () => {
  let doc = made();
  const [ada, tools] = [nth(doc.nodes, 0).id, nth(doc.nodes, 1).id];
  doc.edges.push([ada, 'memberof', tools]);
  assert.throws(() => run(doc, 'remove_type', { type: 'Person' }), /1 node of the type "Person"/);
  assert.throws(() => run(doc, 'remove_relation_type', { relation: 'memberof' }), /1 relation of "memberof"/);
  doc = run(doc, 'change_type', { type: 'Person', name: 'Colleague' });
  assert.equal(nth(doc.nodes, 0).type, 'Colleague');
  assert.equal(nth(doc.relations, 0).from, 'Colleague');
  doc = run(doc, 'change_relation_type', { relation: 'memberof', name: 'worksIn' });
  assert.deepEqual(doc.edges, [[ada, 'worksIn', tools]]);
  assert.match(agent.describe(doc), /- worksIn: from Colleague to Team, 1 relation\n/);
});

test('a node, a relation and an end that are of nothing there are found in its file, each where it is', async () => {
  const document = {
    types: [{ name: 'Person', colour: 'blue', properties: [] }],
    relations: [{ name: 'leads', from: 'Person', to: 'Robot' }],
    nodes: [
      { id: 'a', type: 'Person', name: 'Ada' },
      { id: 'a', type: 'Ghost', name: 'Ben' },
    ],
    edges: [
      ['a', 'knows', 'z'],
      ['a', 'leads'],
    ],
  };
  const found = (await checks({ text: '', document })).map(String);
  assert.equal(found.length, 6, found.join('\n'));
  assert.ok(found.includes('edges[0][2] names the node "z", which is not there'));
  assert.ok(found.includes('edges[0][1] names the relation "knows", which is not there'));
  assert.deepEqual(await checks({ text: '', document: 'text' }), ['it does not read as a knowledge graph']);
});
