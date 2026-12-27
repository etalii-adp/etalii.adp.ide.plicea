import type { Bank, Payment } from './bank.ts';

/** A bank for tests and rehearsals. It always answers. */
export class PracticeBank implements Bank {
  readonly paid: Payment[] = [];

  async pay(payment: Payment): Promise<void> {
    this.paid.push(payment);
  }
}
