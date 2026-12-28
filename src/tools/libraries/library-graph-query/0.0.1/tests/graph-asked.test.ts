/* The query of a graph: the language it is asked in, what answers a query, how an answer is said to the agent, and where
   the nodes of a drawing stand. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  place,
  ask,
  askedOf,
  find,
  foundSaid,
  type KnowledgeGraphDocument,
  loaded,
  nodesSaid,
  parse,
  partOf,
  QueryError,
  type ReadGraph,
} from '../public';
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

test('what a query found is said to the agent in lines, and a text that is no query is refused', async () => {
  await loaded();
  const whole: KnowledgeGraphDocument = {
    types: [],
    relations: [],
    nodes: [...graph.nodes],
    edges: graph.edges.map(([from, relation, to]) => [from, relation, to]),
  };
  const people = askedOf(whole, 'MATCH (p:Person)-[:memberOf]->(t) RETURN t.name AS team, count(p) AS people');
  assert.equal(foundSaid(people), 'Found 2 rows, of 5 nodes:\nteam | people\nTools | 2\nUsers | 1');
  const one = askedOf(whole, "MATCH (p {name: 'Ada'}) RETURN p.age");
  assert.equal(foundSaid(one), 'Found 1 row, of 1 nodes:\np.age\n41');
  assert.equal(nodesSaid(whole, one), 'Nodes (1):\n- Person "Ada" (id a)');
  assert.throws(() => askedOf(whole, 'MATCH (a'), /^Error: That is no query: The query ends before it is complete\.$/);
  /* a long answer says how much more there is */
  const many = {
    ...whole,
    nodes: Array.from({ length: 203 }, (_, at) => ({ id: `n${at}`, type: 'Room', name: `${at}` })),
  };
  const all = askedOf(many, 'MATCH (r:Room) RETURN r.name');
  assert.match(foundSaid(all), /\n199\n… and 3 more rows\.$/);
  assert.match(nodesSaid(many, all), /\(id n199\)\n… and 3 more\.$/);
});
