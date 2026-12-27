import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MONDAY, theatre } from './theatre.ts';

test('the seat is taken until the ticket comes back', () => {
  const { seats, ticket } = theatre();
  assert.equal(seats.isFree(ticket), false);
});

test('the seat is free at once', async () => {
  const { office, seats, ticket } = theatre();
  await office.giveBack('RED-0001', MONDAY);
  assert.equal(seats.isFree(ticket), true);
});

test('the first one waiting hears about it', async () => {
  const { office, sent } = theatre();
  await office.giveBack('RED-0001', MONDAY);
  assert.match(sent[0], /^joris: Seat C 12 is free/);
});

test('nobody else hears about it', async () => {
  const { office, sent } = theatre();
  await office.giveBack('RED-0001', MONDAY);
  assert.equal(sent.length, 1);
});
