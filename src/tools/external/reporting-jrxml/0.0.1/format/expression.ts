/* The expressions of a JasperReports report, which are Java, as $F{Load} / 1000 and $V{Load_Sum} > 700 ? "High" : "Low".
   The grammar is written for Lark and read by @etalii/lark as LALR(1); what the names and the methods come to is in
   evaluate.ts.

   A report says a fixed text as a text of Java, in quotes. A person who types in Plicea types words, so what a value of
   the report is, is said in one of two ways: words as they are, or an expression, which is one where it names a field, a
   variable or a parameter of the report, or starts with an equals sign, as =new java.util.Date(). spoken and written go
   from the one to the other. */
import { Lark, Token, Tree, type Node } from '@etalii/lark';
import { ExpressionError, type Expr, type Sign } from '../../../../libraries/library-report/0.0.1/public';

const GRAMMAR = String.raw`
start: expr
?expr: either | either "?" expr ":" expr     -> choice
?either: both | either OR both               -> joined
?both: equal | both AND equal                -> joined
?equal: compared | equal EQUAL compared      -> joined
?compared: sum | compared COMPARE sum        -> joined
?sum: product | sum ADD product              -> joined
?product: signed | product MUL signed        -> joined
?signed: postfix | ADD signed                -> signed
       | "!" signed                          -> not_
       | CAST signed                         -> cast
?postfix: atom
        | postfix "." NAME                   -> member
        | postfix "." NAME "(" [args] ")"    -> method
        | postfix "[" expr "]"               -> at
args: expr ("," expr)*
?atom: NUMBER                                -> number
     | STRING                                -> string
     | REFERENCE                             -> reference
     | NAME                                  -> name
     | NAME "(" [args] ")"                   -> call
     | NEW "(" [args] ")"                    -> made
     | NEW "[" "]" "{" [args] "}"            -> listed
     | "(" expr ")"
OR.3: "||"
AND.3: "&&"
EQUAL.3: /==|!=/
COMPARE.2: /<=|>=|<|>/
ADD: /[+-]/
MUL: /[*\/%]/
CAST.4: /\(\s*(?:java\.(?:lang|util|math)\.)?(?:Object|String|Number|Integer|Long|Double|Float|Short|BigDecimal|BigInteger|Date|Boolean|int|long|double|float)\s*\)/
NEW.4: /new\s+[A-Za-z_][\w.]*/
NUMBER: /(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?[lLfFdD]?/
STRING: /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/
REFERENCE: /\$[FVPR]\{[^{}]+\}/
NAME: /[A-Za-z_]\w*/
%ignore /\s+/
%ignore /\/\/[^\n]*/
%ignore /\/\*[^*]*\*+(?:[^\/*][^*]*\*+)*\//
`;
let parser: Lark | undefined;
const reads = (): Lark => (parser ??= new Lark(GRAMMAR, { parser: 'lalr', maybePlaceholders: true }));

const isTree = (node: Node | null | undefined): node is Tree => node instanceof Tree;
const word = (node: Node | null | undefined): string => (node instanceof Token ? node.value : '');
const SIGNS: Readonly<Record<string, Sign>> = { '||': 'or', '&&': 'and', '==': '=', '!=': '<>', '%': 'mod' };
const REFERENCES: Readonly<Record<string, string>> = { F: 'field', V: 'variable', P: 'parameter', R: 'resource' };
const ESCAPES: Readonly<Record<string, string>> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' };
/** The text a string of Java stands for. */
export const unquoted = (said: string): string =>
  said
    .slice(1, -1)
    .replace(/\\(?:u+([0-9a-fA-F]{4})|(.))/gs, (_, code: string | undefined, sign: string | undefined) =>
      code ? String.fromCharCode(Number.parseInt(code, 16)) : (ESCAPES[sign ?? ''] ?? sign ?? ''),
    );
/** A text as a string of Java. */
export const quoted = (text: string): string =>
  `"${text
    .replace(/[\\"]/g, sign => `\\${sign}`)
    .replace(/\r?\n/g, String.raw`\n`)
    .replace(/\t/g, String.raw`\t`)}"`;

const argsOf = (node: Node | null | undefined): Expr[] => (isTree(node) ? node.children.map(made) : []);
/* a name with dots, as a class is written: java.util.Date */
const dotted = (expr: Expr): string | undefined => (expr.is === 'ref' && expr.of === 'name' ? expr.name : undefined);
function made(node: Node | null | undefined): Expr {
  if (!isTree(node)) {
    throw new ExpressionError('The expression cannot be read.');
  }
  const [a, b, c] = node.children;
  switch (node.data) {
    case 'choice':
      return { is: 'if', test: made(a), yes: made(b), no: made(c) };
    case 'joined':
      return { is: 'both', sign: SIGNS[word(b)] ?? (word(b) as Sign), left: made(a), right: made(c) };
    case 'signed':
      return word(a) === '-' ? { is: 'minus', over: made(b) } : made(b);
    case 'not_':
      return { is: 'not', over: made(a) };
    case 'cast':
      return made(b);
    case 'number':
      return { is: 'value', value: Number(word(a).replace(/[lLfFdD]$/, '')) };
    case 'string':
      return { is: 'value', value: unquoted(word(a)) };
    case 'reference':
      return { is: 'ref', of: REFERENCES[word(a)[1] ?? ''] ?? 'field', name: word(a).slice(3, -1) };
    case 'name': {
      const name = word(a);
      return name === 'null'
        ? { is: 'value', value: null }
        : name === 'true' || name === 'false'
          ? { is: 'value', value: name === 'true' }
          : { is: 'ref', of: 'name', name };
    }
    case 'member': {
      const on = made(a);
      const before = dotted(on);
      return before === undefined
        ? { is: 'call', name: word(b), args: [], on }
        : { is: 'ref', of: 'name', name: `${before}.${word(b)}` };
    }
    case 'method':
      return { is: 'call', name: word(b), args: argsOf(c), on: made(a) };
    case 'call':
      return { is: 'call', name: word(a), args: argsOf(b) };
    case 'made':
      return {
        is: 'call',
        name: `new ${word(a)
          .replace(/^new\s+/, '')
          .replace(/^.*\./, '')}`,
        args: argsOf(b),
      };
    default:
      throw new ExpressionError('A list is not worked out here.');
  }
}

const kept = new Map<string, Expr | ExpressionError>();
/** An expression of Java, as the report holds it; what cannot be read of it is thrown as an ExpressionError. */
export function readJava(text: string): Expr {
  const source = text.trim();
  let found = kept.get(source);
  if (!found) {
    try {
      if (!source) {
        throw new ExpressionError('The expression is empty.');
      }
      found = made(reads().parse(source).children[0]);
    } catch (error) {
      const at = error as { column?: number; token?: { type: string; value: string } };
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

const NAMES_SOMETHING = /\$[FVP]\{[^{}]+\}/;
/** Whether what is said is an expression rather than words. */
export const isExpression = (said: string | undefined): boolean =>
  !!said && (said.trimStart().startsWith('=') || NAMES_SOMETHING.test(said));
/** The expression of Java something said is, without the equals sign before it. */
export const javaIn = (said: string): string => said.trim().replace(/^=\s*/, '');
const ONLY_TEXT = /^\s*"(?:[^"\\]|\\.)*"\s*$/s;
const ONLY_NUMBER = /^\s*-?\d+(?:\.\d+)?[dDfFlL]?\s*$/;
/** What a value of the report is, as a person reads and types it: a fixed text or number as it is, else an expression. */
export function spoken(java: string | undefined): string {
  const source = java?.trim() ?? '';
  if (!source || source === 'null') {
    return '';
  }
  if (ONLY_TEXT.test(source)) {
    const words = unquoted(source);
    return isExpression(words) ? `=${source}` : words;
  }
  if (ONLY_NUMBER.test(source)) {
    return source.replace(/[dDfFlL]$/, '');
  }
  return NAMES_SOMETHING.test(source) ? source : `=${source}`;
}
/** What is said as the expression of Java the report keeps: words in quotes, or, where a number is asked, as it is. */
export const written = (said: string, number = false): string =>
  isExpression(said)
    ? javaIn(said)
    : number && ONLY_NUMBER.test(said)
      ? said.trim()
      : number && !said.trim()
        ? 'null'
        : quoted(said);

/* what is measured over the rows of a data set: a variable of the report named after its field and how it is reckoned,
   which is declared where the report has none (write.ts) */
export const MEASURED: Readonly<Record<string, string>> = {
  Sum: 'Sum',
  Average: 'Average',
  Count: 'Count',
  DistinctCount: 'Count of different ones',
  Lowest: 'Lowest',
  Highest: 'Highest',
  First: 'First',
};
const VARIABLE = /^\s*\$V\{(\w+)_(Sum|Average|Count|DistinctCount|Lowest|Highest|First)\}\s*$/;
const FIELD = /^\s*\$F\{([^{}]+)\}\s*$/;
/** The field and the measure an expression is made of, where it is only that. */
export function splitOf(said: string): { field: string; measure: string } | undefined {
  const field = FIELD.exec(said);
  if (field) {
    return { field: field[1] ?? '', measure: '' };
  }
  const variable = VARIABLE.exec(said);
  return variable ? { field: variable[1] ?? '', measure: variable[2] ?? '' } : undefined;
}
