import type { Bank } from '../src/bank.ts';
import { BoxOffice } from '../src/box-office.ts';
import { PracticeBank } from '../src/practice-bank.ts';
import { Seats } from '../src/seats.ts';
import type { Ticket } from '../src/ticket.ts';
import { MemoryTicketStore } from '../src/ticket-store.ts';
import { WaitingList } from '../src/waiting-list.ts';

/** A small theatre for one test: one ticket for Saturday at eight, and two people waiting. */
export function theatre<B extends Bank = PracticeBank>(bank: B = new PracticeBank() as unknown as B) {
  const ticket: Ticket = { code: 'RED-0001', seat: 'C 12', show: new Date('2027-03-20T20:00'), cents: 2400, account: 'NL-MILA', returned: false };
  const sent: string[] = [];
  const seats = new Seats();
  const post = { send: (to: string, text: string) => void sent.push(`${to}: ${text}`) };
  const office = new BoxOffice(new MemoryTicketStore([ticket]), bank, seats, new WaitingList(['joris', 'elif'], post));
  return { ticket, bank, seats, sent, office };
}
export const MONDAY = new Date('2027-03-15T12:00');
