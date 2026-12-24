import { readFileSync } from 'node:fs';
import type { Outage, OutageStore } from '@atlas/outage-library';

/** The outages of a JSON file, which is read each time, so that a change in it shows at once. */
export class FileOutageStore implements OutageStore {
  readonly #path: string;

  constructor(path: string) {
    this.#path = path;
  }

  all(): readonly Outage[] {
    return JSON.parse(readFileSync(this.#path, 'utf8')) as Outage[];
  }

  find(id: string): Outage | undefined {
    return this.all().find(outage => outage.id === id);
  }
}
