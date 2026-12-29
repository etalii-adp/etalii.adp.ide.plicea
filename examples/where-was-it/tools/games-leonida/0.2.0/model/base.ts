/* The base map: what somebody else already mapped of the game, read from a GeoJSON file beside the map, as OpenGTAMap
   gives it. Its places are in the meters of the game, x to the east and y to the north; here they become places of the
   sketch, so that the finds, the heights and the routes of a person lie on it. Nothing of it is kept in the map itself:
   the file stays whose it is, and a newer one takes its place. */
import { nth } from '../../../../../core/platform/present';
import type { At } from '../document';

/** Where the sketch lies in the game: the place of its north-west corner, and how many meters a step of it is. */
export interface Frame {
  readonly west: number;
  readonly north: number;
  readonly unit: number;
}
/* a hundredth of a step is fine enough, and keeps what is handed on short */
const fine = (value: number): number => Math.round(value * 100) / 100;
export const toSketch = (frame: Frame, [x, y]: readonly [number, number]): At => [
  fine((x - frame.west) / frame.unit),
  fine((frame.north - y) / frame.unit),
];
export const toGame = (frame: Frame, [x, y]: readonly [number, number]): At => [
  Math.round(frame.west + x * frame.unit),
  Math.round(frame.north - y * frame.unit),
];

/** How large a road is: a highway, a main road, a street, or a lane or path. */
export type RoadSize = 0 | 1 | 2 | 3;
export interface Road {
  readonly size: RoadSize;
  readonly name?: string;
  /** Its points, x and y after each other. */
  readonly points: number[];
}
export interface Block {
  readonly points: number[];
  /** How many floors it has, where somebody counted them. */
  readonly floors?: number;
}
/* what stands tall by its name, and how tall it is taken to be */
const TOWERS = /lighthouse|tower|mast\b/iu;
const TOWER = 40;
export type NamedKind = 'town' | 'part' | 'island' | 'peak' | 'street' | 'spot';
export interface Named {
  readonly name: string;
  readonly kind: NamedKind;
  readonly at: At;
  /** How high it is, in meters, for a peak or a hill. */
  readonly meters?: number;
  /** How tall it stands, in meters, where its name says that it is a tower: a guess, for what is seen from where. */
  readonly tall?: number;
  /** The points of a street, some of them, for what is near it. */
  readonly along?: number[];
}
export interface Base {
  readonly roads: Road[];
  readonly rails: number[][];
  readonly blocks: Block[];
  readonly water: number[][];
  readonly sand: number[][];
  readonly marsh: number[][];
  /** The shores that are large enough to give the ground its shape, and the lakes in them. */
  readonly land: At[][];
  readonly lakes: At[][];
  /** The same shores and lakes as they are, point for point, for a picture that shows them from close by. */
  readonly coast: number[][];
  readonly ponds: number[][];
  /** The small islands, which are drawn and are as high as the water. */
  readonly isles: number[][];
  readonly named: Named[];
  /** Whose map it is, to say so wherever it shows. */
  readonly credit: string;
}
const apartOf = (a: readonly [number, number], b: readonly [number, number]): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1]);
export const emptyBase = (): Base => ({
  roads: [],
  rails: [],
  blocks: [],
  water: [],
  sand: [],
  marsh: [],
  land: [],
  lakes: [],
  coast: [],
  ponds: [],
  isles: [],
  named: [],
  credit: '',
});

type Pair = readonly [number, number];
interface Feature {
  properties?: Record<string, unknown>;
  geometry?: { type?: string; coordinates?: unknown };
}
const SIZES: Readonly<Record<string, RoadSize>> = {
  motorway: 0,
  motorway_link: 0,
  primary: 1,
  primary_link: 1,
  secondary: 1,
  tertiary: 1,
  residential: 2,
  unclassified: 2,
  service: 3,
  pedestrian: 3,
};
const PLACES: Readonly<Record<string, NamedKind>> = {
  city: 'town',
  town: 'town',
  suburb: 'part',
  neighbourhood: 'part',
  county: 'part',
  island: 'island',
};
/** How large a shore has to be, in square meters, to shape the ground; and a lake. */
const [LARGE, LAKE] = [150_000, 250_000];

const isPair = (value: unknown): value is Pair =>
  Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'number';
const pairsOf = (value: unknown): Pair[] => (Array.isArray(value) ? value.filter(isPair) : []);
/* the outer rings of an area, whether it is one or several */
function ringsOf(type: string, coordinates: unknown): Pair[][] {
  const list = Array.isArray(coordinates) ? coordinates : [];
  const outer =
    type === 'Polygon' ? [list[0]] : list.map(one => (Array.isArray(one) ? (one[0] as unknown) : undefined));
  return outer.map(pairsOf).filter(ring => ring.length > 2);
}
const textOf = (value: unknown): string | undefined => (typeof value === 'string' && value ? value : undefined);
function areaOf(ring: readonly Pair[]): number {
  let twice = 0;
  ring.forEach((point, at) => {
    const next = nth(ring, (at + 1) % ring.length);
    twice += point[0] * next[1] - next[0] * point[1];
  });
  return Math.abs(twice) / 2;
}
/* the pieces of a shore, each ending where the next begins, laid after each other until they are round */
function joinedShores(pieces: Pair[][]): Pair[][] {
  const key = (point: Pair): string => `${point[0]},${point[1]}`;
  const from = new Map<string, Pair[][]>();
  for (const piece of pieces) {
    for (const end of [nth(piece, 0), nth(piece, piece.length - 1)]) {
      from.set(key(end), [...(from.get(key(end)) ?? []), piece]);
    }
  }
  const used = new Set<Pair[]>();
  const rings: Pair[][] = [];
  for (const first of pieces) {
    if (used.has(first)) {
      continue;
    }
    used.add(first);
    const ring = [...first];
    for (;;) {
      const end = nth(ring, ring.length - 1);
      const next = (from.get(key(end)) ?? []).find(one => !used.has(one));
      if (!next) {
        break;
      }
      used.add(next);
      const onward = key(nth(next, 0)) === key(end) ? next : [...next].reverse();
      ring.push(...onward.slice(1));
    }
    if (ring.length > 3) {
      rings.push(ring);
    }
  }
  return rings;
}
/* fewer points of a ring: one for every so many meters along it, which is fine enough for the ground */
function coarse(ring: readonly Pair[], every: number): Pair[] {
  const out: Pair[] = [nth(ring, 0)];
  let went = 0;
  for (let at = 1; at < ring.length; at++) {
    const [a, b] = [nth(ring, at - 1), nth(ring, at)];
    went += Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (went >= every) {
      out.push(b);
      went = 0;
    }
  }
  return out;
}
const middleOf = (points: readonly Pair[]): Pair => nth(points, Math.floor(points.length / 2));

/** Reads a base map from what a GeoJSON file holds; what it does not know it leaves out. */
export function baseOf(read: unknown, frame: Frame): Base {
  const base = emptyBase();
  const file = (typeof read === 'object' && read !== null ? read : {}) as {
    features?: unknown;
    attribution?: unknown;
  };
  const features = (Array.isArray(file.features) ? file.features : []) as Feature[];
  const flat = (points: readonly Pair[]): number[] => points.flatMap(point => toSketch(frame, point));
  const shores: Pair[][] = [];
  const streets = new Map<string, Pair[][]>();
  for (const { properties = {}, geometry = {} } of features) {
    const type = geometry.type ?? '';
    const said = (name: string): string | undefined => textOf(properties[name]);
    const name = said('name');
    if (type === 'Point' && isPair(geometry.coordinates)) {
      const kind =
        PLACES[said('place') ?? ''] ?? (said('natural') === 'peak' || said('natural') === 'hill' ? 'peak' : 'spot');
      const meters = Number(said('ele') ?? properties.ele);
      if (name) {
        base.named.push({
          name,
          kind,
          at: toSketch(frame, geometry.coordinates),
          ...(Number.isFinite(meters) && kind === 'peak' ? { meters } : {}),
          ...(kind === 'spot' && TOWERS.test(name) ? { tall: TOWER } : {}),
        });
      }
    } else if (type === 'LineString') {
      const line = pairsOf(geometry.coordinates);
      const size = SIZES[said('highway') ?? ''];
      if (line.length < 2) {
        continue;
      }
      if (size !== undefined) {
        const called = name ?? said('ref');
        base.roads.push({ size, ...(called ? { name: called } : {}), points: flat(line) });
        if (called) {
          streets.set(called, [...(streets.get(called) ?? []), line]);
        }
      } else if (said('railway')) {
        base.rails.push(flat(line));
      } else if (said('natural') === 'coastline') {
        shores.push(line);
      }
    } else if (type === 'Polygon' || type === 'MultiPolygon') {
      const natural = said('natural');
      for (const ring of ringsOf(type, geometry.coordinates)) {
        if (said('building')) {
          const floors = Number(said('building:levels'));
          base.blocks.push({ points: flat(ring), ...(floors > 0 ? { floors } : {}) });
        } else if (natural === 'water') {
          if (areaOf(ring) > LAKE) {
            base.lakes.push(coarse(ring, 40).map(point => toSketch(frame, point)));
            base.ponds.push(flat(ring));
          } else {
            base.water.push(flat(ring));
          }
        } else if (natural === 'coastline') {
          shores.push([...ring, nth(ring, 0)]);
        } else if (natural === 'beach' || natural === 'sand') {
          base.sand.push(flat(ring));
        } else if (natural === 'wetland') {
          base.marsh.push(flat(ring));
        }
      }
    }
  }
  for (const ring of joinedShores(shores)) {
    if (areaOf(ring) > LARGE) {
      base.land.push(coarse(ring, 70).map(point => toSketch(frame, point)));
      base.coast.push(flat(ring));
    } else {
      base.isles.push(flat(ring));
    }
  }
  for (const [name, lines] of streets) {
    const longest = lines.reduce((best, line) => (line.length > best.length ? line : best));
    /* a point for every so many meters along it, so that what is near the street is near one of them */
    const long = lines.reduce(
      (sum, line) => sum + line.reduce((far, point, at) => far + (at ? apartOf(nth(line, at - 1), point) : 0), 0),
      0,
    );
    const every = Math.max(30, long / 400);
    const along: number[] = [];
    for (const line of lines) {
      line.forEach((point, at) => {
        const before = at ? nth(line, at - 1) : point;
        const steps = Math.max(1, Math.ceil(apartOf(before, point) / every));
        for (let step = at ? 1 : steps; step <= steps; step++) {
          const part = step / steps;
          along.push(
            ...toSketch(frame, [before[0] + (point[0] - before[0]) * part, before[1] + (point[1] - before[1]) * part]),
          );
        }
      });
    }
    base.named.push({ name, kind: 'street', at: toSketch(frame, middleOf(longest)), along });
  }
  return { ...base, credit: textOf(file.attribution) ?? '' };
}
