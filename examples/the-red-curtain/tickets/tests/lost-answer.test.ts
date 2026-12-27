import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Bank, Payment } from '../src/bank.ts';
import { RetryingBank } from '../src/retrying-bank.ts';
import { MONDAY, theatre } from './theatre.ts';

/** A bank as banks are: it pays, and then its answer gets lost on the way, twice. */
class ForgetfulBank implements Bank {
  readonly paid: Payment[] = [];
  private readonly seen = new Set<string>();
  private lost = 0;

  async pay(payment: Payment): Promise<void> {
    if (!payment.key || !this.seen.has(payment.key)) {
      this.paid.push(payment);
    }
    if (payment.key) this.seen.add(payment.key);
    if (++this.lost < 3) throw new Error('No answer.');
  }
}

test('a ticket is paid back once, also when the answer gets lost', async () => {
  const bank = new ForgetfulBank();
  const { office } = theatre(new RetryingBank(bank));
  await office.giveBack('RED-0001', MONDAY);
  assert.equal(bank.paid.length, 1);
});
