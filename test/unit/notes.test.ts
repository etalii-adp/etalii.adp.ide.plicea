/* The Markdown of a note: what is read of it, and what the buttons and keys of a note do to it while it is typed. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inline, read, tick } from '../../src/core/client/common/tool/shared/markdown';
import { enter, indent, list, wrap, type Typed } from '../../src/core/client/common/tool/shared/note-text';

/* a text with what is selected in it between [ and ], or the caret at | */
const typed = (marked: string): Typed => {
  const caret = marked.indexOf('|');
  if (caret >= 0) {
    return { text: marked.replace('|', ''), from: caret, to: caret };
  }
  const from = marked.indexOf('‹');
  const to = marked.indexOf('›') - 1;
  return { text: marked.replace('‹', '').replace('›', ''), from, to };
};
const shown = ({ text, from, to }: Typed): string =>
  from === to
    ? text.slice(0, from) + '|' + text.slice(from)
    : text.slice(0, from) + '‹' + text.slice(from, to) + '›' + text.slice(to);

test('a line is read as the parts it is made of, each with how it is set', () => {
  assert.deepEqual(inline('plain'), [{ text: 'plain' }]);
  assert.deepEqual(inline('a **b** *c* _d_ <u>e</u> ~~f~~ `g*h*`'), [
    { text: 'a ' },
    { text: 'b', bold: true },
    { text: ' ' },
    { text: 'c', italic: true },
    { text: ' ' },
    { text: 'd', italic: true },
    { text: ' ' },
    { text: 'e', underline: true },
    { text: ' ' },
    { text: 'f', strike: true },
    { text: ' ' },
    { text: 'g*h*', code: true },
  ]);
  /* one inside the other */
  assert.deepEqual(inline('**bold and *both* and <u>under</u>**'), [
    { text: 'bold and ', bold: true },
    { text: 'both', bold: true, italic: true },
    { text: ' and ', bold: true },
    { text: 'under', bold: true, underline: true },
  ]);
  assert.deepEqual(inline('***all***'), [{ text: 'all', bold: true, italic: true }]);
  /* what is no mark stays as it is typed */
  assert.deepEqual(inline('2 * 3 * 4, snake_case_name and a \\*star\\*'), [
    { text: '2 * 3 * 4, snake_case_name and a *star*' },
  ]);
  assert.deepEqual(inline('<b>not HTML</b> & <script>'), [{ text: '<b>not HTML</b> & <script>' }]);
});

test('the lines of a note are text, bullets, numbers, checkboxes and headings, each as far in as it is indented', () => {
  const lines = read(
    '# Title\nplain\n\n- one\n  - [ ] two\n\t* [x] three\n    1. four\n  in\n- [X] five\n-not a bullet',
  );
  assert.deepEqual(
    lines.map(l => (l.kind === 'blank' ? 'blank' : `${l.kind} ${l.indent}`)),
    ['heading 0', 'text 0', 'blank', 'bullet 0', 'check 1', 'check 1', 'number 2', 'text 1', 'check 0', 'text 0'],
  );
  const checks = lines.filter(l => l.kind === 'check');
  assert.deepEqual(
    checks.map(l => l.kind === 'check' && [l.box, l.checked]),
    [
      [0, false],
      [1, true],
      [2, true],
    ],
  );
  const number = lines[6];
  assert.ok(number.kind === 'number' && number.number === '1.' && number.spans[0].text === 'four');
  assert.deepEqual(read('a\r\nb').length, 2);
  assert.deepEqual(read(''), [{ kind: 'blank' }]);
});

test('a checkbox of the text is ticked and cleared by its place among the checkboxes', () => {
  const text = '- [ ] one\ntext [ ] here\n  * [x] two\n- [ ] three';
  assert.equal(tick(text, 0, true), '- [x] one\ntext [ ] here\n  * [x] two\n- [ ] three');
  assert.equal(tick(text, 1, false), '- [ ] one\ntext [ ] here\n  * [ ] two\n- [ ] three');
  assert.equal(tick(text, 2, true), '- [ ] one\ntext [ ] here\n  * [x] two\n- [x] three');
  assert.equal(tick(text, 3, true), text);
  /* reading what was ticked gives it as ticked */
  assert.deepEqual(
    read(tick(text, 2, true))
      .filter(l => l.kind === 'check')
      .map(l => l.kind === 'check' && l.checked),
    [false, true, true],
  );
});

test('bold, italic and underline set what is selected apart, and take their marks away again', () => {
  assert.equal(shown(wrap(typed('a ‹word› b'), '**')), 'a **‹word›** b');
  assert.equal(shown(wrap(typed('a **‹word›** b'), '**')), 'a ‹word› b');
  assert.equal(shown(wrap(typed('a ‹**word**› b'), '**')), 'a ‹word› b');
  assert.equal(shown(wrap(typed('a | b'), '*')), 'a *|* b');
  assert.equal(shown(wrap(typed('‹all›'), '<u>', '</u>')), '<u>‹all›</u>');
  assert.equal(shown(wrap(typed('<u>‹all›</u>'), '<u>', '</u>')), '‹all›');
  /* italic inside bold is not taken for the bold */
  assert.equal(shown(wrap(typed('**‹x›**'), '*')), '***‹x›***');
});

test('bullets and checkboxes are put before the lines that are touched, and taken away when all of them have one', () => {
  assert.equal(shown(list(typed('one|'), 'bullet')), '- one|');
  assert.equal(shown(list(typed('- one|'), 'bullet')), 'one|');
  assert.equal(shown(list(typed('|'), 'check')), '- [ ] |');
  assert.equal(shown(list(typed('a\n‹b\n\n  c›\nd'), 'bullet')), 'a\n‹- b\n\n  - c›\nd');
  assert.equal(shown(list(typed('‹- b\n  - c›'), 'bullet')), '‹b\n  c›');
  /* one kind of item becomes the other, and a mixed selection becomes all of what was asked for */
  assert.equal(shown(list(typed('‹- a\n1. b\n- [x] c›'), 'check')), '‹- [ ] a\n- [ ] b\n- [ ] c›');
  assert.equal(shown(list(typed('‹- [ ] a\n- [x] b›'), 'check')), '‹a\nb›');
});

test('a step in and a step out move the lines that are touched', () => {
  assert.equal(shown(indent(typed('- a|'), 1)), '  - a|');
  assert.equal(shown(indent(typed('  - a|'), -1)), '- a|');
  assert.equal(shown(indent(typed('|a'), -1)), '|a');
  assert.equal(shown(indent(typed('x\n‹a\n\n\tb›'), 1)), 'x\n‹  a\n\n  \tb›');
  assert.equal(shown(indent(typed('‹  a\n\tb\n c›'), -1)), '‹a\nb\nc›');
});

test('Enter goes on with a list, and ends it on an item with nothing in it', () => {
  assert.equal(shown(present(enter(typed('- one|')), "enter(typed('- one|'))")), '- one\n- |');
  assert.equal(shown(present(enter(typed('  - [x] one|')), "enter(typed(' - [x] one|'))")), '  - [x] one\n  - [ ] |');
  assert.equal(shown(present(enter(typed('9. nine|')), "enter(typed('9. nine|'))")), '9. nine\n10. |');
  assert.equal(shown(present(enter(typed('- on|e\n- two')), 'what enter answers')), '- on\n- |e\n- two');
  assert.equal(shown(present(enter(typed('- one\n- |')), 'what enter answers')), '- one\n|');
  assert.equal(enter(typed('plain|')), null);
  assert.equal(enter(typed('‹- one›')), null);
});
