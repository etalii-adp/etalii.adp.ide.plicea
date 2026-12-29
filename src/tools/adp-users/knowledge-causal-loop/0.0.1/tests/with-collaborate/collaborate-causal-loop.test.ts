/* A causal loop diagram shared with others (spec 102, applied to the causal loop diagram): its variables, links and
   loops as objects with ids, a link known by the variables it joins, a variable taken away with its links while another
   links to it, Undo of a loop's type, and a whole collaboration of a host's page with two guests, where every page ends
   with the same diagram. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collaborateOf } from '../../../../../base/collaborate/0.0.1/client/public';
import { Hostings, type Page } from '../../../../../base/collaborate/0.0.1/client/public';
import type { Item } from '../../../../../../core/client/portal/ide/types';
import { removeVariable } from '../../format/operations';
import type { CausalLoopDocument } from '../../document';
import { form } from '../../service/collaborate/collaborate';
import { LOOPS_LINES, loopsDocOf, loopsNeedIds, loopsSharedOf } from '../../service/collaborate/loops-shared-of';
import { loopsOfLine } from '../../service/collaborate/loops-of-line';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { GuestCollaboration } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { linkOf } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { applied, changeOf, Steps } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { Room, settle } from '../../../../../../../test/support/for-tools';
import { nth, present } from '../../../../../../core/platform/present';
import { standIn } from '../../../../../../../test/support/stand-in';

const diagram = (): CausalLoopDocument => ({
  variables: [
    { id: 'a', name: 'Demand', x: 0, y: 0 },
    { id: 'b', name: 'Revenue', x: 100, y: 0 },
    { id: 'c', name: 'Quality', x: 50, y: 100, link: 'elsewhere' },
  ],
  links: [
    { from: 0, to: 1, sign: '+' },
    { from: 1, to: 2, sign: '-', delay: true },
  ],
  loops: [{ id: 'g', name: 'Growth', type: 'R', x: 50, y: 50 }],
});

test('a causal loop diagram is its objects and back, and a variable or loop without an id gets one', () => {
  assert.equal(sharedFormOf('knowledge-causal-loop'), form);
  const shared = loopsSharedOf(diagram());
  assert.deepEqual(loopsDocOf(shared), diagram());
  assert.deepEqual(
    shared.objects.map(object => object.id),
    ['a', 'b', 'c', 'a.b', 'b.c', 'g'],
  );
  for (const object of shared.objects) {
    assert.deepEqual(loopsOfLine(LOOPS_LINES.lineOf(object)), object);
  }
  assert.equal(loopsNeedIds(diagram()), false);
  const bare = diagram();
  delete nth(bare.variables, 1).id;
  delete nth(bare.loops, 0).id;
  assert.equal(loopsNeedIds(bare), true);
  const given = loopsDocOf(loopsSharedOf(bare));
  assert.equal(loopsNeedIds(given), false);
  assert.deepEqual(given.links, diagram().links);
  /* a variable whose id was lost in the text is known again by its name */
  assert.equal(nth(loopsDocOf(loopsSharedOf(bare, shared)).variables, 1).id, 'b');
  /* a link whose id is not the variables it joins is no object */
  assert.equal(loopsOfLine('{"id":"x.y","t":"l","from":"a","to":"b","sign":"+"}'), undefined);
  assert.equal(loopsOfLine('{"id":"a","t":"o","name":"Growth","loop":"Q","x":0,"y":0}'), undefined);
});

test('a moved variable is the only object that changes, and a link to a variable another took away is gone', () => {
  const before = loopsSharedOf(diagram());
  const moved = diagram();
  nth(moved.variables, 2).x = 300;
  assert.deepEqual(
    changeOf(before, loopsSharedOf(moved, before), LOOPS_LINES).set.map(object => object.id),
    ['c'],
  );
  /* one takes Revenue away while another links Quality to it: the link goes too, everywhere */
  const taken = diagram();
  removeVariable(taken, 1);
  const removal = changeOf(before, loopsSharedOf(taken, before), LOOPS_LINES);
  assert.deepEqual(removal.remove.sort(), ['a.b', 'b', 'b.c']);
  const linked = diagram();
  linked.links.push({ from: 2, to: 1, sign: '+' });
  const addition = changeOf(before, loopsSharedOf(linked, before), LOOPS_LINES);
  const both = applied(applied(before, removal, LOOPS_LINES), addition, LOOPS_LINES);
  assert.deepEqual(
    both.objects.map(object => object.id),
    ['a', 'c', 'g'],
  );
  assert.deepEqual(loopsDocOf(both).links, []);
});

test("Undo of a loop's type puts the type back", () => {
  const steps = new Steps(() => 'Ana', LOOPS_LINES);
  const before = loopsSharedOf(diagram());
  const turned = diagram();
  nth(turned.loops, 0).type = 'B';
  const change = changeOf(before, loopsSharedOf(turned, before), LOOPS_LINES);
  steps.did('ana', 'Change', before, change);
  const after = applied(before, change, LOOPS_LINES);
  const taken = steps.undo('ana', after);
  assert.ok('change' in taken);
  assert.equal(nth(loopsDocOf(applied(after, taken.change, LOOPS_LINES)).loops, 0).type, 'R');
});

/* ---- a whole collaboration ---------------------------------------------------------------------------------- */

const ROOT = standIn<Item>({ id: 'root000000', name: 'Atlas Platform', kind: 'structure-solution', parent: null });
const LOOPS = standIn<Item>({ id: 'loop000000', name: 'Dynamics', kind: 'knowledge-causal-loop', parent: ROOT });

function page(start: CausalLoopDocument) {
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
    doc: () => doc as CausalLoopDocument,
  };
}
function guest(room: Room, address: string, name: string) {
  const parts = linkOf(new URL(address).hash);
  assert.ok(!('wrong' in parts));
  const told = { doc: undefined as CausalLoopDocument | undefined, kind: '' };
  const collaboration = new GuestCollaboration(room.join(), parts.host, sharedFormOf, {
    drawing: (shared, identity, kind) => {
      told.doc = kind.docOf(shared) as CausalLoopDocument;
      told.kind = identity.kind;
    },
  });
  collaboration.join(parts.link, name);
  return { collaboration, told };
}
const plain = (doc: CausalLoopDocument | undefined): unknown => JSON.parse(JSON.stringify(doc ?? null));

test('a causal loop diagram is shared: Collaborate is offered on it, its variables get ids once, and every page ends alike', async () => {
  const bare = diagram();
  for (const one of [...bare.variables, ...bare.loops]) {
    delete one.id;
  }
  const host = page(bare);
  const offered = host.collaborate.offer(LOOPS);
  assert.ok(offered && typeof offered === 'object' && 'label' in offered);
  const { link } = await host.hostings.start(LOOPS, { name: 'Peter', access: 'edit' });
  await settle();
  assert.equal(loopsNeedIds(host.doc()), false);
  const ana = guest(host.room, link, 'Ana');
  const bo = guest(host.room, link, 'Bo');
  await settle();
  assert.equal(ana.told.kind, form.fileKind);
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  /* Ana renames Demand while Bo adds a variable linked from Quality and the host turns the loop round */
  const renamed = structuredClone(present(ana.told.doc, 'ana.told.doc'));
  nth(renamed.variables, 0).name = 'Customers';
  ana.collaboration.changed(renamed, 'Change');
  const grown = structuredClone(present(bo.told.doc, 'bo.told.doc'));
  grown.variables.push({ id: 'n1', name: 'Price', x: 0, y: 200 });
  grown.links.push({ from: 2, to: 3, sign: '-' });
  bo.collaboration.changed(grown, 'Change');
  const turned = structuredClone(host.doc());
  nth(turned.loops, 0).type = 'B';
  await present(host.hostings.of(LOOPS), 'host.hostings.of(LOOPS)').collaboration.hostChanged(turned, 'Change');
  await settle();
  assert.deepEqual(
    host.doc().variables.map(variable => variable.name),
    ['Customers', 'Revenue', 'Quality', 'Price'],
  );
  assert.deepEqual(host.doc().links.at(-1), { from: 2, to: 3, sign: '-' });
  assert.equal(nth(host.doc().loops, 0).type, 'B');
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  assert.deepEqual(plain(bo.told.doc), plain(host.doc()));
  /* Bo takes back his own step, and Ana's rename stays */
  bo.collaboration.undo();
  await settle();
  assert.deepEqual(
    host.doc().variables.map(variable => variable.name),
    ['Customers', 'Revenue', 'Quality'],
  );
  assert.equal(host.doc().links.length, 2);
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  await host.hostings.stopAll();
});

test("a scenario's changes of the diagram are shared with it, and a value of a variable it adds stays", () => {
  const doc: CausalLoopDocument = {
    ...diagram(),
    scenarios: [
      {
        id: 's',
        name: 'Stress',
        values: [
          { variable: 'n', pressure: 0.2 },
          { variable: 'gone', pressure: 0.4 },
        ],
        variables: [
          { id: 'n', added: true, name: 'Cost', x: 10, y: 20 },
          { id: 'c', removed: true },
        ],
        links: [
          { from: 'a', to: 'b', sign: '-', delay: true },
          { from: 'n', to: 'a', added: true, sign: '+' },
        ],
        loops: [{ id: 'g', removed: true }],
      },
    ],
    scenario: 's',
  };
  const shared = loopsSharedOf(doc);
  for (const object of shared.objects) {
    assert.deepEqual(loopsOfLine(LOOPS_LINES.lineOf(object)), object);
  }
  const back = loopsDocOf(shared);
  assert.deepEqual(back.scenarios?.[0]?.values, [{ variable: 'n', pressure: 0.2 }]);
  assert.deepEqual(back.scenarios[0].variables, nth(present(doc.scenarios, 'doc.scenarios'), 0).variables);
  assert.deepEqual(back.scenarios[0].links, nth(present(doc.scenarios, 'doc.scenarios'), 0).links);
  assert.deepEqual(back.scenarios[0].loops, nth(present(doc.scenarios, 'doc.scenarios'), 0).loops);
  assert.equal(
    loopsOfLine('{"id":"s","t":"s","name":"S","links":[{"from":"a","to":"b","sign":"x"}]}'),
    undefined,
    'an arrow of a scenario says + or -',
  );
});
