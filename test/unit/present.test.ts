import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leading, nth } from '../../src/core/platform/present';

test('an element at a place in the list is handed over, also one that is undefined itself', () => {
  assert.equal(nth(['a', 'b'], 1), 'b');
  assert.equal(nth('ab', 0), 'a');
  assert.equal(nth(new Uint8Array([4, 5]), 1), 5);
  const none: Array<string | undefined> = [undefined];
  assert.equal(nth(none, 0), undefined);
});

test('a place that is not in the list is an error that names the place and the length', () => {
  const says = { name: 'RangeError', message: 'There is no element 2 in a list of 2' };
  assert.throws(() => nth(['a', 'b'], 2), says);
  assert.throws(() => nth(['a', 'b'], -1), RangeError);
  assert.throws(() => nth([], 0), RangeError);
  assert.throws(() => nth(['a'], Number.NaN), RangeError);
});

test('a list is taken apart by the elements it is known to begin with, and is refused where it is shorter', () => {
  const [name, value, ...rest] = leading('a=b=c'.split('='), 2);
  assert.deepEqual([name.toUpperCase(), value.toUpperCase(), rest], ['A', 'B', ['c']]);
  assert.throws(() => leading('a'.split('='), 2), { name: 'RangeError', message: 'A list of 1 has no 2 elements' });
});
