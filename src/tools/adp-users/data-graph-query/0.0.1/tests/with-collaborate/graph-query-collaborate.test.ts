/* A graph query as two people share it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../../core/platform/present';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';

test('a query is shared by its text and how it shows, and comes back the same', () => {
  const form = present(sharedFormOf('data-graph-query'), 'data-graph-query');
  for (const doc of [{ text: 'MATCH (p) RETURN p' }, { text: '', shows: 'graph' }]) {
    assert.deepEqual(form.docOf(form.sharedOf(doc)), doc);
  }
});
