/* What moves the cube: that it arrives where the document is, backwards too, and stops in a whole position. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Player } from '../client/player';
import { SOLVED, turned } from '../model/cube';
import { turnsOf } from '../model/turns';

const run = (player: Player, seconds = 30): void => {
  for (let at = 0; at < seconds * 60; at++) {
    player.tick(1 / 60);
  }
};

test('it makes every turn, and takes back what is no longer there', () => {
  const player = new Player();
  const turns = turnsOf("R U2 F' x M E' y2");
  player.to(SOLVED, turns, true);
  assert.ok(player.busy);
  run(player);
  assert.deepEqual(player.cube, turned(SOLVED, turns));
  player.to(SOLVED, turns.slice(0, 2), false);
  run(player);
  assert.deepEqual(player.shown, turns.slice(0, 2));
  assert.equal(player.busy, false);
});
test('it stops in a whole position, before or after the turn it is making', () => {
  for (const [frames, left] of [[3, 0], [20, 1]] as const) {
    const player = new Player();
    player.to(SOLVED, turnsOf('R U F'), true);
    for (let at = 0; at < frames; at++) {
      player.tick(1 / 60);
    }
    let shown: readonly string[] = ['nothing'];
    player.stop(made => {
      shown = made;
    });
    run(player, 1);
    assert.equal(shown.length, left);
    assert.equal(player.moving, undefined);
    assert.equal(player.busy, false);
  }
});
test('the speed changes how long it takes, also halfway', () => {
  const player = new Player();
  player.to(SOLVED, ['R'], true);
  player.tick(0.1);
  const slow = player.moving?.angle ?? 0;
  player.speed = 4;
  player.tick(0.1);
  assert.ok((player.moving?.angle ?? 1) - slow > slow);
});
test('a layer that is turned by hand falls into the nearest quarter', () => {
  const player = new Player();
  player.hold([1, 0, 0], [1], 0.7);
  assert.equal(player.moving?.angle, 0.7);
  player.letGo('R', 1);
  run(player, 1);
  assert.deepEqual(player.cube, turned(SOLVED, ['R']));
});
test('while it rests, the turn that is being made is finished and the next ones wait', () => {
  const player = new Player();
  player.to(SOLVED, ['R', 'U'], true);
  player.tick(0.1);
  player.resting = true;
  run(player, 2);
  assert.deepEqual([player.shown, player.moving, player.busy], [['R'], undefined, true]);
  player.resting = false;
  run(player, 2);
  assert.deepEqual(player.shown, ['R', 'U']);
});
