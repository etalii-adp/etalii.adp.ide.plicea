/* An organization structure shared with others (spec 102, applied to the org chart): its units and lines as objects
   with ids, a unit moved under another the only object that changes, a line to a unit another took away kept and
   reported, and a whole collaboration of a host's page with two guests, where every page ends with the same chart. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collaborateOf, Hostings, type Page } from '../../../../../base/collaborate/0.0.1/client/public';
import type { Item } from '../../../../../../core/client/portal/ide/types';
import { findingsOf } from '../../format/folds-lines-and-findings';
import { moveUnder, removeUnit, unitOf } from '../../format/operations';
import type { OrgDocument } from '../../document';
import { ORG_LINES, orgDocOf, orgNeedsIds, orgOfLine, orgSharedOf } from '../../service/collaborate/objects';
import { ordersOf, sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { GuestCollaboration } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { linkOf } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { applied, changeOf } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { Room, settle } from '../../../../../../../test/support/for-tools';
import { nth, present } from '../../../../../../core/platform/present';
import { standIn } from '../../../../../../../test/support/stand-in';

const chart = (): OrgDocument => ({
  units: [
    { id: 'acme', name: 'Acme', type: 'organization', lead: 'Ada' },
    { id: 'eng', name: 'Engineering', type: 'department', parent: 'acme' },
    { id: 'ops', name: 'Operations', type: 'department', parent: 'acme', folded: true },
    { id: 'ana', name: 'Ana', type: 'person', parent: 'eng', role: 'Engineer' },
  ],
  lines: [{ id: 'l1', from: 'ana', to: 'ops', type: 'dotted', label: 'advises' }],
});
const sharedOf = (doc: OrgDocument, before?: ReturnType<typeof orgSharedOf>) => orgSharedOf(ordersOf, doc, before);

test('an organization structure is its objects and back, and one whose ids cannot be shared gets new ones', () => {
  assert.equal(sharedFormOf('knowledge-org-structure')?.fileKind, 'adp/knowledge-org-structure@0.0.1');
  const shared = sharedOf(chart());
  assert.deepEqual(orgDocOf(shared), chart());
  for (const object of shared.objects) {
    assert.deepEqual(orgOfLine(ORG_LINES.lineOf(object)), object);
  }
  assert.equal(orgNeedsIds(chart()), false);
  const odd = chart();
  nth(odd.units, 1).id = 'eng team';
  nth(odd.units, 3).parent = 'eng team';
  assert.equal(orgNeedsIds(odd), true);
  const given = orgDocOf(sharedOf(odd));
  assert.equal(orgNeedsIds(given), false);
  assert.equal(nth(given.units, 3).parent, nth(given.units, 1).id);
  assert.equal(orgOfLine('{"id":"u.a","t":"u","order":0,"name":"A","type":"boss"}'), undefined);
  assert.equal(orgOfLine('{"id":"l.a","t":"l","order":0,"from":"a","to":"b","type":"likes"}'), undefined);
});

test('a unit moved under another is the only object that changes, and a line to a unit another took away is reported', () => {
  const before = sharedOf(chart());
  const moved = chart();
  moveUnder(moved, unitOf(moved, 'ana'), unitOf(moved, 'acme'));
  const change = changeOf(before, sharedOf(moved, before), ORG_LINES);
  assert.deepEqual(
    change.set.map(object => object.id),
    ['u.ana'],
  );
  const taken = chart();
  removeUnit(taken, unitOf(taken, 'ops'));
  const removal = changeOf(before, sharedOf(taken, before), ORG_LINES);
  assert.deepEqual(removal.remove.sort(), ['l.l1', 'u.ops']);
  const linked = chart();
  linked.lines.push({ id: 'l2', from: 'eng', to: 'ops', type: 'works-with' });
  const addition = changeOf(before, sharedOf(linked, before), ORG_LINES);
  const both = orgDocOf(applied(applied(before, removal, ORG_LINES), addition, ORG_LINES));
  assert.deepEqual(
    findingsOf(both).map(finding => finding.code),
    ['org.dangling-line'],
  );
});

/* ---- a whole collaboration ---------------------------------------------------------------------------------- */

const ROOT = standIn<Item>({ id: 'root000000', name: 'Atlas Platform', kind: 'structure-solution', parent: null });
const CHART = standIn<Item>({ id: 'orgs000000', name: 'Organization', kind: 'knowledge-org-structure', parent: ROOT });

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
  return { room, hostings, collaborate: collaborateOf(hostings, () => undefined), doc: () => doc as OrgDocument };
}
function guest(room: Room, address: string, name: string) {
  const parts = linkOf(new URL(address).hash);
  assert.ok(!('wrong' in parts));
  const told = { doc: undefined as OrgDocument | undefined };
  const collaboration = new GuestCollaboration(room.join(), parts.host, sharedFormOf, {
    drawing: (shared, _identity, kind) => {
      told.doc = kind.docOf(shared) as OrgDocument;
    },
  });
  collaboration.join(parts.link, name);
  return { collaboration, told };
}
const plain = (doc: OrgDocument | undefined): unknown => JSON.parse(JSON.stringify(doc ?? null));

test('an organization structure is shared: two guests and the host change it at once, and every page ends alike', async () => {
  const host = page(chart());
  const { link } = await host.hostings.start(CHART, { name: 'Peter', access: 'edit' });
  await settle();
  const ana = guest(host.room, link, 'Ana');
  const bo = guest(host.room, link, 'Bo');
  await settle();
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  /* Ana renames Engineering while Bo adds a team under Operations and the host makes Ana a member of a new committee */
  const renamed = structuredClone(present(ana.told.doc, 'ana.told.doc'));
  nth(renamed.units, 1).name = 'R&D';
  ana.collaboration.changed(renamed, 'Change');
  const grown = structuredClone(present(bo.told.doc, 'bo.told.doc'));
  grown.units.push({ id: 'support', name: 'Support', type: 'team', parent: 'ops' });
  bo.collaboration.changed(grown, 'Change');
  const joined = structuredClone(host.doc());
  joined.units.push({ id: 'board', name: 'Board', type: 'committee' });
  joined.lines.push({ id: 'm1', from: 'ana', to: 'board', type: 'member' });
  await present(host.hostings.of(CHART), 'host.hostings.of(CHART)').collaboration.hostChanged(joined, 'Change');
  await settle();
  assert.deepEqual(
    host
      .doc()
      .units.map(unit => unit.name)
      .sort(),
    ['Acme', 'Ana', 'Board', 'Operations', 'R&D', 'Support'],
  );
  assert.equal(host.doc().lines.length, 2);
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  assert.deepEqual(plain(bo.told.doc), plain(host.doc()));
  bo.collaboration.undo();
  await settle();
  assert.ok(!host.doc().units.some(unit => unit.id === 'support'));
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  await host.hostings.stopAll();
});
