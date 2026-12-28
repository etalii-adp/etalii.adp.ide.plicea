/* A Sankey diagram shared with others (spec 102, applied to the Sankey diagram): its nodes, its flows and the keys of
   the whole diagram as objects with ids, a flow whose value changed the only object that changes, a flow to a node
   another took away kept and reported, and a whole collaboration of a host's page with two guests, where every page
   ends with the same diagram. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collaborateOf, Hostings, type Page } from '../../../../../base/collaborate/0.0.1/client/public';
import type { Item } from '../../../../../../core/client/portal/ide/types';
import { findingsOf } from '../../format/arranging/thickness-and-findings';
import { nodeOf, removeElements } from '../../format/operations';
import type { SankeyDocument } from '../../document';
import {
  SANKEY_LINES,
  sankeyDocOf,
  sankeyNeedsIds,
  sankeyOfLine,
  sankeySharedOf,
} from '../../service/collaborate/objects';
import { ordersOf, sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { GuestCollaboration } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { linkOf } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { applied, changeOf } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { Room, settle } from '../../../../../../../test/support/for-tools';
import { nth, present } from '../../../../../../core/platform/present';
import { standIn } from '../../../../../../../test/support/stand-in';

const diagram = (): SankeyDocument => ({
  sankey: 1,
  format: '€{value}k',
  'flow-color': 'source',
  nodes: [
    { id: 'income', name: 'Income', color: 'green' },
    { id: 'tax', name: 'Tax', color: 'red', note: 'a quarter' },
    { id: 'net', name: 'Net income', column: 2 },
    { id: 'rent', name: 'Rent' },
  ],
  flows: [
    { id: 'f1', from: 'income', to: 'tax', value: 20 },
    { id: 'f2', from: 'income', to: 'net', value: 60, step: 5 },
    { id: 'f3', from: 'net', to: 'rent', value: 25, description: 'the flat' },
  ],
});
const sharedOf = (doc: SankeyDocument, before?: ReturnType<typeof sankeySharedOf>) =>
  sankeySharedOf(ordersOf, doc, before);

test('a Sankey diagram is its objects and back, and one whose ids cannot be shared gets new ones', () => {
  assert.equal(sharedFormOf('process-sankey')?.fileKind, 'adp/process-sankey@0.0.1');
  const shared = sharedOf(diagram());
  assert.deepEqual(sankeyDocOf(shared), diagram());
  for (const object of shared.objects) {
    assert.deepEqual(sankeyOfLine(SANKEY_LINES.lineOf(object)), object);
  }
  assert.equal(sankeyNeedsIds(diagram()), false);
  const odd = diagram();
  nth(odd.nodes, 2).id = 'net income';
  nth(odd.flows, 1).to = 'net income';
  nth(odd.flows, 2).from = 'net income';
  nth(odd.flows, 2).id = 'f1';
  assert.equal(sankeyNeedsIds(odd), true);
  const given = sankeyDocOf(sharedOf(odd));
  assert.equal(sankeyNeedsIds(given), false);
  assert.deepEqual(
    [nth(given.flows, 1).to, nth(given.flows, 2).from],
    [nth(given.nodes, 2).id, nth(given.nodes, 2).id],
  );
  assert.deepEqual(findingsOf(given), []);
  assert.equal(sankeyOfLine('{"id":"n.a","t":"n","order":0}'), undefined);
  assert.equal(sankeyOfLine('{"id":"f.a","t":"f","order":0,"from":"a","to":"b","value":"much"}'), undefined);
  assert.equal(sankeyOfLine('{"id":"d.other","t":"d","order":0,"sankey":1}'), undefined);
});

test('a flow whose value changed is the only object that changes, and a flow to a node another took away is reported', () => {
  const before = sharedOf(diagram());
  const valued = diagram();
  nth(valued.flows, 1).value = 65;
  assert.deepEqual(
    changeOf(before, sharedOf(valued, before), SANKEY_LINES).set.map(object => object.id),
    ['f.f2'],
  );
  const thick = diagram();
  thick.thickness = 2;
  assert.deepEqual(
    changeOf(before, sharedOf(thick, before), SANKEY_LINES).set.map(object => object.id),
    ['d.diagram'],
  );
  const taken = diagram();
  removeElements(taken, [`n.${nodeOf(taken, 'rent')}`]);
  const removal = changeOf(before, sharedOf(taken, before), SANKEY_LINES);
  assert.deepEqual(removal.remove.sort(), ['f.f3', 'n.rent']);
  const linked = diagram();
  linked.flows.push({ id: 'f4', from: 'tax', to: 'rent', value: 2 });
  const addition = changeOf(before, sharedOf(linked, before), SANKEY_LINES);
  const both = sankeyDocOf(applied(applied(before, removal, SANKEY_LINES), addition, SANKEY_LINES));
  assert.deepEqual(
    findingsOf(both).map(finding => finding.code),
    ['sankey.dangling-flow'],
  );
});

/* ---- a whole collaboration ---------------------------------------------------------------------------------- */

const ROOT = standIn<Item>({ id: 'root000000', name: 'Atlas Platform', kind: 'structure-solution', parent: null });
const FLOWS = standIn<Item>({ id: 'flow000000', name: 'Budget', kind: 'process-sankey', parent: ROOT });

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
  return { room, hostings, collaborate: collaborateOf(hostings, () => undefined), doc: () => doc as SankeyDocument };
}
function guest(room: Room, address: string, name: string) {
  const parts = linkOf(new URL(address).hash);
  assert.ok(!('wrong' in parts));
  const told = { doc: undefined as SankeyDocument | undefined };
  const collaboration = new GuestCollaboration(room.join(), parts.host, sharedFormOf, {
    drawing: (shared, _identity, kind) => {
      told.doc = kind.docOf(shared) as SankeyDocument;
    },
  });
  collaboration.join(parts.link, name);
  return { collaboration, told };
}
const plain = (doc: SankeyDocument | undefined): unknown => JSON.parse(JSON.stringify(doc ?? null));

test('a Sankey diagram is shared: two guests and the host change it at once, and every page ends alike', async () => {
  const host = page(diagram());
  const { link } = await host.hostings.start(FLOWS, { name: 'Peter', access: 'edit' });
  await settle();
  const ana = guest(host.room, link, 'Ana');
  const bo = guest(host.room, link, 'Bo');
  await settle();
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  /* Ana raises a flow while Bo adds a node with a flow to it and the host writes values another way */
  const raised = structuredClone(present(ana.told.doc, 'ana.told.doc'));
  nth(raised.flows, 0).value = 22;
  ana.collaboration.changed(raised, 'Change');
  const grown = structuredClone(present(bo.told.doc, 'bo.told.doc'));
  grown.nodes.push({ id: 'food', name: 'Food' });
  grown.flows.push({ id: 'f4', from: 'net', to: 'food', value: 15 });
  bo.collaboration.changed(grown, 'Change');
  const written = structuredClone(host.doc());
  written.format = '{value} EUR';
  await present(host.hostings.of(FLOWS), 'host.hostings.of(FLOWS)').collaboration.hostChanged(written, 'Change');
  await settle();
  assert.deepEqual(
    host.doc().nodes.map(node => node.name),
    ['Income', 'Tax', 'Net income', 'Rent', 'Food'],
  );
  assert.deepEqual(
    [nth(host.doc().flows, 0).value, host.doc().flows.length, host.doc().format],
    [22, 4, '{value} EUR'],
  );
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  assert.deepEqual(plain(bo.told.doc), plain(host.doc()));
  bo.collaboration.undo();
  await settle();
  assert.ok(!host.doc().nodes.some(node => node.id === 'food'));
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  await host.hostings.stopAll();
});
