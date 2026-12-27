import type { Bank, Payment } from './bank.ts';

/** The real bank, over the web. */
export class WebBank implements Bank {
  private readonly address: string;

  constructor(address: string) {
    this.address = address;
  }

  async pay(payment: Payment): Promise<void> {
    const answer = await fetch(`${this.address}/payments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(payment.key ? { 'idempotency-key': payment.key } : {}) },
      body: JSON.stringify({ to: payment.to, cents: payment.cents }),
      signal: AbortSignal.timeout(5000),
    });
    if (!answer.ok) {
      throw new Error(`The bank says ${answer.status}.`);
    }
  }
}
