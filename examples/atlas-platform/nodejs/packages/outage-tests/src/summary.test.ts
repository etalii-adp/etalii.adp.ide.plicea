import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { longerThan, minutesOf, summarize, type Outage } from '@atlas/outage-library';

const outage = (id: string, feeder: string, minutes: number, customers: number): Outage => ({
  id,
  feeder,
  region: 'Utrecht West',
  began: '2026-11-03T06:00:00Z',
  ended: new Date(Date.parse('2026-11-03T06:00:00Z') + minutes * 60_000).toISOString(),
  customers,
  cause: 'equipment',
});

describe('minutesOf', () => {
  it('counts the minutes between the beginning and the end', () => {
    assert.equal(minutesOf(outage('a', 'F1', 88, 10)), 88);
  });

  it('refuses an outage that ends before it begins', () => {
    assert.throws(() => minutesOf({ ...outage('b', 'F1', 10, 10), ended: '2026-11-03T05:00:00Z' }), RangeError);
  });
});

describe('summarize', () => {
  const outages = [outage('a', 'F1', 60, 100), outage('b', 'F2', 30, 400), outage('c', 'F1', 10, 50)];

  it('sums the customer minutes', () => {
    assert.equal(summarize(outages, 1000).customerMinutes, 6000 + 12000 + 500);
  });

  it('works out SAIDI and SAIFI per customer served', () => {
    const summary = summarize(outages, 1000);
    assert.equal(summary.saidi, 18.5);
    assert.equal(summary.saifi, 0.55);
  });

  it('lists the feeders that cost the most first', () => {
    assert.deepEqual(
      summarize(outages, 1000).worstFeeders.map(one => one.feeder),
      ['F2', 'F1'],
    );
  });
});

describe('longerThan', () => {
  it('keeps the outages longer than the minutes, the longest first', () => {
    const long = longerThan([outage('a', 'F1', 20, 1), outage('b', 'F1', 90, 1), outage('c', 'F1', 45, 1)], 30);
    assert.deepEqual(
      long.map(one => one.id),
      ['b', 'c'],
    );
  });
});
