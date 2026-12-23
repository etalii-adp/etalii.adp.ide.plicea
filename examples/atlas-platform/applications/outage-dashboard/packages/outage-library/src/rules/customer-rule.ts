import type { Outage } from '../outage.ts';
import type { SeverityRule } from './severity-rule.ts';
import type { Severity } from './severity.ts';

/** Judges an outage by how many customers are without power. */
export class CustomerRule implements SeverityRule {
  readonly name = 'customers';
  readonly #major: number;
  readonly #critical: number;

  constructor(major = 500, critical = 1000) {
    this.#major = major;
    this.#critical = critical;
  }

  severityOf(outage: Outage): Severity {
    if (outage.customers >= this.#critical) {
      return 'critical';
    }
    return outage.customers >= this.#major ? 'major' : 'minor';
  }
}
