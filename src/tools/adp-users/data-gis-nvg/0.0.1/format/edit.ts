/* The changes a person makes to NATO Vector Graphics data on its map, in its table and in the Properties (etalii.adp
   spec 117, FR-028): each a text made of the text before by splices (write.ts), so that the rest of the file, its
   comments and what NVG does not know of, stays as it was. A place is a longitude and a latitude in degrees. Every
   element that is added gets a uri, which NVG needs of every element it draws. Nothing here draws or reads a disk. */
import { readNvg, type NvgDocument } from './read-nvg';
import type { NvgElement, NvgKind } from './read';
import { applied, attributeSet, elementOf, escaped, inserted, removed } from './write';
import { newShortGuid } from '../../../../../core/platform/ids';
import { present, nonEmpty } from '../../../../../core/platform/present';

export type Place = readonly [number, number];
/* what a person may set of an element in the Properties, as its attribute */
export const SETTABLE = ['label', 'symbol', 'modifiers', 'style', 'uri'] as const;
export type Settable = (typeof SETTABLE)[number];

/* a uri no element has yet: urn:plicea: and a ShortGuid, as every id (src/core/platform/ids.ts) */
export const newUri = (): string => `urn:plicea:${newShortGuid()}`;
/* a degree as NVG keeps it: seven places after the point at the most */
export const degree = (value: number): string => String(Math.round(value * 1e7) / 1e7);
const pointsOf = (places: readonly Place[]): string => places.map(([x, y]) => `${degree(x)},${degree(y)}`).join(' ');

/* what an element that is added says of itself beside its place */
export interface Said {
  readonly uri?: string;
  readonly label?: string | undefined;
  readonly symbol?: string | undefined;
  /* its modifiers as NVG writes them, name:value;name:value */
  readonly modifiers?: string;
}
function attributes(said: Said): string {
  const all: Array<[string, string | undefined]> = [
    ['uri', nonEmpty(said.uri) ?? newUri()],
    ['label', said.label],
    ['symbol', said.symbol],
    ['modifiers', said.modifiers],
  ];
  return all.flatMap(([name, value]) => (value ? [` ${name}="${escaped(value)}"`] : [])).join('');
}
export const pointXml = ([x, y]: Place, said: Said = {}): string =>
  `<point x="${degree(x)}" y="${degree(y)}"${attributes(said)}/>`;
export const shapeXml = (type: 'polyline' | 'polygon', places: readonly Place[], said: Said = {}): string =>
  `<${type} points="${pointsOf(places)}"${attributes(said)}/>`;
/* a length as NVG keeps it, in metres (an angle in degrees): one place after the point at the most */
export const metres = (value: number): string => String(Math.round(value * 10) / 10);
/* the shapes NVG gives by a centre and measures in metres, and by a line and a width */
export const circleXml = ([x, y]: Place, r: number, said: Said = {}): string =>
  `<circle cx="${degree(x)}" cy="${degree(y)}" r="${metres(r)}"${attributes(said)}/>`;
export const ellipseXml = ([x, y]: Place, rx: number, ry: number, said: Said = {}): string =>
  `<ellipse cx="${degree(x)}" cy="${degree(y)}" rx="${metres(rx)}" ry="${metres(ry)}" rotation="0"${attributes(said)}/>`;
export const rectXml = ([x, y]: Place, rx: number, ry: number, said: Said = {}): string =>
  `<rect cx="${degree(x)}" cy="${degree(y)}" rx="${metres(rx)}" ry="${metres(ry)}" rotation="0"${attributes(said)}/>`;
export const arcbandXml = (
  [x, y]: Place,
  [minr, maxr]: readonly [number, number],
  [from, to]: readonly [number, number],
  said: Said = {},
): string =>
  `<arcband cx="${degree(x)}" cy="${degree(y)}" minr="${metres(minr)}" maxr="${metres(maxr)}" startangle="${metres(from)}" endangle="${metres(to)}"${attributes(said)}/>`;
export const corridorXml = (places: readonly Place[], width: number, said: Said = {}): string =>
  `<corridor points="${pointsOf(places)}" width="${metres(width)}"${attributes(said)}/>`;

/* the document of a text, refused where the text is not well-formed */
export function readable(text: string): NvgDocument {
  const document = readNvg(text);
  if (document.fault) {
    throw new Error(
      `The file is not well-formed XML at line ${document.fault.line}, column ${document.fault.column} (${document.fault.message}): it is changed as text until it is.`,
    );
  }
  return document;
}
/* the uri an XML of one element says it has */
export const uriIn = (xml: string): string | undefined => /\suri="([^"]*)"/.exec(xml)?.[1];

/** The text with an element added at the end of a group, or of the root. */
export function withAdded(text: string, xml: string, into?: string): string {
  return applied(text, inserted(readable(text), xml, into));
}
/** The text without these elements; a key no element has is passed over. */
export function withRemoved(text: string, keys: readonly string[]): string {
  let now = text;
  for (const key of keys) {
    const document = readable(now);
    if (elementOf(document, key)) {
      now = applied(now, removed(document, key));
    }
  }
  return now;
}
/** The text with an attribute of an element set, or taken away where value is empty. */
export function withAttribute(text: string, key: string, name: string, value: string): string {
  const document = readable(text);
  if (!elementOf(document, key)) {
    return text;
  }
  return applied(text, attributeSet(document, key, name, value || undefined));
}

/* the types whose places are what the map draws of them: a point and a text by x and y, a line and an area and several
   points by their points */
const BY_X_Y: ReadonlySet<NvgKind> = new Set(['point', 'text']);
const BY_POINTS: ReadonlySet<NvgKind> = new Set(['polyline', 'polygon', 'multipoint']);
/* the shapes NVG gives by a centre (x and y, or cx and cy) */
const centreOf = (element: NvgElement): 'x' | 'cx' | undefined =>
  element.attributes.some(one => one.name === 'cx')
    ? 'cx'
    : element.attributes.some(one => one.name === 'x')
      ? 'x'
      : undefined;

/** The text with an element at these places: a point or a text at the first, a line, an area or several points
    through all of them (an area's last place, the same as its first, left out), and any other shape moved as far as
    its first place moved from where it was. */
export function withPlaces(text: string, key: string, places: readonly Place[]): string {
  const document = readable(text);
  const element = elementOf(document, key);
  const first = places[0];
  if (!element || !first) {
    return text;
  }
  if (BY_X_Y.has(element.type)) {
    const moved = withAttribute(text, key, 'x', degree(first[0]));
    return withAttribute(moved, key, 'y', degree(first[1]));
  }
  if (BY_POINTS.has(element.type)) {
    const last = present(places.at(-1), 'places.at(-1)');
    const open =
      element.type === 'polygon' && places.length > 3 && last[0] === first[0] && last[1] === first[1]
        ? places.slice(0, -1)
        : places;
    return withAttribute(text, key, 'points', pointsOf(open));
  }
  const was = element.places[0];
  return was ? withMoved(text, key, first[0] - was[0], first[1] - was[1]) : text;
}
/** The text with an element moved east and north by degrees: its centre, and the points of its line. */
export function withMoved(text: string, key: string, east: number, north: number): string {
  const element = elementOf(readable(text), key);
  if (!element || (!east && !north)) {
    return text;
  }
  let now = text;
  const centre = centreOf(element);
  const [x, y] = element.places[0] ?? [0, 0];
  if (centre) {
    now = withAttribute(now, key, centre, degree(x + east));
    now = withAttribute(now, key, centre === 'cx' ? 'cy' : 'y', degree(y + north));
  }
  if (element.attributes.some(one => one.name === 'points')) {
    now = withAttribute(now, key, 'points', pointsOf(element.places.map(([px, py]): Place => [px + east, py + north])));
  }
  return now;
}
/** The text with one place of several points (a multipoint) moved, the first being 1. */
export function withPlaceAt(text: string, key: string, at: number, place: Place): string {
  const element = elementOf(readable(text), key);
  if (element?.type !== 'multipoint' || at < 1 || at > element.places.length) {
    return text;
  }
  const places = element.places.map((one, index): Place => (index === at - 1 ? place : one));
  return withAttribute(text, key, 'points', pointsOf(places));
}
