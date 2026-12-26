/* Popcorn, the linear syntax of OpenMath (Horn and Roozemond, 2009; etalii.adp spec 122, research R3): an object
   written on one line, as a person or an agent types it. A variable is $x, a symbol cd.name, an application f(a, b),
   a binding binder[$x, $y -> body], an attribution object{cd.key -> value}, an error cd.name!(a), a reference #id (or #"address") and
   an id object:id. The operators stand for the symbols of the official content dictionaries, as om2popcorn writes
   them:

     ;  prog1.block          :=  prog1.assignment        ==>  logic1.implies     <=>  logic1.equivalent
     or logic1.or            and logic1.and          = != < <= > >=  relation1
     .. interval1.interval   + - arith1.plus, minus  * /  arith1.times, divide
     // nums1.rational       |  complex1.complex_cartesian                   ^  arith1.power
     -x arith1.unary_minus   [a, b] list1.list       {a, b} set1.set

   The grammar is read by @etalii/lark as LALR(1). Writing gives back the same object when it is read again: brackets
   are written wherever reading would otherwise gather differently, and a negative number is one number. */
import { Lark, Token, Tree, type Node } from '@etalii/lark';
import {
  oma,
  ombind,
  omattr,
  ome,
  omf,
  omi,
  omr,
  oms,
  omstr,
  omv,
  withId,
  type OMS,
  type Om,
} from '../../../../libraries/library-math/0.0.1/public';
import { present } from '../../../../../core/platform/present';

const GRAMMAR = String.raw`
start: expr
?expr: assign | assign (";" assign)+       -> block
?assign: implies | implies ":=" assign     -> assign
?implies: equiv | equiv "==>" equiv        -> implies
?equiv: or_ | or_ "<=>" or_                -> equivalent
?or_: and_ | and_ ("or" and_)+             -> or
?and_: rel | rel ("and" rel)+              -> and
?rel: range | range rel_op range           -> relation
!rel_op: "=" | "!=" | "<" | "<=" | ">" | ">="
?range: sum | sum ".." sum                 -> interval
?sum: product | product (add_op product)+  -> sum
!add_op: "+" | "-"
?product: ratio | ratio (mul_op ratio)+    -> product
!mul_op: "*" | "/"
?ratio: neg | neg "//" neg                 -> rational
      | neg "|" neg                        -> complex
?neg: power | "-" neg                      -> negative
?power: postfix | postfix "^" neg          -> power
?postfix: atom
        | postfix "(" [args] ")"           -> apply
        | postfix "!" "(" [args] ")"       -> error
        | postfix "[" vars "->" expr "]"   -> bind
        | postfix "{" pairs "}"            -> attribution
        | postfix ":" NAME                 -> named
?atom: VARIABLE                            -> variable
     | SYMBOL                              -> symbol
     | INTEGER                             -> integer
     | HEXINTEGER                          -> hexinteger
     | FLOAT                               -> float
     | STRING                              -> string
     | "#" NAME                            -> reference
     | "#" STRING                          -> reference
     | "(" expr ")"                        -> paren
     | "[" [args] "]"                      -> list
     | "{" [args] "}"                      -> set
args: expr ("," expr)*
vars: bound ("," bound)*
bound: VARIABLE ["{" pairs "}"]
pairs: pair ("," pair)*
pair: SYMBOL "->" expr
VARIABLE: /\$[A-Za-z_]\w*/
SYMBOL: /[A-Za-z_]\w*\.[A-Za-z_]\w*/
NAME: /[A-Za-z_]\w*/
HEXINTEGER.2: /0x[0-9A-Fa-f]+/
FLOAT.2: /\d+\.\d+([eE][+-]?\d+)?|\d+[eE][+-]?\d+/
INTEGER: /\d+/
STRING: /"(\\.|[^"\\])*"/
%ignore /\s+/
`;

let parser: Lark | undefined;
const popcornParser = (): Lark => (parser ??= new Lark(GRAMMAR, { parser: 'lalr', maybePlaceholders: true }));

/* what is wrong with a text of Popcorn, in words, and where */
export interface PopcornFault {
  readonly message: string;
  readonly line?: number;
  readonly column?: number;
}
export type PopcornRead =
  { readonly om: Om; readonly fault?: undefined } | { readonly om?: undefined; readonly fault: PopcornFault };

/* the object a text of Popcorn writes, or what is wrong with it */
export function readPopcorn(text: string): PopcornRead {
  if (!text.trim()) {
    return { fault: { message: 'The formula is empty.' } };
  }
  let tree: Tree;
  try {
    tree = popcornParser().parse(text);
  } catch (error) {
    const at = error as { line?: number; column?: number; token?: { type: string; value: string } };
    if (at.line === undefined) {
      return { fault: { message: error instanceof Error ? error.message : String(error) } };
    }
    if (!at.token) {
      return { fault: { message: 'This is not a sign of Popcorn.', line: at.line, column: at.column } };
    }
    if (at.token.type === '$END') {
      return { fault: { message: 'The formula ends before it is complete.' } };
    }
    return {
      fault: { message: `${JSON.stringify(at.token.value)} is not expected here.`, line: at.line, column: at.column },
    };
  }
  try {
    return { om: objectOf(present(tree.children[0], 'tree.children[0]')) };
  } catch (error) {
    return { fault: { message: (error as Error).message } };
  }
}

const RELATIONS: Record<string, string> = { '=': 'eq', '!=': 'neq', '<': 'lt', '<=': 'leq', '>': 'gt', '>=': 'geq' };
const symbolOf = (text: string): OMS => {
  const dot = text.indexOf('.');
  return oms(text.slice(0, dot), text.slice(dot + 1));
};
const isTree = (node: Node | null | undefined): node is Tree => !!node && node instanceof Tree;
const tokenText = (node: Node | null | undefined): string => (node instanceof Token ? node.value : '');
/* the operator a rule of one token holds, as rel_op */
const signOf = (node: Node): string => (isTree(node) ? tokenText(node.children[0]) : tokenText(node));

/* gathered: an application made by a chain of one operator, which the next of the same operator joins */
const GATHERED = new WeakSet<Om>();
const gathered = (om: Om): Om => {
  GATHERED.add(om);
  return om;
};

function objectOf(node: Node): Om {
  if (!isTree(node)) {
    throw new Error(`${JSON.stringify(tokenText(node))} is not expected here.`);
  }
  const c = node.children;
  const at = (n: number): Om => objectOf(present(c[n], 'c[n]'));
  switch (node.data) {
    case 'block':
      return oma(oms('prog1', 'block'), ...c.map(objectOf));
    case 'assign':
      return oma(oms('prog1', 'assignment'), at(0), at(1));
    case 'implies':
      return oma(oms('logic1', 'implies'), at(0), at(1));
    case 'equivalent':
      return oma(oms('logic1', 'equivalent'), at(0), at(1));
    case 'or':
      return oma(oms('logic1', 'or'), ...c.map(objectOf));
    case 'and':
      return oma(oms('logic1', 'and'), ...c.map(objectOf));
    case 'relation':
      return oma(
        oms('relation1', present(RELATIONS[signOf(present(c[1], 'c[1]'))], "RELATIONS[signOf(present(c[1], 'c[1]'))]")),
        at(0),
        at(2),
      );
    case 'interval':
      return oma(oms('interval1', 'interval'), at(0), at(1));
    case 'sum':
      return chained(c, { '+': 'plus', '-': 'minus' }, 'plus');
    case 'product':
      return chained(c, { '*': 'times', '/': 'divide' }, 'times');
    case 'rational':
      return oma(oms('nums1', 'rational'), at(0), at(1));
    case 'complex':
      return oma(oms('complex1', 'complex_cartesian'), at(0), at(1));
    case 'negative': {
      const inner = present(c[0], 'c[0]');
      /* a number written right after its minus is one negative number */
      if (isTree(inner) && (inner.data === 'integer' || inner.data === 'float' || inner.data === 'hexinteger')) {
        const number = objectOf(inner);
        if (number.kind === 'OMI') {
          return omi(`-${number.text}`);
        }
        if (number.kind === 'OMF') {
          return omf(`-${number.dec}`);
        }
      }
      return oma(oms('arith1', 'unary_minus'), at(0));
    }
    case 'power':
      return oma(oms('arith1', 'power'), at(0), at(1));
    case 'apply':
      return oma(at(0), ...argsOf(c[1]));
    case 'error': {
      const head = at(0);
      if (head.kind !== 'OMS') {
        throw new Error('An error is named by a symbol, as cd.name!(...).');
      }
      return ome(head, ...argsOf(c[1]));
    }
    case 'bind':
      return ombind(at(0), (c[1] as Tree).children.map(boundOf), at(2));
    case 'attribution':
      return omattr(pairsOf(c[1] as Tree), at(0));
    case 'named':
      return withId(at(0), tokenText(c[1]));
    case 'variable':
      return omv(tokenText(c[0]).slice(1));
    case 'symbol':
      return symbolOf(tokenText(c[0]));
    case 'integer':
      return omi(tokenText(c[0]));
    case 'hexinteger':
      return omi(`x${tokenText(c[0]).slice(2).toUpperCase()}`);
    case 'float':
      return omf(tokenText(c[0]));
    case 'string':
      return omstr(JSON.parse(tokenText(c[0])) as string);
    case 'reference': {
      const name = tokenText(c[0]);
      return omr(name.startsWith('"') ? (JSON.parse(name) as string) : `#${name}`);
    }
    case 'paren': {
      /* what is in brackets is never joined by the chain around it */
      const inner = at(0);
      GATHERED.delete(inner);
      return inner;
    }
    case 'list':
      return oma(oms('list1', 'list'), ...argsOf(c[0]));
    case 'set':
      return oma(oms('set1', 'set'), ...argsOf(c[0]));
    default:
      throw new Error(`Popcorn has no ${node.data}.`);
  }
}

/* a chain such as a + b - c + d, read from the left: + joins the plus before it, - makes a minus of two */
function chained(children: readonly Node[], names: Record<string, string>, joins: string): Om {
  let acc = objectOf(present(children[0], 'children[0]'));
  for (let n = 1; n < children.length; n += 2) {
    const name = present(
      names[signOf(present(children[n], 'children[n]'))],
      "names[signOf(present(children[n], 'children[n]'))]",
    );
    const next = objectOf(present(children[n + 1], 'children[n + 1]'));
    if (
      name === joins &&
      GATHERED.has(acc) &&
      acc.kind === 'OMA' &&
      acc.head.kind === 'OMS' &&
      acc.head.name === joins
    ) {
      acc = gathered(oma(acc.head, ...acc.args, next));
    } else {
      acc = name === joins ? gathered(oma(oms('arith1', name), acc, next)) : oma(oms('arith1', name), acc, next);
    }
  }
  return acc;
}
const argsOf = (node: Node | null | undefined): Om[] => (isTree(node) ? node.children.map(objectOf) : []);
function boundOf(node: Node): Om {
  const tree = node as Tree;
  const variable = omv(tokenText(tree.children[0]).slice(1));
  return isTree(tree.children[1]) ? omattr(pairsOf(tree.children[1]), variable) : variable;
}
const pairsOf = (tree: Tree) =>
  tree.children.map(pair => {
    const [key, value] = (pair as Tree).children;
    return { key: symbolOf(tokenText(key)), value: objectOf(present(value, 'value')) };
  });

/* ---- writing ---- */

/* how tightly each operator binds: the higher, the tighter */
const P = {
  block: 10,
  assign: 20,
  implies: 30,
  equivalent: 40,
  or: 50,
  and: 60,
  relation: 70,
  interval: 80,
  sum: 90,
  product: 100,
  ratio: 110,
  neg: 120,
  power: 130,
  postfix: 140,
  atom: 150,
} as const;
interface Operator {
  readonly sign: string;
  readonly at: number;
  /* gathers any number of operands, as a + b + c */
  readonly many?: boolean;
  /* the operand on the right binds as tightly as the operator, as a - b - c is (a - b) - c */
  readonly left?: boolean;
  readonly right?: boolean;
}
const INFIX: Record<string, Operator> = {
  'prog1.block': { sign: '; ', at: P.block, many: true },
  'prog1.assignment': { sign: ' := ', at: P.assign, right: true },
  'logic1.implies': { sign: ' ==> ', at: P.implies },
  'logic1.equivalent': { sign: ' <=> ', at: P.equivalent },
  'logic1.or': { sign: ' or ', at: P.or, many: true },
  'logic1.and': { sign: ' and ', at: P.and, many: true },
  'relation1.eq': { sign: ' = ', at: P.relation },
  'relation1.neq': { sign: ' != ', at: P.relation },
  'relation1.lt': { sign: ' < ', at: P.relation },
  'relation1.leq': { sign: ' <= ', at: P.relation },
  'relation1.gt': { sign: ' > ', at: P.relation },
  'relation1.geq': { sign: ' >= ', at: P.relation },
  'interval1.interval': { sign: ' .. ', at: P.interval },
  'arith1.plus': { sign: ' + ', at: P.sum, many: true },
  'arith1.minus': { sign: ' - ', at: P.sum, left: true },
  'arith1.times': { sign: ' * ', at: P.product, many: true },
  'arith1.divide': { sign: ' / ', at: P.product, left: true },
  'nums1.rational': { sign: ' // ', at: P.ratio },
  'complex1.complex_cartesian': { sign: ' | ', at: P.ratio },
  'arith1.power': { sign: '^', at: P.power, right: true },
};

/* The Popcorn of an object, or undefined where it holds what Popcorn cannot write: bytes or another format. */
export function popcornOf(om: Om): string | undefined {
  try {
    return written(om).text;
  } catch {
    return undefined;
  }
}

interface Written {
  readonly text: string;
  readonly at: number;
}
const inBrackets = (w: Written, least: number): string => (w.at < least ? `(${w.text})` : w.text);

function written(om: Om): Written {
  const plain = writtenPlain(om);
  if (!om.id) {
    return plain;
  }
  return { text: `${inBrackets(plain, P.postfix)}:${om.id}`, at: P.postfix };
}
function writtenPlain(om: Om): Written {
  switch (om.kind) {
    case 'OMV':
      return { text: `$${om.name}`, at: P.atom };
    case 'OMS':
      return { text: `${om.cd}.${om.name}`, at: P.atom };
    case 'OMI': {
      const negative = om.text.trim().startsWith('-');
      const digits = om.text.trim().replace(/^-/, '');
      const text = digits.startsWith('x') ? `0x${digits.slice(1)}` : digits;
      return negative ? { text: `-${text}`, at: P.neg } : { text, at: P.atom };
    }
    case 'OMF': {
      const value = om.dec ?? String(floatOfHex(om.hex ?? '0'));
      const negative = value.startsWith('-');
      const digits = value.replace(/^-/, '');
      const text = /[.eE]/.test(digits) ? digits : `${digits}.0`;
      return negative ? { text: `-${text}`, at: P.neg } : { text, at: P.atom };
    }
    case 'OMSTR':
      return { text: JSON.stringify(om.text), at: P.atom };
    case 'OMR':
      return { text: /^#[A-Za-z_]\w*$/.test(om.href) ? om.href : `#${JSON.stringify(om.href)}`, at: P.atom };
    case 'OMB':
    case 'OMFOREIGN':
      throw new Error('Popcorn cannot write this.');
    case 'OME':
      return {
        text: `${om.symbol.cd}.${om.symbol.name}!(${om.args.map(arg => written(arg).text).join(', ')})`,
        at: P.postfix,
      };
    case 'OMATTR': {
      const pairs = om.pairs.map(pair => `${pair.key.cd}.${pair.key.name} -> ${written(pair.value).text}`).join(', ');
      return { text: `${inBrackets(written(om.object), P.postfix)}{${pairs}}`, at: P.postfix };
    }
    case 'OMBIND': {
      const vars = om.vars.map(variable => written(variable).text).join(', ');
      return {
        text: `${inBrackets(written(om.binder), P.postfix)}[${vars} -> ${written(om.body).text}]`,
        at: P.postfix,
      };
    }
    case 'OMA':
      return writtenApplication(om.head, om.args);
  }
}

function writtenApplication(head: Om, args: readonly Om[]): Written {
  const key = head.kind === 'OMS' && !head.id ? `${head.cd}.${head.name}` : '';
  if (key === 'list1.list') {
    return { text: `[${args.map(arg => written(arg).text).join(', ')}]`, at: P.atom };
  }
  if (key === 'set1.set') {
    return { text: `{${args.map(arg => written(arg).text).join(', ')}}`, at: P.atom };
  }
  if (key === 'arith1.unary_minus' && args.length === 1) {
    const operand = written(present(args[0], 'args[0]'));
    /* a number right after a minus would read as one negative number */
    const number = present(args[0], 'args[0]').kind === 'OMI' || present(args[0], 'args[0]').kind === 'OMF';
    return { text: `-${number || operand.at < P.neg ? `(${operand.text})` : operand.text}`, at: P.neg };
  }
  const operator = INFIX[key];
  if (operator && (operator.many ? args.length >= 2 : args.length === 2)) {
    const parts = args.map((arg, n) => {
      const w = written(arg);
      /* an operand of the same strength is bracketed where reading would gather it otherwise */
      if (operator.many) {
        return inBrackets(w, operator.at + 1);
      }
      if (operator.right) {
        return inBrackets(w, n === 0 ? operator.at + 1 : operator.at === P.power ? P.neg : operator.at);
      }
      if (operator.left) {
        return inBrackets(w, n === 0 ? operator.at : operator.at + 1);
      }
      return inBrackets(w, operator.at + 1);
    });
    return { text: parts.join(operator.sign), at: operator.at };
  }
  return {
    text: `${inBrackets(written(head), P.postfix)}(${args.map(arg => written(arg).text).join(', ')})`,
    at: P.postfix,
  };
}

/* the number the hexadecimal of 64 bits writes */
function floatOfHex(hex: string): number {
  const view = new DataView(new ArrayBuffer(8));
  view.setBigUint64(0, BigInt(`0x${hex || '0'}`));
  return view.getFloat64(0);
}
