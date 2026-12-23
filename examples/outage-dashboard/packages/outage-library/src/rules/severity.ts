/** How much an outage asks of the control room, the least first. */
export type Severity = 'minor' | 'major' | 'critical';

const ORDER: readonly Severity[] = ['minor', 'major', 'critical'];

/** The most severe of two. */
export const worseOf = (one: Severity, other: Severity): Severity =>
  ORDER.indexOf(one) >= ORDER.indexOf(other) ? one : other;
