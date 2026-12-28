/* The elements of an NVG file as the features of a map (etalii.adp spec 117, FR-006, research R8): a point as a point,
   a line as a line, an area as an area, and the shapes NVG gives by a centre and measures (circle, ellipse, rect, arc,
   arc band) and by a line and a width (corridor, orbit, arrow) made into lines and areas on the sphere, in metres and in
   degrees clockwise from north. Text is a point that carries its text as its name; a group is its parts. Each feature
   carries the key of its element as its id, and what a layer of a map view may filter on as its properties. */
import type { GeoFeature, GeoValue, Position } from '../../../../../libraries/library-geo/0.0.1/public';
import type { NvgElement } from '../../format/read';
import { present, nonEmpty } from '../../../../../../core/platform/present';

/* the mean radius of the earth, in metres */
const EARTH = 6_371_008.8;
/* how many corners a whole round shape is drawn with */
const ROUND = 72;
const radians = (degrees: number): number => (degrees * Math.PI) / 180;
const degrees = (radians: number): number => (radians * 180) / Math.PI;

/** The place at a distance in metres from a place, in a direction in degrees clockwise from north. */
export function destination([longitude, latitude]: Readonly<Position>, metres: number, bearing: number): Position {
  const angle = metres / EARTH;
  const from = radians(latitude);
  const to = Math.asin(
    Math.sin(from) * Math.cos(angle) + Math.cos(from) * Math.sin(angle) * Math.cos(radians(bearing)),
  );
  const east =
    radians(longitude) +
    Math.atan2(
      Math.sin(radians(bearing)) * Math.sin(angle) * Math.cos(from),
      Math.cos(angle) - Math.sin(from) * Math.sin(to),
    );
  return [round(((degrees(east) + 540) % 360) - 180), round(degrees(to))];
}
/** The direction from one place to another, in degrees clockwise from north. */
export function bearingOf([x1, y1]: Readonly<Position>, [x2, y2]: Readonly<Position>): number {
  const a = radians(y1);
  const b = radians(y2);
  const d = radians(x2 - x1);
  return (
    (degrees(
      Math.atan2(Math.sin(d) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(d)),
    ) +
      360) %
    360
  );
}
const round = (value: number): number => Math.round(value * 1e7) / 1e7;

/* the places of an ellipse around a centre, rx along east and ry along north before it is turned, from one angle to
   another in degrees clockwise from north */
function ellipse(centre: Readonly<Position>, rx: number, ry: number, rotation = 0, from = 0, to = 360): Position[] {
  const sweep = (to - from + 360) % 360 || 360;
  const steps = Math.max(2, Math.ceil((ROUND * sweep) / 360));
  const places: Position[] = [];
  for (let step = 0; step <= steps; step++) {
    const angle = radians(from + (sweep * step) / steps);
    /* the point of the ellipse at that angle, east and north of the centre in metres, then turned */
    const east = rx * Math.sin(angle);
    const north = ry * Math.cos(angle);
    places.push(destination(centre, Math.hypot(east, north), degrees(Math.atan2(east, north)) + rotation));
  }
  return places;
}
const closed = (ring: Position[]): Position[] => {
  const first = ring[0];
  const last = ring.at(-1);
  return first && last && (first[0] !== last[0] || first[1] !== last[1]) ? [...ring, first] : ring;
};
/* the outline of a line widened to a width, as a corridor: each side half the width from the line */
function widened(line: readonly Position[], width: number): Position[] {
  if (line.length < 2) {
    return [];
  }
  const half = width / 2;
  const side = (turn: number): Position[] =>
    line.map((place, at) => {
      const ahead = present(line[Math.min(at + 1, line.length - 1)], 'line[Math.min(at + 1, line.length - 1)]');
      const behind = present(line[Math.max(at - 1, 0)], 'line[Math.max(at - 1, 0)]');
      return destination(place, half, bearingOf(behind, ahead) + turn);
    });
  return closed([...side(-90), ...side(90).reverse()]);
}

/* what a layer of a map view may filter on, of an element */
function propertiesOf(element: NvgElement): Record<string, GeoValue> {
  const properties: Record<string, GeoValue> = { type: element.type };
  if (element.uri) {
    properties.uri = element.uri;
  }
  const name = nonEmpty(element.label) ?? element.content;
  if (name) {
    properties.name = name;
  }
  if (element.label) {
    properties.label = element.label;
  }
  if (element.symbol) {
    properties.symbol = `${element.symbol.scheme}:${element.symbol.code}`;
  }
  for (const [modifier, value] of Object.entries(element.modifiers)) {
    properties[modifier] = value;
  }
  if (element.style) {
    properties.style = element.style;
  }
  return properties;
}

/* the geometry of one element, where it has one that can be drawn */
function geometryOf(element: NvgElement): GeoFeature['geometry'] | undefined {
  const { places, measures } = element;
  const centre = places[0];
  const rotation = measures.rotation ?? 0;
  switch (element.type) {
    case 'point':
    case 'text':
    case 'content-item':
      return centre ? { type: 'Point', coordinates: [...centre] } : undefined;
    case 'multipoint':
      return undefined;
    case 'polyline':
      return places.length >= 2 ? { type: 'LineString', coordinates: places.map(place => [...place]) } : undefined;
    case 'polygon':
      return places.length >= 3
        ? { type: 'Polygon', coordinates: [closed(places.map(place => [...place] as Position))] }
        : undefined;
    case 'circle':
      return centre && measures.r
        ? { type: 'Polygon', coordinates: [closed(ellipse(centre, measures.r, measures.r))] }
        : undefined;
    case 'ellipse':
      return centre && measures.rx && measures.ry
        ? { type: 'Polygon', coordinates: [closed(ellipse(centre, measures.rx, measures.ry, rotation))] }
        : undefined;
    case 'rect': {
      if (!centre || !measures.rx || !measures.ry) {
        return undefined;
      }
      const corner = (east: number, north: number): Position =>
        destination(centre, Math.hypot(east, north), degrees(Math.atan2(east, north)) + rotation);
      const { rx, ry } = measures;
      return {
        type: 'Polygon',
        coordinates: [closed([corner(-rx, ry), corner(rx, ry), corner(rx, -ry), corner(-rx, -ry)])],
      };
    }
    case 'arc':
      return centre && measures.rx && measures.ry
        ? {
            type: 'LineString',
            coordinates: ellipse(
              centre,
              measures.rx,
              measures.ry,
              rotation,
              measures.startangle ?? 0,
              measures.endangle ?? 360,
            ),
          }
        : undefined;
    case 'arcband': {
      if (!centre || measures.maxr === undefined) {
        return undefined;
      }
      const from = measures.startangle ?? 0;
      const to = measures.endangle ?? 360;
      const outer = ellipse(centre, measures.maxr, measures.maxr, 0, from, to);
      const inner = measures.minr
        ? ellipse(centre, measures.minr, measures.minr, 0, from, to).reverse()
        : [[...centre] as Position];
      return { type: 'Polygon', coordinates: [closed([...outer, ...inner])] };
    }
    case 'corridor':
    case 'orbit':
    case 'arrow': {
      const outline = measures.width ? widened(places as readonly Position[], measures.width) : [];
      return outline.length >= 4 ? { type: 'Polygon', coordinates: [outline] } : undefined;
    }
    default:
      return undefined;
  }
}

/** The features of the elements of an NVG file: a group's parts after one another, a multipoint as one point a place. */
export function featuresOf(elements: readonly NvgElement[]): GeoFeature[] {
  return elements.flatMap((element): GeoFeature[] => {
    if (element.children) {
      return featuresOf(element.children);
    }
    if (element.type === 'multipoint') {
      return element.places.map((place, at) => ({
        type: 'Feature',
        id: `${element.key}#${at + 1}`,
        geometry: { type: 'Point', coordinates: [...place] },
        properties: propertiesOf(element),
      }));
    }
    const geometry = geometryOf(element);
    return geometry ? [{ type: 'Feature', id: element.key, geometry, properties: propertiesOf(element) }] : [];
  });
}
