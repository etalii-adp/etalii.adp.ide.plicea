/* The elements of the periodic table as a structural formula needs them: their symbols in the order of their atomic
   numbers, their standard atomic weights (IUPAC, abridged to five figures, the mass number of the most stable isotope
   in brackets for those without one), the mass of their most common isotope where an exact mass asks for it, the
   valences an atom of them takes as drawn in organic chemistry, which say how many hydrogens an atom carries that are
   not drawn, and the colour an atom of them is labelled in (after the CPK colours most editors use). */
import { present } from '../../../../../core/platform/present';

/* the symbols, from hydrogen (1) to oganesson (118) */
export const SYMBOLS = [
  'H',
  'He',
  'Li',
  'Be',
  'B',
  'C',
  'N',
  'O',
  'F',
  'Ne',
  'Na',
  'Mg',
  'Al',
  'Si',
  'P',
  'S',
  'Cl',
  'Ar',
  'K',
  'Ca',
  'Sc',
  'Ti',
  'V',
  'Cr',
  'Mn',
  'Fe',
  'Co',
  'Ni',
  'Cu',
  'Zn',
  'Ga',
  'Ge',
  'As',
  'Se',
  'Br',
  'Kr',
  'Rb',
  'Sr',
  'Y',
  'Zr',
  'Nb',
  'Mo',
  'Tc',
  'Ru',
  'Rh',
  'Pd',
  'Ag',
  'Cd',
  'In',
  'Sn',
  'Sb',
  'Te',
  'I',
  'Xe',
  'Cs',
  'Ba',
  'La',
  'Ce',
  'Pr',
  'Nd',
  'Pm',
  'Sm',
  'Eu',
  'Gd',
  'Tb',
  'Dy',
  'Ho',
  'Er',
  'Tm',
  'Yb',
  'Lu',
  'Hf',
  'Ta',
  'W',
  'Re',
  'Os',
  'Ir',
  'Pt',
  'Au',
  'Hg',
  'Tl',
  'Pb',
  'Bi',
  'Po',
  'At',
  'Rn',
  'Fr',
  'Ra',
  'Ac',
  'Th',
  'Pa',
  'U',
  'Np',
  'Pu',
  'Am',
  'Cm',
  'Bk',
  'Cf',
  'Es',
  'Fm',
  'Md',
  'No',
  'Lr',
  'Rf',
  'Db',
  'Sg',
  'Bh',
  'Hs',
  'Mt',
  'Ds',
  'Rg',
  'Cn',
  'Nh',
  'Fl',
  'Mc',
  'Lv',
  'Ts',
  'Og',
] as const;

/* the standard atomic weights, in the order of the symbols */
const WEIGHTS = [
  1.008, 4.0026, 6.94, 9.0122, 10.81, 12.011, 14.007, 15.999, 18.998, 20.18, 22.99, 24.305, 26.982, 28.085, 30.974,
  32.06, 35.45, 39.95, 39.098, 40.078, 44.956, 47.867, 50.942, 51.996, 54.938, 55.845, 58.933, 58.693, 63.546, 65.38,
  69.723, 72.63, 74.922, 78.971, 79.904, 83.798, 85.468, 87.62, 88.906, 91.224, 92.906, 95.95, 98, 101.07, 102.91,
  106.42, 107.87, 112.41, 114.82, 118.71, 121.76, 127.6, 126.9, 131.29, 132.91, 137.33, 138.91, 140.12, 140.91, 144.24,
  145, 150.36, 151.96, 157.25, 158.93, 162.5, 164.93, 167.26, 168.93, 173.05, 174.97, 178.49, 180.95, 183.84, 186.21,
  190.23, 192.22, 195.08, 196.97, 200.59, 204.38, 207.2, 208.98, 209, 210, 222, 223, 226, 227, 232.04, 231.04, 238.03,
  237, 244, 243, 247, 247, 251, 252, 257, 258, 259, 266, 267, 268, 269, 270, 269, 278, 281, 282, 285, 286, 289, 290,
  293, 294, 294,
];

/* the mass of the most common isotope, for the exact (monoisotopic) mass; an element not named here counts with its
   atomic weight */
const MONOISOTOPIC: Readonly<Record<string, number>> = {
  H: 1.00782503,
  Li: 7.01600344,
  B: 11.00930536,
  C: 12,
  N: 14.003074,
  O: 15.99491462,
  F: 18.99840316,
  Na: 22.98976928,
  Mg: 23.9850417,
  Al: 26.98153853,
  Si: 27.97692653,
  P: 30.97376199,
  S: 31.97207117,
  Cl: 34.96885268,
  K: 38.96370649,
  Ca: 39.96259086,
  Fe: 55.93493633,
  Cu: 62.92959772,
  Zn: 63.92914201,
  Se: 79.9165218,
  Br: 78.9183376,
  Sn: 119.90220163,
  I: 126.9044719,
};

/* the valences an atom of an element takes, lowest first: the first that its bonds fit gives the hydrogens it carries
   besides them. Metals and the noble gases carry none, so they are not named. */
const VALENCES: Readonly<Record<string, readonly number[]>> = {
  H: [1],
  B: [3],
  C: [4],
  N: [3, 5],
  O: [2],
  F: [1],
  Si: [4],
  P: [3, 5],
  S: [2, 4, 6],
  Cl: [1, 3, 5, 7],
  Ge: [4],
  As: [3, 5],
  Se: [2, 4, 6],
  Br: [1, 3, 5, 7],
  Sb: [3, 5],
  Te: [2, 4, 6],
  I: [1, 3, 5, 7],
  At: [1],
};

/* the colours atoms are labelled in, by the CSS custom properties of Plicea's palette where one fits */
const COLOURS: Readonly<Record<string, string>> = {
  N: 'var(--blue)',
  O: 'var(--red)',
  F: 'var(--green)',
  Cl: 'var(--green)',
  Br: 'var(--orange)',
  I: 'var(--purple)',
  S: 'var(--yellow)',
  P: 'var(--orange)',
  B: 'var(--orange)',
  Si: 'var(--muted)',
};

export type ElementSymbol = (typeof SYMBOLS)[number];

/* the symbols of the elements, as written with a capital first and lowercase after it */
const BY_SYMBOL: ReadonlyMap<string, number> = new Map(SYMBOLS.map((symbol, at) => [symbol, at + 1]));

/** The atomic number of a symbol, 0 for one that names no element. */
export const atomicNumber = (symbol: string): number => BY_SYMBOL.get(symbol) ?? 0;
/** Whether a symbol names an element, written as the periodic table writes it. */
export const isElement = (symbol: string): boolean => BY_SYMBOL.has(symbol);
/** A symbol written in any case as the periodic table writes it (cl, CL: Cl), or undefined where it names none. */
export function symbolOf(written: string): string | undefined {
  const trimmed = written.trim();
  if (!trimmed) {
    return undefined;
  }
  const symbol = present(trimmed[0], 'trimmed[0]').toUpperCase() + trimmed.slice(1).toLowerCase();
  return BY_SYMBOL.has(symbol) ? symbol : undefined;
}
/** The standard atomic weight of an element. */
export const weightOf = (symbol: string): number => WEIGHTS[atomicNumber(symbol) - 1] ?? 0;
/** The mass of the most common isotope of an element, for an exact mass. */
export const monoisotopicOf = (symbol: string): number => MONOISOTOPIC[symbol] ?? weightOf(symbol);
/** The colour an atom of an element is labelled in; carbon and hydrogen in the colour of the text (--fg). */
export const colourOf = (symbol: string): string => COLOURS[symbol] ?? 'var(--fg)';

/* the elements of the p block from boron to fluorine, aluminium to chlorine and on, whose charged atoms take the
   valences of the element that has as many electrons (N+ as C, O- as F) */
const P_BLOCK = new Set([5, 6, 7, 8, 9, 13, 14, 15, 16, 17, 31, 32, 33, 34, 35, 49, 50, 51, 52, 53]);

/** The valences an atom of an element takes with its charge, lowest first; none for a metal or a noble gas, which
    carries no hydrogens it does not draw. */
export function valencesOf(symbol: string, charge = 0): readonly number[] {
  const number = atomicNumber(symbol);
  if (!charge) {
    return VALENCES[symbol] ?? [];
  }
  const like = number - charge;
  /* an atom of the p block with a charge takes the valences of the element with as many electrons, in its own row */
  if (P_BLOCK.has(number) && P_BLOCK.has(like) && Math.abs(like - number) <= 4) {
    const same = SYMBOLS[like - 1];
    if (same === 'B' && charge < 0) {
      return [4];
    }
    return same ? (VALENCES[same] ?? []) : [];
  }
  /* a charged carbon (C+, C-) takes three, a charged hydrogen none */
  if (symbol === 'C') {
    return [3];
  }
  return [];
}

/** Whether an element is one whose atoms are drawn as their symbol always (every element but carbon). */
export const labelled = (symbol: string): boolean => symbol !== 'C';

/* the elements a person picks most, in the order the Toolbox offers them */
export const COMMON = ['C', 'H', 'N', 'O', 'S', 'P', 'F', 'Cl', 'Br', 'I'] as const;

/* the rows of the periodic table as the dialog that picks an element draws them: each place a symbol or empty */
export const TABLE_ROWS: ReadonlyArray<ReadonlyArray<string | ''>> = [
  ['H', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'He'],
  ['Li', 'Be', '', '', '', '', '', '', '', '', '', '', 'B', 'C', 'N', 'O', 'F', 'Ne'],
  ['Na', 'Mg', '', '', '', '', '', '', '', '', '', '', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar'],
  ['K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr'],
  ['Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn', 'Sb', 'Te', 'I', 'Xe'],
  ['Cs', 'Ba', 'La', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn'],
  ['Fr', 'Ra', 'Ac', 'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds', 'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og'],
  ['', '', 'Ce', 'Pr', 'Nd', 'Pm', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb', 'Lu', '', ''],
  ['', '', 'Th', 'Pa', 'U', 'Np', 'Pu', 'Am', 'Cm', 'Bk', 'Cf', 'Es', 'Fm', 'Md', 'No', 'Lr', '', ''],
];
