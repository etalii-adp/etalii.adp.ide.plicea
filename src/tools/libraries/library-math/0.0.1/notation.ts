/* From meaning to what is drawn and typed, and back (etalii.adp spec 122, part C, R3): an OpenMath object (meaning.ts)
   is turned into the edit tree of the keyboard (formula.ts) by a notation per symbol, and an edit tree, as a person
   types it, is turned back into an object by the same notations read the other way.

   The table of notations is the designer's own (the OpenMath designer's covers every symbol of the official content
   dictionaries); this file knows only the forms a notation may take. Every token written for a symbol carries the
   symbol's content dictionary and name (data-cd, data-name), a variable's token says it is one (data-om="v"), and what
   has no drawing of its own is kept in an attribute, so that an object turned into a tree and back is the same object.
   What a person typed has no such attributes: an operator is found by its sign, a function or a constant by its word,
   and anything else is a variable; where a word may be read two ways the reading taken is marked, so that the designer
   can offer the other.

   Turning a tree back never fails: a slot left empty, an operator with nothing beside it or a sign that means nothing is
   an empty place (an error object of plicea_sheet1.empty), which the designer's checks name. */
import { box, isLarge, token, type Attributes, type Box, type Item, type Row, type Token } from './formula';
import {
  bare,
  boundName,
  oma,
  ombind,
  omattr,
  ome,
  omf,
  omi,
  oms,
  omstr,
  omv,
  omXml,
  readOpenMath,
  OPENMATH,
  type OMS,
  type Om,
  type Pair,
} from './meaning';
import { present } from '../../../../core/platform/present';

/* ------------------------------------------------------------------------------------------------- the forms */

/* how one symbol is drawn, and read back */
export type Form =
  /* a op b op c, the symbol applied to all of them; none: a op b only */
  | {
      readonly kind: 'infix';
      readonly sign: string;
      readonly precedence: number;
      readonly assoc?: 'left' | 'right' | 'none';
    }
  /* op a */
  | { readonly kind: 'prefix'; readonly sign: string; readonly precedence: number }
  /* a op */
  | { readonly kind: 'postfix'; readonly sign: string; readonly precedence: number }
  /* name(a, b), with name upright */
  | { readonly kind: 'function'; readonly text: string }
  /* a sign or name standing alone, the symbol not applied */
  | { readonly kind: 'constant'; readonly text: string; readonly tag?: 'mi' | 'mo' | 'mn' }
  /* a / b drawn as a fraction */
  | { readonly kind: 'fraction' }
  /* a^b */
  | { readonly kind: 'power' }
  /* root(a, n): √a where n is 2 */
  | { readonly kind: 'root' }
  /* |a|, ⌊a⌋: the arguments between two signs */
  | { readonly kind: 'fence'; readonly open: string; readonly close: string }
  /* {a, b}, [a, b]: the arguments, with commas, between two signs */
  | { readonly kind: 'enclosed'; readonly open: string; readonly close: string }
  /* ∑, ∏ over an integer interval and a lambda; ∫ of a lambda; ∫ over an interval of a lambda; lim of a lambda */
  | { readonly kind: 'sum'; readonly sign: string }
  | { readonly kind: 'integral' }
  | { readonly kind: 'definite-integral' }
  | { readonly kind: 'limit' }
  /* ∀x. body: a binder with its variables and body */
  | { readonly kind: 'binder'; readonly sign: string }
  /* a matrix of rows of cells */
  | { readonly kind: 'matrix'; readonly row: OMS }
  /* cases: pieces of a value and a condition, and an otherwise */
  | { readonly kind: 'piecewise'; readonly piece: OMS; readonly otherwise: OMS };

/* what a designer tells the notation: the form of a symbol, the symbol of a typed sign or word, and which symbols bind */
export interface Notations {
  /** The form a symbol is drawn in, or none (it is then drawn as a function with its dictionary's name beside). */
  form: (symbol: OMS) => Form | undefined;
  /** The symbol an operator sign typed as infix, prefix or postfix stands for. */
  operator: (sign: string, place: 'infix' | 'prefix' | 'postfix') => OMS | undefined;
  /** The symbol a typed word or sign stands for as a function or a constant, and whether it may as well be meant as a
      variable of that name (e, i). */
  word: (text: string) => { readonly symbol: OMS; readonly ambiguous?: boolean } | undefined;
  /** Whether a symbol binds variables. */
  binds: (symbol: OMS) => boolean;
  /** What a reference is called where it is drawn: the name of what it refers to. */
  referenceName?: (href: string) => string | undefined;
}

/* the symbols the notation itself uses, whatever the table */
export const EMPTY = oms('plicea_sheet1', 'empty');
const LAMBDA = oms('fns1', 'lambda');
const INTERVAL = oms('interval1', 'interval');
const INTEGER_INTERVAL = oms('interval1', 'integer_interval');
const BOTH_SIDES = oms('limit1', 'both_sides');
const TIMES = oms('arith1', 'times');
const POWER = oms('arith1', 'power');
const DIVIDE = oms('arith1', 'divide');
const ROOT = oms('arith1', 'root');
const ABS = oms('arith1', 'abs');
const DIFFERENTIAL_SIGNS = new Set(['d', 'ⅆ']);

/** An empty place, as a formula keeps it. */
export const emptyPlace = (): Om => ome(EMPTY);
export const isEmptyPlace = (om: Om): boolean => om.kind === 'OME' && sameSymbol(om.symbol, EMPTY) && !om.args.length;
const sameSymbol = (one: OMS, other: OMS): boolean => one.cd === other.cd && one.name === other.name;

/* ------------------------------------------------------------------------------------------------- the attributes */

/* what the tokens and boxes a notation writes carry */
export const CD = 'data-cd';
export const NAME = 'data-name';
/* v: a variable; i: an integer; f: a float; s: a string; group: brackets that only group; ref: a reference;
   kept: an object with no drawing of its own, its XML in data-om-xml; attr: attributions, in data-om-xml */
export const OM = 'data-om';
export const OM_XML = 'data-om-xml';
export const OM_ID = 'data-om-id';
export const OM_TEXT = 'data-om-text';
export const OM_HREF = 'data-om-href';
/* a reading taken where a word could be read two ways: the other reading, as cd.name or v */
export const OTHER = 'data-om-other';

const symbolAttributes = (symbol: OMS): Attributes => ({ [CD]: symbol.cd, [NAME]: symbol.name });
const symbolOfToken = (item: Token): OMS | undefined =>
  item.attributes[CD] !== undefined && item.attributes[NAME] !== undefined
    ? oms(item.attributes[CD], item.attributes[NAME])
    : undefined;

/* ------------------------------------------------------------------------------------------------- meaning to tree */

const NO_PRECEDENCE = 1000;
const comma = (): Token => token('mo', ',');
const group = (row: Row): Box => box('fence', [row], { open: '(', close: ')', attributes: { [OM]: 'group' } });
const plain = (text: string): Token => token('mi', text, { mathvariant: 'normal' });

/** The row an object is drawn as. */
export function rowOfOm(om: Om, notations: Notations): Item[] {
  return drawn(om, notations).items;
}

interface Drawn {
  readonly items: Item[];
  /* how tightly it holds together: a part of looser precedence than what holds it is put in brackets */
  readonly precedence: number;
}

/** An object kept whole in an attribute, drawn as a marked box that says what it is. */
function kept(om: Om, label: string): Drawn {
  return {
    items: [
      box('group', [[token('mtext', label)]], { tag: 'merror', attributes: { [OM]: 'kept', [OM_XML]: omXml(om) } }),
    ],
    precedence: NO_PRECEDENCE,
  };
}

function withIdOn(drawn_: Drawn, id: string | undefined): Drawn {
  if (id === undefined) {
    return drawn_;
  }
  return {
    items: [box('group', [drawn_.items], { tag: 'mrow', attributes: { [OM_ID]: id } })],
    precedence: drawn_.precedence,
  };
}

function drawn(om: Om, notations: Notations): Drawn {
  if (om.id !== undefined) {
    return withIdOn(drawn({ ...om, id: undefined }, notations), om.id);
  }
  switch (om.kind) {
    case 'OMV':
      return { items: [token('mi', om.name, { [OM]: 'v' })], precedence: NO_PRECEDENCE };
    case 'OMI': {
      const value = om.text.replace(
        /^(-?)x([0-9A-Fa-f]+)$/,
        (_, sign: string, hex: string) => sign + BigInt('0x' + hex).toString(),
      );
      const attributes: Attributes = value === om.text ? { [OM]: 'i' } : { [OM]: 'i', [OM_TEXT]: om.text };
      return number(value, attributes);
    }
    case 'OMF': {
      const value = om.dec ?? String(floatOfHex(om.hex ?? '0'));
      const attributes: Attributes = om.dec !== undefined ? { [OM]: 'f' } : { [OM]: 'f', [OM_TEXT]: 'hex:' + om.hex };
      return number(value, attributes);
    }
    case 'OMSTR':
      return { items: [token('mtext', om.text, { [OM]: 's' })], precedence: NO_PRECEDENCE };
    case 'OMR': {
      const name = notations.referenceName?.(om.href) ?? om.href.replace(/^.*#/, '');
      return { items: [token('mi', name, { [OM]: 'ref', [OM_HREF]: om.href })], precedence: NO_PRECEDENCE };
    }
    case 'OMS': {
      const form = notations.form(om);
      if (form?.kind === 'constant') {
        return { items: [token(form.tag ?? 'mi', form.text, symbolAttributes(om))], precedence: NO_PRECEDENCE };
      }
      return {
        items: [
          token('mi', form?.kind === 'function' ? form.text : om.name, {
            ...symbolAttributes(om),
            mathvariant: 'normal',
          }),
        ],
        precedence: NO_PRECEDENCE,
      };
    }
    case 'OMB':
      return kept(om, 'bytes');
    case 'OMFOREIGN':
      return kept(om, om.encoding ? `foreign (${om.encoding})` : 'foreign');
    case 'OME':
      if (isEmptyPlace(om)) {
        return { items: [], precedence: NO_PRECEDENCE };
      }
      return kept(om, `error ${om.symbol.cd}.${om.symbol.name}`);
    case 'OMATTR': {
      const inner = drawn(om.object, notations);
      const pairs = om.pairs.map(pair => omXml(pair.key) + omXml(pair.value)).join('');
      return {
        items: [box('group', [inner.items], { tag: 'mrow', attributes: { [OM]: 'attr', [OM_XML]: pairs } })],
        precedence: inner.precedence,
      };
    }
    case 'OMBIND':
      return boundDrawn(om.binder, om.vars, om.body, notations) ?? kept(om, 'binding');
    case 'OMA':
      return appliedDrawn(om.head, om.args, notations);
  }
}

/* a number, a negative one with its minus sign in it, as one number and not the negation of one */
function number(value: string, attributes: Attributes): Drawn {
  return {
    items: [token('mn', value.replace(/^-/, '−'), attributes)],
    precedence: value.startsWith('-') ? 45 : NO_PRECEDENCE,
  };
}
const unsigned = (text: string): string => text.replace(/^−/, '-');

function floatOfHex(hex: string): number {
  const view = new DataView(new ArrayBuffer(8));
  view.setBigUint64(0, BigInt('0x' + hex));
  return view.getFloat64(0);
}

/* a part, in brackets where it holds together more loosely than the place it is put in */
const part = (drawn_: Drawn, needs: number): Item[] =>
  drawn_.precedence < needs ? [group(drawn_.items)] : drawn_.items;

function boundDrawn(binder: Om, vars: readonly Om[], body: Om, notations: Notations): Drawn | undefined {
  if (binder.kind !== 'OMS') {
    return undefined;
  }
  const form = notations.form(binder);
  const sign = form?.kind === 'binder' ? form.sign : binder.name;
  const names = vars.map(one => {
    const name = boundName(one);
    return name === undefined
      ? undefined
      : one.kind === 'OMV'
        ? token('mi', name, { [OM]: 'v' })
        : drawn(one, notations).items;
  });
  if (names.some(one => one === undefined)) {
    return undefined;
  }
  const items: Item[] = [token('mo', sign, symbolAttributes(binder))];
  names.forEach((one, at) => {
    if (at) {
      items.push(comma());
    }
    items.push(...(Array.isArray(one) ? one : [one as Token]));
  });
  items.push(token('mo', '.'), ...drawn(body, notations).items);
  /* in a group of its own, so that the commas between its variables are not taken for those of what holds it */
  return { items: [box('group', [items], { tag: 'mrow', attributes: { [OM]: 'bind' } })], precedence: 1 };
}

/* the variable and body of a lambda, where an object is one */
function lambdaOf(om: Om): { name: string; body: Om } | undefined {
  if (om.kind !== 'OMBIND' || om.binder.kind !== 'OMS' || !sameSymbol(om.binder, LAMBDA) || om.vars.length !== 1) {
    return undefined;
  }
  if (om.vars[0].kind !== 'OMV') {
    return undefined;
  }
  return { name: om.vars[0].name, body: om.body };
}

function appliedDrawn(head: Om, args: readonly Om[], notations: Notations): Drawn {
  const fallback = (): Drawn => {
    const name = head.kind === 'OMS' ? drawn(head, notations).items : part(drawn(head, notations), NO_PRECEDENCE);
    const inside: Item[] = [];
    args.forEach((arg, at) => {
      if (at) {
        inside.push(comma());
      }
      inside.push(...drawn(arg, notations).items);
    });
    const named = name.length === 1 && name[0]?.kind === 'token' ? [{ ...name[0], fn: true }] : name;
    /* the brackets of an application whose head is no symbol say so, so that they are not read as a product */
    const brackets = head.kind === 'OMS' ? {} : { attributes: { [OM]: 'apply' } };
    return { items: [...named, box('fence', [inside], { open: '(', close: ')', ...brackets })], precedence: 70 };
  };
  if (head.kind !== 'OMS') {
    return fallback();
  }
  const form = notations.form(head);
  if (!form) {
    return fallback();
  }
  const at = symbolAttributes(head);
  switch (form.kind) {
    case 'infix': {
      if (args.length < 2 && form.assoc !== 'none') {
        return fallback();
      }
      if (form.assoc === 'none' && args.length !== 2) {
        return fallback();
      }
      const items: Item[] = [];
      args.forEach((arg, index) => {
        const needs =
          form.assoc === 'right'
            ? index === args.length - 1
              ? form.precedence
              : form.precedence + 1
            : index === 0
              ? form.precedence
              : form.precedence + 1;
        if (index) {
          items.push(token('mo', form.sign, at));
        }
        items.push(...part(drawn(arg, notations), form.assoc === 'none' ? form.precedence + 1 : needs));
      });
      return { items, precedence: form.precedence };
    }
    case 'prefix':
      if (args.length !== 1) {
        return fallback();
      }
      return {
        items: [token('mo', form.sign, at), ...part(drawn(args[0], notations), form.precedence)],
        precedence: form.precedence,
      };
    case 'postfix':
      if (args.length !== 1) {
        return fallback();
      }
      return {
        items: [...part(drawn(args[0], notations), form.precedence + 1), token('mo', form.sign, at)],
        precedence: form.precedence,
      };
    case 'function': {
      const inside: Item[] = [];
      args.forEach((arg, index) => {
        if (index) {
          inside.push(comma());
        }
        inside.push(...drawn(arg, notations).items);
      });
      return {
        items: [
          token('mi', form.text, { ...at, mathvariant: 'normal' }, true),
          box('fence', [inside], { open: '(', close: ')' }),
        ],
        precedence: 70,
      };
    }
    case 'fraction':
      if (args.length !== 2) {
        return fallback();
      }
      return {
        items: [
          box(
            'frac',
            args.map(arg => drawn(arg, notations).items),
            { attributes: at },
          ),
        ],
        precedence: NO_PRECEDENCE,
      };
    case 'power':
      if (args.length !== 2) {
        return fallback();
      }
      return {
        items: [
          box('sup', [part(drawn(args[0], notations), NO_PRECEDENCE), drawn(args[1], notations).items], {
            attributes: at,
          }),
        ],
        precedence: NO_PRECEDENCE,
      };
    case 'root': {
      if (args.length !== 2) {
        return fallback();
      }
      const degree = args[1];
      if (degree.kind === 'OMI' && degree.text === '2') {
        return {
          items: [box('sqrt', [drawn(args[0], notations).items], { attributes: at })],
          precedence: NO_PRECEDENCE,
        };
      }
      return {
        items: [box('root', [drawn(args[0], notations).items, drawn(degree, notations).items], { attributes: at })],
        precedence: NO_PRECEDENCE,
      };
    }
    case 'fence':
      if (args.length !== 1) {
        return fallback();
      }
      return {
        items: [
          box('fence', [drawn(args[0], notations).items], { open: form.open, close: form.close, attributes: at }),
        ],
        precedence: NO_PRECEDENCE,
      };
    case 'enclosed': {
      const inside: Item[] = [];
      args.forEach((arg, index) => {
        if (index) {
          inside.push(comma());
        }
        inside.push(...drawn(arg, notations).items);
      });
      return {
        items: [box('fence', [inside], { open: form.open, close: form.close, attributes: at })],
        precedence: NO_PRECEDENCE,
      };
    }
    case 'sum': {
      const [range, fn] = args;
      const lambda = fn && lambdaOf(fn);
      if (
        args.length !== 2 ||
        !lambda ||
        range.kind !== 'OMA' ||
        range.head.kind !== 'OMS' ||
        !sameSymbol(range.head, INTEGER_INTERVAL) ||
        range.args.length !== 2
      ) {
        return fallback();
      }
      const under: Item[] = [
        token('mi', lambda.name, { [OM]: 'v' }),
        token('mo', '='),
        ...drawn(range.args[0], notations).items,
      ];
      return {
        items: [
          box('underover', [[token('mo', form.sign, at)], under, drawn(range.args[1], notations).items]),
          ...part(drawn(lambda.body, notations), 40),
        ],
        precedence: 35,
      };
    }
    case 'integral': {
      const lambda = args.length === 1 ? lambdaOf(args[0]) : undefined;
      if (!lambda) {
        return fallback();
      }
      return {
        items: [
          token('mo', '∫', at),
          ...part(drawn(lambda.body, notations), 40),
          token('mi', 'd', { mathvariant: 'normal' }),
          token('mi', lambda.name, { [OM]: 'v' }),
        ],
        precedence: 35,
      };
    }
    case 'definite-integral': {
      const [range, fn] = args;
      const lambda = fn && lambdaOf(fn);
      if (
        args.length !== 2 ||
        !lambda ||
        range.kind !== 'OMA' ||
        range.head.kind !== 'OMS' ||
        range.args.length !== 2
      ) {
        return fallback();
      }
      if (!sameSymbol(range.head, INTERVAL) && range.head.name !== 'interval_cc') {
        return fallback();
      }
      return {
        items: [
          box('subsup', [
            [
              token('mo', '∫', {
                ...at,
                ...(range.head.name !== 'interval' ? { [OTHER]: `${range.head.cd}.${range.head.name}` } : {}),
              }),
            ],
            drawn(range.args[0], notations).items,
            drawn(range.args[1], notations).items,
          ]),
          ...part(drawn(lambda.body, notations), 40),
          token('mi', 'd', { mathvariant: 'normal' }),
          token('mi', lambda.name, { [OM]: 'v' }),
        ],
        precedence: 35,
      };
    }
    case 'limit': {
      const [to, side, fn] = args;
      const lambda = fn && lambdaOf(fn);
      if (args.length !== 3 || !lambda || side.kind !== 'OMS' || !sameSymbol(side, BOTH_SIDES)) {
        return fallback();
      }
      return {
        items: [
          box('under', [
            [token('mi', 'lim', at)],
            [token('mi', lambda.name, { [OM]: 'v' }), token('mo', '→'), ...drawn(to, notations).items],
          ]),
          ...part(drawn(lambda.body, notations), 40),
        ],
        precedence: 35,
      };
    }
    case 'binder':
      return fallback();
    case 'matrix': {
      const rows = args.map(row =>
        row.kind === 'OMA' && row.head.kind === 'OMS' && sameSymbol(row.head, form.row) ? row.args : undefined,
      );
      if (!rows.length || rows.some(row => !row) || new Set(rows.map(row => present(row, 'row').length)).size !== 1) {
        return fallback();
      }
      const columns = present(rows[0], 'rows[0]').length;
      return {
        items: [
          box(
            'fence',
            [
              [
                box(
                  'table',
                  rows.flatMap(row => present(row, 'row').map(cell => drawn(cell, notations).items)),
                  { columns, attributes: at },
                ),
              ],
            ],
            { open: '(', close: ')' },
          ),
        ],
        precedence: NO_PRECEDENCE,
      };
    }
    case 'piecewise': {
      const cells: Item[][] = [];
      for (const piece of args) {
        if (piece.kind !== 'OMA' || piece.head.kind !== 'OMS') {
          return fallback();
        }
        if (sameSymbol(piece.head, form.piece) && piece.args.length === 2) {
          cells.push(drawn(piece.args[0], notations).items, [
            token('mtext', 'if '),
            ...drawn(piece.args[1], notations).items,
          ]);
        } else if (sameSymbol(piece.head, form.otherwise) && piece.args.length === 1) {
          cells.push(drawn(piece.args[0], notations).items, [token('mtext', 'otherwise')]);
        } else {
          return fallback();
        }
      }
      return {
        items: [
          box('fence', [[box('table', cells, { columns: 2, attributes: { ...at, columnalign: 'left left' } })]], {
            open: '{',
            close: '',
          }),
        ],
        precedence: NO_PRECEDENCE,
      };
    }
    case 'constant':
      return fallback();
  }
}

/* ------------------------------------------------------------------------------------------------- tree to meaning */

/* what reading a row has taken where a word could be read two ways, for the designer to mark */
export interface Reading {
  /* the row it is in and its place there, as a path of formula.ts */
  readonly text: string;
  readonly taken: string;
  readonly other: string;
}

export interface Read {
  readonly om: Om;
  readonly readings: readonly Reading[];
}

/** The object a row means. */
export function omOfRow(row: Row, notations: Notations): Read {
  const readings: Reading[] = [];
  const om = new Reader(notations, readings).row(row);
  return { om, readings };
}

/* one thing of a row, as the reader sees it */
type Piece =
  | { readonly kind: 'operand'; readonly om: Om; readonly item?: Item }
  | { readonly kind: 'operator'; readonly sign: string; readonly symbol?: OMS; readonly item: Token }
  | { readonly kind: 'function'; readonly symbol: Om; readonly item: Token }
  | { readonly kind: 'large'; readonly item: Box | Token }
  | { readonly kind: 'binder'; readonly symbol: OMS; readonly item: Token };

class Reader {
  constructor(
    private readonly notations: Notations,
    private readonly readings: Reading[],
  ) {}

  row(row: Row): Om {
    const pieces = this.pieces(row);
    if (!pieces.length) {
      return emptyPlace();
    }
    const state = { pieces, at: 0 };
    const read = this.expression(state, 0);
    /* what is left over after a whole expression: read on, as a product of what follows */
    let om = read;
    while (state.at < state.pieces.length) {
      const before = state.at;
      const more = this.expression(state, 0);
      if (state.at === before) {
        state.at++;
      }
      om = oma(TIMES, om, more);
    }
    return om;
  }

  /* --------------------------------------------------------------------------------------------- pieces */

  private pieces(row: Row): Piece[] {
    const pieces: Piece[] = [];
    for (let at = 0; at < row.length; at++) {
      const item = row[at];
      if (item.kind === 'raw') {
        pieces.push({ kind: 'operand', om: ome(oms('moreerrors', 'unexpected'), omstr(item.name)), item });
        continue;
      }
      if (item.kind === 'box') {
        if (
          isLarge(item) ||
          (item.shape === 'under' &&
            item.slots[0]?.length === 1 &&
            item.slots[0][0].kind === 'token' &&
            item.slots[0][0].text === 'lim')
        ) {
          pieces.push({ kind: 'large', item });
          continue;
        }
        const next = row[at + 1];
        pieces.push({ kind: 'operand', om: this.box(item), item });
        void next;
        continue;
      }
      const piece = this.token(item, row[at + 1]);
      if (piece) {
        pieces.push(piece);
      }
    }
    return pieces;
  }

  private token(item: Token, next: Item | undefined): Piece | undefined {
    const symbol = symbolOfToken(item);
    const kind = item.attributes[OM];
    if (item.tag === 'mspace') {
      return undefined;
    }
    if (kind === 'v') {
      return { kind: 'operand', om: omv(item.text), item };
    }
    if (kind === 'i') {
      return { kind: 'operand', om: omi(item.attributes[OM_TEXT] ?? unsigned(item.text)), item };
    }
    if (kind === 'f') {
      const text = item.attributes[OM_TEXT];
      return {
        kind: 'operand',
        om: text?.startsWith('hex:') ? { kind: 'OMF', hex: text.slice(4) } : omf(unsigned(item.text)),
        item,
      };
    }
    if (kind === 's') {
      return { kind: 'operand', om: omstr(item.text), item };
    }
    if (kind === 'ref') {
      return { kind: 'operand', om: { kind: 'OMR', href: item.attributes[OM_HREF] ?? '' }, item };
    }
    if (symbol) {
      if (this.notations.binds(symbol)) {
        return { kind: 'binder', symbol, item };
      }
      const form = this.notations.form(symbol);
      if (item.tag === 'mo' && form && (form.kind === 'infix' || form.kind === 'prefix' || form.kind === 'postfix')) {
        return { kind: 'operator', sign: item.text, symbol, item };
      }
      if (
        (form?.kind === 'integral' || form?.kind === 'definite-integral' || form?.kind === 'sum') &&
        item.tag === 'mo'
      ) {
        return { kind: 'large', item };
      }
      if (
        item.fn ||
        (next?.kind === 'box' && next.shape === 'fence' && next.open === '(' && form?.kind !== 'constant')
      ) {
        return { kind: 'function', symbol, item };
      }
      return { kind: 'operand', om: symbol, item };
    }
    if (item.tag === 'mn') {
      const text = item.text.replace(/\s/g, '');
      return { kind: 'operand', om: /^\d+$/.test(text) ? omi(text) : omf(text), item };
    }
    if (item.tag === 'mtext') {
      return { kind: 'operand', om: omstr(item.text), item };
    }
    if (item.tag === 'mo') {
      if (item.text === '∫' || item.text === '∑' || item.text === '∏') {
        return { kind: 'large', item };
      }
      return { kind: 'operator', sign: item.text, item };
    }
    /* an identifier typed */
    const word = this.notations.word(item.text);
    if (word) {
      const form = this.notations.form(word.symbol);
      if (word.ambiguous) {
        this.readings.push({ text: item.text, taken: `${word.symbol.cd}.${word.symbol.name}`, other: 'v' });
      }
      if (this.notations.binds(word.symbol)) {
        return { kind: 'binder', symbol: word.symbol, item };
      }
      if (form?.kind === 'constant' || (!item.fn && !(next?.kind === 'box' && next.shape === 'fence'))) {
        return form?.kind === 'function' || item.fn
          ? { kind: 'function', symbol: word.symbol, item }
          : { kind: 'operand', om: word.symbol, item };
      }
      return { kind: 'function', symbol: word.symbol, item };
    }
    if (item.fn) {
      return { kind: 'function', symbol: omv(item.text), item };
    }
    return { kind: 'operand', om: omv(item.text), item };
  }

  /* a box is one operand: what it means as a whole */
  private box(item: Box): Om {
    const id = item.attributes[OM_ID];
    if (id !== undefined) {
      return { ...this.row(item.slots[0]), id };
    }
    const symbol =
      item.attributes[CD] !== undefined ? oms(item.attributes[CD], item.attributes[NAME] ?? '') : undefined;
    const slot = (index: number): Om => this.row(item.slots[index] ?? []);
    switch (item.shape) {
      case 'group': {
        if (item.attributes[OM] === 'kept') {
          return keptOm(item.attributes[OM_XML] ?? '');
        }
        if (item.attributes[OM] === 'attr') {
          return omattr(pairsOf(item.attributes[OM_XML] ?? ''), slot(0));
        }
        return slot(0);
      }
      case 'frac':
        return oma(symbol ?? DIVIDE, slot(0), slot(1));
      case 'sup':
        return oma(symbol ?? POWER, slot(0), slot(1));
      case 'sub': {
        /* x_i: a variable named with its index, where both are plain */
        const base = item.slots[0];
        const index = item.slots[1];
        if (base.length === 1 && base[0]?.kind === 'token' && index.every(one => one.kind === 'token')) {
          return omv(`${base[0].text}_${index.map(one => one.text).join('')}`);
        }
        return oma(oms('linalg1', 'vector_selector'), slot(1), slot(0));
      }
      case 'subsup':
        return oma(POWER, this.box(box('sub', [item.slots[0], item.slots[1]])), slot(2));
      case 'sqrt':
        return oma(symbol ?? ROOT, slot(0), omi(2));
      case 'root':
        return oma(symbol ?? ROOT, slot(0), slot(1));
      case 'fence':
        return this.fence(item, symbol);
      case 'table':
        return oma(
          oms('linalg2', 'matrix'),
          ...rowsOfTable(item).map(cells => oma(oms('linalg2', 'matrixrow'), ...cells.map(cell => this.row(cell)))),
        );
      default:
        return slot(0);
    }
  }

  private fence(item: Box, symbol: OMS | undefined): Om {
    const inside = item.slots[0];
    const form = symbol ? this.notations.form(symbol) : undefined;
    /* a matrix or cases inside brackets */
    if (inside.length === 1 && inside[0]?.kind === 'box' && inside[0]?.shape === 'table') {
      const table = inside[0];
      const tableSymbol =
        table.attributes[CD] !== undefined ? oms(table.attributes[CD], table.attributes[NAME] ?? '') : undefined;
      const tableForm = tableSymbol ? this.notations.form(tableSymbol) : undefined;
      if (tableForm?.kind === 'piecewise' || item.open === '{') {
        return this.piecewise(table, tableSymbol ?? oms('piece1', 'piecewise'), tableForm);
      }
      const rowSymbol = tableForm?.kind === 'matrix' ? tableForm.row : oms('linalg2', 'matrixrow');
      return oma(
        tableSymbol ?? oms('linalg2', 'matrix'),
        ...rowsOfTable(table).map(cells => oma(rowSymbol, ...cells.map(cell => this.row(cell)))),
      );
    }
    const parts = splitOn(inside, ',');
    if (symbol && form && (form.kind === 'enclosed' || form.kind === 'fence')) {
      return oma(symbol, ...parts.map(one => this.row(one)));
    }
    if (item.open === '|' && item.close === '|') {
      return oma(ABS, this.row(inside));
    }
    if (item.open === '{' && item.close === '}') {
      return oma(oms('set1', 'set'), ...parts.filter(one => one.length).map(one => this.row(one)));
    }
    if (parts.length > 1) {
      if (item.open === '[' && item.close === ']') {
        return oma(oms('list1', 'list'), ...parts.map(one => this.row(one)));
      }
      /* a pair in round brackets that is no argument list: an open interval is not guessed, a list is */
      return oma(oms('list1', 'list'), ...parts.map(one => this.row(one)));
    }
    const word = this.notations.word(`${item.open}${item.close}`);
    if (word && item.open !== '(') {
      return oma(word.symbol, this.row(inside));
    }
    return this.row(inside);
  }

  private piecewise(table: Box, symbol: OMS, form: Form | undefined): Om {
    const piece = form?.kind === 'piecewise' ? form.piece : oms('piece1', 'piece');
    const otherwise = form?.kind === 'piecewise' ? form.otherwise : oms('piece1', 'otherwise');
    const pieces = rowsOfTable(table).map(([value, condition]) => {
      const cond = (condition ?? []).filter(
        one => !(one.kind === 'token' && one.tag === 'mtext' && /^\s*if\s*$/.test(one.text)),
      );
      const isOtherwise =
        cond.length === 1 &&
        cond[0]?.kind === 'token' &&
        cond[0]?.tag === 'mtext' &&
        cond[0].text.includes('otherwise');
      return isOtherwise ? oma(otherwise, this.row(value ?? [])) : oma(piece, this.row(value ?? []), this.row(cond));
    });
    return oma(symbol, ...pieces);
  }

  /* --------------------------------------------------------------------------------------------- expressions */

  private infixOf(piece: Piece | undefined): { symbol: OMS; form: Extract<Form, { kind: 'infix' }> } | undefined {
    if (piece?.kind !== 'operator') {
      return undefined;
    }
    const symbol = piece.symbol ?? this.notations.operator(piece.sign, 'infix');
    const form = symbol && this.notations.form(symbol);
    if (!symbol || form?.kind !== 'infix') {
      return undefined;
    }
    return { symbol, form };
  }

  private expression(state: { pieces: Piece[]; at: number }, least: number): Om {
    let left = this.prefixed(state);
    for (;;) {
      const piece = state.pieces[state.at];
      if (!piece) {
        return left;
      }
      const postfix =
        piece.kind === 'operator'
          ? piece.symbol && this.notations.form(piece.symbol)?.kind === 'postfix'
            ? piece.symbol
            : this.notations.operator(piece.sign, 'postfix')
          : undefined;
      if (postfix) {
        state.at++;
        left = oma(postfix, left);
        continue;
      }
      const infix = this.infixOf(piece);
      if (infix) {
        if (infix.form.precedence < least) {
          return left;
        }
        state.at++;
        const next = infix.form.assoc === 'right' ? infix.form.precedence : infix.form.precedence + 1;
        const right = this.expression(state, next);
        /* a + b + c is one plus of three, as OpenMath writes an n-ary operator; a = b = c stays two relations */
        if (
          infix.form.assoc !== 'none' &&
          infix.form.assoc !== 'right' &&
          left.kind === 'OMA' &&
          left.head.kind === 'OMS' &&
          sameSymbol(left.head, infix.symbol) &&
          !left.id &&
          !(left as { grouped?: boolean }).grouped
        ) {
          left = oma(infix.symbol, ...left.args, right);
        } else {
          left = oma(infix.symbol, left, right);
        }
        continue;
      }
      if (piece.kind === 'operator') {
        /* a sign that is no operator here: a separator or a sign of no meaning, kept as an empty place */
        if (least > 0) {
          return left;
        }
        state.at++;
        left = oma(TIMES, left, emptyPlace());
        continue;
      }
      /* two operands side by side: a product, binding as tightly as times */
      const times = this.notations.form(TIMES);
      const precedence = times?.kind === 'infix' ? times.precedence : 40;
      if (precedence < least) {
        return left;
      }
      const right = this.expression(state, precedence + 1);
      left =
        left.kind === 'OMA' && left.head.kind === 'OMS' && sameSymbol(left.head, TIMES)
          ? oma(TIMES, ...left.args, right)
          : oma(TIMES, left, right);
    }
  }

  private prefixed(state: { pieces: Piece[]; at: number }): Om {
    const piece = state.pieces[state.at];
    if (!piece) {
      return emptyPlace();
    }
    state.at++;
    switch (piece.kind) {
      case 'operand': {
        let om = piece.om;
        if (
          piece.item?.kind === 'box' &&
          piece.item.shape === 'fence' &&
          piece.item.attributes[CD] === undefined &&
          om.kind === 'OMA'
        ) {
          const inBrackets: Om & { grouped: true } = { ...om, grouped: true };
          om = inBrackets;
        }
        /* an application of what is no symbol: f(x), D(f)(x) */
        for (
          let next = state.pieces[state.at];
          next?.kind === 'operand' && next.item?.kind === 'box' && next.item.attributes[OM] === 'apply';
          next = state.pieces[state.at]
        ) {
          state.at++;
          const inside = next.item.slots[0];
          om = oma(om, ...(inside.length ? splitOn(inside, ',').map(one => this.row(one)) : []));
        }
        return om;
      }
      case 'operator': {
        const symbol =
          (piece.symbol && this.notations.form(piece.symbol)?.kind === 'prefix' ? piece.symbol : undefined) ??
          this.notations.operator(piece.sign, 'prefix');
        const form = symbol && this.notations.form(symbol);
        if (symbol && form?.kind === 'prefix') {
          return oma(symbol, this.expression(state, form.precedence));
        }
        /* an infix operator with nothing before it: an empty place on its left */
        state.at--;
        return emptyPlace();
      }
      case 'function': {
        const next = state.pieces[state.at];
        if (
          next?.kind === 'operand' &&
          next.item?.kind === 'box' &&
          next.item.shape === 'fence' &&
          next.item.open === '('
        ) {
          state.at++;
          const args = splitOn(next.item.slots[0], ',').map(one => this.row(one));
          return oma(
            piece.symbol,
            ...(args.length === 1 && isEmptyPlace(args[0]) && !next.item.slots[0].length ? [] : args),
          );
        }
        /* sin x: the function of what follows, as tightly as a product */
        return oma(piece.symbol, this.expression(state, 41));
      }
      case 'binder': {
        /* ∀x, y. body */
        const vars: Om[] = [];
        while (state.at < state.pieces.length) {
          const next = state.pieces[state.at];
          if (next.kind === 'operator' && (next.sign === '.' || next.sign === ':')) {
            state.at++;
            break;
          }
          state.at++;
          if (next.kind === 'operand' && next.om.kind === 'OMV') {
            vars.push(next.om);
          } else if (next.kind === 'operand' && next.om.kind === 'OMATTR' && bare(next.om).kind === 'OMV') {
            vars.push(next.om);
          }
        }
        const body = this.expression(state, 0);
        return ombind(piece.symbol, vars.length ? vars : [omv('x')], body);
      }
      case 'large':
        return this.large(piece.item, state);
    }
  }

  /* ∑, ∏ under k = a over b; ∫ with or without its limits, up to d x; lim under x → a */
  private large(item: Box | Token, state: { pieces: Piece[]; at: number }): Om {
    const sign = item.kind === 'token' ? item.text : item.slots[0][0].kind === 'token' ? item.slots[0][0].text : '';
    const signToken = item.kind === 'token' ? item : (item.slots[0][0] as Token);
    const given = symbolOfToken(signToken);
    if (sign === 'lim') {
      const under = item.kind === 'box' ? item.slots[1] : [];
      const [before, after] = splitOnFirst(under, ['→', '->']);
      const name = before.length === 1 && before[0]?.kind === 'token' ? before[0].text : 'x';
      const body = this.expression(state, 40);
      return oma(
        given ?? oms('limit1', 'limit'),
        after ? this.row(after) : emptyPlace(),
        BOTH_SIDES,
        ombind(LAMBDA, [omv(name)], body),
      );
    }
    if (sign === '∫') {
      const bodyPieces: Piece[] = [];
      let variable: string | undefined;
      while (state.at < state.pieces.length) {
        const next = state.pieces[state.at];
        const after = state.pieces[state.at + 1];
        if (
          next.kind === 'operand' &&
          next.item?.kind === 'token' &&
          DIFFERENTIAL_SIGNS.has(next.item.text) &&
          after?.kind === 'operand' &&
          after.om.kind === 'OMV'
        ) {
          variable = after.om.name;
          state.at += 2;
          break;
        }
        bodyPieces.push(next);
        state.at++;
      }
      const inner = { pieces: bodyPieces, at: 0 };
      let body = bodyPieces.length ? this.expression(inner, 0) : emptyPlace();
      while (inner.at < bodyPieces.length) {
        const before = inner.at;
        const more = this.expression(inner, 0);
        if (inner.at === before) {
          inner.at++;
        }
        body = oma(TIMES, body, more);
      }
      const lambda = ombind(LAMBDA, [omv(variable ?? 'x')], body);
      if (item.kind === 'box' && item.slots.length === 3) {
        const other = signToken.attributes[OTHER];
        const range = other ? oms(other.split('.')[0], other.split('.')[1]) : INTERVAL;
        return oma(oms('calculus1', 'defint'), oma(range, this.row(item.slots[1]), this.row(item.slots[2])), lambda);
      }
      return oma(given && given.name === 'int' ? given : oms('calculus1', 'int'), lambda);
    }
    /* a sum or a product */
    const symbol = given ?? (sign === '∏' ? oms('arith1', 'product') : oms('arith1', 'sum'));
    const under = item.kind === 'box' ? item.slots[1] : [];
    const over = item.kind === 'box' && item.slots.length === 3 ? item.slots[2] : [];
    const [before, after] = splitOnFirst(under, ['=']);
    const name = before.length === 1 && before[0]?.kind === 'token' ? before[0].text : 'k';
    const body = this.expression(state, 40);
    return oma(
      symbol,
      oma(INTEGER_INTERVAL, after ? this.row(after) : emptyPlace(), this.row(over)),
      ombind(LAMBDA, [omv(name)], body),
    );
  }
}

/* the parts of a row between its commas at its top level */
function splitOn(row: Row, sign: string): Row[] {
  const parts: Item[][] = [[]];
  for (const item of row) {
    if (item.kind === 'token' && item.tag === 'mo' && item.text === sign) {
      parts.push([]);
    } else {
      present(parts.at(-1), 'parts.at(-1)').push(item);
    }
  }
  return parts;
}
/* a row before and after the first of some signs */
function splitOnFirst(row: Row, signs: readonly string[]): [Row, Row | undefined] {
  const at = row.findIndex(item => item.kind === 'token' && item.tag === 'mo' && signs.includes(item.text));
  return at < 0 ? [row, undefined] : [row.slice(0, at), row.slice(at + 1)];
}
/* the cells of a table, row by row */
function rowsOfTable(table: Box): Row[][] {
  const columns = table.columns ?? 1;
  const rows: Row[][] = [];
  for (let at = 0; at < table.slots.length; at += columns) {
    rows.push(table.slots.slice(at, at + columns));
  }
  return rows;
}

/* an object kept in an attribute, read again */
function keptOm(xml: string): Om {
  const read = readOpenMath(`<OMOBJ xmlns="${OPENMATH}">${xml}</OMOBJ>`);
  return read.objects[0]?.om ?? ome(oms('moreerrors', 'unexpected'));
}
/* attributions kept in an attribute, read again */
function pairsOf(xml: string): Pair[] {
  const read = readOpenMath(`<OMOBJ xmlns="${OPENMATH}"><OMATTR><OMATP>${xml}</OMATP><OMV name="x"/></OMATTR></OMOBJ>`);
  const om = read.objects[0]?.om;
  return om?.kind === 'OMATTR' ? [...om.pairs] : [];
}

/** The object without the marks the reader leaves while it reads (brackets that grouped). */
export function settled(om: Om): Om {
  const { grouped: _grouped, ...rest } = om as Om & { grouped?: boolean };
  const plainOm = rest as Om;
  switch (plainOm.kind) {
    case 'OMA':
      return { ...plainOm, head: settled(plainOm.head), args: plainOm.args.map(settled) };
    case 'OMBIND':
      return {
        ...plainOm,
        binder: settled(plainOm.binder),
        vars: plainOm.vars.map(settled),
        body: settled(plainOm.body),
      };
    case 'OMATTR':
      return {
        ...plainOm,
        object: settled(plainOm.object),
        pairs: plainOm.pairs.map(pair => ({ key: pair.key, value: settled(pair.value) })),
      };
    case 'OME':
      return { ...plainOm, args: plainOm.args.map(settled) };
    default:
      return plainOm;
  }
}

/** The object a row means, settled. */
export const meaningOf = (row: Row, notations: Notations): Read => {
  const read = omOfRow(row, notations);
  return { om: settled(read.om), readings: read.readings };
};

/** A plain identifier drawn upright, for names that are words. */
export const uprightName = plain;
