/* What of a prompt queue its Designer view shows: the tab and the search (etalii.adp spec 111, FR-035 to FR-037; the
   tabs All, Prepared, Processing and Processed took the place of the filter's conditions, Peter, 2026-12-12). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  countsOf,
  filterOf,
  filtering,
  keeps,
  NEXT_SORT,
  NO_FILTER,
  shownOf,
  sorting,
  widthOf,
  type QueueFilter,
} from '../client/filter';
import { readQueue } from '../format/queue';
import { EXAMPLE } from './queue-example';
import { nth } from '../../../../../core/platform/present';

const queue = readQueue(EXAMPLE);
const shown = (filter: Partial<QueueFilter>, kept?: ReadonlySet<string>): string[] =>
  shownOf(queue, { ...NO_FILTER, ...filter }, kept).map(entry => entry.type || '(none)');

test('All shows every entry', () => {
  assert.deepEqual(shown({}), ['Fix', 'Docs', 'Feature', '(none)']);
  assert.equal(filtering(NO_FILTER), false);
});

test('each other tab shows the entries of its state', () => {
  assert.deepEqual(shown({ tab: 'prepared' }), ['Feature', '(none)']);
  assert.deepEqual(shown({ tab: 'processing' }), ['Docs']);
  assert.deepEqual(shown({ tab: 'processed' }), ['Fix']);
  assert.equal(filtering({ tab: 'processed', search: '', sort: 'none' }), true);
});

test('each tab counts its entries', () => {
  assert.deepEqual(countsOf(queue), { all: 4, prepared: 2, processing: 1, processed: 1 });
});

test('the search finds the type and the prompt, ignoring case, within the tab', () => {
  assert.deepEqual(shown({ search: 'readme' }), ['Docs']);
  assert.deepEqual(shown({ search: 'FEAT' }), ['Feature']);
  assert.deepEqual(shown({ tab: 'prepared', search: 'readme' }), []);
  assert.deepEqual(shown({ tab: 'prepared', search: 'without' }), ['(none)']);
});

test('an entry added while a tab or a search leaves entries out stays in sight', () => {
  const kept = new Set([nth(queue.entries, 0).key]);
  assert.deepEqual(shown({ tab: 'prepared' }, kept), ['Fix', 'Feature', '(none)']);
});

test('what the browser kept is read again, and what is not a filter is none', () => {
  assert.deepEqual(filterOf(null), NO_FILTER);
  assert.deepEqual(filterOf({ tab: 'processing', search: 'x' }), { tab: 'processing', search: 'x', sort: 'none' });
  assert.deepEqual(filterOf({ sort: 'desc' }), { ...NO_FILTER, sort: 'desc' });
  assert.deepEqual(filterOf({ sort: 'sideways' }), NO_FILTER);
  assert.deepEqual(filterOf({ tab: 'later', search: 3 }), NO_FILTER);
  /* a filter kept before the tabs keeps its search and shows All */
  assert.deepEqual(
    filterOf({ match: 'any', search: 'x', conditions: [{ on: 'status', operator: 'is', values: ['prepared'] }] }),
    { tab: 'all', search: 'x', sort: 'none' },
  );
  assert.equal(keeps(NO_FILTER, nth(queue.entries, 0)), true);
});

test('a width of the Type column kept in the browser is read again within its bounds', () => {
  assert.equal(widthOf(null), null);
  assert.equal(widthOf('wide'), null);
  assert.equal(widthOf(240.4), 240);
  assert.equal(widthOf(5), 60);
  assert.equal(widthOf(5000), 600);
});

test('the Type column sorts ascending and descending, ignoring case, with the entries of no type last either way', () => {
  assert.deepEqual(shown({ sort: 'asc' }), ['Docs', 'Feature', 'Fix', '(none)']);
  assert.deepEqual(shown({ sort: 'desc' }), ['Fix', 'Feature', 'Docs', '(none)']);
  assert.deepEqual(shown({ sort: 'asc', tab: 'prepared' }), ['Feature', '(none)']);
  assert.deepEqual(shown({ sort: 'none' }), ['Fix', 'Docs', 'Feature', '(none)']);
});

test('a press on the Type header goes ascending, descending and back to the order of the file', () => {
  assert.equal(NEXT_SORT.none, 'asc');
  assert.equal(NEXT_SORT.asc, 'desc');
  assert.equal(NEXT_SORT.desc, 'none');
  assert.equal(sorting(NO_FILTER), false);
  assert.equal(sorting({ ...NO_FILTER, sort: 'asc' }), true);
  /* sorting is not filtering: the count still says how many there are */
  assert.equal(filtering({ ...NO_FILTER, sort: 'asc' }), false);
});
