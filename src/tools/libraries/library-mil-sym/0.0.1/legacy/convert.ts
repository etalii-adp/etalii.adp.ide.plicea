/* A letter code of 15 characters, as MIL-STD-2525C and APP-6B write a symbol (SFGPUCI----D---), as the numeric code of
   20 digits that MIL-STD-2525D and APP-6D write it with and mil-sym-ts draws (10031000001211000000). The symbol itself,
   its set, entity and modifiers, comes from Esri's table (table.ts, from All_ID_Mapping_Latest.csv); what the other characters say is the same in both
   standards and is put in its place here:

   character   1        2            3          4       5-10      11                12          13-14    15
   letters     scheme   affiliation  dimension  status  function  HQ, TF, dummy,    echelon or  country  order of
                                                                  mobility          mobility             battle
   digits      1-2 version, 3 context, 4 identity, 5-6 set, 7 status, 8 HQ/TF/dummy, 9-10 echelon or mobility,
               11-16 entity, 17-18 modifier 1, 19-20 modifier 2

   A symbol the table does not know is drawn as the nearest one it does, a function letter at a time from the end, and
   said to be so; a code without one is not drawn. */
import { C_TO_D } from './table';
import { present } from '../../../../../core/platform/present';

/* the version of the numeric code: MIL-STD-2525D and APP-6D both write 10, as mil-sym-ts reads them */
const VERSION = '10';

/* affiliation: the context (reality or exercise) and the standard identity */
const AFFILIATIONS: Readonly<Record<string, string>> = {
  P: '00',
  U: '01',
  A: '02',
  F: '03',
  N: '04',
  S: '05',
  H: '06',
  G: '10',
  W: '11',
  M: '12',
  D: '13',
  L: '14',
  J: '15',
  K: '16',
};
/* status: present, planned, fully capable, damaged, destroyed, full to capacity */
const STATUSES: Readonly<Record<string, string>> = { P: '0', A: '1', C: '2', D: '3', X: '4', F: '5' };
/* character 11 as headquarters, task force and feint or dummy */
const HQ_TF_DUMMY: Readonly<Record<string, string>> = { F: '1', A: '2', C: '3', E: '4', G: '5', B: '6', D: '7' };
/* character 12 as the echelon, where character 11 is none of mobility, towed array or installation */
const ECHELONS: Readonly<Record<string, string>> = {
  A: '11',
  B: '12',
  C: '13',
  D: '14',
  E: '15',
  F: '16',
  G: '17',
  H: '18',
  I: '21',
  J: '22',
  K: '23',
  L: '24',
  M: '25',
  N: '26',
};
/* character 12 as mobility (character 11 is M) and as a towed array (character 11 is N) */
const MOBILITY: Readonly<Record<string, string>> = {
  O: '31',
  P: '32',
  Q: '33',
  R: '34',
  S: '35',
  T: '36',
  U: '37',
  V: '38',
  W: '41',
  X: '42',
  Y: '43',
};
const TOWED: Readonly<Record<string, string>> = { S: '51', L: '52' };

export interface Converted {
  /* the numeric code of 20 digits */
  readonly code: string;
  /* whether the table knew the symbol itself, or only one it is a kind of */
  readonly exact: boolean;
}

/* the symbol of a code as the table knows it, and else the nearest one it is a kind of */
function symbolOf(letters: string): { digits: string; exact: boolean } | undefined {
  const scheme = present(letters[0], 'letters[0]');
  const dimension = present(letters[2], 'letters[2]');
  let fn = letters.slice(4, 10).replaceAll('*', '-');
  for (let exact = true; ; exact = false) {
    const digits = C_TO_D[`${scheme}-${dimension}-${fn}`];
    if (digits) {
      return { digits, exact };
    }
    const last = fn.search(/(?<!-)-*$/) - 1;
    if (last < 0) {
      return undefined;
    }
    fn = fn.slice(0, last) + '-'.repeat(fn.length - last);
  }
}

/** The numeric code a letter code of 15 characters is drawn as, or nothing where it is no such code or its symbol is
    none the table knows. */
export function numericOf(code: string): Converted | undefined {
  const letters = code.toUpperCase();
  if (!/^[A-Z0-9*-]{15}$/.test(letters)) {
    return undefined;
  }
  const symbol = symbolOf(letters);
  if (!symbol) {
    return undefined;
  }
  const identity = AFFILIATIONS[present(letters[1], 'letters[1]')] ?? '01';
  const status = STATUSES[present(letters[3], 'letters[3]')] ?? '0';
  const eleven = present(letters[10], 'letters[10]');
  const twelve = present(letters[11], 'letters[11]');
  const hq = HQ_TF_DUMMY[eleven] ?? '0';
  const amplifier =
    eleven === 'M' ? (MOBILITY[twelve] ?? '00') : eleven === 'N' ? (TOWED[twelve] ?? '00') : (ECHELONS[twelve] ?? '00');
  const set = symbol.digits.slice(0, 2);
  const rest = symbol.digits.slice(2);
  return { code: `${VERSION}${identity}${set}${status}${hq}${amplifier}${rest}`, exact: symbol.exact };
}

/** The letter codes the table knows, each a friend that is present, with the numeric code it is drawn as: what a picker
    of a letter-based symbol set lists. */
export function letterCodes(): ReadonlyArray<{ letters: string; numeric: string }> {
  return Object.keys(C_TO_D).flatMap(key => {
    const letters = `${key[0]}F${key[2]}P${key.slice(4)}-----`;
    const converted = numericOf(letters);
    return converted ? [{ letters, numeric: converted.code }] : [];
  });
}
