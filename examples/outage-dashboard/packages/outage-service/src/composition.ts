import {
  ControlRoom,
  CustomerRule,
  DurationRule,
  MemoryOutageStore,
  RegionOutageStore,
  StrictestRule,
  type OutageStore,
} from '@atlas/outage-library';
import { FileOutageStore } from './file-outage-store.ts';
import { OutageDashboard } from './outage-dashboard.ts';
import { ConsoleRequestLog } from './request-log.ts';
import { CUSTOMERS_SERVED, SAMPLE_OUTAGES } from './sample.ts';

/* where the outages are kept: OUTAGE_STORE says memory, which holds the outages of the sample, or file */
function openStore(kept: string): OutageStore {
  switch (kept) {
    case 'memory':
      return new MemoryOutageStore(SAMPLE_OUTAGES);
    case 'file':
      return new FileOutageStore(process.env.OUTAGE_FILE ?? 'outages.json');
    default:
      throw new Error(`OUTAGE_STORE is memory or file, not ${kept}.`);
  }
}

/** Puts the service together as the settings of the environment and the command line ask. */
export function composeDashboard(): OutageDashboard {
  let store = openStore(process.env.OUTAGE_STORE ?? 'memory');
  const region = process.env.OUTAGE_REGION;
  if (region) {
    store = new RegionOutageStore(store, region);
  }
  const room = new ControlRoom(new StrictestRule(new CustomerRule(), new DurationRule()));
  const dashboard = new OutageDashboard(store, room, CUSTOMERS_SERVED);
  if (process.argv.includes('--log')) {
    dashboard.log = new ConsoleRequestLog();
  }
  return dashboard;
}
