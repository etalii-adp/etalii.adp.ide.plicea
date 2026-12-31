/* Finding the signs in a picture: what is ink and what is paper, which ink hangs together, and which pieces are one
   sign. It works on drawings, prints and clean photos; on a weathered wall a person draws the boxes. */
import type { Box } from '../document';
import type { Ink } from './look';

/** A picture in grays, from 0 for black to 255 for white, row by row. */
export interface Gray {
  readonly wide: number;
  readonly high: number;
  readonly dots: Uint8Array;
}
/** The gray between ink and paper (Otsu's way: the two sides differ the most from each other). */
export function between(dots: Uint8Array): number {
  const count = new Array<number>(256).fill(0);
  dots.forEach(one => {
    count[one] = (count[one] ?? 0) + 1;
  });
  const all = count.reduce((sum, many, gray) => sum + many * gray, 0);
  let [dark, darkSum, best, at] = [0, 0, -1, 127];
  count.forEach((many, gray) => {
    dark += many;
    darkSum += many * gray;
    const light = dots.length - dark;
    if (dark && light) {
      const apart = darkSum / dark - (all - darkSum) / light;
      const worth = dark * light * apart * apart;
      if (worth > best) {
        best = worth;
        at = gray;
      }
    }
  });
  return at;
}
/* the mean gray around each dot, over a square that reaches far each way, so that a shadow or a stain is no ink */
function around(dots: Uint8Array, wide: number, high: number, far: number): Float64Array {
  const sums = new Float64Array((wide + 1) * (high + 1));
  for (let y = 0; y < high; y += 1) {
    let row = 0;
    for (let x = 0; x < wide; x += 1) {
      row += dots[y * wide + x] ?? 0;
      sums[(y + 1) * (wide + 1) + x + 1] = (sums[y * (wide + 1) + x + 1] ?? 0) + row;
    }
  }
  const sum = (x: number, y: number): number => sums[y * (wide + 1) + x] ?? 0;
  return Float64Array.from(dots, (_, at) => {
    const [x, y] = [at % wide, Math.floor(at / wide)];
    const [x0, y0, x1, y1] = [
      Math.max(0, x - far),
      Math.max(0, y - far),
      Math.min(wide, x + far + 1),
      Math.min(high, y + far + 1),
    ];
    return (sum(x1, y1) - sum(x0, y1) - sum(x1, y0) + sum(x0, y0)) / ((x1 - x0) * (y1 - y0));
  });
}
/** A box of a picture as ink: what stands out from what is around it, the dark or the light. A
    little of what is around the box is looked at too, since a rod or a disk fills its own box. */
export function inkIn(gray: Gray, [x, y, wide, high]: Box): Ink {
  const [left, top] = [Math.max(0, Math.floor(x)), Math.max(0, Math.floor(y))];
  const right = Math.max(left + 1, Math.min(gray.wide, Math.ceil(x + wide)));
  const under = Math.max(top + 1, Math.min(gray.high, Math.ceil(y + high)));
  const more = Math.max(3, Math.round(Math.max(right - left, under - top) * 0.08));
  const [l, t] = [Math.max(0, left - more), Math.max(0, top - more)];
  const [w, h] = [Math.min(gray.wide, right + more) - l, Math.min(gray.high, under + more) - t];
  const own = new Uint8Array(w * h);
  for (let row = 0; row < h; row += 1) {
    own.set(gray.dots.subarray((t + row) * gray.wide + l, (t + row) * gray.wide + l + w), row * w);
  }
  const mean = around(own, w, h, Math.max(4, Math.round(Math.max(w, h) / 2)));
  /* how much darker each dot is than what is around it, on a scale of its own with 128 for no more and no less */
  const apart = Uint8Array.from(own, (one, at) => Math.max(0, Math.min(255, 128 + one - (mean[at] ?? 0))));
  const at = between(apart);
  /* along the edge is mostly paper, or wall: what is there the most is not the ink */
  let edge = 0;
  apart.forEach((one, place) => {
    const [across, row] = [place % w, Math.floor(place / w)];
    if (across === 0 || row === 0 || across === w - 1 || row === h - 1) {
      edge += one <= at ? 1 : -1;
    }
  });
  const inked = edge <= 0;
  const ink = { wide: right - left, high: under - top };
  const dots = new Uint8Array(ink.wide * ink.high);
  for (let row = 0; row < ink.high; row += 1) {
    for (let across = 0; across < ink.wide; across += 1) {
      const one = apart[(row + top - t) * w + across + left - l] ?? 255;
      dots[row * ink.wide + across] = one <= at === inked ? 1 : 0;
    }
  }
  return { ...ink, dots };
}
/* ink made thicker by far dots each way, so that a line that is broken off hangs together again */
export function thicker({ wide, high, dots }: Ink, far: number): Ink {
  if (far < 1) {
    return { wide, high, dots };
  }
  const run = (from: Uint8Array, step: number, along: number, across: number): Uint8Array => {
    const out = new Uint8Array(from.length);
    for (let line = 0; line < across; line += 1) {
      let last = -Infinity;
      const at = (place: number): number => (step === 1 ? line * wide + place : place * wide + line);
      for (let place = 0; place < along + far; place += 1) {
        last = place < along && from[at(place)] ? place : last;
        if (place - far >= 0 && place - far < along && last >= place - 2 * far) {
          out[at(place - far)] = 1;
        }
      }
    }
    return out;
  };
  return { wide, high, dots: run(run(dots, 1, wide, high), wide, high, wide) };
}
interface Part {
  readonly box: Box;
  readonly ink: number;
}
/* the pieces of ink that hang together, each by its box and how much ink it has, and which piece each dot is of, from 1 */
function pieces({ wide, high, dots }: Ink): { parts: Part[]; of: Int32Array } {
  const left = Uint8Array.from(dots);
  const of = new Int32Array(dots.length);
  const out: Part[] = [];
  const next: number[] = [];
  for (let start = 0; start < left.length; start += 1) {
    if (!left[start]) {
      continue;
    }
    left[start] = 0;
    next.push(start);
    let [x0, y0, x1, y1, ink] = [wide, high, 0, 0, 0];
    for (let at = next.pop(); at !== undefined; at = next.pop()) {
      const [x, y] = [at % wide, Math.floor(at / wide)];
      of[at] = out.length + 1;
      [x0, y0, x1, y1, ink] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y), ink + 1];
      for (let down = -1; down <= 1; down += 1) {
        for (let across = -1; across <= 1; across += 1) {
          const [nx, ny] = [x + across, y + down];
          if (nx >= 0 && ny >= 0 && nx < wide && ny < high && left[ny * wide + nx]) {
            left[ny * wide + nx] = 0;
            next.push(ny * wide + nx);
          }
        }
      }
    }
    out.push({ box: [x0, y0, x1 - x0 + 1, y1 - y0 + 1], ink });
  }
  return { parts: out, of };
}
export interface FoundSigns {
  /** The rings that go around other signs, as a cartouche does. */
  readonly rings: Box[];
  readonly signs: Box[];
}
/** The same picture a whole number of times smaller, each dot the middle of those it stands for. */
export function smaller(gray: Gray, by: number): Gray {
  if (by <= 1) {
    return gray;
  }
  const [wide, high] = [Math.floor(gray.wide / by), Math.floor(gray.high / by)];
  const dots = new Uint8Array(wide * high);
  for (let y = 0; y < high; y += 1) {
    for (let x = 0; x < wide; x += 1) {
      let sum = 0;
      for (let dy = 0; dy < by; dy += 1) {
        for (let dx = 0; dx < by; dx += 1) {
          sum += gray.dots[(y * by + dy) * gray.wide + x * by + dx] ?? 0;
        }
      }
      dots[y * wide + x] = Math.round(sum / (by * by));
    }
  }
  return { wide, high, dots };
}
/** The signs of a picture, or of a box of it, in no order yet. */
export function findSigns(gray: Gray, within: Box = [0, 0, gray.wide, gray.high]): FoundSigns {
  const thin = inkIn(gray, within);
  const ink = thicker(thin, Math.round(Math.min(thin.wide, thin.high) * 0.006));
  const least = Math.max(3, Math.min(ink.wide, ink.high) * 0.02);
  const { parts, of } = pieces(ink);
  const found = parts
    .map((part, at) => ({ ...part, at: at + 1 }))
    .filter(({ box }) => Math.max(box[2], box[3]) >= least);
  type Found = (typeof found)[number];
  const inside = (box: Box, by: Box): boolean =>
    box[0] >= by[0] && box[1] >= by[1] && box[0] + box[2] <= by[0] + by[2] && box[1] + box[3] <= by[1] + by[3];
  const rings = found.filter(
    ring =>
      ring.ink < ring.box[2] * ring.box[3] * 0.3 &&
      found.filter(one => one !== ring && inside(one.box, ring.box) && one.box[2] * one.box[3] > ring.box[2] * ring.box[3] * 0.004).length >= 4, // prettier-ignore
  );
  const [ring] = [...rings].sort((one, other) => one.box[2] * one.box[3] - other.box[2] * other.box[3]);
  /* what runs into the edge of a box somebody drew is of what is around it */
  const whole = within[2] >= gray.wide && within[3] >= gray.high;
  const cut = ({ box }: Found): boolean =>
    !whole && (box[0] <= 1 || box[1] <= 1 || box[0] + box[2] >= ink.wide - 1 || box[1] + box[3] >= ink.high - 1);
  /* a stroke along the edge of a ring that is drawn with more than one line is of the ring */
  const alongRing = ({ box: [x, y, w, h] }: Found): boolean => {
    const [rx, ry, rw, rh] = ring?.box ?? [0, 0, 0, 0];
    const [thick, near] = [Math.min(rw, rh) * 0.06, Math.min(rw, rh) * 0.12];
    const side = w < thick && (x < rx + near || x + w > rx + rw - near);
    return side || (h < thick && (y < ry + near || y + h > ry + rh - near));
  };
  const own = found.filter(one => !rings.includes(one) && !cut(one) && (!ring || (inside(one.box, ring.box) && !alongRing(one)))); // prettier-ignore
  /* whether a piece has another one all around it, as the eye of a lion has the lion */
  const held = (one: Found, by: Found): boolean => {
    if (!inside(one.box, by.box)) {
      return false;
    }
    if (one.box[2] * one.box[3] < by.box[2] * by.box[3] * 0.012) {
      return true;
    }
    const [x, y] = [Math.floor(one.box[0] + one.box[2] / 2), Math.floor(one.box[1] + one.box[3] / 2)];
    return [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].every(([dx = 0, dy = 0]) => {
      for (let [i, j] = [x, y]; i >= 0 && j >= 0 && i < ink.wide && j < ink.high; [i, j] = [i + dx, j + dy]) {
        if (of[j * ink.wide + i] === by.at) {
          return true;
        }
      }
      return false;
    });
  };
  const alone = own.filter(one => !own.some(by => by !== one && held(one, by)));
  const back = ([x, y, w, h]: Box): Box => [x + Math.floor(within[0]), y + Math.floor(within[1]), w, h];
  const smallest = Math.min(ink.wide, ink.high) * 0.08;
  return {
    rings: rings.map(one => back(one.box)),
    signs: alone.filter(({ box }) => Math.max(box[2], box[3]) >= smallest).map(one => back(one.box)),
  };
}
/** Boxes in the order they are read: line by line or column by column, and what stands over something else before it. */
export function inOrder<T extends { at: Box }>(marks: readonly T[], runs: 'left' | 'right', down: boolean): T[] {
  const start = ({ at }: T): number => (down ? at[1] : at[0]);
  const end = ({ at }: T): number => (down ? at[1] + at[3] : at[0] + at[2]);
  const groups: { from: number; to: number; own: T[] }[] = [];
  for (const mark of [...marks].sort((one, other) => start(one) + end(one) - start(other) - end(other))) {
    const last = groups[groups.length - 1];
    const over = last ? Math.min(last.to, end(mark)) - Math.max(last.from, start(mark)) : 0;
    if (last && over > Math.min(end(mark) - start(mark), last.to - last.from) * 0.5) {
      last.own.push(mark);
      last.from = Math.min(last.from, start(mark));
      last.to = Math.max(last.to, end(mark));
    } else {
      groups.push({ from: start(mark), to: end(mark), own: [mark] });
    }
  }
  const middle = ({ at }: T): number => at[0] + at[2] / 2;
  const side = (one: T, other: T): number => (runs === 'left' ? middle(other) - middle(one) : middle(one) - middle(other)); // prettier-ignore
  if (down) {
    return groups.flatMap(group => group.own.sort(side));
  }
  const lines = runs === 'left' ? groups.reverse() : groups;
  return lines.flatMap(group => group.own.sort((one, other) => one.at[1] - other.at[1] || side(one, other)));
}
