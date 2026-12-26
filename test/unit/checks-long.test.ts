/* The check on the length of a file (scripts/checks-long.mjs): a new file is no longer than 400 lines, and a listed one
   does not grow and leaves the list once it is short enough. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-expect-error the checks are a script of the build, without types of their own
import { longIn } from '../../scripts/checks-long.mjs';

const FILE = 'src/core/one.ts';
const long = (lines: number, listed: Record<string, number> = {}, file = FILE): string[] =>
  longIn({ [file]: 'const a = 1;\n'.repeat(lines) }, listed) as string[];

test('a file of more than 400 lines is refused, and one of 400 is not', () => {
  assert.deepEqual(long(400), []);
  assert.match(long(401)[0], /^src\/core\/one\.ts: it has 401 lines, more than 400; split it/);
});

test('a listed file may be as long as the list says, and no longer', () => {
  assert.deepEqual(long(500, { [FILE]: 500 }), []);
  assert.match(long(501, { [FILE]: 500 })[0], /it has 501 lines, and checks\.long\.json lets it have 500/);
});

test('the list only shrinks: a file that is short enough or gone is taken off it', () => {
  assert.match(long(400, { [FILE]: 500 })[0], /no more than 400 lines; take it off the list/);
  assert.match(long(1, { 'src/core/gone.ts': 500 })[0], /src\/core\/gone\.ts is not there; take it off the list/);
});

test('tests, generated files and what is not in src/ are left out', () => {
  for (const file of ['src/tools/base/one/0.0.1/tests/a.test.ts', 'src/core/storage/gen/a.ts', 'test/unit/a.test.ts']) {
    assert.deepEqual(long(900, {}, file), [], file);
  }
});
