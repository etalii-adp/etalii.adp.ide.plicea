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
import { type OMS, type Om, ome, oms } from '../openmath/meaning';
import { type Attributes, type Box, type Item, type Row, type Token, box, token } from '../items-of';
import { omXml } from '../openmath/om-xml';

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
export const LAMBDA = oms('fns1', 'lambda');
export const INTERVAL = oms('interval1', 'interval');
export const INTEGER_INTERVAL = oms('interval1', 'integer_interval');
export const BOTH_SIDES = oms('limit1', 'both_sides');
export const TIMES = oms('arith1', 'times');
export const POWER = oms('arith1', 'power');
export const DIVIDE = oms('arith1', 'divide');
export const ROOT = oms('arith1', 'root');
export const ABS = oms('arith1', 'abs');
export const DIFFERENTIAL_SIGNS: ReadonlySet<string> = new Set(['d', 'ⅆ']);

/** An empty place, as a formula keeps it. */
export const emptyPlace = (): Om => ome(EMPTY);
export const isEmptyPlace = (om: Om): boolean => om.kind === 'OME' && sameSymbol(om.symbol, EMPTY) && !om.args.length;
export const sameSymbol = (one: OMS, other: OMS): boolean => one.cd === other.cd && one.name === other.name;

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

export const symbolAttributes = (symbol: OMS): Attributes => ({ [CD]: symbol.cd, [NAME]: symbol.name });
export const symbolOfToken = (item: Token): OMS | undefined =>
  item.attributes[CD] !== undefined && item.attributes[NAME] !== undefined
    ? oms(item.attributes[CD], item.attributes[NAME])
    : undefined;

/* ------------------------------------------------------------------------------------------------- meaning to tree */

export const NO_PRECEDENCE = 1000;
export const comma = (): Token => token('mo', ',');
const group = (row: Row): Box => box('fence', [row], { open: '(', close: ')', attributes: { [OM]: 'group' } });
export const plain = (text: string): Token => token('mi', text, { mathvariant: 'normal' });

export interface Drawn {
  readonly items: Item[];
  /* how tightly it holds together: a part of looser precedence than what holds it is put in brackets */
  readonly precedence: number;
}

/** An object kept whole in an attribute, drawn as a marked box that says what it is. */
export function kept(om: Om, label: string): Drawn {
  return {
    items: [
      box('group', [[token('mtext', label)]], { tag: 'merror', attributes: { [OM]: 'kept', [OM_XML]: omXml(om) } }),
    ],
    precedence: NO_PRECEDENCE,
  };
}

/* A formula with the id of the object it shows. */
export function withIdOn(drawn_: Drawn, id: string | undefined): Drawn {
  if (id === undefined) {
    return drawn_;
  }
  return {
    items: [box('group', [drawn_.items], { tag: 'mrow', attributes: { [OM_ID]: id } })],
    precedence: drawn_.precedence,
  };
}

/* a number, a negative one with its minus sign in it, as one number and not the negation of one */
export function number(value: string, attributes: Attributes): Drawn {
  return {
    items: [token('mn', value.replace(/^-/, '−'), attributes)],
    precedence: value.startsWith('-') ? 45 : NO_PRECEDENCE,
  };
}

/* The number eight bytes in hexadecimal stand for. */
export function floatOfHex(hex: string): number {
  const view = new DataView(new ArrayBuffer(8));
  view.setBigUint64(0, BigInt('0x' + hex));
  return view.getFloat64(0);
}

/* a part, in brackets where it holds together more loosely than the place it is put in */
export const part = (drawn_: Drawn, needs: number): Item[] =>
  drawn_.precedence < needs ? [group(drawn_.items)] : drawn_.items;

/* the variable and body of a lambda, where an object is one */
export function lambdaOf(om: Om): { name: string; body: Om } | undefined {
  if (om.kind !== 'OMBIND' || om.binder.kind !== 'OMS' || !sameSymbol(om.binder, LAMBDA) || om.vars.length !== 1) {
    return undefined;
  }
  const [variable] = om.vars;
  return variable?.kind === 'OMV' ? { name: variable.name, body: om.body } : undefined;
}
