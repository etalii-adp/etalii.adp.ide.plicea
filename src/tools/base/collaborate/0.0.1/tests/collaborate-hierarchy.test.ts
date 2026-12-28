/* An area shared with what is under it (Collaborate on an area or a group, Peter 2026-12-07): its canvas as objects, a
   card known by its item, an arrow by the two it joins and a note by its own id; and a whole collaboration of a host's
   page with a guest, which is sent the items that are shared and the ones above them, the canvas of the area and the
   document of each shared item, and is told of an item that is added under the area, renamed or taken away. */
import '../../../../../../test/support/with-test-tools';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Hostings } from '../client/hostings';
import type { Page } from '../client/session';
import type { Item } from '../../../../../core/client/portal/ide/types';
import type { CanvasDocument } from '../../../../ide/ide-collaboration/0.0.1/public';
import { CANVAS_LINES, canvasDocOf, canvasOfLine, canvasSharedOf } from '../service/canvas';
import { sharedFormOf } from '../service/forms';
import { GuestCollaboration } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import { linkOf } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import { changeOf } from '../../../../ide/ide-collaboration/0.0.1/public';
import { Room, settle } from '../../../../../../test/support/for-tools';
import { nth, present } from '../../../../../core/platform/present';
import { standIn } from '../../../../../../test/support/stand-in';

const canvas = (): CanvasDocument => ({
  places: [
    { item: 'map0000000', x: 0, y: 0 },
    { item: 'loop000000', x: 270, y: 0 },
  ],
  flows: [['map0000000', 'loop000000']],
  notes: [
    {
      id: 'note1',
      x: 10,
      y: 200,
      width: 160,
      height: 90,
      colour: 'yellow',
      text: 'Ask the team',
      author: 'Peter',
      addedAt: '2026-12-07T10:00:00.000Z',
    },
  ],
});

test("an area's canvas is its objects and back, and a moved card is the only object that changes", () => {
  assert.equal(sharedFormOf('structure-area')?.fileKind, 'adp/structure-area@0.0.1');
  assert.equal(sharedFormOf('structure-group')?.fileKind, 'adp/structure-group@0.0.1');
  const shared = canvasSharedOf(canvas());
  assert.deepEqual(canvasDocOf(shared), canvas());
  assert.deepEqual(
    shared.objects.map(object => object.id),
    ['p.map0000000', 'p.loop000000', 'f.map0000000.loop000000', 'n.note1'],
  );
  for (const object of shared.objects) {
    assert.deepEqual(canvasOfLine(CANVAS_LINES.lineOf(object)), object);
  }
  /* an arrow whose id is not the two it joins, and an arrow from a card to itself, are no objects */
  assert.equal(canvasOfLine('{"id":"f.a.b","t":"f","from":"a","to":"c"}'), undefined);
  assert.equal(canvasOfLine('{"id":"f.a.a","t":"f","from":"a","to":"a"}'), undefined);
  /* a note that shows an item names it, and keeps no text of its own */
  const shown = canvas();
  shown.notes.push({ ...nth(shown.notes, 0), id: 'note2', of: 'loop000000', text: '' });
  const withShown = canvasSharedOf(shown);
  assert.deepEqual(canvasDocOf(withShown), shown);
  for (const object of withShown.objects) {
    assert.deepEqual(canvasOfLine(CANVAS_LINES.lineOf(object)), object);
  }
  assert.equal(CANVAS_LINES.lineOf(nth(withShown.objects, 3)).includes('"of"'), false);
  assert.equal(
    canvasOfLine(CANVAS_LINES.lineOf(nth(withShown.objects, 4)).replace('"of":"loop000000"', '"of":"no such id!"')),
    undefined,
  );
  const moved = canvas();
  nth(moved.places, 1).x = 400;
  assert.deepEqual(
    changeOf(shared, canvasSharedOf(moved), CANVAS_LINES).set.map(object => object.id),
    ['p.loop000000'],
  );
});

/* ---- a whole collaboration ---------------------------------------------------------------------------------- */

interface Tree {
  root: Item;
  docs: Map<string, unknown>;
  canvases: Map<string, CanvasDocument>;
}
const item = (id: string, name: string, kind: string, parent: Item | null, children?: Item[]): Item => {
  const made = standIn<Item>({ id, name, kind, parent, ...(children ? { children } : {}) });
  for (const child of children ?? []) {
    (child as { parent: Item }).parent = made;
  }
  return made;
};
function tree(): Tree {
  const map = item('map0000000', 'Platform map', 'test-note', null);
  const loops = item('loop000000', 'Dynamics', 'test-note', null);
  const text = item('text000000', 'Overview', 'test-folder-note', null);
  const empty = item('empt000000', 'Notes', 'structure-group', null, []);
  const area = item('area000000', 'Documentation', 'structure-area', null, [map, loops, text, empty]);
  const root = item('root000000', 'Atlas Platform', 'structure-solution', null, [area]);
  return {
    root,
    docs: new Map<string, unknown>([
      [map.id, { objects: [{ id: 'r', text: 'Platform' }] }],
      [loops.id, { objects: [{ id: 'a', text: 'Demand' }] }],
    ]),
    canvases: new Map([[area.id, canvas()]]),
  };
}
const find = (from: Item, id: string): Item | undefined =>
  from.id === id ? from : (from.children ?? []).map(child => find(child, id)).find(Boolean);

function page(at: Tree) {
  const room = new Room();
  const changed = new Set<() => void>();
  const written: CanvasDocument[] = [];
  const ide: Page = {
    doc: item => at.docs.get(item.id),
    write: (item, next) => {
      at.docs.set(item.id, JSON.parse(JSON.stringify(next)));
      return Promise.resolve();
    },
    now: one => find(at.root, one.id),
    onArrive: () => () => undefined,
    redraw: () => undefined,
    wire: () => room.join(),
    sharedView: () => 'https://example.test/adp/collaborate/',
    children: one => one.children,
    canvas: (level, shown) => {
      const doc = at.canvases.get(level.id) ?? { places: [], flows: [], notes: [] };
      return { ...doc, places: doc.places.filter(place => shown.has(place.item)) };
    },
    writeCanvas: (level, _before, after) => {
      written.push(after);
      at.canvases.set(level.id, JSON.parse(JSON.stringify(after)) as typeof after);
      return Promise.resolve();
    },
    /* one thing is wrong with every item that is asked for */
    findings: items => ({
      findings: items.map(one => ({ item: one.id, severity: 'error' as const, message: `${one.name} is wrong` })),
      checks: [],
    }),
    onChanged: listener => {
      changed.add(listener);
      return () => changed.delete(listener);
    },
  };
  return {
    room,
    hostings: new Hostings(ide),
    written,
    tell: () => {
      [...changed].forEach(one => {
        one();
      });
    },
  };
}
function guest(room: Room, address: string) {
  const parts = linkOf(new URL(address).hash);
  assert.ok(!('wrong' in parts));
  const told = {
    items: [] as Array<{ id: string; parent: string; open: boolean; name: string }>,
    docs: new Map(),
    found: [] as string[],
  };
  const collaboration = new GuestCollaboration(room.join(), parts.host, sharedFormOf, {
    items: items => void (told.items = [...items]),
    findings: ({ findings }) => void (told.found = findings.map(one => one.message)),
    drawing: (shared, identity, form) => void told.docs.set(identity.id, form.docOf(shared)),
  });
  collaboration.join(parts.link, 'Ana');
  return { collaboration, told };
}

test('an area is shared with what is under it: its items, its canvas and its documents reach a guest, and so does an item added or taken away', async () => {
  const at = tree();
  const host = page(at);
  const area = present(find(at.root, 'area000000'), "find(at.root, 'area000000')");
  const { link, hosting } = await host.hostings.start(area, { name: 'Peter', access: 'edit' });
  await settle();
  const ana = guest(host.room, link);
  await settle();
  /* the project above it, which opens nothing; the area, the two notes and the empty group, which open; and not the
     folder note, which no tool shares */
  assert.deepEqual(
    ana.told.items.map(one => [one.name, one.open]),
    [
      ['Atlas Platform', false],
      ['Documentation', true],
      ['Platform map', true],
      ['Dynamics', true],
      ['Notes', true],
    ],
  );
  assert.deepEqual(ana.told.docs.get('area000000'), canvas());
  /* what was found is told of the items that open, and not of the project above them or of what is not shared */
  assert.deepEqual(
    ana.told.found.sort(),
    ['Documentation', 'Dynamics', 'Notes', 'Platform map'].map(name => `${name} is wrong`),
  );
  assert.deepEqual(ana.told.docs.get('loop000000'), at.docs.get('loop000000'));
  assert.ok(
    host.hostings.of(present(find(at.root, 'map0000000'), "find(at.root, 'map0000000')")),
    'a shared item under the area is shared by it',
  );
  assert.equal(
    host.hostings.of(present(find(at.root, 'text000000'), "find(at.root, 'text000000')")),
    undefined,
    'the text is not shared',
  );
  assert.ok(hosting.collaboration.running);

  /* Ana moves a card on the area's canvas: the host writes it, as the place of that card */
  const moved = canvas();
  nth(moved.places, 0).x = 120;
  ana.collaboration.changed(moved, 'Move', 'area000000');
  await settle();
  assert.deepEqual(at.canvases.get('area000000')?.places[0], { item: 'map0000000', x: 120, y: 0 });
  /* and a note of the second document: only that document changes */
  const grown = structuredClone(ana.told.docs.get('loop000000')) as { objects: unknown[] };
  grown.objects.push({ id: 'b', text: 'Price' });
  ana.collaboration.changed(grown, 'Change', 'loop000000');
  await settle();
  assert.equal((at.docs.get('loop000000') as { objects: unknown[] }).objects.length, 2);
  /* her Undo takes back her own step of that document, and leaves the canvas as she moved it */
  ana.collaboration.undo(false, 'loop000000');
  await settle();
  assert.equal((at.docs.get('loop000000') as { objects: unknown[] }).objects.length, 1);
  assert.equal(at.canvases.get('area000000')?.places[0]?.x, 120);

  /* the host adds a test note under the area: Ana is sent it, with its document */
  const sketch = item('skch000000', 'Sketch', 'test-note', area);
  (area.children as Item[]).push(sketch);
  at.docs.set(sketch.id, { objects: [] });
  host.tell();
  await settle();
  assert.ok(ana.told.items.some(one => one.id === sketch.id && one.open));
  assert.ok(ana.collaboration.holds(sketch.id));
  /* renames it, then takes it away: Ana is told both, and no longer holds its document */
  (sketch as { name: string }).name = 'Whiteboard';
  host.tell();
  await settle();
  assert.equal(ana.told.items.find(one => one.id === sketch.id)?.name, 'Whiteboard');
  (area.children as Item[]).pop();
  host.tell();
  await settle();
  assert.ok(!ana.told.items.some(one => one.id === sketch.id));
  assert.ok(!ana.collaboration.holds(sketch.id));
  await host.hostings.stopAll();
});
