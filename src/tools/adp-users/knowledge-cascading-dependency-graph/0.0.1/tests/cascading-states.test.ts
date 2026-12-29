/* How the state of every element of a cascading dependency graph is worked out (format/cascade.ts): the share of its
   inputs that are still healthy, all of them 100%, against its knockout and warning thresholds (lower holds out longer); a critical element always red;
   an element without inputs green; and a graph that runs in a circle worked out to the same states in any order. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CascadingDocument, CascadingElement } from '../document';
import { cascade, whySaid } from '../format/cascade';
import { nth, present } from '../../../../../core/platform/present';

const element = (id: string, more: Partial<CascadingElement> = {}): CascadingElement => ({
  id,
  name: id,
  x: 0,
  y: 0,
  knockout: 25,
  ...more,
});
const statesOf = (doc: CascadingDocument): Record<string, string> =>
  Object.fromEntries([...cascade(doc)].map(([id, worked]) => [id, worked.state]));
const depends = (pairs: Array<[string, string]>) => pairs.map(([from, to], i) => ({ id: `d${i}`, from, to }));

test('an element without inputs is green, and red only where it is critical', () => {
  assert.deepEqual(statesOf({ elements: [element('a'), element('b', { critical: true })], dependencies: [] }), {
    a: 'green',
    b: 'red',
  });
});

test('red cascades where the share of healthy inputs falls to the knockout threshold', () => {
  const doc: CascadingDocument = {
    elements: [
      element('p', { critical: true }),
      element('q'),
      element('r'),
      element('s'),
      element('half', { knockout: 50 }),
      element('most'),
      element('all', { knockout: 0 }),
    ],
    dependencies: depends([
      ['p', 'half'],
      ['q', 'half'],
      ['p', 'most'],
      ['q', 'most'],
      ['p', 'all'],
    ]),
  };
  /* one of two healthy is 50%: red at 50, green at 25; none of one healthy is 0%: red even at 0 */
  assert.deepEqual(statesOf(doc), {
    p: 'red',
    q: 'green',
    r: 'green',
    s: 'green',
    half: 'red',
    most: 'green',
    all: 'red',
  });
});

test('an element is yellow where the healthy share falls to its warning and not its knockout, and needs one red input', () => {
  const doc: CascadingDocument = {
    elements: [
      element('p', { critical: true }),
      element('q'),
      element('r'),
      element('warned', { warning: 70 }),
      element('unwarned'),
      element('zero', { warning: 100 }),
    ],
    dependencies: depends([
      ['p', 'warned'],
      ['q', 'warned'],
      ['r', 'warned'],
      ['p', 'unwarned'],
      ['q', 'unwarned'],
      ['q', 'zero'],
    ]),
  };
  const states = statesOf(doc);
  assert.equal(states.warned, 'yellow');
  assert.equal(states.unwarned, 'green');
  /* a threshold of 0 is reached by one red input, and not by none */
  assert.equal(states.zero, 'green');
  assert.equal(
    whySaid(nth(doc.elements, 3), present(cascade(doc).get('warned'), "cascade(doc).get('warned')")),
    '2 of 3 inputs healthy (67%), at most the warning threshold of 70%.',
  );
});

test('a knockout of 100 turns an element red with one red input', () => {
  const doc: CascadingDocument = {
    elements: [element('p', { critical: true }), element('q'), element('x', { knockout: 100 })],
    dependencies: depends([
      ['p', 'x'],
      ['q', 'x'],
    ]),
  };
  assert.equal(statesOf(doc).x, 'red');
});

test('red cascades along a chain, and through a circle, and a circle does not make itself red', () => {
  const chain: CascadingDocument = {
    elements: [element('a', { critical: true }), element('b'), element('c'), element('d')],
    dependencies: depends([
      ['a', 'b'],
      ['b', 'c'],
      ['c', 'd'],
      ['d', 'b'],
    ]),
  };
  /* b has two inputs, a and d: a alone leaves 50% healthy, above 25, so nothing cascades from a without d */
  assert.deepEqual(statesOf(chain), { a: 'red', b: 'green', c: 'green', d: 'green' });
  nth(chain.elements, 1).knockout = 50;
  assert.deepEqual(statesOf(chain), { a: 'red', b: 'red', c: 'red', d: 'red' });
  /* the same with the elements the other way round, where the cascade takes a round per step */
  assert.deepEqual(statesOf({ ...chain, elements: [...chain.elements].reverse() }), {
    a: 'red',
    b: 'red',
    c: 'red',
    d: 'red',
  });
  const circle: CascadingDocument = {
    elements: [element('x'), element('y'), element('z')],
    dependencies: depends([
      ['x', 'y'],
      ['y', 'z'],
      ['z', 'x'],
    ]),
  };
  assert.deepEqual(statesOf(circle), { x: 'green', y: 'green', z: 'green' });
});

test('the states are the same whatever order the elements and dependencies are in', () => {
  const doc: CascadingDocument = {
    elements: [
      element('a', { critical: true }),
      element('b', { knockout: 50 }),
      element('c', { knockout: 50, warning: 90 }),
      element('d', { warning: 60 }),
      element('e'),
    ],
    dependencies: depends([
      ['a', 'b'],
      ['c', 'b'],
      ['b', 'c'],
      ['d', 'c'],
      ['c', 'd'],
      ['a', 'd'],
      ['e', 'd'],
    ]),
  };
  const states = statesOf(doc);
  const turned: CascadingDocument = {
    elements: [...doc.elements].reverse(),
    dependencies: [...doc.dependencies].reverse(),
  };
  assert.deepEqual(statesOf(turned), states);
  /* d has three inputs of which one is healthy: 33%, above 25 and at most 60 */
  assert.deepEqual(states, { a: 'red', b: 'red', c: 'red', d: 'yellow', e: 'green' });
});

test('a dependency on itself, one twice, and one that names no element count for nothing', () => {
  const doc: CascadingDocument = {
    elements: [element('a', { critical: true }), element('b'), element('c', { knockout: 50 })],
    dependencies: depends([
      ['b', 'b'],
      ['a', 'c'],
      ['a', 'c'],
      ['gone', 'c'],
      ['b', 'c'],
    ]),
  };
  const worked = present(cascade(doc).get('c'), "cascade(doc).get('c')");
  assert.deepEqual(worked, { state: 'red', inputs: 2, red: 1 });
});
