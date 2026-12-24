import {
  longerThan,
  summarize,
  type ControlRoom,
  type Notice,
  type Outage,
  type OutageStore,
  type Summary,
} from '@atlas/outage-library';
import type { RequestLog } from './request-log.ts';

/** What the service answers with: the outages of a store, their summary, and what the control room tells of them. */
export class OutageDashboard {
  /** Who writes down what is asked; without it nobody does. */
  log?: RequestLog;

  readonly #store: OutageStore;
  readonly #room: ControlRoom;
  readonly #customersServed: number;

  constructor(store: OutageStore, room: ControlRoom, customersServed: number) {
    this.#store = store;
    this.#room = room;
    this.#customersServed = customersServed;
  }

  outages(): readonly Outage[] {
    return this.#store.all();
  }

  summary(): Summary {
    return summarize(this.#store.all(), this.#customersServed);
  }

  /** What the control room tells of the outages that are more than minor. */
  notices(): readonly Notice[] {
    return this.#store.all().flatMap(outage => this.#room.report(outage) ?? []);
  }

  longerThan(minutes: number): readonly Outage[] {
    return longerThan(this.#store.all(), minutes);
  }
}
