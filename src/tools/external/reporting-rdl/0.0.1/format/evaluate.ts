/* What the names and the functions of a report definition's expressions come to: the fields of the row or of the rows a
   scope holds, the parameters, the page numbers, the sums over a scope, and the functions of Visual Basic that reports
   use. */
import {
  aggregated,
  compared,
  ExpressionError,
  formatted,
  isAggregate,
  isTrue,
  keyOf,
  numberOf,
  readDate,
  readNumber,
  textOfValue,
  worked,
  type Aggregate,
  type Expr,
  type Row,
  type Scope,
  type Value,
} from '../../../../libraries/library-report/0.0.1/public';
import { isExpression, readExpression } from './expression';

/* where an expression is worked out */
export interface Where {
  /* the rows of the scope it is in, and the one row where it is of one */
  readonly rows: readonly Row[];
  readonly row?: Row;
  /* the rows of the scopes around it by their names, a table and its groups */
  readonly scopes: ReadonlyMap<string, readonly Row[]>;
  /* the rows of the table it is in, and how many of them are passed with this one */
  readonly region?: readonly Row[];
  readonly passed?: number;
  /* the rows of the group before this one */
  readonly before?: readonly Row[];
  readonly report: Known;
}
/* what holds for a whole report */
export interface Known {
  readonly rowsOf: (data: string) => readonly Row[] | undefined;
  readonly parameters: ReadonlyMap<string, Value>;
  readonly globals: ReadonlyMap<string, Value>;
  readonly fields: ReadonlySet<string>;
}

const AGGREGATE: Readonly<Record<string, Aggregate>> = {
  sum: 'sum',
  avg: 'avg',
  count: 'count',
  countdistinct: 'countdistinct',
  min: 'min',
  max: 'max',
  first: 'first',
  last: 'last',
  stdev: 'stdev',
  stdevp: 'stdev',
  var: 'var',
  varp: 'var',
};
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const DAYS = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');
const DAY = 86_400_000;

const dateOf = (value: Value | undefined): Date => {
  const date = value instanceof Date ? value : readDate(textOfValue(value ?? null));
  if (!date) {
    throw new ExpressionError(`"${textOfValue(value ?? null)}" is no date.`);
  }
  return date;
};
const number = (value: Value | undefined): number => {
  const found = value === null || value === undefined ? 0 : numberOf(value);
  if (found === undefined) {
    throw new ExpressionError(`"${textOfValue(value ?? null)}" is no number.`);
  }
  return found;
};
const text = (value: Value | undefined): string => textOfValue(value ?? null);
/* Visual Basic rounds a half to the even neighbour */
const rounded = (value: number, digits: number): number => {
  const k = 10 ** digits;
  const scaled = value * k;
  const floor = Math.floor(scaled);
  const rest = scaled - floor;
  return (Math.abs(rest - 0.5) < 1e-9 ? floor + (floor % 2 ? 1 : 0) : Math.round(scaled)) / k;
};
const intervalOf = (value: Value | undefined): string => {
  const said = text(value).toLowerCase();
  return (
    {
      yyyy: 'year',
      q: 'quarter',
      m: 'month',
      d: 'day',
      y: 'day',
      ww: 'week',
      w: 'week',
      h: 'hour',
      n: 'minute',
      s: 'second',
    }[said] ?? said.replace(/^(?:weekofyear|weekday)$/, 'week')
  );
};
function dateAdded(interval: string, count: number, from: Date): Date {
  const months = { year: 12, quarter: 3, month: 1 }[interval];
  if (months) {
    const to = new Date(from);
    const day = to.getUTCDate();
    to.setUTCDate(1);
    to.setUTCMonth(to.getUTCMonth() + months * count);
    const last = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() + 1, 0)).getUTCDate();
    to.setUTCDate(Math.min(day, last));
    return to;
  }
  const step = { week: 7 * DAY, day: DAY, hour: DAY / 24, minute: 60_000, second: 1000 }[interval];
  if (!step) {
    throw new ExpressionError(`"${interval}" is no interval of dates.`);
  }
  return new Date(from.getTime() + count * step);
}
function dateApart(interval: string, from: Date, to: Date): number {
  const months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth();
  const step = { week: 7 * DAY, day: DAY, hour: DAY / 24, minute: 60_000, second: 1000 }[interval];
  switch (interval) {
    case 'year':
      return to.getUTCFullYear() - from.getUTCFullYear();
    case 'quarter':
      return (
        Math.floor(to.getUTCMonth() / 3) -
        Math.floor(from.getUTCMonth() / 3) +
        (to.getUTCFullYear() - from.getUTCFullYear()) * 4
      );
    case 'month':
      return months;
    default:
      if (!step) {
        throw new ExpressionError(`"${interval}" is no interval of dates.`);
      }
      return Math.trunc((to.getTime() - from.getTime()) / step);
  }
}
const now = (): Date => {
  const at = new Date();
  return new Date(
    Date.UTC(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes(), at.getSeconds()),
  );
};
const today = (): Date => new Date(Math.floor(now().getTime() / DAY) * DAY);

/* the functions of values alone */
const FUNCTIONS: Readonly<Record<string, (...args: Array<Value | undefined>) => Value>> = {
  isnothing: value => value === null,
  isnumeric: value => typeof value === 'number' || readNumber(text(value)) !== undefined,
  isdate: value => value instanceof Date || !!readDate(text(value)),
  cstr: text,
  tostring: (value, format) => formatted(value ?? null, text(format)),
  cint: value => rounded(number(value), 0),
  clng: value => rounded(number(value), 0),
  cdbl: number,
  cdec: number,
  csng: number,
  todouble: number,
  todecimal: number,
  toint32: value => rounded(number(value), 0),
  cbool: value => isTrue(value ?? null),
  cdate: dateOf,
  todatetime: dateOf,
  parse: value => readDate(text(value)) ?? number(value),
  val: value => readNumber(/^\s*[-+]?[\d.]*/.exec(text(value))?.[0] ?? '') ?? 0,
  format: (value, format) => formatted(value ?? null, text(format)),
  formatnumber: (value, digits) => formatted(number(value), `N${digits === undefined ? 2 : number(digits)}`),
  formatpercent: (value, digits) => formatted(number(value), `P${digits === undefined ? 2 : number(digits)}`),
  formatcurrency: (value, digits) => formatted(number(value), `C${digits === undefined ? 2 : number(digits)}`),
  formatdatetime: (value, style) =>
    formatted(
      dateOf(value),
      { longdate: 'D', '1': 'D', shortdate: 'd', '2': 'd', longtime: 'T', '3': 'T', shorttime: 'HH:mm', '4': 'HH:mm' }[
        text(style).toLowerCase()
      ] ?? 'G',
    ),
  len: value => text(value).length,
  length: value => text(value).length,
  left: (value, count) => text(value).slice(0, number(count)),
  right: (value, count) => (number(count) ? text(value).slice(-number(count)) : ''),
  mid: (value, start, count) => text(value).substr(number(start) - 1, count === undefined ? undefined : number(count)),
  substring: (value, start, count) =>
    text(value).substr(number(start), count === undefined ? undefined : number(count)),
  ucase: value => text(value).toUpperCase(),
  toupper: value => text(value).toUpperCase(),
  lcase: value => text(value).toLowerCase(),
  tolower: value => text(value).toLowerCase(),
  trim: value => text(value).trim(),
  ltrim: value => text(value).trimStart(),
  rtrim: value => text(value).trimEnd(),
  replace: (value, from, to) => (text(from) ? text(value).split(text(from)).join(text(to)) : text(value)),
  instr: (value, find) => text(value).indexOf(text(find)) + 1,
  indexof: (value, find) => text(value).indexOf(text(find)),
  contains: (value, find) => text(value).includes(text(find)),
  startswith: (value, find) => text(value).startsWith(text(find)),
  endswith: (value, find) => text(value).endsWith(text(find)),
  space: count => ' '.repeat(Math.min(1000, number(count))),
  strdup: (count, value) =>
    text(value)
      .slice(0, 1)
      .repeat(Math.min(1000, number(count))),
  concat: (...values) => values.map(text).join(''),
  abs: value => Math.abs(number(value)),
  round: (value, digits) => rounded(number(value), digits === undefined ? 0 : number(digits)),
  int: value => Math.floor(number(value)),
  fix: value => Math.trunc(number(value)),
  truncate: value => Math.trunc(number(value)),
  floor: value => Math.floor(number(value)),
  ceiling: value => Math.ceil(number(value)),
  sqrt: value => Math.sqrt(number(value)),
  pow: (a, b) => number(a) ** number(b),
  exp: value => Math.exp(number(value)),
  log: value => Math.log(number(value)),
  log10: value => Math.log10(number(value)),
  sign: value => Math.sign(number(value)),
  sgn: value => Math.sign(number(value)),
  year: value => dateOf(value).getUTCFullYear(),
  month: value => dateOf(value).getUTCMonth() + 1,
  day: value => dateOf(value).getUTCDate(),
  hour: value => dateOf(value).getUTCHours(),
  minute: value => dateOf(value).getUTCMinutes(),
  second: value => dateOf(value).getUTCSeconds(),
  date: value => new Date(Math.floor(dateOf(value).getTime() / DAY) * DAY),
  weekday: value => dateOf(value).getUTCDay() + 1,
  dayofweek: value => DAYS[dateOf(value).getUTCDay()] ?? '',
  monthname: (value, short) => {
    const name = MONTHS[number(value) - 1] ?? '';
    return short ? name.slice(0, 3) : name;
  },
  weekdayname: (value, short) => {
    const name = DAYS[number(value) - 1] ?? '';
    return short ? name.slice(0, 3) : name;
  },
  datepart: (interval, value) => {
    const [date, part] = [dateOf(value), intervalOf(interval)];
    const parts: Readonly<Record<string, number>> = {
      year: date.getUTCFullYear(),
      quarter: Math.floor(date.getUTCMonth() / 3) + 1,
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
      week: Math.ceil(
        ((date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 1)) / DAY +
          new Date(Date.UTC(date.getUTCFullYear(), 0, 1)).getUTCDay() +
          1) /
          7,
      ),
      hour: date.getUTCHours(),
      minute: date.getUTCMinutes(),
      second: date.getUTCSeconds(),
    };
    return parts[part] ?? null;
  },
  dateadd: (interval, count, value) => dateAdded(intervalOf(interval), number(count), dateOf(value)),
  adddays: (value, count) => dateAdded('day', number(count), dateOf(value)),
  addmonths: (value, count) => dateAdded('month', number(count), dateOf(value)),
  addyears: (value, count) => dateAdded('year', number(count), dateOf(value)),
  addhours: (value, count) => dateAdded('hour', number(count), dateOf(value)),
  datediff: (interval, from, to) => dateApart(intervalOf(interval), dateOf(from), dateOf(to)),
  dateserial: (year, month, day) => new Date(Date.UTC(number(year), number(month) - 1, number(day))),
  now,
  today,
  utcnow: now,
  /* what a parameter of several values is asked for by its place */
  at: value => value ?? null,
  count: () => 1,
  toshortdatestring: value => formatted(dateOf(value), 'd'),
  tolongdatestring: value => formatted(dateOf(value), 'D'),
};

/* the rows a sum is over: those of the scope it names, else of the one it is in */
function rowsIn(where: Where, scope: Expr | undefined): readonly Row[] {
  if (!scope || (scope.is === 'value' && scope.value === null)) {
    return scope && where.region ? where.region : where.rows;
  }
  const name = scope.is === 'value' ? text(scope.value) : scope.is === 'ref' ? scope.name : '';
  const found = where.scopes.get(name) ?? where.report.rowsOf(name);
  if (!found) {
    throw new ExpressionError(`There is no data set, table or group called "${name}" around it.`);
  }
  return found;
}
const onRow = (where: Where, row: Row, at: number): Where => ({ ...where, row, rows: [row], passed: at + 1 });

/** What the names and functions of an expression come to in a place of a report. */
export function scopeOf(where: Where): Scope {
  const over = (expr: Expr, rows: readonly Row[]): Value[] =>
    rows.map((row, at) => worked(expr, scopeOf(onRow(where, row, at))));
  return {
    ref: (of, name) => {
      switch (of) {
        case 'field': {
          const row = where.row ?? where.rows[0];
          if (row && !(name in row)) {
            throw new ExpressionError(`There is no field "${name}" in the data it shows.`);
          }
          if (!row && !where.report.fields.has(name)) {
            throw new ExpressionError(`There is no field "${name}" in the data of the report.`);
          }
          return row?.[name] ?? null;
        }
        case 'parameter':
          if (!where.report.parameters.has(name)) {
            throw new ExpressionError(`There is no parameter "${name}".`);
          }
          return where.report.parameters.get(name) ?? null;
        case 'global':
          return where.report.globals.get(name.toLowerCase()) ?? '';
        case 'item':
          throw new ExpressionError('What another text of the report says (ReportItems) is not looked up here.');
        case 'variable':
          throw new ExpressionError('The variables of a report are not worked out here.');
        default:
          if (/^(?:now|today)$/i.test(name)) {
            return name.toLowerCase() === 'now' ? now() : today();
          }
          return name;
      }
    },
    call: (name, args, on) => {
      const [first, second, third, fourth] = args;
      const how = AGGREGATE[name];
      const plain = second?.is === 'value' && typeof second.value !== 'string' && second.value !== null;
      if (
        how &&
        isAggregate(how) &&
        first &&
        !on &&
        !(/^(?:min|max)$/.test(name) && second && (plain || second.is !== 'value'))
      ) {
        return aggregated(how, over(first, rowsIn(where, second)));
      }
      const value = (expr: Expr | undefined): Value => (expr ? worked(expr, scopeOf(where)) : null);
      switch (name) {
        case 'min':
        case 'max': {
          const [a, b] = [value(first), value(second)];
          return compared(a, b) < 0 === (name === 'min') ? a : b;
        }
        case 'countrows':
          return rowsIn(where, first).length;
        case 'rownumber': {
          const rows = first && !(first.is === 'value' && first.value === null) ? rowsIn(where, first) : undefined;
          const at = rows && where.row ? rows.indexOf(where.row) + 1 : 0;
          return at || (where.passed ?? 1);
        }
        case 'runningvalue': {
          const running = second?.is === 'ref' ? AGGREGATE[second.name.toLowerCase()] : undefined;
          if (!first || !running) {
            throw new ExpressionError('RunningValue takes an expression, a function as Sum, and a scope.');
          }
          const rows = rowsIn(where, third ?? { is: 'value', value: null });
          const last = where.rows.at(-1);
          const passed = last ? rows.indexOf(last) + 1 : 0;
          return aggregated(running, over(first, rows.slice(0, passed)));
        }
        case 'previous': {
          const at = where.row && where.region ? where.region.indexOf(where.row) : -1;
          const rows = where.row ? (at > 0 ? where.region?.slice(at - 1, at) : undefined) : where.before;
          const [row] = rows ?? [];
          return first && rows && row
            ? worked(first, scopeOf(where.row ? { ...where, row, rows } : { ...where, rows }))
            : null;
        }
        case 'inscope':
          return first?.is === 'value' && where.scopes.has(text(first.value));
        case 'level':
          return 0;
        case 'lookup': {
          const rows = fourth ? where.report.rowsOf(text(value(fourth))) : undefined;
          if (!first || !second || !third || !rows) {
            throw new ExpressionError('Lookup takes a value, a field to find it in, a field to answer and a data set.');
          }
          const wanted = keyOf(value(first));
          const found = rows.find((row, at) => keyOf(worked(second, scopeOf(onRow(where, row, at)))) === wanted);
          return found ? worked(third, scopeOf(onRow(where, found, 0))) : null;
        }
        case 'switch': {
          for (let at = 0; at + 1 < args.length; at += 2) {
            if (isTrue(value(args[at]))) {
              return value(args[at + 1]);
            }
          }
          return null;
        }
        case 'choose':
          return value(args[number(value(first))]);
        case 'iif':
          throw new ExpressionError('IIf takes a test, what holds then, and what holds else.');
        case 'label':
        case 'ismissing':
          return on ? (name === 'label' ? value(on) : false) : null;
      }
      const does = Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name] : undefined;
      if (!does || (on?.is === 'ref' && on.of === 'name')) {
        throw new ExpressionError(
          on?.is === 'ref' && on.name.toLowerCase() === 'code'
            ? 'The code of a report is not run here.'
            : `The function ${name} is not worked out here.`,
        );
      }
      return does(...(on ? [value(on)] : []), ...args.map(value));
    },
  };
}
/** What a text of a report comes to: its words as they are, an expression worked out. */
export const comesTo = (said: string | undefined, where: Where): Value =>
  isExpression(said) ? worked(readExpression(said), scopeOf(where)) : (said ?? null);
