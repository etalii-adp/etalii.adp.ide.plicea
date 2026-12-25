/* Where things are in a text of the text editor (etalii.adp spec 126, contracts/page-language.md): what is underlined
   of what a language service found, and the place of the pointer and the cursor. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  asksToComplete,
  columnAt,
  foundAt,
  narrowed,
  onPage,
  placeOf,
  readable,
  underlinesOf,
  type Found,
} from '../../src/core/client/common/ide/tools/code-marks';

const found = (
  line: number,
  column: number,
  endLine: number,
  endColumn: number,
  severity: Found['severity'],
): Found => ({
  line,
  column,
  endLine,
  endColumn,
  severity,
  message: `${severity} at ${line}:${column}`,
});

test('a column is where its letters are on the page, a tab as wide as the editor draws it', () => {
  assert.equal(onPage('abc', 1), 0);
  assert.equal(onPage('abc', 3), 2);
  assert.equal(onPage('abc', 9), 3);
  /* a tab reaches to the next even place */
  assert.equal(onPage('\tab', 2), 2);
  assert.equal(onPage('a\tb', 3), 2);
  assert.equal(onPage('\t\tx', 3), 4);
  assert.equal(columnAt('abc', 0), 1);
  assert.equal(columnAt('abc', 2), 3);
  assert.equal(columnAt('abc', 7), 4);
  assert.equal(columnAt('\tab', 0), 1);
  assert.equal(columnAt('\tab', 1), 1);
  assert.equal(columnAt('\tab', 2), 2);
  for (const line of ['plain text', '\tone\ttwo', 'a\t\tb']) {
    for (let column = 1; column <= line.length + 1; column++) {
      assert.equal(columnAt(line, onPage(line, column)), column, `${JSON.stringify(line)} ${column}`);
    }
  }
});

test('a finding is underlined on each line it reaches over, at least a letter wide', () => {
  const text = 'first line\n\tsecond\nthird';
  assert.deepEqual(underlinesOf(text, [found(1, 7, 1, 11, 'error')]), [{ line: 1, from: 6, length: 4, look: 'error' }]);
  /* over three lines: to the end of the first, the second from its first letter, after its tab, and the start of the
     third */
  assert.deepEqual(underlinesOf(text, [found(1, 7, 3, 3, 'warning')]), [
    { line: 1, from: 6, length: 4, look: 'warning' },
    { line: 2, from: 2, length: 6, look: 'warning' },
    { line: 3, from: 0, length: 2, look: 'warning' },
  ]);
  /* no letter wide, and at the end of a line */
  assert.deepEqual(underlinesOf(text, [found(3, 6, 3, 6, 'remark')]), [
    { line: 3, from: 5, length: 1, look: 'remark' },
  ]);
  /* an empty line a finding reaches over has nothing to underline */
  assert.deepEqual(
    underlinesOf('one\n\nthree', [found(1, 1, 3, 6, 'error')]).map(piece => piece.line),
    [1, 3],
  );
});

test('a finding is drawn as a JetBrains IDE draws it: by how bad it is and what it says of the code', () => {
  const text = 'using Spare;\nvar oldName = Old();\nlet it = be;';
  const looks = (one: Parameters<typeof underlinesOf>[1][number]) => underlinesOf(text, [one]).map(piece => piece.look);
  assert.deepEqual(looks(found(1, 1, 1, 13, 'error')), ['error']);
  assert.deepEqual(looks(found(1, 1, 1, 13, 'warning')), ['warning']);
  assert.deepEqual(looks(found(1, 1, 1, 13, 'remark')), ['remark']);
  /* what is not needed is faded, what is not to be used any more is struck through: an error stays an error */
  assert.deepEqual(looks({ ...found(1, 1, 1, 13, 'remark'), unneeded: true }), ['unneeded']);
  assert.deepEqual(looks({ ...found(2, 15, 2, 18, 'warning'), deprecated: true }), ['deprecated']);
  assert.deepEqual(looks({ ...found(1, 1, 1, 13, 'error'), unneeded: true }), ['error']);
  /* a hint is a short line under its first letters */
  assert.deepEqual(underlinesOf(text, [{ ...found(3, 5, 3, 12, 'remark'), hint: true }]), [
    { line: 3, from: 4, length: 2, look: 'hint' },
  ]);
  /* a name nothing uses that two rules found: faded once, with the warning's wave over it */
  assert.deepEqual(
    underlinesOf(text, [
      { ...found(2, 5, 2, 12, 'remark'), unneeded: true },
      found(2, 5, 2, 12, 'warning'),
      { ...found(2, 5, 2, 12, 'remark'), unneeded: true },
    ]),
    [
      { line: 2, from: 4, length: 7, look: 'unneeded' },
      { line: 2, from: 4, length: 7, look: 'warning' },
    ],
  );
});

test('the worst finding is drawn last, one wave stands for those under the same letters, and one beyond the text is left out', () => {
  const pieces = underlinesOf('one two\nthree', [
    found(1, 1, 1, 4, 'error'),
    found(1, 1, 1, 4, 'remark'),
    found(1, 1, 1, 4, 'warning'),
    found(1, 1, 1, 8, 'warning'),
    found(1, 5, 1, 8, 'remark'),
    found(9, 1, 9, 4, 'error'),
    found(0, 1, 0, 4, 'error'),
  ]);
  assert.deepEqual(
    pieces.map(piece => [piece.look, piece.from, piece.length]),
    [
      ['remark', 4, 3],
      ['warning', 0, 7],
      ['error', 0, 3],
    ],
  );
});

test('what was found at a place is what reaches over it, the worst first', () => {
  const all = [found(1, 3, 1, 6, 'warning'), found(1, 1, 2, 2, 'error'), found(2, 4, 2, 4, 'remark')];
  assert.deepEqual(
    foundAt(all, 1, 4).map(one => one.severity),
    ['error', 'warning'],
  );
  /* the end of a finding is the letter after its last one */
  assert.deepEqual(
    foundAt(all, 1, 6).map(one => one.severity),
    ['error'],
  );
  assert.deepEqual(foundAt(all, 1, 2).length, 1);
  assert.deepEqual(foundAt(all, 2, 2), []);
  /* one that is no letter wide is at the letter it stands before */
  assert.deepEqual(
    foundAt(all, 2, 4).map(one => one.severity),
    ['remark'],
  );
  assert.deepEqual(foundAt(all, 2, 5), []);
});

test('an offset into a text is a line and a column', () => {
  const text = 'ab\ncd\n';
  assert.deepEqual(placeOf(text, 0), { line: 1, column: 1 });
  assert.deepEqual(placeOf(text, 2), { line: 1, column: 3 });
  assert.deepEqual(placeOf(text, 3), { line: 2, column: 1 });
  assert.deepEqual(placeOf(text, 6), { line: 3, column: 1 });
  assert.deepEqual(placeOf(text, 99), { line: 3, column: 1 });
});

test('a letter of a name asks for what can be written, and a space or a pasted text does not', () => {
  for (const typed of ['a', 'Z', '7', '_', '.', 'é']) {
    assert.ok(asksToComplete(typed), typed);
  }
  for (const typed of [' ', '\n', '(', 'pasted', '', null, undefined]) {
    assert.ok(!asksToComplete(typed), String(typed));
  }
});

test('what can be written is narrowed to what was typed of it', () => {
  const items = ['canvas', 'view', 'icon', '"visible"', 'review'].map(label => ({ label }));
  const labels = (typed: string): string[] => narrowed(items, typed).map(item => item.label);
  assert.deepEqual(labels(''), ['canvas', 'view', 'icon', '"visible"', 'review']);
  /* what begins with it first, then what holds it; a quote a name begins with is no letter of it */
  assert.deepEqual(labels('vi'), ['view', '"visible"', 'review']);
  assert.deepEqual(labels('VI'), ['view', '"visible"', 'review']);
  assert.deepEqual(labels('"vis'), ['"visible"']);
  assert.deepEqual(labels('xyz'), []);
});

test('what a language service says of a place is read without the marks of Markdown', () => {
  assert.equal(readable('**alpha** has 5 letters'), 'alpha has 5 letters');
  assert.equal(
    readable('```python\ndef gaps(readings: list[int]) -> int\n```\n---\nCounts the `gaps` of a meter\\_id.\n\n\n'),
    'def gaps(readings: list[int]) -> int\n\nCounts the gaps of a meter_id.',
  );
  /* what is no mark stays: a star of a product, a name with underscores, the lines of a list */
  assert.equal(readable('a * b\n- one_two\n- three'), 'a * b\n- one_two\n- three');
  assert.equal(readable(''), '');
});
