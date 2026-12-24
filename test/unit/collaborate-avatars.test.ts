/* The avatars of a collaboration (spec 102, research R10; FR-037): sixteen figures, twelve colours, and no pair twice. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AVATAR_COLOURS, Avatars, FIGURES } from '../../src/core/storage/collaborate/avatars';
import type { Avatar } from '../../src/core/storage/collaborate/protocol';

test('there are sixteen figures and twelve colours, each once', () => {
  assert.equal(new Set(FIGURES).size, 16);
  assert.equal(new Set(AVATAR_COLOURS).size, 12);
});

test('eleven participants share no figure and no colour as long as there are enough, and never a pair', () => {
  const avatars = new Avatars();
  const taken: Avatar[] = [];
  for (let i = 0; i < 40; i++) {
    taken.push(avatars.next(taken));
  }
  assert.equal(new Set(taken.slice(0, 12).map(a => a.colour)).size, 12);
  assert.equal(new Set(taken.slice(0, 12).map(a => a.figure)).size, 12);
  assert.equal(new Set(taken.map(a => `${a.figure}/${a.colour}`)).size, 40);
});

test('two collaborations draw their avatars in another order', () => {
  const firsts = new Set(Array.from({ length: 30 }, () => JSON.stringify(new Avatars().next([]))));
  assert.ok(firsts.size > 5);
});
