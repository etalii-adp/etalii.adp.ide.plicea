import type { Outage } from '../outage.ts';

/** Where the outages are kept. */
export interface OutageStore {
  all(): readonly Outage[];
  find(id: string): Outage | undefined;
}
