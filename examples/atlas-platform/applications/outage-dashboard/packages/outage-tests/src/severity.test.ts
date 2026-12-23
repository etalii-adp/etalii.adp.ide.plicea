import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ControlRoom,
  CustomerRule,
  DurationRule,
  MemoryOutageStore,
  RegionOutageStore,
  StrictestRule,
  type Notice,
  type Outage,
} from '@atlas/outage-library';

const outage = (id: string, minutes: number, customers: number, more: Partial<Outage> = {}): Outage => ({
  id,
  feeder: 'Overvecht 2',
  region: 'Utrecht North',
  began: '2026-11-03T06:00:00Z',
  ended: new Date(Date.parse('2026-11-03T06:00:00Z') + minutes * 60_000).toISOString(),
  customers,
  cause: 'equipment',
  ...more,
});

describe('the severity of an outage', () => {
  it('follows its customers', () => {
    const rule = new CustomerRule();
    assert.deepEqual(
      [499, 500, 1000].map(customers => rule.severityOf(outage('a', 1, customers))),
      ['minor', 'major', 'critical'],
    );
  });

  it('follows how long it lasted, but for planned work', () => {
    const rule = new DurationRule();
    assert.deepEqual(
      [59, 60, 180].map(minutes => rule.severityOf(outage('a', minutes, 1))),
      ['minor', 'major', 'critical'],
    );
    assert.equal(rule.severityOf(outage('a', 300, 1, { cause: 'planned' })), 'minor');
  });

  it('is what the strictest of several rules says', () => {
    const rule = new StrictestRule(new CustomerRule(), new DurationRule());
    assert.equal(rule.name, 'customers and duration');
    assert.equal(rule.severityOf(outage('a', 200, 10)), 'critical');
  });
});

describe('the control room', () => {
  it('tells of an outage that is more than minor, until a listener has heard enough', () => {
    const heard: Notice[] = [];
    const room = new ControlRoom(new CustomerRule());
    const enough = room.listen(notice => heard.push(notice));
    room.report(outage('small', 10, 3));
    room.report(outage('large', 10, 2000));
    enough();
    room.report(outage('later', 10, 2000));
    assert.deepEqual(
      heard.map(notice => `${notice.outage} ${notice.severity}`),
      ['large critical'],
    );
  });
});

describe('a store', () => {
  it('shows the outages of one region', () => {
    const all = new MemoryOutageStore([outage('north', 10, 1), outage('west', 10, 1, { region: 'Utrecht West' })]);
    const west = new RegionOutageStore(all, 'Utrecht West');
    assert.deepEqual(
      west.all().map(one => one.id),
      ['west'],
    );
    assert.equal(west.find('north'), undefined);
    assert.equal(all.find('north')?.id, 'north');
  });
});
