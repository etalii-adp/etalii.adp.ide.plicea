import type { Ticket } from './ticket.ts';

/** Which seats are free, on which evening. */
export class Seats {
  private readonly free = new Set<string>();

  release(ticket: Ticket): void {
    this.free.add(`${ticket.show.toDateString()} ${ticket.seat}`);
  }

  isFree(ticket: Ticket): boolean {
    return this.free.has(`${ticket.show.toDateString()} ${ticket.seat}`);
  }
}
