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
import { Lark, type Node, Token, Tree } from '@etalii/lark';
import {
  type OMS,
  type Om,
  oma,
  omattr,
  ombind,
  ome,
  omf,
  omi,
  omr,
  oms,
  omstr,
  omv,
  withId,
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
  readonly column?: number | undefined;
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
