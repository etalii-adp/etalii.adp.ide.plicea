/* The rows of the Properties that say and change the symbol of an element of NATO Vector Graphics data (Peter,
   2026-12-14, 2026-12-15): first its code, as it is typed, in the symbol set of the document (format/symbol-set.ts),
   without the scheme before it; then each part of the code on a row of its own, as APP-6B writes it (coding scheme,
   affiliation, battle dimension, status, function ID, symbol modifier, echelon, country code, order of battle) or as
   APP-6D does (context, standard identity, symbol set, status, headquarters, echelon or mobility, entity, sector
   modifiers, country); and what mil-sym-ts says it stands for, in red where it knows no such symbol. A long list (the
   functions, the entities, the countries) is searched as it is typed. The modifiers the symbol takes are rows of their
   own, each typed as what it holds (modifierRows). What depends on the symbols comes from mil-sym-ts, loaded the first
   time; the rows are drawn again once it came. */
import {
  choice,
  numbered,
  slid,
  sought,
  typed,
  type PropField,
  type PropRow,
} from '../../../../../core/client/portal/tool/kit';
import {
  dtgOf,
  localOf,
  modifierFieldsOf,
  MODIFIERS_ALWAYS,
  modifierRefused,
  partOf,
  partsOf,
  schemeOf,
  withPart,
  type CodePart,
  type ModifierField,
  type Option,
} from '../../../../libraries/library-mil-sym/0.0.1/public';
import {
  countryChoices,
  countryLetterChoices,
  entityChoices,
  functionChoices,
  modifierChoices,
  symbolInfo,
  symbolKnown,
} from '../../../../libraries/library-mil-sym/0.0.1/client/public';
import { setLabel, symbolRefused } from '../format/symbol-set';
import { present } from '../../../../../core/platform/present';

/* a date and a time of day, as the browser picks them (2026-12-15T12:00); '' where it is emptied */
const timed = (value: string, set: (value: string) => void, locked: boolean): PropField => ({
  field: value,
  set,
  lock: locked,
  input: 'datetime-local',
});

/* what came of a lookup, by what was asked: undefined while it is on its way */
const came = new Map<string, unknown>();
function looked<T>(key: string, ask: () => Promise<T>, redraw: () => void): T | undefined {
  if (came.has(key)) {
    return came.get(key) as T | undefined;
  }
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

export interface SymbolRowsOf {
  /* the scheme and code of the symbol, as the element has it; none where it has none */
  readonly scheme?: string | undefined;
  readonly code?: string | undefined;
  /* the symbol set of the document: the scheme every symbol written into it is in */
  readonly set: string;
  readonly locked: boolean;
  /* writes the symbol as scheme:code; '' takes it away */
  readonly write: (symbol: string) => void;
  /* says why a typed code is not taken, in the Problems */
  readonly refuse: (message: string) => void;
  readonly redraw: () => void;
  /* what mil-sym-ts said the symbol stands for, where it came already */
  readonly standsFor?: string | undefined;
}

/* the code an element without a symbol starts from, where a part of it is chosen: a friend on the ground, present */
const BLANK: Readonly<Record<string, string>> = { letters: 'SFGP-----------', numeric: '10031000000000000000' };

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
  if (!listed) {
    return undefined;
  }
  const filler = /^[-0]*$/.test(value);
  return listed.some(([one]) => one === value) || filler
    ? listed
    : [...listed, [value, `${value} (not one of the list)`] as const];
}

/** The rows of the symbol of an element: its code first, then its parts, then what it stands for. */
export function symbolRows(of: SymbolRowsOf): PropRow[] {
  const { locked, write, refuse, redraw, set } = of;
  const known = schemeOf(set);
  const own = of.scheme?.toLowerCase();
  const code = of.code ?? '';
  const foreign = !!code && !!own && own !== set;
  const rows: PropRow[] = [];
  /* the code itself, as it is typed, in the symbol set of the document; a scheme typed before it is taken where it is
     the document's */
  rows.push([
    'Code',
    typed(
      foreign ? `${own}:${code}` : code,
      value => {
        const typedCode = value.trim();
        if (!typedCode) {
          write('');
          return;
        }
        const colon = typedCode.indexOf(':');
        const [scheme, bare] =
          colon > 0 && /^[a-z0-9]+$/i.test(typedCode.slice(0, colon))
            ? [typedCode.slice(0, colon).toLowerCase(), typedCode.slice(colon + 1)]
            : [set, typedCode];
        const wrong = symbolRefused(set, scheme, known?.letters ? bare.toUpperCase() : bare);
        if (wrong) {
          refuse(wrong);
          return;
        }
        write(`${set}:${known?.letters ? bare.toUpperCase() : bare}`);
      },
      locked,
    ),
  ]);
  if (foreign) {
    rows.push([
      'Symbol set',
      `This symbol is ${setLabel(own)}, and the document's symbol set is ${setLabel(set)}: type a code of ${setLabel(set)} to replace it`,
      1,
    ]);
  }
  /* each part of the code on a row of its own, of a symbol of the document's set or of one still to be chosen */
  if (known?.drawn && !foreign) {
    const letters = !!known.letters;
    const base = code || present(BLANK[letters ? 'letters' : 'numeric'], "BLANK[letters ? 'letters' : 'numeric']");
    for (const part of partsOf(letters, base)) {
      const options = optionsOf(part, base, known.id, redraw);
      const change = (value: string): void => {
        write(`${known.id}:${withPart(base, part, value, letters)}`);
      };
      const value = partOf(base, part);
      rows.push([
        part.label,
        !options
          ? 'Loading'
          : part.sought
            ? sought(value, options, change, locked, `Search ${part.label.toLowerCase()}s`)
            : choice(value, options, change, locked),
      ]);
    }
  }
  /* what it stands for, in red where mil-sym-ts knows no such symbol */
  const drawnAs = own ? schemeOf(own) : undefined;
  if (code && drawnAs?.drawn) {
    const exact = looked(`k:${drawnAs.id}:${code}`, () => symbolKnown(drawnAs.id, code), redraw);
    if (exact === false) {
      rows.push([
        'Stands for',
        `No symbol of ${drawnAs.label} has this code${of.standsFor ? `; it is drawn as ${of.standsFor}` : ''}`,
        1,
      ]);
    } else if (of.standsFor) {
      rows.push(['Stands for', of.standsFor]);
    }
  } else if (code) {
    rows.push(['Stands for', `${drawnAs?.label ?? own} is read and kept, and not drawn`]);
  }
  return rows;
}

/** The rows of the modifiers of an element (Peter, 2026-12-15): one for each modifier its symbol takes, as mil-sym-ts
    lists them, and each it has already, typed as what it holds (a text, a number, a date and a time, one of a list);
    every other modifier it has on a row of its own as text. set writes them all as name:value;name:value. */
export function modifierRows(of: {
  readonly scheme?: string | undefined;
  readonly code?: string | undefined;
  readonly modifiers: Readonly<Record<string, string>>;
  readonly locked: boolean;
  readonly set: (modifiers: string) => void;
  readonly refuse: (message: string) => void;
  readonly redraw: () => void;
  /* the modifiers the element says otherwise, as a circle its radius (AM), which are not shown */
  readonly besides?: readonly string[] | undefined;
}): PropRow[] {
  const { modifiers, locked, refuse, redraw } = of;
  const info =
    of.scheme && of.code
      ? looked(
          `i:${of.scheme}:${of.code}`,
          () => symbolInfo(present(of.scheme, 'of.scheme'), present(of.code, 'of.code')),
          redraw,
        )
      : undefined;
  /* a symbol of one place (or a point without a symbol) has a field for each modifier Peter named, whatever it takes;
     a tactical graphic only those mil-sym-ts draws it with */
  const graphic = !!info?.drawn && info.graphic;
  const takes = [...(info?.drawn ? info.modifiers : []), ...(graphic ? [] : MODIFIERS_ALWAYS)];
  const fields = modifierFieldsOf(takes, Object.keys(modifiers)).filter(one => !of.besides?.includes(one.letter));
  const named = new Set(fields.map(one => one.letter));
  const others = Object.keys(modifiers).filter(one => !named.has(one.toUpperCase()));
  const written = (letter: string, value: string): string =>
    Object.entries({ ...modifiers, [letter]: value })
      .filter(([, one]) => one !== '')
      .map(([name, one]) => `${name}:${one}`)
      .join(';');
  const change = (field: ModifierField, value: string): void => {
    const wrong = modifierRefused(field, value);
    if (wrong) {
      refuse(wrong);
      return;
    }
    const own = Object.keys(modifiers).find(one => one.toUpperCase() === field.letter) ?? field.letter;
    of.set(written(own, value));
  };
  const rows = fields.map((field): PropRow => {
    const now = Object.entries(modifiers).find(([name]) => name.toUpperCase() === field.letter)?.[1] ?? '';
    const { input } = field;
    /* a number dragged with a slider (Course, 0 to 360°) holds nothing until it is dragged, and is taken back to nothing */
    if (input.kind === 'number' && input.slider) {
      return [
        field.label,
        slid(
          now === '' ? (input.min ?? 0) : Number(now),
          input.min ?? 0,
          input.max ?? 100,
          input.step ?? 1,
          value => {
            change(field, String(value));
          },
          locked,
          { unit: input.unit, unset: now === '' },
        ),
        undefined,
        now !== '' && !locked
          ? () => {
              change(field, '');
            }
          : undefined,
      ];
    }
    const control =
      input.kind === 'number'
        ? numbered(
            now,
            value => {
              change(field, value);
            },
            locked,
            {
              min: input.min,
              max: input.max,
              step: input.step ?? (input.whole ? 1 : undefined),
              unit: input.unit,
            },
          )
        : input.kind === 'time'
          ? timed(
              localOf(now),
              value => {
                change(field, value ? dtgOf(value) : '');
              },
              locked,
            )
          : input.kind === 'choice'
            ? choice(
                now,
                input.options,
                value => {
                  change(field, value);
                },
                locked,
              )
            : input.kind === 'country'
              ? sought(
                  now,
                  looked('a3', countryLetterChoices, redraw) ?? [['', 'Not said']],
                  value => {
                    change(field, value);
                  },
                  locked,
                  'Search countries',
                )
              : typed(
                  now,
                  value => {
                    change(field, value);
                  },
                  locked,
                  !!input.long,
                );
    return [field.label, control];
  });
  for (const name of others) {
    rows.push([
      name,
      typed(
        modifiers[name] ?? '',
        value => {
          if (value.includes(';')) {
            refuse(`${name} holds no ";": it separates the modifiers.`);
            return;
          }
          of.set(written(name, value));
        },
        locked,
      ),
    ]);
  }
  return rows;
}
