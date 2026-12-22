/* An image shared with others (spec 102): its picture and what is drawn on it as objects with ids, and a whole
   collaboration of a host's page with two guests who draw at once, where every page ends with the same drawings. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Room, settle } from '../../../../../../../test/support/for-tools';
import type { Item } from '../../../../../../core/client/common/ide/types';
import { present } from '../../../../../../core/platform/present';
import { collaborateOf, Hostings, type Page } from '../../../../../base/collaborate/0.0.1/client/public';
import { ordersOf, sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { GuestCollaboration, linkOf } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { changeOf } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { untouched, type ImageDocument, type Mark } from '../../document';
import { IMAGE_LINES, imageDocOf, imageNeedsIds, imageSharedOf } from '../../service/collaborate/objects';

const mark = (id: string, x: number): Mark => ({
  id,
  kind: 'box',
  x,
  y: 20,
  width: 30,
  height: 10,
  colour: '#e5322d',
  line: 3,
});
const inspection = (): ImageDocument => ({
  ...untouched('site.jpg'),
  crop: { x: 0, y: 0, width: 80, height: 60 },
  marks: [mark('one', 1), { ...mark('two', 2), kind: 'pen', points: [0, 0, 1, 1] }],
});

test('an image is its objects and back, and something drawn that is moved is the only object that changes', () => {
  assert.equal(sharedFormOf('image-document')?.fileKind, 'adp/document-image@0.0.1');
  const before = imageSharedOf(ordersOf, inspection());
  assert.deepEqual(imageDocOf(before), inspection());
  for (const object of before.objects) {
    assert.deepEqual(IMAGE_LINES.objectOf(IMAGE_LINES.lineOf(object)), object);
  }
  const moved = inspection();
  moved.marks[1].x = 9;
  assert.equal(changeOf(before, imageSharedOf(ordersOf, moved, before), IMAGE_LINES).set.length, 1);
  assert.equal(IMAGE_LINES.objectOf('{"id":"m.a","t":"m","order":0,"kind":"star","x":1}'), undefined);
  assert.equal(IMAGE_LINES.objectOf('{"id":"d","t":"d","image":1}'), undefined);
  assert.equal(imageNeedsIds(inspection()), false);
  assert.equal(imageNeedsIds({ ...untouched(), marks: [mark('one', 1), mark('one', 2)] }), true);
});

const ROOT = { id: 'root000000', name: 'Atlas Platform', kind: 'structure-solution', parent: null } as unknown as Item;
const IMAGE = { id: 'imag000000', name: 'Inspection', kind: 'image-document', parent: ROOT } as unknown as Item;
const plain = (doc: unknown): unknown => JSON.parse(JSON.stringify(doc ?? null));

test('two guests and the host draw at once, and every page ends with all of them', async () => {
  const room = new Room();
  let doc = inspection();
  const ide: Page = {
    doc: () => doc,
    write: async (_item, next) => {
      doc = plain(next) as ImageDocument;
    },
    now: item => item,
    onArrive: () => () => undefined,
    redraw: () => undefined,
    wire: () => room.join(),
    sharedView: () => 'https://example.test/adp/collaborate/',
  };
  const hostings = new Hostings(ide);
  collaborateOf(hostings, () => undefined);
  const { link } = await hostings.start(IMAGE, { name: 'Dana', access: 'edit' });
  await settle();
  const guest = (name: string) => {
    const parts = linkOf(new URL(link).hash);
    assert.ok(!('wrong' in parts));
    const told: { doc?: ImageDocument } = {};
    const collaboration = new GuestCollaboration(room.join(), parts.host, sharedFormOf, {
      drawing: (shared, _identity, kind) => {
        told.doc = kind.docOf(shared) as ImageDocument;
      },
    });
    collaboration.join(parts.link, name);
    return { collaboration, told };
  };
  const [ana, bo] = [guest('Ana'), guest('Bo')];
  await settle();
  assert.deepEqual(plain(ana.told.doc), plain(doc));
  const marked = (of: ImageDocument | undefined, added: Mark): ImageDocument => {
    const next = structuredClone(present(of, 'the document'));
    next.marks.push(added);
    return next;
  };
  ana.collaboration.changed(marked(ana.told.doc, mark('ana', 1)), 'Change');
  bo.collaboration.changed(marked(bo.told.doc, mark('bo', 1)), 'Change');
  await present(hostings.of(IMAGE), 'the hosting').collaboration.hostChanged(marked(doc, mark('host', 2)), 'Change');
  await settle();
  assert.deepEqual(doc.marks.map(one => one.id).sort(), ['ana', 'bo', 'host', 'one', 'two']);
  assert.deepEqual(plain(ana.told.doc), plain(doc));
  assert.deepEqual(plain(bo.told.doc), plain(doc));
  bo.collaboration.undo();
  await settle();
  assert.deepEqual(doc.marks.map(one => one.id).sort(), ['ana', 'host', 'one', 'two']);
  assert.deepEqual(plain(ana.told.doc), plain(doc));
  await hostings.stopAll();
});
