/* Drawing on the pixels of a picture without a canvas: a shape filled with a colour, its edge smooth, a line of some
   thickness with round ends, and texts, in the letters of Arimo (OFL-1.1; letters.json), which looks as Arial does and
   takes as much room. */
import kept from './letters.json';
import type { Pixels } from './pixels';
import { knownAs } from '../../../../core/platform/fields';
import { leading, nth } from '../../../../core/platform/present';

export type Place = readonly [x: number, y: number];
export type Outline = readonly Place[];

/* how many lines each row of pixels is looked at along, and steps each pixel of such a line is told apart in */
const LINES = 5;

/** Fills what lies within outlines, each closed by itself, with a colour as #rrggbb. What several cover is covered once, and
    what is cut out of one goes round the other way. */
export function fill({ width, height, data }: Pixels, outlines: readonly Outline[], colour: string): void {
  const paint = [1, 3, 5].map(at => Number.parseInt(colour.slice(at, at + 2), 16));
  /* the edges that go up or down, by the row of pixels they start in */
  const edges: Array<{ top: number; bottom: number; x: number; slope: number; way: 1 | -1 }> = [];
  for (const outline of outlines) {
    for (const [at, [x, y]] of outline.entries()) {
      const [toX, toY] = nth(outline, (at + 1) % outline.length);
      if (y !== toY) {
        const down = y < toY;
        edges.push({
          top: Math.min(y, toY),
          bottom: Math.max(y, toY),
          x: down ? x : toX,
          slope: (toX - x) / (toY - y),
          way: down ? 1 : -1,
        });
      }
    }
  }
  edges.sort((a, b) => a.top - b.top);
  const covers = new Float32Array(width + 1);
  const cover = (from: number, to: number): void => {
    const [left, right] = [Math.max(0, from), Math.min(width, to)];
    if (right <= left) {
      return;
    }
    const [first, last] = [Math.floor(left), Math.floor(right)];
    if (first === last) {
      covers[first] = nth(covers, first) + (right - left);
      return;
    }
    covers[first] = nth(covers, first) + (first + 1 - left);
    for (let x = first + 1; x < last; x++) {
      covers[x] = nth(covers, x) + 1;
    }
    covers[last] = nth(covers, last) + (right - last);
  };
  const bottom = Math.min(height, Math.ceil(edges.reduce((most, edge) => Math.max(most, edge.bottom), 0)));
  let next = 0;
  let active: typeof edges = [];
  for (let row = Math.max(0, Math.floor(edges[0]?.top ?? 0)); row < bottom; row++) {
    while (next < edges.length && nth(edges, next).top < row + 1) {
      active.push(nth(edges, next++));
    }
    active = active.filter(edge => edge.bottom > row);
    if (!active.length) {
      continue;
    }
    covers.fill(0);
    for (let line = 0; line < LINES; line++) {
      const y = row + (line + 0.5) / LINES;
      const crossed = active
        .filter(edge => edge.top <= y && edge.bottom > y)
        .map(edge => ({ x: edge.x + (y - edge.top) * edge.slope, way: edge.way }))
        .sort((a, b) => a.x - b.x);
      let within = 0;
      for (const [at, { x, way }] of crossed.entries()) {
        within += way;
        if (within) {
          cover(x, crossed[at + 1]?.x ?? x);
        }
      }
    }
    for (let x = 0; x < width; x++) {
      const share = Math.min(1, nth(covers, x) / LINES);
      if (share > 0) {
        blend(data, (row * width + x) * 4, paint, share);
      }
    }
  }
}
/* puts a colour over a pixel, which it covers for a share */
function blend(data: Uint8ClampedArray, at: number, paint: readonly number[], share: number): void {
  const under = (nth(data, at + 3) / 255) * (1 - share);
  const all = share + under;
  for (let part = 0; part < 3; part++) {
    data[at + part] = (nth(paint, part) * share + nth(data, at + part) * under) / all;
  }
  data[at + 3] = all * 255;
}

/** The outline of an ellipse around a place. */
export function ellipse(x: number, y: number, across: number, down: number): Place[] {
  const steps = Math.max(12, Math.min(720, Math.ceil(Math.sqrt(Math.max(across, down)) * 8)));
  return Array.from({ length: steps }, (_, step): Place => {
    const angle = (step / steps) * Math.PI * 2;
    return [x + Math.cos(angle) * across, y + Math.sin(angle) * down];
  });
}
/** The outlines of a line of some thickness through places, with round ends and corners. */
export function stroke(places: readonly Place[], thick: number, closed = false): Outline[] {
  const half = thick / 2;
  const made: Outline[] = places.map(([x, y]) => ellipse(x, y, half, half));
  const ends = closed ? places.length : places.length - 1;
  for (let at = 0; at < ends; at++) {
    const [x, y] = nth(places, at);
    const [toX, toY] = nth(places, (at + 1) % places.length);
    const length = Math.hypot(toX - x, toY - y);
    if (length) {
      const [across, down] = [((toY - y) / length) * half, ((x - toX) / length) * half];
      /* round the same way as an ellipse is, so that both cover what they share */
      made.push([
        [x + across, y + down],
        [toX + across, toY + down],
        [toX - across, toY - down],
        [x - across, y - down],
      ]);
    }
  }
  return made;
}

/* ---- letters ---- */

const LETTERS = knownAs<Readonly<Record<string, readonly [advance: number, outline: string]>>>(kept.letters);
/* how high the foot of the first line of a text is under its top, in the height of its letters, as a browser puts it */
const FOOT = 0.928;
/* how many straight pieces a bend of a letter is made of */
const BENDS = 6;

/** The letters of a text that cannot be drawn, each once. */
export const lettersMissing = (text: string): string[] => [
  ...new Set(Array.from(text).filter(letter => letter !== '\n' && !(letter in LETTERS))),
];
/** How wide one line of a text is, in pixels, in letters of a height. */
export const textWide = (text: string, size: number): number =>
  (Array.from(text).reduce((wide, letter) => wide + (LETTERS[letter]?.[0] ?? 0), 0) * size) / kept.unitsPerEm;
/** The lines of a text, broken between words where a line would be wider than the width it is given. */
export function textLines(text: string, size: number, width = Infinity): string[] {
  return text.split('\n').flatMap(line => {
    const lines: string[] = [];
    let now: string | undefined;
    for (const word of line.split(' ')) {
      const longer: string = now === undefined ? word : `${now} ${word}`;
      if (now === undefined || textWide(longer, size) <= width) {
        now = longer;
      } else {
        lines.push(now);
        now = word;
      }
    }
    return [...lines, now ?? ''];
  });
}
/** The outlines of a line of text whose top left is at a place. */
export function textOutlines(line: string, x: number, y: number, size: number): Outline[] {
  const scale = size / kept.unitsPerEm;
  const foot = y + size * FOOT;
  const made: Place[][] = [];
  let across = x;
  for (const letter of line) {
    const [advance, outline] = LETTERS[letter] ?? [0, ''];
    let last: Place = [0, 0];
    for (const found of outline.matchAll(/([MLQ])([^MLQ]*)/g)) {
      const [, how, given] = leading(found, 3);
      const at = given.split(' ').map(Number);
      const place = (from: number): Place => [across + nth(at, from) * scale, foot + nth(at, from + 1) * scale];
      if (how === 'M') {
        made.push([]);
      }
      if (how === 'Q') {
        const [[bendX, bendY], [toX, toY]] = [place(0), place(2)];
        for (let step = 1; step <= BENDS; step++) {
          const t = step / BENDS;
          const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t ** 2];
          made.at(-1)?.push([a * last[0] + b * bendX + c * toX, a * last[1] + b * bendY + c * toY]);
        }
        last = [toX, toY];
      } else {
        last = place(0);
        made.at(-1)?.push(last);
      }
    }
    across += advance * scale;
  }
  return made;
}
