import { minutesOf, type Outage } from '../outage.ts';
import type { SeverityRule } from '../rules/severity-rule.ts';
import type { Notice, NoticeListener } from './notice.ts';

/** Judges every outage that is reported, and tells whoever listens of those that are more than minor. */
export class ControlRoom {
  readonly #rule: SeverityRule;
  readonly #listeners = new Set<NoticeListener>();

  constructor(rule: SeverityRule) {
    this.#rule = rule;
  }

  /** Tells a listener of every notice from now on; the answer ends that. */
  listen(listener: NoticeListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  report(outage: Outage): Notice | undefined {
    const severity = this.#rule.severityOf(outage);
    if (severity === 'minor') {
      return undefined;
    }
    const notice: Notice = {
      outage: outage.id,
      severity,
      text: `${outage.feeder}: ${outage.customers} customers without power for ${minutesOf(outage)} minutes.`,
    };
    this.#listeners.forEach(listener => listener(notice));
    return notice;
  }
}
