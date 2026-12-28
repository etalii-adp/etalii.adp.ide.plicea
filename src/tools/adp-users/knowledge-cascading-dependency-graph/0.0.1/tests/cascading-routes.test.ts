/* The route of a dependency's line: the four of Scribbles, kept in the file and in a shared graph, changed in the
   Properties' way and by the agent, and drawn by Scribbles' routes from the facing sides of the two boxes. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readCascading, writeCascading } from '../disk/disk';
import { ROUTES } from '../disk/values';
import { ROUTES as SCRIBBLES_ROUTES } from '../../../knowledge-scribbles/0.0.1/client/public';
import { cascadingDocOf, cascadingOfLine, cascadingSharedOf, lineOfCascading } from '../service/collaborate/objects';
import { agent } from '../service/agent/agent';
import { setRoute } from '../client/operations';
import { laidOut, routedLine } from '../client/layout';
import type { CascadingDocument } from '../document';
import { nth, present } from '../../../../../core/platform/present';

const IDENTITY = { header: [], id: 'g1', name: 'Grid', kind: 'adp/knowledge-cascading-dependency-graph@0.0.1' };
const graph = (): CascadingDocument => ({
  elements: [
    { id: 'a', name: 'A', x: 0, y: 0, knockout: 25 },
    { id: 'b', name: 'B', x: 300, y: 200, knockout: 25 },
  ],
  dependencies: [
    { id: 'd1', from: 'a', to: 'b', route: 'curve' },
    { id: 'd2', from: 'b', to: 'a' },
  ],
});
const ordersOf = (ids: readonly string[]): number[] => ids.map((_, at) => at + 1);

test('the routes are the ones Scribbles draws a connection line along', () => {
  assert.deepEqual([...ROUTES], [...SCRIBBLES_ROUTES]);
});

test('a route is kept in the file, straight as none, and one that is no route is refused with its line', () => {
  const text = writeCascading(IDENTITY, graph());
  assert.match(text, /- \{ id: d1, from: a, to: b, route: curve \}\n/);
  assert.match(text, /- \{ id: d2, from: b, to: a \}\n/);
  const read = readCascading(text);
  assert.ok(!('error' in read));
  assert.deepEqual(read.graph, graph());
  const straight = readCascading(text.replace('route: curve', 'route: straight'));
  assert.ok(!('error' in straight) && nth(straight.graph.dependencies, 0).route === undefined);
  const wrong = readCascading(text.replace('route: curve', 'route: wavy'));
  assert.ok('error' in wrong);
  assert.match(wrong.error, /^Line \d+: Its route is "wavy", and is straight, curve, angled, rounded\.$/);
});

test('a route is shared with its dependency, and a line with no route of the graph is refused', () => {
  const shared = cascadingSharedOf(ordersOf, graph());
  assert.deepEqual(cascadingDocOf(shared), graph());
  const line = lineOfCascading(
    present(
      shared.objects.find(one => one.id === 'd.d1'),
      "shared.objects.find(one => one.id === 'd.d1')",
    ),
  );
  assert.ok(cascadingOfLine(line));
  assert.equal(cascadingOfLine(line.replace('"curve"', '"wavy"')), undefined);
  assert.equal(cascadingOfLine(line.replace('"curve"', '"straight"')), undefined, 'straight is shared as none');
});

test('the route of several dependencies changes at once, straight taking it away', () => {
  const doc = graph();
  setRoute(doc, [0, 1], 'angled');
  assert.deepEqual(
    doc.dependencies.map(one => one.route),
    ['angled', 'angled'],
  );
  setRoute(doc, [0], 'straight');
  assert.ok(!('route' in nth(doc.dependencies, 0)));
});

test('the agent draws dependencies along a route, all or by id, and refuses a route it does not know', () => {
  const doc = { identity: IDENTITY, graph: graph() };
  const run = (name: string, args: Record<string, unknown>) =>
    present(
      agent.functions.find(fn => fn.name === name),
      'agent.functions.find(fn => fn.name === name)',
    ).run(doc, args);
  const all = run('route_dependencies', { route: 'rounded', all: true });
  assert.deepEqual(
    present(all.document, 'all.document').graph.dependencies.map(one => one.route),
    ['rounded', 'rounded'],
  );
  assert.match(all.said, /lines of 2 dependencies are drawn rounded/);
  const one = run('route_dependencies', { route: 'straight', dependencies: ['d1'] });
  assert.equal(nth(present(one.document, 'one.document').graph.dependencies, 0).route, undefined);
  assert.throws(
    () => run('route_dependencies', { route: 'wavy', all: true }),
    /one of straight, curve, angled, rounded/,
  );
  assert.throws(() => run('route_dependencies', { route: 'curve' }), /not both/);
  assert.throws(() => run('route_dependencies', { route: 'curve', all: 'yes' }), /true or false/);
  const bare = { identity: IDENTITY, graph: { ...graph(), dependencies: [] } };
  const adds = (args: Record<string, unknown>) =>
    present(
      agent.functions.find(fn => fn.name === 'add_dependency'),
      "agent.functions.find(fn => fn.name === 'add_dependency')",
    ).run(bare, args);
  assert.equal(
    nth(
      present(
        adds({ from: 'a', to: 'b', route: 'angled' }).document,
        "adds({ from: 'a', to: 'b', route: 'angled' }).document",
      ).graph.dependencies,
      0,
    ).route,
    'angled',
  );
  assert.throws(() => adds({ from: 'b', to: 'a', route: 3 }), /route is a text/);
});

test('a routed line leaves the side of its box that faces the other box, and comes to the facing side of that one', () => {
  const [from, to] = [
    { x: 0, y: 0 },
    { x: 400, y: 0 },
  ];
  /* 150 by 110 boxes side by side: the line leaves the right side's middle and arrives at the left side's middle */
  for (const route of ['curve', 'angled', 'rounded'] as const) {
    const line = routedLine(from, to, 0, route);
    assert.deepEqual(line.start, { x: 150, y: 55 }, route);
    assert.deepEqual(line.end, { x: 398, y: 55 }, route);
  }
  /* angled between boxes that are apart both ways turns at right angles */
  const angled = routedLine(from, { x: 400, y: 300 }, 0, 'angled');
  assert.match(angled.d, /^M[\d. ]+(L[\d. ]+){2,}$/);
  assert.ok(angled.bounds.width > 0 && angled.bounds.height > 0);
  /* two elements that depend on each other: their curves leave and arrive apart */
  const { lines } = laidOut({
    ...graph(),
    dependencies: graph().dependencies.map(one => ({ ...one, route: 'curve' as const })),
  });
  assert.notDeepEqual(present(lines[0], 'lines[0]').start, present(lines[1], 'lines[1]').end);
  /* straight keeps the line it always was */
  assert.match(routedLine(from, to, 0).d, /^M[\d. ]+Q/);
});
