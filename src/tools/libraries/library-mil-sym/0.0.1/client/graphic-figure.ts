/* The figure of a tactical graphic on a map, in its colours. */
import { OBSTACLE_GREEN, type SymbolPicture, courseOf, graphicColour, idOf, keysOf, loaded } from './draw';
import { drawnCode, schemeOf } from '../symbols';
import type { FigurePart, Position } from '../../../library-geo/0.0.1/public';
import { nonEmpty, nonZero } from '../../../../../core/platform/present';

/** The arrow of a course as mil-sym-ts draws that of a land unit (ModifierRenderer.createDOMArrowPoints and
    createDOMArrowHead): a staff from the middle of the bottom of the symbol's frame, as long as 0.7 of its height,
    then a line as long again in the direction of the course, which ends in a filled head. In the picture's own
    measures: the box of the frame, its middle across and the course in degrees. */
export function courseArrow(
  frame: { x: number; y: number; width: number; height: number },
  middle: number,
  degrees: number,
): { line: Array<[number, number]>; head: Array<[number, number]> } {
  const length = Math.round(frame.height * 0.7);
  const x = Math.round(middle);
  const foot = frame.y + frame.height;
  const bend = foot + length;
  const radians = ((degrees - 90) * Math.PI) / 180;
  const tip: [number, number] = [
    Math.round(x + length * Math.cos(radians)),
    Math.round(bend + length * Math.sin(radians)),
  ];
  const dx = tip[0] - x;
  const dy = tip[1] - bend;
  const long = Math.hypot(dx, dy) || 1;
  const scale = long * 0.1;
  const offset = scale * 1.5;
  const [ux, uy] = [dx / long, dy / long];
  const [nx, ny] = [-uy, ux];
  const one: [number, number] = [tip[0] - offset * ux + scale * nx, tip[1] - offset * uy + scale * ny];
  const two: [number, number] = [tip[0] - offset * ux - scale * nx, tip[1] - offset * uy - scale * ny];
  return {
    line: [
      [x, foot],
      [x, bend],
      [(one[0] + two[0]) / 2, (one[1] + two[1]) / 2],
    ],
    head: [tip, one, two],
  };
}

/* the picture of a symbol with the arrow of its course behind it: the picture grows to hold the arrow, which is drawn
   first, so the symbol lies over it */
export function behindArrow(picture: SymbolPicture, degrees: number, colour: string, stroke: number): SymbolPicture {
  const arrow = courseArrow(picture.body, picture.anchor.x, degrees);
  const all = [...arrow.line, ...arrow.head];
  const room = stroke;
  const left = Math.min(0, ...all.map(([x]) => x - room));
  const top = Math.min(0, ...all.map(([, y]) => y - room));
  const right = Math.max(picture.width, ...all.map(([x]) => x + room));
  const bottom = Math.max(picture.height, ...all.map(([, y]) => y + room));
  const [width, height] = [right - left, bottom - top];
  const path = (points: Array<[number, number]>): string =>
    points.map(([x, y], at) => `${at ? 'L' : 'M'}${x - left} ${y - top}`).join('');
  const inner = picture.svg.replace(
    /<svg\b[^>]*>/,
    `<svg x="${-left}" y="${-top}" width="${picture.width}" height="${picture.height}" viewBox="0 0 ${picture.width} ${picture.height}">`,
  );
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<g class="course"><path d="${path(arrow.line)}" stroke="${colour}" stroke-width="${stroke}" stroke-linecap="round" fill="none"/>` +
    `<path d="${path(arrow.head)}Z" stroke="none" fill="${colour}"/></g>${inner}</svg>`;
  return {
    svg,
    width,
    height,
    anchor: { x: picture.anchor.x - left, y: picture.anchor.y - top },
    body: { ...picture.body, x: picture.body.x - left, y: picture.body.y - top },
  };
}

/** The picture of an icon, as SVG of a size in pixels, with where its place is in it. */
export async function symbolPicture(
  scheme: string,
  code: string,
  modifiers: Readonly<Record<string, string>>,
  size: number,
): Promise<SymbolPicture | undefined> {
  if (!drawnCode(scheme, code)) {
    return undefined;
  }
  const lib = await loaded();
  const drawn = idOf(lib, scheme, code);
  if (!drawn) {
    return undefined;
  }
  const attributes = new Map([[lib.MilStdAttributes.PixelSize, String(size)]]);
  const colour = graphicColour(lib, drawn);
  if (colour) {
    attributes.set(lib.MilStdAttributes.LineColor, colour);
  }
  const made = lib.MilStdIconRenderer.getInstance().RenderSVG(drawn, keysOf(lib, modifiers), attributes);
  if (!made) {
    return undefined;
  }
  const bounds = made.getImageBounds();
  const symbol = made.getSymbolBounds();
  const picture: SymbolPicture = {
    svg: made.getSVG(),
    width: bounds.width,
    height: bounds.height,
    anchor: { x: made.getSymbolCenterX(), y: made.getSymbolCenterY() },
    body: { x: symbol.x - bounds.x, y: symbol.y - bounds.y, width: symbol.width, height: symbol.height },
  };
  /* the line as wide as mil-sym-ts draws the arrow of a land unit at this size, in the colour of its lines */
  const degrees = courseOf(lib, drawn, modifiers);
  return degrees === undefined ? picture : behindArrow(picture, degrees, colour ?? '#000000', size / 25);
}

/* the lines and areas of a geometry of the library's GeoJSON */
interface Their {
  type: string;
  coordinates: unknown;
}
type Shape = Extract<FigurePart, { kind: 'shape' }>['geometry'];
function shapesOf(geometry: Their): Shape[] {
  switch (geometry.type) {
    case 'LineString':
    case 'Polygon':
      return [geometry as Shape];
    case 'MultiLineString':
      return (geometry.coordinates as Position[][]).map(coordinates => ({ type: 'LineString', coordinates }));
    case 'MultiPolygon':
      return (geometry.coordinates as Position[][][]).map(coordinates => ({ type: 'Polygon', coordinates }));
    default:
      return [];
  }
}
const said = (value: unknown): string | undefined => (typeof value === 'string' && value ? value : undefined);
const counted = (value: unknown): number | undefined => {
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number.parseFloat(value) : Number.NaN;
  return Number.isFinite(number) ? number : undefined;
};
/* a size the library says in points (12pt) or pixels, in pixels */
const pixelsOf = (size: unknown): number | undefined => {
  const number = counted(size);
  return number === undefined ? undefined : String(size).endsWith('pt') ? Math.round((number * 4) / 3) : number;
};
/* the size of an SVG picture given as a data address, read from its width and height */
function pictureSize(href: string): { width: number; height: number } | undefined {
  const comma = href.indexOf(',');
  if (!href.startsWith('data:image/svg+xml') || comma < 0) {
    return undefined;
  }
  let svg: string;
  try {
    svg = href.slice(0, comma).endsWith(';base64')
      ? atob(href.slice(comma + 1))
      : decodeURIComponent(href.slice(comma + 1));
  } catch {
    return undefined;
  }
  const head = /<svg[^>]*>/.exec(svg)?.[0] ?? '';
  const width = counted(/\swidth="([\d.]+)/.exec(head)?.[1]);
  const height = counted(/\sheight="([\d.]+)/.exec(head)?.[1]);
  if (width && height) {
    return { width, height };
  }
  const box = /viewBox="[\d.-]+[ ,]+[\d.-]+[ ,]+([\d.]+)[ ,]+([\d.]+)"/.exec(head);
  return box ? { width: Number(box[1]), height: Number(box[2]) } : undefined;
}
const ALIGN: Readonly<Record<string, 'start' | 'middle' | 'end'>> = { left: 'start', center: 'middle', right: 'end' };

/* what one feature of the library's GeoJSON is drawn as: a line or an area in its colours, a text, or a picture; none
   for the area that only says what was drawn (it carries the symbol's id) */
function partsOf(geometry: Their, properties: Readonly<Record<string, unknown>>): FigurePart[] {
  if (geometry.type === 'Point') {
    const at = geometry.coordinates as Position;
    const offset = { dx: counted(properties.anchorOffsetX) ?? 0, dy: counted(properties.anchorOffsetY) ?? 0 };
    const angle = nonZero(counted(properties.rotation));
    const href = said(properties.image);
    if (href) {
      const size = pictureSize(href);
      return size ? [{ kind: 'image', at, href, ...size, ...offset, angle }] : [];
    }
    const text = said(properties.label);
    return text
      ? [
          {
            kind: 'text',
            at,
            text,
            colour: said(properties.fontColor),
            outline: said(properties.labelOutlineColor),
            size: pixelsOf(properties.fontSize),
            align: ALIGN[String(properties.labelAlign)] ?? 'middle',
            ...offset,
            angle,
          },
        ]
      : [];
  }
  if ('symbolID' in properties) {
    return [];
  }
  const dashes = Array.isArray(properties.strokeDasharray) ? properties.strokeDasharray.join(' ') : undefined;
  const fill = said(properties.fillColor);
  const filled = counted(properties.fillOpacity);
  return shapesOf(geometry).map(shape => ({
    kind: 'shape' as const,
    geometry: shape,
    stroke: said(properties.strokeColor),
    width: counted(properties.strokeWidth),
    dash: nonEmpty(dashes),
    fill: fill && filled !== undefined && filled < 1 ? hexWithAlpha(fill, filled) : fill,
    opacity: counted(properties.lineOpacity),
  }));
}
const hexWithAlpha = (hex: string, alpha: number): string =>
  /^#[0-9a-f]{6}$/i.test(hex)
    ? hex +
      Math.round(Math.max(0, Math.min(1, alpha)) * 255)
        .toString(16)
        .padStart(2, '0')
    : hex;

/** The scale (as 1 to 50,000) a map is drawn at, at a zoom of its tiles and a latitude, for a screen of 96 pixels to
    the inch: what a tactical graphic is drawn at, so that its arrowheads, teeth and texts are as large as the library
    means them on the map shown. */
export const scaleAt = (zoom: number, latitude: number): number =>
  Math.max(1, Math.round(((156_543.034 * Math.cos((latitude * Math.PI) / 180)) / 2 ** zoom) * 3779.5));

/** What a tactical graphic is drawn as on its places, at a scale of the map (as 1 to 50,000): its lines and areas in
    the colours of its affiliation, its texts (modifiers and letters) and its pictures (as the mines of a minefield);
    nothing where the symbol is no tactical graphic the library draws. */
export async function graphicFigure(
  scheme: string,
  code: string,
  places: readonly Position[],
  modifiers: Readonly<Record<string, string>>,
  scale: number,
): Promise<FigurePart[]> {
  if (!drawnCode(scheme, code) || schemeOf(scheme)?.icons || !places.length) {
    return [];
  }
  const lib = await loaded();
  const drawn = idOf(lib, scheme, code);
  if (!drawn) {
    return [];
  }
  const xs = places.map(place => place[0]);
  const ys = places.map(place => place[1]);
  const colourOf = graphicColour(lib, drawn);
  const box = `${Math.min(...xs) - 1},${Math.min(...ys) - 1},${Math.max(...xs) + 1},${Math.max(...ys) + 1}`;
  let made: string;
  try {
    made = String(
      lib.WebRenderer.RenderSymbol(
        code,
        code,
        '',
        drawn,
        places.map(([x, y]) => `${x},${y}`).join(' '),
        'clampToGround',
        scale,
        box,
        keysOf(lib, modifiers),
        new Map(colourOf ? [[lib.MilStdAttributes.LineColor, colourOf]] : []),
        lib.WebRenderer.OUTPUT_FORMAT_GEOJSON,
      ),
    );
  } catch {
    return [];
  }
  let read: { features?: Array<{ geometry?: Their; properties?: Record<string, unknown> }> };
  try {
    read = JSON.parse(made) as typeof read;
  } catch {
    return [];
  }
  const parts = (read.features ?? []).flatMap(feature =>
    feature.geometry ? partsOf(feature.geometry, feature.properties ?? {}) : [],
  );
  /* an obstacle mil-sym-ts keeps in its own green, whatever colour it is given: in the colour of its affiliation */
  return colourOf && lib.SymbolUtilities.hasStaticLineColor(drawn)
    ? parts.map(part => recoloured(part, OBSTACLE_GREEN, colourOf))
    : parts;
}
/* a part drawn in one colour (with or without its opacity) drawn in another instead */
function recoloured(part: FigurePart, from: string, to: string): FigurePart {
  const swap = (colour: string | undefined): string | undefined =>
    colour?.slice(0, 7).toUpperCase() === from ? to + colour.slice(7) : colour;
  if (part.kind === 'shape') {
    return { ...part, stroke: swap(part.stroke), fill: swap(part.fill) };
  }
  if (part.kind === 'text') {
    return { ...part, colour: swap(part.colour) };
  }
  return { ...part, href: recolouredPicture(part.href, from, to) };
}
/* an SVG picture given as a data address (as the mines of a minefield) with one colour of it drawn in another */
function recolouredPicture(href: string, from: string, to: string): string {
  const comma = href.indexOf(',');
  if (!href.startsWith('data:image/svg+xml') || comma < 0) {
    return href;
  }
  const head = href.slice(0, comma + 1);
  const coded = head.endsWith(';base64,');
  try {
    const svg = coded ? atob(href.slice(comma + 1)) : decodeURIComponent(href.slice(comma + 1));
    const swapped = svg.replace(new RegExp(from, 'gi'), to);
    return head + (coded ? btoa(swapped) : encodeURIComponent(swapped));
  } catch {
    return href;
  }
}
