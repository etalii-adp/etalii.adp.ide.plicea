/* The geometry of a drawing (src/tools/adp/knowledge-scribbles/tools-geometry.ts): the five pens as data, the stroke
   types as dash patterns of the width that is drawn, the smooth curve through the points of a stroke, the outline of a
   brush, the box around what a drawing holds, the view that has it in sight, and the order objects lie in. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DASHES, PENS, type ScribblesObject } from '../../src/tools/adp/knowledge-scribbles/tools-document';
import {
  boundsOf,
  boxed,
  boxOf,
  brushOutline,
  dashesOf,
  fitted,
  kept,
  PEN_LOOKS,
  said,
  simplified,
  smoothPath,
  stacked,
  toleranceAt,
  traced,
  under,
  widthsOf,
} from '../../src/tools/adp/knowledge-scribbles/tools-geometry';

const LIMITS = { least: 0.1, most: 8 };
const stroke = (over: Partial<ScribblesObject> & { id: string }): ScribblesObject =>
  ({ type: 'stroke', order: 0, x: 0, y: 0, width: 10, height: 10, points: [0, 0, 10, 10], ...over }) as ScribblesObject;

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
      const [narrow, wide] = [dashesOf(dash, 2, ends)!, dashesOf(dash, 6, ends)!];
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
  const bounds = boundsOf([stroke({ id: 'a', size: 2 }), stroke({ id: 'b', size: 2, x: 100, y: 50 })])!;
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
  assert.equal(objects[0].id, 'b');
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
  assert.ok(widths[3] > 1, `Slowly drawn, it is ${widths[3]} of its size.`);
  assert.ok(widths[9] < 0.6, `Fast drawn, it is ${widths[9]} of its size.`);
  /* the width does not jump from one place to the next */
  for (let i = 1; i < 10; i++) assert.ok(Math.abs(widths[i] - widths[i - 1]) <= 0.7, `${widths}`);
  /* how fast is counted on the screen: the same places at twice the zoom are drawn twice as fast */
  assert.ok(widthsOf(points, times, 2)[3] < widths[3]);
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
  const marker = { ...wide, id: 'c', order: 0, x: 300, pen: 'marker' } as ScribblesObject;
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
  assert.equal(under([{ ...thin, order: 5 } as ScribblesObject, wide], 100, 100, 0)?.id, 'a');
  /* a dot is a place */
  const dot = stroke({ id: 'd', order: 9, x: 50, y: 50, width: 0, height: 0, points: [0, 0], size: 6 });
  assert.equal(under([dot], 52, 52, 0)?.id, 'd');
  assert.equal(under([dot], 53, 53, 0), undefined);
  /* a stroke that is turned is where it is drawn: a quarter turn about the middle of its box */
  const up = { ...thin, id: 'e', rotation: 90 } as ScribblesObject;
  assert.equal(under([up], 150, 60, 0)?.id, 'e');
  assert.equal(under([up], 150, 140, 0)?.id, 'e');
  assert.equal(under([up], 120, 100, 0), undefined);
  /* a brush is as wide as it is at the places beside the point */
  const brush = stroke({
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
  } as Partial<ScribblesObject> & { id: string });
  assert.equal(under([brush], 20, 1, 0)?.id, 'f');
  assert.equal(under([brush], 20, 4, 0), undefined);
  assert.equal(under([brush], 90, 9, 0)?.id, 'f');
  /* nothing is under a point of a drawing that holds nothing */
  assert.equal(under([], 0, 0, 10), undefined);
});

/* the places along the smooth curve that is drawn through points, sixteen to each of its parts */
function alongCurve(points: readonly number[]): [number, number][] {
  const said = smoothPath(points);
  const numbers = (text: string): number[] => text.trim().split(/[ ,]+/).map(Number);
  const parts = [...said.matchAll(/([MQL])([^MQL]+)/g)].map(([, letter, rest]) => [letter, numbers(rest)] as const);
  const places: [number, number][] = [];
  let [x, y] = [0, 0];
  for (const [letter, n] of parts) {
    if (letter === 'Q')
      for (let step = 1; step <= 16; step++) {
        const t = step / 16;
        places.push([
          (1 - t) ** 2 * x + 2 * (1 - t) * t * n[0] + t ** 2 * n[2],
          (1 - t) ** 2 * y + 2 * (1 - t) * t * n[1] + t ** 2 * n[3],
        ]);
      }
    else places.push([n[0], n[1]]);
    [x, y] = [n[n.length - 2], n[n.length - 1]];
  }
  return places;
}
/* how far a place lies from a line through places */
function offLine(x: number, y: number, line: readonly [number, number][]): number {
  let nearest = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const [[ax, ay], [bx, by]] = [line[i], line[i + 1]];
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
  for (let i = 0; i < pointer.length; i += 2) most = Math.max(most, offLine(pointer[i], pointer[i + 1], drawn));
  for (const [x, y] of drawn) most = Math.max(most, offLine(x, y, was));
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
    const [[ax, ay], [bx, by]] = [corners[i], corners[i + 1]];
    const steps = Math.round(Math.hypot(bx - ax, by - ay) / 2);
    for (let step = i ? 1 : 0; step <= steps; step++)
      pointer.push(ax + ((bx - ax) * step) / steps, ay + ((by - ay) * step) / steps);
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
  for (const [x, y] of corners)
    assert.ok(
      kept.points.some((value, at) => at % 2 === 0 && value === x && kept.points[at + 1] === y),
      `the corner ${x}, ${y} is not kept`,
    );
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
  for (let degree = 0; degree <= 350; degree++)
    circle.push(200 + 50 * Math.cos((degree * Math.PI) / 180), 200 + 50 * Math.sin((degree * Math.PI) / 180));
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
  for (let i = 0; i <= 20; i++) pointer.push(i * 4, 0);
  for (let i = 1; i <= 20; i++) pointer.push(80, i * 4);
  for (let i = 0; i <= 40; i++) widths.push(0.4 + i * 0.03);
  const kept = traced(pointer, 0.5, widths);
  assert.equal(kept.widths?.length, kept.points.length / 2);
  assert.equal(kept.points.length / 2, 5);
  const [first, before, corner, after, last] = kept.widths!;
  assert.equal(first, 0.4);
  assert.equal(last, 1.6);
  assert.ok(Math.abs(corner - 1) < 1e-9);
  assert.ok(before < corner && before > corner - 0.1, `${before}`);
  assert.ok(after > corner && after < corner + 0.1, `${after}`);
});
