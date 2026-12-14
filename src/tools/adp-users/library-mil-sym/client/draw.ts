/* Symbols drawn by mil-sym-ts (@armyc2.c5isr.renderer/mil-sym-ts-web, Apache-2.0), which is loaded the first time a
   page asks for one: its 9 MB stay out of every page until a tool draws a symbol (etalii.adp spec 117, FR-025). What a
   symbol is comes from its lookup, an icon as SVG from its icon renderer, and a tactical graphic as GeoJSON from its web
   renderer, on the places the tool gives it. */
import type { GeoFeature, Position } from '../../library-geo/public';
import { isSymbolCode, schemeOf } from '../symbols';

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
}

type Library = typeof import('@armyc2.c5isr.renderer/mil-sym-ts-web');
let library: Promise<Library> | undefined;
const loaded = (): Promise<Library> => (library ??= import('@armyc2.c5isr.renderer/mil-sym-ts-web'));

/* a code as the library takes it: its digits, without a country's code after them */
const idOf = (code: string): string => code.slice(0, 20);
const letterOf = (lib: Library, key: string): string => {
  try {
    return lib.Modifiers.getModifierLetterCode(key) || key;
  } catch {
    return key;
  }
};
const keysOf = (lib: Library, modifiers: Readonly<Record<string, string>>): Map<string, string> => {
  const map = new Map<string, string>();
  for (const [letter, value] of Object.entries(modifiers)) {
    let key = '';
    try {
      key = lib.Modifiers.getModifierKey(letter) ?? '';
    } catch {
      /* a modifier the library does not know of is not drawn */
    }
    if (key) map.set(key, value);
  }
  return map;
};

/** What a symbol is: its name, its standard, whether it is drawn and why not, how many places it takes and its
    modifiers. */
export async function symbolInfo(scheme: string, code: string): Promise<SymbolInfo> {
  const known = schemeOf(scheme);
  const none = { name: '', points: { min: 1, max: 1 }, modifiers: [], graphic: false };
  if (!known?.drawn) return { scheme, code, standard: known?.label ?? scheme, drawn: false, why: 'scheme', ...none };
  if (!isSymbolCode(scheme, code)) return { scheme, code, standard: known.label, drawn: false, why: 'code', ...none };
  const lib = await loaded();
  const info = lib.MSLookup.getInstance().getMSLInfo(idOf(code));
  if (!info) return { scheme, code, standard: known.label, drawn: false, why: 'code', ...none };
  const graphic = info.getGeometry() !== 'point' || info.getMaxPointCount() > 1;
  if (graphic && known.icons)
    return { scheme, code, standard: known.label, drawn: false, why: 'scheme', ...none, name: info.getName() };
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

/** The picture of an icon, as SVG of a size in pixels, with where its place is in it. */
export async function symbolPicture(
  scheme: string,
  code: string,
  modifiers: Readonly<Record<string, string>>,
  size: number,
): Promise<SymbolPicture | undefined> {
  if (!schemeOf(scheme)?.drawn || !isSymbolCode(scheme, code)) return undefined;
  const lib = await loaded();
  const attributes = new Map([[lib.MilStdAttributes.PixelSize, String(size)]]);
  const made = lib.MilStdIconRenderer.getInstance().RenderSVG(idOf(code), keysOf(lib, modifiers), attributes);
  if (!made) return undefined;
  const bounds = made.getImageBounds?.() ?? made.getSymbolBounds();
  return {
    svg: made.getSVG(),
    width: bounds.width,
    height: bounds.height,
    anchor: { x: made.getSymbolCenterX(), y: made.getSymbolCenterY() },
  };
}

/* the parts of a geometry of the library's GeoJSON as the points, lines and areas of a map */
type Their = { type: string; coordinates: unknown };
function partsOf(geometry: Their): GeoFeature['geometry'][] {
  switch (geometry.type) {
    case 'Point':
    case 'LineString':
    case 'Polygon':
      return [geometry as GeoFeature['geometry']];
    case 'MultiPoint':
      return (geometry.coordinates as Position[]).map(coordinates => ({ type: 'Point', coordinates }));
    case 'MultiLineString':
      return (geometry.coordinates as Position[][]).map(coordinates => ({ type: 'LineString', coordinates }));
    case 'MultiPolygon':
      return (geometry.coordinates as Position[][][]).map(coordinates => ({ type: 'Polygon', coordinates }));
    default:
      return [];
  }
}

/** The lines, areas and labels of a tactical graphic on its places, at a scale of the map (as 1 to 50,000), as the
    features of a map; nothing where the symbol is no tactical graphic the library draws. */
export async function graphicGeometry(
  scheme: string,
  code: string,
  places: readonly Position[],
  modifiers: Readonly<Record<string, string>>,
  scale: number,
): Promise<GeoFeature[]> {
  if (!schemeOf(scheme)?.drawn || schemeOf(scheme)?.icons || !isSymbolCode(scheme, code) || !places.length) return [];
  const lib = await loaded();
  const xs = places.map(place => place[0]);
  const ys = places.map(place => place[1]);
  const box = `${Math.min(...xs) - 1},${Math.min(...ys) - 1},${Math.max(...xs) + 1},${Math.max(...ys) + 1}`;
  let said: string;
  try {
    said = String(
      lib.WebRenderer.RenderSymbol(
        code,
        code,
        '',
        idOf(code),
        places.map(([x, y]) => `${x},${y}`).join(' '),
        'clampToGround',
        scale,
        box,
        keysOf(lib, modifiers),
        new Map(),
        lib.WebRenderer.OUTPUT_FORMAT_GEOJSON,
      ),
    );
  } catch {
    return [];
  }
  let read: { features?: { geometry?: Their; properties?: Record<string, unknown> }[] };
  try {
    read = JSON.parse(said);
  } catch {
    return [];
  }
  return (read.features ?? []).flatMap((feature, at) =>
    feature.geometry
      ? partsOf(feature.geometry).map((geometry, part) => ({
          type: 'Feature' as const,
          id: `${at + 1}.${part + 1}`,
          geometry,
          properties: Object.fromEntries(
            Object.entries(feature.properties ?? {}).filter((entry): entry is [string, string | number | boolean] =>
              ['string', 'number', 'boolean'].includes(typeof entry[1]),
            ),
          ),
        }))
      : [],
  );
}

/** The symbols of a scheme whose name holds what was searched for, at most 200, as a picker lists them: each a friendly
    unit or graphic, present, as its code says. */
export async function symbolList(scheme: string, search: string): Promise<readonly SymbolInfo[]> {
  const known = schemeOf(scheme);
  if (!known?.drawn || !known.version) return [];
  const lib = await loaded();
  const lookup = lib.MSLookup.getInstance();
  const wanted = search.trim().toLowerCase();
  const found: SymbolInfo[] = [];
  for (const basic of lookup.getIDList(known.version)) {
    const info = lookup.getMSLInfo(basic, known.version);
    if (!info || (wanted && !info.getName().toLowerCase().includes(wanted))) continue;
    /* version, context reality, friend, symbol set, present, no headquarters, no amplifier, the entity, no modifiers */
    const code = `${String(known.version).padStart(2, '0')}03${basic.slice(0, 2)}0000${basic.slice(2)}0000`;
    const graphic = info.getGeometry() !== 'point' || info.getMaxPointCount() > 1;
    if (graphic && known.icons) continue;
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
    if (found.length >= 200) break;
  }
  return found;
}
