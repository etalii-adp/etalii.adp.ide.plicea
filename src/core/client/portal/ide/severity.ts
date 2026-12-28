/* How bad the problems of an item are: its own, and those of everything under it. */
import { problemsPart } from './window/given-parts';
import type { Item, Severity } from './types';

const rank: Record<Severity, number> = { error: 2, warning: 1, info: 0 };

/* the worst of them, error or warning; notes do not count */
export function worstSeverity(item: Item): Severity | null {
  let severity: Severity | null = null;
  const worse = (candidate: Severity | null) => {
    if (candidate && rank[candidate] && (!severity || rank[candidate] > rank[severity])) {
      severity = candidate;
    }
  };
  for (const problem of problemsPart().now()) {
    if (problem.item === item) {
      worse(problem.severity);
    }
  }
  for (const child of item.children ?? []) {
    worse(worstSeverity(child));
  }
  return severity;
}
