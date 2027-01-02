/* Where everything of a socio-technical configuration is drawn: the bands of a wheel, one for each ring that shows, the
   middle of the wheel of every topic, and the bridge between two wheels, which bends round every other wheel. The
   wheels stand in a circle, in the order of the topics, unless a person put one elsewhere. Nothing here draws. */
import type { DeepReadonly, Point } from '../../../../../core/client/portal/tool/kit';
import type { ConfigDocument } from '../document';
import { segmentsOf } from '../format/parts';

type Config = DeepReadonly<ConfigDocument>;

/* how far the middle of a wheel reaches, how deep a ring is that is cut and one that is not, and the room between and
   around them */
const DISC = 80;
const WIDE = 150;
const THIN = 38;
const GAP = 6;
const HOLE = 34;
const PAD = 52;
/** The room the name of a topic takes above its wheel. */
export const HEAD = 58;
export const TAU = Math.PI * 2;

/** A ring of every wheel as it is drawn: from how far to how far from the middle, and the segments it is cut into. */
export interface Band {
  readonly ring: string;
  /* its place among the rings of the document */
  readonly at: number;
  readonly inner: number;
  readonly outer: number;
  /* the middle of the wheel: the first ring, where it is not cut */
  readonly disc: boolean;
  readonly segments: ReadonlyArray<{ readonly id: string; readonly name: string; readonly at: number }>;
}
export interface Laid {
  readonly bands: readonly Band[];
  /* how far a wheel reaches from its middle */
  readonly radius: number;
  /* the middle of the wheel of every topic, on the plane */
  readonly centers: readonly Point[];
  /* where the plane has the place 0, 0 of the document */
  readonly origin: Point;
  readonly width: number;
  readonly height: number;
}

/** The bands of a wheel: the rings that show, from the middle outward. */
export function bandsOf(doc: Config, hidden: ReadonlySet<string>): Band[] {
  let reach = 0;
  const bands: Band[] = [];
  doc.rings.forEach((ring, at) => {
    if (hidden.has(ring.id)) {
      return;
    }
    const segments = segmentsOf(doc, ring.id).map(one => ({
      id: one.id,
      name: one.name,
      at: doc.segments.findIndex(other => other.id === one.id),
    }));
    const disc = !bands.length && !segments.length;
    const inner = disc ? 0 : reach ? reach + GAP : HOLE;
    const outer = inner + (disc ? DISC : segments.length ? WIDE : THIN);
    reach = outer;
    bands.push({ ring: ring.id, at, inner, outer, disc, segments });
  });
  return bands;
}
/** Where the wheel of every topic stands in the document where no person put it: in a circle. */
export function circleOf(count: number, radius: number): Point[] {
  const far = count > 2 ? (2 * radius + 70) / (2 * Math.sin(Math.PI / count)) : radius + 45;
  const first = count % 2 ? -Math.PI / 2 : count === 6 ? 0 : count === 2 ? Math.PI : Math.PI / count;
  const [wide, high] = count === 6 ? [1.32, 0.94] : count > 2 ? [1.15, 1] : [1, 1];
  return Array.from({ length: count }, (_, at) => {
    const angle = first + (at * TAU) / Math.max(count, 1);
    return count < 2
      ? { x: 0, y: 0 }
      : { x: Math.round(far * wide * Math.cos(angle)), y: Math.round(far * high * Math.sin(angle)) };
  });
}
/** The middle of the wheel of every topic, in the document. */
export function middlesOf(doc: Config, radius: number): Point[] {
  const circle = circleOf(doc.topics.length, radius);
  return doc.topics.map((topic, at) =>
    topic.x !== undefined && topic.y !== undefined ? { x: topic.x, y: topic.y } : (circle[at] ?? { x: 0, y: 0 }),
  );
}
/** Where everything is drawn. The plane reaches as far to the left of the place 0, 0 of the document as to the right
    of it, and as far up as down, so that it grows to both sides alike where a wheel is dragged outward, and everything
    else stays where it is in its room. */
export function laidOut(doc: Config, hidden: ReadonlySet<string>): Laid {
  const bands = bandsOf(doc, hidden);
  const radius = Math.max(bands[bands.length - 1]?.outer ?? 60, 60);
  const middles = middlesOf(doc, radius);
  const origin = {
    x: Math.max(0, ...middles.map(point => Math.abs(point.x))) + radius + PAD,
    y: Math.max(0, ...middles.map(point => Math.abs(point.y))) + radius + HEAD + PAD / 2,
  };
  return {
    bands,
    radius,
    origin,
    centers: middles.map(point => ({ x: point.x + origin.x, y: point.y + origin.y })),
    width: origin.x * 2,
    height: origin.y * 2,
  };
}

/** A point of a wheel from its middle: how far, and how far round from the top. */
export const pointAt = (far: number, angle: number): Point => ({ x: far * Math.sin(angle), y: -far * Math.cos(angle) });
const fixed = (value: number): string => value.toFixed(1);
/** The outline of a part of a ring: between two distances from the middle and two angles. */
export function sectorOf(inner: number, outer: number, from: number, to: number): string {
  const [a, b, c, d] = [pointAt(outer, from), pointAt(outer, to), pointAt(inner, to), pointAt(inner, from)];
  const large = to - from > Math.PI ? 1 : 0;
  return `M${fixed(a.x)} ${fixed(a.y)}A${outer} ${outer} 0 ${large} 1 ${fixed(b.x)} ${fixed(b.y)}L${fixed(c.x)} ${fixed(c.y)}A${inner} ${inner} 0 ${large} 0 ${fixed(d.x)} ${fixed(d.y)}Z`;
}
/** An arc a text is written along, from its middle angle half an angle to either side; under the middle of the wheel
    it runs the other way, so that the text stays upright. */
export function arcOf(center: Point, far: number, middle: number, half: number): string {
  const low = Math.cos(middle) < -0.01;
  const reach = low ? far + 4 : far - 4;
  const [from, to] = [
    pointAt(reach, low ? middle + half : middle - half),
    pointAt(reach, low ? middle - half : middle + half),
  ];
  return `M${fixed(center.x + from.x)} ${fixed(center.y + from.y)}A${reach} ${reach} 0 ${half * 2 > Math.PI ? 1 : 0} ${low ? 0 : 1} ${fixed(center.x + to.x)} ${fixed(center.y + to.y)}`;
}

/** What lies under a point of the plane: the topic whose wheel it is in, and the segment or ring of that wheel. */
export function hitAt(laid: Laid, on: Point): { topic: number; place: string | undefined } | undefined {
  for (let topic = laid.centers.length - 1; topic >= 0; topic -= 1) {
    const center = laid.centers[topic];
    const far = center ? Math.hypot(on.x - center.x, on.y - center.y) : Infinity;
    if (!center || far > laid.radius + 3) {
      continue;
    }
    const band = laid.bands.find(one => far <= one.outer) ?? laid.bands[laid.bands.length - 1];
    const count = band?.segments.length ?? 0;
    const angle = (Math.atan2(on.x - center.x, center.y - on.y) + TAU) % TAU;
    const segment = band?.segments[Math.min(count - 1, Math.floor(angle / (TAU / Math.max(count, 1))))];
    return { topic, place: segment?.id ?? band?.ring };
  }
  return undefined;
}

/** The bridge between two wheels: its line, and the point along it its number stands at. */
export interface BridgeLine {
  readonly d: string;
  readonly at: Point;
}
/** The line of the bridge between two wheels, from rim to rim, and where its number stands. */
export function bridgeLine(laid: Laid, a: number, b: number): BridgeLine | undefined {
  const [from, to] = [laid.centers[a], laid.centers[b]];
  if (!from || !to) {
    return undefined;
  }
  const far = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const across = { x: -(to.y - from.y) / far, y: (to.x - from.x) / far };
  const others = laid.centers.filter((_, at) => at !== a && at !== b);
  const bend = (by: number): Point => ({
    x: (from.x + to.x) / 2 + across.x * by,
    y: (from.y + to.y) / 2 + across.y * by,
  });
  const along = (by: number, t: number): Point => {
    const [mid, u] = [bend(by), 1 - t];
    return {
      x: u * u * from.x + 2 * u * t * mid.x + t * t * to.x,
      y: u * u * from.y + 2 * u * t * mid.y + t * t * to.y,
    };
  };
  const clear = (by: number): boolean => {
    for (let step = 1; step < 24; step += 1) {
      const point = along(by, step / 24);
      if (others.some(other => Math.hypot(point.x - other.x, point.y - other.y) <= laid.radius + 16)) {
        return false;
      }
    }
    return true;
  };
  const by = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5].map(step => step * laid.radius * 0.7).find(clear);
  if (by === undefined) {
    return { d: `M${fixed(from.x)} ${fixed(from.y)}L${fixed(to.x)} ${fixed(to.y)}`, at: along(0, 0.5) };
  }
  const mid = bend(by);
  /* numbers of straight bridges between wheels far apart stand a little off the middle, so that crossing ones do not
     lie on each other */
  const t = by || far < 2 * laid.radius + 300 ? 0.5 : 0.5 + (((a + b) % 3) - 1) * 0.14;
  return {
    d: `M${fixed(from.x)} ${fixed(from.y)}Q${fixed(mid.x)} ${fixed(mid.y)} ${fixed(to.x)} ${fixed(to.y)}`,
    at: along(by, t),
  };
}
