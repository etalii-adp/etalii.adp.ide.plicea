/* The routes of a connection line (spec 100, research R11; src/tools/adp-users/knowledge-scribbles/0.0.1/client/routes.ts): the path
   of a line from its two ends and the direction each leaves in, for each of the four routes; what is drawn at its
   begin and at its end, which scales with the thickness; the middle of a route; and how far a place is from one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LINE_ENDS, ROUTES } from '../document';
import { distanceTo, markOf, middleOf, routed, type RouteEnd, STUB, type Vector } from '../client/routes';
import { leading, nth } from '../../../../../core/platform/present';

const RIGHT: Vector = [1, 0];
const LEFT: Vector = [-1, 0];
const UP: Vector = [0, -1];
const DOWN: Vector = [0, 1];
const at = (x: number, y: number, leaves?: Vector): RouteEnd => ({ x, y, leaves });
/* the numbers of a path, and its commands */
const numbers = (d: string): number[] => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
const commands = (d: string): string => d.replace(/[^A-Za-z]/g, '');
/* the parts of a line of points, as [dx, dy] each */
const steps = (points: readonly number[]): Array<[number, number]> => {
  const all: Array<[number, number]> = [];
  for (let i = 0; i + 3 < points.length; i += 2) {
    all.push([nth(points, i + 2) - nth(points, i), nth(points, i + 3) - nth(points, i + 1)]);
  }
  return all;
};
const near = (is: number, was: number, by = 0.01): boolean => Math.abs(is - was) <= by;

test('a straight line is one line from end to end, whatever its ends leave in, and points outwards at both', () => {
  const route = routed('straight', at(0, 0, UP), at(100, 0, UP));
  assert.equal(route.d, 'M0 0L100 0');
  assert.deepEqual(route.points, [0, 0, 100, 0]);
  assert.deepEqual(route.middle, [50, 0]);
  assert.deepEqual(
    [route.begin, route.end],
    [
      { x: 0, y: 0, angle: 180 },
      { x: 100, y: 0, angle: 0 },
    ],
  );
  /* ends at one place are a line of no length, which still says where it points */
  const none = routed('straight', at(5, 5), at(5, 5));
  assert.deepEqual([none.begin.angle, none.end.angle], [180, 0]);
});

test('a curve is one cubic Bézier curve whose handles leave each end in the direction of its anchor', () => {
  const route = routed('curve', at(0, 0, RIGHT), at(100, 50, LEFT));
  assert.equal(commands(route.d), 'MC');
  const [x0, y0, ax, ay, bx, by, x1, y1] = leading(numbers(route.d), 8);
  assert.deepEqual([x0, y0, x1, y1], [0, 0, 100, 50]);
  assert.ok(ay === 0 && ax > 0, 'the first handle lies to the right of the begin');
  assert.ok(by === 50 && bx < 100, 'the second handle lies to the left of the end');
  /* it leaves the begin to the right and comes to the end from the left */
  assert.ok(near(Math.abs(route.begin.angle), 180, 8) && near(route.end.angle, 0, 8));
  /* its points are the curve as short lines, from end to end, and its middle is on it */
  assert.deepEqual(route.points.slice(0, 2), [0, 0]);
  assert.deepEqual(route.points.slice(-2), [100, 50]);
  assert.ok(route.points.length >= 40);
  assert.ok(distanceTo(route.points, ...route.middle) < 0.5);
  assert.deepEqual(route.middle, [50, 25]);
});

test('a curve between two loose ends is straight, and one end that is attached bends it', () => {
  const loose = routed('curve', at(0, 0), at(100, 40));
  for (let i = 0; i < loose.points.length; i += 2) {
    assert.ok(
      near(nth(loose.points, i + 1), nth(loose.points, i) * 0.4, 0.01),
      'a point beside the line between the ends',
    );
  }
  const half = routed('curve', at(0, 0, DOWN), at(100, 0));
  assert.ok(half.middle[1] > 5, 'a curve that leaves downwards lies under the line between its ends');
});

test('the bend of a curve is where its middle is, counted from the middle between its ends', () => {
  const plain = routed('curve', at(0, 0, RIGHT), at(100, 0, LEFT));
  assert.deepEqual(plain.middle, [50, 0]);
  const bent = routed('curve', at(0, 0, RIGHT), at(100, 0, LEFT), { bend: [10, 30] });
  assert.deepEqual(bent.middle, [60, 30]);
  assert.equal(commands(bent.d), 'MC');
  assert.ok(distanceTo(bent.points, 60, 30) < 0.5);
  /* no other route has one */
  assert.deepEqual(routed('straight', at(0, 0), at(100, 0), { bend: [10, 30] }).middle, [50, 0]);
});

test('an angled line leaves each end in its direction for a short stretch and joins them at right angles', () => {
  /* two ends that face each other: one step in the middle, halfway */
  assert.deepEqual(routed('angled', at(0, 0, RIGHT), at(100, 60, LEFT)).points, [0, 0, 50, 0, 50, 60, 100, 60]);
  /* a line that leaves to the right and comes to an end from under it: one corner */
  assert.deepEqual(routed('angled', at(0, 0, RIGHT), at(100, -80, DOWN)).points, [0, 0, 100, 0, 100, -80]);
  /* two ends that face away from each other: around, with the middle part halfway */
  assert.deepEqual(routed('angled', at(0, 0, RIGHT), at(-100, 60, LEFT)).points, [
    0,
    0,
    STUB,
    0,
    STUB,
    30,
    -100 - STUB,
    30,
    -100 - STUB,
    60,
    -100,
    60,
  ]);
  /* two ends that leave the same way: past the one that is further */
  assert.deepEqual(routed('angled', at(0, 0, RIGHT), at(100, 60, RIGHT)).points, [
    0,
    0,
    100 + STUB,
    0,
    100 + STUB,
    60,
    100,
    60,
  ]);
  /* two loose ends: a step halfway along the longer way between them */
  assert.deepEqual(routed('angled', at(0, 0), at(100, 40)).points, [0, 0, 50, 0, 50, 40, 100, 40]);
  assert.deepEqual(routed('angled', at(0, 0), at(40, 100)).points, [0, 0, 0, 50, 40, 50, 40, 100]);
  /* a direction that is not along an axis, as of a shape that is turned, is taken for the nearest */
  assert.deepEqual(
    routed('angled', at(0, 0, [0.9, 0.44]), at(100, 60, LEFT)).points,
    routed('angled', at(0, 0, RIGHT), at(100, 60, LEFT)).points,
  );
  const route = routed('angled', at(0, 0, RIGHT), at(100, 60, LEFT));
  assert.equal(route.d, 'M0 0L50 0L50 60L100 60');
  assert.deepEqual(route.middle, [50, 30]);
  assert.deepEqual([route.begin.angle, route.end.angle], [180, 0]);
});

test('an angled line is right angles wherever its ends are and whatever they leave in', () => {
  const ways = [RIGHT, LEFT, UP, DOWN, undefined];
  for (const leaves of ways) {
    for (const comes of ways) {
      for (const [x, y] of [
        [200, 120],
        [-200, 120],
        [200, -120],
        [-200, -120],
        [10, 300],
        [300, 0],
        [0, -300],
        [5, 5],
      ] as const) {
        const { points } = routed('angled', at(0, 0, leaves), at(x, y, comes));
        const said = `from 0,0 ${JSON.stringify(leaves)} to ${x},${y} ${JSON.stringify(comes)}: ${points.join(' ')}`;
        assert.deepEqual(
          [points.slice(0, 2), points.slice(-2)],
          [
            [0, 0],
            [x, y],
          ],
          said,
        );
        const parts = steps(points);
        assert.ok(parts.length <= 5, `at most two stretches and three parts between them, ${said}`);
        for (const [dx, dy] of parts) {
          assert.ok((dx === 0) !== (dy === 0), `a part along one axis, ${said}`);
        }
        /* it leaves the begin in its direction, and comes to the end against the direction of the end */
        if (leaves) {
          assert.deepEqual([Math.sign(nth(parts, 0)[0]) || 0, Math.sign(nth(parts, 0)[1]) || 0], [...leaves], said);
        }
        const last = nth(parts, parts.length - 1);
        if (comes) {
          assert.deepEqual([Math.sign(last[0]) || 0, Math.sign(last[1]) || 0], [-comes[0] || 0, -comes[1] || 0], said);
        }
      }
    }
  }
});

test('a rounded line is the angled one with corners that are round, and no rounder than its parts are long', () => {
  const angled = routed('angled', at(0, 0, RIGHT), at(100, 60, LEFT));
  const rounded = routed('rounded', at(0, 0, RIGHT), at(100, 60, LEFT));
  assert.equal(commands(rounded.d), 'MLQLQL');
  assert.deepEqual(
    [numbers(rounded.d).slice(0, 2), numbers(rounded.d).slice(-2)],
    [
      [0, 0],
      [100, 60],
    ],
  );
  /* the corner itself is not on the line any more, and the line stays near it */
  assert.ok(distanceTo(rounded.points, 50, 0) > 1 && distanceTo(rounded.points, 50, 0) < 4);
  assert.ok(distanceTo(rounded.points, 25, 0) < 0.01 && distanceTo(rounded.points, 50, 30) < 0.01);
  assert.deepEqual([rounded.middle, rounded.begin, rounded.end], [angled.middle, angled.begin, angled.end]);
  /* a step of 4 between two long parts is rounded by 2 */
  const low = numbers(routed('rounded', at(0, 0, RIGHT), at(100, 4, LEFT)).d);
  assert.deepEqual(low.slice(0, 8), [0, 0, 48, 0, 50, 0, 50, 2]);
});

test('a line is drawn short of an end by what its mark needs, and still points to where the end is', () => {
  for (const route of ROUTES) {
    const whole = routed(route, at(0, 0, RIGHT), at(200, 100, LEFT));
    const short = routed(route, at(0, 0, RIGHT), at(200, 100, LEFT), { backBegin: 10, backEnd: 12 });
    assert.deepEqual(short.points, whole.points, `${route}: the route is as long as it was`);
    const [is, was] = [numbers(short.d), numbers(whole.d)];
    assert.ok(
      near(Math.hypot(nth(is, 0) - nth(was, 0), nth(is, 1) - nth(was, 1)), 10, 0.2),
      `${route}: the begin, ${short.d}`,
    );
    const [ix, iy, wx, wy] = leading([...is.slice(-2), ...was.slice(-2)], 4);
    assert.ok(near(Math.hypot(ix - wx, iy - wy), 12, 0.2), `${route}: the end, ${short.d}`);
    assert.deepEqual([short.begin.x, short.begin.y, short.end.x, short.end.y], [0, 0, 200, 100], route);
    assert.equal(commands(short.d), commands(whole.d), route);
  }
  /* a line that is shorter than its marks keeps a part of itself */
  const tiny = numbers(routed('straight', at(0, 0), at(10, 0), { backBegin: 12, backEnd: 12 }).d);
  assert.deepEqual(tiny, [5, 0, 5, 0]);
});

test('each of the seven types of begin and end is a path that is larger with a thicker line', () => {
  assert.equal(markOf('none', 2), undefined);
  for (const type of LINE_ENDS.filter(one => one !== 'none')) {
    const [thin, thick] = [markOf(type, 2), markOf(type, 6)];
    assert.ok(thin && thick, type);
    const reach = (d: string): number => Math.max(...numbers(d).map(Math.abs));
    assert.ok(reach(thick.d) > reach(thin.d) * 1.5, `${type}: ${thin.d} and ${thick.d}`);
    /* it is drawn with its point where the end is, and lies back from there along the line */
    const xs = numbers(thin.d.replace(/A[^A-Z]*/g, match => `L${match.split(/[ ,]/).slice(-2).join(' ')}`)).filter(
      (_, index) => index % 2 === 0,
    );
    assert.ok(Math.max(...xs) <= 0.01 && Math.min(...xs) <= 0, `${type}: ${thin.d}`);
  }
  /* an arrow and a dot are filled with the colour of the line, and the others are lines alone */
  assert.deepEqual(
    LINE_ENDS.filter(type => markOf(type, 2)?.filled),
    ['arrow', 'dot'],
  );
  /* what is closed keeps the line out of itself: the line ends where the mark begins */
  assert.deepEqual(
    LINE_ENDS.filter(type => (markOf(type, 2)?.back ?? 0) > 0),
    ['arrow', 'triangle', 'dot', 'diamond'],
  );
  for (const type of ['arrow', 'triangle', 'diamond'] as const) {
    const mark = markOf(type, 2);
    assert.ok(mark && near(mark.back, -Math.min(...numbers(mark.d).filter((_, index) => index % 2 === 0))), type);
  }
});

test('the middle of a route is halfway along it, and a place is as far from a route as from its nearest part', () => {
  assert.deepEqual(middleOf([0, 0, 100, 0, 100, 100]), [100, 0]);
  assert.deepEqual(middleOf([0, 0, 100, 0, 100, 50]), [75, 0]);
  assert.deepEqual(middleOf([7, 9]), [7, 9]);
  assert.deepEqual(middleOf([7, 9, 7, 9]), [7, 9]);
  assert.equal(distanceTo([0, 0, 100, 0], 50, 7), 7);
  assert.equal(distanceTo([0, 0, 100, 0], 110, 0), 10);
  assert.equal(distanceTo([0, 0, 100, 0, 100, 100], 97, 50), 3);
  assert.equal(distanceTo([4, 4], 4, 9), 5);
});
