/* SNMP devices shared with others (spec 102): each device, watched value and setting an object of its own, and a whole
   collaboration of a host's page with a guest, who sets a value and takes it back while the host watches another. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Hostings, type Page } from '../../../../../base/collaborate/0.0.1/client/public';
import { ordersOf, sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import type { Item } from '../../../../../../core/client/portal/ide/types';
import { GuestCollaboration, linkOf } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { changeOf } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { Room, settle } from '../../../../../../../test/support/for-tools';
import type { SnmpDocument } from '../../document';
import { docOf, lines, needsIds, sharedOf } from '../../format/sharing';
import { standIn } from '../../../../../../../test/support/stand-in';
import { nth } from '../../../../../../core/platform/present';

const NAME = '1.3.6.1.2.1.1.5.0';
const devices = (): SnmpDocument => ({
  snmp: 1,
  devices: [
    { id: 'core', name: 'Core switch', host: '192.0.2.10', community: 'public' },
    { id: 'edge', name: 'Edge router', host: '192.0.2.1', version: '3', user: 'reader' },
  ],
  watches: [{ id: 'uptime', device: 'core', oid: '1.3.6.1.2.1.1.3.0', name: 'Running for' }],
  settings: [{ id: 'place', device: 'core', oid: '1.3.6.1.2.1.1.6.0', type: 'text', value: 'Control room' }],
});

test('a document is its devices, watched values and settings and back, and one that changes is the one object that does', () => {
  const shared = sharedOf(ordersOf, devices());
  assert.deepEqual(docOf(shared), devices());
  assert.deepEqual(
    shared.objects.map(one => one.id),
    ['d.snmp', 'n.core', 'n.edge', 'w.uptime', 's.place'],
  );
  for (const one of shared.objects) {
    assert.deepEqual(lines.objectOf(lines.lineOf(one)), one);
  }
  const next = structuredClone(devices()) as { settings: Array<{ value: string }> };
  nth(next.settings, 0).value = 'Riverside';
  const change = changeOf(shared, sharedOf(ordersOf, next as never, shared), lines);
  assert.deepEqual(
    change.set.map(one => one.id),
    ['s.place'],
  );
  /* what a guest sends is read before it is taken in */
  assert.equal(
    lines.objectOf('{"id":"s.x","t":"s","order":1,"device":"core","oid":"no number","type":"text"}'),
    undefined,
  );
  assert.equal(lines.objectOf('{"id":"n.x","t":"n","order":1,"name":"A","host":"a","password":"secret"}'), undefined);
  assert.equal(needsIds(devices()), false);
});

test('a guest sets a value and takes it back, and what the host adds meanwhile stays', async () => {
  const item = standIn<Item>({ id: 'devices0001', name: 'Network devices', kind: 'network-snmp', parent: null });
  let doc: unknown = devices();
  const room = new Room();
  const page: Page = {
    doc: () => doc,
    write: (_, next) => {
      doc = JSON.parse(JSON.stringify(next));
      return Promise.resolve();
    },
    now: one => (one.id === item.id ? item : undefined),
    byId: id => (id === item.id ? item : undefined),
    onArrive: () => () => undefined,
    redraw: () => undefined,
    wire: () => room.join(),
    sharedView: () => 'https://example.test/adp/collaborate/',
    children: one => one.children,
  };
  const hostings = new Hostings(page);
  const { link } = await hostings.start(item, { name: 'Host', access: 'edit' });
  await settle();
  const parts = linkOf(new URL(link).hash);
  assert.ok(!('wrong' in parts));
  let told: unknown;
  const guest = new GuestCollaboration(room.join(), parts.host, sharedFormOf, {
    items: () => undefined,
    drawing: (shared, _, form) => void (told = form.docOf(shared)),
  });
  guest.join(parts.link, 'Ana');
  await settle();
  assert.deepEqual(told, devices());

  const set = structuredClone(told) as { settings: object[] };
  set.settings.push({ id: 'name', device: 'core', oid: NAME, type: 'text', value: 'core-1' });
  guest.changed(set, 'Set sysName.0', item.id);
  await settle();
  const held = (): SnmpDocument => doc as SnmpDocument;
  assert.equal(held().settings?.find(one => one.oid === NAME)?.value, 'core-1');

  const more = structuredClone(doc) as { watches: object[] };
  more.watches.push({ id: 'received', device: 'core', oid: '1.3.6.1.2.1.2.2.1.10.1', name: 'Received', as: 'rate' });
  const hosting = hostings.of(item);
  assert.ok(hosting);
  await hosting.collaboration.hostChanged(more, 'Watch');
  await settle();
  assert.equal(told.watches?.length, 2);
  guest.undo(false, item.id);
  await settle();
  assert.equal(held().settings?.length, 1);
  assert.equal(held().watches?.length, 2);
  await hostings.stopAll();
});
