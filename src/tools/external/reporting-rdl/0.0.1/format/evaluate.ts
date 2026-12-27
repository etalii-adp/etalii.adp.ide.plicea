/* What the names and the functions of a report definition's expressions come to: the fields of the row or of the rows a
   scope holds, the parameters, the page numbers, the sums over a scope, and the functions of Visual Basic that reports
   use. */
import { AGGREGATE, FUNCTIONS, type Where, now, number, text, today } from './functions';
import {
  type Expr,
  ExpressionError,
  type Row,
  type Scope,
  type Value,
  aggregated,
  compared,
  isAggregate,
  isTrue,
  keyOf,
  worked,
} from '../../../../libraries/library-report/0.0.1/public';
import { isExpression, readExpression } from './expression';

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
