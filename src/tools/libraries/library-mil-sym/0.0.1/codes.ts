/* The parts of a symbol code, as the Properties of a tool show and change each of them (Peter, 2026-12-14: coding
   scheme, affiliation, battle dimension, status, function ID, symbol modifier, country and order of battle), for the
   letter codes of 15 characters of APP-6B and MIL-STD-2525B and C, and for the numeric codes of 20 digits of APP-6D and
   MIL-STD-2525D and E. What each part can be is listed here where the standards fix it; what depends on the symbols
   themselves (a function, an entity, a sector modifier, a country of 2525D) comes from mil-sym-ts on a page
   (client/lookups.ts). Nothing here loads mil-sym-ts, so both sides may use it. */
import { C_TO_D } from './legacy/table';

export type Option = readonly [value: string, label: string];

/* One part of a code: where it is (from, 0-based, and how many characters), what it is called, and what it can be;
   options undefined where they come from the symbols (lookups.ts) and are found by a search. */
export interface CodePart {
  readonly id: string;
  readonly label: string;
  readonly from: number;
  readonly length: number;
  readonly options?: readonly Option[];
  /* the options are many and are found by typing (functions, entities, countries) */
  readonly sought?: true;
}

/* ---- letter codes (APP-6B, MIL-STD-2525B and C) ---- */

export const CODING_SCHEMES: readonly Option[] = [
  ['S', 'Warfighting'],
  ['G', 'Tactical graphics'],
  ['W', 'Meteorological and oceanographic (METOC)'],
  ['I', 'Signals intelligence (SIGINT)'],
  ['O', 'Stability operations'],
  ['E', 'Emergency management'],
];
export const AFFILIATIONS: readonly Option[] = [
  ['P', 'Pending'],
  ['U', 'Unknown'],
  ['A', 'Assumed friend'],
  ['F', 'Friend'],
  ['N', 'Neutral'],
  ['S', 'Suspect'],
  ['H', 'Hostile'],
  ['G', 'Exercise pending'],
  ['W', 'Exercise unknown'],
  ['M', 'Exercise assumed friend'],
  ['D', 'Exercise friend'],
  ['L', 'Exercise neutral'],
  ['J', 'Joker'],
  ['K', 'Faker'],
];
/* the battle dimension, or the category, of each coding scheme */
export const DIMENSIONS: Readonly<Record<string, readonly Option[]>> = {
  S: [
    ['P', 'Space'],
    ['A', 'Air'],
    ['G', 'Ground'],
    ['S', 'Sea surface'],
    ['U', 'Sea subsurface'],
    ['F', 'Special operations forces (SOF)'],
    ['X', 'Other'],
  ],
  G: [
    ['T', 'Tasks'],
    ['G', 'Command and control and general manoeuvre'],
    ['M', 'Mobility and survivability'],
    ['F', 'Fire support'],
    ['S', 'Combat service support'],
    ['O', 'Other'],
  ],
  W: [
    ['S', 'Static'],
    ['D', 'Dynamic'],
  ],
  I: [
    ['P', 'Space'],
    ['A', 'Air'],
    ['G', 'Ground'],
    ['S', 'Sea surface'],
    ['U', 'Sea subsurface'],
  ],
  O: [
    ['V', 'Violent activities'],
    ['L', 'Locations'],
    ['O', 'Operations'],
    ['I', 'Items'],
    ['P', 'Individual'],
    ['G', 'Non-military group or organization'],
    ['R', 'Rape'],
  ],
  E: [
    ['I', 'Incidents'],
    ['N', 'Natural events'],
    ['O', 'Operations'],
    ['F', 'Infrastructure'],
  ],
};
/* the category of a METOC code, which character 2 holds where other schemes hold the affiliation */
export const METOC_CATEGORIES: readonly Option[] = [
  ['A', 'Atmospheric'],
  ['O', 'Oceanographic'],
  ['S', 'Space'],
];
const PLANNED_PRESENT: readonly Option[] = [
  ['P', 'Present'],
  ['A', 'Anticipated or planned'],
];
export const STATUSES_OF: Readonly<Record<string, readonly Option[]>> = {
  S: [
    ...PLANNED_PRESENT,
    ['C', 'Present, fully capable'],
    ['D', 'Present, damaged'],
    ['X', 'Present, destroyed'],
    ['F', 'Present, full to capacity'],
  ],
};
export const statusesOf = (scheme: string): readonly Option[] => STATUSES_OF[scheme] ?? PLANNED_PRESENT;
/* character 11: headquarters, task force, feint or dummy, an installation, mobility or a towed array */
export const SYMBOL_MODIFIERS: readonly Option[] = [
  ['-', 'None'],
  ['A', 'Headquarters'],
  ['B', 'Task force headquarters'],
  ['C', 'Feint or dummy headquarters'],
  ['D', 'Feint or dummy task force headquarters'],
  ['E', 'Task force'],
  ['F', 'Feint or dummy'],
  ['G', 'Feint or dummy task force'],
  ['H', 'Installation'],
  ['M', 'Mobility'],
  ['N', 'Towed array'],
];
export const ECHELONS: readonly Option[] = [
  ['-', 'None'],
  ['A', 'Team or crew'],
  ['B', 'Squad'],
  ['C', 'Section'],
  ['D', 'Platoon or detachment'],
  ['E', 'Company, battery or troop'],
  ['F', 'Battalion or squadron'],
  ['G', 'Regiment or group'],
  ['H', 'Brigade'],
  ['I', 'Division'],
  ['J', 'Corps'],
  ['K', 'Army'],
  ['L', 'Army group or front'],
  ['M', 'Region'],
  ['N', 'Command'],
];
export const MOBILITIES: readonly Option[] = [
  ['O', 'Wheeled, limited cross country'],
  ['P', 'Wheeled, cross country'],
  ['Q', 'Tracked'],
  ['R', 'Wheeled and tracked'],
  ['S', 'Towed'],
  ['T', 'Rail'],
  ['U', 'Over the snow'],
  ['V', 'Sled'],
  ['W', 'Pack animals'],
  ['X', 'Barge'],
  ['Y', 'Amphibious'],
];
export const TOWED_ARRAYS: readonly Option[] = [
  ['S', 'Short towed array'],
  ['L', 'Long towed array'],
];
/* what character 12 can be after character 11 */
export const echelonsAfter = (eleven: string): readonly Option[] =>
  eleven === 'M' ? MOBILITIES : eleven === 'N' ? TOWED_ARRAYS : eleven === 'H' ? [['-', 'None']] : ECHELONS;
export const ORDERS_OF_BATTLE: readonly Option[] = [
  ['-', 'None'],
  ['A', 'Air'],
  ['E', 'Electronic'],
  ['C', 'Civilian'],
  ['G', 'Ground'],
  ['N', 'Maritime'],
  ['S', 'Strategic force related'],
];

/* the countries of a letter code: two letters as ISO 3166 has them, named in English where the platform knows them */
let countries: readonly Option[] | undefined;
/* The countries by their letter codes, with their names in the page's language, made once. */
export function letterCountries(): readonly Option[] {
  if (countries) {
    return countries;
  }
  const named: Option[] = [['--', 'None']];
  let names: Intl.DisplayNames | undefined;
  try {
    names = new Intl.DisplayNames(['en'], { type: 'region' });
  } catch {
    names = undefined;
  }
  const A = 'A'.charCodeAt(0);
  for (let one = 0; one < 26; one++) {
    for (let two = 0; two < 26; two++) {
      const code = String.fromCharCode(A + one, A + two);
      let name: string | undefined;
      try {
        name = names?.of(code);
      } catch {
        name = undefined;
      }
      if (name && name !== code && !/unknown/i.test(name)) {
        named.push([code, `${name} (${code})`]);
      }
    }
  }
  return (countries = named);
}

/** The parts of a letter code of a coding scheme, in their order, with what each can be; the function ID is found
    among the symbols of the scheme and dimension (lookups.ts). */
export function letterParts(code: string): readonly CodePart[] {
  const scheme = (code[0] ?? 'S').toUpperCase();
  const parts: CodePart[] = [{ id: 'scheme', label: 'Coding scheme', from: 0, length: 1, options: CODING_SCHEMES }];
  if (scheme === 'W') {
    parts.push(
      { id: 'category', label: 'Category', from: 1, length: 1, options: METOC_CATEGORIES },
      { id: 'dimension', label: 'Static or dynamic', from: 2, length: 1, options: DIMENSIONS.W ?? [] },
    );
  } else {
    parts.push(
      { id: 'affiliation', label: 'Affiliation', from: 1, length: 1, options: AFFILIATIONS },
      {
        id: 'dimension',
        label: scheme === 'S' || scheme === 'I' ? 'Battle dimension' : 'Category',
        from: 2,
        length: 1,
        options: DIMENSIONS[scheme] ?? [],
      },
      { id: 'status', label: 'Status', from: 3, length: 1, options: statusesOf(scheme) },
    );
  }
  parts.push({ id: 'function', label: 'Function ID', from: 4, length: 6, sought: true });
  if (scheme === 'S' || scheme === 'O' || scheme === 'E' || scheme === 'I') {
    const eleven = (code[10] ?? '-').toUpperCase();
    parts.push(
      { id: 'modifier', label: 'Symbol modifier', from: 10, length: 1, options: SYMBOL_MODIFIERS },
      {
        id: 'echelon',
        label: eleven === 'M' ? 'Mobility' : eleven === 'N' ? 'Towed array' : 'Echelon',
        from: 11,
        length: 1,
        options: echelonsAfter(eleven),
      },
    );
  }
  if (scheme !== 'W') {
    parts.push(
      { id: 'country', label: 'Country code', from: 12, length: 2, options: letterCountries(), sought: true },
      { id: 'order', label: 'Order of battle', from: 14, length: 1, options: ORDERS_OF_BATTLE },
    );
  }
  return parts;
}

/* ---- numeric codes (APP-6D, MIL-STD-2525D and E) ---- */

export const CONTEXTS: readonly Option[] = [
  ['0', 'Reality'],
  ['1', 'Exercise'],
  ['2', 'Simulation'],
];
export const IDENTITIES: readonly Option[] = [
  ['0', 'Pending'],
  ['1', 'Unknown'],
  ['2', 'Assumed friend'],
  ['3', 'Friend'],
  ['4', 'Neutral'],
  ['5', 'Suspect or joker'],
  ['6', 'Hostile or faker'],
];
export const SYMBOL_SET_NAMES: readonly Option[] = [
  ['01', 'Air'],
  ['02', 'Air missile'],
  ['05', 'Space'],
  ['06', 'Space missile'],
  ['10', 'Land unit'],
  ['11', 'Land civilian unit or organization'],
  ['15', 'Land equipment'],
  ['20', 'Land installation'],
  ['25', 'Control measure'],
  ['27', 'Dismounted individual'],
  ['30', 'Sea surface'],
  ['35', 'Sea subsurface'],
  ['36', 'Mine warfare'],
  ['40', 'Activity or event'],
  ['45', 'Atmospheric'],
  ['46', 'Oceanographic'],
  ['47', 'Meteorological space'],
  ['50', 'Signals intelligence, space'],
  ['51', 'Signals intelligence, air'],
  ['52', 'Signals intelligence, land'],
  ['53', 'Signals intelligence, surface'],
  ['54', 'Signals intelligence, subsurface'],
  ['60', 'Cyberspace'],
];
export const NUMERIC_STATUSES: readonly Option[] = [
  ['0', 'Present'],
  ['1', 'Planned or anticipated'],
  ['2', 'Present, fully capable'],
  ['3', 'Present, damaged'],
  ['4', 'Present, destroyed'],
  ['5', 'Present, full to capacity'],
];
export const HQ_TF_DUMMY: readonly Option[] = [
  ['0', 'None'],
  ['1', 'Feint or dummy'],
  ['2', 'Headquarters'],
  ['3', 'Feint or dummy headquarters'],
  ['4', 'Task force'],
  ['5', 'Feint or dummy task force'],
  ['6', 'Task force headquarters'],
  ['7', 'Feint or dummy task force headquarters'],
];
export const AMPLIFIERS: readonly Option[] = [
  ['00', 'None'],
  ['11', 'Team or crew'],
  ['12', 'Squad'],
  ['13', 'Section'],
  ['14', 'Platoon or detachment'],
  ['15', 'Company, battery or troop'],
  ['16', 'Battalion or squadron'],
  ['17', 'Regiment or group'],
  ['18', 'Brigade'],
  ['21', 'Division'],
  ['22', 'Corps'],
  ['23', 'Army'],
  ['24', 'Army group or front'],
  ['25', 'Region or theater'],
  ['26', 'Command'],
  ['31', 'Wheeled, limited cross country'],
  ['32', 'Wheeled, cross country'],
  ['33', 'Tracked'],
  ['34', 'Wheeled and tracked'],
  ['35', 'Towed'],
  ['36', 'Rail'],
  ['37', 'Pack animals'],
  ['41', 'Over the snow'],
  ['42', 'Sled'],
  ['51', 'Barge'],
  ['52', 'Amphibious'],
  ['61', 'Short towed array'],
  ['62', 'Long towed array'],
];

/** The parts of a numeric code, in their order; the entity, its modifiers and the country are found among what
    mil-sym-ts knows of the symbol set (lookups.ts). */
export function numericParts(): readonly CodePart[] {
  return [
    { id: 'context', label: 'Context', from: 2, length: 1, options: CONTEXTS },
    { id: 'identity', label: 'Standard identity', from: 3, length: 1, options: IDENTITIES },
    { id: 'set', label: 'Symbol set', from: 4, length: 2, options: SYMBOL_SET_NAMES },
    { id: 'status', label: 'Status', from: 6, length: 1, options: NUMERIC_STATUSES },
    { id: 'hq', label: 'Headquarters, task force, dummy', from: 7, length: 1, options: HQ_TF_DUMMY },
    { id: 'amplifier', label: 'Echelon or mobility', from: 8, length: 2, options: AMPLIFIERS },
    { id: 'entity', label: 'Entity', from: 10, length: 6, sought: true },
    { id: 'modifier1', label: 'Sector 1 modifier', from: 16, length: 2, sought: true },
    { id: 'modifier2', label: 'Sector 2 modifier', from: 18, length: 2, sought: true },
    { id: 'country', label: 'Country code', from: 27, length: 3, sought: true },
  ];
}

/** The parts of a code of a scheme: letter codes and numeric codes; none for a scheme whose codes are neither. */
export function partsOf(letters: boolean, code: string): readonly CodePart[] {
  return letters ? letterParts(code) : numericParts();
}
/** What a part of a code holds. */
export const partOf = (code: string, part: CodePart): string => code.slice(part.from, part.from + part.length);
/** A code with a part set to a value; a numeric code that is too short for the part (the country) is lengthened. */
export function withPart(code: string, part: CodePart, value: string, letters: boolean): string {
  const filler = letters ? '-' : '0';
  const padded = code.padEnd(part.from, filler);
  const put = value.padEnd(part.length, filler).slice(0, part.length);
  const made = padded.slice(0, part.from) + put + padded.slice(part.from + part.length);
  /* a numeric code is 20 digits, or 30 with a country; a country of none takes the 10 off again */
  if (!letters && part.id === 'country' && /^0+$/.test(put)) {
    return made.slice(0, 20);
  }
  if (!letters && part.id === 'country') {
    return made.padEnd(30, '0').slice(0, 30);
  }
  return letters ? made.toUpperCase().slice(0, 15) : made;
}

/** The function IDs a letter code can have in its scheme and dimension, as the table of legacy/ knows them, each by
    its six characters with the code it makes as a friend that is present. */
export function functionsOf(scheme: string, dimension: string): ReadonlyArray<{ fn: string; key: string }> {
  const prefix = `${scheme.toUpperCase()}-${dimension.toUpperCase()}-`;
  return Object.keys(C_TO_D)
    .filter(key => key.startsWith(prefix))
    .map(key => ({ fn: key.slice(4), key }));
}
/** Whether the table knows the function of a letter code exactly. */
export const knownFunction = (code: string): boolean =>
  !!C_TO_D[
    `${(code[0] ?? '').toUpperCase()}-${(code[2] ?? '').toUpperCase()}-${code.slice(4, 10).toUpperCase().replaceAll('*', '-')}`
  ];
