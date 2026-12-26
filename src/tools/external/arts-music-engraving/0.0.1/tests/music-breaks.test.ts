/* Where the designer breaks systems and pages, against LilyPond 2.26 (etalii.adp spec 120, SC-004 as amended on
   2026-12-16, T030): for every example score, the number of systems and the number of pages are each within a tenth of
   LilyPond's (or one), as the spacing by duration, the line breaker, the distances between staves and systems and the
   page breaker follow LilyPond's. How many systems start at the same bar is written out. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { readFile, type Reference } from './reference/compare';
import { engrave } from '../client/engrave/engrave-score';
import { engraving } from '../../../../libraries/library-vexflow/0.0.1/client/public';

const FOLDER = 'src/tools/external/arts-music-engraving/0.0.1/tests/reference/json';
const examples = readdirSync(FOLDER).filter(name => name.endsWith('.json') && !name.startsWith('construct-'));

for (const name of examples) {
  test(`${name.replace(/\.json$/, '')}: as many systems and pages as LilyPond, within a tenth`, async context => {
    const { bravura } = await engraving();
    const reference = JSON.parse(readFileSync(join(FOLDER, name), 'utf8')) as Reference;
    const ours: number[] = [];
    let pages = 0;
    for (const book of readFile(reference.file).books) {
      const engraved = engrave(book, bravura);
      pages += engraved.pages.length;
      ours.push(...engraved.pages.flatMap(page => page.systems.map(system => system.firstBar)));
    }
    const books = reference.books.filter(book => book.events.length);
    const lily = books.flatMap(book => book.pages.flatMap(page => page.systems.map(system => system.firstBar)));
    const lilyPages = books.reduce((sum, book) => sum + book.pages.length, 0);
    const starts = new Set(ours);
    const same = lily.filter(bar => starts.has(bar)).length;
    context.diagnostic(
      `${name}: systems ${ours.length} (LilyPond ${lily.length}), starts equal ${Math.round((100 * same) / lily.length)}%, pages ${pages} (LilyPond ${lilyPages})`,
    );
    assert.ok(
      Math.abs(ours.length - lily.length) <= Math.max(1, lily.length / 10),
      `${ours.length} systems, LilyPond ${lily.length}`,
    );
    assert.ok(Math.abs(pages - lilyPages) <= Math.max(1, lilyPages / 10), `${pages} pages, LilyPond ${lilyPages}`);
  });
}
