/* The schemes a symbol code of NVG names (`<scheme>:<code>`, as app6d:10031000001211000000), which of them mil-sym-ts
   draws, and the form of a code of each, without the library (etalii.adp spec 117, FR-020, FR-024, research R2). The
   numeric codes of 20 digits of MIL-STD-2525D and E and of APP-6D and E carry their own version in their first two
   digits. The letter codes of 15 characters of APP-6B, MIL-STD-2525B and MIL-STD-2525C are drawn as the numeric code
   of the same symbol (legacy/convert.ts); those of APP-6A and APP-6C are read and kept, and not drawn. */
import { numericOf } from './legacy/convert';

export interface Scheme {
  readonly id: string;
  readonly label: string;
  readonly drawn: boolean;
  /* the version mil-sym-ts lists the symbols of the scheme by, where it draws them */
  readonly version?: number;
  /* the icons alone, without tactical graphics */
  readonly icons?: true;
  /* a scheme of letter codes of 15 characters, drawn as the numeric code of the same symbol */
  readonly letters?: true;
}
export const SCHEMES: readonly Scheme[] = [
  { id: '2525d', label: 'MIL-STD-2525D', drawn: true, version: 11 },
  { id: '2525e', label: 'MIL-STD-2525E', drawn: true, version: 15 },
  { id: 'app6d', label: 'APP-6D', drawn: true, version: 10 },
  { id: 'app6e', label: 'APP-6E (icons)', drawn: true, version: 16, icons: true },
  { id: '2525b', label: 'MIL-STD-2525B', drawn: true, letters: true },
  { id: '2525c', label: 'MIL-STD-2525C', drawn: true, letters: true },
  { id: 'app6a', label: 'APP-6A', drawn: false },
  { id: 'app6b', label: 'APP-6B', drawn: true, letters: true },
  { id: 'app6c', label: 'APP-6C', drawn: false },
];
/* the symbol sets a tool offers to write new symbols in, as its Settings say: the letter codes of APP-6B, or the numeric
   codes of APP-6D */
export const SYMBOL_SETS = [
  ['app6b', 'APP-6B (letter-based)'],
  ['app6d', 'APP-6D (numeric)'],
] as const;
export const DEFAULT_SYMBOL_SET = 'app6b';
export const schemes = (): readonly Scheme[] => SCHEMES;
export const schemeOf = (scheme: string): Scheme | undefined => SCHEMES.find(one => one.id === scheme.toLowerCase());

/* a numeric code of 20 digits, or 30 with the code of a country after it */
const NUMERIC = /^\d{20}(\d{10})?$/;
/* a letter code of 15 characters, where - and * stand for what is not said */
const LETTERS = /^[A-Za-z0-9*-]{15}$/;
/** Whether a code has the form of a code of its scheme; a scheme this list does not know takes any code that is not
    empty, as NVG does. */
export function isSymbolCode(scheme: string, code: string): boolean {
  const known = schemeOf(scheme);
  if (!known) {
    return /^[a-zA-Z0-9]+$/.test(scheme) && code.length > 0;
  }
  return known.drawn && !known.letters ? NUMERIC.test(code) : LETTERS.test(code);
}
/** The numeric code of 20 digits a code is drawn with: itself without a country's code after it, or the numeric code
    of the same symbol for a letter code; nothing where its scheme is not drawn, its code is not one of its scheme, or
    the symbol of a letter code is none that is known. */
export function drawnCode(scheme: string, code: string): string | undefined {
  const known = schemeOf(scheme);
  if (!known?.drawn || !isSymbolCode(scheme, code)) {
    return undefined;
  }
  return known.letters ? numericOf(code)?.code : code.slice(0, 20);
}
