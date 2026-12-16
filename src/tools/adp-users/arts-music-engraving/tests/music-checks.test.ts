/* What the service finds wrong in a file of LilyPond (etalii.adp spec 120, FR-013, FR-014): where it is no whole text,
   said at its place, and the files it includes that are not beside it; and what a new score starts with, which reads
   with nothing wrong. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checks } from '../service/checks/checks';
import { starter } from '../disk/starter';
import { readLily, unquote } from '../format/syntax';

const run = async (text: string, files: Record<string, string> = {}) =>
  checks({ text, beside: async path => files[path] });

test('a new score reads with nothing wrong', async () => {
  assert.deepEqual(await run(starter()), []);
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
    readLily('<< { c >> }').fault!.message,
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
