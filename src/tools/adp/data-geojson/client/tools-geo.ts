/* What the tools of a map share in how they read the earth: where a place is on the flat plane the tiles of a map are
   cut from, which tiles a map needs, the box around features and the zoom at which it fits, how far two places are
   apart, and whether a place is inside an area. A place is its longitude and latitude, as GeoJSON has it. */
import type { DeepReadonly } from '../../../../client/common/tool/kit';
import type { GeoFeature, Geometry, Position } from '../tools-document';

type Place = Readonly<Position>;
type Feature = DeepReadonly<GeoFeature>;

/* how large a tile is, the zooms a map goes through, from most of the earth to a street, the deepest level there are
   tiles of, and how fine the zoom is at which a map shows everything */
export const TILE = 256;
export const ZOOM = { least: 3, most: 18, tiles: 19, fine: 0.25 } as const;
const LIMIT = 85.0511;

/* Where a place is on the plane of the whole earth at a zoom, in pixels from its top left: the Web Mercator
   projection, which the tiles of OpenStreetMap are drawn in. */
export const toPlane = ([longitude, latitude]: Place, zoom: number): { x: number; y: number } => {
  const size = TILE * 2 ** zoom;
  const sine = Math.sin((Math.max(-LIMIT, Math.min(LIMIT, latitude)) * Math.PI) / 180);
  return {
    x: ((longitude + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * size,
  };
};
/* the place that is at a point of that plane */
export const toPlace = (x: number, y: number, zoom: number): Position => {
  const size = TILE * 2 ** zoom;
  const turned = Math.PI - (2 * Math.PI * y) / size;
  return [(x / size) * 360 - 180, (180 / Math.PI) * Math.atan(Math.sinh(turned))];
};

/* A tile a map shows: which one it is, where its top left is in the room of the map, and how large it is drawn. */
export interface Tile {
  /* what tells it from every other tile of the room, also from the same tile further round the earth */
  key: string;
  level: number;
  x: number;
  y: number;
  left: number;
  top: number;
  size: number;
}
/* The tiles that cover a room so wide and high with a place in its middle, and so much around it, so that a map that
   is dragged a little has something to show. A zoom between two levels of tiles shows the tiles of the nearest level,
   drawn larger or smaller; a tile is drawn a pixel over its neighbours, so that no gap shows between them. Across the
   earth goes round; over the poles there is nothing. level is the level of tiles to draw, where it is not the nearest:
   the level a map showed before it was zoomed, which stays under the new one until that is there. */
export const levelOf = (zoom: number): number => Math.max(0, Math.min(ZOOM.tiles, Math.round(zoom)));
export function tilesFor(
  at: Place,
  zoom: number,
  width: number,
  height: number,
  around = TILE,
  level = levelOf(zoom),
): Tile[] {
  const size = TILE * 2 ** (zoom - level);
  const middle = toPlane(at, zoom);
  const left = middle.x - width / 2;
  const top = middle.y - height / 2;
  const count = 2 ** level;
  const tiles: Tile[] = [];
  for (let y = Math.floor((top - around) / size); y * size < top + height + around; y++)
    for (let x = Math.floor((left - around) / size); x * size < left + width + around; x++)
      if (y >= 0 && y < count)
        tiles.push({
          key: `${level}/${x}/${y}`,
          level,
          x: ((x % count) + count) % count,
          y,
          left: Math.floor(x * size - left),
          top: Math.floor(y * size - top),
          size: Math.ceil(size) + 1,
        });
  return tiles;
}

/* every place a geometry goes through */
export const placesOf = (geometry: DeepReadonly<Geometry>): readonly Place[] =>
  geometry.type === 'Point'
    ? [geometry.coordinates]
    : geometry.type === 'LineString'
      ? geometry.coordinates
      : geometry.coordinates.flat();

/* the box around places: its west, south, east and north */
export interface Box {
  west: number;
  south: number;
  east: number;
  north: number;
}
export function boxOf(features: readonly Feature[]): Box | null {
  const places = features.flatMap(feature => placesOf(feature.geometry));
  if (!places.length) return null;
  const longitudes = places.map(place => place[0]);
  const latitudes = places.map(place => place[1]);
  return {
    west: Math.min(...longitudes),
    south: Math.min(...latitudes),
    east: Math.max(...longitudes),
    north: Math.max(...latitudes),
  };
}
/* where a line or an area is named on a map: a line at the place in its middle, an area at the middle of its north
   side, where its name is out of the way of what is in it */
export const namedAt = (feature: Feature): Position => {
  const { geometry } = feature;
  if (geometry.type === 'LineString') {
    const [longitude, latitude] = geometry.coordinates[Math.floor(geometry.coordinates.length / 2)] ?? [0, 0];
    return [longitude, latitude];
  }
  const box = boxOf([feature]);
  return box ? [(box.west + box.east) / 2, box.north] : [0, 0];
};
/* Where a map shows all of a box in a room so wide and high: its middle, and the closest zoom at which the box fits
   with some room around it. One place alone is shown as close as a neighbourhood. */
export function fit(box: Box, width: number, height: number, around = 56): { at: Position; zoom: number } {
  let zoom: number = box.west === box.east && box.south === box.north ? 15 : ZOOM.most;
  for (; zoom > ZOOM.least; zoom -= ZOOM.fine) {
    const from = toPlane([box.west, box.north], zoom);
    const to = toPlane([box.east, box.south], zoom);
    if (to.x - from.x <= width - 2 * around && to.y - from.y <= height - 2 * around) break;
  }
  /* the middle of what shows is the middle of the box as it is drawn, which is not the middle of its latitudes */
  const from = toPlane([box.west, box.north], zoom);
  const to = toPlane([box.east, box.south], zoom);
  return { at: toPlace((from.x + to.x) / 2, (from.y + to.y) / 2, zoom), zoom };
}

/* how far two places are from each other over the earth, in kilometres */
export function kmBetween(a: Place, b: Place): number {
  const radians = (degrees: number): number => (degrees * Math.PI) / 180;
  const sineLatitude = Math.sin(radians(b[1] - a[1]) / 2);
  const sineLongitude = Math.sin(radians(b[0] - a[0]) / 2);
  const half =
    sineLatitude * sineLatitude + Math.cos(radians(a[1])) * Math.cos(radians(b[1])) * sineLongitude * sineLongitude;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(half)));
}
/* whether a place is inside an area: inside its outline, and in none of its holes */
export function inside(place: Place, rings: readonly (readonly Place[])[]): boolean {
  const within = (ring: readonly Place[]): boolean => {
    let isIn = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[j];
      if (y1 > place[1] !== y2 > place[1] && place[0] < ((x2 - x1) * (place[1] - y1)) / (y2 - y1) + x1) isIn = !isIn;
    }
    return isIn;
  };
  return rings.length > 0 && within(rings[0]) && !rings.slice(1).some(within);
}
/* whether something of a feature is inside an area */
export function isWithin(feature: Feature, area: Feature): boolean {
  const { geometry } = area;
  return geometry.type === 'Polygon' && placesOf(feature.geometry).some(place => inside(place, geometry.coordinates));
}
/* how far a feature is from another at its closest, in kilometres, going by the places both are drawn through; inside
   an area is no way at all */
export function kmFrom(feature: Feature, other: Feature): number {
  if (isWithin(feature, other)) return 0;
  let least = Infinity;
  for (const place of placesOf(feature.geometry))
    for (const there of placesOf(other.geometry)) least = Math.min(least, kmBetween(place, there));
  return least;
}

/* what a feature is called: its name, or else its id */
export const nameOf = (feature: Feature): string => String(feature.properties.name ?? feature.id);
/* the properties the features of a collection have, in the order they first come; name goes first */
export const propertiesOf = (features: readonly Feature[]): string[] => {
  const names = new Set<string>(['name']);
  for (const feature of features) for (const property of Object.keys(feature.properties)) names.add(property);
  return [...names];
};

/* what the kinds of geometry are called */
export const GEOMETRY = { Point: 'Point', LineString: 'Line', Polygon: 'Area' } as const;
