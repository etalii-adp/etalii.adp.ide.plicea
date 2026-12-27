import type { Bank } from './bank.ts';
import { BoxOffice } from './box-office.ts';
import { ConsolePost } from './post.ts';
import { PracticeBank } from './practice-bank.ts';
import { RetryingBank } from './retrying-bank.ts';
import { TICKETS, WAITING } from './sample.ts';
import { Seats } from './seats.ts';
import { MemoryTicketStore } from './ticket-store.ts';
import { WaitingList } from './waiting-list.ts';
import { WebBank } from './web-bank.ts';

function openBank(kind: string): Bank {
  switch (kind) {
    case 'practice':
      return new PracticeBank();
    case 'real':
      return new RetryingBank(new WebBank(process.env.BANK_ADDRESS ?? 'https://bank.example.org'));
    default:
      throw new Error(`BANK is practice or real, not ${kind}.`);
  }
}

/** Puts the box office together. */
export function composeBoxOffice(): BoxOffice {
  return new BoxOffice(
    new MemoryTicketStore(TICKETS),
    openBank(process.env.BANK ?? 'practice'),
    new Seats(),
    new WaitingList(WAITING, new ConsolePost()),
  );
}
