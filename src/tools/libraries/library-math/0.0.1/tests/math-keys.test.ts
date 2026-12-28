/* The keyboard of the math designers (keys.ts, etalii.adp spec 121, FR-013 to FR-021): formulas typed as they are said
   build up into fractions, scripts, roots, fences and signs, and the arrows, Tab, Backspace and the selection move by
   the structure. Each formula is held to the linear text it is (linear.ts), which says its structure plainly. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { editingOf, selectedRange, caretRow, type Editing, type Key } from '../notation/keys';
import { pressed, grownSelection, shrunkSelection } from '../notation/keys/pressed';
import { typed } from '../notation/keys/typed';
import { wrapped, swappedSides } from '../notation/keys/to-matrix';
import { linearOf } from '../notation/linear';
import { formulaOfLinear } from '../notation/formula-of-linear';
import { emptySlots, slotXml, rowItemsXml } from '../formula';
import { rowOf } from '../items-of';
import { readXml } from '../xml';
import { nth, present } from '../../../../../core/platform/present';

/* types a text, sign by sign; {Name} presses a key, with + for Shift and ^ for Control (as {^+ArrowUp}) */
function typing(text: string, state: Editing = editingOf([])): Editing {
  let now = state;
  for (let at = 0; at < text.length; at++) {
    if (text[at] === '{' && text.indexOf('}', at) > at + 1) {
      const end = text.indexOf('}', at);
      let name = text.slice(at + 1, end);
      const key: { -readonly [K in keyof Key]: Key[K] } = { key: '' };
      while (/^[\^+]/.test(name)) {
        if (name.startsWith('^')) {
          key.control = true;
        } else {
          key.shift = true;
        }
        name = name.slice(1);
      }
      key.key = name;
      const answer = pressed(now, key);
      if (answer) {
        now = answer.state;
      }
      at = end;
      continue;
    }
    now = typed(now, nth(text, at)).state;
  }
  return now;
}
const linear = (text: string): string => linearOf(typing(text).row);

test('a fraction takes the operand before /, and the caret goes to its denominator', () => {
  assert.equal(linear('1+x/2'), '1+\\frac{x}{2}');
  assert.equal(linear('ab/c+1'), '\\frac{ab}{c+1}');
  assert.equal(linear('/'), '\\frac{}{}');
});

test('the quadratic formula is typed as it is said', () => {
  assert.equal(linear('x=(-b+-sqrt b^2-4ac{ArrowRight})/(2a)'), 'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}');
});

test('a script is left by itself after a single digit, and goes on with the next digit', () => {
  assert.equal(linear('x^2+1'), 'x^2+1');
  assert.equal(linear('x^23'), 'x^{23}');
  assert.equal(linear('x_i^2'), 'x_i^2');
  assert.equal(linear('e^ipi'), 'e^i\\pi');
});

test('words build up: functions at the end of any run, Greek letters only as a whole run', () => {
  assert.equal(linear('sinx'), '\\sin x');
  assert.equal(linear('2sinh x'), '2\\sinh x');
  assert.equal(linear('alpha+epsilon'), '\\alpha+\\epsilon');
  assert.equal(linear('pi r^2'), '\\pi r^2');
  assert.equal(linear('sum i=1{Tab}n{ArrowRight} i'), '\\sum_{i=1}^n i');
  assert.equal(linear('int_0^1 x dx'), '\\int_0^1 xdx');
  assert.equal(linear('lim x->0{ArrowRight}x'), '\\lim_{x\\to0}x');
});

test('commands are completed after \\, and an unknown one is kept in red', () => {
  assert.equal(linear('\\frac 1{Tab}2'), '\\frac{1}{2}');
  assert.equal(linear('\\alp '), '\\alpha');
  assert.equal(linear('\\vec v'), '\\vec{v}');
  assert.equal(linear('\\foo '), '\\foo');
  assert.equal(linear('\\matrix 1{Tab}2{Tab}3{Tab}4'), '\\begin{matrix}1 & 2 \\\\ 3 & 4\\end{matrix}');
});

test('pairs of signs turn into one, and Tab cycles a sign through its look-alikes', () => {
  assert.equal(linear('a<=b'), 'a\\leq b');
  assert.equal(linear('a->b'), 'a\\to b');
  assert.equal(linear('a!=b'), 'a\\neq b');
  assert.equal(linear('p<=>q'), 'p\\Leftrightarrow q');
  assert.equal(linear('a<={Tab}b'), 'a⩽b');
  assert.equal(linear('a<={Tab}{Tab}{Tab}{Tab}b'), 'a\\leq b');
});

test('fences wait for their closing sign, and | closes an absolute value', () => {
  assert.equal(linear('(a+b)c'), '(a+b)c');
  assert.equal(linear('|x|+1'), '|x|+1');
  assert.equal(linear('[a,b]'), '[a,b]');
});

test('Tab visits the empty slots in reading order and then leaves the formula', () => {
  const state = typing('\\frac ');
  assert.equal(emptySlots(state.row).length, 2);
  const one = present(pressed(state, { key: 'Tab' }), "pressed(state, { key: 'Tab' })");
  assert.deepEqual(one.state.caret.path, [[0, 1]]);
  const two = present(pressed(one.state, { key: 'Tab' }), "pressed(one.state, { key: 'Tab' })");
  assert.equal(two.out, 'next');
});

test('the arrows move by the layout: into and out of slots, up and down a fraction', () => {
  let state = typing('a/b');
  assert.deepEqual(state.caret.path, [[0, 1]]);
  state = present(pressed(state, { key: 'ArrowUp' }), "pressed(state, { key: 'ArrowUp' })").state;
  assert.deepEqual(state.caret.path, [[0, 0]]);
  state = present(pressed(state, { key: 'ArrowRight' }), "pressed(state, { key: 'ArrowRight' })").state;
  assert.deepEqual(state.caret, { path: [[0, 1]], at: 0 });
  state = present(pressed(state, { key: 'ArrowRight' }), "pressed(state, { key: 'ArrowRight' })").state;
  state = present(pressed(state, { key: 'ArrowRight' }), "pressed(state, { key: 'ArrowRight' })").state;
  assert.deepEqual(state.caret, { path: [], at: 1 });
  assert.equal(present(pressed(state, { key: 'ArrowRight' }), "pressed(state, { key: 'ArrowRight' })").out, 'next');
  assert.equal(
    present(pressed(editingOf([]), { key: 'ArrowUp' }), "pressed(editingOf([]), { key: 'ArrowUp' })").out,
    'up',
  );
});

test('Backspace takes digits one at a time, enters a box, and undoes a script it starts', () => {
  assert.equal(linear('123{Backspace}'), '12');
  assert.equal(linear('x^2{Backspace}'), 'x^2');
  assert.equal(linear('x^2{Backspace}{Backspace}'), 'x^{}');
  assert.equal(linear('x^2{Backspace}{Backspace}{Backspace}'), 'x');
  assert.equal(linear('\\frac {Backspace}'), '');
  assert.equal(linear('ab{Shift+ArrowLeft}'), 'ab');
  assert.equal(linear('abc{+ArrowLeft}{+ArrowLeft}{Backspace}'), 'a');
});

test('the selection grows by the structure and shrinks back', () => {
  let state = typing('a+bc=d');
  state = present(pressed(state, { key: 'ArrowLeft' }), "pressed(state, { key: 'ArrowLeft' })").state;
  state = present(pressed(state, { key: 'ArrowLeft' }), "pressed(state, { key: 'ArrowLeft' })").state;
  state = present(pressed(state, { key: 'ArrowLeft' }), "pressed(state, { key: 'ArrowLeft' })").state;
  state = grownSelection(state);
  assert.deepEqual(selectedRange(state), [2, 4]);
  state = grownSelection(state);
  assert.deepEqual(selectedRange(state), [0, 4]);
  state = grownSelection(state);
  assert.deepEqual(selectedRange(state), [0, 6]);
  state = shrunkSelection(state);
  assert.deepEqual(selectedRange(state), [0, 4]);
  assert.equal(linearOf(wrapped(state, 'sqrt').row), '\\sqrt{a+bc}=d');
});

test('a fraction of what is selected, a wrap of the operand before the caret, and sides swapped', () => {
  assert.equal(linear('a+b{^+ArrowUp}{^+ArrowUp}/2'), '\\frac{a+b}{2}');
  assert.equal(linearOf(wrapped(typing('1+x'), 'sqrt').row), '1+\\sqrt{x}');
  assert.equal(linearOf(swappedSides(typing('x<2')).row), '2>x');
  assert.equal(caretRow(typing('x')).length, 1);
});

test('linear text reads back as the formula it was written from', () => {
  for (const text of [
    '\\frac{a}{b}+\\sqrt[3]{x}',
    'x_i^2+y_{ij}',
    '\\sum_{i=1}^n i^2',
    '\\int_0^\\infty e^{-x}dx',
    '\\begin{pmatrix}1 & 2 \\\\ 3 & 4\\end{pmatrix}',
    '\\left\\{x\\right.',
    '\\vec{v}\\cdot\\hat{n}',
    '\\sin x+\\operatorname{erf}(x)',
    '\\begin{cases}1 & x>0 \\\\ 0 & x\\leq 0\\end{cases}',
  ]) {
    const once = linearOf(formulaOfLinear(text));
    assert.equal(linearOf(formulaOfLinear(once)), once, text);
  }
  assert.equal(linearOf(formulaOfLinear('\\frac{a}{b}+\\sqrt[3]{x}')), '\\frac{a}{b}+\\sqrt[3]{x}');
  /* a script after a closing sign belongs to the whole fence */
  const squared = formulaOfLinear('(a+b)^2');
  assert.equal(squared.length, 1);
  assert.equal(squared[0]?.kind === 'box' && squared[0].shape, 'sup');
  assert.equal(linearOf(formulaOfLinear('\\left(x+\\frac{b}{2a}\\right)^2=0')), '(x+\\frac{b}{2a})^2=0');
  assert.equal(slotXml(formulaOfLinear('x^2')), '<msup><mi>x</mi><mn>2</mn></msup>');
  assert.equal(rowItemsXml(formulaOfLinear('\\sin x')), '<mi>sin</mi><mo>\u2061</mo><mi>x</mi>');
});

test('a square root of several children reads as one root of their row, not as markup kept as it was', () => {
  const text = '<msqrt><mo>−</mo><mi>Δ</mi></msqrt>';
  const [item] = rowOf(present(readXml(text).root, 'readXml(text).root'), text);
  assert.equal(item?.kind, 'box');
  assert.equal(linearOf([item]), '\\sqrt{-\\Delta}');
});
