/* What the designer reads and shows (etalii.adp spec 120, part F, FR-012, FR-019, FR-029): a score is read with the files
   it includes from its level, waits while one is on its way, is read again when one of them changes and not otherwise,
   names its books for the choice of books, and the Properties say what a marked note is and where it is written. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Item, Sheets, ToolHost } from '../../../../../core/client/common/tool/kit';
import { engraving } from '../../../../libraries/library-vexflow/0.0.1/client/public';
import { signSheet } from '../client/sign-sheet';
import { bookName, engravedOf, includersOf, isPart, scoreOf, signOf } from '../client/shared';
import { fromText } from '../client/engrave/signs';
import { eventsOf } from '../model/place-score';
import { present } from '../../../../../core/platform/present';
import { standIn } from '../../../../../../test/support/stand-in';

/* a level with the files given, which arrive once arrive() is called; until then they are on their way */
function levelOf(files: Record<string, string>) {
  let here = false;
  const asked: string[] = [];
  const host = {
    hierarchy: {
      file: (_owner: Item, path: string) => {
        asked.push(path);
        if (!here) {
          return undefined;
        }
        const text = files[path];
        return text === undefined
          ? { text: '', holds: '', syntax: '', notText: 'missing', version: '' }
          : { text, holds: '', syntax: '', version: '1' };
      },
    },
  } as unknown as ToolHost;
  const level = { id: 'level', name: 'Arts', kind: 'structure-group', parent: null } as unknown as Item;
  let count = 0;
  const item = (): Item =>
    standIn<Item>({ id: `score-${count++}`, name: 'score', kind: 'music-engraving', parent: level });
  return { host, item, asked, arrive: () => void (here = true), files };
}

const SCORE = `\\version "2.26.0"
\\include "parts/music.ily"
\\book { \\header { title = "Sonata" } \\score { \\new Staff \\melody } }
\\book { \\score { \\new Staff { \\tempo "Allegro" c'1 } } }
`;

test('a score is read with the files it includes, and waits while one is on its way', () => {
  const level = levelOf({ 'parts/music.ily': "melody = \\relative { c'4 d e f | g1 }" });
  const item = level.item();
  const before = scoreOf(level.host, item, SCORE);
  assert.equal(before.waiting, true, 'the include is on its way');
  assert.deepEqual(level.asked, ['parts/music.ily']);
  level.arrive();
  const after = scoreOf(level.host, item, SCORE);
  assert.equal(after.waiting, false);
  assert.notEqual(after, before, 'read again once the include arrived');
  const notes = eventsOf(
    present(
      present(after.score.books[0], 'after.score.books[0]').scores[0],
      "present(after.score.books[0], 'after.score.books[0]').sco...",
    ).music,
  ).filter(event => event.kind === 'note');
  assert.equal(notes.length, 5, 'the notes of the include are in the score');
  assert.equal(scoreOf(level.host, item, SCORE), after, 'not read again while nothing changed');
  level.files['parts/music.ily'] = "melody = \\relative { c'1 }";
  const changed = scoreOf(level.host, item, SCORE);
  assert.notEqual(changed, after, 'read again when an include changed');
  assert.equal(
    eventsOf(
      present(
        present(changed.score.books[0], 'changed.score.books[0]').scores[0],
        "present(changed.score.books[0], 'changed.score.books[0]')...",
      ).music,
    ).filter(event => event.kind === 'note').length,
    1,
  );
});

test('books are named by their title, else by their kind, number and tempo, and each is engraved once', async () => {
  const level = levelOf({ 'parts/music.ily': "melody = { c'1 }" });
  level.arrive();
  const item = level.item();
  const read = scoreOf(level.host, item, SCORE);
  assert.deepEqual(
    read.score.books.map(book => bookName(book)),
    ['Sonata', 'Book 2: Allegro'],
  );
  const { bravura } = await engraving();
  const first = engravedOf(item, read, 1, bravura);
  assert.ok(first?.pages.length, 'the second book is engraved');
  assert.equal(engravedOf(item, read, 1, bravura), first, 'and not again while the score is the same');
  assert.equal(engravedOf(item, read, 5, bravura), undefined, 'a book that is not there is none');
});

test('the Properties of a marked note say what it is, where it is written, and edit its pitch and duration', () => {
  const level = levelOf({ 'parts/music.ily': "melody = \\relative { cis''4. d8 <e g>2 | r1 }" });
  level.arrive();
  const item = level.item();
  const read = scoreOf(level.host, item, SCORE);
  const events = eventsOf(
    present(
      present(read.score.books[0], 'read.score.books[0]').scores[0],
      "present(read.score.books[0], 'read.score.books[0]').score...",
    ).music,
  );
  const sheets = { host: level.host, item } as unknown as Sheets<{ text: string }>;
  const sheetOf = (index: number) =>
    signSheet({ text: SCORE }, signOf(fromText(present(events[index], 'events[index]'))), sheets);
  const note = present(
    sheetOf(events.findIndex(event => event.kind === 'note')),
    "sheetOf(events.findIndex(event => event.kind === 'note'))",
  );
  assert.equal(note.title, 'Note');
  /* a row's value, whether it is shown as words or in a field that edits it */
  const shown = (row: unknown): unknown =>
    row && typeof row === 'object' && 'field' in row ? (row as { field: unknown }).field : row;
  const rows = (sheet: typeof note): Record<string, unknown> =>
    Object.fromEntries(
      sheet.groups.flatMap(group => (group ? group[1] : [])).map(([label, row]) => [label, shown(row)]),
    );
  assert.deepEqual(
    { pitch: rows(note).Pitch, duration: rows(note).Duration, file: rows(note).File, line: rows(note).Line },
    { pitch: "cis''", duration: '4.', file: 'parts/music.ily', line: '1' },
  );
  const chord = present(
    sheetOf(events.findIndex(event => event.kind === 'chord')),
    "sheetOf(events.findIndex(event => event.kind === 'chord'))",
  );
  assert.equal(chord.title, 'Chord');
  assert.equal(rows(chord).Pitches, "e'' g''");
  assert.equal(
    present(
      sheetOf(events.findIndex(event => event.kind === 'rest')),
      "sheetOf(events.findIndex(event => event.kind === 'rest'))",
    ).title,
    'Rest',
  );
  assert.equal(signSheet({ text: SCORE }, 'something else', sheets), null, 'what is no sign has no sheet');
  /* the staff a note is on, and its verses: one is added where the staff's music is written after \new Staff */
  assert.equal(rows(note).Instrument, '', 'an unnamed staff shows an empty field to name it in');
  assert.equal('Lyrics' in rows(note), false, 'music of a variable has no verse to add here');
  const later = present(
    eventsOf(
      present(
        present(read.score.books[1], 'read.score.books[1]').scores[0],
        "present(read.score.books[1], 'read.score.books[1]').score...",
      ).music,
    ).find(event => event.kind === 'note'),
    "eventsOf(present(present(read.score.books[1], 'read.score...",
  );
  assert.equal(
    rows(
      present(
        signSheet({ text: SCORE }, signOf(fromText(later)), sheets),
        'signSheet({ text: SCORE }, signOf(fromText(later)), sheets)',
      ),
    ).Lyrics,
    '',
  );
});

test('a file of parts says which scores of its level include it', () => {
  const level = { id: 'level', name: 'Arts', kind: 'structure-group', parent: null } as unknown as Item;
  const of = (name: string, file: string, text: string) => ({
    item: { id: name, name, kind: 'music-engraving', parent: level, file } as unknown as Item,
    text,
  });
  const part = of('Viola', 'viola.ily', 'viola = { c1 }');
  const all = [
    part,
    of('Score', 'score.ly', '\\include "viola.ily"\n\\score { \\viola }'),
    of('Part', 'part.ly', '\\include "parts/viola.ily"\n\\score { \\viola }'),
    of('Other', 'other.ly', '\\score { { c1 } }'),
  ];
  const host = {
    hierarchy: {
      everyItem: () => all.map(one => one.item),
      doc: (item: Item) => ({
        text: present(
          all.find(one => one.item === item),
          'all.find(one => one.item === item)',
        ).text,
      }),
    },
  } as unknown as ToolHost;
  assert.equal(isPart(part.item, part.text), true);
  assert.equal(isPart(present(all[1], 'all[1]').item, present(all[1], 'all[1]').text), false);
  assert.deepEqual(includersOf(host, part.item), ['Score', 'Part']);
});
