import type { Outage } from '../outage.ts';
import type { OutageStore } from './outage-store.ts';

/** Another store, of which only the outages of one region are seen. */
export class RegionOutageStore implements OutageStore {
  readonly region: string;
  readonly #store: OutageStore;

  constructor(store: OutageStore, region: string) {
    this.region = region;
    this.#store = store;
  }

  all(): readonly Outage[] {
    return this.#store.all().filter(outage => outage.region === this.region);
  }

  find(id: string): Outage | undefined {
    const found = this.#store.find(id);
    return found?.region === this.region ? found : undefined;
  }
}
