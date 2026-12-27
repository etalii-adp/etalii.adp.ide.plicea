/* What the names and the methods of a report's Java come to: the fields of the row, the variables and the parameters,
   the methods of texts, numbers and dates that reports use, and the functions JasperReports adds. A class that is not
   known here is said, and the rest of the report shows. */
import {
  compared,
  ExpressionError,
  formatted,
  isTrue,
  numberOf,
  readDate,
  readNumber,
  textOfValue,
  worked,
  type Expr,
  type Row,
  type Scope,
  type Value,
} from '../../../../libraries/library-report/0.0.1/public';
import { isExpression, javaIn, readJava } from './expression';

/* what holds where an expression is worked out: a row, and what the variables are at it */
export interface Where {
  readonly row: Row | undefined;
  readonly fields: ReadonlySet<string>;
  readonly variables: ReadonlyMap<string, Value>;
  readonly parameters: ReadonlyMap<string, Value>;
}
export const NOWHERE: Where = { row: undefined, fields: new Set(), variables: new Map(), parameters: new Map() };

const DAY = 86_400_000;
const text = (value: Value | undefined): string => textOfValue(value ?? null);
const number = (value: Value | undefined): number => {
  const found = value === null || value === undefined ? undefined : numberOf(value);
  if (found === undefined) {
    throw new ExpressionError(
      value === null || value === undefined ? 'There is no number.' : `"${text(value)}" is no number.`,
    );
  }
  return found;
};
const dateOf = (value: Value | undefined): Date => {
  const date = value instanceof Date ? value : typeof value === 'number' ? new Date(value) : readDate(text(value));
  if (!date) {
    throw new ExpressionError(`"${text(value)}" is no date.`);
  }
  return date;
};
const now = (): Date => {
  const at = new Date();
  return new Date(
    Date.UTC(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes(), at.getSeconds()),
  );
};
const added = (value: Value | undefined, months: number, days: number): Date => {
  const from = dateOf(value);
  const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(to.getTime() + (Math.min(from.getUTCDate(), last) - 1 + days) * DAY + (from.getTime() % DAY));
};
/* a text with its values put in as Java's String.format does it: %s, %d, %.1f, %,d, %% */
function filled(pattern: string, values: ReadonlyArray<Value | undefined>): string {
  let next = 0;
  return pattern.replace(
    /%(?:(\d{1,3})\$)?([-,0+ ]{0,5})(\d{0,4})(?:\.(\d{1,3}))?([sdfn%])/g,
    (_, place: string | undefined, flags: string, width: string, digits: string | undefined, kind: string) => {
      if (kind === '%' || kind === 'n') {
        return kind === '%' ? '%' : '\n';
      }
      const value = values[place ? Number(place) - 1 : next++] ?? null;
      const comma = flags.includes(',') ? '#,##0' : '0';
      const said =
        kind === 's'
          ? text(value)
          : formatted(number(value), kind === 'd' ? comma : `${comma}.${'0'.repeat(Number(digits ?? 6))}`);
      return flags.includes('-')
        ? said.padEnd(Number(width))
        : said.padStart(Number(width), flags.includes('0') ? '0' : ' ');
    },
  );
}
const rounded = (value: number, digits: number): number => {
  const k = 10 ** digits;
  return Math.sign(value) * (Math.round(Math.abs(value) * k + 1e-9) / k);
};

/* the methods of a value */
const METHODS: Readonly<Record<string, (on: Value, ...args: Array<Value | undefined>) => Value>> = {
  toString: text,
  equals: (on, to) => (on === null || to === null ? on === to : compared(on, to ?? null) === 0),
  equalsIgnoreCase: (on, to) => text(on).toLowerCase() === text(to).toLowerCase(),
  compareTo: (on, to) => Math.sign(compared(on, to ?? null)),
  length: on => text(on).length,
  isEmpty: on => !text(on),
  isBlank: on => !text(on).trim(),
  trim: on => text(on).trim(),
  strip: on => text(on).trim(),
  toUpperCase: on => text(on).toUpperCase(),
  toLowerCase: on => text(on).toLowerCase(),
  substring: (on, from, to) => text(on).slice(number(from), to === undefined ? undefined : number(to)),
  charAt: (on, at) => text(on).charAt(number(at)),
  indexOf: (on, find) => text(on).indexOf(text(find)),
  contains: (on, find) => text(on).includes(text(find)),
  startsWith: (on, find) => text(on).startsWith(text(find)),
  endsWith: (on, find) => text(on).endsWith(text(find)),
  replace: (on, from, to) => (text(from) ? text(on).split(text(from)).join(text(to)) : text(on)),
  concat: (on, more) => text(on) + text(more),
  repeat: (on, count) => text(on).repeat(Math.min(1000, Math.max(0, number(count)))),
  intValue: on => Math.trunc(number(on)),
  longValue: on => Math.trunc(number(on)),
  doubleValue: number,
  floatValue: number,
  booleanValue: on => isTrue(on),
  add: (on, to) => number(on) + number(to),
  subtract: (on, to) => number(on) - number(to),
  multiply: (on, to) => number(on) * number(to),
  divide: (on, to, digits) => {
    const by = number(to);
    return by === 0 ? null : typeof digits === 'number' ? rounded(number(on) / by, digits) : number(on) / by;
  },
  negate: on => -number(on),
  abs: on => Math.abs(number(on)),
  signum: on => Math.sign(number(on)),
  setScale: (on, digits) => rounded(number(on), number(digits)),
  getTime: on => dateOf(on).getTime(),
  before: (on, to) => dateOf(on) < dateOf(to),
  after: (on, to) => dateOf(on) > dateOf(to),
  getYear: on => dateOf(on).getUTCFullYear(),
  getMonthValue: on => dateOf(on).getUTCMonth() + 1,
  getDayOfMonth: on => dateOf(on).getUTCDate(),
  getHour: on => dateOf(on).getUTCHours(),
  getMinute: on => dateOf(on).getUTCMinutes(),
};
/* the methods of the classes themselves, by their names without the package before them */
const STATICS: Readonly<Record<string, (...args: Array<Value | undefined>) => Value>> = {
  'Math.round': value => Math.floor(number(value) + 0.5),
  'Math.floor': value => Math.floor(number(value)),
  'Math.ceil': value => Math.ceil(number(value)),
  'Math.abs': value => Math.abs(number(value)),
  'Math.max': (a, b) => Math.max(number(a), number(b)),
  'Math.min': (a, b) => Math.min(number(a), number(b)),
  'Math.pow': (a, b) => number(a) ** number(b),
  'Math.sqrt': value => Math.sqrt(number(value)),
  'Math.log': value => Math.log(number(value)),
  'Math.log10': value => Math.log10(number(value)),
  'Math.exp': value => Math.exp(number(value)),
  'Math.signum': value => Math.sign(number(value)),
  'String.valueOf': text,
  'String.format': (pattern, ...values) => filled(text(pattern), values),
  'String.join': (between, ...values) => values.map(text).join(text(between)),
  'Integer.valueOf': value => Math.trunc(number(value)),
  'Integer.parseInt': value => Math.trunc(number(value)),
  'Long.valueOf': value => Math.trunc(number(value)),
  'Long.parseLong': value => Math.trunc(number(value)),
  'Double.valueOf': number,
  'Double.parseDouble': number,
  'BigDecimal.valueOf': number,
  'Boolean.valueOf': value => isTrue(value ?? null),
  'LocalDate.now': () => new Date(Math.floor(now().getTime() / DAY) * DAY),
  'LocalDateTime.now': now,
  'LocalDate.parse': dateOf,
  'LocalDate.of': (year, month, day) => new Date(Date.UTC(number(year), number(month) - 1, number(day))),
  'Date.valueOf': dateOf,
  'Timestamp.valueOf': dateOf,
  'Objects.toString': (value, or) => (value === null ? text(or) : text(value)),
  'Objects.equals': (a, b) => compared(a ?? null, b ?? null) === 0,
};
const CONSTANTS: Readonly<Record<string, Value>> = {
  'Boolean.TRUE': true,
  'Boolean.FALSE': false,
  'Math.PI': Math.PI,
  'BigDecimal.ZERO': 0,
  'BigDecimal.ONE': 1,
  'BigDecimal.TEN': 10,
};
/* what is made of a class; a pattern of dates or numbers stays the text it is, and format writes with it */
const MADE: Readonly<Record<string, (...args: Array<Value | undefined>) => Value>> = {
  'new Date': value => (value === undefined ? now() : dateOf(value)),
  'new Timestamp': value => dateOf(value),
  'new String': text,
  'new Integer': value => Math.trunc(number(value)),
  'new Long': value => Math.trunc(number(value)),
  'new Double': number,
  'new Float': number,
  'new BigDecimal': number,
  'new Boolean': value => isTrue(value ?? null),
  'new StringBuilder': text,
  'new StringReader': text,
};
/* the functions JasperReports adds to Java, which are written without a class */
const FUNCTIONS: Readonly<Record<string, (...args: Array<Value | undefined>) => Value>> = {
  msg: (pattern, ...values) =>
    text(pattern).replace(/\{(\d{1,3})[^{}]*\}/g, (_, at: string) => text(values[Number(at)] ?? null)),
  TEXT: (value, pattern) => formatted(value ?? null, text(pattern)),
  FIXED: (value, digits) => formatted(number(value), `0.${'0'.repeat(digits === undefined ? 2 : number(digits))}`),
  CONCATENATE: (...values) => values.map(text).join(''),
  UPPER: value => text(value).toUpperCase(),
  LOWER: value => text(value).toLowerCase(),
  LEN: value => text(value).length,
  LEFT: (value, count) => text(value).slice(0, count === undefined ? 1 : number(count)),
  RIGHT: (value, count) => text(value).slice(-(count === undefined ? 1 : number(count)) || Number.MAX_SAFE_INTEGER),
  MID: (value, start, count) => text(value).substr(number(start) - 1, number(count)),
  TRIM: value => text(value).trim(),
  REPT: (value, count) => text(value).repeat(Math.min(1000, Math.max(0, number(count)))),
  SUBSTITUTE: (value, from, to) => (text(from) ? text(value).split(text(from)).join(text(to)) : text(value)),
  VALUE: value => readNumber(text(value)) ?? null,
  T: value => (typeof value === 'string' ? value : ''),
  ABS: value => Math.abs(number(value)),
  FACT: value => {
    let all = 1;
    for (let at = 2; at <= Math.min(170, number(value)); at++) {
      all *= at;
    }
    return all;
  },
  ISEVEN: value => number(value) % 2 === 0,
  ISODD: value => Math.abs(number(value) % 2) === 1,
  LN: value => Math.log(number(value)),
  LOG10: value => Math.log10(number(value)),
  MAX: (...values) => Math.max(...values.map(number)),
  MIN: (...values) => Math.min(...values.map(number)),
  PI: () => Math.PI,
  POWER: (a, b) => number(a) ** number(b),
  PRODUCT: (...values) => values.map(number).reduce((all, one) => all * one, 1),
  SIGN: value => Math.sign(number(value)),
  SQRT: value => Math.sqrt(number(value)),
  SUM: (...values) => values.map(number).reduce((all, one) => all + one, 0),
  AND: (...values) => values.every(one => isTrue(one ?? null)),
  OR: (...values) => values.some(one => isTrue(one ?? null)),
  NOT: value => !isTrue(value ?? null),
  TRUE: () => true,
  FALSE: () => false,
  EQUALS: (a, b) => compared(a ?? null, b ?? null) === 0,
  ISBLANK: value => value === null || !text(value).trim(),
  ISNUMBER: value => typeof value === 'number',
  NOW: now,
  TODAY: () => new Date(Math.floor(now().getTime() / DAY) * DAY),
  DATE: (year, month, day) => new Date(Date.UTC(number(year), number(month) - 1, number(day))),
  DATEVALUE: value => dateOf(value).getTime(),
  DATEFORMAT: (value, pattern) => formatted(dateOf(value), text(pattern)),
  YEAR: value => dateOf(value).getUTCFullYear(),
  MONTH: value => dateOf(value).getUTCMonth() + 1,
  DAY: value => dateOf(value).getUTCDate(),
  HOUR: value => dateOf(value).getUTCHours(),
  MINUTE: value => dateOf(value).getUTCMinutes(),
  SECOND: value => dateOf(value).getUTCSeconds(),
  WEEKDAY: value => dateOf(value).getUTCDay() + 1,
  DAYS: (from, to) => Math.round((dateOf(to).getTime() - dateOf(from).getTime()) / DAY),
  EDATE: (value, months) => added(value, number(months), 0),
};
const own = <T>(among: Readonly<Record<string, T>>, name: string): T | undefined =>
  Object.hasOwn(among, name) ? among[name] : undefined;
/* the class a method is of and the method, without the package: java.lang.Math as Math */
const short = (name: string): string => name.split('.').at(-1) ?? name;

/** What the names and methods of an expression come to in a place of a report. */
export function scopeOf(where: Where): Scope {
  const value = (expr: Expr | undefined): Value => (expr ? worked(expr, scopeOf(where)) : null);
  return {
    ref: (of, name) => {
      switch (of) {
        case 'field':
          if (!where.fields.has(name)) {
            throw new ExpressionError(`There is no field "${name}" in the data it shows.`);
          }
          return where.row?.[name] ?? null;
        case 'variable':
          if (!where.variables.has(name)) {
            throw new ExpressionError(`There is no variable "${name}".`);
          }
          return where.variables.get(name) ?? null;
        case 'parameter':
          if (!where.parameters.has(name)) {
            throw new ExpressionError(`There is no parameter "${name}".`);
          }
          return where.parameters.get(name) ?? null;
        case 'resource':
          return name;
        default: {
          const constant = own(CONSTANTS, name.split('.').slice(-2).join('.'));
          if (constant === undefined) {
            /* a constant only another method takes, as RoundingMode.HALF_UP */
            return short(name);
          }
          return constant;
        }
      }
    },
    call: (name, args, on) => {
      if (!on) {
        if (name === 'IF') {
          return value(isTrue(value(args[0])) ? args[1] : args[2]);
        }
        const does = own(FUNCTIONS, name) ?? own(MADE, name);
        if (!does) {
          throw new ExpressionError(
            name.startsWith('new ')
              ? `The class ${name.slice(4)} is not known here.`
              : `The function ${name} is not worked out here.`,
          );
        }
        return does(...args.map(value));
      }
      if (on.is === 'ref' && on.of === 'name') {
        const does = own(STATICS, `${short(on.name)}.${name}`);
        if (!does) {
          throw new ExpressionError(`${short(on.name)}.${name} is not worked out here.`);
        }
        return does(...args.map(value));
      }
      /* new SimpleDateFormat("d MMM").format(…) */
      if (on.is === 'call' && !on.on && /^new (?:SimpleDateFormat|DecimalFormat)$/.test(on.name)) {
        const [pattern] = on.args;
        return name === 'format'
          ? formatted(value(args[0]), text(value(pattern)))
          : on.name.endsWith('DateFormat')
            ? dateOf(value(args[0]))
            : number(value(args[0]));
      }
      const does = own(METHODS, name);
      const of = value(on);
      if (!does) {
        throw new ExpressionError(`The method ${name} is not worked out here.`);
      }
      if (of === null && name !== 'equals') {
        throw new NoValue(name);
      }
      return does(of, ...args.map(value));
    },
  };
}
/* something asked of a value that is not there: JasperReports then has no value for the expression, and goes on */
class NoValue extends Error {}
/** What an expression of Java comes to; nothing where there is none. */
export function comesTo(java: string | undefined, where: Where): Value {
  try {
    return java?.trim() ? worked(readJava(java), scopeOf(where)) : null;
  } catch (error) {
    if (error instanceof NoValue) {
      return null;
    }
    throw error;
  }
}
/** What something said comes to: words as they are, an expression worked out (expression.ts, spoken). */
export const saidIn = (said: string, where: Where): Value => (isExpression(said) ? comesTo(javaIn(said), where) : said);
