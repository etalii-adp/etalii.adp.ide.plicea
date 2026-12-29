/* A document that is shared as its parts (spec 102): the maps, graphs and queries of the examples are the same document,
   and the same text, once they were shared, and what two people change at once in one of them is kept. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import { mergedValue } from '../service/parts-form';
import { sharedFormOf } from '../service/forms';

const KINDS = [
  ['knowledge-wardley-map', '.owm'],
  ['gartner-technology-radar', '.radar'],
  ['gartner-hype-cycle-graph', '.ghg'],
  ['data-graph-view', '.gview'],
  ['data-graph-query', '.gql'],
  ['data-knowledge-graph', 'graph.adp'],
] as const;
const files = readdirSync('examples', { recursive: true, encoding: 'utf8' });

for (const [kind, ending] of KINDS) {
  test(`every ${ending} of the examples is what it was once it was shared`, () => {
    const form = present(sharedFormOf(kind), `the form of ${kind}`);
    const found = files.filter(file => file.endsWith(ending));
    assert.ok(found.length, ending);
    for (const file of found) {
      const text = readFileSync(join('examples', file), 'utf8');
      const read = form.pageDoc(text);
      assert.ok(!('error' in read), file);
      const back = form.docOf(form.sharedOf(read.doc));
      assert.deepEqual(back, read.doc, file);
      assert.equal(form.fileText?.(back, text), text, file);
    }
  });
}

test('of what two people changed of one thing at once both changes are kept', () => {
  const was = { name: 'Grid', x: 1, y: 2, note: 'one two three' };
  assert.deepEqual(mergedValue(was, { ...was, x: 9 }, { ...was, name: 'The grid' }), {
    ...was,
    x: 9,
    name: 'The grid',
  });
  assert.deepEqual(mergedValue(was, { ...was, x: 9 }, { name: 'Grid', x: 1, y: 2 }), { name: 'Grid', x: 9, y: 2 });
  assert.equal(mergedValue('one two three', 'ONE two three', 'one two THREE'), 'ONE two THREE');
  assert.equal(mergedValue(1, 2, 3), 3);
});
