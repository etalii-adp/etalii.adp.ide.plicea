/* The geometry of a drawing (src/tools/adp-users/knowledge-scribbles/0.0.1/format/geometry.ts): the five pens as data, the stroke
   types as dash patterns of the width that is drawn, the smooth curve through the points of a stroke, the outline of a
   brush, the box around what a drawing holds, the view that has it in sight, and the order objects lie in; and of
   what is selected: what is under a place and what a frame touches, the frame of one object and of several, and an
   object moved, turned about a place and scaled about a place, alone and with others; of the erasers: whether a
   stroke comes under a circle that is dragged, and what is left of it; and of texts: a label as large as it measures,
   and a box at another size with its corner where it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DASHES,
  PENS,
  type ScribblesLine,
  type ScribblesObject,
  type ScribblesShape,
  type ScribblesStroke,
} from '../document';
import { primitives, spelled } from '../../../../libraries/library-shapes/0.0.1/public';
import {
  amongOf,
  anchorOf,
  anchorsOf,
  boundsOf,
  boxOf,
  endAt,
  endOn,
  fitted,
  nearestAnchor,
  routeOf,
  shapeAt,
  stacked,
  under,
} from '../format/geometry';
import {
  boxed,
  brushOutline,
  dashesOf,
  kept,
  PEN_LOOKS,
  said,
  simplified,
  smoothPath,
  toleranceAt,
  traced,
  widthsOf,
} from '../format/geometry/traced';
import {
  cornered,
  handleAt,
  heightened,
  isLabel,
  left,
  rubbed,
  scaling,
  sized,
  sizedBy,
  type Measure,
} from '../format/geometry/erased';
import { drawnAnew, factors, frameOf, inFrame, moved, scaledBy, touched, turnedBy } from '../format/geometry/touched';
import { leading, nth, present } from '../../../../../core/platform/present';
import { standIn } from '../../../../../../test/support/stand-in';

const LIMITS = { least: 0.1, most: 8 };
const stroke = (over: Partial<ScribblesObject> & { id: string }): ScribblesObject =>
  standIn<ScribblesObject>({
    type: 'stroke',
    order: 0,
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    points: [0, 0, 10, 10],
    ...over,
  });

test('the five pens are what research R7 says they are', () => {
  assert.deepEqual(Object.keys(PEN_LOOKS), [...PENS]);
  assert.deepEqual(PEN_LOOKS.pen, { times: 1, opacity: 1, ends: 'round' });
  assert.deepEqual(PEN_LOOKS.pencil, { times: 0.6, opacity: 0.7, ends: 'round' });
  assert.deepEqual(PEN_LOOKS.brush, { times: 1, opacity: 1, ends: 'round', outline: true });
  assert.deepEqual(PEN_LOOKS.marker, { times: 2.5, opacity: 1, ends: 'round' });
  assert.deepEqual(PEN_LOOKS.highlighter, { times: 4, opacity: 0.35, ends: 'butt' });
});

test('a stroke type is a dash pattern in multiples of the width that is drawn, and solid is none', () => {
  for (const ends of ['round', 'butt'] as const) {
    assert.equal(dashesOf('solid', 4, ends), undefined);
    for (const dash of DASHES.filter(dash => dash !== 'solid')) {
      const [narrow, wide] = [
        present(dashesOf(dash, 2, ends), 'dashesOf(dash, 2, ends)'),
        present(dashesOf(dash, 6, ends), 'dashesOf(dash, 6, ends)'),
      ];
      assert.deepEqual(
        wide.split(' ').map(Number),
        narrow.split(' ').map(part => Number(part) * 3),
        `${dash} with ${ends} ends`,
      );
    }
  }
  /* a dot between round ends is drawn as nothing, as the ends are the dot; with flat ends it is as long as wide */
  assert.equal(dashesOf('dotted', 4, 'round'), '0 8');
  assert.equal(dashesOf('dotted', 4, 'butt'), '4 4');
  assert.equal(dashesOf('dashed', 4, 'round'), '8 12');
  assert.equal(dashesOf('dash-dot', 2, 'butt'), '6 4 2 4');
  /* the four are four patterns */
  assert.equal(new Set(DASHES.map(dash => dashesOf(dash, 4, 'round'))).size, DASHES.length);
});

test('a number is said with two decimals at most', () => {
  assert.equal(said(1), '1');
  assert.equal(said(1.005), '1');
  assert.equal(said(2.345), '2.35');
  assert.equal(said(-0.5), '-0.5');
});

test('the curve of a stroke goes from its first point to its last and bends at each between them', () => {
  assert.equal(smoothPath([]), '');
  /* one point is a line of no length, which round ends draw as a dot */
  assert.equal(smoothPath([3, 4]), 'M3 4L3 4');
  assert.equal(smoothPath([0, 0, 10, 0]), 'M0 0L10 0');
  assert.equal(smoothPath([0, 0, 10, 0, 10, 10]), 'M0 0Q10 0 10 5L10 10');
  assert.equal(smoothPath([0, 0, 10, 0, 10, 10, 0, 10]), 'M0 0Q10 0 10 5Q10 10 5 10L0 10');
});

test('the outline of a brush is closed and as wide at a point as its size times the width there', () => {
  assert.equal(brushOutline([], undefined, 4), '');
  /* a flat line of size 4 reaches 2 above and below, with half a circle at either end */
  assert.equal(brushOutline([0, 0, 20, 0], undefined, 4), 'M0 2L20 2A2 2 0 0 0 20 -2L0 -2A2 2 0 0 0 0 2Z');
  /* one whose widths are 2 reaches 4 */
  assert.equal(brushOutline([0, 0, 20, 0], [2, 2], 4), 'M0 4L20 4A4 4 0 0 0 20 -4L0 -4A4 4 0 0 0 0 4Z');
  /* and one that is wide in the middle bends out there, on both sides */
  assert.equal(
    brushOutline([0, 0, 10, 0, 20, 0], [0.5, 2, 0.5], 4),
    'M0 1Q10 4 15 2.5L20 1A1 1 0 0 0 20 -1Q10 -4 5 -2.5L0 -1A1 1 0 0 0 0 1Z',
  );
  /* one point is a dot as wide as the brush is there */
  assert.equal(brushOutline([5, 5], [1], 4), 'M3 5A2 2 0 1 0 7 5A2 2 0 1 0 3 5Z');
});

test('the box of a stroke is its box and half its line around it, as its pen draws it', () => {
  assert.deepEqual(boxOf(stroke({ id: 'a', size: 4 })), { x: -2, y: -2, width: 14, height: 14 });
  assert.deepEqual(boxOf(stroke({ id: 'a', size: 4, pen: 'marker' })), { x: -5, y: -5, width: 20, height: 20 });
  /* a stroke that is turned a quarter about its middle takes the box of what is turned */
  const turned = boxOf(stroke({ id: 'a', size: 0.5, width: 40, height: 10, rotation: 90 }));
  assert.ok(Math.abs(turned.width - 10.5) < 0.01 && Math.abs(turned.height - 40.5) < 0.01, JSON.stringify(turned));
});

test('the box around a drawing holds every object, and a drawing that holds nothing has none', () => {
  assert.equal(boundsOf([]), undefined);
  const bounds = present(
    boundsOf([stroke({ id: 'a', size: 2 }), stroke({ id: 'b', size: 2, x: 100, y: 50 })]),
    "boundsOf([stroke({ id: 'a', size: 2 }), stroke({ id: 'b',...",
  );
  assert.deepEqual(bounds, { x: -1, y: -1, width: 112, height: 62 });
});

test('the view that shows a whole drawing has it in the middle, no closer than 100% and within the limits', () => {
  const room = { width: 800, height: 600 };
  assert.deepEqual(fitted(undefined, room, LIMITS), { x: 0, y: 0, k: 1 });
  /* a small drawing is not zoomed in on */
  const small = fitted({ x: 0, y: 0, width: 100, height: 100 }, room, LIMITS);
  assert.deepEqual(small, { k: 1, x: 350, y: 250 });
  /* a wide one zooms out until it fits between the margins */
  const wide = fitted({ x: -1000, y: 0, width: 3000, height: 100 }, room, LIMITS);
  assert.ok(Math.abs(wide.k - (800 - 64) / 3000) < 1e-9);
  assert.ok(Math.abs(wide.x + 500 * wide.k - 400) < 1e-9);
  /* and no further than the limits say */
  assert.equal(fitted({ x: 0, y: 0, width: 1e6, height: 1e6 }, room, LIMITS).k, LIMITS.least);
});

test('objects lie by their order, and two that have the same by their id', () => {
  const objects = [
    { id: 'b', order: 1 },
    { id: 'c', order: -1 },
    { id: 'a', order: 1 },
    { id: 'd', order: 0 },
  ];
  assert.deepEqual(
    stacked(objects).map(object => object.id),
    ['c', 'd', 'a', 'b'],
  );
  /* the list it was given stays as it was */
  assert.equal(nth(objects, 0).id, 'b');
});

test('the places of a pointer are made fewer: one that lies within the tolerance of the line between the ones that are kept is left out', () => {
  /* a line that trembles less than the tolerance is its two ends */
  assert.deepEqual(simplified([0, 0, 5, 0.2, 10, -0.2, 20, 0], 0.5), [0, 0, 20, 0]);
  /* a place that lies further off is kept, and so is a corner */
  assert.deepEqual(simplified([0, 0, 10, 1, 20, 0], 0.5), [0, 0, 10, 1, 20, 0]);
  assert.deepEqual(simplified([0, 0, 5, 0, 10, 0, 10, 5, 10, 10], 0.5), [0, 0, 10, 0, 10, 10]);
  /* the first and the last place are kept, whatever lies between them */
  assert.deepEqual(kept([0, 0, 1, 0.1, 2, 0, 3, 0.1, 4, 0], 0.5), [0, 4]);
  /* a line that comes back to where it began keeps how far it went */
  assert.deepEqual(simplified([0, 0, 10, 0, 0, 0], 0.5), [0, 0, 10, 0, 0, 0]);
  assert.deepEqual(simplified([0, 0, 0.2, 0.1, 0, 0], 0.5), [0, 0, 0, 0]);
  /* a pointer that stayed where it was is one place, and one or no place is what it is */
  assert.deepEqual(simplified([3, 4, 3, 4, 3, 4], 0.5), [3, 4]);
  assert.deepEqual(simplified([3, 4], 0.5), [3, 4]);
  assert.deepEqual(simplified([], 0.5), []);
  /* with no tolerance nothing but a place on the line itself is left out */
  assert.deepEqual(simplified([0, 0, 5, 0, 10, 0.3, 20, 0], 0), [0, 0, 5, 0, 10, 0.3, 20, 0]);
});

test('the tolerance is half a pixel at the zoom a stroke is drawn at', () => {
  assert.equal(toleranceAt(1), 0.5);
  assert.equal(toleranceAt(2), 0.25);
  assert.equal(toleranceAt(0.5), 1);
  /* what is half a pixel at 400% is kept there and left out at 100% */
  const drawn = [0, 0, 10, 0.3, 20, 0];
  assert.deepEqual(simplified(drawn, toleranceAt(4)), drawn);
  assert.deepEqual(simplified(drawn, toleranceAt(1)), [0, 0, 20, 0]);
});

test('a line of very many places is made fewer without a call for each of them', () => {
  /* a circle of a hundred thousand places, and a straight line of as many */
  const circle: number[] = [];
  const line: number[] = [];
  for (let i = 0; i < 100000; i++) {
    circle.push(100 * Math.cos((i / 100000) * 2 * Math.PI), 100 * Math.sin((i / 100000) * 2 * Math.PI));
    line.push(i / 100, 0);
  }
  const began = performance.now();
  const round = simplified(circle, 0.5);
  assert.deepEqual(simplified(line, 0.5), [0, 0, 999.99, 0]);
  assert.ok(performance.now() - began < 2000, `It took ${Math.round(performance.now() - began)} ms.`);
  /* the circle is still round: no place of it lies further than the tolerance from what is kept */
  assert.ok(round.length / 2 > 20 && round.length / 2 < 200, `${round.length / 2} places are kept of a circle.`);
});

test('the box of what was drawn is the smallest around its places, and the places are counted from it in tenths', () => {
  assert.deepEqual(boxed([10.04, 20.06, 30.26, 20.06]), {
    x: 10,
    y: 20.1,
    width: 20.3,
    height: 0,
    points: [0, 0, 20.3, 0],
  });
  assert.deepEqual(boxed([-5, -5, 5, 15, 0, 0]), { x: -5, y: -5, width: 10, height: 20, points: [0, 0, 10, 20, 5, 5] });
  /* one place is a box of no size */
  assert.deepEqual(boxed([7.77, 8.88]), { x: 7.8, y: 8.9, width: 0, height: 0, points: [0, 0] });
  /* no place is less than nothing and none lies beyond the box, whatever the rounding does */
  for (let seed = 1; seed < 200; seed++) {
    const places = Array.from({ length: 12 }, (_, i) => Math.sin(seed * (i + 1)) * 50);
    const box = boxed(places);
    box.points.forEach((value, i) => {
      assert.ok(Object.is(value, -0) === false && value >= 0 && value <= (i % 2 ? box.height : box.width), `${value}`);
      assert.equal(value, Math.round(value * 10) / 10);
    });
  }
});

test('a brush is wide where it was drawn slowly and narrow where it was drawn fast, between 0.2 and 2 of its size', () => {
  /* ten places 10 apart: the first five 100 ms apart, the rest 4 ms apart */
  const points: number[] = [];
  const times: number[] = [];
  for (let i = 0; i < 10; i++) {
    points.push(i * 10, 0);
    times.push(i < 5 ? i * 100 : 400 + (i - 4) * 4);
  }
  const widths = widthsOf(points, times, 1);
  assert.equal(widths.length, 10);
  for (const width of widths) {
    assert.ok(width >= 0.2 && width <= 2, `${width}`);
    assert.equal(width, Math.round(width * 10) / 10);
  }
  assert.ok(nth(widths, 3) > 1, `Slowly drawn, it is ${widths[3]} of its size.`);
  assert.ok(nth(widths, 9) < 0.6, `Fast drawn, it is ${widths[9]} of its size.`);
  /* the width does not jump from one place to the next */
  for (let i = 1; i < 10; i++) {
    assert.ok(Math.abs(nth(widths, i) - nth(widths, i - 1)) <= 0.7, widths.join(','));
  }
  /* how fast is counted on the screen: the same places at twice the zoom are drawn twice as fast */
  assert.ok(nth(widthsOf(points, times, 2), 3) < nth(widths, 3));
  /* a dot, and a line nobody timed, are as wide as the size */
  assert.deepEqual(widthsOf([5, 5], [0], 1), [1]);
  assert.deepEqual(widthsOf([0, 0, 10, 0, 20, 0], [], 1), [1, 1, 1]);
  /* two places at one moment are as wide as the one before them */
  assert.equal(
    widthsOf([0, 0, 10, 0, 20, 0], [0, 100, 100], 1)[2],
    widthsOf([0, 0, 10, 0, 20, 0], [0, 100, 100], 1)[1],
  );
});

test('what is under a point is the stroke whose line comes within half its width of it, the one that lies highest first', () => {
  const thin = stroke({ id: 'a', order: 1, x: 100, y: 100, width: 100, height: 0, points: [0, 0, 50, 0, 100, 0] });
  const wide = stroke({ id: 'b', order: 2, x: 100, y: 90, width: 0, height: 100, points: [0, 0, 0, 100], size: 4 });
  const marker = standIn<ScribblesObject>({ ...wide, id: 'c', order: 0, x: 300, pen: 'marker' });
  const all = [thin, wide, marker];
  /* on the line, and beside it within its width and the slack */
  assert.equal(under(all, 130, 100, 0)?.id, 'a');
  assert.equal(under(all, 130, 101, 0)?.id, 'a');
  assert.equal(under(all, 130, 101.5, 0), undefined);
  assert.equal(under(all, 130, 104, 3)?.id, 'a');
  assert.equal(under(all, 130, 105, 3), undefined);
  /* past its ends it is as far as from its last place */
  assert.equal(under(all, 203, 100, 3)?.id, 'a');
  assert.equal(under(all, 205, 100, 3), undefined);
  /* a size of 4 is 2 to each side, and a marker two and a half times that */
  assert.equal(under(all, 102, 150, 0)?.id, 'b');
  assert.equal(under(all, 102.5, 150, 0), undefined);
  assert.equal(under(all, 305, 150, 0)?.id, 'c');
  assert.equal(under(all, 305.5, 150, 0), undefined);
  /* where two cross, the one that lies over the other, whatever the order they are held in */
  assert.equal(under(all, 100, 100, 0)?.id, 'b');
  assert.equal(under([wide, thin], 100, 100, 0)?.id, 'b');
  assert.equal(under([standIn<ScribblesObject>({ ...thin, order: 5 }), wide], 100, 100, 0)?.id, 'a');
  /* a dot is a place */
  const dot = stroke({ id: 'd', order: 9, x: 50, y: 50, width: 0, height: 0, points: [0, 0], size: 6 });
  assert.equal(under([dot], 52, 52, 0)?.id, 'd');
  assert.equal(under([dot], 53, 53, 0), undefined);
  /* a stroke that is turned is where it is drawn: a quarter turn about the middle of its box */
  const up = standIn<ScribblesObject>({ ...thin, id: 'e', rotation: 90 });
  assert.equal(under([up], 150, 60, 0)?.id, 'e');
  assert.equal(under([up], 150, 140, 0)?.id, 'e');
  assert.equal(under([up], 120, 100, 0), undefined);
  /* a brush is as wide as it is at the places beside the point */
  const brush = stroke(
    standIn<Partial<ScribblesObject> & { id: string }>({
      id: 'f',
      order: 1,
      x: 0,
      y: 0,
      width: 100,
      height: 0,
      pen: 'brush',
      size: 10,
      points: [0, 0, 50, 0, 100, 0],
      widths: [0.2, 0.2, 2],
    }),
  );
  assert.equal(under([brush], 20, 1, 0)?.id, 'f');
  assert.equal(under([brush], 20, 4, 0), undefined);
  assert.equal(under([brush], 90, 9, 0)?.id, 'f');
  /* nothing is under a point of a drawing that holds nothing */
  assert.equal(under<ScribblesObject>([], 0, 0, 10), undefined);
});

/* the places along the smooth curve that is drawn through points, sixteen to each of its parts */
function alongCurve(points: readonly number[]): Array<[number, number]> {
  const said = smoothPath(points);
  const numbers = (text: string): number[] => text.trim().split(/[ ,]+/).map(Number);
  const parts = [...said.matchAll(/([MQL])([^MQL]+)/g)].map(
    ([, letter, rest = '']) => [letter, numbers(rest)] as const,
  );
  const places: Array<[number, number]> = [];
  let [x, y] = [0, 0];
  for (const [letter, n] of parts) {
    if (letter === 'Q') {
      for (let step = 1; step <= 16; step++) {
        const t = step / 16;
        places.push([
          (1 - t) ** 2 * x + 2 * (1 - t) * t * nth(n, 0) + t ** 2 * nth(n, 2),
          (1 - t) ** 2 * y + 2 * (1 - t) * t * nth(n, 1) + t ** 2 * nth(n, 3),
        ]);
      }
    } else {
      places.push([nth(n, 0), nth(n, 1)]);
    }
    [x, y] = [nth(n, n.length - 2), nth(n, n.length - 1)];
  }
  return places;
}
/* how far a place lies from a line through places */
function offLine(x: number, y: number, line: ReadonlyArray<[number, number]>): number {
  let nearest = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const [[ax, ay], [bx, by]] = [nth(line, i), nth(line, i + 1)];
    const [dx, dy] = [bx - ax, by - ay];
    const long = dx * dx + dy * dy;
    const t = long ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / long)) : 0;
    nearest = Math.min(nearest, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return nearest;
}
/* how far the curve that is drawn of a stroke as it is kept leaves the places the pointer was at, and they it */
function apart(pointer: readonly number[], keptAs: readonly number[]): number {
  const [drawn, was] = [alongCurve(keptAs), alongCurve(pointer)];
  let most = 0;
  for (let i = 0; i < pointer.length; i += 2) {
    most = Math.max(most, offLine(nth(pointer, i), nth(pointer, i + 1), drawn));
  }
  for (const [x, y] of drawn) {
    most = Math.max(most, offLine(x, y, was));
  }
  return most;
}

test('a stroke stays as it was drawn: the curve through what is kept of it turns as sharply as the pointer did', () => {
  /* a zigzag, as an M drawn with a mouse: a place every two pixels along straight lines that turn sharply */
  const corners = [
    [100, 200],
    [130, 100],
    [160, 180],
    [190, 100],
    [220, 200],
  ];
  const pointer: number[] = [];
  for (let i = 0; i + 1 < corners.length; i++) {
    const [[ax = 0, ay = 0], [bx = 0, by = 0]] = [nth(corners, i), nth(corners, i + 1)];
    const steps = Math.round(Math.hypot(bx - ax, by - ay) / 2);
    for (let step = i ? 1 : 0; step <= steps; step++) {
      pointer.push(ax + ((bx - ax) * step) / steps, ay + ((by - ay) * step) / steps);
    }
  }
  const tolerance = toleranceAt(1);
  /* the places kept alone are the corners, and the curve through them cuts every corner by far more than a pixel */
  const cornersOnly = simplified(pointer, tolerance);
  assert.equal(cornersOnly.length, 10);
  assert.ok(apart(pointer, cornersOnly) > 8, `${apart(pointer, cornersOnly)}`);
  /* as it is kept, it is no further off than a pixel, with a place before and after each corner */
  const kept = traced(pointer, tolerance);
  assert.ok(apart(pointer, kept.points) <= 2 * tolerance, `${apart(pointer, kept.points)}`);
  assert.equal(kept.points.length, 2 * (5 + 2 * 3));
  assert.equal(kept.widths, undefined);
  /* its ends are the ends of what was drawn, and the corners are among it */
  assert.deepEqual(kept.points.slice(0, 2), [100, 200]);
  assert.deepEqual(kept.points.slice(-2), [220, 200]);
  for (const [x, y] of corners) {
    assert.ok(
      kept.points.some((value, at) => at % 2 === 0 && value === x && kept.points[at + 1] === y),
      `the corner ${x}, ${y} is not kept`,
    );
  }
  /* at twice the zoom half as far off, and still so once it is rounded to a tenth as the file holds it */
  const fine = traced(pointer, toleranceAt(2));
  assert.ok(apart(pointer, boxedBack(fine.points)) <= 2 * toleranceAt(2) + 0.1);
});
/* the places of a stroke as its file gives them back */
function boxedBack(points: readonly number[]): number[] {
  const box = boxed(points);
  return box.points.map((value, at) => value + (at % 2 ? box.y : box.x));
}

test('a line that turns gently is kept as few places, and none is added to it', () => {
  /* a circle of radius 50, a place every degree */
  const circle: number[] = [];
  for (let degree = 0; degree <= 350; degree++) {
    circle.push(200 + 50 * Math.cos((degree * Math.PI) / 180), 200 + 50 * Math.sin((degree * Math.PI) / 180));
  }
  const tolerance = toleranceAt(1);
  const kept = traced(circle, tolerance);
  assert.ok(kept.points.length / 2 <= 40, `a circle is kept as ${kept.points.length / 2} places`);
  assert.ok(apart(circle, kept.points) <= 2 * tolerance, `${apart(circle, kept.points)}`);
  /* a straight line is its two ends, a dot one place, and nothing nothing */
  assert.deepEqual(traced([0, 0, 5, 5, 10, 10, 20, 20], tolerance).points, [0, 0, 20, 20]);
  assert.deepEqual(traced([7, 7, 7, 7], tolerance).points, [7, 7]);
  assert.deepEqual(traced([], tolerance).points, []);
});

test('the widths of a brush are those of the places that are kept, and between two of them in proportion', () => {
  /* a right angle: twenty places along, twenty down, the brush growing wider all the way */
  const pointer: number[] = [];
  const widths: number[] = [];
  for (let i = 0; i <= 20; i++) {
    pointer.push(i * 4, 0);
  }
  for (let i = 1; i <= 20; i++) {
    pointer.push(80, i * 4);
  }
  for (let i = 0; i <= 40; i++) {
    widths.push(0.4 + i * 0.03);
  }
  const kept = traced(pointer, 0.5, widths);
  assert.equal(kept.widths?.length, kept.points.length / 2);
  assert.equal(kept.points.length / 2, 5);
  const [first, before, corner, after, last] = leading(kept.widths, 5);
  assert.equal(first, 0.4);
  assert.equal(last, 1.6);
  assert.ok(Math.abs(corner - 1) < 1e-9);
  assert.ok(before < corner && before > corner - 0.1, `${before}`);
  assert.ok(after > corner && after < corner + 0.1, `${after}`);
});

/* objects of the other types, as the form reads them */
const shape = (over: Record<string, unknown> & { id: string }): ScribblesObject =>
  standIn<ScribblesObject>({
    type: 'shape',
    order: 0,
    x: 0,
    y: 0,
    width: 100,
    height: 40,
    primitive: 'basic/rectangle',
    ...over,
  });
const line = (id: string, from: [number, number], to: [number, number], over = {}): ScribblesObject =>
  standIn<ScribblesObject>({
    id,
    type: 'line',
    order: 0,
    from: { x: from[0], y: from[1] },
    to: { x: to[0], y: to[1] },
    ...over,
  });
const memo = (over: Record<string, unknown> & { id: string }): ScribblesObject =>
  standIn<ScribblesObject>({
    type: 'text',
    form: 'memo',
    order: 0,
    x: 0,
    y: 0,
    width: 80,
    height: 60,
    text: 'To do',
    ...over,
  });
const boxKeys = (object: ScribblesObject): Record<string, number | undefined> => {
  const { x, y, width, height, rotation } = object as {
    x: number;
    y: number;
    width?: number;
    height?: number;
    rotation?: number;
  };
  return { x, y, width, height, rotation };
};

test('what is under a point is a shape that has a fill and a memo by their box, turned as they are, and a line by how far it is from it; what lies highest first', () => {
  const box = shape({ id: 'box', order: 1, x: 100, y: 100, fill: 'yellow' });
  /* inside the box, on its edge and beside it within the slack */
  assert.equal(under([box], 150, 120, 0)?.id, 'box');
  assert.equal(under([box], 100, 100, 0)?.id, 'box');
  assert.equal(under([box], 99, 120, 0), undefined);
  assert.equal(under([box], 97, 120, 3)?.id, 'box');
  /* a quarter turn about its middle (150, 120): it stands 40 wide and 100 high */
  const up = shape({ id: 'up', order: 1, x: 100, y: 100, rotation: 90, fill: 'yellow' });
  assert.equal(under([up], 150, 75, 0)?.id, 'up');
  assert.equal(under([up], 150, 165, 0)?.id, 'up');
  assert.equal(under([up], 105, 120, 0), undefined);
  assert.equal(under([up], 195, 120, 0), undefined);
  /* turned by 45 degrees its corner is not where it was, and its middle is */
  const tilted = shape({ id: 'tilted', x: 100, y: 100, rotation: 45, fill: '#12ab34' });
  assert.equal(under([tilted], 102, 102, 0), undefined);
  assert.equal(under([tilted], 150, 120, 0)?.id, 'tilted');
  /* a memo as a box, a line as its line with half its size and the slack */
  assert.equal(under([memo({ id: 'memo', x: 10, y: 10 })], 50, 50, 0)?.id, 'memo');
  const wire = line('wire', [0, 0], [100, 0], { size: 4 });
  assert.equal(under([wire], 50, 2, 0)?.id, 'wire');
  assert.equal(under([wire], 50, 2.5, 0), undefined);
  assert.equal(under([wire], 50, 5, 3)?.id, 'wire');
  /* a stroke over a shape is the one that is under the point, and the shape beside the stroke's line */
  const over = stroke({ id: 'over', order: 2, x: 100, y: 120, width: 100, height: 0, points: [0, 0, 100, 0] });
  assert.equal(under([box, over], 150, 120, 0)?.id, 'over');
  assert.equal(under([box, over], 150, 130, 0)?.id, 'box');
  assert.equal(under([over, standIn<ScribblesObject>({ ...box, order: 3 })], 150, 120, 0)?.id, 'box');
});

test('a shape with no fill is under a point where a line of its forms is, as wide as it is drawn, and where a form is filled with its line', () => {
  /* a rectangle of 100 by 40 with a line of 2: on its sides, half the line to both sides of them, and not within */
  const box = shape({ id: 'box', order: 1, x: 100, y: 100 });
  assert.equal(under([box], 150, 120, 0), undefined);
  assert.equal(under([box], 150, 100, 0)?.id, 'box');
  assert.equal(under([box], 150, 101, 0)?.id, 'box');
  assert.equal(under([box], 150, 101.5, 0), undefined);
  assert.equal(under([box], 150, 99, 0)?.id, 'box');
  assert.equal(under([box], 150, 98.5, 0), undefined);
  assert.equal(under([box], 200, 120, 0)?.id, 'box');
  assert.equal(under([box], 150, 140, 0)?.id, 'box');
  /* with the slack on both sides of the line */
  assert.equal(under([box], 150, 96, 3)?.id, 'box');
  assert.equal(under([box], 150, 95.5, 3), undefined);
  assert.equal(under([box], 150, 104, 3)?.id, 'box');
  assert.equal(under([box], 150, 105, 3), undefined);
  /* a wider line is under more */
  assert.equal(under([standIn<ScribblesObject>({ ...box, size: 8 })], 150, 104, 0)?.id, 'box');
  /* said to have none it is as one that says nothing */
  assert.equal(under([standIn<ScribblesObject>({ ...box, fill: 'none' })], 150, 120, 0), undefined);
  /* a quarter turn about its middle (150, 120): its sides are where it stands, 40 wide and 100 high */
  const up = shape({ id: 'up', order: 1, x: 100, y: 100, rotation: 90 });
  assert.equal(under([up], 130, 120, 0)?.id, 'up');
  assert.equal(under([up], 150, 170, 0)?.id, 'up');
  assert.equal(under([up], 150, 120, 0), undefined);
  assert.equal(under([up], 100, 120, 0), undefined);

  /* an ellipse: on its line, and neither at its middle nor in the corner of its box */
  const round = shape({ id: 'round', x: 100, y: 100, primitive: 'basic/ellipse' });
  assert.equal(under([round], 100, 120, 0)?.id, 'round');
  assert.equal(under([round], 200, 120, 0)?.id, 'round');
  assert.equal(under([round], 150, 100, 0)?.id, 'round');
  assert.equal(under([round], 150, 120, 0), undefined);
  assert.equal(under([round], 101, 101, 0), undefined);
  /* with a fill it is its box, the corner where nothing is drawn too */
  assert.equal(under([standIn<ScribblesObject>({ ...round, fill: 'blue' })], 150, 120, 0)?.id, 'round');
  assert.equal(under([standIn<ScribblesObject>({ ...round, fill: 'blue' })], 101, 101, 0)?.id, 'round');

  /* a warning of 100 by 100: its triangle, the line in it from (50, 36) to (50, 68), and the dot about (50, 82),
     which is filled with the line whatever the fill */
  const warning = shape({ id: 'warning', x: 0, y: 0, height: 100, primitive: 'symbols/warning' });
  assert.equal(under([warning], 50, 50, 0)?.id, 'warning');
  assert.equal(under([warning], 50, 82, 0)?.id, 'warning');
  assert.equal(under([warning], 52, 83, 0)?.id, 'warning');
  assert.equal(under([warning], 25, 50, 0)?.id, 'warning');
  assert.equal(under([warning], 30, 80, 0), undefined);
  assert.equal(under([warning], 60, 50, 0), undefined);
  assert.equal(under([warning], 2, 2, 0), undefined);

  /* what lies under a shape with no fill is under the point within it */
  const below = shape({ id: 'below', order: 0, x: 90, y: 90, width: 120, height: 60, fill: 'grey' });
  assert.equal(under([below, box], 150, 120, 0)?.id, 'below');
  assert.equal(under([below, box], 150, 100, 0)?.id, 'box');
  /* a shape of a primitive the tool has not is not drawn, and is its box */
  assert.equal(under([shape({ id: 'blob', x: 100, y: 100, primitive: 'basic/blob' })], 150, 120, 0)?.id, 'blob');
});

test('a frame touches a stroke where its line passes through the frame, a box where the box as it is turned does, and answers them in the order they are held in', () => {
  /* a line from corner to corner: the corners beside it hold none of it */
  const slant = stroke({ id: 'slant', x: 0, y: 0, width: 100, height: 100, points: [0, 0, 100, 100], size: 1 });
  const ids = (frame: { x: number; y: number; width: number; height: number }, of: ScribblesObject[]): string[] =>
    touched(of, frame).map(object => object.id);
  assert.deepEqual(ids({ x: 40, y: 40, width: 20, height: 20 }, [slant]), ['slant']);
  assert.deepEqual(ids({ x: 70, y: 0, width: 30, height: 20 }, [slant]), []);
  /* a frame that holds no point of the line and is crossed by it */
  assert.deepEqual(ids({ x: 45, y: 0, width: 10, height: 100 }, [slant]), ['slant']);
  /* a frame within a box touches it, as does one that holds it and one that crosses an edge */
  const box = shape({ id: 'box', x: 200, y: 200 });
  assert.deepEqual(ids({ x: 240, y: 210, width: 5, height: 5 }, [box]), ['box']);
  assert.deepEqual(ids({ x: 0, y: 0, width: 1000, height: 1000 }, [slant, box]), ['slant', 'box']);
  assert.deepEqual(ids({ x: 290, y: 190, width: 30, height: 20 }, [box]), ['box']);
  assert.deepEqual(ids({ x: 301, y: 200, width: 30, height: 20 }, [box]), []);
  /* turned by 45 degrees about (250, 220) its corner is not in the frame that held it, and its end is beyond the box */
  const tilted = shape({ id: 'tilted', x: 200, y: 200, rotation: 45 });
  assert.deepEqual(ids({ x: 200, y: 234, width: 6, height: 6 }, [box, tilted]), ['box']);
  assert.deepEqual(ids({ x: 275, y: 245, width: 10, height: 10 }, [box, tilted]), ['tilted']);
  /* a line where it passes, and the order of what is held, not of what lies over what */
  const wire = line('wire', [0, 300], [100, 400]);
  assert.deepEqual(ids({ x: 45, y: 345, width: 10, height: 10 }, [wire]), ['wire']);
  assert.deepEqual(ids({ x: 80, y: 300, width: 20, height: 20 }, [wire]), []);
  const high = standIn<ScribblesObject>({ ...slant, id: 'high', order: 9 });
  assert.deepEqual(ids({ x: 0, y: 0, width: 1000, height: 1000 }, [high, box, wire]), ['high', 'box', 'wire']);
});

test('the frame of one object is its box, turned as it is, and the frame of several the box around them all', () => {
  assert.equal(frameOf([]), undefined);
  const box = shape({ id: 'box', x: 100, y: 100, rotation: 30 });
  assert.deepEqual(frameOf([box]), { x: 100, y: 100, width: 100, height: 40, rotation: 30 });
  /* the frame is the box and not the line around it */
  const thick = stroke({ id: 'thick', x: 10, y: 20, width: 50, height: 0, points: [0, 0, 50, 0], size: 24 });
  assert.deepEqual(frameOf([thick]), { x: 10, y: 20, width: 50, height: 0, rotation: 0 });
  assert.deepEqual(frameOf([line('wire', [80, 10], [20, 50])]), { x: 20, y: 10, width: 60, height: 40, rotation: 0 });
  /* several: around the boxes as they are turned; a quarter turn of 100 by 40 about (150, 120) is 40 by 100 */
  const up = shape({ id: 'up', x: 100, y: 100, rotation: 90 });
  assert.deepEqual(frameOf([up, thick]), { x: 10, y: 20, width: 160, height: 150, rotation: 0 });
});

test('an object that is moved has another corner and is otherwise the object it was; a line has its ends elsewhere', () => {
  const drawn = stroke({ id: 'a', x: 10, y: 20, width: 30, height: 5, points: [0, 0, 30, 5], rotation: 15 });
  const there = moved(drawn, 12.34, -40) as typeof drawn & { points: number[] };
  assert.deepEqual(boxKeys(there), { x: 22.3, y: -20, width: 30, height: 5, rotation: 15 });
  assert.equal(
    there.points,
    (drawn as { points: number[] }).points,
    'the points of a stroke that is moved are written again',
  );
  const wire = line('wire', [0, 0], [10, 10], { bend: [3, 4], to: { object: 'box', anchor: 'left', x: 10, y: 10 } });
  assert.deepEqual(moved(wire, 5, 5), {
    ...wire,
    from: { x: 5, y: 5 },
    to: { object: 'box', anchor: 'left', x: 15, y: 15 },
  });
  /* moved by nothing it is the object it was */
  assert.equal(moved(drawn, 0, 0), drawn);
  assert.equal(moved(drawn, 0.04, -0.04), drawn);
});

test('an object is turned about a place: its middle goes around the place, and it is turned as much about its middle', () => {
  const box = shape({ id: 'box', x: 100, y: 100 });
  /* about its own middle (150, 120) its corner stays, and it is turned */
  assert.deepEqual(boxKeys(turnedBy(box, 30, [150, 120])), { x: 100, y: 100, width: 100, height: 40, rotation: 30 });
  /* a turn is counted from more than -180 to 180, and one that comes to nothing is not written */
  assert.equal(boxKeys(turnedBy(shape({ id: 'b', rotation: 170 }), 20, [50, 20])).rotation, -170);
  assert.equal(boxKeys(turnedBy(shape({ id: 'b', rotation: 90 }), 90, [50, 20])).rotation, 180);
  assert.ok(!('rotation' in turnedBy(shape({ id: 'b', rotation: -30 }), 30, [50, 20])));
  /* a quarter turn about (0, 0): the middle (150, 120) comes to (-120, 150), clockwise as the surface counts */
  assert.deepEqual(boxKeys(turnedBy(box, 90, [0, 0])), { x: -170, y: 130, width: 100, height: 40, rotation: 90 });
  /* the points of a stroke are left, and a line has its ends and its bend turned */
  const drawn = stroke({ id: 'a', x: 0, y: 0, width: 10, height: 10 }) as ScribblesObject & { points: number[] };
  assert.equal(turnedBy(drawn, 45, [5, 5]).points, drawn.points);
  const wire = line('wire', [10, 0], [20, 0], { bend: [0, 5] });
  assert.deepEqual(turnedBy(wire, 90, [0, 0]), { ...wire, from: { x: 0, y: 10 }, to: { x: 0, y: 20 }, bend: [-5, 0] });
  assert.equal(turnedBy(box, 0, [0, 0]), box);
});

test('an object is scaled about a place: its box and the points of a stroke with it, in tenths; turned, it is scaled in its own directions and stays a box', () => {
  const drawn = stroke({ id: 'a', x: 100, y: 100, width: 30, height: 10, points: [0, 0, 15, 10, 30, 3.3] });
  /* twice as large about its top left corner */
  const twice = scaledBy(drawn, 2, 2, [100, 100]) as ScribblesObject & { points: number[] };
  assert.deepEqual(boxKeys(twice), { x: 100, y: 100, width: 60, height: 20, rotation: undefined });
  assert.deepEqual(twice.points, [0, 0, 30, 20, 60, 6.6]);
  /* about another place its corner moves away from it, and a width alone leaves the height */
  const wider = scaledBy(drawn, 1.5, 1, [0, 0]) as ScribblesObject & { points: number[] };
  assert.deepEqual(boxKeys(wider), { x: 150, y: 100, width: 45, height: 10, rotation: undefined });
  assert.deepEqual(wider.points, [0, 0, 22.5, 10, 45, 3.3]);
  /* no point lies beyond the box after the rounding */
  const fine = scaledBy(
    stroke({ id: 'f', width: 0.7, height: 0.7, points: [0, 0, 0.7, 0.7] }),
    0.5,
    0.5,
    [0, 0],
  ) as ScribblesObject & {
    points: number[];
    width: number;
  };
  assert.ok(Math.max(...fine.points) <= fine.width, JSON.stringify(fine));
  /* a quarter turn: what the frame makes wider is its height, and it stays turned about a middle that moved */
  const up = shape({ id: 'up', x: 100, y: 100, rotation: 90 });
  assert.deepEqual(boxKeys(scaledBy(up, 2, 1, [150, 120])), { x: 100, y: 80, width: 100, height: 80, rotation: 90 });
  assert.deepEqual(boxKeys(scaledBy(up, 2, 1, [0, 120])), { x: 250, y: 80, width: 100, height: 80, rotation: 90 });
  /* turned by 45 degrees a width doubled is both sides by the root of 2.5, and no shear: it has a box and a turn */
  const tilted = scaledBy(shape({ id: 't', x: 0, y: 0, width: 100, height: 100, rotation: 45 }), 2, 1, [50, 50]);
  assert.deepEqual(boxKeys(tilted), { x: -29.1, y: -29.1, width: 158.1, height: 158.1, rotation: 45 });
  /* a line has its ends and its bend scaled, and what is scaled by one is the object it was */
  const wire = line('wire', [10, 10], [30, 20], { bend: [4, 6] });
  assert.deepEqual(scaledBy(wire, 2, 0.5, [0, 0]), {
    ...wire,
    from: { x: 20, y: 5 },
    to: { x: 60, y: 10 },
    bend: [8, 3],
  });
  assert.equal(scaledBy(drawn, 1, 1, [7, 7]), drawn);
  /* the width of a line and the widths of a brush are not scaled */
  const brush = stroke(
    standIn<
      Partial<ScribblesObject> & {
        id: string;
      }
    >({ id: 'br', pen: 'brush', size: 6, widths: [1, 2] }),
  );
  const large = scaledBy(brush, 3, 3, [0, 0]) as ScribblesObject & { size: number; widths: number[] };
  assert.deepEqual([large.size, large.widths], [6, [1, 2]]);
});

test('a scaling stops at eight units a side, never turns a frame inside out, and leaves a side of nothing as it is', () => {
  const frame = { x: 0, y: 0, width: 100, height: 40 };
  assert.deepEqual(factors(frame, 200, 20), [2, 0.5]);
  assert.deepEqual(factors(frame, 4, 2), [0.08, 0.2]);
  /* dragged past the other side */
  assert.deepEqual(factors(frame, -50, -300), [0.08, 0.2]);
  /* a side that is smaller than eight units is made larger and not smaller, and one of nothing is not scaled */
  assert.deepEqual(factors({ x: 0, y: 0, width: 5, height: 0 }, 2, 90), [1, 1]);
  assert.deepEqual(factors({ x: 0, y: 0, width: 5, height: 0 }, 10, 90), [2, 1]);
});

test('a turned object that is scaled along its own sides, as its own frame scales it, is that much wider and higher', () => {
  /* a quarter turn: its own width stands upright, and a scaling in its directions makes that longer */
  const up = shape({ id: 'up', x: 100, y: 100, rotation: 90 });
  assert.deepEqual(boxKeys(scaledBy(up, 2, 1, [150, 120], 90)), {
    x: 50,
    y: 100,
    width: 200,
    height: 40,
    rotation: 90,
  });
  /* turned by 30 degrees and scaled in directions turned as much, about its middle: no side follows the other */
  const tilted = shape({ id: 't', x: 0, y: 0, width: 100, height: 40, rotation: 30 });
  assert.deepEqual(boxKeys(scaledBy(tilted, 1.5, 0.5, [50, 20], 30)), {
    x: -25,
    y: 10,
    width: 150,
    height: 20,
    rotation: 30,
  });
  /* a stroke has its points scaled along its own sides */
  const drawn = stroke({ id: 'a', x: 0, y: 0, width: 20, height: 10, points: [0, 0, 20, 10], rotation: 45 });
  const long = scaledBy(drawn, 3, 1, [10, 5], 45) as ScribblesObject & { points: number[] };
  assert.deepEqual(
    [boxKeys(long), long.points],
    [{ x: -20, y: 0, width: 60, height: 10, rotation: 45 }, [0, 0, 60, 10]],
  );
});

test('a handle that is dragged scales about the handle across from it: a side its own direction, a corner both in proportion unless they are let go', () => {
  const frame = { x: 100, y: 100, width: 200, height: 100, rotation: 0 };
  assert.deepEqual(handleAt(frame, 'nw'), [100, 100]);
  assert.deepEqual(handleAt(frame, 'e'), [300, 150]);
  assert.deepEqual(handleAt(frame, 's'), [200, 200]);
  /* the right side dragged to 500: twice as wide, from the left side, and the height as it is whatever the pointer does */
  assert.deepEqual(scaling(frame, 'e', [500, 999]), { across: 2, down: 1, about: [100, 150], turn: 0 });
  assert.deepEqual(scaling(frame, 'n', [0, 150]), { across: 1, down: 0.5, about: [200, 200], turn: 0 });
  /* a corner keeps the proportions, by the larger of the two; Shift lets them go */
  assert.deepEqual(scaling(frame, 'se', [500, 220]), { across: 2, down: 2, about: [100, 100], turn: 0 });
  assert.deepEqual(scaling(frame, 'se', [500, 220], true), { across: 2, down: 1.2, about: [100, 100], turn: 0 });
  assert.deepEqual(scaling(frame, 'nw', [200, 150]), { across: 0.5, down: 0.5, about: [300, 200], turn: 0 });
  /* past the side across from it, it stops at eight units and is not turned inside out */
  assert.deepEqual(scaling(frame, 'w', [900, 150]), { across: 0.04, down: 1, about: [300, 150], turn: 0 });
  assert.deepEqual(scaling(frame, 'se', [0, 0], true), { across: 0.04, down: 0.08, about: [100, 100], turn: 0 });
  /* a line without a height is scaled by a corner along its length */
  const flat = { x: 0, y: 0, width: 100, height: 0, rotation: 0 };
  assert.deepEqual(scaling(flat, 'se', [150, 40]), { across: 1.5, down: 1.5, about: [0, 0], turn: 0 });
  /* a frame that is turned by a quarter stands upright about (200, 150): its right side is at the bottom */
  const up = { ...frame, rotation: 90 };
  const [x, y] = handleAt(up, 'e');
  assert.deepEqual([Math.round(x), Math.round(y)], [200, 250]);
  const grown = scaling(up, 'e', [200, 350]);
  assert.deepEqual([grown.across, grown.down, grown.about.map(Math.round), grown.turn], [1.5, 1, [200, 50], 90]);
});

test('a place is in a frame where it is within its box as the box is turned, or no further from it than is allowed', () => {
  const frame = { x: 100, y: 100, width: 200, height: 100, rotation: 0 };
  assert.ok(inFrame(frame, 100, 100));
  assert.ok(inFrame(frame, 300, 200));
  assert.ok(inFrame(frame, 150, 180));
  assert.ok(!inFrame(frame, 99, 150));
  assert.ok(!inFrame(frame, 200, 201));
  assert.ok(inFrame(frame, 97, 150, 4));
  assert.ok(!inFrame(frame, 95, 150, 4));
  /* turned by a quarter about (200, 150) it stands upright, from 150 to 250 across and from 50 to 250 down */
  const up = { ...frame, rotation: 90 };
  assert.ok(inFrame(up, 200, 60));
  assert.ok(inFrame(up, 160, 240));
  assert.ok(!inFrame(up, 120, 150));
  assert.ok(!inFrame(up, 290, 150));
});

/* ---- anchor points and the ends of a line (research R11) -------------------------------------------------------- */

const box = (over: Record<string, unknown> & { id: string }): ScribblesShape => shape(over) as ScribblesShape;

test('the anchor points of a shape are where its primitive has them in its box, however large, and turned as the shape is, each leaving as its side is turned', () => {
  const plain = box({ id: 's1', x: 100, y: 100, width: 200, height: 100 });
  assert.deepEqual(anchorsOf(plain), [
    { id: 'top', x: 200, y: 100, leaves: [0, -1] },
    { id: 'right', x: 300, y: 150, leaves: [1, 0] },
    { id: 'bottom', x: 200, y: 200, leaves: [0, 1] },
    { id: 'left', x: 100, y: 150, leaves: [-1, 0] },
  ]);
  /* a quarter turn: what was the top is at the right, and leaves to the right */
  const upright = box({ id: 's1', x: 100, y: 100, width: 200, height: 100, rotation: 90 });
  assert.deepEqual(anchorOf(upright, 'top'), { id: 'top', x: 250, y: 150, leaves: [1, 0] });
  assert.deepEqual(anchorOf(upright, 'left'), { id: 'left', x: 200, y: 50, leaves: [0, -1] });
  const slanted = present(
    anchorOf(box({ id: 's1', x: 100, y: 100, width: 200, height: 100, rotation: 45 }), 'right'),
    "anchorOf(box({ id: 's1', x: 100, y: 100, width: 200, heig...",
  );
  assert.deepEqual([slanted.x, slanted.y], [270.7, 220.7]);
  assert.ok(Math.abs(slanted.leaves[0] - Math.SQRT1_2) < 1e-6 && Math.abs(slanted.leaves[1] - Math.SQRT1_2) < 1e-6);
  /* every primitive: each of its anchor points at its part of the box */
  for (const primitive of primitives()) {
    const of = box({ id: 's1', x: 10, y: 20, width: 300, height: 200, primitive: spelled(primitive) });
    assert.deepEqual(
      anchorsOf(of).map(anchor => [anchor.id, anchor.x, anchor.y]),
      primitive.anchors.map(anchor =>
        [anchor.id, 10 + anchor.x * 300, 20 + anchor.y * 200].map(value =>
          typeof value === 'number' ? Math.round(value * 10) / 10 : value,
        ),
      ),
      spelled(primitive),
    );
  }
  assert.equal(anchorOf(plain, 'nowhere'), undefined);
  assert.deepEqual(anchorsOf(box({ id: 's1', primitive: 'basic/blob' })), []);
  /* the one that is nearest to a place */
  assert.equal(nearestAnchor(plain, 290, 160)?.id, 'right');
  assert.equal(nearestAnchor(plain, 0, 0)?.id, 'left');
  assert.equal(nearestAnchor(upright, 290, 160)?.id, 'top');
  assert.equal(nearestAnchor(box({ id: 's1', primitive: 'basic/blob' }), 0, 0), undefined);
});

test('an end of a line is on its anchor point where that is now, and where it last was when it is loose or its shape or anchor point is not there', () => {
  const among = amongOf([box({ id: 's1', x: 100, y: 100, width: 200, height: 100 }), stroke({ id: 'k1' })]);
  assert.deepEqual(endAt({ object: 's1', anchor: 'right', x: 7, y: 7 }, among), { x: 300, y: 150, leaves: [1, 0] });
  assert.deepEqual(endAt({ x: 7, y: 7 }, among), { x: 7, y: 7 });
  for (const end of [
    { object: 'gone', anchor: 'right', x: 7, y: 7 },
    { object: 's1', anchor: 'nowhere', x: 7, y: 7 },
    { object: 'k1', anchor: 'top', x: 7, y: 7 },
  ]) {
    assert.deepEqual(endAt(end, among), { x: 7, y: 7 });
  }
});

test('the end a place makes is on the nearest anchor point of the shape that lies over the others there, within its box as it is turned or a little beside it, and loose at the place where no shape is', () => {
  const low = box({ id: 's1', order: 1, x: 100, y: 100, width: 200, height: 100 });
  const high = box({ id: 's2', order: 2, x: 250, y: 150, width: 200, height: 100, fill: 'none' });
  const drawn = [low, high, stroke({ id: 'k1', order: 3 }), line('l1', [0, 300], [500, 300], { order: 4 })];
  /* within the box of one shape: its anchor point that is nearest, where that is now */
  assert.deepEqual(endOn(drawn, 120, 160, 0), { object: 's1', anchor: 'left', x: 100, y: 150 });
  assert.deepEqual(endOn(drawn, 190, 110, 0), { object: 's1', anchor: 'top', x: 200, y: 100 });
  /* where two shapes lie the one that lies over the other, in its middle as well where it has no fill */
  assert.deepEqual(endOn(drawn, 280, 190, 0), { object: 's2', anchor: 'left', x: 250, y: 200 });
  assert.equal(shapeAt(drawn, 280, 190, 0)?.id, 's2');
  assert.equal(shapeAt([high, low], 280, 190, 0)?.id, 's2');
  /* a little beside the box, and no further */
  assert.deepEqual(endOn(drawn, 96, 110, 5), { object: 's1', anchor: 'left', x: 100, y: 150 });
  assert.deepEqual(endOn(drawn, 94, 110, 5), { x: 94, y: 110 });
  /* on a stroke, on a line and on nothing the end is loose, at a tenth of a unit */
  assert.deepEqual(endOn(drawn, 5.04, 5.06, 5), { x: 5, y: 5.1 });
  assert.deepEqual(endOn(drawn, 50, 300, 5), { x: 50, y: 300 });
  assert.equal(shapeAt(drawn, 50, 300, 5), undefined);
  assert.deepEqual(endOn([], 1, 2, 5), { x: 1, y: 2 });
  /* a shape that is turned is where it is drawn: on its side it takes other places than it did */
  const upright = box({ id: 's3', x: 100, y: 100, width: 200, height: 100, rotation: 90 });
  assert.deepEqual(endOn([upright], 160, 60, 0), { object: 's3', anchor: 'left', x: 200, y: 50 });
  assert.deepEqual(endOn([upright], 110, 150, 0), { x: 110, y: 150 });
  /* a shape of a primitive the tool has not has no anchor point: an end is on what lies under it, or loose */
  const blob = box({ id: 's4', order: 9, x: 100, y: 100, width: 200, height: 100, primitive: 'basic/blob' });
  assert.deepEqual(endOn([low, blob], 120, 160, 0), { object: 's1', anchor: 'left', x: 100, y: 150 });
  assert.deepEqual(endOn([blob], 120, 160, 0), { x: 120, y: 160 });
});

test('the lines that are drawn anew while objects are moved are the ones that go along with an end on a shape that stays, and the ones that stay with an end on a shape that goes', () => {
  const on = (object: string): { object: string; anchor: string; x: number; y: number } => ({
    object,
    anchor: 'left',
    x: 0,
    y: 0,
  });
  const drawn = [
    box({ id: 'goes' }),
    box({ id: 'stays' }),
    line('loose', [0, 0], [9, 9]),
    line('between', [0, 0], [9, 9], { from: on('goes'), to: on('stays') }),
    line('toGoing', [0, 0], [9, 9], { to: on('goes') }),
    line('toStaying', [0, 0], [9, 9], { to: on('stays') }),
    line('toNothing', [0, 0], [9, 9], { to: on('gone') }),
    stroke({ id: 'k1' }),
  ];
  const anew = (...goes: string[]): string[] => drawnAnew(drawn, new Set(goes)).map(object => object.id);
  /* a shape goes: every line that is on it and stays */
  assert.deepEqual(anew('goes'), ['between', 'toGoing']);
  /* a line goes with it: one that is on it alone is as the others that go, one that is on a shape that stays is not */
  assert.deepEqual(anew('goes', 'toGoing', 'between', 'loose', 'k1'), ['between']);
  /* a line goes alone: it is drawn anew where an end of it is on a shape, which stays, or names one */
  assert.deepEqual(anew('toStaying', 'loose', 'toNothing'), ['toStaying', 'toNothing']);
  /* both shapes go with the line between them, and nothing is */
  assert.deepEqual(anew('goes', 'stays', 'between'), ['toGoing', 'toStaying']);
  assert.deepEqual(anew('goes', 'stays', 'between', 'toGoing', 'toStaying'), []);
  assert.deepEqual(anew(), []);
});

test('a line is clicked, framed and counted where its route is now: with its shape where that was moved to, around its corners, and short of nothing', () => {
  /* a line that was written while its shape was elsewhere: its end still says 0, 0 */
  const far = box({ id: 's1', x: 400, y: 300, width: 100, height: 40 });
  const joined = line('l1', [0, 0], [0, 100], { from: { object: 's1', anchor: 'left', x: 0, y: 0 }, end: 'arrow' });
  const all = [far, joined];
  const route = routeOf(joined as ScribblesLine, amongOf(all));
  assert.deepEqual(route.points, [400, 320, 0, 100]);
  /* the arrow keeps the line short of its end, and the route is whole */
  assert.notEqual(route.d, 'M400 320L0 100');
  assert.equal(under([joined], 200, 210, 3, amongOf(all))?.id, 'l1');
  assert.equal(under(all, 200, 210, 3)?.id, 'l1');
  assert.equal(under(all, 0, 50, 3), undefined, 'a line is clicked where it was last written');
  assert.deepEqual(
    touched(all, { x: 190, y: 200, width: 20, height: 20 }).map(object => object.id),
    ['l1'],
  );
  assert.deepEqual(touched(all, { x: -10, y: 40, width: 20, height: 20 }), []);
  assert.deepEqual(boundsOf(all), { x: -1, y: 99, width: 502, height: 242 });
  assert.deepEqual(frameOf([joined], amongOf(all)), { x: 0, y: 100, width: 400, height: 220, rotation: 0 });
  /* a line at right angles is where its corners are, and not between its ends */
  const stepped = line('l2', [0, 0], [200, 100], { route: 'angled' });
  assert.equal(under([stepped], 100, 30, 3)?.id, 'l2');
  assert.equal(under([stepped], 50, 30, 3), undefined);
  assert.equal(under([stepped], 150, 0, 3), undefined);
  assert.deepEqual(
    touched([stepped], { x: 90, y: 40, width: 20, height: 20 }).map(object => object.id),
    ['l2'],
  );
  assert.deepEqual(touched([stepped], { x: 140, y: 40, width: 20, height: 20 }), []);
});

/* ---- the erasers (research R12) --------------------------------------------------------------------------------- */

/* a stroke of 200 from left to right, drawn by a pen of size 2: its line is 1 to either side */
const across = (over: Record<string, unknown> = {}): ScribblesStroke =>
  stroke({ id: 'k1', x: 100, y: 100, width: 200, height: 0, points: [0, 0, 200, 0], ...over }) as ScribblesStroke;

test('a stroke comes under a circle that is dragged where its line, as wide as it is drawn and turned as it is, is no further from the path than the circle reaches', () => {
  /* a circle that stands still: beside the line, and on it */
  assert.equal(rubbed(across(), [150, 90], 5), false);
  assert.equal(rubbed(across(), [150, 95], 5), true);
  /* a circle that is dragged: across the line, along it beside it, and past its end */
  assert.equal(rubbed(across(), [150, 80, 150, 120], 2), true);
  assert.equal(rubbed(across(), [100, 90, 300, 90], 5), false);
  assert.equal(rubbed(across(), [100, 95, 300, 95], 5), true);
  assert.equal(rubbed(across(), [310, 100, 400, 100], 5), false);
  assert.equal(rubbed(across(), [305, 100, 400, 100], 5), true);
  /* a path of several parts touches where any of them does, and no path touches nothing */
  assert.equal(rubbed(across(), [0, 0, 50, 50, 150, 98], 2), true);
  assert.equal(rubbed(across(), [0, 0, 50, 50, 150, 90], 2), false);
  assert.equal(rubbed(across(), [], 50), false);
  /* as wide as it is drawn: a marker of size 4 is 10 wide, and a brush as wide as it is at that place */
  assert.equal(rubbed(across({ pen: 'marker', size: 4 }), [150, 92], 4), true);
  assert.equal(rubbed(across({ size: 4 }), [150, 92], 4), false);
  const brush = across({ pen: 'brush', size: 10, widths: [0.4, 1.6] });
  assert.equal(rubbed(brush, [150, 90], 4), true);
  assert.equal(rubbed(across({ pen: 'brush', size: 10, widths: [0.4, 0.4] }), [150, 90], 4), false);
  /* turned as it is: on its side about its middle the stroke runs down from 200, 0 */
  const upright = across({ rotation: 90 });
  assert.equal(rubbed(upright, [200, 30], 5), true);
  assert.equal(rubbed(upright, [150, 100], 5), false);
  /* a dot is one place, as wide as its pen */
  const dot = stroke({ id: 'k2', x: 50, y: 50, width: 0, height: 0, points: [0, 0] }) as ScribblesStroke;
  assert.equal(rubbed(dot, [52, 50], 2), true);
  assert.equal(rubbed(dot, [60, 50], 2), false);
});

test('what is left of a stroke when what is under the circle is cut out is its parts, each with its own box and its points counted from that; nothing where all of it was under, and the stroke as it was where none of it was', () => {
  /* none of it */
  assert.equal(left(across(), [150, 90], 5), undefined);
  assert.equal(left(across(), [], 5), undefined);
  /* through its middle: two parts, cut where the line comes under the circle and leaves it */
  assert.deepEqual(left(across(), [150, 80, 150, 120], 4), [
    { x: 100, y: 100, width: 45, height: 0, points: [0, 0, 45, 0] },
    { x: 155, y: 100, width: 145, height: 0, points: [0, 0, 145, 0] },
  ]);
  /* a circle that stands still beside the line takes what is under it, which is less than it is wide */
  assert.deepEqual(left(across(), [150, 95], 5), [
    { x: 100, y: 100, width: 46.7, height: 0, points: [0, 0, 46.7, 0] },
    { x: 153.3, y: 100, width: 146.7, height: 0, points: [0, 0, 146.7, 0] },
  ]);
  /* over its end: one part */
  assert.deepEqual(left(across(), [300, 100], 10), [{ x: 100, y: 100, width: 189, height: 0, points: [0, 0, 189, 0] }]);
  assert.deepEqual(left(across(), [100, 100], 10), [{ x: 111, y: 100, width: 189, height: 0, points: [0, 0, 189, 0] }]);
  /* along all of it: nothing */
  assert.deepEqual(left(across(), [90, 100, 310, 100], 4), []);
  /* in several places: as many parts as are left between them, and the path between the places takes nothing */
  assert.deepEqual(left(across({ x: 0 }), [50, 90, 50, 110, 150, 110, 150, 90], 4), [
    { x: 0, y: 100, width: 45, height: 0, points: [0, 0, 45, 0] },
    { x: 55, y: 100, width: 90, height: 0, points: [0, 0, 90, 0] },
    { x: 155, y: 100, width: 45, height: 0, points: [0, 0, 45, 0] },
  ]);
  /* a path that comes back over what it took takes it once: what is left is cut where the furthest of it reached */
  assert.deepEqual(left(across(), [120, 100, 180, 100, 150, 100, 160, 100], 4), [
    { x: 100, y: 100, width: 15, height: 0, points: [0, 0, 15, 0] },
    { x: 185, y: 100, width: 115, height: 0, points: [0, 0, 115, 0] },
  ]);
  /* a part keeps the points it had between its ends: a corner that is cut out leaves the two lines to it */
  const corner = stroke({ id: 'k3', x: 0, y: 0, width: 100, height: 100, points: [0, 0, 100, 0, 100, 100] });
  assert.deepEqual(left(corner as ScribblesStroke, [100, 0], 9), [
    { x: 0, y: 0, width: 90, height: 0, points: [0, 0, 90, 0] },
    { x: 100, y: 10, width: 0, height: 90, points: [0, 0, 0, 90] },
  ]);
  const bent = stroke({ id: 'k4', x: 0, y: 0, width: 100, height: 100, points: [0, 0, 100, 0, 100, 100, 0, 100] });
  assert.deepEqual(left(bent as ScribblesStroke, [50, 0], 9), [
    { x: 0, y: 0, width: 40, height: 0, points: [0, 0, 40, 0] },
    { x: 0, y: 0, width: 100, height: 100, points: [60, 0, 100, 0, 100, 100, 0, 100] },
  ]);
  /* what is left over at an end and is shorter than a tenth is nothing */
  assert.deepEqual(left(across({ x: 0 }), [6.03, 100], 5), [
    { x: 12, y: 100, width: 188, height: 0, points: [0, 0, 188, 0] },
  ]);
  /* a dot is under the circle or it is not */
  const dot = stroke({ id: 'k2', x: 50, y: 50, width: 0, height: 0, points: [0, 0] }) as ScribblesStroke;
  assert.deepEqual(left(dot, [52, 50], 2), []);
  assert.equal(left(dot, [60, 50], 2), undefined);
});

test('a part of a brush has the widths of its points, and at a cut the width the brush had there; a part of a stroke that is turned lies where it was drawn', () => {
  /* a brush of size 10 that grows from 0.4 to 1.6 of it: as wide as at the wider end of a part of its line */
  const brush = across({ pen: 'brush', size: 10, widths: [0.4, 1.6] });
  assert.deepEqual(left(brush, [150, 100], 5), [
    { x: 100, y: 100, width: 37, height: 0, points: [0, 0, 37, 0], widths: [0.4, 0.6] },
    { x: 163, y: 100, width: 137, height: 0, points: [0, 0, 137, 0], widths: [0.8, 1.6] },
  ]);
  /* on its side about its middle, 200, 100: the stroke runs down from 200, 0, and each part is turned about its own
     middle, so its box is where the part would lie before it is turned */
  assert.deepEqual(left(across({ rotation: 90 }), [200, 100], 9), [
    { x: 155, y: 45, width: 90, height: 0, points: [0, 0, 90, 0] },
    { x: 155, y: 155, width: 90, height: 0, points: [0, 0, 90, 0] },
  ]);
  assert.equal(left(across({ rotation: 90 }), [150, 100], 9), undefined);
});

test('a label is as large as it measures, by what the caller measures with: it is clicked and framed by that, measured once, and its own object says no size', () => {
  const measure: Measure = words => [(words.text ?? '').length * 8, 20];
  const label = standIn<ScribblesObject>({ id: 'label00001', type: 'text', order: 1, x: 10, y: 10, text: 'abc' });
  const memo = standIn<ScribblesObject>({
    id: 'memo000001',
    type: 'text',
    form: 'memo',
    order: 2,
    x: 100,
    y: 100,
    width: 50,
    height: 30,
    text: 'abcdefgh',
  });
  const line = stroke({ id: 'stroke0001', x: 200, y: 200 });
  assert.deepEqual([label, memo, line].map(isLabel), [true, false, false]);
  assert.deepEqual(sized(label as never, measure), { ...label, width: 24, height: 20 });
  const all = [line, label, memo];
  const once = sizedBy(all, measure);
  assert.deepEqual(once, [line, { ...label, width: 24, height: 20 }, memo]);
  /* what is no label is the object it was, and the label itself says no size */
  assert.equal(once[0], line);
  assert.equal(once[2], memo);
  assert.ok(!('width' in label) && !('height' in label));
  /* a label that was measured is the one that was made of it then, and a list without one the list it was */
  assert.equal(sizedBy([label], measure)[0], once[1]);
  const none = [line, memo];
  assert.equal(sizedBy(none, measure), none);
  /* another measure measures anew */
  const wider: Measure = words => [(words.text ?? '').length * 10, 20];
  assert.deepEqual(sizedBy([label], wider)[0], { ...label, width: 30, height: 20 });
  assert.equal(sizedBy([label], measure)[0], once[1]);
  /* what selects works on the label as large as it measures: without a size there is nothing to click */
  assert.equal(under(once, 30, 25, 0)?.id, 'label00001');
  assert.equal(under(all, 30, 25, 0), undefined);
  assert.deepEqual(frameOf([nth(once, 1)]), { x: 10, y: 10, width: 24, height: 20, rotation: 0 });
  assert.deepEqual(
    touched(once, { x: 20, y: 20, width: 5, height: 5 }).map(object => object.id),
    ['label00001'],
  );
});

test('a box at another size keeps its upper left corner where it is drawn, however it is turned; one that is heightened is never lower than it was', () => {
  const box = { x: 0, y: 0, width: 40, height: 20 };
  assert.deepEqual(cornered(box, 60, 30), { x: 0, y: 0, width: 60, height: 30 });
  assert.deepEqual(cornered(box, 10, 5), { x: 0, y: 0, width: 10, height: 5 });
  assert.equal(cornered(box, 40, 20), box);
  /* turned a quarter its corner is drawn at 30, -10: the larger box has its middle 30 down and 15 left of there */
  assert.deepEqual(cornered({ ...box, rotation: 90 }, 60, 30), { x: -15, y: 5, width: 60, height: 30, rotation: 90 });
  /* turned half its corner is drawn at 40, 20 */
  assert.deepEqual(cornered({ ...box, rotation: 180 }, 60, 30), {
    x: -20,
    y: -10,
    width: 60,
    height: 30,
    rotation: 180,
  });
  assert.equal(heightened(box, 20), box);
  assert.equal(heightened(box, 10), box);
  assert.deepEqual(heightened(box, 30.04), { x: 0, y: 0, width: 40, height: 30 });
  assert.deepEqual(heightened({ ...box, rotation: 90 }, 30), cornered({ ...box, rotation: 90 }, 40, 30));
});

test('a shape with no fill that says something is under a point anywhere within its box, as its text is there, and one that says nothing where its forms are drawn alone', () => {
  const open = standIn<ScribblesObject>({
    id: 'shape00001',
    type: 'shape',
    order: 1,
    x: 0,
    y: 0,
    width: 100,
    height: 60,
    primitive: 'basic/rectangle',
  });
  assert.equal(under([open], 50, 30, 2), undefined);
  assert.equal(under([open], 1, 30, 2)?.id, 'shape00001');
  const says = standIn<ScribblesObject>({ ...open, text: 'Meter' });
  assert.equal(under([says], 50, 30, 2)?.id, 'shape00001');
  assert.equal(under([says], 1, 30, 2)?.id, 'shape00001');
  assert.equal(under([says], 110, 30, 2), undefined);
});
