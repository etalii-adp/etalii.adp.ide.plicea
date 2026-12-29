/* A collaboration between a host and guests, without pages (spec 102, phase 1): joining by a link, the drawing changed
   at the host alone and sent to everyone, Undo of one's own steps, links that end and expire, wrong codes answered
   later each time, a look-only guest refused at the host, and a disconnected guest kept out (FR-011, FR-012, FR-017
   to FR-025, FR-030 to FR-032, FR-035, FR-047). */
import '../../../../../../test/support/with-test-tools';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DocumentIdentity } from '../../../../../core/platform/adp-file';
import type { TestNote, TestNoteDocument } from '../../../../../../test/support/tools/test-note/0.0.1/document';
import { GuestCollaboration } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import { form as noteForm } from '../../../../../../test/support/tools/test-note/0.0.1/service/collaborate/collaborate';
import { HostCollaboration, MOST_GUESTS } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import type { Participant, RefusedCode } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import { Room, settle } from '../../../../../../test/support/for-tools';
import { sharedFormOf } from '../service/forms';
import { nth, present } from '../../../../../core/platform/present';

const IDENTITY: DocumentIdentity = {
  header: [],
  id: 'sket0000',
  name: 'Sketch',
  kind: 'adp/test-note@0.0.1',
};
const shape = (id: string, x = 0): TestNote => ({ id, text: `at ${x}` });
const ids = (drawing?: TestNoteDocument): string[] => (drawing?.objects ?? []).map(object => object.id).sort();
const xOf = (drawing: TestNoteDocument | undefined, id: string): number =>
  Number((drawing?.objects.find(object => object.id === id) as TestNote).text.slice(3));

/* a host with a drawing in memory, whose clock a test moves on, and whose waits pass at once */
async function hosting(objects: TestNote[] = [shape('aaaaaaaaaa')]) {
  const room = new Room();
  let drawing: TestNoteDocument = { objects };
  let clock = 1_000_000;
  const waited: number[] = [];
  const writes: TestNoteDocument[] = [];
  const wire = room.join();
  const host = HostCollaboration.open(
    wire,
    {
      form: noteForm,
      drawing: () => ({ identity: IDENTITY, drawing }),
      write: next => {
        drawing = next as TestNoteDocument;
        writes.push(next as TestNoteDocument);
        return Promise.resolve();
      },
      trail: () => [
        { name: 'Atlas Platform', kind: 'structure-solution' },
        { name: 'Sketch', kind: 'test-note' },
      ],
      now: () => clock,
      wait: ms => {
        waited.push(ms);
        return Promise.resolve();
      },
    },
    'Peter',
  );
  await host.ready;
  return {
    room,
    host,
    wire,
    drawing: () => drawing,
    writes,
    waited,
    later: (ms: number) => void (clock += ms),
  };
}

/* a guest that joins by a link, with what it was told */
function guest(room: Room, host: HostCollaboration, link: string, name = 'Ana', user?: string) {
  const wire = room.join(user);
  const told = {
    drawing: undefined as TestNoteDocument | undefined,
    roster: [] as readonly Participant[],
    refused: [] as Array<{ code: RefusedCode; message: string }>,
    ended: [] as string[],
    labels: { undo: '', redo: '' },
    trail: [] as string[],
  };
  const collaboration = new GuestCollaboration(wire, host.hostKey, sharedFormOf, {
    drawing: drawing => void (told.drawing = drawing as TestNoteDocument),
    roster: participants => void (told.roster = participants),
    refused: (code, message) => void told.refused.push({ code, message }),
    ended: why => void told.ended.push(why),
    labels: labels => void (told.labels = labels),
    trail: trail => void (told.trail = trail.map(crumb => crumb.name)),
  });
  collaboration.join(link, name);
  return { wire: wire, collaboration, told };
}

test('a guest that joins by a link gets the drawing, the breadcrumb and the others, and the host sees it join', async () => {
  const { room, host } = await hosting();
  const link = host.addLink();
  const ana = guest(room, host, link.code);
  await settle();
  assert.deepEqual(ids(ana.told.drawing), ['aaaaaaaaaa']);
  assert.deepEqual(ana.told.trail, ['Atlas Platform', 'Sketch']);
  assert.deepEqual(
    ana.told.roster.map(one => [one.name, one.access]),
    [
      ['Peter', 'host'],
      ['Ana', 'edit'],
    ],
  );
  assert.equal(host.roster().length, 2);
  assert.notDeepEqual(nth(host.roster(), 0).avatar, nth(host.roster(), 1).avatar);
});

test("a guest's change is carried out at the host, written, and sent to everyone; the host's change reaches the guests", async () => {
  const { room, host, drawing, writes } = await hosting();
  const link = host.addLink();
  const ana = guest(room, host, link.code);
  const bo = guest(room, host, link.code, 'Bo');
  await settle();
  ana.collaboration.changed(
    { objects: [...present(ana.collaboration.shown(), 'ana.collaboration.shown()').objects, shape('bbbbbbbbbb', 50)] },
    'Shape',
  );
  /* it shows at once at the guest that drew it */
  assert.deepEqual(ids(ana.told.drawing), ['aaaaaaaaaa', 'bbbbbbbbbb']);
  await settle();
  assert.deepEqual(ids(drawing()), ['aaaaaaaaaa', 'bbbbbbbbbb']);
  assert.equal(writes.length, 1);
  assert.deepEqual(ids(bo.told.drawing), ['aaaaaaaaaa', 'bbbbbbbbbb']);
  await host.hostChanged(
    { objects: drawing().objects.map(o => (o.id === 'aaaaaaaaaa' ? shape('aaaaaaaaaa', 99) : o)) },
    'Move',
  );
  await settle();
  assert.equal(xOf(ana.told.drawing, 'aaaaaaaaaa'), 99);
  assert.equal(xOf(bo.told.drawing, 'aaaaaaaaaa'), 99);
});

test('two changes of one property at once end alike everywhere: the one that reached the host last', async () => {
  const { room, host, drawing } = await hosting();
  const link = host.addLink();
  const ana = guest(room, host, link.code);
  const bo = guest(room, host, link.code, 'Bo');
  await settle();
  ana.collaboration.changed({ objects: [shape('aaaaaaaaaa', 10)] }, 'Move');
  bo.collaboration.changed({ objects: [shape('aaaaaaaaaa', 20)] }, 'Move');
  await settle();
  const final = xOf(drawing(), 'aaaaaaaaaa');
  assert.equal(xOf(ana.told.drawing, 'aaaaaaaaaa'), final);
  assert.equal(xOf(bo.told.drawing, 'aaaaaaaaaa'), final);
});

test("each participant undoes its own steps, at the host, and the others' work stays", async () => {
  const { room, host, drawing } = await hosting();
  const link = host.addLink();
  const ana = guest(room, host, link.code);
  await settle();
  ana.collaboration.changed(
    { objects: [...present(ana.collaboration.shown(), 'ana.collaboration.shown()').objects, shape('ssssssssss', 5)] },
    'Stroke',
  );
  await settle();
  await host.hostChanged(
    { objects: drawing().objects.map(o => (o.id === 'aaaaaaaaaa' ? shape('aaaaaaaaaa', 80) : o)) },
    'Move',
  );
  await settle();
  assert.deepEqual(ana.told.labels, { undo: 'Stroke', redo: '' });
  assert.deepEqual(host.hostLabels(), { undo: 'Move', redo: '' });
  ana.collaboration.undo();
  await settle();
  assert.deepEqual(ids(drawing()), ['aaaaaaaaaa']);
  assert.equal(xOf(drawing(), 'aaaaaaaaaa'), 80);
  assert.deepEqual(ids(ana.told.drawing), ['aaaaaaaaaa']);
  assert.deepEqual(ana.told.labels, { undo: '', redo: 'Stroke' });
  ana.collaboration.undo(true);
  await settle();
  assert.deepEqual(ids(drawing()), ['aaaaaaaaaa', 'ssssssssss']);
  assert.equal(await host.hostUndo(), undefined);
  assert.equal(xOf(drawing(), 'aaaaaaaaaa'), 0);
  assert.deepEqual(ids(drawing()), ['aaaaaaaaaa', 'ssssssssss']);
});

test('a guest that may only look has its changes and its Undo refused at the host, whatever its page sends', async () => {
  const { room, host, drawing, writes } = await hosting();
  const link = host.addLink('look');
  const ana = guest(room, host, link.code);
  await settle();
  ana.collaboration.changed({ objects: [] }, 'Delete');
  await settle();
  assert.deepEqual(ids(drawing()), ['aaaaaaaaaa']);
  assert.equal(writes.length, 0);
  assert.deepEqual(
    ana.told.refused.map(one => one.code),
    ['look'],
  );
  /* the guest's page shows the host's drawing again */
  assert.deepEqual(ids(ana.told.drawing), ['aaaaaaaaaa']);
  ana.collaboration.undo();
  await settle();
  assert.deepEqual(
    ana.told.refused.map(one => one.code),
    ['look', 'look'],
  );
  /* access given, and taken again */
  host.setAccess(nth(host.roster(), 1).id, 'edit');
  await settle();
  ana.collaboration.changed({ objects: [] }, 'Delete');
  await settle();
  assert.deepEqual(ids(drawing()), []);
});

test('what is not a message of the protocol, or names what is not the drawing, is dropped or refused, and changes nothing', async () => {
  const { room, host, drawing, writes, wire } = await hosting();
  const link = host.addLink();
  const ana = guest(room, host, link.code);
  await settle();
  for (const message of [
    { v: 1, t: 'read', item: 'other0000' },
    { v: 1, t: 'patch', id: 1, patch: { set: ['  - { id: x, type: rocket, order: 1 }'], remove: [], label: 'X' } },
    { v: 1, t: 'patch', id: 2, patch: { set: [], remove: [], label: 'X' }, item: 'other0000' },
    'undo',
    null,
  ]) {
    ana.wire.raw(message, wire.me.peer);
  }
  await settle();
  assert.deepEqual(ids(drawing()), ['aaaaaaaaaa']);
  assert.equal(writes.length, 0);
  assert.deepEqual(
    ana.told.refused.map(one => one.code),
    ['check'],
  );
});

test('a link past its time, an ended link and a wrong code get the same answer, later each time; one who joined stays', async () => {
  const { room, host, waited, later } = await hosting();
  const link = host.addLink('edit', 15);
  const ana = guest(room, host, link.code);
  await settle();
  later(16 * 60_000);
  const late = guest(room, host, link.code, 'Late');
  await settle();
  assert.deepEqual(
    late.told.refused.map(one => one.code),
    ['link'],
  );
  const second = host.addLink();
  host.endLink(second.code);
  const ended = guest(room, host, second.code, 'Ended');
  const wrong = guest(room, host, 'AAAAAAAAAAAAAAAAAAAAAA', 'Wrong');
  await settle();
  assert.equal(nth(ended.told.refused, 0).message, nth(wrong.told.refused, 0).message);
  /* the same key that tries again waits longer */
  const again = guest(room, host, 'BBBBBBBBBBBBBBBBBBBBBB', 'Wrong', wrong.wire.me.user);
  await settle();
  assert.equal(again.told.refused.length, 1);
  assert.deepEqual(waited, [500, 500, 500, 1000]);
  assert.equal(ana.told.ended.length, 0);
  assert.equal(host.roster().length, 2);
});

test('a disconnected guest is told why, forgets the drawing, and cannot come back by any link under its key', async () => {
  const { room, host } = await hosting();
  const link = host.addLink();
  const ana = guest(room, host, link.code);
  await settle();
  host.disconnect(nth(host.roster(), 1).id);
  await settle();
  assert.deepEqual(ana.told.ended, ['disconnected']);
  assert.equal(ana.collaboration.shown(), undefined);
  const fresh = host.addLink();
  const back = guest(room, host, fresh.code, 'Ana', ana.wire.me.user);
  await settle();
  assert.deepEqual(
    back.told.refused.map(one => one.code),
    ['link'],
  );
  assert.equal(host.roster().length, 1);
});

test('the host stops: every guest is told, every link ends', async () => {
  const { room, host } = await hosting();
  const link = host.addLink();
  const ana = guest(room, host, link.code);
  await settle();
  await host.stop();
  await settle();
  assert.deepEqual(ana.told.ended, ['stopped']);
  assert.ok(host.links.every(one => one.ended));
});

test('ten guests join, the eleventh is told the collaboration is full', async () => {
  const { room, host } = await hosting();
  const link = host.addLink();
  const guests = Array.from({ length: MOST_GUESTS + 1 }, (_, i) => guest(room, host, link.code, `Guest ${i + 1}`));
  await settle();
  assert.equal(host.roster().length, MOST_GUESTS + 1);
  assert.deepEqual(
    present(guests.at(-1), 'guests.at(-1)').told.refused.map(one => one.code),
    ['full'],
  );
});

test('with ten guests, one that is away gives its place to one that comes', async () => {
  const { room, host } = await hosting();
  const link = host.addLink();
  const guests = Array.from({ length: MOST_GUESTS }, (_, i) => guest(room, host, link.code, `Guest ${i + 1}`));
  await settle();
  await nth(guests, 3).wire.close();
  await settle();
  const late = guest(room, host, link.code, 'Late');
  await settle();
  assert.deepEqual(late.told.refused, []);
  assert.equal(host.roster().length, MOST_GUESTS + 1);
  assert.ok(host.roster().some(one => one.name === 'Late'));
  assert.ok(!host.roster().some(one => one.name === 'Guest 4'));
});

test('a guest that leaves is away, then gone after a minute; one that comes back in time is who it was', async () => {
  const { room, host, later } = await hosting();
  const link = host.addLink();
  const ana = guest(room, host, link.code);
  await settle();
  const before = nth(host.roster(), 1);
  await ana.wire.close();
  await settle();
  assert.equal(nth(host.roster(), 1).state, 'away');
  const back = guest(room, host, link.code, 'Ana', ana.wire.me.user);
  await settle();
  assert.equal(nth(host.roster(), 1).state, 'here');
  assert.deepEqual(nth(host.roster(), 1).avatar, before.avatar);
  await back.wire.close();
  await settle();
  later(61_000);
  host.tick();
  assert.equal(host.roster().length, 1);
});

test("a guest takes messages from the host's key alone", async () => {
  const { room, host } = await hosting();
  const link = host.addLink();
  const ana = guest(room, host, link.code);
  await settle();
  const stranger = room.join();
  stranger.raw({ v: 1, t: 'ended', why: 'stopped' }, ana.wire.me.peer);
  await settle();
  assert.deepEqual(ana.told.ended, []);
});

/* a host that says which version of the note's tool its project runs, which a test changes */
async function hostingVersion(version: string) {
  const room = new Room();
  const running = { version };
  const host = HostCollaboration.open(
    room.join(),
    {
      form: noteForm,
      drawing: () => ({ identity: IDENTITY, drawing: { objects: [shape('aaaaaaaaaa')] } }),
      write: () => Promise.resolve(undefined),
      trail: () => [{ name: 'Sketch', kind: 'test-note' }],
      tools: () => [{ kind: 'test-note', version: running.version }],
    },
    'Peter',
  );
  await host.ready;
  return { room, host, running };
}
/* a guest whose page has a version of the note's tool */
function guestWith(room: Room, host: HostCollaboration, link: string, own: string | undefined) {
  const told = { drawing: undefined as unknown, refused: [] as Array<{ code: RefusedCode; message: string }> };
  const collaboration = new GuestCollaboration(room.join(), host.hostKey, sharedFormOf, {
    drawing: drawing => void (told.drawing = drawing),
    refused: (code, message) => void told.refused.push({ code, message }),
    runs: kind => (kind === 'test-note' ? own : undefined),
  });
  collaboration.join(link, 'Ana');
  return { collaboration, told };
}

test('a guest whose page has the version of the tool the host runs takes part, and one that has another does not', async () => {
  const { room, host } = await hostingVersion('0.0.2');
  const link = host.addLink();
  const same = guestWith(room, host, link.code, '0.0.2');
  const other = guestWith(room, host, link.code, '0.0.1');
  /* a page that does not know its version is not held to one */
  const unknown = guestWith(room, host, link.code, undefined);
  await settle();
  assert.ok(same.told.drawing);
  assert.deepEqual(same.told.refused, []);
  assert.ok(unknown.told.drawing);
  assert.equal(other.told.drawing, undefined);
  assert.deepEqual(
    other.told.refused.map(one => one.code),
    ['version'],
  );
  assert.match(nth(other.told.refused, 0).message, /version 0\.0\.2 of the .* tool, and this page has version 0\.0\.1/);
  /* the one that left is no participant: the host and the two that stayed */
  assert.equal(host.roster().filter(one => one.state !== 'gone').length, 3);
});

test('a guest leaves once the host runs another version of the tool than its page has', async () => {
  const { room, host, running } = await hostingVersion('0.0.1');
  const link = host.addLink();
  const ana = guestWith(room, host, link.code, '0.0.1');
  await settle();
  assert.ok(ana.told.drawing);
  /* nothing changed: nothing is told again */
  host.toolsNow();
  await settle();
  assert.equal(ana.told.refused.length, 0);
  running.version = '0.0.2';
  host.toolsNow();
  await settle();
  assert.deepEqual(
    ana.told.refused.map(one => one.code),
    ['version'],
  );
  assert.equal(ana.collaboration.shown(), undefined);
  assert.equal(host.roster().filter(one => one.state !== 'gone').length, 1);
});
