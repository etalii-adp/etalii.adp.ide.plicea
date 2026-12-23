import { minutesOf, type Outage } from '../outage.ts';
import type { SeverityRule } from './severity-rule.ts';
import type { Severity } from './severity.ts';

/** Judges an outage by how long it lasted; planned work may take its time. */
export class DurationRule implements SeverityRule {
  readonly name = 'duration';
  readonly #major: number;
  readonly #critical: number;

  constructor(major = 60, critical = 180) {
    this.#major = major;
    this.#critical = critical;
  }

  severityOf(outage: Outage): Severity {
    const minutes = minutesOf(outage);
    if (outage.cause === 'planned' || minutes < this.#major) {
      return 'minor';
    }
    return minutes >= this.#critical ? 'critical' : 'major';
  }
}
