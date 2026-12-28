import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MONDAY, theatre } from './theatre.ts';

test('a ticket comes back with its code alone', async () => {
  const { office } = theatre();
  assert.equal(await office.giveBack('RED-0001', MONDAY), 'Your money is on its way.');
});

test('small letters and spaces are fine', async () => {
  const { office } = theatre();
  assert.equal(await office.giveBack(' red-0001 ', MONDAY), 'Your money is on its way.');
});

test('an unknown code is refused', async () => {
  const { office, bank } = theatre();
  assert.equal(await office.giveBack('RED-9999', MONDAY), 'We do not know this ticket.');
  assert.equal(bank.paid.length, 0);
});

test('a ticket is accepted two days before the show', async () => {
  const { office } = theatre();
  assert.equal(await office.giveBack('RED-0001', new Date('2027-03-18T20:00')), 'Your money is on its way.');
});

test('a ticket is refused an hour before the show', async () => {
  const { office } = theatre();
  assert.equal(await office.giveBack('RED-0001', new Date('2027-03-20T19:00')), 'It is too late to give this ticket back.');
});

test('a ticket is accepted on the evening before the show', async () => {
  const { office } = theatre();
  assert.equal(await office.giveBack('RED-0001', new Date('2027-03-19T23:00')), 'Your money is on its way.');
});
