/* Work that nobody waits for gives way to what a page asks for (src/core/service/common/activity.ts): the files of a
   large project are looked at once nothing was asked for a moment, and never later than the time it gives way in all. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activityFor, asked, GIVES_WAY_MS, QUIET_MS, quiet } from '../../src/core/service/common/activity';

/* a clock that moves only as the work waits */
function clockOf(): { now: () => number; wait: (ms: number) => Promise<void>; at: number } {
  const clock = {
    at: 1_000_000,
    now: () => clock.at,
    wait: (ms: number) => {
      clock.at += ms;
      return Promise.resolve();
    },
  };
  activityFor(clock);
  return clock;
}

test('work that nobody waits for goes on at once where nothing was asked for a while', async () => {
  const clock = clockOf();
  clock.at += QUIET_MS;
  const task = { spentMs: 0 };
  await quiet(task);
  assert.equal(task.spentMs, 0);
});

test('it waits while a call is answered, and for a moment after it was', async () => {
  const clock = clockOf();
  const answered = asked();
  answered();
  const task = { spentMs: 0 };
  await quiet(task);
  assert.equal(task.spentMs, QUIET_MS);
  assert.equal(clock.at, 1_000_000 + QUIET_MS);
});

test('a page that keeps asking does not keep the work from going on for longer than it gives way in all', async () => {
  const clock = clockOf();
  asked();
  const task = { spentMs: 0 };
  await quiet(task);
  assert.equal(task.spentMs, GIVES_WAY_MS);
  const at = clock.at;
  await quiet(task);
  assert.equal(clock.at, at, 'it waited again once it gave way for the whole time');
});
