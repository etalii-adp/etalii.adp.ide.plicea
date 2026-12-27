/* The difference of two texts as `git diff` prints it (etalii.adp spec 105, T011): for each pair, the hunks of
   src/core/git/diff/patch.ts are the hunks git prints, and git applies them to the first text to make the second. */
// tag: real git
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { hunks, linesOf, steps } from '../../src/core/git/diff/patch';

const folder = mkdtempSync(join(tmpdir(), 'browser-diff-'));
after(() => {
  rmSync(folder, { recursive: true, force: true });
});

const numbered = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `line ${from + i}`).join('\n') + '\n';
const PAIRS: Record<string, [string, string]> = {
  same: ['a\nb\n', 'a\nb\n'],
  'one line changed': ['a\nb\nc\n', 'a\nB\nc\n'],
  'added at the top': ['b\nc\n', 'a\nb\nc\n'],
  'removed at the end': ['a\nb\nc\nd\ne\n', 'a\nb\nc\n'],
  'from nothing': ['', 'first\nsecond\n'],
  'to nothing': ['first\nsecond\n', ''],
  'last line loses its break': ['a\nb\n', 'a\nb'],
  'last line gets its break': ['a\nb', 'a\nb\n'],
  'last line changed without a break': ['a\nb', 'a\nc'],
  'two changes far apart': [
    numbered(1, 30),
    numbered(1, 30).replace('line 3\n', 'line three\n').replace('line 27\n', 'line twenty-seven\n'),
  ],
  'two changes close together': [
    numbered(1, 20),
    numbered(1, 20).replace('line 5\n', 'five\n').replace('line 11\n', 'eleven\n'),
  ],
  'changes just too far for one hunk': [
    numbered(1, 20),
    numbered(1, 20).replace('line 5\n', 'five\n').replace('line 13\n', 'thirteen\n'),
  ],
  'a named hunk': [
    '# Title\n\nintro\n\nfunction one() {\n  a;\n  b;\n  c;\n  d;\n}\n',
    '# Title\n\nintro\n\nfunction one() {\n  a;\n  b;\n  c;\n  D;\n}\n',
  ],
  'a block moved down': ['a\nb\nc\nd\ne\nf\n', 'a\nd\ne\nb\nc\nf\n'],
  'lines replaced by more lines': ['keep\nold one\nold two\nkeep\n', 'keep\nnew one\nnew two\nnew three\nkeep\n'],
  'markdown list grows': ['# List\n\n- one\n- two\n', '# List\n\n- one\n- two\n- three\n'],
};

function gitHunks(before: string, after: string): string {
  writeFileSync(join(folder, 'a'), before);
  writeFileSync(join(folder, 'b'), after);
  const done = spawnSync(
    'git',
    ['-c', 'diff.indentHeuristic=false', 'diff', '--no-index', '--no-color', '--', 'a', 'b'],
    {
      cwd: folder,
      encoding: 'utf8',
    },
  );
  const at = done.stdout.indexOf('@@');
  return at < 0 ? '' : done.stdout.slice(at);
}

for (const [name, [before, after]] of Object.entries(PAIRS)) {
  test(`${name}: the hunks are git's, and git applies them`, () => {
    const ours = hunks(before, after);
    assert.equal(ours, gitHunks(before, after));
    if (!ours) {
      return;
    }
    writeFileSync(join(folder, 'f'), before);
    writeFileSync(join(folder, 'f.patch'), `--- a/f\n+++ b/f\n${ours}`);
    execFileSync('git', ['apply', '--unsafe-paths', '--directory=.', 'f.patch'], { cwd: folder });
    assert.equal(readFileSync(join(folder, 'f'), 'utf8'), after);
  });
}

test('the steps are as few as can be', () => {
  const a = linesOf('a\nb\nc\na\nb\nb\na\n').lines;
  const b = linesOf('c\nb\na\nb\na\nc\n').lines;
  assert.equal(steps(a, b).filter(step => step.kind !== ' ').length, 5);
});
