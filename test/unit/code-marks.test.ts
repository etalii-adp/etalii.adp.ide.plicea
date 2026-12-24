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
  assert.deepEqual(underlinesOf(text, [found(1, 7, 1, 11, 'error')]), [
    { line: 1, from: 6, length: 4, severity: 'error' },
  ]);
  /* over three lines: to the end of the first, the whole second with its tab, the start of the third */
  assert.deepEqual(underlinesOf(text, [found(1, 7, 3, 3, 'warning')]), [
    { line: 1, from: 6, length: 4, severity: 'warning' },
    { line: 2, from: 0, length: 8, severity: 'warning' },
    { line: 3, from: 0, length: 2, severity: 'warning' },
  ]);
  /* no letter wide, and at the end of a line */
  assert.deepEqual(underlinesOf(text, [found(3, 6, 3, 6, 'remark')]), [
    { line: 3, from: 5, length: 1, severity: 'remark' },
  ]);
});

test('the worst finding is drawn last, and one beyond the text is left out', () => {
  const pieces = underlinesOf('one\ntwo', [
    found(1, 1, 1, 4, 'error'),
    found(1, 1, 1, 4, 'remark'),
    found(1, 1, 1, 4, 'warning'),
    found(9, 1, 9, 4, 'error'),
    found(0, 1, 0, 4, 'error'),
  ]);
  assert.deepEqual(
    pieces.map(piece => piece.severity),
    ['remark', 'warning', 'error'],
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
