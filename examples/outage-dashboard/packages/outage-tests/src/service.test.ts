import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import { OutageDashboard, outageServer } from '@atlas/outage-service';
import {
  ControlRoom,
  CustomerRule,
  DurationRule,
  MemoryOutageStore,
  StrictestRule,
  type Outage,
  type Summary,
} from '@atlas/outage-library';

const outages: Outage[] = [
  {
    id: 'OUT-1',
    feeder: 'Lage Weide 4',
    region: 'Utrecht West',
    began: '2026-11-03T06:00:00Z',
    ended: '2026-11-03T07:30:00Z',
    customers: 200,
    cause: 'weather',
  },
];

describe('the outage service', () => {
  let server: Server;
  let base = '';
  before(async () => {
    const room = new ControlRoom(new StrictestRule(new CustomerRule(), new DurationRule()));
    const dashboard = new OutageDashboard(new MemoryOutageStore(outages), room, 1000);
    server = outageServer(dashboard, fileURLToPath(new URL('../../outage-web/', import.meta.url)));
    await new Promise<void>(done => server.listen(0, done));
    base = `http://localhost:${(server.address() as AddressInfo).port}`;
  });
  after(() => server.close());

  it('serves the outages', async () => {
    const answer = await fetch(`${base}/api/outages`);
    assert.equal(answer.status, 200);
    assert.deepEqual(await answer.json(), outages);
  });

  it('serves their summary', async () => {
    const summary = (await (await fetch(`${base}/api/summary`)).json()) as Summary;
    assert.equal(summary.customerMinutes, 18_000);
    assert.equal(summary.saidi, 18);
  });

  it('serves what the control room tells of them', async () => {
    assert.deepEqual(await (await fetch(`${base}/api/notices`)).json(), [
      { outage: 'OUT-1', severity: 'major', text: 'Lage Weide 4: 200 customers without power for 90 minutes.' },
    ]);
  });

  it('refuses a number of minutes that is none', async () => {
    assert.equal((await fetch(`${base}/api/long?minutes=soon`)).status, 400);
  });

  it('serves the web page', async () => {
    const answer = await fetch(`${base}/`);
    assert.match(await answer.text(), /Outages of the Atlas grid/);
  });
});
