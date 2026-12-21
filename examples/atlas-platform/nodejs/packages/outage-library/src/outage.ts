/** An interruption of the power on a feeder of the grid. */
export interface Outage {
  readonly id: string;
  readonly feeder: string;
  readonly region: string;
  /** when it began and ended, as ISO 8601 times */
  readonly began: string;
  readonly ended: string;
  /** how many customers were without power */
  readonly customers: number;
  readonly cause: 'weather' | 'equipment' | 'excavation' | 'planned';
}

/** How long an outage lasted, in whole minutes. */
export function minutesOf(outage: Outage): number {
  const ms = Date.parse(outage.ended) - Date.parse(outage.began);
  if (!Number.isFinite(ms) || ms < 0) {
    throw new RangeError(`Outage ${outage.id} ends before it begins.`);
  }
  return Math.round(ms / 60_000);
}

/** The customer minutes an outage cost: its customers times its minutes. */
export const customerMinutesOf = (outage: Outage): number => outage.customers * minutesOf(outage);
