/* What mil-sym-ts knows of the symbols of a scheme, for a tool to offer them (Peter, 2026-12-14): every symbol a tool
   can place, in groups by what it is (land units, equipment, installations, air, sea, tactical graphics, METOC, ...),
   each with whether it is a single point or a tactical graphic of several, and how many places it takes; and what a
   part of a code can be where that depends on the symbols: a function ID of a letter code, an entity, a sector
   modifier and a country of a numeric code. Everything is looked up in mil-sym-ts, loaded the first time it is asked. */
import { C_NAMES } from '../legacy/names';
import { C_TO_D } from '../legacy/table';
import { numericOf } from '../legacy/convert';
import { DIMENSIONS, SYMBOL_SET_NAMES, type Option } from '../codes';
import { schemeOf } from '../symbols';
import { knownCode, loaded, shapeOfRule, type GraphicShape, type Library } from './draw';
import { perhaps, present } from '../../../../../core/platform/present';

/* how a symbol is placed: at one place, along a line of places or around an area */
export type Geometry = 'point' | 'line' | 'area';
export type { GraphicShape };
export interface CatalogueSymbol {
  /* the code a symbol of the scheme is written with: a friend that is present, without modifiers */
  readonly code: string;
  readonly name: string;
  /* where it is in the standard, as "Land Unit / Movement and Maneuver" */
  readonly path: string;
  /* the group a Toolbox shows it in */
  readonly group: string;
  readonly geometry: Geometry;
  /* how many places it takes, at least and at most (1 and 1 for an icon) */
  readonly min: number;
  readonly max: number;
  /* how it is measured, where it is a graphic drawn by measures */
  readonly shape?: GraphicShape;
}

const geometryOf = (said: string): Geometry =>
  /line/i.test(said) ? 'line' : /area|polygon/i.test(said) ? 'area' : 'point';
const named = (options: readonly Option[], value: string): string =>
  options.find(one => one[0] === value)?.[1] ?? value;

/* the group of a letter code, by its scheme, its dimension and, on the ground, the first letter of its function */
function letterGroup(scheme: string, dimension: string, fn: string): string {
  switch (scheme) {
    case 'S':
      if (dimension === 'G') {
        return fn.startsWith('E') ? 'Land equipment' : fn.startsWith('I') ? 'Installations' : 'Land units';
      }
      return named(DIMENSIONS.S ?? [], dimension);
    case 'G':
      return `Tactical graphics: ${named(DIMENSIONS.G ?? [], dimension).toLowerCase()}`;
    case 'W':
      return 'METOC';
    case 'I':
      return 'Signals intelligence';
    case 'O':
      return 'Stability operations';
    case 'E':
      return 'Emergency management';
    default:
      return 'Other';
  }
}
/* the group of a numeric code, by its symbol set */
const numericGroup = (set: string): string =>
  set === '25' ? 'Tactical graphics (control measures)' : named(SYMBOL_SET_NAMES, set);

const pathOf = (
  lib: Library,
  id: string,
): { name: string; path: string; geometry: Geometry; min: number; max: number; shape?: GraphicShape } | undefined => {
  const info = perhaps(lib.MSLookup.getInstance().getMSLInfo(id));
  if (!info) {
    return undefined;
  }
  const shape = shapeOfRule(lib, info.getDrawRule());
  return {
    name: info.getName(),
    path: info.getPath().replace(/(?<![\s/])[\s/]+$/, ''),
    geometry: geometryOf(info.getGeometry()),
    min: Math.max(1, info.getMinPointCount()),
    max: Math.max(1, Math.min(info.getMaxPointCount(), 1000)),
    ...(shape ? { shape } : {}),
  };
};

/* the letter code of a key of the table, a friend that is present; METOC has a category there instead, left open */
const letterOfKey = (key: string): string =>
  key.startsWith('W') ? `W-${key[2]}-${key.slice(4)}-----` : `${key[0]}F${key[2]}P${key.slice(4)}-----`;

const catalogues = new Map<string, Promise<readonly CatalogueSymbol[]>>();
/** Every symbol of a scheme mil-sym-ts draws, in the order of the standard, each in its group: for a scheme of letter
    codes the codes the table of legacy/ knows, for a numeric one the symbols of its version. A scheme of icons alone
    leaves the tactical graphics out. */
export function symbolCatalogue(scheme: string): Promise<readonly CatalogueSymbol[]> {
  const known = schemeOf(scheme);
  if (!known?.drawn) {
    return Promise.resolve([]);
  }
  let made = catalogues.get(known.id);
  if (!made) {
    made = loaded().then(lib =>
      known.letters ? letterCatalogue(lib) : numericCatalogue(lib, known.version ?? 10, !!known.icons),
    );
    catalogues.set(known.id, made);
  }
  return made;
}
function letterCatalogue(lib: Library): readonly CatalogueSymbol[] {
  const found: CatalogueSymbol[] = [];
  for (const key of Object.keys(C_TO_D)) {
    const code = letterOfKey(key);
    const numeric = numericOf(code);
    const id = numeric && knownCode(lib, numeric.code);
    const info = id ? pathOf(lib, id) : undefined;
    if (!info) {
      continue;
    }
    /* named as Esri's table names it, which says what the letter code itself is where mil-sym-ts knows only the
       symbol it is a kind of */
    const parts = (C_NAMES[key] ?? '').split(' : ').filter(Boolean);
    const name = parts.at(-1) ?? info.name;
    const path = parts.length > 1 ? parts.slice(0, -1).join(' / ') : info.path;
    found.push({
      code,
      ...info,
      name,
      path,
      group: letterGroup(present(key[0], 'key[0]'), present(key[2], 'key[2]'), key.slice(4)),
    });
  }
  return found;
}
function numericCatalogue(lib: Library, version: number, icons: boolean): readonly CatalogueSymbol[] {
  const lookup = lib.MSLookup.getInstance();
  const found: CatalogueSymbol[] = [];
  const prefix = String(version).padStart(2, '0');
  for (const basic of lookup.getIDList(version)) {
    const set = basic.slice(0, 2);
    const code = `${prefix}03${set}0000${basic.slice(2)}0000`;
    const info = pathOf(lib, code);
    if (!info || (icons && (info.geometry !== 'point' || info.max > 1))) {
      continue;
    }
    /* the heading of a symbol set (its entity all zeros) names the set, and is no symbol */
    if (/^0{6}$/.test(basic.slice(2))) {
      continue;
    }
    found.push({ code, ...info, group: numericGroup(set) });
  }
  return found;
}

/** The function IDs a letter code of a coding scheme and dimension can have, as mil-sym-ts names the symbols they
    make, each as its six characters and its name. */
export async function functionChoices(scheme: string, dimension: string): Promise<readonly Option[]> {
  const all = await symbolCatalogue('app6b');
  const wanted = scheme.toUpperCase();
  const dim = dimension.toUpperCase();
  return all
    .filter(one => one.code.startsWith(wanted) && one.code[2] === dim)
    .map(
      one =>
        [one.code.slice(4, 10), `${one.path ? `${one.path} / ` : ''}${one.name} (${one.code.slice(4, 10)})`] as const,
    );
}

/** The entities of a symbol set of a numeric scheme, each as its six digits and its name with where it is. */
export async function entityChoices(scheme: string, set: string): Promise<readonly Option[]> {
  const all = await symbolCatalogue(scheme);
  return all
    .filter(one => one.code.slice(4, 6) === set)
    .map(
      one =>
        [one.code.slice(10, 16), `${one.path ? `${one.path} / ` : ''}${one.name} (${one.code.slice(10, 16)})`] as const,
    );
}

/** The sector modifiers (1 or 2) of a symbol set of a numeric scheme, each as its two digits and its name. */
export async function modifierChoices(scheme: string, set: string, sector: 1 | 2): Promise<readonly Option[]> {
  const version = schemeOf(scheme)?.version;
  if (!version) {
    return [];
  }
  const lib = await loaded();
  let list: string[][] = [];
  try {
    list = lib.SectorModUtils.getInstance().getSectorModList(version, Number(set), sector);
  } catch {
    list = [];
  }
  const options = list
    .filter(one => one[0] && one[1])
    .map(one => [present(one[0], 'one[0]'), present(one[1], 'one[1]')] as const);
  return options.some(one => one[0] === '00') ? options : [['00', 'None'], ...options];
}

let numericCountries: Promise<readonly Option[]> | undefined;
/** The countries of a numeric code, each as its three digits and its three letters, as mil-sym-ts's GENC list knows
    them. */
export function countryChoices(): Promise<readonly Option[]> {
  return (numericCountries ??= loaded().then(lib => {
    const genc = lib.GENCLookup.getInstance();
    const found: Option[] = [['000', 'None']];
    for (let n = 1; n < 1000; n++) {
      const digits = String(n).padStart(3, '0');
      let letters = '';
      try {
        letters = perhaps(genc.get3CharCode(digits)) ?? '';
      } catch {
        letters = '';
      }
      if (letters) {
        found.push([digits, `${letters} (${digits})`]);
      }
    }
    return found;
  }));
}

let letterCountries: Promise<readonly Option[]> | undefined;
/** The countries by their three letters (as the country modifier, AS, holds them), each named as it is in English,
    with its letters, and found by either. */
export function countryLetterChoices(): Promise<readonly Option[]> {
  return (letterCountries ??= countryChoices().then(numeric => {
    let names: Intl.DisplayNames | undefined;
    try {
      names = new Intl.DisplayNames(['en'], { type: 'region' });
    } catch {
      names = undefined;
    }
    const found: Option[] = [['', 'Not said']];
    for (const [digits, label] of numeric) {
      const letters = label.slice(0, 3);
      if (digits === '000' || !/^[A-Z]{3}$/.test(letters)) {
        continue;
      }
      let name: string | undefined;
      try {
        name = names?.of(digits);
      } catch {
        name = undefined;
      }
      found.push([letters, name && name !== digits ? `${name} (${letters})` : letters]);
    }
    return found;
  }));
}

/** Whether mil-sym-ts knows the symbol of a code exactly: a letter code the table knows, or a numeric code whose
    symbol set and entity it knows. */
export async function symbolKnown(scheme: string, code: string): Promise<boolean> {
  const known = schemeOf(scheme);
  if (!known?.drawn) {
    return false;
  }
  if (known.letters) {
    const converted = numericOf(code);
    if (!converted?.exact) {
      return false;
    }
    const lib = await loaded();
    return !!knownCode(lib, converted.code);
  }
  const lib = await loaded();
  return !!lib.MSLookup.getInstance().getMSLInfo(code.slice(0, 20));
}
