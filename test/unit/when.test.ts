/* A moment in a few words, as the log, the notes and the agent word one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daysBetween, inFull, momentOf, whenOf } from '../../src/core/storage/text';

const now = new Date(2026, 11, 2, 9, 30);

test('a moment is worded by how many days ago it was by the calendar, and not by the hours since', () => {
  assert.equal(whenOf(new Date(2026, 11, 2, 0, 5), now), 'Today 00:05');
  assert.equal(whenOf(new Date(2026, 11, 1, 23, 55), now), 'Yesterday 23:55');
  assert.equal(whenOf(new Date(2026, 10, 30, 9, 31), now), '30 Nov');
  assert.equal(whenOf(new Date(2025, 11, 31, 12, 0), now), '31 Dec 2025');
  assert.equal(inFull(new Date(2026, 10, 4, 7, 8)), '4 Nov 2026, 07:08');
  assert.equal(daysBetween(new Date(2026, 11, 1, 23, 59), new Date(2026, 11, 2, 0, 0)), 1);
  assert.equal(daysBetween(new Date(2026, 11, 2, 0, 0), new Date(2026, 11, 2, 23, 59)), 0);
  /* a day that is an hour shorter or longer is one day all the same */
  assert.equal(daysBetween(new Date(2026, 2, 28, 12, 0), new Date(2026, 2, 30, 12, 0)), 2);
  assert.equal(daysBetween(new Date(2026, 9, 24, 12, 0), new Date(2026, 9, 26, 1, 0)), 2);
});

test('what an example says of a commit in words is a moment that reads as those words again', () => {
  for (const [words, days] of [
    ['Today 10:42', 0],
    ['Yesterday 17:20', 1],
    ['24 Nov', 8],
  ] as const) {
    assert.equal(whenOf(momentOf(words, days, now), now), words);
  }
  assert.equal(inFull(momentOf('24 Nov', 8, now)), '24 Nov 2026, 12:00');
});
