/* No text keeps the reader of music at the same place for ever: a score is read to its end whatever is written in it, and
   what is no music in it is said. The service reads the files of everybody, so a reading without an end would stop all
   of them. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLily } from '../format/reading/grammar';
import { Cursor, kids } from '../format/reading/read';
import { readScore } from '../format/reading/read-score';

const ODD = [
  '2.5',
  '1.1',
  '7',
  '*',
  '/',
  '.',
  "'",
  ',',
  ':',
  '=',
  '?',
  '#5',
  '"x"',
  '|',
  '\\skip',
  '\\rest',
  '\\\\',
  '-',
  '^',
  '_',
  '~',
  '\\repeat',
  '\\tempo',
  '\\addlyrics',
  '\\with',
];
const AROUND: ReadonlyArray<readonly [string, string]> = [
  ['{ c4 ', ' d }'],
  ['{ ', ' }'],
  ['<< { c4 ', ' } \\\\ { e } >>'],
  ['{ <c e ', ' g>4 }'],
  ['\\drummode { bd4 ', ' sn }'],
  ['\\chordmode { c1 ', ' g }'],
  ['\\figuremode { <6>4 ', ' <5>4 }'],
  ['{ c4 d } \\addlyrics { la ', ' la }'],
  ['\\new Staff \\with { instrumentName = ', ' } { c4 }'],
  ['\\header { title = ', ' } { c4 }'],
  ['\\paper { indent = ', ' } { c4 }'],
  ['\\score { { c4 } ', ' }'],
  ['', ' { c4 }'],
];

test('a round of a cursor that reads nothing passes its node over, and says so', () => {
  const nodes = kids(parseLily('a b c')).slice(0, 3);
  assert.equal(nodes.length, 3);
  const cursor = new Cursor(nodes, '');
  const passed: unknown[] = [];
  let rounds = 0;
  for (const node of cursor.rounds(one => passed.push(one))) {
    rounds++;
    if (node === nodes[0]) {
      cursor.next();
    } else if (node === nodes[1]) {
      cursor.index--;
    }
  }
  assert.equal(rounds, 3);
  assert.deepEqual(passed, nodes.slice(1));
});

test('a length that is no duration is said at its place, and the music after it is read', () => {
  for (const [source, said] of [
    ["{ c'4 2.5 d' }", '2.5 is no duration'],
    ["{ c'4 1.1 d' }", '1.1 is no duration'],
    ["{ c'4.5 d' }", '4.5 is no duration'],
    ["{ c'7 d' }", '7 is no duration'],
  ] as const) {
    const problems = readScore(source, () => undefined).problems;
    assert.ok(
      problems.some(one => one.severity === 'error' && one.message.startsWith(said)),
      `${source}: ${JSON.stringify(problems)}`,
    );
  }
});

test('every odd sign at every place of a score is read past', () => {
  const started = performance.now();
  for (const [before, after] of AROUND) {
    for (const one of ODD) {
      for (const two of ['', ...ODD]) {
        readScore(`${before}${one} ${two}${after}`, () => undefined);
      }
    }
  }
  assert.ok(performance.now() - started < 120_000);
});
