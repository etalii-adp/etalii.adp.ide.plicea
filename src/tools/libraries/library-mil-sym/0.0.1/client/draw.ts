/* Symbols drawn by mil-sym-ts (@armyc2.c5isr.renderer/mil-sym-ts-web, Apache-2.0), which is loaded the first time a
   page asks for one: its 9 MB stay out of every page until a tool draws a symbol (etalii.adp spec 117, FR-025). What a
   symbol is comes from its lookup, an icon as SVG from its icon renderer, and a tactical graphic as GeoJSON from its web
   renderer, on the places the tool gives it. */
import type * as MilSym from '@armyc2.c5isr.renderer/mil-sym-ts-web';
import { perhaps } from '../../../../../core/platform/present';
import { drawnCode, schemeOf } from '../symbols';
import { ANCHOR_POINTS } from '../anchor-points';
import { fieldsOf } from '../../../../../core/platform/fields';
import { ignored } from '../../../../../core/log';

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
export function idOf(lib: Library, scheme: string, code: string): string | undefined {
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

export const keysOf = (lib: Library, modifiers: Readonly<Record<string, string>>): Map<string, string> => {
  const map = new Map<string, string>();
  for (const [letter, value] of Object.entries(modifiers)) {
    let key = '';
    try {
      key = lib.Modifiers.getModifierKey(letter) ?? '';
    } catch (error) {
      /* a modifier the library does not know of is not drawn */ ignored('library-mil-sym/draw')(error);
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
export const OBSTACLE_GREEN = '#00FF00';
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
  const rules = fieldsOf(lib.DrawRules);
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
