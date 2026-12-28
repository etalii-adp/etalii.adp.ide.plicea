// tag: timing
/* How fast the designer is (etalii.adp spec 120, SC-002): the first page of Haydn's Op. 76 No. 1 is engraved within
   3 seconds of the score being opened, and a note's duration changed, the score read again and its book engraved again
   within 200 milliseconds. The score is read as the designer reads it, its included files from beside it. The edit is
   measured as the median of several notes, so that one pause of the runner does not decide it, in the string quartet
   and in the largest score of the examples, Mozart's piano concerto KV 488, whose 25 files are read again only where
   an edit changed them (T018). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { test } from 'node:test';
import { fromKey, scoreOfTexts } from '../format/reading/settled';
import { setDuration } from '../format/reading/pitches-and-durations';
import { eventsOf } from '../format/place-score';
import type { MusicEvent } from '../format/types';
import { engrave } from '../client/engrave/engrave-score';
import { engraving } from '../../../../libraries/library-vexflow/0.0.1/client/public';
import { present } from '../../../../../core/platform/present';

const HAYDN = 'examples/atlas-platform/arts/haydn-op76-1/1/score.ly';
const MOZART = 'examples/orchestral-scores/scores/mozart-kv488/Mozart-KV488.ly';

/* the score's own text and every file it includes, by the path it is included by */
function textsOf(path: string): Map<string, string> {
  const texts = new Map<string, string>([['', readFileSync(path, 'utf8')]]);
  const read = (text: string, from: string): void => {
    for (const [, included] of text.matchAll(/\\include\s+"([^"]+)"/g)) {
      if (texts.has(present(included, 'included'))) {
        continue;
      }
      const file = normalize(join(from, present(included, 'included')));
      const found = readFileSync(file, 'utf8');
      texts.set(present(included, 'included'), found);
      read(found, dirname(file));
    }
  };
  read(present(texts.get(''), "texts.get('')"), dirname(path));
  return texts;
}

test('the first page of a string quartet is engraved within 3 seconds', async () => {
  const texts = textsOf(HAYDN);
  const { bravura } = await engraving();
  const started = performance.now();
  const { pages } = engrave(present(scoreOfTexts(texts).books[0], 'scoreOfTexts(texts).books[0]'), bravura);
  const took = performance.now() - started;
  assert.ok(pages[0]?.systems.length, 'the first page holds systems');
  assert.ok(took < 3000, `the first page took ${Math.round(took)} ms`);
});

/* the median time of changing the duration of several notes of a score's first book, each time reading the score
   again and engraving the book again */
async function editsOf(path: string, first: number, step: number, count: number): Promise<number[]> {
  let texts = textsOf(path);
  const { bravura } = await engraving();
  engrave(present(scoreOfTexts(texts).books[0], 'scoreOfTexts(texts).books[0]'), bravura);
  const notesOf = (): MusicEvent[] =>
    eventsOf(
      present(
        present(scoreOfTexts(texts).books[0], 'scoreOfTexts(texts).books[0]').scores[0],
        "present(scoreOfTexts(texts).books[0], 'scoreOfTexts(texts...",
      ).music,
    ).filter(event => event.kind === 'note');
  const took: number[] = [];
  for (let at = 0; at < count; at++) {
    const note = present(notesOf()[first + at * step], 'notesOf()[first + at * step]');
    const started = performance.now();
    const edited = setDuration(texts, [fromKey(note)], note.duration?.log === 3 ? 4 : 3, 0);
    assert.ok(edited.texts, edited.refused);
    engrave(present(scoreOfTexts(edited.texts).books[0], 'scoreOfTexts(edited.texts).books[0]'), bravura);
    took.push(performance.now() - started);
    texts = new Map(edited.texts);
  }
  return took;
}
const medianOf = (took: readonly number[]): number =>
  present(
    [...took].sort((a, b) => a - b)[Math.floor(took.length / 2)],
    '[...took].sort((a, b) => a - b)[Math.floor(took.length / 2)]',
  );

test("a note's duration is changed and drawn again within 200 milliseconds", async () => {
  const took = await editsOf(HAYDN, 40, 60, 7);
  assert.ok(medianOf(took) < 200, `an edit took ${Math.round(medianOf(took))} ms (${took.map(Math.round).join(', ')})`);
});

test("a note's duration in a piano concerto is changed and drawn again within 200 milliseconds", async () => {
  const took = await editsOf(MOZART, 100, 150, 9);
  assert.ok(medianOf(took) < 200, `an edit took ${Math.round(medianOf(took))} ms (${took.map(Math.round).join(', ')})`);
});
