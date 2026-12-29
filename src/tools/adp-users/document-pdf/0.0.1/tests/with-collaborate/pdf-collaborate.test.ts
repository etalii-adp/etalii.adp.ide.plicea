/* A PDF document shared with others (spec 102): its PDF file and its passages as objects with ids, and a whole
   collaboration of a host's page with two guests who mark at once, where every page ends with the same passages. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Room, settle } from '../../../../../../../test/support/for-tools';
import type { Item } from '../../../../../../core/client/portal/ide/types';
import { nth, present } from '../../../../../../core/platform/present';
import { collaborateOf, Hostings, type Page } from '../../../../../base/collaborate/0.0.1/client/public';
import { ordersOf, sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { GuestCollaboration, linkOf } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { changeOf } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { Passage, PdfDocument } from '../../document';
import { PDF_LINES, pdfDocOf, pdfNeedsIds, pdfSharedOf } from '../../service/collaborate/objects';
import { standIn } from '../../../../../../../test/support/stand-in';

const passage = (id: string, page: number, quote: string): Passage => ({
  id,
  name: quote,
  page,
  quote,
  kind: 'sentence',
});
const policy = (): PdfDocument => ({
  pdf: 'policy.pdf',
  passages: [passage('one', 1, 'The first.'), { ...passage('two', 2, 'The second.'), before: 'Then ', after: ' And' }],
});

test('a PDF document is its objects and back, and a passage that is renamed is the only object that changes', () => {
  assert.equal(sharedFormOf('document-pdf')?.fileKind, 'adp/document-pdf@0.0.1');
  const before = pdfSharedOf(ordersOf, policy());
  assert.deepEqual(pdfDocOf(before), policy());
  for (const object of before.objects) {
    assert.deepEqual(PDF_LINES.objectOf(PDF_LINES.lineOf(object)), object);
  }
  const renamed = policy();
  nth(renamed.passages, 1).name = 'Second';
  assert.deepEqual(
    changeOf(before, pdfSharedOf(ordersOf, renamed, before), PDF_LINES).set.map(object => object.id),
    ['p.two'],
  );
  assert.equal(
    PDF_LINES.objectOf('{"id":"p.a","t":"p","order":0,"name":"A","page":1,"quote":"a","kind":"word"}'),
    undefined,
  );
  assert.equal(PDF_LINES.objectOf('{"id":"d","t":"d","pdf":1}'), undefined);
  assert.equal(pdfNeedsIds(policy()), false);
  assert.equal(pdfNeedsIds({ pdf: '', passages: [passage('one', 1, 'a'), passage('one', 1, 'b')] }), true);
});

const ROOT = standIn<Item>({ id: 'root000000', name: 'Atlas Platform', kind: 'structure-solution', parent: null });
const POLICY = standIn<Item>({ id: 'pdfs000000', name: 'Policy', kind: 'document-pdf', parent: ROOT });
const plain = (doc: unknown): unknown => JSON.parse(JSON.stringify(doc ?? null));

test('two guests and the host mark passages at once, and every page ends with all of them', async () => {
  const room = new Room();
  let doc = policy();
  const ide: Page = {
    doc: () => doc,
    write: (_item, next) => {
      doc = plain(next) as PdfDocument;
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
  const { link } = await hostings.start(POLICY, { name: 'Dana', access: 'edit' });
  await settle();
  const guest = (name: string) => {
    const parts = linkOf(new URL(link).hash);
    assert.ok(!('wrong' in parts));
    const told: { doc?: PdfDocument } = {};
    const collaboration = new GuestCollaboration(room.join(), parts.host, sharedFormOf, {
      drawing: (shared, _identity, kind) => {
        told.doc = kind.docOf(shared) as PdfDocument;
      },
    });
    collaboration.join(parts.link, name);
    return { collaboration, told };
  };
  const [ana, bo] = [guest('Ana'), guest('Bo')];
  await settle();
  assert.deepEqual(plain(ana.told.doc), plain(doc));
  const marked = (of: PdfDocument | undefined, added: Passage): PdfDocument => {
    const next = structuredClone(present(of, 'the document'));
    next.passages.push(added);
    return next;
  };
  ana.collaboration.changed(marked(ana.told.doc, passage('ana', 1, 'By Ana.')), 'Change');
  bo.collaboration.changed(marked(bo.told.doc, passage('bo', 1, 'By Bo.')), 'Change');
  await present(hostings.of(POLICY), 'the hosting').collaboration.hostChanged(
    marked(doc, passage('host', 2, 'By the host.')),
    'Change',
  );
  await settle();
  assert.deepEqual(doc.passages.map(one => one.id).sort(), ['ana', 'bo', 'host', 'one', 'two']);
  assert.deepEqual(plain(ana.told.doc), plain(doc));
  assert.deepEqual(plain(bo.told.doc), plain(doc));
  bo.collaboration.undo();
  await settle();
  assert.deepEqual(doc.passages.map(one => one.id).sort(), ['ana', 'host', 'one', 'two']);
  assert.deepEqual(plain(ana.told.doc), plain(doc));
  await hostings.stopAll();
});
