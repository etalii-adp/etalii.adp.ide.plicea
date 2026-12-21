import { customerMinutesOf, minutesOf, type Outage } from './outage.ts';

/** What the outages of a period came to, as a grid operator reports them. */
export interface Summary {
  readonly outages: number;
  readonly customerMinutes: number;
  /** the average minutes without power per customer served (SAIDI) */
  readonly saidi: number;
  /** the average number of interruptions per customer served (SAIFI) */
  readonly saifi: number;
  /** the feeders by the customer minutes they cost, the most first */
  readonly worstFeeders: readonly { readonly feeder: string; readonly customerMinutes: number }[];
}

/** Sums up the outages of a period for the customers a grid serves. */
export function summarize(outages: readonly Outage[], customersServed: number): Summary {
  if (customersServed <= 0) {
    throw new RangeError('A grid serves at least one customer.');
  }
  const byFeeder = new Map<string, number>();
  let customerMinutes = 0;
  let interrupted = 0;
  for (const outage of outages) {
    const cost = customerMinutesOf(outage);
    customerMinutes += cost;
    interrupted += outage.customers;
    byFeeder.set(outage.feeder, (byFeeder.get(outage.feeder) ?? 0) + cost);
  }
  return {
    outages: outages.length,
    customerMinutes,
    saidi: customerMinutes / customersServed,
    saifi: interrupted / customersServed,
    worstFeeders: [...byFeeder]
      .map(([feeder, minutes]) => ({ feeder, customerMinutes: minutes }))
      .sort((a, b) => b.customerMinutes - a.customerMinutes),
  };
}

/** The outages that lasted longer than a number of minutes, the longest first. */
export const longerThan = (outages: readonly Outage[], minutes: number): Outage[] =>
  outages.filter(outage => minutesOf(outage) > minutes).sort((a, b) => minutesOf(b) - minutesOf(a));
