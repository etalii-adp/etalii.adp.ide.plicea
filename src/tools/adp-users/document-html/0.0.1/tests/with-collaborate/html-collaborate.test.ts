/* An HTML document shared with others (etalii.adp spec 102): its text, as every text document is shared, which a guest
   reads and edits. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sharedFormOf, sharedKinds } from '../../../../../base/collaborate/0.0.1/service/public';

test('an HTML document is shared, to be read and edited, and its text comes back as it was', () => {
  assert.ok(sharedKinds().includes('document-html'));
  const form = sharedFormOf('document-html');
  assert.ok(form);
  assert.ok(!form.lookedAt);
  const text = '<!doctype html>\n<title>Report</title>\n\n<p>One.</p>\n';
  assert.equal(form.docOf(form.sharedOf(text, undefined)), text);
});
