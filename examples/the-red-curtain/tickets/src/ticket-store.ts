import type { Ticket } from './ticket.ts';

export interface TicketStore {
  find(code: string): Ticket | undefined;
}

export class MemoryTicketStore implements TicketStore {
  private readonly tickets: readonly Ticket[];

  constructor(tickets: readonly Ticket[]) {
    this.tickets = tickets;
  }

  find(code: string): Ticket | undefined {
    return this.tickets.find(ticket => ticket.code === code.trim().toUpperCase());
  }
}
