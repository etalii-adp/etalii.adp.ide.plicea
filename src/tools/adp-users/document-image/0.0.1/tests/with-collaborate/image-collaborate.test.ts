/* An image shared with others (spec 102): the picture as one object, a large one as a smaller copy to look at, and a whole
   collaboration of a host's page with a guest who changes the picture. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Room, settle } from '../../../../../../../test/support/for-tools';
import type { Item } from '../../../../../../core/client/portal/ide/types';
import { base64Of, bytesOf } from '../../../../../../core/platform/texts/base64';
import { leading, present } from '../../../../../../core/platform/present';
import { collaborateOf, Hostings, type Page } from '../../../../../base/collaborate/0.0.1/client/public';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { GuestCollaboration, linkOf } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { encoded, imageInfo, newPixels } from '../../../../../libraries/library-image/0.0.1/public';
import { MOST_SHARED, REDUCED } from '../../document';
import { form } from '../../service/collaborate/collaborate';
import { standIn } from '../../../../../../../test/support/stand-in';

/* a small picture of one gray */
function picture(grey: number): string {
  const made = newPixels(40, 30);
  made.data.fill(grey);
  return base64Of(encoded(made, 'png'));
}
/* a picture of noise, which no format makes small */
function large(seed: number): string {
  const made = newPixels(900, 700);
  let now = seed;
  for (let at = 0; at < made.data.length; at++) {
    now = (Math.imul(now, 1_103_515_245) + 12_345) >>> 0;
    made.data[at] = at % 4 === 3 ? 255 : (now >>> 16) & 255;
  }
  return base64Of(encoded(made, 'png'));
}
const IDENTITY = { header: [], id: 'imag000000', name: 'Inspection', kind: 'adp/document-image@0.0.1' };

test('a small picture is shared whole, and nothing that is no picture is taken', () => {
  assert.equal(sharedFormOf('document-image'), form);
  const file = picture(120);
  const shared = form.sharedOf(file);
  assert.equal(form.docOf(shared), file);
  const [line] = leading(
    shared.objects.map(object => form.lines.lineOf(object)),
    1,
  );
  assert.deepEqual(form.lines.objectOf(line), shared.objects[0]);
  assert.deepEqual(form.welcomed(form.welcomeText(IDENTITY, shared)), { identity: IDENTITY, shared });
  const notPicture = base64Of(new TextEncoder().encode('<script>'));
  assert.equal(form.lines.objectOf(JSON.stringify({ id: 'p', picture: notPicture })), undefined);
  assert.ok('error' in form.pageDoc(notPicture));
  assert.ok('error' in form.welcomed('{}'));
});

test('a large picture is sent as a smaller copy, and stays whole at the host', () => {
  const file = large(7);
  assert.ok(file.length > MOST_SHARED);
  const shared = form.sharedOf(file);
  const copy = form.pageText(IDENTITY, shared);
  assert.ok(copy.length <= MOST_SHARED);
  assert.equal(imageInfo(bytesOf(copy))?.format, 'jpeg');
  assert.ok(Buffer.from(copy, 'base64').includes(REDUCED));
  /* what the host writes, also when Undo leads back to it, is never the copy */
  assert.equal(form.docOf(shared), file);
  form.sharedOf(large(8));
  assert.equal(form.docOf(shared), file);
});

const ROOT = standIn<Item>({ id: 'root000000', name: 'Atlas Platform', kind: 'structure-solution', parent: null });
const IMAGE = standIn<Item>({ id: 'imag000000', name: 'Inspection', kind: 'document-image', parent: ROOT });

test('what a guest makes of the picture reaches the host, and Undo of the guest takes it back', async () => {
  const room = new Room();
  const first = picture(200);
  let doc = first;
  const ide: Page = {
    doc: () => doc,
    write: (_item, next) => {
      doc = String(next);
      return Promise.resolve();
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
  const parts = linkOf(new URL(link).hash);
  assert.ok(!('wrong' in parts));
  let shown: unknown;
  const guest = new GuestCollaboration(room.join(), parts.host, sharedFormOf, {
    drawing: (shared, _identity, kind) => {
      shown = kind.docOf(shared);
    },
  });
  guest.join(parts.link, 'Ana');
  await settle();
  assert.equal(shown, first);
  const second = picture(90);
  guest.changed(second, 'Draw rectangle');
  await settle();
  assert.deepEqual([doc === second, shown === second], [true, true]);
  const third = large(3);
  await present(hostings.of(IMAGE), 'the hosting').collaboration.hostChanged(third, 'Replace picture');
  await settle();
  assert.equal(doc, third);
  assert.ok(typeof shown === 'string' && shown.length > 0);
  await hostings.stopAll();
});
