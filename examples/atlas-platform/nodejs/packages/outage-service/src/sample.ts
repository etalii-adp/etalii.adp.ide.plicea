import type { Outage } from '@atlas/outage-library';

/** The customers the Atlas grid serves. */
export const CUSTOMERS_SERVED = 48_200;

/** The outages of the Atlas grid in November 2026. */
export const SAMPLE_OUTAGES: readonly Outage[] = [
  {
    id: 'OUT-2026-1101',
    feeder: 'Lage Weide 4',
    region: 'Utrecht West',
    began: '2026-11-03T06:12:00Z',
    ended: '2026-11-03T07:40:00Z',
    customers: 1240,
    cause: 'equipment',
  },
  {
    id: 'OUT-2026-1102',
    feeder: 'Overvecht 2',
    region: 'Utrecht North',
    began: '2026-11-09T14:05:00Z',
    ended: '2026-11-09T14:47:00Z',
    customers: 380,
    cause: 'excavation',
  },
  {
    id: 'OUT-2026-1103',
    feeder: 'Lage Weide 4',
    region: 'Utrecht West',
    began: '2026-11-17T21:30:00Z',
    ended: '2026-11-18T01:15:00Z',
    customers: 960,
    cause: 'weather',
  },
  {
    id: 'OUT-2026-1104',
    feeder: 'Rijnsweerd 1',
    region: 'Utrecht East',
    began: '2026-11-24T09:00:00Z',
    ended: '2026-11-24T11:00:00Z',
    customers: 150,
    cause: 'planned',
  },
];
