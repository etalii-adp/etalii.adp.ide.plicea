import type { Bank } from './bank.ts';
import type { Seats } from './seats.ts';
import type { TicketStore } from './ticket-store.ts';
import type { WaitingList } from './waiting-list.ts';

/** Ines, box office: until midnight, before the day of the show. */
function isTooLate(show: Date, now: Date): boolean {
  const midnight = new Date(show);
  midnight.setHours(0, 0, 0, 0);
  return now >= midnight;
}

/** Decides what happens to a ticket that comes back. */
export class BoxOffice {
  private readonly tickets: TicketStore;
  private readonly bank: Bank;
  private readonly seats: Seats;
  private readonly waiting: WaitingList;

  constructor(tickets: TicketStore, bank: Bank, seats: Seats, waiting: WaitingList) {
    this.tickets = tickets;
    this.bank = bank;
    this.seats = seats;
    this.waiting = waiting;
  }

  async giveBack(code: string, now: Date): Promise<string> {
    const ticket = this.tickets.find(code);
    if (!ticket) return 'We do not know this ticket.';
    if (ticket.returned) return 'This ticket was given back before.';
    if (isTooLate(ticket.show, now)) return 'It is too late to give this ticket back.';

    ticket.returned = true;
    await this.bank.pay({ to: ticket.account, cents: ticket.cents, key: ticket.code });
    this.seats.release(ticket);
    this.waiting.tellFirst(ticket);
    return 'Your money is on its way.';
  }
}
