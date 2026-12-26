/* Symbols drawn by mil-sym-ts (@armyc2.c5isr.renderer/mil-sym-ts-web, Apache-2.0), which is loaded the first time a
   page asks for one: its 9 MB stay out of every page until a tool draws a symbol (etalii.adp spec 117, FR-025). What a
   symbol is comes from its lookup, an icon as SVG from its icon renderer, and a tactical graphic as GeoJSON from its web
   renderer, on the places the tool gives it. */
import { perhaps } from '../../../../../core/platform/present';
import type * as MilSym from '@armyc2.c5isr.renderer/mil-sym-ts-web';
import { ANCHOR_POINTS } from '../anchor-points';
import type { FigurePart, Position } from '../../../library-geo/0.0.1/public';
import { letterCodes } from '../legacy/convert';
import { drawnCode, schemeOf } from '../symbols';

export interface SymbolInfo {
  readonly scheme: string;
  readonly code: string;
  readonly name: string;
  readonly standard: string;
  readonly drawn: boolean;
  /* why it is not drawn: its scheme is not drawn, its code is not one of its scheme, or the library does not know it */
  readonly why?: 'scheme' | 'code';
  /* how many places a tactical graphic takes; an icon takes one */
  readonly points: { readonly min: number; readonly max: number };
  /* the modifiers it takes, by their letters, as NVG writes them (T, W, AM) */
  readonly modifiers: readonly string[];
  readonly graphic: boolean;
}
export interface SymbolPicture {
  readonly svg: string;
  readonly width: number;
  readonly height: number;
  /* where in the picture its place is */
  readonly anchor: { readonly x: number; readonly y: number };
  /* the box of the symbol itself in the picture, without its modifiers */
  readonly body: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
}

export type Library = typeof MilSym;
/* A numeric code as the library knows it: itself, or where it does not know the entity, the entity it is a kind of, as
   the table of letter codes gives some of 2525D's first edition that the library's later ones folded (a forward line of
   troops that is friendly and present, 140101, is the forward line of troops, 140100). */
export function knownCode(lib: Library, code: string): string | undefined {
  const lookup = lib.MSLookup.getInstance();
  for (const kept of [6, 4, 2]) {
    const tried = code.slice(0, 10) + code.slice(10, 10 + kept).padEnd(6, '0') + code.slice(16);
    if (perhaps(lookup.getMSLInfo(tried))) {
      return tried;
    }
  }
  return undefined;
}
/* the code the library draws a symbol of a scheme with: a numeric code as it is, a letter code as the numeric code of
   the same symbol, or of the nearest one the library knows */
function idOf(lib: Library, scheme: string, code: string): string | undefined {
  const drawn = drawnCode(scheme, code);
  if (!drawn) {
    return undefined;
  }
  return schemeOf(scheme)?.letters ? knownCode(lib, drawn) : drawn;
}
let library: Promise<Library> | undefined;
export const loaded = (): Promise<Library> => (library ??= import('@armyc2.c5isr.renderer/mil-sym-ts-web'));

export const letterOf = (lib: Library, key: string): string => {
  try {
    return lib.Modifiers.getModifierLetterCode(key) || key;
  } catch {
    return key;
  }
};
/* A tactical graphic that mil-sym-ts draws from its places and measures in metres rather than from its places alone
   (its draw rule): a circle around one place (a radius), rings around it (a radius each, as a range fan), a rectangle
   around it (a length and width, turned), an ellipse around it (two axes, turned), a rectangle along two places (a width), a corridor along a line (a width),
   and a sector of rings (ranges and azimuths). Without its measures mil-sym-ts draws nothing of it. */
export type GraphicShape = 'circle' | 'rings' | 'ellipse' | 'rectangle' | 'box' | 'corridor' | 'sector';
/** The shape of a draw rule of mil-sym-ts (DrawRules), where it is one drawn by measures. */
export function shapeOfRule(lib: Library, rule: number): GraphicShape | undefined {
  const rules = lib.DrawRules;
  switch (rule) {
    case rules.CIRCULAR1:
      return 'circle';
    case rules.CIRCULAR2:
      return 'rings';
    /* an ellipse, and the cued acquisition doctrine, of two distances and an azimuth */
    case rules.ELLIPSE1:
    case rules.POINT17:
      return 'ellipse';
    case rules.RECTANGULAR2:
      return 'rectangle';
    case rules.RECTANGULAR1:
    case rules.RECTANGULAR3:
      return 'box';
    case rules.CORRIDOR1:
      return 'corridor';
    /* a sector, and the radar search doctrine, of two distances and two azimuths */
    case rules.ARC1:
    case rules.POINT18:
      return 'sector';
    default:
      return undefined;
  }
}
/** How a tactical graphic of a scheme is measured, where mil-sym-ts draws it by measures as well as places. */
export async function graphicShape(scheme: string, code: string): Promise<GraphicShape | undefined> {
  if (!drawnCode(scheme, code) || schemeOf(scheme)?.icons) {
    return undefined;
  }
  const lib = await loaded();
  const drawn = idOf(lib, scheme, code);
  const info = drawn ? lib.MSLookup.getInstance().getMSLInfo(drawn) : undefined;
  return info ? shapeOfRule(lib, info.getDrawRule()) : undefined;
}

const keysOf = (lib: Library, modifiers: Readonly<Record<string, string>>): Map<string, string> => {
  const map = new Map<string, string>();
  for (const [letter, value] of Object.entries(modifiers)) {
    let key = '';
    try {
      key = lib.Modifiers.getModifierKey(letter) ?? '';
    } catch {
      /* a modifier the library does not know of is not drawn */
    }
    if (key) {
      map.set(key, value);
    }
  }
  return map;
};

/* The colour of a control measure (a tactical graphic) by its standard identity, the colours of the affiliations of
   symbol.army's table (Peter, 2026-12-15, https://www.symbol.army/doc/en/options/symbol-format-1-point/): friend,
   assumed friend and their exercises light blue; hostile, suspect, joker and faker light red; neutral and exercise
   neutral light green; unknown, pending and their exercises light yellow. Obstacles too, which mil-sym-ts would keep in
   its own green whatever they are. None for a symbol that is no control measure, which keeps the colours of its own. */
export const GRAPHIC_COLOURS = {
  friend: '#80E0FF',
  hostile: '#FF8080',
  neutral: '#AAFFAA',
  unknown: '#FFFF80',
} as const;
/* the green mil-sym-ts draws an obstacle in, whatever colour it is given (AffiliationColors.ObstacleGreen) */
const OBSTACLE_GREEN = '#00FF00';
/** The line colour of a control measure by its numeric code (30 or 20 digits), as GRAPHIC_COLOURS says. */
export function graphicColour(lib: Library, drawn: string): string | undefined {
  const ids = lib.SymbolID;
  if (ids.getSymbolSet(drawn) !== ids.SymbolSet_ControlMeasure) {
    return undefined;
  }
  switch (ids.getAffiliation(drawn)) {
    case ids.StandardIdentity_Affiliation_Friend:
    case ids.StandardIdentity_Affiliation_AssumedFriend:
      return GRAPHIC_COLOURS.friend;
    case ids.StandardIdentity_Affiliation_Hostile_Faker:
    case ids.StandardIdentity_Affiliation_Suspect_Joker:
      return GRAPHIC_COLOURS.hostile;
    case ids.StandardIdentity_Affiliation_Neutral:
      return GRAPHIC_COLOURS.neutral;
    default:
      return GRAPHIC_COLOURS.unknown;
  }
}

/** What the standard says of the places of a tactical graphic of more than one place, in the order they are clicked (as
    the main attack: point 1 the tip of its arrowhead), as mil-sym-ts documents the draw rule it is drawn by; none for a
    symbol of one place or one the library does not draw. */
export async function anchorGuide(scheme: string, code: string): Promise<string | undefined> {
  if (!drawnCode(scheme, code) || schemeOf(scheme)?.icons) {
    return undefined;
  }
  const lib = await loaded();
  const drawn = idOf(lib, scheme, code);
  const info = drawn ? lib.MSLookup.getInstance().getMSLInfo(drawn) : undefined;
  if (!info || (info.getGeometry() === 'point' && info.getMaxPointCount() <= 1)) {
    return undefined;
  }
  const rule = info.getDrawRule();
  const rules = lib.DrawRules as unknown as Readonly<Record<string, unknown>>;
  const name = Object.keys(rules).find(one => rules[one] === rule);
  return name ? ANCHOR_POINTS[name] : undefined;
}

/** What a symbol is: its name, its standard, whether it is drawn and why not, how many places it takes and its
    modifiers. */
export async function symbolInfo(scheme: string, code: string): Promise<SymbolInfo> {
  const known = schemeOf(scheme);
  const none = { name: '', points: { min: 1, max: 1 }, modifiers: [], graphic: false };
  if (!known?.drawn) {
    return { scheme, code, standard: known?.label ?? scheme, drawn: false, why: 'scheme', ...none };
  }
  if (!drawnCode(scheme, code)) {
    return { scheme, code, standard: known.label, drawn: false, why: 'code', ...none };
  }
  const lib = await loaded();
  const drawn = idOf(lib, scheme, code);
  const info = drawn && lib.MSLookup.getInstance().getMSLInfo(drawn);
  if (!info) {
    return { scheme, code, standard: known.label, drawn: false, why: 'code', ...none };
  }
  const graphic = info.getGeometry() !== 'point' || info.getMaxPointCount() > 1;
  if (graphic && known.icons) {
    return { scheme, code, standard: known.label, drawn: false, why: 'scheme', ...none, name: info.getName() };
  }
  return {
    scheme,
    code,
    standard: known.label,
    drawn: true,
    name: info.getName(),
    points: { min: info.getMinPointCount(), max: Math.min(info.getMaxPointCount(), 1000) },
    modifiers: info.getModifiers().map(key => letterOf(lib, key)),
    graphic,
  };
}

/** The course (Q, the direction of movement) of a symbol that mil-sym-ts draws no arrow for, in degrees: what flies,
    sails, dives or is in space, which the standard gives a speed leader from its middle. Peter (2026-12-16) wants it
    drawn as the arrow of a land unit or piece of equipment instead, behind the symbol (courseArrow); undefined where
    mil-sym-ts draws the arrow itself, where the symbol moves not, or where no course is given. */
export function courseOf(lib: Library, drawn: string, modifiers: Readonly<Record<string, string>>): number | undefined {
  const course = keysOf(lib, modifiers).get(lib.Modifiers.Q_DIRECTION_OF_MOVEMENT);
  if (!course || !/^\d+(\.\d+)?$/.test(course)) {
    return undefined;
  }
  const { Q_DIRECTION_OF_MOVEMENT: Q, AJ_SPEED_LEADER: AJ } = lib.Modifiers;
  if (lib.SymbolUtilities.hasModifier(drawn, Q) || !lib.SymbolUtilities.hasModifier(drawn, AJ)) {
    return undefined;
  }
  return Number(course) % 360;
}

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
    const angle = counted(properties.rotation) || undefined;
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
    dash: dashes || undefined,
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
    read = JSON.parse(made);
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
    colour && colour.slice(0, 7).toUpperCase() === from ? to + colour.slice(7) : colour;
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

/** The symbols of a scheme whose name holds what was searched for, at most 200, as a picker lists them: each a friendly
    unit or graphic, present, as its code says. */
export async function symbolList(scheme: string, search: string): Promise<readonly SymbolInfo[]> {
  const known = schemeOf(scheme);
  if (!known?.drawn) {
    return [];
  }
  if (known.letters) {
    return letterList(known.id, known.label, search);
  }
  if (!known.version) {
    return [];
  }
  const lib = await loaded();
  const lookup = lib.MSLookup.getInstance();
  const wanted = search.trim().toLowerCase();
  const found: SymbolInfo[] = [];
  for (const basic of lookup.getIDList(known.version)) {
    const info = perhaps(lookup.getMSLInfo(basic, known.version));
    if (!info || (wanted && !info.getName().toLowerCase().includes(wanted))) {
      continue;
    }
    /* version, context reality, friend, symbol set, present, no headquarters, no amplifier, the entity, no modifiers */
    const code = `${String(known.version).padStart(2, '0')}03${basic.slice(0, 2)}0000${basic.slice(2)}0000`;
    const graphic = info.getGeometry() !== 'point' || info.getMaxPointCount() > 1;
    if (graphic && known.icons) {
      continue;
    }
    found.push({
      scheme: known.id,
      code,
      name: info.getName(),
      standard: known.label,
      drawn: true,
      points: { min: info.getMinPointCount(), max: Math.min(info.getMaxPointCount(), 1000) },
      modifiers: info.getModifiers().map(key => letterOf(lib, key)),
      graphic,
    });
    if (found.length >= 200) {
      break;
    }
  }
  return found;
}

/* The symbols of a scheme of letter codes whose name holds what was searched for, at most 200: each a code the table of
   legacy/ knows, a friend that is present, named as the library names the symbol it is drawn as. */
async function letterList(scheme: string, standard: string, search: string): Promise<readonly SymbolInfo[]> {
  const lib = await loaded();
  const lookup = lib.MSLookup.getInstance();
  const wanted = search.trim().toLowerCase();
  const found: SymbolInfo[] = [];
  const seen = new Set<string>();
  for (const { letters, numeric } of letterCodes()) {
    if (seen.has(letters)) {
      continue;
    }
    seen.add(letters);
    const id = knownCode(lib, numeric);
    const info = id && lookup.getMSLInfo(id);
    if (!info || (wanted && !info.getName().toLowerCase().includes(wanted))) {
      continue;
    }
    found.push({
      scheme,
      code: letters,
      name: info.getName(),
      standard,
      drawn: true,
      points: { min: info.getMinPointCount(), max: Math.min(info.getMaxPointCount(), 1000) },
      modifiers: info.getModifiers().map(key => letterOf(lib, key)),
      graphic: info.getGeometry() !== 'point' || info.getMaxPointCount() > 1,
    });
    if (found.length >= 200) {
      break;
    }
  }
  return found;
}
