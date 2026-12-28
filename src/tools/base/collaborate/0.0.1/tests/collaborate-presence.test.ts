/* A collaboration as the host's page runs it (spec 102, phase 2): "Collaborate" offered on a drawing alone, a start
   that gives a link, what the others do as a tool reads it, what the host does sent to the guests, following, the
   host's own changes and Undo as steps of the collaboration that the guests see, a change made otherwise sent too,
   and a stop (FR-001 to FR-004, FR-011, FR-014 to FR-016, FR-019, FR-020, FR-026, FR-027). */
import '../../../../../../test/support/with-test-tools';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collaborateOf } from '../client/presence';
import { Hostings } from '../client/hostings';
import { trailOf, type Page } from '../client/session';
import type { Item } from '../../../../../core/client/portal/ide/types';
import { GuestCollaboration } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import { linkOf } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import type { Participant } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import { lineOfNote, noteOfLine } from '../../../../../../test/support/tools/test-note/0.0.1/disk/disk';
import type { TestNote, TestNoteDocument } from '../../../../../../test/support/tools/test-note/0.0.1/document';
import { Room, settle } from '../../../../../../test/support/for-tools';
import { sharedFormOf } from '../service/forms';
import { leading, nth, present } from '../../../../../core/platform/present';
import { standIn } from '../../../../../../test/support/stand-in';

const shape = (id: string, x = 0): TestNote => ({ id, text: `at ${x}` });
const ROOT = standIn<Item>({ id: 'root000000', name: 'Atlas Platform', kind: 'structure-solution', parent: null });
const SKETCH = standIn<Item>({ id: 'sket000000', name: 'Sketch', kind: 'test-note', parent: ROOT });
const NOTE = standIn<Item>({ id: 'note000000', name: 'Note', kind: 'note', parent: ROOT });
/* what a report waits for before it is sent, and a little more */
const REPORTED = async (): Promise<void> => {
  await new Promise(done => setTimeout(done, 60));
  await settle();
};

/* a page that holds one drawing in memory and writes it as a collaboration does */
function page(objects: TestNote[] = [shape('aaaaaaaaaa')]) {
  const room = new Room();
  let drawing: TestNoteDocument = { objects };
  const arrivals = new Set<() => void>();
  const written: TestNoteDocument[] = [];
  const ide: Page = {
    doc: () => drawing,
    write: (_item, doc) => {
      drawing = doc as TestNoteDocument;
      written.push(doc as TestNoteDocument);
      return Promise.resolve();
    },
    now: item => item,
    onArrive: listener => {
      arrivals.add(listener);
      return () => arrivals.delete(listener);
    },
    redraw: () => undefined,
    wire: () => room.join(),
    sharedView: () => 'https://example.test/adp/collaborate/',
  };
  const hostings = new Hostings(ide);
  const opened: Item[] = [];
  const collaborate = collaborateOf(hostings, item => void opened.push(item));
  return {
    room,
    hostings,
    collaborate,
    opened,
    written,
    drawing: () => drawing,
    /* the drawing changed otherwise, as outside the IDE */
    outside: (next: TestNoteDocument) => {
      drawing = next;
      for (const listener of arrivals) {
        listener();
      }
    },
  };
}

/* a guest that joins by a link, with what it was told */
function guest(room: Room, address: string, name = 'Ana') {
  const parts = linkOf(new URL(address).hash);
  assert.ok(!('wrong' in parts));
  const told = {
    drawing: undefined as TestNoteDocument | undefined,
    roster: [] as readonly Participant[],
    presence: [] as unknown[],
  };
  const collaboration = new GuestCollaboration(room.join(), parts.host, sharedFormOf, {
    drawing: drawing => void (told.drawing = drawing as TestNoteDocument),
    roster: participants => void (told.roster = participants),
    presence: (by, doing) => void told.presence.push({ by, ...doing }),
  });
  collaboration.join(parts.link, name);
  return { collaboration, told };
}

test('"Collaborate" is offered on a drawing alone, and opens its panel', () => {
  const { collaborate, opened } = page();
  const offered = collaborate.offer(SKETCH);
  assert.ok(offered && typeof offered === 'object' && 'label' in offered);
  assert.equal(offered.label, 'Collaborate');
  offered.action?.();
  assert.deepEqual(opened, [SKETCH]);
  assert.equal(collaborate.offer(NOTE), null);
  assert.equal(collaborate.presence(SKETCH), null);
});

test('a start gives a link to the shared view that a guest joins by, and a second start gives the same', async () => {
  const { room, hostings, collaborate } = page();
  const { hosting, link } = await hostings.start(SKETCH, { name: 'Peter', access: 'edit' });
  assert.match(link, /^https:\/\/example\.test\/adp\/collaborate\/#v1\./);
  assert.equal((await hostings.start(SKETCH, { name: 'Peter', access: 'edit' })).link, link);
  const offered = collaborate.offer(SKETCH);
  assert.ok(offered && typeof offered === 'object' && 'label' in offered);
  assert.equal(offered.label, 'Collaborating');
  const ana = guest(room, link);
  await settle();
  assert.deepEqual(
    ana.told.drawing?.objects.map(object => object.id),
    ['aaaaaaaaaa'],
  );
  assert.equal(hosting.collaboration.roster().length, 2);
  await hostings.stopAll();
});

test('what a guest does reaches the tool as the others: its avatar, pointer, selection and the object it draws', async () => {
  const { room, hostings, collaborate } = page();
  const { link } = await hostings.start(SKETCH, { name: 'Peter', access: 'edit' });
  let told = 0;
  const unwatch = collaborate.watch(SKETCH, () => told++);
  const ana = guest(room, link);
  await settle();
  ana.collaboration.doing({
    pointer: { x: 10, y: 20 },
    selection: ['aaaaaaaaaa'],
    live: lineOfNote(shape('livelivel1', 5)),
  });
  await REPORTED();
  const presence = collaborate.presence(SKETCH);
  assert.ok(presence);
  assert.equal(presence.me.name, 'Peter');
  assert.equal(presence.looks, false);
  const [other] = leading(presence.others, 1);
  assert.equal(other.name, 'Ana');
  assert.ok(other.figure && other.colour);
  assert.deepEqual(other.pointer, { x: 10, y: 20 });
  assert.deepEqual(other.selection, ['aaaaaaaaaa']);
  assert.equal(noteOfLine(other.live ?? '')?.id, 'livelivel1');
  assert.ok(told > 0, 'the tool is told that the presence changed');
  unwatch();
  await hostings.stopAll();
});

test("what the host does is sent to the guests, at most a report a frame, and following takes the other's view", async () => {
  const { room, hostings, collaborate } = page();
  const { hosting, link } = await hostings.start(SKETCH, { name: 'Peter', access: 'edit' });
  const ana = guest(room, link);
  await settle();
  collaborate.report(SKETCH, { pointer: { x: 1, y: 1 } });
  collaborate.report(SKETCH, { pointer: { x: 2, y: 3 }, selection: ['aaaaaaaaaa'] });
  await REPORTED();
  const from = ana.told.presence.filter(one => (one as { by: string }).by === hosting.collaboration.id);
  assert.equal(from.length, 1, 'two reports within a frame are sent as one');
  assert.deepEqual((from[0] as { pointer: unknown }).pointer, { x: 2, y: 3 });

  ana.collaboration.doing({ view: { x: 100, y: 50, zoom: 2 } });
  await REPORTED();
  const anaId = nth(present(collaborate.presence(SKETCH), 'collaborate.presence(SKETCH)').others, 0).id;
  collaborate.follow(SKETCH, anaId);
  assert.deepEqual(present(collaborate.presence(SKETCH), 'collaborate.presence(SKETCH)').following, {
    id: anaId,
    view: { x: 100, y: 50, zoom: 2 },
  });
  await settle();
  collaborate.follow(SKETCH, null);
  assert.equal(present(collaborate.presence(SKETCH), 'collaborate.presence(SKETCH)').following, undefined);
  await hostings.stopAll();
});

test("the host's change is a step of the host's that the guests see, written for the collaboration, and its Undo takes it back", async () => {
  const { room, hostings, written, drawing } = page();
  const { hosting, link } = await hostings.start(SKETCH, { name: 'Peter', access: 'edit' });
  const ana = guest(room, link);
  await settle();
  await hosting.collaboration.hostChanged({ objects: [...drawing().objects, shape('bbbbbbbbbb', 50)] }, 'Add shape');
  await settle();
  assert.equal(written.length, 1);
  assert.deepEqual(
    ana.told.drawing?.objects.map(object => object.id),
    ['aaaaaaaaaa', 'bbbbbbbbbb'],
  );
  assert.equal(hosting.collaboration.hostLabels().undo, 'Add shape');
  assert.equal(await hosting.collaboration.hostUndo(), undefined);
  await settle();
  assert.deepEqual(
    drawing().objects.map(object => object.id),
    ['aaaaaaaaaa'],
  );
  assert.deepEqual(
    ana.told.drawing.objects.map(object => object.id),
    ['aaaaaaaaaa'],
  );
  await hostings.stopAll();
});

test('a change made otherwise, as outside the IDE, reaches the guests and is no step', async () => {
  const { room, hostings, outside } = page();
  const { hosting, link } = await hostings.start(SKETCH, { name: 'Peter', access: 'edit' });
  const ana = guest(room, link);
  await settle();
  outside({ objects: [shape('aaaaaaaaaa'), shape('cccccccccc', 90)] });
  await settle();
  assert.deepEqual(
    ana.told.drawing?.objects.map(object => object.id),
    ['aaaaaaaaaa', 'cccccccccc'],
  );
  assert.equal(hosting.collaboration.hostLabels().undo, '');
  await hostings.stopAll();
});

test('a stop ends the sharing: no presence, the tool is told, and the guests are told it ended', async () => {
  const { room, hostings, collaborate } = page();
  const { link } = await hostings.start(SKETCH, { name: 'Peter', access: 'edit' });
  const ended: string[] = [];
  const parts = linkOf(new URL(link).hash);
  assert.ok(!('wrong' in parts));
  const bo = new GuestCollaboration(room.join(), parts.host, sharedFormOf, { ended: why => void ended.push(why) });
  bo.join(parts.link, 'Bo');
  await settle();
  let told = 0;
  collaborate.watch(SKETCH, () => told++);
  await hostings.stop(SKETCH);
  await settle();
  assert.equal(collaborate.presence(SKETCH), null);
  assert.ok(told > 0);
  assert.deepEqual(ended, ['stopped']);
});

test('the breadcrumb of a shared document is the path from the root, with names and kinds', () => {
  assert.deepEqual(trailOf(SKETCH), [
    { name: 'Atlas Platform', kind: 'structure-solution' },
    { name: 'Sketch', kind: 'test-note' },
  ]);
});
