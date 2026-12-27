/* The expressions of a report definition: what stands after an equals sign, in the language of Visual Basic, as
   =Sum(Fields!Load.Value) / 1000. The grammar is written for Lark and read by @etalii/lark as LALR(1); what the
   functions come to is in evaluate.ts. */
import { Lark, Token, Tree, type Node } from '@etalii/lark';
import { ExpressionError, readDate, type Expr, type Sign } from '../../../../libraries/library-report/0.0.1/public';

const GRAMMAR = String.raw`
start: expr
?expr: both | expr OR both                 -> joined
?both: negated | both AND negated          -> joined
?negated: compared | NOT negated           -> not_
?compared: linked | compared COMPARE linked -> joined
?linked: sum | linked "&" sum              -> linked
?sum: modulus | sum ADD modulus            -> joined
?modulus: whole | modulus MOD whole        -> joined
?whole: product | whole "\\" product       -> whole
?product: signed | product MUL signed      -> joined
?signed: power | ADD signed                -> signed
?power: postfix | postfix "^" signed       -> power
?postfix: atom
        | postfix "." NAME                 -> member
        | postfix "!" NAME                 -> named
        | postfix "(" [args] ")"           -> call
args: expr ("," expr)*
?atom: NUMBER                              -> number
     | STRING                              -> string
     | DATE                                -> date
     | NAME                                -> name
     | "(" expr ")"
NOT.3: /not\b/i
AND.3: /and(?:also)?\b/i
OR.3: /(?:orelse|or|xor)\b/i
MOD.3: /mod\b/i
COMPARE.3: /<>|<=|>=|=|<|>|like\b|isnot\b|is\b/i
ADD: /[+-]/
MUL: /[*\/]/
NUMBER: /(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?[DRFIL]?/
STRING: /"(?:[^"]|"")*"/
DATE: /#[^#]+#/
NAME: /[A-Za-z_]\w*|\[[^\]]+\]/
%ignore /\s+(?:_\r?\n)?/
`;
let parser: Lark | undefined;
const reads = (): Lark => (parser ??= new Lark(GRAMMAR, { parser: 'lalr', maybePlaceholders: true }));

const isTree = (node: Node | null | undefined): node is Tree => node instanceof Tree;
const word = (node: Node | null | undefined): string => (node instanceof Token ? node.value : '');
/* what stands before an exclamation mark, and what it names */
const COLLECTIONS: Readonly<Record<string, string>> = {
  fields: 'field',
  parameters: 'parameter',
  globals: 'global',
  user: 'global',
  reportitems: 'item',
  variables: 'variable',
};
/* classes of .NET whose functions are called by their own names */
const CLASSES = new Set([
  'math',
  'system',
  'convert',
  'strings',
  'string',
  'datetime',
  'dateandtime',
  'microsoft',
  'visualbasic',
  'dateinterval',
  'dateformat',
  'globals',
]);
const isClass = (expr: Expr): boolean =>
  expr.is === 'ref' && expr.of === 'name' && CLASSES.has(expr.name.toLowerCase());
const SIGNS: Readonly<Record<string, Sign>> = {
  andalso: 'and',
  orelse: 'or',
  is: '=',
  isnot: '<>',
};
function made(node: Node | null | undefined): Expr {
  if (!isTree(node)) {
    throw new ExpressionError('The expression cannot be read.');
  }
  const [a, b, c] = node.children;
  switch (node.data) {
    case 'joined': {
      const sign = word(b).toLowerCase();
      return { is: 'both', sign: SIGNS[sign] ?? (sign as Sign), left: made(a), right: made(c) };
    }
    case 'linked':
      return { is: 'both', sign: '&', left: made(a), right: made(b) };
    case 'whole':
      return { is: 'both', sign: 'div', left: made(a), right: made(b) };
    case 'power':
      return { is: 'both', sign: '^', left: made(a), right: made(b) };
    case 'not_':
      return { is: 'not', over: made(b) };
    case 'signed':
      return word(a) === '-' ? { is: 'minus', over: made(b) } : made(b);
    case 'number':
      return { is: 'value', value: Number(word(a).replace(/[DRFIL]$/, '')) };
    case 'string':
      return { is: 'value', value: word(a).slice(1, -1).replace(/""/g, '"') };
    case 'date': {
      const said = word(a).slice(1, -1).trim();
      const american = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(said);
      const date = readDate(
        american ? `${american[3]}-${american[1]?.padStart(2, '0')}-${american[2]?.padStart(2, '0')}` : said,
      );
      if (!date) {
        throw new ExpressionError(`#${said}# is no date.`);
      }
      return { is: 'value', value: date };
    }
    case 'name': {
      const name = word(a).replace(/^\[|\]$/g, '');
      const known: Readonly<Record<string, Expr>> = {
        true: { is: 'value', value: true },
        false: { is: 'value', value: false },
        nothing: { is: 'value', value: null },
        vbcrlf: { is: 'value', value: '\n' },
        vbnewline: { is: 'value', value: '\n' },
        vblf: { is: 'value', value: '\n' },
        vbtab: { is: 'value', value: '\t' },
      };
      return known[name.toLowerCase()] ?? { is: 'ref', of: 'name', name };
    }
    case 'named': {
      const on = made(a);
      const of = on.is === 'ref' && on.of === 'name' ? COLLECTIONS[on.name.toLowerCase()] : undefined;
      if (!of) {
        throw new ExpressionError(`"!" follows Fields, Parameters, Globals, ReportItems or Variables.`);
      }
      return { is: 'ref', of, name: word(b).replace(/^\[|\]$/g, '') };
    }
    case 'member': {
      const on = made(a);
      const name = word(b);
      /* Fields!Load.Value is the field itself */
      if (on.is === 'ref' && on.of !== 'name' && /^value$/i.test(name)) {
        return on;
      }
      if (isClass(on)) {
        return { is: 'ref', of: 'name', name };
      }
      return { is: 'call', name: name.toLowerCase(), args: [], on };
    }
    case 'call': {
      const args = isTree(b) ? b.children.map(made) : [];
      const on = made(a);
      if (on.is === 'ref' && on.of === 'name') {
        const of = COLLECTIONS[on.name.toLowerCase()];
        const [first] = args;
        /* Fields("Load").Value */
        if (of && first?.is === 'value') {
          return { is: 'ref', of, name: String(first.value) };
        }
        const name = on.name.toLowerCase();
        const [test, yes, no] = args;
        return name === 'iif' && test && yes && no ? { is: 'if', test, yes, no } : { is: 'call', name, args };
      }
      /* .ToString("N0"), and Parameters!Region.Value(0) */
      return on.is === 'call' && !on.args.length ? { ...on, args } : { is: 'call', name: 'at', args, on };
    }
    default:
      throw new ExpressionError('The expression cannot be read.');
  }
}

const kept = new Map<string, Expr | ExpressionError>();
/** An expression of a report, with its equals sign; what cannot be read of it is thrown as an ExpressionError. */
export function readExpression(text: string): Expr {
  const source = text.trim().replace(/^=/, '');
  let found = kept.get(source);
  if (!found) {
    try {
      if (!source.trim()) {
        throw new ExpressionError('The expression is empty.');
      }
      found = made(reads().parse(source).children[0]);
    } catch (error) {
      const at = error as { column?: number; line?: number; token?: { type: string; value: string } };
      found =
        error instanceof ExpressionError
          ? error
          : new ExpressionError(
              at.token?.type === '$END'
                ? 'The expression ends before it is complete.'
                : at.token
                  ? `${JSON.stringify(at.token.value)} is not expected here.`
                  : `The expression cannot be read${at.column === undefined ? '' : ` at letter ${at.column}`}.`,
            );
    }
    if (kept.size > 4000) {
      kept.clear();
    }
    kept.set(source, found);
  }
  if (found instanceof ExpressionError) {
    throw found;
  }
  return found;
}
/** Whether a text of a report is an expression rather than words. */
export const isExpression = (text: string | undefined): text is `=${string}` =>
  !!text && text.trimStart().startsWith('=');
