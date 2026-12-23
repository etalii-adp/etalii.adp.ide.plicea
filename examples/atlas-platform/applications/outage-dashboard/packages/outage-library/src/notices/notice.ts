import type { Severity } from '../rules/severity.ts';

/** What the control room tells of an outage. */
export interface Notice {
  readonly outage: string;
  readonly severity: Severity;
  readonly text: string;
}

/** Who is told: called with every notice. */
export type NoticeListener = (notice: Notice) => void;
