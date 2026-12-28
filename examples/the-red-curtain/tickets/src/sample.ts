import type { Ticket } from './ticket.ts';

/** A few tickets to rehearse with. */
export const TICKETS: Ticket[] = [
  { code: 'RED-0001', seat: 'C 12', show: new Date('2027-03-20T20:00'), cents: 2400, account: 'NL-MILA', returned: false },
  { code: 'RED-0002', seat: 'C 13', show: new Date('2027-03-20T20:00'), cents: 2400, account: 'NL-NOOR', returned: false },
];
export const WAITING = ['joris@example.org', 'elif@example.org'];
