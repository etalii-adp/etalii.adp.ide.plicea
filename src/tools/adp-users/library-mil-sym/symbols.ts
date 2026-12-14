/* The schemes a symbol code of NVG names (`<scheme>:<code>`, as app6d:10031000001211000000), which of them mil-sym-ts
   draws, and the form of a code of each, without the library (etalii.adp spec 117, FR-020, FR-024, research R2). The
   numeric codes of MIL-STD-2525 D and E and of APP-6 D and E carry their own version in their first two digits; the
   letter codes of the older standards are read and kept, and not drawn. */
export interface Scheme {
  readonly id: string;
  readonly label: string;
  readonly drawn: boolean;
  /* the version mil-sym-ts lists the symbols of the scheme by, where it draws them */
  readonly version?: number;
  /* the icons alone, without tactical graphics */
  readonly icons?: true;
}
export const SCHEMES: readonly Scheme[] = [
  { id: '2525d', label: 'MIL-STD-2525 D', drawn: true, version: 11 },
  { id: '2525e', label: 'MIL-STD-2525 E', drawn: true, version: 15 },
  { id: 'app6d', label: 'APP-6 D', drawn: true, version: 10 },
  { id: 'app6e', label: 'APP-6 E (icons)', drawn: true, version: 16, icons: true },
  { id: '2525b', label: 'MIL-STD-2525 B', drawn: false },
  { id: '2525c', label: 'MIL-STD-2525 C', drawn: false },
  { id: 'app6a', label: 'APP-6 A', drawn: false },
  { id: 'app6b', label: 'APP-6 B', drawn: false },
  { id: 'app6c', label: 'APP-6 C', drawn: false },
];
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
  if (!known) return /^[a-zA-Z0-9]+$/.test(scheme) && code.length > 0;
  return known.drawn ? NUMERIC.test(code) : LETTERS.test(code);
}
