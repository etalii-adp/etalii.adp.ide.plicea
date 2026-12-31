/* How a sign looks, as a grid of 16 by 16 cells that each say how much ink they hold, from 0 to 15, and how wide the
   sign is for its height: small enough to keep in the file, and enough to hold two signs against each other. A drawn
   sign is laid out from its outline, and one in a picture from its pixels, so both are compared alike. */
export const CELLS = 16;
/** Ink on paper: 1 where there is ink, row by row. */
export interface Ink {
  readonly wide: number;
  readonly high: number;
  readonly dots: Uint8Array;
}
const DIGITS = '0123456789abcdef';

type Point = readonly [number, number];
const NUMBERS: Readonly<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, Q: 4, C: 6, Z: 0 };
const curved = (from: Point, by: readonly Point[], at: number): Point => {
  let points = [from, ...by];
  while (points.length > 1) {
    points = points.slice(1).map((point, index) => {
      const before = points[index] ?? point;
      return [before[0] + (point[0] - before[0]) * at, before[1] + (point[1] - before[1]) * at] as const;
    });
  }
  return points[0] ?? from;
};
/** The outlines of a path as rows of points; it knows the capitals M, L, H, V, Q, C and Z. */
export function outlines(path: string): Point[][] {
  const out: Point[][] = [];
  let [line, at]: [Point[], Point] = [[], [0, 0]];
  for (const [, letter = '', rest = ''] of path.matchAll(/([MLHVQCZ])([^A-Z]*)/g)) {
    const numbers = (rest.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    const takes = NUMBERS[letter] ?? 0;
    if (letter === 'Z' || takes === 0) {
      continue;
    }
    for (let index = 0; index + takes <= numbers.length; index += takes) {
      const own = numbers.slice(index, index + takes);
      const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = own;
      if (letter === 'M' && index === 0) {
        line = [[a, b]];
        at = [a, b];
        out.push(line);
      } else if (letter === 'Q' || letter === 'C') {
        const by: Point[] = letter === 'Q' ? [[a, b], [c, d]] : [[a, b], [c, d], [e, f]]; // prettier-ignore
        for (let step = 1; step <= 5; step += 1) {
          line.push(curved(at, by, step / 5));
        }
        at = by[by.length - 1] ?? at;
      } else {
        at = letter === 'H' ? [a, at[1]] : letter === 'V' ? [at[0], a] : [a, b];
        line.push(at);
      }
    }
  }
  return out;
}
/** A path as ink, high dots high; turned draws it as in a mirror, as a sign of a line that runs to the left. */
export function drawn(path: string, high = 96, turned = false): Ink {
  const lines = outlines(path);
  const all = lines.flat();
  if (all.length < 3) {
    return { wide: 1, high: 1, dots: new Uint8Array(1) };
  }
  const [left, top] = [Math.min(...all.map(one => one[0])), Math.min(...all.map(one => one[1]))];
  const [right, bottom] = [Math.max(...all.map(one => one[0])), Math.max(...all.map(one => one[1]))];
  const scale = high / Math.max(bottom - top, (right - left) / 4, 1e-6);
  const wide = Math.max(1, Math.round((right - left) * scale));
  const rows = Math.max(1, Math.round((bottom - top) * scale));
  const dots = new Uint8Array(wide * rows);
  for (let row = 0; row < rows; row += 1) {
    const y = top + (row + 0.5) / scale;
    const cuts: [x: number, winds: number][] = [];
    for (const line of lines) {
      line.forEach((one, index) => {
        const next = line[(index + 1) % line.length] ?? one;
        if (one[1] <= y !== next[1] <= y) {
          const x = one[0] + ((y - one[1]) / (next[1] - one[1])) * (next[0] - one[0]);
          cuts.push([(x - left) * scale, next[1] > one[1] ? 1 : -1]);
        }
      });
    }
    cuts.sort((one, other) => one[0] - other[0]);
    let winds = 0;
    cuts.forEach(([x, by], index) => {
      winds += by;
      const next = cuts[index + 1];
      if (winds !== 0 && next) {
        for (let column = Math.max(0, Math.round(x)); column < Math.min(wide, Math.round(next[0])); column += 1) {
          dots[row * wide + (turned ? wide - 1 - column : column)] = 1;
        }
      }
    });
  }
  return { wide, high: rows, dots };
}
/** The part of some ink that has ink in it, as [x, y, width, height], or nothing where it is empty. */
export function inkBox({ wide, high, dots }: Ink): [number, number, number, number] | undefined {
  let [left, top, right, bottom] = [wide, high, -1, -1];
  for (let y = 0; y < high; y += 1) {
    for (let x = 0; x < wide; x += 1) {
      if (dots[y * wide + x]) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  return right < 0 ? undefined : [left, top, right - left + 1, bottom - top + 1];
}
/** How some ink looks: how wide it is for its height, in hundredths, and its cells. */
export function lookOf(ink: Ink): string | undefined {
  const box = inkBox(ink);
  if (!box) {
    return undefined;
  }
  const [left, top, wide, high] = box;
  const cells: string[] = [];
  for (let row = 0; row < CELLS; row += 1) {
    for (let column = 0; column < CELLS; column += 1) {
      const [x0, x1] = [left + (column * wide) / CELLS, left + ((column + 1) * wide) / CELLS];
      const [y0, y1] = [top + (row * high) / CELLS, top + ((row + 1) * high) / CELLS];
      let [full, all] = [0, 0];
      for (let y = Math.floor(y0); y < Math.max(Math.floor(y0) + 1, Math.ceil(y1)); y += 1) {
        for (let x = Math.floor(x0); x < Math.max(Math.floor(x0) + 1, Math.ceil(x1)); x += 1) {
          full += ink.dots[y * ink.wide + x] ? 1 : 0;
          all += 1;
        }
      }
      cells.push(DIGITS[Math.round((full / Math.max(1, all)) * 15)] ?? '0');
    }
  }
  return `${Math.round((wide / high) * 100)}:${cells.join('')}`;
}

interface Seen {
  readonly shape: number;
  readonly cells: Float64Array;
}
const seen = new Map<string, Seen>();
/* a look with every cell spread over its neighbors, as two hands never draw a line at the very same place, and set
   around its middle, so that a thin drawing and a thick one are alike */
function spread(look: string): Seen {
  const kept = seen.get(look);
  if (kept) {
    return kept;
  }
  const [shape = '100', digits = ''] = look.split(':');
  const cells = new Float64Array(CELLS * CELLS);
  for (let row = 0; row < CELLS; row += 1) {
    for (let column = 0; column < CELLS; column += 1) {
      const value = Math.sqrt(Number.parseInt(digits[row * CELLS + column] ?? '0', 16) / 15);
      for (let down = -2; down <= 2; down += 1) {
        for (let across = -2; across <= 2; across += 1) {
          const [y, x] = [row + down, column + across];
          if (value && y >= 0 && x >= 0 && y < CELLS && x < CELLS) {
            const index = y * CELLS + x;
            cells[index] = (cells[index] ?? 0) + value * Math.exp(-(down * down + across * across) / 2);
          }
        }
      }
    }
  }
  const mean = cells.reduce((sum, one) => sum + one, 0) / cells.length;
  let long = 0;
  cells.forEach((one, index) => {
    cells[index] = one - mean;
    long += (one - mean) ** 2;
  });
  const length = Math.sqrt(long) || 1;
  cells.forEach((one, index) => {
    cells[index] = one / length;
  });
  const made = { shape: Math.max(1, Number(shape)) / 100, cells };
  if (seen.size > 4000) {
    seen.clear();
  }
  seen.set(look, made);
  return made;
}
/** How much two looks are alike, from 0 to 1. */
export function alike(one: string, other: string): number {
  const [a, b] = [spread(one), spread(other)];
  let sum = 0;
  a.cells.forEach((value, index) => {
    sum += value * (b.cells[index] ?? 0);
  });
  const apart = Math.abs(Math.log(a.shape / b.shape));
  return Math.max(0, sum) * Math.exp(-(apart * apart) * 1.6);
}
/** A look as in a mirror. */
export function turned(look: string): string {
  const [shape = '100', digits = ''] = look.split(':');
  const rows = Array.from({ length: CELLS }, (_, row) => [...digits.slice(row * CELLS, (row + 1) * CELLS)].reverse());
  return `${shape}:${rows.flat().join('')}`;
}
