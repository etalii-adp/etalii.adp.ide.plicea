/* A requirement document shared with others (spec 102): its text, in blocks, as every text document is shared. Two
   people who change two entries at once change two stretches of the Markdown file, and both changes are kept; what
   each then reads is a document the designer finds nothing new wrong with. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { mergedText } from '../../../../../../core/storage/merge-text';
import { readBody } from '../../format/read-body';
import { apply } from '../../format/operations';
import { WEB_SHOP } from '../requirements-example';
import { present } from '../../../../../../core/platform/present';

const done = (text: string, operation: string, target: string, params: Record<string, string>): string =>
  present(
    apply({ body: text, registration: undefined, bodyName: 'web-shop.md', open: true }, operation, target, params).body,
    "apply({ body: text, registration: undefined, bodyName: 'w...",
  );

test('a requirement document is shared as its text, under the kind of the designer', () => {
  const form = sharedFormOf('requirements-hierarchical-designer');
  assert.equal(form?.fileKind, 'adp/requirements-hierarchical-designer@0.0.1');
});

test('two people who change two entries at once both keep their change', () => {
  /* both start from a document whose placeholder is numbered, as it is after the first change of either */
  const start = done(WEB_SHOP, 'setTitle', 'ITEM-0006', { title: 'Data' });
  const host = done(start, 'setTitle', 'REQ-0001', { title: 'A customer finds a product.' });
  const guest = done(start, 'setTitle', 'REQ-0010', { title: 'Personal data is removed on request.' });
  const merged = readBody(mergedText(start, host, guest));
  const title = (number: string) =>
    present(
      merged.entries.find(entry => entry.number === number),
      'merged.entries.find(entry => entry.number === number)',
    ).title;
  assert.deepEqual(
    [title('REQ-0001'), title('REQ-0010'), merged.entries.length, merged.findings],
    ['A customer finds a product.', 'Personal data is removed on request.', 17, []],
  );
});
