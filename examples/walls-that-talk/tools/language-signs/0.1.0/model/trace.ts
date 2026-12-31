/* The outline of a sign out of a picture, as a path that can be drawn at any size: so a sign no font has can be added
   to a set from the place somebody found it. */
import { type Ink, inkBox } from './look';

const HIGH = 72;
/* the ink of the sign alone, no more than so many dots high or wide */
function small(ink: Ink): Ink | undefined {
  const box = inkBox(ink);
  if (!box) {
    return undefined;
  }
  const [left, top, wide, high] = box;
  const scale = Math.min(1, HIGH / Math.max(wide, high));
  const [w, h] = [Math.max(1, Math.round(wide * scale)), Math.max(1, Math.round(high * scale))];
  const dots = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let [full, all] = [0, 0];
      for (let j = Math.floor(y / scale); j < Math.min(high, Math.ceil((y + 1) / scale)); j += 1) {
        for (let i = Math.floor(x / scale); i < Math.min(wide, Math.ceil((x + 1) / scale)); i += 1) {
          full += ink.dots[(top + j) * ink.wide + left + i] ? 1 : 0;
          all += 1;
        }
      }
      dots[y * w + x] = full * 2.4 >= all ? 1 : 0;
    }
  }
  return { wide: w, high: h, dots };
}
type Point = readonly [number, number];
/* the points of a line that matter: those that stand out from the straight line between two others */
function fewer(points: readonly Point[], off: number): Point[] {
  const [first, last] = [points[0], points[points.length - 1]];
  if (!first || !last || points.length < 3) {
    return [...points];
  }
  const [dx, dy] = [last[0] - first[0], last[1] - first[1]];
  const long = Math.hypot(dx, dy);
  let [far, at] = [0, 0];
  points.forEach((one, index) => {
    const away = long
      ? Math.abs(dy * (one[0] - first[0]) - dx * (one[1] - first[1])) / long
      : Math.hypot(one[0] - first[0], one[1] - first[1]);
    if (away > far) {
      [far, at] = [away, index];
    }
  });
  return far <= off ? [first, last] : [...fewer(points.slice(0, at + 1), off).slice(0, -1), ...fewer(points.slice(at), off)]; // prettier-ignore
}
/** The outline of some ink, 200 high at most, with how wide and high it is; nothing where there is no ink. */
export function traced(ink: Ink): { shape: string; size: [number, number] } | undefined {
  const own = small(ink);
  if (!own) {
    return undefined;
  }
  const { wide, high, dots } = own;
  const full = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < wide && y < high && dots[y * wide + x] === 1;
  /* every edge between ink and none, walked with the ink on the right hand */
  const edges = new Map<string, Point[]>();
  const edge = (from: Point, to: Point): void => {
    const key = from.join();
    edges.set(key, [...(edges.get(key) ?? []), to]);
  };
  for (let y = 0; y < high; y += 1) {
    for (let x = 0; x < wide; x += 1) {
      if (full(x, y)) {
        if (!full(x, y - 1)) edge([x, y], [x + 1, y]); // prettier-ignore
        if (!full(x + 1, y)) edge([x + 1, y], [x + 1, y + 1]); // prettier-ignore
        if (!full(x, y + 1)) edge([x + 1, y + 1], [x, y + 1]); // prettier-ignore
        if (!full(x - 1, y)) edge([x, y + 1], [x, y]); // prettier-ignore
      }
    }
  }
  const scale = 200 / Math.max(wide, high);
  const paths: string[] = [];
  for (const [start] of [...edges]) {
    const from = start.split(',').map(Number) as [number, number];
    const line: Point[] = [from];
    for (let at: Point = from; ; ) {
      const next = edges.get(at.join())?.pop();
      if (!next) {
        break;
      }
      line.push(next);
      at = next;
      if (at.join() === start) {
        break;
      }
    }
    if (line.length > 8) {
      const half = Math.floor(line.length / 2);
      const kept = [...fewer(line.slice(0, half + 1), 0.7).slice(0, -1), ...fewer(line.slice(half), 0.7).slice(0, -1)];
      const [first, ...rest] = kept.map(([x, y]) => `${Math.round(x * scale)} ${Math.round(y * scale)}`);
      paths.push(`M${first ?? ''}${rest.map(one => `L${one}`).join('')}Z`);
    }
  }
  return paths.length ? { shape: paths.join(''), size: [Math.round(wide * scale), Math.round(high * scale)] } : undefined;
}
