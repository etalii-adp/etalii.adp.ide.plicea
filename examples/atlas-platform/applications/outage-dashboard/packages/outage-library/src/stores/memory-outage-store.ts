import type { Outage } from '../outage.ts';
import type { OutageStore } from './outage-store.ts';

/** Keeps the outages in memory, in the order they were added; one that is added again takes the place of the first. */
export class MemoryOutageStore implements OutageStore {
  readonly #outages = new Map<string, Outage>();

  constructor(outages: readonly Outage[] = []) {
    outages.forEach(outage => this.add(outage));
  }

  add(outage: Outage): void {
    this.#outages.set(outage.id, outage);
  }

  all(): readonly Outage[] {
    return [...this.#outages.values()];
  }

  find(id: string): Outage | undefined {
    return this.#outages.get(id);
  }
}
