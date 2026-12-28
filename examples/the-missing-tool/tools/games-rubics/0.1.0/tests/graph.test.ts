/* The cube as a graph: where its stickers lie, that a turn brings each along its circle to its new place, and that what a
   person pulls stays under the pointer. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nth } from '../../../../../core/platform/present';
import { goesTo, PLACES } from '../model/cube';
import { angleAt, circleFor, CIRCLES, circlesAt, gliding, pulled, REACH, type Spot, SPOTS } from '../model/graph';
import { turning } from '../model/turns';

const TURNS = [...'UDRLFBMESxyz'].flatMap(letter => [letter, `${letter}'`, `${letter}2`]);
const apart = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const close = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;

test('every sticker lies where the circles of its two layers cross, and none lies on another', () => {
  SPOTS.forEach((spot, index) => {
    const circles = circlesAt(index);
    assert.equal(circles.length, 2);
    assert.ok(circles.every(one => close(apart(one.middle, spot), one.radius)), `${index} is on its circles`);
    assert.ok(SPOTS.every((other, at) => at === index || apart(other, spot) > 0.25), `${index} has room`);
    assert.ok(Math.hypot(...spot) < REACH);
  });
  assert.ok(CIRCLES.every((_, at) => SPOTS.filter((__, index) => circlesAt(index).includes(nth(CIRCLES, at))).length === 12));
});
test('a turn brings every sticker to its new place, and those of a circle never leave it', () => {
  const STEPS = 60;
  for (const turn of TURNS) {
    const { axis, layers, quarters } = turning(turn);
    const about = axis.findIndex(one => one !== 0);
    let before = gliding(axis, layers, 0);
    before.forEach((spot, index) => assert.ok(apart(spot, nth(SPOTS, index)) < 1e-9));
    for (let step = 1; step <= STEPS; step++) {
      const now = gliding(axis, layers, (quarters * step) / STEPS);
      now.forEach((spot, index) => {
        const was = before.get(index);
        assert.ok(was && apart(was, spot) < 0.2, `${turn} at ${step}: ${index} jumps`);
        const circle = circlesAt(index).find(one => one.axis === about);
        assert.ok(!circle || close(apart(circle.middle, spot), circle.radius), `${turn} at ${step}: ${index} leaves its circle`);
      });
      before = now;
    }
    goesTo(turn).forEach((to, from) => {
      const moves = layers.includes(nth(nth(PLACES, from).at, about) * nth(axis, about));
      assert.equal(before.has(from), moves);
      assert.ok(!moves || apart(present(before.get(from)), nth(SPOTS, to)) < 1e-9, `${turn} brings ${from} to ${to}`);
    });
  }
});
test('a sticker that is pulled along a circle stays under the pointer, whichever way and however far', () => {
  SPOTS.forEach((spot, index) => {
    for (const circle of circlesAt(index)) {
      const axis = [0, 1, 2].map(one => (one === circle.axis ? 1 : 0)) as [number, number, number];
      for (const angle of [-7, -2.2, -0.4, 0.3, 1.9, 4, 6.9]) {
        const now = gliding(axis, [circle.layer], pulled(circle, index, angle)).get(index);
        const seen = angleAt(circle.middle, present(now)) - angleAt(circle.middle, spot) - angle;
        assert.ok(Math.abs(Math.sin(seen / 2)) < 1e-6, `${index} on ${circle.letter} pulled ${angle}`);
      }
    }
  });
});
test('a sticker takes the circle that goes the way it is pulled', () => {
  SPOTS.forEach((spot, index) => {
    for (const circle of circlesAt(index)) {
      const [x, y] = [spot[0] - circle.middle[0], spot[1] - circle.middle[1]];
      assert.equal(circleFor(index, -y, x), circle);
      assert.equal(circleFor(index, y, -x), circle);
    }
  });
});

function present<T>(value: T | undefined): T {
  assert.ok(value !== undefined);
  return value;
}
