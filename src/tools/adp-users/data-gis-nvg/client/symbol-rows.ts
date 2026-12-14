/* The rows of the Properties that say and change the symbol of an element of NATO Vector Graphics data (Peter,
   2026-12-14): the symbol itself, found by what it stands for among every symbol of its standard; then each part of its
   code on a row of its own, as APP-6B writes it (coding scheme, affiliation, battle dimension, status, function ID,
   symbol modifier, echelon, country code, order of battle) or as APP-6D does (context, standard identity, symbol set,
   status, headquarters, echelon or mobility, entity, sector modifiers, country); the code as it is typed; and what
   mil-sym-ts says it stands for, in red where it knows no such symbol. A long list (the symbols, the functions, the
   entities, the countries) is searched as it is typed. What depends on the symbols comes from mil-sym-ts, loaded the
   first time; the rows are drawn again once it came. */
import { choice, sought, typed, type PropRow } from '../../../../core/client/common/tool/kit';
import { partOf, partsOf, schemeOf, withPart, type CodePart, type Option } from '../../library-mil-sym/public';
import {
  countryChoices,
  entityChoices,
  functionChoices,
  modifierChoices,
  symbolCatalogue,
  symbolKnown,
} from '../../library-mil-sym/client/public';

/* what came of a lookup, by what was asked: undefined while it is on its way */
const came = new Map<string, unknown>();
function looked<T>(key: string, ask: () => Promise<T>, redraw: () => void): T | undefined {
  if (came.has(key)) return came.get(key) as T | undefined;
  came.set(key, undefined);
  void ask().then(
    value => {
      came.set(key, value);
      redraw();
    },
    () => undefined,
  );
  return undefined;
}

/** The scheme a symbol is written in where an element has none yet: the symbol set the settings say. */
export interface SymbolRowsOf {
  /* the scheme and code of the symbol, as the element has it; none where it has none */
  readonly scheme?: string;
  readonly code?: string;
  /* the scheme a symbol chosen for an element without one is written in (the settings' symbol set) */
  readonly set: string;
  readonly locked: boolean;
  /* writes the symbol as scheme:code; '' takes it away */
  readonly write: (symbol: string) => void;
  /* says why a typed code is not taken, in the Problems */
  readonly refuse: (message: string) => void;
  readonly redraw: () => void;
  /* what mil-sym-ts said the symbol stands for, where it came already */
  readonly standsFor?: string;
}

const SYMBOL = /^[a-zA-Z0-9]+:\S+$/;

/** The code a symbol chosen from the list is written as: the one listed, with what the element's own code said of who
    it is, its status, headquarters, echelon, country and order of battle, where both are codes of the same form. */
export function keptParts(old: string | undefined, picked: string, letters: boolean): string {
  if (!old) return picked;
  if (letters) {
    if (old.length !== 15 || old[0] !== picked[0] || picked[0] === 'W') return picked;
    return old[0] + old[1] + picked[2] + old[3] + picked.slice(4, 10) + old.slice(10, 15);
  }
  if (!/^\d{20}(\d{10})?$/.test(old)) return picked;
  /* context, identity; status, headquarters and echelon; the country where it says one */
  return (
    picked.slice(0, 2) + old.slice(2, 4) + picked.slice(4, 6) + old.slice(6, 10) + picked.slice(10, 20) + old.slice(20)
  );
}

/* the options of a part, where they are listed or have come, and the one the code holds where they do not list it */
function optionsOf(part: CodePart, code: string, scheme: string, redraw: () => void): readonly Option[] | undefined {
  const value = partOf(code, part);
  const listed = ((): readonly Option[] | undefined => {
    switch (part.id) {
      case 'function':
        return looked(`f:${code[0]}${code[2]}`, () => functionChoices(code[0] ?? 'S', code[2] ?? 'G'), redraw);
      case 'entity':
        return looked(`e:${scheme}:${code.slice(4, 6)}`, () => entityChoices(scheme, code.slice(4, 6)), redraw);
      case 'modifier1':
      case 'modifier2': {
        const sector = part.id === 'modifier1' ? 1 : 2;
        return looked(
          `m${sector}:${scheme}:${code.slice(4, 6)}`,
          () => modifierChoices(scheme, code.slice(4, 6), sector),
          redraw,
        );
      }
      case 'country':
        return part.options ?? looked('c', countryChoices, redraw);
      default:
        return part.options;
    }
  })();
  if (!listed) return undefined;
  const filler = /^[-0]*$/.test(value);
  return listed.some(([one]) => one === value) || filler
    ? listed
    : [...listed, [value, `${value} (not one of the list)`] as const];
}

/** The rows of the symbol of an element. */
export function symbolRows(of: SymbolRowsOf): PropRow[] {
  const { locked, write, refuse, redraw } = of;
  const scheme = of.scheme ?? of.set;
  const known = schemeOf(scheme);
  const code = of.code ?? '';
  const rows: PropRow[] = [];
  /* the symbol, among every one of its standard that mil-sym-ts draws */
  const catalogue = known?.drawn ? looked(`s:${known.id}`, () => symbolCatalogue(known.id), redraw) : undefined;
  if (known?.drawn) {
    const kind = (one: string): string =>
      known.letters ? `${one[0]}-${one[2]}-${one.slice(4, 10)}` : one.slice(4, 16);
    const mine = code ? catalogue?.find(one => kind(one.code) === kind(code.toUpperCase())) : undefined;
    const options: Option[] = [
      ['', 'None'],
      ...(catalogue ?? []).map(one => [one.code, `${one.name} (${one.path})`] as const),
    ];
    if (code && !mine) options.push([code, of.standsFor ?? code]);
    rows.push([
      'Symbol',
      catalogue
        ? sought(
            mine?.code ?? code,
            options,
            value => write(value ? `${known.id}:${keptParts(of.code, value, !!known.letters)}` : ''),
            locked,
            'Search symbols by what they stand for',
          )
        : 'Loading the symbols',
    ]);
  }
  rows.push(['Standard', known?.label ?? scheme]);
  /* each part of the code on a row of its own */
  if (code && known?.drawn) {
    const letters = !!known.letters;
    for (const part of partsOf(letters, code)) {
      const options = optionsOf(part, code, known.id, redraw);
      const set = (value: string): void => write(`${known.id}:${withPart(code, part, value, letters)}`);
      const value = partOf(code, part);
      rows.push([
        part.label,
        !options
          ? 'Loading'
          : part.sought
            ? sought(value, options, set, locked, `Search ${part.label.toLowerCase()}s`)
            : choice(value, options, set, locked),
      ]);
    }
  }
  /* the code itself, as it is typed */
  rows.push([
    'Code',
    typed(
      of.scheme ? `${of.scheme}:${code}` : '',
      value => {
        if (value.trim() && !SYMBOL.test(value.trim()))
          return refuse(`"${value}" is no symbol: a symbol is a scheme and a code, as app6b:SFGPUCI---------.`);
        write(value.trim());
      },
      locked,
    ),
  ]);
  /* what it stands for, in red where mil-sym-ts knows no such symbol */
  if (code && known?.drawn) {
    const exact = looked(`k:${known.id}:${code}`, () => symbolKnown(known.id, code), redraw);
    if (exact === false)
      rows.push([
        'Stands for',
        `No symbol of ${known.label} has this code${of.standsFor ? `; it is drawn as ${of.standsFor}` : ''}`,
        1,
      ]);
    else if (of.standsFor) rows.push(['Stands for', of.standsFor]);
  } else if (code) rows.push(['Stands for', `${known?.label ?? scheme} is read and kept, and not drawn`]);
  return rows;
}
