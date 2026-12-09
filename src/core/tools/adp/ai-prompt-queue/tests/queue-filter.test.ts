/* The filter and the search of a prompt queue's Designer view (etalii.adp spec 111, FR-035 to FR-037). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterOf, keeps, NO_FILTER, saysOf, shownOf, type QueueFilter } from '../client/tools-filter';
import { readQueue } from '../client/tools-queue';
import { EXAMPLE } from './queue-example';

const queue = readQueue(EXAMPLE);
const shown = (filter: Partial<QueueFilter>, kept?: ReadonlySet<string>): string[] =>
  shownOf(queue, { ...NO_FILTER, ...filter }, kept).map(entry => entry.type || '(none)');

test('no filter shows every entry', () => {
  assert.deepEqual(shown({}), ['Fix', 'Docs', 'Feature', '(none)']);
});

test('a type is compared ignoring case, with is, is not, contains, is empty and is not empty', () => {
  assert.deepEqual(shown({ conditions: [{ on: 'type', operator: 'is', values: ['docs', 'FIX'] }] }), ['Fix', 'Docs']);
  assert.deepEqual(shown({ conditions: [{ on: 'type', operator: 'is-not', values: ['Docs'] }] }), [
    'Fix',
    'Feature',
    '(none)',
  ]);
  assert.deepEqual(shown({ conditions: [{ on: 'type', operator: 'contains', values: ['f'] }] }), ['Fix', 'Feature']);
  assert.deepEqual(shown({ conditions: [{ on: 'type', operator: 'is-empty', values: [] }] }), ['(none)']);
  assert.deepEqual(shown({ conditions: [{ on: 'type', operator: 'is-not-empty', values: [] }] }), [
    'Fix',
    'Docs',
    'Feature',
  ]);
});

test('a status is one of the states, or none of them', () => {
  assert.deepEqual(shown({ conditions: [{ on: 'status', operator: 'is', values: ['prepared'] }] }), [
    'Feature',
    '(none)',
  ]);
  assert.deepEqual(shown({ conditions: [{ on: 'status', operator: 'is-not', values: ['prepared', 'processed'] }] }), [
    'Docs',
  ]);
});

test('conditions hold all together, or any one is enough', () => {
  const conditions = [
    { on: 'status', operator: 'is', values: ['prepared'] },
    { on: 'type', operator: 'is', values: ['Fix'] },
  ] as const;
  assert.deepEqual(shown({ conditions }), []);
  assert.deepEqual(shown({ match: 'any', conditions }), ['Fix', 'Feature', '(none)']);
});

test('a condition given nothing to compare with keeps every entry', () => {
  assert.deepEqual(shown({ conditions: [{ on: 'type', operator: 'is', values: [] }] }).length, 4);
});

test('the search finds the type and the prompt, ignoring case', () => {
  assert.deepEqual(shown({ search: 'readme' }), ['Docs']);
  assert.deepEqual(shown({ search: 'FEAT' }), ['Feature']);
});

test('an entry added while the filter is on stays in sight', () => {
  const kept = new Set([queue.entries[0].key]);
  assert.deepEqual(shown({ conditions: [{ on: 'status', operator: 'is', values: ['prepared'] }] }, kept), [
    'Fix',
    'Feature',
    '(none)',
  ]);
});

test('a condition says itself as the knowledge designer says its own', () => {
  assert.equal(
    saysOf({ on: 'status', operator: 'is', values: ['prepared', 'processing'] }),
    'Status is Prepared, Processing',
  );
  assert.equal(saysOf({ on: 'type', operator: 'is-empty', values: ['x'] }), 'Type is empty');
  assert.equal(saysOf({ on: 'type', operator: 'contains', values: ['Fix'] }), 'Type contains Fix');
});

test('what the browser kept is read again, and what is not a filter is none', () => {
  assert.deepEqual(filterOf(null), NO_FILTER);
  assert.deepEqual(
    filterOf({
      match: 'any',
      search: 'x',
      conditions: [{ on: 'status', operator: 'is', values: ['prepared', 3] }, { on: 'size', operator: 'is' }, 7],
    }),
    { match: 'any', search: 'x', conditions: [{ on: 'status', operator: 'is', values: ['prepared'] }] },
  );
  assert.equal(keeps(NO_FILTER, queue.entries[0]), true);
});
