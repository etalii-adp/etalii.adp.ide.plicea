import type { Outage } from '../outage.ts';
import type { Severity } from './severity.ts';

/** A way of judging how severe an outage is. */
export interface SeverityRule {
  readonly name: string;
  severityOf(outage: Outage): Severity;
}
