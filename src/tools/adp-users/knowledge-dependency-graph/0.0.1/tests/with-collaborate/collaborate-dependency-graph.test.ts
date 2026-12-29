/* A dependency graph shared with others (spec 102, applied to the dependency graph): its nodes and dependencies as
   objects with ids, a moved node the only object that changes, a dependency on a node another took away kept and
   reported, Undo of a move, a graph from before written once as one of now, and a whole collaboration of a host's page
   with two guests, where every page ends with the same graph. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collaborateOf, Hostings, type Page } from '../../../../../base/collaborate/0.0.1/client/public';
import type { Item } from '../../../../../../core/client/portal/ide/types';
import { findingsOf, moveNode, removeNode } from '../../format/operations';
import type { DependencyDocument } from '../../document';
import {
  DEPENDENCY_LINES,
  dependenciesNeedIds,
  dependencyDocOf,
  dependencyOfLine,
  dependencySharedOf,
} from '../../service/collaborate/objects';
import { ordersOf, sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { GuestCollaboration } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { linkOf } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { applied, changeOf, Steps } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { Room, settle } from '../../../../../../../test/support/for-tools';
import { nth, present } from '../../../../../../core/platform/present';
import { standIn } from '../../../../../../../test/support/stand-in';

const graph = (): DependencyDocument => ({
  elements: [
    { id: 'api', label: 'API gateway', x: 0, row: 0, state: 'doing' },
    { id: 'auth', label: 'Identity service', x: 240, row: 0, owner: 'Ana' },
    { id: 'db', label: 'Database', x: 480, row: 1, link: 'elsewhere' },
  ],
  relations: [
    { id: 'r1', from: 'api', to: 'auth', label: 'verifies tokens with' },
    { id: 'r2', from: 'auth', to: 'db' },
  ],
});
const sharedOf = (doc: DependencyDocument, before?: ReturnType<typeof dependencySharedOf>) =>
  dependencySharedOf(ordersOf, doc, before);

test('a dependency graph is its objects and back, and one whose ids cannot be shared gets new ones', () => {
  assert.equal(sharedFormOf('knowledge-dependency-graph')?.fileKind, 'adp/knowledge-dependency-graph@0.0.1');
  const shared = sharedOf(graph());
  assert.deepEqual(dependencyDocOf(shared), graph());
  assert.deepEqual(
    shared.objects.map(object => object.id),
    ['n.api', 'n.auth', 'n.db', 'd.r1', 'd.r2'],
  );
  for (const object of shared.objects) {
    assert.deepEqual(dependencyOfLine(DEPENDENCY_LINES.lineOf(object)), object);
  }
  assert.equal(dependenciesNeedIds(graph()), false);
  /* a node whose id is held twice, or has a space in it, gets a new one, and what named it by the one with the space
     names it by its new one */
  const odd = graph();
  nth(odd.elements, 1).id = 'identity service';
  nth(odd.relations, 0).to = 'identity service';
  nth(odd.elements, 2).id = 'api';
  assert.equal(dependenciesNeedIds(odd), true);
  const given = dependencyDocOf(sharedOf(odd));
  assert.equal(dependenciesNeedIds(given), false);
  assert.equal(nth(given.relations, 0).to, nth(given.elements, 1).id);
  assert.notEqual(nth(given.elements, 2).id, 'api');
  /* what a graph cannot hold is no object */
  assert.equal(dependencyOfLine('{"id":"n.a","t":"n","order":0,"label":"A","x":0,"row":0.5}'), undefined);
  assert.equal(dependencyOfLine('{"id":"n.a","t":"n","order":0,"label":"A","x":0,"row":0,"state":"late"}'), undefined);
  assert.equal(dependencyOfLine('{"id":"x.a","t":"d","order":0,"from":"a","to":"b"}'), undefined);
});

test('a moved node is the only object that changes, and a dependency on a node another took away stays and is reported', () => {
  const before = sharedOf(graph());
  const moved = graph();
  moveNode(moved, 2, 40, 60);
  assert.deepEqual(
    changeOf(before, sharedOf(moved, before), DEPENDENCY_LINES).set.map(object => object.id),
    ['n.db'],
  );
  /* one takes the database away while another makes the gateway depend on it */
  const taken = graph();
  removeNode(taken, 2);
  const removal = changeOf(before, sharedOf(taken, before), DEPENDENCY_LINES);
  assert.deepEqual(removal.remove.sort(), ['d.r2', 'n.db']);
  const linked = graph();
  linked.relations.push({ id: 'r3', from: 'api', to: 'db' });
  const addition = changeOf(before, sharedOf(linked, before), DEPENDENCY_LINES);
  const both = dependencyDocOf(applied(applied(before, removal, DEPENDENCY_LINES), addition, DEPENDENCY_LINES));
  assert.deepEqual(
    both.relations.map(relation => relation.id),
    ['r1', 'r3'],
  );
  assert.deepEqual(
    findingsOf(both).map(finding => finding.code),
    ['dependencies.dangling-relation'],
  );
});

test('Undo of a move puts the node back where it was', () => {
  const steps = new Steps(() => 'Ana', DEPENDENCY_LINES);
  const before = sharedOf(graph());
  const moved = graph();
  moveNode(moved, 0, 100, 120);
  const change = changeOf(before, sharedOf(moved, before), DEPENDENCY_LINES);
  steps.did('ana', 'Move', before, change);
  const after = applied(before, change, DEPENDENCY_LINES);
  const taken = steps.undo('ana', after);
  assert.ok('change' in taken);
  const back = nth(dependencyDocOf(applied(after, taken.change, DEPENDENCY_LINES)).elements, 0);
  assert.deepEqual([back.x, back.row], [0, 0]);
});

/* ---- a whole collaboration ---------------------------------------------------------------------------------- */

const ROOT = standIn<Item>({ id: 'root000000', name: 'Atlas Platform', kind: 'structure-solution', parent: null });
const GRAPH = standIn<Item>({
  id: 'deps000000',
  name: 'Dependencies',
  kind: 'knowledge-dependency-graph',
  parent: ROOT,
});

function page(start: unknown) {
  const room = new Room();
  let doc: unknown = JSON.parse(JSON.stringify(start));
  const ide: Page = {
    doc: () => doc,
    write: (_item, next) => {
      doc = JSON.parse(JSON.stringify(next));
      return Promise.resolve();
    },
    now: item => item,
    onArrive: () => () => undefined,
    redraw: () => undefined,
    wire: () => room.join(),
    sharedView: () => 'https://example.test/adp/collaborate/',
  };
  const hostings = new Hostings(ide);
  return {
    room,
    hostings,
    collaborate: collaborateOf(hostings, () => undefined),
    doc: () => doc as DependencyDocument,
  };
}
function guest(room: Room, address: string, name: string) {
  const parts = linkOf(new URL(address).hash);
  assert.ok(!('wrong' in parts));
  const told = { doc: undefined as DependencyDocument | undefined, kind: '' };
  const collaboration = new GuestCollaboration(room.join(), parts.host, sharedFormOf, {
    drawing: (shared, identity, kind) => {
      told.doc = kind.docOf(shared) as DependencyDocument;
      told.kind = identity.kind;
    },
  });
  collaboration.join(parts.link, name);
  return { collaboration, told };
}
const plain = (doc: DependencyDocument | undefined): unknown => JSON.parse(JSON.stringify(doc ?? null));

test('a dependency graph from before is shared: it is written once as one of now, and every page ends alike', async () => {
  const host = page({
    nodes: [{ name: 'Goal', state: 'done' }, { name: 'Design' }],
    edges: [[1, 0]],
  });
  const offered = host.collaborate.offer(GRAPH);
  assert.ok(offered && typeof offered === 'object' && 'label' in offered);
  const { link } = await host.hostings.start(GRAPH, { name: 'Peter', access: 'edit' });
  await settle();
  assert.equal(dependenciesNeedIds(host.doc()), false);
  assert.deepEqual(
    host.doc().elements.map(node => node.label),
    ['Goal', 'Design'],
  );
  const ana = guest(host.room, link, 'Ana');
  const bo = guest(host.room, link, 'Bo');
  await settle();
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  /* Ana renames the goal while Bo adds a node the design depends on and the host moves the design a row down */
  const renamed = structuredClone(present(ana.told.doc, 'ana.told.doc'));
  nth(renamed.elements, 0).label = 'Agree on the goal';
  ana.collaboration.changed(renamed, 'Change');
  const grown = structuredClone(present(bo.told.doc, 'bo.told.doc'));
  grown.elements.push({ id: 'research', label: 'Research', x: 480, row: 1 });
  grown.relations.push({ id: 'r9', from: nth(grown.elements, 1).id, to: 'research' });
  bo.collaboration.changed(grown, 'Change');
  const moved = structuredClone(host.doc());
  nth(moved.elements, 1).row = 1;
  await present(host.hostings.of(GRAPH), 'host.hostings.of(GRAPH)').collaboration.hostChanged(moved, 'Change');
  await settle();
  assert.deepEqual(
    host.doc().elements.map(node => [node.label, node.row]),
    [
      ['Agree on the goal', 0],
      ['Design', 1],
      ['Research', 1],
    ],
  );
  assert.equal(host.doc().relations.length, 2);
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  assert.deepEqual(plain(bo.told.doc), plain(host.doc()));
  /* Bo takes back his own step, and Ana's rename stays */
  bo.collaboration.undo();
  await settle();
  assert.deepEqual(
    host.doc().elements.map(node => node.label),
    ['Agree on the goal', 'Design'],
  );
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  await host.hostings.stopAll();
});
