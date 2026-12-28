/* The cube and its solver: that turns do to it what they do to a real one, and that every cube comes out solved. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cubeOf, isSolved, netOf, SOLVED, turned } from '../model/cube';
import { faultOf } from '../model/pieces';
import { solve, STAGES } from '../model/solution';
import { turnsIn } from '../model/solver/walk';
import { backwards, scrambleOf, strangersOf, turnsOf } from '../model/turns';

/* numbers that seem random and are the same every time */
const dice = (seed: number): (() => number) => {
  let now = seed;
  return () => (now = (now * 16807) % 2147483647) / 2147483647;
};
const RIGHTY = turnsOf("R U R' U'");

test('a turn and the same turn backwards leave the cube as it was', () => {
  for (const turn of ['U', 'D', 'R', 'L', 'F', 'B', 'M', 'E', 'S', 'x', 'y', 'z', 'R2', "F'"]) {
    assert.deepEqual(turned(SOLVED, [turn, backwards(turn)]), SOLVED);
    assert.deepEqual(turned(SOLVED, [turn, turn, turn, turn]), SOLVED);
  }
});
test('the Righty Alg six times leaves the cube as it was, and not sooner', () => {
  let cube = SOLVED;
  for (let times = 1; times <= 6; times++) {
    cube = turned(cube, RIGHTY);
    assert.equal(isSolved(cube), times === 6);
  }
});
test('two hundred scrambled cubes are solved, stage after stage', () => {
  const random = dice(43);
  for (let count = 0; count < 200; count++) {
    const cube = turned(SOLVED, scrambleOf(20, random));
    const { steps, turns, begins } = solve(cube);
    assert.ok(isSolved(turned(cube, turns)));
    assert.ok(steps.every((step, at) => at === 0 || steps[at - 1].stage <= step.stage));
    assert.ok(steps.every(step => step.stage < STAGES.length && step.seen && step.why));
    assert.ok(
      steps.every(step => turnsIn(step).length > 0),
      'A step without a turn',
    );
    assert.equal((begins.at(-1) ?? 0) + turnsIn(steps[steps.length - 1]).length, turns.length);
  }
});
test('a cube is written as six faces, and read again', () => {
  const cube = turned(SOLVED, turnsOf("R U2 F' L D"));
  assert.deepEqual(cubeOf(netOf(cube)), cube);
});
test('a cube with one turned corner or one wrong edge is no real cube', () => {
  assert.equal(faultOf(SOLVED), undefined);
  const corner = [...SOLVED];
  [corner[8], corner[9], corner[20]] = [corner[9], corner[20], corner[8]];
  assert.match(faultOf(corner) ?? '', /corner is turned/);
  const edge = [...SOLVED];
  [edge[5], edge[10]] = [edge[10], edge[5]];
  assert.match(faultOf(edge) ?? '', /edge is the wrong way round/);
});
test('what is no turn is found', () => {
  assert.deepEqual(strangersOf("R U Q R'"), ['Q']);
});
