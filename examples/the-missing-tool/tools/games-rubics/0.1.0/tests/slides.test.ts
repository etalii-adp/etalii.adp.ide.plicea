/* How the stickers go over the unfolded cube: they begin where they lie, end where the turn brings them, and never jump. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { goesTo, PLACES } from '../model/cube';
import { lies, sliding } from '../model/slides';
import { turning } from '../model/turns';

const TURNS = [...'UDRLFBMESxyz'].flatMap(letter => [letter, `${letter}'`, `${letter}2`]);

test('every sticker that turns slides from its place to the place the turn brings it to', () => {
  for (const turn of TURNS) {
    const { axis, layers, quarters } = turning(turn);
    const [began, ends] = [sliding(axis, layers, 0), sliding(axis, layers, quarters)];
    goesTo(turn).forEach((to, from) => {
      const [start, end] = [began.get(from), ends.get(from)];
      if (from !== to) {
        assert.ok(start && end, `${turn} moves ${from}`);
      }
      for (const [found, place] of [[start, from], [end, to]] as const) {
        if (found) {
          assert.ok(Math.hypot(found.x - lies(place)[0], found.y - lies(place)[1]) < 1e-9, `${turn}: ${from} is at ${place}`);
          assert.ok(found.lift < 1e-9, `${turn}: ${from} lies down`);
        }
      }
    });
  }
});
test('no sticker jumps on its way, stays behind or leaves the picture', () => {
  const STEPS = 200;
  for (const turn of TURNS) {
    const { axis, layers, quarters } = turning(turn);
    let before = sliding(axis, layers, 0);
    const far = new Map<number, number>();
    for (let step = 1; step <= STEPS; step++) {
      const now = sliding(axis, layers, (quarters * step) / STEPS);
      for (const [index, one] of now) {
        const was = before.get(index);
        assert.ok(was);
        const moved = Math.hypot(one.x - was.x, one.y - was.y);
        assert.ok(moved < 0.2, `${turn} at ${step}: ${index} jumps ${moved}`);
        assert.ok(Math.abs(one.x - 1.5) < 6.9 && Math.abs(one.y) < 5.3, `${turn} at ${step}: ${index} is at ${one.x}, ${one.y}`);
        far.set(index, (far.get(index) ?? 0) + moved);
      }
      before = now;
    }
    goesTo(turn).forEach((to, from) => {
      assert.ok(from === to || (far.get(from) ?? 0) > 0.9, `${turn}: ${from} is seen to go to ${to}`);
    });
  }
});
test('the stickers beside a face go round with it, and those in no layer that turns stay', () => {
  const { axis, layers } = turning('F');
  const half = sliding(axis, layers, 0.5);
  for (const [index, { x, y, turn }] of half) {
    if (Math.floor(index / 9) !== 5) {
      const [a, b] = lies(index);
      assert.ok(Math.abs(Math.hypot(x, y) - Math.hypot(a, b)) < 1e-9);
      assert.ok(Math.abs(turn + Math.PI / 4) < 1e-9);
    }
  }
  assert.equal(half.size, 21);
  assert.ok(PLACES.every((place, index) => half.has(index) === (place.at[2] === 1)));
});
