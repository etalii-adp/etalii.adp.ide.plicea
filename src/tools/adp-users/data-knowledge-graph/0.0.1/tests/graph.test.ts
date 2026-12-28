/* The knowledge graph: the language it is asked in, what answers a query, where the nodes of a drawing stand, and the
   graph of the example with its views and its queries. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  place,
  ask,
  find,
  loaded,
  parse,
  partOf,
  QueryError,
  type ReadGraph,
} from '../../../../libraries/library-graph-query/0.0.1/public';
import { documentsOf, exampleProject } from '../../../../../../test/support/for-tools';
import { present } from '../../../../../core/platform/present';

/* a small graph: two teams, three people of which one leads the other two, and a room nobody is in */
const graph: ReadGraph = {
  nodes: [
    { id: 'a', type: 'Person', name: 'Ada', values: { age: 41, role: 'Lead' } },
    { id: 'b', type: 'Person', name: 'Ben', values: { age: 29 } },
    { id: 'c', type: 'Person', name: 'Cleo', values: { age: 35, remote: true } },
    { id: 't', type: 'Team', name: 'Tools' },
    { id: 'u', type: 'Team', name: 'Users' },
    { id: 'r', type: 'Room', name: 'Attic' },
  ],
  edges: [
    ['a', 'leads', 'b'],
    ['a', 'leads', 'c'],
    ['a', 'memberOf', 't'],
    ['b', 'memberOf', 't'],
    ['c', 'memberOf', 'u'],
  ],
};
/* what a query shows, row by row */
const rows = (text: string): unknown[][] => find(graph, parse(text)).rows.map(row => row.map(cell => cell.value));
const wrong = (text: string): string => {
  const found = ask(graph, text);
  return 'error' in found ? found.error : 'nothing is wrong';
};

test('a query is read as its grammar says, in any capitals and with comments', async () => {
  await loaded();
  assert.deepEqual(
    parse(
      `// who leads whom
       match (a:Person {role: 'Lead', age: 41})-[:leads|memberOf]->(b)<-[r]-(c), (d)--(e)
       where b.age >= 30 and not (c.name contains "x" or a.name starts with 'A')
       return distinct a.name as lead, b, count(c) order by lead desc, b.age limit 3`,
    ),
    {
      paths: [
        {
          nodes: [
            {
              as: 'a',
              type: 'Person',
              has: [
                ['role', 'Lead'],
                ['age', 41],
              ],
            },
            { as: 'b', type: undefined, has: [] },
            { as: 'c', type: undefined, has: [] },
          ],
          steps: [
            { way: 'forth', relations: ['leads', 'memberOf'] },
            { way: 'back', relations: [] },
          ],
        },
        {
          nodes: [
            { as: 'd', type: undefined, has: [] },
            { as: 'e', type: undefined, has: [] },
          ],
          steps: [{ way: 'either', relations: [] }],
        },
      ],
      where: {
        all: [
          { test: 'compare', sign: '>=', left: { of: 'b', field: 'age' }, right: { value: 30 } },
          {
            none: {
              any: [
                { test: 'contains', sign: '', left: { of: 'c', field: 'name' }, right: { value: 'x' } },
                { test: 'starts', sign: '', left: { of: 'a', field: 'name' }, right: { value: 'A' } },
              ],
            },
          },
        ],
      },
      distinct: true,
      returns: [
        { what: 'field', of: 'a', field: 'name', as: 'lead' },
        { what: 'whole', of: 'b', as: 'b' },
        { what: 'count', of: 'c', as: 'count(c)' },
      ],
      order: [
        { by: { what: 'whole', of: 'lead', as: 'lead' }, descending: true },
        { by: { what: 'field', of: 'b', field: 'age', as: 'b.age' }, descending: false },
      ],
      limit: 3,
    },
  );
});

test('what is wrong with a query is said in words, with its place', async () => {
  await loaded();
  assert.equal(wrong(''), 'A query starts with MATCH.');
  assert.equal(wrong('MATCH (a'), 'The query ends before it is complete.');
  assert.equal(wrong('FIND (a)'), 'Line 1, column 1: "FIND" is not expected here.');
  assert.equal(wrong('MATCH (a)\nWHERE a.age >> 3'), 'Line 2, column 14: ">" is not expected here.');
  assert.equal(wrong('MATCH (a) § RETURN a'), 'Line 1, column 11: this is not a sign of the language.');
  assert.equal(wrong('MATCH (a) RETURN b.name'), 'MATCH names no node "b".');
  assert.equal(wrong('MATCH (a) WHERE z.age = 1 RETURN a'), 'MATCH names no node "z".');
  assert.equal(
    wrong('MATCH (a)-[]->(b) RETURN a.name, count(b) ORDER BY b.name'),
    'ORDER BY b.name is not something RETURN shows.',
  );
  assert.throws(() => parse('MATCH'), QueryError);
});

test('a query finds what its drawing fits: types, properties, relations and the way they lead', async () => {
  await loaded();
  assert.deepEqual(rows('MATCH (p:Person) RETURN p.name'), [['Ada'], ['Ben'], ['Cleo']]);
  assert.deepEqual(rows("MATCH (p {role: 'Lead'}) RETURN p.name, p.type, p.id"), [['Ada', 'Person', 'a']]);
  assert.deepEqual(rows('MATCH (p {remote: true}) RETURN p'), [['Cleo']]);
  /* forth, back, and either way */
  assert.deepEqual(rows('MATCH (a)-[:leads]->(b) RETURN a.name, b.name'), [
    ['Ada', 'Ben'],
    ['Ada', 'Cleo'],
  ]);
  assert.deepEqual(rows('MATCH (a)<-[:leads]-(b) RETURN a.name, b.name'), [
    ['Ben', 'Ada'],
    ['Cleo', 'Ada'],
  ]);
  assert.deepEqual(rows("MATCH (a {name: 'Ben'})-[]-(b) RETURN b.name"), [['Tools'], ['Ada']]);
  assert.deepEqual(rows("MATCH (a {name: 'Ben'})-->(b) RETURN b.name"), [['Tools']]);
  assert.deepEqual(rows('MATCH (a)-[:leads|memberOf]->(b:Team) RETURN a.name, b.name'), [
    ['Ada', 'Tools'],
    ['Ben', 'Tools'],
    ['Cleo', 'Users'],
  ]);
  /* a name is one node in all of a query: who is in the team of who leads them */
  assert.deepEqual(rows('MATCH (a)-[:leads]->(b)-[:memberOf]->(t), (a)-[:memberOf]->(t) RETURN b.name'), [['Ben']]);
  /* a relation is gone over once: Ben is not his own colleague */
  assert.deepEqual(rows('MATCH (a)-[:memberOf]->(t)<-[:memberOf]-(b) RETURN a.name, b.name'), [
    ['Ada', 'Ben'],
    ['Ben', 'Ada'],
  ]);
  /* a query that says nothing of what it shows, shows every node it names */
  const all = find(graph, parse('MATCH (a)-[:leads]->(b)'));
  assert.deepEqual(all.columns, ['a', 'b']);
  assert.deepEqual(
    all.rows.map(row => row.map(cell => cell.node)),
    [
      ['a', 'b'],
      ['a', 'c'],
    ],
  );
  assert.deepEqual(rows('MATCH (r:Room)-[]->(x) RETURN r'), []);
});

test('a query keeps what its conditions hold for, counts, orders and limits', async () => {
  await loaded();
  assert.deepEqual(rows('MATCH (p:Person) WHERE p.age > 30 RETURN p.name'), [['Ada'], ['Cleo']]);
  assert.deepEqual(rows('MATCH (p:Person) WHERE p.age <= 35 AND p.age <> 29 RETURN p.name'), [['Cleo']]);
  assert.deepEqual(rows("MATCH (p:Person) WHERE p.name = 'Ben' OR p.role = 'Lead' RETURN p.name"), [['Ada'], ['Ben']]);
  assert.deepEqual(rows("MATCH (p:Person) WHERE NOT (p.name CONTAINS 'E') RETURN p.name"), [['Ada']]);
  assert.deepEqual(rows("MATCH (p) WHERE p.name STARTS WITH 't' RETURN p.name"), [['Tools']]);
  /* a node that does not say a property holds no condition on it */
  assert.deepEqual(rows("MATCH (p) WHERE p.role <> 'Lead' RETURN p.name"), []);
  assert.deepEqual(
    rows('MATCH (p:Person)-[:memberOf]->(t) RETURN t.name AS team, count(p) AS people ORDER BY people'),
    [
      ['Users', 1],
      ['Tools', 2],
    ],
  );
  assert.deepEqual(rows('MATCH (p:Person)-[:memberOf]->(t) RETURN DISTINCT t.type'), [['Team']]);
  assert.deepEqual(rows('MATCH (p:Person) RETURN p.name, p.age ORDER BY p.age DESC LIMIT 2'), [
    ['Ada', 41],
    ['Cleo', 35],
  ]);
  /* it is ordered by what it does not show as well */
  assert.deepEqual(rows('MATCH (p:Person) RETURN p.name ORDER BY p.age'), [['Ben'], ['Cleo'], ['Ada']]);
  /* the nodes of what was found are those of the rows that are left, with every relation between two of them */
  const found = find(graph, parse('MATCH (p:Person)-[:memberOf]->(t) RETURN p.name ORDER BY p.age LIMIT 2'));
  assert.deepEqual(found.nodes, ['b', 't', 'c', 'u']);
  assert.deepEqual(partOf(graph, found.nodes).edges, [
    ['b', 'memberOf', 't'],
    ['c', 'memberOf', 'u'],
  ]);
});

test('the nodes of a drawing each have a place of their own, the same every time, and a moved one is where it was put', () => {
  const ids = graph.nodes.map(node => node.id);
  const edges = graph.edges.map(([from, , to]) => [from, to] as const);
  for (const how of ['layers', 'rings', 'web'] as const) {
    const { at, width, height } = place(ids, edges, how);
    const points = ids.map(id => present(at.get(id), 'at.get(id)'));
    assert.equal(
      new Set(points.map(point => `${point.x},${point.y}`)).size,
      ids.length,
      `${how}: two nodes in one place`,
    );
    for (const point of points) {
      assert.ok(
        point.x >= 60 && point.y >= 60 && point.x <= width - 60 && point.y <= height - 60,
        `${how}: a node is at the edge of the plane, or off it: ${JSON.stringify(point)} of ${width} by ${height}`,
      );
    }
    assert.deepEqual([...place(ids, edges, how).at], [...at], `${how}: other places the second time`);
    const moved = place(ids, edges, how, { b: { x: 500, y: 40 } });
    assert.deepEqual(moved.at.get('b'), { x: 500, y: 40 }, `${how}: a moved node is elsewhere`);
    assert.deepEqual(moved.at.get('a'), at.get('a'), `${how}: moving a node moved another`);
  }
  /* in layers, a node is under what leads to it */
  const { at } = place(ids, edges, 'layers');
  for (const [from, to] of edges) {
    assert.ok(
      present(at.get(to), 'at.get(to)').y > present(at.get(from), 'at.get(from)').y,
      `${to} is not under ${from}`,
    );
  }
  assert.deepEqual(place([], [], 'web'), { at: new Map(), width: 0, height: 0 });
});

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
