/* What the Toolbox adds to NATO Vector Graphics data (Peter, 2026-12-14, after map.army's gallery of symbols): a plain
   point and the common units at once; a unit at each echelon, from a team to an army group (formations); and every
   symbol of the symbol set the settings say, as mil-sym-ts knows them, in folded groups by what they are: land units,
   equipment, installations, air, space, sea surface and subsurface, special operations forces, the tactical graphics of
   each kind, METOC, signals intelligence, stability operations and emergency management, or the symbol sets of APP-6D.
   The field above them finds a symbol or a tactical graphic by what it stands for. A symbol of one place is added as a
   point; a tactical graphic of several as a line or an area of as many places as it takes at least, in the middle of
   what the data has, which the map then reshapes. Each entry shows its symbol as mil-sym-ts draws it. */
import type { VNode } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { ToolboxEntry, ToolboxGroup } from '../../../../core/client/common/tool/kit';
import {
  symbolCatalogue,
  symbolPicture,
  type CatalogueSymbol,
  type GraphicShape,
} from '../../library-mil-sym/client/public';
import {
  arcbandXml,
  circleXml,
  corridorXml,
  ellipseXml,
  pointXml,
  rectXml,
  shapeXml,
  type Place,
} from '../format/edit';
import { mapShown } from '../../library-geo/client/public';
import { COMMON_SYMBOLS, commonCode } from './shared';

/* the pictures of the entries drawn so far, by scheme and code: an SVG, or null where none can be drawn */
const glyphs = new Map<string, string | null>();
const Glyph = ({ scheme, code }: { scheme: string; code: string }): VNode => {
  const key = `${scheme}:${code}`;
  const [svg, drew] = useState(glyphs.get(key));
  useEffect(() => {
    if (glyphs.has(key)) return void drew(glyphs.get(key));
    let gone = false;
    void symbolPicture(scheme, code, {}, 18).then(
      picture => {
        glyphs.set(key, picture?.svg ?? null);
        if (!gone) drew(picture?.svg ?? null);
      },
      () => glyphs.set(key, null),
    );
    return () => void (gone = true);
  }, [key]);
  return svg ? (
    <img
      class="nvg-glyph"
      style="width:18px;height:18px;object-fit:contain"
      alt=""
      draggable={false}
      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
    />
  ) : (
    <span class="nvg-glyph" style="width:18px;height:18px"></span>
  );
};

/* a unit at each echelon, by the letter of character 12 of APP-6B and the digits of the amplifier of APP-6D */
const FORMATIONS: readonly (readonly [letter: string, digits: string, label: string])[] = [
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
const formationCode = (set: string, letter: string, digits: string): string =>
  set === 'app6d' ? `10031000${digits}1211000000` : `SFGPUCI----${letter}---`;

/* the catalogues asked for, by scheme: what came, or undefined while it is on its way */
const catalogues = new Map<string, readonly CatalogueSymbol[] | undefined>();
function catalogueOf(set: string, came: () => void): readonly CatalogueSymbol[] | undefined {
  if (catalogues.has(set)) return catalogues.get(set);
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

const glyph = (scheme: string, code: string): VNode => <Glyph scheme={scheme} code={code} />;
const SHAPES: Readonly<Record<string, string>> = { line: 'a line', area: 'an area' };
/* the graphics that are placed with one click, as a point is, and then given their measures in the Properties */
const AROUND_ONE: readonly GraphicShape[] = ['circle', 'rings', 'ellipse', 'rectangle', 'sector'];
const placedOnce = (one: CatalogueSymbol): boolean =>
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
const hintOf = (one: CatalogueSymbol): string =>
  one.shape
    ? `: ${MEASURED[one.shape]}`
    : one.geometry !== 'point'
      ? `: ${SHAPES[one.geometry]} of at least ${one.min} places`
      : '';

/** The groups of the Toolbox for a symbol set (app6b or app6d); came is told when its symbols arrived. */
export function toolboxGroups(set: string, came: () => void): readonly ToolboxGroup[] {
  const groups: ToolboxGroup[] = [
    {
      title: 'Symbols',
      entries: [
        { id: 'point', label: 'Point', icon: 'target', colour: 'olive', draws: 'place' },
        ...COMMON_SYMBOLS.map((one): ToolboxEntry => ({
          id: one.id,
          label: one.label,
          draws: 'place',
          drawing: glyph(set, schemeCode(commonCode(one, set))),
        })),
      ],
    },
    {
      title: 'Formations',
      folded: true,
      entries: FORMATIONS.map(([letter, digits, label]) => ({
        id: `s:${formationCode(set, letter, digits)}`,
        label: `Infantry ${label.toLowerCase()}`,
        draws: 'place',
        drawing: glyph(set, formationCode(set, letter, digits)),
      })),
    },
  ];
  const catalogue = catalogueOf(set, came);
  if (!catalogue) return [...groups, { title: 'Loading the symbols', entries: [] }];
  const byGroup = new Map<string, ToolboxEntry[]>();
  for (const one of catalogue) {
    const entries = byGroup.get(one.group) ?? [];
    entries.push({
      id: `s:${one.code}`,
      label: one.name,
      hint: `${one.path}${hintOf(one)}`,
      draws: placedOnce(one) ? 'place' : 'places',
      drawing: glyph(set, one.code),
    });
    byGroup.set(one.group, entries);
  }
  for (const [title, entries] of byGroup) groups.push({ title, folded: true, entries });
  return groups;
}
/** How an entry is drawn on the map: as a point, or as a line or an area of at least so many places, with the symbol
    it is drawn with; none for an entry that is no symbol of the set. */
export interface EntryShape {
  readonly geometry: 'point' | 'line' | 'area';
  readonly least: number;
  /* the most places it takes, where it takes a fixed number */
  readonly most?: number;
  /* how it is measured, where mil-sym-ts draws it by measures in metres as well as its places */
  readonly measured?: GraphicShape;
  readonly symbol?: string;
  readonly label?: string;
}
export function entryShape(entry: string, set: string): EntryShape | undefined {
  if (entry === 'point') return { geometry: 'point', least: 1 };
  const common = COMMON_SYMBOLS.find(one => one.id === entry);
  if (common) return { geometry: 'point', least: 1, symbol: commonCode(common, set), label: common.label };
  if (!entry.startsWith('s:')) return undefined;
  const code = entry.slice(2);
  const known = catalogues.get(set)?.find(one => one.code === code);
  const formation = FORMATIONS.find(([letter, digits]) => formationCode(set, letter, digits) === code);
  const label = known?.name ?? (formation ? `Infantry ${formation[2].toLowerCase()}` : undefined);
  const symbol = `${set}:${code}`;
  if (!known || (known.geometry === 'point' && known.max <= 1)) return { geometry: 'point', least: 1, symbol, label };
  const measured = known.shape ? { measured: known.shape } : {};
  if (placedOnce(known)) return { geometry: 'point', least: 1, symbol, label, ...measured };
  if (known.shape === 'box') return { geometry: 'line', least: 2, most: 2, symbol, label, ...measured };
  if (known.shape === 'corridor') return { geometry: 'line', least: 2, symbol, label, ...measured };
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
  if (!shape.measured || !centre) return undefined;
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
/* the code of scheme:code */
const schemeCode = (symbol: string): string => symbol.slice(symbol.indexOf(':') + 1);

/** The element an entry of the Toolbox adds in the middle of the data, of a size that fits it (span, in degrees), as
    XML; none for an entry that is not one. */
export function entryXml(entry: string, set: string, middle: Place, span: number): string | undefined {
  const shape = entryShape(entry, set);
  if (!shape) return undefined;
  const named = { symbol: shape.symbol, label: shape.label };
  const [x, y] = middle;
  const size = metresOf(span, y);
  if (shape.measured && shape.geometry === 'point') return measuredXml(shape, [middle], size);
  if (shape.geometry === 'point') return pointXml(middle, shape.symbol ? named : undefined);
  if (shape.measured)
    return measuredXml(
      shape,
      [
        [x - span / 2, y],
        [x + span / 2, y],
      ],
      size,
    );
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
