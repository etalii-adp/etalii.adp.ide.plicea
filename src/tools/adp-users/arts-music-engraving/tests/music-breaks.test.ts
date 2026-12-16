/* Where the designer breaks systems, against LilyPond 2.26 (etalii.adp spec 120, SC-004, T030): for every example
   score, the number of systems is within a tenth of LilyPond's (or one), as the spacing by duration and the breaker's
   weighing of stretched and squeezed lines follow LilyPond's. The bars each system starts with and the pages are
   measured and written out; they are not yet held to SC-004's 95%. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { readFile, type Reference } from './reference/compare';
import { engrave } from '../client/engrave/engrave';
import { engraving } from '../../library-vexflow/client/public';

const FOLDER = 'src/tools/adp-users/arts-music-engraving/tests/reference/json';
const examples = readdirSync(FOLDER).filter(name => name.endsWith('.json') && !name.startsWith('construct-'));

for (const name of examples)
  test(`${name.replace(/\.json$/, '')}: as many systems as LilyPond, within a tenth`, async context => {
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
  });
