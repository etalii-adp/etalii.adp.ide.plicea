import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MONDAY, theatre } from './theatre.ts';

test('the price goes back', async () => {
  const { office, bank } = theatre();
  await office.giveBack('RED-0001', MONDAY);
  assert.equal(bank.paid[0].cents, 2400);
});

test('the money goes to the account that paid', async () => {
  const { office, bank } = theatre();
  await office.giveBack('RED-0001', MONDAY);
  assert.equal(bank.paid[0].to, 'NL-MILA');
});

test('a ticket is paid back once', async () => {
  const { office, bank } = theatre();
  await office.giveBack('RED-0001', MONDAY);
  await office.giveBack('RED-0001', MONDAY);
  assert.equal(bank.paid.length, 1);
});
