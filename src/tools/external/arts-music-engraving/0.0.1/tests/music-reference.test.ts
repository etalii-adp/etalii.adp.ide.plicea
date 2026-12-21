/* The designer against LilyPond 2.26 (etalii.adp spec 120, FR-040, FR-043, FR-044, SC-003): for every example score and
   every construct score, what LilyPond engraved (tests/reference/json, made by make.mjs with dump.ly) and what the
   designer reads are the same music, staff by staff and bar by bar: every note with its pitch and duration and every
   rest, at the same place in the same bar. A difference a musician would read fails. Where \partCombine sets two parts
   on one staff, LilyPond shows their rests by rules of its own; those are counted, not held to. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { compare, type Reference } from './reference/compare';

const FOLDER = 'src/tools/external/arts-music-engraving/0.0.1/tests/reference/json';
const references = readdirSync(FOLDER)
  .filter(name => name.endsWith('.json'))
  .map(name => ({ name, reference: JSON.parse(readFileSync(join(FOLDER, name), 'utf8')) as Reference }));

test('there is a reference of LilyPond 2.26 for every example and construct score', () => {
  assert.ok(references.length >= 13, `${references.length} references`);
  for (const { name, reference } of references) {
    assert.equal(reference.lilypond, '2.26.0', name);
    assert.ok(
      reference.books.some(book => book.events.length),
      `${name}: LilyPond engraved notes and rests of it`,
    );
  }
});

for (const { name, reference } of references) {
  test(`${name.replace(/\.json$/, '')}: the designer reads the same notes and rests as LilyPond engraves`, () => {
    const compared = compare(reference, '.');
    assert.deepEqual(compared.problems, [], 'the same staves');
    for (const staff of compared.staves) {
      const what = `staff ${staff.staff}${staff.name ? ` (${staff.name})` : ''}`;
      assert.deepEqual(staff.onlyDesigner.slice(0, 10), [], `${what}: only the designer reads these`);
      assert.deepEqual(staff.onlyLilyPond.slice(0, 10), [], `${what}: only LilyPond engraves these`);
    }
    const events = compared.staves.reduce((sum, staff) => sum + staff.events, 0);
    const rests = compared.staves.reduce((sum, staff) => sum + staff.combinedRests.length, 0);
    assert.ok(rests <= events * 0.01, `${rests} rests of combined parts differ, of ${events} notes and rests`);
  });
}
