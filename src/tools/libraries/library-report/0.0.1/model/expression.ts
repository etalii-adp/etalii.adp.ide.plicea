/* An expression of a report, read from the language of its format into one shape, and worked out. A format reads its
   language with a grammar of its own and says what its names and functions come to (Scope); what every language shares,
   the operators and the sums over the rows of a data set, is here. */
import { compared, keyOf, numberOf, textOfValue, type Value } from './values';

export type Expr =
  | { readonly is: 'value'; readonly value: Value }
  /* what a format names: a field, a parameter, a variable, a global, by what of these it is */
  | { readonly is: 'ref'; readonly of: string; readonly name: string }
  | { readonly is: 'not' | 'minus'; readonly over: Expr }
  | { readonly is: 'both'; readonly sign: Sign; readonly left: Expr; readonly right: Expr }
  | { readonly is: 'if'; readonly test: Expr; readonly yes: Expr; readonly no: Expr }
  /* a function, or one of what stands before it (on) */
  | { readonly is: 'call'; readonly name: string; readonly args: readonly Expr[]; readonly on?: Expr };
export type Sign =
  | '+'
  | '-'
  | '*'
  | '/'
  | 'div'
  | 'mod'
  | '^'
  | '&'
  | '='
  | '<>'
  | '<'
  | '<='
  | '>'
  | '>='
  | 'and'
  | 'or'
  | 'xor'
  | 'like';

/* why an expression cannot be read or worked out, in words for the person who wrote it */
export class ExpressionError extends Error {}

/* what the names and the functions of an expression come to where it is worked out */
export interface Scope {
  readonly ref: (of: string, name: string) => Value;
  readonly call: (name: string, args: readonly Expr[], on: Expr | undefined, scope: Scope) => Value;
}

const isTrue = (value: Value): boolean =>
  typeof value === 'string' ? value.toLowerCase() === 'true' : value instanceof Date || !!value;
function reckoned(sign: '+' | '-' | '*' | '/' | 'div' | 'mod' | '^', a: Value, b: Value): Value {
  if (a === null || b === null) {
    /* nothing counts as 0, and nothing with nothing stays nothing */
    if (a === null && b === null) {
      return null;
    }
  }
  const [x, y] = [a === null ? 0 : numberOf(a), b === null ? 0 : numberOf(b)];
  if (x === undefined || y === undefined) {
    throw new ExpressionError(`"${textOfValue(x === undefined ? a : b)}" is no number.`);
  }
  if ((a instanceof Date || b instanceof Date) && (sign === '+' || sign === '-')) {
    /* a date and a number of days, or the days between two dates */
    const day = 86_400_000;
    if (a instanceof Date && b instanceof Date) {
      return (x - y) / day;
    }
    return new Date(a instanceof Date ? x + (sign === '+' ? y : -y) * day : y + x * day);
  }
  switch (sign) {
    case '+':
      return x + y;
    case '-':
      return x - y;
    case '*':
      return x * y;
    case '/':
      return y === 0 ? null : x / y;
    case 'div':
      return y === 0 ? null : Math.trunc(x / y);
    case 'mod':
      return y === 0 ? null : x % y;
    case '^':
      return x ** y;
  }
}
const like = (text: string, pattern: string): boolean => {
  /* * for any letters and ? for one, matched letter by letter so that no pattern takes long */
  let reached = new Set([0]);
  for (const sign of pattern) {
    const next = new Set<number>();
    for (const at of reached) {
      if (sign === '*') {
        for (let to = at; to <= text.length; to++) {
          next.add(to);
        }
      } else if (at < text.length && (sign === '?' || text[at] === sign)) {
        next.add(at + 1);
      }
    }
    reached = next;
  }
  return reached.has(text.length);
};
function combined(sign: Sign, a: Value, b: Value): Value {
  switch (sign) {
    case '&':
      return textOfValue(a) + textOfValue(b);
    case '+':
      return (typeof a === 'string' && numberOf(a) === undefined) ||
        (typeof b === 'string' && numberOf(b) === undefined)
        ? textOfValue(a) + textOfValue(b)
        : typeof a === 'string' && typeof b === 'string'
          ? a + b
          : reckoned('+', a, b);
    case '-':
    case '*':
    case '/':
    case 'div':
    case 'mod':
    case '^':
      return reckoned(sign, a, b);
    case '=':
      return a === null || b === null ? a === b : compared(a, b) === 0;
    case '<>':
      return a === null || b === null ? a !== b : compared(a, b) !== 0;
    case '<':
      return compared(a, b) < 0;
    case '<=':
      return compared(a, b) <= 0;
    case '>':
      return compared(a, b) > 0;
    case '>=':
      return compared(a, b) >= 0;
    case 'xor':
      return isTrue(a) !== isTrue(b);
    case 'and':
      return isTrue(a) && isTrue(b);
    case 'or':
      return isTrue(a) || isTrue(b);
    case 'like':
      return like(textOfValue(a), textOfValue(b));
  }
}
/** What an expression comes to; what it cannot come to is thrown as an ExpressionError. */
export function worked(expr: Expr, scope: Scope): Value {
  switch (expr.is) {
    case 'value':
      return expr.value;
    case 'ref':
      return scope.ref(expr.of, expr.name);
    case 'not':
      return !isTrue(worked(expr.over, scope));
    case 'minus': {
      const value = worked(expr.over, scope);
      return value === null ? null : reckoned('-', 0, value);
    }
    case 'if':
      return worked(isTrue(worked(expr.test, scope)) ? expr.yes : expr.no, scope);
    case 'both': {
      const left = worked(expr.left, scope);
      if (expr.sign === 'and' && !isTrue(left)) {
        return false;
      }
      if (expr.sign === 'or' && isTrue(left)) {
        return true;
      }
      return combined(expr.sign, left, worked(expr.right, scope));
    }
    case 'call':
      return scope.call(expr.name, expr.args, expr.on, scope);
  }
}
export { isTrue };

/** Every part of an expression, itself first. */
export function partsOf(expr: Expr): Expr[] {
  switch (expr.is) {
    case 'value':
    case 'ref':
      return [expr];
    case 'not':
    case 'minus':
      return [expr, ...partsOf(expr.over)];
    case 'both':
      return [expr, ...partsOf(expr.left), ...partsOf(expr.right)];
    case 'if':
      return [expr, ...partsOf(expr.test), ...partsOf(expr.yes), ...partsOf(expr.no)];
    case 'call':
      return [expr, ...(expr.on ? partsOf(expr.on) : []), ...expr.args.flatMap(partsOf)];
  }
}

/* what is made of the values of several rows */
export const AGGREGATES = [
  'sum',
  'avg',
  'count',
  'countdistinct',
  'min',
  'max',
  'first',
  'last',
  'stdev',
  'var',
] as const;
export type Aggregate = (typeof AGGREGATES)[number];
export const isAggregate = (name: string): name is Aggregate => AGGREGATES.includes(name as Aggregate);
/** What some values come to together; nothing where there is none. */
export function aggregated(how: Aggregate, values: readonly Value[]): Value {
  const said = values.filter(one => one !== null);
  switch (how) {
    case 'count':
      return said.length;
    case 'countdistinct':
      return new Set(said.map(keyOf)).size;
    case 'first':
      return values[0] ?? null;
    case 'last':
      return values.at(-1) ?? null;
    case 'min':
      return said.reduce<Value>((least, one) => (least === null || compared(one, least) < 0 ? one : least), null);
    case 'max':
      return said.reduce<Value>((most, one) => (most === null || compared(one, most) > 0 ? one : most), null);
    case 'sum':
    case 'avg':
    case 'stdev':
    case 'var': {
      const numbers = said.map(one => {
        const number = numberOf(one);
        if (number === undefined) {
          throw new ExpressionError(`"${textOfValue(one)}" is no number.`);
        }
        return number;
      });
      if (!numbers.length) {
        return null;
      }
      const sum = numbers.reduce((all, one) => all + one, 0);
      if (how === 'sum') {
        return sum;
      }
      const mean = sum / numbers.length;
      if (how === 'avg') {
        return mean;
      }
      if (numbers.length < 2) {
        return null;
      }
      const variance = numbers.reduce((all, one) => all + (one - mean) ** 2, 0) / (numbers.length - 1);
      return how === 'var' ? variance : Math.sqrt(variance);
    }
  }
}
