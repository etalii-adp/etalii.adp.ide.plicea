/* What the template toolbox.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import {
  type CatalogueSymbol,
  symbolCatalogue,
  type GraphicShape,
  symbolPicture,
} from '../../../../libraries/library-mil-sym/0.0.1/client/public';
import {
  type Place,
  circleXml,
  ellipseXml,
  rectXml,
  arcbandXml,
  corridorXml,
  shapeXml,
  pointXml,
} from '../format/edit';
import { mapShown } from '../../../../libraries/library-geo/0.0.1/client/public';
import { useState, useEffect } from 'preact/hooks';

/* the pictures of the entries drawn so far, by scheme and code: an SVG, or null where none can be drawn */
export const glyphs = new Map<string, string | null>();

/* a unit at each echelon, by the letter of character 12 of APP-6B and the digits of the amplifier of APP-6D */
export const FORMATIONS: ReadonlyArray<readonly [letter: string, digits: string, label: string]> = [
  ['A', '11', 'Team or crew'],
  ['B', '12', 'Squad'],
  ['C', '13', 'Section'],
  ['D', '14', 'Platoon'],
  ['E', '15', 'Company'],
  ['F', '16', 'Battalion'],
  ['G', '17', 'Regiment'],
  ['H', '18', 'Brigade'],
  ['I', '21', 'Division'],
  ['J', '22', 'Corps'],
  ['K', '23', 'Army'],
  ['L', '24', 'Army group'],
];

export const formationCode = (set: string, letter: string, digits: string): string =>
  set === 'app6d' ? `10031000${digits}1211000000` : `SFGPUCI----${letter}---`;

/* the catalogues asked for, by scheme: what came, or undefined while it is on its way */
const catalogues = new Map<string, readonly CatalogueSymbol[] | undefined>();

/* The symbols of a symbol set, read once; until they came nothing, and came is called when they do. */
export function catalogueOf(set: string, came: () => void): readonly CatalogueSymbol[] | undefined {
  if (catalogues.has(set)) {
    return catalogues.get(set);
  }
  catalogues.set(set, undefined);
  void symbolCatalogue(set).then(
    list => {
      catalogues.set(set, list);
      came();
    },
    () => catalogues.set(set, []),
  );
  return undefined;
}

const SHAPES: Readonly<Record<string, string>> = { line: 'a line', area: 'an area' };

/* the graphics that are placed with one click, as a point is, and then given their measures in the Properties */
const AROUND_ONE: readonly GraphicShape[] = ['circle', 'rings', 'ellipse', 'rectangle', 'sector'];

export const placedOnce = (one: CatalogueSymbol): boolean =>
  (one.geometry === 'point' && one.max <= 1) || (!!one.shape && AROUND_ONE.includes(one.shape));

const MEASURED: Readonly<Record<GraphicShape, string>> = {
  circle: 'a circle around one place, of a radius',
  rings: 'rings around one place, of a radius each',
  ellipse: 'an ellipse around one place, of two axes',
  rectangle: 'a rectangle around one place, of a length and a width',
  box: 'a rectangle along two places, of a width',
  corridor: 'a corridor along a line, of a width',
  sector: 'a sector around one place, of ranges and azimuths',
};

export const hintOf = (one: CatalogueSymbol): string =>
  one.shape
    ? `: ${MEASURED[one.shape]}`
    : one.geometry !== 'point'
      ? `: ${SHAPES[one.geometry]} of at least ${one.min} places`
      : '';

/** How an entry is drawn on the map: as a point, or as a line or an area of at least so many places, with the symbol
    it is drawn with; none for an entry that is no symbol of the set. */
export interface EntryShape {
  readonly geometry: 'point' | 'line' | 'area';
  readonly least: number;
  /* the most places it takes, where it takes a fixed number */
  readonly most?: number | undefined;
  /* how it is measured, where mil-sym-ts draws it by measures in metres as well as its places */
  readonly measured?: GraphicShape | undefined;
  readonly symbol?: string;
  readonly label?: string | undefined;
}

/* The geometry an entry of the toolbox draws and how many points it needs at least, or nothing where it is not one. */
export function entryShape(entry: string, set: string): EntryShape | undefined {
  if (entry === 'point') {
    return { geometry: 'point', least: 1 };
  }
  if (!entry.startsWith('s:')) {
    return undefined;
  }
  const code = entry.slice(2);
  const known = catalogues.get(set)?.find(one => one.code === code);
  const formation = FORMATIONS.find(([letter, digits]) => formationCode(set, letter, digits) === code);
  const label = known?.name ?? (formation ? `Infantry ${formation[2].toLowerCase()}` : undefined);
  const symbol = `${set}:${code}`;
  if (!known || (known.geometry === 'point' && known.max <= 1)) {
    return { geometry: 'point', least: 1, symbol, label };
  }
  const measured = known.shape ? { measured: known.shape } : {};
  if (placedOnce(known)) {
    return { geometry: 'point', least: 1, symbol, label, ...measured };
  }
  if (known.shape === 'box') {
    return { geometry: 'line', least: 2, most: 2, symbol, label, ...measured };
  }
  if (known.shape === 'corridor') {
    return { geometry: 'line', least: 2, symbol, label, ...measured };
  }
  /* a graphic of several places mil-sym-ts names a point (a wind plot) is drawn as a line of them */
  const geometry = known.geometry === 'point' ? 'line' : known.geometry;
  return {
    geometry,
    least: Math.max(known.min, geometry === 'area' ? 3 : 2),
    ...(known.max < 1000 ? { most: known.max } : {}),
    symbol,
    label,
  };
}

/* metres east and north of a place, in degrees */
const METRES_PER_DEGREE = 111_320;

/** The element a graphic drawn by measures is, at its places and of a size (in metres) that fits what is shown: a
    circle, a rectangle or an arc band around its place, a corridor along its line, or a line of two places that says its
    width (AM, in metres) among its modifiers; none for another shape. */
export function measuredXml(shape: EntryShape, places: readonly Place[], size: number): string | undefined {
  const [centre] = places;
  if (!shape.measured || !centre) {
    return undefined;
  }
  const named = { symbol: shape.symbol, label: shape.label };
  const half = Math.max(1, size / 2);
  switch (shape.measured) {
    case 'circle':
    case 'rings':
      return circleXml(centre, half, named);
    case 'ellipse':
      return ellipseXml(centre, half, half / 2, named);
    case 'rectangle':
      return rectXml(centre, half, half / 2, named);
    case 'sector':
      return arcbandXml(centre, [0, half], [0, 90], named);
    case 'corridor':
      return places.length >= 2 ? corridorXml(places, half / 4, named) : undefined;
    case 'box':
      return places.length >= 2
        ? shapeXml('polyline', places.slice(0, 2), { ...named, modifiers: `AM:${Math.round(half / 2)}` })
        : undefined;
  }
}

/** How wide, in pixels of the map, a tactical graphic is that is added without being drawn place by place. */
export const GRAPHIC_PIXELS = 160;

/** How large a graphic drawn by measures is made, in metres: some 160 pixels of the map where it shows, else a
    kilometre. */
export function sizeShown(): number {
  const on = mapShown();
  return on ? metresOf(on.perPixel * GRAPHIC_PIXELS, on.place[1]) : 1000;
}

/** How many metres a span of degrees of longitude is at a latitude. */
export const metresOf = (span: number, latitude: number): number =>
  span * METRES_PER_DEGREE * Math.cos((latitude * Math.PI) / 180);

/** The element an entry of the Toolbox adds in the middle of the data, of a size that fits it (span, in degrees), as
    XML; none for an entry that is not one. */
export function entryXml(entry: string, set: string, middle: Place, span: number): string | undefined {
  const shape = entryShape(entry, set);
  if (!shape) {
    return undefined;
  }
  const named = { symbol: shape.symbol, label: shape.label };
  const [x, y] = middle;
  const size = metresOf(span, y);
  if (shape.measured && shape.geometry === 'point') {
    return measuredXml(shape, [middle], size);
  }
  if (shape.geometry === 'point') {
    return pointXml(middle, shape.symbol ? named : undefined);
  }
  if (shape.measured) {
    return measuredXml(
      shape,
      [
        [x - span / 2, y],
        [x + span / 2, y],
      ],
      size,
    );
  }
  /* a tactical graphic: its places in a row from west to east, or around the middle for an area */
  /* a line of three places in a row where it may have them: some graphics (a forward line of troops, an antitank ditch
     with mines) draw what goes along a line only from its third place on */
  const count = shape.geometry === 'line' ? Math.min(Math.max(shape.least, 3), shape.most ?? 3) : shape.least;
  const places: Place[] =
    shape.geometry === 'area'
      ? Array.from({ length: count }, (_, at) => {
          const turn = (2 * Math.PI * at) / count + Math.PI / 4;
          return [x + (span / 2) * Math.cos(turn), y + (span / 2) * Math.sin(turn)] as Place;
        })
      : Array.from(
          { length: count },
          (_, at) => [x - span / 2 + (span * at) / (count - 1), y + (at % 2 ? span / 10 : 0)] as Place,
        );
  return shapeXml(shape.geometry === 'area' ? 'polygon' : 'polyline', places, named);
}

/* what Glyph shows and what its events do, worked out before it is drawn */
export function useGlyph({ scheme, code }: { scheme: string; code: string }): { svg: string | undefined | null } {
  const key = `${scheme}:${code}`;
  const [svg, drew] = useState(glyphs.get(key));
  useEffect(() => {
    if (glyphs.has(key)) {
      drew(glyphs.get(key));
      return;
    }
    let gone = false;
    void symbolPicture(scheme, code, {}, 18).then(
      picture => {
        glyphs.set(key, picture?.svg ?? null);
        if (!gone) {
          drew(picture?.svg ?? null);
        }
      },
      () => glyphs.set(key, null),
    );
    return () => void (gone = true);
  }, [key]);
  return { svg };
}
