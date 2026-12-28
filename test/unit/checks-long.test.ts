/* The check on the length of a file (scripts/checks-long.mjs): no file of the source is
   longer than 400 lines. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { longIn } from '../../scripts/checks-long.mjs';
import { nth } from '../../src/core/platform/present';

const FILE = 'src/core/one.ts';
const long = (lines: number, file = FILE): string[] => longIn({ [file]: 'const a = 1;\n'.repeat(lines) });

test('a file of more than 400 lines is refused, and one of 400 is not', () => {
  assert.deepEqual(long(400), []);
  assert.match(nth(long(401), 0), /^src\/core\/one\.ts: it has 401 lines, more than 400; split it/);
});

test('tests, generated files and what is not in src/ are left out', () => {
  for (const file of ['src/tools/base/one/0.0.1/tests/a.test.ts', 'src/core/storage/gen/a.ts', 'test/unit/a.test.ts']) {
    assert.deepEqual(long(900, file), [], file);
  }
});
