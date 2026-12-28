import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldsOf, knownAs, membersIn, namesIn, stated } from '../../src/core/platform/fields';

test('the names of an object are its own, in the order they were written', () => {
  const inherited = Object.create({ above: 1 }) as { above: number; own?: number };
  inherited.own = 2;
  assert.deepEqual(namesIn(inherited), ['own']);
  assert.deepEqual(namesIn({ b: 1, a: 2 }), ['b', 'a']);
  assert.deepEqual(namesIn({}), []);
});

test('a member that is undefined is as one that is not there, and one that is null or empty is there', () => {
  const look: { fill?: string | null; line?: string | undefined; size?: number } = {
    fill: null,
    line: undefined,
    size: 0,
  };
  assert.deepEqual(membersIn(look), [
    ['fill', null],
    ['size', 0],
  ]);
});

test('an object as its fields, or as what it is known to be, is the same object', () => {
  const at = { x: 1 };
  fieldsOf(at).x = 2;
  assert.equal(at.x, 2);
  assert.equal(knownAs<{ y?: number }>(at), at);
});

test('what is stated leaves out the members that are undefined and keeps every other, null and nought too', () => {
  const look = { fill: undefined, line: null, size: 0, name: '' };
  assert.deepEqual(Object.keys(stated(look)), ['line', 'size', 'name']);
  assert.deepEqual(Object.keys(look), ['fill', 'line', 'size', 'name']);
});
