import type { Outage } from '../outage.ts';
import type { SeverityRule } from './severity-rule.ts';
import { worseOf, type Severity } from './severity.ts';

/** Several rules as one: an outage is as severe as the strictest of them says. */
export class StrictestRule implements SeverityRule {
  readonly name: string;
  readonly rules: readonly SeverityRule[];

  constructor(...rules: SeverityRule[]) {
    this.rules = rules;
    this.name = rules.map(rule => rule.name).join(' and ');
  }

  severityOf(outage: Outage): Severity {
    return this.rules.map(rule => rule.severityOf(outage)).reduce(worseOf, 'minor');
  }
}
