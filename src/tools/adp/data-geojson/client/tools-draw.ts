/* Drawing GeoJSON on a map, the same in GeoJSON data and on a map view: the ways of the Toolbox (Select, Point, Line,
   Area and Delete), what a drawing that is finished adds, and how a feature that is selected is moved, or reshaped by
   its places. A place is moved on the plane of the map, in pixels at the zoom it shows, so that it goes as far as the
   pointer went whatever the latitude. Nothing here draws. */
import type { ToolboxGroup } from '../../../../client/common/tool/kit';
import { SELECT } from '../../../../client/common/tool/kit';
import type { GeoDocument, GeoFeature, Geometry, Position } from '../tools-document';
import { toPlace, toPlane } from './tools-geo';

/* the ways to draw: a point is one click, a line and an area a click for every place, and Delete takes away what is
   clicked */
export const POINT = 'point';
export const LINE = 'line';
export const AREA = 'area';
export const ERASE = 'erase';
export type DrawWay = typeof POINT | typeof LINE | typeof AREA;
export const isDrawing = (way: string | undefined): way is DrawWay => way === POINT || way === LINE || way === AREA;

/* the ways as the Toolbox shows them, each with its key and how it is worked with */
export const DRAW_WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Draw',
    entries: [
      {
        id: SELECT,
        label: 'Select',
        icon: 'cursor',
        colour: 'muted',
        key: 'V',
        hint: 'Click a feature to select it, Shift-click to add to the selection, drag a feature to move it, drag a corner of a selected line or area to move that place, drag the dot between two corners to add a place, and double-click a corner to take it away; drag the map to move around',
      },
      {
        id: POINT,
        label: 'Point',
        icon: 'pin',
        colour: 'teal',
        key: 'P',
        hint: 'Click the map to put a point there',
      },
      {
        id: LINE,
        label: 'Line',
        icon: 'flow',
        colour: 'teal',
        key: 'L',
        hint: 'Click the map for every place of the line; double-click, press Enter or click its last place again to finish it, Backspace takes the last place back and Escape stops',
      },
      {
        id: AREA,
        label: 'Area',
        icon: 'shapes',
        colour: 'teal',
        key: 'A',
        hint: 'Click the map for every corner of the area; click its first corner, double-click or press Enter to close it, Backspace takes the last corner back and Escape stops',
      },
      {
        id: ERASE,
        label: 'Delete',
        icon: 'trash',
        colour: 'red',
        key: 'E',
        hint: 'Click a feature to take it away',
      },
    ],
  },
];

/* how many places a line and an area need at the least before they are finished */
export const LEAST = { [LINE]: 2, [AREA]: 3 } as const;
/* the places of a drawing without one that is the same as the one before it, as a double click leaves */
export function withoutRepeats(places: readonly Position[]): Position[] {
  const kept: Position[] = [];
  for (const place of places) {
    const last = kept.at(-1);
    if (!last || last[0] !== place[0] || last[1] !== place[1]) kept.push([place[0], place[1]]);
  }
  return kept;
}
/* The geometry a drawing that is finished is, or none where it has too few places. An area's ring ends where it
   starts, as GeoJSON has it. */
export function drawn(way: DrawWay, places: readonly Position[]): Geometry | null {
  const kept = withoutRepeats(places);
  if (way === POINT) return kept.length ? { type: 'Point', coordinates: kept[0] } : null;
  if (kept.length < LEAST[way]) return null;
  if (way === LINE) return { type: 'LineString', coordinates: kept };
  return { type: 'Polygon', coordinates: [[...kept, [kept[0][0], kept[0][1]]]] };
}

/* what a feature that is drawn is called at first */
const CALLED: Record<Geometry['type'], string> = { Point: 'New point', LineString: 'New line', Polygon: 'New area' };
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
/* Adds a feature that was drawn to a collection, with an id no other feature has, and answers that id. While the data
   is shared with others (spec 102) the id ends in a few letters at random, so that two who draw at once do not both
   make the same id. */
export function addDrawn(doc: GeoDocument, geometry: Geometry, shared = false): string {
  const ids = new Set(doc.features.map(feature => feature.id));
  const tail = shared
    ? '-' + [...crypto.getRandomValues(new Uint8Array(5))].map(byte => DIGITS[byte % DIGITS.length]).join('')
    : '';
  let number = doc.features.length + 1;
  while (ids.has(`f${number}${tail}`)) number++;
  const feature: GeoFeature = {
    type: 'Feature',
    id: `f${number}${tail}`,
    geometry,
    properties: { name: CALLED[geometry.type] },
  };
  doc.features.push(feature);
  return feature.id;
}
/* puts the geometry of a feature of a collection in place of what it had; a feature that is gone is left so */
export function reshape(doc: GeoDocument, id: string, geometry: Geometry): void {
  const feature = doc.features.find(one => one.id === id);
  if (feature) feature.geometry = structuredClone(geometry);
}
/* takes features of a collection away, by their ids */
export function erase(doc: GeoDocument, ids: readonly string[]): void {
  doc.features = doc.features.filter(feature => !ids.includes(feature.id));
}

/* a place moved on the plane of the map at a zoom, by so many pixels across and down */
export function movedPlace(place: Readonly<Position>, dx: number, dy: number, zoom: number): Position {
  const on = toPlane(place, zoom);
  const [longitude, latitude] = toPlace(on.x + dx, on.y + dy, zoom);
  return [round(longitude), round(latitude)];
}
/* a place to seven decimals, which is about a centimetre, so that what is kept stays short */
export const round = (degrees: number): number => Math.round(degrees * 1e7) / 1e7;
export const rounded = (place: Readonly<Position>): Position => [round(place[0]), round(place[1])];

/* a geometry moved as a whole */
export function moved(geometry: Readonly<Geometry>, dx: number, dy: number, zoom: number): Geometry {
  const by = (place: Readonly<Position>): Position => movedPlace(place, dx, dy, zoom);
  switch (geometry.type) {
    case 'Point':
      return { type: 'Point', coordinates: by(geometry.coordinates) };
    case 'LineString':
      return { type: 'LineString', coordinates: geometry.coordinates.map(by) };
    case 'Polygon':
      return { type: 'Polygon', coordinates: geometry.coordinates.map(ring => ring.map(by)) };
  }
}

/* A corner of a line or an area that can be dragged: which ring it is of (0 for a line), and which place of it. The
   last place of a ring is its first again, and is not a corner of its own. */
export interface Corner {
  ring: number;
  at: number;
}
/* the rings of a line or an area as lists of corners: a line is one, an area's without the place that closes it */
export function ringsOf(geometry: Readonly<Geometry>): Position[][] {
  if (geometry.type === 'Point') return [];
  if (geometry.type === 'LineString') return [geometry.coordinates.map(place => [place[0], place[1]])];
  return geometry.coordinates.map(ring => ring.slice(0, -1).map(place => [place[0], place[1]] as Position));
}
/* a line or an area made of its rings of corners again */
function ofRings(geometry: Readonly<Geometry>, rings: Position[][]): Geometry {
  if (geometry.type === 'LineString') return { type: 'LineString', coordinates: rings[0] };
  if (geometry.type === 'Polygon')
    return { type: 'Polygon', coordinates: rings.map(ring => [...ring, [ring[0][0], ring[0][1]]]) };
  return structuredClone(geometry) as Geometry;
}
/* the geometry with one corner somewhere else */
export function withCorner(geometry: Readonly<Geometry>, corner: Corner, to: Readonly<Position>): Geometry {
  const rings = ringsOf(geometry);
  if (!rings[corner.ring]?.[corner.at]) return structuredClone(geometry) as Geometry;
  rings[corner.ring][corner.at] = rounded(to);
  return ofRings(geometry, rings);
}
/* the geometry with a corner put in after another, which is what dragging the dot between two corners does */
export function withNewCorner(geometry: Readonly<Geometry>, after: Corner, at: Readonly<Position>): Geometry {
  const rings = ringsOf(geometry);
  if (!rings[after.ring]?.[after.at]) return structuredClone(geometry) as Geometry;
  rings[after.ring].splice(after.at + 1, 0, rounded(at));
  return ofRings(geometry, rings);
}
/* the geometry without a corner, where it keeps as many as it needs: two for a line, three for an area */
export function withoutCorner(geometry: Readonly<Geometry>, corner: Corner): Geometry | null {
  const rings = ringsOf(geometry);
  const ring = rings[corner.ring];
  const least = geometry.type === 'LineString' ? LEAST[LINE] : LEAST[AREA];
  if (!ring?.[corner.at] || ring.length <= least) return null;
  ring.splice(corner.at, 1);
  return ofRings(geometry, rings);
}
/* the dots between two corners of a ring: after which corner each is, and where; a line has none after its end */
export function betweenOf(geometry: Readonly<Geometry>): { after: Corner; at: Position }[] {
  const dots: { after: Corner; at: Position }[] = [];
  ringsOf(geometry).forEach((ring, index) => {
    const closed = geometry.type === 'Polygon';
    const count = closed ? ring.length : ring.length - 1;
    for (let at = 0; at < count; at++) {
      const [a, b] = [ring[at], ring[(at + 1) % ring.length]];
      dots.push({ after: { ring: index, at }, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] });
    }
  });
  return dots;
}

/* what a collection holds once a drawing that is finished has been added, or was not one: for a tool that keeps it */
export const emptyCollection = (): GeoDocument => ({ type: 'FeatureCollection', features: [] });
