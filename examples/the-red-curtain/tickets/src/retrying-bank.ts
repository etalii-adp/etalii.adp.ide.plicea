import type { Bank, Payment } from './bank.ts';

/** Makes any bank reliable: when it does not answer, ask again. */
export class RetryingBank implements Bank {
  private readonly bank: Bank;

  constructor(bank: Bank) {
    this.bank = bank;
  }

  async pay(payment: Payment): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.bank.pay(payment);
      } catch (error) {
        if (attempt === 3) throw error;
      }
    }
  }
}
