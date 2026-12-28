/* What the service finds wrong in a file of LilyPond (etalii.adp spec 120, FR-013, FR-014): where it is no whole text,
   said at its place, and the files it includes that are not beside it; and what a new score starts with, which reads
   with nothing wrong. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checks } from '../service/checks/checks';
import { newExampleFile } from '../disk/starter';
import { readLily, unquote } from '../format/reading/syntax';
import { present } from '../../../../../core/platform/present';

const run = async (text: string, files: Record<string, string> = {}) =>
  checks({ text, beside: path => Promise.resolve(files[path]) });

test('a new score reads with nothing wrong', async () => {
  assert.deepEqual(await run(newExampleFile()), []);
});

test('a group never closed is an error where it opens, and a closing sign of no group where it is', async () => {
  assert.deepEqual(await run('\\score {\n  { c4 d\n}\n'), [
    { severity: 'error', message: 'This { is never closed: the text ends before its }.', line: 1, column: 8 },
  ]);
  assert.deepEqual(readLily('{ c }\n}').fault, {
    message: 'This } closes no group: none is open here.',
    line: 2,
    column: 1,
  });
  assert.match(
    present(readLily('<< { c >> }').fault, "readLily('<< { c >> }').fault").message,
    /This >> closes no <<: the \{ of line 1, column 4 is still open/,
  );
  assert.deepEqual(readLily('c ; d').fault, { message: '";" is no sign of LilyPond.', line: 1, column: 3 });
});

test('an included file that is not there is a warning on the line that includes it', async () => {
  const text = '\\version "2.26.0"\n\\include "english.ly"\n\\include "parts/violin.ily"\n\\include "missing.ily"\n';
  assert.deepEqual(await run(text, { 'parts/violin.ily': 'violin = { c4 }' }), [
    {
      severity: 'warning',
      message: 'The file "missing.ily" this includes is not beside it in the project, so what it holds is not drawn.',
      line: 4,
      column: 1,
    },
  ]);
  assert.equal(unquote('"a\\"b\\\\c"'), 'a"b\\c');
});

test('what the reader finds is said where it is written in this file, and what is wrong in an included file is not', async () => {
  const text = [
    '\\version "2.26.0"',
    '\\include "parts/a.ily"',
    "\\score { \\new Staff { \\time 3/4 c'4 d e f | g2. \\melody \\nope } }",
    '',
  ].join('\n');
  const found = await run(text, { 'parts/a.ily': '\\include "../parts/a.ily"\nbroken = { c4 \\wrong }' });
  const said = found.map(one => (typeof one === 'string' ? one : `${one.severity} ${one.line}: ${one.message}`));
  assert.ok(said.length >= 2, 'the score itself has problems');
  assert.ok(
    said.every(one => one.includes(' 3: ')),
    'every one on the line of the score, none of the included file',
  );
  assert.ok(
    said.some(one => one.includes('melody')),
    'a variable used and never defined',
  );
  assert.ok(
    said.some(one => one.includes('does not add up')),
    'a bar that does not add up',
  );
});

test('a part a score includes says no name unknown, as the score that includes it defines them', async () => {
  assert.deepEqual(await run("violinI = \\relative c'' { \\noTupletBracket c4 \\preTurnSharp d }\n"), []);
});

test('a file named .ily is a part a score includes, even where it holds a \\score of the names it is given', async () => {
  const text = '\\score { \\include \\instrument \\pPiece }\n';
  assert.equal((await checks({ text, name: 'part.ily' })).length, 0);
  assert.ok((await checks({ text, name: 'score.ly' })).length > 0);
});
